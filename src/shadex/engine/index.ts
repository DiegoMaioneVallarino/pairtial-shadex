/**
 * Shadex Open Procedural Engine: public entry point.
 * Works without the editor (browser or Node): build or load a graph document, cook it, export the result.
 *
 *   import { engine } from 'shadex';
 *   const doc = engine.template('giroide');
 *   const { value } = await new engine.Cooker().cook(doc);
 *   const glb = engine.toGLB(value as engine.Mesh);
 */
import './ops/fields';
import './ops/mesh';
import './ops/scene';
import { graph, ln, type GraphDoc, type GNode } from './graph';
import { VIAJE_GEOS, VIAJE_GEO_INDEX } from './ops/fields';
import type { Layer } from '../core/ir';

export * from './types';
export * from './registry';
export * from './graph';
export { toGLB, toOBJ, readGLB } from './exporters';
export { surfaceNets, taubin, inspectMesh, compileField, type MeshReport } from './mesh';
export { toGLSL, toJS, toJSSource, P as POSITION } from './expr';
export { sceneToGraph, graphToScene } from './ops/scene';
export { VIAJE_GEOS } from './ops/fields';
export { COLOR_MODES } from './ops/mesh';

/* templates: the first demonstrations (field → mesh → .glb) ------------------------------------ */
const finish = (src: string, palette: string[], res = 112, smooth = 2, mode = 'Oclusión', metal = 0, rough = 0.45): GNode[] => [
  { id: 'superficie', op: 'malla.superficie', params: { resolucion: res }, inputs: { campo: ln(src) } },
  { id: 'suavizar', op: 'malla.suavizar', params: { pasadas: smooth }, inputs: { malla: ln('superficie') } },
  { id: 'color', op: 'malla.color', params: { modo: mode, paleta: palette }, inputs: { malla: ln('suavizar') } },
  { id: 'material', op: 'malla.material', params: { metalico: metal, rugosidad: rough }, inputs: { malla: ln('color') } },
];
export const TEMPLATES: Record<string, { label: string; hint: string; make: () => GraphDoc }> = {
  giroide: { label: 'Giroide en esfera', hint: 'Superficie mínima recortada por una esfera', make: () => graph('Giroide en esfera', [
    { id: 'giroide', op: 'sdf.giroide', params: { escala: 1.1, grosor: 0.22 } },
    { id: 'esfera', op: 'sdf.esfera', params: { radio: 1.6 } },
    { id: 'recorte', op: 'comb.interseccion', params: { suavidad: 0.04 }, inputs: { a: ln('giroide'), b: ln('esfera') } },
    ...finish('recorte', ['#0c1a2e', '#3f8fb5', '#f4f1de']),
  ], 'material') },
  celosia: { label: 'Celosía del Viaje', hint: 'La celosía de Shane del Viaje fractal, con la misma fórmula que el shader', make: () => graph('Celosía del Viaje', [
    { id: 'geo', op: 'viaje.geometria', params: { geoA: 'Celosía (Shane)', escala: 0.5 } },
    { id: 'esfera', op: 'sdf.esfera', params: { radio: 1.7 } },
    { id: 'recorte', op: 'comb.interseccion', params: { suavidad: 0.03 }, inputs: { a: ln('geo'), b: ln('esfera') } },
    ...finish('recorte', ['#140c06', '#b9a48c', '#fff1dc'], 136, 1),
  ], 'material') },
  menger: { label: 'Esponja de Menger', hint: 'Fractal de cubos con tres niveles', make: () => graph('Esponja de Menger', [
    { id: 'menger', op: 'sdf.menger', params: { iteraciones: 3, tamano: 1.3 } },
    { id: 'rotar', op: 'dom.rotar', params: { x: 25, y: 35, z: 0 }, inputs: { campo: ln('menger') } },
    ...finish('rotar', ['#1a1030', '#7d97ff', '#fff3dd'], 90, 0, 'Oclusión', 0.6, 0.35),
  ], 'material') },
  columna: { label: 'Columna retorcida', hint: 'Caja alta con torsión y ondas: la deformación por campos clásica', make: () => graph('Columna retorcida', [
    { id: 'caja', op: 'sdf.caja', params: { x: 1, y: 2.8, z: 1, redondeo: 0.04 } },
    { id: 'torcer', op: 'dom.torcer', params: { vueltas: 1.7 }, inputs: { campo: ln('caja') } },
    { id: 'ondas', op: 'def.ondas', params: { amplitud: 0.012, frecuencia: 16 }, inputs: { campo: ln('torcer') } },
    ...finish('ondas', ['#2a0b12', '#e0613b', '#ffd9a0'], 144, 1, 'Altura', 0.2, 0.3),
  ], 'material') },
  escultura: { label: 'Escultura de ruido', hint: 'Esfera y anillo fundidos y empujados por ruido fractal', make: () => graph('Escultura de ruido', [
    { id: 'esfera', op: 'sdf.esfera', params: { radio: 0.9 } },
    { id: 'toro', op: 'sdf.toro', params: { mayor: 1.2, menor: 0.22 } },
    { id: 'inclinar', op: 'dom.rotar', params: { x: 60, z: 20 }, inputs: { campo: ln('toro') } },
    { id: 'union', op: 'comb.union', params: { suavidad: 0.35 }, inputs: { campos: [ln('esfera'), ln('inclinar')] } },
    { id: 'ruido', op: 'def.desplazar', params: { amplitud: 0.18, frecuencia: 2.2, octavas: 4 }, inputs: { campo: ln('union') } },
    ...finish('ruido', ['#0a1f14', '#5aa36f', '#f2f0d0'], 128, 2),
  ], 'material') },
  kaliset: { label: 'Octaedros plegados', hint: 'El pliegue kaliset del Viaje aplicado a un octaedro', make: () => graph('Octaedros plegados', [
    { id: 'octa', op: 'sdf.octaedro', params: { tamano: 0.42 } },
    { id: 'plegar', op: 'dom.plegar', params: { iteraciones: 2, forma: 0.56 }, inputs: { campo: ln('octa') } },
    { id: 'esfera', op: 'sdf.esfera', params: { radio: 1.5 } },
    { id: 'recorte', op: 'comb.interseccion', params: { suavidad: 0.05 }, inputs: { a: ln('plegar'), b: ln('esfera') } },
    ...finish('recorte', ['#0b0a2a', '#ff7ad1', '#fff3dd'], 144, 1),
  ], 'material') },
  flythrough: { label: 'Bloque del Flythrough', hint: 'Celosía de Menger con paneles (Fractal Flythrough), recortada en un bloque', make: () => graph('Bloque del Flythrough', [
    { id: 'geo', op: 'viaje.geometria', params: { geoA: 'Celosía de Menger (Flythrough)', escala: 1 } },
    { id: 'caja', op: 'sdf.caja', params: { x: 3.6, y: 3.6, z: 3.6, redondeo: 0.05 } },
    { id: 'recorte', op: 'comb.interseccion', params: { suavidad: 0 }, inputs: { a: ln('geo'), b: ln('caja') } },
    ...finish('recorte', ['#1b1206', '#a8743a', '#f6e3b4'], 128, 0, 'Oclusión', 0.5, 0.4),
  ], 'material') },
};
export const template = (k: string) => TEMPLATES[k].make();

