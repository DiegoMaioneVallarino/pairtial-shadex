/**
 * Field operators. Each one builds an expression (see ../expr), so the same definition runs on the CPU
 * (meshing, export) and on the GPU (preview, shader export).
 * Families: primitive fields, the geometries of the fractal journey ported 1:1, combinations, domain
 * transforms and deformations.
 */
import { hash2i, valueNoise2 } from '../noise';
import {
  P, TIME, num, add, sub, mul, div, neg, abs, floor, fract, sin, cos, min, max, clamp, mix, length, dot, vec2, vec3, swz, X, Y, Z,
  maxc, minc, smin, smax, step, atan2, pow, mod, type E,
} from '../expr';
import { defineOp, getOp, type OpParam, type Inputs, type ParamValues } from '../registry';
import type { FieldValue } from '../types';

const TAU = Math.PI * 2;
export const nump = (key: string, label: string, def: number, lo: number, hi: number, st = 0.01, hint?: string): OpParam => ({ key, label, type: 'number', default: def, min: lo, max: hi, step: st, hint });
export const selp = (key: string, label: string, options: string[], def = options[0]): OpParam => ({ key, label, type: 'select', options, default: def });
export const boolp = (key: string, label: string, def = false): OpParam => ({ key, label, type: 'bool', default: def });
const n = (p: ParamValues, k: string) => p[k] as number;
const fieldIn = (i: Inputs, k: string) => i[k] as FieldValue;
const sdfv = (at: (p: E) => E, extent: number): FieldValue => ({ kind: 'field', sdf: true, at, extent });

/* shared distance helpers ---------------------------------------------------------------------- */
export const sdBox = (q: E, b: E | number, r: number | E = 0): E => { const d = add(sub(abs(q), b), r); return sub(add(length(max(d, 0)), min(maxc(d), 0)), r); };
/** permutation polynomial (Gustavson): (34x²+x) mod 289 stays an exact integer below 2²⁴, so float32 (GPU)
 *  and float64 (CPU) give the same value: the noise is identical on both backends */
const perm = (x: E) => mod(mul(add(mul(x, 34), 1), x), 289);
export const hash13 = (p: E): E => div(perm(add(perm(add(perm(mod(X(p), 289)), mod(Y(p), 289))), mod(Z(p), 289))), 289);
export function valueNoise(p: E): E {
  const i = floor(p), f = fract(p), u = mul(mul(f, f), sub(3, mul(2, f)));
  const h = (x: number, y: number, z: number) => hash13(add(i, vec3(x, y, z)));
  const lx = (y: number, z: number) => mix(h(0, y, z), h(1, y, z), X(u));
  return mix(mix(lx(0, 0), lx(1, 0), Y(u)), mix(lx(0, 1), lx(1, 1), Y(u)), Z(u));
}
export function fbm(p: E, octaves: number): E {
  let v: E = num(0), a = 0.5, q = p, total = 0;
  for (let k = 0; k < octaves; k++) { v = add(v, mul(valueNoise(q), a)); total += a; a *= 0.5; q = add(mul(q, 2.03), vec3(1.7, 9.2, 3.4)); }
  return div(v, total);
}
/** rotation by constant Euler angles (degrees), applied to the domain (inverse = transpose) */
function rotate(p: E, ax: number, ay: number, az: number): E {
  const r = (d: number) => (d * Math.PI) / 180;
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(r(ax)), Math.sin(r(ax)), Math.cos(r(ay)), Math.sin(r(ay)), Math.cos(r(az)), Math.sin(r(az))];
  // R = Rz·Ry·Rx ; domain uses Rᵀ
  const R = [
    [cz * cy, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx],
    [sz * cy, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx],
    [-sy, cy * sx, cy * cx],
  ];
  const col = (j: number) => vec3(num(R[0][j]), num(R[1][j]), num(R[2][j]));
  return vec3(dot(p, col(0)), dot(p, col(1)), dot(p, col(2)));
}

/* primitives ------------------------------------------------------------------------------------ */
const prim = (id: string, label: string, hint: string, params: OpParam[], at: (p: E, v: ParamValues) => E, extent: (v: ParamValues) => number) =>
  defineOp({ id, label, hint, family: 'campo', inputs: [], output: 'sdf', params, backends: ['js', 'glsl'], domain: 'espacio', temporal: 'estático', cost: 'ligero',
    cook: (_c, _i, v) => sdfv(p => at(p, v), extent(v)) });

