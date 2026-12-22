/**
 * Typed composition graph, independent of how it is drawn.
 *  - Document: nodes (operator + parameters + links to other nodes) and an output node; versioned JSON.
 *  - Validation: unknown operators, dangling links, type mismatches, missing inputs, cycles, operator rules.
 *  - Cooking: only what the output depends on, with a content-hash cache, so changing one parameter
 *    recooks that node and what depends on it, and nothing else. Cancellable between nodes (and inside
 *    the heavy ones, which check the signal).
 * Time is not a cycle: stateful operators (simulation) will carry state explicitly, never by linking a
 * node to itself.
 */
import { getOp, resolveParams, type CookCtx, type Inputs, type ParamValues } from './registry';
import { assignable, typeOf, type GType, type Value } from './types';

export interface Link { node: string; data?: Record<string, unknown> }
export interface GNode { id: string; op: string; params?: ParamValues; inputs?: Record<string, Link | Link[]>; label?: string; pos?: [number, number] }
export interface GraphDoc { format: 'shadex-graph'; v: number; name: string; seed: string; nodes: GNode[]; output: string; meta?: Record<string, unknown> }
export const GRAPH_VERSION = 1;

export const linksOf = (n: GNode): Link[] => Object.values(n.inputs ?? {}).flatMap(l => (Array.isArray(l) ? l : [l]));

/** read any stored document, upgrading old versions; throws a readable message when it is not a graph */
export function migrateGraph(raw: unknown): GraphDoc {
  const d = raw as Partial<GraphDoc> | null;
  if (!d || typeof d !== 'object' || d.format !== 'shadex-graph') throw new Error('No es un documento de grafo de Shadex');
  if (typeof d.v !== 'number' || d.v > GRAPH_VERSION) throw new Error(`Versión de grafo no soportada: ${d.v}`);
  if (!Array.isArray(d.nodes) || typeof d.output !== 'string') throw new Error('Grafo incompleto: faltan nodos o salida');
  // v1 is the first version: future upgrades go here, one step per version
  return { format: 'shadex-graph', v: GRAPH_VERSION, name: String(d.name ?? 'Sin título'), seed: String(d.seed ?? '1'), nodes: d.nodes.map(n => ({ ...n, params: { ...(n.params ?? {}) }, inputs: { ...(n.inputs ?? {}) } })), output: d.output, meta: d.meta };
}

export interface GraphIssue { node?: string; msg: string }
/** non-blocking advice from the operators' contracts */
export function graphWarnings(doc: GraphDoc): GraphIssue[] {
  const out: GraphIssue[] = [];
  for (const n of doc.nodes) { const op = getOp(n.op); const w = op?.warn?.(resolveParams(op, n.params)); if (w) out.push({ node: n.id, msg: `${op!.label}: ${w}` }); }
  return out;
}
export function validateGraph(doc: GraphDoc): GraphIssue[] {
  const issues: GraphIssue[] = [];
  const byId = new Map(doc.nodes.map(n => [n.id, n]));
  if (byId.size !== doc.nodes.length) issues.push({ msg: 'Hay ids de nodo repetidos' });
  if (!byId.has(doc.output)) issues.push({ msg: `La salida apunta a un nodo que no existe: ${doc.output}` });
  const outType = (id: string): GType | null => { const n = byId.get(id); return n ? getOp(n.op)?.output ?? null : null; };
  for (const n of doc.nodes) {
    const op = getOp(n.op);
    if (!op) { issues.push({ node: n.id, msg: `Operador desconocido: ${n.op}` }); continue; }
    for (const inp of op.inputs) {
      const l = n.inputs?.[inp.key];
      const ls = l === undefined ? [] : Array.isArray(l) ? l : [l];
      if (!ls.length && !inp.optional) issues.push({ node: n.id, msg: `${op.label}: falta la entrada «${inp.label}»` });
      if (ls.length > 1 && !inp.multi) issues.push({ node: n.id, msg: `${op.label}: «${inp.label}» admite una sola conexión` });
      for (const x of ls) {
        const t = outType(x.node);
        if (!byId.has(x.node)) issues.push({ node: n.id, msg: `${op.label}: conexión a un nodo que no existe (${x.node})` });
        else if (t && !assignable(t, inp.type)) issues.push({ node: n.id, msg: `${op.label}: «${inp.label}» espera ${inp.type} y recibe ${t}` });
      }
    }
    for (const k of Object.keys(n.inputs ?? {})) if (!op.inputs.some(i => i.key === k)) issues.push({ node: n.id, msg: `${op.label}: entrada desconocida «${k}»` });
    const why = op.validate?.(resolveParams(op, n.params));
    if (why) issues.push({ node: n.id, msg: `${op.label}: ${why}` });
  }
  // cycles (depth-first, colouring)
  const state = new Map<string, 1 | 2>();
  const visit = (id: string, path: string[]): boolean => {
    if (state.get(id) === 2) return false;
    if (state.get(id) === 1) { issues.push({ node: id, msg: `Ciclo: ${[...path, id].join(' → ')}` }); return true; }
    state.set(id, 1);
    const n = byId.get(id);
    if (n) for (const l of linksOf(n)) if (byId.has(l.node) && visit(l.node, [...path, id])) return true;
    state.set(id, 2);
    return false;
  };
  for (const n of doc.nodes) visit(n.id, []);
  return issues;
}

