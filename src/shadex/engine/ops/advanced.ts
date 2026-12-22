/**
 * Advanced geometry (Phase IV): mesh ↔ field, booleans (exact and through fields), subdivision,
 * voxel remeshing and relaxation, chamfer, solidify, mesh deformers, attribute transfer, Voronoi
 * fracture and surface reconstruction from points.
 */
import { defineOp, type ParamValues, type Inputs } from '../registry';
import { P as PX, gridAt, add, mul, sub, type E } from '../expr';
import { putGrid } from '../gridstore';
import { meshToSDF, meshExtent } from '../sdfmesh';
import { csg, type BoolOp } from '../csg';
import { catmullClark, loop } from '../subdiv';
import { buildBVH, closestPoint, rayHits } from '../bvh';
import { extractSurface, compileField, compileVField, taubin } from '../mesh';
import { decimate } from '../decimate';
import { facesOf, starts, faceInfo, buildMesh, mergeMeshes, pointNormals, retopo, polys, GROUP, type V3 } from '../geo';
import { prng } from './flow';
import { nump, selp, boolp } from './fields';
import { weldSeamNormals, orientOutward } from './geometry';
import { hex, ramp } from './mesh';
import type { Attribute, FieldValue, GridValue, Mesh, VFieldValue } from '../types';

const n = (p: ParamValues, k: string) => p[k] as number;
const meshIn = (i: Inputs, k = 'malla') => i[k] as Mesh;
const yieldNow = () => new Promise<void>(r => setTimeout(r, 0));

/* mesh → field ----------------------------------------------------------------------------------- */
/** a stored lattice as a field expression (same sampling on CPU and GPU) */
export function gridField(vals: Float32Array, N: number, B: number, sdf: boolean, offset = 0): FieldValue {
  const id = putGrid({ n: N, extent: B, data: vals });
  return { kind: 'field', sdf, extent: B, at: (p: E) => (offset ? sub(gridAt(id, p), offset) : gridAt(id, p)) };
}
defineOp({
  id: 'campo.desdeMalla', label: 'Campo desde malla', family: 'campo',
  hint: 'Distancia con signo a una malla cerrada (o sin signo, con grosor, para superficies abiertas): el modelo entra en el mundo de los campos',
  inputs: [{ key: 'malla', label: 'Malla', type: 'mesh' }], output: 'sdf', backends: ['js', 'glsl'], domain: 'espacio', temporal: 'estático', cost: 'pesado',
  params: [nump('resolucion', 'Resolución', 64, 16, 160, 1), boolp('signo', 'Con signo (malla cerrada)', true), nump('grosor', 'Grosor (sin signo)', 0.03, 0, 2), nump('margen', 'Margen alrededor', 0.15, 0.02, 1)],
  memory: p => (n(p, 'resolucion') + 1) ** 3 * 5,
  cook: async (ctx, i, v) => {
    const m = meshIn(i); if (!m.indices.length) throw new Error('la malla no tiene caras');
    const B = meshExtent(m, n(v, 'margen')), N = Math.round(n(v, 'resolucion'));
    const vals = await meshToSDF(m, { resolution: N, extent: B, signed: !!v.signo, signal: ctx.signal, progress: ctx.progress });
    return gridField(vals, N, B, true, v.signo ? 0 : n(v, 'grosor'));
  },
});
defineOp({
  id: 'campo.desdeRejilla', label: 'Campo desde rejilla', family: 'rejilla', hint: 'Usa una rejilla muestreada como campo en cualquier operador (interpolación trilineal, igual en CPU y GPU)',
  inputs: [{ key: 'rejilla', label: 'Rejilla escalar', type: 'grid' }], output: 'field', backends: ['js', 'glsl'], domain: 'espacio', temporal: 'estático', cost: 'ligero',
  params: [boolp('distancia', 'Es un campo de distancia', false)],
  cook: (_c, i, v) => { const g = i.rejilla as GridValue; if (g.comps !== 1) throw new Error('la rejilla es vectorial'); return gridField(g.data, g.n, g.extent, !!v.distancia || g.sdf); },
});

/* booleans ----------------------------------------------------------------------------------------- */
export const BOOL_OPS = ['Unión', 'Resta (A − B)', 'Intersección'];
defineOp({
  id: 'geo.booleana', label: 'Booleana de mallas', family: 'geometria',
  hint: 'Unión, resta o intersección de dos mallas cerradas. Exacta: conserva las caras (las de B quedan en el grupo «de_b»). Por campo: robusta y con fusión suave, pero rehace la malla',
  inputs: [{ key: 'a', label: 'A', type: 'mesh' }, { key: 'b', label: 'B', type: 'mesh' }], output: 'mesh', backends: ['js'], domain: 'puntos', temporal: 'estático', cost: 'pesado',
  params: [selp('operacion', 'Operación', BOOL_OPS, 'Resta (A − B)'), selp('modo', 'Modo', ['Exacta', 'Por campo']), nump('suavidad', 'Suavidad (por campo)', 0.05, 0, 1), nump('resolucion', 'Resolución (por campo)', 96, 24, 192, 1)],
  cook: async (ctx, i, v) => {
    const A = meshIn(i, 'a'), B = meshIn(i, 'b'), k = BOOL_OPS.indexOf(v.operacion as string);
    if (v.modo === 'Exacta') return csg(A, B, (['union', 'subtract', 'intersect'] as BoolOp[])[k]);
    const ext = Math.max(meshExtent(A, 0.12), meshExtent(B, 0.12)), N = Math.round(n(v, 'resolucion') * 0.75);
    const step = (f: number) => (x: number) => ctx.progress?.(f + x * 0.35);
    const da = await meshToSDF(A, { resolution: N, extent: ext, signed: true, signal: ctx.signal, progress: step(0) });
    const db = await meshToSDF(B, { resolution: N, extent: ext, signed: true, signal: ctx.signal, progress: step(0.35) });
    const s = n(v, 'suavidad'), vals = new Float32Array(da.length);
    const smin = (a: number, b: number) => { if (s <= 0) return Math.min(a, b); const h = Math.min(Math.max(0.5 + (0.5 * (b - a)) / s, 0), 1); return b + (a - b) * h - s * h * (1 - h); };
    for (let q = 0; q < vals.length; q++) { const a = da[q], b = db[q]; vals[q] = k === 0 ? smin(a, b) : k === 1 ? -smin(-a, b) : -smin(-a, -b); }
    // resample the combined field at the requested resolution through the grid sampler
    const f = gridField(vals, N, ext, true), fn = compileField(f), R = Math.round(n(v, 'resolucion')), S = R + 1, h = (2 * ext) / R, fine = new Float32Array(S * S * S);
    for (let z = 0; z < S; z++) { for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) fine[x + S * (y + S * z)] = fn(-ext + x * h, -ext + y * h, -ext + z * h); if ((z & 15) === 15) await yieldNow(); }
    const m = await extractSurface(fine, R, ext, fn, { signal: ctx.signal });
    return { ...m, detail: { ...A.detail, booleana: 'por campo' }, source: f };
  },
});

