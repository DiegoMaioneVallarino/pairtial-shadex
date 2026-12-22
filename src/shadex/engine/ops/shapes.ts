/**
 * More shapes and more ways to transform them, several of them alive in time (they read `time`), so the
 * procedural forms of the shader move by themselves: new primitives (capsule, capped cone, hexagonal prism,
 * chain link, cross, superellipsoid), bend, polar repetition, animated rotation, undulation, floating,
 * pulse between two shapes and onion layers.
 */
import { TIME, num, add, sub, mul, div, neg, abs, min, max, clamp, mix, length, dot, vec2, vec3, swz, X, Y, Z, sin, cos, mod, atan2, pow, step, maxc, type E } from '../expr';
import { defineOp, type OpParam, type ParamValues } from '../registry';
import { nump, selp, sdBox } from './fields';
import type { FieldValue } from '../types';

const n = (p: ParamValues, k: string) => p[k] as number;
const sdfv = (at: (p: E) => E, extent: number): FieldValue => ({ kind: 'field', sdf: true, at, extent });
const prim = (id: string, label: string, hint: string, params: OpParam[], at: (p: E, v: ParamValues) => E, extent: (v: ParamValues) => number) =>
  defineOp({ id, label, hint, family: 'campo', inputs: [], output: 'sdf', backends: ['js', 'glsl'], domain: 'espacio', temporal: 'estático', cost: 'ligero', params, cook: (_c, _i, v) => sdfv(p => at(p, v), extent(v)) });

/* primitives -------------------------------------------------------------------------------------- */
prim('sdf.capsula', 'Cápsula', 'Segmento vertical con radio', [nump('radio', 'Radio', 0.3, 0.01, 10), nump('alto', 'Altura del segmento', 1.2, 0, 20)],
  (p, v) => sub(length(vec3(X(p), sub(Y(p), clamp(Y(p), -n(v, 'alto') / 2, n(v, 'alto') / 2)), Z(p))), n(v, 'radio')), v => n(v, 'alto') / 2 + n(v, 'radio') * 1.1);
prim('sdf.cono', 'Cono truncado', 'Tronco de cono vertical (radio de abajo y de arriba)', [nump('alto', 'Altura', 1.4, 0.01, 20), nump('abajo', 'Radio abajo', 0.7, 0, 10), nump('arriba', 'Radio arriba', 0.15, 0, 10)],
  (p, v) => {
    // capped cone (Quilez), written with step() instead of branches
    const h = n(v, 'alto') / 2, r1 = n(v, 'abajo'), r2 = n(v, 'arriba');
    const q = vec2(length(swz(p, 'xz')), Y(p)), k1 = vec2(r2, h), k2 = vec2(r2 - r1, 2 * h);
    const rr = mix(r2, r1, step(Y(q), 0));
    const ca = vec2(sub(X(q), min(X(q), rr)), sub(abs(Y(q)), h));
    const cb = add(sub(q, k1), mul(k2, clamp(div(dot(sub(k1, q), k2), (r2 - r1) ** 2 + 4 * h * h), 0, 1)));
    const inside = mul(sub(1, step(0, X(cb))), sub(1, step(0, Y(ca))));
    return mul(sub(1, mul(inside, 2)), pow(min(dot(ca, ca), dot(cb, cb)), 0.5));
  }, v => Math.max(n(v, 'alto') / 2, n(v, 'abajo'), n(v, 'arriba')) * 1.15);
prim('sdf.prismaHex', 'Prisma hexagonal', 'Prisma de seis lados a lo largo de Z', [nump('radio', 'Radio', 0.6, 0.01, 10), nump('largo', 'Largo', 0.5, 0.01, 10)],
  (p, v) => {
    const k = [-0.8660254, 0.5, 0.57735], hx = n(v, 'radio'), hy = n(v, 'largo');
    let q = abs(p);
    const fold = mul(min(dot(vec2(k[0], k[1]), swz(q, 'xy')), 0), 2);
    q = vec3(sub(X(q), mul(fold, k[0])), sub(Y(q), mul(fold, k[1])), Z(q));
    const dx = mul(length(sub(swz(q, 'xy'), vec2(clamp(X(q), -k[2] * hx, k[2] * hx), hx))), sub(mul(step(hx, Y(q)), 2), 1));
    const d = vec2(dx, sub(Z(q), hy));
    return add(min(max(X(d), Y(d)), 0), length(max(d, 0)));
  }, v => Math.max(n(v, 'radio'), n(v, 'largo')) * 1.25);
