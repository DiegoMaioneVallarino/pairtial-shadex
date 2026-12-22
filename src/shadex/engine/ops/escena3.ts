/**
 * Third set of scene operators: a fold that stacks space into mirrored layers, a warp by the cross
 * product of two triangle waves (asin∘sin), and a lattice of thin rods (vertical columns on a grid
 * plus horizontal rods in two directions) — together, the lattice of light of many demoscene shaders.
 */
import { add, sub, mul, abs, min, length, swz, X, Y, Z, sin, cos, asin, fract, div, vec3, clamp, mix, step, num, TIME, type E } from '../expr';
import { defineOp } from '../registry';
import { nump, selp } from './fields';
import type { FieldValue } from '../types';

const sdfv = (at: (p: E) => E, extent: number): FieldValue => ({ kind: 'field', sdf: true, at, extent });
const cross = (a: E, b: E): E => vec3(sub(mul(Y(a), Z(b)), mul(Z(a), Y(b))), sub(mul(Z(a), X(b)), mul(X(a), Z(b))), sub(mul(X(a), Y(b)), mul(Y(a), X(b))));

defineOp({
  id: 'dom.plieguePlano', label: 'Pliegue en capas', family: 'dominio',
  hint: 'Pliega el espacio sobre un eje dos veces (c − |(|p| − a)|): lo que hay cerca de un plano se repite en capas simétricas arriba y abajo',
  inputs: [{ key: 'campo', label: 'Sólido', type: 'sdf' }], output: 'sdf', backends: ['js', 'glsl'], domain: 'espacio', temporal: 'estático', cost: 'ligero',
  params: [selp('eje', 'Eje', ['y', 'x', 'z']), nump('a', 'Primer pliegue', 2.2, -10, 10), nump('c', 'Segundo pliegue', 2.5, -10, 10)],
  cook: (_c, i, v) => {
    const f = i.campo as FieldValue, a = v.a as number, c = v.c as number, ax = v.eje as string;
    const fold = (x: E) => sub(c, abs(sub(abs(x), a)));
    return sdfv(p => f.at(vec3(ax === 'x' ? fold(X(p)) : X(p), ax === 'y' ? fold(Y(p)) : Y(p), ax === 'z' ? fold(Z(p)) : Z(p))), f.extent + Math.abs(a) + Math.abs(c));
  },
});

defineOp({
  id: 'dom.cruzAsin', label: 'Torsión triangular', family: 'dominio',
  hint: 'Desplaza el espacio por el producto vectorial de dos ondas triangulares (asin de sin y de cos): retuerce una red regular en algo orgánico sin romper su ritmo',
  inputs: [{ key: 'campo', label: 'Sólido', type: 'sdf' }], output: 'sdf', backends: ['js', 'glsl'], domain: 'espacio', temporal: 'estático', cost: 'ligero',
  params: [nump('a', 'Frecuencia A', 0.5, 0.01, 5), nump('b', 'Frecuencia B', 0.7, 0.01, 5), nump('amplitud', 'Amplitud', 0.25, 0, 2)],
  cook: (_c, i, v) => {
    const f = i.campo as FieldValue, a = v.a as number, b = v.b as number, k = v.amplitud as number;
    const tri = (x: E) => asin(clamp(x, -1, 1));
    return sdfv(p => f.at(add(p, mul(cross(tri(sin(mul(p, a))), tri(cos(mul(swz(p, 'yzx'), b)))), k))), f.extent + k * 3);
  },
});

defineOp({
  id: 'sdf.barras', label: 'Retícula de barras', family: 'campo',
  hint: 'Columnas verticales en una cuadrícula y barras horizontales en X y en Z a la altura cero: la red de vigas de luz (pliégala en capas para llenar el espacio)',
  inputs: [], output: 'sdf', backends: ['js', 'glsl'], domain: 'espacio', temporal: 'estático', cost: 'ligero',
  params: [nump('periodo', 'Separación', 1, 0.05, 20), nump('radio', 'Radio', 0.01, 0.001, 2)],
  cook: (_c, _i, v) => {
    const P = v.periodo as number, r = v.radio as number;
    return sdfv(p => {
      const xz = sub(mul(fract(div(swz(p, 'xz'), P)), P), P / 2);
      const q = vec3(X(xz), Y(p), Y(xz));
      return sub(min(length(swz(q, 'xz')), min(length(swz(q, 'zy')), length(swz(q, 'xy')))), r);
    }, 1e3);
  },
});

defineOp({
  id: 'sdf.pliegueOrden', label: 'Fractal de pliegues ordenados', family: 'campo',
  hint: 'Pliega el espacio (d − |p|), ordena sus ejes con tres intercambios y lo reescala restando un desplazamiento que respira: un IFS de cajas y vigas. La distancia se mide a líneas, puntos o planos del espacio plegado; pensado para el brillo fractal (suma 1/d)',
  inputs: [], output: 'sdf', backends: ['js', 'glsl'], domain: 'espacio', temporal: 'animado', cost: 'medio',
  params: [nump('iteraciones', 'Iteraciones', 8, 1, 16, 1), nump('pliegue', 'Pliegue (d − |p|)', 0.3, -4, 4), nump('escala', 'Escala por iteración', 1.2, 0.5, 3), nump('escalaOnda', 'Respira la escala', 0.1, 0, 1),
    nump('escalaVel', 'Ritmo de la escala', 0.234, 0, 4), nump('ox', 'Desplazamiento X', 5, -60, 60), nump('oxOnda', 'Vaivén X', 3, 0, 30), nump('oxVel', 'Ritmo X', 0.3, 0, 4),
    nump('oy', 'Desplazamiento Y', 40, -60, 60), nump('oz', 'Desplazamiento Z', 7, -60, 60), nump('ozOnda', 'Vaivén Z', 5, 0, 30), nump('ozVel', 'Ritmo Z', 0.5, 0, 4),
    nump('s0', 'Escala inicial', 3, 0.1, 20), selp('medida', 'Distancia a', ['líneas', 'puntos', 'planos'])],
  cook: (_c, _i, v) => sdfv(p => {
    const nv = (k: string) => v[k] as number;
    let q = p, s: E = num(nv('s0'));
    const e = add(nv('escala'), mul(sin(mul(TIME, nv('escalaVel'))), nv('escalaOnda')));
    const wx = mul(TIME, nv('oxVel'));
    const off = vec3(add(nv('ox'), mul(cos(add(wx, mul(cos(wx), 0.5))), nv('oxOnda'))), nv('oy'), add(nv('oz'), mul(cos(mul(TIME, nv('ozVel'))), nv('ozOnda'))));
    for (let j = 0; j < Math.round(nv('iteraciones')); j++) {
      q = sub(nv('pliegue'), abs(q));
      q = mix(q, swz(q, 'zyx'), step(X(q), Z(q)));
      q = mix(q, swz(q, 'xzy'), step(Z(q), X(q)));
      q = mix(q, swz(q, 'zyx'), step(Y(q), X(q)));
      s = mul(s, e);
      q = sub(mul(abs(q), e), off);
    }
    const m = v.medida as string;
    return div(m === 'puntos' ? length(q) : m === 'planos' ? abs(X(q)) : length(swz(q, 'xy')), s);
  }, 1e3),
});
export const _u3 = [cos];
