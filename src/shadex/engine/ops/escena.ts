/**
 * Operators for full scenes traced by the shader (the "Escena programable" layer): paths through space
 * that the camera can fly along, tunnels around them, turbulence, log-polar spirals, inversion and
 * folding fractals that publish their orbit trap, and 2D bands around curves that publish their own
 * coordinates (parameter along the curve, distance to it) so patterns can be laid on them.
 */
import { TIME, num, add, sub, mul, div, neg, abs, min, max, clamp, mix, length, dot, vec2, vec3, swz, X, Y, Z, sin, cos, floor, fract, sqrt, log, acos, atan2, pow, step, type E } from '../expr';
import { defineOp, type OpParam, type ParamValues } from '../registry';
import { nump, boolp } from './fields';
import { tag } from '../aux';
import type { FieldValue, VFieldValue } from '../types';

const n = (p: ParamValues, k: string) => p[k] as number;
const sdfv = (at: (p: E) => E, extent: number): FieldValue => ({ kind: 'field', sdf: true, at, extent });
const vf = (at: (p: E) => E, extent: number): VFieldValue => ({ kind: 'vfield', at, extent });
const smooth01 = (x: E) => { const c = clamp(x, 0, 1); return mul(mul(c, c), sub(3, mul(c, 2))); };
// low-discrepancy sequences (golden ratio, plastic number) instead of a hash: well spread, and exactly the
// same in float32 on any GPU as in the CPU (a hash amplifies rounding until the path differs)
const seq = (i: E, k: number, salt: number) => fract(add(mul(i, k), salt));

/* paths ------------------------------------------------------------------------------------------ */
const pathOp = (id: string, label: string, hint: string, params: OpParam[], at: (z: E, v: ParamValues) => E, extent: (v: ParamValues) => number) =>
  defineOp({ id, label, hint, family: 'vectores', inputs: [], output: 'vfield', backends: ['js', 'glsl'], domain: 'espacio', temporal: 'animado', cost: 'ligero', params,
    cook: (_c, _i, v) => vf(p => { const o = at(Z(p), v); return vec3(X(o), Y(o), 0); }, extent(v)) });

pathOp('camino.seno', 'Camino senoidal', 'Un recorrido que serpentea en profundidad (senos en X e Y) y además deriva con el tiempo. La cámara de vuelo y «Seguir camino» lo comparten',
  [nump('ax', 'Amplitud X', 1, -10, 10), nump('fx', 'Frecuencia X', 0.3, 0, 4), nump('ay', 'Amplitud Y', 1, -10, 10), nump('fy', 'Frecuencia Y', 0.2, 0, 4),
    nump('bx', 'Cruce en X (coseno de Y)', 0, -10, 10), nump('by', 'Cruce en Y (seno de X)', 0, -10, 10),
    nump('a2', 'Segunda onda', 0, 0, 5), nump('f2', 'Frecuencia de la segunda', 0.7, 0, 4),
    nump('deriva', 'Deriva en el tiempo', 0, 0, 5), nump('vderiva', 'Velocidad de deriva', 1, 0, 5)],
  (z, v) => {
    const t = mul(TIME, n(v, 'vderiva')), dv = n(v, 'deriva');
    const x = add(add(mul(add(cos(mul(t, 0.5)), sin(mul(t, 0.3))), dv), mul(sin(mul(z, n(v, 'fx'))), -n(v, 'ax'))), mul(sin(add(mul(z, n(v, 'f2')), 1.3)), n(v, 'a2')));
    const y = add(add(mul(add(sin(mul(t, 0.5)), cos(mul(t, 0.2))), dv), mul(cos(mul(z, n(v, 'fy'))), -n(v, 'ay'))), mul(cos(add(mul(z, n(v, 'f2') * 0.8), 0.7)), n(v, 'a2')));
    const cx = n(v, 'bx') ? mul(cos(mul(z, n(v, 'fy'))), n(v, 'bx')) : 0, cy = n(v, 'by') ? mul(sin(mul(z, n(v, 'fx'))), n(v, 'by')) : 0;
    return vec2(add(x, cx), add(y, cy));
  }, v => Math.abs(n(v, 'ax')) + Math.abs(n(v, 'ay')) + Math.abs(n(v, 'bx')) + Math.abs(n(v, 'by')) + n(v, 'a2') + n(v, 'deriva') * 2);

