/**
 * Coherent random scenes. Not "any value anywhere": a scene is built from an ARCHETYPE
 * (a recipe a designer would recognise) and filled by rules that keep it pretty:
 *  - colour: one base hue + a harmony (analogous, split-complementary, triadic-soft, monochrome)
 *  - light/dark mode decided by the archetype, background always tinted by the palette
 *  - composition: the focal element sits on a third, secondary elements balance it
 *  - tempo: one global tempo scales every speed and animation, so motion feels like one piece
 *  - materials only where they make sense for the shape; 1–2 animated parameters with Apple/spring easing
 * Everything comes from a seeded RNG: the same seed always gives the same scene.
 */
import { MAX_LIGHTS, clone, newId, type Scene, type Layer, type Light, type Hex, type Ease, type ShapeType, type Influence, type InflTarget } from './ir';
import { SHAPES, SHADES } from './primitives';
import { makeLayer, makeLight, makeGroup, PRESETS, PRESET_LABELS } from './presets';
import { sceneCost, COST_BUDGET } from './quality';
import { traitWeight, traits, type Taste } from './taste';
import { INFL_CURVES, type InflCurve, type InflChannel } from './ir';
import './escenaPresets';
import { ESCENA_PROGRAMS, parseEscena } from './escena';
import { randomProgram, describeProgram, mutateProgram, nudgeProgram, parseProgram, hamming, buildField, measureProgram, type ProgNode } from '../engine/program';
import { P, toJS, toJSVec, type E } from '../engine/expr';
import { auxOf } from '../engine/aux';

export type Archetype = 'collage' | 'escena' | 'forma' | 'orbe' | 'fibras' | 'luz' | 'cosmos' | 'objeto3d' | 'viaje' | 'tejido' | 'crisol' | 'seda' | 'vidrio' | 'volumen' | 'liquido' | 'simbolo' | 'claro';
export const ARCHETYPES: { id: Archetype; label: string; hint: string }[] = [
  { id: 'crisol', label: 'Crisol (híbridos)', hint: 'Capas de familias distintas que se influyen entre sí: resultados nuevos e impredecibles' },
  { id: 'collage', label: 'Mezcla de escenas', hint: 'Varias escenas programables a la vez: un mundo (túnel, nebulosa, retícula, anillos…), un objeto que vive en él y a veces una luz encima' },
  { id: 'escena', label: 'Escena programable', hint: 'Una escena trazada entera: túneles en vuelo, nebulosas de espacio plegado, jardines fractales, objetos en órbita o bandas de vidrio sobre un suelo, con un programa y unos módulos nuevos cada vez' },
  { id: 'forma', label: 'Forma procedural', hint: 'Un programa nuevo de operadores cada vez: primitivas, torsiones, pliegues, repeticiones, ruidos y metamorfosis, en 3D, en corte o como halo' },
  { id: 'fibras', label: 'Fibras', hint: 'Fibración de Hopf y nudos en 3D' },
  { id: 'orbe', label: 'Orbe', hint: 'Objeto iluminado por focos: resplandor espacial y focos interiores' },
  { id: 'luz', label: 'Luz sobre oscuro', hint: 'Cintas y arcos que emiten luz' },
  { id: 'cosmos', label: 'Cosmos', hint: 'Nebulosas, horizontes y pulsos de ruido fractal' },
  { id: 'viaje', label: 'Viaje fractal', hint: 'Espejos fractales, membranas de luz, estrellas y mar: luz acumulada en movimiento' },
  { id: 'tejido', label: 'Tejido 2D', hint: 'Anillos, telarañas Voronoi, hebras de flujo y subdivisiones con relieve' },
  { id: 'objeto3d', label: 'Objeto 3D', hint: 'Dados, celosías, giroides y túneles con holofoil, vidrio o seda' },
  { id: 'seda', label: 'Seda', hint: 'Pliegues satinados' },
  { id: 'vidrio', label: 'Vidrio', hint: 'Esferas que refractan' },
  { id: 'volumen', label: 'Volumen', hint: 'Formas 2D con luz espacial' },
  { id: 'liquido', label: 'Líquido', hint: 'Gotas que se funden' },
  { id: 'simbolo', label: 'Símbolo', hint: 'Repetición radial que gira' },
  { id: 'claro', label: 'Claro', hint: 'Fondo luminoso, trazos finos' },
];

/* seeded RNG ---------------------------------------------------------------------------- */
export interface Rng { (): number; range(a: number, b: number): number; int(a: number, b: number): number; pick<T>(xs: readonly T[]): T; chance(p: number): boolean; }
export function rng(seed: string): Rng {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  const r = (() => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }) as Rng;
  r.range = (x, y) => x + r() * (y - x);
  r.int = (x, y) => Math.floor(r.range(x, y + 1));
  r.pick = xs => xs[Math.floor(r() * xs.length)];
  r.chance = p => r() < p;
  return r;
}
export const newSeed = () => Math.random().toString(36).slice(2, 8);

