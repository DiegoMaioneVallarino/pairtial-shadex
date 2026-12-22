/**
 * Four reference scenes built only with the Escena programable tools. Each one recreates a kind of
 * Shadertoy shader: a tiled tunnel flown along a spline, a translucent log-polar fractal spiral, a moss
 * of folded fractal traced with density, and a glassy parabolic band carrying a recursive subdivision
 * standing over a tiled floor.
 */
import { PRESETS, PRESET_LABELS, makeLayer } from './presets';
import { ESCENA_PROGRAMS } from './escena';
import type { Layer, Scene, Finish } from './ir';

const off = () => ({ x: 0, y: 0, radius: 0, color: '#000000' });
const still = { amount: 0, scale: 1, speed: 0 };
const finish = (f: Partial<Finish>): Finish => ({ exposure: 1, tonemap: 0, contrast: 1, saturation: 1, vignette: 0, grain: 0.04, linear: 1, tonemapMode: 0, ...f });
const scene = (name: string, base: string, layer: Layer, f: Partial<Finish>): Scene => ({
  shadex: '0.1', name, speed: 1, aspect: 1.6, radius: 22,
  background: { base, drift: 0, points: [off(), off(), off(), off()] },
  lights: [], field: { warp: 0, detail: 0, speed: 1 }, groups: [], layers: [layer], anims: {}, finish: finish(f),
});
const layer = (name: string, prog: keyof typeof ESCENA_PROGRAMS, palette: [string, string, string], shape: Record<string, number>): Layer => {
  const l = makeLayer('escena', 'propio', { name, palette, warp: still, shape });
  l.shape.program = JSON.stringify(ESCENA_PROGRAMS[prog]);
  return l;
};

/** a scene of several layers, composed with blend modes (the shader's own arithmetic) */
const multi = (name: string, layers: Layer[], f: Partial<Finish>): Scene => ({ ...scene(name, '#000000', layers[0], f), layers });
const blended = (l: Layer, blend: Layer['blend'], opacity = 1): Layer => { l.blend = blend; l.opacity = opacity; return l; };
const screenLayer = (name: string, palette: [string, string, string], shape: Record<string, number>) =>
  layer(name, 'causticas', palette, { camara: 2, trazado: 4, coords: 0, colorPor: 0, escala: 2, animPatron: 0.6, relieve: 0, deformacion: 0, ondas: 0, ...shape });
const NEST = { camara: 2, trazado: 6, coords: 0, colorPor: 0, yaw: 0, pitch: 0, giro: 0, escala: 2, animPatron: 0.6, relieve: 0, deformacion: 0, ondas: 0 };

