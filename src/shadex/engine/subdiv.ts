/**
 * Subdivision surfaces: Catmull-Clark (any polygons → quads) and Loop (triangles).
 * Positions are subdivided on the topology welded by position, so UV seams do not become creases;
 * UVs and colours are carried per corner (linear), so seams stay seams. Open borders and, optionally,
 * edges sharper than an angle follow the crease rules (they stay sharp).
 */
import type { Mesh } from './types';
import { facesOf, starts, faceInfo, buildMesh, triangulate } from './geo';

interface Topo {
  F: number; counts: Uint32Array; st: Uint32Array; vw: Uint32Array;   // polygon corners → welded vertex
  nv: number; pos: Float64Array;                                      // welded positions
  edge: Map<number, number>; ev: number[]; ef: number[][];            // edge id → its two welded vertices, its faces
  crease: Uint8Array;                                                 // per edge
}
const ek = (a: number, b: number) => (a < b ? a * 4294967296 + b : b * 4294967296 + a);

function topo(m: Mesh, creaseAngle: number): Topo {
  const p = facesOf(m), st = starts(p), P = m.points.P.data, np = P.length / 3;
  const map = new Map<string, number>(), wv = new Uint32Array(np), pos: number[] = [];
  for (let i = 0; i < np; i++) { const k = `${Math.round(P[i * 3] * 1e6)},${Math.round(P[i * 3 + 1] * 1e6)},${Math.round(P[i * 3 + 2] * 1e6)}`; let w = map.get(k); if (w === undefined) { w = pos.length / 3; map.set(k, w); pos.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); } wv[i] = w; }
  const vw = Uint32Array.from(p.verts, v => wv[v]);
  const edge = new Map<number, number>(), ev: number[] = [], ef: number[][] = [];
  for (let f = 0; f < p.counts.length; f++) for (let k = 0; k < p.counts[f]; k++) {
    const a = vw[st[f] + k], b = vw[st[f] + (k + 1) % p.counts[f]], key = ek(a, b);
    let e = edge.get(key); if (e === undefined) { e = ef.length; edge.set(key, e); ev.push(a, b); ef.push([]); }
    ef[e].push(f);
  }
  const crease = new Uint8Array(ef.length);
  const info = creaseAngle > 0 ? faceInfo(P, p) : null, cosA = Math.cos((creaseAngle * Math.PI) / 180);
  for (let e = 0; e < ef.length; e++) {
    if (ef[e].length !== 2) { crease[e] = 1; continue; }
    if (info) { const [f, g] = ef[e]; const d = info.normals[f * 3] * info.normals[g * 3] + info.normals[f * 3 + 1] * info.normals[g * 3 + 1] + info.normals[f * 3 + 2] * info.normals[g * 3 + 2]; if (d < cosA) crease[e] = 1; }
  }
  return { F: p.counts.length, counts: p.counts, st, vw, nv: pos.length / 3, pos: Float64Array.from(pos), edge, ev, ef, crease };
}
/** per welded vertex: its edges */
function vertexEdges(t: Topo): number[][] { const ve: number[][] = Array.from({ length: t.nv }, () => []); for (let e = 0; e < t.ef.length; e++) { ve[t.ev[e * 2]].push(e); ve[t.ev[e * 2 + 1]].push(e); } return ve; }
/** vertex rule shared by both schemes for creases: 0 crease edges → smooth, 2 → curve rule, else fixed */
function creaseRule(t: Topo, ve: number[][], v: number): { kind: 'smooth' | 'curve' | 'corner'; n: number[] } {
  const cr = ve[v].filter(e => t.crease[e]);
  if (cr.length === 0) return { kind: 'smooth', n: [] };
  if (cr.length === 2) return { kind: 'curve', n: cr.map(e => (t.ev[e * 2] === v ? t.ev[e * 2 + 1] : t.ev[e * 2])) };
  return { kind: 'corner', n: [] };
}

