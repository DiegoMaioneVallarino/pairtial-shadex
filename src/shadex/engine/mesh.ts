/**
 * Field → mesh, and mesh operators.
 * Surfacing uses Surface Nets, the dual variant of Marching Cubes: one vertex per cell the surface crosses
 * (the mean of the edge crossings), and one quad per crossed grid edge. No case tables, closed and
 * consistently oriented output, smoother and lighter than classic Marching Cubes at the same resolution.
 * Normals come from the field gradient (central differences), not from the triangles.
 */
import { toJS, toJSVec, resetExprTable, P, type FieldFn, type VecFn } from './expr';
import type { Attribute, FieldValue, VFieldValue, Mesh } from './types';

export interface SurfaceOptions {
  /** cells per axis */
  resolution: number;
  /** half size of the sampled cube (centred at the origin) */
  extent: number;
  /** close the surface where it leaves the cube (intersect with the cube) */
  close: boolean;
  /** time at which animated fields are frozen */
  time?: number;
  /** skip the detailed sampling of blocks the surface cannot cross (same mesh, fewer evaluations) */
  adaptive?: boolean;
  /** the surface is where the value crosses this level */
  iso?: number;
  signal?: AbortSignal;
  progress?: (f: number) => void;
}

const yieldNow = () => new Promise<void>(r => setTimeout(r, 0));

export function compileField(f: FieldValue): FieldFn {
  const fn = toJS(f.at(P));
  resetExprTable();   // the interned nodes are no longer needed once compiled
  return fn;
}
export function compileVField(f: VFieldValue): VecFn {
  const fn = toJSVec(f.at(P));
  resetExprTable();
  return fn;
}
/** a field closed by the sampling cube: max(d, box) */
export function closedIn(fn: FieldFn, inset: number): FieldFn {
  return (x, y, z, t) => { const d = fn(x, y, z, t); const qx = Math.abs(x) - inset, qy = Math.abs(y) - inset, qz = Math.abs(z) - inset; const box = Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0); return Math.max(d, box); };
}

export interface SampleStats { evaluations: number; full: number; skippedBlocks: number; blocks: number }
/**
 * Values on the (N+1)³ lattice of [-B,B]³. Adaptive: blocks of 4 cells are first judged from their corners;
 * when all eight have the same sign and are farther from zero than the block diagonal (×1.25, for fields
 * that are not exact distances), the surface cannot cross the block and its inside is interpolated instead
 * of evaluated. The extracted mesh is the same as with full sampling (tested).
 */