/* hashing ------------------------------------------------------------------------------------- */
export function stableStringify(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v) ?? 'null';
  if (Array.isArray(v)) return `[${v.map(stableStringify).join(',')}]`;
  return `{${Object.keys(v as object).filter(k => (v as Record<string, unknown>)[k] !== undefined).sort().map(k => `${JSON.stringify(k)}:${stableStringify((v as Record<string, unknown>)[k])}`).join(',')}}`;
}
/** cyrb53: fast 53-bit string hash */
export function hash(str: string, seed = 0): string {
  let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) { const ch = str.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/* cooking ------------------------------------------------------------------------------------- */
export class CookError extends Error { constructor(msg: string, public node?: string) { super(msg); } }
export interface NodeStat { id: string; op: string; ms: number; reused: boolean }
export interface CookResult { value: Value; stats: NodeStat[]; cooked: number; reused: number; ms: number }
export interface CookOptions { signal?: AbortSignal; onNode?: (id: string, f: number) => void }

export class Cooker {
  private cache = new Map<string, { v: Value; gen: number }>();
  private gen = 0;
  /** content key of each node in the last cook (for tools that want to know what changed) */
  lastKeys = new Map<string, string>();

  async cook(doc: GraphDoc, opts: CookOptions = {}): Promise<CookResult> {
    const issues = validateGraph(doc);
    if (issues.length) throw new CookError(issues.map(i => i.msg).join('\n'), issues[0].node);
    const gen = ++this.gen;
    const byId = new Map(doc.nodes.map(n => [n.id, n]));
    const keys = new Map<string, string>(), values = new Map<string, Value>();
    const stats: NodeStat[] = [];
    const t0 = now();
    // key of a node = operator + resolved parameters + seed + keys of its inputs (+ link data)
    const keyOf = (id: string): string => {
      const k0 = keys.get(id); if (k0) return k0;
      const n = byId.get(id)!, op = getOp(n.op)!;
      const ins = op.inputs.map(i => { const l = n.inputs?.[i.key]; const ls = l === undefined ? [] : Array.isArray(l) ? l : [l]; return `${i.key}=${ls.map(x => keyOf(x.node) + (x.data ? stableStringify(x.data) : '')).join('+')}`; });
      const k = hash(`${n.op}|${stableStringify(resolveParams(op, n.params))}|${doc.seed}|${ins.join('|')}`);
      keys.set(id, k);
      return k;
    };
    const run = async (id: string): Promise<Value> => {
      const have = values.get(id); if (have) return have;
      const n = byId.get(id)!, op = getOp(n.op)!;
      const inputs: Inputs = {};
      for (const i of op.inputs) {
        const l = n.inputs?.[i.key];
        if (l === undefined) continue;
        if (Array.isArray(l)) { const vs: Value[] = []; for (const x of l) vs.push(await run(x.node)); inputs[i.key] = i.multi ? vs : vs[0]; }
        else inputs[i.key] = i.multi ? [await run(l.node)] : await run(l.node);
      }
      if (opts.signal?.aborted) throw new CookError('Cancelado');
      const k = keyOf(id);
      const hit = this.cache.get(k);
      let v: Value;
      const ts = now();
      if (hit) { hit.gen = gen; v = hit.v; stats.push({ id, op: n.op, ms: 0, reused: true }); }
      else {
        const ctx: CookCtx = { seed: doc.seed, signal: opts.signal, progress: f => opts.onNode?.(id, f) };
        try { v = await op.cook(ctx, inputs, resolveParams(op, n.params)); }
        catch (e) { if (opts.signal?.aborted) throw new CookError('Cancelado'); throw new CookError(`${op.label}: ${(e as Error).message}`, id); }
        const t = typeOf(v);
        if (!assignable(t, op.output)) throw new CookError(`${op.label} devolvió ${t} y su contrato dice ${op.output}`, id);
        this.cache.set(k, { v, gen });
        stats.push({ id, op: n.op, ms: now() - ts, reused: false });
      }
      values.set(id, v);
      return v;
    };
    const value = await run(doc.output);
    // keep what the last cooks used; drop the rest
    for (const [k, e] of this.cache) if (e.gen < gen - 5) this.cache.delete(k);   // a few cooks back: inspecting nodes and returning stays instant
    this.lastKeys = keys;
    return { value, stats, cooked: stats.filter(s => !s.reused).length, reused: stats.filter(s => s.reused).length, ms: now() - t0 };
  }
  clear() { this.cache.clear(); }
  get size() { return this.cache.size; }
}
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** small helper for building documents in code */
export function graph(name: string, nodes: GNode[], output: string, seed = '1'): GraphDoc {
  return { format: 'shadex-graph', v: GRAPH_VERSION, name, seed, nodes, output };
}
export const ln = (node: string, data?: Record<string, unknown>): Link => (data ? { node, data } : { node });
