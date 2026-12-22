import { newId, defaultDeform, defaultMask, defaultMorph, defaultFusion, defaultRepeat, defaultStack, defaultChroma, defaultColor, type Deform, type Mask, type Morph, type Fusion, type Repeat, type Stack, type Chroma, type ColorMode, type Group, type Scene, type Layer, type Light, type ShapeType, type ShadeType, type Hex, type MeshPoint, type Finish } from './ir';
import { SHAPES, SHADES, defaults } from './primitives';

type LayerInit = Partial<Omit<Layer, 'shape' | 'shade' | 'deform' | 'mask' | 'morph' | 'fusion' | 'repeat' | 'stack' | 'chroma' | 'color'>> & {
  chroma?: Partial<Chroma>;
  color?: Partial<ColorMode>;
  repeat?: Partial<Repeat>;
  stack?: Partial<Stack>;
  deform?: Partial<Deform>;
  morph?: Partial<Morph>;
  fusion?: Partial<Fusion>;
  mask?: Partial<Mask>;
  shape?: Record<string, number>;
  shade?: Record<string, number>;
  palette?: [Hex, Hex, Hex];
};

export function makeLayer(shape: ShapeType, shade: ShadeType, o: LayerInit = {}): Layer {
  return {
    id: newId(),
    name: o.name ?? `${SHAPES[shape].label} ${SHADES[shade].label.toLowerCase()}`,
    visible: o.visible ?? true,
    shape: { type: shape, params: { ...defaults(SHAPES[shape].params), ...o.shape } },
    shade: { type: shade, params: { ...defaults(SHADES[shade].params), ...o.shade }, palette: o.palette ?? ['#2f6bff', '#7fd4ff', '#ffffff'] },
    warp: o.warp ?? { amount: 0.04, scale: 1.5, speed: 0.15 },
    deform: { ...defaultDeform(), ...o.deform },
    mask: { ...defaultMask(), ...o.mask },
    morph: { ...defaultMorph(), ...o.morph },
    fusion: { ...defaultFusion(), ...o.fusion },
    repeat: { ...defaultRepeat(), ...o.repeat },
    stack: { ...defaultStack(), ...o.stack },
    chroma: { ...defaultChroma(), ...o.chroma },
    color: { ...defaultColor(), ...o.color },
    group: o.group ?? null,
    transform: { x: 0, y: 0, rotation: 0, scale: 1, blur: 0, ...o.transform },
    blend: o.blend ?? (shade === 'glow' ? 'add' : 'normal'),
    opacity: o.opacity ?? 1,
  };
}

export function makeLight(o: Partial<Light> = {}): Light {
  return {
    id: newId(), name: 'Luz', enabled: true, kind: 'radial',
    x: 0.3, y: 0.3, radius: 0.45, aspect: 1, rotation: 0, intensity: 1.2, color: '#bfe9ff',
    height: 0.35, orbit: 0.12, speed: 0.35, phase: 0, role: 'both', ...o,
  };
}

export function makeGroup(o: Partial<Group> = {}): Group {
  return { id: newId(), name: 'Símbolo', x: 0, y: 0, rotation: 0, scale: 1, spin: 0, count: 1, mode: 'radial', spacing: 0.3, scaleStep: 1, ...o };
}

const pt = (x: number, y: number, radius: number, color: Hex): MeshPoint => ({ x, y, radius, color });
const off = pt(0, 0, 0, '#000000');
const finish = (f: Partial<Finish> = {}): Finish => ({
  exposure: 1, tonemap: 0.8, contrast: 1.04, saturation: 1.05, vignette: 0.18, grain: 0.22, linear: 1, tonemapMode: 0, ...f,
});
const scene = (name: string, aspect: number, bg: Scene['background'], layers: Layer[], f?: Partial<Finish>, speed = 1, lights: Light[] = []): Scene =>
  ({ shadex: '0.1', name, speed, aspect, radius: 22, background: bg, lights, field: { warp: 0, detail: 0, speed: 1 }, groups: [], layers, anims: {}, finish: finish(f) });