prim('sdf.esfera', 'Esfera', 'Distancia a una esfera', [nump('radio', 'Radio', 1, 0.01, 10)], (p, v) => sub(length(p), n(v, 'radio')), v => n(v, 'radio') * 1.2);
prim('sdf.caja', 'Caja', 'Caja con esquinas redondeadas', [nump('x', 'Ancho', 1, 0.01, 10), nump('y', 'Alto', 1, 0.01, 10), nump('z', 'Fondo', 1, 0.01, 10), nump('redondeo', 'Redondeo', 0.1, 0, 2)],
  (p, v) => sdBox(p, vec3(n(v, 'x') / 2, n(v, 'y') / 2, n(v, 'z') / 2), Math.min(n(v, 'redondeo'), Math.min(n(v, 'x'), n(v, 'y'), n(v, 'z')) / 2)),
  v => Math.max(n(v, 'x'), n(v, 'y'), n(v, 'z')) * 0.75);
prim('sdf.toro', 'Toro', 'Anillo', [nump('mayor', 'Radio del anillo', 1, 0.05, 10), nump('menor', 'Grosor', 0.3, 0.01, 5)],
  (p, v) => sub(length(vec2(sub(length(swz(p, 'xz')), n(v, 'mayor')), Y(p))), n(v, 'menor')), v => (n(v, 'mayor') + n(v, 'menor')) * 1.15);
prim('sdf.cilindro', 'Cilindro', 'Cilindro vertical cerrado', [nump('radio', 'Radio', 0.6, 0.01, 10), nump('alto', 'Altura', 2, 0.01, 20)],
  (p, v) => { const d = sub(abs(vec2(length(swz(p, 'xz')), Y(p))), vec2(n(v, 'radio'), n(v, 'alto') / 2)); return add(min(max(X(d), Y(d)), 0), length(max(d, 0))); },
  v => Math.max(n(v, 'radio'), n(v, 'alto') / 2) * 1.15);
prim('sdf.octaedro', 'Octaedro', 'Octaedro (distancia acotada)', [nump('tamano', 'Tamaño', 1, 0.05, 10)],
  (p, v) => mul(sub(add(add(X(abs(p)), Y(abs(p))), Z(abs(p))), n(v, 'tamano')), 0.57735), v => n(v, 'tamano') * 1.1);
prim('sdf.giroide', 'Giroide', 'Superficie mínima triplemente periódica, con grosor', [nump('escala', 'Celdas por unidad', 1.2, 0.1, 8), nump('grosor', 'Grosor', 0.15, 0.01, 1), nump('extension', 'Extensión', 2, 0.2, 10)],
  (p, v) => { const q = mul(p, n(v, 'escala') * TAU); return div(sub(abs(dot(sin(q), cos(swz(q, 'yzx')))), n(v, 'grosor') * 2), n(v, 'escala') * TAU * 1.6); }, v => n(v, 'extension'));
prim('sdf.menger', 'Esponja de Menger', 'Fractal clásico: un cubo al que se le quitan cruces en cada nivel', [nump('iteraciones', 'Niveles', 3, 1, 5, 1), nump('tamano', 'Tamaño', 1, 0.05, 10)],
  (p, v) => {
    const s = n(v, 'tamano'), q = div(p, s);
    let d = sdBox(q, 1), scale = 1;
    for (let k = 0; k < Math.round(n(v, 'iteraciones')); k++) {
      const a = sub(mod(mul(q, scale), 2), 1);
      scale *= 3;
      const r = abs(sub(1, mul(3, abs(a))));
      const c = div(sub(min(max(X(r), Y(r)), min(max(Y(r), Z(r)), max(Z(r), X(r)))), 1), scale);
      d = max(d, c);
    }
    return mul(d, s);
  }, v => n(v, 'tamano') * 1.15);

