/**
 * Curve math: Bézier, centripetal Catmull-Rom, uniform cubic B-spline, arc-length resampling and
 * rotation-minimising frames (double reflection, Wang et al. 2008) for sweeps.
 */
export type Pt = [number, number, number];

/** "x,y,z; x,y,z; …" (z optional) → points */
export function parsePoints(text: string): Pt[] {
  return String(text ?? '').split(/[;\n]+/).map(s => s.trim()).filter(Boolean).map(s => {
    const n = s.split(/[\s,]+/).map(Number).filter(x => isFinite(x));
    return [n[0] ?? 0, n[1] ?? 0, n[2] ?? 0] as Pt;
  });
}
export const formatPoints = (ps: Pt[]) => ps.map(p => p.map(x => +x.toFixed(3)).join(', ')).join('; ');

const lerp = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** Bézier: 3k+1 control points = joined cubic segments; any other count = one curve of that degree */
export function bezier(ctrl: Pt[], samples: number): Pt[] {
  if (ctrl.length < 2) return [...ctrl];
  const out: Pt[] = [];
  if (ctrl.length >= 4 && (ctrl.length - 1) % 3 === 0) {
    const segs = (ctrl.length - 1) / 3, per = Math.max(2, Math.round(samples / segs));
    for (let s = 0; s < segs; s++) for (let i = s === 0 ? 0 : 1; i <= per; i++) out.push(casteljau(ctrl.slice(s * 3, s * 3 + 4), i / per));
    return out;
  }
  for (let i = 0; i <= samples; i++) out.push(casteljau(ctrl, i / samples));
  return out;
}
function casteljau(c: Pt[], t: number): Pt { let q = c.map(p => [...p] as Pt); while (q.length > 1) q = q.slice(1).map((p, i) => lerp(q[i], p, t)); return q[0]; }

/** centripetal Catmull-Rom through every control point (no cusps, no self-loops) */
export function catmullRom(ctrl: Pt[], perSeg: number, closed: boolean): Pt[] {
  const n = ctrl.length; if (n < 2) return [...ctrl];
  const get = (i: number): Pt => {
    if (closed) return ctrl[((i % n) + n) % n];
    if (i < 0) return lerp(ctrl[0], ctrl[1], -1);                    // reflected end points
    if (i >= n) return lerp(ctrl[n - 1], ctrl[n - 2], -1);
    return ctrl[i];
  };
  const out: Pt[] = [], segs = closed ? n : n - 1;
  for (let s = 0; s < segs; s++) {
    const p0 = get(s - 1), p1 = get(s), p2 = get(s + 1), p3 = get(s + 2);
    const tj = (a: Pt, b: Pt, t: number) => t + Math.max(1e-6, Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])));
    const t0 = 0, t1 = tj(p0, p1, t0), t2 = tj(p1, p2, t1), t3 = tj(p2, p3, t2);
    for (let i = s === 0 ? 0 : 1; i <= perSeg; i++) {
      if (closed && s === segs - 1 && i === perSeg) break;
      const t = t1 + ((t2 - t1) * i) / perSeg;
      const A1 = lerp(p0, p1, (t - t0) / (t1 - t0)), A2 = lerp(p1, p2, (t - t1) / (t2 - t1)), A3 = lerp(p2, p3, (t - t2) / (t3 - t2));
      const B1 = lerp(A1, A2, (t - t0) / (t2 - t0)), B2 = lerp(A2, A3, (t - t1) / (t3 - t1));
      out.push(lerp(B1, B2, (t - t1) / (t2 - t1)));
    }
  }
  return out;
}

/** uniform cubic B-spline; open curves are clamped (they start and end on the end points) */
export function bspline(ctrl: Pt[], perSeg: number, closed: boolean): Pt[] {
  const n = ctrl.length; if (n < 3) return [...ctrl];
  const c = closed ? ctrl : [ctrl[0], ctrl[0], ...ctrl, ctrl[n - 1], ctrl[n - 1]];
  const m = c.length, segs = closed ? m : m - 3, out: Pt[] = [];
  const get = (i: number) => c[((i % m) + m) % m];
  for (let s = 0; s < segs; s++) for (let i = s === 0 ? 0 : 1; i <= perSeg; i++) {
    if (closed && s === segs - 1 && i === perSeg) break;
    const t = i / perSeg, t2 = t * t, t3 = t2 * t;
    const b0 = (1 - t) ** 3 / 6, b1 = (3 * t3 - 6 * t2 + 4) / 6, b2 = (-3 * t3 + 3 * t2 + 3 * t + 1) / 6, b3 = t3 / 6;
    const [p0, p1, p2, p3] = [get(s), get(s + 1), get(s + 2), get(s + 3)];
    out.push([0, 1, 2].map(k => p0[k] * b0 + p1[k] * b1 + p2[k] * b2 + p3[k] * b3) as Pt);
  }
  return out;
}

export function curveLength(ps: Pt[], closed = false) { let L = 0; for (let i = 1; i < ps.length; i++) L += dist(ps[i - 1], ps[i]); if (closed && ps.length > 2) L += dist(ps[ps.length - 1], ps[0]); return L; }
const dist = (a: Pt, b: Pt) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
/** evenly spaced points along the polyline (by arc length) */
export function resample(ps: Pt[], count: number, closed = false): Pt[] {
  if (ps.length < 2 || count < 2) return [...ps];
  const loop = closed ? [...ps, ps[0]] : ps;
  const cum = [0]; for (let i = 1; i < loop.length; i++) cum.push(cum[i - 1] + dist(loop[i - 1], loop[i]));
  const L = cum[cum.length - 1], out: Pt[] = [], n = closed ? count : count - 1;
  let j = 1;
  for (let i = 0; i < count; i++) {
    const s = (L * i) / n;
    while (j < loop.length - 1 && cum[j] < s) j++;
    const seg = cum[j] - cum[j - 1] || 1;
    out.push(lerp(loop[j - 1], loop[j], Math.min(1, Math.max(0, (s - cum[j - 1]) / seg))));
  }
  return out;
}

/** rotation-minimising frames along a polyline: tangent, normal, binormal at each point */
export function rmFrames(ps: Pt[], closed = false): { T: Pt[]; N: Pt[]; B: Pt[] } {
  const n = ps.length, T: Pt[] = [], N: Pt[] = [], B: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = ps[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], b = ps[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    T.push(norm(sub(b, a)));
  }
  const t0 = T[0];
  N.push(norm(Math.abs(t0[1]) < 0.9 ? cross(t0, [0, 1, 0]) : cross(t0, [1, 0, 0])));
  for (let i = 0; i < n - 1; i++) {
    const v1 = sub(ps[i + 1], ps[i]), c1 = dot(v1, v1) || 1e-12;
    const rL = sub(N[i], scale(v1, (2 / c1) * dot(v1, N[i]))), tL = sub(T[i], scale(v1, (2 / c1) * dot(v1, T[i])));
    const v2 = sub(T[i + 1], tL), c2 = dot(v2, v2) || 1e-12;
    N.push(norm(sub(rL, scale(v2, (2 / c2) * dot(v2, rL)))));
  }
  for (let i = 0; i < n; i++) B.push(cross(T[i], N[i]));
  return { T, N, B };
}
export const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: Pt, s: number): Pt => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: Pt, b: Pt) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Pt, b: Pt): Pt => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a: Pt): Pt => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
