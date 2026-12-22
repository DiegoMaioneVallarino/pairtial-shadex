/**
 * Exact boolean operations on closed meshes with BSP trees (the csg.js scheme by Evan Wallace),
 * written without recursion so large meshes do not overflow the stack.
 * Attributes (UV, colour) are interpolated where polygons are split. The result is welded and its
 * T-junctions are repaired (a vertex lying on another polygon's edge is inserted into it), so it is
 * closed by index, not just by eye. Faces that came from B form the group «de_b» (the cut surfaces).
 */
import type { Mesh } from './types';
import { buildMesh, GROUP } from './geo';

interface Vtx { p: [number, number, number]; uv: [number, number]; cd: [number, number, number] }
interface Plane { n: [number, number, number]; w: number }
interface Poly { v: Vtx[]; plane: Plane; src: number }
interface BNode { plane: Plane | null; front: BNode | null; back: BNode | null; polys: Poly[] }

let EPS = 1e-5;
const lerpV = (a: Vtx, b: Vtx, t: number): Vtx => ({
  p: [a.p[0] + (b.p[0] - a.p[0]) * t, a.p[1] + (b.p[1] - a.p[1]) * t, a.p[2] + (b.p[2] - a.p[2]) * t],
  uv: [a.uv[0] + (b.uv[0] - a.uv[0]) * t, a.uv[1] + (b.uv[1] - a.uv[1]) * t],
  cd: [a.cd[0] + (b.cd[0] - a.cd[0]) * t, a.cd[1] + (b.cd[1] - a.cd[1]) * t, a.cd[2] + (b.cd[2] - a.cd[2]) * t],
});
function planeOf(v: Vtx[]): Plane | null {
  const [a, b, c] = v;
  const ux = b.p[0] - a.p[0], uy = b.p[1] - a.p[1], uz = b.p[2] - a.p[2], wx = c.p[0] - a.p[0], wy = c.p[1] - a.p[1], wz = c.p[2] - a.p[2];
  let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const l = Math.hypot(nx, ny, nz);
  if (l < 1e-20) return null;
  nx /= l; ny /= l; nz /= l;
  return { n: [nx, ny, nz], w: nx * a.p[0] + ny * a.p[1] + nz * a.p[2] };
}
const flipPoly = (p: Poly): Poly => ({ v: p.v.slice().reverse(), plane: { n: [-p.plane.n[0], -p.plane.n[1], -p.plane.n[2]], w: -p.plane.w }, src: p.src });
const COPLANAR = 0, FRONT = 1, BACK = 2, SPANNING = 3;
function split(pl: Plane, poly: Poly, cf: Poly[], cb: Poly[], front: Poly[], back: Poly[]) {
  let type = 0; const types: number[] = [];
  for (const v of poly.v) { const t = pl.n[0] * v.p[0] + pl.n[1] * v.p[1] + pl.n[2] * v.p[2] - pl.w; const ty = t < -EPS ? BACK : t > EPS ? FRONT : COPLANAR; type |= ty; types.push(ty); }
  switch (type) {
    case COPLANAR: (pl.n[0] * poly.plane.n[0] + pl.n[1] * poly.plane.n[1] + pl.n[2] * poly.plane.n[2] > 0 ? cf : cb).push(poly); break;
    case FRONT: front.push(poly); break;
    case BACK: back.push(poly); break;
    default: {
      const f: Vtx[] = [], b: Vtx[] = [];
      for (let i = 0; i < poly.v.length; i++) {
        const j = (i + 1) % poly.v.length, ti = types[i], tj = types[j], vi = poly.v[i], vj = poly.v[j];
        if (ti !== BACK) f.push(vi);
        if (ti !== FRONT) b.push(ti !== BACK ? { p: [...vi.p], uv: [...vi.uv], cd: [...vi.cd] } : vi);
        if ((ti | tj) === SPANNING) {
          const di = pl.n[0] * vi.p[0] + pl.n[1] * vi.p[1] + pl.n[2] * vi.p[2], dj = pl.n[0] * vj.p[0] + pl.n[1] * vj.p[1] + pl.n[2] * vj.p[2];
          const t = (pl.w - di) / (dj - di), v = lerpV(vi, vj, t);
          f.push(v); b.push({ p: [...v.p], uv: [...v.uv], cd: [...v.cd] });
        }
      }
      if (f.length >= 3) front.push({ v: f, plane: poly.plane, src: poly.src });
      if (b.length >= 3) back.push({ v: b, plane: poly.plane, src: poly.src });
    }
  }
}
const newNode = (): BNode => ({ plane: null, front: null, back: null, polys: [] });
function build(root: BNode, polys: Poly[]) {
  const work: [BNode, Poly[]][] = [[root, polys]];
  while (work.length) {
    const [node, ps] = work.pop()!;
    if (!ps.length) continue;
    if (!node.plane) node.plane = ps[0].plane;
    const f: Poly[] = [], b: Poly[] = [];
    for (const p of ps) split(node.plane, p, node.polys, node.polys, f, b);
    if (f.length) { node.front ??= newNode(); work.push([node.front, f]); }
    if (b.length) { node.back ??= newNode(); work.push([node.back, b]); }
  }
}
function invert(root: BNode) {
  const st = [root];
  while (st.length) {
    const n = st.pop()!;
    n.polys = n.polys.map(flipPoly);
    if (n.plane) n.plane = { n: [-n.plane.n[0], -n.plane.n[1], -n.plane.n[2]], w: -n.plane.w };
    [n.front, n.back] = [n.back, n.front];
    if (n.front) st.push(n.front); if (n.back) st.push(n.back);
  }
}
/** remove the parts of `polys` inside the solid of `root` */
function clipPolys(root: BNode, polys: Poly[]): Poly[] {
  const out: Poly[] = [];
  const work: [BNode, Poly[]][] = [[root, polys]];
  while (work.length) {
    const [node, ps] = work.pop()!;
    if (!node.plane) { out.push(...ps); continue; }
    let f: Poly[] = [], b: Poly[] = [];
    for (const p of ps) split(node.plane, p, f, b, f, b);
    if (node.front) work.push([node.front, f]); else out.push(...f);
    if (node.back) work.push([node.back, b]); else b = [];
    void b;
  }
  return out;
}
function clipTo(a: BNode, b: BNode) { const st = [a]; while (st.length) { const n = st.pop()!; n.polys = clipPolys(b, n.polys); if (n.front) st.push(n.front); if (n.back) st.push(n.back); } }
function all(root: BNode): Poly[] { const out: Poly[] = []; const st = [root]; while (st.length) { const n = st.pop()!; out.push(...n.polys); if (n.front) st.push(n.front); if (n.back) st.push(n.back); } return out; }

