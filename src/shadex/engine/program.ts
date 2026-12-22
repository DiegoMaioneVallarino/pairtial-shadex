/**
 * Procedural form programs: a small tree of engine field operators (the same ones the geometry lab uses)
 * that the shader compiles to GLSL, one function per program. A program is plain JSON
 * `{ op, p?, k? }` (operator id, parameters, children in input order), so it travels inside the scene IR,
 * share links and saved files, and can be opened in the lab as a node graph.
 *
 * `randomProgram` is the grammar behind the wand: primitives, journey geometries clipped by a solid,
 * domain warps (twist, bend, polar repetition, folds, mirrors, grids, spins), deformations (animated noise,
 * waves, shells, onion layers) and combinations (smooth unions, carving, intersections, morphs and pulses
 * in time). Every candidate is measured on the CPU (bounds, Lipschitz factor, occupancy, cost) before it
 * is accepted, so the tracer gets a framing and a safe step and the generator can reject empty, huge or
 * too-expensive results.
 */
import { P, TIME, toGLSL, toJS, usesTime, type E } from './expr';
import { getOp, resolveParams, type ParamValues } from './registry';
import type { FieldValue, Value } from './types';
import type { GraphDoc, GNode } from './graph';
import { VIAJE_GEOS } from './ops/fields';
import './ops/fields';
import './ops/noise';
import './ops/shapes';
import './ops/escena';
import './ops/escena2';
import './ops/escena3';

export interface ProgNode { op: string; p?: ParamValues; k?: ProgNode[] }

export const parseProgram = (s: string | undefined): ProgNode | null => {
  if (!s) return null;
  try { const v = JSON.parse(s); return v && typeof v.op === 'string' ? v : null; } catch { return null; }
};
export const DEFAULT_PROGRAM: ProgNode = {
  op: 'dom.girar', p: { eje: 'y', velocidad: 0.4 }, k: [{
    op: 'comb.union', p: { suavidad: 0.25 }, k: [
      { op: 'dom.torcer', p: { vueltas: 1.4 }, k: [{ op: 'sdf.caja', p: { x: 0.45, y: 1.1, z: 0.45, redondeo: 0.08 } }] },
      { op: 'sdf.toro', p: { mayor: 0.8, menor: 0.14 } },
    ],
  }],
};
export const DEFAULT_PROGRAM_TEXT = JSON.stringify(DEFAULT_PROGRAM);

/* building -------------------------------------------------------------------------------------- */
/** cooks the tree synchronously into a field (throws on unknown operators or wrong arity) */
export function buildField(n: ProgNode): FieldValue {
  const op = getOp(n.op);
  if (!op) throw new Error(`programa: operador desconocido ${n.op}`);
  const kids = (n.k ?? []).map(buildField);
  const inputs: Record<string, Value | Value[] | undefined> = {};
  let at = 0;
  for (const inp of op.inputs) {
    if (inp.multi) { inputs[inp.key] = kids.slice(at); at = kids.length; }
    else if (at < kids.length) inputs[inp.key] = kids[at++];
    else if (!inp.optional) throw new Error(`programa: a ${n.op} le falta la entrada ${inp.key}`);
  }
  const v = op.cook({ seed: 'forma' }, inputs, resolveParams(op, n.p ?? {}));
  if (v instanceof Promise || !v || ((v as FieldValue).kind !== 'field' && (v as Value).kind !== 'vfield')) throw new Error(`programa: ${n.op} no da un campo`);
  return v as FieldValue;
}
export const countNodes = (n: ProgNode): number => 1 + (n.k ?? []).reduce((s, c) => s + countNodes(c), 0);

/** stable short hash of a program (names its GLSL function) */
export function programHash(text: string): string {
  let h1 = 0x811c9dc5, h2 = 0x1234567;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619); h2 = Math.imul(h2 ^ c, 2246822519) ^ (h2 >>> 13); }
  return ((h1 >>> 0).toString(36) + (h2 >>> 0).toString(36)).slice(0, 10);
}

