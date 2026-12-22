/**
 * Quality tiers. The same scene, made cheaper where the eye notices least:
 *  - alta  : as authored
 *  - media : fewer ray steps, no soft shadows / subsurface, lighter detail loops
 *  - baja  : half the ray steps, no post-hit extras, fast glow, no chromatic aberration, fewer octaves
 * Resolution is handled separately (the page runtime adapts its internal scale); a tier also suggests one.
 */
import { programCost } from '../engine/program';
import { parseEscena } from './escena';
const escenaCostCache = new Map<string, number>();
function escenaCost(text: string | undefined): number {
  const k = text ?? '';
  let c = escenaCostCache.get(k);
  if (c === undefined) { const p = parseEscena(text); c = p ? programCost(JSON.stringify(p.forma)) : 800; if (escenaCostCache.size > 128) escenaCostCache.clear(); escenaCostCache.set(k, c); }
  return c;
}
import { clone, type Scene, type Layer } from './ir';

export type Tier = 'alta' | 'media' | 'baja';
export const TIERS: Tier[] = ['alta', 'media', 'baja'];
export const TIER_LABEL: Record<Tier, string> = { alta: 'Alta', media: 'Media', baja: 'Baja' };
/** suggested ceiling for the internal resolution scale (× CSS pixels × dpr) */
export const TIER_SCALE: Record<Tier, number> = { alta: 1, media: 0.85, baja: 0.7 };

const cap = (o: Record<string, number>, k: string, f: (v: number) => number) => { if (typeof o[k] === 'number') o[k] = f(o[k]); };

function layerQuality(l: Layer, tier: Tier) {
  const s = l.shape.params, h = l.shade.params;
  const med = tier === 'media';
  switch (l.shape.type) {
    case 'accum':
      cap(s, 'steps', v => Math.max(med ? 36 : 24, Math.round(v * (med ? 0.75 : 0.5))));
      cap(s, 'shadow', () => 0);
      cap(s, 'sss', () => 0);
      cap(s, 'reflect', v => (med ? v * 0.5 : 0));
      cap(s, 'edges', v => (med ? v : 0));
      cap(s, 'ao', v => (med ? v : 0));
      cap(s, 'normals', () => 0);
      cap(s, 'iter', v => Math.min(v, med ? 12 : 10));
      break;
    case 'escena':
      cap(s, 'pasos', v => Math.max(med ? 40 : 24, Math.round(v * (med ? 0.75 : 0.5))));
      if (!med) cap(s, 'sombras', v => v * 0.5);
      cap(s, 'rebotes', v => Math.max(2, Math.round(v * (med ? 0.75 : 0.5))));
      cap(s, 'snPasos', v => Math.max(med ? 14 : 10, Math.round(v * (med ? 0.75 : 0.5))));
      cap(s, 'm4Suavizado', v => (med ? v : 0));
      cap(s, 'k4Iter', v => Math.max(12, Math.round(v * (med ? 0.8 : 0.6))));
      cap(s, 'craFilas', v => (med ? v : 0));
      cap(s, 'lavCrater2', v => (med ? v : 0));
      cap(s, 'tpPasos', v => Math.round(v * (med ? 0.75 : 0.5)));
      cap(s, 'lavPasos', v => Math.round(v * (med ? 0.75 : 0.55)));
      break;
    case 'forma':
      cap(s, 'steps', v => Math.max(med ? 48 : 32, Math.round(v * (med ? 0.75 : 0.55))));
      cap(s, 'glow', v => (med ? v : v * 0.5));
      break;
    case 'volume':
      cap(s, 'steps', v => Math.max(med ? 40 : 28, Math.round(v * (med ? 0.8 : 0.6))));
      cap(s, 'glow', v => (med ? v : v * 0.5));
      break;
    case 'field':
      cap(s, 'octaves', v => Math.min(v, med ? 5 : 4));
      if (!med) cap(s, 'stages', v => Math.min(v, 1));
      break;
    case 'weave':
      cap(s, 'iterate', v => Math.min(v, med ? 3 : 2));
      cap(s, 'strands', v => Math.min(v, med ? 5 : 3));
      if (!med) cap(s, 'ink', () => 0);
      break;
    case 'hopf':
      cap(s, 'count', v => Math.max(3, Math.round(v * (med ? 0.75 : 0.5))));
      cap(s, 'rings', v => Math.max(2, Math.round(v * (med ? 0.75 : 0.5))));
      break;
    case 'knot':
      cap(s, 'segments', v => Math.max(48, Math.round(v * (med ? 0.8 : 0.6))));
      break;
  }
  // the outline-integral glow of "Luz espacial" is the most expensive material: fewer samples, or the fast path
  cap(h, 'glowSamples', v => (med ? Math.min(v, 24) : 0));
  if (!med) { l.chroma = { ...l.chroma, amount: 0 }; }
  if (l.stack) l.stack = { ...l.stack, count: Math.min(l.stack.count, med ? 6 : 3) };
}