/* subdivision, remesh, relax ---------------------------------------------------------------------- */
defineOp({
  id: 'geo.subdividir', label: 'Subdividir', family: 'geometria', hint: 'Superficie de subdivisión: Catmull-Clark (cuadriláteros) o Loop (triángulos); las aristas más agudas que el ángulo se mantienen vivas',
  inputs: [{ key: 'malla', label: 'Malla', type: 'mesh' }], output: 'mesh', backends: ['js'], domain: 'puntos', temporal: 'estático', cost: 'medio',
  params: [selp('esquema', 'Esquema', ['Catmull-Clark', 'Loop']), nump('niveles', 'Niveles', 2, 1, 5, 1), nump('pliegue', 'Aristas vivas desde (grados, 0 = ninguna)', 0, 0, 180, 1)],
  warn: p => (n(p, 'niveles') >= 4 ? 'cada nivel multiplica las caras por 4' : null),
  cook: (_c, i, v) => {
    let m = meshIn(i);
    for (let k = 0; k < Math.round(n(v, 'niveles')); k++) { m = v.esquema === 'Loop' ? loop(m, n(v, 'pliegue')) : catmullClark(m, n(v, 'pliegue')); if (m.indices.length > 12e6) throw new Error('demasiadas caras: baja los niveles'); }
    return weldSeamNormals(m);
  },
});
defineOp({
  id: 'geo.remallar', label: 'Remallar (vóxeles)', family: 'geometria', hint: 'Rehace la malla con caras regulares del tamaño elegido, pasando por un campo de distancia; cierra agujeros pequeños y une piezas que se tocan',
  inputs: [{ key: 'malla', label: 'Malla', type: 'mesh' }], output: 'mesh', backends: ['js'], domain: 'puntos', temporal: 'estático', cost: 'pesado',
  params: [nump('resolucion', 'Celdas por eje', 72, 16, 192, 1), nump('reducir', 'Conservar (proporción, 1 = todo)', 1, 0.05, 1, 0.01), nump('suavizar', 'Pasadas de suavizado', 2, 0, 20, 1)],
  cook: async (ctx, i, v) => {
    const src = meshIn(i), B = meshExtent(src, 0.08), N = Math.round(n(v, 'resolucion'));
    const vals = await meshToSDF(src, { resolution: N, extent: B, signed: true, signal: ctx.signal, progress: f => ctx.progress?.(f * 0.8) });
    let m = await extractSurface(vals, N, B, null, { signal: ctx.signal });
    if (n(v, 'suavizar') > 0) m = taubin(m, Math.round(n(v, 'suavizar')));
    if (n(v, 'reducir') < 0.999) m = decimate(m, Math.round((m.indices.length / 3) * n(v, 'reducir')), ctx.signal);
    return { ...m, detail: { ...src.detail, remallado: `${N}³` } };
  },
});
defineOp({
  id: 'geo.relajar', label: 'Relajar sobre la superficie', family: 'geometria', hint: 'Reparte los puntos de forma más regular sin cambiar la forma: suaviza y los devuelve a la superficie original',
  inputs: [{ key: 'malla', label: 'Malla', type: 'mesh' }], output: 'mesh', backends: ['js'], domain: 'puntos', temporal: 'estático', cost: 'medio',
  params: [nump('pasadas', 'Pasadas', 5, 1, 50, 1), nump('fuerza', 'Fuerza', 0.5, 0.05, 1)],
  cook: (_c, i, v) => {
    const m = meshIn(i), P0 = m.points.P.data, bvh = buildBVH(new Float32Array(P0), m.indices.slice());
    const p = facesOf(m), st = starts(p), np = P0.length / 3, nb: Set<number>[] = Array.from({ length: np }, () => new Set());
    for (let f = 0; f < p.counts.length; f++) for (let k = 0; k < p.counts[f]; k++) { const a = p.verts[st[f] + k], b = p.verts[st[f] + (k + 1) % p.counts[f]]; nb[a].add(b); nb[b].add(a); }
    // open borders and UV seam points stay put
    const fixed = new Uint8Array(np), seen = new Map<string, number>();
    for (let i2 = 0; i2 < np; i2++) { const k = `${Math.round(P0[i2 * 3] * 1e5)},${Math.round(P0[i2 * 3 + 1] * 1e5)},${Math.round(P0[i2 * 3 + 2] * 1e5)}`; const j = seen.get(k); if (j !== undefined) { fixed[i2] = 1; fixed[j] = 1; } else seen.set(k, i2); }
    const P = new Float32Array(P0), f = n(v, 'fuerza');
    for (let it = 0; it < Math.round(n(v, 'pasadas')); it++) {
      const Q = new Float32Array(P);
      for (let k = 0; k < np; k++) {
        if (fixed[k] || nb[k].size < 3) continue;
        let x = 0, y = 0, z = 0; for (const j of nb[k]) { x += P[j * 3]; y += P[j * 3 + 1]; z += P[j * 3 + 2]; }
        const c = nb[k].size;
        const tx = P[k * 3] + (x / c - P[k * 3]) * f, ty = P[k * 3 + 1] + (y / c - P[k * 3 + 1]) * f, tz = P[k * 3 + 2] + (z / c - P[k * 3 + 2]) * f;
        const q = closestPoint(bvh, tx, ty, tz);
        Q[k * 3] = q.x; Q[k * 3 + 1] = q.y; Q[k * 3 + 2] = q.z;
      }
      P.set(Q);
    }
    return weldSeamNormals(retopo({ ...m, points: { ...m.points, P: { size: 3, data: P } }, source: undefined, instances: undefined }));
  },
});