/* measuring ------------------------------------------------------------------------------------- */
export interface ProgramInfo {
  /** radius (program units) that holds the solid over the sampled times */
  radius: number;
  /** estimated Lipschitz bound of the field: the tracer divides its steps by it */
  lip: number;
  /** share of the bounding sphere that is solid */
  fill: number;
  /** 64-bit occupancy signature (4×4×4 cells), for novelty checks */
  sig: number[];
  animated: boolean;
  /** GLSL size proxy (characters of the generated function) */
  cost: number;
  /** centre of mass of the solid samples (program units) */
  centre: [number, number, number];
}
const TIMES = [0, 2.7];
export function measureProgram(n: ProgNode, maxCost = Infinity): ProgramInfo | null {
  let f: FieldValue, code = '';
  try { f = buildField(n); } catch { return null; }
  const root = f.at(P);
  try { code = toGLSL(root, 'f'); } catch { return null; }
  if (code.length > maxCost) return null;
  const fn = toJS(root), animated = usesTime(root);
  const E0 = Math.min(Math.max(f.extent, 0.5), 8);
  const N = 18, h = (2 * E0) / N;
  let rmax = 0, inside = 0, cx = 0, cy = 0, cz = 0;
  const grads: number[] = [];
  const times = animated ? TIMES : [0];
  for (const t of times) {
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) for (let k = 0; k < N; k++) {
      const x = -E0 + (i + 0.5) * h, y = -E0 + (j + 0.5) * h, z = -E0 + (k + 0.5) * h;
      const d = fn(x, y, z, t);
      if (!isFinite(d)) return null;
      if (d < 0) { inside++; cx += x; cy += y; cz += z; rmax = Math.max(rmax, Math.hypot(x, y, z)); }
      if (Math.abs(d) < h * 1.5 && grads.length < 500) {
        const e = h * 0.25;
        const gx = (fn(x + e, y, z, t) - fn(x - e, y, z, t)) / (2 * e), gy = (fn(x, y + e, z, t) - fn(x, y - e, z, t)) / (2 * e), gz = (fn(x, y, z + e, t) - fn(x, y, z - e, t)) / (2 * e);
        const g = Math.hypot(gx, gy, gz);
        if (isFinite(g)) grads.push(g);
      }
    }
  }
  if (!inside) return null;
  grads.sort((a, b) => a - b);
  const lip = Math.min(6, Math.max(1, (grads[Math.floor(grads.length * 0.97)] ?? 1) * 1.1));
  const radius = Math.min(rmax + h * 1.2, E0 * 1.75);
  // signature: occupancy of a 4×4×4 grid laid over the form's own bounds (8³ samples, 2³ per cell)
  const M = 8, occ = new Array(64).fill(0), R = radius / Math.sqrt(2);
  for (let i = 0; i < M; i++) for (let j = 0; j < M; j++) for (let k = 0; k < M; k++) {
    const x = -R + (i + 0.5) * (2 * R / M), y = -R + (j + 0.5) * (2 * R / M), z = -R + (k + 0.5) * (2 * R / M);
    if (fn(x, y, z, 0) < 0) occ[(i >> 1) * 16 + (j >> 1) * 4 + (k >> 1)]++;
  }
  const sig = occ.map(c => (c >= 2 ? 1 : 0));
  const sphereVox = (4 / 3) * Math.PI * Math.pow(radius / h, 3);
  return { radius, lip, fill: inside / times.length / Math.max(sphereVox, 1), sig, animated, cost: code.length, centre: [cx / inside, cy / inside, cz / inside] };
}

/** GLSL for one program: `float <name>(vec3 p, float time)` (time is always in the signature) */
export function programGLSL(n: ProgNode, name: string): { code: string; animated: boolean } {
  const f = buildField(n);
  const root = f.at(P);
  const animated = usesTime(root);
  let code = toGLSL(root, name);
  if (!animated) code = code.replace(`${name}(vec3 p)`, `${name}(vec3 p,float time)`);
  return { code, animated };
}

