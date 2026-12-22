/**
 * Shadex IR v0.1 — the single source of truth.
 * The editor mutates it, the compiler turns it into GLSL, share links carry it in the URL.
 * Plain JSON: no classes, no functions, so it can be serialized, diffed and mutated by tools.
 */

export type Hex = string; // "#rrggbb"

export type ShapeType = 'circle' | 'box' | 'polygon' | 'superformula' | 'ribbon' | 'arc' | 'orb' | 'blob' | 'particles' | 'hopf' | 'knot' | 'field' | 'volume' | 'accum' | 'weave' | 'forma' | 'escena';
export type ShadeType = 'lit' | 'glow' | 'silk' | 'glass' | 'solid' | 'holo' | 'emit' | 'propio';
export type BlendMode = 'normal' | 'add' | 'screen' | 'multiply';

export interface Transform {
  x: number;        // scene units, 1.0 = canvas height
  y: number;
  rotation: number; // radians
  scale: number;
  blur: number;     // extra edge softness (depth of field feel)
}

export interface Warp {
  amount: number;
  scale: number;
  speed: number;
}

/** Domain deformations applied to the layer before its shape is evaluated (like Photoshop's Distort filters). */
export interface Deform {
  twist: number;        // radians of swirl at the centre
  twistRadius: number;  // swirl fades to 0 at this radius
  bend: number;         // curves the shape along a parabola
  wave: number;         // amplitude of a sine displacement
  waveFreq: number;
  waveSpeed: number;
  pinch: number;        // <0 inflate, >0 pinch
  polar: number;        // 0..1 blend to polar coordinates (angle, radius): bands become rings and rays
  polarScale: number;   // angular repetitions in polar mode
  lens: number;         // gravitational-lens style radial bending around the layer centre
}

/** Show this layer only inside (or outside) the outline of another layer, which may be hidden. */
export interface Mask {
  source: string | null; // layer id
  invert: boolean;
  feather: number;
}

/**
 * Symbol: a group of layers that transforms as one and can repeat itself
 * (radially around its centre or in a row). Layers keep their own transform inside it.
 */
export interface Group {
  id: string;
  name: string;
  x: number;
  y: number;
  rotation: number;
  scale: number;
  spin: number;       // rad/s, continuous rotation
  count: number;      // instances
  mode: 'radial' | 'linear';
  spacing: number;    // linear mode: distance between instances
  scaleStep: number;  // each instance scaled by this factor
}

export type Ease = 'linear' | 'smooth' | 'apple' | 'spring' | 'bounce' | 'outQuart' | 'outExpo';
export const EASES: Ease[] = ['linear', 'smooth', 'apple', 'spring', 'bounce', 'outQuart', 'outExpo'];

/** Ping-pong animation of any numeric parameter, addressed by path (e.g. "L1x.deform.twist"). */
export interface Anim {
  min: number;
  max: number;
  speed: number;  // cycles per second (min→max→min = 1 cycle at speed 0.5)
  phase: number;  // 0..2 where the cycle starts
  ease: Ease;     // curve of each min→max and max→min stretch
  hold: number;   // 0..0.9 share of each stretch spent resting at the ends
  /** true: min→max then restart (a pulse) · false: min→max→min (ping-pong) */
  loop?: boolean;
}

/** Turn this layer's outline into another shape: the distance fields are blended by `amount`. */
export interface Morph {
  to: ShapeType | null;
  params: Record<string, number>;
  amount: number;
}

/** Liquid merging and booleans: smooth union of the layer's copies, and an operation with another layer's outline. */
export interface Fusion {
  copies: boolean;       // instanced shapes: copies melt into one surface
  with: string | null;   // layer id combined with this one (hide it to see only the result)
  op: 'union' | 'subtract' | 'intersect';
  smooth: number;        // blend radius, scene units (0 = sharp)
}

/** Domain repetition inside one layer: far cheaper than symbol copies (the shape is evaluated once). */
export interface Repeat {
  mode: 'none' | 'polar' | 'grid' | 'hex';
  count: number;    // polar: copies around the centre
  radius: number;   // polar: distance of each copy from the centre
  spacing: number;  // grid/hex: cell size (x)
  spacingY: number; // grid: cell size (y)
  limit: number;    // grid/hex: copies to each side (0 = endless)
}

/** Influence: the layer reads what lies beneath it (the layer below, or the whole scene composited so far)
 *  and lets it drive its own space, time, colour, mask or one shape parameter, pixel by pixel. */
