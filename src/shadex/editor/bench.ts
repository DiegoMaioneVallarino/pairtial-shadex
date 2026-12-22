/**
 * Device bench. Runs every template the way the page runtime would (values baked into the shader, same
 * internal resolution), and measures compile time and frame rate. Heavy templates are re-measured at the
 * lower quality tiers. Results can be saved to the account (when running inside Claude), downloaded or copied.
 */
import { compile } from '../core/compiler';
import { wrapFragment } from '../core/runtime';
import { PRESETS, PRESET_LABELS } from '../core/presets';
import { applyQuality, guessTier, sceneCost, type Tier } from '../core/quality';
import { saveFile } from './library';
import type { Scene } from '../core/ir';

export interface BenchRun { preset: string; label: string; tier: Tier; compileMs: number; fps: number; p95: number; px: [number, number]; srcKB: number; cost: number; error?: string }
export interface BenchReport {
  kind: 'shadex-bench'; v: 1; at: string;
  device: { ua: string; gpu: string; dpr: number; coarse: boolean; memory: number | null; cores: number | null; screen: [number, number]; guessedTier: Tier; parallelCompile: boolean };
  runs: BenchRun[];
}

const VERT = `#version 300 es
in vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;
const frame = () => new Promise<number>(r => requestAnimationFrame(r));

export function runBench(host: HTMLElement = document.body) {
  const css = `
  .sxb{position:fixed;inset:0;z-index:2147483600;background:#07080d;color:#e9ecf6;font:13px/1.45 ui-sans-serif,system-ui,sans-serif;display:flex;flex-direction:column}
  .sxb header{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:12px 14px;border-bottom:1px solid #1d2030}
  .sxb header b{font-size:15px;margin-right:auto}
  .sxb button{all:unset;cursor:pointer;padding:7px 12px;border-radius:9px;background:#1b1e2c;color:#e9ecf6}
  .sxb button.p{background:linear-gradient(135deg,#ff7a59,#ff4f8b);color:#fff}
  .sxb button:disabled{opacity:.45;cursor:default}
  .sxb .stage{display:flex;justify-content:center;padding:10px;background:#000}
  .sxb canvas{width:min(100%,560px);aspect-ratio:1.6;border-radius:10px;background:#000}
  .sxb .st{padding:6px 14px;color:#9aa3c0;font-size:12px}
  .sxb .tbl{flex:1;overflow:auto;padding:0 14px 14px}
  .sxb table{width:100%;border-collapse:collapse;font:12px/1.4 ui-monospace,Menlo,monospace}
  .sxb td,.sxb th{padding:4px 6px;border-bottom:1px solid #161927;text-align:right;white-space:nowrap}
  .sxb td:first-child,.sxb th:first-child{text-align:left;white-space:normal}
  .sxb .ok{color:#7dffb0}.sxb .w{color:#ffb36b}.sxb .e{color:#ff7a8a}`;
  const root = document.createElement('div');
  root.className = 'sxb';
  root.innerHTML = `<style>${css}</style>
  <header><b>Medir este dispositivo</b>
    <button class="p" data-a="quick">Medir (rápido)</button>
    <button data-a="full">Medir todo (con calidades bajas)</button>
    <button data-a="save" disabled>Guardar en mi cuenta</button>
    <button data-a="dl" disabled>Descargar</button>
    <button data-a="copy" disabled>Copiar</button>
    <button data-a="close">Cerrar</button></header>
  <div class="stage"><canvas></canvas></div>
  <div class="st">Recorre todas las plantillas como lo haría una página real y mide compilación y fotogramas por segundo. Deja el teléfono quieto, con la pantalla encendida y sin modo de ahorro de batería. El rápido tarda unos 3 minutos.</div>
  <div class="tbl"><table><thead><tr><th>Plantilla</th><th>Calidad</th><th>Compila</th><th>FPS</th><th>p95</th><th>Px</th><th>Coste</th></tr></thead><tbody></tbody></table></div>`;
  host.append(root);
  const $ = (q: string) => root.querySelector(q) as HTMLElement;
  const status = $('.st'), tbody = $('tbody');
  const canvas = $('canvas') as HTMLCanvasElement;
  const gl = canvas.getContext('webgl2', { antialias: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  let report: BenchReport | null = null, running = false, cancelled = false;

  const setBusy = (b: boolean) => {
    running = b;
    (['quick', 'full'] as const).forEach(k => (root.querySelector(`[data-a="${k}"]`) as HTMLButtonElement).disabled = b);
    (['save', 'dl', 'copy'] as const).forEach(k => (root.querySelector(`[data-a="${k}"]`) as HTMLButtonElement).disabled = b || !report);
  };

  async function measure(key: string, scene: Scene, tier: Tier, w: number, h: number): Promise<BenchRun> {
    const base: BenchRun = { preset: key, label: PRESET_LABELS[key] ?? scene.name, tier, compileMs: 0, fps: 0, p95: 0, px: [w, h], srcKB: 0, cost: sceneCost(applyQuality(scene, tier)) };
    if (!gl) return { ...base, error: 'WebGL2 no disponible' };
    const src = wrapFragment(compile(applyQuality(scene, tier), 'export').source);
    base.srcKB = +(src.length / 1024).toFixed(1);
    await frame();
    const t0 = performance.now();
    const sh = (type: number, s: string) => { const o = gl.createShader(type)!; gl.shaderSource(o, s); gl.compileShader(o); return o; };
    const vs = sh(gl.VERTEX_SHADER, VERT), fs = sh(gl.FRAGMENT_SHADER, src);
    const p = gl.createProgram()!;
    gl.bindAttribLocation(p, 0, 'a'); gl.attachShader(p, vs); gl.attachShader(p, fs); gl.linkProgram(p);
    const ok = gl.getProgramParameter(p, gl.LINK_STATUS);          // blocks until the driver is done
    base.compileMs = Math.round(performance.now() - t0);
    if (!ok) { const err = gl.getShaderInfoLog(fs) || gl.getProgramInfoLog(p) || 'error'; gl.deleteProgram(p); return { ...base, error: err.slice(0, 300) }; }
    gl.deleteShader(vs); gl.deleteShader(fs);
    canvas.width = w; canvas.height = h;
    gl.viewport(0, 0, w, h); gl.useProgram(p);
    const uT = gl.getUniformLocation(p, 'iTime'), uR = gl.getUniformLocation(p, 'iResolution');
    gl.uniform3f(uR, w, h, 1);
    const times: number[] = [];
    let last = 0; const start = performance.now();
    while (!cancelled) {
      const now = await frame();
      gl.uniform1f(uT, (now - start) / 1000 + 1);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (now - start > 500 && last) times.push(now - last);          // half a second of warm-up first
      last = now;
      if (now - start > 3000) break;
    }
    gl.deleteProgram(p);
    if (!times.length) return base;
    const avg = times.reduce((a, b) => a + b, 0) / times.length;
    const sorted = [...times].sort((a, b) => a - b);
    return { ...base, fps: Math.round(1000 / avg), p95: +sorted[Math.floor(sorted.length * 0.95)].toFixed(1) };
  }

  function row(r: BenchRun) {
    const tr = document.createElement('tr');
    const cls = r.error ? 'e' : r.fps >= 55 ? 'ok' : r.fps >= 30 ? 'w' : 'e';
    tr.innerHTML = `<td>${r.label.replace(/[<>&]/g, '')}</td><td>${r.tier}</td><td>${r.compileMs} ms</td><td class="${cls}">${r.error ? 'error' : r.fps}</td><td>${r.p95}</td><td>${r.px[0]}×${r.px[1]}</td><td>${r.cost}</td>`;
    tbody.append(tr);
    tr.scrollIntoView({ block: 'nearest' });
  }

  async function run(full: boolean) {
    if (running) return;
    cancelled = false; setBusy(true); tbody.innerHTML = '';
    const coarse = matchMedia('(pointer: coarse)').matches;
    const dbg = gl?.getExtension('WEBGL_debug_renderer_info');
    const gpu = gl ? String(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) : '';
    const nav = navigator as Navigator & { deviceMemory?: number };
    report = {
      kind: 'shadex-bench', v: 1, at: new Date().toISOString(),
      device: { ua: navigator.userAgent, gpu, dpr: devicePixelRatio || 1, coarse, memory: nav.deviceMemory ?? null, cores: navigator.hardwareConcurrency ?? null,
        screen: [screen.width, screen.height], guessedTier: guessTier(gpu), parallelCompile: !!gl?.getExtension('KHR_parallel_shader_compile') },
      runs: [],
    };
    // the internal size a page would use for a full-width hero on this screen
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const w = Math.round(Math.min(innerWidth, 1200) * dpr * (coarse ? 0.6 : 0.85)), h = Math.round(w / 1.6);
    const keys = Object.keys(PRESETS).filter(k => k !== 'blank');
    for (let i = 0; i < keys.length && !cancelled; i++) {
      status.textContent = `${i + 1}/${keys.length} · ${PRESET_LABELS[keys[i]] ?? keys[i]} · calidad alta`;
      const r = await measure(keys[i], PRESETS[keys[i]](), 'alta', w, h);
      report.runs.push(r); row(r);
      if (full && !r.error && r.fps < 55) {
        for (const t of ['media', 'baja'] as Tier[]) {
          if (cancelled) break;
          status.textContent = `${i + 1}/${keys.length} · ${PRESET_LABELS[keys[i]] ?? keys[i]} · calidad ${t}`;
          const rt = await measure(keys[i], PRESETS[keys[i]](), t, w, h);
          report.runs.push(rt); row(rt);
          if (rt.fps >= 55) break;
        }
      }
    }
    const slow = report.runs.filter(r => r.tier === 'alta' && !r.error && r.fps < 45).length;
    status.textContent = cancelled ? 'Cancelado.' : `Listo: ${report.runs.length} mediciones · ${slow} plantillas por debajo de 45 fps en calidad alta · GPU: ${gpu}. Guárdalo en tu cuenta para que pueda leer los resultados.`;
    setBusy(false);
  }

  async function saveToAccount() {
    if (!report) return;
    const use = (window as unknown as { claude?: { use?: (n: string) => Promise<unknown> } }).claude?.use;
    if (typeof use !== 'function') { status.textContent = 'Aquí no hay cuenta de Claude: usa Descargar o Copiar.'; return; }
    try {
      const [db, user] = await Promise.all([use('db'), use('user')]) as [{ collection(p: string): { doc(id: string): { set(d: unknown): Promise<void> } } }, { id(): Promise<string | null> }];
      const uid = await user.id();
      if (!db || !uid) throw new Error('sin sesión');
      const id = `bench-${report.at.replace(/[^0-9]/g, '').slice(0, 14)}`;
      await db.collection(`data/users/${uid}`).doc(id).set(JSON.parse(JSON.stringify(report)));
      status.textContent = `Guardado en tu cuenta (${id}). Ya puedo leerlo.`;
    } catch (e) { status.textContent = `No se pudo guardar (${(e as Error).message}). Usa Descargar o Copiar.`; }
  }

  root.addEventListener('click', async e => {
    const a = (e.target as HTMLElement).closest('button')?.dataset.a;
    if (a === 'quick') run(false);
    else if (a === 'full') run(true);
    else if (a === 'save') saveToAccount();
    else if (a === 'dl' && report) await saveFile(`shadex-bench-${report.at.slice(0, 10)}.json`, JSON.stringify(report, null, 2));
    else if (a === 'copy' && report) { try { await navigator.clipboard.writeText(JSON.stringify(report)); status.textContent = 'Copiado. Pégamelo en el chat.'; } catch { status.textContent = 'No se pudo copiar: usa Descargar.'; } }
    else if (a === 'close') { cancelled = true; root.remove(); }
  });
  return { run, close: () => { cancelled = true; root.remove(); } };
}