const costCache = new Map<string, number>();
/** size of the GLSL of a program (characters): what the cost model reads */
export function programCost(text: string | undefined): number {
  const key = text ?? '';
  let c = costCache.get(key);
  if (c !== undefined) return c;
  try { c = toGLSL(buildField(parseProgram(text) ?? DEFAULT_PROGRAM).at(P), 'f').length; } catch { c = 1000; }
  if (costCache.size > 256) costCache.clear();
  costCache.set(key, c);
  return c;
}

/* lab ------------------------------------------------------------------------------------------- */
/** the same program as a node graph of the geometry lab, ending in a coloured mesh */
export function programToGraph(n: ProgNode, name: string, palette: string[], resolution = 128): GraphDoc {
  const nodes: GNode[] = [];
  let next = 0;
  const walk = (m: ProgNode): string => {
    const op = getOp(m.op)!;
    const kids = (m.k ?? []).map(walk);
    const id = `${m.op.split('.').pop()}${next++}`;
    const inputs: Record<string, { node: string } | { node: string }[]> = {};
    let at = 0;
    for (const inp of op.inputs) {
      if (inp.multi) { inputs[inp.key] = kids.slice(at).map(node => ({ node })); at = kids.length; }
      else if (at < kids.length) inputs[inp.key] = { node: kids[at++] };
    }
    nodes.push({ id, op: m.op, params: { ...(m.p ?? {}) }, ...(kids.length ? { inputs } : {}) });
    return id;
  };
  const top = walk(n);
  nodes.push(
    { id: 'superficie', op: 'malla.superficie', params: { resolucion: resolution }, inputs: { campo: { node: top } } },
    { id: 'suavizar', op: 'malla.suavizar', params: { pasadas: 1 }, inputs: { malla: { node: 'superficie' } } },
    { id: 'color', op: 'malla.color', params: { modo: 'Oclusión', paleta: palette }, inputs: { malla: { node: 'suavizar' } } },
    { id: 'material', op: 'malla.material', params: { metalico: 0.1, rugosidad: 0.4 }, inputs: { malla: { node: 'color' } } },
  );
  return { format: 'shadex-graph', v: 1, name, seed: 'forma', nodes, output: 'material' };
}

/* the grammar ----------------------------------------------------------------------------------- */
interface Rand { f: () => number; range: (a: number, b: number) => number; int: (a: number, b: number) => number; pick: <T>(a: readonly T[]) => T; chance: (p: number) => boolean; sgn: () => number }
const randOf = (f: () => number): Rand => ({
  f,
  range: (a, b) => a + (b - a) * f(),
  int: (a, b) => a + Math.floor(f() * (b - a + 1)),
  pick: a => a[Math.floor(f() * a.length) % a.length],
  chance: p => f() < p,
  sgn: () => (f() < 0.5 ? -1 : 1),
});
const r3 = (x: number) => Math.round(x * 1000) / 1000;
const node = (op: string, p: ParamValues = {}, k: ProgNode[] = []): ProgNode => {
  const q: ParamValues = {};
  for (const [key, v] of Object.entries(p)) q[key] = typeof v === 'number' ? r3(v) : v;
  return k.length ? { op, p: q, k } : { op, p: q };
};
const wpick = <T>(R: Rand, items: [T, number][]): T => {
  let s = 0; for (const [, w] of items) s += w;
  let x = R.f() * s;
  for (const [it, w] of items) { x -= w; if (x <= 0) return it; }
  return items[items.length - 1][0];
};

// journey geometries that read well clipped to a solid
const JOURNEY = VIAJE_GEOS.filter(g => !['Mar', 'Pasillo abstracto'].includes(g));