export type InflSource = 'below' | 'scene' | 'layer';
export type InflChannel = 'luz' | 'tono' | 'relieve' | 'cobertura';
export type InflTarget = 'warp' | 'remap' | 'time' | 'scale' | 'tint' | 'mask' | 'param';
/** response curve: how the value read is reshaped before it drives anything */
export type InflCurve = 'lineal' | 'suave' | 'umbral' | 'pulso' | 'invertida' | 'ondas' | 'escalones';
export const INFL_CURVES: InflCurve[] = ['lineal', 'suave', 'umbral', 'pulso', 'invertida', 'ondas', 'escalones'];
export interface Influence {
  source: InflSource;
  /** with source 'layer': the id of any layer drawn earlier (beneath this one) */
  from?: string;
  channel: InflChannel; target: InflTarget; param?: string; amount: number;
  curve?: InflCurve;
}
export const MAX_INFLUENCES = 2;

/** Chromatic effects: RGB channels sampled at slightly different scales; hue shift per instance (rainbows). */
export interface Chroma {
  amount: number;   // chromatic aberration (scale offset per channel); costs 3 evaluations when > 0
  spectral: number; // hue rotation per instance (ribbons, arcs, rings…)
}

/** How the 3-colour palette is read: a ramp shadow→mid→light, or an IQ cosine palette built from it. */
export interface ColorMode {
  mode: 'ramp' | 'cosine';
  freq: number;     // cosine: cycles across the palette coordinate
  spread: number;   // cosine: phase spread between channels (0 = same phase, 1 = full rainbow)
}

/** Stack of glow sheets: the layer repeated behind itself, offset, scaled, fading and shifting colour. */
export interface Stack {
  count: number;     // 1 = off
  dx: number;        // offset per sheet
  dy: number;
  scale: number;     // scale factor per sheet
  rotate: number;    // rotation per sheet (rad)
  fade: number;      // opacity multiplier per sheet
  hue: number;       // hue rotation per sheet (rad)
  irid: number;      // thin-film iridescence amount
  iridScale: number; // film bands across space
  iridSpeed: number;
}

export interface Layer {
  id: string;
  name: string;
  visible: boolean;
  /** program: procedural form (JSON tree of engine field operators) for 'forma'; for 'escena' a JSON { forma, camino? } */
  shape: { type: ShapeType; params: Record<string, number>; program?: string };
  shade: { type: ShadeType; params: Record<string, number>; palette: [Hex, Hex, Hex] };
  warp: Warp;
  deform: Deform;
  morph: Morph;
  fusion: Fusion;
  repeat: Repeat;
  stack: Stack;
  chroma: Chroma;
  color: ColorMode;
  influences?: Influence[];
  mask: Mask;
  group: string | null;
  transform: Transform;
  blend: BlendMode;
  opacity: number;
}

export interface MeshPoint {
  x: number;
  y: number;
  radius: number; // 0 disables the point
  color: Hex;
}

export interface Background {
  base: Hex;
  points: [MeshPoint, MeshPoint, MeshPoint, MeshPoint];
  drift: number;
}

/**
 * Spatial light: lives in scene space (not inside a layer). Every 'lit' surface reads it
 * through its contour, so moving or orbiting a light makes reflections travel along the shapes.
 */
export interface Light {
  id: string;
  name: string;
  enabled: boolean;
  kind: 'radial' | 'linear' | 'sweep'; // sweep: a band that crosses the scene once per cycle, then waits
  x: number;
  y: number;
  radius: number;    // reach of the light field
  aspect: number;    // radial: ellipse ratio · sweep: fraction of the cycle spent waiting
  rotation: number;  // radians
  intensity: number;
  color: Hex;
  height: number;    // elevation for bevel shading: low = grazing light, long shadows
  orbit: number;     // radius of the path the light travels (0 = still) · sweep: half the distance it crosses
  speed: number;
  phase: number;
  /** what the light touches: 'both' (default), only the rim and its glows ('edge'),
   *  or only the inside of shapes ('surface': painterly interior foci) */
  role: 'both' | 'edge' | 'surface';
}

/** The shared light field: organic deformation of every light, like light seen through moving air or glass. */
export interface LightField {
  warp: number;    // displacement of the field (scene units)
  detail: number;  // 0..1 fine irregularity of intensity
  speed: number;   // how fast the deformation drifts
}

export interface Finish {
  exposure: number;
  tonemap: number;    // 0..1 amount of soft highlight roll-off
  contrast: number;
  saturation: number;
  vignette: number;
  grain: number;
  /** 1 = blend light in linear space (physically soft, default) · 0 = in display space like most Shadertoy
   *  shaders (deeper darks, tighter glows). Any value in between mixes both. */
  linear: number;
  /** 0 soft roll-off (default) · 1 ACES filmic · 2 tanh · 3 exponential (1 − e^−x) */
  tonemapMode: number;
  /** post-process pass (a second render over the finished frame; off when both amounts are 0):
   *  depth of field — blur grows with the distance to the focus (scene units, read from traced surfaces),
   *  plus a blur at the top and bottom edges; bloom — the bright parts of a blurred copy added back */
  dof?: number;
  focus?: number;
  focusRange?: number;
  dofEdges?: number;
  bloom?: number;
  bloomThreshold?: number;
  bloomRadius?: number;
}