/** a cheaper copy of the scene for the given tier (the original is never touched) */
export function applyQuality(scene: Scene, tier: Tier): Scene {
  if (tier === 'alta') return scene;
  const out = clone(scene);
  for (const l of out.layers) layerQuality(l, tier);
  // low tier: no depth of field (it is the costly half of the post pass)
  if (tier === 'baja' && out.finish) out.finish = { ...out.finish, dof: 0 };
  // animations that drive a capped value must not push it back up
  for (const [path, a] of Object.entries(out.anims ?? {})) {
    const [id, ...rest] = path.split('.');
    const l = out.layers.find(x => x.id === id);
    if (!l || rest[0] !== 'shape' || !['steps', 'octaves', 'iterate', 'strands', 'segments'].includes(rest[1])) continue;
    const v = l.shape.params[rest[1]];
    out.anims[path] = { ...a, min: Math.min(a.min, v), max: Math.min(a.max, v) };
  }
  return out;
}

/** starting tier from what the browser tells us about the device (the runtime then adapts by measuring) */
export function guessTier(gpu: string): Tier {
  const g = gpu.toLowerCase();
  const nav = navigator as Navigator & { deviceMemory?: number };
  const phone = matchMedia('(pointer: coarse)').matches;
  if (/swiftshader|llvmpipe|software|mali-[gt][0-9]{1,2}\b|mali-4|adreno \(tm\) [2-5][0-9]{2}|powervr|intel\(r\) (hd|uhd) graphics [0-9]{3}\b/.test(g)) return 'baja';
  if ((nav.deviceMemory ?? 8) <= 3 || (navigator.hardwareConcurrency ?? 8) <= 4) return 'baja';
  if (phone) return 'media';
  return 'alta';
}