/* the fractal journey's geometries, ported 1:1 from sx_geo (accum) ----------------------------- */
export const VIAJE_GEOS = ['Tubos', 'Celosía (Shane)', 'Giroide', 'Cajas', 'Toros', 'Octaedros', 'Marcos', 'Prismas (superfórmula)', 'Celosía de Menger (Flythrough)', 'Mar', 'Pasillo abstracto', 'Campo de cubos', 'Subdivisión en bloques'];
/** index in VIAJE_GEOS → index in sx_geo */
export const VIAJE_GEO_INDEX = [0, 1, 2, 3, 4, 5, 7, 8, 10, 9, 11, 12, 13];
/** geometries whose randomness uses the engine's exact hash instead of the shader's (same structure, other draw) */
export const VIAJE_GEO_REHASHED = [9, 13];
const sminP = (a: E, b: E, k: number) => { const h = clamp(add(0.5, div(mul(0.5, sub(b, a)), k)), 0, 1); return sub(mix(b, a, h), mul(k, mul(h, sub(1, h)))); };
const cross3 = (p: E) => min(max(X(p), Y(p)), min(max(Y(p), Z(p)), max(X(p), Z(p))));
export interface GeoParams { size: number; radius: number; planes: number; sfM: number; sfN: number; repeat: boolean; disorder?: number; time?: E }
export function viajeGeo(Pc: E, g: number, o: GeoParams): E {
  const { size: sz, radius: rad, planes } = o;
  if (g === 0) { const a = abs(sub(fract(Pc), 0.5)); return min(sub(length(swz(a, 'xy')), rad), add(min(X(a), Y(a)), 1e-3 + (1 - planes) * 2)); }
  if (g === 1) {
    let p = abs(sub(mul(fract(div(Pc, 3)), 3), 1.5));
    const cx = sub(cross3(p), 0.75);
    p = abs(sub(mul(fract(mul(p, 4 / 3)), 0.75), 0.375));
    const cy = minc(p);
    return sub(add(mul(max(abs(cx), abs(cy)), 0.75), mul(length(vec2(cx, cy)), 0.25)), 0.1);
  }
  if (g === 2) return div(sub(abs(dot(sin(mul(Pc, TAU)), cos(mul(swz(Pc, 'yzx'), TAU)))), rad * 2), TAU * 1.6);
  if (g === 10) {
    let p = abs(sub(mul(fract(div(Pc, 4)), 4), 2));
    let tube = sub(cross3(p), 4 / 3 + 0.015);
    p = abs(sub(mul(fract(div(Pc, 2)), 2), 1));
    tube = max(tube, sub(sminP(max(X(p), Y(p)), sminP(max(Y(p), Z(p)), max(X(p), Z(p)), 0.05), 0.05), 2 / 3));
    let panel = sub(sminP(max(X(p), Y(p)), sminP(max(Y(p), Z(p)), max(X(p), Z(p)), 0.125), 0.125), 0.5);
    const strip = mul(mul(step(X(p), 0.75), step(Y(p), 0.75)), step(Z(p), 0.75));
    panel = sub(panel, mul(strip, 0.025));
    const p2 = abs(sub(mul(fract(mul(Pc, 2)), 0.5), 0.25));
    panel = sub(max(abs(panel), abs(sub(minc(p2), 0.05))), 0.0425);
    p = abs(sub(div(fract(mul(Pc, 1.5)), 1.5), 1 / 3));
    tube = max(tube, add(sub(cross3(p), 2 / 9), 0.025));
    p = abs(sub(div(fract(mul(Pc, 3)), 3), 1 / 6));
    tube = max(tube, sub(sub(cross3(p), 1 / 9), 0.035));
    return min(panel, tube);
  }
  const T = o.time ?? num(0), dis = o.disorder ?? 0;
  if (g === 9) return mul(sub(add(0.55, mul(seaH(mul(swz(Pc, 'xz'), 1.2), T), 0.25)), Y(Pc)), 0.45);
  if (g === 11) {
    // abstract corridor (Shane): square tube along a sinusoid, walls broken by triangle noise, plus a floor
    const sf = surfF(sub(Pc, vec3(0, mul(cos(div(Z(Pc), 3)), 0.15), 0)));
    const z = Z(Pc), corr = vec2(mul(mul(sin(div(z, 24)), cos(div(z, 12))), 12), 0);
    const tun = mul(abs(sub(swz(Pc, 'xy'), corr)), vec2(0.5, 0.7071));
    const n = add(sub(1, max(X(tun), Y(tun))), sub(0.5, sf));
    return min(n, add(Y(Pc), 1));
  }
  if (g === 12) {
    // transparent cube field: rounded cubes nudged off their cell centres (integer-hashed offsets)
    const fl = floor(Pc);
    const o3 = mul(vec3(hash2i(add(swz(fl, 'xy'), mul(Z(fl), vec2(7, 13)))), hash2i(add(swz(fl, 'yz'), vec2(3, 5))), hash2i(add(swz(fl, 'zx'), vec2(9, 11)))), 0.4 * dis);
    const c = sub(fract(add(Pc, o3)), 0.5), r = sub(dot(c, c), 0.21);
    return sub(add(mul(maxc(abs(c)), 0.95), mul(r, 0.05)), sz * 0.875);
  }
  if (g === 13) return subdivBlocks(Pc, T, dis);
  const c = o.repeat ? sub(Pc, floor(add(Pc, 0.5))) : Pc;
  if (g === 3) return sdBox(c, sz, sz * 0.25);
  if (g === 4) return sub(length(vec2(sub(length(swz(c, 'xz')), sz), Y(c))), sz * Math.min(0.9, Math.max(0.05, rad * 2)));
  if (g === 5) { const a = abs(c); return mul(sub(add(add(X(a), Y(a)), Z(a)), sz * 1.35), 0.57735); }
  if (g === 7) {
    const q = sub(abs(c), sz), e = sz * Math.min(0.6, Math.max(0.03, rad)) * 0.5, w = sub(abs(add(q, e)), e);
    const bx = (a: E, b: E, cc: E) => add(length(max(vec3(a, b, cc), 0)), min(max(a, max(b, cc)), 0));
    return min(min(bx(X(q), Y(w), Z(w)), bx(X(w), Y(q), Z(w))), bx(X(w), Y(w), Z(q)));
  }
  if (g === 8) {
    const a = atan2(Y(c), X(c)), e = o.sfN * 0.85 + 0.3;
    const sfr = pow(add(pow(abs(cos(mul(a, o.sfM * 0.25))), e), pow(abs(sin(mul(a, o.sfM * 0.25))), e)), -1 / Math.max(o.sfN, 0.05));
    return max(mul(sub(length(swz(c, 'xy')), mul(sfr, sz)), 0.6), sub(abs(Z(c)), sz * Math.min(1, Math.max(0.05, rad * 2))));
  }
  throw new Error(`geometría ${g} sin portar`);
}
/* helpers of the ported geometries ---------------------------------------------------------- */
function seaOctExact(uv0: E): E {
  let uv = div(add(uv0, valueNoise2(uv0)), 2.5);
  uv = vec2(sub(mul(X(uv), 0.6), mul(Y(uv), 0.8)), add(mul(X(uv), 0.8), mul(Y(uv), 0.6)));
  const s = sub(1, abs(sin(uv))), c = abs(cos(uv));
  const m = vec2(mix(X(s), X(c), X(s)), mix(Y(s), Y(c), Y(s)));
  return sub(1, pow(mul(X(m), Y(m)), 0.65));
}
function seaH(xz: E, T: E): E { let uv = add(xz, mul(T, 0.5)), amp = 0.6, v: E = num(0); for (let k = 0; k < 3; k++) { v = add(v, mul(seaOctExact(uv), amp)); amp *= 0.3; uv = mul(uv, 2); } return v; }
const tri = (x: E) => abs(sub(sub(x, floor(x)), 0.5));
const surfF = (p: E) => dot(tri(add(mul(p, 0.5), swz(tri(mul(p, 0.25)), 'yzx'))), vec3(0.666, 0.666, 0.666));
const box2 = (p: E, b: E, r: number) => { const d = add(sub(abs(p), b), r); return sub(add(min(max(X(d), Y(d)), 0), length(max(d, 0))), r); };
const extr = (sdf: E, pz: E, h: E, r: number) => { const w = add(vec2(sdf, sub(abs(pz), h)), r); return sub(add(min(max(X(w), Y(w)), 0), length(max(w, 0))), r); };
const smaxS = (a: E, b: E, k: number) => { const f = max(0, sub(1, div(abs(sub(b, a)), k))); return add(max(a, b), mul(mul(f, f), k * 0.25)); };
/** quarter-step ids → exact integers before hashing */
const qh = (v: E, o: number) => hash2i(add(floor(add(mul(v, 4), 0.5)), vec2(o, o * 3 + 1)));
function hfB(p: E): E { const x = add(mul(min(div(abs(X(p)), 2), 1), 0.7), 0.3); const hh = add(dot(sin(sub(mul(p, 2), mul(cos(mul(swz(p, 'yx'), 3)), 1.5))), vec2(0.25, 0.25)), 0.5); return clamp(mul(hh, x), 0, 1); }
/** random subdivision blocks (Shane): offset brick cells split three times, extruded, domed, bored */
function subdivBlocks(P3: E, T: E, dis: number): E {
  const sc = 3, mgn = 0.35;
  let q = swz(P3, 'xz');
  let iq = add(floor(div(q, sc)), 0.5);
  const odd = step(0.5, mod(sub(Y(iq), 0.5), 2));
  q = vec2(sub(X(q), mul(odd, sc * 0.5)), Y(q));
  iq = add(floor(div(q, sc)), 0.5);
  q = sub(q, mul(iq, sc));
  iq = add(iq, vec2(mul(odd, 0.5), 0));
  let lo: E = vec2(-sc / 2, -sc / 2), hi: E = vec2(sc / 2, sc / 2), idd: E = vec2(0, 0);
  const ro = vec2(qh(iq, 0), qh(iq, 7));
  for (let k = 0; k < 3; k++) {
    const rs = add(idd, add(ro, vec2((3 / (k + 1)) * 117.3, (5 / (k + 1)) * 117.3)));
    const ra = add(mul(sin(add(mul(rs, TAU), T)), 0.5 * (1 - mgn * 2)), 0.5);
    const sp = add(lo, mul(sub(hi, lo), ra));
    const st = step(0, sub(q, sp));
    idd = add(idd, div(st, 2 ** k));
    lo = add(lo, mul(sub(sp, lo), st)); hi = add(sp, mul(sub(hi, sp), st));
  }
  const dim = sub(hi, lo), c = mul(add(lo, hi), 0.5);
  q = sub(q, c); iq = add(iq, div(c, sc));
  const h = add(mul(hfB(mul(iq, 3)), 1.4), 0.1);
  const gP = vec3(X(q), add(sub(Y(P3), mul(h, 0.5)), 0.5), Y(q));
  const gD = vec3(sub(mul(X(dim), 0.5), 0.005), add(mul(h, 0.5), 0.5), sub(mul(Y(dim), 0.5), 0.005));
  let d = extr(box2(swz(gP, 'xz'), swz(gD, 'xz'), 0.03), Y(gP), add(Y(gD), 0.025), 0.03);
  d = smaxS(d, sub(length(sub(gP, vec3(0, add(Y(gD), -1.5 + 0.025), 0))), 1.5), 0.03);
  if (dis > 0) {
    const bore = (k: number, sw: string) => { const on = step(qh(idd, 20 + k * 5), dis); return mix(d, smaxS(d, mul(box2(swz(gP, sw), sub(swz(gD, sw), 0.12), 0.003), -1), 0.03), on); };
    d = bore(0, 'yz'); d = bore(1, 'xz'); d = bore(2, 'xy');
  }
  return min(d, add(Y(P3), 1));
}

