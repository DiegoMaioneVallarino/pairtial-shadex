/**
 * Shadex Editor — framework-free so it can be mounted anywhere (React wrapper, plain page).
 * The editor only ever touches the IR; the renderer reads the IR every frame.
 */
import { clone, newId, MAX_LIGHTS, MAX_REPEAT, MAX_SHEETS, type Ease, type Repeat, type Fusion, type Scene, type Layer, type Light, type Group, type ShapeType, type ShadeType, type BlendMode, type Hex, type Influence, type InflChannel, type InflTarget, type InflCurve, INFL_CURVES, MAX_INFLUENCES } from '../core/ir';
import { SHAPES, SHADES, defaults, type ParamDef } from '../core/primitives';
import { PRESETS, PRESET_LABELS, makeLayer, makeLight, makeGroup } from '../core/presets';
import { ShadexRenderer } from '../core/runtime';
import { animValue } from '../core/compiler';
import { toEmbed, toJSON, toShadertoy, encodeScene, decodeScene, validateScene } from '../core/export';
import { generate, mutate, cross, breed, setTaste, newSeed, rng, randomInfluence, ARCHETYPES, sceneFingerprint, noveltyOf, sigBits, escenaScene, type Archetype } from '../core/generate';
import { parseProgram, randomProgram, mutateProgram, nudgeProgram, describeProgram, countNodes, buildField, DEFAULT_PROGRAM, type ProgNode } from '../engine/program';
import { getOp } from '../engine/registry';
import { parseEscena, describeEscena, DEFAULT_ESCENA, escenaGroupUsed } from '../core/escena';
import { ESCENA_PRESETS } from '../core/escenaPresets';
import { emptyTaste, learn, topTraits, traitLabel, fingerprint, novelty, type Taste } from '../core/taste';
import { applyQuality, sceneCost, COST_BUDGET, TIERS, TIER_LABEL, type Tier } from '../core/quality';
import { runBench } from './bench';
import { buildGeometryLab, type GeoLabState } from './geometry';
import { Cooker } from '../engine';
import { detectStore, saveFile, type LibraryStore, type LibraryItem } from './library';

type Sel = { kind: 'layer'; id: string } | { kind: 'light'; id: string } | { kind: 'group'; id: string } | { kind: 'background' } | { kind: 'finish' } | { kind: 'field' };
type Attrs = Record<string, unknown> & { class?: string; style?: string };
type Binding = { input: HTMLInputElement; num: HTMLInputElement; get: () => number; path?: string; fmt: (v: number) => string; paint: (v: number) => void };

const STORE_KEY = 'shadex:scene:v0.5';

function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...kids: (Node | string | null | false | undefined)[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'class') el.className = String(v);
    else if (k in el && k !== 'style' && k !== 'list') (el as unknown as Record<string, unknown>)[k] = v;
    else el.setAttribute(k, String(v));
  }
  for (const kid of kids) if (kid !== null && kid !== undefined && kid !== false) el.append(kid);
  return el;
}

const ICON = {
  eye: '<svg viewBox="0 0 24 24"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>',
  eyeOff: '<svg viewBox="0 0 24 24"><path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/></svg>',
  up: '<svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg>',
  down: '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>',
  copy: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  undo: '<svg viewBox="0 0 24 24"><path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg>',
  redo: '<svg viewBox="0 0 24 24"><path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M7 5v14l12-7z"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>',
  dice: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="4"/><circle cx="9" cy="9" r="1.2"/><circle cx="15" cy="15" r="1.2"/><circle cx="15" cy="9" r="1.2"/><circle cx="9" cy="15" r="1.2"/></svg>',
  spark: '<svg viewBox="0 0 24 24"><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/></svg>',
  export: '<svg viewBox="0 0 24 24"><path d="M12 15V3M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>',
  import: '<svg viewBox="0 0 24 24"><path d="M12 3v12M7 10l5 5 5-5"/><path d="M5 17v2a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-2"/></svg>',
  field: '<svg viewBox="0 0 24 24"><path d="M3 8c3-3 6 3 9 0s6 3 9 0M3 13c3-3 6 3 9 0s6 3 9 0M3 18c3-3 6 3 9 0s6 3 9 0"/></svg>',
  bg: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="9" cy="10" r="3"/><circle cx="15" cy="15" r="4"/></svg>',
  finish: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 0 0 16z"/></svg>',
  ribbon: '<svg viewBox="0 0 24 24"><path d="M2 15c4-8 8 4 12-4s6-2 8-3"/><path d="M2 19c4-8 8 4 12-4s6-2 8-3"/></svg>',
  arc: '<svg viewBox="0 0 24 24"><path d="M4 20A16 16 0 0 1 20 4"/><path d="M9 20a11 11 0 0 1 11-11"/></svg>',
  orb: '<svg viewBox="0 0 24 24"><circle cx="9" cy="12" r="6"/><circle cx="16" cy="13" r="5"/></svg>',
  blob: '<svg viewBox="0 0 24 24"><path d="M12 3c5 0 9 3 8 8s-3 10-9 10-8-4-8-9 4-9 9-9Z"/></svg>',
  circle: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/></svg>',
  box: '<svg viewBox="0 0 24 24"><rect x="4" y="6" width="16" height="12" rx="3"/></svg>',
  polygon: '<svg viewBox="0 0 24 24"><path d="M12 3l8 9-8 9-8-9z"/></svg>',
  light: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.5"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/></svg>',
  wand: '<svg viewBox="0 0 24 24"><path d="M4 20 15 9"/><path d="M14 4v3M19 9h-3M17.5 5.5l-2 2M18 14v2M20 15h-4M8 4v2M9 5H7"/></svg>',
  cube: '<svg viewBox="0 0 24 24"><path d="M12 3.2 20 7.6v8.8L12 20.8 4 16.4V7.6z"/><path d="M4 7.6 12 12l8-4.4M12 12v8.8"/></svg>',
  grid: '<svg viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/></svg>',
  library: '<svg viewBox="0 0 24 24"><path d="M5 4h3v16H5zM10 4h3v16h-3z"/><path d="m15.5 5 3-.8 3.6 15.4-3 .8z"/></svg>',
  save: '<svg viewBox="0 0 24 24"><path d="M6 3h10l4 4v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M8 3v5h7V3M8 21v-6h8v6"/></svg>',
  heart: '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-9-9.2C1.6 7.3 4 4 7.3 4c2 0 3.6 1.1 4.7 2.7C13.1 5.1 14.7 4 16.7 4 20 4 22.4 7.3 21 10.8 19 15.6 12 20 12 20z"/></svg>',
  symbol: '<svg viewBox="0 0 24 24"><path d="M12 3l3 6 6 .8-4.5 4.2 1.1 6L12 17l-5.6 3 1.1-6L3 9.8 9 9z"/></svg>',
  sweep: '<svg viewBox="0 0 24 24"><path d="M4 20L20 4"/><path d="M2 13l7-7M11 22l7-7" opacity=".4"/><path d="M15 3l1 2.5L18.5 6.5 16 7.5 15 10 14 7.5 11.5 6.5 14 5.5z"/></svg>',
  linear: '<svg viewBox="0 0 24 24"><path d="M3 17L21 7"/><path d="M3 12L15 5.5M9 18.5 21 12" opacity=".45"/></svg>',
  superformula: '<svg viewBox="0 0 24 24"><path d="M12 3c1.5 4 3.5 5.5 8 6-3.5 2.4-4.3 4.5-3 9-3.6-2.6-6.4-2.6-10 0 1.3-4.5.5-6.6-3-9 4.5-.5 6.5-2 8-6z"/></svg>',
  hopf: '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="12" rx="9" ry="4"/><ellipse cx="12" cy="12" rx="4" ry="9"/><ellipse cx="12" cy="12" rx="7" ry="6" transform="rotate(35 12 12)"/></svg>',
  weave: '<svg viewBox="0 0 24 24"><path d="M3 8c3-4 6 4 9 0s6 4 9 0M3 16c3-4 6 4 9 0s6 4 9 0M8 3v18M16 3v18"/></svg>',
  accum: '<svg viewBox="0 0 24 24"><path d="M12 12m-1 0a1 1 0 1 0 2 0a1 1 0 1 0-2 0M5 5l4 4M19 5l-4 4M5 19l4-4M19 19l-4-4M3 12h4M17 12h4M12 3v4M12 17v4"/></svg>',
  escena: '<svg viewBox="0 0 24 24"><path d="M3 12c3-6 15-6 18 0c-3 6-15 6-18 0z"/><circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3"/></svg>',
  forma: '<svg viewBox="0 0 24 24"><path d="M12 3c4 2 7 4 7 8s-3 9-7 10c-4-1-7-6-7-10s3-6 7-8z"/><path d="M8 9c2 1 6 1 8 0M7 14c3 1.5 7 1.5 10 0"/></svg>',
  volume: '<svg viewBox="0 0 24 24"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3zM4 7.5l8 4.5 8-4.5M12 12v9"/></svg>',
  knot: '<svg viewBox="0 0 24 24"><path d="M12 4c4 0 6 3 4.5 6S9 13 7.5 16 8 21 12 20s5-4 3.5-7S8 10 7.5 7 8 4 12 4z"/></svg>',
  particles: '<svg viewBox="0 0 24 24"><circle cx="5" cy="6" r="1.4"/><circle cx="12" cy="4" r="1"/><circle cx="18" cy="9" r="1.6"/><circle cx="8" cy="14" r="1.1"/><circle cx="15" cy="17" r="1.3"/><circle cx="20" cy="20" r="1"/><circle cx="4" cy="20" r="1.2"/></svg>',
};
const icon = (k: keyof typeof ICON, cls = '') => { const s = h('span', { class: `sx-ico ${cls}` }); s.innerHTML = ICON[k]; return s; };

const CURVE_LABEL: Record<InflCurve, string> = { lineal: 'Lineal', suave: 'Suave', umbral: 'Umbral (todo o nada)', pulso: 'Pulso (máximo en medios)', invertida: 'Invertida', ondas: 'Ondas (repite)', escalones: 'Escalones' };
const EASE_LABELS: [Ease, string][] = [['apple', 'Apple (lento–rápido–lento)'], ['smooth', 'Suave'], ['spring', 'Resorte (rebasa y se asienta)'], ['bounce', 'Rebote'], ['outQuart', 'Frenada (sale rápido, llega suave)'], ['outExpo', 'Disparo (explota y se frena)'], ['linear', 'Lineal']];
const BLENDS: [BlendMode, string][] = [['normal', 'Normal'], ['add', 'Sumar luz'], ['screen', 'Trama'], ['multiply', 'Multiplicar']];
const ASPECTS: [number, string][] = [[1.9, 'Tarjeta ancha'], [1.35, 'Tarjeta alta'], [16 / 9, 'Hero 16:9'], [1.6, 'Panorámica'], [1, 'Cuadrado'], [9 / 16, 'Móvil 9:16']];