function leaf(R: Rand): ProgNode {
  const kind = wpick(R, [
    ['esfera', 1], ['caja', 1.4], ['toro', 1.3], ['cilindro', 1], ['octaedro', 0.9], ['capsula', 1], ['cono', 1], ['prisma', 1.1],
    ['eslabon', 0.9], ['cruz', 0.9], ['super', 1.4], ['giroide', 1.1], ['menger', 0.7], ['viaje', 2.2], ['celulas', 0.9],
  ] as [string, number][]);
  switch (kind) {
    case 'esfera': return node('sdf.esfera', { radio: R.range(0.65, 1) });
    case 'caja': return node('sdf.caja', { x: R.range(0.5, 1.6), y: R.range(0.5, 1.6), z: R.range(0.5, 1.6), redondeo: R.chance(0.5) ? R.range(0, 0.25) : 0 });
    case 'toro': return node('sdf.toro', { mayor: R.range(0.55, 0.9), menor: R.range(0.08, 0.35) });
    case 'cilindro': return node('sdf.cilindro', { radio: R.range(0.25, 0.7), alto: R.range(0.6, 2) });
    case 'octaedro': return node('sdf.octaedro', { tamano: R.range(0.8, 1.3) });
    case 'capsula': return node('sdf.capsula', { radio: R.range(0.15, 0.45), alto: R.range(0.5, 1.4) });
    case 'cono': return node('sdf.cono', { alto: R.range(0.8, 1.8), abajo: R.range(0.3, 0.8), arriba: R.chance(0.4) ? 0 : R.range(0.05, 0.5) });
    case 'prisma': return node('sdf.prismaHex', { radio: R.range(0.4, 0.8), largo: R.range(0.15, 0.9) });
    case 'eslabon': return node('sdf.eslabon', { largo: R.range(0.1, 0.5), radio: R.range(0.3, 0.55), grosor: R.range(0.07, 0.2) });
    case 'cruz': return node('sdf.cruz', { largo: R.range(0.7, 1.1), grosor: R.range(0.1, 0.3) });
    case 'super': return node('sdf.superelipsoide', { radio: R.range(0.7, 0.95), forma: R.pick([0.8, 1.2, 1.6, 3, 4, 6, 9]) * R.range(0.9, 1.1) });
    case 'giroide': return node('comb.interseccion', { suavidad: R.range(0, 0.06) }, [node('sdf.giroide', { escala: R.range(0.9, 2.6), grosor: R.range(0.08, 0.3), extension: 3 }), clipper(R)]);
    case 'menger': return node('sdf.menger', { iteraciones: R.int(2, 3), tamano: R.range(0.8, 1.1) });
    case 'celulas': return node('def.desplazar', { amplitud: -R.range(0.08, 0.2) }, [clipper(R), node('campo.worley', { frecuencia: R.range(2, 5), modo: 'Bordes (F2 − F1)', evolucion: R.chance(0.5) ? R.range(0.1, 0.5) : 0, desfase: R.range(0, 50) })]);
    default: {
      const g = R.pick(JOURNEY);
      return node('comb.interseccion', { suavidad: R.range(0, 0.05) }, [
        node('viaje.geometria', { geoA: g, escala: R.range(0.25, 0.7), repetir: true, size: R.range(0.15, 0.4), radius: R.range(0.06, 0.25), planes: R.f(), sfM: R.int(3, 9), sfN: R.range(0.5, 3),
          pliegue: R.chance(0.3) ? R.int(1, 2) : 0, forma: R.range(0.4, 0.7), desorden: R.f() * 0.6, animacion: R.chance(0.4) ? R.range(0.2, 1) : 0 }),
        clipper(R),
      ]);
    }
  }
}
/** a simple solid to clip infinite patterns with */
function clipper(R: Rand): ProgNode {
  return wpick(R, [
    [() => node('sdf.esfera', { radio: R.range(0.85, 1.1) }), 2],
    [() => node('sdf.caja', { x: R.range(0.8, 1.5), y: R.range(0.8, 1.5), z: R.range(0.8, 1.5), redondeo: R.range(0, 0.2) }), 1.5],
    [() => node('sdf.toro', { mayor: R.range(0.7, 0.9), menor: R.range(0.25, 0.4) }), 0.8],
    [() => node('sdf.cilindro', { radio: R.range(0.6, 0.9), alto: R.range(1, 2) }), 0.8],
    [() => node('sdf.octaedro', { tamano: R.range(1.1, 1.5) }), 0.6],
    [() => node('sdf.superelipsoide', { radio: R.range(0.85, 1), forma: R.pick([1.2, 3, 6]) }), 0.6],
  ] as [() => ProgNode, number][])();
}
const noiseField = (R: Rand): ProgNode => wpick(R, [
  [() => node('campo.perlin', { frecuencia: R.range(1, 5), octavas: R.int(1, 4), evolucion: R.chance(0.6) ? R.range(0.1, 0.8) : 0, desfase: R.range(0, 80), estilo: R.pick(['Suave', 'Crestas']) }), 1],
  [() => node('campo.simplex', { frecuencia: R.range(1, 5), octavas: R.int(1, 3), evolucion: R.chance(0.6) ? R.range(0.1, 0.8) : 0, desfase: R.range(0, 80), estilo: R.pick(['Suave', 'Crestas']) }), 1],
  [() => node('campo.worley', { frecuencia: R.range(1.5, 6), modo: R.pick(['Distancia (F1)', 'Bordes (F2 − F1)', 'Celdas planas']), evolucion: R.chance(0.5) ? R.range(0.1, 0.6) : 0, desfase: R.range(0, 80) }), 1],
] as [() => ProgNode, number][])();