/** sx_accD without facets: fold → geometry A (and B: morph / smooth union) → scale back */
export function viajeField(W: E, v: { scale: number; fold: number; form: number; geoA: number; geoB: number; morph: number; union: number } & GeoParams): E {
  let Pc = div(W, v.scale), dr: E = num(1);
  if (v.fold > 0 && v.repeat) Pc = sub(fract(add(Pc, 0.5)), 0.5);
  for (let k = 0; k < v.fold; k++) { const m2 = max(dot(Pc, Pc), 0.05); Pc = sub(div(abs(Pc), m2), v.form); dr = div(dr, m2); }
  const dA = viajeGeo(Pc, v.geoA, v);
  let d = dA;
  if (v.geoB > 0) {
    const dB = viajeGeo(Pc, v.geoB - 1, v);
    const su = sminP(dA, dB, 0.12);
    d = mix(mix(dA, dB, v.morph), su, v.union);
  }
  return mul(div(d, dr), v.scale);
}
defineOp({
  id: 'viaje.geometria', label: 'Geometría del Viaje fractal', family: 'campo',
  hint: 'Las geometrías del Viaje fractal, con la misma fórmula que el shader: A, B, transformación, unión suave y pliegue kaliset',
  inputs: [], output: 'sdf', backends: ['js', 'glsl'], domain: 'espacio', temporal: 'estático', cost: 'medio',
  params: [
    selp('geoA', 'Geometría A', VIAJE_GEOS, 'Celosía (Shane)'), selp('geoB', 'Geometría B', ['Ninguna', ...VIAJE_GEOS], 'Ninguna'),
    nump('morph', 'Transformación A → B', 0.5, 0, 1), nump('union', 'Unión suave', 0, 0, 1),
    nump('escala', 'Escala de celda', 1, 0.1, 6), boolp('repetir', 'Repetir objetos por celda', true),
    nump('size', 'Tamaño del objeto', 0.25, 0.02, 0.5), nump('radius', 'Radio / grosor', 0.15, 0.01, 0.5), nump('planes', 'Planos (tubos)', 1, 0, 1),
    nump('sfM', 'Puntas (superfórmula)', 5, 1, 12, 1), nump('sfN', 'Curvatura (superfórmula)', 1.5, 0.3, 4),
    nump('pliegue', 'Pliegue kaliset', 0, 0, 3, 1), nump('forma', 'Forma del pliegue', 0.53, 0.3, 0.8),
    nump('desorden', 'Desorden (cubos, subdivisión)', 0, 0, 1), nump('animacion', 'Velocidad de animación (mar, subdivisión)', 0, 0, 3),
  ],
  cook: (_c, _i, v) => {
    const geo = (s: string) => VIAJE_GEO_INDEX[VIAJE_GEOS.indexOf(s)];
    const conf = { scale: n(v, 'escala'), fold: Math.round(n(v, 'pliegue')), form: n(v, 'forma'), geoA: geo(v.geoA as string), geoB: v.geoB === 'Ninguna' ? 0 : geo(v.geoB as string) + 1, morph: n(v, 'morph'), union: n(v, 'union'), size: n(v, 'size'), radius: n(v, 'radius'), planes: n(v, 'planes'), sfM: n(v, 'sfM'), sfN: n(v, 'sfN'), repeat: !!v.repetir, disorder: n(v, 'desorden'), time: n(v, 'animacion') > 0 ? mul(TIME, n(v, 'animacion')) : undefined };
    return sdfv(p => viajeField(p, conf), Math.max(1.5, conf.scale * 1.5));
  },
});