prim('sdf.eslabon', 'Eslabón', 'Eslabón de cadena (toro estirado)', [nump('largo', 'Largo', 0.4, 0, 10), nump('radio', 'Radio', 0.45, 0.01, 10), nump('grosor', 'Grosor', 0.14, 0.005, 5)],
  (p, v) => { const q = vec3(X(p), max(sub(abs(Y(p)), n(v, 'largo')), 0), Z(p)); return sub(length(vec2(sub(length(swz(q, 'xy')), n(v, 'radio')), Z(q))), n(v, 'grosor')); },
  v => (n(v, 'largo') + n(v, 'radio') + n(v, 'grosor')) * 1.15);
prim('sdf.cruz', 'Cruz 3D', 'Tres barras que se cruzan en el centro', [nump('largo', 'Largo', 1, 0.01, 10), nump('grosor', 'Grosor', 0.25, 0.005, 5)],
  (p, v) => { const L = n(v, 'largo'), t = n(v, 'grosor'); return min(min(sdBox(p, vec3(L, t, t)), sdBox(p, vec3(t, L, t))), sdBox(p, vec3(t, t, L))); }, v => n(v, 'largo') * 1.1);
prim('sdf.superelipsoide', 'Superelipsoide', 'Entre esfera (2), cubo redondeado (>4) y estrella (<1)', [nump('radio', 'Radio', 0.9, 0.01, 10), nump('forma', 'Exponente', 4, 0.6, 12)],
  (p, v) => {
    const e = n(v, 'forma'), a = div(abs(p), n(v, 'radio'));
    const s = pow(add(add(pow(add(X(a), 1e-6), e), pow(add(Y(a), 1e-6), e)), pow(add(Z(a), 1e-6), e)), 1 / e);
    // not an exact distance: scaled down so the tracer never overshoots
    return mul(sub(s, 1), n(v, 'radio') * (e < 2 ? 0.35 : 0.6));
  }, v => n(v, 'radio') * (n(v, 'forma') < 1 ? 1.2 : 1.6));

/* domain ------------------------------------------------------------------------------------------ */
const dom = (id: string, label: string, hint: string, params: OpParam[], warp: (p: E, v: ParamValues) => E, post: (d: E, v: ParamValues) => E = d => d, ext: (e: number, v: ParamValues) => number = e => e, temporal: 'estático' | 'animado' = 'estático') =>
  defineOp({ id, label, hint, family: 'dominio', output: 'sdf', backends: ['js', 'glsl'], domain: 'espacio', temporal, cost: 'ligero', params, inputs: [{ key: 'campo', label: 'Sólido', type: 'sdf' }],
    cook: (_c, i, v) => { const f = i.campo as FieldValue; return sdfv(p => post(f.at(warp(p, v)), v), ext(f.extent, v)); } });
const rotAxis = (p: E, axis: string, a: E): E => {
  const c = cos(a), s = sin(a);
  if (axis === 'x') return vec3(X(p), sub(mul(c, Y(p)), mul(s, Z(p))), add(mul(s, Y(p)), mul(c, Z(p))));
  if (axis === 'z') return vec3(sub(mul(c, X(p)), mul(s, Y(p))), add(mul(s, X(p)), mul(c, Y(p))), Z(p));
  return vec3(sub(mul(c, X(p)), mul(s, Z(p))), Y(p), add(mul(s, X(p)), mul(c, Z(p))));
};
dom('dom.doblar', 'Doblar', 'Curva el espacio a lo largo de X (como una lámina que se arquea)', [nump('curvatura', 'Curvatura', 0.8, -6, 6)],
  (p, v) => { const k = n(v, 'curvatura'), a = mul(X(p), k), c = cos(a), s = sin(a); return vec3(sub(mul(c, X(p)), mul(s, Y(p))), add(mul(s, X(p)), mul(c, Y(p))), Z(p)); },
  (d, v) => mul(d, 1 / (1 + Math.abs(n(v, 'curvatura')) * 0.8)), e => e * 1.15);