/** corner attributes (uv, Cd) of the input, by corner index */
function cornerAttrs(m: Mesh) {
  const p = facesOf(m), out: { name: string; size: number; data: Float64Array }[] = [];
  for (const name of ['uv', 'Cd']) { const a = m.points[name]; if (!a) continue; const d = new Float64Array(p.verts.length * a.size); for (let c = 0; c < p.verts.length; c++) for (let s = 0; s < a.size; s++) d[c * a.size + s] = a.data[p.verts[c] * a.size + s]; out.push({ name, size: a.size, data: d }); }
  return out;
}
/** build the output: each new corner = (vertex id in the new position array, its attribute values) */
function emit(posOut: number[], faces: { pos: number[]; attr: number[][] }[], attrSpec: { name: string; size: number }[], detail: Mesh['detail']): Mesh {
  const P: number[] = [], A: number[][] = attrSpec.map(() => []), ids = new Map<string, number>(), counts: number[] = [], verts: number[] = [];
  for (const f of faces) {
    counts.push(f.pos.length);
    for (let k = 0; k < f.pos.length; k++) {
      const vals = f.attr[k] ?? [];
      const key = `${f.pos[k]}|${vals.map(x => Math.round(x * 1e5)).join(',')}`;
      let id = ids.get(key);
      if (id === undefined) { id = P.length / 3; ids.set(key, id); P.push(posOut[f.pos[k] * 3], posOut[f.pos[k] * 3 + 1], posOut[f.pos[k] * 3 + 2]); let o = 0; attrSpec.forEach((s, i) => { A[i].push(...vals.slice(o, o + s.size)); o += s.size; }); }
      verts.push(id);
    }
  }
  const opts: Record<string, number[]> = {}; attrSpec.forEach((s, i) => (opts[s.name] = A[i]));
  return buildMesh(P, { counts: Uint32Array.from(counts), verts: Uint32Array.from(verts) }, { uv: opts.uv, Cd: opts.Cd, detail });
}

export function catmullClark(m: Mesh, creaseAngle = 0): Mesh {
  const t = topo(m, creaseAngle), ve = vertexEdges(t), V = t.pos, attrs = cornerAttrs(m);
  const nF = t.F, nE = t.ef.length;
  // new positions: [old vertices | edge points | face points]
  const out = new Float64Array((t.nv + nE + nF) * 3);
  const fp = (f: number) => (t.nv + nE + f) * 3, epI = (e: number) => (t.nv + e) * 3;
  for (let f = 0; f < nF; f++) { const n = t.counts[f]; for (let k = 0; k < n; k++) { const v = t.vw[t.st[f] + k]; for (let c = 0; c < 3; c++) out[fp(f) + c] += V[v * 3 + c] / n; } }
  for (let e = 0; e < nE; e++) {
    const a = t.ev[e * 2], b = t.ev[e * 2 + 1], o = epI(e);
    if (t.crease[e]) for (let c = 0; c < 3; c++) out[o + c] = (V[a * 3 + c] + V[b * 3 + c]) / 2;
    else { const [f, g] = t.ef[e]; for (let c = 0; c < 3; c++) out[o + c] = (V[a * 3 + c] + V[b * 3 + c] + out[fp(f) + c] + out[fp(g) + c]) / 4; }
  }
  // faces around each vertex
  const vf: number[][] = Array.from({ length: t.nv }, () => []);
  for (let f = 0; f < nF; f++) for (let k = 0; k < t.counts[f]; k++) vf[t.vw[t.st[f] + k]].push(f);
  for (let v = 0; v < t.nv; v++) {
    const r = creaseRule(t, ve, v), o = v * 3;
    if (r.kind === 'corner' || !ve[v].length) { for (let c = 0; c < 3; c++) out[o + c] = V[o + c]; continue; }
    if (r.kind === 'curve') { for (let c = 0; c < 3; c++) out[o + c] = V[o + c] * 0.75 + (V[r.n[0] * 3 + c] + V[r.n[1] * 3 + c]) * 0.125; continue; }
    const n = ve[v].length, fs = vf[v];
    for (let c = 0; c < 3; c++) {
      let Q = 0; for (const f of fs) Q += out[fp(f) + c]; Q /= fs.length;
      let R = 0; for (const e of ve[v]) R += (V[t.ev[e * 2] * 3 + c] + V[t.ev[e * 2 + 1] * 3 + c]) / 2; R /= n;
      out[o + c] = (Q + 2 * R + (n - 3) * V[o + c]) / n;
    }
  }
  // quads: (corner vertex, edge to next, face point, edge from previous)
  const faces: { pos: number[]; attr: number[][] }[] = [];
  for (let f = 0; f < nF; f++) {
    const n = t.counts[f], s = t.st[f];
    const avg = attrs.map(a => { const r = new Array(a.size).fill(0); for (let k = 0; k < n; k++) for (let q = 0; q < a.size; q++) r[q] += a.data[(s + k) * a.size + q] / n; return r; });
    for (let k = 0; k < n; k++) {
      const c = s + k, cn = s + (k + 1) % n, cp = s + (k + n - 1) % n;
      const v = t.vw[c], en = t.edge.get(ek(v, t.vw[cn]))!, ep = t.edge.get(ek(t.vw[cp], v))!;
      const at = (x: number) => attrs.flatMap(a => Array.from(a.data.subarray(x * a.size, x * a.size + a.size)));
      const mid = (x: number, y: number) => attrs.flatMap(a => Array.from({ length: a.size }, (_, q) => (a.data[x * a.size + q] + a.data[y * a.size + q]) / 2));
      faces.push({ pos: [v, t.nv + en, t.nv + nE + f, t.nv + ep], attr: [at(c), mid(c, cn), avg.flat(), mid(cp, c)] });
    }
  }
  return emit(Array.from(out), faces, attrs, { ...m.detail, subdivision: 'Catmull-Clark' });
}