function unary(R: Rand, d: number): ProgNode {
  const kind = wpick(R, [
    ['torcer', 1.3], ['doblar', 1], ['polar', 1.4], ['repetir', 0.6], ['espejo', 1], ['plegar', 0.8], ['rotar', 0.8], ['girar', 1.2], ['estirar', 0.8],
    ['ondular', 1], ['flotar', 0.4], ['ruido', 1.4], ['ondas', 0.8], ['vaciar', 0.8], ['capas', 0.6], ['inflar', 0.4],
  ] as [string, number][]);
  const sub = () => gen(R, d - 1);
  switch (kind) {
    case 'torcer': return node('dom.torcer', { vueltas: R.sgn() * R.range(0.5, 3) }, [sub()]);
    case 'doblar': return node('dom.doblar', { curvatura: R.sgn() * R.range(0.3, 1.4) }, [sub()]);
    case 'polar': {
      const c = R.int(3, 12), rad = R.range(0.35, 0.8);
      return node('dom.polar', { copias: c, radio: rad }, [node('dom.escalar', { s: R.range(0.22, 0.45) * Math.min(1, 6 / c + 0.3) }, [sub()])]);
    }
    case 'repetir': { const per = R.range(0.6, 1); return node('dom.repetir', { periodo: per, nx: R.int(0, 1), ny: R.int(0, 1), nz: R.int(0, 1) }, [node('dom.escalar', { s: per * R.range(0.3, 0.45) }, [sub()])]); }
    case 'espejo': return node('dom.espejo', { x: R.chance(0.7), y: R.chance(0.4), z: R.chance(0.5), desfase: R.range(0, 0.4) }, [node('dom.escalar', { s: R.range(0.55, 0.8) }, [sub()])]);
    case 'plegar': return node('dom.plegar', { iteraciones: R.int(1, 3), forma: R.range(0.4, 0.75) }, [sub()]);
    case 'rotar': return node('dom.rotar', { x: R.range(-90, 90), y: R.range(-90, 90), z: R.range(-90, 90) }, [sub()]);
    case 'girar': return node('dom.girar', { eje: R.pick(['x', 'y', 'z']), velocidad: R.sgn() * R.range(0.15, 1.1), angulo: R.range(0, 6.28) }, [sub()]);
    case 'estirar': return node('dom.estirar', { x: R.range(0.6, 1.5), y: R.range(0.6, 1.6), z: R.range(0.6, 1.5) }, [sub()]);
    case 'ondular': return node('dom.ondular', { amplitud: R.range(0.03, 0.12), frecuencia: R.range(1.5, 6), velocidad: R.sgn() * R.range(0.3, 2) }, [sub()]);
    case 'flotar': return node('dom.flotar', { eje: R.pick(['x', 'y', 'z']), amplitud: R.range(0.05, 0.2), velocidad: R.range(0.5, 2), fase: R.range(0, 6.28) }, [sub()]);
    case 'ruido': return node('def.desplazar', { amplitud: R.sgn() * R.range(0.04, 0.16) }, [sub(), noiseField(R)]);
    case 'ondas': return node('def.ondas', { amplitud: R.sgn() * R.range(0.015, 0.06), frecuencia: R.range(4, 18) }, [sub()]);
    case 'vaciar': return cut(R, node('def.cascara', { grosor: R.range(0.02, 0.08) }, [sub()]));
    case 'capas': return cut(R, node('def.capas', { capas: R.int(2, 4), grosor: R.range(0.025, 0.07) }, [sub()]));
    default: return node('def.redondear', { r: R.range(0.03, 0.12) }, [sub()]);
  }
}
/** opens a hollow solid so its inside shows: a slab, a wedge or a ball takes a bite out of it */
function cut(R: Rand, shell: ProgNode): ProgNode {
  const cutter = wpick(R, [
    [() => node('dom.mover', { x: R.range(0.6, 1.2), y: R.range(-0.3, 0.6), z: -R.range(0.6, 1.2) }, [node('sdf.caja', { x: 1.2, y: 1.2, z: 1.2 })]), 1],
    [() => node('dom.mover', { y: R.range(0.2, 0.6) }, [node('sdf.caja', { x: 3, y: 0.6, z: 3 })]), 1],
    [() => node('dom.mover', { x: R.range(-0.4, 0.4), y: R.range(0.3, 0.7), z: -R.range(0.5, 1) }, [node('sdf.esfera', { radio: R.range(0.5, 0.9) })]), 1],
    [() => node('dom.repetir', { periodo: 0.5, nx: 3, ny: 3, nz: 0 }, [node('sdf.cilindro', { radio: R.range(0.08, 0.18), alto: 6 })]), 0.6],
  ] as [() => ProgNode, number][])();
  return node('comb.resta', { suavidad: R.range(0, 0.03) }, [shell, cutter]);
}
function binary(R: Rand, d: number): ProgNode {
  const kind = wpick(R, [['union', 1.6], ['resta', 1.3], ['interseccion', 0.8], ['mezcla', 0.6], ['pulso', 0.9]] as [string, number][]);
  const a = gen(R, d - 1);
  const moved = (n: ProgNode, s: number) => node('dom.mover', { x: R.range(-0.6, 0.6) * s, y: R.range(-0.6, 0.6) * s, z: R.range(-0.6, 0.6) * s }, [node('dom.escalar', { s: R.range(0.5, 0.85) }, [n])]);
  switch (kind) {
    case 'union': return node('comb.union', { suavidad: R.chance(0.7) ? R.range(0.05, 0.4) : 0 }, [moved(a, 0.8), moved(gen(R, d - 1), 0.8)]);
    case 'resta': return node('comb.resta', { suavidad: R.chance(0.6) ? R.range(0.02, 0.15) : 0 }, [a, wpick(R, [
      [() => moved(gen(R, d - 2), 1), 1.2],
      [() => node('dom.polar', { copias: R.int(3, 10), radio: R.range(0.6, 1) }, [node('sdf.cilindro', { radio: R.range(0.1, 0.3), alto: 4 })]), 1],
      [() => node('dom.repetir', { periodo: R.range(0.35, 0.7), nx: 4, ny: 4, nz: 4 }, [node('sdf.esfera', { radio: R.range(0.1, 0.22) })]), 0.8],
      [() => node('dom.rotar', { x: R.range(-60, 60), z: R.range(-60, 60) }, [node('dom.repetir', { periodo: R.range(0.25, 0.5), nx: 0, ny: 6, nz: 0 }, [node('sdf.caja', { x: 4, y: R.range(0.03, 0.1), z: 4 })])]), 0.9],
    ] as [() => ProgNode, number][])()]);
    case 'interseccion': return node('comb.interseccion', { suavidad: R.range(0, 0.15) }, [a, R.chance(0.5) ? clipper(R) : gen(R, d - 1)]);
    case 'mezcla': return node('comb.mezcla', { t: R.range(0.3, 0.7) }, [a, gen(R, d - 1)]);
    default: return node('comb.pulso', { velocidad: R.range(0.25, 1.2), fase: R.range(0, 6.28) }, [a, gen(R, d - 1)]);
  }
}
function gen(R: Rand, d: number): ProgNode {
  if (d <= 0) return leaf(R);
  const k = wpick(R, [['leaf', 0.12 + 0.1 / d], ['unary', 0.55], ['binary', 0.33]] as [string, number][]);
  return k === 'leaf' ? leaf(R) : k === 'unary' ? unary(R, d) : binary(R, d);
}

