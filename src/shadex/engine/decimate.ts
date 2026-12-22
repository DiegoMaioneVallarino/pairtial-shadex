/**
 * Polygon reduction by quadric error metrics (Garland & Heckbert 1997): collapse the edge whose removal
 * moves the surface least, again and again, until the target triangle count.
 *  - open borders are held by perpendicular constraint planes, so outlines survive; points on UV seams do not move;
 *  - a collapse is refused when it would flip a triangle or break the manifold (link condition);
 *  - point attributes (colour, UV…) are interpolated along the collapsed edge.
 */
import type { Attribute, Mesh } from './types';
import { pointNormals, polys } from './geo';

type Q = Float64Array;   // symmetric 4×4 as 10 numbers
const qPlane = (a: number, b: number, c: number, d: number, w: number): Q => Float64Array.of(a * a * w, a * b * w, a * c * w, a * d * w, b * b * w, b * c * w, b * d * w, c * c * w, c * d * w, d * d * w);
const qAdd = (x: Q, y: Q) => { for (let i = 0; i < 10; i++) x[i] += y[i]; };
const qErr = (q: Q, x: number, y: number, z: number) => q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + 2 * q[3] * x + q[4] * y * y + 2 * q[5] * y * z + 2 * q[6] * y + q[7] * z * z + 2 * q[8] * z + q[9];

