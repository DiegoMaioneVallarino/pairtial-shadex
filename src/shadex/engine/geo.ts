/**
 * Polygon geometry: faces of any size with point / primitive / detail attributes.
 * A Mesh always carries its triangulation (`indices`, what is drawn and exported); when it also has
 * `polys`, primitive attributes and groups are per polygon and the editing operators work on polygons.
 */
import type { Attribute, Mesh, Polys } from './types';

export type V3 = [number, number, number];
export const polys = (counts: ArrayLike<number>, verts: ArrayLike<number>): Polys => ({ counts: Uint32Array.from(counts), verts: Uint32Array.from(verts) });
/** polygons of a mesh: its own, or its triangles seen as 3-gons */
export function facesOf(m: Mesh): Polys {
  if (m.polys) return m.polys;
  return { counts: new Uint32Array(m.indices.length / 3).fill(3), verts: m.indices };
}
export function starts(p: Polys): Uint32Array { const s = new Uint32Array(p.counts.length); let o = 0; for (let f = 0; f < p.counts.length; f++) { s[f] = o; o += p.counts[f]; } return s; }
export const faceCount = (m: Mesh) => (m.polys ? m.polys.counts.length : m.indices.length / 3);

const pt = (P: ArrayLike<number>, i: number): V3 => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
/** Newell normal of a polygon (unnormalised: its length is twice the area) */
export function newell(P: ArrayLike<number>, vs: ArrayLike<number>, o: number, n: number): V3 {
  let x = 0, y = 0, z = 0;
  for (let k = 0; k < n; k++) {
    const a = vs[o + k] * 3, b = vs[o + ((k + 1) % n)] * 3;
    x += (P[a + 1] - P[b + 1]) * (P[a + 2] + P[b + 2]); y += (P[a + 2] - P[b + 2]) * (P[a] + P[b]); z += (P[a] - P[b]) * (P[a + 1] + P[b + 1]);
  }
  return [x, y, z];
}
export interface FaceInfo { normals: Float32Array; centroids: Float32Array; areas: Float32Array }
export function faceInfo(P: ArrayLike<number>, p: Polys): FaceInfo {
  const F = p.counts.length, st = starts(p);
  const normals = new Float32Array(F * 3), centroids = new Float32Array(F * 3), areas = new Float32Array(F);
  for (let f = 0; f < F; f++) {
    const n = p.counts[f], o = st[f], nv = newell(P, p.verts, o, n), l = Math.hypot(nv[0], nv[1], nv[2]);
    areas[f] = l / 2;
    normals[f * 3] = nv[0] / (l || 1); normals[f * 3 + 1] = nv[1] / (l || 1); normals[f * 3 + 2] = nv[2] / (l || 1);
    let cx = 0, cy = 0, cz = 0; for (let k = 0; k < n; k++) { const v = p.verts[o + k] * 3; cx += P[v]; cy += P[v + 1]; cz += P[v + 2]; }
    centroids[f * 3] = cx / n; centroids[f * 3 + 1] = cy / n; centroids[f * 3 + 2] = cz / n;
  }
  return { normals, centroids, areas };
}