/* welded topology helper (bevel, solidify) -------------------------------------------------------- */
function welded(m: Mesh) {
  const P = m.points.P.data, np = P.length / 3, map = new Map<string, number>(), w = new Uint32Array(np), pos: number[] = [];
  for (let i = 0; i < np; i++) { const k = `${Math.round(P[i * 3] * 1e6)},${Math.round(P[i * 3 + 1] * 1e6)},${Math.round(P[i * 3 + 2] * 1e6)}`; let id = map.get(k); if (id === undefined) { id = pos.length / 3; map.set(k, id); pos.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); } w[i] = id; }
  return { w, pos, nv: pos.length / 3 };
}
const cornerValue = (m: Mesh, name: string, point: number) => { const a = m.points[name]; return a ? Array.from(a.data.subarray(point * a.size, point * a.size + a.size)) : []; };

defineOp({
  id: 'geo.biselar', label: 'Biselar (chaflán)', family: 'geometria', hint: 'Achaflana todas las aristas y esquinas de una malla cerrada: cada cara encoge, cada arista se vuelve una tira y cada esquina una cara',
  inputs: [{ key: 'malla', label: 'Malla cerrada', type: 'mesh' }], output: 'mesh', backends: ['js'], domain: 'puntos', temporal: 'estático', cost: 'ligero',
  params: [nump('ancho', 'Ancho del bisel', 0.05, 0.0005, 2, 0.0005)],
  cook: (_c, i, v) => {
    const m = meshIn(i), p = facesOf(m), st = starts(p), { w, pos } = welded(m), d = n(v, 'ancho');
    const F = p.counts.length, P: number[] = [], UV: number[] = [], CD: number[] = [], hasUV = !!m.points.uv, hasCd = !!m.points.Cd;
    const q = new Map<string, number>();   // (face, welded vertex) → new point
    const counts: number[] = [], verts: number[] = [], kind: number[] = [];
    const V = (k: number): V3 => [pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]];
    for (let f = 0; f < F; f++) {
      const c = p.counts[f], o = st[f];
      // shortest edge of the face limits the width so faces never invert
      let minE = Infinity; for (let k = 0; k < c; k++) { const a = V(w[p.verts[o + k]]), b = V(w[p.verts[o + (k + 1) % c]]); minE = Math.min(minE, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])); }
      const face: number[] = [];
      for (let k = 0; k < c; k++) {
        const pv = p.verts[o + k], v0 = V(w[pv]), a = V(w[p.verts[o + (k + c - 1) % c]]), b = V(w[p.verts[o + (k + 1) % c]]);
        const ua = norm3([a[0] - v0[0], a[1] - v0[1], a[2] - v0[2]]), ub = norm3([b[0] - v0[0], b[1] - v0[1], b[2] - v0[2]]);
        const cosT = Math.max(-0.999, Math.min(0.999, ua[0] * ub[0] + ua[1] * ub[1] + ua[2] * ub[2])), sinH = Math.sqrt((1 - cosT) / 2);
        const bis = norm3([ua[0] + ub[0], ua[1] + ub[1], ua[2] + ub[2]]), dist = Math.min(d / Math.max(sinH, 0.05), minE * 0.45 / Math.max(sinH, 0.05), minE * 0.48);
        const id = P.length / 3;
        P.push(v0[0] + bis[0] * dist, v0[1] + bis[1] * dist, v0[2] + bis[2] * dist);
        if (hasUV) UV.push(...cornerValue(m, 'uv', pv)); if (hasCd) CD.push(...cornerValue(m, 'Cd', pv));
        q.set(`${f},${w[pv]}`, id); face.push(id);
      }
      counts.push(c); verts.push(...face); kind.push(0);
    }
    // edge strips and vertex faces need the face on the other side of each directed edge
    const dir = new Map<string, number>();
    for (let f = 0; f < F; f++) for (let k = 0; k < p.counts[f]; k++) dir.set(`${w[p.verts[st[f] + k]]}>${w[p.verts[st[f] + (k + 1) % p.counts[f]]]}`, f);
    const nextAround = new Map<string, number>();   // (vertex, face g) → face f after it around the vertex
    let open = 0;
    for (let f = 0; f < F; f++) for (let k = 0; k < p.counts[f]; k++) {
      const a = w[p.verts[st[f] + k]], b = w[p.verts[st[f] + (k + 1) % p.counts[f]]], g = dir.get(`${b}>${a}`);
      if (g === undefined) { open++; continue; }
      if (a < b) { counts.push(4); verts.push(q.get(`${f},${b}`)!, q.get(`${f},${a}`)!, q.get(`${g},${a}`)!, q.get(`${g},${b}`)!); kind.push(1); }
      nextAround.set(`${a},${g}`, f);
    }
    if (open) throw new Error('el bisel necesita una malla cerrada (y bien orientada)');
    const done = new Set<string>();
    for (const key of nextAround.keys()) {
      if (done.has(key)) continue;
      const [vs, g0] = key.split(',').map(Number), loop: number[] = [];
      let g = g0, guard = 0;
      while (!done.has(`${vs},${g}`) && guard++ < 64) { done.add(`${vs},${g}`); loop.push(q.get(`${g},${vs}`)!); g = nextAround.get(`${vs},${g}`)!; }
      if (loop.length >= 3) { counts.push(loop.length); verts.push(...loop); kind.push(2); }
    }
    const out = buildMesh(P, polys(counts, verts), { uv: hasUV ? UV : undefined, Cd: hasCd ? CD : undefined, detail: { ...m.detail, bisel: d } });
    out.prims[GROUP('bisel')] = { size: 1, data: Float32Array.from(kind, k => (k > 0 ? 1 : 0)) };
    return out;
  },
});
const norm3 = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