defineOp({
  id: 'campo.ruido', label: 'Ruido fractal', family: 'campo', hint: 'Ruido de valor 3D en capas (fBm), entre 0 y 1',
  inputs: [], output: 'field', backends: ['js', 'glsl'], domain: 'espacio', temporal: 'estático', cost: 'medio',
  params: [nump('frecuencia', 'Frecuencia', 2, 0.1, 20), nump('octavas', 'Octavas', 4, 1, 6, 1), nump('desfase', 'Desfase (otra muestra)', 0, 0, 100, 0.1)],
  cook: (_c, _i, v) => ({ kind: 'field', sdf: false, extent: 2, at: p => fbm(add(mul(p, n(v, 'frecuencia')), n(v, 'desfase') * 1.37), Math.round(n(v, 'octavas'))) }),
});

/* combine --------------------------------------------------------------------------------------- */
const two = (id: string, label: string, hint: string, f: (a: E, b: E, v: ParamValues) => E, params: OpParam[], ext: (a: number, b: number) => number = Math.max) =>
  defineOp({ id, label, hint, family: 'combinar', output: 'sdf', backends: ['js', 'glsl'], domain: 'espacio', temporal: 'estático', cost: 'ligero', params,
    inputs: [{ key: 'a', label: 'A', type: 'sdf' }, { key: 'b', label: 'B', type: 'sdf' }],
    cook: (_c, i, v) => { const a = fieldIn(i, 'a'), b = fieldIn(i, 'b'); return sdfv(p => f(a.at(p), b.at(p), v), ext(a.extent, b.extent)); } });
