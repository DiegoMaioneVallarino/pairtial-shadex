/**
 * Vector fields and differential operators. Derivatives are central differences written as expressions,
 * so gradient, divergence, curl and Laplacian run on the CPU and the GPU from the same definition.
 */
import { TIME, num, add, sub, mul, div, max, clamp, length, dot, vec3, X, Y, Z, swz, type E } from '../expr';
import { defineOp, type ParamValues } from '../registry';
import { perlin3, simplex3, fractal } from '../noise';
import { nump, selp, boolp } from './fields';
import type { FieldValue, VFieldValue } from '../types';

const n = (p: ParamValues, k: string) => p[k] as number;
const vf = (at: (p: E) => E, extent: number): VFieldValue => ({ kind: 'vfield', at, extent });
const EX = vec3(1, 0, 0), EY = vec3(0, 1, 0), EZ = vec3(0, 0, 1);
const off = (p: E, e: E, h: number) => add(p, mul(e, h));
export const normalize = (v: E) => div(v, max(length(v), 1e-6));

/* differential operators (central differences, step h) ---------------------------------------- */
export const gradientOf = (f: (p: E) => E, p: E, h: number): E =>
  div(vec3(sub(f(off(p, EX, h)), f(off(p, EX, -h))), sub(f(off(p, EY, h)), f(off(p, EY, -h))), sub(f(off(p, EZ, h)), f(off(p, EZ, -h)))), 2 * h);
export const divergenceOf = (v: (p: E) => E, p: E, h: number): E =>
  div(add(add(sub(X(v(off(p, EX, h))), X(v(off(p, EX, -h)))), sub(Y(v(off(p, EY, h))), Y(v(off(p, EY, -h))))), sub(Z(v(off(p, EZ, h))), Z(v(off(p, EZ, -h))))), 2 * h);
export function curlOf(v: (p: E) => E, p: E, h: number): E {
  const xp = v(off(p, EX, h)), xm = v(off(p, EX, -h)), yp = v(off(p, EY, h)), ym = v(off(p, EY, -h)), zp = v(off(p, EZ, h)), zm = v(off(p, EZ, -h));
  return div(vec3(
    sub(sub(Z(yp), Z(ym)), sub(Y(zp), Y(zm))),
    sub(sub(X(zp), X(zm)), sub(Z(xp), Z(xm))),
    sub(sub(Y(xp), Y(xm)), sub(X(yp), X(ym)))), 2 * h);
}
export const laplacianOf = (f: (p: E) => E, p: E, h: number): E =>
  div(sub(add(add(add(f(off(p, EX, h)), f(off(p, EX, -h))), add(f(off(p, EY, h)), f(off(p, EY, -h)))), add(f(off(p, EZ, h)), f(off(p, EZ, -h)))), mul(f(p), 6)), h * h);

const fieldIn = (i: Record<string, unknown>, k: string) => i[k] as FieldValue;
const vIn = (i: Record<string, unknown>, k: string) => i[k] as VFieldValue;
const pasoP = nump('paso', 'Paso de la derivada', 0.01, 0.0005, 0.2, 0.0005, 'Distancia de las diferencias centrales');

