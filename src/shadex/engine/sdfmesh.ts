/**
 * Mesh → signed distance field on a lattice.
 *  - distance: exact, to the nearest triangle (BVH);
 *  - sign: ray parity along rows of the lattice in the three axes, decided by majority, so a small hole
 *    in the mesh flips at most one of the three votes.
 */
import { buildBVH, closestPoint, rayHits } from './bvh';
import type { Mesh } from './types';

const yieldNow = () => new Promise<void>(r => setTimeout(r, 0));
export interface MeshSDFOptions { resolution: number; extent: number; signed: boolean; signal?: AbortSignal; progress?: (f: number) => void }

export function meshExtent(m: Mesh, margin = 0.08): number {
  const P = m.points.P.data; let e = 0;
  for (let i = 0; i < P.length; i++) e = Math.max(e, Math.abs(P[i]));
  return e * (1 + margin) + 1e-3;
}

export async function meshToSDF(m: Mesh, o: MeshSDFOptions): Promise<Float32Array> {
  const N = Math.round(o.resolution), S = N + 1, B = o.extent, h = (2 * B) / N;
  const bvh = buildBVH(m.points.P.data, m.indices);
  const vals = new Float32Array(S * S * S);
  // 1 unsigned distance
  for (let k = 0; k < S; k++) {
    const z = -B + k * h;
    for (let j = 0; j < S; j++) { const y = -B + j * h; let idx = S * (j + S * k); for (let i = 0; i < S; i++) vals[idx++] = Math.sqrt(closestPoint(bvh, -B + i * h, y, z).d2); }
    if ((k & 3) === 3) { o.progress?.((k / S) * (o.signed ? 0.75 : 1)); if (o.signal?.aborted) throw new Error('Cancelado'); await yieldNow(); }
  }
  if (!o.signed) return vals;
  // 2 inside votes: one ray per lattice row along each axis (slightly off the lattice, to miss edges)
  const votes = new Uint8Array(S * S * S), hits: number[] = [];
  const jit = [h * 0.0137, h * 0.0291];
  for (let axis = 0; axis < 3; axis++) {
    for (let a = 0; a < S; a++) for (let b = 0; b < S; b++) {
      const o3 = [0, 0, 0], d3 = [0, 0, 0];
      const u = (axis + 1) % 3, w = (axis + 2) % 3;
      o3[axis] = -B - h; o3[u] = -B + a * h + jit[0]; o3[w] = -B + b * h + jit[1]; d3[axis] = 1;
      rayHits(bvh, o3[0], o3[1], o3[2], d3[0], d3[1], d3[2], hits);
      if (!hits.length) continue;
      let c = 0;
      for (let s = 0; s < S; s++) {
        const t = h + s * h;
        while (c < hits.length && hits[c] < t) c++;
        if (c & 1) { const ijk = [0, 0, 0]; ijk[axis] = s; ijk[u] = a; ijk[w] = b; votes[ijk[0] + S * (ijk[1] + S * ijk[2])]++; }
      }
    }
    o.progress?.(0.75 + 0.08 * (axis + 1)); if (o.signal?.aborted) throw new Error('Cancelado'); await yieldNow();
  }
  for (let q = 0; q < vals.length; q++) if (votes[q] >= 2) vals[q] = -vals[q];
  o.progress?.(1);
  return vals;
}