export const PRESETS: Record<string, () => Scene> = {
  hopf: () => {
    const fib = makeLayer('hopf', 'glow', {
      name: 'Fibras de Hopf', palette: ['#5b2bff', '#38c8ff', '#eef8ff'], warp: { amount: 0, scale: 1, speed: 0 },
      shape: { count: 40, rings: 2, latitude: 0.95, spread: 0.35, size: 0.13, thickness: 0.0028, tilt: 0.7, spin: 0.12, flow: 0.06, depth: 0.75 },
      shade: { intensity: 0.85, core: 1.1, fill: 0.15, halo: 0.12, edge: 0.15, flow: 0.04 },
    });
    const sc = scene('Fibración de Hopf', 1.6, {
      base: '#03020a', drift: 0.06,
      points: [pt(0.1, 0.1, 0.55, '#160a3a'), pt(-0.5, -0.3, 0.4, '#06142e'), off, off],
    }, [fib], { vignette: 0.3, tonemap: 0.85, grain: 0.16 });
    sc.anims = { [`${fib.id}.shape.latitude`]: { min: 0.7, max: 1.25, speed: 0.08, phase: 0.4, ease: 'apple', hold: 0.2 } };
    return sc;
  },

  nudo: () => {
    const knot = makeLayer('knot', 'silk', {
      name: 'Nudo (3, 2)', palette: ['#4a0b3a', '#ff4f8a', '#ffd9a8'], warp: { amount: 0, scale: 1, speed: 0 },
      shape: { family: 0, p: 3, q: 2, c: 3, size: 0.27, tube: 0.42, thickness: 0.022, tilt: 0.55, spin: 0.22, phase: 0.8, segments: 120 },
      shade: { light: 0.9, sheen: 1.4, gloss: 34, shadow: 0.75, rim: 0.7, opacity: 1, flow: 0.05 },
    });
    return scene('Nudo tórico', 1.6, {
      base: '#07030a', drift: 0.08,
      points: [pt(0.3, 0.3, 0.5, '#2a0a24'), pt(-0.45, -0.3, 0.45, '#120a2a'), off, off],
    }, [knot], { vignette: 0.3, tonemap: 0.8 }, 1, [
      makeLight({ name: 'Barrido', kind: 'sweep', x: 0, y: 0, radius: 0.05, rotation: -0.6, intensity: 1.6, color: '#ffffff', height: 0.5, orbit: 0.9, speed: 0.2, aspect: 0.5 }),
      makeLight({ name: 'Cálida', x: -0.35, y: 0.3, radius: 0.5, intensity: 0.8, color: '#ffc6a0', orbit: 0.1, speed: 0.3 }),
    ]);
  },

  nebulosa: () => {
    const sky = makeLayer('field', 'solid', {
      name: 'Cielo (campo)', palette: ['#010208', '#0b1c46', '#3f6cbc'], warp: { amount: 0, scale: 1, speed: 0 },
      shape: { scale: 1.1, octaves: 4, gain: 0.5, warp: 0.3, stages: 1, speed: 0.025, level: -1, contrast: 1.7, relief: 0.15, bias: 0.25, biasAngle: 1.571, seed: 11 },
      shade: { shading: 0.15, sheen: 0.05, opacity: 1, flow: 0 },
    });
    const stars = makeLayer('particles', 'glow', {
      name: 'Estrellas', palette: ['#6f8fff', '#cfe0ff', '#ffffff'], warp: { amount: 0, scale: 1, speed: 0 },
      shape: { density: 26, size: 0.75, amount: 0.2, twinkle: 0.5, speed: 0.01, seed: 4, spikes: 1.1 },
      shade: { intensity: 1.4, core: 1.6, fill: 0.2, halo: 0.06, edge: 0, flow: 0, falloff: 2 },
    });
    const cliffs = makeLayer('field', 'lit', {
      name: 'Acantilados (campo)', palette: ['#3a1407', '#d8682a', '#ffe2b8'], warp: { amount: 0, scale: 1, speed: 0 },
      transform: { x: 0, y: -0.06, rotation: 0, scale: 1, blur: 0 },
      shape: { scale: 2.2, octaves: 7, gain: 0.52, warp: 0.22, stages: 2, speed: 0.02, level: 0.5, contrast: 1.4, relief: 1.6, bias: -1.5, biasAngle: 1.571, seed: 3 },
      shade: { flow: 0, opacity: 1, surface: 1.3, ambient: 0.45, lightTint: 0.4, bevel: 0.05, depth: 1.2, volume: 0, texture: 0.35, texScale: 26, specular: 0.5, gloss: 20,
        edge: 1.4, edgeWidth: 0.01, rimVar: 0.7, rimHot: 0.9, bands: 0, glowSamples: 0, emission: 1.1, inner: 0.08, outer: 0.1, bounce: 0.45, shadow: 0, shadowDist: 0.05 },
    });
    return scene('Nebulosa', 1.8, {
      base: '#02030a', drift: 0.04,
      points: [pt(0, 0.4, 0.6, '#0a1840'), off, off, off],
    }, [sky, stars, cliffs], { vignette: 0.32, tonemap: 1, tonemapMode: 1, exposure: 1, grain: 0.18 }, 1, [
      makeLight({ name: 'Brillo del borde', x: 0.1, y: 0.25, radius: 0.9, aspect: 0.45, intensity: 1.6, color: '#ffc58a', height: 0.6, orbit: 0.25, speed: 0.12 }),
      makeLight({ name: 'Azul', x: -0.5, y: 0.2, radius: 0.5, intensity: 0.7, color: '#8fb6ff', orbit: 0.1, speed: 0.2 }),
    ]);
  },

  pulso: () => {
    const ring = makeLayer('field', 'glow', {
      name: 'Anillo fractal', palette: ['#2a0b6a', '#7a5cff', '#c9f6ff'], warp: { amount: 0, scale: 1, speed: 0 },
      shape: { scale: 3.2, octaves: 5, gain: 0.55, warp: 0.35, stages: 1, speed: 0.2, level: 0.5, contrast: 1, relief: 0, bias: -2.2, biasAngle: 1.571, seed: 21, biasShape: 1 },
      shade: { intensity: 1.5, core: 1.3, fill: 0, halo: 0.45, edge: 0, flow: 0.15, falloff: 2 },
      chroma: { amount: 0.45, spectral: 0 },
      color: { mode: 'cosine', freq: 1, spread: 0.33 },
    });
    const sc = scene('Pulso', 1.6, {
      base: '#020108', drift: 0.05,
      points: [pt(0, 0, 0.35, '#0e0630'), off, off, off],
    }, [ring], { vignette: 0.35, tonemap: 1, tonemapMode: 2, exposure: 1.2, grain: 0.14 });
    const loop = { speed: 0.35, phase: 0, ease: 'outQuart' as const, hold: 0.15, loop: true };
    sc.anims = {
      [`${ring.id}.transform.scale`]: { min: 0.2, max: 1.7, ...loop },
      [`${ring.id}.opacity`]: { min: 1, max: 0, ...loop, ease: 'linear' as const },
    };
    return sc;
  },

  arcoiris: () => {
    const bow = makeLayer('ribbon', 'glow', {
      name: 'Arcoíris', palette: ['#ff2a3c', '#ff6a4a', '#ffd6c8'], warp: { amount: 0.01, scale: 1.2, speed: 0.1 },
      transform: { x: 0, y: -0.28, rotation: 1.571, scale: 1.35, blur: 0 },
      deform: { polar: 1, polarScale: 1 },
      shape: { count: 7, width: 0.011, frequency: 0, amplitude: 0, spread: 0.026, twist: 0, speed: 0, seed: 0, extent: 0.45, taper: 0.9 },
      shade: { intensity: 1, core: 1, fill: 0.2, halo: 0.25, edge: 0, flow: 0, falloff: 1 },
      chroma: { amount: 0.25, spectral: 0.8 },
    });
    const sc = scene('Arcoíris suave', 1.6, {
      base: '#06070f', drift: 0.05,
      points: [pt(0, -0.2, 0.55, '#141a3a'), pt(0.5, 0.35, 0.35, '#1a0f2a'), off, off],
    }, [bow], { vignette: 0.28, tonemap: 1, tonemapMode: 3, exposure: 1.3, grain: 0.15 });
    sc.anims = { [`${bow.id}.shape.extent`]: { min: 0.12, max: 0.47, speed: 0.12, phase: 0.2, ease: 'apple', hold: 0.35 } };
    return sc;
  },

  nudo35: () => {
    const knot = makeLayer('knot', 'silk', {
      name: 'Nudo (3, 5)', palette: ['#06243a', '#1fa3c4', '#e6fbff'], warp: { amount: 0, scale: 1, speed: 0 },
      shape: { family: 0, p: 3, q: 5, c: 3, size: 0.28, tube: 0.36, thickness: 0.02, tilt: 0.45, spin: 0.16, phase: 0.8, segments: 170, fillets: 0.9, turns: 3, colorBy: 2 },
      shade: { light: 1.1, sheen: 1.3, gloss: 40, shadow: 0.7, rim: 0.8, opacity: 1, flow: 0 },
    });
    return scene('Nudo (3, 5)', 1.6, {
      base: '#02070c', drift: 0.06,
      points: [pt(-0.3, 0.25, 0.5, '#06202e'), pt(0.45, -0.3, 0.4, '#0a0f24'), off, off],
    }, [knot], { vignette: 0.3, tonemap: 0.9, tonemapMode: 1 }, 1, [
      makeLight({ name: 'Barrido', kind: 'sweep', x: 0, y: 0, radius: 0.06, rotation: 0.7, intensity: 1.5, color: '#ffffff', height: 0.5, orbit: 0.9, speed: 0.18, aspect: 0.5 }),
      makeLight({ name: 'Cian', x: 0.3, y: 0.3, radius: 0.5, intensity: 0.8, color: '#9be8ff', orbit: 0.12, speed: 0.25 }),
    ]);
  },

  espejo: () => {
    const trip = makeLayer('accum', 'emit', {
      name: 'Espejo fractal', palette: ['#3a1a6a', '#cc66cc', '#ffffff'], warp: { amount: 0, scale: 1, speed: 0 },
      shape: { repeat: 0, reading: 0, geoA: 0, geoB: 0, steps: 64, speed: 1, scale: 1, camX: -0.36, camY: -0.2, fisheye: 0, spin: 0, radius: 0.175, twist: 1, glitch: 1, planes: 1 },
      shade: { flow: 0, intensity: 1.15, base: 0.22, mirror: 0.9, spec: 1.2, opacity: 1 },
      color: { mode: 'cosine', freq: 1, spread: 0.3 },
    });
    return scene('Espejo fractal', 1.6, { base: '#000000', drift: 0, points: [off, off, off, off] }, [trip],
      { exposure: 1, tonemap: 0.3, contrast: 1, saturation: 1.05, vignette: 0, grain: 0.06, linear: 0 });
  },

  membranas: () => {
    const trip = makeLayer('accum', 'emit', {
      name: 'Celosía translúcida', palette: ['#0a0705', '#b9a48c', '#fff1dc'], warp: { amount: 0, scale: 1, speed: 0 },
      shape: { repeat: 0, reading: 1, geoA: 1, geoB: 0, steps: 64, speed: 1.5, scale: 1, camX: 0, camY: 0, fisheye: 1, spin: 0.375, thick: 0.0125, twist: 0, glitch: 0 },
      shade: { flow: 0, intensity: 1.4, base: 1, mirror: 0.25, spec: 1.1, opacity: 1 },
    });
    return scene('Celosía translúcida', 1.6, { base: '#000000', drift: 0, points: [off, off, off, off] }, [trip],
      { exposure: 1.05, tonemap: 0.4, contrast: 1.05, saturation: 1, vignette: 0.35, grain: 0.08, linear: 0 });
  },

  celosiagrad: () => {
    const trip = makeLayer('accum', 'emit', {
      name: 'Celosía graduada', palette: ['#06070c', '#9fb4c8', '#fff4e2'], warp: { amount: 0, scale: 1, speed: 0 },
      shape: { repeat: 0, reading: 1, geoA: 1, geoB: 0, steps: 64, speed: 1.3, scale: 1, camX: 0, camY: 0, fisheye: 1, spin: 0.3, thick: 0.0125, twist: 0.15, glitch: 0 },
      shade: { flow: 0, intensity: 1.45, base: 1, mirror: 0.25, spec: 1.1, grade: 0.75, gradeMode: 1, gradeAngle: 2.2, opacity: 1 },
    });
    return scene('Celosía graduada', 1.6, { base: '#000000', drift: 0, points: [off, off, off, off] }, [trip],
      { exposure: 1.05, tonemap: 0.4, contrast: 1.08, saturation: 1.1, vignette: 0.35, grain: 0.07, linear: 0 });
  },

  espejofuego: () => {
    const trip = makeLayer('accum', 'emit', {
      name: 'Espejo de fuego', palette: ['#120402', '#c2401a', '#ffe2a8'], warp: { amount: 0, scale: 1, speed: 0 },
      shape: { repeat: 0, reading: 0, geoA: 0, geoB: 0, steps: 64, speed: 0.8, scale: 1.1, camX: -0.3, camY: -0.15, spin: 0.2, twist: 1, glitch: 0.7, size: 0.24, radius: 0.15, planes: 0.8, thick: 0.013 },
      shade: { flow: 0.02, intensity: 1.2, base: 0.25, mirror: 0.9, spec: 1.2, grade: 0.65, gradeMode: 0, gradeAngle: 1.57, opacity: 1 },
      color: { mode: 'cosine', freq: 1, spread: 0.3 },
    });
    return scene('Espejo de fuego', 1.6, { base: '#000000', drift: 0, points: [off, off, off, off] }, [trip],
      { exposure: 1.05, tonemap: 0.4, contrast: 1.05, saturation: 1.05, vignette: 0.3, grain: 0.07, linear: 0 });
  },

  estrellas: () => {
    const trip = makeLayer('accum', 'emit', {
      name: 'Nido de estrellas', palette: ['#0a0f30', '#7d97ff', '#fff3dd'], warp: { amount: 0, scale: 1, speed: 0 },
      shape: { repeat: 0, reading: 2, geoA: 0, geoB: 0, steps: 60, speed: 1, scale: 1, camX: 0, camY: 0, spin: 0.1, iter: 13, fade: 0.73, tighten: 0, twist: 0, glitch: 0 },
      shade: { flow: 0, intensity: 1.1, base: 1, mirror: 0.1, spec: 0.6, opacity: 1 },
    });
    return scene('Nido de estrellas', 1.6, { base: '#000000', drift: 0, points: [off, off, off, off] }, [trip],
      { exposure: 1, tonemap: 0.3, contrast: 1.05, saturation: 1.05, vignette: 0.2, grain: 0.06, linear: 0 });
  },

  marabajo: () => {
    const sea = makeLayer('accum', 'emit', {
      name: 'Mar desde abajo', palette: ['#06345e', '#0f7898', '#f5fadc'], warp: { amount: 0, scale: 1, speed: 0 },
      shape: { repeat: 0, reading: 3, geoA: 9, geoB: 0, steps: 70, speed: 0.6, scale: 1, camX: 0, camY: 0.22, twist: 0, glitch: 0, bubbles: 1, shafts: 1 },
      shade: { flow: 0, intensity: 1.25, base: 1, mirror: 0, spec: 0.8, opacity: 1 },
    });
    return scene('Mar desde abajo', 1.6, { base: '#041a30', drift: 0, points: [off, off, off, off] }, [sea],
      { exposure: 1, tonemap: 0.3, contrast: 1.05, saturation: 1.05, vignette: 0.3, grain: 0.06, linear: 0 });
  },

  celosiaespejo: () => {
    const trip = makeLayer('accum', 'emit', {
      name: 'Accidente en celosía', palette: ['#0c2a4a', '#5fb0d8', '#ffffff'], warp: { amount: 0, scale: 1, speed: 0 },
      shape: { repeat: 0, reading: 0, geoA: 1, geoB: 0, steps: 64, speed: 0.8, scale: 0.4, camX: -0.3, camY: -0.15, twist: 0.8, glitch: 0.85, radius: 0.15 },
      shade: { flow: 0.02, intensity: 1.1, base: 0.25, mirror: 0.9, spec: 1.3, opacity: 1 },
      color: { mode: 'cosine', freq: 1, spread: 0.25 },
    });
    return scene('Accidente en celosía', 1.6, { base: '#000000', drift: 0, points: [off, off, off, off] }, [trip],
      { exposure: 1, tonemap: 0.3, contrast: 1, saturation: 1.05, vignette: 0.1, grain: 0.06, linear: 0 });
  },

  dadoespejo: () => {
    const trip = makeLayer('accum', 'emit', {
      name: 'Dado en espejo', palette: ['#4a1f0a', '#e0a050', '#fff6e8'], warp: { amount: 0, scale: 1, speed: 0 },
      shape: { repeat: 1, reading: 0, geoA: 6, geoB: 0, steps: 64, speed: 1, scale: 1, size: 0.3, spin: 0.25, twist: 2.4, glitch: 0.35, radius: 0.1 },
      shade: { flow: 0.03, intensity: 1.2, base: 0.3, mirror: 0.85, spec: 1.4, opacity: 1 },
      color: { mode: 'cosine', freq: 1.2, spread: 0.2 },
    });
    return scene('Dado en espejo', 1.6, { base: '#000000', drift: 0, points: [off, off, off, off] }, [trip],
      { exposure: 1, tonemap: 0.3, contrast: 1, saturation: 1.05, vignette: 0.1, grain: 0.06, linear: 0 });
  },

  transmuta: () => {
    const trip = makeLayer('accum', 'emit', {
      name: 'Tubos ↔ cajas', palette: ['#20103a', '#9a6cf0', '#ffffff'], warp: { amount: 0, scale: 1, speed: 0 },
      shape: { repeat: 0, reading: 0, geoA: 0, geoB: 4, morph: 0.5, union: 0.3, fold: 0, form: 0.55, steps: 64, speed: 0.8, scale: 1.1, camX: -0.3, camY: -0.15, twist: 1, glitch: 0.9, size: 0.26, radius: 0.16, shafts: 0.7 },
      shade: { flow: 0.02, intensity: 1.15, base: 0.3, mirror: 0.85, spec: 1.2, opacity: 1 },
      color: { mode: 'cosine', freq: 1, spread: 0.33 },
    });
    const sc = scene('Tubos ↔ cajas', 1.6, { base: '#000000', drift: 0, points: [off, off, off, off] }, [trip],
      { exposure: 1, tonemap: 0.3, contrast: 1, saturation: 1.05, vignette: 0.1, grain: 0.06, linear: 0 });
    sc.anims = { [`${trip.id}.shape.morph`]: { min: 0, max: 1, speed: 0.12, phase: 0, ease: 'apple', hold: 0.25 } };
    return sc;
  },

  membranasmar: () => {
    const trip = makeLayer('accum', 'emit', {
      name: 'Membranas del mar', palette: ['#02121e', '#2e8fb0', '#f2fbe0'], warp: { amount: 0, scale: 1, speed: 0 },
      shape: { repeat: 0, reading: 1, geoA: 0, geoB: 0, steps: 64, speed: 1, scale: 1.3, fisheye: 0.6, spin: 0.2, twist: 0.4, glitch: 0, wave: 0.9, radius: 0.15, thick: 0.014, bubbles: 0.7, shafts: 1.1 },
      shade: { flow: 0, intensity: 1.4, base: 1, mirror: 0.3, spec: 1.1, opacity: 1 },
    });
    return scene('Membranas del mar', 1.6, { base: '#000000', drift: 0, points: [off, off, off, off] }, [trip],
      { exposure: 1.05, tonemap: 0.4, contrast: 1.05, saturation: 1.05, vignette: 0.3, grain: 0.07, linear: 0 });
  },

  nidogiroide: () => {
    const trip = makeLayer('accum', 'emit', {
      name: 'Estrellas en giroide', palette: ['#0b0a2a', '#ff7ad1', '#fff3dd'], warp: { amount: 0, scale: 1, speed: 0 },
      shape: { repeat: 0, reading: 2, geoA: 2, geoB: 0, steps: 60, speed: 1, scale: 1.4, spin: 0.15, twist: 0.6, glitch: 0.3, radius: 0.12, iter: 13, fade: 0.74, tighten: 0.8 },
      shade: { flow: 0, intensity: 1.2, base: 1, mirror: 0.1, spec: 0.6, opacity: 1 },
    });
    return scene('Estrellas en giroide', 1.6, { base: '#000000', drift: 0, points: [off, off, off, off] }, [trip],
      { exposure: 1, tonemap: 0.3, contrast: 1.05, saturation: 1.05, vignette: 0.2, grain: 0.06, linear: 0 });
  },

  vuelo: () => {
    const trip = makeLayer('accum', 'emit', {
      name: 'Vuelo por el fractal', palette: ['#5e3618', '#97a0aa', '#f2c457'], warp: { amount: 0, scale: 1, speed: 0 },
      shape: { repeat: 0, path: 2, reading: 3, geoA: 10, geoB: 0, steps: 92, speed: 1, scale: 1, twist: 0, glitch: 0, light: 0, ao: 0.8, reflect: 0.45, edges: 0, fisheye: 0 },
      shade: { flow: 0, intensity: 1.25, base: 1, mirror: 0.25, spec: 1.2, opacity: 1 },
    });
    return scene('Vuelo por el fractal', 1.6, { base: '#000000', drift: 0, points: [off, off, off, off] }, [trip], { exposure: 1, tonemap: 0.3, contrast: 1.02, saturation: 1.05, vignette: 0.2, grain: 0.06, linear: 0 });
  },

  pasillo: () => {
    const trip = makeLayer('accum', 'emit', {
      name: 'Pasillo abstracto', palette: ['#140a05', '#b5784a', '#ffe2b4'], warp: { amount: 0, scale: 1, speed: 0 },
      shape: { repeat: 0, path: 1, reading: 3, geoA: 11, geoB: 0, steps: 100, speed: 1, scale: 1, twist: 0, glitch: 0, light: 0, ao: 0.7, edges: 0.9, reflect: 0 },
      shade: { flow: 0, intensity: 1.3, base: 1, mirror: 0.3, spec: 1.4, opacity: 1 },
    });
    return scene('Pasillo abstracto', 1.6, { base: '#000000', drift: 0, points: [off, off, off, off] }, [trip], { exposure: 1, tonemap: 0.3, contrast: 1.02, saturation: 1.05, vignette: 0.2, grain: 0.06, linear: 0 });
  },

  cubos: () => {
    const trip = makeLayer('accum', 'emit', {
      name: 'Campo de cubos translúcidos', palette: ['#000000', '#c8642a', '#ffe8a8'], warp: { amount: 0, scale: 1, speed: 0 },
      shape: { repeat: 0, path: 0, reading: 1, memMode: 1, geoA: 12, geoB: 0, steps: 56, speed: 3, scale: 1, size: 0.24, disorder: 0.5, thick: 0.035, blur: 0.6, fisheye: 1, spin: 0.375, twist: 0, glitch: 0 },
      shade: { flow: 0, intensity: 1.5, base: 1, mirror: 0.15, spec: 0.5, opacity: 1 },
    });
    return scene('Campo de cubos translúcidos', 1.6, { base: '#000000', drift: 0, points: [off, off, off, off] }, [trip], { exposure: 1, tonemap: 0.3, contrast: 1.02, saturation: 1.05, vignette: 0.2, grain: 0.06, linear: 0 });
  },

  bloques: () => {
    const trip = makeLayer('accum', 'emit', {
      name: 'Bloques subdivididos', palette: ['#1a0e06', '#d9733a', '#ffd9b0'], warp: { amount: 0, scale: 1, speed: 0 },
      shape: { repeat: 0, path: 3, reading: 3, geoA: 13, geoB: 0, steps: 96, speed: 1, scale: 1, disorder: 0.5, twist: 0, glitch: 0, light: 1, ao: 0.8, shadow: 0.8, sss: 0.8, reflect: 0.3, fisheye: 0.35 },
      shade: { flow: 0, intensity: 1.15, base: 1, mirror: 0.2, spec: 1.1, opacity: 1 },
    });
    return scene('Bloques subdivididos', 1.6, { base: '#000000', drift: 0, points: [off, off, off, off] }, [trip], { exposure: 1, tonemap: 0.3, contrast: 1.02, saturation: 1.05, vignette: 0.2, grain: 0.06, linear: 0 });
  },

  pasilloespejo: () => {
    const trip = makeLayer('accum', 'emit', {
      name: 'Pasillo en espejo', palette: ['#1a0d3a', '#b46cd8', '#ffffff'], warp: { amount: 0, scale: 1, speed: 0 },
      shape: { repeat: 0, path: 1, reading: 0, geoA: 11, geoB: 0, steps: 64, speed: 0.6, scale: 0.8, twist: 0.25, glitch: 0.35, facet: 0.4, mirrorGain: 4.5 },
      shade: { flow: 0.02, intensity: 1.15, base: 0.3, mirror: 0.9, spec: 1.2, opacity: 1 },
      color: { mode: 'cosine', freq: 1, spread: 0.3 },
    });
    return scene('Pasillo en espejo', 1.6, { base: '#000000', drift: 0, points: [off, off, off, off] }, [trip], { exposure: 1, tonemap: 0.3, contrast: 1.02, saturation: 1.05, vignette: 0.2, grain: 0.06, linear: 0 });
  },

  anillos: () => {
    const w = makeLayer('weave', 'emit', {
      name: 'Anillos espectrales', palette: ['#08108a', '#3f8cff', '#ffffff'], warp: { amount: 0, scale: 1, speed: 0 },
      shape: { motif: 0, scale: 8, iterate: 3, drift: 0.25, scroll: 0.5, flow: 0, coverage: 0, relief: 0, ink: 0, anim: 1 },
      shade: { flow: 0, intensity: 1.6, base: 1, mirror: 0, spec: 0, opacity: 1 },
    });
    return scene('Anillos espectrales', 1.6, { base: '#000000', drift: 0, points: [off, off, off, off] }, [w], { exposure: 1, tonemap: 0.3, contrast: 1.02, saturation: 1.05, vignette: 0.2, grain: 0.06, linear: 0 });
  },

  perspex: () => {
    const w = makeLayer('weave', 'silk', {
      name: 'Telaraña de perspex', palette: ['#0a0302', '#d0461a', '#ffd27a'], warp: { amount: 0, scale: 1, speed: 0 },
      shape: { motif: 1, scale: 4, web: 0.07, iterate: 1, scroll: 0, coverage: 0, relief: 2.5, ink: 0.7, anim: 1 },
      shade: { light: 1.3, sheen: 1, gloss: 32, shadow: 0.6, rim: 0.5, opacity: 1, flow: 0 },
    });
    const sc = scene('Telaraña de perspex', 1.6, { base: '#000000', drift: 0, points: [off, off, off, off] }, [w], { exposure: 1, tonemap: 0.3, contrast: 1.02, saturation: 1.05, vignette: 0.2, grain: 0.06, linear: 0 });
    sc.anims = { [`${w.id}.transform.rotation`]: { min: 0, max: 6.283, speed: 0.02, phase: 0, ease: 'linear', hold: 0, loop: true } };
    return sc;
  },

  flujo: () => {
    const w = makeLayer('weave', 'glow', {
      name: 'Hebras de flujo', palette: ['#3a1a7a', '#ff7a59', '#ffe9a8'], warp: { amount: 0, scale: 1, speed: 0 },
      shape: { motif: 2, scale: 30, width: 0.04, strands: 5, iterate: 1, scroll: 0.05, coverage: 1, relief: 0, ink: 0, anim: 1 },
      shade: { intensity: 1.2, core: 1.1, fill: 0.7, halo: 0.15, edge: 0, flow: 0, falloff: 0 },
      color: { mode: 'cosine', freq: 3, spread: 0.4 },
    });
    return scene('Hebras de flujo', 1.6, { base: '#05030a', drift: 0, points: [off, off, off, off] }, [w], { exposure: 1, tonemap: 0.3, contrast: 1.02, saturation: 1.05, vignette: 0.2, grain: 0.06, linear: 0 });
  },

  subdivision: () => {
    const w = makeLayer('weave', 'holo', {
      name: 'Subdivisión aleatoria', palette: ['#2a1a3a', '#9a8ce0', '#fff4ea'], warp: { amount: 0, scale: 1, speed: 0 },
      shape: { motif: 3, scale: 3, margin: 0.35, iterate: 1, scroll: 0.1, coverage: 0, relief: 2, ink: 0.4, anim: 0.5 },
      shade: { flow: 0.03, base: 0.3, film: 0.75, thickness: 1.4, bands: 0.35, bandFreq: 9, bandAngle: 0.8, sparkle: 0.4, sparkleSize: 0.005, gloss: 1, opacity: 1 },
    });
    return scene('Subdivisión aleatoria', 1.6, { base: '#07060c', drift: 0, points: [off, off, off, off] }, [w], { exposure: 1, tonemap: 0.3, contrast: 1.02, saturation: 1.05, vignette: 0.2, grain: 0.06, linear: 0 }, 1, [
      makeLight({ name: 'Barrido', kind: 'sweep', x: 0, y: 0, radius: 0.08, rotation: 0.7, intensity: 1.3, color: '#ffffff', height: 0.5, orbit: 0.9, speed: 0.2, aspect: 0.5 }),
    ]);
  },

  telarana: () => {
    const w = makeLayer('weave', 'emit', {
      name: 'Telaraña iterada', palette: ['#06121e', '#2fa3c4', '#f4fbff'], warp: { amount: 0, scale: 1, speed: 0 },
      shape: { motif: 1, scale: 5, web: 0.08, iterate: 3, drift: 0.18, scroll: 0.2, flow: 0.3, coverage: 0, relief: 1.5, ink: 0.5, anim: 0.7 },
      shade: { flow: 0, intensity: 1.2, base: 1, mirror: 0.4, spec: 1, opacity: 1 },
    });
    return scene('Telaraña iterada', 1.6, { base: '#000000', drift: 0, points: [off, off, off, off] }, [w], { exposure: 1, tonemap: 0.3, contrast: 1.02, saturation: 1.05, vignette: 0.2, grain: 0.06, linear: 0 });
  },

  dado: () => {
    const die = makeLayer('volume', 'holo', {
      name: 'Dado holográfico', palette: ['#1d1a3a', '#8c8fd8', '#f4f2ff'], warp: { amount: 0, scale: 1, speed: 0 },
      shape: { kind: 1, size: 0.2, round: 0.22, thick: 0.1, cells: 3, yaw: 0.7, pitch: 0.55, spin: 0.35, tumble: 0.25, fov: 2.2, speed: 0, glow: 0, steps: 64 },
      shade: { flow: 0.05, base: 0.25, film: 0.85, thickness: 1.5, bands: 0.45, bandFreq: 10, bandAngle: 0.8, sparkle: 0.55, sparkleSize: 0.005, gloss: 1.1, opacity: 1 },
    });
    return scene('Dado holográfico', 1.6, {
      base: '#07070f', drift: 0.05,
      points: [pt(-0.35, 0.25, 0.45, '#1c1640'), pt(0.4, -0.3, 0.4, '#0d2232'), off, off],
    }, [die], { vignette: 0.28, tonemap: 0.9, tonemapMode: 1 }, 1, [
      makeLight({ name: 'Barrido', kind: 'sweep', x: 0, y: 0, radius: 0.08, rotation: 0.6, intensity: 1.4, color: '#ffffff', height: 0.5, orbit: 0.9, speed: 0.2, aspect: 0.5 }),
    ]);
  },

  celosia: () => {
    const lat = makeLayer('volume', 'glass', {
      name: 'Celosía de vidrio', palette: ['#03060c', '#1f3d58', '#cfe8ff'], warp: { amount: 0, scale: 1, speed: 0 },
      shape: { kind: 4, size: 0.22, round: 0.3, thick: 0.22, cells: 3, yaw: 0.6, pitch: 0.5, spin: 0.2, tumble: 0.15, fov: 2.2, speed: 0, glow: 0, steps: 80 },
      shade: { flow: 0, transparency: 0.3, refraction: 0.3, fresnel: 1, highlight: 1.5, iridescence: 0.15, tint: 0.1, dispersion: 0.9 },
    });
    return scene('Celosía de vidrio', 1.6, {
      base: '#0a0c14', drift: 0.12,
      points: [pt(-0.45, 0.3, 0.45, '#ff6a3d'), pt(0.5, -0.25, 0.45, '#3d7bff'), pt(0.1, 0.45, 0.3, '#ffd34d'), pt(-0.2, -0.45, 0.35, '#b44dff')],
    }, [lat], { vignette: 0.22, tonemap: 0.85 });
  },

  tunel: () => {
    const tun = makeLayer('volume', 'glow', {
      name: 'Túnel de cajas', palette: ['#2a0006', '#ff2436', '#ffd7cc'], warp: { amount: 0, scale: 1, speed: 0 },
      shape: { kind: 6, size: 0.2, round: 0.35, thick: 0.05, cells: 3, yaw: 0, pitch: 0, spin: 0.08, tumble: 0, fov: 1.6, speed: 0.5, glow: 0.18, steps: 72 },
      shade: { intensity: 1.3, core: 0.5, fill: 0.9, halo: 0.2, edge: 0.2, flow: 0, falloff: 0 },
    });
    return scene('Túnel de cajas', 1.6, {
      base: '#040103', drift: 0.03,
      points: [pt(0, 0, 0.3, '#200208'), off, off, off],
    }, [tun], { vignette: 0.35, tonemap: 1, tonemapMode: 2, exposure: 1.1 });
  },

  giroide: () => {
    const gy = makeLayer('volume', 'silk', {
      name: 'Giroide', palette: ['#2b0f2a', '#d4568f', '#ffe1ee'], warp: { amount: 0, scale: 1, speed: 0 },
      shape: { kind: 5, size: 0.24, round: 0.2, thick: 0.12, cells: 2, yaw: 0.3, pitch: 0.4, spin: 0.2, tumble: 0.2, fov: 2.2, speed: 0, glow: 0, steps: 80 },
      shade: { light: 2.2, sheen: 1.1, gloss: 30, shadow: 0.8, rim: 0.9, opacity: 1, flow: 0.05 },
    });
    return scene('Giroide', 1.6, {
      base: '#0c050c', drift: 0.05,
      points: [pt(0.3, 0.3, 0.45, '#2a0c24'), pt(-0.4, -0.3, 0.4, '#140a24'), off, off],
    }, [gy], { vignette: 0.3, tonemap: 0.85, tonemapMode: 1 }, 1, [
      makeLight({ name: 'Rosa', x: 0.3, y: 0.3, radius: 0.5, intensity: 0.9, color: '#ffb3d1', orbit: 0.15, speed: 0.25 }),
    ]);
  },

  laminas: () => {
    const hole = makeLayer('circle', 'solid', { name: 'Hueco', visible: false, shape: { radius: 0.075 }, warp: { amount: 0, scale: 1, speed: 0 } });
    const flower = makeLayer('superformula', 'lit', {
      name: 'Flor en láminas', palette: ['#14062e', '#7a5cff', '#e9e2ff'], warp: { amount: 0, scale: 1, speed: 0 },
      shape: { size: 0.27, m: 6, n1: 0.9, n2: 3, n3: 3 },
      shade: { surface: 1.1, ambient: 0.16, lightTint: 0.5, bevel: 0.025, depth: 1.4, volume: 0.25, specular: 0.9, gloss: 40,
        edge: 1, edgeWidth: 0.006, rimVar: 0.4, rimHot: 0.5, glowSamples: 40, glowInner: 0.9, inner: 0.07, glowOuter: 0.9, outer: 0.08, shadow: 0 },
      fusion: { with: hole.id, op: 'subtract', smooth: 0.02 },
      stack: { count: 6, dx: 0.016, dy: -0.012, scale: 1.07, rotate: 0.07, fade: 0.62, hue: 0.32, irid: 0.55, iridScale: 6, iridSpeed: 0.25 },
    });
    const sc = scene('Láminas iridiscentes', 1.6, {
      base: '#05030d', drift: 0.07,
      points: [pt(0.35, 0.25, 0.5, '#1c0f45'), pt(-0.45, -0.3, 0.45, '#0a1433'), off, off],
    }, [hole, flower], { vignette: 0.28, tonemap: 0.85 }, 1, [
      makeLight({ name: 'Principal', x: 0.3, y: 0.3, radius: 0.5, intensity: 1.3, color: '#e6e0ff', orbit: 0.12, speed: 0.3 }),
      makeLight({ name: 'Rosa', x: -0.35, y: -0.25, radius: 0.4, intensity: 0.8, color: '#ff5fb0', orbit: 0.1, speed: -0.35, phase: 2 }),
      makeLight({ name: 'Barrido', kind: 'sweep', x: 0, y: 0, radius: 0.04, rotation: -0.5, intensity: 1.4, color: '#ffffff', height: 0.5, orbit: 0.85, speed: 0.18, aspect: 0.55 }),
    ]);
    sc.anims = {
      [`${flower.id}.stack.rotate`]: { min: -0.12, max: 0.12, speed: 0.1, phase: 0.5, ease: 'apple', hold: 0.15 },
      [`${flower.id}.shape.n1`]: { min: 0.5, max: 2.2, speed: 0.14, phase: 0, ease: 'spring', hold: 0.25 },
    };
    return sc;
  },

  mosaico: () => {
    const cell = makeLayer('superformula', 'lit', {
      name: 'Teselas', palette: ['#03181c', '#1fb5a8', '#d8fff6'], warp: { amount: 0, scale: 1, speed: 0 },
      shape: { size: 0.062, m: 6, n1: 1.6, n2: 2.2, n3: 2.2 },
      shade: { surface: 1.2, ambient: 0.15, lightTint: 0.6, bevel: 0.012, depth: 1.6, volume: 0.5, specular: 1, gloss: 48,
        edge: 1, edgeWidth: 0.004, rimVar: 0.3, rimHot: 0.5, glowSamples: 24, glowInner: 0.8, inner: 0.03, glowOuter: 0.7, outer: 0.035, shadow: 0.35, shadowDist: 0.012 },
      repeat: { mode: 'hex', spacing: 0.15, limit: 0 },
    });
    const sc = scene('Mosaico hexagonal', 1.6, {
      base: '#010a0c', drift: 0.06,
      points: [pt(0.3, 0.2, 0.6, '#04262a'), pt(-0.5, -0.3, 0.5, '#06121f'), off, off],
    }, [cell], { vignette: 0.35, tonemap: 0.85 }, 1, [
      makeLight({ name: 'Turquesa', x: 0.25, y: 0.2, radius: 0.35, intensity: 1.4, color: '#8ffff0', orbit: 0.3, speed: 0.25 }),
      makeLight({ name: 'Ámbar', x: -0.3, y: -0.2, radius: 0.3, intensity: 1, color: '#ffb46b', orbit: 0.25, speed: -0.2, phase: 3 }),
    ]);
    sc.field = { warp: 0.03, detail: 0.2, speed: 0.6 };
    sc.anims = { [`${cell.id}.shape.n1`]: { min: 0.8, max: 2.4, speed: 0.12, phase: 0.3, ease: 'apple', hold: 0.25 } };
    return sc;
  },

  /** Port of the reference "Spatial Gradient V2" sphere: px → scene units (÷411), same foci, warp and glows */
  esfera: () => {
    const PX = 1 / 411, K = 1.2383 * PX; // their exp(-1.5q²) ↔ our exp(-2.3e)
    const focus = (name: string, x: number, y: number, sx: number, sy: number, rot: number, int: number, color: string, role: 'edge' | 'surface' | 'both', orbit = 0, speed = 0) =>
      makeLight({ name, x: +(x * PX).toFixed(4), y: +(y * PX).toFixed(4), radius: +(sx * K).toFixed(4), aspect: +(sy / sx).toFixed(3), rotation: -rot, intensity: int, color, height: 0.3, orbit, speed, phase: 0, role });
    const sphere = makeLayer('circle', 'lit', {
      name: 'Esfera', palette: ['#04132f', '#179efa', '#8ce6ff'], warp: { amount: 0, scale: 1, speed: 0 },
      shape: { radius: +(145 * PX).toFixed(4) },
      shade: { flow: 0, opacity: 1, surface: 0.35, ambient: 0.08, lightTint: 1.5, bevel: 0, depth: 0, volume: 0, texture: 0, texScale: 18, specular: 0, gloss: 30,
        edge: 0.75, edgeWidth: +(1.7 * PX).toFixed(4), rimVar: 0.7, rimHot: 0.3, bands: 0,
        glowSamples: 48, glowInner: 2.2, inner: +(52 * PX).toFixed(4), glowOuter: 4.4, outer: +(74 * PX).toFixed(4), emission: 0.85, bounce: 0.5, shadow: 0, shadowDist: 0.03 },
    });
    const sc = scene('Esfera Apple', 734 / 411, {
      base: '#010205', drift: 0,
      points: [pt(0, 0, 0, '#000000'), pt(0, 0, 0, '#000000'), pt(0, 0, 0, '#000000'), pt(0, 0, 0, '#000000')],
    }, [sphere], { tonemap: 0.9, vignette: 0, grain: 0.1, contrast: 1, saturation: 1.05, linear: 0, exposure: 1.2 }, 1, [
      focus('Foco A', 96, 91, 86, 43, -0.55, 1.75, '#0a61f2', 'edge', 11 * PX, 0.45 * 0.18),
      focus('Foco B', -112, -45, 52, 81, 0.85, 0.55, '#0a61f2', 'edge', 8 * PX, 0.24 * 0.18),
      focus('Foco C', 20, -108, 110, 32, 0.2, 0.25, '#0a61f2', 'edge'),
      focus('Interior 1', 68, 58, 100, 75, -0.45, 1, '#032e8a', 'surface'),
      focus('Interior 2', -70, -30, 115, 55, 0.7, 1, '#021440', 'surface'),
      focus('Interior 3', 25, -92, 58, 90, -0.25, 1, '#033357', 'surface'),
    ]);
    sc.field = { warp: +(15 * PX).toFixed(4), detail: 0.25, speed: 0.18 };
    return sc;
  },

  liquido: () => {
    const lit = (o: Record<string, number>) => ({ surface: 1.25, ambient: 0.2, bevel: 0.02, depth: 1.2, volume: 0.6, texture: 0, texScale: 18, specular: 1.2, gloss: 64,
      edge: 1, edgeWidth: 0.008, bands: 0, emission: 0.85, inner: 0.08, outer: 0.06, bounce: 0.5, shadow: 0.3, shadowDist: 0.03, flow: 0, opacity: 1, ...o });
    const drops = makeLayer('orb', 'lit', {
      name: 'Gotas', palette: ['#0a0c2a', '#5a6bff', '#eef1ff'],
      shape: { count: 4, radius: 0.13, spacing: 0.2, falloff: 0.9, float: 0.04, speed: 0.6 },
      shade: lit({ volume: 0, bevel: 0 }), fusion: { copies: true, smooth: 0.11 },
      transform: { x: -0.32, y: 0, rotation: 0.15, scale: 1, blur: 0 }, warp: { amount: 0, scale: 1, speed: 0 },
    });
    const morph = makeLayer('polygon', 'lit', {
      name: 'Triángulo → círculo', palette: ['#2a0a24', '#ff4f9a', '#ffe0ee'],
      shape: { sides: 3, radius: 0.2, roundness: 0.03 },
      shade: lit({ bevel: 0.035, depth: 1.8, volume: 0.3, texture: 0.15, texScale: 30 }),
      morph: { to: 'circle', params: { radius: 0.17 }, amount: 0 },
      transform: { x: 0.45, y: 0.02, rotation: 0, scale: 1, blur: 0 }, warp: { amount: 0, scale: 1, speed: 0 },
    });
    const sc = scene('Fusión líquida', 1.6, {
      base: '#04040d', drift: 0.08,
      points: [pt(-0.3, 0.3, 0.5, '#121a4a'), pt(0.45, -0.25, 0.45, '#2a0b2a'), off, off],
    }, [drops, morph], { tonemap: 0.85, vignette: 0.28, grain: 0.18 }, 1, [
      makeLight({ name: 'Principal', x: -0.35, y: 0.38, radius: 0.55, intensity: 1.3, color: '#dfe8ff', height: 0.35, orbit: 0.12, speed: 0.3 }),
      makeLight({ name: 'Magenta', x: 0.5, y: -0.32, radius: 0.4, intensity: 0.9, color: '#ff4fa8', height: 0.25, orbit: 0.12, speed: -0.35, phase: 2 }),
      makeLight({ name: 'Barrido', kind: 'sweep', x: 0, y: 0, radius: 0.045, rotation: -0.55, intensity: 1.7, color: '#ffffff', height: 0.5, orbit: 0.95, speed: 0.2, aspect: 0.5, phase: 0 }),
    ]);
    sc.anims = {
      [`${drops.id}.shape.spacing`]: { min: 0.1, max: 0.3, speed: 0.22, phase: 0, ease: 'spring', hold: 0.25 },
      [`${morph.id}.morph.amount`]: { min: 0, max: 1, speed: 0.2, phase: 0, ease: 'apple', hold: 0.35 },
      [`${morph.id}.transform.rotation`]: { min: -0.4, max: 0.4, speed: 0.1, phase: 0.5, ease: 'smooth', hold: 0 },
    };
    return sc;
  },

  flor: () => {
    const g = makeGroup({ name: 'Pétalos', count: 8, mode: 'radial', spin: 0.12 });
    const maskSrc = makeLayer('circle', 'solid', { name: 'Máscara (círculo)', visible: false, shape: { radius: 0.44 }, warp: { amount: 0, scale: 1, speed: 0 } });
    const ribbon = makeLayer('ribbon', 'glow', {
      name: 'Cinta enmascarada', palette: ['#3d1bff', '#b04bff', '#ffd1f4'],
      shape: { count: 3, width: 0.05, frequency: 2.2, amplitude: 0.16, spread: 0.09, twist: 0.7, speed: 0.3, seed: 8 },
      shade: { intensity: 1.1, core: 0.9, fill: 0.35, halo: 0.5, edge: 0.9, flow: 0.1 },
      deform: { twist: 1.6, twistRadius: 0.5 }, mask: { source: maskSrc.id, feather: 0.01 },
      warp: { amount: 0.02, scale: 1.5, speed: 0.1 }, opacity: 0.9,
    });
    const petal = makeLayer('box', 'lit', {
      name: 'Pétalo', palette: ['#1a0b2e', '#ff5aa8', '#ffe1f0'], group: g.id,
      shape: { width: 0.2, height: 0.075, corner: 0.037 },
      shade: { surface: 1.2, ambient: 0.2, bevel: 0.03, depth: 1.6, volume: 0.3, texture: 0, specular: 1, gloss: 36,
        edge: 1.1, edgeWidth: 0.006, bands: 0, emission: 0.8, inner: 0.05, outer: 0.05, bounce: 0.4, shadow: 0.35, shadowDist: 0.025, flow: 0, opacity: 1 },
      transform: { x: 0.25, y: 0, rotation: 0, scale: 1, blur: 0 }, warp: { amount: 0, scale: 1, speed: 0 },
    });
    const core = makeLayer('circle', 'lit', {
      name: 'Centro', palette: ['#20103a', '#ffb347', '#fff4d6'],
      shape: { radius: 0.085 },
      shade: { surface: 1.3, ambient: 0.25, bevel: 0.02, depth: 1.5, volume: 0.9, texture: 0.4, texScale: 50, specular: 1.2, gloss: 48,
        edge: 1, edgeWidth: 0.006, bands: 0, emission: 0.9, inner: 0.04, outer: 0.06, bounce: 0.6, shadow: 0.4, shadowDist: 0.02, flow: 0, opacity: 1 },
      warp: { amount: 0, scale: 1, speed: 0 },
    });
    const sc = scene('Flor de luz', 1, {
      base: '#07040f', drift: 0.08,
      points: [pt(0.3, 0.35, 0.5, '#2a0f45'), pt(-0.4, -0.35, 0.45, '#0c0f2e'), off, off],
    }, [maskSrc, ribbon, petal, core], { tonemap: 0.85, vignette: 0.3, grain: 0.18 }, 1, [
      makeLight({ name: 'Rosa', x: 0.3, y: 0.3, radius: 0.5, intensity: 1.3, color: '#ffc2e6', height: 0.3, orbit: 0.2, speed: 0.4 }),
      makeLight({ name: 'Azul', x: -0.3, y: -0.25, radius: 0.45, intensity: 1, color: '#7fa8ff', height: 0.25, orbit: 0.15, speed: -0.3, phase: 3 }),
    ]);
    sc.groups = [g];
    sc.anims = {
      [`${ribbon.id}.deform.twist`]: { min: -2.2, max: 2.2, speed: 0.12, phase: 0.85, ease: 'apple', hold: 0.15 },
      [`${petal.id}.shape.width`]: { min: 0.14, max: 0.26, speed: 0.25, phase: 0, ease: 'spring', hold: 0.2 },
    };
    return sc;
  },

  materiallab: () => scene('Esfera de luz', 1, {
    base: '#020309', drift: 0.08,
    points: [pt(0.3, 0.35, 0.45, '#081430'), pt(-0.4, -0.35, 0.4, '#060a1a'), off, off],
  }, [
    makeLayer('circle', 'lit', {
      name: 'Esfera', palette: ['#060a1e', '#2a62ff', '#d4f3ff'],
      shape: { radius: 0.3 },
      shade: { surface: 1.5, ambient: 0.16, bevel: 0.0, depth: 0, volume: 0.85, texture: 0, specular: 0.7, gloss: 24,
        edge: 1.2, edgeWidth: 0.011, bands: 0, emission: 0.85, inner: 0.2, outer: 0.07, bounce: 0.45, shadow: 0, shadowDist: 0.05, flow: 0, opacity: 1 },
      warp: { amount: 0, scale: 1, speed: 0 },
    }),
  ], { tonemap: 0.9, vignette: 0.25, grain: 0.18 }, 1, [
    makeLight({ name: 'Luz principal', x: 0.22, y: 0.24, radius: 0.42, intensity: 1.4, color: '#cfeeff', height: 0.3, orbit: 0.12, speed: 0.3 }),
    makeLight({ name: 'Franja verde', kind: 'linear', x: 0.05, y: -0.05, radius: 0.06, rotation: 0.85, intensity: 0.9, color: '#2cff6e', height: 0.25, orbit: 0.08, speed: 0.22, phase: 2 }),
    makeLight({ name: 'Rosa', x: -0.28, y: 0.12, radius: 0.22, aspect: 0.7, intensity: 0.8, color: '#ff3fa8', height: 0.3, orbit: 0.1, speed: 0.4, phase: 4 }),
  ]),

  bisel: () => scene('Emblema biselado', 1.35, {
    base: '#0b0a10', drift: 0.06,
    points: [pt(0.35, 0.3, 0.5, '#241a30'), pt(-0.5, -0.3, 0.5, '#111424'), off, off],
  }, [
    makeLayer('box', 'lit', {
      name: 'Placa', palette: ['#14121c', '#3b3550', '#9e95c7'],
      shape: { width: 1.05, height: 0.66, corner: 0.09 },
      shade: { surface: 0.6, ambient: 0.22, bevel: 0.035, depth: 1.4, volume: 0, texture: 0.25, texScale: 40, specular: 0.5, gloss: 30,
        edge: 0.7, edgeWidth: 0.008, bands: 0, emission: 0.5, inner: 0.06, outer: 0.05, bounce: 0.4, shadow: 0.5, shadowDist: 0.04, flow: 0, opacity: 1 },
      warp: { amount: 0, scale: 1, speed: 0 },
    }),
    makeLayer('polygon', 'lit', {
      name: 'Hexágono', palette: ['#3a1a08', '#d9822b', '#ffe2a8'],
      shape: { sides: 6, radius: 0.22, roundness: 0.025 },
      shade: { surface: 1, ambient: 0.25, bevel: 0.06, depth: 2.2, volume: 0.15, texture: 0.35, texScale: 22, specular: 1.3, gloss: 40,
        edge: 1.3, edgeWidth: 0.007, bands: 0, emission: 0.9, inner: 0.05, outer: 0.06, bounce: 0.6, shadow: 0.6, shadowDist: 0.05, flow: 0, opacity: 1 },
      transform: { x: 0, y: 0, rotation: 0.26, scale: 1, blur: 0 },
      warp: { amount: 0, scale: 1, speed: 0 },
    }),
  ], { tonemap: 0.85, vignette: 0.3, grain: 0.2, contrast: 1.06 }, 1, [
    makeLight({ name: 'Cálida', x: -0.35, y: 0.32, radius: 0.5, intensity: 1.3, color: '#ffd29a', height: 0.28, orbit: 0.22, speed: 0.35 }),
    makeLight({ name: 'Fría', x: 0.42, y: -0.25, radius: 0.4, intensity: 0.9, color: '#7fb4ff', height: 0.22, orbit: 0.18, speed: -0.28, phase: 3 }),
  ]),

  silvana: () => scene('Silvana', 1.9, {
    base: '#010512', drift: 0.12,
    points: [pt(0.6, 0.3, 0.6, '#0838c8'), pt(-0.7, -0.3, 0.5, '#041046'), pt(0.3, -0.45, 0.4, '#0a52ff'), pt(0.95, 0.1, 0.35, '#1a6dff')],
  }, [
    makeLayer('ribbon', 'glow', {
      name: 'Velo de luz', palette: ['#0624d8', '#1d6bff', '#5cc8ff'],
      shape: { count: 2, width: 0.16, frequency: 1.1, amplitude: 0.22, spread: 0.18, twist: 0.7, speed: 0.18, seed: 4 },
      shade: { intensity: 0.75, core: 0.3, fill: 0.3, halo: 0.55, edge: 1.0, flow: 0.05 },
      transform: { x: 0.1, y: 0.02, rotation: 0.38, scale: 1, blur: 0.004 }, opacity: 0.9,
    }),
    makeLayer('ribbon', 'glow', {
      name: 'Hilos brillantes', palette: ['#1f5bff', '#4ab4ff', '#c9efff'],
      shape: { count: 4, width: 0.006, frequency: 1.25, amplitude: 0.2, spread: 0.035, twist: 0.4, speed: 0.22, seed: 9 },
      shade: { intensity: 1.1, core: 1.1, fill: 0.2, halo: 0.4, edge: 0.4, flow: 0.08 },
      transform: { x: 0.12, y: -0.02, rotation: 0.42, scale: 1, blur: 0 },
    }),
  ], { vignette: 0.25 }),

  hyprant: () => scene('Hyprant OS', 1.9, {
    base: '#eef2fc', drift: 0.1,
    points: [pt(0.6, 0.3, 0.6, '#d8e2ff'), pt(-0.5, -0.4, 0.5, '#f7f3ff'), pt(0.8, -0.35, 0.35, '#cbd8ff'), off],
  }, [
    makeLayer('ribbon', 'silk', {
      name: 'Seda translúcida', palette: ['#4d6bff', '#9566ff', '#55c6ff'],
      shape: { count: 3, width: 0.13, frequency: 1.3, amplitude: 0.2, spread: 0.11, twist: 0.85, speed: 0.15, seed: 12 },
      shade: { light: 1.2, sheen: 1.3, gloss: 22, shadow: 0.5, rim: 0.9, opacity: 0.75, flow: 0.06 },
      transform: { x: 0.35, y: 0.05, rotation: 0.3, scale: 1, blur: 0.003 },
    }),
    makeLayer('ribbon', 'solid', {
      name: 'Líneas finas', palette: ['#4f6dff', '#8c6bff', '#38b6ff'],
      shape: { count: 5, width: 0.0035, frequency: 1.35, amplitude: 0.2, spread: 0.028, twist: 0.2, speed: 0.17, seed: 12 },
      shade: { shading: 0, sheen: 0, opacity: 0.55, flow: 0.05 },
      transform: { x: 0.35, y: 0.02, rotation: 0.3, scale: 1, blur: 0 },
    }),
  ], { tonemap: 0.3, vignette: 0, grain: 0.15, contrast: 1 }),

  paix: () => scene('Paix Studio', 1.9, {
    base: '#2a0748', drift: 0.15,
    points: [pt(0.35, 0.25, 0.55, '#c41f8f'), pt(0.85, 0.35, 0.4, '#ff7a3d'), pt(-0.7, -0.2, 0.6, '#4b14a8'), pt(0.1, -0.5, 0.4, '#e0368f')],
  }, [
    makeLayer('ribbon', 'silk', {
      name: 'Pliegue grande', palette: ['#5a0a5e', '#e01f7c', '#ff6f6a'],
      shape: { count: 1, width: 0.3, frequency: 0.9, amplitude: 0.28, spread: 0, twist: 0.9, speed: 0.12, seed: 21 },
      shade: { light: 0.7, sheen: 0.9, gloss: 16, shadow: 0.9, rim: 0.35, opacity: 0.95, flow: 0.04 },
      transform: { x: 0.35, y: 0.05, rotation: 0.35, scale: 1, blur: 0.004 },
    }),
    makeLayer('ribbon', 'silk', {
      name: 'Pliegue claro', palette: ['#b0157a', '#ff4f9a', '#ff9a5c'],
      shape: { count: 1, width: 0.16, frequency: 1.1, amplitude: 0.22, spread: 0, twist: 0.85, speed: 0.15, seed: 34 },
      shade: { light: 1.0, sheen: 1.1, gloss: 22, shadow: 0.85, rim: 0.4, opacity: 0.85, flow: 0.06 },
      transform: { x: 0.45, y: -0.12, rotation: 0.55, scale: 1, blur: 0.002 },
    }),
  ], { tonemap: 0.6, saturation: 1.12 }),

  pairtial: () => scene('Pairtial', 1.35, {
    base: '#030206', drift: 0.08,
    points: [pt(0.2, 0.0, 0.45, '#3a1203'), pt(-0.4, 0.3, 0.5, '#0d0814'), pt(0.5, -0.3, 0.3, '#2a0c02'), off],
  }, [
    makeLayer('arc', 'glow', {
      name: 'Arcos de luz', palette: ['#ff3d00', '#ff7a1a', '#ffc27a'],
      shape: { count: 3, radius: 0.62, thickness: 0.01, spacing: 0.08, length: 0.62, speed: 0.06, seed: 11 },
      shade: { intensity: 1.4, core: 1.2, fill: 0.25, halo: 0.8, edge: 0.3, flow: 0.04 },
      transform: { x: -0.25, y: -0.38, rotation: 0.2, scale: 1, blur: 0.002 },
    }),
    makeLayer('arc', 'glow', {
      name: 'Arco cruzado', palette: ['#ff4a00', '#ff9a3c', '#ffe3b8'],
      shape: { count: 2, radius: 0.5, thickness: 0.008, spacing: 0.06, length: 0.5, speed: -0.05, seed: 27 },
      shade: { intensity: 1.2, core: 1.1, fill: 0.2, halo: 0.7, edge: 0.2, flow: 0.03 },
      transform: { x: 0.45, y: 0.35, rotation: 3.6, scale: 1, blur: 0.002 },
    }),
    makeLayer('blob', 'solid', {
      name: 'Núcleo', palette: ['#ff6a10', '#ffa850', '#ffe2b0'],
      shape: { radius: 0.06, wobble: 0.1, lobes: 3, speed: 0.4 },
      shade: { shading: 0, sheen: 0, opacity: 0.8 },
      transform: { x: 0.2, y: 0.05, rotation: 0, scale: 1, blur: 0.12 }, blend: 'add',
    }),
    makeLayer('particles', 'glow', {
      name: 'Polvo', palette: ['#ff8a3c', '#ffc890', '#ffffff'],
      shape: { density: 60, size: 0.8, amount: 0.12, twinkle: 0.7, speed: 0.03, seed: 4 },
      shade: { intensity: 1.2, core: 1, fill: 0.6, halo: 0.25, edge: 0, flow: 0 },
      warp: { amount: 0, scale: 1, speed: 0 }, opacity: 0.7,
    }),
  ], { vignette: 0.35, contrast: 1.08 }),

  glass: () => scene('Glass', 1.9, {
    base: '#060607', drift: 0.06,
    points: [pt(0.55, 0.3, 0.55, '#3b3d44'), pt(-0.5, 0.35, 0.45, '#1b1c21'), pt(0.1, -0.5, 0.4, '#101013'), off],
  }, [
    makeLayer('orb', 'glass', {
      name: 'Esferas de cristal', palette: ['#25262c', '#b4b8c2', '#ffffff'],
      shape: { count: 3, radius: 0.3, spacing: 0.34, falloff: 0.85, float: 0.015, speed: 0.35 },
      shade: { transparency: 0.55, refraction: 0.16, fresnel: 2.0, highlight: 0.8, iridescence: 0.05, tint: 0.05, flow: 0 },
      transform: { x: 0.38, y: -0.05, rotation: -0.15, scale: 1, blur: 0 },
      warp: { amount: 0, scale: 1, speed: 0 },
    }),
  ], { saturation: 0.2, vignette: 0.3, tonemap: 0.7 }),

  lazo: () => scene('Lazo iridiscente', 1.6, {
    base: '#f7f7fa', drift: 0.1,
    points: [pt(0.3, 0.25, 0.45, '#ffe9f6'), pt(-0.4, -0.3, 0.45, '#eef0ff'), off, off],
  }, [
    makeLayer('ribbon', 'silk', {
      name: 'Lazo', palette: ['#ff7a1a', '#ff4fd8', '#4a6bff'],
      shape: { count: 2, width: 0.17, frequency: 2.0, amplitude: 0.2, spread: 0.12, twist: 0.95, speed: 0.15, seed: 7 },
      shade: { light: 1.3, sheen: 1.8, gloss: 30, shadow: 0.45, rim: 1.2, opacity: 0.8, flow: 0.12 },
      warp: { amount: 0.08, scale: 1.2, speed: 0.12 },
    }),
  ], { tonemap: 0.4, vignette: 0, grain: 0.12, saturation: 1.1 }),

  blank: () => scene('Sin título', 1.6, {
    base: '#07080f', drift: 0.1,
    points: [pt(0.4, 0.3, 0.5, '#1b2a6b'), pt(-0.5, -0.3, 0.45, '#2a0f4a'), off, off],
  }, [
    makeLayer('ribbon', 'glow', { name: 'Cinta de luz' }),
  ]),
};