function polysOf(m: Mesh, src: number): Poly[] {
  const P = m.points.P.data, UV = m.points.uv?.data, Cd = m.points.Cd?.data, I = m.indices, out: Poly[] = [];
  const vtx = (i: number): Vtx => ({ p: [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], uv: UV ? [UV[i * 2], UV[i * 2 + 1]] : [0, 0], cd: Cd ? [Cd[i * 3], Cd[i * 3 + 1], Cd[i * 3 + 2]] : [1, 1, 1] });
  for (let t = 0; t < I.length; t += 3) { const v = [vtx(I[t]), vtx(I[t + 1]), vtx(I[t + 2])], pl = planeOf(v); if (pl) out.push({ v, plane: pl, src }); }
  return out;
}

export type BoolOp = 'union' | 'subtract' | 'intersect';
export function csg(A: Mesh, B: Mesh, op: BoolOp): Mesh {
  let size = 0; for (const m of [A, B]) for (const x of m.points.P.data) size = Math.max(size, Math.abs(x));
  EPS = Math.max(1e-9, size * 1e-6);
  const a = newNode(), b = newNode();
  build(a, polysOf(A, 0)); build(b, polysOf(B, 1));
  if (op === 'union') { clipTo(a, b); clipTo(b, a); invert(b); clipTo(b, a); invert(b); build(a, all(b)); }
  else if (op === 'subtract') { invert(a); clipTo(a, b); clipTo(b, a); invert(b); clipTo(b, a); invert(b); build(a, all(b)); invert(a); }
  else { invert(a); clipTo(b, a); invert(b); clipTo(a, b); clipTo(b, a); build(a, all(b)); invert(a); }
  return toMesh(all(a), A, B, size);
}

