/**
 * Bounding-volume hierarchy over triangles: closest point (distance) and ray hits in logarithmic time.
 * Used by mesh → distance field, attribute transfer, projection and point reconstruction.
 */
export interface BVH {
  P: Float32Array | Float64Array;
  I: Uint32Array;
  /** per node: min xyz, max xyz */
  box: Float32Array;
  /** per node: left child (or -1 for a leaf), right child, first triangle, triangle count */
  node: Int32Array;
  /** triangle order (leaves point into this) */
  tri: Uint32Array;
}

export function buildBVH(P: Float32Array | Float64Array, I: Uint32Array, leaf = 6): BVH {
  const nt = I.length / 3, tri = new Uint32Array(nt), cen = new Float32Array(nt * 3);
  for (let t = 0; t < nt; t++) {
    tri[t] = t;
    for (let k = 0; k < 3; k++) cen[t * 3 + k] = (P[I[t * 3] * 3 + k] + P[I[t * 3 + 1] * 3 + k] + P[I[t * 3 + 2] * 3 + k]) / 3;
  }
  const maxNodes = Math.max(1, 2 * Math.ceil(nt / Math.max(1, leaf >> 1)) + 1);
  const box = new Float32Array(maxNodes * 6), node = new Int32Array(maxNodes * 4);
  let count = 0;
  const build = (start: number, end: number): number => {
    const id = count++;
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    let cx0 = Infinity, cy0 = Infinity, cz0 = Infinity, cx1 = -Infinity, cy1 = -Infinity, cz1 = -Infinity;
    for (let i = start; i < end; i++) {
      const t = tri[i];
      for (let c = 0; c < 3; c++) { const v = I[t * 3 + c] * 3; x0 = Math.min(x0, P[v]); y0 = Math.min(y0, P[v + 1]); z0 = Math.min(z0, P[v + 2]); x1 = Math.max(x1, P[v]); y1 = Math.max(y1, P[v + 1]); z1 = Math.max(z1, P[v + 2]); }
      cx0 = Math.min(cx0, cen[t * 3]); cy0 = Math.min(cy0, cen[t * 3 + 1]); cz0 = Math.min(cz0, cen[t * 3 + 2]); cx1 = Math.max(cx1, cen[t * 3]); cy1 = Math.max(cy1, cen[t * 3 + 1]); cz1 = Math.max(cz1, cen[t * 3 + 2]);
    }
    box.set([x0, y0, z0, x1, y1, z1], id * 6);
    if (end - start <= leaf) { node.set([-1, -1, start, end - start], id * 4); return id; }
    // split at the median of the longest centroid axis
    const ex = cx1 - cx0, ey = cy1 - cy0, ez = cz1 - cz0, ax = ex > ey ? (ex > ez ? 0 : 2) : (ey > ez ? 1 : 2);
    const mid = (start + end) >> 1;
    nth(tri, start, end, mid, t => cen[t * 3 + ax]);
    const l = build(start, mid), r = build(mid, end);
    node.set([l, r, start, end - start], id * 4);
    return id;
  };
  if (nt) build(0, nt);
  return { P, I, box: box.subarray(0, count * 6), node: node.subarray(0, count * 4), tri };
}
/** quickselect: put the k-th element (by key) in place, smaller ones before it */
function nth(a: Uint32Array, lo: number, hi: number, k: number, key: (x: number) => number) {
  hi--;
  while (hi > lo) {
    const pv = key(a[(lo + hi) >> 1]); let i = lo, j = hi;
    while (i <= j) { while (key(a[i]) < pv) i++; while (key(a[j]) > pv) j--; if (i <= j) { const t = a[i]; a[i] = a[j]; a[j] = t; i++; j--; } }
    if (k <= j) hi = j; else if (k >= i) lo = i; else return;
  }
}

/** closest point on triangle (Ericson, Real-Time Collision Detection 5.1.5); returns squared distance and barycentrics */
export function closestOnTri(px: number, py: number, pz: number, P: ArrayLike<number>, a: number, b: number, c: number, out: Float64Array): number {
  const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2];
  const abx = P[b * 3] - ax, aby = P[b * 3 + 1] - ay, abz = P[b * 3 + 2] - az, acx = P[c * 3] - ax, acy = P[c * 3 + 1] - ay, acz = P[c * 3 + 2] - az;
  const apx = px - ax, apy = py - ay, apz = pz - az;
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
  let u: number, v: number;
  if (d1 <= 0 && d2 <= 0) { u = 0; v = 0; }
  else {
    const bpx = px - P[b * 3], bpy = py - P[b * 3 + 1], bpz = pz - P[b * 3 + 2];
    const d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
    if (d3 >= 0 && d4 <= d3) { u = 1; v = 0; }
    else {
      const vc = d1 * d4 - d3 * d2;
      if (vc <= 0 && d1 >= 0 && d3 <= 0) { u = d1 / (d1 - d3); v = 0; }
      else {
        const cpx = px - P[c * 3], cpy = py - P[c * 3 + 1], cpz = pz - P[c * 3 + 2];
        const d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
        if (d6 >= 0 && d5 <= d6) { u = 0; v = 1; }
        else {
          const vb = d5 * d2 - d1 * d6;
          if (vb <= 0 && d2 >= 0 && d6 <= 0) { u = 0; v = d2 / (d2 - d6); }
          else {
            const va = d3 * d6 - d5 * d4;
            if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); u = 1 - w; v = w; }
            else { const den = 1 / (va + vb + vc); u = vb * den; v = vc * den; }
          }
        }
      }
    }
  }
  const qx = ax + abx * u + acx * v, qy = ay + aby * u + acy * v, qz = az + abz * u + acz * v;
  out[0] = qx; out[1] = qy; out[2] = qz; out[3] = 1 - u - v; out[4] = u; out[5] = v;
  return (px - qx) ** 2 + (py - qy) ** 2 + (pz - qz) ** 2;
}