export const PRESET_LABELS: Record<string, string> = {
  esfera: 'Esfera Apple (resplandor espacial)', espejo: 'Espejo fractal (Happy Accident)', membranas: 'Celosía translúcida (membranas de luz)', celosiagrad: 'Celosía graduada (gradación por dirección)', espejofuego: 'Espejo de fuego (borde de fuego)', estrellas: 'Nido de estrellas (kaliset)', marabajo: 'Mar desde abajo (oleaje, rayos de luz)', celosiaespejo: 'Mezcla · Accidente en celosía', dadoespejo: 'Mezcla · Dado en espejo', transmuta: 'Mezcla · Tubos ↔ cajas (se transforman)', membranasmar: 'Mezcla · Membranas del mar', nidogiroide: 'Mezcla · Estrellas en giroide', vuelo: 'Vuelo por el fractal (Menger, recorrido)', pasillo: 'Pasillo abstracto (líneas de curvatura)', cubos: 'Campo de cubos translúcidos', bloques: 'Bloques subdivididos (sol, sombras, translucidez)', pasilloespejo: 'Mezcla · Pasillo en espejo', anillos: 'Tejido · Anillos espectrales', perspex: 'Tejido · Telaraña de perspex', flujo: 'Tejido · Hebras de flujo', subdivision: 'Tejido · Subdivisión holográfica', telarana: 'Tejido · Telaraña iterada',
  nebulosa: 'Nebulosa (campo procedural, estrellas)', pulso: 'Pulso (anillo fractal, aberración, bucle)', arcoiris: 'Arcoíris suave (polar, espectro)', nudo35: 'Nudo (3, 5) con filetes', dado: 'Dado holográfico (3D, holofoil)', celosia: 'Celosía de vidrio (3D, dispersión)', tunel: 'Túnel de cajas (3D, glow volumétrico)', giroide: 'Giroide (3D, seda)',
  hopf: 'Fibración de Hopf', nudo: 'Nudo tórico', laminas: 'Láminas iridiscentes', mosaico: 'Mosaico hexagonal',
  liquido: 'Fusión líquida (fusión, transformación, barrido)', flor: 'Flor de luz (símbolo, máscara, animación)', materiallab: 'Esfera de luz (Material Lab)', bisel: 'Emblema biselado',
  silvana: 'Silvana', hyprant: 'Hyprant OS', paix: 'Paix Studio', pairtial: 'Pairtial', glass: 'Glass', lazo: 'Lazo iridiscente (2D)', blank: 'Vacía',
};