export interface GeneratedProgram { program: ProgNode; text: string; info: ProgramInfo }
/** a measured random program; `avoid` holds signatures of recent ones to stay away from */
export function randomProgram(rand: () => number, opts: { depth?: [number, number]; maxCost?: number; avoid?: number[][] } = {}): GeneratedProgram {
  const R = randOf(rand);
  const [d0, d1] = opts.depth ?? [2, 4];
  const maxCost = opts.maxCost ?? 14000;
  let best: GeneratedProgram | null = null, bestScore = -1;
  for (let attempt = 0; attempt < 24; attempt++) {
    let prog = gen(R, R.int(d0, d1));
    if (!/dom\.(girar|ondular|flotar)|comb\.pulso|evolucion|animacion/.test(JSON.stringify(prog)) && R.chance(0.55))
      prog = node('dom.girar', { eje: R.pick(['y', 'y', 'x', 'z']), velocidad: R.sgn() * R.range(0.15, 0.6), angulo: R.range(0, 6.28) }, [prog]);
    const n = countNodes(prog);
    if (n < 3 || n > 26) continue;
    let info = measureProgram(prog, maxCost);
    if (info && Math.hypot(...info.centre) > info.radius * 0.06) {
      // centre the solid on its mass so framing, cuts and spins happen around what is there
      const [x, y, z] = info.centre;
      prog = node('dom.mover', { x: -x, y: -y, z: -z }, [prog]);
      info = measureProgram(prog, maxCost);
    }
    if (!info || info.fill < 0.02 || info.fill > 0.92) continue;
    const novelty = opts.avoid?.length ? Math.min(...opts.avoid.map(s => hamming(s, info.sig))) : 64;
    const score = novelty + Math.min(n, 14) * 0.5 - (info.lip - 1) * 2;
    if (score > bestScore) { bestScore = score; best = { program: prog, text: JSON.stringify(prog), info }; }
    if (novelty >= 10 && attempt >= 1) break;
  }
  if (!best) { const info = measureProgram(DEFAULT_PROGRAM)!; return { program: DEFAULT_PROGRAM, text: DEFAULT_PROGRAM_TEXT, info }; }
  return best;
}
export const hamming = (a: number[], b: number[]) => { let s = 0; for (let i = 0; i < Math.min(a.length, b.length); i++) s += a[i] !== b[i] ? 1 : 0; return s; };

