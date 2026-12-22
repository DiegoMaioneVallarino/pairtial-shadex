/**
 * Field → mesh, and mesh operators.
 * Surfacing uses Surface Nets, the dual variant of Marching Cubes: one vertex per cell the surface crosses
 * (the mean of the edge crossings), and one quad per crossed grid edge. No case tables, closed and
 * consistently oriented output, smoother and lighter than classic Marching Cubes at the same resolution.
 * Normals come from the field gradient (central differences), not from the triangles.
 */
import { toJS, resetExprTable, P, type FieldFn } from './expr';
import type { Attribute, FieldValue, Mesh } from './types';

export interface SurfaceOptions {
  /** cells per axis */
  resolution: number;
  /** half size of the sampled cube (centred at the origin) */
  extent: number;
  /** close the surface where it leaves the cube (intersect with the cube) */
  close: boolean;
  signal?: AbortSignal;
  progress?: (f: number) => void;
}

const yieldNow = () => new Promise<void>(r => setTimeout(r, 0));

export function compileField(f: FieldValue): FieldFn {
  const fn = toJS(f.at(P));
  resetExprTable();   // the interned nodes are no longer needed once compiled
  return fn;
}

export async function surfaceNets(field: FieldValue, o: SurfaceOptions): Promise<Mesh> {
  const raw = compileField(field);
  const N = Math.max(4, Math.min(256, Math.round(o.resolution)));
  const B = o.extent, h = (2 * B) / N, inset = B - h * 0.5;
  const fn: FieldFn = o.close
    ? (x, y, z) => { const d = raw(x, y, z); const qx = Math.abs(x) - inset, qy = Math.abs(y) - inset, qz = Math.abs(z) - inset; const box = Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0); return Math.max(d, box); }
    : raw;
  const S = N + 1;                                         // samples per axis
  const vals = new Float32Array(S * S * S);
  const at = (i: number, j: number, k: number) => vals[i + S * (j + S * k)];
  for (let k = 0; k < S; k++) {
    const z = -B + k * h;
    for (let j = 0; j < S; j++) { const y = -B + j * h; let idx = S * (j + S * k); for (let i = 0; i < S; i++) vals[idx++] = fn(-B + i * h, y, z); }
    if ((k & 7) === 7) { o.progress?.((k / S) * 0.6); if (o.signal?.aborted) throw new Error('Cancelado'); await yieldNow(); }
  }
  for (let q = 0; q < vals.length; q++) if (!isFinite(vals[q])) vals[q] = 1e3;   // numerical safety: a NaN never becomes geometry
  // one vertex per crossed cell
  const cellVert = new Int32Array(N * N * N).fill(-1);
  const pos: number[] = [];
  const CORNERS = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const cv = new Float64Array(8);
  for (let k = 0; k < N; k++) {
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      let mask = 0;
      for (let c = 0; c < 8; c++) { const [a, b, d] = CORNERS[c]; cv[c] = at(i + a, j + b, k + d); if (cv[c] < 0) mask |= 1 << c; }
      if (mask === 0 || mask === 255) continue;
      let sx = 0, sy = 0, sz = 0, cnt = 0;
      for (const [e0, e1] of EDGES) {
        const a = cv[e0], b = cv[e1];
        if ((a < 0) === (b < 0)) continue;
        const t = a / (a - b), A = CORNERS[e0], Bc = CORNERS[e1];
        sx += A[0] + (Bc[0] - A[0]) * t; sy += A[1] + (Bc[1] - A[1]) * t; sz += A[2] + (Bc[2] - A[2]) * t; cnt++;
      }
      cellVert[i + N * (j + N * k)] = pos.length / 3;
      pos.push(-B + (i + sx / cnt) * h, -B + (j + sy / cnt) * h, -B + (k + sz / cnt) * h);
    }
    if ((k & 15) === 15) { o.progress?.(0.6 + (k / N) * 0.25); if (o.signal?.aborted) throw new Error('Cancelado'); await yieldNow(); }
  }
  // one quad per crossed edge, wound so the front faces outwards (towards positive distance)
  const idx: number[] = [];
  const cell = (i: number, j: number, k: number) => cellVert[i + N * (j + N * k)];
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    // split along the shorter diagonal
    const d02 = dist2(pos, a, c), d13 = dist2(pos, b, d);
    const tri = d02 <= d13 ? [a, b, c, a, c, d] : [a, b, d, b, c, d];
    if (flip) for (let q = 0; q < 6; q += 3) { const t = tri[q + 1]; tri[q + 1] = tri[q + 2]; tri[q + 2] = t; }
    idx.push(...tri);
  };
  for (let k = 0; k < S; k++) for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const v0 = at(i, j, k), inside = v0 < 0;
    if (i < N && j > 0 && k > 0 && j < N && k < N && inside !== (at(i + 1, j, k) < 0))   // edge along x
      quad(cell(i, j - 1, k - 1), cell(i, j, k - 1), cell(i, j, k), cell(i, j - 1, k), !inside);
    if (j < N && i > 0 && k > 0 && i < N && k < N && inside !== (at(i, j + 1, k) < 0))   // edge along y
      quad(cell(i - 1, j, k - 1), cell(i - 1, j, k), cell(i, j, k), cell(i, j, k - 1), !inside);
    if (k < N && i > 0 && j > 0 && i < N && j < N && inside !== (at(i, j, k + 1) < 0))   // edge along z
      quad(cell(i - 1, j - 1, k), cell(i, j - 1, k), cell(i, j, k), cell(i - 1, j, k), !inside);
  }
  o.progress?.(0.9);
  const P32 = new Float32Array(pos);
  const N32 = gradientNormals(fn, P32, h * 0.5);
  o.progress?.(1);
  return {
    kind: 'mesh', points: { P: { size: 3, data: P32 }, N: { size: 3, data: N32 } }, indices: new Uint32Array(idx), prims: {},
    detail: { resolution: N, extent: B, method: 'surface-nets' }, source: field,
  };
}
const dist2 = (p: number[], a: number, b: number) => (p[a * 3] - p[b * 3]) ** 2 + (p[a * 3 + 1] - p[b * 3 + 1]) ** 2 + (p[a * 3 + 2] - p[b * 3 + 2]) ** 2;