/* colour helpers for palette generation ----------------------------------------------------- */
const hsl = (hue: number, s: number, l: number): Hex => {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => { const k = (n + hue / 30) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return '#' + [f(0), f(8), f(4)].map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join('');
};
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const randomPalette = (): [Hex, Hex, Hex] => {
  const base = Math.random() * 360, step = rand(18, 55) * (Math.random() < 0.5 ? -1 : 1);
  return [hsl(base, rand(0.75, 1), rand(0.3, 0.45)), hsl(base + step, rand(0.8, 1), rand(0.5, 0.62)), hsl(base + step * 2, rand(0.6, 1), rand(0.78, 0.9))];
};

export interface EditorOptions {
  /** start scene; otherwise URL hash → saved draft → Silvana preset */
  scene?: Scene;
  onChange?: (scene: Scene) => void;
  /** where the library lives; detected automatically when omitted */
  store?: LibraryStore;
}

export class ShadexEditor {
  private scene: Scene;
  private sel: Sel;
  private past: string[] = [];
  private future: string[] = [];
  private renderer: ShadexRenderer | null = null;
  private playing = true;
  private time = 0;
  private last = 0;
  private raf = 0;
  private resScale = 0.75;
  private previewTier: Tier = 'alta';
  private viewCache: { sig: string; tier: Tier; scene: Scene } | null = null;
  private pageLight = false;
  private frames = 0;
  private fpsT = 0;

  private root: HTMLElement;
  private layersEl!: HTMLElement;
  private inspectorEl!: HTMLElement;
  private stageEl!: HTMLElement;
  private cardEl!: HTMLElement;
  private canvas!: HTMLCanvasElement;
  private markerEl!: HTMLElement;
  private lightLayer!: HTMLElement;
  private errorEl!: HTMLElement;
  private fpsEl!: HTMLElement;
  private diagEl!: HTMLElement;
  private nameInput!: HTMLInputElement;
  private presetSelect!: HTMLSelectElement;
  private aspectSelect!: HTMLSelectElement;
  private playBtn!: HTMLButtonElement;
  private toastEl!: HTMLElement;
  private ro: ResizeObserver | null = null;
  private saveTimer = 0;
  private store: LibraryStore | null = null;
  private storeP: Promise<LibraryStore> | null = null;
  private libId: string | null = null;
  private libCache = new Map<string, LibraryItem>();
  private thumbCanvas: HTMLCanvasElement | null = null;
  private thumbR: ShadexRenderer | null = null;
  private explore: { scenes: Scene[]; thumbs: string[]; arch: Archetype | 'any'; strength: number; parents: Scene[]; generation: number; useTaste: boolean; novel: boolean } =
    { scenes: [], thumbs: [], arch: 'any', strength: 0.3, parents: [], generation: 0, useTaste: true, novel: false };
  /** what the person keeps choosing (persists in this browser) */
  private taste: Taste = (() => { try { const t = JSON.parse(localStorage.getItem('shadex:taste:v1') ?? 'null'); if (t && t.v === 1 && t.scores) return t as Taste; } catch { /* storage off */ } return emptyTaste(); })();
  /** fingerprints of what has already been shown, for novelty search */
  private seen: number[][] = (() => { try { const a = JSON.parse(localStorage.getItem('shadex:seen:v1') ?? '[]'); if (Array.isArray(a)) return a.filter(x => Array.isArray(x)); } catch { /* storage off */ } return []; })();
  private saveTaste() { try { localStorage.setItem('shadex:taste:v1', JSON.stringify(this.taste)); localStorage.setItem('shadex:seen:v1', JSON.stringify(this.seen.slice(-400).map(v => v.map(x => +x.toFixed(3))))); } catch { /* storage off */ } }
  private like(sc: Scene, signal: number) { learn(this.taste, sc, signal); this.saveTaste(); }

  constructor(host: HTMLElement, private opts: EditorOptions = {}) {
    this.scene = opts.scene ?? this.initialScene();
    this.sel = this.scene.layers.length ? { kind: 'layer', id: this.scene.layers[this.scene.layers.length - 1].id } : { kind: 'background' };
    this.root = h('div', { class: 'sx-app' });
    host.append(this.root);
    if (/[?&#]bench\b/.test(location.search + location.hash)) setTimeout(() => runBench(this.root), 300);
    this.build();
    try {
      this.renderer = new ShadexRenderer(this.canvas);
    } catch (e) {
      this.showError((e as Error).message);
    }
    this.renderLayers();
    this.renderInspector();
    this.layoutCard();
    this.ro = new ResizeObserver(() => this.layoutCard());
    this.ro.observe(this.stageEl);
    window.addEventListener('keydown', this.onKey);
    this.raf = requestAnimationFrame(this.loop);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    window.removeEventListener('keydown', this.onKey);
    this.ro?.disconnect();
    this.renderer?.dispose();
    this.root.remove();
  }

  getScene(): Scene { return clone(this.scene); }

  setScene(s: Scene, record = true, libId: string | null = null) {
    if (record) this.record();
    this.libId = libId;
    this.scene = clone(s);
    const top = this.scene.layers[this.scene.layers.length - 1];
    this.sel = top ? { kind: 'layer', id: top.id } : { kind: 'background' };
    this.refreshAll();
    this.changed();
  }

  /* ---------------------------------------------------------------------------------------- */
  private initialScene(): Scene {
    const m = /[#&]s=([A-Za-z0-9_-]+)/.exec(location.hash);
    if (m) { const s = decodeScene(m[1]); if (s) return s; }
    const preset = new URLSearchParams(location.search).get('preset');
    if (preset && PRESETS[preset]) return PRESETS[preset]();
    try {
      const saved = localStorage.getItem(STORE_KEY);
      if (saved) { const s = validateScene(JSON.parse(saved)); if (s) return s; }
    } catch { /* storage unavailable */ }
    return PRESETS.esfera();
  }

  private record() {
    this.past.push(JSON.stringify(this.scene));
    if (this.past.length > 120) this.past.shift();
    this.future = [];
  }
  private undo() {
    const prev = this.past.pop();
    if (!prev) return;
    this.future.push(JSON.stringify(this.scene));
    this.scene = JSON.parse(prev);
    this.fixSelection();
    this.refreshAll();
    this.changed();
  }
  private redo() {
    const next = this.future.pop();
    if (!next) return;
    this.past.push(JSON.stringify(this.scene));
    this.scene = JSON.parse(next);
    this.fixSelection();
    this.refreshAll();
    this.changed();
  }
  private fixSelection() {
    if (this.sel.kind === 'group') {
      const id = this.sel.id;
      if (!this.scene.groups.some(g => g.id === id)) this.sel = { kind: 'background' };
    }
    if (this.sel.kind === 'light') {
      const id = this.sel.id;
      if (!this.scene.lights.some(l => l.id === id)) this.sel = { kind: 'background' };
    }
    if (this.sel.kind === 'layer') {
      const id = this.sel.id;
      if (!this.scene.layers.some(l => l.id === id)) {
        const top = this.scene.layers[this.scene.layers.length - 1];
        this.sel = top ? { kind: 'layer', id: top.id } : { kind: 'background' };
      }
    }
  }
  /** called after every committed edit */
  private changed() {
    clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => {
      try { localStorage.setItem(STORE_KEY, JSON.stringify(this.scene)); } catch { /* ignore */ }
    }, 300);
    this.opts.onChange?.(this.getScene());
  }
  private refreshAll() {
    this.nameInput.value = this.scene.name;
    this.aspectSelect.value = String(this.nearestAspect());
    this.renderLayers();
    this.renderInspector();
    this.layoutCard();
  }
  private get group(): Group | undefined {
    const sel = this.sel;
    return sel.kind === 'group' ? this.scene.groups.find(g => g.id === sel.id) : undefined;
  }
  private get light(): Light | undefined {
    const sel = this.sel;
    return sel.kind === 'light' ? this.scene.lights.find(l => l.id === sel.id) : undefined;
  }
  private get layer(): Layer | undefined {
    const sel = this.sel;
    return sel.kind === 'layer' ? this.scene.layers.find(l => l.id === sel.id) : undefined;
  }

  /* ---------------------------------------------------------------------------------------- */
  private build() {
    this.nameInput = h('input', { class: 'sx-name', value: this.scene.name, spellcheck: false, 'aria-label': 'Nombre de la pieza' });
    this.nameInput.addEventListener('change', () => { this.record(); this.scene.name = this.nameInput.value.trim() || 'Sin título'; this.changed(); });

    this.presetSelect = h('select', { class: 'sx-select', 'aria-label': 'Plantillas' },
      h('option', { value: '' }, 'Plantillas…'),
      ...Object.keys(PRESETS).map(k => h('option', { value: k }, PRESET_LABELS[k] ?? k)));
    this.presetSelect.addEventListener('change', () => {
      const k = this.presetSelect.value;
      if (k && PRESETS[k]) this.setScene(PRESETS[k]());
      this.presetSelect.value = '';
    });

    this.aspectSelect = h('select', { class: 'sx-select', 'aria-label': 'Proporción' },
      ...ASPECTS.map(([v, l]) => h('option', { value: String(v) }, l)));
    this.aspectSelect.value = String(this.nearestAspect());
    this.aspectSelect.addEventListener('change', () => { this.record(); this.scene.aspect = parseFloat(this.aspectSelect.value); this.layoutCard(); this.changed(); });

    this.playBtn = h('button', { class: 'sx-btn sx-btn--icon', title: 'Reproducir / pausar (espacio)', onclick: () => this.togglePlay() }, icon('pause'));
    this.fpsEl = h('span', { class: 'sx-fps' }, '— fps');
    this.diagEl = h('span', { class: 'sx-diag', title: 'Vectores de uniforms usados / máximo de esta GPU · tiempo de la última compilación' }, '');

    const header = h('header', { class: 'sx-header' },
      h('div', { class: 'sx-brand' }, h('span', { class: 'sx-logo' }), h('strong', {}, 'Shadex'), h('span', { class: 'sx-tag' }, 'editor 0.1')),
      h('div', { class: 'sx-header__mid' }, this.nameInput, this.presetSelect),
      h('div', { class: 'sx-header__right' },
        h('button', { class: 'sx-btn sx-btn--icon', title: 'Deshacer (Ctrl+Z)', onclick: () => this.undo() }, icon('undo')),
        h('button', { class: 'sx-btn sx-btn--icon', title: 'Rehacer (Ctrl+Shift+Z)', onclick: () => this.redo() }, icon('redo')),
        h('span', { class: 'sx-hsep' }),
        h('button', { class: 'sx-btn', title: 'Escena nueva, aleatoria pero coherente', onclick: () => this.generateNew() }, icon('wand'), h('span', {}, 'Generar')),
        h('button', { class: 'sx-btn', title: 'Explorar: seis propuestas y sus variaciones', onclick: () => this.openExplore() }, icon('grid'), h('span', {}, 'Explorar')),
        h('button', { class: 'sx-btn', title: 'Laboratorio de geometría: campos → malla 3D → .glb', onclick: () => this.openGeometry() }, icon('cube'), h('span', {}, 'Geometría')),
        h('button', { class: 'sx-btn sx-btn--icon', title: 'Pequeña variación de la capa seleccionada', onclick: () => this.vary() }, icon('spark')),
        h('span', { class: 'sx-hsep' }),
        h('button', { class: 'sx-btn', title: 'Biblioteca de escenas guardadas', onclick: () => this.openLibrary() }, icon('library'), h('span', {}, 'Biblioteca')),
        h('button', { class: 'sx-btn', title: 'Guardar en la biblioteca (Ctrl+S)', onclick: () => this.saveToLibrary() }, icon('save'), h('span', {}, 'Guardar')),
        h('button', { class: 'sx-btn sx-btn--icon', title: 'Importar JSON', onclick: () => this.openImport() }, icon('import')),
        h('button', { class: 'sx-btn sx-btn--primary', onclick: () => this.openExport() }, icon('export'), h('span', {}, 'Exportar')),
      ));

    this.layersEl = h('div', { class: 'sx-layers' });
    const addMenu = h('div', { class: 'sx-add-menu', hidden: true },
      ...(Object.keys(SHAPES) as ShapeType[]).map(t =>
        h('button', { class: 'sx-add-item', onclick: () => { addMenu.hidden = true; this.addLayer(t); } },
          icon(t as keyof typeof ICON), h('span', {}, h('strong', {}, SHAPES[t].label), h('small', {}, SHAPES[t].hint)))));
    const addBtn = h('button', { class: 'sx-btn sx-btn--add', onclick: (e: Event) => { e.stopPropagation(); addMenu.hidden = !addMenu.hidden; } }, icon('plus'), h('span', {}, 'Añadir forma'));
    document.addEventListener('click', e => { if (!addMenu.contains(e.target as Node)) addMenu.hidden = true; });

    const left = h('aside', { class: 'sx-panel sx-panel--left' },
      h('div', { class: 'sx-panel__title' }, 'Capas'),
      h('div', { class: 'sx-add' }, addBtn, addMenu),
      h('button', { class: 'sx-btn sx-btn--sm sx-graphbtn', title: 'Ver y conectar cómo se influyen las capas', onclick: () => this.openGraph() }, icon('wand'), h('span', {}, 'Grafo de influencias')),
      this.layersEl);

    this.canvas = h('canvas', { class: 'sx-canvas' });
    this.markerEl = h('div', { class: 'sx-marker' });
    this.errorEl = h('pre', { class: 'sx-error', hidden: true });
    this.lightLayer = h('div', { class: 'sx-lights' });
    this.cardEl = h('div', { class: 'sx-card' }, this.canvas, this.markerEl, this.lightLayer);
    this.bindCanvas();

    const res = h('input', { type: 'range', min: '0.25', max: '1', step: '0.05', value: String(this.resScale), class: 'sx-mini-range', 'aria-label': 'Resolución' }) as HTMLInputElement;
    const resLabel = h('span', { class: 'sx-dim' }, `${Math.round(this.resScale * 100)} %`);
    res.addEventListener('input', () => { this.resScale = parseFloat(res.value); resLabel.textContent = `${Math.round(this.resScale * 100)} %`; this.layoutCard(); });
    const tierSel = h('select', { class: 'sx-select sx-select--sm', title: 'Calidad de la vista previa: así se verá en dispositivos que bajen de nivel' },
      ...TIERS.map(t => h('option', { value: t }, `Calidad ${TIER_LABEL[t].toLowerCase()}`))) as HTMLSelectElement;
    tierSel.value = this.previewTier;
    tierSel.addEventListener('change', () => { this.previewTier = tierSel.value as Tier; this.viewCache = null; });
    const pageBtn = h('button', { class: 'sx-chip', onclick: () => { this.pageLight = !this.pageLight; this.stageEl.classList.toggle('is-light', this.pageLight); pageBtn.textContent = this.pageLight ? 'Página clara' : 'Página oscura'; } }, 'Página oscura');

    this.stageEl = h('section', { class: 'sx-stage' }, this.cardEl, this.errorEl);
    const stageWrap = h('div', { class: 'sx-stage-wrap' },
      this.stageEl,
      h('div', { class: 'sx-stagebar' },
        this.playBtn, this.aspectSelect, pageBtn, tierSel,
        h('button', { class: 'sx-chip', title: 'Mide compilación y fps de todas las plantillas en este dispositivo', onclick: () => runBench(this.root) }, 'Medir dispositivo'),
        h('label', { class: 'sx-res' }, h('span', { class: 'sx-dim' }, 'Resolución'), res, resLabel),
        h('span', { class: 'sx-hint' }, 'Arrastra para mover · rueda para escalar'),
        this.diagEl,
        this.fpsEl));

    this.inspectorEl = h('aside', { class: 'sx-panel sx-panel--right' });
    this.toastEl = h('div', { class: 'sx-toast', role: 'status' });
    this.root.append(header, h('div', { class: 'sx-body' }, left, stageWrap, this.inspectorEl), this.toastEl);
  }

  private nearestAspect() {
    return ASPECTS.reduce((b, [v]) => Math.abs(v - this.scene.aspect) < Math.abs(b - this.scene.aspect) ? v : b, ASPECTS[0][0]);
  }

  private layoutCard() {
    const r = this.stageEl.getBoundingClientRect();
    const pad = r.width < 600 ? 16 : 40;
    const aw = Math.max(50, r.width - pad * 2), ah = Math.max(50, r.height - pad * 2);
    let w = aw, hh = aw / this.scene.aspect;
    if (hh > ah) { hh = ah; w = ah * this.scene.aspect; }
    this.cardEl.style.width = `${Math.round(w)}px`;
    this.cardEl.style.height = `${Math.round(hh)}px`;
    this.cardEl.style.borderRadius = `${this.scene.radius}px`;
    this.cardEl.style.background = this.scene.background.base;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.max(1, Math.round(w * dpr * this.resScale));
    this.canvas.height = Math.max(1, Math.round(hh * dpr * this.resScale));
    this.updateMarker();
  }

  private updateMarker() {
    this.renderLightHandles();
    const g = this.group;
    const l = this.layer;
    const at = g ?? l?.transform;
    if (!at) { this.markerEl.hidden = true; return; }
    const H = this.cardEl.clientHeight, W = this.cardEl.clientWidth;
    // a layer inside a symbol is drawn relative to the symbol centre
    const og = l?.group ? this.scene.groups.find(x => x.id === l.group) : undefined;
    const x = og ? og.x + at.x * og.scale : at.x, y = og ? og.y + at.y * og.scale : at.y;
    this.markerEl.hidden = false;
    this.markerEl.classList.toggle('is-symbol', !!g);
    this.markerEl.style.left = `${W / 2 + x * H}px`;
    this.markerEl.style.top = `${H / 2 - y * H}px`;
  }

  /** draggable handles for spatial lights, placed at their base position */
  private renderLightHandles() {
    if (!this.lightLayer) return;
    const H = this.cardEl.clientHeight, W = this.cardEl.clientWidth;
    const showAll = this.sel.kind === 'light' || this.scene.layers.some(l => l.visible && l.shade.type === 'lit');
    this.lightLayer.replaceChildren(...(showAll ? this.scene.lights : []).map(li => {
      const active = this.sel.kind === 'light' && this.sel.id === li.id;
      const dot = h('button', {
        class: `sx-light-handle${active ? ' is-active' : ''}${li.enabled ? '' : ' is-off'}`,
        title: `${li.name} · arrastra para moverla`,
        style: `left:${W / 2 + li.x * H}px;top:${H / 2 - li.y * H}px;--c:${li.color}`,
      });
      if (li.orbit > 0.001 && li.kind !== 'sweep') dot.append(h('span', { class: 'sx-light-orbit', style: `width:${li.orbit * 2 * H}px;height:${li.orbit * 1.5 * H}px` }));
      dot.addEventListener('pointerdown', e => {
        e.stopPropagation();
        if (!active) { this.sel = { kind: 'light', id: li.id }; this.renderLayers(); this.renderInspector(); }
        this.startDrag(e, dot);
      });
      return dot;
    }));
  }

  private drag: { x: number; y: number; tx: number; ty: number; target: { x: number; y: number } } | null = null;

  private startDrag(e: PointerEvent, captureEl: HTMLElement) {
    const target = this.light ?? this.group ?? this.layer?.transform;
    if (!target) return;
    captureEl.setPointerCapture(e.pointerId);
    this.record();
    this.drag = { x: e.clientX, y: e.clientY, tx: target.x, ty: target.y, target };
    this.cardEl.classList.add('is-dragging');
    const move = (ev: PointerEvent) => {
      const d = this.drag;
      if (!d) return;
      const H = this.cardEl.clientHeight;
      d.target.x = +(d.tx + (ev.clientX - d.x) / H).toFixed(3);
      d.target.y = +(d.ty - (ev.clientY - d.y) / H).toFixed(3);
      this.updateMarker();
      this.syncInspectorValues();
    };
    const end = () => {
      captureEl.removeEventListener('pointermove', move);
      captureEl.removeEventListener('pointerup', end);
      captureEl.removeEventListener('pointercancel', end);
      if (this.drag) { this.drag = null; this.cardEl.classList.remove('is-dragging'); this.renderLightHandles(); this.changed(); }
    };
    captureEl.addEventListener('pointermove', move);
    captureEl.addEventListener('pointerup', end);
    captureEl.addEventListener('pointercancel', end);
  }

  private bindCanvas() {
    this.canvas.addEventListener('pointerdown', e => this.startDrag(e, this.canvas));
    let wheelTimer = 0;
    this.canvas.addEventListener('wheel', e => {
      const l = this.layer;
      if (!l) return;
      e.preventDefault();
      if (!wheelTimer) this.record();
      clearTimeout(wheelTimer);
      wheelTimer = window.setTimeout(() => { wheelTimer = 0; this.changed(); }, 400);
      l.transform.scale = Math.min(4, Math.max(0.1, +(l.transform.scale * Math.exp(-e.deltaY * 0.0015)).toFixed(3)));
      this.syncInspectorValues();
    }, { passive: false });
  }

  /* render loop ------------------------------------------------------------------------------ */
  private loop = (now: number) => {
    this.raf = requestAnimationFrame(this.loop);
    const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0;
    this.last = now;
    if (this.playing) this.time += dt;
    if (!this.renderer || this.suspended) return;   // a full-screen tool (geometry lab) owns the GPU
    const view = this.view();
    this.renderer.sync(view);
    if (this.renderer.lastError) this.showError(this.renderer.lastError);
    else if (!this.errorEl.hidden) this.errorEl.hidden = true;
    this.renderer.draw(view, this.time);
    // animated sliders follow the shader's ping-pong (same clock: time × speed)
    const T = this.time * this.scene.speed;
    for (const b of this.bindings) {
      const a = b.path ? this.scene.anims[b.path] : undefined;
      if (!a) continue;
      const v = animValue(a, T);
      b.input.value = String(v);
      b.num.value = b.fmt(v);
      b.paint(v);
    }
    this.frames++;
    if (now - this.fpsT > 500) {
      this.fpsEl.textContent = `${Math.round(this.frames * 1000 / (now - this.fpsT))} fps`;
      const st = this.renderer.stats;
      const cost = sceneCost(this.view());
      this.diagEl.textContent = st.maxVectors ? `${st.vectors}/${st.maxVectors} vec · ${st.compileMs} ms · coste ${cost}` : '';
      this.diagEl.classList.toggle('is-heavy', cost > COST_BUDGET);
      this.diagEl.title = cost > COST_BUDGET ? 'Escena pesada: en móviles de gama media bajará de calidad' : `Coste estimado de la escena (presupuesto: ${COST_BUDGET})`;
      this.diagEl.classList.toggle('is-warn', st.vectors > st.maxVectors * 0.8 || st.compileMs > 1500);
      this.frames = 0;
      this.fpsT = now;
    }
  };

  private togglePlay() {
    this.playing = !this.playing;
    this.playBtn.replaceChildren(icon(this.playing ? 'pause' : 'play'));
  }

  private showError(msg: string) {
    this.errorEl.hidden = false;
    this.errorEl.textContent = `El shader no compiló:\n${msg.slice(0, 600)}`;
  }

  private onKey = (e: KeyboardEvent) => {
    if (!this.root.isConnected) return;
    const t = e.target as HTMLElement;
    const typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT');
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) this.redo(); else this.undo(); return; }
    if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); this.redo(); return; }
    if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); void this.saveToLibrary(); return; }
    if (typing) return;
    if (e.key === ' ') { e.preventDefault(); this.togglePlay(); }
    if ((e.key === 'Delete' || e.key === 'Backspace') && this.layer) { e.preventDefault(); this.removeLayer(this.layer.id); }
    if ((e.key === 'Delete' || e.key === 'Backspace') && this.light) { e.preventDefault(); this.removeLight(this.light.id); }
    if (mod && e.key.toLowerCase() === 'd' && this.layer) { e.preventDefault(); this.duplicateLayer(this.layer.id); }
    if (mod && e.key.toLowerCase() === 'g' && this.layer) { e.preventDefault(); this.makeSymbol(this.layer); }
  };

  /* layers ------------------------------------------------------------------------------------ */
  private addLayer(t: ShapeType) {
    this.record();
    const flat = t === 'circle' || t === 'box' || t === 'polygon' || t === 'superformula';
    const shade: ShadeType = flat ? 'lit' : t === 'orb' ? 'glass' : t === 'blob' ? 'solid' : t === 'knot' ? 'silk' : t === 'volume' || t === 'forma' ? 'holo' : t === 'escena' ? 'propio' : t === 'accum' ? 'emit' : t === 'weave' ? 'silk' : 'glow';
    const l = makeLayer(t, shade, {
      palette: randomPalette(), warp: flat || t === 'hopf' || t === 'knot' || t === 'volume' || t === 'forma' || t === 'escena' || t === 'accum' || t === 'weave' ? { amount: 0, scale: 1.5, speed: 0.15 } : undefined,
      // many overlapping rings: a gentler glow so the centre does not burn out
      shade: t === 'hopf' ? { intensity: 0.85, core: 1.1, fill: 0.15, halo: 0.12, edge: 0.15 } : undefined,
    });
    if (t === 'forma') l.shape.program = randomProgram(rng(newSeed()), { avoid: this.recentSigs.slice(-10) }).text;
    if (t === 'escena') this.adoptEscena(l, escenaScene(newSeed()));
    if (shade === 'lit') this.ensureLights();
    this.scene.layers.push(l);
    this.sel = { kind: 'layer', id: l.id };
    this.renderLayers(); this.renderInspector(); this.updateMarker(); this.changed();
  }
  /** a lit surface without lights is dark: give it a key light and a fill light */
  private ensureLights() {
    if (this.scene.lights.some(l => l.enabled)) return;
    this.scene.lights.push(
      makeLight({ name: 'Luz principal', x: 0.25, y: 0.28, color: '#d6f0ff', intensity: 1.3 }),
      makeLight({ name: 'Luz de relleno', x: -0.35, y: -0.2, radius: 0.35, color: '#ff4fa8', intensity: 0.7, speed: -0.3, phase: 2.5 }),
    );
  }
  private addLight(kind: Light['kind']) {
    if (this.scene.lights.length >= MAX_LIGHTS) { this.toast(`Máximo ${MAX_LIGHTS} luces`); return; }
    this.record();
    const hue = Math.random() * 360;
    const li = kind === 'sweep'
      ? makeLight({ name: 'Barrido', kind, x: 0, y: 0, color: '#ffffff', radius: 0.05, rotation: -0.6, intensity: 1.6, height: 0.5, orbit: 0.9, speed: 0.22, aspect: 0.55, phase: 0 })
      : makeLight({
        name: kind === 'linear' ? 'Franja de luz' : `Luz ${this.scene.lights.length + 1}`, kind,
        x: +rand(-0.4, 0.4).toFixed(2), y: +rand(-0.3, 0.3).toFixed(2), color: hsl(hue, 0.9, 0.7),
        radius: kind === 'linear' ? 0.06 : 0.4, rotation: kind === 'linear' ? 0.8 : 0, phase: +rand(0, 6).toFixed(2),
      });
    this.scene.lights.push(li);
    this.sel = { kind: 'light', id: li.id };
    this.renderLayers(); this.renderInspector(); this.updateMarker(); this.changed();
  }
  private removeLight(id: string) {
    this.record();
    this.scene.lights = this.scene.lights.filter(l => l.id !== id);
    this.dropAnims(id);
    this.sel = { kind: 'background' };
    this.renderLayers(); this.renderInspector(); this.updateMarker(); this.changed();
  }
  private duplicateLight(id: string) {
    if (this.scene.lights.length >= MAX_LIGHTS) { this.toast(`Máximo ${MAX_LIGHTS} luces`); return; }
    this.record();
    const src = this.scene.lights.find(l => l.id === id)!;
    const copy = { ...clone(src), id: newId(), name: `${src.name} copia`, x: src.x + 0.05, phase: src.phase + 1.5 };
    this.scene.lights.push(copy);
    this.sel = { kind: 'light', id: copy.id };
    this.renderLayers(); this.renderInspector(); this.updateMarker(); this.changed();
  }

  private dropAnims(prefix: string) {
    for (const k of Object.keys(this.scene.anims)) if (k.startsWith(`${prefix}.`)) delete this.scene.anims[k];
  }
  private makeSymbol(l?: Layer) {
    this.record();
    const g = makeGroup({ name: `Símbolo ${this.scene.groups.length + 1}` });
    if (l) {
      // keep the layer where it is on screen: the symbol takes its position
      g.x = l.transform.x; g.y = l.transform.y;
      l.transform.x = 0; l.transform.y = 0;
      l.group = g.id;
    }
    this.scene.groups.push(g);
    this.sel = { kind: 'group', id: g.id };
    this.renderLayers(); this.renderInspector(); this.updateMarker(); this.changed();
    this.toast('Símbolo creado: repítelo, gíralo o añádele más capas');
  }
  private removeGroup(id: string) {
    this.record();
    const g = this.scene.groups.find(x => x.id === id);
    for (const l of this.scene.layers) if (l.group === id) {
      l.group = null;
      if (g) { l.transform.x = +(g.x + l.transform.x * g.scale).toFixed(3); l.transform.y = +(g.y + l.transform.y * g.scale).toFixed(3); l.transform.scale *= g.scale; }
    }
    this.scene.groups = this.scene.groups.filter(x => x.id !== id);
    this.dropAnims(id);
    this.sel = { kind: 'background' };
    this.renderLayers(); this.renderInspector(); this.updateMarker(); this.changed();
  }

  private removeLayer(id: string) {
    this.record();
    const i = this.scene.layers.findIndex(l => l.id === id);
    this.scene.layers.splice(i, 1);
    for (const l of this.scene.layers) if (l.mask.source === id) l.mask.source = null;
    this.dropAnims(id);
    const next = this.scene.layers[Math.min(i, this.scene.layers.length - 1)];
    this.sel = next ? { kind: 'layer', id: next.id } : { kind: 'background' };
    this.renderLayers(); this.renderInspector(); this.updateMarker(); this.changed();
  }
  private duplicateLayer(id: string) {
    this.record();
    const i = this.scene.layers.findIndex(l => l.id === id);
    const copy = clone(this.scene.layers[i]);
    copy.id = newId();
    copy.name = `${copy.name} copia`;
    copy.transform.x += 0.04; copy.transform.y -= 0.04;
    for (const [k, a] of Object.entries(this.scene.anims)) if (k.startsWith(`${id}.`)) this.scene.anims[copy.id + k.slice(id.length)] = { ...a };
    this.scene.layers.splice(i + 1, 0, copy);
    this.sel = { kind: 'layer', id: copy.id };
    this.renderLayers(); this.renderInspector(); this.updateMarker(); this.changed();
  }
  private moveLayer(id: string, dir: 1 | -1) {
    const i = this.scene.layers.findIndex(l => l.id === id), j = i + dir;
    if (j < 0 || j >= this.scene.layers.length) return;
    this.record();
    const ls = this.scene.layers;
    [ls[i], ls[j]] = [ls[j], ls[i]];
    this.renderLayers(); this.changed();
  }

  private renderLayers() {
    const row = (sel: Sel, ico: HTMLElement, title: string, sub: string, actions: HTMLElement | null, dim = false) => {
      const active = this.sel.kind === sel.kind && (!('id' in sel) || (this.sel as { id: string }).id === sel.id);
      return h('div', {
        class: `sx-layer${active ? ' is-active' : ''}${dim ? ' is-hidden' : ''}`, tabindex: 0, role: 'button',
        onclick: () => { this.sel = sel; this.renderLayers(); this.renderInspector(); this.updateMarker(); },
        onkeydown: (e: KeyboardEvent) => { if (e.key === 'Enter') (e.currentTarget as HTMLElement).click(); },
      }, ico, h('div', { class: 'sx-layer__text' }, h('strong', {}, title), h('small', {}, sub)), actions);
    };
    const act = (k: keyof typeof ICON, title: string, fn: () => void) =>
      h('button', { class: 'sx-iconbtn', title, onclick: (e: Event) => { e.stopPropagation(); fn(); } }, icon(k));

    const items = [...this.scene.layers].reverse().map(l => {
      const vis = h('button', {
        class: 'sx-iconbtn sx-iconbtn--eye', title: l.visible ? 'Ocultar' : 'Mostrar',
        onclick: (e: Event) => { e.stopPropagation(); this.record(); l.visible = !l.visible; this.renderLayers(); this.changed(); },
      }, icon(l.visible ? 'eye' : 'eyeOff'));
      const gName = l.group ? this.scene.groups.find(g => g.id === l.group)?.name : undefined;
      const tags = [gName ? `◇ ${gName}` : '', l.mask.source ? '◐ máscara' : '', l.morph.to ? `→ ${SHAPES[l.morph.to].label.toLowerCase()}` : '', (l.fusion.copies || l.fusion.with) ? (l.fusion.with && l.fusion.op === 'subtract' ? '− resta' : l.fusion.with && l.fusion.op === 'intersect' ? '∩ intersección' : '≈ fusión') : '', l.repeat.mode !== 'none' ? '⁂ repetida' : '', l.stack.count > 1 ? `▤ ${l.stack.count} láminas` : '', Object.keys(this.scene.anims).some(k => k.startsWith(`${l.id}.`)) ? '↔ animada' : ''].filter(Boolean);
      const r = row({ kind: 'layer', id: l.id }, icon(l.shape.type as keyof typeof ICON, 'sx-ico--shape'), l.name,
        tags.length ? tags.join(' · ') : `${SHAPES[l.shape.type].label} · ${SHADES[l.shade.type].label}`,
        h('div', { class: 'sx-layer__actions' },
          act('up', 'Subir', () => this.moveLayer(l.id, 1)),
          act('down', 'Bajar', () => this.moveLayer(l.id, -1)),
          act('copy', 'Duplicar (Ctrl+D)', () => this.duplicateLayer(l.id)),
          act('trash', 'Eliminar', () => this.removeLayer(l.id)), vis), !l.visible);
      if (gName) r.classList.add('is-grouped');
      return r;
    });
    const groupRows = this.scene.groups.map(g => {
      const n = this.scene.layers.filter(l => l.group === g.id).length;
      return row({ kind: 'group', id: g.id }, icon('symbol', 'sx-ico--shape sx-ico--symbol'), g.name,
        `${n} capa${n === 1 ? '' : 's'} · ${g.count > 1 ? `${g.count}× ${g.mode === 'radial' ? 'en círculo' : 'en fila'}` : 'sin repetir'}${g.spin ? ' · gira' : ''}`,
        h('div', { class: 'sx-layer__actions' }, act('trash', 'Desagrupar (las capas se conservan)', () => this.removeGroup(g.id))));
    });
    const lightRows = this.scene.lights.map(li => {
      const vis = h('button', {
        class: 'sx-iconbtn sx-iconbtn--eye', title: li.enabled ? 'Apagar' : 'Encender',
        onclick: (e: Event) => { e.stopPropagation(); this.record(); li.enabled = !li.enabled; this.renderLayers(); this.updateMarker(); this.changed(); },
      }, icon(li.enabled ? 'eye' : 'eyeOff'));
      const ico = icon(li.kind === 'radial' ? 'light' : li.kind === 'sweep' ? 'sweep' : 'linear', 'sx-ico--shape sx-ico--light');
      ico.style.setProperty('--c', li.color);
      return row({ kind: 'light', id: li.id }, ico, li.name,
        `${li.kind === 'sweep' ? 'Barrido' : li.kind === 'linear' ? 'Franja' : 'Radial'}${li.role === 'edge' ? ' · solo borde' : li.role === 'surface' ? ' · foco interior' : ''}${li.orbit > 0.001 && li.kind !== 'sweep' ? ' · en órbita' : ''}`,
        h('div', { class: 'sx-layer__actions' },
          act('copy', 'Duplicar', () => this.duplicateLight(li.id)),
          act('trash', 'Eliminar', () => this.removeLight(li.id)), vis), !li.enabled);
    });
    this.layersEl.replaceChildren(
      ...items,
      ...(items.length ? [] : [h('p', { class: 'sx-empty' }, 'Sin formas. Añade una para empezar.')]),
      h('div', { class: 'sx-sep' }),
      h('div', { class: 'sx-panel__title sx-panel__title--row' }, h('span', {}, 'Símbolos'),
        h('span', { class: 'sx-row-btns' },
          h('button', { class: 'sx-chip', title: 'Convierte la capa seleccionada en un símbolo (Ctrl+G)', onclick: () => this.makeSymbol(this.layer) }, icon('plus'), 'Símbolo'))),
      ...groupRows,
      ...(groupRows.length ? [] : [h('p', { class: 'sx-empty' }, 'Selecciona una capa y pulsa “Símbolo” para agruparla, repetirla y transformarla como un todo.')]),
      h('div', { class: 'sx-sep' }),
      h('div', { class: 'sx-panel__title sx-panel__title--row' }, h('span', {}, 'Luces espaciales'),
        h('span', { class: 'sx-row-btns' },
          h('button', { class: 'sx-chip', title: 'Luz radial', onclick: () => this.addLight('radial') }, icon('plus'), 'Radial'),
          h('button', { class: 'sx-chip', title: 'Franja de luz', onclick: () => this.addLight('linear') }, icon('plus'), 'Franja'),
          h('button', { class: 'sx-chip', title: 'Barrido: destello que cruza la escena y espera', onclick: () => this.addLight('sweep') }, icon('plus'), 'Barrido'))),
      ...lightRows,
      ...(lightRows.length ? [] : [h('p', { class: 'sx-empty' }, 'Sin luces. Las formas con material “Luz espacial” las necesitan para cobrar volumen.')]),
      row({ kind: 'field' }, icon('field', 'sx-ico--shape'), 'Campo de luz', this.scene.field.warp > 0 || this.scene.field.detail > 0 ? 'Orgánico' : 'Limpio', null),
      h('div', { class: 'sx-sep' }),
      row({ kind: 'background' }, icon('bg', 'sx-ico--shape'), 'Fondo', 'Degradado de malla', null),
      row({ kind: 'finish' }, icon('finish', 'sx-ico--shape'), 'Acabado', 'Color, grano, viñeta, velocidad', null),
    );
  }

  /* inspector -------------------------------------------------------------------------------- */
  private bindings: Binding[] = [];

  /** refresh slider positions after external edits (drag/wheel) without rebuilding the panel */
  private syncInspectorValues() {
    for (const b of this.bindings) {
      if (b.path && this.scene.anims[b.path]) continue;
      const v = b.get();
      if (document.activeElement !== b.num) b.num.value = String(+v.toFixed(3));
      b.input.value = String(v);
    }
  }

  private slider(def: Pick<ParamDef, 'label' | 'min' | 'max' | 'step' | 'default'> & { angle?: boolean }, get: () => number, set: (v: number) => void, path?: string) {
    const fmt = (v: number) => String(+v.toFixed(def.step >= 1 ? 0 : 3));
    const input = h('input', { type: 'range', min: String(def.min), max: String(def.max), step: String(def.step), value: String(get()), class: 'sx-range' }) as HTMLInputElement;
    const num = h('input', { type: 'number', min: String(def.min), max: String(def.max), step: String(def.step), value: fmt(get()), class: 'sx-num' }) as HTMLInputElement;
    const paintValue = (v: number) => { const t = (v - def.min) / (def.max - def.min); input.style.setProperty('--fill', `${Math.max(0, Math.min(1, t)) * 100}%`); };
    const paint = () => paintValue(get());
    let recorded = false;
    const apply = (v: number, commit: boolean) => {
      if (!Number.isFinite(v)) return;
      if (!recorded) { this.record(); recorded = true; }
      set(v);
      paint();
      if (commit) { recorded = false; this.changed(); }
    };
    input.addEventListener('input', () => { apply(parseFloat(input.value), false); num.value = fmt(get()); });
    input.addEventListener('change', () => apply(parseFloat(input.value), true));
    num.addEventListener('change', () => { const v = Math.min(def.max * 4, Math.max(def.min - Math.abs(def.max), parseFloat(num.value))); apply(v, true); input.value = String(get()); });
    const label = h('label', { class: 'sx-field__label', title: 'Doble clic para restablecer' }, def.label);
    label.addEventListener('dblclick', () => { apply(def.default, true); input.value = String(get()); num.value = fmt(get()); });
    paint();
    const field = h('div', { class: 'sx-field' });
    const binding: Binding = { input, num, get, path, fmt, paint: paintValue };
    this.bindings.push(binding);

    if (!path) {
      field.append(label, h('div', { class: 'sx-field__ctl' }, input, num));
      return field;
    }
    // ping-pong animation: the value travels min → max → min … and the slider shows it live
    const animRow = h('div', { class: 'sx-anim' });
    const animBtn = h('button', { class: 'sx-animbtn', title: 'Animar: ir y volver entre un mínimo y un máximo' }, '↔') as HTMLButtonElement;
    const renderAnim = () => {
      const a = this.scene.anims[path];
      field.classList.toggle('is-animated', !!a);
      animBtn.classList.toggle('is-on', !!a);
      input.disabled = !!a;
      num.disabled = !!a;
      if (!a) { animRow.replaceChildren(); return; }
      const box = (lbl: string, k: 'min' | 'max' | 'speed', step: number) => {
        const n = h('input', { type: 'number', step: String(step), value: String(+a[k].toFixed(4)), class: 'sx-num sx-num--sm' }) as HTMLInputElement;
        n.addEventListener('change', () => {
          const v = parseFloat(n.value);
          if (!Number.isFinite(v)) return;
          this.record(); a[k] = v; this.changed();
        });
        return h('label', { class: 'sx-anim__box' }, h('span', {}, lbl), n);
      };
      const easeSel = h('select', { class: 'sx-select sx-select--sm', title: 'Curva de movimiento' },
        ...EASE_LABELS.map(([v, l]) => h('option', { value: v }, l))) as HTMLSelectElement;
      easeSel.value = a.ease ?? 'linear';
      easeSel.addEventListener('change', () => { this.record(); a.ease = easeSel.value as Ease; this.changed(); });
      const modeSel = h('select', { class: 'sx-select sx-select--sm', title: 'Ida y vuelta, o bucle que reinicia (pulsos)' },
        h('option', { value: 'pp' }, 'Ida y vuelta'), h('option', { value: 'loop' }, 'Bucle (reinicia)')) as HTMLSelectElement;
      modeSel.value = a.loop ? 'loop' : 'pp';
      modeSel.addEventListener('change', () => { this.record(); a.loop = modeSel.value === 'loop'; this.changed(); });
      const hold = h('input', { type: 'number', min: '0', max: '0.9', step: '0.05', value: String(a.hold ?? 0), class: 'sx-num sx-num--sm', title: 'Pausa en cada extremo (0–0.9)' }) as HTMLInputElement;
      hold.addEventListener('change', () => { const v = parseFloat(hold.value); if (!Number.isFinite(v)) return; this.record(); a.hold = Math.min(0.9, Math.max(0, v)); this.changed(); });
      animRow.replaceChildren(
        h('div', { class: 'sx-anim__line' }, box('Mín', 'min', def.step), box('Máx', 'max', def.step), box('Vel', 'speed', 0.01)),
        h('div', { class: 'sx-anim__line' }, h('label', { class: 'sx-anim__box sx-anim__box--wide' }, h('span', {}, 'Curva'), easeSel), h('label', { class: 'sx-anim__box' }, h('span', {}, 'Pausa'), hold)),
        h('div', { class: 'sx-anim__line' }, h('label', { class: 'sx-anim__box sx-anim__box--wide' }, h('span', {}, 'Modo'), modeSel)));
    };
    animBtn.addEventListener('click', () => {
      this.record();
      if (this.scene.anims[path]) {
        delete this.scene.anims[path];
      } else {
        const v = get(), span = (def.max - def.min) * 0.25;
        const min = +Math.max(def.min, v - span).toFixed(4), max = +Math.min(def.max, v + span).toFixed(4);
        this.scene.anims[path] = { min, max, speed: 0.25, phase: max > min ? (v - min) / (max - min) : 0, ease: 'apple', hold: 0.15 };
      }
      renderAnim();
      this.changed();
    });
    renderAnim();
    field.append(label, h('div', { class: 'sx-field__ctl' }, input, num, animBtn), animRow);
    return field;
  }

  private color(label: string, get: () => Hex, set: (v: Hex) => void) {
    const input = h('input', { type: 'color', value: get(), class: 'sx-color' }) as HTMLInputElement;
    let recorded = false;
    input.addEventListener('input', () => { if (!recorded) { this.record(); recorded = true; } set(input.value); hex.textContent = input.value; });
    input.addEventListener('change', () => { recorded = false; this.changed(); });
    const hex = h('span', { class: 'sx-hex' }, get());
    return h('label', { class: 'sx-swatch', title: label }, input, hex);
  }

  /** influences: the layer reads what lies beneath and lets it drive its space, time, colour, mask or a parameter */
  private influenceSection(l: Layer, shapeDef: (typeof SHAPES)[ShapeType]) {
    const list = (l.influences ??= []);
    const numeric = shapeDef.params.filter(d => !d.options && d.max > d.min);
    const rows = list.map((inf, k) => {
      const row = h('div', { class: 'sx-infl' },
        h('div', { class: 'sx-subhead' }, `Influencia ${k + 1}`,
          h('button', { class: 'sx-iconbtn', title: 'Quitar influencia', onclick: () => { this.record(); list.splice(k, 1); for (const key of Object.keys(this.scene.anims)) if (key.startsWith(`${l.id}.infl`)) delete this.scene.anims[key]; this.changed(); this.renderInspector(); } }, icon('trash'))),
        this.select<string>('Lee', this.sourceOptions(l), () => inf.source === 'layer' && inf.from ? `layer:${inf.from}` : inf.source,
          v => { if (v.startsWith('layer:')) { inf.source = 'layer'; inf.from = v.slice(6); } else { inf.source = v as 'below' | 'scene'; delete inf.from; } }),
        this.select<InflChannel>('Su', [['luz', 'Luz (brillo)'], ['tono', 'Tono (color de paleta)'], ['relieve', 'Relieve (inclinación)'], ['cobertura', 'Cobertura (dónde hay forma)']], () => inf.channel, v => { inf.channel = v; }),
        this.select<InflTarget>('Y la usa para', [['warp', 'Desplazar el espacio'], ['remap', 'Remapear coordenadas (patrones nuevos)'], ['time', 'Adelantar o retrasar el tiempo'], ['scale', 'Escalar'], ['tint', 'Desplazar la paleta'], ['mask', 'Recortar (máscara)'], ['param', 'Modular un parámetro']],
          () => inf.target, v => { inf.target = v; if (v === 'param' && !inf.param) inf.param = numeric[0]?.key; this.renderInspector(); }),
        inf.target === 'param' && numeric.length
          ? this.select<string>('Parámetro', numeric.map(d => [d.key, d.label] as [string, string]), () => inf.param ?? numeric[0].key, v => { inf.param = v; })
          : null,
        this.select<InflCurve>('Respuesta', INFL_CURVES.map(c => [c, CURVE_LABEL[c]] as [InflCurve, string]), () => inf.curve ?? 'lineal', v => { inf.curve = v; }),
        this.slider({ label: 'Cantidad', min: -4, max: 4, step: 0.01, default: 1 }, () => inf.amount, v => { inf.amount = v; }, `${l.id}.infl${k}.amount`));
      return row;
    });
    const add = list.length < MAX_INFLUENCES
      ? h('button', { class: 'sx-btn sx-btn--sm', onclick: () => { this.record(); list.push({ source: 'below', channel: 'luz', target: 'warp', amount: 1.5 } as Influence); this.changed(); this.renderInspector(); } }, icon('plus'), h('span', {}, 'Añadir influencia'))
      : null;
    const graphBtn = h('button', { class: 'sx-btn sx-btn--sm', onclick: () => this.openGraph() }, icon('wand'), h('span', {}, 'Ver el grafo'));
    return this.section('Influencias', list.length > 0, null,
      h('p', { class: 'sx-hintline' }, 'La capa lee lo que hay debajo (la capa anterior o toda la escena) y lo usa, píxel a píxel, para deformarse, cambiar su tiempo, su color, recortarse o modular un parámetro. Es lo que hace que capas de familias distintas se fundan en algo nuevo.'),
      ...rows, h('div', { class: 'sx-row-btns' }, add, graphBtn));
  }

  /** what an influence on layer l can read: the layer below, the whole scene, or any visible layer beneath it */
  private sourceOptions(l: Layer): [string, string][] {
    const i = this.scene.layers.indexOf(l);
    const below = this.scene.layers.slice(0, Math.max(0, i)).filter(x => x.visible).reverse();
    return [['below', 'La capa de abajo'], ['scene', 'Toda la escena debajo'], ...below.map(x => [`layer:${x.id}`, `Capa: ${x.name}`] as [string, string])];
  }

  private select<T extends string>(label: string, options: [T, string][], get: () => T, set: (v: T) => void) {
    const s = h('select', { class: 'sx-select sx-select--full' }, ...options.map(([v, l]) => h('option', { value: v }, l))) as HTMLSelectElement;
    s.value = get();
    s.addEventListener('change', () => { this.record(); set(s.value as T); this.changed(); });
    return h('div', { class: 'sx-field' }, h('label', { class: 'sx-field__label' }, label), s);
  }

  private section(title: string, open: boolean, extra: HTMLElement | null, ...kids: (HTMLElement | null)[]) {
    const d = h('details', { class: 'sx-section', open }, h('summary', {}, h('span', {}, title), extra), ...kids.filter(Boolean) as HTMLElement[]);
    return d;
  }

  private renderInspector() {
    this.bindings = [];
    const sel = this.sel;
    if (sel.kind === 'background') return this.inspectorEl.replaceChildren(...this.backgroundInspector());
    if (sel.kind === 'finish') return this.inspectorEl.replaceChildren(...this.finishInspector());
    if (sel.kind === 'field') return this.inspectorEl.replaceChildren(...this.fieldInspector());
    if (sel.kind === 'light') { const li = this.light; if (li) return this.inspectorEl.replaceChildren(...this.lightInspector(li)); }
    if (sel.kind === 'group') { const g = this.group; if (g) return this.inspectorEl.replaceChildren(...this.groupInspector(g)); }
    const l = this.layer;
    if (!l) return this.inspectorEl.replaceChildren(h('p', { class: 'sx-empty' }, 'Selecciona una capa.'));
    this.inspectorEl.replaceChildren(...this.layerInspector(l));
  }

  private layerInspector(l: Layer): HTMLElement[] {
    const name = h('input', { class: 'sx-title-input', value: l.name, spellcheck: false }) as HTMLInputElement;
    name.addEventListener('change', () => { this.record(); l.name = name.value.trim() || 'Capa'; this.renderLayers(); this.changed(); });

    const shapeDef = SHAPES[l.shape.type], shadeDef = SHADES[l.shade.type];
    const shapeSel = this.select<ShapeType>('Tipo de forma', (Object.keys(SHAPES) as ShapeType[]).map(k => [k, SHAPES[k].label]), () => l.shape.type, v => {
      const keep = l.shape.params.count;
      l.shape = { type: v, params: defaults(SHAPES[v].params) };
      if (v === 'forma') l.shape.program = randomProgram(rng(newSeed())).text;
      if (v === 'escena') { this.adoptEscena(l, escenaScene(newSeed())); l.shade = { type: 'propio', params: defaults(SHADES.propio.params), palette: l.shade.palette }; l.warp = { amount: 0, scale: 1.5, speed: 0.15 }; }
      if (keep !== undefined && 'count' in l.shape.params) l.shape.params.count = Math.min(keep, SHAPES[v].params[0].max);
      this.renderLayers(); this.renderInspector();
    });
    const shadeSel = this.select<ShadeType>('Material', (Object.keys(SHADES) as ShadeType[]).map(k => [k, SHADES[k].label]), () => l.shade.type, v => {
      const flow = l.shade.params.flow;
      l.shade = { type: v, params: { ...defaults(SHADES[v].params), flow: flow ?? 0.08 }, palette: l.shade.palette };
      if (v === 'lit') this.ensureLights();
      if (v === 'glow' && l.blend === 'normal') l.blend = 'add';
      if (v !== 'glow' && l.blend === 'add') l.blend = 'normal';
      this.renderLayers(); this.renderInspector();
    });

    const paramSliders = (defs: ParamDef[], bag: Record<string, number>, prefix: string) => {
      const out: HTMLElement[] = [];
      let group: string | undefined;
      // a programmable scene shows each group of controls only while its module is in use
      if (defs === SHAPES.escena.params) {
        defs = defs.filter(d => escenaGroupUsed(d.group, bag));
      }
      for (const d of defs) {
        if (d.group && d.group !== group) { group = d.group; out.push(h('div', { class: 'sx-subhead' }, d.group)); }
        if (d.options) {
          out.push(this.select<string>(d.label, d.options.map((o, i) => [String(i), o] as [string, string]), () => String(Math.round(bag[d.key] ?? d.default)), v => { bag[d.key] = parseInt(v, 10); this.renderInspector(); }));
          continue;
        }
        out.push(this.slider(d, () => bag[d.key] ?? d.default, v => { bag[d.key] = d.int ? Math.round(v) : v; }, `${prefix}.${d.key}`));
      }
      return out;
    };

    const palette = h('div', { class: 'sx-palette' },
      ...[0, 1, 2].map(k => this.color(['Sombra', 'Medio', 'Luz'][k], () => l.shade.palette[k], v => { l.shade.palette[k] = v; })));
    const litNote = l.shade.type === 'lit'
      ? h('p', { class: 'sx-hintline' }, 'La paleta se recorre según cuánta luz llega: sombra sin luz, luz donde la luz es intensa. El borde toma el color de la luz más cercana.')
      : null;
    const palBtn = h('button', { class: 'sx-chip', onclick: () => { this.record(); l.shade.palette = randomPalette(); this.renderInspector(); this.changed(); } }, icon('dice'), 'Paleta aleatoria');
    const rndBtn = h('button', { class: 'sx-chip', title: 'Valores aleatorios dentro de rangos seguros', onclick: (e: Event) => { e.preventDefault(); this.randomizeLayer(l); } }, icon('dice'), 'Aleatorio');

    const T = l.transform;
    return [
      h('div', { class: 'sx-inspector__head' }, icon(l.shape.type as keyof typeof ICON, 'sx-ico--shape sx-ico--lg'), name),
      h('p', { class: 'sx-hintline' }, shapeDef.hint),
      this.section('Forma', true, rndBtn, shapeSel, ...(l.shape.type === 'forma' ? this.programControls(l) : l.shape.type === 'escena' ? this.escenaControls(l) : []), ...paramSliders(shapeDef.params, l.shape.params, `${l.id}.shape`)),
      ...(l.shape.type === 'escena' || l.shape.type === 'forma' ? [this.section('Geometría (parámetros del programa)', true, null, ...this.geometryControls(l))] : []),
      this.section('Material', true, null, shadeSel, h('div', { class: 'sx-field' }, h('label', { class: 'sx-field__label' }, 'Paleta'), palette), h('div', { class: 'sx-row-end' }, palBtn), litNote, ...paramSliders(shadeDef.params, l.shade.params, `${l.id}.shade`)),
      this.influenceSection(l, shapeDef),
      this.section('Color y espectro', l.color.mode !== 'ramp' || l.chroma.amount > 0 || l.chroma.spectral !== 0, null,
        this.select<string>('Lectura de la paleta', [['ramp', 'Degradado (sombra → medio → luz)'], ['cosine', 'Paleta coseno (ciclos de color)']], () => l.color.mode, v => { l.color.mode = v as 'ramp' | 'cosine'; this.renderInspector(); }),
        l.color.mode === 'cosine' ? this.slider({ label: 'Ciclos de color', min: 0.1, max: 4, step: 0.01, default: 1 }, () => l.color.freq, v => { l.color.freq = v; }, `${l.id}.color.freq`) : null,
        l.color.mode === 'cosine' ? this.slider({ label: 'Separación de canales (0 = monocromo, 0.33 = arcoíris)', min: 0, max: 1, step: 0.01, default: 0.33 }, () => l.color.spread, v => { l.color.spread = v; }, `${l.id}.color.spread`) : null,
        this.slider({ label: 'Aberración cromática', min: 0, max: 1, step: 0.01, default: 0 }, () => l.chroma.amount, v => { const was = l.chroma.amount > 0; l.chroma.amount = v; if (was !== v > 0) this.renderLayers(); }, `${l.id}.chroma.amount`),
        l.chroma.amount > 0 ? h('p', { class: 'sx-hintline' }, 'Separa rojo, verde y azul como una lente: la capa se calcula tres veces, úsala con moderación en móvil.') : null,
        shapeDef.instanced ? this.slider({ label: 'Espectro entre copias (arcoíris)', min: -1, max: 1, step: 0.01, default: 0 }, () => l.chroma.spectral, v => { l.chroma.spectral = v; }, `${l.id}.chroma.spectral`) : null),
      this.section('Movimiento orgánico', false, null,
        this.slider({ label: 'Intensidad del ruido', min: 0, max: 0.5, step: 0.005, default: 0.04 }, () => l.warp.amount, v => { l.warp.amount = v; }, `${l.id}.warp.amount`),
        this.slider({ label: 'Escala del ruido', min: 0.2, max: 8, step: 0.05, default: 1.5 }, () => l.warp.scale, v => { l.warp.scale = v; }, `${l.id}.warp.scale`),
        this.slider({ label: 'Velocidad', min: 0, max: 2, step: 0.01, default: 0.15 }, () => l.warp.speed, v => { l.warp.speed = v; }, `${l.id}.warp.speed`)),
      this.section('Fusión, booleanas y transformación', !!(l.morph.to || l.fusion.copies || l.fusion.with), null,
        h('p', { class: 'sx-hintline' }, 'Transforma el contorno en otra forma o fúndelo con otras como un líquido. Activa ↔ en “Mezcla” o “Suavidad” para animarlo.'),
        this.select<string>('Transformar en', [['', 'No transformar'], ...(Object.keys(SHAPES) as ShapeType[]).map(k => [k, SHAPES[k].label] as [string, string])],
          () => l.morph.to ?? '', v => {
            const to = (v || null) as ShapeType | null;
            l.morph = { to, params: to ? defaults(SHAPES[to].params) : {}, amount: to ? (l.morph.amount || 0.5) : 0 };
            this.renderInspector();
          }),
        l.morph.to ? this.slider({ label: `Mezcla (${SHAPES[l.shape.type].label} → ${SHAPES[l.morph.to].label})`, min: 0, max: 1, step: 0.01, default: 0.5 }, () => l.morph.amount, v => { l.morph.amount = v; }, `${l.id}.morph.amount`) : null,
        ...(l.morph.to ? SHAPES[l.morph.to].params.map(d => this.slider({ ...d, label: `Destino · ${d.label}` }, () => l.morph.params[d.key] ?? d.default, v => { l.morph.params[d.key] = d.int ? Math.round(v) : v; }, `${l.id}.morph.${d.key}`)) : []),
        SHAPES[l.shape.type].instanced
          ? this.select<string>('Copias', [['sep', 'Separadas'], ['fuse', 'Fundidas como líquido']], () => l.fusion.copies ? 'fuse' : 'sep', v => { l.fusion.copies = v === 'fuse'; this.renderLayers(); })
          : null,
        this.select<string>('Combinar con la capa', [['', 'Ninguna capa'], ...this.scene.layers.filter(o => o.id !== l.id).map(o => [o.id, `${o.name}${o.visible ? '' : ' (oculta)'}`] as [string, string])],
          () => l.fusion.with ?? '', v => { l.fusion.with = v || null; this.renderLayers(); this.renderInspector(); }),
        l.fusion.with ? this.select<Fusion['op']>('Operación', [['union', 'Unir (fundir)'], ['subtract', 'Restar (recortar)'], ['intersect', 'Intersectar']], () => l.fusion.op ?? 'union', v => { l.fusion.op = v; this.renderLayers(); }) : null,
        (l.fusion.copies || l.fusion.with) ? this.slider({ label: 'Suavidad del borde (0 = nítido)', min: 0, max: 0.4, step: 0.002, default: 0.08 }, () => l.fusion.smooth, v => { l.fusion.smooth = v; }, `${l.id}.fusion.smooth`) : null,
        l.fusion.with ? h('p', { class: 'sx-hintline' }, 'Oculta la otra capa para ver solo el resultado; esta capa pone el material. Restar sirve para huecos y medias lunas; intersectar, para quedarte con lo común.') : null),
      this.section('Repetición en la capa', l.repeat.mode !== 'none', null,
        h('p', { class: 'sx-hintline' }, 'Repite la forma sin coste extra: se calcula una sola vez. Cada copia recibe sus propias luces.'),
        this.select<Repeat['mode']>('Modo', [['none', 'Sin repetir'], ['polar', 'En círculo'], ['grid', 'Rejilla'], ['hex', 'Panal hexagonal']], () => l.repeat.mode, v => { l.repeat.mode = v; this.renderInspector(); this.renderLayers(); }),
        l.repeat.mode === 'polar' ? this.slider({ label: 'Copias', min: 1, max: 32, step: 1, default: 6 }, () => l.repeat.count, v => { l.repeat.count = Math.round(v); }, `${l.id}.repeat.count`) : null,
        l.repeat.mode === 'polar' ? this.slider({ label: 'Radio', min: 0, max: 1, step: 0.005, default: 0.25 }, () => l.repeat.radius, v => { l.repeat.radius = v; }, `${l.id}.repeat.radius`) : null,
        l.repeat.mode === 'grid' || l.repeat.mode === 'hex' ? this.slider({ label: 'Separación', min: 0.02, max: 1, step: 0.005, default: 0.3 }, () => l.repeat.spacing, v => { l.repeat.spacing = v; }, `${l.id}.repeat.spacing`) : null,
        l.repeat.mode === 'grid' ? this.slider({ label: 'Separación vertical', min: 0.02, max: 1, step: 0.005, default: 0.3 }, () => l.repeat.spacingY, v => { l.repeat.spacingY = v; }, `${l.id}.repeat.spacingY`) : null,
        l.repeat.mode === 'grid' || l.repeat.mode === 'hex' ? this.slider({ label: 'Copias a cada lado (0 = infinito)', min: 0, max: 12, step: 1, default: 0 }, () => l.repeat.limit, v => { l.repeat.limit = Math.round(v); }, `${l.id}.repeat.limit`) : null),
      this.section('Láminas de glow', l.stack.count > 1 || l.stack.irid > 0, null,
        h('p', { class: 'sx-hintline' }, 'La capa se repite detrás de sí misma: cada lámina se desplaza, crece, gira, se desvanece y cambia de tono. Con iridiscencia, cada una refleja otro color como una película fina.'),
        this.slider({ label: 'Láminas', min: 1, max: MAX_SHEETS, step: 1, default: 1 }, () => l.stack.count, v => { l.stack.count = Math.round(v); this.renderLayers(); }, `${l.id}.stack.count`),
        this.slider({ label: 'Desplazamiento horizontal', min: -0.1, max: 0.1, step: 0.001, default: 0.02 }, () => l.stack.dx, v => { l.stack.dx = v; }, `${l.id}.stack.dx`),
        this.slider({ label: 'Desplazamiento vertical', min: -0.1, max: 0.1, step: 0.001, default: -0.015 }, () => l.stack.dy, v => { l.stack.dy = v; }, `${l.id}.stack.dy`),
        this.slider({ label: 'Escala por lámina', min: 0.8, max: 1.3, step: 0.005, default: 1.04 }, () => l.stack.scale, v => { l.stack.scale = v; }, `${l.id}.stack.scale`),
        this.slider({ label: 'Giro por lámina', min: -0.6, max: 0.6, step: 0.005, default: 0 }, () => l.stack.rotate, v => { l.stack.rotate = v; }, `${l.id}.stack.rotate`),
        this.slider({ label: 'Desvanecimiento', min: 0.2, max: 1, step: 0.01, default: 0.7 }, () => l.stack.fade, v => { l.stack.fade = v; }, `${l.id}.stack.fade`),
        this.slider({ label: 'Cambio de tono', min: -1.5, max: 1.5, step: 0.01, default: 0.25 }, () => l.stack.hue, v => { l.stack.hue = v; }, `${l.id}.stack.hue`),
        this.slider({ label: 'Iridiscencia', min: 0, max: 1, step: 0.01, default: 0 }, () => l.stack.irid, v => { l.stack.irid = v; this.renderLayers(); }, `${l.id}.stack.irid`),
        this.slider({ label: 'Bandas de color', min: 1, max: 20, step: 0.1, default: 6 }, () => l.stack.iridScale, v => { l.stack.iridScale = v; }, `${l.id}.stack.iridScale`),
        this.slider({ label: 'Velocidad del color', min: -2, max: 2, step: 0.01, default: 0.3 }, () => l.stack.iridSpeed, v => { l.stack.iridSpeed = v; }, `${l.id}.stack.iridSpeed`)),
      this.section('Deformación', Object.entries(l.deform).some(([k, v]) => ['twist', 'bend', 'wave', 'pinch', 'polar', 'lens'].includes(k) && v !== 0), null,
        h('p', { class: 'sx-hintline' }, 'Distorsiona la forma como los filtros de Photoshop. Usa ↔ para que vaya y vuelva.'),
        this.slider({ label: 'Remolino', min: -8, max: 8, step: 0.01, default: 0 }, () => l.deform.twist, v => { l.deform.twist = v; }, `${l.id}.deform.twist`),
        this.slider({ label: 'Radio del remolino', min: 0.05, max: 1.5, step: 0.01, default: 0.5 }, () => l.deform.twistRadius, v => { l.deform.twistRadius = v; }, `${l.id}.deform.twistRadius`),
        this.slider({ label: 'Curvar', min: -4, max: 4, step: 0.01, default: 0 }, () => l.deform.bend, v => { l.deform.bend = v; }, `${l.id}.deform.bend`),
        this.slider({ label: 'Ondular', min: 0, max: 0.3, step: 0.002, default: 0 }, () => l.deform.wave, v => { l.deform.wave = v; }, `${l.id}.deform.wave`),
        this.slider({ label: 'Frecuencia de onda', min: 0.5, max: 40, step: 0.1, default: 6 }, () => l.deform.waveFreq, v => { l.deform.waveFreq = v; }, `${l.id}.deform.waveFreq`),
        this.slider({ label: 'Velocidad de onda', min: -6, max: 6, step: 0.01, default: 1 }, () => l.deform.waveSpeed, v => { l.deform.waveSpeed = v; }, `${l.id}.deform.waveSpeed`),
        this.slider({ label: 'Inflar (+) · pellizcar (−)', min: -0.9, max: 0.9, step: 0.01, default: 0 }, () => l.deform.pinch, v => { l.deform.pinch = v; }, `${l.id}.deform.pinch`),
        h('div', { class: 'sx-subhead' }, 'Coordenadas polares'),
        this.slider({ label: 'Polar (bandas → anillos)', min: 0, max: 1, step: 0.01, default: 0 }, () => l.deform.polar, v => { l.deform.polar = v; }, `${l.id}.deform.polar`),
        this.slider({ label: 'Repeticiones angulares', min: 0.25, max: 8, step: 0.05, default: 1 }, () => l.deform.polarScale, v => { l.deform.polarScale = v; }, `${l.id}.deform.polarScale`),
        h('div', { class: 'sx-subhead' }, 'Lente gravitacional'),
        this.slider({ label: 'Radio de Einstein (curva la forma alrededor del centro)', min: -0.6, max: 0.6, step: 0.005, default: 0 }, () => l.deform.lens, v => { l.deform.lens = v; }, `${l.id}.deform.lens`)),
      this.section('Máscara', !!l.mask.source, null,
        this.select<string>('Recortar con la forma de', [['', 'Sin máscara'], ...this.scene.layers.filter(o => o.id !== l.id).map(o => [o.id, `${o.name}${o.visible ? '' : ' (oculta)'}`] as [string, string])],
          () => l.mask.source ?? '', v => { l.mask.source = v || null; this.renderLayers(); this.renderInspector(); }),
        l.mask.source ? this.select<string>('Mostrar', [['in', 'Dentro de la forma'], ['out', 'Fuera de la forma']], () => l.mask.invert ? 'out' : 'in', v => { l.mask.invert = v === 'out'; }) : null,
        l.mask.source ? this.slider({ label: 'Suavizado del borde', min: 0, max: 0.15, step: 0.001, default: 0 }, () => l.mask.feather, v => { l.mask.feather = v; }, `${l.id}.mask.feather`) : null,
        h('p', { class: 'sx-hintline' }, 'La capa que hace de máscara puede estar oculta: solo se usa su contorno.')),
      this.section('Símbolo', !!l.group, null,
        this.select<string>('Pertenece a', [['', 'Ninguno'], ...this.scene.groups.map(g => [g.id, g.name] as [string, string]), ['__new', '+ Nuevo símbolo con esta capa']],
          () => l.group ?? '', v => {
            if (v === '__new') { this.makeSymbol(l); return; }
            l.group = v || null;
            this.renderLayers(); this.renderInspector(); this.updateMarker();
          }),
        l.group ? h('div', { class: 'sx-row-end' }, h('button', { class: 'sx-chip', onclick: () => { this.sel = { kind: 'group', id: l.group! }; this.renderLayers(); this.renderInspector(); this.updateMarker(); } }, icon('symbol'), 'Editar símbolo')) : null),
      this.section('Posición', false, null,
        this.slider({ label: 'Horizontal', min: -1.5, max: 1.5, step: 0.005, default: 0 }, () => T.x, v => { T.x = v; this.updateMarker(); }, `${l.id}.transform.x`),
        this.slider({ label: 'Vertical', min: -1, max: 1, step: 0.005, default: 0 }, () => T.y, v => { T.y = v; this.updateMarker(); }, `${l.id}.transform.y`),
        this.slider({ label: 'Rotación', min: -3.1416, max: 3.1416, step: 0.01, default: 0 }, () => T.rotation, v => { T.rotation = v; }, `${l.id}.transform.rotation`),
        this.slider({ label: 'Escala', min: 0.1, max: 4, step: 0.01, default: 1 }, () => T.scale, v => { T.scale = v; }, `${l.id}.transform.scale`),
        this.slider({ label: 'Desenfoque', min: 0, max: 0.2, step: 0.001, default: 0 }, () => T.blur, v => { T.blur = v; }, `${l.id}.transform.blur`)),
      this.section('Mezcla', true, null,
        this.select<BlendMode>('Modo', BLENDS, () => l.blend, v => { l.blend = v; }),
        this.slider({ label: 'Opacidad', min: 0, max: 1, step: 0.01, default: 1 }, () => l.opacity, v => { l.opacity = v; }, `${l.id}.opacity`)),
    ];
  }

  private groupInspector(g: Group): HTMLElement[] {
    const name = h('input', { class: 'sx-title-input', value: g.name, spellcheck: false }) as HTMLInputElement;
    name.addEventListener('change', () => { this.record(); g.name = name.value.trim() || 'Símbolo'; this.renderLayers(); this.changed(); });
    const members = this.scene.layers.filter(l => l.group === g.id);
    const others = this.scene.layers.filter(l => l.group !== g.id);
    const addSel = h('select', { class: 'sx-select sx-select--full' }, h('option', { value: '' }, 'Añadir capa al símbolo…'), ...others.map(o => h('option', { value: o.id }, o.name))) as HTMLSelectElement;
    addSel.addEventListener('change', () => {
      const l = this.scene.layers.find(x => x.id === addSel.value);
      if (!l) return;
      this.record();
      // keep it where it is on screen
      l.transform.x = +((l.transform.x - g.x) / g.scale).toFixed(3); l.transform.y = +((l.transform.y - g.y) / g.scale).toFixed(3);
      l.group = g.id;
      this.renderLayers(); this.renderInspector(); this.changed();
    });
    const P = (k: string) => `${g.id}.${k}`;
    return [
      h('div', { class: 'sx-inspector__head' }, icon('symbol', 'sx-ico--shape sx-ico--lg sx-ico--symbol'), name),
      h('p', { class: 'sx-hintline' }, 'Un símbolo agrupa capas que se mueven, giran y escalan juntas, y puede repetirse. Arrastra sobre la vista para moverlo.'),
      this.section('Capas', true, null,
        h('div', { class: 'sx-members' }, ...members.map(m => h('button', { class: 'sx-chip', onclick: () => { this.sel = { kind: 'layer', id: m.id }; this.renderLayers(); this.renderInspector(); this.updateMarker(); } }, icon(m.shape.type as keyof typeof ICON), m.name))),
        others.length ? addSel : null),
      this.section('Repetición', true, null,
        this.slider({ label: 'Copias', min: 1, max: MAX_REPEAT, step: 1, default: 1 }, () => g.count, v => { g.count = Math.round(v); this.renderLayers(); }, P('count')),
        this.select<Group['mode']>('Disposición', [['radial', 'En círculo (alrededor del centro)'], ['linear', 'En fila']], () => g.mode, v => { g.mode = v; this.renderInspector(); }),
        g.mode === 'linear' ? this.slider({ label: 'Separación', min: 0, max: 1, step: 0.005, default: 0.3 }, () => g.spacing, v => { g.spacing = v; }, P('spacing')) : null,
        this.slider({ label: 'Escala por copia', min: 0.5, max: 1.5, step: 0.01, default: 1 }, () => g.scaleStep, v => { g.scaleStep = v; }, P('scaleStep'))),
      this.section('Transformación', true, null,
        this.slider({ label: 'Horizontal', min: -1.5, max: 1.5, step: 0.005, default: 0 }, () => g.x, v => { g.x = v; this.updateMarker(); }, P('x')),
        this.slider({ label: 'Vertical', min: -1, max: 1, step: 0.005, default: 0 }, () => g.y, v => { g.y = v; this.updateMarker(); }, P('y')),
        this.slider({ label: 'Rotación', min: -3.1416, max: 3.1416, step: 0.01, default: 0 }, () => g.rotation, v => { g.rotation = v; }, P('rotation')),
        this.slider({ label: 'Escala', min: 0.1, max: 4, step: 0.01, default: 1 }, () => g.scale, v => { g.scale = v; this.updateMarker(); }, P('scale')),
        this.slider({ label: 'Giro continuo (rad/s)', min: -3, max: 3, step: 0.01, default: 0 }, () => g.spin, v => { g.spin = v; }, P('spin'))),
      h('div', { class: 'sx-row-end' }, h('button', { class: 'sx-chip', onclick: () => this.removeGroup(g.id) }, icon('trash'), 'Desagrupar')),
    ];
  }

  private lightInspector(li: Light): HTMLElement[] {
    const name = h('input', { class: 'sx-title-input', value: li.name, spellcheck: false }) as HTMLInputElement;
    name.addEventListener('change', () => { this.record(); li.name = name.value.trim() || 'Luz'; this.renderLayers(); this.changed(); });
    const ico = icon(li.kind === 'radial' ? 'light' : li.kind === 'sweep' ? 'sweep' : 'linear', 'sx-ico--shape sx-ico--lg sx-ico--light');
    const sw = li.kind === 'sweep';
    ico.style.setProperty('--c', li.color);
    const moved = () => this.renderLightHandles();
    return [
      h('div', { class: 'sx-inspector__head' }, ico, name),
      h('p', { class: 'sx-hintline' }, 'Las luces viven en la escena. Cada forma con “Luz espacial” las lee desde su contorno: arrastra la luz sobre la vista y mira cómo el reflejo recorre el borde.'),
      this.section('Luz', true, null,
        this.select<Light['kind']>('Tipo', [['radial', 'Radial (foco)'], ['linear', 'Franja (línea de luz)'], ['sweep', 'Barrido (destello que cruza)']], () => li.kind, v => {
          li.kind = v;
          if (v === 'sweep') { li.orbit = Math.max(li.orbit, 0.7); li.speed = Math.abs(li.speed) || 0.22; li.aspect = Math.min(li.aspect, 0.9); li.radius = Math.min(li.radius, 0.08); }
          this.renderLayers(); this.renderInspector(); this.updateMarker();
        }),
        sw ? h('p', { class: 'sx-hintline' }, 'Cruza la escena con una curva Apple, aparece y se desvanece, y espera hasta el siguiente barrido. Brilla sobre luz espacial, seda y vidrio.') : null,
        this.select<Light['role']>('Afecta a', [['both', 'Borde y superficie'], ['edge', 'Solo el borde y sus resplandores'], ['surface', 'Solo el interior (foco de color)']], () => li.role ?? 'both', v => { li.role = v; this.renderLayers(); }),
        h('div', { class: 'sx-field' }, h('label', { class: 'sx-field__label' }, 'Color'), this.color('Color', () => li.color, v => { li.color = v; moved(); })),
        this.slider({ label: 'Intensidad', min: 0, max: 4, step: 0.01, default: 1.2 }, () => li.intensity, v => { li.intensity = v; }, `${li.id}.intensity`),
        this.slider({ label: li.kind === 'radial' ? 'Radio' : sw ? 'Ancho del destello' : 'Grosor de la franja', min: sw ? 0.005 : 0.02, max: 1.5, step: 0.005, default: 0.45 }, () => li.radius, v => { li.radius = v; }, `${li.id}.radius`),
        li.kind === 'radial' ? this.slider({ label: 'Proporción elíptica', min: 0.15, max: 3, step: 0.01, default: 1 }, () => li.aspect, v => { li.aspect = v; }, `${li.id}.aspect`) : null,
        sw ? this.slider({ label: 'Pausa entre barridos', min: 0, max: 0.9, step: 0.01, default: 0.55 }, () => li.aspect, v => { li.aspect = v; }, `${li.id}.aspect`) : null,
        this.slider({ label: sw ? 'Ángulo del destello' : 'Rotación', min: -3.1416, max: 3.1416, step: 0.01, default: 0 }, () => li.rotation, v => { li.rotation = v; }, `${li.id}.rotation`),
        this.slider({ label: 'Altura (rasante ↔ cenital)', min: 0.02, max: 1.5, step: 0.01, default: 0.35 }, () => li.height, v => { li.height = v; }, `${li.id}.height`)),
      this.section('Posición y recorrido', true, null,
        this.slider({ label: 'Horizontal', min: -1.5, max: 1.5, step: 0.005, default: 0 }, () => li.x, v => { li.x = v; moved(); }, `${li.id}.x`),
        this.slider({ label: 'Vertical', min: -1, max: 1, step: 0.005, default: 0 }, () => li.y, v => { li.y = v; moved(); }, `${li.id}.y`),
        this.slider({ label: sw ? 'Recorrido (desde el centro)' : 'Radio de órbita', min: 0, max: sw ? 2 : 0.8, step: 0.005, default: sw ? 0.9 : 0.12 }, () => li.orbit, v => { li.orbit = v; moved(); }, `${li.id}.orbit`),
        this.slider({ label: sw ? 'Barridos por segundo' : 'Velocidad de órbita', min: sw ? 0.01 : -2, max: 2, step: 0.01, default: sw ? 0.22 : 0.35 }, () => li.speed, v => { li.speed = v; }, `${li.id}.speed`),
        this.slider({ label: 'Desfase', min: 0, max: 6.283, step: 0.01, default: 0 }, () => li.phase, v => { li.phase = v; }, `${li.id}.phase`)),
    ];
  }

  private fieldInspector(): HTMLElement[] {
    const fl = this.scene.field;
    return [
      h('div', { class: 'sx-inspector__head' }, icon('field', 'sx-ico--shape sx-ico--lg'), h('strong', { class: 'sx-title' }, 'Campo de luz')),
      h('p', { class: 'sx-hintline' }, 'Todas las luces se leen a través de este campo. Deformarlo un poco hace que los focos dejen de ser elipses perfectas y respiren, como luz vista a través de vidrio o aire en movimiento.'),
      this.section('Campo', true, null,
        this.slider({ label: 'Deformación', min: 0, max: 0.15, step: 0.001, default: 0 }, () => fl.warp, v => { fl.warp = v; this.renderLayers(); }, 'field.warp'),
        this.slider({ label: 'Detalle', min: 0, max: 1, step: 0.01, default: 0 }, () => fl.detail, v => { fl.detail = v; }, 'field.detail'),
        this.slider({ label: 'Velocidad de la deriva', min: 0, max: 3, step: 0.01, default: 1 }, () => fl.speed, v => { fl.speed = v; }, 'field.speed')),
    ];
  }

  private backgroundInspector(): HTMLElement[] {
    const bg = this.scene.background;
    return [
      h('div', { class: 'sx-inspector__head' }, icon('bg', 'sx-ico--shape sx-ico--lg'), h('strong', { class: 'sx-title' }, 'Fondo')),
      h('p', { class: 'sx-hintline' }, 'Un color base y cuatro focos de color que se mezclan y derivan lentamente.'),
      this.section('Base', true, null,
        h('div', { class: 'sx-field' }, h('label', { class: 'sx-field__label' }, 'Color base'), this.color('Base', () => bg.base, v => { bg.base = v; this.cardEl.style.background = v; })),
        this.slider({ label: 'Deriva', min: 0, max: 1, step: 0.01, default: 0.1 }, () => bg.drift, v => { bg.drift = v; }, 'bg.drift')),
      ...bg.points.map((pt, k) => this.section(`Foco ${k + 1}`, k < 2,
        h('span', { class: 'sx-dot', style: `background:${pt.color}` }),
        h('div', { class: 'sx-field' }, h('label', { class: 'sx-field__label' }, 'Color'), this.color('Color', () => pt.color, v => { pt.color = v; })),
        this.slider({ label: 'Tamaño (0 = apagado)', min: 0, max: 1.5, step: 0.01, default: 0.5 }, () => pt.radius, v => { pt.radius = v; }, `bg.p${k}.radius`),
        this.slider({ label: 'Horizontal', min: -1.5, max: 1.5, step: 0.01, default: 0 }, () => pt.x, v => { pt.x = v; }, `bg.p${k}.x`),
        this.slider({ label: 'Vertical', min: -1, max: 1, step: 0.01, default: 0 }, () => pt.y, v => { pt.y = v; }, `bg.p${k}.y`))),
    ];
  }

  private finishInspector(): HTMLElement[] {
    const f = this.scene.finish;
    const s = this.scene;
    return [
      h('div', { class: 'sx-inspector__head' }, icon('finish', 'sx-ico--shape sx-ico--lg'), h('strong', { class: 'sx-title' }, 'Acabado')),
      h('p', { class: 'sx-hintline' }, 'Se aplica a toda la pieza. Aquí vive buena parte del “look” de producto.'),
      this.section('Color', true, null,
        this.slider({ label: 'Exposición', min: 0.2, max: 3, step: 0.01, default: 1 }, () => f.exposure, v => { f.exposure = v; }, 'finish.exposure'),
        this.select<string>('Curva de tono', [['0', 'Suave (por defecto)'], ['1', 'Filmica ACES'], ['2', 'Tanh (neón contenido)'], ['3', 'Exponencial (luz acumulada)']], () => String(f.tonemapMode ?? 0), v => { f.tonemapMode = parseInt(v, 10); }),
        this.slider({ label: 'Suavizar brillos', min: 0, max: 1, step: 0.01, default: 0.8 }, () => f.tonemap, v => { f.tonemap = v; }, 'finish.tonemap'),
        this.slider({ label: 'Contraste', min: 0.5, max: 1.6, step: 0.01, default: 1.04 }, () => f.contrast, v => { f.contrast = v; }, 'finish.contrast'),
        this.slider({ label: 'Saturación', min: 0, max: 2, step: 0.01, default: 1.05 }, () => f.saturation, v => { f.saturation = v; }, 'finish.saturation'),
        this.slider({ label: 'Mezcla de luz (0 pantalla · 1 lineal)', min: 0, max: 1, step: 0.01, default: 1 }, () => f.linear ?? 1, v => { f.linear = v; }, 'finish.linear'),
        h('p', { class: 'sx-hintline' }, 'Lineal: luz física, resplandores amplios y suaves. Pantalla: como la mayoría de shaders de Shadertoy, negros más profundos y resplandores más contenidos.')),
      this.section('Textura', true, null,
        this.slider({ label: 'Viñeta', min: 0, max: 1, step: 0.01, default: 0.18 }, () => f.vignette, v => { f.vignette = v; }, 'finish.vignette'),
        this.slider({ label: 'Grano', min: 0, max: 1, step: 0.01, default: 0.22 }, () => f.grain, v => { f.grain = v; }, 'finish.grain')),
      this.section('Post-proceso (segundo pase)', false, null,
        h('p', { class: 'sx-hintline' }, 'Se dibuja la pieza en una textura y un segundo pase la desenfoca según la distancia y añade resplandor. La distancia la escriben las escenas trazadas (sólido, relieve, esmalte); en el resto solo actúa el desenfoque de los bordes.'),
        this.slider({ label: 'Profundidad de campo', min: 0, max: 2, step: 0.01, default: 0 }, () => f.dof ?? 0, v => { f.dof = v; }),
        this.slider({ label: 'Distancia de enfoque', min: 0.05, max: 20, step: 0.01, default: 0.6 }, () => f.focus ?? 0.6, v => { f.focus = v; }),
        this.slider({ label: 'Zona nítida (círculo de confusión)', min: 0.01, max: 5, step: 0.01, default: 0.3 }, () => f.focusRange ?? 0.3, v => { f.focusRange = v; }),
        this.slider({ label: 'Desenfoque arriba y abajo', min: 0, max: 2, step: 0.01, default: 1 }, () => f.dofEdges ?? 1, v => { f.dofEdges = v; }),
        this.slider({ label: 'Resplandor', min: 0, max: 2, step: 0.01, default: 0 }, () => f.bloom ?? 0, v => { f.bloom = v; }),
        this.slider({ label: 'Umbral del resplandor', min: 0, max: 1, step: 0.01, default: 0.1 }, () => f.bloomThreshold ?? 0.1, v => { f.bloomThreshold = v; }),
        this.slider({ label: 'Radio del resplandor', min: 0.2, max: 4, step: 0.01, default: 1 }, () => f.bloomRadius ?? 1, v => { f.bloomRadius = v; })),
      this.section('Pieza', true, null,
        this.slider({ label: 'Velocidad general', min: 0, max: 3, step: 0.01, default: 1 }, () => s.speed, v => { s.speed = v; }),
        this.slider({ label: 'Radio de esquinas (px)', min: 0, max: 60, step: 1, default: 22 }, () => s.radius, v => { s.radius = v; this.cardEl.style.borderRadius = `${v}px`; }),
        this.slider({ label: 'Proporción (ancho / alto)', min: 0.4, max: 3, step: 0.01, default: 1.6 }, () => s.aspect, v => { s.aspect = v; this.layoutCard(); this.aspectSelect.value = String(this.nearestAspect()); })),
    ];
  }

  /* exploration ------------------------------------------------------------------------------ */
  private randomizeLayer(l: Layer) {
    this.record();
    const roll = (defs: ParamDef[], bag: Record<string, number>) => {
      for (const d of defs) {
        if (d.key === 'seed') { bag.seed = Math.round(rand(0, 100)); continue; }
        if (d.angle) { bag[d.key] = rand(0, Math.PI * 2); continue; }
        const [a, b] = d.safe ?? [d.min, d.max];
        const v = rand(a, b);
        bag[d.key] = d.int ? Math.round(v) : +v.toFixed(4);
      }
    };
    roll(SHAPES[l.shape.type].params, l.shape.params);
    roll(SHADES[l.shade.type].params, l.shade.params);
    this.renderInspector();
    this.changed();
  }

  /** small nudge around current values: explore without losing the look */
  private vary() {
    const l = this.layer;
    if (!l) { this.toast('Selecciona una capa para variarla'); return; }
    this.record();
    const nudge = (defs: ParamDef[], bag: Record<string, number>) => {
      for (const d of defs) {
        if (d.key === 'seed' || d.key === 'count') continue;
        const [a, b] = d.safe ?? [d.min, d.max];
        const v = (bag[d.key] ?? d.default) + (b - a) * rand(-0.15, 0.15);
        bag[d.key] = d.int ? Math.round(Math.min(d.max, Math.max(d.min, v))) : +Math.min(d.max, Math.max(d.min, v)).toFixed(4);
      }
    };
    nudge(SHAPES[l.shape.type].params, l.shape.params);
    nudge(SHADES[l.shade.type].params, l.shade.params);
    this.renderInspector();
    this.changed();
  }

  /* import / export -------------------------------------------------------------------------- */
  private modal(title: string, body: HTMLElement[], foot: HTMLElement[], wide = false, onClose?: () => void) {
    const close = () => { wrap.remove(); onClose?.(); };
    const wrap = h('div', { class: 'sx-modal', onclick: (e: Event) => { if (e.target === wrap) close(); } },
      h('div', { class: `sx-modal__box${wide ? ' sx-modal__box--wide' : ''}`, role: 'dialog', 'aria-label': title },
        h('div', { class: 'sx-modal__head' }, h('strong', {}, title), h('button', { class: 'sx-iconbtn', title: 'Cerrar', onclick: close }, '✕')),
        ...body,
        h('div', { class: 'sx-modal__foot' }, ...foot)));
    wrap.addEventListener('keydown', e => { if ((e as KeyboardEvent).key === 'Escape') close(); });
    this.root.append(wrap);
    return close;
  }

  /* geometry lab (procedural engine) ------------------------------------------------------ */
  /** the preview stops drawing while a full-screen tool is open */
  private suspended = false;
  private geoCooker = new Cooker();
  private geoState: GeoLabState = { source: '', doc: null };
  private openGeometry(open?: string) {
    this.suspended = true;
    const lab = buildGeometryLab({ scene: this.scene, toast: m => this.toast(m), cooker: this.geoCooker, state: this.geoState, open, onProgram: (id, prog) => {
      const l = this.scene.layers.find(x => x.id === id);
      if (!l) return;
      this.record();
      if (l.shape.type === 'escena') { const cur = parseEscena(l.shape.program) ?? DEFAULT_ESCENA; l.shape.program = JSON.stringify({ ...cur, forma: prog }); }
      else l.shape.program = JSON.stringify(prog);
      this.changed(); this.renderInspector();
    } });
    this.modal('Laboratorio de geometría', [
      h('p', { class: 'sx-hintline' }, 'El motor procedural: un grafo de campos se convierte en una malla 3D real. Cada cambio recalcula solo lo que depende de él. Las geometrías del Viaje fractal usan la misma fórmula que el shader.'),
      lab.el], [h('span', { class: 'sx-dim' }, 'Exporta a glTF (.glb) u OBJ para Blender, motores de juego o impresión 3D.')], true, () => { lab.dispose(); this.suspended = false; });
    lab.el.closest('.sx-modal__box')?.classList.add('sx-modal__box--xl');
  }

  /* influence graph ----------------------------------------------------------------------- */
  private openGraph(sel?: { layer: string; k: number }) {
    const box = h('div', { class: 'sx-graph' });
    const side = h('div', { class: 'sx-graph__side' });
    let selected = sel ?? null;
    const TL: Record<InflTarget, string> = { warp: 'desplaza', remap: 'remapea', time: 'tiempo', scale: 'escala', tint: 'paleta', mask: 'recorta', param: 'parámetro' };
    const CL: Record<InflChannel, string> = { luz: 'luz', tono: 'tono', relieve: 'relieve', cobertura: 'cobertura' };
    const COL: Record<InflTarget, string> = { warp: '#5ec8ff', remap: '#ff7ad1', time: '#ffd166', scale: '#9dff8a', tint: '#c79bff', mask: '#ff8a5e', param: '#7df3e1' };
    const draw = () => {
      const layers = this.scene.layers;
      const W = 760, H = 400, n = layers.length;
      const pos = new Map<string, { x: number; y: number }>();
      pos.set('__scene', { x: 76, y: H - 44 });
      layers.forEach((l, i) => pos.set(l.id, { x: n === 1 ? W / 2 : 210 + i * ((W - 290) / (n - 1)), y: i % 2 ? 236 : 316 }));
      const edges: string[] = [];
      layers.forEach((l, i) => (l.influences ?? []).forEach((inf, k) => {
        let src = '__scene';
        if (inf.source === 'below') { const b = layers.slice(0, i).reverse().find(x => x.visible); src = b?.id ?? '__scene'; }
        else if (inf.source === 'layer' && inf.from && pos.has(inf.from)) src = inf.from;
        const a = pos.get(src)!, b = pos.get(l.id)!;
        const lift = 80 + k * 34 + Math.abs(b.x - a.x) * 0.14;
        const my = Math.max(26, Math.min(a.y, b.y) - lift);
        const isSel = selected && selected.layer === l.id && selected.k === k;
        const d = `M${a.x + 46},${a.y} C${a.x + 46},${my} ${b.x - 46},${my} ${b.x - 46},${b.y}`;
        const mx = (a.x + b.x) / 2, ly = (a.y + 6 * my + b.y) / 8 - 7;   // label just above the arc's apex
        edges.push(`<path d="${d}" class="sx-graph__hit" data-l="${l.id}" data-k="${k}"/>`);
        edges.push(`<path d="${d}" class="sx-graph__edge${isSel ? ' is-sel' : ''}" stroke="${COL[inf.target]}" data-l="${l.id}" data-k="${k}" stroke-dasharray="${inf.source === 'scene' ? '5 5' : ''}"/>`
          + `<text x="${mx}" y="${ly}" class="sx-graph__lbl" data-l="${l.id}" data-k="${k}">${CL[inf.channel]} → ${TL[inf.target]}${inf.curve && inf.curve !== 'lineal' ? ' · ' + inf.curve : ''} · ${inf.amount.toFixed(2)}</text>`);
      }));
      const esc = (x: string) => x.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
      box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" class="sx-graph__svg"><defs><marker id="sxarr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0L10,5L0,10z" fill="#cfd6ef"/></marker></defs>${edges.join('')}<path class="sx-graph__tmp" d=""/></svg>`
        + `<div class="sx-graph__node is-scene" style="left:${(76 / W) * 100}%;top:${((H - 44) / H) * 100}%"><b>Escena</b><small>lo compuesto debajo</small></div>`
        + layers.map((l, i) => { const p = pos.get(l.id)!; return `<div class="sx-graph__node${l.visible ? '' : ' is-off'}" data-node="${l.id}" style="left:${(p.x / W) * 100}%;top:${(p.y / H) * 100}%"><b>${esc(l.name)}</b><small>${i + 1} · ${esc(SHAPES[l.shape.type].label)}</small><span class="sx-graph__out" data-out="${l.id}" title="Arrastra hasta una capa de encima para conectarla"></span></div>`; }).join('');
      this.graphSide(side, selected, () => { draw(); this.renderInspector(); }, s2 => { selected = s2; draw(); });
    };
    // drag from a node's output dot to a node above it: a new influence that reads that layer
    box.addEventListener('pointerdown', e => {
      const out = (e.target as HTMLElement).closest('[data-out]') as HTMLElement | null;
      if (!out) {
        const edge = (e.target as Element).closest('[data-l]') as Element | null;
        if (edge) { selected = { layer: edge.getAttribute('data-l')!, k: +edge.getAttribute('data-k')! }; draw(); }
        return;
      }
      e.preventDefault();
      const srcId = out.dataset.out!;
      const svg = box.querySelector('svg')!, tmp = box.querySelector('.sx-graph__tmp') as SVGPathElement;
      const r0 = out.getBoundingClientRect(), sr = svg.getBoundingClientRect();
      const toSvg = (cx: number, cy: number) => [((cx - sr.left) / sr.width) * 760, ((cy - sr.top) / sr.height) * 400];
      const [x0, y0] = toSvg(r0.left + r0.width / 2, r0.top + r0.height / 2);
      const move = (ev: PointerEvent) => { const [x, y] = toSvg(ev.clientX, ev.clientY); tmp.setAttribute('d', `M${x0},${y0} C${x0},${y0 - 90} ${x},${y - 90} ${x},${y}`); };
      const up = (ev: PointerEvent) => {
        window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
        tmp.setAttribute('d', '');
        const tgtEl = (document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null)?.closest('[data-node]') as HTMLElement | null;
        const tgt = tgtEl ? this.scene.layers.find(x => x.id === tgtEl.dataset.node) : undefined;
        const si = this.scene.layers.findIndex(x => x.id === srcId), ti = tgt ? this.scene.layers.indexOf(tgt) : -1;
        if (!tgt || ti <= si) { if (tgt) this.toast('Una capa solo puede leer capas que estén debajo de ella'); return; }
        const list = (tgt.influences ??= []);
        this.record();
        const fresh: Influence = { source: 'layer', from: srcId, channel: 'luz', target: 'warp', amount: 1.5, curve: 'lineal' };
        // a full layer swaps its last connection for the new one
        if (list.length >= MAX_INFLUENCES) { list[list.length - 1] = fresh; this.toast(`Sustituí la influencia ${list.length} de “${tgt.name}”`); }
        else list.push(fresh);
        selected = { layer: tgt.id, k: list.length - 1 };
        this.changed(); draw(); this.renderInspector();
      };
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    });
    const rnd = () => {
      const ups = this.scene.layers.filter((l, i) => i > 0 && (l.influences?.length ?? 0) < MAX_INFLUENCES);
      if (!ups.length) { this.toast('Todas las capas tienen ya sus influencias'); return; }
      const r = rng(newSeed()); const l = r.pick(ups);
      this.record(); (l.influences ??= []).push(randomInfluence(r, l, !(l.influences.length)));
      selected = { layer: l.id, k: l.influences.length - 1 }; this.changed(); draw(); this.renderInspector();
    };
    const rewire = () => {
      const r = rng(newSeed());
      this.record();
      this.scene.layers.forEach((l, i) => { if (i > 0) l.influences = [randomInfluence(r, l, true), ...(r.chance(0.4) ? [randomInfluence(r, l, false)] : [])]; });
      selected = null; this.changed(); draw(); this.renderInspector();
    };
    draw();
    this.modal('Grafo de influencias', [
      h('p', { class: 'sx-hintline' }, 'Cada capa es un nodo, en orden de dibujo. Arrastra desde el punto de una capa hasta otra que esté encima: la de arriba leerá a la de abajo. Pulsa una conexión para cambiar qué lee, cómo responde y qué mueve.'),
      h('div', { class: 'sx-graph__wrap' }, box, side),
    ], [
      h('button', { class: 'sx-btn', onclick: rnd }, icon('plus'), h('span', {}, 'Conexión al azar')),
      h('button', { class: 'sx-btn', onclick: rewire }, icon('wand'), h('span', {}, 'Recablear todo')),
    ], true);
  }

  /** side panel of the graph: edit the selected connection */
  private graphSide(side: HTMLElement, sel: { layer: string; k: number } | null, redraw: () => void, select: (s: { layer: string; k: number } | null) => void) {
    side.innerHTML = '';
    const l = sel && this.scene.layers.find(x => x.id === sel.layer);
    const inf = l && l.influences?.[sel!.k];
    if (!l || !inf) { side.append(h('p', { class: 'sx-hintline' }, 'Selecciona una conexión, o arrastra entre dos capas para crear una.')); return; }
    const numeric = SHAPES[l.shape.type].params.filter(d => !d.options && d.max > d.min);
    const on = (fn: () => void) => () => { fn(); redraw(); };
    const sel2 = <T extends string>(label: string, opts: [T, string][], get: () => T, set: (v: T) => void) => {
      const el = h('select', { class: 'sx-select sx-select--full' }, ...opts.map(([v, t]) => h('option', { value: v }, t))) as HTMLSelectElement;
      el.value = get();
      el.addEventListener('change', on(() => { this.record(); set(el.value as T); this.changed(); }));
      return h('label', { class: 'sx-field' }, h('span', { class: 'sx-field__label' }, label), el);
    };
    const amt = h('input', { type: 'range', min: '-4', max: '4', step: '0.01', value: String(inf.amount), class: 'sx-mini-range' }) as HTMLInputElement;
    const amtV = h('span', { class: 'sx-dim' }, inf.amount.toFixed(2));
    amt.addEventListener('input', () => { inf.amount = parseFloat(amt.value); amtV.textContent = inf.amount.toFixed(2); this.changed(); });
    amt.addEventListener('change', () => redraw());
    side.append(
      h('div', { class: 'sx-subhead' }, `${l.name} · influencia ${sel!.k + 1}`),
      sel2<string>('Lee', this.sourceOptions(l), () => inf.source === 'layer' && inf.from ? `layer:${inf.from}` : inf.source,
        v => { if (v.startsWith('layer:')) { inf.source = 'layer'; inf.from = v.slice(6); } else { inf.source = v as 'below' | 'scene'; delete inf.from; } }),
      sel2<InflChannel>('Su', [['luz', 'Luz'], ['tono', 'Tono'], ['relieve', 'Relieve'], ['cobertura', 'Cobertura']], () => inf.channel, v => { inf.channel = v; }),
      sel2<InflTarget>('Y la usa para', [['warp', 'Desplazar el espacio'], ['remap', 'Remapear coordenadas'], ['time', 'Tiempo'], ['scale', 'Escalar'], ['tint', 'Desplazar la paleta'], ['mask', 'Recortar'], ['param', 'Modular un parámetro']],
        () => inf.target, v => { inf.target = v; if (v === 'param' && !inf.param) inf.param = numeric[0]?.key; }),
      inf.target === 'param' && numeric.length ? sel2<string>('Parámetro', numeric.map(d => [d.key, d.label] as [string, string]), () => inf.param ?? numeric[0].key, v => { inf.param = v; }) : h('span', {}),
      sel2<InflCurve>('Respuesta', INFL_CURVES.map(c => [c, CURVE_LABEL[c]] as [InflCurve, string]), () => inf.curve ?? 'lineal', v => { inf.curve = v; }),
      h('label', { class: 'sx-field' }, h('span', { class: 'sx-field__label' }, 'Cantidad'), h('div', { class: 'sx-row' }, amt, amtV)),
      h('button', { class: 'sx-btn sx-btn--sm', onclick: () => { this.record(); l.influences!.splice(sel!.k, 1); this.changed(); select(null); this.renderInspector(); } }, icon('trash'), h('span', {}, 'Quitar conexión')));
  }

  private openExport() {
    const share = () => `${location.href.split('#')[0]}#s=${encodeScene(this.scene)}`;
    const tabs: [string, string, () => string, string][] = [
      ['embed', 'Insertar en web', () => toEmbed(this.scene), 'Pega este bloque en cualquier HTML. No necesita instalar nada: se pausa fuera de pantalla y respeta “reducir movimiento”.'],
      ['page', 'Página con varias piezas', () => this.pageSnippet(), 'Para una página con varias piezas (como los heros de Pairtial): todas comparten un solo contexto WebGL. Necesita shadex-page.js; repite el div y añade cada escena con su nombre.'],
      ['glsl', 'Shadertoy', () => toShadertoy(this.scene), 'Pega en la pestaña “Image” de Shadertoy. Es el mismo shader que ves aquí, con los valores fijados.'],
      ['json', 'JSON', () => toJSON(this.scene), 'La pieza en formato Shadex 0.1. Puedes volver a importarla o versionarla en tu repositorio.'],
      ['link', 'Enlace', share, 'Quien abra este enlace verá la pieza en el editor, lista para modificar. No se guarda nada en ningún servidor.'],
    ];
    const ext: Record<string, string> = { embed: 'html', page: 'html', glsl: 'glsl.txt', json: 'json', link: 'txt' };
    let current = tabs[0];
    const area = h('textarea', { class: 'sx-code', readOnly: true, spellcheck: false }) as HTMLTextAreaElement;
    const note = h('p', { class: 'sx-hintline' });
    const size = h('span', { class: 'sx-dim' });
    const tabBar = h('div', { class: 'sx-tabs' });
    const show = (t: typeof tabs[number]) => {
      current = t;
      area.value = t[2]();
      note.textContent = t[3];
      size.textContent = `${(new Blob([area.value]).size / 1024).toFixed(1)} KB`;
      tabBar.querySelectorAll('button').forEach(b => b.classList.toggle('is-active', b.dataset.k === t[0]));
    };
    tabs.forEach(t => tabBar.append(h('button', { class: 'sx-tab', 'data-k': t[0], onclick: () => show(t) }, t[1])));
    const copy = h('button', { class: 'sx-btn sx-btn--primary', onclick: () => this.copy(area) }, 'Copiar');
    const download = h('button', {
      class: 'sx-btn', onclick: async () => {
        const slug = this.scene.name.toLowerCase().normalize('NFD').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '') || 'shadex';
        const r = await saveFile(`${slug}.${ext[current[0]]}`, area.value);
        if (r === 'unavailable') this.toast('No se puede descargar aquí: usa Copiar');
      },
    }, 'Descargar');
    this.modal('Exportar', [tabBar, note, area], [size, h('span', { class: 'sx-grow' }), download, copy]);
    show(tabs[0]);
  }

  /** the program behind a procedural form: what it is made of, a new one, a relative, the lab */
  private programControls(l: Layer): HTMLElement[] {
    const prog = parseProgram(l.shape.program) ?? DEFAULT_PROGRAM;
    const set = (text: string) => { this.record(); l.shape.program = text; this.renderInspector(); this.changed(); };
    const seedR = () => rng(newSeed());
    return [
      h('p', { class: 'sx-hintline sx-program' }, `Programa (${countNodes(prog)} nodos): ${describeProgram(prog)}`),
      h('div', { class: 'sx-row-end' },
        h('button', { class: 'sx-chip', title: 'Escribe un programa nuevo de operadores', onclick: () => set(randomProgram(seedR(), { avoid: this.recentSigs.slice(-10) }).text) }, icon('dice'), 'Forma nueva'),
        h('button', { class: 'sx-chip', title: 'Un pariente cercano: mismos operadores, otros valores', onclick: () => set(JSON.stringify(mutateProgram(prog, seedR(), 0.35))) }, 'Variar'),
        h('button', { class: 'sx-chip', title: 'Abre el programa como grafo de nodos en el laboratorio y expórtalo como malla 3D', onclick: () => this.openGeometry(`forma:${l.id}`) }, icon('cube'), 'Abrir en el laboratorio')),
    ];
  }

  /**
   * Every parameter of every operator of a layer's program, as live controls: sliders for numbers,
   * selects and checkboxes. The geometry is compiled into the shader, so a change is written a moment
   * after the hand stops (one recompile, not one per pixel of drag).
   */
  private geometryControls(l: Layer): HTMLElement[] {
    const isScene = l.shape.type === 'escena';
    const holder = isScene ? (parseEscena(l.shape.program) ?? DEFAULT_ESCENA) : null;
    const root: ProgNode | null = isScene ? holder!.forma : parseProgram(l.shape.program) ?? DEFAULT_PROGRAM;
    if (!root) return [];
    let timer = 0;
    const write = () => {
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        l.shape.program = JSON.stringify(isScene ? { ...holder!, forma: root } : root);
        this.changed();
        this.renderLayers();
      }, 220);
    };
    const out: HTMLElement[] = [];
    const nodes: { n: ProgNode; depth: number }[] = [];
    const walk = (n: ProgNode, depth: number) => { nodes.push({ n, depth }); (n.k ?? []).forEach(c => walk(c, depth + 1)); };
    walk(root, 0);
    if (isScene && holder!.camino && !nodes.some(x => x.n === holder!.camino)) walk(holder!.camino, 0);
    for (const { n, depth } of nodes) {
      const op = getOp(n.op);
      if (!op) continue;
      const editable = op.params.filter(d => d.type === 'number' || d.type === 'select' || d.type === 'bool');
      out.push(h('div', { class: 'sx-subhead sx-geo-node', style: `padding-left:${depth * 10}px`, title: op.hint ?? '' }, `${'› '.repeat(Math.min(depth, 1))}${op.label}`));
      n.p = n.p ?? {};
      for (const d of editable) {
        const bag = n.p;
        if (d.type === 'number') {
          const lo = d.min ?? -10, hi = d.max ?? 10;
          out.push(this.slider({ label: d.label, min: lo, max: hi, step: d.step ?? 0.01, default: d.default as number },
            () => (typeof bag[d.key] === 'number' ? (bag[d.key] as number) : (d.default as number)),
            v => { bag[d.key] = d.step === 1 ? Math.round(v) : +v.toFixed(5); write(); }));
        } else if (d.type === 'select') {
          out.push(this.select<string>(d.label, (d.options ?? []).map(o => [o, o] as [string, string]), () => String(bag[d.key] ?? d.default), v => { this.record(); bag[d.key] = v; write(); }));
        } else {
          const cb = h('input', { type: 'checkbox' }) as HTMLInputElement;
          cb.checked = bag[d.key] === undefined ? !!d.default : !!bag[d.key];
          cb.addEventListener('change', () => { this.record(); bag[d.key] = cb.checked; write(); });
          out.push(h('label', { class: 'sx-check' }, cb, d.label));
        }
      }
    }
    out.push(h('p', { class: 'sx-hintline' }, 'Los números de la geometría se compilan en el shader: cambian al soltar el control. Para cambiar la estructura (añadir, quitar o cambiar operadores) usa «Abrir en el laboratorio» o «Editar programa».'));
    return out;
  }

  /** takes the program, modules, numbers and palette of the scene layer of `src` */
  private adoptEscena(l: Layer, src: Scene) {
    const from = src.layers.find(x => x.shape.type === 'escena');
    if (!from) return;
    l.shape = structuredClone(from.shape);
    l.shade.palette = [...from.shade.palette] as Layer['shade']['palette'];
  }
  /** the programmable scene: what it is made of, templates, a new one, a relative, the text, the lab */
  private escenaControls(l: Layer): HTMLElement[] {
    const prog = parseEscena(l.shape.program) ?? DEFAULT_ESCENA;
    const apply = (f: () => void) => { this.record(); f(); this.renderInspector(); this.changed(); };
    const seedR = () => rng(newSeed());
    const tplSel = h('select', { class: 'sx-select', 'aria-label': 'Cargar una plantilla de escena', onchange: (e: Event) => {
      const k = (e.target as HTMLSelectElement).value; if (!k || !ESCENA_PRESETS[k]) return;
      apply(() => this.adoptEscena(l, ESCENA_PRESETS[k]()));
      this.toast('Plantilla cargada en la capa (la versión completa, con su acabado, está en la galería)');
    } }, h('option', { value: '' }, 'Plantilla…'), ...Object.entries(ESCENA_PRESETS).map(([k, f]) => h('option', { value: k }, f().name))) as HTMLSelectElement;
    const text = h('textarea', { class: 'sx-input sx-program-text', rows: 8, spellcheck: false, 'aria-label': 'Programa de la escena (JSON)' }) as HTMLTextAreaElement;
    text.value = JSON.stringify(prog, null, 1);
    const editor = h('div', { class: 'sx-program-edit', hidden: true }, text, h('div', { class: 'sx-row-end' },
      h('button', { class: 'sx-chip', onclick: () => {
        const p = parseEscena(text.value);
        if (!p) { this.toast('El programa debe ser JSON con una «forma»: { "forma": { "op": … } }'); return; }
        try { buildField(p.forma); } catch (err) { this.toast((err as Error).message); return; }
        apply(() => { l.shape.program = JSON.stringify(p); });
      } }, 'Aplicar programa')));
    return [
      h('p', { class: 'sx-hintline sx-program' }, `Programa: ${describeEscena(prog)}`),
      h('div', { class: 'sx-row-end' }, tplSel,
        h('button', { class: 'sx-chip', title: 'Arma una escena nueva: otra familia, otro programa, otros módulos', onclick: () => apply(() => this.adoptEscena(l, escenaScene(newSeed()))) }, icon('dice'), 'Escena nueva'),
        h('button', { class: 'sx-chip', title: 'Un pariente cercano: mismos módulos y operadores, otros valores', onclick: () => apply(() => {
          const r = seedR();
          l.shape.program = JSON.stringify({ ...prog, forma: nudgeProgram(prog.forma, r, 0.15), ...(prog.camino ? { camino: nudgeProgram(prog.camino, r, 0.15) } : {}) });
          for (const d of SHAPES.escena.params) {
            if (d.options || d.int || !r.chance(0.35)) continue;
            const v = l.shape.params[d.key] ?? d.default;
            l.shape.params[d.key] = Math.min(d.max, Math.max(d.min, v + (d.max - d.min) * 0.06 * (r() * 2 - 1)));
          }
        }) }, 'Variar')),
      h('div', { class: 'sx-row-end' },
        h('button', { class: 'sx-chip', title: 'Ver y editar el programa como texto (JSON de operadores del motor)', onclick: () => { editor.hidden = !editor.hidden; } }, 'Editar programa'),
        h('button', { class: 'sx-chip', title: 'Abre la geometría como grafo de nodos: edítala allí y pulsa «Usar en…» en un nodo para traerla de vuelta', onclick: () => this.openGeometry(`escena:${l.id}`) }, icon('cube'), 'Abrir en el laboratorio')),
      editor,
    ];
  }

  /* generation & exploration --------------------------------------------------------------- */
  /** fingerprints of the last scenes the wand produced: the next one is drawn away from them */
  private recentPrints: string[][] = [];
  private recentSigs: number[][] = [];
  private generateNew(arch?: Archetype) {
    let best: Scene | null = null, bestD = -1;
    for (let k = 0; k < 6; k++) {
      const s = generate(newSeed(), arch);
      const d = noveltyOf(s, this.recentPrints, this.recentSigs);
      if (d > bestD) { best = s; bestD = d; }
      if (d >= 0.55) break;
    }
    const s = best!;
    this.recentPrints = [...this.recentPrints, sceneFingerprint(s)].slice(-24);
    if (s.meta?.sig) this.recentSigs = [...this.recentSigs, sigBits(s.meta.sig)].slice(-24);
    this.setScene(s);
    this.toast(`${ARCHETYPES.find(a => a.id === s.meta?.archetype)?.label ?? 'Escena'} · semilla ${s.meta?.seed}`);
  }

  /** small still of any scene, from a second (hidden) renderer */
  private renderThumb(scene: Scene, t = 3.2): string {
    if (!this.thumbCanvas) {
      this.thumbCanvas = document.createElement('canvas');
      try { this.thumbR = new ShadexRenderer(this.thumbCanvas); } catch { this.thumbR = null; }
    }
    const r = this.thumbR;
    if (!r) return '';
    this.thumbCanvas.height = 200;
    this.thumbCanvas.width = Math.round(Math.min(360, Math.max(120, 200 * scene.aspect)));
    r.sync(scene);
    if (r.lastError) return '';
    r.draw(scene, t);
    return this.thumbCanvas.toDataURL('image/jpeg', 0.8);
  }

  /** 0..1: how worth showing the last thumbnail is (contrast, not blown out, not grainy) */
  private thumbScore(): number {
    if (!this.thumbCanvas) return 1;
    const w = 48, hh = 30;
    const c = document.createElement('canvas'); c.width = w; c.height = hh;
    const g = c.getContext('2d', { willReadFrequently: true });
    if (!g) return 1;
    g.drawImage(this.thumbCanvas, 0, 0, w, hh);
    const d = g.getImageData(0, 0, w, hh).data;
    const L = new Float32Array(w * hh);
    let sum = 0;
    for (let i = 0; i < w * hh; i++) { L[i] = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255; sum += L[i]; }
    const mean = sum / (w * hh);
    let v = 0, hf = 0;
    for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x; v += (L[i] - mean) ** 2;
      if (x + 1 < w) hf += Math.abs(L[i] - L[i + 1]);
    }
    const std = Math.sqrt(v / (w * hh)); hf /= (w - 1) * hh;
    const contrast = Math.min(1, std / 0.09);
    const exposure = mean < 0.04 || mean > 0.93 ? 0 : 1;
    const clean = hf > 0.16 ? Math.max(0, 1 - (hf - 0.16) * 8) : 1;   // pixel-to-pixel jitter = grain
    return contrast * exposure * clean;
  }

  /** the scene as the preview draws it: the authored one, or a cheaper copy for the chosen quality tier */
  private view(): Scene {
    if (this.previewTier === 'alta') return this.scene;
    const sig = JSON.stringify(this.scene);
    if (!this.viewCache || this.viewCache.sig !== sig || this.viewCache.tier !== this.previewTier) {
      this.viewCache = { sig, tier: this.previewTier, scene: applyQuality(this.scene, this.previewTier) };
    }
    return this.viewCache.scene;
  }

  /** still of the scene as it is on screen right now */
  private captureThumb(): string {
    if (!this.renderer) return '';
    this.renderer.draw(this.scene, this.time);
    const w = 320, hh = Math.round(320 / this.scene.aspect);
    const c = document.createElement('canvas');
    c.width = w; c.height = hh;
    c.getContext('2d')!.drawImage(this.canvas, 0, 0, w, hh);
    return c.toDataURL('image/jpeg', 0.8);
  }

  private openExplore() {
    const st = this.explore;
    setTaste(st.useTaste ? this.taste : null);
    const grid = h('div', { class: 'sx-xgrid' });
    let close: () => void = () => {};
    let run = 0;
    const gate = async (id: number) => { await new Promise(r => setTimeout(r, 16)); return id === run && grid.isConnected; };   // keep the page responsive between compiles
    const fill = async (makers: (() => Scene)[]) => {
      const id = ++run;
      setTaste(st.useTaste ? this.taste : null);
      st.scenes = []; st.thumbs = [];
      const slots = makers.map(() => h('div', { class: 'sx-xcard is-loading' }, h('div', { class: 'sx-xthumb' })));
      grid.replaceChildren(...slots);
      for (let i = 0; i < makers.length; i++) {
        // novelty search: two candidates per slot, keep the one furthest from everything already shown
        const tries = st.novel ? 2 : 1;
        let best: { sc: Scene; th: string; fp: number[] | null; score: number } | null = null;
        for (let k = 0; k < tries; k++) {
          if (!(await gate(id))) return;
          let sc = makers[i](), th = this.renderThumb(sc);
          // curation: hybrids can come out flat, blown out or grainy; try again (up to 3 times) before showing one
          for (let n = 0; n < 3 && th && this.thumbScore() < 0.5; n++) { if (!(await gate(id))) return; sc = makers[i](); th = this.renderThumb(sc); }
          const fp = th && this.thumbCanvas ? fingerprint(this.thumbCanvas) : null;
          const score: number = fp ? novelty(fp, [...this.seen, ...(best?.fp ? [best.fp] : [])]) : 0;
          if (!best || score > best.score) best = { sc, th, fp, score };
        }
        if (!best) return;
        if (best.fp) this.seen.push(best.fp);
        st.scenes[i] = best.sc; st.thumbs[i] = best.th;
        slots[i].replaceWith(card(best.sc, best.th));
      }
      if (this.seen.length > 400) this.seen = this.seen.slice(-400);
      this.saveTaste();
    };
    // choosing one quietly says the rest of the batch mattered less
    const chose = (sc: Scene, signal: number) => { this.like(sc, signal); for (const o of st.scenes) if (o && o !== sc) learn(this.taste, o, -0.25); this.saveTaste(); tasteLine(); };
    const card = (sc: Scene, th: string) => {
      const img = th ? h('img', { src: th, alt: '' }) : h('div', { class: 'sx-xthumb sx-xthumb--err' }, 'No compiló');
      const isParent = () => st.parents.includes(sc);
      const el = h('div', { class: 'sx-xcard' + (isParent() ? ' is-parent' : '') },
        h('button', { class: 'sx-xthumb-btn', title: 'Usar esta escena', onclick: () => { chose(sc, 2); this.setScene(sc); close(); this.toast('Escena cargada: ajústala o guárdala'); } }, img),
        h('div', { class: 'sx-xmeta' }, h('span', { class: 'sx-xname' }, sc.name)),
        h('div', { class: 'sx-xactions' },
          h('button', { class: 'sx-chip', onclick: () => { chose(sc, 2); this.setScene(sc); close(); } }, 'Usar'),
          h('button', { class: 'sx-chip', title: 'Seis variaciones de esta', onclick: () => { chose(sc, 1); void fill(Array.from({ length: 6 }, () => () => mutate(sc, newSeed(), st.strength))); } }, icon('spark'), 'Variar esta'),
          h('button', { class: 'sx-chip', title: 'Cruzarla con la escena del editor: sus capas entran y se influyen', onclick: () => { chose(sc, 1); void fill(Array.from({ length: 6 }, () => () => cross(this.scene, sc, newSeed()))); } }, icon('wand'), 'Cruzar'),
          h('button', { class: 'sx-chip sx-parentbtn', 'aria-pressed': String(isParent()), title: 'Elegirla como madre o padre: con dos, “Criar 6 hijos” las mezcla', onclick: () => {
            if (isParent()) st.parents = st.parents.filter(p => p !== sc);
            else { st.parents = [...st.parents, sc].slice(-2); this.like(sc, 1.5); tasteLine(); }
            for (const c of grid.querySelectorAll('.sx-xcard')) c.classList.remove('is-parent');
            grid.querySelectorAll<HTMLElement>('.sx-parentbtn').forEach(b => b.setAttribute('aria-pressed', 'false'));
            st.scenes.forEach((x, i) => { if (st.parents.includes(x)) { const c = grid.children[i] as HTMLElement | undefined; c?.classList.add('is-parent'); c?.querySelector('.sx-parentbtn')?.setAttribute('aria-pressed', 'true'); } });
            parentsLine();
          } }, icon('heart'), 'Padre'),
          h('button', { class: 'sx-chip', title: 'Guardar en la biblioteca', onclick: (e: Event) => { this.like(sc, 3); tasteLine(); void this.saveScene(sc, th); (e.currentTarget as HTMLElement).classList.add('is-on'); } }, icon('heart'))));
      return el;
    };
    const arch = h('select', { class: 'sx-select' }, h('option', { value: 'any' }, 'Cualquier estilo'), ...ARCHETYPES.map(a => h('option', { value: a.id }, a.label))) as HTMLSelectElement;
    arch.value = st.arch;
    arch.addEventListener('change', () => { st.arch = arch.value as Archetype | 'any'; });
    const strength = h('select', { class: 'sx-select', title: 'Cuánto se alejan las variaciones' }, h('option', { value: '0.15' }, 'Variación sutil'), h('option', { value: '0.3' }, 'Variación media'), h('option', { value: '0.5' }, 'Variación fuerte')) as HTMLSelectElement;
    strength.value = String(st.strength);
    strength.addEventListener('change', () => { st.strength = parseFloat(strength.value); });
    const gen = () => fill(Array.from({ length: 6 }, () => () => generate(newSeed(), st.arch === 'any' ? undefined : st.arch)));
    // evolution
    const breedBtn = h('button', { class: 'sx-btn sx-btn--primary', disabled: true, title: 'Seis hijos de las dos escenas elegidas como padres', onclick: () => {
      const [a, b] = st.parents; if (!a || !b) return;
      st.generation++;
      const g = st.generation;
      st.parents = [];
      parentsLine();
      void fill(Array.from({ length: 6 }, () => () => breed(a, b, newSeed(), g)));
    } }, icon('spark'), h('span', {}, 'Criar 6 hijos')) as HTMLButtonElement;
    const parentsInfo = h('span', { class: 'sx-dim sx-xparents' });
    const parentsLine = () => {
      breedBtn.disabled = st.parents.length < 2;
      parentsInfo.textContent = (st.parents.length === 0 ? 'Elige dos padres para criar' : st.parents.length === 1 ? 'Un padre elegido: falta otro' : 'Dos padres listos')
        + (st.generation ? ` · generación ${st.generation}` : '');
    };
    // taste + novelty
    const tasteToggle = h('label', { class: 'sx-check', title: 'Las propuestas tienden hacia lo que eliges (sin dejar de sorprender)' },
      h('input', { type: 'checkbox', checked: st.useTaste, onchange: (e: Event) => { st.useTaste = (e.target as HTMLInputElement).checked; setTaste(st.useTaste ? this.taste : null); } }), 'Según mi gusto');
    const novelToggle = h('label', { class: 'sx-check', title: 'Prueba dos candidatas por hueco y enseña la que menos se parece a lo ya visto' },
      h('input', { type: 'checkbox', checked: st.novel, onchange: (e: Event) => { st.novel = (e.target as HTMLInputElement).checked; } }), 'Buscar lo nuevo');
    const tasteInfo = h('span', { class: 'sx-dim sx-xtaste' });
    const tasteLine = () => {
      const top = topTraits(this.taste, 4);
      tasteInfo.textContent = top.length ? `Tu gusto: ${top.map(traitLabel).join(', ')}` : 'Aún no sé tu gusto: usa, guarda o cría las que te gusten';
    };
    const forget = h('button', { class: 'sx-btn', title: 'Borra lo aprendido de tus elecciones y lo ya visto', onclick: () => { this.taste = emptyTaste(); this.seen = []; this.saveTaste(); setTaste(st.useTaste ? this.taste : null); tasteLine(); this.toast('Gusto olvidado'); } }, h('span', {}, 'Olvidar'));
    const bar = h('div', { class: 'sx-xbar' }, arch,
      h('button', { class: 'sx-btn sx-btn--primary', onclick: gen }, icon('wand'), h('span', {}, 'Generar 6')),
      h('span', { class: 'sx-grow' }), strength,
      h('button', { class: 'sx-btn', onclick: () => fill(Array.from({ length: 6 }, () => () => mutate(this.scene, newSeed(), st.strength))) }, icon('spark'), h('span', {}, 'Variar la escena actual')),
      h('button', { class: 'sx-btn', title: 'Cruza la escena actual con seis escenas al azar de cualquier estilo', onclick: () => fill(Array.from({ length: 6 }, () => () => cross(this.scene, generate(newSeed()), newSeed()))) }, icon('wand'), h('span', {}, 'Cruzar la actual')));
    const bar2 = h('div', { class: 'sx-xbar sx-xbar--evo' }, breedBtn, parentsInfo, h('span', { class: 'sx-grow' }), tasteToggle, novelToggle, forget);
    parentsLine(); tasteLine();
    close = this.modal('Explorar', [
      h('p', { class: 'sx-hintline' }, 'Cada propuesta parte de un estilo y de reglas de color, composición y ritmo. “Crisol” mezcla capas de familias distintas que se influyen entre sí. Marca dos como “Padre” y cría hijos: cada generación hereda capas, cableado y color de ambos. Lo que usas, guardas y crías enseña tu gusto.'),
      bar, bar2, tasteInfo, grid], [h('span', { class: 'sx-dim' }, 'La semilla en el nombre reproduce la escena exacta.')], true);
    if (st.scenes.length) grid.replaceChildren(...st.scenes.map((sc, i) => card(sc, st.thumbs[i])));
    else void gen();
  }

  /* library ---------------------------------------------------------------------------------- */
  private getStore(): Promise<LibraryStore> {
    if (this.store) return Promise.resolve(this.store);
    this.storeP ??= (this.opts.store ? Promise.resolve(this.opts.store) : detectStore()).then(s => (this.store = s));
    return this.storeP;
  }

  private async saveScene(scene: Scene, thumb: string, existing?: LibraryItem): Promise<LibraryItem | null> {
    const store = await this.getStore();
    const now = Date.now();
    const item: LibraryItem = existing
      ? { ...existing, name: scene.name, scene: clone(scene), thumb: thumb || existing.thumb, updated: now }
      : { id: newId(), name: scene.name, scene: clone(scene), thumb, created: now, updated: now, favorite: false, tags: scene.meta?.archetype ? [scene.meta.archetype] : [] };
    try {
      await store.put(item);
    } catch (e) {
      const code = (e as { code?: string }).code;
      this.toast(code === 'quota_exceeded' ? 'La biblioteca está llena: borra algunas escenas' : 'No se pudo guardar. Inténtalo de nuevo.');
      return null;
    }
    this.libCache.set(item.id, item);
    this.toast(store.kind === 'memory' ? 'Guardado solo en esta sesión' : 'Guardado en tu biblioteca');
    return item;
  }

  private async saveToLibrary() {
    const existing = this.libId ? this.libCache.get(this.libId) : undefined;
    const item = await this.saveScene(this.scene, this.captureThumb(), existing);
    if (item) this.libId = item.id;
  }

  private async openLibrary() {
    const status = h('p', { class: 'sx-hintline' }, 'Cargando tu biblioteca…');
    const grid = h('div', { class: 'sx-xgrid sx-xgrid--lib' });
    const search = h('input', { class: 'sx-search', type: 'search', placeholder: 'Buscar por nombre o estilo…', 'aria-label': 'Buscar' }) as HTMLInputElement;
    const favBtn = h('button', { class: 'sx-chip', 'aria-pressed': 'false' }, icon('heart'), 'Favoritas') as HTMLButtonElement;
    let items: LibraryItem[] = [];
    let onlyFav = false;
    let close: () => void = () => {};
    const fmt = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    const render = () => {
      const q = search.value.trim().toLowerCase();
      const shown = items
        .filter(i => !onlyFav || i.favorite)
        .filter(i => !q || i.name.toLowerCase().includes(q) || i.tags.some(t => t.includes(q)))
        .sort((a, b) => Number(b.favorite) - Number(a.favorite) || b.updated - a.updated);
      grid.replaceChildren(...shown.map(card));
      if (!items.length) grid.replaceChildren(h('p', { class: 'sx-empty' }, 'Tu biblioteca está vacía. Guarda la escena actual o usa ♥ en Explorar.'));
      else if (!shown.length) grid.replaceChildren(h('p', { class: 'sx-empty' }, 'Nada coincide con la búsqueda.'));
    };
    const persist = async (it: LibraryItem) => {
      try { await (await this.getStore()).put(it); this.libCache.set(it.id, it); } catch { this.toast('No se pudo guardar el cambio'); }
    };
    const card = (it: LibraryItem) => {
      const name = h('span', { class: 'sx-xname', title: 'Doble clic para renombrar' }, it.name);
      name.addEventListener('dblclick', () => {
        const inp = h('input', { class: 'sx-title-input', value: it.name }) as HTMLInputElement;
        name.replaceWith(inp); inp.focus(); inp.select();
        const done = () => { const v = inp.value.trim(); if (v && v !== it.name) { it.name = v; it.scene.name = v; it.updated = Date.now(); void persist(it); } render(); };
        inp.addEventListener('blur', done);
        inp.addEventListener('keydown', e => { if (e.key === 'Enter') inp.blur(); if (e.key === 'Escape') { inp.value = it.name; inp.blur(); } });
      });
      const fav = h('button', { class: `sx-chip${it.favorite ? ' is-on' : ''}`, title: it.favorite ? 'Quitar de favoritas' : 'Marcar como favorita', onclick: () => { it.favorite = !it.favorite; void persist(it); render(); } }, icon('heart'));
      let armed = false;
      const del = h('button', { class: 'sx-chip', title: 'Eliminar', onclick: async () => {
        if (!armed) { armed = true; del.textContent = '¿Eliminar?'; del.classList.add('is-danger'); setTimeout(() => { armed = false; del.replaceChildren(icon('trash')); del.classList.remove('is-danger'); }, 2500); return; }
        try { await (await this.getStore()).remove(it.id); } catch { this.toast('No se pudo eliminar'); return; }
        items = items.filter(x => x.id !== it.id); this.libCache.delete(it.id); if (this.libId === it.id) this.libId = null; render();
      } }, icon('trash')) as HTMLButtonElement;
      const open = () => { this.setScene(it.scene, true, it.id); close(); this.toast(`Abierta: ${it.name}`); };
      return h('div', { class: `sx-xcard${this.libId === it.id ? ' is-current' : ''}` },
        h('button', { class: 'sx-xthumb-btn', title: 'Abrir', onclick: open }, it.thumb ? h('img', { src: it.thumb, alt: '' }) : h('div', { class: 'sx-xthumb' })),
        h('div', { class: 'sx-xmeta' }, name, h('small', { class: 'sx-dim' }, fmt.format(it.updated))),
        h('div', { class: 'sx-xactions' }, h('button', { class: 'sx-chip', onclick: open }, 'Abrir'), fav, del));
    };
    search.addEventListener('input', render);
    favBtn.addEventListener('click', () => { onlyFav = !onlyFav; favBtn.setAttribute('aria-pressed', String(onlyFav)); favBtn.classList.toggle('is-on', onlyFav); render(); });
    const exportBtn = h('button', { class: 'sx-btn', onclick: async () => {
      const r = await saveFile('shadex-biblioteca.json', JSON.stringify({ shadexLibrary: 1, items }, null, 1));
      if (r === 'unavailable') this.toast('No se puede descargar aquí');
    } }, 'Exportar biblioteca');
    const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true }) as HTMLInputElement;
    file.addEventListener('change', async () => {
      const f = file.files?.[0];
      if (!f) return;
      try {
        const data = JSON.parse(await f.text());
        const list: unknown[] = Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : [];
        const store = await this.getStore();
        let n = 0;
        for (const raw of list) {
          const r = raw as Partial<LibraryItem>;
          const sc = validateScene(r?.scene);
          if (!sc) continue;
          const it: LibraryItem = { id: typeof r.id === 'string' ? r.id : newId(), name: String(r.name ?? sc.name), scene: sc, thumb: typeof r.thumb === 'string' && r.thumb.startsWith('data:image/') ? r.thumb : this.renderThumb(sc), created: Number(r.created) || Date.now(), updated: Date.now(), favorite: !!r.favorite, tags: Array.isArray(r.tags) ? r.tags.map(String) : [] };
          await store.put(it); n++;
          items = [...items.filter(x => x.id !== it.id), it];
        }
        render();
        this.toast(n ? `${n} escena${n === 1 ? '' : 's'} importada${n === 1 ? '' : 's'}` : 'El archivo no contiene escenas Shadex');
      } catch { this.toast('No se pudo leer el archivo'); }
      file.value = '';
    });
    const saveBtn = h('button', { class: 'sx-btn sx-btn--primary', onclick: async () => { await this.saveToLibrary(); const it = this.libId ? this.libCache.get(this.libId) : undefined; if (it) { items = [...items.filter(x => x.id !== it.id), it]; render(); } } }, icon('save'), h('span', {}, 'Guardar escena actual'));
    close = this.modal('Biblioteca', [status, h('div', { class: 'sx-xbar' }, search, favBtn, h('span', { class: 'sx-grow' }), saveBtn), grid],
      [exportBtn, h('button', { class: 'sx-btn', onclick: () => file.click() }, 'Importar biblioteca'), file, h('span', { class: 'sx-grow' })], true);
    const timer = setTimeout(() => { status.textContent = 'La biblioteca tarda en responder… sigue intentándolo.'; }, 10000);
    try {
      const store = await this.getStore();
      items = await store.list();
      for (const it of items) this.libCache.set(it.id, it);
      clearTimeout(timer);
      status.textContent = `${store.label} · ${items.length} escena${items.length === 1 ? '' : 's'}`;
      status.classList.toggle('is-warn', store.kind === 'memory');
    } catch {
      clearTimeout(timer);
      status.textContent = 'No se pudo abrir la biblioteca. Puedes seguir trabajando y guardar más tarde.';
    }
    render();
  }

  /** snippet for the multi-piece page runtime (one WebGL context for every piece on the page) */
  private pageSnippet() {
    const key = this.scene.name.toLowerCase().normalize('NFD').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '') || 'pieza';
    return `<!-- 1 · el runtime, una vez por página (≈20 KB gzip) -->
<script src="/shadex-page.js"></script>

<!-- 2 · cada pieza es un elemento con data-shadex; su fondo actual queda como respaldo -->
<div data-shadex="${key}" style="aspect-ratio:${+this.scene.aspect.toFixed(3)};border-radius:${Math.round(this.scene.radius)}px"></div>

<!-- 3 · registra las escenas por nombre y arranca -->
<script>
  const scenes = {
    "${key}": ${JSON.stringify(this.scene)}
  };
  new Shadex.ShadexPage().scan(scenes);
</script>

<!-- En un proyecto JS/TS:
  import { ShadexPage } from './shadex/page/page';
  import ${key.replace(/-(\w)/g, (_, c) => c.toUpperCase())} from './scenes/${key}.json';
  new ShadexPage().scan({ '${key}': ${key.replace(/-(\w)/g, (_, c) => c.toUpperCase())} });
-->`;
  }

  private openImport() {
    const area = h('textarea', { class: 'sx-code', spellcheck: false, placeholder: 'Pega aquí un JSON de Shadex o un enlace compartido…' }) as HTMLTextAreaElement;
    const file = h('input', { type: 'file', accept: '.json,application/json', class: 'sx-file' }) as HTMLInputElement;
    file.addEventListener('change', async () => { const f = file.files?.[0]; if (f) area.value = await f.text(); });
    const close = this.modal('Importar', [h('p', { class: 'sx-hintline' }, 'Acepta un JSON exportado desde Shadex, un archivo .json o un enlace con #s=…'), area, file], [
      h('span', { class: 'sx-grow' }),
      h('button', {
        class: 'sx-btn sx-btn--primary', onclick: () => {
          const txt = area.value.trim();
          const m = /[#&]s=([A-Za-z0-9_-]+)/.exec(txt);
          let s: Scene | null = null;
          if (m) s = decodeScene(m[1]);
          else { try { s = validateScene(JSON.parse(txt)); } catch { s = null; } }
          if (!s) { this.toast('No reconozco ese contenido como una pieza Shadex'); return; }
          this.setScene(s);
          close();
          this.toast('Pieza importada');
        },
      }, 'Importar'),
    ]);
    setTimeout(() => area.focus(), 30);
  }

  private async copy(area: HTMLTextAreaElement) {
    try {
      await navigator.clipboard.writeText(area.value);
      this.toast('Copiado');
    } catch {
      area.focus();
      area.select();
      const ok = document.execCommand?.('copy');
      this.toast(ok ? 'Copiado' : 'Selecciónalo y copia con Ctrl+C');
    }
  }

  private toast(msg: string) {
    this.toastEl.textContent = msg;
    this.toastEl.classList.add('is-on');
    clearTimeout((this.toastEl as unknown as { _t: number })._t);
    (this.toastEl as unknown as { _t: number })._t = window.setTimeout(() => this.toastEl.classList.remove('is-on'), 1800);
  }
}