dom('dom.polar', 'Repetición polar', 'Copias alrededor del eje vertical (como pétalos o radios), opcionalmente alejadas del centro', [nump('copias', 'Copias', 6, 2, 32, 1), nump('radio', 'Distancia al eje', 0.6, 0, 10)],
  (p, v) => {
    const k = Math.round(n(v, 'copias')), sec = (2 * Math.PI) / k, r = length(swz(p, 'xz'));
    const a = sub(mod(add(atan2(Z(p), X(p)), sec / 2), sec), sec / 2);
    return vec3(sub(mul(r, cos(a)), n(v, 'radio')), Y(p), mul(r, sin(a)));
  }, undefined, (e, v) => e + n(v, 'radio'));
dom('dom.girar', 'Girar en el tiempo', 'Rotación continua alrededor de un eje (velocidad en radianes por segundo)', [selp('eje', 'Eje', ['y', 'x', 'z']), nump('velocidad', 'Velocidad', 0.6, -6, 6), nump('angulo', 'Ángulo inicial', 0, -6.283, 6.283)],
  (p, v) => rotAxis(p, v.eje as string, add(mul(TIME, -n(v, 'velocidad')), -n(v, 'angulo'))), undefined, e => e, 'animado');
dom('dom.ondular', 'Ondular', 'Ondas que recorren el espacio y lo desplazan (se mueven con el tiempo)', [nump('amplitud', 'Amplitud', 0.12, 0, 1), nump('frecuencia', 'Frecuencia', 3, 0.2, 20), nump('velocidad', 'Velocidad', 1, -8, 8)],
  (p, v) => add(p, mul(sin(add(mul(swz(p, 'yzx'), n(v, 'frecuencia')), mul(TIME, n(v, 'velocidad')))), n(v, 'amplitud'))),
  (d, v) => mul(d, 1 / (1 + n(v, 'amplitud') * n(v, 'frecuencia') * 0.9)), (e, v) => e + n(v, 'amplitud'), 'animado');
dom('dom.flotar', 'Flotar', 'Va y viene a lo largo de un eje', [selp('eje', 'Eje', ['y', 'x', 'z']), nump('amplitud', 'Amplitud', 0.15, 0, 3), nump('velocidad', 'Velocidad', 1, 0, 10), nump('fase', 'Fase', 0, 0, 6.283)],
  (p, v) => { const o = mul(sin(add(mul(TIME, n(v, 'velocidad')), n(v, 'fase'))), n(v, 'amplitud')); const ax = v.eje as string; return vec3(ax === 'x' ? sub(X(p), o) : X(p), ax === 'y' ? sub(Y(p), o) : Y(p), ax === 'z' ? sub(Z(p), o) : Z(p)); },
  undefined, (e, v) => e + n(v, 'amplitud'), 'animado');

/* combine and deform ------------------------------------------------------------------------------ */
defineOp({
  id: 'comb.pulso', label: 'Pulso entre formas', family: 'combinar', hint: 'La forma se transforma de A a B y vuelve, una y otra vez',
  inputs: [{ key: 'a', label: 'A', type: 'sdf' }, { key: 'b', label: 'B', type: 'sdf' }], output: 'sdf', backends: ['js', 'glsl'], domain: 'espacio', temporal: 'animado', cost: 'ligero',
  params: [nump('velocidad', 'Velocidad', 0.7, 0, 8), nump('fase', 'Fase', 0, 0, 6.283)],
  cook: (_c, i, v) => { const a = i.a as FieldValue, b = i.b as FieldValue; return sdfv(p => mix(a.at(p), b.at(p), add(0.5, mul(sin(add(mul(TIME, n(v, 'velocidad')), n(v, 'fase'))), 0.5))), Math.max(a.extent, b.extent)); },
});
defineOp({
  id: 'def.capas', label: 'Capas (cebolla)', family: 'deformar', hint: 'Vacía el sólido en varias pieles concéntricas',
  inputs: [{ key: 'campo', label: 'Sólido', type: 'sdf' }], output: 'sdf', backends: ['js', 'glsl'], domain: 'espacio', temporal: 'estático', cost: 'ligero',
  params: [nump('capas', 'Capas', 2, 1, 5, 1), nump('grosor', 'Grosor', 0.04, 0.003, 0.5)],
  cook: (_c, i, v) => { const f = i.campo as FieldValue, t = n(v, 'grosor'); return sdfv(p => { let d = f.at(p); for (let k = 0; k < Math.round(n(v, 'capas')); k++) d = sub(abs(d), t * Math.pow(0.55, k)); return d; }, f.extent + t); },
});
export const _unused = [num, neg, maxc];