/* colour -------------------------------------------------------------------------------- */
const hsl = (hue: number, s: number, l: number): Hex => {
  hue = ((hue % 360) + 360) % 360;
  s = Math.min(1, Math.max(0, s)); l = Math.min(1, Math.max(0, l));
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => { const k = (n + hue / 30) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return '#' + [f(0), f(8), f(4)].map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join('');
};

interface Palette { hues: number[]; dark: boolean; sat: number; }
function harmony(r: Rng, dark: boolean): Palette {
  // pleasant families first (blue, violet, magenta-pink, orange, teal); olive/yellow-green is rare
  const fam = r.pick([[200, 245], [200, 245], [255, 300], [305, 345], [345, 385], [10, 35], [165, 195], [45, 75]] as const);
  const base = r.range(fam[0], fam[1]) % 360;
  const scheme = r.pick(['analogous', 'analogous', 'split', 'triadic', 'mono'] as const);
  const hues = scheme === 'analogous' ? [base, base + r.range(20, 40), base - r.range(15, 35)]
    : scheme === 'split' ? [base, base + 150 + r.range(-10, 10), base + 210 + r.range(-10, 10)]
      : scheme === 'triadic' ? [base, base + 120, base + 240]
        : [base, base + r.range(-8, 8), base + r.range(-8, 8)];
  return { hues, dark, sat: r.range(0.7, 1) };
}
/** shadow → mid → highlight ramp on one hue of the harmony */
const ramp = (p: Palette, i: number, r: Rng): [Hex, Hex, Hex] => {
  const h = p.hues[i % p.hues.length];
  return p.dark
    ? [hsl(h - 10, p.sat, r.range(0.14, 0.24)), hsl(h, p.sat, r.range(0.5, 0.6)), hsl(h + 15, p.sat * 0.7, r.range(0.82, 0.92))]
    : [hsl(h - 10, p.sat * 0.9, r.range(0.45, 0.55)), hsl(h, p.sat, r.range(0.62, 0.7)), hsl(h + 15, p.sat * 0.8, r.range(0.8, 0.88))];
};
function background(p: Palette, r: Rng, plain = false): Scene['background'] {
  if (plain) {
    const z = { x: 0, y: 0, radius: 0, color: '#000000' };
    return { base: hsl(p.hues[0], 0.6, r.range(0.006, 0.014)), drift: 0, points: [{ ...z }, { ...z }, { ...z }, { ...z }] };
  }
  const h = p.hues[0];
  const pt = (x: number, y: number, radius: number, color: Hex) => ({ x, y, radius, color });
  if (p.dark) {
    return {
      base: hsl(h, 0.5, r.range(0.02, 0.05)), drift: r.range(0.05, 0.14),
      points: [
        pt(r.range(0.2, 0.7), r.range(0.1, 0.4), r.range(0.4, 0.65), hsl(h, p.sat * 0.8, r.range(0.12, 0.22))),
        pt(r.range(-0.8, -0.2), r.range(-0.4, 0), r.range(0.35, 0.55), hsl(p.hues[1], p.sat * 0.7, r.range(0.07, 0.14))),
        r.chance(0.6) ? pt(r.range(-0.2, 0.6), r.range(-0.5, -0.2), r.range(0.25, 0.4), hsl(p.hues[2], p.sat * 0.8, r.range(0.1, 0.18))) : pt(0, 0, 0, '#000000'),
        pt(0, 0, 0, '#000000'),
      ],
    };
  }
  return {
    base: hsl(h, 0.35, r.range(0.94, 0.97)), drift: r.range(0.05, 0.12),
    points: [
      pt(r.range(0.2, 0.7), r.range(0.1, 0.4), r.range(0.45, 0.65), hsl(h, 0.8, r.range(0.86, 0.91))),
      pt(r.range(-0.8, -0.2), r.range(-0.4, 0), r.range(0.4, 0.55), hsl(p.hues[1], 0.7, r.range(0.9, 0.95))),
      pt(0, 0, 0, '#000000'), pt(0, 0, 0, '#000000'),
    ],
  };
}

/* composition helpers ------------------------------------------------------------------- */
/** a point on the rule-of-thirds grid (scene units: y in ±0.5, x in ±aspect/2) */
const third = (r: Rng, aspect: number) => ({ x: r.pick([-1, 1]) * aspect / 6 * r.range(0.8, 1.2), y: r.pick([-1, 1]) * (1 / 6) * r.range(0.6, 1.1) });
const lightsAround = (r: Rng, p: Palette, focus: { x: number; y: number }, n: number, tempo: number): Light[] => {
  const out: Light[] = [];
  const a0 = r.range(0, Math.PI * 2);
  for (let i = 0; i < n; i++) {
    const a = a0 + (i * Math.PI * 2) / n + r.range(-0.4, 0.4);
    const key = i === 0;
    out.push(makeLight({
      name: key ? 'Principal' : `Relleno ${i}`,
      x: +(focus.x + Math.cos(a) * r.range(0.25, 0.45)).toFixed(3), y: +(focus.y + Math.sin(a) * r.range(0.2, 0.35)).toFixed(3),
      radius: r.range(0.35, 0.55), intensity: key ? r.range(1.1, 1.5) : r.range(0.6, 1),
      color: key ? hsl(p.hues[0], 0.4, 0.9) : hsl(p.hues[i % p.hues.length], 0.9, 0.65),
      height: r.range(0.22, 0.4), orbit: r.range(0.08, 0.2), speed: r.range(0.2, 0.4) * tempo * r.pick([-1, 1]), phase: r.range(0, 6.28),
    }));
  }
  return out;
};
const sweep = (r: Rng, tempo: number) => makeLight({
  name: 'Barrido', kind: 'sweep', x: 0, y: 0, radius: r.range(0.03, 0.06), rotation: r.range(-0.9, -0.3), intensity: r.range(1.3, 1.8),
  color: '#ffffff', height: 0.5, orbit: r.range(0.8, 1), speed: r.range(0.14, 0.24) * tempo, aspect: r.range(0.4, 0.65), phase: 0,
});
const litParams = (r: Rng, o: Record<string, number> = {}) => ({
  flow: 0, opacity: 1, surface: r.range(0.9, 1.4), ambient: r.range(0.14, 0.26), bevel: r.range(0.02, 0.06), depth: r.range(1, 2),
  volume: r.range(0, 0.6), texture: r.chance(0.35) ? r.range(0.15, 0.4) : 0, texScale: r.range(14, 40), specular: r.range(0.8, 1.3), gloss: r.range(24, 64),
  edge: r.range(0.8, 1.2), edgeWidth: r.range(0.006, 0.012), bands: 0, emission: r.range(0.45, 0.75), inner: r.range(0.05, 0.12), outer: r.range(0.03, 0.06),
  bounce: r.range(0.15, 0.4), shadow: r.range(0.25, 0.5), shadowDist: r.range(0.02, 0.05),
  lightTint: r.range(0.3, 0.6), rimVar: r.range(0.3, 0.7), rimHot: r.range(0.3, 0.7), glowSamples: 40,
  glowInner: r.range(0.6, 1.2), glowOuter: r.range(0.6, 1.1), ...o,
});
const still = { amount: 0, scale: 1.5, speed: 0.1 };
const finishFor = (dark: boolean, r: Rng): Scene['finish'] => dark
  ? { exposure: 1, tonemap: r.range(0.75, 0.9), contrast: r.range(1.02, 1.08), saturation: r.range(1, 1.1), vignette: r.range(0.18, 0.32), grain: r.range(0.15, 0.24), linear: 1, tonemapMode: 0 }
  : { exposure: 1, tonemap: r.range(0.3, 0.5), contrast: 1, saturation: r.range(1, 1.1), vignette: 0, grain: r.range(0.1, 0.16), linear: 1, tonemapMode: 0 };

type Anim = Scene['anims'][string];
const anim = (r: Rng, min: number, max: number, tempo: number, ease: Ease = r.pick(['apple', 'apple', 'spring', 'smooth'] as const)): Anim =>
  ({ min: +min.toFixed(4), max: +max.toFixed(4), speed: +(r.range(0.12, 0.25) * tempo).toFixed(3), phase: +r.range(0, 1).toFixed(3), ease, hold: +r.range(0.1, 0.35).toFixed(2) });

/* archetypes ---------------------------------------------------------------------------- */
export function generate(seed = newSeed(), archetype?: Archetype): Scene {
  const r = rng(seed);
  // "any style" lands on a hybrid a third of the time
  // "any style": procedural forms half of the time (their space is practically endless), hybrids a fifth
  const wm = 0.12 * traitWeight(taste, 'arch:collage'), we = 0.28 * traitWeight(taste, 'arch:escena'), wf = 0.3 * traitWeight(taste, 'arch:forma'), wc = 0.12 * traitWeight(taste, 'arch:crisol'), u = archetype ? 0 : r() * (wm + we + wf + wc + 0.18);   // no draw when the archetype is given: seeds keep reproducing
  const kind: Archetype = archetype ?? (u < wm ? 'collage' : u < wm + we ? 'escena' : u < wm + we + wf ? 'forma' : u < wm + we + wf + wc ? 'crisol' : wpick(r, ARCHETYPES.filter(a => !['crisol', 'forma', 'escena', 'collage'].includes(a.id)).map(a => a.id), a => `arch:${a}`));
  if (kind === 'crisol') return crucible(seed);
  if (kind === 'forma') return formScene(seed);
  if (kind === 'escena') return escenaScene(seed);
  if (kind === 'collage') return collageScene(seed);
  const tempo = r.range(0.7, 1.3);
  const aspect = 1.6;
  const dark = kind !== 'claro';
  const display = kind === 'orbe'; // blend light in display space, like the reference shaders
  const p = harmony(r, dark);
  const focus = third(r, aspect);
  const layers: Layer[] = [];
  let lights: Light[] = [];
  const groups: Scene['groups'] = [];
  const anims: Scene['anims'] = {};

  if (kind === 'orbe') {
    // the "spatial gradient" recipe: edge foci light the rim and spill inside/outside, surface foci paint the interior
    const shapeT = r.pick(['circle', 'circle', 'box', 'polygon'] as const);
    const c = { x: focus.x * 0.4, y: 0 };
    const R = r.range(0.3, 0.38);
    const orb = makeLayer(shapeT, 'lit', {
      name: 'Orbe', palette: ramp(p, 0, r), warp: still,
      shape: shapeT === 'circle' ? { radius: R } : shapeT === 'box' ? { width: R * 2, height: R * 1.4, corner: R * 0.35 } : { sides: r.int(5, 8), radius: R, roundness: R * 0.15 },
      shade: litParams(r, { surface: 0.35, ambient: 0.06, lightTint: r.range(1.2, 1.6), bevel: 0, depth: 0, volume: 0, texture: 0, specular: 0,
        edge: r.range(0.6, 0.9), edgeWidth: r.range(0.003, 0.005), rimVar: r.range(0.5, 0.8), rimHot: r.range(0.2, 0.4),
        glowSamples: 48, glowInner: r.range(1.6, 2.6), inner: r.range(0.1, 0.14), glowOuter: r.range(3, 4.6), outer: r.range(0.15, 0.2), shadow: 0 }),
      transform: { x: c.x, y: c.y, rotation: shapeT === 'circle' ? 0 : r.range(-0.3, 0.3), scale: 1, blur: 0 },
    });
    layers.push(orb);
    const edgeCol = hsl(p.hues[0], 0.95, r.range(0.48, 0.56));
    const a0 = r.range(0, Math.PI * 2);
    const foci = (n: number, role: 'edge' | 'surface') => Array.from({ length: n }, (_, i) => {
      const a = a0 + i * (Math.PI * 2 / n) + r.range(-0.5, 0.5);
      const d = role === 'edge' ? r.range(0.25, 0.35) : r.range(0.05, 0.22);
      return makeLight({
        name: role === 'edge' ? `Foco ${i + 1}` : `Interior ${i + 1}`, role,
        x: +(c.x + Math.cos(a) * d).toFixed(3), y: +(c.y + Math.sin(a) * d * 0.8).toFixed(3),
        radius: role === 'edge' ? r.range(0.15, 0.27) : r.range(0.16, 0.3), aspect: r.range(0.35, 0.9), rotation: r.range(-1.2, 1.2),
        intensity: role === 'edge' ? (i === 0 ? r.range(1.5, 1.9) : r.range(0.25, 0.6)) : 1,
        color: role === 'edge' ? edgeCol : hsl(p.hues[i % p.hues.length], 0.9, r.range(0.12, 0.22)),
        height: 0.3, orbit: role === 'edge' ? r.range(0.015, 0.03) : 0, speed: r.range(0.04, 0.09) * tempo, phase: r.range(0, 6.28),
      });
    });
    lights = [...foci(3, 'edge'), ...foci(3, 'surface')];
    anims[`${orb.id}.shade.glowOuter`] = anim(r, orb.shade.params.glowOuter * 0.7, orb.shade.params.glowOuter * 1.15, tempo * 0.6, 'smooth');
  }

  if (kind === 'fibras') {
    if (r.chance(0.55)) {
      const fib = makeLayer('hopf', 'glow', {
        name: 'Fibras de Hopf', palette: ramp(p, 0, r), warp: still,
        shape: { count: r.int(24, 44), rings: r.int(1, 3), latitude: r.range(0.75, 1.2), spread: r.range(0.2, 0.45), size: r.range(0.11, 0.15),
          thickness: r.range(0.0022, 0.0035), tilt: r.range(0.3, 1.1), spin: r.range(0.06, 0.18) * tempo * r.pick([-1, 1]), flow: r.range(0.02, 0.1) * tempo, depth: r.range(0.6, 0.85) },
        shade: { intensity: r.range(0.75, 0.95), core: r.range(1, 1.3), fill: r.range(0.1, 0.2), halo: r.range(0.08, 0.16), edge: 0.15, flow: r.range(0.02, 0.06) },
        transform: { x: focus.x * 0.5, y: 0, rotation: r.range(-0.4, 0.4), scale: 1, blur: 0 },
      });
      layers.push(fib);
      anims[`${fib.id}.shape.latitude`] = anim(r, 0.7, 1.25, tempo * 0.6, 'apple');
    } else {
      const fam = r.chance(0.65) ? 0 : 1;
      const pq = r.pick([[2, 3], [3, 2], [2, 5], [3, 4], [5, 2], [3, 5]] as const);
      const knot = makeLayer('knot', r.chance(0.6) ? 'silk' : 'glow', {
        name: fam ? 'Lissajous 3D' : `Nudo (${pq[0]}, ${pq[1]})`, palette: ramp(p, 0, r), warp: still,
        shape: { family: fam, p: pq[0], q: pq[1], c: r.int(1, 4), size: r.range(0.22, 0.3), tube: r.range(0.35, 0.5), thickness: r.range(0.012, 0.024),
          tilt: r.range(0.3, 0.9), spin: r.range(0.12, 0.28) * tempo * r.pick([-1, 1]), phase: r.range(0, 6.28), segments: 120 },
        shade: { light: r.range(0.5, 1.4), sheen: r.range(1, 1.5), gloss: r.range(24, 40), shadow: r.range(0.6, 0.85), rim: r.range(0.5, 0.9), opacity: 1, flow: r.range(0.03, 0.08),
          intensity: 1, core: 1, fill: 0.5, halo: 0.3, edge: 0.4 },
        transform: { x: focus.x * 0.5, y: 0, rotation: 0, scale: 1, blur: 0 },
      });
      layers.push(knot);
      lights = [sweep(r, tempo)];
    }
  }

  if (kind === 'luz') {
    const arcs = r.chance(0.4);
    const main = arcs
      ? makeLayer('arc', 'glow', {
        name: 'Arcos', palette: ramp(p, 0, r),
        shape: { count: r.int(2, 4), radius: r.range(0.45, 0.7), thickness: r.range(0.006, 0.014), spacing: r.range(0.05, 0.09), length: r.range(0.45, 0.75), speed: r.range(0.04, 0.1) * tempo * r.pick([-1, 1]), seed: r.int(0, 99) },
        shade: { intensity: r.range(1.1, 1.5), core: r.range(1, 1.4), fill: r.range(0.15, 0.3), halo: r.range(0.5, 0.8), edge: r.range(0.2, 0.4), flow: r.range(0.02, 0.06) },
        transform: { x: -focus.x * 0.8, y: -0.4, rotation: r.range(-0.3, 0.3), scale: 1, blur: 0.002 },
      })
      : makeLayer('ribbon', 'glow', {
        name: 'Velo de luz', palette: ramp(p, 0, r),
        shape: { count: r.int(1, 3), width: r.range(0.1, 0.2), frequency: r.range(0.9, 1.5), amplitude: r.range(0.15, 0.28), spread: r.range(0.1, 0.2), twist: r.range(0.5, 0.85), speed: r.range(0.12, 0.25) * tempo, seed: r.int(0, 99) },
        shade: { intensity: r.range(0.7, 0.9), core: r.range(0.25, 0.4), fill: r.range(0.25, 0.4), halo: r.range(0.45, 0.65), edge: r.range(0.8, 1.2), flow: r.range(0.03, 0.08) },
        transform: { x: focus.x * 0.5, y: 0, rotation: r.range(0.2, 0.5) * r.pick([-1, 1]), scale: 1, blur: 0.004 }, opacity: 0.9,
      });
    layers.push(main);
    if (!arcs || r.chance(0.5)) {
      const threads = makeLayer('ribbon', 'glow', {
        name: 'Hilos', palette: ramp(p, 1, r),
        shape: { count: r.int(3, 5), width: r.range(0.004, 0.008), frequency: (main.shape.params.frequency ?? 1.2) * r.range(0.95, 1.1), amplitude: r.range(0.15, 0.25), spread: r.range(0.025, 0.05), twist: 0.4, speed: r.range(0.15, 0.28) * tempo, seed: r.int(0, 99) },
        shade: { intensity: r.range(1, 1.3), core: r.range(1, 1.3), fill: 0.2, halo: r.range(0.3, 0.5), edge: 0.4, flow: r.range(0.04, 0.1) },
        transform: { ...main.transform, y: main.transform.y - 0.02 },
      });
      layers.push(threads);
    }
    if (r.chance(0.45)) layers.push(makeLayer('particles', 'glow', {
      name: 'Polvo', palette: ramp(p, 2, r), warp: { amount: 0, scale: 1, speed: 0 }, opacity: 0.7,
      shape: { density: r.int(45, 70), size: r.range(0.7, 1), amount: r.range(0.08, 0.18), twinkle: 0.7, speed: r.range(0.01, 0.04), seed: r.int(0, 99) },
      shade: { intensity: 1.1, core: 1, fill: 0.6, halo: 0.25, edge: 0, flow: 0 },
    }));
    anims[`${main.id}.${arcs ? 'shape.length' : 'shape.amplitude'}`] = arcs ? anim(r, 0.4, 0.8, tempo) : anim(r, 0.12, 0.3, tempo);
  }

  if (kind === 'viaje') {
    // the paradigm: space × geometry × reading, combined with rules that keep the result coherent
    const special = r.chance(0.35) ? r.pick(['vuelo', 'pasillo', 'cubos', 'bloques'] as const) : null;
    if (special) {
      const conf: Record<string, number> = ({
        vuelo: { path: 2, reading: 3, geoA: 10, steps: 92, light: 0, ao: 0.8, reflect: r.range(0.2, 0.5), edges: 0, memMode: 0, scale: 1, speed: 1, disorder: 0.5, thick: 0.0125, blur: 0, fisheye: 0, spin: 0, shadow: 0, sss: 0 },
        pasillo: { path: 1, reading: r.chance(0.6) ? 3 : 0, geoA: 11, steps: 100, light: 0, ao: 0.7, reflect: 0, edges: r.range(0.6, 1), memMode: 0, scale: r.range(0.8, 1.1), speed: r.range(0.6, 1), facet: r.range(0, 0.4), mirrorGain: 4.5, disorder: 0.5, thick: 0.0125, blur: 0, fisheye: 0, spin: 0, shadow: 0, sss: 0 },
        cubos: { path: 0, reading: 1, geoA: 12, steps: 56, memMode: 1, thick: r.range(0.03, 0.04), blur: r.range(0.3, 0.7), fisheye: 1, spin: r.range(0.25, 0.45), speed: r.range(2, 3.2), scale: 1, size: 0.24, disorder: r.range(0.3, 0.7), light: 0, ao: 0, reflect: 0, edges: 0, shadow: 0, sss: 0 },
        bloques: { path: 3, reading: 3, geoA: 13, steps: 96, light: 1, ao: 0.8, shadow: r.range(0.6, 0.9), sss: r.range(0.5, 0.9), reflect: r.range(0.1, 0.4), edges: 0, memMode: 0, scale: 1, speed: 1, disorder: r.range(0.3, 0.7), thick: 0.0125, blur: 0, fisheye: 0.35, spin: 0 },
      } as Record<string, Record<string, number>>)[special];
      const trip = makeLayer('accum', 'emit', {
        name: { vuelo: 'Vuelo por el fractal', pasillo: 'Pasillo', cubos: 'Cubos translúcidos', bloques: 'Bloques subdivididos' }[special], palette: ramp(p, 0, r), warp: still,
        shape: { repeat: 0, geoB: 0, twist: 0, glitch: 0, ...conf },
        shade: { flow: 0, intensity: r.range(1.1, 1.4), base: 1, mirror: conf.reading === 0 ? 0.9 : 0.25, spec: r.range(1, 1.4), opacity: 1 },
      });
      layers.push(trip);
    }
    const reading = special ? 0 : r.pick([0, 0, 0, 0, 0, 1, 1, 2, 2, 3] as const);
    const single = reading === 0 && r.chance(0.2);
    const geoA = single ? r.pick([3, 5, 6, 8] as const) : reading === 3 ? r.pick([9, 1, 2] as const)
      : reading === 1 ? r.pick([1, 1, 0, 3, 5, 7, 7, 8] as const)   // the gyroid's distance is too rough for thin membranes
      : r.pick([0, 0, 0, 1, 2, 3, 5, 7, 8] as const);
    const geoB = !single && r.chance(0.3) ? r.pick([0, 1, 4, 6, 8, 9] as const) : 0;   // B options are 1-based (0 = none); tori avoided under the mirror
    const names = ['Tubos', 'Celosía', 'Giroide', 'Cajas', 'Toros', 'Octaedros', 'Dados', 'Marcos', 'Prismas', 'Oleaje'];
    const reads = ['espejo', 'membranas', 'estrellas', 'superficie'];
    const pal = ramp(p, 0, r);
    const trip = makeLayer('accum', 'emit', {
      name: `${names[geoA]}${geoB ? ' + ' + names[geoB - 1].toLowerCase() : ''} · ${reads[reading]}`, palette: pal, warp: still,
      shape: {
        repeat: single ? 1 : 0, reading, geoA, geoB, morph: r.range(0.3, 0.7), union: geoB ? r.range(0, 0.4) : 0,
        steps: reading === 0 ? 64 : 60, speed: r.range(0.5, 1.1) * tempo, scale: geoA === 1 ? r.range(0.35, 0.6) : r.range(0.85, 1.3),
        camX: reading === 0 && !single ? r.range(-0.4, -0.15) : 0, camY: reading === 0 && !single ? r.range(-0.25, -0.05) : reading === 3 ? 0.2 : 0,
        fisheye: reading === 1 ? r.range(0.5, 1) : 0, spin: single ? r.range(0.15, 0.35) : r.range(0, 0.35) * (r.chance(0.5) ? 1 : -1),
        // membranes and surfaces need honest distances: keep their space almost straight
        twist: reading === 3 && geoA === 9 ? 0 : reading === 1 ? r.range(0, 0.4) : single ? r.range(1, 2.8) : r.range(0.6, 1.3),
        glitch: reading === 3 && geoA === 9 ? 0 : reading === 1 || reading === 3 ? r.range(0, 0.15) : single ? r.range(0.2, 0.5) : r.range(0.5, 1),
        wave: r.chance(0.25) ? r.range(0.3, 0.9) : 0, fold: reading === 2 && r.chance(0.3) ? r.int(1, 2) : 0, form: r.range(0.5, 0.56),
        size: single ? r.range(0.26, 0.32) : r.range(0.2, 0.28), radius: r.range(0.12, 0.2), planes: r.range(0.6, 1), sfM: r.pick([3, 4, 5, 6, 8]), sfN: r.range(0.8, 2.5),
        normals: 0, thick: r.range(0.011, 0.016), iter: r.int(12, 14), fade: r.range(0.71, 0.75), tighten: reading === 2 ? r.range(0, 0.8) : 0,
        shafts: r.chance(0.25) || geoA === 9 ? r.range(0.6, 1.2) : 0, bubbles: geoA === 9 || r.chance(0.1) ? r.range(0.4, 1) : 0,
      },
      shade: { flow: r.range(0, 0.04), intensity: r.range(1.05, 1.3), base: reading === 0 ? r.range(0.15, 0.35) : 1, mirror: reading === 0 ? 0.9 : reading === 1 ? 0.25 : 0.05, spec: r.range(0.9, 1.4), opacity: 1,
        // gradation: membranes take Shane's directional channel swap, the rest sometimes burn at the edge
        ...(r.chance(reading === 1 ? 0.55 : 0.2) ? { grade: r.range(0.35, 0.75), gradeMode: reading === 1 ? 1 : r.pick([0, 1]), gradeAngle: r.range(0, 6.283) } : {}) },
      color: reading === 0 ? { mode: 'cosine', freq: r.range(0.8, 1.3), spread: r.range(0.2, 0.4) } : undefined,
    });
    if (!special) layers.push(trip);
    if (!special && geoB && r.chance(0.6)) anims[`${trip.id}.shape.morph`] = { min: 0, max: 1, speed: +(r.range(0.08, 0.16) * tempo).toFixed(3), phase: r.range(0, 1), ease: 'apple', hold: 0.25 };
  }

  if (kind === 'tejido') {
    const motif = r.pick([0, 1, 1, 2, 3, 3] as const);
    const mat = motif === 2 ? 'glow' : r.pick(motif === 0 ? ['emit', 'emit', 'holo'] as const : ['silk', 'holo', 'emit', 'glass'] as const);
    const shadeP: Record<string, Record<string, number>> = {
      emit: { flow: 0, intensity: r.range(1.2, 1.6), base: 1, mirror: motif === 0 ? 0 : r.range(0.2, 0.5), spec: motif === 0 ? 0 : 1, opacity: 1 },
      silk: { light: r.range(1.1, 1.5), sheen: r.range(0.7, 1.1), gloss: r.range(24, 40), shadow: 0.6, rim: 0.5, opacity: 1, flow: 0 },
      holo: { flow: 0.03, base: r.range(0.2, 0.4), film: r.range(0.6, 0.85), thickness: r.range(1, 1.8), bands: r.range(0.2, 0.45), bandFreq: r.range(6, 12), bandAngle: r.range(0, 6.28), sparkle: r.range(0.2, 0.5), sparkleSize: 0.005, gloss: 1, opacity: 1 },
      glass: { flow: 0, transparency: 0.3, refraction: r.range(0.1, 0.2), fresnel: 1, highlight: 1.3, iridescence: 0.2, tint: 0.3, dispersion: r.range(0.3, 0.8) },
      glow: { intensity: 1.2, core: 1.1, fill: 0.7, halo: 0.15, edge: 0, flow: 0, falloff: 0 },
    };
    layers.push(makeLayer('weave', mat, {
      name: ['Anillos', 'Telaraña', 'Hebras de flujo', 'Subdivisión'][motif], palette: ramp(p, 0, r), warp: still,
      shape: { motif, scale: motif === 0 ? r.range(6, 10) : motif === 1 ? r.range(3, 6) : motif === 2 ? r.range(24, 34) : r.range(2.4, 4),
        width: motif === 2 ? r.range(0.03, 0.05) : 0.06, web: r.range(0.05, 0.1), strands: r.int(4, 6), margin: r.range(0.28, 0.4), anim: r.range(0.4, 1) * tempo, seed: r.int(0, 99),
        iterate: motif === 2 ? 1 : r.pick([1, 1, 2, 3]), drift: r.range(0.15, 0.3), flow: r.chance(0.3) ? r.range(0.1, 0.4) : 0, scroll: r.range(0.05, 0.5) * tempo,
        coverage: motif === 2 ? 1 : 0, relief: motif === 0 || motif === 2 ? 0 : r.range(1.2, 2.6), ink: motif === 1 || motif === 3 ? r.range(0.3, 0.7) : 0 },
      shade: shadeP[mat],
      color: motif === 2 ? { mode: 'cosine', freq: r.range(2, 4), spread: r.range(0.3, 0.45) } : undefined,
    }));
    if (mat === 'holo') lights = [makeLight({ name: 'Barrido', kind: 'sweep', x: 0, y: 0, radius: 0.08, rotation: r.range(0.3, 1.2), intensity: 1.3, color: '#ffffff', height: 0.5, orbit: 0.9, speed: 0.2 * tempo, aspect: 0.5 })];
  }

  if (kind === 'objeto3d') {
    const obj = r.pick([0, 1, 2, 3, 4, 5, 5, 6] as const);
    const tunnel = obj === 6;
    const mat = tunnel ? 'glow' : r.pick(obj === 4 ? ['glass', 'holo', 'silk'] as const : ['holo', 'holo', 'silk', 'glass'] as const);
    const shadeP: Record<string, Record<string, number>> = {
      holo: { flow: 0.05, base: r.range(0.15, 0.4), film: r.range(0.6, 0.9), thickness: r.range(0.9, 2), bands: r.range(0.2, 0.55), bandFreq: r.range(6, 14), bandAngle: r.range(0, 6.28), sparkle: r.range(0.3, 0.65), sparkleSize: r.range(0.004, 0.008), gloss: r.range(0.8, 1.3), opacity: 1 },
      silk: { light: r.range(1.6, 2.6), sheen: r.range(0.8, 1.3), gloss: r.range(20, 50), shadow: 0.8, rim: r.range(0.6, 1), opacity: 1, flow: 0.05 },
      glass: { flow: 0, transparency: r.range(0.25, 0.45), refraction: r.range(0.2, 0.32), fresnel: 1, highlight: 1.4, iridescence: r.range(0.1, 0.3), tint: 0.12, dispersion: r.range(0.5, 1) },
      glow: { intensity: 1.3, core: 0.5, fill: 0.9, halo: 0.2, edge: 0.2, flow: 0, falloff: 0 },
    };
    layers.push(makeLayer('volume', mat, {
      name: ['Caja', 'Dado', 'Toro', 'Octaedro', 'Celosía', 'Giroide', 'Túnel'][obj],
      palette: ramp(p, 0, r), warp: still,
      transform: tunnel ? undefined : { x: focus.x * 0.6, y: focus.y * 0.6, rotation: 0, scale: 1, blur: 0 },
      shape: { kind: obj, size: tunnel ? 0.2 : r.range(0.19, 0.26), round: r.range(0.15, 0.4), thick: tunnel ? r.range(0.04, 0.07) : obj === 4 ? r.range(0.16, 0.24) : r.range(0.08, 0.14),
        cells: obj === 5 ? r.int(1, 2) : r.int(2, 4), yaw: r.range(0, 6.28), pitch: tunnel ? 0 : r.range(0.3, 0.6), spin: r.range(0.12, 0.35) * tempo * (r.chance(0.5) ? 1 : -1),
        tumble: tunnel ? 0 : r.range(0.05, 0.3), fov: tunnel ? 1.6 : 2.2, speed: tunnel ? r.range(0.3, 0.8) * tempo : 0, glow: tunnel ? 0.18 : 0, steps: obj >= 4 ? 80 : 64 },
      shade: shadeP[mat],
    }));
    if (!tunnel) lights = [makeLight({ name: 'Barrido', kind: 'sweep', x: 0, y: 0, radius: 0.08, rotation: r.range(0.3, 1.2), intensity: 1.4, color: '#ffffff', height: 0.5, orbit: 0.9, speed: 0.2 * tempo, aspect: 0.5 })];
  }

  if (kind === 'cosmos') {
    const variant = r.pick(['horizonte', 'horizonte', 'pulso', 'nube'] as const);
    const sky = makeLayer('field', 'solid', {
      name: 'Cielo', palette: [hsl(p.hues[0], 0.7, 0.02), hsl(p.hues[0], p.sat * 0.8, r.range(0.14, 0.2)), hsl(p.hues[1], p.sat * 0.7, r.range(0.42, 0.52))], warp: still,
      shape: { scale: r.range(0.9, 1.4), octaves: 4, gain: 0.5, warp: r.range(0.2, 0.4), stages: 1, speed: r.range(0.015, 0.04) * tempo, level: -1, contrast: r.range(1.4, 1.9), relief: 0.15, bias: r.range(0, 0.4), biasAngle: 1.571, seed: r.int(0, 99) },
      shade: { shading: 0.15, sheen: 0.05, opacity: 1, flow: 0 },
    });
    if (variant !== 'pulso') layers.push(sky);
    layers.push(makeLayer('particles', 'glow', {
      name: 'Estrellas', palette: [hsl(p.hues[0], 0.6, 0.5), hsl(p.hues[0], 0.4, 0.85), '#ffffff'], warp: still,
      shape: { density: r.int(22, 34), size: r.range(0.6, 0.85), amount: r.range(0.12, 0.22), twinkle: 0.5, speed: 0.01, seed: r.int(0, 99), spikes: r.range(0.6, 1.2) },
      shade: { intensity: 1.4, core: 1.6, fill: 0.2, halo: 0.06, edge: 0, flow: 0, falloff: 2 },
    }));
    if (variant === 'horizonte') {
      const ridge = makeLayer('field', 'lit', {
        name: 'Horizonte', palette: ramp({ ...p, hues: [p.hues[2] ?? p.hues[0] + 180] }, 0, r), warp: still,
        transform: { x: 0, y: r.range(-0.12, 0), rotation: r.range(-0.12, 0.12), scale: 1, blur: 0 },
        shape: { scale: r.range(1.8, 2.6), octaves: 7, gain: 0.52, warp: r.range(0.15, 0.3), stages: 2, speed: r.range(0.01, 0.03) * tempo, level: 0.5, contrast: 1.4, relief: r.range(1, 1.8), bias: -r.range(1.2, 1.8), biasAngle: 1.571, seed: r.int(0, 99) },
        shade: litParams(r, { surface: 1.3, ambient: 0.45, lightTint: 0.4, bevel: 0.05, depth: 1.2, volume: 0, texture: 0.35, texScale: 26, specular: 0.5, gloss: 20,
          edge: 1.4, edgeWidth: 0.01, rimVar: 0.7, rimHot: 0.9, bands: 0, glowSamples: 0, emission: 1.1, inner: 0.08, outer: 0.1, bounce: 0.45, shadow: 0, flow: 0 }),
      });
      layers.push(ridge);
      lights = [makeLight({ name: 'Brillo del borde', x: focus.x * 0.4, y: 0.25, radius: 0.9, aspect: 0.45, intensity: 1.6, color: hsl(p.hues[2] ?? p.hues[0], 0.9, 0.75), height: 0.6, orbit: 0.25, speed: 0.12 * tempo })];
    } else if (variant === 'pulso') {
      const ring = makeLayer('field', 'glow', {
        name: 'Anillo fractal', palette: ramp(p, 0, r), warp: still,
        shape: { scale: r.range(2.6, 3.6), octaves: 5, gain: 0.55, warp: r.range(0.25, 0.45), stages: 1, speed: 0.2 * tempo, level: 0.5, contrast: 1, relief: 0, bias: -r.range(1.8, 2.6), biasAngle: 1.571, seed: r.int(0, 99), biasShape: 1 },
        shade: { intensity: 1.5, core: 1.3, fill: 0, halo: 0.45, edge: 0, flow: 0.15, falloff: 2 },
        chroma: { amount: r.range(0.25, 0.5), spectral: 0 }, color: { mode: r.chance(0.6) ? 'cosine' : 'ramp', freq: 1, spread: 0.33 },
      });
      layers.push(ring);
      const loop = { speed: +(r.range(0.25, 0.4) * tempo).toFixed(3), phase: 0, ease: r.pick(['outQuart', 'outExpo'] as const), hold: 0.15, loop: true };
      anims[`${ring.id}.transform.scale`] = { min: 0.2, max: 1.7, ...loop };
      anims[`${ring.id}.opacity`] = { min: 1, max: 0, ...loop, ease: 'linear' };
    } else {
      sky.shape.params.stages = 2; sky.shape.params.contrast = 2.2; sky.color = { mode: 'cosine', freq: r.range(0.6, 1.2), spread: r.range(0.08, 0.2) };
    }
  }

  if (kind === 'seda' || kind === 'claro') {
    const big = makeLayer('ribbon', 'silk', {
      name: 'Pliegue', palette: ramp(p, 0, r),
      shape: { count: r.int(1, 2), width: r.range(0.14, 0.3), frequency: r.range(0.8, 1.4), amplitude: r.range(0.18, 0.3), spread: r.range(0, 0.14), twist: r.range(0.75, 0.95), speed: r.range(0.1, 0.18) * tempo, seed: r.int(0, 99) },
      shade: { light: r.range(0.5, 1.4), sheen: r.range(0.9, 1.4), gloss: r.range(14, 28), shadow: dark ? r.range(0.7, 0.9) : r.range(0.35, 0.55), rim: r.range(0.35, 0.9), opacity: dark ? r.range(0.85, 1) : r.range(0.55, 0.8), flow: r.range(0.03, 0.08) },
      transform: { x: focus.x * 0.6, y: focus.y * 0.3, rotation: r.range(0.25, 0.55) * r.pick([-1, 1]), scale: 1, blur: 0.003 },
    });
    layers.push(big);
    if (r.chance(0.6)) layers.push(makeLayer('ribbon', kind === 'claro' ? 'solid' : 'silk', {
      name: kind === 'claro' ? 'Líneas finas' : 'Pliegue claro', palette: ramp(p, 1, r),
      shape: kind === 'claro'
        ? { count: r.int(3, 6), width: r.range(0.003, 0.005), frequency: big.shape.params.frequency * 1.03, amplitude: big.shape.params.amplitude, spread: r.range(0.02, 0.035), twist: 0.2, speed: big.shape.params.speed * 1.1, seed: big.shape.params.seed }
        : { count: 1, width: r.range(0.1, 0.18), frequency: r.range(1, 1.5), amplitude: r.range(0.15, 0.25), spread: 0, twist: r.range(0.8, 0.95), speed: r.range(0.12, 0.2) * tempo, seed: r.int(0, 99) },
      shade: kind === 'claro' ? { shading: 0, sheen: 0, opacity: 0.55, flow: 0.05 } : { light: r.range(0.7, 1.3), sheen: r.range(1, 1.5), gloss: 22, shadow: 0.8, rim: 0.5, opacity: 0.85, flow: 0.06 },
      transform: { x: big.transform.x + r.range(0.05, 0.15), y: big.transform.y - r.range(0.05, 0.15), rotation: big.transform.rotation + r.range(-0.15, 0.15), scale: 1, blur: 0.002 },
    }));
    anims[`${big.id}.shape.twist`] = anim(r, 0.55, 0.95, tempo, 'apple');
    if (r.chance(0.5)) lights = [sweep(r, tempo)];
  }

  if (kind === 'vidrio') {
    if (r.chance(0.6)) layers.push(makeLayer('ribbon', 'glow', {
      name: 'Luz detrás', palette: ramp(p, 1, r), opacity: 0.8,
      shape: { count: 2, width: r.range(0.06, 0.12), frequency: r.range(1, 1.6), amplitude: 0.2, spread: 0.12, twist: 0.7, speed: 0.15 * tempo, seed: r.int(0, 99) },
      shade: { intensity: 0.9, core: 0.6, fill: 0.3, halo: 0.6, edge: 0.8, flow: 0.05 },
      transform: { x: 0, y: 0, rotation: r.range(-0.4, 0.4), scale: 1, blur: 0.004 },
    }));
    const orbs = makeLayer('orb', 'glass', {
      name: 'Esferas', palette: [hsl(p.hues[0], 0.25, 0.12), hsl(p.hues[0], 0.25, 0.65), '#ffffff'], warp: still,
      shape: { count: r.int(2, 4), radius: r.range(0.2, 0.3), spacing: r.range(0.26, 0.36), falloff: r.range(0.75, 0.95), float: r.range(0.01, 0.03), speed: r.range(0.3, 0.5) * tempo },
      shade: { transparency: r.range(0.35, 0.6), refraction: r.range(0.1, 0.2), fresnel: r.range(1.4, 2.1), highlight: r.range(0.8, 1.2), iridescence: r.range(0, 0.4), tint: r.range(0.05, 0.25), flow: 0.02 },
      transform: { x: focus.x, y: focus.y * 0.4, rotation: r.range(-0.3, 0.3), scale: 1, blur: 0 },
    });
    layers.push(orbs);
    lights = [sweep(r, tempo)];
    anims[`${orbs.id}.shade.iridescence`] = anim(r, 0, 0.5, tempo, 'smooth');
  }

  if (kind === 'volumen') {
    const shapes: ShapeType[] = ['circle', 'box', 'polygon', 'superformula', 'superformula'];
    const t = r.pick(shapes);
    const main = makeLayer(t, 'lit', {
      name: SHAPES[t].label, palette: ramp(p, 0, r), warp: still,
      shape: t === 'circle' ? { radius: r.range(0.2, 0.32) } : t === 'box' ? { width: r.range(0.4, 0.7), height: r.range(0.26, 0.4), corner: r.range(0.04, 0.12) }
        : t === 'superformula' ? { size: r.range(0.22, 0.3), m: r.int(3, 8), n1: r.range(0.6, 3), n2: r.range(1.5, 5), n3: r.range(1.5, 5) }
          : { sides: r.int(3, 8), radius: r.range(0.22, 0.32), roundness: r.range(0.01, 0.05) },
      shade: litParams(r, t === 'circle' ? { volume: r.range(0.5, 0.9), bevel: r.range(0, 0.03) } : {}),
      transform: { x: focus.x, y: focus.y * 0.5, rotation: t === 'polygon' ? r.range(-0.3, 0.3) : 0, scale: 1, blur: 0 },
    });
    layers.push(main);
    if (r.chance(0.35)) main.stack = { ...main.stack, count: r.int(3, 6), dx: r.range(-0.02, 0.02), dy: r.range(-0.02, 0.02), scale: r.range(1.03, 1.08), rotate: r.range(-0.08, 0.08), fade: r.range(0.55, 0.7), hue: r.range(-0.4, 0.4), irid: r.chance(0.6) ? r.range(0.3, 0.6) : 0 };
    if (r.chance(0.5) && t !== 'superformula') {
      const to = r.pick(shapes.filter(s => s !== t && s !== 'superformula'));
      main.morph = { to, params: to === 'circle' ? { radius: r.range(0.18, 0.26) } : to === 'box' ? { width: 0.45, height: 0.3, corner: 0.08 } : { sides: r.int(3, 6), radius: 0.28, roundness: 0.03 }, amount: 0 };
      anims[`${main.id}.morph.amount`] = anim(r, 0, 1, tempo, 'apple');
    } else {
      anims[`${main.id}.transform.rotation`] = anim(r, -0.35, 0.35, tempo, 'spring');
    }
    lights = lightsAround(r, p, { x: main.transform.x, y: main.transform.y }, r.int(2, 3), tempo);
  }

  if (kind === 'liquido') {
    const drops = makeLayer('orb', 'lit', {
      name: 'Gotas', palette: ramp(p, 0, r), warp: still, fusion: { copies: true, smooth: r.range(0.08, 0.14) },
      shape: { count: r.int(3, 5), radius: r.range(0.11, 0.16), spacing: 0.2, falloff: r.range(0.85, 1), float: r.range(0.02, 0.05), speed: r.range(0.4, 0.7) * tempo },
      shade: litParams(r, { volume: 0, bevel: 0, texture: 0 }),
      transform: { x: focus.x * 0.6, y: 0, rotation: r.range(-0.25, 0.25), scale: 1, blur: 0 },
    });
    layers.push(drops);
    anims[`${drops.id}.shape.spacing`] = anim(r, 0.1, 0.3, tempo, 'spring');
    lights = [...lightsAround(r, p, { x: drops.transform.x, y: 0 }, 2, tempo), sweep(r, tempo)];
  }

  if (kind === 'simbolo') {
    const g = makeGroup({ name: 'Pétalos', count: r.int(5, 10), mode: 'radial', spin: r.range(0.06, 0.16) * tempo * r.pick([-1, 1]), x: focus.x * 0.5, y: 0 });
    groups.push(g);
    const petalShape = r.pick(['box', 'polygon'] as const);
    const petal = makeLayer(petalShape, 'lit', {
      name: 'Pétalo', palette: ramp(p, 0, r), group: g.id, warp: still,
      shape: petalShape === 'box' ? { width: r.range(0.14, 0.22), height: r.range(0.05, 0.08), corner: 0.03 } : { sides: r.int(3, 5), radius: r.range(0.06, 0.09), roundness: 0.015 },
      shade: litParams(r, { volume: r.range(0.1, 0.4), shadowDist: 0.025 }),
      transform: { x: r.range(0.2, 0.3), y: 0, rotation: 0, scale: 1, blur: 0 },
    });
    const core = makeLayer('circle', 'lit', {
      name: 'Centro', palette: ramp(p, 1, r), warp: still,
      shape: { radius: r.range(0.06, 0.1) }, shade: litParams(r, { volume: 0.85, texture: r.range(0.2, 0.5), texScale: 50 }),
      transform: { x: g.x, y: g.y, rotation: 0, scale: 1, blur: 0 },
    });
    layers.push(petal, core);
    anims[`${petal.id}.${petalShape === 'box' ? 'shape.width' : 'shape.radius'}`] = petalShape === 'box' ? anim(r, 0.12, 0.24, tempo, 'spring') : anim(r, 0.05, 0.1, tempo, 'spring');
    lights = lightsAround(r, p, { x: g.x, y: 0 }, 2, tempo);
  }

  const label = ARCHETYPES.find(a => a.id === kind)!.label;
  return {
    shadex: '0.1', name: `${label} · ${seed}`, speed: 1, aspect, radius: 22,
    background: background(p, r, display), lights: lights.slice(0, MAX_LIGHTS),
    field: { warp: r.chance(0.6) ? +r.range(0.015, 0.04).toFixed(3) : 0, detail: +r.range(0, 0.3).toFixed(2), speed: +r.range(0.6, 1.2).toFixed(2) },
    groups, layers, anims, finish: { ...finishFor(dark, r), ...(display ? { linear: 0, exposure: 1.2, vignette: 0, tonemap: 0.9 } : {}), ...(kind === 'cosmos' ? { tonemap: 1, tonemapMode: r.pick([1, 2, 3]) } : {}), ...(kind === 'viaje' ? { linear: 0, tonemap: 0.3, vignette: 0.15, grain: 0.06, contrast: 1.02 } : {}) },
    meta: { seed, archetype: kind },
  };
}

/* mutation: explore around a scene without breaking it ---------------------------------- */
/**
 * Nudges every numeric parameter inside its safe range (amount 0..1 = share of the range),
 * sometimes rotates the palette a little, re-rolls light positions and animation tempo.
 * Structure (layers, shapes, materials, symbols) is kept: the result is recognisably related.
 */
function mutateBase(src: Scene, seed = newSeed(), amount = 0.25): Scene {
  const r = rng(seed);
  const s = clone(src);
  const nudge = (bag: Record<string, number>, defs: { key: string; min: number; max: number; int?: boolean; safe?: [number, number]; options?: string[] }[]) => {
    for (const d of defs) {
      if (d.options) continue; // modes are structure, not values
      if (d.key === 'count' && r.chance(0.7)) continue;
      const [a, b] = d.safe ?? [d.min, d.max];
      const v = (bag[d.key] ?? (a + b) / 2) + (b - a) * r.range(-amount, amount);
      const c = Math.min(d.max, Math.max(d.min, v));
      bag[d.key] = d.int ? Math.round(c) : +c.toFixed(4);
    }
  };
  const shift = r.chance(0.5) ? r.range(-25, 25) * amount * 2 : 0;
  for (const l of s.layers) {
    if (l.shape.type === 'escena') {
      // scenes are tuned instruments: relative nudges, never jumps across a whole range
      for (const d of SHAPES.escena.params) {
        if (d.options || d.int) continue;
        const v = l.shape.params[d.key];
        if (typeof v === 'number' && r.chance(0.5)) l.shape.params[d.key] = +Math.min(d.max, Math.max(d.min, v * (1 + r.range(-amount, amount) * 0.5))).toFixed(4);
      }
      const ep = parseEscena(l.shape.program);
      if (ep) l.shape.program = JSON.stringify({ ...ep, forma: nudgeProgram(ep.forma, r, amount * 0.5) });
    } else nudge(l.shape.params, SHAPES[l.shape.type].params);
    if (l.shape.type === 'forma') { const pr = parseProgram(l.shape.program); if (pr) l.shape.program = JSON.stringify(mutateProgram(pr, r, amount)); }
    nudge(l.shade.params, SHADES[l.shade.type].params);
    l.transform.x += r.range(-0.08, 0.08) * amount * 2;
    l.transform.y += r.range(-0.06, 0.06) * amount * 2;
    l.transform.rotation += r.range(-0.25, 0.25) * amount * 2;
    if (shift) l.shade.palette = l.shade.palette.map(c => rotateHue(c, shift)) as [Hex, Hex, Hex];
  }
  if (shift) {
    s.background.base = rotateHue(s.background.base, shift);
    for (const pt of s.background.points) pt.color = rotateHue(pt.color, shift);
  }
  for (const li of s.lights) {
    if (li.kind === 'sweep') { li.rotation += r.range(-0.3, 0.3) * amount; continue; }
    li.x += r.range(-0.15, 0.15) * amount * 2;
    li.y += r.range(-0.12, 0.12) * amount * 2;
    li.phase = r.range(0, 6.28);
    if (shift) li.color = rotateHue(li.color, shift);
  }
  for (const g of s.groups) { g.spin *= r.range(0.7, 1.3); if (r.chance(0.3 * amount * 2)) g.count = Math.min(12, Math.max(3, g.count + r.pick([-1, 1]))); }
  const tempo = r.range(1 - amount, 1 + amount);
  for (const a of Object.values(s.anims)) { a.speed = +(a.speed * tempo).toFixed(3); a.phase = +r.range(0, 1).toFixed(3); }
  const parent = src.meta?.seed ?? 'manual';
  s.meta = { ...src.meta, seed, parent };
  s.name = `${src.name.replace(/ · [a-z0-9]+(?: › [a-z0-9]+)*$/, '')} · ${parent} › ${seed}`;
  return s;
}

function rotateHue(hex: string, deg: number): Hex {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16), rr = (n >> 16) / 255, gg = ((n >> 8) & 255) / 255, bb = (n & 255) / 255;
  const max = Math.max(rr, gg, bb), min = Math.min(rr, gg, bb), l = (max + min) / 2, d = max - min;
  if (d < 1e-6) return hex;
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = max === rr ? ((gg - bb) / d) % 6 : max === gg ? (bb - rr) / d + 2 : (rr - gg) / d + 4;
  h *= 60;
  return hsl(h + deg, s, l);
}