defineOp({
  id: 'geo.solidificar', label: 'Dar grosor (cáscara)', family: 'geometria', hint: 'Copia la superficie desplazada por su normal y une los bordes: una lámina se vuelve sólida; un sólido, hueco',
  inputs: [{ key: 'malla', label: 'Malla', type: 'mesh' }], output: 'mesh', backends: ['js'], domain: 'puntos', temporal: 'estático', cost: 'ligero',
  params: [nump('grosor', 'Grosor', 0.05, 0.0005, 5, 0.0005), selp('lado', 'Hacia', ['Dentro', 'Fuera', 'Centrado'])],
  cook: (_c, i, v) => {
    const m = meshIn(i), p = facesOf(m), st = starts(p), np = m.points.P.data.length / 3, { w, nv } = welded(m);
    // normals per welded vertex (so seams move together)
    const Np = pointNormals(m.points.P.data, p), Nw = new Float64Array(nv * 3);
    for (let k = 0; k < np; k++) for (let c = 0; c < 3; c++) Nw[w[k] * 3 + c] += Np[k * 3 + c];
    for (let k = 0; k < nv; k++) { const l = Math.hypot(Nw[k * 3], Nw[k * 3 + 1], Nw[k * 3 + 2]) || 1; for (let c = 0; c < 3; c++) Nw[k * 3 + c] /= l; }
    const t = n(v, 'grosor'), [o1, o2] = v.lado === 'Fuera' ? [t, 0] : v.lado === 'Centrado' ? [t / 2, -t / 2] : [0, -t];
    const P = m.points.P.data, out = new Float32Array(np * 6);
    for (let k = 0; k < np; k++) for (let c = 0; c < 3; c++) { out[k * 3 + c] = P[k * 3 + c] + Nw[w[k] * 3 + c] * o1; out[(np + k) * 3 + c] = P[k * 3 + c] + Nw[w[k] * 3 + c] * o2; }
    const counts: number[] = [], verts: number[] = [];
    for (let f = 0; f < p.counts.length; f++) { const c = p.counts[f], o = st[f]; counts.push(c); for (let k = 0; k < c; k++) verts.push(p.verts[o + k]); counts.push(c); for (let k = c - 1; k >= 0; k--) verts.push(np + p.verts[o + k]); }
    // rims along the open borders (by welded edge)
    const use = new Map<string, number>();
    for (let f = 0; f < p.counts.length; f++) for (let k = 0; k < p.counts[f]; k++) { const a = w[p.verts[st[f] + k]], b = w[p.verts[st[f] + (k + 1) % p.counts[f]]]; const kk = a < b ? `${a},${b}` : `${b},${a}`; use.set(kk, (use.get(kk) ?? 0) + 1); }
    for (let f = 0; f < p.counts.length; f++) for (let k = 0; k < p.counts[f]; k++) {
      const pa = p.verts[st[f] + k], pb = p.verts[st[f] + (k + 1) % p.counts[f]], a = w[pa], b = w[pb], kk = a < b ? `${a},${b}` : `${b},${a}`;
      if (use.get(kk) === 1) { counts.push(4); verts.push(pb, pa, np + pa, np + pb); }
    }
    const extra: Record<string, Attribute> = {};
    for (const [name, a] of Object.entries(m.points)) if (name !== 'P' && name !== 'N') { const d = new Float32Array(a.data.length * 2); d.set(a.data); d.set(a.data, a.data.length); extra[name] = { size: a.size, data: d }; }
    const mesh = buildMesh(out, polys(counts, verts), { uv: extra.uv?.data, Cd: extra.Cd?.data, detail: { ...m.detail, grosor: t } });
    return weldSeamNormals(orientOutward(mesh));
  },
});

/* deformers --------------------------------------------------------------------------------------- */
const deformer = (id: string, label: string, hint: string, params: ReturnType<typeof nump>[], f: (x: number, y: number, z: number, t: number, v: ParamValues, ext: { ymin: number; ymax: number; size: number }) => V3) =>
  defineOp({ id, label, hint, family: 'geometria', inputs: [{ key: 'malla', label: 'Malla', type: 'mesh' }], output: 'mesh', backends: ['js'], domain: 'puntos', temporal: 'estático', cost: 'ligero', params,
    cook: (_c, i, v) => {
      const m = meshIn(i), P = m.points.P.data, out = new Float32Array(P.length);
      let ymin = Infinity, ymax = -Infinity, size = 0; for (let k = 0; k < P.length; k += 3) { ymin = Math.min(ymin, P[k + 1]); ymax = Math.max(ymax, P[k + 1]); size = Math.max(size, Math.abs(P[k]), Math.abs(P[k + 2])); }
      for (let k = 0; k < P.length; k += 3) { const t = ymax > ymin ? (P[k + 1] - ymin) / (ymax - ymin) : 0; out.set(f(P[k], P[k + 1], P[k + 2], t, v, { ymin, ymax, size }), k); }
      return weldSeamNormals(retopo({ ...m, points: { ...m.points, P: { size: 3, data: out } }, source: undefined, instances: undefined }));
    } });
