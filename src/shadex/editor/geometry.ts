/**
 * Geometry lab: the first face of the procedural engine inside the editor.
 * A graph document (template, a fractal-journey layer of the current scene, or an imported .json) whose
 * node parameters are edited directly; every change recooks only what depends on it, cancelling the
 * previous cook. The result is shown in an orbit viewer and exported as .glb, .obj or the graph itself.
 */
import * as en from '../engine';
import type { Scene } from '../core/ir';
import { MeshViewer } from './meshview';
import { saveBinary, saveFile } from './library';

type Attrs = Record<string, unknown>;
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
const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'shadex';
const fmt = (n: number) => n.toLocaleString('es');

export interface GeoLabState { source: string; doc: en.GraphDoc | null }
export interface GeoLabOptions { scene: Scene; toast: (m: string) => void; cooker: en.Cooker; state: GeoLabState }

export function buildGeometryLab(o: GeoLabOptions): { el: HTMLElement; dispose(): void } {
  const st = o.state;
  const stage = h('div', { class: 'sx-geo__stage' });
  const viewer = new MeshViewer(stage);
  const bar = h('div', { class: 'sx-geo__progress' }, h('span'));
  const chip = h('div', { class: 'sx-geo__chip' }, 'Arrastra para girar · rueda para acercar · doble clic: girar solo');
  stage.append(bar, chip);
  const nodesBox = h('div', { class: 'sx-geo__nodes' });
  const stats = h('div', { class: 'sx-geo__stats' });
  const warn = h('div', { class: 'sx-geo__warn' });
  let last: en.Mesh | null = null;

  // sources: templates, the journey layers of the open scene, or an imported document
  const journey = o.scene.layers.filter(l => en.graphFromViajeLayer(l));
  const src = h('select', { class: 'sx-select', 'aria-label': 'Origen' },
    h('optgroup', { label: 'Plantillas' }, ...Object.entries(en.TEMPLATES).map(([k, t]) => h('option', { value: `tpl:${k}`, title: t.hint }, t.label))),
    journey.length ? h('optgroup', { label: 'Desde mi escena' }, ...journey.map(l => h('option', { value: `viaje:${l.id}` }, `${l.name} (Viaje fractal)`))) : null,
    h('option', { value: 'importado', disabled: true }, 'Grafo importado')) as HTMLSelectElement;
  const load = (key: string) => {
    if (key.startsWith('tpl:')) st.doc = en.template(key.slice(4));
    else if (key.startsWith('viaje:')) { const l = o.scene.layers.find(x => x.id === key.slice(6)); st.doc = l ? en.graphFromViajeLayer(l) : null; }
    st.source = key; src.value = key; viewer.reframe = true; renderNodes(); schedule(0);
  };
  src.addEventListener('change', () => load(src.value));

  /* parameter editors, generated from each operator's contract ----------------------------- */
  const control = (node: en.GNode, p: en.OpParam): HTMLElement | null => {
    const cur = node.params?.[p.key] ?? p.default;
    const set = (v: unknown) => { node.params = { ...(node.params ?? {}), [p.key]: v }; schedule(); };
    const row = (input: HTMLElement, extra?: HTMLElement) => h('label', { class: 'sx-geo__row', title: p.hint ?? '' }, h('span', { class: 'sx-geo__lbl' }, p.label), input, extra ?? null);
    if (p.type === 'number') {
      const out = h('output', { class: 'sx-geo__val' }, String(cur));
      const r = h('input', { type: 'range', min: p.min, max: p.max, step: p.step ?? 0.01, value: cur, 'aria-label': p.label,
        oninput: (e: Event) => { const v = parseFloat((e.target as HTMLInputElement).value); out.textContent = String(v); set(v); } });
      return row(r, out);
    }
    if (p.type === 'select') { const s = h('select', { class: 'sx-select', onchange: (e: Event) => set((e.target as HTMLSelectElement).value) }, ...(p.options ?? []).map(x => h('option', { value: x }, x))) as HTMLSelectElement; s.value = String(cur); return row(s); }
    if (p.type === 'bool') return row(h('input', { type: 'checkbox', checked: !!cur, onchange: (e: Event) => set((e.target as HTMLInputElement).checked) }));
    if (p.type === 'color') return row(h('input', { type: 'color', value: String(cur), oninput: (e: Event) => set((e.target as HTMLInputElement).value) }));
    if (p.type === 'palette') {
      const pal = [...(cur as string[])];
      return row(h('span', { class: 'sx-geo__pal' }, ...pal.map((c, i) => h('input', { type: 'color', value: c, 'aria-label': `${p.label} ${i + 1}`, oninput: (e: Event) => { pal[i] = (e.target as HTMLInputElement).value; set([...pal]); } }))));
    }
    return null;   // json parameters are not edited here
  };
  const renderNodes = () => {
    nodesBox.replaceChildren();
    if (!st.doc) { nodesBox.append(h('p', { class: 'sx-dim' }, 'Elige una plantilla.')); return; }
    for (const node of st.doc.nodes) {
      const op = en.getOp(node.op); if (!op) continue;
      const ctrls = op.params.map(p => control(node, p)).filter(Boolean) as HTMLElement[];
      const ins = op.inputs.map(i => { const l = node.inputs?.[i.key]; const ls = l === undefined ? [] : Array.isArray(l) ? l : [l]; return ls.map(x => x.node).join(', '); }).filter(Boolean).join(' · ');
      nodesBox.append(h('details', { class: 'sx-geo__node', open: ctrls.length > 0 && op.family !== 'malla' || node.op === 'malla.color' || node.op === 'malla.superficie', 'data-node': node.id },
        h('summary', { title: en.contractText(op) }, h('span', { class: `sx-geo__fam sx-geo__fam--${op.family}` }, en.FAMILY_LABEL[op.family]), h('strong', {}, op.label), h('span', { class: 'sx-dim' }, ` ${node.id}${ins ? ' ← ' + ins : ''}`)),
        ...ctrls));
    }
  };

  /* cooking: debounced, cancellable, incremental ------------------------------------------- */
  let timer = 0, ctrl: AbortController | null = null, alive = true;
  const schedule = (ms = 220) => { clearTimeout(timer); timer = window.setTimeout(() => void cook(), ms); };
  const setBar = (f: number) => { (bar.firstChild as HTMLElement).style.width = `${Math.round(f * 100)}%`; bar.classList.toggle('is-on', f > 0 && f < 1); };
  const cook = async () => {
    if (!st.doc || !alive) return;
    ctrl?.abort(); const c = new AbortController(); ctrl = c;
    warn.textContent = en.graphWarnings(st.doc).map(w => w.msg).join(' · ');
    stats.textContent = 'Cocinando…';
    setBar(0.02);
    viewer.busy = true;
    try {
      const r = await o.cooker.cook(st.doc, { signal: c.signal, onNode: (id, f) => { if (id === 'superficie' || st.doc!.nodes.find(n => n.id === id)?.op === 'malla.superficie') setBar(Math.max(0.02, f)); } });
      if (c.signal.aborted || !alive) return;
      viewer.busy = false;
      setBar(1);
      if (r.value.kind !== 'mesh') { stats.textContent = `La salida es ${r.value.kind}: este laboratorio muestra mallas.`; return; }
      last = r.value;
      viewer.setMesh(r.value);
      const rep = en.inspectMesh(r.value);
      const integ = rep.nan ? 'valores NaN' : rep.boundaryEdges ? `${fmt(rep.boundaryEdges)} bordes abiertos` : 'cerrada';
      stats.replaceChildren(
        h('span', {}, `${fmt(rep.points)} puntos · ${fmt(rep.triangles)} triángulos`),
        h('span', {}, `${r.ms.toFixed(0)} ms · ${r.cooked} cocinados, ${r.reused} reutilizados`),
        h('span', { title: 'Aristas compartidas por más de dos triángulos: aparecen donde la forma es más fina que una celda' }, `Malla ${integ}${rep.nonManifoldEdges ? ` · ${fmt(rep.nonManifoldEdges)} aristas finas` : ''}`));
    } catch (e) {
      if (c.signal.aborted) return;
      viewer.busy = false;
      setBar(0);
      const msg = (e as Error).message;
      stats.textContent = msg;
      const bad = (e as en.CookError).node; if (bad) nodesBox.querySelector(`[data-node="${CSS.escape(bad)}"]`)?.classList.add('is-error');
    }
  };

  /* export / import ----------------------------------------------------------------------- */
  const exportMesh = async (kind: 'glb' | 'obj') => {
    if (!last || !st.doc) return;
    const name = slug(st.doc.name);
    const data = kind === 'glb' ? en.toGLB(last, st.doc.name) : new TextEncoder().encode(en.toOBJ(last, name));
    const r = await saveBinary(`${name}.${kind}`, data);
    o.toast(r.status === 'saved' ? `Guardado: ${r.as}` : r.status === 'declined' ? 'Descarga cancelada' : 'No se pudo descargar aquí');
  };
  const exportGraph = async () => { if (!st.doc) return; const r = await saveFile(`${slug(st.doc.name)}.shadex-grafo.json`, JSON.stringify(st.doc, null, 2)); o.toast(r === 'saved' ? 'Grafo guardado' : 'No se pudo descargar'); };
  const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async (e: Event) => {
    const f = (e.target as HTMLInputElement).files?.[0]; if (!f) return;
    try {
      const doc = en.migrateGraph(JSON.parse(await f.text()));
      const issues = en.validateGraph(doc);
      if (issues.length) { o.toast(`Grafo con problemas: ${issues[0].msg}`); return; }
      st.doc = doc; st.source = 'importado'; src.value = 'importado'; viewer.reframe = true; renderNodes(); schedule(0);
    } catch (err) { o.toast((err as Error).message); }
  } }) as HTMLInputElement;

  const side = h('div', { class: 'sx-geo__side' },
    h('div', { class: 'sx-geo__srcrow' }, src),
    nodesBox,
    h('div', { class: 'sx-geo__actions' },
      h('button', { class: 'sx-btn sx-btn--primary', onclick: () => void exportMesh('glb') }, 'Exportar .glb'),
      h('button', { class: 'sx-btn', onclick: () => void exportMesh('obj') }, '.obj'),
      h('button', { class: 'sx-btn', title: 'El documento del grafo: se puede volver a abrir aquí o cocinar sin editor', onclick: () => void exportGraph() }, 'Grafo .json'),
      h('button', { class: 'sx-btn', onclick: () => file.click() }, 'Importar grafo'), file));
  const el = h('div', { class: 'sx-geo' }, side, h('div', { class: 'sx-geo__main' }, stage, stats, warn));
  if (viewer.error) stats.textContent = viewer.error;
  if (st.doc) { src.value = st.source; renderNodes(); schedule(0); } else load(journey.length ? `viaje:${journey[0].id}` : 'tpl:giroide');
  return { el, dispose: () => { alive = false; ctrl?.abort(); clearTimeout(timer); viewer.dispose(); } };
}
