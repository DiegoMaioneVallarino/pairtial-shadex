/**
 * Geometry lab: the first face of the procedural engine inside the editor.
 * A graph document (template, a fractal-journey layer of the current scene, or an imported .json) whose
 * node parameters are edited directly; every change recooks only what depends on it, cancelling the
 * previous cook. The result is shown in an orbit viewer and exported as .glb, .obj or the graph itself.
 */
import { programToGraph, parseProgram, graphToProgram, DEFAULT_PROGRAM, type ProgNode } from '../engine/program';
import { parseEscena, DEFAULT_ESCENA } from '../core/escena';
import * as en from '../engine';
import type { Scene } from '../core/ir';
import { MeshViewer } from './meshview';
import { FieldView, type SliceAxis } from './fieldview';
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

export interface GeoLabState { source: string; doc: en.GraphDoc | null; inspect?: string | null }
export interface GeoLabOptions {
  scene: Scene; toast: (m: string) => void; cooker: en.Cooker; state: GeoLabState;
  /** source to load first ("forma:<layer id>", "escena:<layer id>"…) */ open?: string;
  /** writes a node's subtree back into a layer of the scene as its program */
  onProgram?: (layerId: string, prog: ProgNode) => void;
}

export function buildGeometryLab(o: GeoLabOptions): { el: HTMLElement; dispose(): void } {
  const st = o.state;
  const stage = h('div', { class: 'sx-geo__stage' });
  const viewer = new MeshViewer(stage);
  const bar = h('div', { class: 'sx-geo__progress' }, h('span'));
  const chip = h('div', { class: 'sx-geo__chip' }, 'Arrastra para girar · rueda para acercar · doble clic: girar solo');
  stage.append(bar, chip);
  /* field slice view (created on first use) ------------------------------------------------- */
  let fview: FieldView | null = null, lastField: en.FieldValue | en.VFieldValue | null = null;
  const sliceInfo = h('span', { class: 'sx-geo__sliceinfo' });
  const posIn = h('input', { type: 'range', min: -1, max: 1, step: 0.001, value: 0, 'aria-label': 'Posición del corte' }) as HTMLInputElement;
  const axisBtns = (['xy', 'xz', 'yz'] as SliceAxis[]).map(a => h('button', { class: 'sx-chip', 'data-axis': a, onclick: () => { if (!fview) return; fview.setSlice(a, fview.pos); refreshRange(); markAxis(); } }, a.toUpperCase()));
  const markAxis = () => axisBtns.forEach(b => b.classList.toggle('is-on', b.getAttribute('data-axis') === fview?.axis));
  const play = h('button', { class: 'sx-chip', title: 'Animar o congelar el tiempo', onclick: () => { if (!fview) return; fview.playing = !fview.playing; play.textContent = fview.playing ? 'Pausa' : 'Animar'; } }, 'Pausa');
  let rangeTimer = 0;
  const refreshRange = () => { clearTimeout(rangeTimer); rangeTimer = window.setTimeout(() => { if (fview && lastField) fview.setField(lastField); }, 160); };
  posIn.addEventListener('input', () => { if (!fview) return; fview.setSlice(fview.axis, parseFloat(posIn.value) * fview.extent); refreshRange(); });
  const sliceBar = h('div', { class: 'sx-geo__slice', hidden: true }, h('span', { class: 'sx-dim' }, 'Corte'), ...axisBtns, posIn, play, sliceInfo);
  const seeing = h('div', { class: 'sx-geo__seeing', hidden: true });
  const wireBtn = h('button', { class: 'sx-chip sx-geo__wirebtn', title: 'Ver las aristas de los polígonos', onclick: () => { viewer.wire = !viewer.wire; wireBtn.classList.toggle('is-on', viewer.wire); viewer.draw(); } }, 'Aristas');
  stage.append(sliceBar, seeing, wireBtn);
  const ensureField = () => {
    if (!fview) { fview = new FieldView(stage); fview.onInfo = t => { sliceInfo.dataset.t = t; }; stage.insertBefore(fview.canvas, bar); }
    return fview;
  };
  const showMode = (mode: 'mesh' | 'field') => {
    viewer.canvas.hidden = mode !== 'mesh';
    wireBtn.hidden = mode !== 'mesh';
    if (fview) fview.canvas.hidden = mode !== 'field';
    sliceBar.hidden = mode !== 'field';
    chip.textContent = mode === 'mesh' ? 'Arrastra para girar · rueda para acercar · doble clic: girar solo' : 'Corte del campo: elige el plano y desplázalo';
  };
  const nodesBox = h('div', { class: 'sx-geo__nodes' });
  const stats = h('div', { class: 'sx-geo__stats' });
  const warn = h('div', { class: 'sx-geo__warn' });
  let last: en.Mesh | null = null;

  // sources: templates, the journey layers of the open scene, or an imported document
  const journey = o.scene.layers.filter(l => en.graphFromViajeLayer(l));
  const forms = o.scene.layers.filter(l => l.shape.type === 'forma');
  const scenes = o.scene.layers.filter(l => l.shape.type === 'escena');
  /** "use in the layer": the layer this graph came from (or the first procedural layer) gets this node as its program */
  const useBtn = (nodeId: string, out: string) => {
    if (!o.onProgram || (out !== 'sdf' && out !== 'field')) return null;
    const fromKey = /^(forma|escena):/.exec(st.source) ? st.source.split(':')[1] : null;
    const target = o.scene.layers.find(l => l.id === fromKey) ?? o.scene.layers.find(l => l.shape.type === 'escena' || l.shape.type === 'forma');
    if (!target) return null;
    return h('button', { class: 'sx-chip', title: `Convierte este nodo (y todo lo que lo alimenta) en el programa de la capa «${target.name}»`, onclick: () => {
      try { o.onProgram!(target.id, graphToProgram(st.doc!, nodeId)); o.toast(`«${target.name}» usa ahora este programa`); } catch (err) { o.toast((err as Error).message); }
    } }, `Usar en «${target.name}»`);
  };
  const sceneDoc = (l: Scene['layers'][number]) => programToGraph((parseEscena(l.shape.program) ?? DEFAULT_ESCENA).forma, `${l.name} · geometría`, l.shade.palette, 96);
  const formDoc = (l: Scene['layers'][number]) => programToGraph(parseProgram(l.shape.program) ?? DEFAULT_PROGRAM, `${l.name} · malla`, l.shade.palette);
  const src = h('select', { class: 'sx-select', 'aria-label': 'Origen' },
    h('optgroup', { label: 'Plantillas' }, ...Object.entries(en.TEMPLATES).map(([k, t]) => h('option', { value: `tpl:${k}`, title: t.hint }, t.label))),
    journey.length || forms.length || scenes.length ? h('optgroup', { label: 'Desde mi escena' }, ...journey.map(l => h('option', { value: `viaje:${l.id}` }, `${l.name} (Viaje fractal)`)), ...forms.map(l => h('option', { value: `forma:${l.id}` }, `${l.name} (Forma procedural)`)), ...scenes.map(l => h('option', { value: `escena:${l.id}` }, `${l.name} (Escena programable)`))) : null,
    h('option', { value: 'importado', disabled: true }, 'Grafo o modelo importado'), h('option', { value: 'editado', disabled: true }, 'Grafo editado')) as HTMLSelectElement;
  const load = (key: string) => {
    if (key.startsWith('tpl:')) st.doc = en.template(key.slice(4));
    else if (key.startsWith('viaje:')) { const l = o.scene.layers.find(x => x.id === key.slice(6)); st.doc = l ? en.graphFromViajeLayer(l) : null; }
    else if (key.startsWith('forma:')) { const l = o.scene.layers.find(x => x.id === key.slice(6)); st.doc = l ? formDoc(l) : null; }
    else if (key.startsWith('escena:')) { const l = o.scene.layers.find(x => x.id === key.slice(7)); st.doc = l ? sceneDoc(l) : null; }
    st.source = key; src.value = key; st.inspect = null; viewer.reframe = true; renderNodes(); schedule(0);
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
    if (p.type === 'text') {
      const long = /puntos|recurso/.test(p.key);
      const t = h(long ? 'textarea' : 'input', { class: 'sx-geo__text', value: String(cur ?? ''), rows: long ? 2 : undefined, spellcheck: false,
        oninput: (e: Event) => set((e.target as HTMLInputElement).value) }) as HTMLInputElement;
      return row(t);
    }
    return null;   // json parameters are not edited here
  };
  const inspected = () => (st.doc && st.inspect && st.doc.nodes.some(n => n.id === st.inspect) ? st.inspect : st.doc?.output ?? '');
  const renderNodes = () => {
    nodesBox.replaceChildren();
    if (!st.doc) { nodesBox.append(h('p', { class: 'sx-dim' }, 'Elige una plantilla.')); return; }
    for (const node of st.doc.nodes) {
      const op = en.getOp(node.op); if (!op) continue;
      const ctrls = op.params.map(p => control(node, p)).filter(Boolean) as HTMLElement[];
      const ins = op.inputs.map(i => { const l = node.inputs?.[i.key]; const ls = l === undefined ? [] : Array.isArray(l) ? l : [l]; return ls.map(x => x.node).join(', '); }).filter(Boolean).join(' · ');
      // inputs: which node feeds each one (only nodes whose output fits)
      const wires = op.inputs.map(inp => {
        const l = node.inputs?.[inp.key], cur = l === undefined ? [] : Array.isArray(l) ? l : [l];
        const fits = st.doc!.nodes.filter(x => x.id !== node.id && en.assignable(en.getOp(x.op)?.output ?? 'any', inp.type));
        const sel = h('select', { class: 'sx-select sx-geo__wire', 'aria-label': `Entrada ${inp.label}`, onchange: (e: Event) => {
          const val = (e.target as HTMLSelectElement).value, d = structuredClone(st.doc!) as en.GraphDoc, nd = d.nodes.find(x => x.id === node.id)!;
          nd.inputs = { ...(nd.inputs ?? {}) };
          if (val === '') delete nd.inputs[inp.key];
          else if (inp.multi) nd.inputs[inp.key] = [...cur, en.ln(val)];
          else nd.inputs[inp.key] = en.ln(val);
          commit(d);
        } },
          h('option', { value: '' }, inp.multi ? (cur.length ? '(vaciar)' : '(ninguna)') : '(ninguna)'),
          ...fits.map(x => h('option', { value: x.id }, inp.multi ? `+ ${x.id}` : x.id))) as HTMLSelectElement;
        sel.value = inp.multi ? (cur.length ? '__keep' : '') : (cur[0]?.node ?? '');
        if (inp.multi && cur.length) { sel.prepend(h('option', { value: '__keep', disabled: true }, cur.map(x => x.node).join(' + '))); sel.value = '__keep'; }
        return h('label', { class: 'sx-geo__row sx-geo__row--wire' }, h('span', { class: 'sx-geo__lbl' }, `← ${inp.label}${inp.optional ? '' : ' *'}`), sel);
      });
      const addSel = h('select', { class: 'sx-select sx-geo__add', 'aria-label': `Añadir después de ${node.id}`, onchange: (e: Event) => {
        const opId = (e.target as HTMLSelectElement).value; if (!opId) return;
        try { const r = en.insertAfter(st.doc!, node.id, opId); st.inspect = r.id === r.doc.output ? null : r.id; commit(r.doc); } catch (err) { o.toast((err as Error).message); }
      } }, h('option', { value: '' }, '+ Añadir después…'), ...groupedOps(en.compatibleOps(st.doc, node.id))) as HTMLSelectElement;
      const remove = h('button', { class: 'sx-geo__x', title: 'Quitar este nodo (lo que lo leía pasa a leer su entrada)', 'aria-label': `Quitar ${node.id}`,
        onclick: (e: Event) => { e.preventDefault(); e.stopPropagation(); if (st.doc!.nodes.length < 2) return; commit(en.removeNode(st.doc!, node.id)); } }, '×');
      nodesBox.append(h('details', { class: 'sx-geo__node', open: ctrls.length > 0 && op.family !== 'malla' || node.op === 'malla.color' || node.op === 'malla.superficie' || node.id === st.inspect, 'data-node': node.id },
        h('summary', { title: en.contractText(op) }, h('span', { class: `sx-geo__fam sx-geo__fam--${op.family}` }, en.FAMILY_LABEL[op.family]), h('strong', {}, op.label), h('span', { class: 'sx-dim' }, ` ${node.id}${ins ? ' ← ' + ins : ''}`),
          h('button', { class: 'sx-geo__see' + (inspected() === node.id ? ' is-on' : ''), title: 'Ver el resultado de este nodo', 'aria-label': `Ver ${node.id}`,
            onclick: (e: Event) => { e.preventDefault(); e.stopPropagation(); st.inspect = node.id === st.doc!.output ? null : node.id; renderNodes(); schedule(0); } }, 'Ver'), remove),
        ...wires, ...ctrls, h('div', { class: 'sx-geo__nodefoot' }, addSel, useBtn(node.id, op.output),
          node.id !== st.doc.output ? h('button', { class: 'sx-chip', title: 'Que este nodo sea el resultado del grafo', onclick: () => { const d = structuredClone(st.doc!) as en.GraphDoc; d.output = node.id; st.inspect = null; commit(d); } }, 'Hacer salida') : h('span', { class: 'sx-geo__out' }, 'salida'))));
    }
    // a node with no inputs (primitive, curve, field), unconnected: wire it from another node's inputs
    nodesBox.append(h('div', { class: 'sx-geo__addfree' }, h('select', { class: 'sx-select', 'aria-label': 'Añadir un nodo nuevo', onchange: (e: Event) => {
      const opId = (e.target as HTMLSelectElement).value; if (!opId) return;
      const d = structuredClone(st.doc!) as en.GraphDoc, base = opId.split('.').pop()!.replace(/[^a-z0-9]/gi, '').toLowerCase();
      let id = base, k = 1; while (d.nodes.some(x => x.id === id)) id = `${base}${++k}`;
      d.nodes.push({ id, op: opId, params: {}, inputs: {} }); st.inspect = id; commit(d);
    } }, h('option', { value: '' }, '+ Nodo nuevo (generador)…'), ...groupedOps(en.listOps().filter(x => !x.inputs.some(i => !i.optional) && x.family !== 'escena')))));
  };
  /** replace the document after an edit; problems are shown, the cook decides */
  const commit = (d: en.GraphDoc) => {
    st.doc = d; st.source = st.source.startsWith('editado') ? st.source : 'editado'; src.value = 'editado';
    renderNodes();
    const issues = en.validateGraph(d);
    warn.textContent = issues.length ? `Falta conectar: ${issues.map(x => x.msg).join(' · ')}` : en.graphWarnings(d).map(w => w.msg).join(' · ');
    if (!issues.length) schedule(0);
  };
  const groupedOps = (ops: en.OpDef[]) => {
    const fam = new Map<string, en.OpDef[]>(); for (const op of ops) (fam.get(op.family) ?? fam.set(op.family, []).get(op.family)!).push(op);
    return [...fam].map(([f, list]) => h('optgroup', { label: en.FAMILY_LABEL[f as en.Family] }, ...list.map(op => h('option', { value: op.id, title: op.hint ?? '' }, op.label))));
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
      const target = inspected();
      seeing.hidden = target === st.doc.output;
      if (!seeing.hidden) { const opn = en.getOp(st.doc.nodes.find(n => n.id === target)!.op); seeing.replaceChildren(h('span', {}, `Viendo «${target}» (${opn?.label ?? ''})`), h('button', { class: 'sx-chip', onclick: () => { st.inspect = null; renderNodes(); schedule(0); } }, 'Ver la salida')); }
      const r = await o.cooker.cook({ ...st.doc, output: target }, { signal: c.signal, onNode: (id, f) => { if (id === 'superficie' || st.doc!.nodes.find(n => n.id === id)?.op === 'malla.superficie') setBar(Math.max(0.02, f)); } });
      if (c.signal.aborted || !alive) return;
      viewer.busy = false;
      setBar(1);
      const val = r.value;
      const timing = h('span', {}, `${r.ms.toFixed(0)} ms · ${r.cooked} cocinados, ${r.reused} reutilizados`);
      if (val.kind === 'field' || val.kind === 'vfield' || val.kind === 'grid') {
        const fv = ensureField();
        if (val.kind === 'grid') { lastField = null; fv.setGrid(val); } else { lastField = val; fv.setField(val); }
        showMode('field'); markAxis(); posIn.value = String(fv.pos / fv.extent);
        play.hidden = !fv.isAnimatedField;
        const kind = val.kind === 'grid' ? `Rejilla ${val.n}³ ${val.comps === 3 ? 'vectorial' : 'escalar'}` : val.kind === 'vfield' ? 'Campo vectorial' : val.sdf ? 'Campo de distancia' : 'Campo escalar';
        const rng = val.kind === 'vfield' ? 'longitud' : 'valor';
        stats.replaceChildren(h('span', {}, kind), timing, h('span', { class: 'sx-geo__range' }, fv.error || `${rng} en el corte: ${fv.range.map(x => x.toFixed(3)).join(' … ')}${fv.isAnimatedField ? ' · animado' : ''}`));
        return;
      }
      if (val.kind !== 'mesh' && val.kind !== 'curves') { showMode('mesh'); stats.replaceChildren(h('span', {}, `Este nodo da ${val.kind === 'scene' ? 'una escena de shader' : val.kind === 'layer' ? 'una capa de shader' : 'un número'}: se ve en el editor de shaders.`), timing); return; }
      let mesh: en.Mesh;
      if (val.kind === 'curves') {
        const tubes = en.getOp('malla.tubos')!;
        mesh = await tubes.cook({ seed: st.doc.seed }, { curvas: val }, en.resolveParams(tubes, { radio: val.extent * 0.004, lados: 4, afinar: false })) as en.Mesh;
      } else mesh = val;
      showMode('mesh');
      last = mesh;
      instLabel.hidden = !mesh.instances; if (mesh.instances && !instOpt.dataset.touched) instOpt.checked = true;
      viewer.setMesh(mesh);
      if (val.kind === 'curves') { stats.replaceChildren(h('span', {}, `${fmt(val.offsets.length - 1)} curvas · ${fmt(val.points.length / 3)} puntos (vistas como tubos finos)`), timing); return; }
      if (!mesh.indices.length) { stats.replaceChildren(h('span', {}, `${fmt(mesh.points.P.data.length / 3)} puntos sueltos (sin caras): conéctalos a «Copiar a puntos»`), timing); return; }
      const rep = en.inspectMesh(mesh);
      const integ = rep.nan ? 'valores NaN' : rep.boundaryEdges ? `${fmt(rep.boundaryEdges)} bordes abiertos` : 'cerrada';
      stats.replaceChildren(
        h('span', {}, `${fmt(rep.points)} puntos · ${mesh.polys ? `${fmt(en.faceCount(mesh))} caras · ` : ''}${fmt(rep.triangles)} triángulos${mesh.points.uv ? ' · UV' : ''}${mesh.instances ? ` · ${fmt(mesh.instances.trs.length / 10)} copias` : ''}`),
        timing,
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
    const data = kind === 'glb' ? en.toGLB(last, st.doc.name, { instances: instOpt.checked && !!last.instances, lods: lodOpt.checked && !(instOpt.checked && last.instances) ? [0.35, 0.1] : undefined }) : new TextEncoder().encode(en.toOBJ(last, name));
    const r = await saveBinary(`${name}.${kind}`, data);
    o.toast(r.status === 'saved' ? `Guardado: ${r.as}` : r.status === 'declined' ? 'Descarga cancelada' : 'No se pudo descargar aquí');
  };
  const instOpt = h('input', { type: 'checkbox', onchange: () => { instOpt.dataset.touched = '1'; } }) as HTMLInputElement;
  const instLabel = h('label', { class: 'sx-check sx-geo__inst', hidden: true, title: 'Las copias van como instancias de GPU (EXT_mesh_gpu_instancing): archivo mucho más ligero; Blender, three.js y Babylon lo leen' }, instOpt, 'Copias como instancias');
  const lodOpt = h('input', { type: 'checkbox' }) as HTMLInputElement;
  const lodLabel = h('label', { class: 'sx-check', title: 'Dos versiones reducidas (35 % y 10 % de los triángulos) dentro del mismo .glb, con la extensión MSFT_lod; los visores que no la conocen muestran la completa' }, lodOpt, 'Niveles de detalle');
  const model = h('input', { type: 'file', accept: '.obj,.glb,.gltf', hidden: true, onchange: async (e: Event) => {
    const f = (e.target as HTMLInputElement).files?.[0]; if (!f) return;
    if (f.size > 40 * 1024 * 1024) { o.toast('El modelo pesa más de 40 MB: redúcelo antes de importarlo'); return; }
    try {
      const doc = en.importGraph(f.name, en.toBase64(new Uint8Array(await f.arrayBuffer())));
      st.doc = doc; st.source = 'importado'; src.value = 'importado'; st.inspect = null; viewer.reframe = true; renderNodes(); schedule(0);
      o.toast(`Modelo importado: ${f.name}. Añade nodos después de «modelo» para transformarlo.`);
    } catch (err) { o.toast((err as Error).message); }
    (e.target as HTMLInputElement).value = '';
  } }) as HTMLInputElement;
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
      h('button', { class: 'sx-btn', onclick: () => file.click() }, 'Importar grafo'), file,
      h('button', { class: 'sx-btn', title: 'Un modelo .obj, .glb o .gltf: queda guardado dentro del grafo', onclick: () => model.click() }, 'Importar modelo'), model, instLabel, lodLabel));
  const el = h('div', { class: 'sx-geo' }, side, h('div', { class: 'sx-geo__main' }, stage, stats, warn));
  if (viewer.error) stats.textContent = viewer.error;
  if (o.open) load(o.open);
  else if (st.doc) { src.value = st.source; renderNodes(); schedule(0); } else load(journey.length ? `viaje:${journey[0].id}` : forms.length ? `forma:${forms[0].id}` : scenes.length ? `escena:${scenes[0].id}` : 'tpl:giroide');
  return { el, dispose: () => { alive = false; ctrl?.abort(); clearTimeout(timer); clearTimeout(rangeTimer); viewer.dispose(); fview?.dispose(); } };
}