class Heap {
  private a: { c: number; u: number; v: number; s: number }[] = [];
  get size() { return this.a.length; }
  push(e: { c: number; u: number; v: number; s: number }) { const a = this.a; a.push(e); let i = a.length - 1; while (i) { const p = (i - 1) >> 1; if (a[p].c <= a[i].c) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
  pop() { const a = this.a, top = a[0], last = a.pop()!; if (a.length) { a[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < a.length && a[l].c < a[m].c) m = l; if (r < a.length && a[r].c < a[m].c) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } } return top; }
}

export function decimate(m: Mesh, targetTris: number, signal?: AbortSignal): Mesh {
  const P = Float64Array.from(m.points.P.data), nv = P.length / 3;
  const T = Uint32Array.from(m.indices), nt = T.length / 3;
  const extra = Object.entries(m.points).filter(([k]) => k !== 'P' && k !== 'N');
  const attrs = extra.map(([k, a]) => [k, a.size, Float64Array.from(a.data)] as const);
  const alive = new Uint8Array(nt).fill(1);
  const vf: number[][] = Array.from({ length: nv }, () => []);
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) vf[T[t * 3 + k]].push(t);
  const Qs: Q[] = Array.from({ length: nv }, () => new Float64Array(10));
  const fn = (t: number): [number, number, number, number] => {
    const a = T[t * 3] * 3, b = T[t * 3 + 1] * 3, c = T[t * 3 + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    return [nx, ny, nz, Math.hypot(nx, ny, nz)];
  };
  // face quadrics (area weighted) and border constraint planes
  const edgeFaces = new Map<number, number[]>();
  const ekey = (u: number, v: number) => (u < v ? u * 4294967296 + v : v * 4294967296 + u);
  for (let t = 0; t < nt; t++) {
    const [nx, ny, nz, l] = fn(t); if (l < 1e-20) continue;
    const a = nx / l, b = ny / l, c = nz / l, i0 = T[t * 3] * 3, d = -(a * P[i0] + b * P[i0 + 1] + c * P[i0 + 2]);
    const q = qPlane(a, b, c, d, l / 2);
    for (let k = 0; k < 3; k++) qAdd(Qs[T[t * 3 + k]], q);
    for (let k = 0; k < 3; k++) { const e = ekey(T[t * 3 + k], T[t * 3 + (k + 1) % 3]); (edgeFaces.get(e) ?? edgeFaces.set(e, []).get(e)!).push(t); }
  }
  const locked = new Uint8Array(nv);
  for (const [e, fs] of edgeFaces) {
    const u = Math.floor(e / 4294967296), v = e % 4294967296;
    if (fs.length > 2) { locked[u] = locked[v] = 1; continue; }   // non-manifold: leave alone
    if (fs.length !== 1) continue;
    const [nx, ny, nz, l] = fn(fs[0]); if (l < 1e-20) continue;
    const ex = P[v * 3] - P[u * 3], ey = P[v * 3 + 1] - P[u * 3 + 1], ez = P[v * 3 + 2] - P[u * 3 + 2];
    let a = ey * nz - ez * ny, b = ez * nx - ex * nz, c = ex * ny - ey * nx; const cl = Math.hypot(a, b, c) || 1; a /= cl; b /= cl; c /= cl;
    const q = qPlane(a, b, c, -(a * P[u * 3] + b * P[u * 3 + 1] + c * P[u * 3 + 2]), (ex * ex + ey * ey + ez * ez) * 1000);
    qAdd(Qs[u], q); qAdd(Qs[v], q);
  }
  // points that share a position with another (UV seams, hard-edge splits) stay put, so both sides of a seam stay joined
  const at = new Map<string, number>();
  for (let i = 0; i < nv; i++) { const k = `${Math.round(P[i * 3] * 1e5)},${Math.round(P[i * 3 + 1] * 1e5)},${Math.round(P[i * 3 + 2] * 1e5)}`; const j = at.get(k); if (j === undefined) at.set(k, i); else { locked[i] = 1; locked[j] = 1; } }
  const stamp = new Uint32Array(nv);
  const heap = new Heap();
  const best = (u: number, v: number): [number, number, number, number] => {
    const q = Float64Array.from(Qs[u]); qAdd(q, Qs[v]);
    // try the optimal point (solve the 3×3 system), fall back to ends and midpoint
    const A = [q[0], q[1], q[2], q[1], q[4], q[5], q[2], q[5], q[7]], bb = [-q[3], -q[6], -q[8]];
    const det = A[0] * (A[4] * A[8] - A[5] * A[7]) - A[1] * (A[3] * A[8] - A[5] * A[6]) + A[2] * (A[3] * A[7] - A[4] * A[6]);
    const cands: [number, number, number][] = [[P[u * 3], P[u * 3 + 1], P[u * 3 + 2]], [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]], [(P[u * 3] + P[v * 3]) / 2, (P[u * 3 + 1] + P[v * 3 + 1]) / 2, (P[u * 3 + 2] + P[v * 3 + 2]) / 2]];
    if (Math.abs(det) > 1e-12) {
      const inv = (r: number[]) => r[0] * (A[4] * A[8] - A[5] * A[7]) - A[1] * (r[1] * A[8] - A[5] * r[2]) + A[2] * (r[1] * A[7] - A[4] * r[2]);
      const x = inv(bb) / det;
      const y = (A[0] * (bb[1] * A[8] - A[5] * bb[2]) - bb[0] * (A[3] * A[8] - A[5] * A[6]) + A[2] * (A[3] * bb[2] - bb[1] * A[6])) / det;
      const z = (A[0] * (A[4] * bb[2] - bb[1] * A[7]) - A[1] * (A[3] * bb[2] - bb[1] * A[6]) + bb[0] * (A[3] * A[7] - A[4] * A[6])) / det;
      // only trust it near the edge (far solutions come from flat, ill-conditioned regions)
      const mx = cands[2], L = Math.hypot(P[u * 3] - P[v * 3], P[u * 3 + 1] - P[v * 3 + 1], P[u * 3 + 2] - P[v * 3 + 2]);
      if (Math.hypot(x - mx[0], y - mx[1], z - mx[2]) < L * 2) cands.push([x, y, z]);
    }
    let bc = Infinity, bp = cands[0];
    for (const c of cands) { const e = qErr(q, c[0], c[1], c[2]); if (e < bc) { bc = e; bp = c; } }
    return [Math.max(bc, 0), bp[0], bp[1], bp[2]];
  };
  const pushEdge = (u: number, v: number) => { if (locked[u] && locked[v]) return; heap.push({ c: best(u, v)[0], u, v, s: stamp[u] * 1048576 + stamp[v] }); };
  for (const e of edgeFaces.keys()) pushEdge(Math.floor(e / 4294967296), e % 4294967296);
  let live = nt, guard = 0;
  const others = (x: number, t: number) => [T[t * 3], T[t * 3 + 1], T[t * 3 + 2]].filter(y => y !== x);
  while (live > targetTris && heap.size && guard++ < nt * 40) {
    if ((guard & 8191) === 0 && signal?.aborted) throw new Error('Cancelado');
    const e = heap.pop();
    const { u, v } = e;
    if (e.s !== stamp[u] * 1048576 + stamp[v]) continue;   // stale entry
    if (locked[u] || locked[v]) continue;
    const fu = vf[u].filter(t => alive[t]), fv = vf[v].filter(t => alive[t]);
    const shared = fu.filter(t => fv.includes(t));
    if (!shared.length || shared.length > 2) continue;
    // link condition: the common neighbours of u and v are exactly the opposite corners of the shared faces
    const nu = new Set(fu.flatMap(t => others(u, t))), nvs = new Set(fv.flatMap(t => others(v, t)));
    let common = 0; for (const x of nu) if (x !== v && nvs.has(x)) common++;
    if (common !== shared.length) continue;
    const [, x, y, z] = best(u, v);
    // refuse collapses that flip a surviving triangle
    let flip = false;
    for (const t of [...fu, ...fv]) {
      if (shared.includes(t)) continue;
      const ids = [T[t * 3], T[t * 3 + 1], T[t * 3 + 2]];
      const [ox, oy, oz] = fn(t);
      const q = ids.map(id => (id === u || id === v ? [x, y, z] : [P[id * 3], P[id * 3 + 1], P[id * 3 + 2]]));
      const ux = q[1][0] - q[0][0], uy = q[1][1] - q[0][1], uz = q[1][2] - q[0][2], vx = q[2][0] - q[0][0], vy = q[2][1] - q[0][1], vz = q[2][2] - q[0][2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (nx * ox + ny * oy + nz * oz <= 0.05 * Math.hypot(nx, ny, nz) * Math.hypot(ox, oy, oz)) { flip = true; break; }
    }
    if (flip) continue;
    // collapse v into u
    const ex = P[v * 3] - P[u * 3], ey = P[v * 3 + 1] - P[u * 3 + 1], ez = P[v * 3 + 2] - P[u * 3 + 2], el = ex * ex + ey * ey + ez * ez || 1;
    const tt = Math.min(1, Math.max(0, ((x - P[u * 3]) * ex + (y - P[u * 3 + 1]) * ey + (z - P[u * 3 + 2]) * ez) / el));
    for (const [, size, d] of attrs) for (let s = 0; s < size; s++) d[u * size + s] += (d[v * size + s] - d[u * size + s]) * tt;
    P[u * 3] = x; P[u * 3 + 1] = y; P[u * 3 + 2] = z;
    qAdd(Qs[u], Qs[v]);
    for (const t of shared) { alive[t] = 0; live--; }
    for (const t of fv) if (alive[t]) { for (let k = 0; k < 3; k++) if (T[t * 3 + k] === v) T[t * 3 + k] = u; vf[u].push(t); }
    vf[v] = [];
    // only edges touching u changed (its position and quadric); v is gone
    stamp[u]++; stamp[v]++; locked[v] = 1;
    vf[u] = vf[u].filter(t => alive[t]);
    const ring = new Set(vf[u].flatMap(t => others(u, t)));
    for (const w of ring) pushEdge(u, w);
  }
  // compact
  const remap = new Int32Array(nv).fill(-1); let k = 0; const tris: number[] = [];
  for (let t = 0; t < nt; t++) if (alive[t]) for (let c = 0; c < 3; c++) { const id = T[t * 3 + c]; if (remap[id] < 0) remap[id] = k++; tris.push(remap[id]); }
  const outP = new Float32Array(k * 3);
  for (let i = 0; i < nv; i++) if (remap[i] >= 0) { outP[remap[i] * 3] = P[i * 3]; outP[remap[i] * 3 + 1] = P[i * 3 + 1]; outP[remap[i] * 3 + 2] = P[i * 3 + 2]; }
  const points: Record<string, Attribute> = { P: { size: 3, data: outP } };
  for (const [name, size, d] of attrs) { const o = new Float32Array(k * size); for (let i = 0; i < nv; i++) if (remap[i] >= 0) for (let s = 0; s < size; s++) o[remap[i] * size + s] = d[i * size + s]; points[name] = { size: size as Attribute['size'], data: o }; }
  const I = new Uint32Array(tris), p = polys(new Uint32Array(I.length / 3).fill(3), I);
  points.N = { size: 3, data: pointNormals(outP, p) };
  return { ...m, points, indices: I, polys: m.polys ? p : undefined, prims: {}, instances: undefined, detail: { ...m.detail, reducida: `${nt} → ${I.length / 3} triángulos` } };
}
