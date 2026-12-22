/**
 * Shadex page runtime — many pieces, ONE WebGL context.
 *
 * Each piece is drawn by a single hidden WebGL2 canvas and copied into a light 2D <canvas>
 * placed inside its element. Compared with one WebGL canvas per card this avoids the browser's
 * context limit and duplicated compilation/memory; compared with one fixed canvas behind the page
 * it keeps rounded corners, scrolling containers and stacking order working with no setup.
 *
 * - shaders are compiled with values baked in (export mode): only iTime/iResolution are uniforms
 * - compilation runs in the background when the GPU allows it (KHR_parallel_shader_compile)
 * - the element keeps its current background (e.g. the old image) until the shader is ready
 * - pieces off screen are not drawn; the tab in background draws nothing
 * - quality adapts: internal resolution drops when frames run late and recovers slowly
 * - prefers-reduced-motion: one still frame
 */
import type { Scene } from '../core/ir';
import { compile } from '../core/compiler';
import { applyQuality, guessTier, TIER_SCALE, TIERS, type Tier } from '../core/quality';
import { wrapFragment } from '../core/runtime';
import { PostFX, postOn } from '../core/post';

export interface PageOptions {
  /** internal resolution vs. CSS pixels × devicePixelRatio. 'auto' adapts between minScale and maxScale */
  quality?: 'auto' | number;
  minScale?: number;
  maxScale?: number;
  /** cap for devicePixelRatio (phones are 3×; soft pieces don't need it) */
  maxDpr?: number;
  targetFps?: number;
  /** small on-screen panel with GPU, fps, scale and per-piece compile times */
  debug?: boolean;
  /** quality tier: 'auto' guesses it from the GPU and drops a tier when even the lowest resolution is too slow */
  tier?: 'auto' | Tier;
  /** fade-in duration once a piece is ready, ms */
  fadeMs?: number;
}

export interface PieceOptions {
  name?: string;
  /** multiplies the global quality for this piece (e.g. 0.8 for a very soft background) */
  scale?: number;
}

type ProgState = 'compiling' | 'ready' | 'error';
interface Prog {
  key: string;
  program: WebGLProgram | null;
  state: ProgState;
  started: number;
  ms: number;
  error?: string;
  uTime: WebGLUniformLocation | null;
  uRes: WebGLUniformLocation | null;
  source: string;
}
interface Piece {
  el: HTMLElement;
  name: string;
  scene: Scene;
  prog: Prog;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  visible: boolean;
  scale: number;
  cssW: number;
  cssH: number;
  shown: boolean;
  /** a cheaper version compiling in the background after a tier change; swapped in once ready */
  next?: Prog;
}

const VERT = `#version 300 es
in vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;

const STYLE_ID = 'shadex-page-style';
const CSS = `
.shadex-piece{isolation:isolate}
.shadex-piece>canvas.shadex-canvas{position:absolute;inset:0;width:100%;height:100%;display:block;border-radius:inherit;
  pointer-events:none;z-index:-1;opacity:0;transition:opacity var(--shadex-fade,600ms) ease}
.shadex-piece.shadex-live>canvas.shadex-canvas{opacity:1}
.shadex-hud{position:fixed;left:10px;bottom:10px;z-index:2147483000;max-width:min(360px,calc(100vw - 20px));
  padding:10px 12px;border-radius:12px;background:rgba(10,11,18,.86);color:#e9ecf6;backdrop-filter:blur(10px);
  font:11.5px/1.45 ui-monospace,Menlo,monospace;box-shadow:0 10px 30px rgba(0,0,0,.35);pointer-events:auto}