deformer('geo.torcer', 'Torcer malla', 'Gira cada altura de la malla alrededor del eje vertical, de 0 abajo al ángulo total arriba', [nump('angulo', 'Ángulo total (grados)', 180, -3600, 3600, 1)], (x, y, z, t, v) => {
  const a = (n(v, 'angulo') * Math.PI / 180) * t, c = Math.cos(a), s = Math.sin(a); return [x * c - z * s, y, x * s + z * c];
});
deformer('geo.estrechar', 'Estrechar', 'Escala horizontal que cambia con la altura (de abajo a arriba)', [nump('abajo', 'Escala abajo', 1, 0, 10), nump('arriba', 'Escala arriba', 0.4, 0, 10), nump('curva', 'Curva', 1, 0.2, 5)], (x, y, z, t, v) => {
  const s = n(v, 'abajo') + (n(v, 'arriba') - n(v, 'abajo')) * Math.pow(t, n(v, 'curva')); return [x * s, y, z * s];
});
deformer('geo.doblar', 'Doblar', 'Curva la malla a lo largo de su altura hacia +X, como un arco del ángulo dado', [nump('angulo', 'Ángulo del arco (grados)', 90, -360, 360, 1)], (x, y, z, _t, v, e) => {
  const th = (n(v, 'angulo') * Math.PI) / 180, L = e.ymax - e.ymin; if (Math.abs(th) < 1e-6 || L <= 0) return [x, y, z];
  const R = L / th, a = ((y - e.ymin) / L) * th, r = R - x;   // bend around the axis x = R
  return [R - r * Math.cos(a), e.ymin + r * Math.sin(a), z];
});
defineOp({
  id: 'geo.jaula', label: 'Deformar con jaula (FFD)', family: 'geometria', hint: 'Una jaula de puntos de control alrededor de la malla, movidos por un campo vectorial (o por ruido); la malla los sigue suavemente (Bernstein)',
  inputs: [{ key: 'malla', label: 'Malla', type: 'mesh' }, { key: 'flujo', label: 'Campo vectorial que mueve la jaula', type: 'vfield', optional: true }], output: 'mesh', backends: ['js'], domain: 'puntos', temporal: 'estático', cost: 'ligero',
  params: [nump('divisiones', 'Puntos de la jaula por eje', 4, 2, 8, 1), nump('fuerza', 'Fuerza', 0.25, -5, 5), nump('semilla', 'Semilla (sin campo)', 1, 0, 9999, 1)],
  cook: (ctx, i, v) => {
    const m = meshIn(i), P = m.points.P.data, L = Math.round(n(v, 'divisiones'));
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let k = 0; k < P.length; k += 3) for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], P[k + c]); hi[c] = Math.max(hi[c], P[k + c]); }
    const sz = hi.map((x, c) => Math.max(x - lo[c], 1e-6));
    const F = i.flujo ? compileVField(i.flujo as VFieldValue) : null, rnd = prng(`${ctx.seed}|jaula|${n(v, 'semilla')}`), tmp = new Float64Array(3);
    const ctrl: number[] = [];
    for (let a = 0; a < L; a++) for (let b = 0; b < L; b++) for (let c = 0; c < L; c++) {
      const x = lo[0] + (sz[0] * a) / (L - 1), y = lo[1] + (sz[1] * b) / (L - 1), z = lo[2] + (sz[2] * c) / (L - 1);
      if (F) { F(x, y, z, 0, tmp); ctrl.push(tmp[0], tmp[1], tmp[2]); } else ctrl.push(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1);
    }
    const s = n(v, 'fuerza') * Math.max(...sz) / L;
    const bern = (k: number, t: number) => { let c = 1; for (let j = 1; j <= k; j++) c = (c * (L - j)) / j; return c * t ** k * (1 - t) ** (L - 1 - k); };
    const out = new Float32Array(P);
    for (let q = 0; q < P.length; q += 3) {
      const u = (P[q] - lo[0]) / sz[0], w = (P[q + 1] - lo[1]) / sz[1], t = (P[q + 2] - lo[2]) / sz[2];
      const bu = Array.from({ length: L }, (_, k) => bern(k, u)), bw = Array.from({ length: L }, (_, k) => bern(k, w)), bt = Array.from({ length: L }, (_, k) => bern(k, t));
      let dx = 0, dy = 0, dz = 0;
      for (let a = 0; a < L; a++) for (let b = 0; b < L; b++) for (let c = 0; c < L; c++) { const wgt = bu[a] * bw[b] * bt[c], o = ((a * L + b) * L + c) * 3; dx += ctrl[o] * wgt; dy += ctrl[o + 1] * wgt; dz += ctrl[o + 2] * wgt; }
      out[q] += dx * s; out[q + 1] += dy * s; out[q + 2] += dz * s;
    }
    return weldSeamNormals(retopo({ ...m, points: { ...m.points, P: { size: 3, data: out } }, source: undefined, instances: undefined }));
  },
});