defineOp({
  id: 'vec.gradiente', label: 'Gradiente', family: 'vectores', hint: 'Hacia dónde crece el campo y cuánto (∇f). Normalizado sobre un campo de distancia da las normales.',
  inputs: [{ key: 'campo', label: 'Campo', type: 'field' }], output: 'vfield', backends: ['js', 'glsl'], domain: 'espacio', temporal: 'estático', cost: 'medio',
  params: [pasoP, boolp('normalizar', 'Normalizar (solo dirección)', false)],
  cook: (_c, i, v) => { const f = fieldIn(i, 'campo'); return vf(p => { const g = gradientOf(f.at, p, n(v, 'paso')); return v.normalizar ? normalize(g) : g; }, f.extent); },
});
defineOp({
  id: 'vec.divergencia', label: 'Divergencia', family: 'vectores', hint: 'Cuánto brota (positivo) o se hunde (negativo) el flujo en cada punto (∇·v)',
  inputs: [{ key: 'flujo', label: 'Campo vectorial', type: 'vfield' }], output: 'field', backends: ['js', 'glsl'], domain: 'espacio', temporal: 'estático', cost: 'medio',
  params: [pasoP],
  cook: (_c, i, v) => { const f = vIn(i, 'flujo'); return { kind: 'field', sdf: false, at: p => divergenceOf(f.at, p, n(v, 'paso')), extent: f.extent }; },
});
defineOp({
  id: 'vec.rotacional', label: 'Rotacional', family: 'vectores', hint: 'El giro local del flujo (∇×v): su eje y su intensidad',
  inputs: [{ key: 'flujo', label: 'Campo vectorial', type: 'vfield' }], output: 'vfield', backends: ['js', 'glsl'], domain: 'espacio', temporal: 'estático', cost: 'medio',
  params: [pasoP],
  cook: (_c, i, v) => { const f = vIn(i, 'flujo'); return vf(p => curlOf(f.at, p, n(v, 'paso')), f.extent); },
});
defineOp({
  id: 'vec.laplaciano', label: 'Laplaciano', family: 'vectores', hint: 'Cuánto difiere cada punto de la media de su entorno (∇²f): resalta crestas y valles',
  inputs: [{ key: 'campo', label: 'Campo', type: 'field' }], output: 'field', backends: ['js', 'glsl'], domain: 'espacio', temporal: 'estático', cost: 'medio',
  params: [nump('paso', 'Paso de la derivada', 0.02, 0.001, 0.3, 0.001)],
  cook: (_c, i, v) => { const f = fieldIn(i, 'campo'); return { kind: 'field', sdf: false, at: p => laplacianOf(f.at, p, n(v, 'paso')), extent: f.extent }; },
});