export interface Scene {
  shadex: '0.1';
  name: string;
  speed: number;      // global time multiplier
  aspect: number;     // width / height of the piece
  radius: number;     // corner radius in CSS px for previews and embeds
  background: Background;
  lights: Light[];
  field: LightField;
  groups: Group[];
  layers: Layer[];
  anims: Record<string, Anim>;
  /** where the scene came from: generator seed/archetype, the seed it was mutated from */
  meta?: { seed?: string; archetype?: string; parent?: string; /** occupancy signature of a procedural form (16 hex digits) */ sig?: string };
  finish: Finish;
}

export const MAX_INSTANCES = 8;
export const MAX_SHEETS = 8;
export const MAX_LIGHTS = 8;
export const MAX_REPEAT = 12;

export const defaultDeform = (): Deform => ({ twist: 0, twistRadius: 0.5, bend: 0, wave: 0, waveFreq: 6, waveSpeed: 1, pinch: 0, polar: 0, polarScale: 1, lens: 0 });
export const defaultMask = (): Mask => ({ source: null, invert: false, feather: 0 });
export const defaultMorph = (): Morph => ({ to: null, params: {}, amount: 0 });
export const defaultFusion = (): Fusion => ({ copies: false, with: null, op: 'union', smooth: 0.08 });
export const defaultChroma = (): Chroma => ({ amount: 0, spectral: 0 });
export const defaultColor = (): ColorMode => ({ mode: 'ramp', freq: 1, spread: 0.33 });
export const defaultRepeat = (): Repeat => ({ mode: 'none', count: 6, radius: 0.25, spacing: 0.3, spacingY: 0.3, limit: 0 });
export const defaultStack = (): Stack => ({ count: 1, dx: 0.02, dy: -0.015, scale: 1.04, rotate: 0, fade: 0.7, hue: 0.25, irid: 0, iridScale: 6, iridSpeed: 0.3 });

/** Bring scenes saved by older versions up to date (adds missing fields, never removes). */
export function migrate(s: Scene): Scene {
  s.lights ??= [];
  for (const l of s.lights) l.role ??= 'both';
  s.field = Object.assign({ warp: 0, detail: 0, speed: 1 }, s.field as Partial<LightField> | undefined);
  s.groups ??= [];
  s.anims ??= {};
  for (const l of s.layers) {
    l.deform = { ...defaultDeform(), ...l.deform };
    l.mask = { ...defaultMask(), ...l.mask };
    l.morph = { ...defaultMorph(), ...l.morph };
    l.fusion = { ...defaultFusion(), ...l.fusion };
    l.repeat = { ...defaultRepeat(), ...l.repeat };
    l.stack = { ...defaultStack(), ...l.stack };
    l.chroma = { ...defaultChroma(), ...l.chroma };
    // Viaje fractal 0.7 → paradigm (space × geometry × reading): old 'kind' becomes reading + geometry
    if (l.shape.type === 'accum' && l.shape.params.kind !== undefined) {
      const k = Math.round(l.shape.params.kind), sp = l.shape.params;
      delete sp.kind;
      if (k === 0) Object.assign(sp, { reading: 0, geoA: 0, shafts: 0, bubbles: 0 });
      else if (k === 1) Object.assign(sp, { reading: 1, geoA: 1, shafts: 0, bubbles: 0 });
      else if (k === 2) Object.assign(sp, { reading: 2, geoA: 0, tighten: 0, shafts: 0, bubbles: 0 });
      else Object.assign(sp, { reading: 3, geoA: 9, twist: 0, glitch: 0, shafts: sp.shafts ?? 1, bubbles: sp.bubbles ?? 1 });
    }
    l.color = { ...defaultColor(), ...l.color };
    if (l.group === undefined) l.group = null;
    if (l.group && !s.groups.some(g => g.id === l.group)) l.group = null;
  }
  s.finish.linear ??= 1;
  s.finish.tonemapMode ??= 0;
  for (const a of Object.values(s.anims)) { a.ease ??= 'linear'; a.hold ??= 0; } // v0.3 anims were linear
  return s;
}

export const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

let counter = 0;
export const newId = () => `L${Date.now().toString(36).slice(-4)}${(counter++).toString(36)}`;