/* attribute transfer ---------------------------------------------------------------------------- */
defineOp({
  id: 'atrib.transferir', label: 'Transferir atributos', family: 'atributos', hint: 'Copia atributos de puntos (color, UV, cualquiera) desde otra malla, por el punto más cercano de su superficie',
  inputs: [{ key: 'malla', label: 'Destino', type: 'mesh' }, { key: 'origen', label: 'Origen', type: 'mesh' }], output: 'mesh', backends: ['js'], domain: 'puntos', temporal: 'estático', cost: 'medio',
  params: [{ key: 'atributos', label: 'Atributos (separados por comas)', type: 'text', default: 'Cd' }, nump('distancia', 'Distancia máxima', 10, 0.0001, 100), nump('mezcla', 'Mezcla', 1, 0, 1)],
  cook: (_c, i, v) => {
    const dst = meshIn(i), src = meshIn(i, 'origen'); if (!src.indices.length) throw new Error('el origen no tiene caras');
    const names = String(v.atributos).split(',').map(s => s.trim()).filter(Boolean);
    const bvh = buildBVH(src.points.P.data, src.indices), P = dst.points.P.data, np = P.length / 3, maxD2 = n(v, 'distancia') ** 2, mix = n(v, 'mezcla');
    const points = { ...dst.points };
    const hits = Array.from({ length: np }, (_, k) => closestPoint(bvh, P[k * 3], P[k * 3 + 1], P[k * 3 + 2], maxD2));
    for (const name of names) {
      const a = src.points[name]; if (!a) throw new Error(`el origen no tiene el atributo «${name}»`);
      const prev = dst.points[name], out = new Float32Array(np * a.size);
      if (prev && prev.size === a.size) out.set(prev.data); else if (name === 'Cd') out.fill(1);
      for (let k = 0; k < np; k++) {
        const h = hits[k]; if (h.tri < 0) continue;
        const ia = src.indices[h.tri * 3], ib = src.indices[h.tri * 3 + 1], ic = src.indices[h.tri * 3 + 2];
        for (let s = 0; s < a.size; s++) { const val = a.data[ia * a.size + s] * h.w0 + a.data[ib * a.size + s] * h.w1 + a.data[ic * a.size + s] * h.w2; out[k * a.size + s] += (val - out[k * a.size + s]) * mix; }
      }
      points[name] = { size: a.size, data: out };
    }
    return { ...dst, points };
  },
});

/* Voronoi fracture ------------------------------------------------------------------------------- */
type Poly3 = V3[];
/** clip a closed convex polyhedron by the half-space n·x ≤ w, capping the cut */
function clipConvex(faces: Poly3[], nn: V3, w: number): Poly3[] {
  const out: Poly3[] = [], cut: V3[] = [], d = (p: V3) => nn[0] * p[0] + nn[1] * p[1] + nn[2] * p[2] - w;
  for (const f of faces) {
    const r: V3[] = [];
    for (let k = 0; k < f.length; k++) {
      const a = f[k], b = f[(k + 1) % f.length], da = d(a), db = d(b);
      if (da <= 0) r.push(a);
      if ((da < 0 && db > 0) || (da > 0 && db < 0)) { const t = da / (da - db), q: V3 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; r.push(q); cut.push(q); }
      else if (Math.abs(da) < 1e-12) cut.push(a);
    }
    if (r.length >= 3) out.push(r);
  }
  if (cut.length >= 3) {
    const c: V3 = [0, 0, 0]; for (const p of cut) { c[0] += p[0] / cut.length; c[1] += p[1] / cut.length; c[2] += p[2] / cut.length; }
    const u = norm3(Math.abs(nn[0]) < 0.9 ? [0, nn[2], -nn[1]] : [-nn[2], 0, nn[0]]), vv: V3 = [nn[1] * u[2] - nn[2] * u[1], nn[2] * u[0] - nn[0] * u[2], nn[0] * u[1] - nn[1] * u[0]];
    const ang = (p: V3) => Math.atan2((p[0] - c[0]) * vv[0] + (p[1] - c[1]) * vv[1] + (p[2] - c[2]) * vv[2], (p[0] - c[0]) * u[0] + (p[1] - c[1]) * u[1] + (p[2] - c[2]) * u[2]);
    const ring = cut.sort((a, b) => ang(a) - ang(b)).filter((p, k, a) => k === 0 || Math.hypot(p[0] - a[k - 1][0], p[1] - a[k - 1][1], p[2] - a[k - 1][2]) > 1e-9);
    // counter-clockwise around +n (outward)
    if (ring.length >= 3) out.push(ring);
  }
  return out;
}
function polyhedronMesh(faces: Poly3[]): Mesh {
  const P: number[] = [], counts: number[] = [], verts: number[] = [];
  for (const f of faces) { counts.push(f.length); for (const p of f) { verts.push(P.length / 3); P.push(...p); } }
  return orientOutward(buildMesh(P, polys(counts, verts)));
}
defineOp({
  id: 'geo.fracturar', label: 'Fractura Voronoi', family: 'geometria', hint: 'Rompe una malla cerrada en trozos cerrados (celdas de Voronoi de puntos interiores al azar o dados); los trozos llevan el atributo «pieza» y las caras de corte el grupo «interior»',
  inputs: [{ key: 'malla', label: 'Malla cerrada', type: 'mesh' }, { key: 'puntos', label: 'Puntos (opcional)', type: 'mesh', optional: true }], output: 'mesh', backends: ['js'], domain: 'puntos', temporal: 'estático', cost: 'pesado',
  params: [nump('trozos', 'Trozos (sin puntos dados)', 12, 2, 96, 1), nump('separacion', 'Separación (explosión)', 0.08, 0, 3), nump('semilla', 'Semilla', 1, 0, 9999, 1)],
  cook: async (ctx, i, v) => {
    const m = meshIn(i), P = m.points.P.data;
    const lo: V3 = [Infinity, Infinity, Infinity], hi: V3 = [-Infinity, -Infinity, -Infinity];
    for (let k = 0; k < P.length; k += 3) for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], P[k + c]); hi[c] = Math.max(hi[c], P[k + c]); }
    const bvh = buildBVH(P, m.indices), hits: number[] = [];
    const inside = (x: number, y: number, z: number) => rayHits(bvh, x, y, z, 0.5773, 0.5774, 0.5775, hits).length % 2 === 1;
    let seeds: V3[] = [];
    const given = i.puntos as Mesh | undefined;
    if (given) for (let k = 0; k < given.points.P.data.length; k += 3) seeds.push([given.points.P.data[k], given.points.P.data[k + 1], given.points.P.data[k + 2]]);
    else { const rnd = prng(`${ctx.seed}|fractura|${n(v, 'semilla')}`); for (let t = 0; seeds.length < Math.round(n(v, 'trozos')) && t < 20000; t++) { const p: V3 = [lo[0] + (hi[0] - lo[0]) * rnd(), lo[1] + (hi[1] - lo[1]) * rnd(), lo[2] + (hi[2] - lo[2]) * rnd()]; if (inside(...p)) seeds.push(p); } }
    if (seeds.length < 2) throw new Error('hacen falta al menos dos puntos dentro de la malla');
    seeds = seeds.slice(0, 128);
    const pad = 0.05 * Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) + 1e-3, a: V3 = [lo[0] - pad, lo[1] - pad, lo[2] - pad], b: V3 = [hi[0] + pad, hi[1] + pad, hi[2] + pad];
    const box: Poly3[] = [
      [[a[0], a[1], a[2]], [a[0], b[1], a[2]], [b[0], b[1], a[2]], [b[0], a[1], a[2]]], [[a[0], a[1], b[2]], [b[0], a[1], b[2]], [b[0], b[1], b[2]], [a[0], b[1], b[2]]],
      [[a[0], a[1], a[2]], [a[0], a[1], b[2]], [a[0], b[1], b[2]], [a[0], b[1], a[2]]], [[b[0], a[1], a[2]], [b[0], b[1], a[2]], [b[0], b[1], b[2]], [b[0], a[1], b[2]]],
      [[a[0], a[1], a[2]], [b[0], a[1], a[2]], [b[0], a[1], b[2]], [a[0], a[1], b[2]]], [[a[0], b[1], a[2]], [a[0], b[1], b[2]], [b[0], b[1], b[2]], [b[0], b[1], a[2]]]];
    let mc: V3 = [0, 0, 0]; for (const s of seeds) mc = [mc[0] + s[0] / seeds.length, mc[1] + s[1] / seeds.length, mc[2] + s[2] / seeds.length];
    const pieces: Mesh[] = [];
    for (let k = 0; k < seeds.length; k++) {
      let cell = box;
      const s = seeds[k];
      for (let j = 0; j < seeds.length; j++) {
        if (j === k) continue;
        const t = seeds[j], nn = norm3([t[0] - s[0], t[1] - s[1], t[2] - s[2]]), mid: V3 = [(s[0] + t[0]) / 2, (s[1] + t[1]) / 2, (s[2] + t[2]) / 2];
        cell = clipConvex(cell, nn, nn[0] * mid[0] + nn[1] * mid[1] + nn[2] * mid[2]);
        if (cell.length < 4) break;
      }
      if (cell.length < 4) continue;
      let piece = csg(m, polyhedronMesh(cell), 'intersect');
      if (!piece.indices.length) continue;
      const pc: V3 = [0, 0, 0], PP = piece.points.P.data, cnt = PP.length / 3;
      for (let q = 0; q < PP.length; q += 3) { pc[0] += PP[q] / cnt; pc[1] += PP[q + 1] / cnt; pc[2] += PP[q + 2] / cnt; }
      const sep = n(v, 'separacion');
      if (sep) { const D = new Float32Array(PP); for (let q = 0; q < D.length; q += 3) { D[q] += (pc[0] - mc[0]) * sep; D[q + 1] += (pc[1] - mc[1]) * sep; D[q + 2] += (pc[2] - mc[2]) * sep; } piece = { ...piece, points: { ...piece.points, P: { size: 3, data: D } } }; }
      const F = facesOf(piece).counts.length;
      piece.prims.pieza = { size: 1, data: new Float32Array(F).fill(k) };
      piece.prims[GROUP('interior')] = piece.prims[GROUP('de_b')]; delete piece.prims[GROUP('de_b')];
      piece.points.pieza = { size: 1, data: new Float32Array(cnt).fill(k / Math.max(1, seeds.length - 1)) };
      pieces.push(piece);
      ctx.progress?.(k / seeds.length); if (ctx.signal?.aborted) throw new Error('Cancelado'); await yieldNow();
    }
    if (!pieces.length) throw new Error('la fractura no produjo trozos');
    const out = mergeMeshes(pieces);
    return { ...out, detail: { ...m.detail, trozos: pieces.length } };
  },
});