export function gradientNormals(fn: FieldFn, P32: Float32Array, e: number): Float32Array {
  const out = new Float32Array(P32.length);
  for (let v = 0; v < P32.length; v += 3) {
    const x = P32[v], y = P32[v + 1], z = P32[v + 2];
    let nx = fn(x + e, y, z) - fn(x - e, y, z), ny = fn(x, y + e, z) - fn(x, y - e, z), nz = fn(x, y, z + e) - fn(x, y, z - e);
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    out[v] = nx; out[v + 1] = ny; out[v + 2] = nz;
  }
  return out;
}
/** area-weighted face normals averaged per point (after the shape changed, e.g. smoothing) */
export function faceNormals(P32: Float32Array, ind: Uint32Array): Float32Array {
  const out = new Float32Array(P32.length);
  for (let t = 0; t < ind.length; t += 3) {
    const a = ind[t] * 3, b = ind[t + 1] * 3, c = ind[t + 2] * 3;
    const ux = P32[b] - P32[a], uy = P32[b + 1] - P32[a + 1], uz = P32[b + 2] - P32[a + 2];
    const vx = P32[c] - P32[a], vy = P32[c + 1] - P32[a + 1], vz = P32[c + 2] - P32[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const q of [a, b, c]) { out[q] += nx; out[q + 1] += ny; out[q + 2] += nz; }
  }
  for (let v = 0; v < out.length; v += 3) { const l = Math.hypot(out[v], out[v + 1], out[v + 2]) || 1; out[v] /= l; out[v + 1] /= l; out[v + 2] /= l; }
  return out;
}

/** Taubin smoothing (λ|μ): smooths without the shrinking of plain Laplacian smoothing */
export function taubin(m: Mesh, iterations: number, lambda = 0.5, mu = -0.53): Mesh {
  const n = m.points.P.data.length / 3;
  const nb: Set<number>[] = Array.from({ length: n }, () => new Set());
  const I = m.indices;
  for (let t = 0; t < I.length; t += 3) { const a = I[t], b = I[t + 1], c = I[t + 2]; nb[a].add(b).add(c); nb[b].add(a).add(c); nb[c].add(a).add(b); }
  let p = new Float32Array(m.points.P.data);
  const step = (f: number) => {
    const q = new Float32Array(p.length);
    for (let v = 0; v < n; v++) {
      let sx = 0, sy = 0, sz = 0; const s = nb[v];
      if (!s.size) { q[v * 3] = p[v * 3]; q[v * 3 + 1] = p[v * 3 + 1]; q[v * 3 + 2] = p[v * 3 + 2]; continue; }
      for (const u of s) { sx += p[u * 3]; sy += p[u * 3 + 1]; sz += p[u * 3 + 2]; }
      const k = 1 / s.size;
      q[v * 3] = p[v * 3] + f * (sx * k - p[v * 3]); q[v * 3 + 1] = p[v * 3 + 1] + f * (sy * k - p[v * 3 + 1]); q[v * 3 + 2] = p[v * 3 + 2] + f * (sz * k - p[v * 3 + 2]);
    }
    p = q;
  };
  for (let i = 0; i < iterations; i++) { step(lambda); step(mu); }
  return { ...m, points: { ...m.points, P: { size: 3, data: p }, N: { size: 3, data: faceNormals(p, m.indices) } } };
}

/* checks used by tests and by the editor's diagnostics ---------------------------------------- */
export interface MeshReport { points: number; triangles: number; nan: boolean; boundaryEdges: number; nonManifoldEdges: number; volume: number; degenerate: number }
export function inspectMesh(m: Mesh): MeshReport {
  const p = m.points.P.data, I = m.indices;
  const edges = new Map<number, number>();
  let volume = 0, degenerate = 0;
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t], b = I[t + 1], c = I[t + 2];
    if (a === b || b === c || a === c) degenerate++;
    for (const [u, v] of [[a, b], [b, c], [c, a]]) { const k = u < v ? u * 4294967296 + v : v * 4294967296 + u; edges.set(k, (edges.get(k) ?? 0) + 1); }
    const ax = p[a * 3], ay = p[a * 3 + 1], az = p[a * 3 + 2], bx = p[b * 3], by = p[b * 3 + 1], bz = p[b * 3 + 2], cx = p[c * 3], cy = p[c * 3 + 1], cz = p[c * 3 + 2];
    volume += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
  }
  let boundary = 0, nonManifold = 0;
  for (const c of edges.values()) { if (c === 1) boundary++; else if (c > 2) nonManifold++; }
  let nan = false;
  for (const a of Object.values(m.points)) for (let i = 0; i < a.data.length; i++) if (!isFinite(a.data[i])) { nan = true; break; }
  return { points: p.length / 3, triangles: I.length / 3, nan, boundaryEdges: boundary, nonManifoldEdges: nonManifold, volume, degenerate };
}
export const attr = (size: Attribute['size'], data: Float32Array): Attribute => ({ size, data });