/* generators ------------------------------------------------------------------------------------ */
defineOp({
  id: 'vec.curl', label: 'Curl noise', family: 'vectores', hint: 'Rotacional de un ruido: un flujo turbulento sin fuentes ni sumideros (divergencia nula), ideal para humo y partículas',
  inputs: [], output: 'vfield', backends: ['js', 'glsl'], domain: 'espacio', temporal: 'animado', cost: 'pesado',
  params: [selp('ruido', 'Ruido base', ['Perlin', 'Simplex'], 'Perlin'), nump('frecuencia', 'Frecuencia', 0.8, 0.05, 10), nump('octavas', 'Octavas', 2, 1, 4, 1), nump('fuerza', 'Fuerza', 1, 0, 10), nump('evolucion', 'Evolución en el tiempo', 0, 0, 3)],
  cook: (_c, _i, v) => {
    const base = v.ruido === 'Simplex' ? simplex3 : perlin3, fr = n(v, 'frecuencia'), oct = Math.round(n(v, 'octavas')), ev = n(v, 'evolucion');
    const nz = (q: E) => sub(fractal(base, q, oct, true), 0.5);
    const potential = (p: E): E => {
      let q = mul(p, fr);
      if (ev) q = add(q, mul(TIME, vec3(0, ev * 0.5, ev * 0.3)));
      return vec3(nz(q), nz(add(q, vec3(31.4, 7.7, 19.1))), nz(add(q, vec3(-11.3, 43.9, 5.3))));
    };
    return vf(p => mul(curlOf(potential, p, 0.02 / Math.max(fr, 0.1)), n(v, 'fuerza') / Math.max(fr, 0.1)), 2);
  },
});
defineOp({
  id: 'vec.uniforme', label: 'Viento uniforme', family: 'vectores', hint: 'El mismo vector en todo el espacio',
  inputs: [], output: 'vfield', backends: ['js', 'glsl'], domain: 'espacio', temporal: 'estático', cost: 'ligero',
  params: [nump('x', 'X', 1, -10, 10), nump('y', 'Y', 0, -10, 10), nump('z', 'Z', 0, -10, 10)],
  cook: (_c, _i, v) => vf(() => vec3(n(v, 'x'), n(v, 'y'), n(v, 'z')), 2),
});
defineOp({
  id: 'vec.atractor', label: 'Atractor / repulsor', family: 'vectores', hint: 'Tira hacia un punto (fuerza positiva) o empuja lejos de él (negativa), con caída por distancia',
  inputs: [], output: 'vfield', backends: ['js', 'glsl'], domain: 'espacio', temporal: 'estático', cost: 'ligero',
  params: [nump('x', 'Centro X', 0, -10, 10), nump('y', 'Centro Y', 0, -10, 10), nump('z', 'Centro Z', 0, -10, 10), nump('fuerza', 'Fuerza', 1, -10, 10), nump('caida', 'Caída (potencia de la distancia)', 1, 0, 3), nump('nucleo', 'Radio del núcleo', 0.2, 0.01, 2)],
  cook: (_c, _i, v) => vf(p => {
    const d = sub(vec3(n(v, 'x'), n(v, 'y'), n(v, 'z')), p), r = add(length(d), n(v, 'nucleo'));
    return mul(div(d, r), div(n(v, 'fuerza'), n(v, 'caida') === 0 ? num(1) : mul(r, n(v, 'caida') === 1 ? num(1) : r)));
  }, 2),
});
defineOp({
  id: 'vec.vortice', label: 'Vórtice', family: 'vectores', hint: 'Giro alrededor del eje vertical, con subida o bajada y caída con la distancia al eje',
  inputs: [], output: 'vfield', backends: ['js', 'glsl'], domain: 'espacio', temporal: 'estático', cost: 'ligero',
  params: [nump('fuerza', 'Giro', 1, -10, 10), nump('subida', 'Subida', 0, -5, 5), nump('aspiracion', 'Aspiración hacia el eje', 0, -5, 5), nump('radio', 'Radio', 1, 0.05, 10)],
  cook: (_c, _i, v) => vf(p => {
    const r2 = add(dot(swz(p, 'xz'), swz(p, 'xz')), 1e-4), fall = div(n(v, 'radio') ** 2, add(r2, n(v, 'radio') ** 2));
    const tang = vec3(mul(Z(p), -1), 0, X(p)), radial = vec3(mul(X(p), -1), 0, mul(Z(p), -1));
    return mul(add(add(mul(tang, n(v, 'fuerza')), mul(radial, n(v, 'aspiracion'))), vec3(0, n(v, 'subida'), 0)), fall);
  }, 2),
});