/* reconstruction from points --------------------------------------------------------------------- */
defineOp({
  id: 'puntos.reconstruir', label: 'Superficie desde puntos', family: 'geometria', hint: 'Reconstruye una superficie cerrada a partir de puntos con normal (distancia al plano tangente del punto más cercano, Hoppe 1992)',
  inputs: [{ key: 'puntos', label: 'Puntos con normal', type: 'mesh' }], output: 'mesh', backends: ['js'], domain: 'puntos', temporal: 'estático', cost: 'pesado',
  params: [nump('resolucion', 'Resolución', 64, 16, 160, 1), nump('vecinos', 'Vecinos que promedian', 6, 1, 32, 1), nump('alcance', 'Alcance (× separación media)', 2, 1, 20)],
  cook: async (ctx, i, v) => {
    const pts = meshIn(i, 'puntos'), P = pts.points.P.data, Nn = pts.points.N?.data, cnt = P.length / 3;
    if (!Nn) throw new Error('los puntos necesitan normales');
    if (cnt < 8) throw new Error('muy pocos puntos');
    let ext = 0; for (const x of P) ext = Math.max(ext, Math.abs(x)); ext = ext * 1.12 + 1e-3;
    // uniform hash of the points
    const avgSp = Math.cbrt((8 * ext ** 3) / cnt) * 0.6, cell = avgSp * 2, grid = new Map<string, number[]>();
    const key = (x: number, y: number, z: number) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
    for (let k = 0; k < cnt; k++) { const kk = key(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]); (grid.get(kk) ?? grid.set(kk, []).get(kk)!).push(k); }
    const N = Math.round(n(v, 'resolucion')), S = N + 1, h = (2 * ext) / N, vals = new Float32Array(S * S * S), K = Math.round(n(v, 'vecinos')), reach = avgSp * n(v, 'alcance');
    const R = Math.ceil(reach / cell), kd = new Float64Array(K), ki = new Int32Array(K);
    for (let z = 0; z < S; z++) {
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const px = -ext + x * h, py = -ext + y * h, pz = -ext + z * h;
        const cx = Math.floor(px / cell), cy = Math.floor(py / cell), cz = Math.floor(pz / cell);
        // the K nearest, kept sorted by insertion (K is small)
        let cnt2 = 0;
        for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) for (let c = -R; c <= R; c++) {
          const cellPts = grid.get(`${cx + a},${cy + b},${cz + c}`); if (!cellPts) continue;
          for (const k of cellPts) {
            const d2 = (P[k * 3] - px) ** 2 + (P[k * 3 + 1] - py) ** 2 + (P[k * 3 + 2] - pz) ** 2;
            if (cnt2 === K && d2 >= kd[K - 1]) continue;
            let j = Math.min(cnt2, K - 1); while (j > 0 && kd[j - 1] > d2) { kd[j] = kd[j - 1]; ki[j] = ki[j - 1]; j--; }
            kd[j] = d2; ki[j] = k; if (cnt2 < K) cnt2++;
          }
        }
        if (!cnt2) { vals[x + S * (y + S * z)] = NaN; continue; }   // decided below, by its neighbours
        let sd = 0, ws = 0;
        for (let q = 0; q < cnt2; q++) { const d2 = kd[q], k = ki[q]; const wgt = 1 / (d2 + 1e-9); sd += wgt * ((px - P[k * 3]) * Nn[k * 3] + (py - P[k * 3 + 1]) * Nn[k * 3 + 1] + (pz - P[k * 3 + 2]) * Nn[k * 3 + 2]); ws += wgt; }
        vals[x + S * (y + S * z)] = sd / ws;
      }
      void 0;
      ctx.progress?.(z / S); if (ctx.signal?.aborted) throw new Error('Cancelado'); if ((z & 3) === 3) await yieldNow();
    }
    // samples far from every point take the sign of the known region they touch (flood fill), so the
    // inside of a large closed shape stays inside
    const queue: number[] = [];
    for (let q = 0; q < vals.length; q++) if (!isNaN(vals[q])) queue.push(q);
    for (let head = 0; head < queue.length; head++) {
      const q = queue[head], x = q % S, y = Math.floor(q / S) % S, z = Math.floor(q / (S * S)), sg = vals[q] < 0 ? -reach : reach;
      for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
        const X = x + dx, Y = y + dy, Z = z + dz; if (X < 0 || Y < 0 || Z < 0 || X >= S || Y >= S || Z >= S) continue;
        const r = X + S * (Y + S * Z); if (isNaN(vals[r])) { vals[r] = sg; queue.push(r); }
      }
    }
    for (let q = 0; q < vals.length; q++) if (isNaN(vals[q])) vals[q] = reach;
    const m = await extractSurface(vals, N, ext, null, { signal: ctx.signal });
    return { ...m, detail: { reconstruida: `${cnt} puntos` } };
  },
});