/** weld, repair T-junctions, and make a polygon mesh */
function toMesh(polys: Poly[], A: Mesh, B: Mesh, size: number): Mesh {
  const q = size * 1e-7 || 1e-9, key = (p: number[]) => `${Math.round(p[0] / q)},${Math.round(p[1] / q)},${Math.round(p[2] / q)}`;
  // snap positions closer than a tolerance to one representative (cuts by different planes land a hair apart)
  const tol = size * 2e-5 || 1e-9, snapGrid = new Map<string, number[][]>();
  const snap = (p: [number, number, number]): [number, number, number] => {
    const cx = Math.floor(p[0] / tol), cy = Math.floor(p[1] / tol), cz = Math.floor(p[2] / tol);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) for (const r of snapGrid.get(`${cx + a},${cy + b},${cz + c}`) ?? []) if (Math.abs(r[0] - p[0]) <= tol && Math.abs(r[1] - p[1]) <= tol && Math.abs(r[2] - p[2]) <= tol) return r as [number, number, number];
    const k = `${cx},${cy},${cz}`; (snapGrid.get(k) ?? snapGrid.set(k, []).get(k)!).push(p); return p;
  };
  for (const pl of polys) for (const v of pl.v) v.p = snap(v.p);
  const P: number[] = [], UV: number[] = [], CD: number[] = [], ids = new Map<string, number>();
  // weld by position and UV (a UV seam keeps two points)
  const idOf = (v: Vtx) => { const k = `${key(v.p)}|${Math.round(v.uv[0] * 1e5)},${Math.round(v.uv[1] * 1e5)}`; let i = ids.get(k); if (i === undefined) { i = P.length / 3; ids.set(k, i); P.push(...v.p); UV.push(...v.uv); CD.push(...v.cd); } return i; };
  const raw = polys.map(p => ({ vs: p.v.map(idOf), src: p.src }));
  // T-junctions: for each edge used once (by position), insert the points that lie on it
  const posKey = (i: number) => key([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]);
  const pk = Array.from({ length: P.length / 3 }, (_, i) => posKey(i));
  // consecutive corners at the same position (a UV seam inside a polygon) would make a zero-length edge
  const dedupe = (vs: number[]) => { const o = vs.filter((v, k) => pk[v] !== pk[vs[(k + 1) % vs.length]]); return o; };
  let faces = raw.map(f => ({ vs: dedupe(f.vs), src: f.src })).filter(f => f.vs.length >= 3);
  const ekey = (a: number, b: number) => (pk[a] < pk[b] ? `${pk[a]}~${pk[b]}` : `${pk[b]}~${pk[a]}`);
  for (let pass = 0; pass < 5; pass++) {
    const count = new Map<string, number>();
    for (const f of faces) for (let k = 0; k < f.vs.length; k++) { const e = ekey(f.vs[k], f.vs[(k + 1) % f.vs.length]); count.set(e, (count.get(e) ?? 0) + 1); }
    const open = new Set([...count].filter(([, c]) => c === 1).map(([e]) => e));
    if (!open.size) break;
    // spatial hash of the points that sit on open edges
    const cand = new Set<number>();
    for (const f of faces) for (let k = 0; k < f.vs.length; k++) if (open.has(ekey(f.vs[k], f.vs[(k + 1) % f.vs.length]))) { cand.add(f.vs[k]); cand.add(f.vs[(k + 1) % f.vs.length]); }
    const cell = size / 64 || 1, grid = new Map<string, number[]>();
    const ck = (x: number, y: number, z: number) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
    for (const i of cand) { const k = ck(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); (grid.get(k) ?? grid.set(k, []).get(k)!).push(i); }
    let changed = false;
    faces = faces.map(f => {
      const out: number[] = [];
      for (let k = 0; k < f.vs.length; k++) {
        const a = f.vs[k], b = f.vs[(k + 1) % f.vs.length];
        out.push(a);
        if (!open.has(ekey(a, b))) continue;
        const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2], dx = P[b * 3] - ax, dy = P[b * 3 + 1] - ay, dz = P[b * 3 + 2] - az, L2 = dx * dx + dy * dy + dz * dz;
        if (L2 < 1e-30) continue;
        const on: [number, number][] = [];
        const x0 = Math.floor(Math.min(ax, ax + dx) / cell), x1 = Math.floor(Math.max(ax, ax + dx) / cell), y0 = Math.floor(Math.min(ay, ay + dy) / cell), y1 = Math.floor(Math.max(ay, ay + dy) / cell), z0 = Math.floor(Math.min(az, az + dz) / cell), z1 = Math.floor(Math.max(az, az + dz) / cell);
        if ((x1 - x0 + 1) * (y1 - y0 + 1) * (z1 - z0 + 1) > 20000) continue;
        for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (const i of grid.get(`${x},${y},${z}`) ?? []) {
          if (pk[i] === pk[a] || pk[i] === pk[b]) continue;
          const t = ((P[i * 3] - ax) * dx + (P[i * 3 + 1] - ay) * dy + (P[i * 3 + 2] - az) * dz) / L2;
          if (t <= 1e-9 || t >= 1 - 1e-9) continue;
          const ex = ax + dx * t - P[i * 3], ey = ay + dy * t - P[i * 3 + 1], ez = az + dz * t - P[i * 3 + 2];
          if (ex * ex + ey * ey + ez * ez < (size * 2e-5) ** 2 + L2 * 1e-10) on.push([t, i]);
        }
        if (on.length) { changed = true; on.sort((u, v) => u[0] - v[0]); for (const [, i] of on) if (pk[out[out.length - 1]] !== pk[i]) out.push(i); }
      }
      return { vs: dedupe(out), src: f.src };
    });
    if (!changed) break;
  }
  const hasUV = !!(A.points.uv || B.points.uv), hasCd = !!(A.points.Cd || B.points.Cd);
  const counts = faces.map(f => f.vs.length), verts = faces.flatMap(f => f.vs);
  const m = buildMesh(P, { counts: Uint32Array.from(counts), verts: Uint32Array.from(verts) }, { uv: hasUV ? UV : undefined, Cd: hasCd ? CD : undefined, detail: { ...A.detail, booleana: 'exacta' } });
  m.prims[GROUP('de_b')] = { size: 1, data: Float32Array.from(faces, f => f.src) };
  return m;
}