export async function sampleLattice(fn: FieldFn, N: number, B: number, o: { time?: number; adaptive?: boolean; iso?: number; signal?: AbortSignal; progress?: (f: number) => void; span?: [number, number] } = {}): Promise<{ vals: Float32Array; stats: SampleStats }> {
  const S = N + 1, h = (2 * B) / N, t = o.time ?? 0, iso = o.iso ?? 0;
  const vals = new Float32Array(S * S * S);
  const [p0, p1] = o.span ?? [0, 1];
  const prog = (f: number) => o.progress?.(p0 + (p1 - p0) * f);
  const ev = (i: number, j: number, k: number) => { const v = fn(-B + i * h, -B + j * h, -B + k * h, t) - iso; return isFinite(v) ? v : 1e3; };
  let evaluations = 0;
  if (!o.adaptive || N < 16) {
    for (let k = 0; k < S; k++) {
      for (let j = 0; j < S; j++) { let idx = S * (j + S * k); for (let i = 0; i < S; i++) vals[idx++] = ev(i, j, k); }
      evaluations += S * S;
      if ((k & 7) === 7) { prog(k / S); if (o.signal?.aborted) throw new Error('Cancelado'); await yieldNow(); }
    }
    return { vals, stats: { evaluations, full: S * S * S, skippedBlocks: 0, blocks: 0 } };
  }
  const BS = 4;
  const cs: number[] = []; for (let c = 0; c < N; c += BS) cs.push(c); cs.push(N);
  const C = cs.length;
  const coarse = new Float32Array(C * C * C);
  for (let k = 0; k < C; k++) for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) coarse[i + C * (j + C * k)] = ev(cs[i], cs[j], cs[k]);
  evaluations += C * C * C;
  const nb = C - 1, skip = new Uint8Array(nb * nb * nb);
  let skipped = 0;
  for (let bk = 0; bk < nb; bk++) for (let bj = 0; bj < nb; bj++) for (let bi = 0; bi < nb; bi++) {
    const dx = cs[bi + 1] - cs[bi], dy = cs[bj + 1] - cs[bj], dz = cs[bk + 1] - cs[bk];
    const margin = Math.hypot(dx, dy, dz) * h * 1.25;
    let pos = 0, neg = 0, near = false;
    for (let c = 0; c < 8; c++) {
      const v = coarse[(bi + (c & 1)) + C * ((bj + ((c >> 1) & 1)) + C * (bk + (c >> 2)))];
      if (v < 0) neg++; else pos++;
      if (Math.abs(v) <= margin) near = true;
    }
    if (!near && (pos === 8 || neg === 8)) { skip[bi + nb * (bj + nb * bk)] = 1; skipped++; }
  }
  // pass 1: interpolate skipped blocks (their sign is certain)
  for (let bk = 0; bk < nb; bk++) for (let bj = 0; bj < nb; bj++) for (let bi = 0; bi < nb; bi++) {
    if (!skip[bi + nb * (bj + nb * bk)]) continue;
    const c = (a: number, b: number, d: number) => coarse[(bi + a) + C * ((bj + b) + C * (bk + d))];
    const x0 = cs[bi], x1 = cs[bi + 1], y0 = cs[bj], y1 = cs[bj + 1], z0 = cs[bk], z1 = cs[bk + 1];
    for (let k = z0; k <= z1; k++) { const w = (k - z0) / (z1 - z0); for (let j = y0; j <= y1; j++) { const v = (j - y0) / (y1 - y0); for (let i = x0; i <= x1; i++) { const u = (i - x0) / (x1 - x0);
      vals[i + S * (j + S * k)] = (1 - w) * ((1 - v) * ((1 - u) * c(0, 0, 0) + u * c(1, 0, 0)) + v * ((1 - u) * c(0, 1, 0) + u * c(1, 1, 0))) + w * ((1 - v) * ((1 - u) * c(0, 0, 1) + u * c(1, 0, 1)) + v * ((1 - u) * c(0, 1, 1) + u * c(1, 1, 1)));
    } } }
  }
  // pass 2: evaluate every other block exactly (faces included, so shared faces end up exact)
  let done = 0;
  for (let bk = 0; bk < nb; bk++) {
    for (let bj = 0; bj < nb; bj++) for (let bi = 0; bi < nb; bi++) {
      if (skip[bi + nb * (bj + nb * bk)]) continue;
      for (let k = cs[bk]; k <= cs[bk + 1]; k++) for (let j = cs[bj]; j <= cs[bj + 1]; j++) for (let i = cs[bi]; i <= cs[bi + 1]; i++) { vals[i + S * (j + S * k)] = ev(i, j, k); evaluations++; }
    }
    done++;
    prog(done / nb);
    if (o.signal?.aborted) throw new Error('Cancelado');
    await yieldNow();
  }
  return { vals, stats: { evaluations, full: S * S * S, skippedBlocks: skipped, blocks: nb * nb * nb } };
}

export async function surfaceNets(field: FieldValue, o: SurfaceOptions): Promise<Mesh> {
  const raw = compileField(field);
  const N = Math.max(4, Math.min(256, Math.round(o.resolution)));
  const B = o.extent, h = (2 * B) / N;
  const fn: FieldFn = o.close ? closedIn(raw, B - h * 0.5) : raw;
  const { vals, stats } = await sampleLattice(fn, N, B, { time: o.time, adaptive: o.adaptive, iso: o.iso, signal: o.signal, progress: o.progress, span: [0, 0.6] });
  const t = o.time ?? 0, iso = o.iso ?? 0;
  const m = await extractSurface(vals, N, B, (x, y, z) => fn(x, y, z, t) - iso, o);
  m.source = field;
  m.detail = { ...m.detail, evaluations: stats.evaluations, fullEvaluations: stats.full, time: t };
  return m;
}