export interface Closest { d2: number; tri: number; x: number; y: number; z: number; w0: number; w1: number; w2: number }
const tmp = new Float64Array(6);
/** nearest point of the mesh to p */
export function closestPoint(b: BVH, px: number, py: number, pz: number, maxD2 = Infinity): Closest {
  const best: Closest = { d2: maxD2, tri: -1, x: 0, y: 0, z: 0, w0: 0, w1: 0, w2: 0 };
  if (!b.node.length) return best;
  const stack: number[] = [0];
  const boxD2 = (id: number) => {
    const o = id * 6;
    const dx = Math.max(b.box[o] - px, 0, px - b.box[o + 3]), dy = Math.max(b.box[o + 1] - py, 0, py - b.box[o + 4]), dz = Math.max(b.box[o + 2] - pz, 0, pz - b.box[o + 5]);
    return dx * dx + dy * dy + dz * dz;
  };
  while (stack.length) {
    const id = stack.pop()!;
    if (boxD2(id) >= best.d2) continue;
    const l = b.node[id * 4];
    if (l < 0) {
      const s = b.node[id * 4 + 2], n = b.node[id * 4 + 3];
      for (let i = s; i < s + n; i++) {
        const t = b.tri[i], d2 = closestOnTri(px, py, pz, b.P, b.I[t * 3], b.I[t * 3 + 1], b.I[t * 3 + 2], tmp);
        if (d2 < best.d2) { best.d2 = d2; best.tri = t; best.x = tmp[0]; best.y = tmp[1]; best.z = tmp[2]; best.w0 = tmp[3]; best.w1 = tmp[4]; best.w2 = tmp[5]; }
      }
    } else {
      const r = b.node[id * 4 + 1], dl = boxD2(l), dr = boxD2(r);
      // visit the nearer child first (pushed last)
      if (dl < dr) { stack.push(r, l); } else { stack.push(l, r); }
    }
  }
  return best;
}

/** every hit along a ray (Möller–Trumbore): distances t */
export function rayHits(b: BVH, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, out: number[]): number[] {
  out.length = 0;
  if (!b.node.length) return out;
  const ix = 1 / dx, iy = 1 / dy, iz = 1 / dz, P = b.P, I = b.I;
  const stack: number[] = [0];
  while (stack.length) {
    const id = stack.pop()!, o = id * 6;
    let t0 = -Infinity, t1 = Infinity;
    for (const [lo, hi, org, inv] of [[b.box[o], b.box[o + 3], ox, ix], [b.box[o + 1], b.box[o + 4], oy, iy], [b.box[o + 2], b.box[o + 5], oz, iz]]) {
      let a = (lo - org) * inv, c = (hi - org) * inv; if (a > c) [a, c] = [c, a];
      if (isNaN(a)) { if (org < lo || org > hi) { t0 = Infinity; } continue; }
      t0 = Math.max(t0, a); t1 = Math.min(t1, c);
    }
    if (t0 > t1 || t1 < 0) continue;
    const l = b.node[id * 4];
    if (l >= 0) { stack.push(l, b.node[id * 4 + 1]); continue; }
    const s = b.node[id * 4 + 2], n = b.node[id * 4 + 3];
    for (let i = s; i < s + n; i++) {
      const t = b.tri[i], a = I[t * 3] * 3, bb = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
      const e1x = P[bb] - P[a], e1y = P[bb + 1] - P[a + 1], e1z = P[bb + 2] - P[a + 2], e2x = P[c] - P[a], e2y = P[c + 1] - P[a + 1], e2z = P[c + 2] - P[a + 2];
      const hx = dy * e2z - dz * e2y, hy = dz * e2x - dx * e2z, hz = dx * e2y - dy * e2x, det = e1x * hx + e1y * hy + e1z * hz;
      if (Math.abs(det) < 1e-14) continue;
      const f = 1 / det, sx = ox - P[a], sy = oy - P[a + 1], sz = oz - P[a + 2], u = f * (sx * hx + sy * hy + sz * hz);
      if (u < 0 || u > 1) continue;
      const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = f * (dx * qx + dy * qy + dz * qz);
      if (v < 0 || u + v > 1) continue;
      const tt = f * (e2x * qx + e2y * qy + e2z * qz);
      if (tt > 0) out.push(tt);
    }
  }
  return out.sort((x, y) => x - y);
}