/** geometry graph from a fractal-journey layer of the shader editor (its geometry, scale and fold) */
export function graphFromViajeLayer(l: Layer, palette?: string[]): GraphDoc | null {
  if (l.shape.type !== 'accum') return null;
  const s = l.shape as unknown as Record<string, number>;
  const name = (g: number) => { const k = VIAJE_GEO_INDEX.indexOf(Math.round(g)); return k >= 0 ? VIAJE_GEOS[k] : null; };
  const A = name(s.geoA ?? 0);
  if (!A) return null;
  const B = (s.geoB ?? 0) > 0.5 ? name(s.geoB - 1) : null;
  const scale = Math.max(0.2, (s.scale ?? 1) * 0.5);
  return graph(`${l.name} · malla`, [
    { id: 'geo', op: 'viaje.geometria', params: { geoA: A, geoB: B ?? 'Ninguna', morph: s.morph ?? 0.5, union: s.union ?? 0, escala: scale, repetir: (s.repeat ?? 0) < 0.5, size: s.size ?? 0.25, radius: s.radius ?? 0.15, planes: s.planes ?? 1, sfM: s.sfM ?? 5, sfN: s.sfN ?? 1.5, pliegue: Math.min(3, Math.round(s.fold ?? 0)), forma: s.form ?? 0.53 } },
    { id: 'esfera', op: 'sdf.esfera', params: { radio: 1.7 } },
    { id: 'recorte', op: 'comb.interseccion', params: { suavidad: 0.03 }, inputs: { a: ln('geo'), b: ln('esfera') } },
    ...finish('recorte', palette ?? l.shade.palette, 144, 1),
  ], 'material', String(l.id));
}