export const ESCENA_PRESETS: Record<string, () => Scene> = {
  tunelazulejos: () => scene('Túnel de azulejos', '#000000', layer('Túnel de azulejos', 'azulejos', ['#2b2a7a', '#6ec3f4', '#ff7a3a'], {
    camara: 1, trazado: 0, coords: 1, patron: 1, colorPor: 0, entorno: 0, luzModo: 1, suelo: 0, metrica: 0,
    velocidad: 1.5, tirones: 0.5, apego: 1, alabeo: 0.22, alabeoV: 0.35, cabeceo: 0, focal: 1, oblicua: 1,
    pasos: 90, paso: 0.8, alcance: 30, umbral: 0.001, fondo: 1,
    sectores: 8, escalaU: 5, escalaV: 1.8, torsion: 0.12, derivaA: 0.06, deformacion: 0.1, animPatron: 0.6, relieve: 1, rugosidad: 1, bisel: 1,
    junta: 0.16, juntaLuz: 1.2, destellos: 1, ondas: 1, tono: 0, variedad: 0.6, blanco: 0.3,
    luzX: 0.6, luzY: 0.5, luzZ: -0.3, vaiven: 1, difuso: 1.1, relleno: 0.35, sombras: 1, sombraSuave: 0.06, especular: 2.2, brilloEsp: 40, fresnel: 1, entornoInt: 1, dispersion: 0.2, temperatura: 1,
    niebla: 0.085, nieblaAnim: 1, pulsos: 1, pulsoFrec: 0.55, pulsoVel: 4, resplandor: 1,
  }), { tonemap: 1, tonemapMode: 1, vignette: 0.35 }),

  espiralfractal: () => scene('Espiral fractal', '#000000', layer('Espiral fractal', 'espiral', ['#1d0b3a', '#3c7bd9', '#d9f1ff'], {
    camara: 1, trazado: 1, coords: 0, patron: 0, colorPor: 4, entorno: 2, luzModo: 0, suelo: 0,
    velocidad: 1, tirones: 0, apego: 0, alabeo: 1, alabeoV: 1, cabeceo: 0.15, focal: 1,
    pasos: 80, alcance: 80, umbral: 0.001, translucidez: 0.6, brillo: 1, nucleo: 1, oscurecer: 0.3, fondo: 1, tono: 0, variedad: 0.6, pulsos: 0, dispersion: 0,
  }), { linear: 0, grain: 0 }),

  musgofractal: () => scene('Musgo fractal', '#0b170b', layer('Musgo fractal', 'musgo', ['#305729', '#4f7d32', '#80a241'], {
    camara: 2, trazado: 2, coords: 0, patron: 0, colorPor: 1, entorno: 2, luzModo: 0, suelo: 0,
    orto: 1, camX: 3.5, camY: 0.3, distancia: 6, zoom: -1.1, yaw: 0, pitch: 0, focal: 1,
    pasos: 59, paso: 1, decaimiento: 0.2, densidad: 3750, sombras: 1, sombraSuave: 0.06,
    luzX: 0.4506, luzY: -0.3505, luzZ: -0.8211, difuso: 1.1, cielo: 1, especular: 0, brilloEsp: 30, fondo: 0,
  }), { grain: 0.03 }),

  parabolamondrian: () => scene('Parábola de vidrio', '#010101', layer('Parábola de vidrio', 'parabola', ['#e8475f', '#f2c14e', '#3fa7d6'], {
    camara: 2, trazado: 3, coords: 2, patron: 3, colorPor: 0, entorno: 1, luzModo: 0, suelo: 1,
    orto: 0, camX: 0, camY: 0.3, distancia: 1.7, focal: 1.726, yaw: 0, pitch: 0,
    escala: 1, niveles: 5, coloreadas: 0.3, animPatron: 1, borde: 1, linea: 1, relieve: 1, deformacion: 0,
    especular: 2.2, fresnel: 1, entornoInt: 1, pelicula: 1, tono: 0, variedad: 1, blanco: 0,
    sueloY: -0.62, sueloEscala: 4,
  }), {}),

  espejosinteriores: () => scene('Espejos interiores', '#000000', layer('Espejos interiores', 'espejos', ['#ffbd94', '#595cba', '#59b3ff'], {
    camara: 2, trazado: 5, coords: 0, patron: 0, colorPor: 0, entorno: 3, luzModo: 0, suelo: 0, acabado: 0,
    orto: 0, camX: 0, camY: 1, distancia: 5, focal: 1, yaw: 0, pitch: 0,
    pasos: 90, alcance: 10, umbral: 0.0005, rebotes: 6, ior: 0.9, esferaInterior: 1, brilloAristas: 1, absorcion: 1, entornoInt: 1,
  }), { tonemap: 1, tonemapMode: 1, exposure: 0.6, grain: 0.02 }),

  cupulageodesica: () => scene('Cúpula geodésica', '#00173a', layer('Cúpula geodésica', 'cupula', ['#59596b', '#a0a0c0', '#f3f3ff'], {
    camara: 0, trazado: 0, coords: 0, patron: 0, colorPor: 7, entorno: 2, luzModo: 0, suelo: 0, acabado: 1,
    yaw: 0, pitch: 0, giro: 0, distancia: 5.5, focal: 1, orto: 0,
    pasos: 100, paso: 0.9, alcance: 14, umbral: 0.001, fondo: 0, niebla: 0, resplandor: 0, pulsos: 0,
    luzX: 0.41, luzY: 0.41, luzZ: -0.82, difuso: 1.1, cielo: 1, fresnel: 1, sombras: 0, especular: 0, entornoInt: 0, oclusion: 0,
    tono: 0, variedad: 1, blanco: 1,
  }), { grain: 0.02 }),

  vidriocaliente: () => scene('Campo de vidrio caliente', '#000000', layer('Campo de vidrio caliente', 'vidrio', ['#2b1308', '#8a4a1f', '#e8c38a'], {
    camara: 1, trazado: 0, coords: 0, patron: 0, colorPor: 0, entorno: 4, luzModo: 1, suelo: 0, acabado: 2,
    velocidad: 4, tirones: 0, apego: 1, alabeo: 0, cabeceo: 0, oblicua: 0, focal: 0.6366, ojoPez: 0.2,
    pasos: 128, paso: 1, alcance: 50, umbral: 0.001, fondo: 1,
    luzX: 0, luzY: 1, luzZ: 2, vaiven: 0, sombras: 1, sombraSuave: 0.0625, oclusion: 1, especular: 2.2, fresnel: 1, entornoInt: 1, relieve: 0.4,
    brilloMarcha: 1, cargas: 1, niebla: 0.03, nieblaAnim: 0, pulsos: 0, resplandor: 0,
  }), { vignette: 0.3, grain: 0.02 }),

  causticas: () => scene('Cáusticas de agua', '#000000', layer('Cáusticas de agua', 'causticas', ['#005980', '#80d9ff', '#ffffff'], {
    camara: 2, trazado: 4, coords: 0, patron: 5, colorPor: 5, escala: 0.8, animPatron: 0.5, variedad: 1, tono: 0, blanco: 0, relieve: 0, deformacion: 0, ondas: 0,
  }), { linear: 0, grain: 0 }),

  truchet: () => scene('Tentáculos de Truchet', '#000000', layer('Tentáculos de Truchet', 'truchet', ['#3a3a6a', '#9a9ac8', '#e0e0ff'], {
    camara: 1, trazado: 0, coords: 0, patron: 0, colorPor: 6, entorno: 4, luzModo: 0, suelo: 0, acabado: 3,
    velocidad: 0.42, tirones: 0, apego: 0, camX: 0, camY: 0, alabeo: 0.5, alabeoV: 0.33, cabeceo: 0.3, focal: 0.47, ojoPez: 0.53, oblicua: 0,
    pasos: 64, paso: 1, alcance: 30, umbral: 0.001, fondo: 1, difuso: 1.1, entornoInt: 1, variedad: 0.5, tono: 0, blanco: 0,
    niebla: 0, resplandor: 0, pulsos: 0,
  }), { vignette: 0.45, grain: 0.02 }),

  anillosperiodicos: () => scene('Anillos periódicos', '#000000', layer('Anillos periódicos', 'anillos', ['#1c024e', '#b50367', '#fdad51'], {
    camara: 1, trazado: 0, coords: 0, patron: 0, colorPor: 0, entorno: 2, luzModo: 0, suelo: 0, acabado: 4,
    velocidad: 1, tirones: 0, apego: 0, camX: 0, camY: -1, alabeo: 0, cabeceo: 0, focal: 0.8, oblicua: 0,
    pasos: 192, paso: 1, alcance: 80, umbral: 0.001, fondo: 1, variedad: 1, tono: 0, blanco: 1, niebla: 0, resplandor: 0, pulsos: 0,
  }), { linear: 0, grain: 0 }),

  cubosmemoria: () => scene('Cubos de memoria', '#000000', layer('Cubos de memoria', 'causticas', ['#10182a', '#42669a', '#c8d8f0'], {
    camara: 2, trazado: 4, coords: 0, patron: 6, colorPor: 0, escala: 1.6, animPatron: 0.6, relieve: 0, deformacion: 0, ondas: 0,
    panGiro: 3.1416, panZoom: 0.31, panDistorsion: 0.14, panVel: 0.125, panOnda: 0.625,
  }), { linear: 0, grain: 0 }),

  reticulaluz: () => scene('Retícula de luz', '#000000', layer('Retícula de luz', 'reticula', ['#030303', '#1b7450', '#33e699'], {
    camara: 1, trazado: 1, coords: 0, patron: 0, colorPor: 5, entorno: 2, luzModo: 0, suelo: 0,
    velocidad: 2.0833, tirones: 0, apego: 1, alabeo: 1, alabeoV: 0.208, cabeceo: 0.2, focal: 1, oblicua: 0, camX: 0, camY: 0,
    pasos: 99, alcance: 80, umbral: 0.00033, translucidez: 0.7, atravesar: 1, brillo: 0, nucleo: 0, oscurecer: 0, fondo: 1,
    pulsos: 1, pulsoVel: 1.0417, pulsoFrec: 0.1, dispersion: 1, variedad: 1, tono: 0,
  }), { linear: 0, grain: 0 }),

  crateres: () => scene('Cráteres con llamas', '#000000', screenLayer('Cráteres con llamas', ['#0b0c1e', '#7a3cff', '#ffb347'], { patron: 7 }), { linear: 0, grain: 0 }),

  nidodeformado: () => scene('Nido de estrellas deformado', '#000000', layer('Nido de estrellas deformado', 'causticas', ['#0a0820', '#4f63d8', '#c8ff7a'], {
    ...NEST, patron: 11, snIter: 17, snGiro: 0.05, snDesplaza: 1, snPliegueDesplaza: 1, snCampo: 1, snInicioCampo: 1,
  }), { linear: 0, grain: 0 }),

  nidoorbes: () => multi('Nido de estrellas con orbes', [
    screenLayer('Orbes', ['#101030', '#44aaff', '#ff66cc'], { patron: 10, orbFiltro: 1 }),
    blended(screenLayer('Remolino', ['#000000', '#3060ff', '#a0e0ff'], { patron: 9 }), 'add'),
    blended(layer('Nido de estrellas', 'causticas', ['#000010', '#2040a0', '#a0d0ff'], { ...NEST, patron: 0, snIter: 13, snCorte: 1.3, snSectores: 4, snSectorEscala: 2, snOnda: 0.03 }), 'multiply'),
    blended(screenLayer('Aceite', ['#000000', '#3090d0', '#a0e8ff'], { patron: 8, escala: 3, panX: 0.5, panY: 0.5, aceSuave: 1 }), 'add'),
  ], { linear: 0, grain: 0 }),

  nidomandelbox: () => multi('Nido de estrellas y mandelbox 4D', [
    layer('Nido de estrellas', 'causticas', ['#05031a', '#5a3cff', '#c0a0ff'], {
      ...NEST, patron: 13, snDirZ: 0.001, snDesplaza: 1,
      estrellaModo: 2, estrella: 15, estR: 0.35, estG: 0.2, estB: 0.55, estrellaPatron: 1, estrellaEscala: -5, estrellaPulso: -0.4, estrellaPulsoFrec: 2,
    }),
    blended(screenLayer('Niebla con focos', ['#000000', '#3050ff', '#ff70d0'], { patron: 14 }), 'add', 0.51),
    blended(screenLayer('Anillo de luz', ['#202020', '#9c43fe', '#4cc2e9'], { patron: 15, escala: 3.375, panY: -0.0167 }), 'add'),
  ], { linear: 0, grain: 0 }),

  brillofractal: () => scene('Brillo fractal con onda', '#000000', layer('Brillo fractal con onda', 'pliegueorden', ['#100018', '#ff40c0', '#40ff90'], {
    camara: 1, trazado: 7, coords: 0, patron: 0, velocidad: 1, tirones: 0, apego: 0, alabeo: 0, cabeceo: 0, focal: 0.5, oblicua: 0, camX: 0, camY: 0, ojoPez: 0,
    pasos: 110, paso: 1, alcance: 500, tono: 0, variedad: 1,
    gloDiv: 8000, gloRitmo: 0.1, gloSat: 0.717, gloRepetir: 20, gloPantalla: 1,
    ondaAmp: 0.15, ondaFrec: 15, ondaVel: 10, ondaVaiven: 0.1, ondaY: 0.03125,
    estrellaModo: 1, estrella: 0.031, estR: 0.55, estG: 0.1694, estB: 0.6823, estrellaAspecto: 1.77778, estrellaEscala: 1,
  }), { linear: 0, grain: 0 }),

  filigrana: () => scene('Filigrana de oro en relieve', '#000000', layer('Filigrana de oro en relieve', 'causticas', ['#3a1040', '#c050c0', '#ffd080'], {
    camara: 2, trazado: 8, relGrabado: 0, coords: 0, patron: 0,
  }), { linear: 1, tonemap: 0, vignette: 0.35, grain: 0, dof: 1, focus: 0.75, focusRange: 0.3, dofEdges: 1, bloom: 0.35, bloomThreshold: 0.55, bloomRadius: 1 }),

  pentagonos: () => scene('Pentágonos de El Cairo', '#000000', screenLayer('Pentágonos de El Cairo', ['#202040', '#4080ff', '#ffb040'], { patron: 16, escala: 1 }), { linear: 0, grain: 0, vignette: 0.3 }),

  bloques: () => scene('Bloques a lápiz', '#000000', screenLayer('Bloques a lápiz', ['#202020', '#ffe080', '#3060ff'], { patron: 17, escala: 1 }), { linear: 0, grain: 0 }),

  esmalte: () => scene('Esfera de esmalte y giroide', '#000000', layer('Esfera de esmalte y giroide', 'causticas', ['#400818', '#ff4080', '#ffd040'], {
    camara: 2, trazado: 9, coords: 0, patron: 0,
  }), { linear: 1, tonemap: 1, tonemapMode: 2, exposure: 1.1, grain: 0, vignette: 0 }),

  disco: () => scene('Disco hiperbólico', '#000000', screenLayer('Disco hiperbólico', ['#101828', '#3070e0', '#a0d0ff'], { patron: 18, escala: 2 }), { linear: 0, grain: 0, vignette: 0 }),

  tunelpoligono: () => scene('Túnel poligonal', '#000000', layer('Túnel poligonal', 'causticas', ['#101820', '#40a0ff', '#ffe0a0'], {
    camara: 2, trazado: 10, coords: 0, patron: 0,
  }), { linear: 1, tonemap: 0, grain: 0, vignette: 0.15, dof: 1, focus: 3, focusRange: 1, dofEdges: 0.5 }),

  tunellava: () => scene('Túnel de lava en espiral', '#000000', layer('Túnel de lava en espiral', 'causticas', ['#200808', '#ff6020', '#ffd090'], {
    camara: 2, trazado: 11, coords: 0, patron: 0,
  }), { linear: 0, tonemap: 0, grain: 0, vignette: 0.45 }),
};
Object.assign(PRESETS, ESCENA_PRESETS);
Object.assign(PRESET_LABELS, {
  tunelazulejos: 'Escena · Túnel de azulejos (vuelo por spline, Voronoi, paneles de luz)',
  espiralfractal: 'Escena · Espiral fractal (translúcida, log-polar, inversión)',
  musgofractal: 'Escena · Musgo fractal (KIFS denso, sombras)',
  parabolamondrian: 'Escena · Parábola de vidrio (lámina, subdivisión, suelo)',
  espejosinteriores: 'Escena · Espejos interiores (poliedro de vidrio, rebotes)',
  cupulageodesica: 'Escena · Cúpula geodésica (teselas animadas, luz clásica)',
  vidriocaliente: 'Escena · Campo de vidrio caliente (vuelo, brillo acumulado)',
  causticas: 'Escena · Cáusticas de agua (patrón 2D)',
  truchet: 'Escena · Tentáculos de Truchet (oclusión por pasos)',
  anillosperiodicos: 'Escena · Anillos periódicos (color por pasos)',
  cubosmemoria: 'Escena · Cubos de memoria (rejilla isométrica, esferas y píxeles)',
  reticulaluz: 'Escena · Retícula de luz (vigas plegadas en capas, pulsos)',
  crateres: 'Escena · Cráteres con llamas (relieve en capas, curvas de nivel)',
  nidodeformado: 'Escena · Nido de estrellas deformado (kaliset 4D, campo de Kali)',
  nidoorbes: 'Escena · Nido de estrellas con orbes (remolino, aceite, multiplicar)',
  nidomandelbox: 'Escena · Nido de estrellas y mandelbox 4D (estrella, focos, anillo)',
  brillofractal: 'Escena · Brillo fractal con onda (pliegues ordenados, estrella)',
  filigrana: 'Escena · Filigrana de oro en relieve (hexágonos, profundidad de campo, resplandor)',
  pentagonos: 'Escena · Pentágonos de El Cairo (ruedas que giran, relieve)',
  bloques: 'Escena · Bloques a lápiz (rejilla triangular)',
  esmalte: 'Escena · Esfera de esmalte y giroide (red, dispersión interna)',
  disco: 'Escena · Disco hiperbólico (filas de Cayley que se deslizan)',
  tunelpoligono: 'Escena · Túnel poligonal (paneles de luz, profundidad de campo)',
  tunellava: 'Escena · Túnel de lava en espiral (cable de luces, roca giroide)',
});