/* ---------------------------------------------------------------------------------------------
 * Crisol: hybrids. Layers are drawn from different families and wired with influences, so each
 * one reads what lies beneath it and lets it bend its space, time, colour, mask or a parameter.
 * ------------------------------------------------------------------------------------------- */

/** relative GPU cost of a layer (the budget keeps hybrids playable on phones) */
const cost = (l: Layer) => sceneCost({ layers: [l] } as Scene);   // calibrated against measured timings
/** covers the whole frame (so a normal blend on top would hide what is beneath) */
const fullFrame = (l: Layer) => l.shape.type === 'accum'
  || (l.shape.type === 'weave' && Math.round(l.shape.params.coverage ?? 0) === 0)
  || (l.shape.type === 'field' && (l.shape.params.level ?? 0) < -0.5);

// textures fill the frame and fuse; objects sit on top. Hybrids are built mostly from textures
/** taste the generator follows (null = neutral). Set by the editor from what the person chooses. */
let taste: Taste | null = null;
export function setTaste(t: Taste | null) { taste = t; }
/** weighted pick by trait */
function wpick<T>(r: Rng, xs: readonly T[], trait: (x: T) => string): T {
  const w = xs.map(x => traitWeight(taste, trait(x)));
  let u = r() * w.reduce((a, v) => a + v, 0);
  for (let i = 0; i < xs.length; i++) { u -= w[i]; if (u <= 0) return xs[i]; }
  return xs[xs.length - 1];
}
/** weighted shuffle without replacement (Efraimidis–Spirakis): liked traits tend to come first */
function wshuffle<T>(r: Rng, xs: readonly T[], trait: (x: T) => string): T[] {
  if (!taste) return shuffle(r, xs);   // neutral: exactly the old order, so seeds keep reproducing
  return xs.map(x => ({ x, k: Math.pow(Math.max(r(), 1e-9), 1 / traitWeight(taste, trait(x))) })).sort((a, b) => b.k - a.k).map(o => o.x);
}

/** response curve from its own stream (seeded by what was already drawn), so older seeds still reproduce */
function curvePick(target: string, amount: number): InflCurve {
  const rc = rng(`curve:${target}:${amount.toFixed(4)}`);
  return rc.chance(0.35) ? wpick(rc, INFL_CURVES.slice(1) as InflCurve[], c => `curve:${c}`) : 'lineal';
}

