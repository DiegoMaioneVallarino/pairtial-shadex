/**
 * Taste and novelty.
 *  - Taste: every scene is reduced to traits (style, shapes, materials, journey geometry, influence targets and
 *    curves, blends, palette hue). Choosing, saving, varying or crossing a scene raises its traits; the ones
 *    left unchosen in a batch drop a little. The generator then picks with those weights.
 *  - Novelty: a small fingerprint of each thumbnail (composition, hue spread, saturation). Proposals that look
 *    least like anything already seen win.
 */
import type { Scene } from './ir';
import { SHAPES, SHADES } from './primitives';
import { ARCHETYPES } from './generate';

export interface Taste { v: 1; scores: Record<string, number>; events: number }
export const emptyTaste = (): Taste => ({ v: 1, scores: {}, events: 0 });

function hueBin(hex: string): number {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16);
  const r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  if (mx - mn < 0.08) return -1;                                   // greys have no hue
  let h = mx === r ? (g - b) / (mx - mn) : mx === g ? 2 + (b - r) / (mx - mn) : 4 + (r - g) / (mx - mn);
  h = (h * 60 + 360) % 360;
  return Math.floor(h / 60);
}

/** the traits a scene is made of (what taste learns about) */
export function traits(s: Scene): string[] {
  const t = new Set<string>();
  if (s.meta?.archetype) t.add(`arch:${s.meta.archetype}`);
  for (const l of s.layers) {
    if (!l.visible) continue;
    t.add(`shape:${l.shape.type}`); t.add(`shade:${l.shade.type}`);
    if (l.blend && l.blend !== 'normal') t.add(`blend:${l.blend}`);
    const p = l.shape.params;
    if (l.shape.type === 'accum') { t.add(`read:${Math.round(p.reading ?? 0)}`); t.add(`geo:${Math.round(p.geoA ?? 0)}`); if ((p.path ?? 0) > 0) t.add(`path:${Math.round(p.path)}`); }
    if (l.shape.type === 'weave') t.add(`motif:${Math.round(p.motif ?? 0)}`);
    if (l.shape.type === 'volume') t.add(`vol:${Math.round(p.kind ?? 0)}`);
    if (l.shape.type === 'escena') {
      for (const k of ['camara', 'trazado', 'coords', 'patron', 'colorPor', 'entorno', 'suelo']) t.add(`escena:${k}:${Math.round(p[k] ?? 0)}`);
      for (const m of (l.shape.program ?? '').matchAll(/"op":"([a-z0-9]+\.[a-zA-Z0-9]+)"/g)) t.add(`op:${m[1]}`);
    }
    if (l.shape.type === 'forma') {
      t.add(`forma:read:${Math.round(p.reading ?? 0)}`); t.add(`forma:tint:${Math.round(p.tint ?? 0)}`);
      for (const m of (l.shape.program ?? '').matchAll(/"op":"((?:dom|def|comb)\.[a-z]+)"/g)) t.add(`op:${m[1]}`);
    }
    for (const inf of l.influences ?? []) { t.add(`target:${inf.target}`); t.add(`channel:${inf.channel}`); t.add(`curve:${inf.curve ?? 'lineal'}`); t.add(`source:${inf.source}`); }
    const hb = hueBin(l.shade.palette?.[1] ?? '#808080');
    if (hb >= 0) t.add(`hue:${hb}`);
  }
  return [...t];
}

/** learn from one signal (+ liked, − passed over); recent signals weigh more than old ones */
export function learn(taste: Taste, s: Scene, signal: number) {
  const decay = 0.985;
  for (const k of Object.keys(taste.scores)) { taste.scores[k] *= decay; if (Math.abs(taste.scores[k]) < 0.02) delete taste.scores[k]; }
  for (const k of traits(s)) taste.scores[k] = Math.max(-4, Math.min(6, (taste.scores[k] ?? 0) + signal));
  taste.events++;
}