defineOp({
  id: 'comb.union', label: 'Unión', family: 'combinar', hint: 'Junta varios sólidos; con suavidad se funden', output: 'sdf', backends: ['js', 'glsl'], domain: 'espacio', temporal: 'estático', cost: 'ligero',
  inputs: [{ key: 'campos', label: 'Sólidos', type: 'sdf', multi: true }], params: [nump('suavidad', 'Suavidad', 0, 0, 1)],
  validate: () => null,
  cook: (_c, i, v) => { const fs = (i.campos as FieldValue[]) ?? []; if (!fs.length) throw new Error('sin sólidos que unir'); return sdfv(p => fs.slice(1).reduce((d, f) => smin(d, f.at(p), n(v, 'suavidad')), fs[0].at(p)), Math.max(...fs.map(f => f.extent))); },
});
two('comb.interseccion', 'Intersección', 'Solo lo que ocupan los dos', (a, b, v) => smax(a, b, n(v, 'suavidad')), [nump('suavidad', 'Suavidad', 0, 0, 1)], Math.min);   // fits inside the smaller
two('comb.resta', 'Resta', 'A menos B', (a, b, v) => smax(a, neg(b), n(v, 'suavidad')), [nump('suavidad', 'Suavidad', 0, 0, 1)], a => a);
two('comb.mezcla', 'Transformar A → B', 'Interpola las dos distancias: una forma se convierte en la otra', (a, b, v) => mix(a, b, n(v, 't')), [nump('t', 'Cantidad', 0.5, 0, 1)]);