/* algebra --------------------------------------------------------------------------------------- */
defineOp({
  id: 'vec.sumar', label: 'Sumar flujos', family: 'vectores', hint: 'Superpone campos vectoriales con pesos',
  inputs: [{ key: 'flujos', label: 'Campos vectoriales', type: 'vfield', multi: true }], output: 'vfield', backends: ['js', 'glsl'], domain: 'espacio', temporal: 'estático', cost: 'ligero',
  params: [nump('peso2', 'Peso del segundo', 1, -5, 5), nump('peso3', 'Peso del tercero', 1, -5, 5)],
  cook: (_c, i, v) => {
    const fs = (i.flujos as VFieldValue[]) ?? []; if (!fs.length) throw new Error('sin flujos que sumar');
    const w = [1, n(v, 'peso2'), n(v, 'peso3')];
    return vf(p => fs.slice(1).reduce((acc, f, k) => add(acc, mul(f.at(p), w[k + 1] ?? 1)), fs[0].at(p)), Math.max(...fs.map(f => f.extent)));
  },
});
defineOp({
  id: 'vec.escalar', label: 'Escalar flujo', family: 'vectores', hint: 'Multiplica el flujo por un número y, si se conecta, por un campo (máscara)',
  inputs: [{ key: 'flujo', label: 'Campo vectorial', type: 'vfield' }, { key: 'mascara', label: 'Campo multiplicador', type: 'field', optional: true }],
  output: 'vfield', backends: ['js', 'glsl'], domain: 'espacio', temporal: 'estático', cost: 'ligero', params: [nump('factor', 'Factor', 1, -10, 10)],
  cook: (_c, i, v) => { const f = vIn(i, 'flujo'), m = i.mascara as FieldValue | undefined; return vf(p => mul(m ? mul(f.at(p), m.at(p)) : f.at(p), n(v, 'factor')), f.extent); },
});
defineOp({
  id: 'vec.magnitud', label: 'Magnitud', family: 'vectores', hint: 'La longitud del vector en cada punto (|v|): la velocidad de un flujo',
  inputs: [{ key: 'flujo', label: 'Campo vectorial', type: 'vfield' }], output: 'field', backends: ['js', 'glsl'], domain: 'espacio', temporal: 'estático', cost: 'ligero', params: [],
  cook: (_c, i) => { const f = vIn(i, 'flujo'); return { kind: 'field', sdf: false, at: p => length(f.at(p)), extent: f.extent }; },
});
defineOp({
  id: 'vec.componente', label: 'Componente', family: 'vectores', hint: 'Una coordenada del vector (x, y o z) como campo escalar',
  inputs: [{ key: 'flujo', label: 'Campo vectorial', type: 'vfield' }], output: 'field', backends: ['js', 'glsl'], domain: 'espacio', temporal: 'estático', cost: 'ligero',
  params: [selp('eje', 'Eje', ['x', 'y', 'z'])],
  cook: (_c, i, v) => { const f = vIn(i, 'flujo'); return { kind: 'field', sdf: false, at: p => swz(f.at(p), v.eje as string), extent: f.extent }; },
});
defineOp({
  id: 'vec.rodear', label: 'Rodear un sólido', family: 'vectores', hint: 'Cerca del sólido el flujo pierde la componente que lo atraviesa y se desliza por su superficie',
  inputs: [{ key: 'flujo', label: 'Campo vectorial', type: 'vfield' }, { key: 'solido', label: 'Sólido', type: 'sdf' }], output: 'vfield', backends: ['js', 'glsl'], domain: 'espacio', temporal: 'estático', cost: 'medio',
  params: [nump('alcance', 'Alcance', 0.35, 0.01, 3), nump('empuje', 'Empuje hacia fuera', 0.3, 0, 5)],
  cook: (_c, i, v) => {
    const f = vIn(i, 'flujo'), s = fieldIn(i, 'solido');
    return vf(p => {
      const d = s.at(p), nn = normalize(gradientOf(s.at, p, 0.01));
      const t = clamp(div(d, n(v, 'alcance')), 0, 1), w = sub(1, mul(mul(t, t), sub(3, mul(t, 2))));
      const u = f.at(p);
      return add(sub(u, mul(nn, mul(dot(u, nn), w))), mul(nn, mul(w, n(v, 'empuje'))));
    }, Math.max(f.extent, s.extent));
  },
});
defineOp({
  id: 'dom.advectar', label: 'Advectar por un flujo', family: 'dominio', hint: 'Arrastra el sólido a lo largo de un campo vectorial (deformación por flujo)',
  inputs: [{ key: 'campo', label: 'Sólido', type: 'sdf' }, { key: 'flujo', label: 'Campo vectorial', type: 'vfield' }], output: 'sdf', backends: ['js', 'glsl'], domain: 'espacio', temporal: 'estático', cost: 'medio',
  params: [nump('cantidad', 'Cantidad', 0.25, -3, 3), nump('pasos', 'Pasos', 2, 1, 4, 1)],
  cook: (_c, i, v) => {
    const f = fieldIn(i, 'campo'), fl = vIn(i, 'flujo'), k = Math.round(n(v, 'pasos')), a = n(v, 'cantidad') / k;
    return { kind: 'field', sdf: true, extent: f.extent + Math.abs(n(v, 'cantidad')), at: p => { let q = p; for (let s = 0; s < k; s++) q = sub(q, mul(fl.at(q), a)); return mul(f.at(q), 1 / (1 + Math.abs(n(v, 'cantidad')) * 1.2)); } };
  },
});
