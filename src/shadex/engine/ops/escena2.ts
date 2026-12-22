/**
 * More scene operators: Wythoff polyhedra (knighty's fold) that publish their face plane, edges and
 * vertices; geodesic domes (icosahedral mirroring and a triangular tiling projected on the sphere, after
 * tdhooper) with animated tiles that publish their border, side and colour coordinate; a sinusoidal
 * mutation of space (Shane's glassy field); 3D Truchet lattices of superquadric arcs; and periodic
 * cylindrical cells (rings of segments that turn).
 */
import { TIME, num, add, sub, mul, div, neg, abs, min, max, clamp, mix, length, dot, vec2, vec3, swz, X, Y, Z, sin, cos, floor, fract, sqrt, pow, step, atan2, acos, type E } from '../expr';
import { defineOp, type ParamValues } from '../registry';
import { nump, selp } from './fields';
import { normalize } from './vectors';
import { tag } from '../aux';
import type { FieldValue } from '../types';

const n = (p: ParamValues, k: string) => p[k] as number;
const sdfv = (at: (p: E) => E, extent: number): FieldValue => ({ kind: 'field', sdf: true, at, extent });
const cross = (a: E, b: E): E => vec3(sub(mul(Y(a), Z(b)), mul(Z(a), Y(b))), sub(mul(Z(a), X(b)), mul(X(a), Z(b))), sub(mul(X(a), Y(b)), mul(Y(a), X(b))));
const c3 = (v: number[]) => vec3(v[0], v[1], v[2]);
const nrm3 = (v: number[]) => { const l = Math.hypot(v[0], v[1], v[2]); return v.map(x => x / l); };
/** reflect p across the plane through the origin with normal nn, only on its negative side */
const fold = (p: E, nn: number[]) => sub(p, mul(c3(nn), mul(min(dot(p, c3(nn)), 0), 2)));
/** smooth max of hg_sdf, without branches */
const smax = (a: E, b: E, r: number | E): E => {
  const m = max(a, b);
  const v = max(m, neg(sub(r, sqrt(add(mul(add(r, a), add(r, a)), mul(add(r, b), add(r, b)))))));
  return mix(m, v, mul(step(neg(r), a), step(neg(r), b)));
};
const select = (s: E, a: E, b: E) => mix(a, b, s);

/* polyhedra ------------------------------------------------------------------------------------- */
const polyBasis = (type: number) => {
  const cospin = Math.cos(Math.PI / type), scospin = Math.sqrt(Math.max(0.75 - cospin * cospin, 1e-9));
  return { nc: [-0.5, -cospin, scospin], pab: [0, 0, 1], pbc: nrm3([scospin, 0, 0.5]), pca: nrm3([0, scospin, cospin]), pbc_: [scospin, 0, 0.5], pca_: [0, scospin, cospin] };
};
defineOp({
  id: 'sdf.poliedro', label: 'Poliedro (Wythoff)', family: 'campo',
  hint: 'Sólidos platónicos y arquimedianos por pliegues de simetría (knighty): el tipo elige la familia (3 tetraedro/octaedro, 4 cubo, 5 icosaedro/dodecaedro) y U, V, W eligen el vértice. Publica su cara, sus aristas y sus vértices',
  inputs: [], output: 'sdf', backends: ['js', 'glsl'], domain: 'espacio', temporal: 'estático', cost: 'ligero',
  params: [nump('tipo', 'Tipo', 3, 2, 5, 1), nump('u', 'U', 1, 0, 4), nump('v', 'V', 0.5, 0, 4), nump('w', 'W', 1, 0, 4), nump('tamano', 'Tamaño', 2, 0.1, 10),
    nump('arista', 'Grosor de arista', 0.002, 0, 0.2), nump('vertice', 'Radio de vértice', 0.0125, 0, 0.3), selp('aristas', 'Aristas y vértices sólidos', ['sí', 'no'])],
  cook: (_c, _i, v) => {
    const T = Math.round(n(v, 'tipo')), b = polyBasis(T), z = n(v, 'tamano');
    const pp = nrm3([0, 1, 2].map(k => n(v, 'u') * b.pab[k] + n(v, 'v') * b.pbc_[k] + n(v, 'w') * b.pca_[k]));
    return sdfv(p0 => {
      let p = div(p0, z);
      for (let k = 0; k < T; k++) { p = vec3(abs(X(p)), abs(Y(p)), Z(p)); p = fold(p, b.nc); }
      p = sub(p, c3(pp));
      const plane = mul(max(max(dot(p, c3(b.pab)), dot(p, c3(b.pbc))), dot(p, c3(b.pca))), z);
      const dla = dot(sub(p, mul(vec3(1, 0, 0), min(X(p), 0))), sub(p, mul(vec3(1, 0, 0), min(X(p), 0))));
      const dlb = dot(sub(p, mul(vec3(0, 1, 0), min(Y(p), 0))), sub(p, mul(vec3(0, 1, 0), min(Y(p), 0))));
      const pc = sub(p, mul(c3(b.nc), min(dot(p, c3(b.nc)), 0)));
      const edge = mul(sub(sqrt(min(min(dla, dlb), dot(pc, pc))), n(v, 'arista')), z);
      const corner = mul(sub(length(p), n(v, 'vertice')), z);
      const d = v.aristas === 'no' ? plane : min(min(plane, edge), corner);
      return tag(add(d, 0), { plane, edge, corner, trap: length(p0) });
    }, z * 1.2);
  },
});

