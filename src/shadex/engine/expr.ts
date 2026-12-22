import { gridGLSL, gridSampler } from './gridstore';
/**
 * Expression IR: a field is written ONCE as a typed expression DAG and emitted to two backends:
 *  - GLSL (vector code, for the GPU preview and the shader export)
 *  - JavaScript (scalarised code compiled with `new Function`, for CPU work such as meshing)
 * Identical sub-expressions are hash-consed into one node, so reuse costs nothing and both emitters
 * turn shared nodes into temporaries.
 */
export type ET = 'f' | 'v2' | 'v3';
export interface E { readonly id: number; readonly t: ET; readonly op: string; readonly a: readonly E[]; readonly v?: number; readonly s?: string }
export type Arg = E | number;

const DIM: Record<ET, number> = { f: 1, v2: 2, v3: 3 };
const VT = (n: number): ET => (n === 1 ? 'f' : n === 2 ? 'v2' : 'v3');

const table = new Map<string, E>();
let nextId = 1;
function node(op: string, t: ET, a: E[], v?: number, s?: string): E {
  const key = `${op}|${t}|${v ?? ''}|${s ?? ''}|${a.map(x => x.id).join(',')}`;
  let n = table.get(key);
  if (!n) { n = { id: nextId++, t, op, a, v, s }; table.set(key, n); }
  return n;
}
/** forget interned nodes (call between large, unrelated builds to free memory) */
export function resetExprTable() { table.clear(); }

export const num = (v: number): E => node('num', 'f', [], Object.is(v, -0) ? 0 : v);
const lift = (x: Arg): E => (typeof x === 'number' ? num(x) : x);
/** named input: `p` (position, vec3) and `time` (float) are the standard ones */
export const input = (name: string, t: ET): E => node('in', t, [], undefined, name);
export const P = input('p', 'v3');
export const TIME = input('time', 'f');

function bin(op: string, x: Arg, y: Arg): E {
  const a = lift(x), b = lift(y);
  if (a.t !== 'f' && b.t !== 'f' && a.t !== b.t) throw new Error(`expr: ${op} mezcla ${a.t} y ${b.t}`);
  return node(op, a.t !== 'f' ? a.t : b.t, [a, b]);
}
const un = (op: string, x: Arg, t?: ET): E => { const a = lift(x); return node(op, t ?? a.t, [a]); };

// constant folding for the obvious cases keeps generated code small
const isNum = (e: E, v?: number) => e.op === 'num' && (v === undefined || e.v === v);
export const add = (x: Arg, y: Arg): E => { const a = lift(x), b = lift(y); if (isNum(a) && isNum(b)) return num(a.v! + b.v!); if (isNum(b, 0) && a.t === bin('add', a, b).t) return a; if (isNum(a, 0) && b.t === bin('add', a, b).t) return b; return bin('add', a, b); };
export const sub = (x: Arg, y: Arg): E => { const a = lift(x), b = lift(y); if (isNum(a) && isNum(b)) return num(a.v! - b.v!); if (isNum(b, 0) && a.t === bin('sub', a, b).t) return a; return bin('sub', a, b); };
export const mul = (x: Arg, y: Arg): E => { const a = lift(x), b = lift(y); if (isNum(a) && isNum(b)) return num(a.v! * b.v!); if (isNum(b, 1) && a.t === bin('mul', a, b).t) return a; if (isNum(a, 1) && b.t === bin('mul', a, b).t) return b; return bin('mul', a, b); };
export const div = (x: Arg, y: Arg): E => { const a = lift(x), b = lift(y); if (isNum(a) && isNum(b) && b.v) return num(a.v! / b.v!); if (isNum(b, 1)) return a; return bin('div', a, b); };
export const neg = (x: Arg) => un('neg', x);
export const abs = (x: Arg) => un('abs', x);
export const floor = (x: Arg) => un('floor', x);
export const fract = (x: Arg) => un('fract', x);
export const sin = (x: Arg) => un('sin', x);
export const cos = (x: Arg) => un('cos', x);
export const sqrt = (x: Arg) => un('sqrt', x);
export const exp = (x: Arg) => un('exp', x);
export const log = (x: Arg) => un('log', x);
export const acos = (x: Arg) => un('acos', x);
export const asin = (x: Arg) => un('asin', x);
export const sign = (x: Arg) => un('sign', x);
export const min = (x: Arg, y: Arg) => bin('min', x, y);
export const max = (x: Arg, y: Arg) => bin('max', x, y);
export const mod = (x: Arg, y: Arg) => bin('mod', x, y);
export const step = (edge: Arg, x: Arg) => bin('step', edge, x);
export const atan2 = (y: Arg, x: Arg) => bin('atan2', y, x);
/** pow: the base must be ≥ 0 (as in GLSL) */
export const pow = (x: Arg, y: Arg) => bin('pow', x, y);
export const clamp = (x: Arg, lo: Arg, hi: Arg): E => { const a = lift(x); return node('clamp', a.t, [a, lift(lo), lift(hi)]); };
export const mix = (x: Arg, y: Arg, t: Arg): E => { const a = lift(x), b = lift(y), c = lift(t); if (c.t !== 'f') throw new Error('expr: mix con t vectorial'); return node('mix', a.t !== 'f' ? a.t : b.t, [a, b, c]); };
export const length = (x: E): E => (x.t === 'f' ? abs(x) : un('length', x, 'f'));
export const dot = (x: E, y: E): E => { if (x.t !== y.t) throw new Error('expr: dot de tipos distintos'); return node('dot', 'f', [x, y]); };
/** value of a stored sampled grid at p (see gridstore) */
export const gridAt = (id: string, p: E): E => { if (p.t !== 'v3') throw new Error('gridAt necesita un vec3'); return node('grid', 'f', [p], undefined, id); };
export const vec2 = (x: Arg, y: Arg): E => node('vec', 'v2', [lift(x), lift(y)]);
export const vec3 = (x: Arg, y: Arg, z: Arg): E => node('vec', 'v3', [lift(x), lift(y), lift(z)]);
/** swizzle: 'x', 'xz', 'yzx'… */
export const swz = (x: E, s: string): E => {
  if (x.t === 'f') throw new Error('expr: swizzle de escalar');
  if (x.op === 'vec' && s.length === 1) return x.a['xyz'.indexOf(s)];   // vec3(a,b,c).y → b
  return node('swz', VT(s.length), [x], undefined, s);
};
export const X = (v: E) => swz(v, 'x'), Y = (v: E) => swz(v, 'y'), Z = (v: E) => swz(v, 'z');