pathOp('camino.puntos', 'Camino por puntos', 'Recorrido suave entre puntos al azar alrededor del eje (como una spline): cada tramo va a otro punto',
  [nump('rmin', 'Radio mínimo', 2.6, 0, 20), nump('rmax', 'Radio máximo', 5.4, 0, 20), nump('tramo', 'Largo de cada tramo', 4.5, 0.5, 40), nump('semilla', 'Semilla', 0, 0, 999, 1)],
  (z, v) => {
    const s = div(z, n(v, 'tramo')), i = floor(s), f = smooth01(sub(s, i)), sd = n(v, 'semilla') * 7.31;
    const pt = (k: E) => {
      const a = mul(seq(k, 0.6180339887, 0.13 + sd * 0.618), 6.2831853);
      const r = add(n(v, 'rmin'), mul(fract(mul(seq(k, 0.7548776662, 0.41 + sd * 0.317), 3.7)), n(v, 'rmax') - n(v, 'rmin')));
      return mul(vec2(cos(a), sin(a)), r);
    };
    return mix(pt(i), pt(add(i, 1)), f);
  }, v => n(v, 'rmax'));

defineOp({
  id: 'dom.camino', label: 'Seguir camino', family: 'dominio', hint: 'Desplaza el espacio para que su eje Z siga un camino: un tubo recto se vuelve un túnel que serpentea',
  inputs: [{ key: 'campo', label: 'Sólido', type: 'sdf' }, { key: 'camino', label: 'Camino', type: 'vfield' }], output: 'sdf', backends: ['js', 'glsl'], domain: 'espacio', temporal: 'animado', cost: 'ligero',
  params: [nump('seguridad', 'Paso seguro', 0.75, 0.1, 1)],
  cook: (_c, i, v) => {
    const f = i.campo as FieldValue, c = i.camino as VFieldValue;
    return sdfv(p => mul(f.at(sub(p, c.at(vec3(0, 0, Z(p))))), n(v, 'seguridad')), f.extent + c.extent);
  },
});

/* tunnels and space ------------------------------------------------------------------------------ */
defineOp({
  id: 'sdf.tubo', label: 'Tubo (interior)', family: 'campo', hint: 'El interior de un tubo infinito a lo largo de Z: el vacío está dentro y las paredes alrededor. Su radio puede respirar con la profundidad y el tiempo',
  inputs: [], output: 'sdf', backends: ['js', 'glsl'], domain: 'espacio', temporal: 'animado', cost: 'ligero',
  params: [nump('radio', 'Radio', 1, 0.05, 20), nump('ondA', 'Respiración', 0.06, 0, 0.5), nump('ondF', 'Frecuencia', 1.9, 0, 10), nump('ondV', 'Velocidad', 2.2, -10, 10),
    nump('ond2', 'Respiración lenta', 0.03, 0, 0.5), nump('lados', 'Lados (0 = redondo)', 0, 0, 12, 1), nump('giroLados', 'Giro de los lados por unidad', 0, -3, 3)],
  cook: (_c, _i, v) => sdfv(p => {
    const z = Z(p);
    const R = mul(add(add(1, mul(sin(sub(mul(z, n(v, 'ondF')), mul(TIME, n(v, 'ondV')))), n(v, 'ondA'))), mul(sin(add(mul(z, 0.37 * n(v, 'ondF')), mul(TIME, 0.36 * n(v, 'ondV')))), n(v, 'ond2'))), n(v, 'radio'));
    const k = Math.round(n(v, 'lados'));
    if (k < 3) return sub(R, length(swz(p, 'xy')));
    // polygonal section: fold the angle into one side and measure across it
    const sec = (2 * Math.PI) / k, a = add(atan2(Y(p), X(p)), mul(z, n(v, 'giroLados')));
    const f = sub(sub(a, mul(floor(div(a, sec)), sec)), sec / 2);
    return sub(mul(R, Math.cos(Math.PI / k)), mul(length(swz(p, 'xy')), cos(f)));
  }, n(v, 'radio') * 2),
});

const domOp = (id: string, label: string, hint: string, params: OpParam[], warp: (p: E, v: ParamValues) => E, post: (d: E, v: ParamValues) => E = d => d, temporal: 'estático' | 'animado' = 'estático') =>
  defineOp({ id, label, hint, family: 'dominio', output: 'sdf', backends: ['js', 'glsl'], domain: 'espacio', temporal, cost: 'ligero', params, inputs: [{ key: 'campo', label: 'Sólido', type: 'sdf' }],
    cook: (_c, i, v) => { const f = i.campo as FieldValue; return sdfv(p => post(f.at(warp(p, v)), v), f.extent); } });