export function loop(m: Mesh, creaseAngle = 0): Mesh {
  // Loop needs triangles: polygons are triangulated first
  const tri: Mesh = m.polys && m.polys.counts.some(c => c !== 3) ? { ...m, polys: { counts: new Uint32Array(m.indices.length / 3).fill(3), verts: m.indices } } : m;
  const t = topo(tri, creaseAngle), ve = vertexEdges(t), V = t.pos, attrs = cornerAttrs(tri), nE = t.ef.length;
  const out = new Float64Array((t.nv + nE) * 3);
  // the vertex opposite edge e in face f
  const opp = (f: number, e: number) => { for (let k = 0; k < 3; k++) { const v = t.vw[t.st[f] + k]; if (v !== t.ev[e * 2] && v !== t.ev[e * 2 + 1]) return v; } return t.ev[e * 2]; };
  for (let e = 0; e < nE; e++) {
    const a = t.ev[e * 2], b = t.ev[e * 2 + 1], o = (t.nv + e) * 3;
    if (t.crease[e]) for (let c = 0; c < 3; c++) out[o + c] = (V[a * 3 + c] + V[b * 3 + c]) / 2;
    else { const c1 = opp(t.ef[e][0], e), c2 = opp(t.ef[e][1], e); for (let c = 0; c < 3; c++) out[o + c] = (V[a * 3 + c] + V[b * 3 + c]) * 0.375 + (V[c1 * 3 + c] + V[c2 * 3 + c]) * 0.125; }
  }
  for (let v = 0; v < t.nv; v++) {
    const r = creaseRule(t, ve, v), o = v * 3;
    if (r.kind === 'corner' || !ve[v].length) { for (let c = 0; c < 3; c++) out[o + c] = V[o + c]; continue; }
    if (r.kind === 'curve') { for (let c = 0; c < 3; c++) out[o + c] = V[o + c] * 0.75 + (V[r.n[0] * 3 + c] + V[r.n[1] * 3 + c]) * 0.125; continue; }
    const n = ve[v].length, beta = n === 3 ? 3 / 16 : 3 / (8 * n);
    for (let c = 0; c < 3; c++) { let s = 0; for (const e of ve[v]) s += V[(t.ev[e * 2] === v ? t.ev[e * 2 + 1] : t.ev[e * 2]) * 3 + c]; out[o + c] = V[o + c] * (1 - n * beta) + s * beta; }
  }
  const faces: { pos: number[]; attr: number[][] }[] = [];
  for (let f = 0; f < t.F; f++) {
    const s = t.st[f], c = [s, s + 1, s + 2], v = c.map(x => t.vw[x]);
    const e = [0, 1, 2].map(k => t.nv + t.edge.get(ek(v[k], v[(k + 1) % 3]))!);
    const at = (x: number) => attrs.flatMap(a => Array.from(a.data.subarray(x * a.size, x * a.size + a.size)));
    const mid = (x: number, y: number) => attrs.flatMap(a => Array.from({ length: a.size }, (_, q) => (a.data[x * a.size + q] + a.data[y * a.size + q]) / 2));
    const m01 = mid(c[0], c[1]), m12 = mid(c[1], c[2]), m20 = mid(c[2], c[0]);
    faces.push({ pos: [v[0], e[0], e[2]], attr: [at(c[0]), m01, m20] }, { pos: [e[0], v[1], e[1]], attr: [m01, at(c[1]), m12] }, { pos: [e[2], e[1], v[2]], attr: [m20, m12, at(c[2])] }, { pos: [e[0], e[1], e[2]], attr: [m01, m12, m20] });
  }
  return emit(Array.from(out), faces, attrs, { ...m.detail, subdivision: 'Loop' });
}
export const _tri = triangulate;