/**
 * a relative of a program: numbers nudged by up to ±amount of their range, and with a larger amount
 * one branch may be regrown. Falls back to the original if the result is empty or too expensive.
 */
export function mutateProgram(n: ProgNode, rand: () => number, amount = 0.25): ProgNode {
  const R = randOf(rand);
  const nudge = (m: ProgNode): ProgNode => {
    const op = getOp(m.op);
    const p: ParamValues = { ...(m.p ?? {}) };
    for (const d of op?.params ?? []) {
      if (d.type !== 'number' || typeof p[d.key] !== 'number' || !R.chance(0.7)) continue;
      const lo = d.min ?? -10, hi = d.max ?? 10, v = p[d.key] as number;
      const span = Math.min(hi - lo, Math.max(Math.abs(v), 0.2) * 2);
      let x = Math.min(hi, Math.max(lo, v + span * R.range(-amount, amount) * 0.5));
      if (d.step === 1) x = Math.round(x);
      p[d.key] = r3(x);
    }
    return { ...m, p, ...(m.k ? { k: m.k.map(nudge) } : {}) };
  };
  let out = nudge(n);
  if (amount > 0.3 && R.chance(amount)) {
    // regrow one branch below the top
    const slots: { parent: ProgNode; i: number }[] = [];
    const walk = (m: ProgNode, depth: number) => (m.k ?? []).forEach((c, i) => { if (depth > 0 && getOp(c.op)?.output === 'sdf') slots.push({ parent: m, i }); walk(c, depth + 1); });
    walk(out, 0);
    if (slots.length) { const s = R.pick(slots); s.parent.k![s.i] = gen(R, R.int(1, 2)); }
  }
  const info = measureProgram(out, 16000);
  return info && info.fill >= 0.01 ? out : n;
}