/* domain ---------------------------------------------------------------------------------------- */
const dom = (id: string, label: string, hint: string, params: OpParam[], warp: (p: E, v: ParamValues) => E, post: (d: E, v: ParamValues, p: E) => E = d => d, ext: (e: number, v: ParamValues) => number = e => e) =>
  defineOp({ id, label, hint, family: id.startsWith('def.') ? 'deformar' : 'dominio', output: 'sdf', backends: ['js', 'glsl'], domain: 'espacio', temporal: 'estático', cost: 'ligero', params,
    inputs: [{ key: 'campo', label: 'Sólido', type: 'sdf' }],
    cook: (_c, i, v) => { const f = fieldIn(i, 'campo'); return sdfv(p => post(f.at(warp(p, v)), v, p), ext(f.extent, v)); } });
dom('dom.mover', 'Mover', 'Traslada el sólido', [nump('x', 'X', 0, -10, 10), nump('y', 'Y', 0, -10, 10), nump('z', 'Z', 0, -10, 10)],
  (p, v) => sub(p, vec3(n(v, 'x'), n(v, 'y'), n(v, 'z'))), undefined, (e, v) => e + Math.max(Math.abs(n(v, 'x')), Math.abs(n(v, 'y')), Math.abs(n(v, 'z'))));
dom('dom.rotar', 'Rotar', 'Gira el sólido (grados)', [nump('x', 'Eje X', 0, -180, 180, 1), nump('y', 'Eje Y', 0, -180, 180, 1), nump('z', 'Eje Z', 0, -180, 180, 1)],
  (p, v) => rotate(p, n(v, 'x'), n(v, 'y'), n(v, 'z')), undefined, e => e * 1.05);
dom('dom.escalar', 'Escalar', 'Cambia el tamaño sin deformar la distancia', [nump('s', 'Escala', 1, 0.05, 10)],
  (p, v) => div(p, n(v, 's')), (d, v) => mul(d, n(v, 's')), (e, v) => e * n(v, 's'));
dom('dom.estirar', 'Estirar', 'Escala distinta por eje (la distancia se corrige por el eje más comprimido)', [nump('x', 'X', 1, 0.05, 10), nump('y', 'Y', 1, 0.05, 10), nump('z', 'Z', 1, 0.05, 10)],
  (p, v) => div(p, vec3(n(v, 'x'), n(v, 'y'), n(v, 'z'))), (d, v) => mul(d, Math.min(n(v, 'x'), n(v, 'y'), n(v, 'z'))), (e, v) => e * Math.max(n(v, 'x'), n(v, 'y'), n(v, 'z')));
dom('dom.torcer', 'Torcer', 'Retuerce el sólido alrededor del eje vertical', [nump('vueltas', 'Torsión (rad por unidad)', 1, -8, 8)],
  (p, v) => { const a = mul(Y(p), n(v, 'vueltas')), c = cos(a), s = sin(a); return vec3(sub(mul(c, X(p)), mul(s, Z(p))), Y(p), add(mul(s, X(p)), mul(c, Z(p)))); },
  (d, v) => mul(d, 1 / Math.sqrt(1 + (n(v, 'vueltas') * 0.8) ** 2)), e => e * 1.1);
dom('dom.repetir', 'Repetir', 'Copias en rejilla (con límite por eje)', [nump('periodo', 'Separación', 1.5, 0.1, 10), nump('nx', 'Copias en X (a cada lado)', 1, 0, 8, 1), nump('ny', 'Copias en Y', 0, 0, 8, 1), nump('nz', 'Copias en Z', 1, 0, 8, 1)],
  (p, v) => { const s = n(v, 'periodo'), l = vec3(n(v, 'nx'), n(v, 'ny'), n(v, 'nz')); return sub(p, mul(clamp(floor(add(div(p, s), 0.5)), neg(l), l), s)); },
  undefined, (e, v) => e + n(v, 'periodo') * Math.max(n(v, 'nx'), n(v, 'ny'), n(v, 'nz')));