const rodrigues = (p: E, ax: [number, number, number], a: E): E => {
  const L = Math.hypot(...ax) || 1, w = vec3(ax[0] / L, ax[1] / L, ax[2] / L), c = cos(a), s = sin(a);
  const cr = vec3(sub(mul(Y(w), Z(p)), mul(Z(w), Y(p))), sub(mul(Z(w), X(p)), mul(X(w), Z(p))), sub(mul(X(w), Y(p)), mul(Y(w), X(p))));
  return add(add(mul(p, c), mul(w, mul(dot(w, p), sub(1, c)))), mul(cr, s));
};
domOp('dom.rotarEje', 'Rotar sobre un eje', 'Gira alrededor de cualquier eje (x, y, z), con un ángulo fijo más una oscilación en el tiempo. El sesgo inclina además el eje Y (una rotación imperfecta, como en algunos shaders)',
  [nump('ex', 'Eje X', 0, -50, 50), nump('ey', 'Eje Y', 1, -50, 50), nump('ez', 'Eje Z', 0, -50, 50), nump('angulo', 'Ángulo', 0, -6.283, 6.283), nump('oscila', 'Oscilación', 0, -3.2, 3.2), nump('velocidad', 'Velocidad', 0.5, 0, 6),
    nump('sesgo', 'Sesgo', 0, -1, 1)],
  (p, v) => {
    const a = add(n(v, 'angulo'), mul(sin(mul(TIME, n(v, 'velocidad'))), n(v, 'oscila')));
    const r = rodrigues(p, [n(v, 'ex'), n(v, 'ey'), n(v, 'ez')], a);
    return n(v, 'sesgo') ? add(r, vec3(0, mul(mul(sin(a), n(v, 'sesgo')), Y(p)), 0)) : r;
  }, undefined, 'animado');

domOp('dom.turbulencia', 'Turbulencia', 'Suma de senos que se pliegan sobre sí mismos (cada octava más fina y más débil): remolinos que se mueven solos',
  [nump('octavas', 'Octavas', 4, 1, 8, 1), nump('frecuencia', 'Frecuencia', 0.6, 0.05, 6), nump('amplitud', 'Amplitud', 0.6, 0, 3), nump('velocidad', 'Velocidad', 0.5, -4, 4),
    boolp('compensar', 'Corregir la distancia (paso seguro)', true)],
  (p, v) => {
    let q = p;
    for (let k = 1; k <= Math.round(n(v, 'octavas')); k++)
      q = add(q, mul(sin(add(mul(swz(q, 'yzx'), k * n(v, 'frecuencia')), mul(TIME, n(v, 'velocidad')))), n(v, 'amplitud') / k));
    return q;
  }, (d, v) => (v.compensar === false ? d : mul(d, 1 / (1 + n(v, 'amplitud') * n(v, 'frecuencia') * 1.5))), 'animado');

defineOp({
  id: 'dom.espiralLog', label: 'Espiral logarítmica', family: 'dominio', hint: 'Coordenadas log-polares alrededor del eje Z: lo que se repite en ellas se enrolla en una espiral que se hunde sin fin. Publica el radio como trampa de órbita',
  inputs: [{ key: 'campo', label: 'Sólido', type: 'sdf' }], output: 'sdf', backends: ['js', 'glsl'], domain: 'espacio', temporal: 'animado', cost: 'ligero',
  params: [nump('torsion', 'Torsión', 0.3183, -2, 2), nump('giro', 'Giro', 1, -4, 4), nump('avance', 'Avance', 1, -4, 4), nump('lobulos', 'Lóbulos', 5, 0, 16, 1), nump('ondulacion', 'Ondulación', 0.5, 0, 2),
    nump('mezclaZ', 'Mezcla de profundidad', 0.3, -2, 2), nump('desfase', 'Desfase', 0.5, -2, 2),
    boolp('porRadio', 'Multiplicar por el radio (más denso cerca del eje)', false)],
  cook: (_c, i, v) => {
    const f = i.campo as FieldValue;
    return sdfv(p => {
      const r = max(length(swz(p, 'xy')), 1e-4), a = sub(atan2(X(p), Y(p)), mul(TIME, n(v, 'giro'))), o = n(v, 'desfase');
      const q = vec3(add(sub(add(log(r), mul(a, n(v, 'torsion'))), mul(TIME, n(v, 'avance'))), o), add(mul(sin(mul(a, n(v, 'lobulos'))), n(v, 'ondulacion')), o), add(add(div(Y(p), r), mul(Z(p), n(v, 'mezclaZ'))), o));
      const d = f.at(q);
      return v.porRadio === true ? tag(mul(d, r), { trap: r }) : tag(d, { trap: r });
    }, f.extent);
  },
});