.shadex-hud b{color:#fff}.shadex-hud .w{color:#ffb36b}.shadex-hud .e{color:#ff7a8a}.shadex-hud .ok{color:#7dffb0}
.shadex-hud button{all:unset;cursor:pointer;float:right;margin-left:8px;color:#9aa3c0}
`;

export class ShadexPage {
  readonly gl: WebGL2RenderingContext | null;
  private glCanvas: HTMLCanvasElement;
  private pieces: Piece[] = [];
  private progs = new Map<string, Prog>();
  private parallel: { COMPLETION_STATUS_KHR: number } | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private post: PostFX | null = null;
  private io: IntersectionObserver;
  private ro: ResizeObserver;
  private raf = 0;
  private t0 = performance.now();
  private still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private scale: number;
  private opts: Required<Omit<PageOptions, 'quality' | 'tier'>> & { quality: 'auto' | number; tier: 'auto' | Tier };
  private tier: Tier = 'alta';
  private slowWindows = 0;
  private tierChanges = 0;
  private frameTimes: number[] = [];
  private lastFrame = 0;
  private lastDrop = 0;
  private fps = 0;
  private fpsFrames = 0;
  private fpsT = 0;
  private hud: HTMLElement | null = null;
  private gpu = '';
  private lost = false;
  private stillDrawn = false;

  constructor(options: PageOptions = {}) {
    const coarse = matchMedia('(pointer: coarse)').matches;
    this.opts = {
      quality: options.quality ?? 'auto',
      minScale: options.minScale ?? 0.35,
      maxScale: options.maxScale ?? (coarse ? 0.6 : 0.85),
      maxDpr: options.maxDpr ?? 2,
      targetFps: options.targetFps ?? 60,
      debug: options.debug ?? false,
      fadeMs: options.fadeMs ?? 600,
      tier: options.tier ?? 'auto',
    };
    this.scale = typeof this.opts.quality === 'number' ? this.opts.quality : this.opts.maxScale;

    if (!document.getElementById(STYLE_ID)) {
      const st = document.createElement('style');
      st.id = STYLE_ID;
      st.textContent = CSS;
      document.head.append(st);
    }
    document.documentElement.style.setProperty('--shadex-fade', `${this.opts.fadeMs}ms`);

    this.glCanvas = document.createElement('canvas');
    this.gl = this.glCanvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
    if (this.gl) this.initGL();
    this.tier = this.opts.tier === 'auto' ? guessTier(this.gpu) : this.opts.tier;
    if (typeof this.opts.quality !== 'number') this.scale = this.maxScale();
    this.glCanvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; for (const p of this.pieces) p.el.classList.remove('shadex-live'); });
    this.glCanvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.initGL(); this.progs.clear(); for (const p of this.pieces) { p.prog = this.program(p.scene); p.shown = false; } });

    this.io = new IntersectionObserver(entries => {
      for (const e of entries) {
        const p = this.pieces.find(x => x.el === e.target);
        if (p) p.visible = e.isIntersecting;
      }
    }, { rootMargin: '120px' });
    this.ro = new ResizeObserver(entries => {
      for (const e of entries) {
        const p = this.pieces.find(x => x.el === e.target);
        if (p) { p.cssW = p.el.clientWidth; p.cssH = p.el.clientHeight; }
      }
      this.stillDrawn = false;
    });
    if (this.opts.debug) this.showHud(true);
    this.raf = requestAnimationFrame(this.frame);
  }

  private initGL() {
    const gl = this.gl!;
    this.parallel = gl.getExtension('KHR_parallel_shader_compile') as { COMPLETION_STATUS_KHR: number } | null;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    this.gpu = String(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  }

  /** Attach a scene to an element. The element keeps its own background until the shader is live. */
  add(el: HTMLElement, scene: Scene, opts: PieceOptions = {}) {
    this.remove(el);
    if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
    el.classList.add('shadex-piece');
    const canvas = document.createElement('canvas');
    canvas.className = 'shadex-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    el.prepend(canvas);
    const ctx = canvas.getContext('2d', { alpha: false })!;
    const piece: Piece = {
      el, name: opts.name ?? scene.name, scene, prog: this.program(scene), canvas, ctx,
      visible: false, scale: opts.scale ?? 1, cssW: el.clientWidth, cssH: el.clientHeight, shown: false,
    };
    this.pieces.push(piece);
    this.io.observe(el);
    this.ro.observe(el);
    this.stillDrawn = false;
    return piece;
  }

  /** Attach every element with data-shadex="name" to scenes[name]. */
  scan(scenes: Record<string, Scene>, root: ParentNode = document) {
    root.querySelectorAll<HTMLElement>('[data-shadex]').forEach(el => {
      const s = scenes[el.dataset.shadex ?? ''];
      if (s) this.add(el, s, { name: el.dataset.shadex, scale: el.dataset.shadexScale ? parseFloat(el.dataset.shadexScale) : undefined });
    });
  }

  remove(el: HTMLElement) {
    const i = this.pieces.findIndex(p => p.el === el);
    if (i < 0) return;
    const p = this.pieces[i];
    p.canvas.remove();
    el.classList.remove('shadex-piece', 'shadex-live');
    this.io.unobserve(el);
    this.ro.unobserve(el);
    this.pieces.splice(i, 1);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    for (const p of [...this.pieces]) this.remove(p.el);
    this.io.disconnect();
    this.ro.disconnect();
    this.hud?.remove();
    const gl = this.gl;
    if (gl) for (const pr of this.progs.values()) if (pr.program) gl.deleteProgram(pr.program);
    this.progs.clear();
  }

  /* compilation -------------------------------------------------------------------------- */
  private maxScale() { return +(this.opts.maxScale * TIER_SCALE[this.tier]).toFixed(2); }

  /** current tier (after any automatic drop) */
  get currentTier(): Tier { return this.tier; }

  /** Switch tier: every piece recompiles in the background and keeps drawing its current version meanwhile. */
  setTier(t: Tier) {
    if (t === this.tier) return;
    this.tier = t; this.tierChanges++;
    this.scale = Math.min(this.scale, this.maxScale());
    for (const p of this.pieces) { const n = this.program(p.scene); if (n !== p.prog) p.next = n; }
    this.stillDrawn = false;
  }

  private program(scene: Scene): Prog {
    const source = wrapFragment(compile(applyQuality(scene, this.tier), 'export').source);
    const cached = this.progs.get(source);
    if (cached) return cached;
    const prog: Prog = { key: source, program: null, state: 'compiling', started: performance.now(), ms: 0, uTime: null, uRes: null, source };
    this.progs.set(source, prog);
    const gl = this.gl;
    if (!gl) { prog.state = 'error'; prog.error = 'WebGL2 no disponible'; return prog; }
    const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const vs = sh(gl.VERTEX_SHADER, VERT), fs = sh(gl.FRAGMENT_SHADER, source);
    const p = gl.createProgram()!;
    gl.bindAttribLocation(p, 0, 'a');
    gl.attachShader(p, vs); gl.attachShader(p, fs);
    gl.linkProgram(p);
    prog.program = p;
    // without the extension this check blocks until done; with it we poll each frame
    if (!this.parallel) this.finish(prog, vs, fs);
    else (prog as Prog & { shaders?: WebGLShader[] }).shaders = [vs, fs];
    return prog;
  }

  private finish(prog: Prog, vs?: WebGLShader, fs?: WebGLShader) {
    const gl = this.gl!;
    const p = prog.program!;
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      prog.state = 'error';
      prog.error = (fs && gl.getShaderInfoLog(fs)) || gl.getProgramInfoLog(p) || 'Error de compilación';
      console.error('[shadex] ', prog.error);
    } else {
      prog.state = 'ready';
      prog.uTime = gl.getUniformLocation(p, 'iTime');
      prog.uRes = gl.getUniformLocation(p, 'iResolution');
    }
    prog.ms = Math.round(performance.now() - prog.started);
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
  }

  private poll() {
    if (!this.parallel || !this.gl) return;
    for (const prog of this.progs.values()) {
      if (prog.state !== 'compiling' || !prog.program) continue;
      if (this.gl.getProgramParameter(prog.program, this.parallel.COMPLETION_STATUS_KHR)) {
        const sh = (prog as Prog & { shaders?: WebGLShader[] }).shaders ?? [];
        this.finish(prog, sh[0], sh[1]);
      }
    }
  }

  /* frame -------------------------------------------------------------------------------- */
  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame);
    const gl = this.gl;
    if (!gl || this.lost || document.hidden) { this.lastFrame = 0; return; }
    this.poll();
    if (this.still && this.stillDrawn) return;

    const dt = this.lastFrame ? now - this.lastFrame : 0;
    this.lastFrame = now;
    this.adapt(dt, now);

    const dpr = Math.min(window.devicePixelRatio || 1, this.opts.maxDpr);
    const t = this.still ? 8 : (now - this.t0) / 1000;
    let drawn = 0;
    for (const p of this.pieces) {
      if (p.next && p.next.state !== 'compiling') { if (p.next.state === 'ready' || p.prog.state !== 'ready') p.prog = p.next; p.next = undefined; }
      if (!p.visible || p.prog.state !== 'ready' || p.cssW < 2 || p.cssH < 2) continue;
      const k = dpr * this.scale * p.scale;
      const w = Math.max(1, Math.round(p.cssW * k)), h = Math.max(1, Math.round(p.cssH * k));
      if (this.glCanvas.width < w || this.glCanvas.height < h) {
        this.glCanvas.width = Math.max(this.glCanvas.width, w);
        this.glCanvas.height = Math.max(this.glCanvas.height, h);
      }
      if (p.canvas.width !== w || p.canvas.height !== h) { p.canvas.width = w; p.canvas.height = h; }
      const drawScene = () => {
        gl.useProgram(p.prog.program);
        gl.uniform1f(p.prog.uTime, t);
        gl.uniform3f(p.prog.uRes, w, h, 1);
        gl.bindVertexArray(this.vao);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      };
      // depth of field and bloom go through a second pass
      if (postOn(p.scene.finish)) { this.post ??= new PostFX(gl, this.vao); this.post.run(w, h, p.scene.finish, t, drawScene); }
      else { gl.viewport(0, 0, w, h); drawScene(); }
      // GL's origin is bottom-left; the 2D copy reads from the top-left
      p.ctx.drawImage(this.glCanvas, 0, this.glCanvas.height - h, w, h, 0, 0, w, h);
      if (!p.shown) { p.shown = true; p.el.classList.add('shadex-live'); }
      drawn++;
    }
    if (this.still && drawn) this.stillDrawn = this.pieces.every(p => !p.visible || p.shown || p.prog.state === 'error');

    this.fpsFrames++;
    if (now - this.fpsT > 500) {
      this.fps = Math.round(this.fpsFrames * 1000 / (now - this.fpsT));
      this.fpsFrames = 0;
      this.fpsT = now;
      this.renderHud();
    }
  };

  /** Lower the internal resolution quickly when frames are late, raise it slowly when they are not. */
  private adapt(dt: number, now: number) {
    if (this.opts.quality !== 'auto' || !dt || dt > 250) return;
    const budget = 1000 / this.opts.targetFps;
    this.frameTimes.push(dt);
    if (this.frameTimes.length < 30) return;
    const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
    this.frameTimes = [];
    if (avg > budget * 1.3 && this.scale > this.opts.minScale) {
      this.scale = Math.max(this.opts.minScale, +(this.scale - 0.1).toFixed(2));
      this.lastDrop = now;
      this.slowWindows = 0;
    } else if (avg > budget * 1.3) {
      // already at the lowest resolution and still late: after ~3 windows, drop a tier (never more than twice)
      if (++this.slowWindows >= 3 && this.opts.tier === 'auto' && this.tierChanges < 2) {
        const i = TIERS.indexOf(this.tier);
        if (i < TIERS.length - 1) { this.setTier(TIERS[i + 1]); this.scale = Math.min(this.maxScale(), this.opts.minScale + 0.15); }
        this.slowWindows = 0;
      }
    } else if (avg < budget * 1.08 && this.scale < this.maxScale() && now - this.lastDrop > 6000) {
      this.scale = Math.min(this.maxScale(), +(this.scale + 0.05).toFixed(2));
      this.slowWindows = 0;
    } else this.slowWindows = 0;
  }

  /* diagnostics -------------------------------------------------------------------------- */
  stats() {
    return {
      gpu: this.gpu,
      fps: this.fps,
      scale: this.scale,
      tier: this.tier,
      dpr: Math.min(window.devicePixelRatio || 1, this.opts.maxDpr),
      parallelCompile: !!this.parallel,
      maxFragmentUniformVectors: this.gl ? this.gl.getParameter(this.gl.MAX_FRAGMENT_UNIFORM_VECTORS) as number : 0,
      pieces: this.pieces.map(p => ({ name: p.name, visible: p.visible, state: p.prog.state, compileMs: p.prog.ms, px: [p.canvas.width, p.canvas.height], error: p.prog.error })),
    };
  }

  showHud(on: boolean) {
    if (!on) { this.hud?.remove(); this.hud = null; return; }
    if (this.hud) return;
    this.hud = document.createElement('div');
    this.hud.className = 'shadex-hud';
    document.body.append(this.hud);
    this.renderHud();
  }

  private renderHud() {
    if (!this.hud) return;
    const s = this.stats();
    const esc = (x: string) => x.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
    const fpsCls = s.fps >= this.opts.targetFps * 0.9 ? 'ok' : s.fps >= 30 ? 'w' : 'e';
    this.hud.innerHTML = `<button type="button" aria-label="Ocultar diagnóstico">✕</button><b>Shadex</b> · <span class="${fpsCls}">${s.fps} fps</span> · calidad ${s.tier} · escala ${s.scale.toFixed(2)} · dpr ${s.dpr}<br>`
      + `GPU: ${esc(s.gpu || '—')}<br>compilación ${s.parallelCompile ? 'en segundo plano' : 'bloqueante'} · máx. uniforms ${s.maxFragmentUniformVectors}<br>`
      + s.pieces.map(p => `${p.visible ? '●' : '○'} ${esc(p.name)}: ${p.state === 'ready' ? `<span class="ok">${p.compileMs} ms</span> · ${p.px[0]}×${p.px[1]}` : p.state === 'error' ? '<span class="e">error</span>' : '<span class="w">compilando…</span>'}`).join('<br>');
    this.hud.querySelector('button')?.addEventListener('click', () => this.showHud(false));
  }
}