/** triangulate polygons: quads by the shorter diagonal, larger polygons by ear clipping in their own plane */
export function triangulate(P: ArrayLike<number>, p: Polys): Uint32Array {
  const out: number[] = [], st = starts(p);
  for (let f = 0; f < p.counts.length; f++) {
    const n = p.counts[f], o = st[f], v = (k: number) => p.verts[o + k];
    if (n < 3) continue;
    if (n === 3) { out.push(v(0), v(1), v(2)); continue; }
    if (n === 4) {
      const d02 = d2(P, v(0), v(2)), d13 = d2(P, v(1), v(3));
      if (d02 <= d13) out.push(v(0), v(1), v(2), v(0), v(2), v(3)); else out.push(v(0), v(1), v(3), v(1), v(2), v(3));
      continue;
    }
    earClip(P, p.verts, o, n, out);
  }
  return new Uint32Array(out);
}
const d2 = (P: ArrayLike<number>, a: number, b: number) => (P[a * 3] - P[b * 3]) ** 2 + (P[a * 3 + 1] - P[b * 3 + 1]) ** 2 + (P[a * 3 + 2] - P[b * 3 + 2]) ** 2;
function earClip(P: ArrayLike<number>, vs: ArrayLike<number>, o: number, n: number, out: number[]) {
  const nv = newell(P, vs, o, n);
  // project onto the plane where the normal is largest
  const ax = Math.abs(nv[0]) > Math.abs(nv[1]) ? (Math.abs(nv[0]) > Math.abs(nv[2]) ? 0 : 2) : (Math.abs(nv[1]) > Math.abs(nv[2]) ? 1 : 2);
  const [u, w] = ax === 0 ? [1, 2] : ax === 1 ? [2, 0] : [0, 1];
  const s = Math.sign(nv[ax]) || 1;
  const idx = Array.from({ length: n }, (_, k) => vs[o + k]);
  const X = (i: number) => P[i * 3 + u], Y = (i: number) => P[i * 3 + w];
  const cross = (a: number, b: number, c: number) => ((X(b) - X(a)) * (Y(c) - Y(a)) - (Y(b) - Y(a)) * (X(c) - X(a))) * s;
  const inside = (p: number, a: number, b: number, c: number) => cross(a, b, p) >= 0 && cross(b, c, p) >= 0 && cross(c, a, p) >= 0;
  let guard = 0;
  while (idx.length > 3 && guard++ < n * n) {
    let cut = false;
    for (let k = 0; k < idx.length; k++) {
      const a = idx[(k + idx.length - 1) % idx.length], b = idx[k], c = idx[(k + 1) % idx.length];
      if (cross(a, b, c) <= 0) continue;
      if (idx.some(q => q !== a && q !== b && q !== c && inside(q, a, b, c))) continue;
      out.push(a, b, c); idx.splice(k, 1); cut = true; break;
    }
    if (!cut) break;
  }
  for (let k = 1; k + 1 < idx.length; k++) out.push(idx[0], idx[k], idx[k + 1]);   // whatever is left (degenerate input): fan
}

/** point normals averaged from the faces around each point (area weighted) */
export function pointNormals(P: ArrayLike<number>, p: Polys): Float32Array {
  const N = new Float32Array(P.length), st = starts(p);
  for (let f = 0; f < p.counts.length; f++) {
    const nv = newell(P, p.verts, st[f], p.counts[f]);
    for (let k = 0; k < p.counts[f]; k++) { const v = p.verts[st[f] + k] * 3; N[v] += nv[0]; N[v + 1] += nv[1]; N[v + 2] += nv[2]; }
  }
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
  return N;
}

export interface BuildOptions { uv?: ArrayLike<number>; Cd?: ArrayLike<number>; N?: ArrayLike<number>; prims?: Record<string, Attribute>; points?: Record<string, Attribute>; detail?: Mesh['detail'] }
/** a polygon mesh with triangulation and normals */
export function buildMesh(P: ArrayLike<number>, p: Polys, o: BuildOptions = {}): Mesh {
  const P32 = Float32Array.from(P);
  const pts: Record<string, Attribute> = { ...(o.points ?? {}), P: { size: 3, data: P32 }, N: { size: 3, data: o.N ? Float32Array.from(o.N) : pointNormals(P32, p) } };
  if (o.uv) pts.uv = { size: 2, data: Float32Array.from(o.uv) };
  if (o.Cd) pts.Cd = { size: 3, data: Float32Array.from(o.Cd) };
  return { kind: 'mesh', points: pts, polys: p, indices: triangulate(P32, p), prims: o.prims ?? {}, detail: o.detail ?? {} };
}
/** re-derive triangulation (and optionally normals) after points moved or polygons changed */
export function retopo(m: Mesh, normals = true): Mesh {
  const p = facesOf(m);
  const P = m.points.P.data;
  return { ...m, indices: m.polys ? triangulate(P, p) : m.indices, points: normals ? { ...m.points, N: { size: 3, data: pointNormals(P, p) } } : m.points };
}

/**
 * Split points so that corners with different keys get their own point (for hard edges and UV seams).
 * Returns the new mesh and, for every corner, the new point index.
 */