/* fractals --------------------------------------------------------------------------------------- */
defineOp({
  id: 'sdf.inversion', label: 'Fractal de inversión', family: 'campo', hint: 'Repite el espacio en celdas y lo invierte en una esfera, una y otra vez (como un empaquetado de Apolonio). Publica su trampa de órbita para colorear',
  inputs: [], output: 'sdf', backends: ['js', 'glsl'], domain: 'espacio', temporal: 'estático', cost: 'medio',
  params: [nump('iteraciones', 'Iteraciones', 9, 1, 16, 1), nump('k', 'Desplazamiento de la inversión', 0.25, 0.01, 2), nump('escala', 'Escala del resultado', 1, 0.01, 20)],
  cook: (_c, _i, v) => sdfv(p => {
    let q = p, R: E = num(1), s: E, trap: E = num(10);
    for (let j = 0; j < Math.round(n(v, 'iteraciones')); j++) {
      q = sub(q, floor(add(q, 0.5)));
      s = add(dot(q, q), n(v, 'k'));
      R = mul(R, s);
      trap = min(trap, s);
      q = div(q, s);
    }
    return tag(mul(R, n(v, 'escala')), { trap });
  }, 1.5),
});

defineOp({
  id: 'sdf.kifs', label: 'Fractal de pliegues (KIFS)', family: 'campo', hint: 'Pliega el espacio con valores absolutos y lo reescala según su distancia (pseudo-kleiniano): musgos, corales y catedrales. Publica log2 de su escala como trampa de órbita',
  inputs: [], output: 'sdf', backends: ['js', 'glsl'], domain: 'espacio', temporal: 'animado', cost: 'pesado',
  params: [nump('iteraciones', 'Iteraciones', 20, 1, 30, 1), nump('numerador', 'Numerador', 6.7, 0.5, 20), nump('a', 'Peso cuadrático', 0.55, 0, 3), nump('b', 'Término constante', 0.24, 0.01, 3),
    nump('pulso', 'Pulso en el tiempo', 0.005, 0, 0.2), nump('ox', 'Pliegue X', 2.2, 0, 8), nump('oy', 'Pliegue Y', 3.6, 0, 8), nump('oz', 'Pliegue Z', 3.1, 0, 8),
    nump('tx', 'Traslación X', 0, -8, 8), nump('ty', 'Traslación Y', 3.5, -8, 8), nump('tz', 'Traslación Z', 0, -8, 8), nump('escala', 'Escala inicial', 3, 0.1, 20)],
  cook: (_c, _i, v) => sdfv(p => {
    let q = p, s: E = num(n(v, 'escala'));
    const a = add(n(v, 'a'), mul(cos(TIME), n(v, 'pulso'))), off = vec3(n(v, 'ox'), n(v, 'oy'), n(v, 'oz')), tr = vec3(n(v, 'tx'), n(v, 'ty'), n(v, 'tz'));
    for (let j = 0; j < Math.round(n(v, 'iteraciones')); j++) {
      const e = div(n(v, 'numerador'), max(abs(dot(q, add(mul(q, a), n(v, 'b')))), 1e-6));
      s = mul(s, e);
      q = sub(tr, abs(sub(mul(abs(q), e), off)));
    }
    return tag(div(Y(q), s), { trap: div(log(s), Math.LN2) });
  }, 6),
});

/* 2D bands around curves (the shader lays them on a plane) ------------------------------------- */
const band = (id: string, label: string, hint: string, params: OpParam[], frame: (xy: E, v: ParamValues) => { u: E; v: E; uw: E; r: E }) =>
  defineOp({ id, label, hint, family: 'campo', inputs: [], output: 'sdf', backends: ['js', 'glsl'], domain: 'espacio', temporal: 'animado', cost: 'ligero', params,
    cook: (_c, _i, v) => sdfv(p => { const f = frame(swz(p, 'xy'), v); return tag(sub(f.v, f.r), { u: f.u, v: f.v, uw: f.uw, vr: f.r }); }, 1.5) });
const animated = (base: number, amp: number, freq: number, ph: number, speed: number): E => add(base, mul(sin(add(mul(TIME, freq * speed), ph)), amp));

