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
import './ops/noise';
import './ops/vectors';
import './ops/grid';
import './ops/flow';
import './ops/geometry';
import './ops/edit';
import './ops/advanced';
import './ops/shapes';
import './ops/escena';
import './ops/escena2';
import './ops/escena3';
import './ops/scene';
import { graph, ln, hash, type GraphDoc, type GNode } from './graph';
import { VIAJE_GEOS, VIAJE_GEO_INDEX } from './ops/fields';
import type { Layer } from '../core/ir';

export * from './types';
export * from './registry';
export * from './graph';
export { toGLB, toOBJ, readGLB, computeTangents, type GLBOptions } from './exporters';
export { parseOBJ, parseGLTF, parseModel, toBase64, fromBase64 } from './importers';
export { decimate } from './decimate';
export { csg } from './csg';
export { catmullClark, loop } from './subdiv';
export { meshToSDF, meshExtent } from './sdfmesh';
export { buildBVH, closestPoint, rayHits } from './bvh';
export { glslGridIds } from './expr';
export { buildMesh, facesOf, faceCount, eulerCharacteristic, mergeMeshes, GROUP } from './geo';
export { parsePoints, formatPoints } from './curvemath';
export { surfaceNets, taubin, inspectMesh, compileField, compileVField, sampleLattice, extractSurface, latticeSampler, type MeshReport } from './mesh';
export { toGLSL, toJS, toJSVec, toJSSource, usesTime, P as POSITION, TIME } from './expr';
export { WORLEY_MODES } from './noise';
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
    ...finish('recorte', ['#140c06', '#b9a48c', '#fff1dc'], 120, 1),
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
    ...finish('recorte', ['#1b1206', '#a8743a', '#f6e3b4'], 88, 0, 'Oclusión', 0.5, 0.4),
  ], 'material') },
  /* Phase II: vector fields, noises, sampled grids, streamlines ---------------------------- */
  flujo: { label: 'Flujo alrededor de una escultura', hint: 'Curl noise y un vórtice que rodean una escultura: líneas de flujo convertidas en tubos', make: () => graph('Flujo alrededor de una escultura', [
    { id: 'esfera', op: 'sdf.esfera', params: { radio: 0.62 } },
    { id: 'toro', op: 'sdf.toro', params: { mayor: 0.95, menor: 0.14 } },
    { id: 'inclinar', op: 'dom.rotar', params: { x: 70, z: 15 }, inputs: { campo: ln('toro') } },
    { id: 'escultura', op: 'comb.union', params: { suavidad: 0.25 }, inputs: { campos: [ln('esfera'), ln('inclinar')] } },
    { id: 'curl', op: 'vec.curl', params: { frecuencia: 0.9, octavas: 1, fuerza: 1 } },
    { id: 'vortice', op: 'vec.vortice', params: { fuerza: 0.7, subida: 0.15, radio: 1.2 } },
    { id: 'viento', op: 'vec.sumar', params: { peso2: 1 }, inputs: { flujos: [ln('curl'), ln('vortice')] } },
    { id: 'rodear', op: 'vec.rodear', params: { alcance: 0.3, empuje: 0.35 }, inputs: { flujo: ln('viento'), solido: ln('escultura') } },
    { id: 'lineas', op: 'curvas.flujo', params: { semillas: 180, pasos: 110, paso: 0.03, extension: 1.7 }, inputs: { flujo: ln('rodear'), evitar: ln('escultura') } },
    { id: 'tubos', op: 'malla.tubos', params: { radio: 0.009, lados: 5, porVelocidad: true, paleta: ['#25195c', '#ff6fb5', '#fff1d6'] }, inputs: { curvas: ln('lineas') } },
    { id: 'superficie', op: 'malla.superficie', params: { resolucion: 96, extension: 1.4 }, inputs: { campo: ln('escultura') } },
    { id: 'color', op: 'malla.color', params: { modo: 'Oclusión', paleta: ['#1a1d2a', '#7f8aa6', '#eef2ff'] }, inputs: { malla: ln('superficie') } },
    { id: 'unir', op: 'malla.unir', inputs: { mallas: [ln('color'), ln('tubos')] } },
    { id: 'material', op: 'malla.material', params: { metalico: 0.1, rugosidad: 0.35 }, inputs: { malla: ln('unir') } },
  ], 'material') },
  celulas: { label: 'Piedra celular', hint: 'Esfera agrietada por ruido de Worley (bordes F2 − F1), coloreada por el mismo campo', make: () => graph('Piedra celular', [
    { id: 'esfera', op: 'sdf.esfera', params: { radio: 1.15 } },
    { id: 'worley', op: 'campo.worley', params: { frecuencia: 2.3, modo: 'Bordes (F2 − F1)', octavas: 1 } },
    { id: 'grietas', op: 'campo.rango', params: { desde: 0, hasta: 0.3, curva: 1.6 }, inputs: { campo: ln('worley') } },
    { id: 'desplazar', op: 'def.desplazar', params: { amplitud: 0.09 }, inputs: { campo: ln('esfera'), por: ln('grietas') } },
    { id: 'superficie', op: 'malla.superficie', params: { resolucion: 104 }, inputs: { campo: ln('desplazar') } },
    { id: 'suavizar', op: 'malla.suavizar', params: { pasadas: 3 }, inputs: { malla: ln('superficie') } },
    { id: 'color', op: 'malla.color', params: { modo: 'Campo conectado', paleta: ['#20120a', '#9a6b45', '#f1dcc0'], contraste: 1.3 }, inputs: { malla: ln('suavizar'), campo: ln('grietas') } },
    { id: 'material', op: 'malla.material', params: { rugosidad: 0.8 }, inputs: { malla: ln('color') } },
  ], 'material') },
  isla: { label: 'Isla de ruido simplex', hint: 'Terreno con crestas (simplex) recortado en un cilindro', make: () => graph('Isla de ruido simplex', [
    { id: 'simplex', op: 'campo.simplex', params: { frecuencia: 0.7, octavas: 5, estilo: 'Crestas' } },
    { id: 'terreno', op: 'sdf.terreno', params: { altura: 0.95, base: -0.45, escala: 1, extension: 1.9 }, inputs: { alturas: ln('simplex') } },
    { id: 'cilindro', op: 'sdf.cilindro', params: { radio: 1.7, alto: 1.8 } },
    { id: 'recorte', op: 'comb.interseccion', params: { suavidad: 0.04 }, inputs: { a: ln('terreno'), b: ln('cilindro') } },
    { id: 'superficie', op: 'malla.superficie', params: { resolucion: 140, extension: 1.9 }, inputs: { campo: ln('recorte') } },
    { id: 'color', op: 'malla.color', params: { modo: 'Orientación', paleta: ['#2b2620', '#8f7a58', '#5d8f4a'], contraste: 1.6 }, inputs: { malla: ln('superficie') } },
    { id: 'material', op: 'malla.material', params: { rugosidad: 0.85 }, inputs: { malla: ln('color') } },
  ], 'material') },
  remolino: { label: 'Galaxia de flujo', hint: 'Vórtice con aspiración y un atractor: líneas desde una rejilla, grosor según la velocidad', make: () => graph('Galaxia de flujo', [
    { id: 'vortice', op: 'vec.vortice', params: { fuerza: 1.5, aspiracion: 0.25, subida: 0, radio: 1.3 } },
    { id: 'atractor', op: 'vec.atractor', params: { fuerza: 0.3, caida: 1, nucleo: 0.35 } },
    { id: 'curl', op: 'vec.curl', params: { frecuencia: 1.1, octavas: 1, fuerza: 0.12 } },
    { id: 'suma', op: 'vec.sumar', params: { peso2: 1, peso3: 1 }, inputs: { flujos: [ln('vortice'), ln('atractor'), ln('curl')] } },
    { id: 'disco', op: 'sdf.cilindro', params: { radio: 1.6, alto: 0.12 } },
    { id: 'lineas', op: 'curvas.flujo', params: { semillas: 150, pasos: 130, paso: 0.03, extension: 1.8 }, inputs: { flujo: ln('suma'), region: ln('disco') } },
    { id: 'tubos', op: 'malla.tubos', params: { radio: 0.01, lados: 4, porVelocidad: true, paleta: ['#1b0f3d', '#a35cff', '#ffe6f5'] }, inputs: { curvas: ln('lineas') } },
    { id: 'material', op: 'malla.material', params: { rugosidad: 0.3 }, inputs: { malla: ln('tubos') } },
  ], 'material') },
  nube: { label: 'Nube muestreada', hint: 'Ruido Perlin guardado en una rejilla, desenfocado y convertido en superficie', make: () => graph('Nube muestreada', [
    { id: 'perlin', op: 'campo.perlin', params: { frecuencia: 1.3, octavas: 4 } },
    { id: 'esfera', op: 'sdf.esfera', params: { radio: 1.3 } },
    { id: 'forma', op: 'campo.combinar', params: { modo: 'Suma', t: -0.35 }, inputs: { a: ln('perlin'), b: ln('esfera') } },
    { id: 'rejilla', op: 'rejilla.muestrear', params: { resolucion: 64, extension: 1.7 }, inputs: { campo: ln('forma') } },
    { id: 'desenfocar', op: 'rejilla.desenfocar', params: { pasadas: 2 }, inputs: { rejilla: ln('rejilla') } },
    { id: 'superficie', op: 'rejilla.superficie', params: { nivel: 0.5, dentro: true }, inputs: { rejilla: ln('desenfocar') } },
    { id: 'suavizar', op: 'malla.suavizar', params: { pasadas: 3 }, inputs: { malla: ln('superficie') } },
    { id: 'color', op: 'malla.color', params: { modo: 'Altura', paleta: ['#7b8aa8', '#dfe6f2', '#ffffff'] }, inputs: { malla: ln('suavizar') } },
    { id: 'material', op: 'malla.material', params: { rugosidad: 0.9 }, inputs: { malla: ln('color') } },
  ], 'material') },
  bloques: { label: 'Ciudad de bloques', hint: 'La subdivisión aleatoria del Viaje (Shane) recortada en una parcela', make: () => graph('Ciudad de bloques', [
    { id: 'geo', op: 'viaje.geometria', params: { geoA: 'Subdivisión en bloques', escala: 0.45, desorden: 0.35 } },
    { id: 'parcela', op: 'sdf.caja', params: { x: 3.4, y: 2, z: 3.4, redondeo: 0.02 } },
    { id: 'recorte', op: 'comb.interseccion', params: { suavidad: 0 }, inputs: { a: ln('geo'), b: ln('parcela') } },
    ...finish('recorte', ['#1d2027', '#8d93a3', '#f3efe6'], 96, 0, 'Oclusión', 0.05, 0.6),
  ], 'material') },
  pasillo: { label: 'Pasillo tallado', hint: 'El pasillo abstracto del Viaje (Shane) tallado en un bloque', make: () => graph('Pasillo tallado', [
    { id: 'geo', op: 'viaje.geometria', params: { geoA: 'Pasillo abstracto', escala: 0.32 } },
    { id: 'bloque', op: 'sdf.caja', params: { x: 1.1, y: 1.3, z: 3.4, redondeo: 0.03 } },
    { id: 'mitad', op: 'dom.mover', params: { x: -0.42 }, inputs: { campo: ln('bloque') } },
    { id: 'recorte', op: 'comb.interseccion', params: { suavidad: 0 }, inputs: { a: ln('geo'), b: ln('mitad') } },
    ...finish('recorte', ['#120d0a', '#8c6a4d', '#f5e6d0'], 150, 1, 'Oclusión', 0, 0.7),
  ], 'material') },
  cubos: { label: 'Campo de cubos', hint: 'Los cubos redondeados del Viaje, desordenados, dentro de una esfera', make: () => graph('Campo de cubos', [
    { id: 'geo', op: 'viaje.geometria', params: { geoA: 'Campo de cubos', escala: 0.42, size: 0.3, desorden: 0.6 } },
    { id: 'esfera', op: 'sdf.esfera', params: { radio: 1.6 } },
    { id: 'recorte', op: 'comb.interseccion', params: { suavidad: 0.02 }, inputs: { a: ln('geo'), b: ln('esfera') } },
    ...finish('recorte', ['#0d1830', '#5aa8ff', '#e9f6ff'], 100, 1, 'Orientación', 0.3, 0.25),
  ], 'material') },
  mar: { label: 'Mar del Viaje', hint: 'Las olas del Viaje fractal, congeladas en un bloque', make: () => graph('Mar del Viaje', [
    { id: 'geo', op: 'viaje.geometria', params: { geoA: 'Mar', escala: 0.55 } },
    { id: 'agua', op: 'def.invertir', inputs: { campo: ln('geo') } },
    { id: 'olas', op: 'dom.estirar', params: { x: 1, y: 4, z: 1 }, inputs: { campo: ln('agua') } },
    { id: 'bajar', op: 'dom.mover', params: { y: -1.3 }, inputs: { campo: ln('olas') } },
    { id: 'bloque', op: 'sdf.caja', params: { x: 3.4, y: 1.6, z: 3.4, redondeo: 0.04 } },
    { id: 'recorte', op: 'comb.interseccion', params: { suavidad: 0 }, inputs: { a: ln('bajar'), b: ln('bloque') } },
    ...finish('recorte', ['#04202e', '#2a8fa3', '#e8fbff'], 144, 1, 'Altura', 0.1, 0.2),
  ], 'material') },
  /* Phase III: explicit geometry ----------------------------------------------------------- */
  jarron: { label: 'Jarrón con relieve', hint: 'Perfil Catmull-Rom revolucionado, banda en relieve por ruido y tachas copiadas sobre ella', make: () => graph('Jarrón con relieve', [
    { id: 'perfil', op: 'curva.puntos', params: { puntos: '0, -1; 0.5, -0.97; 0.72, -0.6; 0.62, -0.1; 0.34, 0.45; 0.3, 0.75; 0.45, 1', tipo: 'Catmull-Rom (pasa por los puntos)', muestras: 14 } },
    { id: 'revolucion', op: 'geo.revolucion', params: { segmentos: 96 }, inputs: { perfil: ln('perfil') } },
    { id: 'banda', op: 'geo.grupo', params: { nombre: 'banda', nivel: 'caras', modo: 'Rango en un eje', eje: 'y', desde: -0.62, hasta: -0.08 }, inputs: { malla: ln('revolucion') } },
    { id: 'ruido', op: 'campo.worley', params: { frecuencia: 7, modo: 'Bordes (F2 − F1)' } },
    { id: 'relieve', op: 'geo.desplazar', params: { amplitud: 0.06, centro: 0.15, grupo: 'banda' }, inputs: { malla: ln('banda'), campo: ln('ruido') } },
    { id: 'normales', op: 'geo.normales', params: { corte: 60 }, inputs: { malla: ln('relieve') } },
    { id: 'color', op: 'malla.color', params: { modo: 'Altura', paleta: ['#5a2414', '#c06a3e', '#f0c79a'] }, inputs: { malla: ln('normales') } },
    { id: 'puntos', op: 'puntos.dispersar', params: { cantidad: 90, grupo: 'banda', escalaMin: 0.7, escalaMax: 1.3 }, inputs: { malla: ln('relieve') } },
    { id: 'tacha', op: 'geo.esfera', params: { radio: 0.03, filas: 8, columnas: 12 } },
    { id: 'oro', op: 'malla.color', params: { modo: 'Orientación', paleta: ['#5c3b06', '#d9a441', '#fff2c4'] }, inputs: { malla: ln('tacha') } },
    { id: 'copiar', op: 'geo.copiar', params: { escala: 1 }, inputs: { pieza: ln('oro'), puntos: ln('puntos') } },
    { id: 'unir', op: 'malla.unir', inputs: { mallas: [ln('color'), ln('copiar')] } },
    { id: 'material', op: 'malla.material', params: { metalico: 0.15, rugosidad: 0.5 }, inputs: { malla: ln('unir') } },
  ], 'material') },
  panel: { label: 'Bloque de paneles', hint: 'Caja subdividida, caras al azar extruidas con borde y vueltas a hundir: el clásico de modelado procedural', make: () => graph('Bloque de paneles', [
    { id: 'caja', op: 'geo.caja', params: { x: 1.6, y: 1.6, z: 1.6, div: 7 } },
    { id: 'azar', op: 'geo.grupo', params: { nombre: 'paneles', modo: 'Aleatorio', fraccion: 0.45 }, inputs: { malla: ln('caja') } },
    { id: 'sacar', op: 'geo.extruir', params: { grupo: 'paneles', distancia: 0.07, inset: 0.18 }, inputs: { malla: ln('azar') } },
    { id: 'mitad', op: 'geo.grupo', params: { nombre: 'extruidas', modo: 'Aleatorio', fraccion: 0.5, combinar: 'Intersecar' }, inputs: { malla: ln('sacar') } },
    { id: 'hundir', op: 'geo.extruir', params: { grupo: 'extruidas', distancia: -0.035, inset: 0.3 }, inputs: { malla: ln('mitad') } },
    { id: 'normales', op: 'geo.normales', params: { corte: 30 }, inputs: { malla: ln('hundir') } },
    { id: 'uv', op: 'geo.uv', params: { modo: 'Caja' }, inputs: { malla: ln('normales') } },
    { id: 'color', op: 'malla.color', params: { modo: 'Orientación', paleta: ['#22262e', '#6d7685', '#d9dee8'] }, inputs: { malla: ln('uv') } },
    { id: 'material', op: 'malla.material', params: { metalico: 0.75, rugosidad: 0.32 }, inputs: { malla: ln('color') } },
  ], 'material') },
  erizo: { label: 'Erizo de conos', hint: 'Conos copiados sobre puntos dispersos de una esfera, orientados por la normal: se exportan como instancias', make: () => graph('Erizo de conos', [
    { id: 'esfera', op: 'geo.esfera', params: { radio: 0.75, filas: 24, columnas: 48 } },
    { id: 'piel', op: 'malla.color', params: { modo: 'Altura', paleta: ['#13202b', '#2c5d73', '#7fc4d6'] }, inputs: { malla: ln('esfera') } },
    { id: 'puntos', op: 'puntos.dispersar', params: { cantidad: 420, escalaMin: 0.5, escalaMax: 1.25 }, inputs: { malla: ln('esfera') } },
    { id: 'cono', op: 'geo.cilindro', params: { radio: 0.045, radioArriba: 0, alto: 0.45, lados: 10, pisos: 1 } },
    { id: 'base', op: 'geo.transformar', params: { ty: 0.2 }, inputs: { malla: ln('cono') } },
    { id: 'pua', op: 'malla.color', params: { modo: 'Altura', paleta: ['#1b3f52', '#e8a75d', '#fff4dc'] }, inputs: { malla: ln('base') } },
    { id: 'copiar', op: 'geo.copiar', inputs: { pieza: ln('pua'), puntos: ln('puntos') } },
    { id: 'unir', op: 'malla.unir', inputs: { mallas: [ln('piel'), ln('copiar')] } },
    { id: 'material', op: 'malla.material', params: { rugosidad: 0.4 }, inputs: { malla: ln('unir') } },
  ], 'material') },
  salomonica: { label: 'Columna salomónica', hint: 'Barrido de un perfil ondulado a lo largo de un eje con torsión y estrechamiento, con basa y capitel', make: () => graph('Columna salomónica', [
    { id: 'eje', op: 'curva.puntos', params: { puntos: '0, -1.15; 0, 1.15', tipo: 'Polilínea' } },
    { id: 'tramos', op: 'curva.remuestrear', params: { cantidad: 160 }, inputs: { curvas: ln('eje') } },
    { id: 'seccion', op: 'curva.circulo', params: { radio: 0.3, lados: 96, plano: 'XY', ondas: 6, profundidad: 0.16 } },
    { id: 'fuste', op: 'geo.barrido', params: { giro: 540, escalaInicio: 1, escalaFin: 0.82 }, inputs: { camino: ln('tramos'), perfil: ln('seccion') } },
    { id: 'basa', op: 'geo.cilindro', params: { radio: 0.48, radioArriba: 0.42, alto: 0.16, lados: 48 } },
    { id: 'abajo', op: 'geo.transformar', params: { ty: -1.23 }, inputs: { malla: ln('basa') } },
    { id: 'capitel', op: 'geo.cilindro', params: { radio: 0.36, radioArriba: 0.5, alto: 0.16, lados: 48 } },
    { id: 'arriba', op: 'geo.transformar', params: { ty: 1.23 }, inputs: { malla: ln('capitel') } },
    { id: 'unir', op: 'malla.unir', inputs: { mallas: [ln('fuste'), ln('abajo'), ln('arriba')] } },
    { id: 'normales', op: 'geo.normales', params: { corte: 45 }, inputs: { malla: ln('unir') } },
    { id: 'color', op: 'malla.color', params: { modo: 'Orientación', paleta: ['#6b5e52', '#d8cfc2', '#fbf8f2'] }, inputs: { malla: ln('normales') } },
    { id: 'material', op: 'malla.material', params: { rugosidad: 0.3 }, inputs: { malla: ln('color') } },
  ], 'material') },
  lampara: { label: 'Lámpara loft', hint: 'Loft suave entre cinco secciones en flor, cada una girada y a otra altura', make: () => {
    const secs: [number, number, number][] = [[0.42, -1, 0], [0.8, -0.45, 12], [0.38, 0.2, 24], [0.62, 0.7, 36], [0.3, 1.05, 48]];
    const nodes: GNode[] = [];
    secs.forEach(([r, y, rot], k) => {
      nodes.push({ id: `c${k}`, op: 'curva.circulo', params: { radio: r, lados: 96, plano: 'XZ', ondas: 8, profundidad: 0.06 + k * 0.025 } });
      nodes.push({ id: `s${k}`, op: 'curva.transformar', params: { ty: y, ry: rot }, inputs: { curvas: ln(`c${k}`) } });
    });
    nodes.push(
      { id: 'loft', op: 'geo.loft', params: { puntos: 96, interpolar: 'Suave (Catmull-Rom)', pasos: 10, tapar: true }, inputs: { curvas: secs.map((_, k) => ln(`s${k}`)) } },
      { id: 'color', op: 'malla.color', params: { modo: 'Altura', paleta: ['#3b1d4a', '#d96a9a', '#ffe9d2'] }, inputs: { malla: ln('loft') } },
      { id: 'material', op: 'malla.material', params: { rugosidad: 0.25, metalico: 0.1 }, inputs: { malla: ln('color') } });
    return graph('Lámpara loft', nodes, 'material');
  } },
  /* Phase IV: advanced geometry ------------------------------------------------------------ */
  pieza: { label: 'Pieza mecanizada', hint: 'Bloque achaflanado con dos taladros por booleana exacta; las caras del corte llevan su propio color', make: () => graph('Pieza mecanizada', [
    { id: 'bloque', op: 'geo.caja', params: { x: 1.6, y: 0.8, z: 1.6, div: 1 } },
    { id: 'chaflan', op: 'geo.biselar', params: { ancho: 0.06 }, inputs: { malla: ln('bloque') } },
    { id: 'taladro', op: 'geo.cilindro', params: { radio: 0.36, radioArriba: 0.36, alto: 2, lados: 64 } },
    { id: 'resta1', op: 'geo.booleana', params: { operacion: 'Resta (A − B)' }, inputs: { a: ln('chaflan'), b: ln('taladro') } },
    { id: 'eje', op: 'geo.cilindro', params: { radio: 0.18, radioArriba: 0.18, alto: 2.4, lados: 48 } },
    { id: 'tumbar', op: 'geo.transformar', params: { rz: 90 }, inputs: { malla: ln('eje') } },
    { id: 'resta2', op: 'geo.booleana', params: { operacion: 'Resta (A − B)' }, inputs: { a: ln('resta1'), b: ln('tumbar') } },
    { id: 'color', op: 'atrib.colorPorPieza', params: { atributo: 'grupo:de_b', grupo: 'de_b', paleta: ['#5d6673', '#8d96a3', '#aab3bf'], colorGrupo: '#d08a4c' }, inputs: { malla: ln('resta2') } },
    { id: 'material', op: 'malla.material', params: { metalico: 0.85, rugosidad: 0.3 }, inputs: { malla: ln('color') } },
  ], 'material') },
  criatura: { label: 'Criatura de subdivisión', hint: 'Caja con caras extruidas al azar y suavizada con Catmull-Clark: el modelado por subdivisión clásico', make: () => graph('Criatura de subdivisión', [
    { id: 'caja', op: 'geo.caja', params: { x: 1.2, y: 1.2, z: 1.2, div: 2 } },
    { id: 'azar', op: 'geo.grupo', params: { nombre: 'brazos', modo: 'Aleatorio', fraccion: 0.3 }, inputs: { malla: ln('caja') } },
    { id: 'extruir', op: 'geo.extruir', params: { grupo: 'brazos', distancia: 0.42, inset: 0.28, repetir: 2 }, inputs: { malla: ln('azar') } },
    { id: 'subdividir', op: 'geo.subdividir', params: { niveles: 3 }, inputs: { malla: ln('extruir') } },
    { id: 'color', op: 'malla.color', params: { modo: 'Orientación', paleta: ['#24113a', '#7c4dbe', '#f5d2ff'], contraste: 1.3 }, inputs: { malla: ln('subdividir') } },
    { id: 'material', op: 'malla.material', params: { rugosidad: 0.35 }, inputs: { malla: ln('color') } },
  ], 'material') },
  rotura: { label: 'Esfera fracturada', hint: 'Fractura Voronoi en catorce trozos cerrados, separados desde el centro; el interior de cada corte tiene su color', make: () => graph('Esfera fracturada', [
    { id: 'esfera', op: 'geo.esfera', params: { radio: 1, filas: 24, columnas: 48 } },
    { id: 'fractura', op: 'geo.fracturar', params: { trozos: 14, separacion: 0.18 }, inputs: { malla: ln('esfera') } },
    { id: 'color', op: 'atrib.colorPorPieza', params: { atributo: 'pieza', grupo: 'interior', paleta: ['#0e3b5c', '#2f8fbf', '#9fe0f2'], colorGrupo: '#f3e6cf' }, inputs: { malla: ln('fractura') } },
    { id: 'material', op: 'malla.material', params: { rugosidad: 0.4 }, inputs: { malla: ln('color') } },
  ], 'material') },
  fusion: { label: 'Malla fundida con campos', hint: 'Un toro de malla convertido en campo de distancia, fundido con una esfera y empujado por ruido: mallas y campos en el mismo grafo', make: () => graph('Malla fundida con campos', [
    { id: 'toro', op: 'geo.toro', params: { mayor: 1, menor: 0.28, lados: 24, anillos: 64 } },
    { id: 'inclinar', op: 'geo.transformar', params: { rx: 65 }, inputs: { malla: ln('toro') } },
    { id: 'campo', op: 'campo.desdeMalla', params: { resolucion: 56 }, inputs: { malla: ln('inclinar') } },
    { id: 'esfera', op: 'sdf.esfera', params: { radio: 0.62 } },
    { id: 'union', op: 'comb.union', params: { suavidad: 0.35 }, inputs: { campos: [ln('campo'), ln('esfera')] } },
    { id: 'ruido', op: 'def.desplazar', params: { amplitud: 0.06, frecuencia: 4 }, inputs: { campo: ln('union') } },
    { id: 'superficie', op: 'malla.superficie', params: { resolucion: 112 }, inputs: { campo: ln('ruido') } },
    { id: 'color', op: 'malla.color', params: { modo: 'Oclusión', paleta: ['#1c0f08', '#b86b3c', '#ffe7c7'] }, inputs: { malla: ln('superficie') } },
    { id: 'material', op: 'malla.material', params: { rugosidad: 0.45 }, inputs: { malla: ln('color') } },
  ], 'material') },
  lamina: { label: 'Lámina doblada', hint: 'Un plano puesto en pie, torcido y doblado, al que se le da grosor', make: () => graph('Lámina doblada', [
    { id: 'plano', op: 'geo.rejilla', params: { x: 0.9, z: 2.6, nx: 12, nz: 40 } },
    { id: 'enpie', op: 'geo.transformar', params: { rx: 90 }, inputs: { malla: ln('plano') } },
    { id: 'torcer', op: 'geo.torcer', params: { angulo: 160 }, inputs: { malla: ln('enpie') } },
    { id: 'doblar', op: 'geo.doblar', params: { angulo: 70 }, inputs: { malla: ln('torcer') } },
    { id: 'grosor', op: 'geo.solidificar', params: { grosor: 0.05, lado: 'Centrado' }, inputs: { malla: ln('doblar') } },
    { id: 'normales', op: 'geo.normales', params: { corte: 50 }, inputs: { malla: ln('grosor') } },
    { id: 'color', op: 'malla.color', params: { modo: 'Altura', paleta: ['#0c2a2a', '#2fa39a', '#e7fff7'] }, inputs: { malla: ln('normales') } },
    { id: 'material', op: 'malla.material', params: { metalico: 0.3, rugosidad: 0.3 }, inputs: { malla: ln('color') } },
  ], 'material') },
  reconstruida: { label: 'Superficie desde puntos', hint: 'Cinco mil puntos con normal tomados de un toro y reconstruidos como superficie cerrada', make: () => graph('Superficie desde puntos', [
    { id: 'toro', op: 'geo.toro', params: { mayor: 1, menor: 0.4, lados: 32, anillos: 64 } },
    { id: 'puntos', op: 'puntos.dispersar', params: { cantidad: 5000 }, inputs: { malla: ln('toro') } },
    { id: 'reconstruir', op: 'puntos.reconstruir', params: { resolucion: 72 }, inputs: { puntos: ln('puntos') } },
    { id: 'suavizar', op: 'malla.suavizar', params: { pasadas: 2 }, inputs: { malla: ln('reconstruir') } },
    { id: 'color', op: 'malla.color', params: { modo: 'Orientación', paleta: ['#2a1b0b', '#d9a441', '#fff6dc'] }, inputs: { malla: ln('suavizar') } },
    { id: 'material', op: 'malla.material', params: { rugosidad: 0.4 }, inputs: { malla: ln('color') } },
  ], 'material') },
};
export const template = (k: string) => TEMPLATES[k].make();
/** a graph that imports a model kept inside the document */
export function importGraph(fileName: string, base64: string): GraphDoc {
  const id = `m${hashShort(base64)}`;
  const doc = graph(fileName.replace(/\.[^.]+$/, ''), [
    { id: 'modelo', op: 'geo.importar', params: { recurso: id } },
    { id: 'normales', op: 'geo.normales', params: { corte: 50 }, inputs: { malla: ln('modelo') } },
    { id: 'material', op: 'malla.material', params: { rugosidad: 0.5 }, inputs: { malla: ln('normales') } },
  ], 'material');
  doc.assets = { [id]: { name: fileName, type: fileName.split('.').pop()?.toLowerCase() ?? '', data: base64 } };
  return doc;
}
const hashShort = (s: string) => hash(s.length > 200000 ? s.slice(0, 100000) + s.slice(-100000) + s.length : s);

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
    { id: 'geo', op: 'viaje.geometria', params: { geoA: A, geoB: B ?? 'Ninguna', morph: s.morph ?? 0.5, union: s.union ?? 0, escala: scale, repetir: (s.repeat ?? 0) < 0.5, size: s.size ?? 0.25, radius: s.radius ?? 0.15, planes: s.planes ?? 1, sfM: s.sfM ?? 5, sfN: s.sfN ?? 1.5, pliegue: Math.min(3, Math.round(s.fold ?? 0)), forma: s.form ?? 0.53, desorden: s.disorder ?? 0 } },
    { id: 'esfera', op: 'sdf.esfera', params: { radio: 1.7 } },
    { id: 'recorte', op: 'comb.interseccion', params: { suavidad: 0.03 }, inputs: { a: ln('geo'), b: ln('esfera') } },
    ...finish('recorte', palette ?? l.shade.palette, 144, 1),
  ], 'material', String(l.id));
}