/** what drives a scene's cost, per frame and pixel (summed over visible layers) */
/** frame time (fitted ms) of the screen patterns of the fifth batch: they scale with their loops */
function escenaPatternMs(s: Record<string, number>, pat: number): number {
  const v = (k: string, d: number) => s[k] ?? d;
  switch (pat) {
    case 7: return 24 * v('craCapas', 3) / 3 * (v('craFilas', 0) > 0.5 ? 2.5 : 1);
    case 8: return 6.3 * v('aceOct', 15) / 15;
    case 9: return 14.5 * v('remIter', 19) / 19;
    case 10: return 13 * v('orbN', 45) / 45;
    case 11: return 40 * v('k4Iter', 27) / 27 * 0.06 / Math.max(v('k4Capa', 0.06), 0.02);
    case 12: return 3.3 * v('kfIter', 12) / 12;
    case 13: return 78 * v('m4Iter', 11) / 11 * v('m4Capas', 3) / 3 * (v('m4Suavizado', 1) > 0.5 ? 1 : 0.2);
    case 14: return 1.8 * v('fcOct', 4) / 4;
    case 15: return 1.5;
    case 16: return 5.5;
    case 18: return 3.5;
    case 17: return (v('bloLapiz', 1) > 0.5 ? 8.5 : 5);
    default: return 0;
  }
}
export const COST_FEATURES = ['accumSteps', 'accumSurface', 'accumExtras', 'accumWave', 'accumShafts', 'volTunnel', 'volObject', 'forma', 'escena', 'field', 'weave', 'weaveFlow', 'weaveRelief', 'knot', 'hopf', 'litGlow', 'layers', 'chroma'] as const;
export function costFeatures(scene: Scene): Record<(typeof COST_FEATURES)[number], number> {
  const f = Object.fromEntries(COST_FEATURES.map(k => [k, 0])) as Record<(typeof COST_FEATURES)[number], number>;
  for (const l of scene.layers) {
    if (!l.visible) continue;
    const s = l.shape.params;
    const inst = Math.max(1, l.stack?.count ?? 1) * (l.repeat && l.repeat.mode !== 'none' ? Math.min(l.repeat.count ?? 1, 12) : 1);
    f.layers += 1;
    switch (l.shape.type) {
      case 'accum': {
        const st = (s.steps ?? 60) / 64 * (1 + ((s.geoB ?? 0) > 0 ? 0.6 : 0) + (s.fold ?? 0) * 0.2);
        f.accumSteps += st;
        if (Math.round(s.reading ?? 0) === 3) f.accumSurface += st;
        f.accumExtras += ['ao', 'shadow', 'sss', 'reflect', 'edges'].reduce((a, k) => a + ((s[k] ?? 0) > 0 ? 1 : 0), 0) + ((s.normals ?? 0) > 0 ? 2 : 0);
        if ((s.wave ?? 0) > 0) f.accumWave += st;
        if ((s.shafts ?? 0) > 0) f.accumShafts += 1;
        break;
      }
      case 'volume': if (Math.round(s.kind ?? 0) === 6) f.volTunnel += (s.steps ?? 64) / 64; else f.volObject += (s.steps ?? 64) / 64; break;
      case 'escena': {
        // fitted on frame times (software GL, 256×160): translucent and dense tracers always take every
        // step; the solid one stops early (more so around an object than inside a tunnel); the sheet barely marches
        const work = (s.pasos ?? 80) * escenaCost(l.shape.program) / 1e4, tr = Math.round(s.trazado ?? 0), pat = Math.round(s.patron ?? 0);
        const fin = Math.round(s.acabado ?? 0), finK = fin === 2 ? 2.1 : fin === 3 ? 1.7 : fin === 4 ? 0.45 : 1;
        const pm = escenaPatternMs(s, pat);
        const ms = tr === 1 ? 8.5 * work : tr === 2 ? 7.5 * work : tr === 3 ? 2 + (pat === 1 ? 2 : 0.5) + pm : tr === 4 ? 2.5 + (pat === 1 ? 2 : 0.5) + pm
          : tr === 5 ? 4 * work + 0.6 * (s.rebotes ?? 6)
          : tr === 6 ? 2 + 0.095 * (s.snPasos ?? 20) * (s.snIter ?? 12) + ((s.snCenir ?? 0) > 0 ? 8.5 * (s.snPasos ?? 20) * escenaCost(l.shape.program) / 1e4 : 0) + pm
            + ((s.snCampo ?? 0) > 0 || (s.snInicioCampo ?? 0) > 0 ? 3.3 * (s.kfIter ?? 12) / 12 : 0)
          : tr === 7 ? 8.5 * work
          : tr === 8 ? (Math.round(s.relGrabado ?? 0) === 1 ? 70 : 50) * ((s.relDetalle ?? 1) > 0.5 ? 1 : 0.85)
          : tr === 10 ? 92 * (0.4 + 0.6 * (s.tpPasos ?? 180) / 180)
          : tr === 11 ? 100 * ((s.lavSuperficie ?? 1) >= 2 ? 1.2 : 1) * (0.4 + 0.6 * (s.lavPasos ?? 128) / 128)
          : tr === 9 ? 85 + ((s.esmForma ?? 0) > 0.5 ? 8.5 * 220 * escenaCost(l.shape.program) / 1e4 : 0)
          : ((Math.round(s.camara ?? 1) === 1 ? 2 : 0.6) * work + (pat === 1 ? 10 : pat === 2 ? 5 : 3) + pm) * finK;
        f.escena += ms / 12;
        break;
      }
      case 'forma': {
        const pc = 0.5 + programCost(l.shape.program) / 1000, read = Math.round(s.reading ?? 0);
        f.forma += read === 1 ? pc * 0.25 : (s.steps ?? 80) / 64 * pc * (read === 2 ? 1.2 : 1);
        break;
      }
      case 'field': f.field += (s.octaves ?? 5) / 5 * (1 + Math.round(s.stages ?? 1)); break;
      case 'weave': {
        const it = Math.round(s.iterate ?? 1), samples = (s.relief ?? 0) > 0 || (s.ink ?? 0) > 0 ? ((s.ink ?? 0) > 0 ? 5 : 3) : 1;
        if (Math.round(s.motif ?? 0) === 2) f.weaveFlow += it * (s.strands ?? 5) / 5 * samples; else f.weave += it;
        f.weaveRelief += samples - 1;
        break;
      }
      case 'knot': f.knot += (s.segments ?? 110) / 100 * inst; break;
      case 'hopf': f.hopf += (s.count ?? 32) / 32 * inst; break;
    }
    if (l.shade.type === 'lit') f.litGlow += (l.shade.params.glowSamples ?? 0) / 24 * inst;
    if ((l.chroma?.amount ?? 0) > 0) f.chroma += 1;
  }
  // the post-process pass (depth of field: 25 taps; bloom: mipmaps and 8 taps)
  if ((scene.finish?.dof ?? 0) > 0) f.escena += 2 / 12;
  if ((scene.finish?.bloom ?? 0) > 0) f.escena += 1.5 / 12;
  return f;
}
/** weights fitted (least squares) against per-template timings; unit ≈ 10 ms in the reference harness */
export const COST_WEIGHTS: Record<(typeof COST_FEATURES)[number], number> = { accumSteps: 1.898, accumSurface: 0.156, accumExtras: 0.292, accumWave: 5.667, accumShafts: 1.036, volTunnel: 1.181, volObject: 0.24, forma: 0.25, escena: 1, field: 0.063, weave: 0.015, weaveFlow: 6.68, weaveRelief: 0.223, knot: 3.215, hopf: 5.247, litGlow: 0.972, layers: 0.251, chroma: 0.892 };
/** provisional budget (to be recalibrated with device bench results): above it a scene is flagged as heavy */
export const COST_BUDGET = 6;
/** relative cost estimate of a scene */
export function sceneCost(scene: Scene): number {
  const f = costFeatures(scene);
  let c = 0;
  for (const k of COST_FEATURES) c += f[k] * COST_WEIGHTS[k];
  return +Math.max(0.1, c).toFixed(2);
}
