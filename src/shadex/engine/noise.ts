/**
 * Noises written as expressions, so each one runs identically on the CPU and the GPU.
 * Every hash goes through the permutation polynomial (34x²+x) mod 289 on INTEGER inputs: the values stay
 * exact integers below 2²⁴, so float32 and float64 agree bit for bit.
 */
import { num, add, sub, mul, div, abs, floor, fract, min, max, mix, length, dot, vec2, vec3, swz, X, Y, Z, step, mod, type E } from './expr';

const perm = (x: E) => mod(mul(add(mul(x, 34), 1), x), 289);
/** 3D integer lattice → [0,1) (multiples of 1/289) */
export const hash3i = (p: E): E => div(perm(add(perm(add(perm(mod(X(p), 289)), mod(Y(p), 289))), mod(Z(p), 289))), 289);
/** 2D integer lattice → [0,1) */
export const hash2i = (p: E): E => div(perm(add(perm(mod(X(p), 289)), mod(Y(p), 289))), 289);
/** pseudo-random vector in [-1,1]³ from one hash (fract of exact rationals: no float flips) */
const gradOf = (h: E) => sub(mul(fract(mul(h, vec3(1, 7, 49))), 2), 1);
const OFF = [vec3(31, 17, 7), vec3(11, 53, 97)];
export const hash33i = (p: E): E => vec3(hash3i(p), hash3i(add(p, OFF[0])), hash3i(add(p, OFF[1])));

/** value noise 2D (for heightfields) */
export function valueNoise2(p: E): E {
  const i = floor(p), f = fract(p), u = mul(mul(f, f), sub(3, mul(2, f)));
  const h = (x: number, y: number) => hash2i(add(i, vec2(x, y)));
  return mix(mix(h(0, 0), h(1, 0), X(u)), mix(h(0, 1), h(1, 1), X(u)), Y(u));
}

/** Perlin gradient noise 3D, about [-1,1] */
export function perlin3(p: E): E {
  const i = floor(p), f = fract(p);
  const u = mul(mul(mul(f, f), f), add(mul(f, sub(mul(f, 6), 15)), 10));   // quintic fade
  const c = (x: number, y: number, z: number) => { const o = vec3(x, y, z); return dot(gradOf(hash3i(add(i, o))), sub(f, o)); };
  const lx = (y: number, z: number) => mix(c(0, y, z), c(1, y, z), X(u));
  return mul(mix(mix(lx(0, 0), lx(1, 0), Y(u)), mix(lx(0, 1), lx(1, 1), Y(u)), Z(u)), 1.6);
}

/** Simplex noise 3D (Perlin 2001, ordering as in Gustavson / Ashima), about [-1,1] */
export function simplex3(v: E): E {
  const C1 = 1 / 6, C2 = 1 / 3;
  const i = floor(add(v, dot(v, vec3(C2, C2, C2))));
  const x0 = add(sub(v, i), dot(i, vec3(C1, C1, C1)));
  const g = step(swz(x0, 'yzx'), x0), l = sub(1, g);
  const i1 = min(g, swz(l, 'zxy')), i2 = max(g, swz(l, 'zxy'));
  const x1 = add(sub(x0, i1), C1), x2 = add(sub(x0, i2), 2 * C1), x3 = sub(x0, 0.5);
  const corner = (x: E, o: E | null) => {
    const t = max(sub(0.6, dot(x, x)), 0), t2 = mul(t, t);
    return mul(mul(t2, t2), dot(gradOf(hash3i(o ? add(i, o) : i)), x));
  };
  return mul(add(add(corner(x0, null), corner(x1, i1)), add(corner(x2, i2), corner(x3, vec3(1, 1, 1)))), 32);
}

export const WORLEY_MODES = ['Distancia (F1)', 'Segunda distancia (F2)', 'Bordes (F2 − F1)', 'Celdas planas'];
/** Worley / cellular noise 3D: distances to the nearest feature points (one per cell) */
export function worley3(p: E, mode: number, jitter = 1): E {
  const i = floor(p), f = fract(p);
  let f1: E = num(8), f2: E = num(8), id: E = num(0);
  for (let z = -1; z <= 1; z++) for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
    const o = vec3(x, y, z), cell = add(i, o);
    const r = mul(hash33i(cell), jitter);
    const d = length(sub(add(o, r), f));
    if (mode === 3) { const closer = step(d, f1); id = mix(id, hash3i(add(cell, vec3(5, 3, 1))), closer); }   // id of the nearest
    f2 = min(f2, max(f1, d));
    f1 = min(f1, d);
  }
  if (mode === 0) return f1;
  if (mode === 1) return f2;
  if (mode === 2) return sub(f2, f1);
  return id;
}

/** fractal sum of any noise (normalised to ≈[0,1]) */
export function fractal(base: (q: E) => E, p: E, octaves: number, signedNoise: boolean, gain = 0.5, lac = 2.03): E {
  let v: E = num(0), a = 1, q = p, total = 0;
  for (let k = 0; k < octaves; k++) { v = add(v, mul(base(q), a)); total += a; a *= gain; q = add(mul(q, lac), vec3(1.7 + k * 3.1, 9.2 - k, 3.4 + k * 1.3)); }
  const n = div(v, total);
  return signedNoise ? add(0.5, mul(n, 0.5)) : n;
}
/** absolute-value fractal ("ridged" look: sharp creases) */
export function ridged(base: (q: E) => E, p: E, octaves: number): E {
  return sub(1, fractal(q => abs(base(q)), p, octaves, false));
}