/** the subtree feeding `nodeId` in a lab graph, as a program (inputs in the operator's order) */
export function graphToProgram(doc: GraphDoc, nodeId: string): ProgNode {
  const byId = new Map(doc.nodes.map(n => [n.id, n]));
  const walk = (id: string, depth: number): ProgNode => {
    const g = byId.get(id);
    if (!g || depth > 64) throw new Error(`programa: falta el nodo ${id}`);
    const op = getOp(g.op);
    if (!op) throw new Error(`programa: operador desconocido ${g.op}`);
    const k: ProgNode[] = [];
    for (const inp of op.inputs) {
      const l = g.inputs?.[inp.key];
      for (const x of l === undefined ? [] : Array.isArray(l) ? l : [l]) k.push(walk(x.node, depth + 1));
    }
    const p = { ...(g.params ?? {}) } as ParamValues;
    return k.length ? { op: g.op, p, k } : { op: g.op, p };
  };
  return walk(nodeId, 0);
}

/** numbers nudged by up to ±amount, nothing measured or regrown (for unbounded scene programs) */
export function nudgeProgram(n: ProgNode, rand: () => number, amount = 0.15): ProgNode {
  const op = getOp(n.op);
  const p: ParamValues = { ...(n.p ?? {}) };
  for (const d of op?.params ?? []) {
    const v = p[d.key];
    if (d.type !== 'number' || typeof v !== 'number' || rand() > 0.6 || d.step === 1) continue;
    const lo = d.min ?? -1e9, hi = d.max ?? 1e9;
    p[d.key] = r3(Math.min(hi, Math.max(lo, v * (1 + (rand() * 2 - 1) * amount))));
  }
  return { ...n, p, ...(n.k ? { k: n.k.map(c => nudgeProgram(c, rand, amount)) } : {}) };
}

/** a short human description of a program ("Torcer · Unión de Toro y Cápsula…") */
export function describeProgram(n: ProgNode, depth = 0): string {
  const op = getOp(n.op);
  const label = op?.label ?? n.op;
  if (!n.k?.length || depth > 2) return label;
  return `${label} (${n.k.map(k => describeProgram(k, depth + 1)).join(', ')})`;
}
export type { E };
export const _time = TIME;
