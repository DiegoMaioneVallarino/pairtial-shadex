/**
 * Operator registry. Every operator declares a contract: input and output types, editable parameters,
 * evaluation domain, the backends it can run on, temporal behaviour, cost and memory, and its own
 * validation. The graph uses the contract to check a document before cooking it, and the editor and the
 * documentation are generated from it.
 */
import type { GType, Value } from './types';

export type Backend = 'js' | 'glsl';
export type Family = 'campo' | 'combinar' | 'dominio' | 'deformar' | 'vectores' | 'rejilla' | 'curvas' | 'geometria' | 'atributos' | 'malla' | 'escena';
export const FAMILY_LABEL: Record<Family, string> = { campo: 'Campos', combinar: 'Combinar', dominio: 'Dominio', deformar: 'Deformar', vectores: 'Vectores', rejilla: 'Rejilla', curvas: 'Curvas', geometria: 'Geometría', atributos: 'Atributos', malla: 'Malla', escena: 'Escena de shader' };

export interface OpParam {
  key: string; label: string;
  type: 'number' | 'select' | 'color' | 'bool' | 'json' | 'palette' | 'text';
  default: unknown;
  min?: number; max?: number; step?: number;
  options?: string[];
  hint?: string;
}
export interface OpInput { key: string; label: string; type: GType; multi?: boolean; optional?: boolean }
export type ParamValues = Record<string, unknown>;
export interface CookCtx {
  seed: string;
  signal?: AbortSignal;
  /** 0..1 progress of the node being cooked */
  progress?: (f: number) => void;
  /** files embedded in the document (imported models…), by id */
  assets?: Record<string, Asset>;
}
export interface Asset { name: string; type: string; data: string /* base64 */ }
export type Inputs = Record<string, Value | Value[] | undefined>;

export interface OpDef {
  id: string;
  label: string;
  family: Family;
  hint?: string;
  inputs: OpInput[];
  output: GType;
  params: OpParam[];
  backends: Backend[];
  /** what it is evaluated over */
  domain: 'espacio' | 'puntos' | 'escena';
  temporal: 'estático' | 'animado';
  cost: 'ligero' | 'medio' | 'pesado';
  /** rough peak memory in bytes for these parameters */
  memory?: (p: ParamValues) => number;
  /** extra rules beyond types: return a message when the parameters make no sense */
  validate?: (p: ParamValues) => string | null;
  /** non-blocking advice (slow settings and the like) */
  warn?: (p: ParamValues) => string | null;
  cook: (ctx: CookCtx, inputs: Inputs, params: ParamValues) => Value | Promise<Value>;
}

const OPS = new Map<string, OpDef>();
export function defineOp(def: OpDef) {
  if (OPS.has(def.id)) throw new Error(`operador duplicado: ${def.id}`);
  const keys = new Set<string>();
  for (const p of def.params) { if (keys.has(p.key)) throw new Error(`${def.id}: parámetro repetido ${p.key}`); keys.add(p.key); }
  OPS.set(def.id, def);
  return def;
}
export const getOp = (id: string) => OPS.get(id);
export const listOps = () => [...OPS.values()];

/** parameters with defaults filled in and numbers clamped to their range */
export function resolveParams(op: OpDef, given: ParamValues = {}): ParamValues {
  const out: ParamValues = {};
  for (const p of op.params) {
    let v = given[p.key] ?? p.default;
    if (p.type === 'number') {
      v = Number(v);
      if (!isFinite(v as number)) v = p.default;
      if (p.min !== undefined) v = Math.max(p.min, v as number);
      if (p.max !== undefined) v = Math.min(p.max, v as number);
    } else if (p.type === 'select') {
      if (!p.options?.includes(String(v))) v = p.default;
    }
    out[p.key] = v;
  }
  return out;
}

/** human-readable contract (used by the docs and the "?" in the editor) */
export function contractText(op: OpDef): string {
  const ins = op.inputs.map(i => `${i.label}: ${i.type}${i.multi ? '[]' : ''}${i.optional ? '?' : ''}`).join(', ') || '—';
  return `${op.label} (${op.id})\n  entradas: ${ins}\n  salida: ${op.output}\n  parámetros: ${op.params.map(p => p.key).join(', ') || '—'}\n  backends: ${op.backends.join(', ')} · dominio: ${op.domain} · ${op.temporal} · coste ${op.cost}`;
}