/* geodesic dome --------------------------------------------------------------------------------- */
const ICO = (() => {
  const b = polyBasis(5);
  const fp = b.pca;
  return { ...b, fp, uPlane: [0, -fp[2], fp[1]], vPlane: [1, 0, 0] };   // uPlane = cross((1,0,0), facePlane)
})();
const sqrt3 = Math.sqrt(3), i3 = 1 / sqrt3;
defineOp({
  id: 'sdf.geodesica', label: 'Cúpula geodésica', family: 'campo',
  hint: 'Una esfera teselada en hexágonos y pentágonos (espejos del icosaedro y una malla triangular proyectada). Cada pieza sube, se separa o se adelgaza con una onda que recorre la esfera. Publica el borde de cada pieza, su cara interior y un color por pieza',
  inputs: [], output: 'sdf', backends: ['js', 'glsl'], domain: 'espacio', temporal: 'animado', cost: 'medio',
  params: [nump('subdiv', 'Subdivisiones', 2.9, 1, 8), nump('subdivAmp', 'Respiración de las subdivisiones', 0.5, 0, 3), nump('subdivVel', 'Ritmo de la respiración', 3.1416, 0, 10),
    nump('altura', 'Altura', 2, 0.2, 10), nump('ondaAltura', 'Onda en la altura', 0.25, 0, 2), nump('grosor', 'Grosor (fracción de la altura)', 1, 0.01, 1),
    nump('separacion', 'Separación', 0.005, 0, 0.5), nump('ondaSeparacion', 'Onda en la separación', 0, 0, 0.5),
    nump('frecOnda', 'Frecuencia de la onda', 30, 0, 80), nump('velOnda', 'Velocidad de la onda', 9.42, -30, 30), selp('ejeOnda', 'La onda recorre', ['la cara', 'la altura (Y)', 'desde el polo']),
    nump('redondeo', 'Redondeo de la tapa', 0.05, 0, 0.5), nump('esquina', 'Redondeo de las esquinas', 0.1, 0, 0.5)],
  cook: (_c, _i, v) => sdfv(p0 => {
    const B = ICO;
    // icosahedral mirroring
    let p = abs(p0);
    p = fold(p, B.nc); p = vec3(abs(X(p)), abs(Y(p)), Z(p)); p = fold(p, B.nc); p = vec3(abs(X(p)), abs(Y(p)), Z(p)); p = fold(p, B.nc);
    const subdiv = add(n(v, 'subdiv'), mul(cos(mul(TIME, n(v, 'subdivVel'))), n(v, 'subdivAmp')));
    const uvScale = div(subdiv, 0.3819660112501051 * 2);
    // face coordinates: the ray through p meets the face plane
    const pn = normalize(p);
    const ip = div(pn, max(dot(c3(B.fp), pn), 1e-4));
    const uv = vec2(dot(ip, c3(B.uPlane)), dot(ip, c3(B.vPlane)));
    // closest triangle of the tiling
    const q = mul(uv, uvScale);
    const pt = vec2(add(X(q), mul(Y(q), i3)), mul(Y(q), 2 * i3));
    const pi = floor(pt), pf = fract(pt);
    const s1 = step(Y(pf), X(pf)), s2 = step(X(pf), Y(pf));
    const h2c = (a: E) => vec2(sub(X(a), mul(Y(a), 0.5)), mul(Y(a), 0.5 * sqrt3));
    const a2 = h2c(add(vec2(s1, 1), pi)), b2 = h2c(add(vec2(1, s2), pi)), c2 = h2c(pi);
    const toS = (f: E) => { const g = div(f, uvScale); return normalize(add(add(c3(B.fp), mul(c3(B.uPlane), X(g))), mul(c3(B.vPlane), Y(g)))); };
    const A = toS(a2), Bp = toS(b2), C = toS(c2), cen = toS(div(add(add(a2, b2), c2), 3));
    const ab = toS(mul(add(a2, b2), 0.5)), bc = toS(mul(add(b2, c2), 0.5)), ca = toS(mul(add(c2, a2), 0.5));
    const eAB = normalize(cross(cen, ab)), eBC = normalize(cross(cen, bc)), eCA = normalize(cross(cen, ca));
    const rTop = div(n(v, 'redondeo'), subdiv), rCorner = div(n(v, 'esquina'), subdiv);
    const L = length(p);
    const part = (hc: E, ea: E, eb: E) => {
      const axis = v.ejeOnda === 'la altura (Y)' ? Y(hc) : v.ejeOnda === 'desde el polo' ? acos(clamp(dot(hc, c3(B.pab)), -1, 1)) : dot(hc, c3(B.pca));
      const wave = add(mul(cos(sub(add(mul(axis, n(v, 'frecOnda')), mul(TIME, n(v, 'velOnda'))), subdiv)), 0.5), 0.5);
      const height = sub(n(v, 'altura'), mul(wave, n(v, 'ondaAltura')));
      const thick = mul(height, n(v, 'grosor'));
      const gap = add(n(v, 'separacion'), mul(wave, n(v, 'ondaSeparacion')));
      const edgeDist = smax(add(dot(p, ea), gap), neg(sub(dot(p, eb), gap)), rCorner);
      let d = smax(edgeDist, sub(L, height), rTop);
      d = smax(d, neg(add(sub(L, height), thick)), rTop);
      const face = clamp(div(sub(height, L), thick), 0, 1);
      return { d, edgeDist, face, col: add(add(mul(dot(hc, c3(B.pca)), 5), L), 0.8) };
    };
    const m1 = part(Bp, eAB, eBC), m2 = part(C, eBC, eCA), m3 = part(A, eCA, eAB);
    const sA = step(m2.d, m1.d);
    const d12 = min(m1.d, m2.d), e12 = select(sA, m1.edgeDist, m2.edgeDist), f12 = select(sA, m1.face, m2.face), c12 = select(sA, m1.col, m2.col);
    const sB = step(m3.d, d12);
    const d = min(d12, m3.d);
    return tag(add(d, 0), { edge: select(sB, e12, m3.edgeDist), face: select(sB, f12, m3.face), trap: select(sB, c12, m3.col) });
  }, n(v, 'altura') * 1.1),
});