dom('dom.espejo', 'Espejo', 'Refleja por los ejes elegidos (simetría)', [boolp('x', 'Eje X', true), boolp('y', 'Eje Y', false), boolp('z', 'Eje Z', false), nump('desfase', 'Separación', 0, 0, 5)],
  (p, v) => { const o = n(v, 'desfase'); const ax = (on: unknown, c: E) => (on ? sub(abs(c), o) : c); return vec3(ax(v.x, X(p)), ax(v.y, Y(p)), ax(v.z, Z(p))); },
  undefined, (e, v) => e + n(v, 'desfase'));
dom('dom.plegar', 'Plegar (kaliset)', 'El pliegue del Viaje fractal: abs(p)/|p|² − forma, varias veces', [nump('iteraciones', 'Pliegues', 2, 1, 5, 1), nump('forma', 'Forma', 0.53, 0.2, 0.9)],
  p => p, undefined);
// the fold needs the distance rescaled by the accumulated derivative: replace the generic one
const fold = getOp('dom.plegar')!;
fold.cook = (_c, i, v) => {
  const f = fieldIn(i, 'campo'), it = Math.round(n(v, 'iteraciones')), form = n(v, 'forma');
  return sdfv(p => { let q = p, dr: E = num(1); for (let k = 0; k < it; k++) { const m2 = max(dot(q, q), 0.05); q = sub(div(abs(q), m2), form); dr = div(dr, m2); } return div(f.at(q), dr); }, Math.max(f.extent, 1.5));
};

/* deform ---------------------------------------------------------------------------------------- */
defineOp({
  id: 'def.desplazar', label: 'Desplazar con un campo', family: 'deformar', hint: 'Empuja la superficie según un campo (ruido si no se conecta ninguno)', output: 'sdf', backends: ['js', 'glsl'], domain: 'espacio', temporal: 'estático', cost: 'medio',
  inputs: [{ key: 'campo', label: 'Sólido', type: 'sdf' }, { key: 'por', label: 'Campo que empuja', type: 'field', optional: true }],
  params: [nump('amplitud', 'Amplitud', 0.15, -1, 1), nump('frecuencia', 'Frecuencia (sin campo)', 2.5, 0.1, 20), nump('octavas', 'Octavas (sin campo)', 4, 1, 6, 1)],
  cook: (_c, i, v) => {
    const f = fieldIn(i, 'campo'), by = i.por as FieldValue | undefined, a = n(v, 'amplitud');
    const push = (p: E) => (by ? by.at(p) : fbm(mul(p, n(v, 'frecuencia')), Math.round(n(v, 'octavas'))));
    return sdfv(p => mul(add(f.at(p), mul(sub(push(p), 0.5), 2 * a)), 1 / (1 + Math.abs(a) * 1.5)), f.extent + Math.abs(a));
  },
});
dom('def.invertir', 'Invertir (complemento)', 'Lo sólido pasa a vacío y al revés', [], p => p, d => neg(d));
dom('def.cascara', 'Cáscara', 'Vacía el sólido y deja una piel', [nump('grosor', 'Grosor', 0.05, 0.005, 1)], p => p, (d, v) => sub(abs(d), n(v, 'grosor')), (e, v) => e + n(v, 'grosor'));
dom('def.redondear', 'Inflar', 'Engorda (o adelgaza) el sólido', [nump('r', 'Cantidad', 0.05, -1, 1)], p => p, (d, v) => sub(d, n(v, 'r')), (e, v) => e + Math.max(0, n(v, 'r')));
dom('def.ondas', 'Ondas', 'Ondulación senoidal de la superficie', [nump('amplitud', 'Amplitud', 0.06, -0.5, 0.5), nump('frecuencia', 'Frecuencia', 6, 0.5, 40)], p => p,
  (d, v, p) => { const f = n(v, 'frecuencia'); return mul(add(d, mul(mul(mul(sin(mul(X(p), f)), sin(mul(Y(p), f))), sin(mul(Z(p), f))), n(v, 'amplitud'))), 1 / (1 + Math.abs(n(v, 'amplitud')) * f * 0.6)); },
  (e, v) => e + Math.abs(n(v, 'amplitud')));

export { P };