// derived helpers (written in terms of the primitives, so both backends get them for free)
export const maxc = (v: E) => (v.t === 'v3' ? max(max(X(v), Y(v)), Z(v)) : max(X(v), Y(v)));
export const minc = (v: E) => (v.t === 'v3' ? min(min(X(v), Y(v)), Z(v)) : min(X(v), Y(v)));
/** polynomial smooth min (Quilez) */
export const smin = (a: Arg, b: Arg, k: number): E => { if (k <= 0) return min(a, b); const h = clamp(add(0.5, div(mul(0.5, sub(b, a)), k)), 0, 1); return sub(mix(b, a, h), mul(k, mul(h, sub(1, h)))); };
export const smax = (a: Arg, b: Arg, k: number): E => neg(smin(neg(lift(a)), neg(lift(b)), k));

/* --------------------------------------------------------------------------------------------- */
/* emitters                                                                                      */
/* --------------------------------------------------------------------------------------------- */
function order(root: E) {
  const refs = new Map<number, number>(), seq: E[] = [];
  const seen = new Set<number>();
  const visit = (e: E) => {
    refs.set(e.id, (refs.get(e.id) ?? 0) + 1);
    if (seen.has(e.id)) return;
    seen.add(e.id);
    for (const c of e.a) visit(c);
    seq.push(e);
  };
  visit(root);
  return { refs, seq };
}
const glNum = (v: number) => { if (!isFinite(v)) return v > 0 ? '1e30' : '-1e30'; const s = String(+v.toPrecision(9)); return /[.e]/.test(s) ? s : s + '.'; };
const GT: Record<ET, string> = { f: 'float', v2: 'vec2', v3: 'vec3' };