/** seeded Fisher–Yates: the same seed gives the same order in every JS engine (a random sort comparator does not) */
function shuffle<T>(r: Rng, xs: readonly T[]): T[] { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const TEXTURES: Archetype[] = ['viaje', 'tejido', 'cosmos', 'fibras', 'liquido', 'seda', 'tejido', 'viaje'];
const OBJECTS: Archetype[] = ['objeto3d', 'orbe', 'luz', 'vidrio', 'volumen', 'simbolo'];

export function randomInfluence(r: Rng, layer: Layer, first: boolean): Influence {
  const numeric = SHAPES[layer.shape.type].params.filter(d => !d.options && !d.int && d.max > d.min);
  // the first influence is always structural (it reshapes the layer); the second may colour or cut it
  const targets: InflTarget[] = first ? ['warp', 'remap', 'remap', 'time', 'param', 'param'] : ['tint', 'tint', 'mask', 'mask', 'scale', 'warp', 'param'];
  let target = wpick(r, targets, t => `target:${t}`);
  if (target === 'param' && !numeric.length) target = 'warp';
  const sign = r.chance(0.5) ? 1 : -1;
  const amount = {
    warp: r.range(1.2, 4) * sign, remap: r.range(0.3, 1.2) * sign, time: r.range(0.6, 2.5) * sign, scale: r.range(0.3, 0.9) * sign,
    tint: r.range(0.3, 1.2) * sign, mask: r.range(0.6, 1) * (r.chance(0.75) ? 1 : -1), param: r.range(0.12, 0.45) * sign,
  }[target];
  return {
    source: first || r.chance(0.65) ? 'below' : 'scene',
    channel: wpick(r, ['luz', 'luz', 'tono', 'relieve', 'cobertura'] as InflChannel[], c => `channel:${c}`),
    target, param: target === 'param' ? r.pick(numeric).key : undefined, amount: +amount.toFixed(3),
    // most influences answer linearly; a third get a shaped response (threshold, pulse, waves, steps…)
    curve: curvePick(target, amount),
  };
}

/** a layer to borrow from a generated scene: the main one, not a sprinkle of particles */
function mainLayer(r: Rng, sc: Scene): Layer {
  const pool = sc.layers.filter(l => l.visible && l.shape.type !== 'particles');
  return r.pick(pool.length ? pool : sc.layers);
}

function adopt(src: Scene, l: Layer, anims: Scene['anims']) {
  const nl = clone(l); nl.id = newId(); nl.group = null;
  if (nl.mask) nl.mask.source = null as unknown as string;
  if (nl.fusion) nl.fusion.with = null as unknown as string;
  for (const [k, a] of Object.entries(src.anims ?? {})) if (k.startsWith(l.id + '.')) anims[nl.id + k.slice(l.id.length)] = { ...a };
  return nl;
}

/** wire a borrowed layer on top of what is already there */
function wire(r: Rng, l: Layer, below: Layer[]) {
  if (below.some(fullFrame) && fullFrame(l)) {
    l.blend = r.pick(['screen', 'add', 'multiply', 'screen'] as const);
    l.opacity = +r.range(0.45, 0.85).toFixed(2);
  } else if (r.chance(0.4)) l.blend = r.pick(['screen', 'add', 'normal'] as const);
  const n = r.chance(0.45) ? 2 : 1;
  l.influences = Array.from({ length: n }, (_, k) => randomInfluence(r, l, k === 0));
}

export function crucible(seed = newSeed(), withForms = true): Scene {
  const r = rng('crisol:' + seed);
  const nLayers = r.pick([2, 3, 3, 3]);
  const tex = wshuffle(r, TEXTURES, a => `arch:${a}`), obj = wshuffle(r, OBJECTS, a => `arch:${a}`);
  // procedural forms join as objects from their own stream, so older seeds keep their layers otherwise
  if (withForms && rng('crisol-forma:' + seed).chance(0.45 * traitWeight(taste, 'arch:forma'))) obj.unshift('forma');
  // ground and middle from textures; the top is an object 40% of the time
  const fams = [...new Set([tex[0], tex[1], ...(r.chance(0.4) ? [obj[0]] : []), ...tex.slice(2), ...obj])];
  const sources: Scene[] = [];
  const layers: Layer[] = [];
  const anims: Scene['anims'] = {};
  let budget = COST_BUDGET;
  for (const fam of fams) {
    if (layers.length >= nLayers) break;
    const sc = generate(`${seed}:${fam}`, fam);
    const l = mainLayer(r, sc);
    const c = cost(l);
    if (c > budget || (c >= COST_BUDGET * 0.5 && layers.some(x => cost(x) >= COST_BUDGET * 0.5))) continue;   // one heavy layer at most
    if (OBJECTS.includes(fam) && layers.some(x => !fullFrame(x) && x.shape.type !== 'weave')) continue;   // one object at most
    budget -= c;
    sources.push(sc);
    layers.push(adopt(sc, l, anims));
  }
  // the most frame-filling layer goes to the bottom: it is the ground the others read
  layers.sort((a, b) => Number(fullFrame(b)) - Number(fullFrame(a)) || cost(b) - cost(a));
  layers.forEach((l, i) => { if (i > 0) wire(r, l, layers.slice(0, i)); });
  // half the time the hybrid speaks one colour language
  if (r.chance(0.5)) { const pal = r.pick(layers).shade.palette; for (const l of layers) if (r.chance(0.7)) l.shade.palette = [...pal] as Layer['shade']['palette']; }
  const base = sources[0];
  const lights = sources.flatMap(s => s.lights ?? []).slice(0, Math.min(MAX_LIGHTS, 4)).map(l => ({ ...l, id: newId() }));
  return {
    ...clone(base), name: `Crisol · ${seed}`, layers, anims, lights, groups: [],
    meta: { ...(base.meta ?? {}), archetype: 'crisol', seed },
  } as Scene;
}

/** cross the current scene with another one: a few of its layers come in on top and read what is there */
export function cross(a: Scene, b: Scene, seed = newSeed()): Scene {
  const r = rng('cruce:' + seed);
  const out = clone(a);
  out.anims = { ...(a.anims ?? {}) };
  const take = shuffle(r, b.layers.filter(l => l.visible)).slice(0, r.pick([1, 1, 2]));
  let budget = COST_BUDGET - out.layers.reduce((s, l) => s + cost(l), 0);
  for (const l of take) {
    if (cost(l) > budget) continue;
    budget -= cost(l);
    const nl = adopt(b, l, out.anims);
    wire(r, nl, out.layers);
    out.layers.push(nl);
  }
  if (out.layers.length === a.layers.length) {
    // nothing affordable fits on top: swap one of the upper layers for one of the other scene's
    const pool = b.layers.filter(l => l.visible);
    const up = out.layers.map((_, i) => i).filter(i => i > 0);
    const at = up.length ? r.pick(up) : -1;
    const incoming = pool.length ? r.pick(pool) : null;
    if (at >= 0 && incoming) {
      const freed = cost(out.layers[at]);
      if (cost(incoming) <= budget + freed) {
        for (const k of Object.keys(out.anims)) if (k.startsWith(out.layers[at].id + '.')) delete out.anims[k];
        const nl = adopt(b, incoming, out.anims);
        wire(r, nl, out.layers.slice(0, at));
        out.layers[at] = nl;
      }
    }
  }
  // and the wiring of the rest is shaken a little every time, so no two crosses look alike
  out.layers.forEach((l, i) => { if (i > 0 && r.chance(0.5)) l.influences = [randomInfluence(r, l, true), ...(r.chance(0.4) ? [randomInfluence(r, l, false)] : [])]; });
  out.name = `${a.name} × ${b.name}`.slice(0, 80);
  out.meta = { ...(out.meta ?? {}), seed };
  return out;
}

/** variation that also reaches the wiring: influence amounts drift, and now and then one is rewired */
export function mutate(src: Scene, seed = newSeed(), amount = 0.25): Scene {
  const out = mutateBase(src, seed, amount);
  const r = rng('mut-infl:' + seed);
  out.layers.forEach((l, i) => {
    if (!l.influences?.length) { if (i > 0 && src.meta?.archetype === 'crisol' && r.chance(amount)) l.influences = [randomInfluence(r, l, true)]; return; }
    l.influences = l.influences.map((inf, k) => r.chance(amount * 0.6) ? randomInfluence(r, l, k === 0)
      : { ...inf, amount: +(inf.amount * (1 + (r() - 0.5) * amount * 2.5)).toFixed(3) });
  });
  return out;
}

// a few hybrids worth keeping, as templates (the seed reproduces them exactly)
for (const [key, seed, label] of [
  ['crisol1', 'hd', 'Crisol · Escamas en marea'],
  ['crisol2', 'h10o7', 'Crisol · Corredor de bloques'],
  ['crisol3', 'h16s6', 'Crisol · Cristal tallado'],
  ['crisol4', 'h1cw5', 'Crisol · Túnel de membranas'],
] as const) {
  // frozen: neutral taste and linear responses, so the template looks the same for everyone, forever
  PRESETS[key] = () => {
    const keep = taste; taste = null;
    try { const sc = crucible(seed, false); for (const l of sc.layers) for (const i of l.influences ?? []) delete i.curve; return { ...sc, name: label }; }
    finally { taste = keep; }
  };
  PRESET_LABELS[key] = label;
}


/* ---------------------------------------------------------------------------------------------
 * Evolution: breed two parents. The child takes the ground of one, upper layers from both (with
 * their wiring), a palette from either or a blend of both, and a little mutation on top.
 * ------------------------------------------------------------------------------------------- */
const mixHex = (a: string, b: string, t: number) => {
  const pa = parseInt(a.slice(1, 7), 16), pb = parseInt(b.slice(1, 7), 16);
  const ch = (sh: number) => Math.round(((pa >> sh) & 255) * (1 - t) + ((pb >> sh) & 255) * t);
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}` as Hex;
};

export function breed(a: Scene, b: Scene, seed = newSeed(), generation = 1): Scene {
  const r = rng('cria:' + seed);
  const [ground, other] = r.chance(0.5) ? [a, b] : [b, a];
  const anims: Scene['anims'] = {};
  const idMap = new Map<string, string>();
  const take = (src: Scene, l: Layer) => { const nl = adopt(src, l, anims); idMap.set(l.id, nl.id); nl.influences = (l.influences ?? []).map(i => ({ ...i })); return nl; };
  const base = ground.layers.find(l => l.visible) ?? ground.layers[0];
  const layers: Layer[] = [take(ground, base)];
  // upper layers from both parents, interleaved, within the budget
  const pool = shuffle(r, [
    ...ground.layers.filter(l => l.visible && l !== base).map(l => [ground, l] as const),
    ...other.layers.filter(l => l.visible).map(l => [other, l] as const),
  ]);
  let budget = COST_BUDGET - cost(layers[0]);
  const want = r.pick([1, 2, 2, 3]);
  for (const [src, l] of pool) {
    if (layers.length > want) break;
    if (cost(l) > budget) continue;
    budget -= cost(l);
    layers.push(take(src, l));
  }
  // rewire: sources that pointed at layers the child does not have read the layer below instead; some mutate
  layers.forEach((l, i) => {
    if (i === 0) { l.influences = []; return; }
    l.influences = (l.influences ?? []).map((inf, k) => {
      if (r.chance(0.2)) return randomInfluence(r, l, k === 0);
      const from = inf.from ? idMap.get(inf.from) : undefined;
      const ok = from && layers.slice(0, i).some(x => x.id === from);
      return { ...inf, from: ok ? from : undefined, source: inf.source === 'layer' && !ok ? 'below' : inf.source, amount: +(inf.amount * (0.8 + r() * 0.4)).toFixed(3) };
    });
    if (!l.influences.length) l.influences = [randomInfluence(r, l, true)];
  });
  // colour: one parent's, the other's, or both blended
  const pa = a.layers[0]?.shade.palette, pb = b.layers[0]?.shade.palette;
  const roll = r();
  if (pa && pb && roll < 0.25) { const blend = pa.map((c, i) => mixHex(c, pb[i] ?? c, 0.5)) as Layer['shade']['palette']; for (const l of layers) if (r.chance(0.7)) l.shade.palette = [...blend] as Layer['shade']['palette']; }
  else if (roll < 0.5) { const pal = r.pick(layers).shade.palette; for (const l of layers) if (r.chance(0.6)) l.shade.palette = [...pal] as Layer['shade']['palette']; }
  const child: Scene = {
    ...clone(ground), layers, anims, groups: [],
    lights: [...(ground.lights ?? []), ...(other.lights ?? [])].slice(0, Math.min(MAX_LIGHTS, 4)).map(l => ({ ...l, id: newId() })),
    name: `Generación ${generation} · ${seed}`,
    meta: { ...(ground.meta ?? {}), archetype: 'crisol', seed },
  } as Scene;
  // a little mutation on top, unless it pushes the child past the budget (e.g. waking an expensive extra)
  const mutated = mutate(child, seed, 0.12);
  const out = sceneCost(mutated) <= COST_BUDGET * 1.1 ? mutated : child;
  while (out.layers.length > 1 && sceneCost(out) > COST_BUDGET * 1.1) {
    const gone = out.layers.pop()!;
    for (const l of out.layers) l.influences = (l.influences ?? []).map(i => i.from === gone.id ? { ...i, from: undefined, source: 'below' as const } : i);
  }
  out.name = `Generación ${generation} · ${seed}`;
  return out;
}


/* ---------------------------------------------------------------------------------------------
 * Forma procedural: every seed writes a new program of engine operators (see engine/program.ts)
 * and dresses it: reading (solid, cut, halo), material with its own randomised settings, camera,
 * colour coordinate, lights, sometimes an aura of the same program and a ground borrowed from
 * a texture archetype.
 * ------------------------------------------------------------------------------------------- */
const sigHex = (sig: number[]) => { let o = ''; for (let i = 0; i < sig.length; i += 4) o += ((sig[i] << 3) | (sig[i + 1] << 2) | (sig[i + 2] << 1) | sig[i + 3]).toString(16); return o; };
export const sigBits = (hex: string) => [...hex].flatMap(c => { const v = parseInt(c, 16); return [(v >> 3) & 1, (v >> 2) & 1, (v >> 1) & 1, v & 1]; });
/** shade settings drawn inside their safe ranges, over a curated base */
function shadeFor(r: Rng, type: Layer['shade']['type'], base: Record<string, number>, spread: number): Record<string, number> {
  const out: Record<string, number> = { ...base };
  for (const d of SHADES[type].params) {
    if (d.options || d.key === 'opacity' || d.key === 'glowSamples') continue;
    if (!r.chance(spread)) continue;
    const [a, b] = d.safe ?? [d.min, d.max];
    out[d.key] = d.int ? r.int(a, b) : +r.range(a, b).toFixed(4);
  }
  return out;
}
const PROGRAM_NAMES: Record<string, string> = {
  'dom.polar': 'Corona', 'dom.torcer': 'Torsión', 'dom.doblar': 'Arco', 'dom.plegar': 'Pliegue', 'dom.espejo': 'Simetría', 'dom.repetir': 'Retícula',
  'dom.girar': 'Giro', 'dom.ondular': 'Ondulación', 'def.desplazar': 'Erosión', 'def.capas': 'Cebolla', 'def.cascara': 'Cáscara', 'comb.pulso': 'Latido',
  'comb.mezcla': 'Híbrido', 'comb.resta': 'Talla', 'comb.union': 'Fusión', 'comb.interseccion': 'Cruce', 'viaje.geometria': 'Viaje',
};
function formTitle(n: ProgNode): string {
  const seen: string[] = [];
  const walk = (m: ProgNode) => { if (PROGRAM_NAMES[m.op] && !seen.includes(PROGRAM_NAMES[m.op])) seen.push(PROGRAM_NAMES[m.op]); (m.k ?? []).forEach(walk); };
  walk(n);
  return seen.slice(0, 2).join(' y ') || 'Forma';
}

export function formScene(seed = newSeed()): Scene {
  const r = rng('forma:' + seed);
  const tempo = r.range(0.7, 1.3);
  const p = harmony(r, true);
  const focus = third(r, 1.6);
  const gen = randomProgram(r, { depth: r.pick([[2, 3], [2, 4], [3, 4], [3, 5]] as [number, number][]) });
  const reading = wpick(r, [0, 0, 0, 0, 0, 1, 1, 2], v => `forma:read:${v}`);
  const mats: Layer['shade']['type'][] = reading === 0 ? ['holo', 'silk', 'glass', 'glow', 'solid', 'holo', 'silk'] : reading === 1 ? ['lit', 'solid', 'silk', 'holo', 'glow'] : ['glow'];
  const mat = wpick(r, mats, m => `shade:${m}`);
  const base: Record<string, Record<string, number>> = {
    holo: { flow: 0.05, base: r.range(0.15, 0.4), film: r.range(0.6, 0.9), thickness: r.range(0.9, 2), bands: r.range(0.2, 0.55), bandFreq: r.range(6, 14), bandAngle: r.range(0, 6.28), sparkle: r.range(0.2, 0.6), sparkleSize: r.range(0.004, 0.008), gloss: r.range(0.8, 1.3), opacity: 1 },
    silk: { light: r.range(0, 6.28), sheen: r.range(0.8, 1.3), gloss: r.range(20, 50), shadow: 0.8, rim: r.range(0.6, 1), opacity: 1, flow: 0.05 },
    glass: { flow: 0, transparency: r.range(0.25, 0.5), refraction: r.range(0.15, 0.32), fresnel: 1, highlight: 1.4, iridescence: r.range(0.1, 0.4), tint: r.range(0.1, 0.3), dispersion: r.range(0.3, 1) },
    glow: reading === 2 ? { intensity: r.range(1, 1.6), core: r.range(0.3, 0.8), fill: r.range(0.5, 0.9), halo: r.range(0.3, 0.8), edge: 0.1, flow: r.range(0, 0.15), falloff: r.int(0, 1) }
      : { intensity: r.range(1, 1.5), core: r.range(0.3, 0.7), fill: r.range(0.6, 0.95), halo: r.range(0.1, 0.4), edge: r.range(0.1, 0.5), flow: 0, falloff: 0 },
    lit: litParams(r, { volume: r.range(0.3, 0.9), glowSamples: 0 }),
    solid: { shading: r.range(0.4, 0.9), sheen: r.range(0.1, 0.6), opacity: 1 },
  };
  const shade = shadeFor(r, mat, base[mat] ?? {}, reading === 2 ? 0.15 : 0.3);
  const title = formTitle(gen.program);
  const size = reading === 1 ? r.range(0.3, 0.42) : r.range(0.2, 0.3);
  const layers: Layer[] = [];
  const anims: Scene['anims'] = {};
  let lights: Light[] = [];
  const centred = r.chance(0.55);
  const form = makeLayer('forma', mat, {
    name: title, palette: ramp(p, 0, r), warp: still,
    transform: { x: centred ? 0 : focus.x * 0.6, y: centred ? 0 : focus.y * 0.5, rotation: reading === 1 ? r.range(-0.4, 0.4) : 0, scale: 1, blur: 0 },
    shape: {
      reading, size, tint: wpick(r, [0, 0, 1, 2, 3], v => `forma:tint:${v}`), bands: r.range(2, 10),
      yaw: r.range(0, 6.28), pitch: r.range(-0.2, 0.65), spin: r.range(0, 0.35) * tempo * (r.chance(0.5) ? 1 : -1), tumble: r.chance(0.5) ? r.range(0.05, 0.3) : 0,
      fov: r.range(1.8, 2.8), slice: r.range(-0.15, 0.15), drift: r.range(0.05, 0.35), relief: r.range(0.3, 1.4),
      glow: reading === 0 && r.chance(0.25) ? r.range(0.15, 0.6) : 0, steps: Math.min(120, Math.round(72 + gen.info.lip * 10)),
    },
    shade,
  });
  form.shape.program = gen.text;
  // an aura: the same program read as a halo, bigger and behind
  if (reading === 0 && r.chance(0.22)) {
    const aura = makeLayer('forma', 'glow', {
      name: `${title} · aura`, palette: ramp(p, 1, r), warp: still, blend: 'add', opacity: +r.range(0.4, 0.8).toFixed(2),
      transform: { ...form.transform, scale: r.range(1.15, 1.5) },
      shape: { ...form.shape.params, reading: 2, steps: 48, glow: 0.4 },
      shade: { intensity: r.range(0.8, 1.3), core: 0.3, fill: 0.7, halo: 0.6, edge: 0.1, flow: 0.05, falloff: 0 },
    });
    aura.shape.program = gen.text;
    layers.push(aura);
  }
  layers.push(form);
  // a ground borrowed from a texture archetype, quiet enough to keep the form in front
  if (r.chance(0.35)) {
    const fam = r.pick(['cosmos', 'tejido', 'seda', 'viaje', 'cosmos'] as const);
    const sc = generate(`${seed}:fondo`, fam);
    const g = mainLayer(r, sc);
    if (cost(g) + cost(form) < COST_BUDGET) {
      const nl = adopt(sc, g, anims);
      nl.opacity = +r.range(0.35, 0.7).toFixed(2);
      if (r.chance(0.4)) nl.influences = [randomInfluence(r, nl, true)];
      layers.unshift(nl);
    }
  }
  if (mat === 'lit') lights = lightsAround(r, p, { x: form.transform.x, y: form.transform.y }, r.int(2, 3), tempo);
  else if (mat !== 'glow' && mat !== 'solid') lights = [makeLight({ name: 'Barrido', kind: 'sweep', x: 0, y: 0, radius: r.range(0.05, 0.1), rotation: r.range(0.3, 1.2), intensity: r.range(1.2, 1.6), color: '#ffffff', height: 0.5, orbit: 0.9, speed: r.range(0.15, 0.25) * tempo, aspect: r.range(0.4, 0.6) })];
  // slow breathing of one camera or cut parameter
  if (r.chance(0.45)) {
    const key = reading === 1 ? r.pick(['slice', 'relief']) : r.pick(['pitch', 'fov', 'bands']);
    const v = form.shape.params[key];
    const span = key === 'fov' ? 0.4 : key === 'bands' ? 3 : key === 'pitch' ? 0.25 : 0.3;
    anims[`${form.id}.shape.${key}`] = anim(r, v - span / 2, v + span / 2, tempo);
  }
  const dark = true;
  return {
    shadex: '0.1', name: `${title} · ${seed}`, speed: 1, aspect: 1.6, radius: 22,
    background: background(p, r, r.chance(0.3)), lights: lights.slice(0, MAX_LIGHTS),
    field: { warp: 0, detail: +r.range(0, 0.3).toFixed(2), speed: 1 },
    groups: [], layers, anims, finish: finishFor(dark, r),
    meta: { seed, archetype: 'forma', sig: sigHex(gen.info.sig) },
  };
}
export { describeProgram };

/* novelty ------------------------------------------------------------------------------------- */
/** what a scene is made of, as a set of tags (archetype, shapes, materials, readings, operators, hues) */
export const sceneFingerprint = (s: Scene): string[] => traits(s);
/**
 * 0..1: how far a scene is from the closest of the recent ones. Tags are compared with Jaccard; two
 * procedural forms are also compared by their occupancy signatures, so two programs built from the
 * same operators but with different bodies still count as different.
 */
export function noveltyOf(s: Scene, recent: string[][], sigs: number[][]): number {
  const mine = new Set(sceneFingerprint(s));
  let best = 1;
  for (const r of recent) {
    const inter = r.filter(x => mine.has(x)).length, uni = new Set([...r, ...mine]).size;
    best = Math.min(best, 1 - inter / Math.max(uni, 1));
  }
  if (s.meta?.sig && sigs.length) {
    const b = sigBits(s.meta.sig);
    const near = Math.min(...sigs.map(x => hamming(x, b))) / 24;
    best = Math.max(best, Math.min(1, near) * 0.8);   // a body unlike the recent ones is new even with familiar tags
  }
  return best;
}

/* ---------------------------------------------------------------------------------------------
 * Escena programable: the wand assembles a whole traced scene from modules and a program.
 * Five families, each with its own camera, tracer and surface, and every number drawn:
 * tunnels flown along a path, translucent nebulae of folded space, dense fractal gardens,
 * objects in orbit, and glassy bands over a floor.
 * ------------------------------------------------------------------------------------------- */
type PN = ProgNode;
const nd = (op: string, p: Record<string, number | boolean | string> = {}, k: PN[] = []): PN => {
  const q: Record<string, number | boolean | string> = {};
  for (const [key, v] of Object.entries(p)) q[key] = typeof v === 'number' ? +v.toFixed(4) : v;
  return k.length ? { op, p: q, k } : { op, p: q };
};
const sgn = (r: Rng) => (r.chance(0.5) ? 1 : -1);
const randomPath = (r: Rng): PN => r.chance(0.5)
  ? nd('camino.puntos', { rmin: r.range(1.2, 3.2), rmax: r.range(3.4, 6), tramo: r.range(3, 7), semilla: r.int(0, 999) })
  : nd('camino.seno', { ax: r.range(0.4, 2.2), fx: r.range(0.08, 0.45), ay: r.range(0.4, 2.2), fy: r.range(0.08, 0.45), a2: r.chance(0.5) ? r.range(0, 0.8) : 0, f2: r.range(0.4, 1.2), deriva: r.chance(0.4) ? r.range(0.1, 0.6) : 0, vderiva: r.range(0.3, 1) });
function tunnelBody(r: Rng): PN {
  const rad = r.range(0.75, 1.4);
  let body = wpk(r, [
    [() => nd('sdf.tubo', { radio: rad, ondA: r.range(0, 0.12), ondF: r.range(0.8, 3), ondV: r.range(-3, 3), ond2: r.range(0, 0.05) }), 3],
    [() => nd('sdf.tubo', { radio: rad, ondA: r.range(0, 0.08), ondF: r.range(0.8, 3), ondV: r.range(-3, 3), ond2: 0, lados: r.int(3, 8), giroLados: r.chance(0.5) ? r.range(-0.6, 0.6) : 0 }), 2],
  ] as [() => PN, number][], () => '')();
  if (r.chance(0.35)) body = nd('def.desplazar', { amplitud: r.range(0.04, 0.14) }, [body, nd(r.pick(['campo.perlin', 'campo.simplex']), { frecuencia: r.range(1.2, 4), octavas: r.int(1, 3), evolucion: r.range(0, 0.5), desfase: r.range(0, 80) })]);
  else if (r.chance(0.3)) body = nd('def.ondas', { amplitud: r.range(0.02, 0.06), frecuencia: r.range(3, 10) }, [body]);
  return body;
}
function wpk<T>(r: Rng, items: [T, number][], _k: (x: T) => string): T {
  let s = 0; for (const [, w] of items) s += w;
  let x = r() * s;
  for (const [it, w] of items) { x -= w; if (x <= 0) return it; }
  return items[items.length - 1][0];
}
function foldedSpace(r: Rng): PN {
  let leaf = wpk(r, [
    [() => nd('sdf.inversion', { iteraciones: r.int(6, 11), k: r.range(0.15, 0.4), escala: r.range(4, 12) }), 3],
    [() => nd('sdf.kifs', { iteraciones: r.int(8, 14), numerador: r.range(5.5, 7.5), a: r.range(0.45, 0.65), b: r.range(0.18, 0.3), ox: r.range(1.8, 2.6), oy: r.range(3, 4), oz: r.range(2.6, 3.4), ty: r.range(3, 4), escala: r.range(2, 4) }), 1],
    [() => nd('sdf.giroide', { escala: r.range(1.5, 4), grosor: r.range(0.05, 0.2), extension: 50 }), 1],
  ] as [() => PN, number][], () => '')();
  if (r.chance(0.75)) leaf = nd('dom.espiralLog', { torsion: sgn(r) * r.range(0.15, 0.5), giro: sgn(r) * r.range(0.3, 1.2), avance: sgn(r) * r.range(0.3, 1.2), lobulos: r.int(2, 8), ondulacion: r.range(0.2, 0.8), mezclaZ: r.range(0.1, 0.8), desfase: 0.5, porRadio: r.chance(0.6) }, [leaf]);
  if (r.chance(0.8)) leaf = nd('dom.turbulencia', { octavas: r.int(2, 5), frecuencia: r.range(0.4, 0.9), amplitud: r.range(0.3, 0.8), velocidad: r.range(0.2, 0.7), compensar: false }, [leaf]);
  if (r.chance(0.6)) leaf = nd('dom.estirar', { x: 1, y: 1, z: r.range(1.5, 3) }, [leaf]);
  if (r.chance(0.7)) leaf = nd('dom.rotarEje', { ex: 0, ey: 0, ez: 1, angulo: 0, oscila: r.range(0.3, 1.2), velocidad: r.range(0.4, 1.2) }, [leaf]);
  return leaf;
}

/** how much of a fixed orthographic or perspective view a dense fractal fills (CPU, a handful of rays) */
export function denseCoverage(prog: PN, cam: { ox: number; oy: number; dist: number; zoom: number }, steps: number, decay: number): number {
  try {
    const f = buildField(prog), root = f.at(P);
    const fn = toJS(root), trapE = auxOf(root, 'trap'), tr = trapE ? toJS(trapE) : () => 0;
    let lit = 0, n = 0;
    for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) {
      const x = cam.ox + ((i + 0.5) / 5 - 0.5) * 1.6 * cam.zoom, y = cam.oy + ((j + 0.5) / 3 - 0.5) * cam.zoom;
      let g = 0, c = 0;
      for (let k = 0; k < steps; k++) { const z = -cam.dist + g; const d = fn(x, y, z, 1); if (!isFinite(d)) break; g += d; c += Math.pow(Math.max(tr(x, y, z, 1) - g * decay, 0), 1.6); }
      n++; if (0.9 - Math.exp(-c / 3750) > 0.2) lit++;
    }
    return lit / n;
  } catch { return 0; }
}

/* hybrids: geometry, camera, tracer and surface each borrowed from a different family ------------ */
type Built = { node: PN; path?: PN; cam?: Record<string, number> };
const FLY: Record<string, (r: Rng) => Built> = {
  tubo: r => { const path = randomPath(r); return { node: nd('dom.camino', { seguridad: 0.8 }, [tunnelBody(r), path]), path }; },
  burbujas: r => { const path = nd('camino.seno', { ax: r.range(-4, 4), fx: r.range(0.06, 0.16), ay: r.range(-3, 3), fy: r.range(0.06, 0.18), bx: r.range(-2, 2), by: r.range(-2, 2), a2: 0, deriva: 0 });
    return { node: nd('dom.camino', { seguridad: 1 }, [nd('dom.cosenoidal', { a: r.range(0.25, 0.55), b: r.range(0.7, 1.6), factor: 1.25 }, [nd('sdf.esfera', { radio: r.range(0.95, 1.1) })]), path]), path }; },
  truchet: r => ({ node: nd('sdf.truchet3d', { escala: 1, grosor: r.range(0.06, 0.14), potencia: r.pick([2, 4, 8]), semilla: r.int(0, 999) }), cam: { camX: 0, camY: 0, apego: 0 } }),
  reticula: r => ({ node: nd('dom.plieguePlano', { eje: 'y', a: r.range(1.5, 3), c: r.range(1.8, 3.2) }, [nd('dom.cruzAsin', { a: r.range(0.3, 0.8), b: r.range(0.4, 1), amplitud: r.range(0.1, 0.3) }, [nd('sdf.barras', { periodo: r.range(0.8, 1.6), radio: r.range(0.02, 0.06) })])]), cam: { camX: 0.5, camY: 0, apego: 0 } }),
  anillos: r => { const pR = r.range(1.5, 4); return { node: nd('sdf.anillos', { periodoR: pR, cicloR: r.range(0.1, 0.3), periodoZ: r.range(0.5, 1.6), ciclo: r.range(0.4, 0.8), cicloAmp: r.range(0, 0.3), cicloVel: 0.3, sectores: r.int(3, 10), giro: r.range(0.1, 0.5), tope: 0.25 }), cam: { camX: 0, camY: -pR * r.range(0.1, 0.3), apego: 0 } }; },
};
const OBJ: Record<string, (r: Rng) => PN> = {
  poliedro: r => nd('sdf.poliedro', { tipo: r.pick([3, 4, 5]), u: r.range(0, 1), v: r.range(0, 1), w: r.range(0.2, 1), tamano: 1.4, arista: r.range(0.002, 0.02), vertice: r.range(0.01, 0.05), aristas: r.pick(['sí', 'no']) }),
  cupula: r => nd('dom.escalar', { s: 0.6 }, [nd('sdf.geodesica', { subdiv: r.range(1.5, 4), subdivAmp: 0, altura: 2, ondaAltura: r.range(0, 0.3), grosor: r.range(0.1, 1), separacion: r.range(0.005, 0.03), frecOnda: r.range(5, 30), velOnda: r.range(2, 8), redondeo: 0.05, esquina: 0.1 })]),
  forma: r => randomProgram(r, { depth: [2, 3], maxCost: 7000 }).program,
  giroide: r => nd('comb.interseccion', { suavidad: 0.03 }, [nd('sdf.giroide', { escala: r.range(2, 5), grosor: r.range(0.05, 0.2), extension: 3 }), nd('sdf.esfera', { radio: 1.2 })]),
  truchet: r => nd('comb.interseccion', { suavidad: 0.02 }, [nd('dom.escalar', { s: r.range(0.25, 0.5) }, [nd('sdf.truchet3d', { escala: 1, grosor: r.range(0.08, 0.15), potencia: r.pick([2, 4, 8]), semilla: r.int(0, 99) })]), nd('sdf.esfera', { radio: 1.2 })]),
  burbujas: r => nd('comb.interseccion', { suavidad: 0.05 }, [nd('dom.escalar', { s: r.range(0.3, 0.6) }, [nd('dom.cosenoidal', { a: 0.39, b: 1.09, factor: 1.33 }, [nd('sdf.esfera', { radio: 1.025 })])]), nd('sdf.superelipsoide', { radio: 1.2, forma: r.pick([2, 3, 6]) })]),
  barras: r => nd('comb.interseccion', { suavidad: 0.02 }, [nd('dom.escalar', { s: r.range(0.25, 0.5) }, [nd('dom.cruzAsin', { a: 0.5, b: 0.7, amplitud: 0.25 }, [nd('sdf.barras', { periodo: 1, radio: r.range(0.05, 0.12) })])]), nd('sdf.esfera', { radio: 1.2 })]),
};
/** is the flying camera in free space all along the first seconds? */
function flightClear(prog: { forma: PN; camino?: PN }, p: Record<string, number>): boolean {
  try {
    const f = toJS(buildField(prog.forma).at(P));
    const pn = prog.camino ?? pathOfProg(prog.forma);
    const pv = pn ? toJSVec((buildField(pn) as unknown as { at: (e: E) => E }).at(P)) : null;
    const o = new Float64Array(3);
    for (let t = 0; t <= 14; t += 1.75) {
      const Q = t * (p.velocidad ?? 1) + (p.tirones ?? 0) * Math.sin(t * 0.6);
      const w = pv ? pv(0, 0, Q, t, o) : o.fill(0);
      const x = w[0] * (p.apego ?? 1) + (p.camX ?? 0), y = w[1] * (p.apego ?? 1) + (p.camY ?? 0);
      if (!(f(x, y, Q, t) > 0.04)) return false;
    }
    return true;
  } catch { return false; }
}
function pathOfProg(n: PN): PN | undefined {
  if (n.op === 'dom.camino' && n.k?.[1]) return n.k[1];
  for (const c of n.k ?? []) { const x = pathOfProg(c); if (x) return x; }
  return undefined;
}
/* fifth batch: screen patterns, the star nest volume and the fractal glow ----------------------------- */
const PATTERN_TITLES: Record<number, string> = { 18: 'Disco hiperbólico', 16: 'Pentágonos de El Cairo', 17: 'Bloques a lápiz', 5: 'Cáusticas', 6: 'Cubos isométricos', 7: 'Cráteres', 8: 'Aceite', 9: 'Remolino', 10: 'Orbes', 11: 'Kaliset 4D', 12: 'Campo de Kali', 13: 'Mandelbox 4D', 14: 'Niebla con focos', 15: 'Anillo de luz' };
function screenScale(r: Rng, pat: number): number {
  return pat === 18 ? r.range(1.6, 2.6) : pat === 16 || pat === 17 ? r.range(0.7, 1.6) : pat === 7 ? r.range(1.5, 3) : pat === 8 ? r.range(2, 4) : pat === 15 ? r.range(2.5, 4) : pat === 11 || pat === 12 ? r.range(1.5, 2.6) : r.range(1.6, 2.6);
}
/** every constant of the screen patterns, drawn (only the ones of `pat` matter) */
function screenPatternParams(r: Rng, pat: number): Record<string, number> {
  const base = { animPatron: r.range(0.4, 0.9), tintePatron: r.chance(0.6) ? r.range(0.4, 1) : 0 };
  switch (pat) {
    case 7: return { ...base, craCapas: r.int(2, 4), craSepCerca: r.range(0.15, 0.3), craSepLejos: r.range(0.3, 0.6), craFilas: r.chance(0.4) ? 1 : 0, craTamCerca: r.range(0.1, 0.2), craTamLejos: r.range(0.25, 0.45),
      craTerra: r.range(0.3, 1.5), craDeriva: r.range(0, 0.12), craRadio: r.range(0.55, 0.85), craRadioVar: r.range(0.05, 0.2), craAnillo: r.range(10, 35), craLlama: r.range(12, 45), craHalo: r.range(3, 9),
      craLatido: r.range(2, 8), craRuido: r.range(0.6, 1.8), craCurvas: r.chance(0.3) ? 0 : r.range(4, 14), craLinea: r.range(0.02, 0.07), craLuzGiro: r.range(0.2, 1) * sgn(r), craLuzLlama: r.range(0.5, 1.5), craTono: r.range(0.2, 0.5) };
    case 8: return { ...base, aceOct: r.int(8, 18), aceEscalaIni: r.range(1.5, 3), aceGanancia: r.range(0.38, 0.5), aceCrec: r.range(1.03, 1.12), aceGiro: r.range(15, 50) * sgn(r), aceDerivaGiro: r.range(2, 10), aceDerivaCrec: r.range(1.15, 1.3),
      acePot: r.range(3, 6), aceContraste: r.range(0.3, 0.8), aceVel: r.range(0.3, 1.2), aceSuave: r.chance(0.5) ? 1 : 0, panX: r.range(0, 1), panY: r.range(0, 1) };
    case 9: return { ...base, remIter: r.int(12, 24), remPaso: r.range(0.02, 0.045), remOnda: r.range(6, 12), remEmpuje: r.range(0.002, 0.01), remExpansion: r.range(0.12, 0.28), remGiro: r.range(-0.04, 0.04), remBrillo: r.range(100, 400), remVel: r.range(0.1, 0.35), remEscala: r.range(0.15, 0.3) };
    case 10: return { ...base, orbN: r.int(15, 45), orbTam: r.range(0.03, 0.08), orbVida: r.range(1, 4), orbFase: r.range(2, 7), orbAncho: r.range(0.6, 1.2), orbAlto: r.range(0.35, 0.7), orbCaida: r.range(0.05, 0.15), orbDesfase: r.range(0.2, 1), orbFiltro: r.chance(0.4) ? 1 : 0 };
    case 11: return { ...base, k4Iter: r.int(18, 30), k4Capa: r.range(0.05, 0.09), k4Zoom: r.range(1.5, 5) * sgn(r), k4Escala: r.range(18, 36), k4A: r.range(6.6, 7.4), k4B: r.range(5.9, 6.7), k4C: r.range(0.4, 1), k4Osc: r.range(0, 0.4), k4Vel: r.range(0.005, 0.02), k4Brillo: r.range(0.7, 1.3) };
    case 12: return { ...base, ...kaliField(r) };
    case 13: return { ...base, m4Iter: r.int(8, 12), m4Giro: r.range(0.1, 0.3) * sgn(r), m4Torsion: r.range(0.5, 1.5), m4A: r.range(0.72, 0.88), m4B: r.range(0.82, 0.98), m4C: r.range(1.18, 1.42), m4Capas: r.int(2, 4), m4Sep: r.range(0.4, 0.8), m4Dist: r.range(3.6, 4.4), m4Caida: r.range(1.2, 2.5), m4Zoom: r.range(1.5, 2.5), m4Gamma: r.range(0.4, 0.6), m4Suavizado: r.chance(0.5) ? 1 : 0 };
    case 14: return { ...base, fcOct: r.int(3, 6), fcZoom: r.range(1.5, 3.5), fcGiro: r.range(0.3, 1) * sgn(r), fcBajo: r.range(1, 2), fcVel: r.range(0.8, 2), fcAncho: r.range(1, 2), fcFoco1: r.range(1, 3), fcFoco2: r.range(2, 5) };
    case 16: return { ...base, ...cairoParams(r), caiRelieve: r.range(0.4, 1.2), caiLuz: r.range(0.5, 1.5), caiLineas: r.range(60, 160), caiAmbiente: r.range(0.7, 1.3), caiTonos: r.range(2.5, 8), caiTono: r.range(-3, 3), caiVel: r.range(0.3, 1.5) * sgn(r) };
    case 17: return { ...base, bloEscala: r.range(0.22, 0.5), bloGiro: r.range(-0.2, 0.2), bloMenor: r.range(0.1, 0.22), bloMayor: r.range(0.24, 0.38), bloColor: r.int(0, 4), bloLapiz: r.chance(0.7) ? 1 : 0,
      bloAristas: r.chance(0.8) ? 1 : 0, bloSombra: r.chance(0.8) ? 1 : 0, bloLatido: r.range(0.3, 2), bloVel: r.range(0.3, 1.5) * sgn(r) };
    case 18: return { ...base, cayAncho: r.range(0.6, 1.8), cayAlto: r.range(0.35, 0.9), cayRedondeo: r.range(0.02, 0.25), cayAgujero: r.chance(0.6) ? r.range(0.02, 0.12) : 0, cayEspejo: r.chance(0.7) ? 1 : 0,
      caySemiplano: r.chance(0.2) ? 1 : 0, cayZoom: r.chance(0.3) ? r.range(0.5, 2) : 0, cayVel: r.range(0.3, 1.6) * sgn(r), cayBorde: r.range(0.006, 0.02), cayDisco: r.range(0.9, 1.4), cayColor: r.int(0, 3),
      cayInterior: r.chance(0.7) ? 1 : 0, cayVineta: r.range(0, 0.5) };
    case 15: return { ...base, anRadio: r.range(0.35, 0.6), anVar: r.range(0.1, 0.3), anRuido: r.range(0.4, 1), anRuidoVel: r.range(5, 30), anVaiven: r.range(0, 1), anLuz: r.range(6, 15), anPuntoVel: r.range(0.5, 2) * sgn(r), anColorGiro: r.range(1, 3) * sgn(r) };
    default: return {};
  }
}
const cairoParams = (r: Rng) => ({ caiEscala: r.range(0.35, 0.8), caiSesgo: r.range(0.6, 1.4), caiPivote: r.range(0.6, 1.6), caiRuedas: r.range(0.2, 0.7), caiRueda: r.range(0.05, 0.1), caiPeriodo: r.range(4, 12), caiSuave: r.range(0.004, 0.015) });
const kaliField = (r: Rng) => ({ kfIter: r.int(10, 16), kfFuerza: r.range(5, 10), kfPeso: r.range(6, 12), kfVel: r.range(0.05, 0.2), kfX: r.range(-1.05, -0.75), kfY: r.range(-1.15, -0.85), kfZ: r.range(-1.15, -0.85), kfDiv: r.range(1, 1.6), kfBrillo: r.range(4, 6), kfCorte: r.range(0.6, 1) });
/** the happy star (only read when estrellaModo is on) */
const starParams = (r: Rng) => ({
  estrella: r.range(0.01, 0.03), estrellaEscala: r.range(1, 2), estrellaAspecto: r.range(1, 1.8), estrellaPulso: r.chance(0.4) ? r.range(-0.4, 0.4) : 0, estrellaPulsoFrec: r.range(1, 3),
  estrellaLatido: r.range(0, 0.15), estrellaFrec: r.range(4, 14), estR: r.range(0.3, 0.7), estG: r.range(0.1, 0.5), estB: r.range(0.4, 0.8), estrellaPaleta: r.chance(0.5) ? r.range(0.5, 1) : 0,
  ondaAmp: r.chance(0.4) ? r.range(0.05, 0.2) : 0, ondaFrec: r.range(8, 20), ondaVel: r.range(4, 12), ondaVaiven: r.range(0, 0.12), ondaY: 0,
});

/** Star Nest: a kaliset volume, optionally displaced, modulated and tinted by a screen pattern, gathered
 *  around a lattice, its origin cut in sectors or rippled */
function nestScene(r: Rng, tempo: number): { prog: { forma: PN }; params: Record<string, number>; title: string } {
  const pat = wpk(r, [[0, 3], [11, 1.2], [12, 1], [9, 1], [10, 1], [8, 1], [14, 0.8], [13, 0.4], [7, 0.4]] as [number, number][], v => `escena:nido:${v}`);
  const gather = r.chance(0.3);
  const forma = !gather ? nd('sdf.esfera', { radio: 1 }) : r.pick([
    () => nd('sdf.truchet3d', { escala: r.range(0.3, 0.6), grosor: r.range(0.06, 0.14), potencia: r.pick([2, 4, 8]), semilla: r.int(0, 999) }),
    () => nd('sdf.barras', { periodo: r.range(0.3, 0.7), radio: r.range(0.02, 0.06) }),
    () => nd('dom.escalar', { s: r.range(0.2, 0.5) }, [nd('sdf.anillos', {})]),
  ])();
  const p: Record<string, number> = {
    ...screenPatternParams(r, pat),
    camara: 2, trazado: 6, coords: 0, patron: pat, colorPor: 0, yaw: r.range(-0.5, 0.5), pitch: r.range(-0.4, 0.4), giro: r.chance(0.3) ? r.range(-0.05, 0.05) * tempo : 0,
    escala: pat ? screenScale(r, pat) : 2, relieve: 0, deformacion: 0, ondas: 0, tono: r.range(-0.5, 0.5), variedad: r.range(0.4, 1.4),
    snIter: r.int(9, 18), snPliegue: r.range(0.48, 0.58), snPasos: r.int(14, 22), snPaso: r.range(0.08, 0.14), snInicio: r.range(0.05, 0.3), snZoom: r.range(0.5, 1.4), snDirZ: r.chance(0.15) ? r.range(0.001, 0.3) : 1,
    snTesela: r.range(0.6, 1.2), snBrillo: r.range(0.001, 0.0025), snMateria: r.range(0.15, 0.45), snCorte: r.range(1.1, 1.35), snDesvanecer: r.range(0.66, 0.78), snSaturacion: r.range(0.6, 1.1), snGiro: r.range(-0.06, 0.06),
    snExposicion: 0.01, snX: r.range(-2, 2), snY: r.range(-2, 2), snZ: r.range(-2, 2), snVel: r.chance(0.35) ? r.range(0.002, 0.012) * sgn(r) * tempo : 0,
    snSectores: r.chance(0.25) ? r.int(3, 8) : 0, snSectorEscala: r.range(1.2, 2.5), snOnda: r.chance(0.3) ? r.range(0.01, 0.05) : 0, snOndaFrec: r.range(4, 14), snOndaVel: r.range(1, 3),
    snDesplaza: pat && r.chance(0.6) ? r.range(0.2, 1) * sgn(r) : 0, snPliegueDesplaza: pat && r.chance(0.4) ? r.range(0.1, 0.6) : 0, snPatronMult: pat && r.chance(0.35) ? r.range(0.4, 1) : 0,
    snCampo: r.chance(0.3) ? r.range(0.5, 1) : 0, snInicioCampo: r.chance(0.25) ? 1 : 0, snCenir: gather ? r.range(0.5, 3) : 0, snPaleta: r.chance(0.5) ? r.range(0.4, 1) : 0,
    ...kaliField(r), estrellaModo: r.chance(0.2) ? 1 : 0, ...starParams(r),
  };
  return { prog: { forma }, params: p, title: pat ? `Nido de estrellas · ${PATTERN_TITLES[pat]}` : gather ? 'Nido de estrellas ceñido' : 'Nido de estrellas' };
}

/** fractal glow: light ∝ 1/d gathered along a ray through a folded fractal; its brightness is measured on
 *  the CPU (the same march, on a few rays) so the glow is neither black nor burnt */
function glowScene(r: Rng, tempo: number): { prog: { forma: PN }; params: Record<string, number>; title: string } {
  const pick = () => wpk(r, [
    [() => nd('sdf.pliegueOrden', { iteraciones: r.int(7, 9), pliegue: r.range(0.18, 0.42), escala: r.range(1.15, 1.26), escalaOnda: r.range(0, 0.12), escalaVel: r.range(0.1, 0.4), ox: r.range(3, 7), oxOnda: r.range(0, 4), oxVel: r.range(0.1, 0.5),
      oy: r.range(25, 45), oz: r.range(4, 10), ozOnda: r.range(0, 5), ozVel: r.range(0.2, 0.7), s0: 3, medida: r.pick(['líneas', 'líneas', 'líneas', 'puntos', 'planos']) }), 4],
    [() => nd('sdf.barras', { periodo: r.range(0.6, 1.6), radio: r.range(0.005, 0.03) }), 1],
    [() => nd('dom.plieguePlano', { eje: 'y', a: r.range(1.5, 3), c: r.range(1.8, 3.2) }, [nd('dom.cruzAsin', { a: r.range(0.3, 0.8), b: r.range(0.4, 1), amplitud: r.range(0.1, 0.4) }, [nd('sdf.truchet3d', { escala: 1, grosor: r.range(0.02, 0.06), potencia: r.pick([2, 8]), semilla: r.int(0, 999) })])]), 1],
  ] as [() => PN, number][], () => '')();
  let forma = pick(), sorted = false, p: Record<string, number> = {};
  // a glow needs structure: thin bright lines over a dark ground (measured on the CPU, else drawn again)
  for (let k = 0; k < 6; k++) {
    sorted = forma.op === 'sdf.pliegueOrden';
    p = {
      camara: 1, trazado: 7, coords: 0, patron: 0, velocidad: r.range(0.4, 1.6) * tempo, tirones: r.chance(0.3) ? r.range(0, 0.5) : 0, apego: 0, alabeo: r.chance(0.4) ? r.range(0.1, 0.6) : 0, alabeoV: r.range(0.2, 0.5),
      cabeceo: r.chance(0.3) ? r.range(0, 0.25) : 0, focal: r.range(0.45, 0.9), oblicua: 0, camX: sorted ? 0 : r.range(-0.4, 0.4), camY: sorted ? 0 : r.range(-0.4, 0.4), ojoPez: r.chance(0.2) ? r.range(0, 0.4) : 0,
      pasos: r.int(80, 120), paso: 1, alcance: 500, tono: r.range(-0.5, 0.5), variedad: r.range(0.5, 1.5),
      gloRitmo: r.range(0.04, 0.2), gloSat: r.range(0.5, 0.85), gloRepetir: sorted ? r.pick([0, 20, 20, 20, r.range(12, 35)]) : 0, gloPantalla: sorted && r.chance(0.75) ? r.range(0.7, 1) : 0, gloPaleta: r.chance(0.5) ? r.range(0.5, 1) : 0,
      gloMin: sorted ? 1e-5 : r.range(0.003, 0.01),
      ...starParams(r), estrellaModo: r.chance(0.45) ? 1 : 0,
    };
    if (glowContrast({ forma }, p) > 2.2) break;
    forma = pick();
  }
  p.gloDiv = glowDivisor({ forma }, p);
  return { prog: { forma }, params: p, title: sorted ? 'Brillo fractal' : 'Brillo de retícula' };
}
/** the glow gathered by a few rays (the tracer's own march, on the CPU), sorted */
function glowSamples(prog: { forma: PN }, p: Record<string, number>): number[] {
  const f = toJS(buildField(prog.forma).at(P));
  const sums: number[] = [];
  const steps = Math.min(p.pasos ?? 110, 120), rep = p.gloRepetir ?? 0, scr = p.gloPantalla ?? 0, foc = p.focal ?? 1, eMin = p.gloMin ?? 1e-5;
  for (const t of [1.5, 5]) for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) {
    const ux = (i / 5 - 0.5) * 1.5, uy = (j / 3 - 0.5) * 0.9;
    const n = Math.hypot(ux, uy, foc), dx = ux / n, dy = uy / n, dz = foc / n;
    const Q = t * (p.velocidad ?? 1) + (p.tirones ?? 0) * Math.sin(t * 0.6);
    // the screen factor, ripple included (sxe_onda)
    const vx = ux * 0.5625 + (p.ondaVaiven ?? 0) * Math.cos(t), vy = uy * 0.5625 + (p.ondaY ?? 0) + (p.ondaVaiven ?? 0) * Math.sin(t);
    const d = Math.sqrt(Math.max(vx * vx + (vy + 0.01) * vy, 1e-8)), kk = Math.max(p.ondaFrec ?? 15, 0.01) * Math.PI;
    let nd = (kk * d + (p.ondaAmp ?? 0) * Math.sin(kk * d - (p.ondaVel ?? 10) * t) / d) / kk; if (Math.abs(nd) < 1e-6) nd = 1e-6;
    const sx = vx * d / nd, sy = vy * d / nd * 1.77778;
    let g = 0, acc = 0;
    for (let k = 0; k < steps; k++) {
      let x = (p.camX ?? 0) + dx * g, y = (p.camY ?? 0) + dy * g, z = Q + dz * g;
      if (rep > 0) { const m = (v: number) => { const a = v - rep, b = rep * 2; return a - b * Math.floor(a / b) - rep; }; x = m(x); y = m(y); z = m(z); }
      x *= 1 + (sx - 1) * scr; y *= 1 + (sy - 1) * scr;
      const e = Math.max(Math.abs(f(x, y, z, t)), eMin);
      g += e * (p.paso ?? 1);
      acc += 1 / e;
      if (g > (p.alcance ?? 500)) break;
    }
    sums.push(acc);
  }
  return sums.sort((a, b) => a - b);
}
const pctOf = (v: number[], q: number) => v[Math.min(v.length - 1, Math.floor(v.length * q))];
/** how much brighter the bright rays are than the typical one (1 = a flat fog) */
function glowContrast(prog: { forma: PN }, p: Record<string, number>): number {
  try { const v = glowSamples(prog, p); return pctOf(v, 0.9) / Math.max(pctOf(v, 0.5), 1e-9); } catch { return 0; }
}
/** the divisor that brings the typical gathered glow to the brightness of the original shader */
export function glowDivisor(prog: { forma: PN }, p: Record<string, number>, target = 0.08, pct = 0.5): number {
  try {
    const v = pctOf(glowSamples(prog, p), pct) / target;
    return Number.isFinite(v) && v > 0 ? (target === 1 ? v : Math.min(50000, Math.max(100, v))) : 8000;
  } catch { return 8000; }
}

function hybridScene(r: Rng, tempo: number): { prog: { forma: PN; camino?: PN }; params: Record<string, number>; fin: Partial<Scene['finish']>; title: string } {
  const surface = () => ({
    patron: wpk(r, [[1, 2], [2, 2], [3, 1], [4, 1], [5, 1.2], [6, 0.8], [0, 1]] as [number, number][], () => ''),
    colorPor: r.pick([0, 0, 1, 2, 3, 5, 6]), metrica: r.int(0, 2), entorno: r.int(0, 4), escala: r.range(1, 5), sectores: r.pick([0, 0, 4, 6, 8]),
    escalaU: r.range(2, 7), escalaV: r.range(0.8, 2.5), deformacion: r.range(0, 0.15), animPatron: r.range(0.3, 1), relieve: r.range(0.3, 1.3), rugosidad: r.range(0.3, 1.2), bisel: r.range(0, 1.2),
    junta: r.range(0.05, 0.2), juntaLuz: r.range(0, 1.5), destellos: r.range(0, 1.2), ondas: 0, niveles: r.int(3, 6), coloreadas: r.range(0.3, 0.7),
    tono: r.range(-0.5, 0.5), variedad: r.range(0.4, 1.2), blanco: r.range(0, 0.4), especular: r.range(0.8, 2.5), brilloEsp: r.range(20, 80), fresnel: r.range(0.6, 1.2), entornoInt: r.range(0.5, 1.2),
    dispersion: r.range(0, 0.3), pelicula: r.chance(0.3) ? r.range(0.3, 1) : 0, temperatura: r.range(0, 1), oclusion: r.chance(0.5) ? r.range(0.3, 1) : 0, cargas: r.chance(0.3) ? r.range(0.3, 1.2) : 0,
    brilloMarcha: r.chance(0.4) ? r.range(0.3, 1.2) : 0,
    entornoGiro: r.range(-3, 3), entornoTinte: r.range(0, 0.7), tinteBrillo: r.range(0, 1), pulsoNitidez: r.range(3, 15), pulsoForma: r.range(0.5, 2),
  });
  const mode = wpk(r, [['vuelo', 1.2], ['objeto', 1.4], ['nebulosa', 0.8]] as [string, number][], () => '');
  if (mode === 'objeto') {
    const ka = r.pick(Object.keys(OBJ)), kb = r.pick(Object.keys(OBJ).filter(k => k !== ka));
    const a = OBJ[ka](r), b = OBJ[kb](r);
    const mv = (n: PN) => nd('dom.mover', { x: r.range(-0.5, 0.5), y: r.range(-0.4, 0.4), z: r.range(-0.4, 0.4) }, [nd('dom.escalar', { s: r.range(0.55, 0.85) }, [n])]);
    let body = wpk(r, [
      [() => nd('comb.union', { suavidad: r.range(0.05, 0.3) }, [mv(a), mv(b)]), 2],
      [() => nd('comb.interseccion', { suavidad: r.range(0, 0.1) }, [a, b]), 1.2],
      [() => nd('comb.resta', { suavidad: r.range(0, 0.08) }, [a, nd('dom.escalar', { s: r.range(0.6, 0.9) }, [b])]), 1.2],
      [() => nd('comb.pulso', { velocidad: r.range(0.3, 1), fase: 0 }, [a, b]), 1],
      [() => nd('comb.mezcla', { t: r.range(0.3, 0.7) }, [a, b]), 0.8],
    ] as [() => PN, number][], () => '')();
    if (r.chance(0.35)) body = nd('dom.turbulencia', { octavas: r.int(1, 3), frecuencia: r.range(0.6, 1.5), amplitud: r.range(0.05, 0.2), velocidad: r.range(0.2, 0.6), compensar: true }, [body]);
    body = nd('dom.girar', { eje: 'y', velocidad: r.range(0.1, 0.35) * sgn(r) }, [nd('dom.rotarEje', { ex: r.range(-1, 1), ey: 1, ez: r.range(-1, 1), angulo: r.range(-3, 3), oscila: r.range(0, 0.4), velocidad: r.range(0.2, 0.6) }, [body])]);
    const info = measureProgram(body, 30000);
    const R = info?.radius ?? 1.5, lip = info?.lip ?? 2;
    const tr = 0;   // glass bounces need a true distance (polyhedra have their own family)
    const params: Record<string, number> = {
      ...surface(), camara: 0, trazado: tr, coords: 0, luzModo: 0, acabado: r.pick([0, 1, 1, 2, 3]), suelo: r.chance(0.3) ? 1 : 0,
      yaw: r.range(-3, 3), pitch: r.range(0.1, 0.5), giro: 0, distancia: R * 2.6, focal: 1.1, orto: 0,
      pasos: 100, paso: Math.min(0.9, 0.85 / lip), alcance: R * 6, umbral: 0.0008, fondo: 0, niebla: 0, resplandor: 0, pulsos: 0,
      luzX: r.range(-0.8, 0.8), luzY: r.range(0.4, 1), luzZ: -r.range(0.3, 0.9), difuso: r.range(1, 1.5), relleno: 0.3, cielo: r.range(0.6, 1.2), sombras: r.range(0.5, 1), sombraSuave: r.range(0.03, 0.1),
      sueloY: -R * 1.02, sueloEscala: r.range(1.5, 4), rebotes: r.int(2, 5), ior: r.range(0.8, 1.05), esferaInterior: 0, brilloAristas: r.range(0.3, 1.2), absorcion: r.range(0.5, 1.5),
    };
    return { prog: { forma: body }, params, fin: { tonemap: r.range(0.5, 1), tonemapMode: r.chance(0.4) ? 1 : 0, vignette: r.range(0.1, 0.3) }, title: `${ka[0].toUpperCase() + ka.slice(1)} × ${kb}` };
  }
  // flying through: a space to fly in, plus something from another family living in it
  for (let attempt = 0; attempt < 8; attempt++) {
    const kf = r.pick(Object.keys(FLY));
    const base = FLY[kf](r);
    let forma = base.node, extra = '';
    if (r.chance(0.6)) {
      const kx = r.pick(Object.keys(FLY).filter(k => k !== kf && k !== 'tubo' && k !== 'burbujas'));
      const add = FLY[kx](r).node;
      forma = kf === 'tubo' || kf === 'burbujas'
        ? nd('comb.union', { suavidad: r.range(0, 0.2) }, [forma, nd('dom.escalar', { s: r.range(0.5, 1) }, [add])])
        : nd(r.pick(['comb.union', 'comb.mezcla']), { suavidad: r.range(0, 0.2), t: r.range(0.3, 0.7) }, [forma, add]);
      extra = ` × ${kx}`;
    }
    if (r.chance(0.15)) forma = nd('dom.cosenoidal', { a: r.range(0.15, 0.3), b: r.range(0.3, 0.8), factor: 1 }, [forma]) as PN;
    const translucent = mode === 'nebulosa';
    const params: Record<string, number> = {
      ...surface(), camara: 1, trazado: translucent ? 1 : 0, coords: kf === 'tubo' ? 1 : 0, luzModo: 1, acabado: kf === 'anillos' && !extra ? r.pick([1, 3, 4, 4]) : r.pick([0, 1, 2, 2, 3]),
      velocidad: r.range(0.6, 2) * tempo, tirones: r.range(0, 0.4), apego: 1, oblicua: r.range(0, 0.6), alabeo: r.range(0, 0.6), alabeoV: r.range(0.2, 0.6), cabeceo: r.range(0, 0.2), focal: r.range(0.6, 1.1), ojoPez: r.range(0, 0.4),
      pasos: translucent ? 80 : 110, paso: 0.8, alcance: 40, umbral: 0.001, fondo: 1,
      luzX: r.range(-0.6, 0.6), luzY: r.range(0.3, 1), luzZ: r.range(-0.3, 2), vaiven: r.range(0, 1), difuso: r.range(0.9, 1.4), relleno: r.range(0.2, 0.5), sombras: r.range(0.4, 1), sombraSuave: 0.06,
      niebla: r.range(0.02, 0.09), nieblaAnim: r.range(0, 1), pulsos: r.chance(0.5) ? r.range(0.3, 1.2) : 0, pulsoFrec: r.range(0.1, 0.8), pulsoVel: r.range(1, 5), resplandor: r.range(0, 1.2),
      translucidez: r.range(0.5, 0.8), atravesar: r.range(0, 1), brillo: r.range(0.5, 1.3), nucleo: r.range(0, 1.5), oscurecer: r.range(0.1, 0.35),
      ...base.cam,
    };
    if (translucent) params.colorPor = r.pick([5, 2, 0, 1]);
    const prog = { forma, ...(base.path ? {} : {}) };
    if (translucent || flightClear(prog, params)) {
      const fin: Partial<Scene['finish']> = translucent ? { linear: r.chance(0.5) ? 0 : 0.6, tonemap: r.range(0, 0.4), grain: 0.03 } : r.chance(0.5) ? { tonemap: 1, tonemapMode: 1, vignette: r.range(0.2, 0.4) } : { tonemap: 0.8, vignette: r.range(0.15, 0.3) };
      return { prog, params, fin, title: `${kf[0].toUpperCase() + kf.slice(1)}${extra}` };
    }
  }
  return hybridFallback(r);
}
const hybridFallback = (r: Rng) => ({ prog: { forma: FLY.tubo(r).node }, params: { camara: 1, trazado: 0, coords: 1, patron: 1, luzModo: 1, velocidad: 1.2, apego: 1, pasos: 100, paso: 0.8, alcance: 30, fondo: 1, niebla: 0.08 } as Record<string, number>, fin: {}, title: 'Túnel' });

/* scene mixer: several programmable scenes stacked (a world, an object living in it, a light over both) */
export function collageScene(seed = newSeed()): Scene {
  const r = rng('collage:' + seed);
  const bg = escenaScene(`${seed}:mundo`, r.pick([['tunel'], ['nebulosa'], ['burbujas'], ['reticula'], ['anillos'], ['truchet'], ['pantalla'], ['hibrido']]));
  const anims: Scene['anims'] = { ...bg.anims };
  const layers: Layer[] = [...bg.layers];
  const fg = escenaScene(`${seed}:objeto`, r.pick([['objeto'], ['cupula'], ['jardin'], ['objeto', 'cupula']]));
  const fl = adopt(fg, fg.layers[0], anims);
  fl.shape.params.fondo = 0; fl.shape.params.suelo = 0;
  const focus = third(r, 1.6);
  fl.transform = { ...fl.transform, x: r.chance(0.5) ? 0 : focus.x * 0.5, y: r.chance(0.5) ? 0 : focus.y * 0.4, scale: r.range(0.7, 1.15) };
  fl.name = `${fl.name} (sobre ${bg.layers[0].name})`;
  layers.push(fl);
  // a light layer over both: caustics, a procedural form's halo, or a texture
  const over = r.pick(['causticas', 'forma', 'ninguna', 'causticas', 'luces', 'nido']);
  if (over === 'causticas') {
    const cs = escenaScene(`${seed}:luz`, ['pantalla']);
    const cl = adopt(cs, cs.layers[0], anims);
    cl.shape.params.patron = 5; cl.shape.params.colorPor = 5; cl.shape.params.escala = r.range(0.4, 1); cl.shade.palette = ['#000000', ...cl.shade.palette.slice(1)] as Layer['shade']['palette'];
    cl.blend = r.pick(['add', 'screen'] as const); cl.opacity = +r.range(0.25, 0.55).toFixed(2); cl.name = 'Luz de agua';
    layers.push(cl);
  } else if (over === 'luces' || over === 'nido') {
    // orbs, filaments, a ring or two pulsing lights added on top; or a star nest seen through it
    const ls = escenaScene(`${seed}:luces`, over === 'nido' ? ['nido'] : ['pantalla']);
    const ll = adopt(ls, ls.layers[0], anims);
    if (over === 'luces') {
      const pat = r.pick([9, 10, 14, 15]);
      Object.assign(ll.shape.params, screenPatternParams(r, pat), { patron: pat, escala: screenScale(r, pat), relieve: 0, deformacion: 0, estrellaModo: 0 });
      ll.name = PATTERN_TITLES[pat];
    }
    ll.blend = over === 'nido' ? 'screen' : 'add'; ll.opacity = +r.range(0.3, 0.6).toFixed(2);
    layers.push(ll);
  } else if (over === 'forma') {
    const fs = formScene(`${seed}:halo`);
    const f = fs.layers.find(l => l.shape.type === 'forma');
    if (f) { const nl = adopt(fs, f, anims); nl.shape.params.reading = 2; nl.blend = 'add'; nl.opacity = +r.range(0.4, 0.8).toFixed(2); nl.transform = { ...fl.transform, scale: fl.transform.scale * r.range(1.2, 1.6) }; layers.splice(1, 0, nl); }
  }
  const s: Scene = { ...bg, name: `Mezcla · ${seed}`, layers, anims, meta: { seed, archetype: 'collage' } };
  // stay playable: fewer steps everywhere before anything else
  for (let k = 0; k < 8 && sceneCost(s) > COST_BUDGET * 1.4; k++)
    for (const l of s.layers) if (l.shape.type === 'escena' && l.shape.params.pasos > 40 && Math.round(l.shape.params.trazado) !== 2) l.shape.params.pasos = Math.max(40, Math.round(l.shape.params.pasos * 0.85));
  return s;
}

export function escenaScene(seed = newSeed(), only?: string[]): Scene {
  const r = rng('escena:' + seed);
  const kind = only?.length ? r.pick(only) : wpk(r, [['tunel', 3], ['nebulosa', 2.2], ['jardin', 1.6], ['objeto', 1.8], ['lamina', 1.6], ['poliedro', 1.6], ['cupula', 1.4], ['burbujas', 1.6], ['pantalla', 1.2], ['truchet', 1.2], ['anillos', 1.2], ['reticula', 1.2], ['hibrido', 3.5], ['nido', 2.2], ['brillo', 1.8], ['relieve', 2], ['esmalte', 1.6], ['tunelpoli', 1.6], ['lava', 1.6]] as [string, number][], k => `escena:${k}`);
  const pal = harmony(r, true);
  const palette = ramp(pal, 0, r);
  const tempo = r.range(0.7, 1.3);
  let prog: { forma: PN; camino?: PN };
  let params: Record<string, number> = {};
  let fin: Partial<Scene['finish']> = {};
  let bgPlain = true;
  let title = 'Escena';
  if (kind === 'tunel') {
    const path = randomPath(r);
    prog = { forma: nd('dom.camino', { seguridad: r.range(0.7, 0.85) }, [tunnelBody(r), path]) };
    const patron = wpk(r, [[1, 4], [2, 2], [3, 1.5], [4, 1.2]] as [number, number][], v => `escena:patron:${v}`);
    params = {
      camara: 1, trazado: 0, coords: 1, patron, colorPor: r.pick([0, 0, 2, 3]), entorno: r.pick([0, 0, 1, 2]), luzModo: 1, suelo: 0, metrica: r.int(0, 2),
      velocidad: r.range(0.8, 2) * tempo, tirones: r.range(0, 0.6), apego: 1, oblicua: r.range(0, 1), alabeo: r.range(0, 0.4), alabeoV: r.range(0.2, 0.6), focal: r.range(0.8, 1.3),
      pasos: 90, paso: 0.8, alcance: 30, fondo: 1,
      sectores: r.pick([0, 3, 4, 5, 6, 8, 10, 12]), escalaU: r.range(2, 8), escalaV: r.range(0.8, 3), torsion: r.range(-0.3, 0.3), derivaA: r.range(-0.15, 0.15), deformacion: r.range(0, 0.2),
      animPatron: r.range(0.2, 1), relieve: r.range(0.5, 1.5), rugosidad: r.range(0.3, 1.5), bisel: r.range(0, 1.5), junta: r.range(0.05, 0.25), juntaLuz: r.range(0, 2), destellos: r.range(0, 1.5),
      ondas: r.chance(0.5) ? r.range(0.5, 1.5) : 0, niveles: r.int(3, 6), coloreadas: r.range(0.2, 0.7), tono: r.range(-0.5, 0.5), variedad: r.range(0.3, 1.2), blanco: r.range(0, 0.4),
      luzX: r.range(-0.8, 0.8), luzY: r.range(-0.6, 0.6), luzZ: r.range(-0.5, 0.2), vaiven: r.range(0.5, 1.5), difuso: r.range(0.8, 1.4), relleno: r.range(0.2, 0.5), sombras: r.range(0.5, 1),
      especular: r.range(1, 3), brilloEsp: r.range(20, 80), fresnel: r.range(0.6, 1.2), entornoInt: r.range(0.6, 1.3), dispersion: r.range(0, 0.4), pelicula: r.chance(0.3) ? r.range(0.3, 1) : 0, temperatura: r.range(0, 1),
      niebla: r.range(0.03, 0.12), nieblaAnim: r.range(0, 1), pulsos: r.chance(0.5) ? r.range(0.4, 1.5) : 0, pulsoFrec: r.range(0.3, 1), pulsoVel: r.range(2, 6) * sgn(r), resplandor: r.range(0, 1.5),
    };
    fin = r.chance(0.6) ? { tonemap: 1, tonemapMode: 1, vignette: r.range(0.2, 0.45) } : { tonemap: 0.85, vignette: r.range(0.15, 0.3) };
    title = 'Túnel';
  } else if (kind === 'nebulosa') {
    const path = nd('camino.seno', { ax: r.range(0.5, 1.5), fx: r.range(0.15, 0.4), ay: r.range(0.5, 1.5), fy: r.range(0.1, 0.35), a2: 0, deriva: r.range(0.3, 1.2), vderiva: r.range(0.5, 1) });
    prog = { forma: nd('dom.camino', { seguridad: 1 }, [nd('comb.interseccion', { suavidad: 0 }, [nd('sdf.tubo', { radio: r.range(1.8, 3), ondA: 0, ond2: 0 }), nd('def.invertir', {}, [foldedSpace(r)])]), path]) };
    params = {
      camara: 1, trazado: 1, coords: 0, patron: 0, colorPor: wpk(r, [[4, 3], [1, 1.5], [2, 1], [0, 1]] as [number, number][], v => `escena:color:${v}`), entorno: 2, luzModo: 0, suelo: 0,
      velocidad: r.range(0.6, 1.5) * tempo, tirones: 0, apego: r.range(0, 0.5), alabeo: r.range(0.3, 1.2), alabeoV: r.range(0.4, 1.1), cabeceo: r.range(0, 0.25), focal: r.range(0.8, 1.3),
      pasos: 80, alcance: 80, umbral: 0.001, translucidez: r.range(0.45, 0.8), brillo: r.range(0.7, 1.4), nucleo: r.range(0, 2), oscurecer: r.range(0.1, 0.4), fondo: 1, pulsos: r.chance(0.25) ? r.range(0.3, 1) : 0, pulsoVel: r.range(0.5, 1.5), pulsoFrec: r.range(0.05, 0.3), dispersion: r.chance(0.3) ? r.range(0.3, 1) : 0,
      tono: r.range(-0.5, 0.5), variedad: r.range(0.3, 1.2),
    };
    fin = { linear: r.chance(0.6) ? 0 : 0.5, tonemap: r.range(0, 0.5), grain: 0.03 };
    title = 'Nebulosa';
  } else if (kind === 'jardin') {
    let forma: PN = nd('sdf.kifs', {});
    let cam = { ox: 3.5, oy: 0.3, dist: 6, zoom: 1.1 };
    let found = false;
    for (let a = 0; a < 10 && !found; a++) {
      forma = nd('dom.rotarEje', { ex: r.range(-10, 10), ey: r.range(20, 50), ez: r.range(-10, 10), angulo: r.range(-3.14, 3.14), oscila: r.range(0.04, 0.15), velocidad: r.range(0.3, 0.7), sesgo: r.range(-0.3, 0.3) }, [
        nd('sdf.kifs', { iteraciones: r.int(12, 16), numerador: 6.7 * r.range(0.85, 1.15), a: 0.55 * r.range(0.85, 1.15), b: 0.24 * r.range(0.8, 1.2), pulso: 0.005,
          ox: 2.2 * r.range(0.85, 1.15), oy: 3.6 * r.range(0.85, 1.15), oz: 3.1 * r.range(0.85, 1.15), ty: 3.5 * r.range(0.85, 1.15), escala: 3 })]);
      cam = { ox: r.range(-5, 5), oy: r.range(-2, 2), dist: 6, zoom: r.range(0.7, 1.5) };
      found = denseCoverage(forma, cam, 59, 0.2) > 0.4;
    }
    if (!found) { forma = ESCENA_PROGRAMS.musgo.forma; cam = { ox: r.range(3, 4), oy: r.range(0, 0.6), dist: 6, zoom: r.range(0.9, 1.2) }; }
    prog = { forma };
    const l = [r.range(-0.6, 0.6), r.range(-0.7, 0.2), -r.range(0.5, 0.9)], ll = Math.hypot(l[0], l[1], l[2]);
    params = {
      camara: 2, trazado: 2, coords: 0, patron: 0, colorPor: 1, entorno: 2, luzModo: 0, suelo: 0,
      orto: 1, camX: cam.ox, camY: cam.oy, distancia: cam.dist, zoom: cam.zoom * sgn(r), focal: 2,
      pasos: 59, paso: 1, decaimiento: r.range(0.15, 0.25), densidad: r.range(3000, 4500), sombras: 1, sombraSuave: 0.06,
      luzX: l[0] / ll, luzY: l[1] / ll, luzZ: l[2] / ll, difuso: r.range(0.9, 1.3), cielo: r.range(0.7, 1.3), especular: r.chance(0.3) ? r.range(0.5, 2) : 0, brilloEsp: 30, fondo: 0,
    };
    fin = { tonemap: 0, vignette: r.range(0, 0.2), grain: 0.03 };
    title = 'Jardín fractal';
  } else if (kind === 'objeto') {
    const gp = randomProgram(r, { depth: [2, 4], maxCost: 9000 });
    const R = gp.info.radius;
    const floorOn = r.chance(0.35);
    prog = { forma: floorOn ? gp.program : nd('dom.girar', { eje: 'y', velocidad: r.range(0.1, 0.4) * sgn(r) }, [gp.program]) };
    const focal = r.range(1.6, 2.4);
    params = {
      camara: 0, trazado: 0, coords: 0, patron: wpk(r, [[0, 2], [1, 2], [2, 2], [3, 1], [4, 1]] as [number, number][], v => `escena:patron:${v}`), colorPor: r.pick([0, 0, 2, 3, 3]),
      entorno: r.pick([0, 1, 1, 2]), luzModo: 0, suelo: floorOn ? 1 : 0, metrica: r.int(0, 2),
      yaw: r.range(-3, 3), pitch: r.range(0.1, 0.5), giro: floorOn ? r.range(0.05, 0.2) * sgn(r) : 0, distancia: R * focal * r.range(2.1, 2.8), focal, orto: 0,
      pasos: 100, paso: Math.min(0.9, 0.9 / gp.info.lip), alcance: R * focal * 4, umbral: 0.0008, fondo: floorOn ? 1 : 0, niebla: 0, resplandor: 0, pulsos: 0,
      escala: r.range(1.5, 6) / R, sectores: 0, deformacion: r.range(0, 0.15), animPatron: r.range(0.2, 1), relieve: r.range(0.3, 1.2), rugosidad: r.range(0.3, 1.2), bisel: r.range(0, 1),
      junta: r.range(0.04, 0.2), juntaLuz: r.range(0, 1.5), destellos: r.range(0, 1), ondas: 0, niveles: r.int(3, 6), coloreadas: r.range(0.3, 0.8),
      tono: r.range(-0.5, 0.5), variedad: r.range(0.3, 1.2), blanco: r.range(0, 0.3),
      luzX: r.range(-0.8, 0.8), luzY: r.range(0.4, 1), luzZ: r.range(-0.8, -0.2), difuso: r.range(1, 1.6), relleno: r.range(0.2, 0.5), sombras: r.range(0.6, 1), sombraSuave: r.range(0.03, 0.1),
      especular: r.range(0.8, 2.5), brilloEsp: r.range(20, 120), fresnel: r.range(0.6, 1.2), entornoInt: r.range(0.5, 1.2), dispersion: r.range(0, 0.4), pelicula: r.chance(0.3) ? r.range(0.3, 1) : 0, temperatura: r.range(0, 1),
      sueloY: -R * 1.02, sueloEscala: r.range(1.5, 4),
    };
    fin = { tonemap: r.range(0.6, 1), tonemapMode: r.chance(0.4) ? 1 : 0, vignette: r.range(0.1, 0.3) };
    bgPlain = r.chance(0.5);
    title = 'Objeto';
  } else if (kind === 'poliedro') {
    const tipo = r.pick([3, 3, 4, 5, 5]);
    const uvw = r.pick([[1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 0], [1, 0, 1], [0, 1, 1], [1, 1, 1], [1, 0.5, 1], [r.range(0, 1), r.range(0, 1), r.range(0, 1)]]);
    prog = { forma: nd('dom.girar', { eje: 'y', velocidad: r.range(0.12, 0.35) * sgn(r) }, [nd('dom.girar', { eje: r.pick(['x', 'z']), velocidad: r.range(0.08, 0.25) * sgn(r), angulo: r.range(0, 6.28) }, [
      nd('sdf.poliedro', { tipo, u: uvw[0], v: uvw[1], w: uvw[2], tamano: 2, arista: r.range(0.001, 0.006), vertice: r.range(0.005, 0.03), aristas: 'sí' })])]) };
    params = {
      camara: 2, trazado: 5, entorno: r.pick([3, 3, 1, 0]), orto: 0, camX: r.range(-0.4, 0.4), camY: r.range(0.4, 1.4), distancia: r.range(4.6, 5.6), focal: r.range(0.9, 1.2),
      pasos: 90, alcance: 10, umbral: 0.0005, rebotes: r.int(3, 6), ior: r.range(0.75, 1.05), esferaInterior: r.chance(0.7) ? r.range(0.6, 1.2) : 0, brilloAristas: r.range(0.6, 1.6), absorcion: r.range(0.5, 1.5), entornoInt: r.range(0.8, 1.2),
    };
    fin = { tonemap: 1, tonemapMode: 1, exposure: r.range(0.5, 0.8), vignette: r.range(0.1, 0.3) };
    title = 'Poliedro de espejos';
  } else if (kind === 'cupula') {
    prog = { forma: nd('dom.girar', { eje: 'y', velocidad: r.range(0.1, 0.3) * sgn(r) }, [nd('dom.rotar', { x: r.range(-90, 90), y: r.range(-180, 180), z: 0 }, [
      nd('sdf.geodesica', { subdiv: r.range(1.5, 5), subdivAmp: r.chance(0.5) ? r.range(0.2, 0.8) : 0, subdivVel: r.range(1, 4), altura: 2, ondaAltura: r.range(0, 0.4), grosor: r.chance(0.5) ? 1 : r.range(0.05, 0.4),
        separacion: r.range(0.003, 0.03), ondaSeparacion: r.chance(0.35) ? r.range(0.02, 0.15) : 0, frecOnda: r.range(5, 35), velOnda: r.range(2, 10) * sgn(r), ejeOnda: r.pick(['la cara', 'la altura (Y)', 'desde el polo']),
        redondeo: r.range(0.02, 0.1), esquina: r.range(0.05, 0.15) })])]) };
    params = {
      camara: 0, trazado: 0, colorPor: 7, entorno: r.pick([0, 1, 2]), luzModo: 0, acabado: 1, yaw: r.range(-3, 3), pitch: r.range(-0.3, 0.4), giro: 0, distancia: r.range(5, 6.5), focal: 1, orto: 0,
      pasos: 100, paso: 0.9, alcance: 14, umbral: 0.001, fondo: 0, niebla: 0, resplandor: 0, pulsos: 0,
      luzX: r.range(-0.6, 0.6), luzY: r.range(0.2, 0.7), luzZ: -r.range(0.5, 0.9), difuso: r.range(0.9, 1.3), cielo: r.range(0.6, 1.2), fresnel: r.range(0.6, 1.4), sombras: r.chance(0.5) ? r.range(0.5, 1) : 0,
      especular: r.range(0, 2), brilloEsp: r.range(20, 80), entornoInt: r.range(0, 1), oclusion: r.chance(0.5) ? r.range(0.4, 1) : 0, tono: r.range(-0.5, 0.5), variedad: r.range(0.4, 1.4), blanco: r.range(0.3, 1),
    };
    fin = { tonemap: r.range(0.3, 0.8), vignette: r.range(0.1, 0.3) };
    title = 'Cúpula';
  } else if (kind === 'burbujas') {
    const path = nd('camino.seno', { ax: r.range(-5, 5), fx: r.range(0.06, 0.16), ay: r.range(-3, 3), fy: r.range(0.06, 0.18), bx: r.range(-2, 2), by: r.range(-2, 2), a2: 0, deriva: 0 });
    const inner = wpk(r, [
      [() => nd('sdf.esfera', { radio: r.range(0.95, 1.1) }), 3],
      [() => nd('sdf.superelipsoide', { radio: r.range(1, 1.15), forma: r.pick([1.5, 3, 4, 6]) }), 1],
      [() => nd('sdf.octaedro', { tamano: r.range(1.2, 1.5) }), 1],
    ] as [() => PN, number][], () => '')();
    prog = { forma: nd('dom.camino', { seguridad: 1 }, [nd('dom.cosenoidal', { a: r.range(0.25, 0.55), b: r.range(0.7, 1.6), factor: r.range(1.1, 1.4) }, [inner]), path]) };
    params = {
      camara: 1, trazado: 0, colorPor: 0, entorno: r.pick([4, 4, 0, 1]), luzModo: 1, acabado: r.chance(0.75) ? 2 : 1,
      velocidad: r.range(2, 5) * tempo, tirones: 0, apego: 1, alabeo: r.range(0, 0.3), cabeceo: 0, oblicua: 0, focal: r.range(0.55, 0.8), ojoPez: r.range(0, 0.3),
      pasos: 110, paso: 1, alcance: 50, umbral: 0.001, fondo: 1,
      luzX: 0, luzY: r.range(0.5, 1.5), luzZ: r.range(1, 3), vaiven: r.range(0, 1), sombras: 1, sombraSuave: 0.0625, oclusion: r.range(0.5, 1), especular: r.range(1.5, 3), fresnel: 1, entornoInt: r.range(0.7, 1.3), relieve: r.range(0, 0.6),
      brilloMarcha: r.range(0.4, 1.4), cargas: r.chance(0.6) ? r.range(0.4, 1.5) : 0, niebla: r.range(0.02, 0.05), nieblaAnim: 0, pulsos: 0, resplandor: 0,
      cargaPeriodo: r.range(3, 14), cargaVel: r.range(0.1, 0.8) * sgn(r), refraccion: r.range(1.15, 1.8), cuerpo: r.range(0.02, 0.15), tinteBrillo: r.chance(0.5) ? r.range(0.3, 1) : 0, entornoGiro: r.range(-3, 3), entornoTinte: r.range(0, 0.6),
      variedad: r.range(0.5, 1.2), tono: r.range(-0.5, 0.5),
    };
    fin = { vignette: r.range(0.2, 0.35), tonemap: r.range(0.2, 0.6) };
    title = 'Burbujas de vidrio';
  } else if (kind === 'pantalla') {
    prog = { forma: nd('sdf.esfera', { radio: 1 }) };
    const patron = wpk(r, [[5, 3], [6, 2], [1, 1], [3, 1], [2, 1], [7, 2], [8, 1.5], [9, 1.5], [10, 1.5], [11, 1.5], [12, 1], [13, 0.6], [14, 1], [15, 0.8], [16, 1.5], [17, 1.5], [18, 1.5]] as [number, number][], v => `escena:patron:${v}`);
    const fresh = patron >= 7;
    params = {
      ...screenPatternParams(r, patron),
      camara: 2, trazado: 4, coords: 0, patron, colorPor: patron === 5 ? 5 : r.pick([0, 5]), metrica: r.int(0, 2), animPatron: r.range(0.3, 0.8),
      variedad: r.range(0.7, 1.3), tono: r.range(-0.3, 0.3), blanco: 0, relieve: patron === 5 || patron === 6 ? 0 : r.range(0, 1), deformacion: patron === 6 ? 0 : r.range(0, 0.15), ondas: 0, niveles: r.int(3, 6), coloreadas: r.range(0.3, 0.8),
      // every constant of the screen modules is drawn too
      causIter: r.int(3, 7), causFinura: r.range(0.003, 0.012), causCurva: r.range(1.1, 1.7), causContraste: r.range(4, 11),
      isoCiclo: r.range(8, 30), isoAgujero: r.range(0.25, 0.45), isoEsfera: r.range(0.14, 0.3), isoAltura: r.range(0.2, 0.6), isoPixeles: r.int(5, 16), isoActividad: r.range(0.5, 2), isoBrillo: r.range(3, 10), isoReflejo: r.range(0.1, 0.5), isoCaras: r.range(0.7, 1.6),
      escala: patron === 6 ? r.range(1, 2.4) : patron === 5 ? r.range(0.5, 1.4) : r.range(2, 6), panGiro: patron === 6 ? 3.1416 : r.range(-0.5, 0.5),
      panZoom: patron === 6 ? r.range(0, 0.35) : 0, panDistorsion: patron === 6 ? r.range(0, 0.15) : 0, panVel: patron === 6 ? r.range(0.05, 0.2) * sgn(r) : 0, panOnda: patron === 6 ? r.range(0, 0.7) : 0,
      ...(fresh ? { relieve: 0, deformacion: 0, escala: screenScale(r, patron), panGiro: r.chance(0.6) ? 0 : r.range(-0.6, 0.6), panZoom: r.chance(0.3) ? r.range(0, 0.25) : 0, panDistorsion: r.chance(0.25) ? r.range(0, 0.1) : 0 } : {}),
      estrellaModo: fresh && r.chance(0.2) ? 1 : 0, ...starParams(r),
    };
    fin = { linear: 0, tonemap: 0, grain: 0.02 };
    title = PATTERN_TITLES[patron] ?? 'Patrón';
  } else if (kind === 'truchet') {
    prog = { forma: nd('sdf.truchet3d', { escala: 1, grosor: r.range(0.06, 0.16), potencia: r.pick([2, 3, 4, 8, 8, 12]), semilla: r.int(0, 999) }) };
    params = {
      camara: 1, trazado: 0, colorPor: r.pick([6, 6, 2, 3]), entorno: r.pick([4, 2, 0]), luzModo: 0, acabado: r.chance(0.7) ? 3 : 1,
      velocidad: r.range(0.3, 0.8) * tempo, tirones: 0, apego: 0, camX: 0, camY: 0, alabeo: r.range(0.2, 0.8), alabeoV: r.range(0.2, 0.5), cabeceo: r.range(0.1, 0.4), focal: r.range(0.45, 0.7), ojoPez: r.range(0.2, 0.6), oblicua: 0,
      pasos: 64, paso: 1, alcance: 30, umbral: 0.001, fondo: 1, difuso: r.range(1, 1.3), entornoInt: r.range(0.5, 1.2), variedad: r.range(0.3, 0.8), tono: r.range(-0.5, 0.5), blanco: r.range(0, 0.6),
      luzX: 0.4, luzY: 0.6, luzZ: -0.7, cielo: 1, niebla: 0, resplandor: 0, pulsos: 0,
    };
    fin = { vignette: r.range(0.3, 0.5), tonemap: 0.5 };
    title = 'Truchet';
  } else if (kind === 'anillos') {
    const pR = r.range(1.5, 4);
    prog = { forma: nd('sdf.anillos', { periodoR: pR, cicloR: r.range(0.1, 0.4), periodoZ: r.range(0.5, 1.6), ciclo: r.range(0.4, 0.8), cicloAmp: r.range(0, 0.3), cicloVel: r.range(0.2, 0.6),
      sectores: r.int(3, 12), giro: r.range(0.1, 0.6) * sgn(r), tope: 0.25 }) };
    params = {
      camara: 1, trazado: 0, acabado: 4, velocidad: r.range(0.6, 1.5) * tempo, tirones: 0, apego: 0, camX: 0, camY: -pR * r.range(0.1, 0.3), alabeo: r.range(0, 0.3), alabeoV: 0.3, cabeceo: r.range(0, 0.15), focal: r.range(0.7, 1),
      pasos: 160, paso: 1, alcance: 80, umbral: 0.001, fondo: 1, variedad: r.range(0.8, 1.2), tono: r.range(-0.2, 0.2), blanco: r.range(0.5, 1), niebla: 0, resplandor: 0, pulsos: 0,
    };
    fin = { linear: 0, tonemap: 0, grain: 0.02 };
    title = 'Anillos';
  } else if (kind === 'reticula') {
    const lattice = nd('dom.plieguePlano', { eje: 'y', a: r.range(1.5, 3), c: r.range(1.8, 3.2) }, [nd('dom.cruzAsin', { a: r.range(0.3, 0.8), b: r.range(0.4, 1), amplitud: r.range(0.1, 0.4) }, [nd('sdf.barras', { periodo: r.range(0.7, 1.6), radio: r.range(0.006, 0.03) })])]);
    prog = { forma: lattice, camino: nd('camino.seno', { ax: r.range(-1, 1), fx: r.range(0.1, 0.3), ay: -r.range(1, 2), fy: r.range(0.15, 0.35), a2: 0, deriva: 0 }) };
    params = {
      camara: 1, trazado: 1, colorPor: r.pick([5, 5, 2, 0]), entorno: 2, velocidad: r.range(1.2, 2.6) * tempo, tirones: 0, apego: 1, alabeo: r.range(0.3, 1), alabeoV: r.range(0.1, 0.3), cabeceo: r.range(0, 0.25), focal: r.range(0.8, 1.2),
      pasos: 99, alcance: 80, umbral: 0.00033, translucidez: r.range(0.6, 0.8), atravesar: 1, brillo: r.chance(0.3) ? r.range(0.2, 0.6) : 0, nucleo: 0, oscurecer: 0, fondo: 1,
      pulsos: r.range(0.6, 1.4), pulsoVel: r.range(0.5, 1.5), pulsoFrec: r.range(0.05, 0.2), dispersion: r.range(0, 1), variedad: r.range(0.8, 1.2), tono: 0,
    };
    fin = { linear: 0, tonemap: 0, grain: 0.02 };
    title = 'Retícula de luz';
  } else if (kind === 'nido') {
    const n = nestScene(r, tempo);
    prog = n.prog; params = n.params; title = n.title;
    fin = { linear: 0, tonemap: r.range(0, 0.4), grain: 0.02, vignette: r.range(0, 0.25) };
  } else if (kind === 'brillo') {
    const g = glowScene(r, tempo);
    prog = g.prog; params = g.params; title = g.title;
    fin = { linear: 0, tonemap: r.range(0.2, 0.8), grain: 0.02, vignette: r.range(0, 0.3) };
  } else if (kind === 'relieve') {
    const cairo = r.chance(0.3);
    prog = { forma: nd('sdf.esfera', { radio: 1 }) };
    params = {
      camara: 2, trazado: 8, coords: 0, patron: 0, relGrabado: cairo ? 1 : 0, ...cairoParams(r),
      relTam: r.range(0.32, 0.8), relLinea: r.range(0.006, 0.016), relPunto: r.range(1, 2), relAnillo: r.range(0.25, 0.55), relCurva: r.range(2, 5),
      relPuntosAnillo: r.pick([18, 24, 36, 48]), relPuntosArco: r.pick([72, 96, 108, 144]), relDetalle: r.chance(0.7) ? 1 : 0,
      relAltoLinea: r.range(0.015, 0.05), relAltoPunto: r.range(0.02, 0.06), relVel: r.range(0.1, 0.4) * tempo, relRumbo: r.range(-180, 180), relAltura: r.range(0.55, 1.1),
      relRetroceso: r.range(0.1, 0.5), relFOV: r.range(0.85, 1.3), relLente: r.range(0, 0.15), relCromo: r.chance(0.3) ? 1 : 0, relPaleta: r.chance(0.5) ? r.range(0.5, 1) : 0,
      relRugoso: r.range(0.15, 0.4), relSombra: r.range(8, 24), relReflejo: r.range(6, 20), relRetro: r.range(3, 10),
    };
    const post = r.chance(0.6);
    fin = { linear: 1, tonemap: 0, grain: 0.02, vignette: r.range(0.2, 0.4), ...(post ? { dof: r.range(0.6, 1.2), focus: params.relAltura * r.range(0.9, 1.15), focusRange: 0.3, dofEdges: r.range(0.5, 1.2), bloom: r.range(0.2, 0.45), bloomThreshold: r.range(0.5, 0.7), bloomRadius: 1 } : {}) };
    title = cairo ? 'Pentágonos en relieve' : 'Filigrana en relieve';
  } else if (kind === 'tunelpoli') {
    prog = { forma: nd('sdf.esfera', { radio: 1 }) };
    const n = r.pick([3, 3, 4, 5, 6]);
    params = {
      camara: 2, trazado: 10, coords: 0, patron: 0,
      tpLados: n, tpRadio: r.range(2.4, 3.6), tpSegmento: r.range(1.2, 3), tpTorsion: (Math.PI / n / 2) * r.pick([1, 1, -1, 2, 0.5]), tpVentana: r.range(0.45, 0.9), tpVentanaTam: r.range(0.15, 0.3),
      tpSubdiv: r.range(0.2, 0.8), tpApagadas: r.range(0.15, 0.6), tpTubos: r.int(3, 9), tpTuboR: r.range(0.04, 0.12), tpTuboAnillo: r.range(1.5, 2.1), tpMarco: r.range(0.03, 0.08),
      tpCurva: r.chance(0.4) ? r.range(0.3, 1) : 0, tpVel: r.range(2, 5) * tempo, tpFOV: r.range(0.85, 1.25), tpInclina: r.chance(0.6) ? r.range(0.5, 1.2) : r.range(-0.2, 0.2), tpGiro: r.range(0.1, 0.6) * sgn(r) * tempo,
      tpBrillo: r.range(0.7, 1.5), tpPaleta: r.chance(0.5) ? r.range(0.6, 1) : 0,
    };
    fin = { linear: 1, tonemap: 0, grain: 0.02, vignette: r.range(0.1, 0.3), ...(r.chance(0.6) ? { dof: r.range(0.6, 1.2), focus: r.range(2, 4), focusRange: 1, dofEdges: r.range(0.3, 0.8) } : {}), ...(r.chance(0.3) ? { bloom: r.range(0.2, 0.4), bloomThreshold: 0.6, bloomRadius: 1 } : {}) };
    title = n === 3 ? 'Túnel triangular' : 'Túnel poligonal';
  } else if (kind === 'lava') {
    prog = { forma: nd('sdf.esfera', { radio: 1 }) };
    params = {
      camara: 2, trazado: 11, coords: 0, patron: 0,
      lavSuperficie: r.int(0, 3), lavForma: r.pick([0, 0, 0, 1, 2, 3, 4]), lavRadio: r.range(0.8, 1.3), lavCrater1: r.range(0.4, 1), lavCrater2: r.chance(0.6) ? r.range(0.4, 1) : 0,
      lavEspiral: r.range(0.25, 0.8) * sgn(r), lavEspiralR: r.range(0.6, 1.1), lavLuces: r.range(0.3, 0.8), lavCable: r.range(0.015, 0.04), lavBrillo: r.range(16, 64), lavBrilloInt: r.range(64, 256),
      lavPulso: r.range(1, 6) * sgn(r), lavCurva: r.range(0.3, 1.4), lavVel: r.range(2, 5) * tempo, lavFOV: r.range(0.9, 1.2), lavPaleta: r.chance(0.5) ? r.range(0.5, 1) : 0,
    };
    fin = { linear: 0, tonemap: 0, grain: 0.02, vignette: r.range(0.3, 0.55) };
    title = 'Túnel de lava';
  } else if (kind === 'esmalte') {
    const useF = r.chance(0.25);
    prog = { forma: useF ? nd('sdf.poliedro', { tipo: r.int(3, 5), tamano: r.range(0.9, 1.15) }) : nd('sdf.esfera', { radio: 1 }) };
    params = {
      camara: 2, trazado: 9, coords: 0, patron: 0,
      esmMuroZ: r.range(2.6, 3.6), esmGiroide: r.range(2, 5), esmMarco: r.range(0.08, 0.2), esmVaiven: r.range(0, 0.2), esmBola: r.range(0.85, 1.3), esmRedFrec: r.range(5, 14),
      esmRedVel: r.range(0.1, 0.5) * sgn(r) * tempo, esmRedAncho: r.range(0.012, 0.035), esmRedUmbral: r.range(-0.2, 0.6), esmCapa: r.range(0.06, 0.16),
      esmGiroXY: r.range(0.1, 0.4) * sgn(r) * tempo, esmGiroYZ: r.range(0.2, 0.6) * sgn(r) * tempo, esmForma: useF ? 1 : 0, esmDist: r.range(2.6, 3.4), esmFocal: r.range(0.75, 1.1),
      esmEsmalte: r.int(0, 2), esmOro: r.chance(0.4) ? 1 : 0, esmPaleta: r.chance(0.5) ? r.range(0.6, 1) : 0, esmSSS: r.range(0.6, 1.5), esmTex: r.range(0.2, 0.5),
    };
    fin = { linear: 1, tonemap: 1, tonemapMode: 2, exposure: 1.1, grain: 0.02, vignette: r.range(0, 0.25), ...(r.chance(0.35) ? { bloom: r.range(0.2, 0.4), bloomThreshold: r.range(0.55, 0.7), bloomRadius: 1 } : {}) };
    title = useF ? 'Esmalte sobre un poliedro' : 'Esfera de esmalte';
  } else if (kind === 'hibrido') {
    const h = hybridScene(r, tempo);
    prog = h.prog; params = h.params; fin = h.fin; title = h.title; bgPlain = r.chance(0.6);
  } else {
    const curve = wpk(r, [
      [() => nd('sdf2.parabola', { ancho: r.range(0.25, 0.55), alto: r.range(0.1, 0.35) * sgn(r), grosor: r.range(0.1, 0.28), vancho: r.range(0, 0.12), valto: r.range(0, 1), vgrosor: r.range(0, 0.1), velocidad: r.range(0.2, 0.8) }), 2],
      [() => nd('sdf2.onda', { largo: r.range(0.4, 0.7), amplitud: r.range(0.05, 0.18), frecuencia: r.range(3, 10), grosor: r.range(0.06, 0.15), velocidad: r.range(-1.5, 1.5) }), 1.5],
      [() => nd('sdf2.anillo', { radio: r.range(0.2, 0.38), grosor: r.range(0.05, 0.14), arco: r.chance(0.5) ? 1 : r.range(0.4, 0.9), giro: r.range(-0.6, 0.6) }), 1.5],
    ] as [() => PN, number][], () => '')();
    prog = { forma: curve };
    const camY = r.range(0.1, 0.5), dist = r.range(1.4, 2.2);
    const floorOn = r.chance(0.65);
    params = {
      camara: 2, trazado: 3, coords: 2, patron: wpk(r, [[3, 3], [1, 1.5], [4, 1.5], [2, 1]] as [number, number][], v => `escena:patron:${v}`), colorPor: 0,
      entorno: r.pick([1, 1, 0]), luzModo: 0, suelo: floorOn ? 1 : 0, metrica: r.int(0, 2),
      orto: 0, camX: r.range(-0.3, 0.3), camY, distancia: dist, focal: Math.hypot(camY, dist), yaw: 0, pitch: 0,
      escala: r.range(0.8, 6), niveles: r.int(3, 7), coloreadas: r.range(0.2, 0.6), animPatron: r.range(0.4, 1.4), borde: r.range(0.6, 1.5), linea: r.chance(0.6) ? 1 : 0, relieve: r.range(0.6, 1.2), deformacion: 0,
      especular: r.range(1.5, 3), fresnel: r.range(0.7, 1.2), entornoInt: r.range(0.7, 1.2), pelicula: r.range(0, 1), tono: r.range(-0.5, 0.5), variedad: r.range(0.6, 1.4), blanco: 0,
      sueloY: -r.range(0.45, 0.7), sueloEscala: r.range(2.5, 6), fondo: 0,
    };
    fin = { tonemap: r.range(0, 0.5), vignette: r.range(0, 0.2) };
    title = 'Lámina';
  }
  const layer = makeLayer('escena', 'propio', { name: title, palette, warp: still, shape: params });
  layer.shape.program = JSON.stringify(prog);
  const s: Scene = {
    shadex: '0.1', name: `${title} · ${seed}`, speed: 1, aspect: 1.6, radius: 22,
    background: background(pal, r, bgPlain), lights: [], field: { warp: 0, detail: 0, speed: 1 }, groups: [], layers: [layer], anims: {},
    finish: { exposure: 1, tonemap: 0.8, contrast: 1, saturation: 1.05, vignette: 0.2, grain: 0.06, linear: 1, tonemapMode: 0, ...fin },
    meta: { seed, archetype: 'escena' },
  };
  // fit the budget: fewer steps (never below what still reads) rather than a scene that stutters
  // (a dense tracer needs all its steps to gather the fractal: those fit through fewer iterations instead)
  for (let k = 0; k < 6 && kind !== 'jardin' && sceneCost(s) > COST_BUDGET * 1.15 && layer.shape.params.pasos > 40; k++) layer.shape.params.pasos = Math.max(40, Math.round(layer.shape.params.pasos * 0.85));
  // the star nest and the heavy screen patterns fit through their own loops
  const sp = layer.shape.params;
  for (let k = 0; k < 8 && sceneCost(s) > COST_BUDGET * 1.15; k++) {
    if (sp.m4Suavizado > 0.5 && sp.patron === 13) sp.m4Suavizado = 0;
    else if (sp.trazado === 6 && sp.snIter > 8) sp.snIter = Math.max(8, Math.round(sp.snIter * 0.85));
    else if (sp.patron === 11 && sp.k4Iter > 14) sp.k4Iter = Math.max(14, Math.round(sp.k4Iter * 0.85));
    else if (sp.patron === 7 && sp.craFilas > 0.5) sp.craFilas = 0;
    else if (sp.trazado === 10 && (sp.tpPasos ?? 180) > 110) sp.tpPasos = Math.round((sp.tpPasos ?? 180) * 0.85);
    else if (sp.trazado === 11 && (sp.lavPasos ?? 128) > 80) sp.lavPasos = Math.round((sp.lavPasos ?? 128) * 0.85);
    else break;
  }
  // one slow parameter breathing
  if (r.chance(0.4)) {
    const key = kind === 'lamina' ? 'escala' : kind === 'objeto' || kind === 'cupula' ? 'pitch' : kind === 'jardin' ? 'decaimiento' : kind === 'poliedro' ? 'ior' : 'tono';
    const v = layer.shape.params[key];
    const span = key === 'pitch' ? 0.2 : key === 'decaimiento' ? 0.04 : key === 'tono' ? 0.4 : key === 'ior' ? 0.1 : v * 0.3;
    s.anims[`${layer.id}.shape.${key}`] = anim(r, v - span / 2, v + span / 2, tempo);
  }
  return s;
}