/* per-piece colours (fracture, any integer attribute) -------------------------------------------- */
defineOp({
  id: 'atrib.colorPorPieza', label: 'Color por pieza', family: 'atributos', hint: 'Un color de la paleta para cada valor distinto de un atributo de caras (pieza, grupo…); las caras de un grupo pueden llevar otro tono',
  inputs: [{ key: 'malla', label: 'Malla', type: 'mesh' }], output: 'mesh', backends: ['js'], domain: 'puntos', temporal: 'estático', cost: 'ligero',
  params: [{ key: 'atributo', label: 'Atributo de caras', type: 'text', default: 'pieza' }, { key: 'paleta', label: 'Paleta', type: 'palette', default: ['#1d3557', '#e76f51', '#f4d35e'] }, { key: 'grupo', label: 'Grupo con color propio', type: 'text', default: 'interior' }, { key: 'colorGrupo', label: 'Color del grupo', type: 'color', default: '#f2e8d8' }],
  cook: (ctx, i, v) => {
    const m = meshIn(i), a = m.prims[v.atributo as string]; if (!a) throw new Error(`no hay atributo de caras «${v.atributo}»`);
    const p = facesOf(m), st = starts(p), [c0, c1, c2] = ((v.paleta as string[]) ?? []).map(hex), g = m.prims[GROUP(v.grupo as string)], gc = hex(v.colorGrupo as string);
    // split points so each face can carry its own colour
    const rnd = prng(`${ctx.seed}|piezas`), shade = new Map<number, number>();
    const colOf = (f: number): V3 => { if (g && g.data[f] > 0.5) return gc as V3; const id = Math.round(a.data[f * a.size]); if (!shade.has(id)) shade.set(id, rnd()); const out = new Float32Array(3); ramp(shade.get(id)!, c0, c1, c2, out, 0); return [out[0], out[1], out[2]]; };
    const counts: number[] = [], verts: number[] = [], Pn: number[] = [], Cd: number[] = [], UV: number[] = [], Nn: number[] = [], uv = m.points.uv?.data, N0 = m.points.N.data;
    for (let f = 0; f < p.counts.length; f++) { const c = colOf(f); counts.push(p.counts[f]); for (let k = 0; k < p.counts[f]; k++) { const q = p.verts[st[f] + k]; verts.push(Pn.length / 3); Pn.push(m.points.P.data[q * 3], m.points.P.data[q * 3 + 1], m.points.P.data[q * 3 + 2]); Nn.push(N0[q * 3], N0[q * 3 + 1], N0[q * 3 + 2]); Cd.push(...c); if (uv) UV.push(uv[q * 2], uv[q * 2 + 1]); } }
    const out = buildMesh(Pn, polys(counts, verts), { Cd, uv: uv ? UV : undefined, prims: m.prims, detail: m.detail });
    // flat pieces read better: face normals
    const info = faceInfo(out.points.P.data, out.polys!), N = out.points.N.data;
    for (let f = 0, o = 0; f < counts.length; o += counts[f], f++) for (let k = 0; k < counts[f]; k++) N.set(info.normals.subarray(f * 3, f * 3 + 3), (o + k) * 3);
    return out;
  },
});
export const _px = (e: E) => add(mul(e, 1), PX);