/** GLSL function `float name(vec3 p[, float time])` for a float-valued expression */
export function toGLSL(root: E, name: string): string {
  const { refs, seq } = order(root);
  const names = new Map<number, string>(), lines: string[] = [];
  const gridIndex = new Map<string, number>();
  for (const e of seq) if (e.op === 'grid' && !gridIndex.has(e.s!)) gridIndex.set(e.s!, gridIndex.size);
  const usesTime = seq.some(e => e.op === 'in' && e.s === 'time');
  const ref = (e: E): string => names.get(e.id) ?? expr(e);
  let curT: ET = 'f';
  // a scalar operand next to a vector one becomes vecN(x) where GLSL has no scalar overload
  const wide = (x: E, code: string) => (x.t === 'f' && curT !== 'f' ? `${GT[curT]}(${code})` : code);
  const expr = (e: E): string => {
    const [a, b, c] = e.a.map(ref);
    curT = e.t;
    switch (e.op) {
      case 'num': return e.v! < 0 ? `(${glNum(e.v!)})` : glNum(e.v!);   // (-1.): never 'a--1.'
      case 'in': return e.s!;
      case 'add': return `(${a}+${b})`; case 'sub': return `(${a}-${b})`; case 'mul': return `(${a}*${b})`; case 'div': return `(${a}/${b})`;
      case 'neg': return `(-${a})`;
      case 'atan2': return `atan(${a},${b})`;
      case 'vec': return `${GT[e.t]}(${e.a.map(ref).join(',')})`;
      case 'swz': return `${a}.${e.s}`;
      case 'clamp': case 'mix': return `${e.op}(${a},${e.op === 'mix' ? wide(e.a[1], b) : b},${c})`.replace(`${e.op}(${a},`, `${e.op}(${wide(e.a[0], a)},`);
      case 'pow': return `pow(${wide(e.a[0], a)},${wide(e.a[1], b)})`;
      case 'grid': return `sxgf${gridIndex.get(e.s!)}(${a})`;
      case 'min': case 'max': case 'mod': case 'step': case 'dot':
        // GLSL wants the vector first for min/max/mod with a scalar
        if ((e.op === 'min' || e.op === 'max') && e.a[0].t === 'f' && e.a[1].t !== 'f') return `${e.op}(${b},${a})`;
        if (e.op === 'mod' && e.a[0].t === 'f' && e.a[1].t !== 'f') return `mod(${GT[e.t]}(${a}),${b})`;
        if (e.op === 'step' && e.a[0].t !== 'f' && e.a[1].t === 'f') return `step(${a},${GT[e.t]}(${b}))`;
        return `${e.op}(${a},${b})`;
      default: return `${e.op}(${a})`;   // abs floor fract sin cos sqrt exp sign length
    }
  };
  let k = 0;
  for (const e of seq) {
    if (e === root || e.op === 'num' || e.op === 'in' || (refs.get(e.id) ?? 0) < 2) continue;
    const n = `e${k++}`;
    lines.push(`  ${GT[e.t]} ${n}=${expr(e)};`);
    names.set(e.id, n);
  }
  if (root.t === 'v2') throw new Error('toGLSL: raíz vec2 no soportada');
  const gridCode = [...gridIndex].map(([id, k]) => gridGLSL(id, k)).join('\n');
  return `${gridCode}${gridCode ? '\n' : ''}${GT[root.t]} ${name}(vec3 p${usesTime ? ',float time' : ''}){\n${lines.join('\n')}\n  return ${expr(root)};\n}`;
}