export function splitPoints(m: Mesh, key: (face: number, corner: number, point: number) => string | number): { mesh: Mesh; cornerPoint: Uint32Array; oldOf: Uint32Array } {
  const p = facesOf(m), st = starts(p);
  const map = new Map<string, number>(), oldOf: number[] = [], cornerPoint = new Uint32Array(p.verts.length);
  for (let f = 0; f < p.counts.length; f++) for (let k = 0; k < p.counts[f]; k++) {
    const c = st[f] + k, v = p.verts[c], kk = `${v}|${key(f, k, v)}`;
    let id = map.get(kk);
    if (id === undefined) { id = oldOf.length; map.set(kk, id); oldOf.push(v); }
    cornerPoint[c] = id;
  }
  const old = Uint32Array.from(oldOf);
  const points: Record<string, Attribute> = {};
  for (const [name, a] of Object.entries(m.points)) {
    const d = new Float32Array(old.length * a.size);
    for (let i = 0; i < old.length; i++) for (let s = 0; s < a.size; s++) d[i * a.size + s] = a.data[old[i] * a.size + s];
    points[name] = { size: a.size, data: d };
  }
  const np: Polys = { counts: p.counts, verts: cornerPoint };
  const mesh: Mesh = { ...m, points, polys: m.polys ? np : undefined, indices: m.polys ? triangulate(points.P.data, np) : cornerPoint.slice(), instances: undefined };
  return { mesh, cornerPoint, oldOf: old };
}

/** join meshes (polygons kept when any part has them; missing attributes filled with defaults) */
export function mergeMeshes(ms: Mesh[]): Mesh {
  const anyPolys = ms.some(m => m.polys);
  const names = new Map<string, number>();
  for (const m of ms) for (const [k, a] of Object.entries(m.points)) names.set(k, a.size);
  const primNames = new Map<string, number>();
  for (const m of ms) for (const [k, a] of Object.entries(m.prims)) primNames.set(k, a.size);
  const np = ms.reduce((s, m) => s + m.points.P.data.length / 3, 0);
  const points: Record<string, Attribute> = {};
  for (const [k, size] of names) points[k] = { size: size as Attribute['size'], data: new Float32Array(np * size).fill(k === 'Cd' ? 1 : 0) };
  const counts: number[] = [], verts: number[] = [], tris: number[] = [];
  const fc = ms.reduce((s, m) => s + (anyPolys ? facesOf(m).counts.length : m.indices.length / 3), 0);
  const prims: Record<string, Attribute> = {};
  for (const [k, size] of primNames) prims[k] = { size: size as Attribute['size'], data: new Float32Array(fc * size) };
  let po = 0, fo = 0;
  for (const m of ms) {
    const n = m.points.P.data.length / 3;
    for (const [k, a] of Object.entries(m.points)) points[k].data.set(a.data, po * a.size);
    const f = anyPolys ? facesOf(m) : null;
    if (f) { for (const c of f.counts) counts.push(c); for (const v of f.verts) verts.push(v + po); }
    for (const v of m.indices) tris.push(v + po);
    const mf = anyPolys ? f!.counts.length : m.indices.length / 3;
    for (const [k, a] of Object.entries(m.prims)) if (a.data.length === mf * a.size) prims[k].data.set(a.data, fo * a.size);
    po += n; fo += mf;
  }
  return { kind: 'mesh', points, indices: new Uint32Array(tris), polys: anyPolys ? polys(counts, verts) : undefined, prims, detail: { ...ms[0].detail, parts: ms.length }, source: ms[0].source };
}

/** groups are 0/1 attributes named grupo:<name> on points or primitives */
export const GROUP = (name: string) => `grupo:${name}`;
export function groupMask(m: Mesh, level: 'puntos' | 'caras', name: string | undefined | null): Uint8Array | null {
  if (!name) return null;
  const a = (level === 'puntos' ? m.points : m.prims)[GROUP(name)];
  if (!a) return null;
  return Uint8Array.from(a.data, x => (x > 0.5 ? 1 : 0));
}
/** points touched by the faces of a face group */
export function pointsOfFaces(m: Mesh, faceMask: Uint8Array): Uint8Array {
  const p = facesOf(m), st = starts(p), out = new Uint8Array(m.points.P.data.length / 3);
  for (let f = 0; f < p.counts.length; f++) if (faceMask[f]) for (let k = 0; k < p.counts[f]; k++) out[p.verts[st[f] + k]] = 1;
  return out;
}
export function eulerCharacteristic(m: Mesh): number {
  const p = facesOf(m), st = starts(p), edges = new Set<number>();
  for (let f = 0; f < p.counts.length; f++) for (let k = 0; k < p.counts[f]; k++) { const a = p.verts[st[f] + k], b = p.verts[st[f] + ((k + 1) % p.counts[f])]; edges.add(a < b ? a * 4294967296 + b : b * 4294967296 + a); }
  return m.points.P.data.length / 3 - edges.size + p.counts.length;
}
export const vecOf = pt;