/* sinusoidal mutation (glassy field) ------------------------------------------------------------- */
defineOp({
  id: 'dom.cosenoidal', label: 'Mutación senoidal', family: 'dominio',
  hint: 'p = cos(p·a + sin(p.zxy·b)): el espacio se vuelve un campo de burbujas mutantes que nunca se cierra (una cámara puede atravesarlo). Pon una esfera dentro: las burbujas son sus copias deformadas',
  inputs: [{ key: 'campo', label: 'Sólido', type: 'sdf' }], output: 'sdf', backends: ['js', 'glsl'], domain: 'espacio', temporal: 'estático', cost: 'ligero',
  params: [nump('a', 'Frecuencia', 0.39375, 0.01, 4), nump('b', 'Frecuencia interior', 1.09375, 0.01, 6), nump('factor', 'Factor de distancia', 1.33, 0.1, 3)],
  cook: (_c, i, v) => {
    const f = i.campo as FieldValue;
    return sdfv(p => mul(f.at(cos(add(mul(p, n(v, 'a')), sin(mul(swz(p, 'zxy'), n(v, 'b')))))), n(v, 'factor')), 1e3);
  },
});

/* 3D Truchet ------------------------------------------------------------------------------------- */
const hash13 = (c: E) => {
  // a hash with small intermediate values (the same in float32 and float64 almost everywhere)
  let q = fract(mul(c, vec3(0.1031, 0.1030, 0.0973)));
  q = fract(add(q, dot(q, add(swz(q, 'yzx'), 33.33))));
  return fract(mul(add(X(q), Y(q)), Z(q)));
};
defineOp({
  id: 'sdf.truchet3d', label: 'Truchet 3D', family: 'campo',
  hint: 'Una red infinita de celdas; en cada una, tres arcos de cuarto de toro superelíptico orientados al azar, que se enlazan en tentáculos sin fin',
  inputs: [], output: 'sdf', backends: ['js', 'glsl'], domain: 'espacio', temporal: 'estático', cost: 'ligero',
  params: [nump('escala', 'Tamaño de celda', 1, 0.1, 10), nump('grosor', 'Grosor', 0.1, 0.01, 0.4), nump('potencia', 'Potencia (2 redondo, 8 cuadrado)', 8, 2, 16), nump('semilla', 'Semilla', 0, 0, 999, 1)],
  cook: (_c, _i, v) => sdfv(p0 => {
    const S = n(v, 'escala'), P = n(v, 'potencia'), th = n(v, 'grosor');
    const p = div(p0, S);
    const cell = floor(p), c = fract(p);
    const k = floor(mul(hash13(add(cell, n(v, 'semilla') * 17.13)), 8));
    // eight orientations = three bits: flip x, flip y, swap xy (with z flipped)
    const b0 = step(0.5, fract(div(k, 2))), b1 = step(0.5, fract(div(floor(div(k, 2)), 2))), b2 = step(4, k);
    const sw = vec2(mix(X(c), Y(c), b2), mix(Y(c), X(c), b2));
    const q = vec3(mix(X(sw), sub(1, X(sw)), b1), mix(Y(sw), sub(1, Y(sw)), b0), mix(Z(c), sub(1, Z(c)), b2));
    const arc = (r3: E) => {
      const r = length(swz(r3, 'xy'));
      return sub(pow(add(pow(abs(sub(r, 0.5)), P), pow(abs(sub(Z(r3), 0.5)), P)), 1 / P), th);
    };
    const d = min(min(arc(q), arc(vec3(Z(q), sub(1, X(q)), Y(q)))), arc(vec3(sub(1, Y(q)), sub(1, Z(q)), X(q))));
    return tag(mul(d, S * 0.9), { trap: k });
  }, 1e3),
});