/** multiplier for a trait: 1 = neutral, up to ~3.5× for loved traits, down to ~0.4× for disliked ones */
export function traitWeight(taste: Taste | null, trait: string): number {
  if (!taste) return 1;
  const s = taste.scores[trait] ?? 0;
  return Math.exp(Math.max(-2, Math.min(3, s)) * 0.42);
}

/** the strongest likes, for showing what has been learnt */
export function topTraits(taste: Taste, n = 5): string[] {
  return Object.entries(taste.scores).filter(([, v]) => v > 0.5).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k]) => k);
}

const TRAIT_LABEL: Record<string, string> = {
  'shape:accum': 'viajes fractales', 'shape:weave': 'tejidos 2D', 'shape:field': 'campos de ruido', 'shape:volume': 'volúmenes 3D', 'shape:ribbon': 'cintas',
  'shape:knot': 'nudos', 'shape:hopf': 'Hopf', 'shade:emit': 'luz acumulada', 'shade:holo': 'holofoil', 'shade:glass': 'vidrio', 'shade:silk': 'seda', 'shade:glow': 'glow',
  'shade:lit': 'luz espacial', 'target:remap': 'remapeos', 'target:warp': 'desplazamientos', 'target:time': 'tiempos desfasados', 'target:mask': 'recortes', 'target:tint': 'cambios de paleta',
  'target:param': 'parámetros modulados', 'read:0': 'espejos', 'read:1': 'membranas', 'read:2': 'estrellas', 'read:3': 'superficies', 'arch:crisol': 'híbridos',
};
export const traitLabel = (k: string) => {
  if (TRAIT_LABEL[k]) return TRAIT_LABEL[k];
  const [kind, v] = k.split(':');
  if (kind === 'hue') return ['rojos', 'amarillos', 'verdes', 'cianes', 'azules', 'magentas'][+v] ?? k;
  const label = kind === 'shape' ? (SHAPES as Record<string, { label?: string }>)[v]?.label : kind === 'shade' ? (SHADES as Record<string, { label?: string }>)[v]?.label
    : kind === 'arch' ? ARCHETYPES.find(a => a.id === v)?.label : undefined;
  return (label ?? v).toLowerCase();
};

/* novelty ---------------------------------------------------------------------------------- */
/** 48-number fingerprint of a thumbnail: 8×5 brightness grid, 6 hue bins weighted by saturation, mean saturation, mean light */
export function fingerprint(src: CanvasImageSource): number[] | null {
  const W = 32, H = 20;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true });
  if (!g) return null;
  g.drawImage(src, 0, 0, W, H);
  const d = g.getImageData(0, 0, W, H).data;
  const grid = new Array(40).fill(0), hue = new Array(6).fill(0);
  let sat = 0, lum = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4, r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255;
    const L = r * 0.3 + gg * 0.59 + b * 0.11, mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), S = mx - mn;
    grid[Math.floor(y / 4) * 8 + Math.floor(x / 4)] += L / 16;
    lum += L; sat += S;
    if (S > 0.08) { let h = mx === r ? (gg - b) / S : mx === gg ? 2 + (b - r) / S : 4 + (r - gg) / S; h = (h * 60 + 360) % 360; hue[Math.floor(h / 60) % 6] += S; }
  }
  const n = W * H, hs = hue.reduce((a, v) => a + v, 0) || 1;
  return [...grid, ...hue.map(v => v / hs * 1.5), sat / n * 2, lum / n].map(v => +v.toFixed(3));
}

const dist = (a: number[], b: number[]) => { let s = 0; for (let i = 0; i < a.length; i++) s += (a[i] - b[i]) ** 2; return Math.sqrt(s); };
/** how unlike everything in the archive a fingerprint is (mean distance to its 5 nearest) */
export function novelty(fp: number[], archive: number[][]): number {
  if (!archive.length) return 1;
  const ds = archive.map(a => dist(fp, a)).sort((x, y) => x - y).slice(0, 5);
  return ds.reduce((a, v) => a + v, 0) / ds.length;
}