band('sdf2.parabola', 'Banda en parábola', 'Banda alrededor de un arco de parábola (distancia exacta de Íñigo Quílez). Publica la posición a lo largo del arco y la distancia a él, para pintar sobre la banda',
  [nump('ancho', 'Semiancho', 0.4, 0.02, 4), nump('alto', 'Altura', 0.25, -3, 3), nump('grosor', 'Grosor', 0.25, 0.005, 2),
    nump('vancho', 'Respira el ancho', 0.1, 0, 1), nump('valto', 'Respira la altura', 1, 0, 1), nump('vgrosor', 'Respira el grosor', 0.1, 0, 1), nump('velocidad', 'Velocidad', 0.5, 0, 4)],
  (xy, v) => {
    const sp = n(v, 'velocidad');
    const wi = animated(n(v, 'ancho'), n(v, 'vancho'), 0.61, 0, sp);
    const he = mul(n(v, 'alto'), add(1 - n(v, 'valto'), mul(sin(add(mul(TIME, 0.53 * sp), 2)), n(v, 'valto'))));
    const r = animated(n(v, 'grosor'), n(v, 'vgrosor'), 1.4, 1.5708, sp);
    const he2 = mul(sign0(he), max(abs(he), 1e-3));
    const px = abs(X(xy)), py = Y(xy);
    const ik = div(mul(wi, wi), he2);
    const pp = div(mul(ik, sub(sub(he2, py), mul(ik, 0.5))), 3);
    const q = div(mul(mul(px, ik), ik), 4);
    const h = sub(mul(q, q), mul(mul(pp, pp), pp));
    // both roots, chosen by the sign of h (no branches): guarded so the unused one never makes NaN
    const sh = sqrt(max(h, 0));
    const rA = pow(max(add(q, sh), 1e-12), 1 / 3);
    const xA = add(rA, div(pp, rA));
    const rB = sqrt(max(pp, 1e-12));
    const xB = mul(mul(rB, 2), cos(div(acos(clamp(div(q, mul(pp, rB)), -1, 1)), 3)));
    const x = min(mix(xB, xA, step(0, h)), wi);
    const cy = sub(he2, div(mul(mul(he2, x), x), mul(wi, wi)));
    const dist = length(vec2(sub(px, x), sub(py, cy)));
    const u = mul(x, sub(mul(step(0, X(xy)), 2), 1));
    return { u, v: dist, uw: wi, r };
  });
function sign0(e: E): E { return sub(mul(step(0, e), 2), 1); }

band('sdf2.onda', 'Banda en onda', 'Banda alrededor de una onda senoidal (distancia aproximada por la pendiente). Publica la posición a lo largo y la distancia',
  [nump('largo', 'Semilargo', 0.6, 0.05, 4), nump('amplitud', 'Amplitud', 0.12, 0, 2), nump('frecuencia', 'Frecuencia', 6, 0.1, 40), nump('grosor', 'Grosor', 0.1, 0.005, 2), nump('velocidad', 'Velocidad', 1, -6, 6)],
  (xy, v) => {
    const A = n(v, 'amplitud'), k = n(v, 'frecuencia'), ph = mul(TIME, n(v, 'velocidad'));
    const x = clamp(X(xy), -n(v, 'largo'), n(v, 'largo'));
    const yc = mul(sin(add(mul(x, k), ph)), A), slope = mul(cos(add(mul(x, k), ph)), A * k);
    const dy = div(abs(sub(Y(xy), yc)), sqrt(add(1, mul(slope, slope))));
    const dist = length(vec2(sub(X(xy), x), dy));
    return { u: X(xy), v: dist, uw: num(n(v, 'largo')), r: num(n(v, 'grosor')) };
  });

band('sdf2.anillo', 'Banda en anillo', 'Banda alrededor de un círculo (o de un arco). Publica el ángulo recorrido y la distancia al círculo',
  [nump('radio', 'Radio', 0.3, 0.01, 4), nump('grosor', 'Grosor', 0.08, 0.005, 2), nump('arco', 'Arco (fracción del círculo)', 1, 0.05, 1), nump('giro', 'Giro', 0.3, -6, 6)],
  (xy, v) => {
    const R = n(v, 'radio'), half = Math.PI * n(v, 'arco');
    const a = atan2(Y(xy), X(xy));
    const ar = sub(mod2pi(add(sub(a, mul(TIME, n(v, 'giro'))), Math.PI)), Math.PI);
    const ac = clamp(ar, -half, half);
    const rr = length(xy);
    const dist = n(v, 'arco') >= 0.999 ? abs(sub(rr, R)) : length(sub(xy, mul(vec2(cos(add(ac, mul(TIME, n(v, 'giro')))), sin(add(ac, mul(TIME, n(v, 'giro'))))), R)));
    return { u: mul(ar, R), v: dist, uw: num(half * R), r: num(n(v, 'grosor')) };
  });
function mod2pi(e: E): E { return sub(e, mul(floor(div(e, 2 * Math.PI)), 2 * Math.PI)); }

export const _unusedEscena = [pow, neg];