/** Surface Nets over a sampled lattice; `fn` (optional) gives gradient normals, else lattice differences */
export async function extractSurface(vals: Float32Array, N: number, B: number, fn: FieldFn | null, o: { signal?: AbortSignal; progress?: (f: number) => void } = {}): Promise<Mesh> {
  const S = N + 1, h = (2 * B) / N;
  const at = (i: number, j: number, k: number) => vals[i + S * (j + S * k)];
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
  // one quad per crossed edge, wound so the front faces outwards (towards positive values)
  const idx: number[] = [], quadVerts: number[] = [];
  const cell = (i: number, j: number, k: number) => cellVert[i + N * (j + N * k)];
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    const d02 = dist2(pos, a, c), d13 = dist2(pos, b, d);
    const tri = d02 <= d13 ? [a, b, c, a, c, d] : [a, b, d, b, c, d];
    if (flip) for (let q = 0; q < 6; q += 3) { const t = tri[q + 1]; tri[q + 1] = tri[q + 2]; tri[q + 2] = t; }
    idx.push(...tri);
    quadVerts.push(...(flip ? [a, d, c, b] : [a, b, c, d]));
  };
  for (let k = 0; k < S; k++) for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const inside = at(i, j, k) < 0;
    if (i < N && j > 0 && k > 0 && j < N && k < N && inside !== (at(i + 1, j, k) < 0)) quad(cell(i, j - 1, k - 1), cell(i, j, k - 1), cell(i, j, k), cell(i, j - 1, k), !inside);
    if (j < N && i > 0 && k > 0 && i < N && k < N && inside !== (at(i, j + 1, k) < 0)) quad(cell(i - 1, j, k - 1), cell(i - 1, j, k), cell(i, j, k), cell(i, j, k - 1), !inside);
    if (k < N && i > 0 && j > 0 && i < N && j < N && inside !== (at(i, j, k + 1) < 0)) quad(cell(i - 1, j - 1, k), cell(i, j - 1, k), cell(i, j, k), cell(i - 1, j, k), !inside);
  }
  o.progress?.(0.9);
  const P32 = new Float32Array(pos);
  const N32 = fn ? gradientNormals(fn, P32, h * 0.5) : gradientNormals(latticeSampler(vals, N, B), P32, h * 0.75);
  o.progress?.(1);
  return { kind: 'mesh', points: { P: { size: 3, data: P32 }, N: { size: 3, data: N32 } }, indices: new Uint32Array(idx), polys: { counts: new Uint32Array(quadVerts.length / 4).fill(4), verts: new Uint32Array(quadVerts) }, prims: {}, detail: { resolution: N, extent: B, method: 'surface-nets' } };
}
/** trilinear interpolation of a lattice (clamped at the borders) */
export function latticeSampler(vals: Float32Array, N: number, B: number, comps = 1, comp = 0): FieldFn {
  const S = N + 1, h = (2 * B) / N;
  return (x, y, z) => {
    const fx = Math.min(Math.max((x + B) / h, 0), N - 1e-6), fy = Math.min(Math.max((y + B) / h, 0), N - 1e-6), fz = Math.min(Math.max((z + B) / h, 0), N - 1e-6);
    const i = Math.floor(fx), j = Math.floor(fy), k = Math.floor(fz), u = fx - i, v = fy - j, w = fz - k;
    const g = (a: number, b: number, c: number) => vals[((i + a) + S * ((j + b) + S * (k + c))) * comps + comp];
    return (1 - w) * ((1 - v) * ((1 - u) * g(0, 0, 0) + u * g(1, 0, 0)) + v * ((1 - u) * g(0, 1, 0) + u * g(1, 1, 0))) + w * ((1 - v) * ((1 - u) * g(0, 0, 1) + u * g(1, 0, 1)) + v * ((1 - u) * g(0, 1, 1) + u * g(1, 1, 1)));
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
  // points at the same position (UV seams, hard-edge splits) count as one for the topology checks
  const weld = new Uint32Array(p.length / 3), seen = new Map<string, number>();
  for (let i = 0; i < weld.length; i++) { const k = `${Math.round(p[i * 3] * 1e5)},${Math.round(p[i * 3 + 1] * 1e5)},${Math.round(p[i * 3 + 2] * 1e5)}`; let w = seen.get(k); if (w === undefined) { w = i; seen.set(k, i); } weld[i] = w; }
  for (let t = 0; t < I.length; t += 3) {
    const a = weld[I[t]], b = weld[I[t + 1]], c = weld[I[t + 2]];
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