/* periodic cylindrical cells --------------------------------------------------------------------- */
const periodic = (x: E, P: E | number, duty: E | number) => mul(sub(abs(sub(fract(div(x, P)), 0.5)), mul(duty, 0.5)), P);
defineOp({
  id: 'sdf.anillos', label: 'Anillos periódicos', family: 'campo',
  hint: 'Celdas en coordenadas cilíndricas: anillos concéntricos alrededor de Z, cortados en segmentos y en rebanadas; cada anillo gira a su ritmo y los huecos laten',
  inputs: [], output: 'sdf', backends: ['js', 'glsl'], domain: 'espacio', temporal: 'animado', cost: 'ligero',
  params: [nump('periodoR', 'Separación de los anillos', 3, 0.2, 20), nump('cicloR', 'Grosor del anillo (fracción)', 0.2, 0.01, 0.99),
    nump('periodoZ', 'Separación de las rebanadas', 1, 0.05, 10), nump('ciclo', 'Hueco (fracción)', 0.7, 0, 1), nump('cicloAmp', 'Latido del hueco', 0.3, 0, 1), nump('cicloVel', 'Ritmo del latido', 0.3333, 0, 5),
    nump('sectores', 'Segmentos por anillo', 6, 1, 48, 1), nump('giro', 'Giro de los anillos', 0.3, -4, 4), nump('tope', 'Distancia máxima', 0.25, 0.01, 4)],
  cook: (_c, _i, v) => sdfv(p => {
    const r = length(swz(p, 'xy')), z = Z(p);
    let a = atan2(Y(p), X(p));
    a = add(a, mul(mul(mul(TIME, n(v, 'giro')), sin(add(floor(div(r, n(v, 'periodoR'))), 1))), sin(mul(floor(div(z, n(v, 'periodoZ'))), 13.73))));
    const duty = add(n(v, 'ciclo'), mul(cos(mul(TIME, n(v, 'cicloVel'))), n(v, 'cicloAmp')));
    const seg = (2 * Math.PI) / Math.round(n(v, 'sectores'));
    const d = min(max(max(periodic(r, n(v, 'periodoR'), n(v, 'cicloR')), periodic(z, n(v, 'periodoZ'), duty)), periodic(mul(a, r), mul(r, seg), duty)), n(v, 'tope'));
    return tag(add(d, 0), { trap: r });
  }, 1e3),
});

export const _unused2 = [num, vec2, sin, swz];
