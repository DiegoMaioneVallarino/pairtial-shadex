/** Noise fields (Perlin, Simplex, Worley), scalar field arithmetic and terrain from a height field. */
import { TIME, add, sub, mul, div, min, max, mix, clamp, pow, abs, vec3, X, Y, Z, type E } from '../expr';
import { defineOp, type ParamValues, type Inputs } from '../registry';
import { perlin3, simplex3, worley3, fractal, ridged, WORLEY_MODES } from '../noise';
import { nump, selp } from './fields';
import type { FieldValue } from '../types';

const n = (p: ParamValues, k: string) => p[k] as number;
const fld = (at: (p: E) => E, extent = 2): FieldValue => ({ kind: 'field', sdf: false, at, extent });
/** frequency, a drift through time (the field flows) and an offset that picks another sample of the same noise */
const domain = (p: E, v: ParamValues): E => {
  let q = mul(p, n(v, 'frecuencia'));
  if (n(v, 'desfase')) q = add(q, n(v, 'desfase') * 1.37);
  if (n(v, 'evolucion')) q = add(q, mul(TIME, vec3(0.13 * n(v, 'evolucion'), -n(v, 'evolucion'), 0.07 * n(v, 'evolucion'))));
  return q;
};
const common = [nump('frecuencia', 'Frecuencia', 2, 0.05, 30), nump('octavas', 'Octavas', 3, 1, 6, 1), nump('evolucion', 'Evolución en el tiempo', 0, 0, 3), nump('desfase', 'Desfase (otra muestra)', 0, 0, 100, 0.1)];
const STYLES = ['Suave', 'Crestas'];
const gradientNoise = (id: string, label: string, hint: string, base: (q: E) => E) => defineOp({
  id, label, hint, family: 'campo', inputs: [], output: 'field', backends: ['js', 'glsl'], domain: 'espacio', temporal: 'animado', cost: 'medio',
  params: [...common, selp('estilo', 'Estilo', STYLES)],
  cook: (_c, _i, v) => fld(p => {
    const q = domain(p, v), o = Math.round(n(v, 'octavas'));
    return v.estilo === 'Crestas' ? ridged(base, q, o) : fractal(base, q, o, true);
  }),
});
gradientNoise('campo.perlin', 'Ruido Perlin', 'Ruido de gradiente clásico, en capas (fBm) o con crestas, entre 0 y 1', perlin3);
gradientNoise('campo.simplex', 'Ruido Simplex', 'Ruido simplex 3D: menos direccional que Perlin', simplex3);
defineOp({
  id: 'campo.worley', label: 'Ruido celular (Worley)', hint: 'Distancias a puntos repartidos en celdas: piedras, escamas, grietas, espuma',
  family: 'campo', inputs: [], output: 'field', backends: ['js', 'glsl'], domain: 'espacio', temporal: 'animado', cost: 'medio',
  params: [nump('frecuencia', 'Frecuencia', 3, 0.05, 30), selp('modo', 'Lectura', WORLEY_MODES, 'Bordes (F2 − F1)'), nump('aleatoriedad', 'Aleatoriedad de los puntos', 1, 0, 1),
    nump('octavas', 'Octavas', 1, 1, 3, 1), nump('evolucion', 'Evolución en el tiempo', 0, 0, 3), nump('desfase', 'Desfase (otra muestra)', 0, 0, 100, 0.1)],
  cook: (_c, _i, v) => {
    const mode = WORLEY_MODES.indexOf(v.modo as string), j = n(v, 'aleatoriedad');
    return fld(p => fractal(q => worley3(q, mode, j), domain(p, v), Math.round(n(v, 'octavas')), false));
  },
});

const MIX_MODES = ['Suma', 'Producto', 'Mínimo', 'Máximo', 'Mezcla', 'Diferencia'];
defineOp({
  id: 'campo.combinar', label: 'Operar dos campos', family: 'combinar', hint: 'Suma, producto, mínimo, máximo, mezcla o diferencia de dos campos escalares',
  inputs: [{ key: 'a', label: 'A', type: 'field' }, { key: 'b', label: 'B', type: 'field' }], output: 'field', backends: ['js', 'glsl'], domain: 'espacio', temporal: 'estático', cost: 'ligero',
  params: [selp('modo', 'Operación', MIX_MODES, 'Mezcla'), nump('t', 'Cantidad de B', 0.5, 0, 2)],
  cook: (_c, i: Inputs, v) => {
    const a = i.a as FieldValue, b = i.b as FieldValue, t = n(v, 't');
    const op = (x: E, y: E): E => {
      switch (v.modo) {
        case 'Suma': return add(x, mul(y, t));
        case 'Producto': return mul(x, mix(1, y, Math.min(1, t)));
        case 'Mínimo': return min(x, y);
        case 'Máximo': return max(x, y);
        case 'Diferencia': return abs(sub(x, mul(y, t)));
        default: return mix(x, y, Math.min(1, t));
      }
    };
    return { kind: 'field', sdf: false, at: p => op(a.at(p), b.at(p)), extent: Math.max(a.extent, b.extent) };
  },
});
defineOp({
  id: 'campo.rango', label: 'Remapear', family: 'deformar', hint: 'Lleva el rango [desde, hasta] a [0, 1], con curva e inversión',
  inputs: [{ key: 'campo', label: 'Campo', type: 'field' }], output: 'field', backends: ['js', 'glsl'], domain: 'espacio', temporal: 'estático', cost: 'ligero',
  params: [nump('desde', 'Desde', 0, -10, 10), nump('hasta', 'Hasta', 1, -10, 10), nump('curva', 'Curva (potencia)', 1, 0.1, 6), { key: 'invertir', label: 'Invertir', type: 'bool', default: false }],
  validate: p => (n(p, 'desde') === n(p, 'hasta') ? '«desde» y «hasta» no pueden ser iguales' : null),
  cook: (_c, i, v) => {
    const f = i.campo as FieldValue;
    return fld(p => { let t = clamp(div(sub(f.at(p), n(v, 'desde')), n(v, 'hasta') - n(v, 'desde')), 0, 1); if (n(v, 'curva') !== 1) t = pow(t, n(v, 'curva')); return v.invertir ? sub(1, t) : t; }, f.extent);
  },
});
defineOp({
  id: 'sdf.terreno', label: 'Terreno (campo de alturas)', family: 'campo', hint: 'Superficie y = altura · campo(x, z): conecta un ruido para montañas, dunas o islas',
  inputs: [{ key: 'alturas', label: 'Campo de alturas (0–1)', type: 'field' }], output: 'sdf', backends: ['js', 'glsl'], domain: 'espacio', temporal: 'estático', cost: 'medio',
  params: [nump('altura', 'Altura', 0.8, 0, 5), nump('base', 'Nivel base', -0.3, -5, 5), nump('escala', 'Escala horizontal', 1, 0.1, 10), nump('extension', 'Extensión', 2, 0.5, 20)],
  cook: (_c, i, v) => {
    const h = i.alturas as FieldValue, a = n(v, 'altura'), s = n(v, 'escala');
    // conservative distance: the vertical gap shrunk by the slope bound
    return { kind: 'field', sdf: true, extent: n(v, 'extension'), at: p => div(sub(Y(p), add(n(v, 'base'), mul(h.at(vec3(div(X(p), s), 0, div(Z(p), s))), a))), 1 + a * 1.5) };
  },
});