/** compiled CPU evaluator: (x, y, z, time) → value */
export type FieldFn = (x: number, y: number, z: number, t?: number) => number;
const H = {
  fr: (x: number) => x - Math.floor(x),
  md: (a: number, b: number) => a - b * Math.floor(a / b),
  mx: (a: number, b: number, t: number) => a + (b - a) * t,
  cl: (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x),
  st: (e: number, x: number) => (x < e ? 0 : 1),
};
let lastGridRefs: string[] = [];
/** grids read by the last toJSSource call, in GR[] order */
export const jsGridRefs = () => lastGridRefs;
export function toJSSource(root: E): string {
  if (root.t === 'v2') throw new Error('toJS: raíz vec2 no soportada');
  const { refs, seq } = order(root);
  const comps = new Map<number, string[]>(), lines: string[] = [];
  const gridRefs: string[] = [];
  let k = 0;
  const C = (e: E) => comps.get(e.id)!;
  const each = (e: E, f: (i: number) => string) => Array.from({ length: DIM[e.t] }, (_, i) => f(i));
  const pick = (e: E, i: number) => { const c = C(e); return c.length === 1 ? c[0] : c[i]; };   // scalar broadcast
  const js = (e: E): string[] => {
    const A = e.a;
    switch (e.op) {
      case 'num': { const t = glNum(e.v!).replace(/\.$/, ''); return [e.v! < 0 ? `(${t})` : t]; }
      case 'in': return e.s === 'p' ? ['p0', 'p1', 'p2'] : e.s === 'time' ? ['tm'] : (() => { throw new Error('input desconocido ' + e.s); })();
      case 'add': return each(e, i => `(${pick(A[0], i)}+${pick(A[1], i)})`);
      case 'sub': return each(e, i => `(${pick(A[0], i)}-${pick(A[1], i)})`);
      case 'mul': return each(e, i => `(${pick(A[0], i)}*${pick(A[1], i)})`);
      case 'div': return each(e, i => `(${pick(A[0], i)}/${pick(A[1], i)})`);
      case 'neg': return each(e, i => `(-${pick(A[0], i)})`);
      case 'abs': return each(e, i => `Math.abs(${pick(A[0], i)})`);
      case 'floor': return each(e, i => `Math.floor(${pick(A[0], i)})`);
      case 'fract': return each(e, i => `fr(${pick(A[0], i)})`);
      case 'sin': return each(e, i => `Math.sin(${pick(A[0], i)})`);
      case 'cos': return each(e, i => `Math.cos(${pick(A[0], i)})`);
      case 'sqrt': return each(e, i => `Math.sqrt(${pick(A[0], i)})`);
      case 'exp': return each(e, i => `Math.exp(${pick(A[0], i)})`);
      case 'log': return each(e, i => `Math.log(${pick(A[0], i)})`);
      case 'acos': return each(e, i => `Math.acos(${pick(A[0], i)})`);
      case 'asin': return each(e, i => `Math.asin(${pick(A[0], i)})`);
      case 'sign': return each(e, i => `Math.sign(${pick(A[0], i)})`);
      case 'min': return each(e, i => `Math.min(${pick(A[0], i)},${pick(A[1], i)})`);
      case 'max': return each(e, i => `Math.max(${pick(A[0], i)},${pick(A[1], i)})`);
      case 'mod': return each(e, i => `md(${pick(A[0], i)},${pick(A[1], i)})`);
      case 'step': return each(e, i => `st(${pick(A[0], i)},${pick(A[1], i)})`);
      case 'pow': return each(e, i => `Math.pow(${pick(A[0], i)},${pick(A[1], i)})`);
      case 'atan2': return each(e, i => `Math.atan2(${pick(A[0], i)},${pick(A[1], i)})`);
      case 'clamp': return each(e, i => `cl(${pick(A[0], i)},${pick(A[1], i)},${pick(A[2], i)})`);
      case 'mix': return each(e, i => `mx(${pick(A[0], i)},${pick(A[1], i)},${C(A[2])[0]})`);
      case 'length': { const c = C(A[0]); return [`Math.sqrt(${c.map(x => `${x}*${x}`).join('+')})`]; }
      case 'dot': { const a = C(A[0]), b = C(A[1]); return [`(${a.map((x, i) => `${x}*${b[i]}`).join('+')})`]; }
      case 'vec': return A.map(x => C(x)[0]);
      case 'swz': { const c = C(A[0]); return [...e.s!].map(ch => c['xyz'.indexOf(ch)]); }
      case 'grid': { const c = C(A[0]); if (!gridRefs.includes(e.s!)) gridRefs.push(e.s!); return [`GR[${gridRefs.indexOf(e.s!)}](${c[0]},${c[1]},${c[2]})`]; }
    }
    throw new Error('op desconocida ' + e.op);
  };
  // operands of length/dot are read component-twice: make them temporaries too
  const twice = new Set<number>();
  for (const e of seq) if (e.op === 'length' || e.op === 'dot') for (const c of e.a) twice.add(c.id);
  for (const e of seq) {
    const c = js(e);
    const simple = e.op === 'num' || e.op === 'in' || e.op === 'swz' || e.op === 'vec';
    if (e !== root && !simple && ((refs.get(e.id) ?? 0) > 1 || twice.has(e.id))) {
      const nm = c.map((x, i) => { const n = `t${k}_${i}`; lines.push(`const ${n}=${x};`); return n; });
      k++;
      comps.set(e.id, nm);
    } else comps.set(e.id, c);
  }
  lastGridRefs = gridRefs;
  if (root.t === 'v3') { const c = C(root); return `${lines.join('\n')}\nout[0]=${c[0]};out[1]=${c[1]};out[2]=${c[2]};return out;`; }
  return `${lines.join('\n')}\nreturn ${C(root)[0]};`;
}
/** compiled CPU evaluator of a vector field: writes into (and returns) `out` */
export type VecFn = (x: number, y: number, z: number, t: number, out: Float64Array) => Float64Array;
export function toJSVec(root: E): VecFn {
  if (root.t !== 'v3') throw new Error('toJSVec: la raíz debe ser vec3');
  const body = toJSSource(root);
  // eslint-disable-next-line no-new-func
  const GR = jsGridRefs().map(gridSampler);
  return new Function('H', 'GR', `const {fr,md,mx,cl,st}=H;return function(p0,p1,p2,tm,out){tm=tm||0;\n${body}\n};`)(H, GR) as VecFn;
}
/** ids of the grids an expression reads, in the order of its GLSL uniforms sxg0, sxg1… */
export const glslGridIds = (root: E): string[] => { const ids: string[] = []; for (const e of order(root).seq) if (e.op === 'grid' && !ids.includes(e.s!)) ids.push(e.s!); return ids; };
/** does the expression read `time`? */
export const usesTime = (root: E) => order(root).seq.some(e => e.op === 'in' && e.s === 'time');
export function toJS(root: E): FieldFn {
  if (root.t !== 'f') throw new Error('toJS: la raíz debe ser escalar');
  const body = toJSSource(root);
  // eslint-disable-next-line no-new-func
  const GR = jsGridRefs().map(gridSampler);
  return new Function('H', 'GR', `const {fr,md,mx,cl,st}=H;return function(p0,p1,p2,tm){tm=tm||0;\n${body}\n};`)(H, GR) as FieldFn;
}
/** number of distinct nodes: a rough complexity measure */
export const exprSize = (root: E) => order(root).seq.length;
