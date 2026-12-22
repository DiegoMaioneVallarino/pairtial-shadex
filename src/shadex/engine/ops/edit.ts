/**
 * Editing explicit geometry: groups, transforms on a selection, fields acting on meshes, attributes,
 * scattering and copying to points (with real GPU instances), normals with a cusp angle, UV projections,
 * importing models and reducing polygons.
 */
import { defineOp, type ParamValues, type Inputs } from '../registry';
import { facesOf, starts, faceInfo, pointNormals, splitPoints, mergeMeshes, GROUP, groupMask, pointsOfFaces, retopo, triangulate, type V3 } from '../geo';
import { compileField, compileVField } from '../mesh';
import { decimate } from '../decimate';
import { parseModel, fromBase64 } from '../importers';
import { prng } from './flow';
import { nump, selp, boolp } from './fields';
import { textp, rotMatrix, mulM, weldSeamNormals } from './geometry';
import type { Attribute, FieldValue, Mesh, VFieldValue } from '../types';

const n = (p: ParamValues, k: string) => p[k] as number;
const meshIn = (i: Inputs, k = 'malla') => i[k] as Mesh;
const clonePoints = (m: Mesh) => Object.fromEntries(Object.entries(m.points).map(([k, a]) => [k, { size: a.size, data: new Float32Array(a.data) }])) as Record<string, Attribute>;
const nPts = (m: Mesh) => m.points.P.data.length / 3;

/* groups ---------------------------------------------------------------------------------------- */
export const GROUP_MODES = ['Todo', 'Aleatorio', 'Rango en un eje', 'Por normal', 'Dentro de un sólido', 'Por campo', 'Por atributo'];
defineOp({
  id: 'geo.grupo', label: 'Crear grupo', family: 'atributos',
  hint: 'Marca puntos o caras por azar, posición, orientación, un sólido, un campo o un atributo; se combina con un grupo existente del mismo nombre',
  inputs: [{ key: 'malla', label: 'Malla', type: 'mesh' }, { key: 'solido', label: 'Sólido (modo «Dentro»)', type: 'sdf', optional: true }, { key: 'campo', label: 'Campo (modo «Por campo»)', type: 'field', optional: true }],
  output: 'mesh', backends: ['js'], domain: 'puntos', temporal: 'estático', cost: 'ligero',
  params: [textp('nombre', 'Nombre', 'seleccion'), selp('nivel', 'Nivel', ['caras', 'puntos']), selp('modo', 'Según', GROUP_MODES, 'Aleatorio'),
    nump('fraccion', 'Fracción (aleatorio)', 0.3, 0, 1), selp('eje', 'Eje (rango)', ['y', 'x', 'z']), nump('desde', 'Desde', -0.2, -50, 50), nump('hasta', 'Hasta', 0.2, -50, 50),
    nump('dx', 'Dirección X (normal)', 0, -1, 1), nump('dy', 'Dirección Y (normal)', 1, -1, 1), nump('dz', 'Dirección Z (normal)', 0, -1, 1), nump('angulo', 'Ángulo máximo (normal)', 30, 0, 180, 1),
    nump('umbral', 'Umbral (campo / atributo)', 0.5, -50, 50), textp('atributo', 'Atributo (modo «Por atributo»)', 'Cd'),
    selp('combinar', 'Con el grupo existente', ['Reemplazar', 'Unir', 'Quitar', 'Intersecar']), boolp('invertir', 'Invertir', false)],
  cook: (ctx, i, v) => {
    const m = meshIn(i), faces = v.nivel === 'caras', p = facesOf(m);
    const count = faces ? p.counts.length : nPts(m);
    const info = faces ? faceInfo(m.points.P.data, p) : null;
    const pos = (k: number): V3 => faces ? [info!.centroids[k * 3], info!.centroids[k * 3 + 1], info!.centroids[k * 3 + 2]] : [m.points.P.data[k * 3], m.points.P.data[k * 3 + 1], m.points.P.data[k * 3 + 2]];
    const nor = (k: number): V3 => faces ? [info!.normals[k * 3], info!.normals[k * 3 + 1], info!.normals[k * 3 + 2]] : [m.points.N.data[k * 3], m.points.N.data[k * 3 + 1], m.points.N.data[k * 3 + 2]];
    const sel = new Uint8Array(count);
    const rnd = prng(`${ctx.seed}|grupo|${v.nombre}|${n(v, 'fraccion')}`);
    const S = i.solido ? compileField(i.solido as FieldValue) : null, F = i.campo ? compileField(i.campo as FieldValue) : null;
    const dl = Math.hypot(n(v, 'dx'), n(v, 'dy'), n(v, 'dz')) || 1, cosA = Math.cos((n(v, 'angulo') * Math.PI) / 180);
    const attr = v.modo === 'Por atributo' ? (faces ? m.prims : m.points)[v.atributo as string] : undefined;
    if (v.modo === 'Por atributo' && !attr) throw new Error(`no hay atributo «${v.atributo}» en ${faces ? 'las caras' : 'los puntos'}`);
    const ax = 'xyz'.indexOf(v.eje as string);
    for (let k = 0; k < count; k++) {
      let on: boolean;
      switch (v.modo) {
        case 'Todo': on = true; break;
        case 'Aleatorio': on = rnd() < n(v, 'fraccion'); break;
        case 'Rango en un eje': { const c = pos(k)[ax]; on = c >= n(v, 'desde') && c <= n(v, 'hasta'); break; }
        case 'Por normal': { const q = nor(k); on = (q[0] * n(v, 'dx') + q[1] * n(v, 'dy') + q[2] * n(v, 'dz')) / dl >= cosA; break; }
        case 'Dentro de un sólido': { if (!S) throw new Error('conecta un sólido'); const q = pos(k); on = S(q[0], q[1], q[2]) < 0; break; }
        case 'Por campo': { if (!F) throw new Error('conecta un campo'); const q = pos(k); on = F(q[0], q[1], q[2]) > n(v, 'umbral'); break; }
        default: on = attr!.data[k * attr!.size] > n(v, 'umbral');
      }
      sel[k] = (on !== !!v.invertir) ? 1 : 0;
    }
    const name = GROUP(String(v.nombre || 'seleccion')), store = faces ? m.prims : m.points, prev = store[name]?.data;
    const out = new Float32Array(count);
    for (let k = 0; k < count; k++) {
      const a = prev ? prev[k] > 0.5 : false, b = !!sel[k];
      out[k] = (v.combinar === 'Unir' ? a || b : v.combinar === 'Quitar' ? a && !b : v.combinar === 'Intersecar' ? a && b : b) ? 1 : 0;
    }
    return faces ? { ...m, prims: { ...m.prims, [name]: { size: 1, data: out } } } : { ...m, points: { ...m.points, [name]: { size: 1, data: out } } };
  },
});

/* transform a selection ------------------------------------------------------------------------- */
defineOp({
  id: 'geo.transformar', label: 'Transformar', family: 'geometria', hint: 'Mueve, gira y escala toda la malla o solo un grupo; alrededor del origen, del centro del grupo o de cada cara',
  inputs: [{ key: 'malla', label: 'Malla', type: 'mesh' }], output: 'mesh', backends: ['js'], domain: 'puntos', temporal: 'estático', cost: 'ligero',
  params: [textp('grupo', 'Grupo (vacío = todo)', ''), selp('nivel', 'El grupo es de', ['caras', 'puntos']), selp('pivote', 'Pivote', ['Origen', 'Centro del grupo', 'Cada cara']),
    nump('tx', 'Mover X', 0, -50, 50), nump('ty', 'Mover Y', 0, -50, 50), nump('tz', 'Mover Z', 0, -50, 50), nump('rx', 'Girar X', 0, -180, 180, 1), nump('ry', 'Girar Y', 0, -180, 180, 1), nump('rz', 'Girar Z', 0, -180, 180, 1),
    nump('s', 'Escala', 1, 0, 100), nump('sx', 'Escala X', 1, 0, 100), nump('sy', 'Escala Y', 1, 0, 100), nump('sz', 'Escala Z', 1, 0, 100)],
  cook: (_c, i, v) => {
    const m = meshIn(i), pts = clonePoints(m), P = pts.P.data, N = pts.N.data, R = rotMatrix(n(v, 'rx'), n(v, 'ry'), n(v, 'rz'));
    const S: V3 = [n(v, 's') * n(v, 'sx'), n(v, 's') * n(v, 'sy'), n(v, 's') * n(v, 'sz')], T: V3 = [n(v, 'tx'), n(v, 'ty'), n(v, 'tz')];
    const p = facesOf(m), st = starts(p);
    const fmask = v.nivel === 'caras' ? groupMask(m, 'caras', v.grupo as string) : null;
    const pmask = v.grupo ? (fmask ? pointsOfFaces(m, fmask) : groupMask(m, 'puntos', v.grupo as string)) : null;
    if (v.grupo && !pmask) throw new Error(`no existe el grupo «${v.grupo}»`);
    const apply = (k: number, c: V3) => {
      const x = (P[k * 3] - c[0]) * S[0], y = (P[k * 3 + 1] - c[1]) * S[1], z = (P[k * 3 + 2] - c[2]) * S[2];
      const r = mulM(R, [x, y, z]); P[k * 3] = r[0] + c[0] + T[0]; P[k * 3 + 1] = r[1] + c[1] + T[1]; P[k * 3 + 2] = r[2] + c[2] + T[2];
      const nn = mulM(R, [N[k * 3] / (S[0] || 1e-9), N[k * 3 + 1] / (S[1] || 1e-9), N[k * 3 + 2] / (S[2] || 1e-9)]), l = Math.hypot(...nn) || 1;
      N[k * 3] = nn[0] / l; N[k * 3 + 1] = nn[1] / l; N[k * 3 + 2] = nn[2] / l;
    };
    if (v.pivote === 'Cada cara') {
      // faces move separately: points shared by several selected faces get the average of their moves
      const src = m.points.P.data, acc = new Float64Array(P.length), cnt = new Uint32Array(P.length / 3);
      const info = faceInfo(src, p);
      for (let f = 0; f < p.counts.length; f++) {
        if (fmask && !fmask[f]) continue;
        const c: V3 = [info.centroids[f * 3], info.centroids[f * 3 + 1], info.centroids[f * 3 + 2]];
        for (let q = 0; q < p.counts[f]; q++) {
          const k = p.verts[st[f] + q];
          const x = (src[k * 3] - c[0]) * S[0], y = (src[k * 3 + 1] - c[1]) * S[1], z = (src[k * 3 + 2] - c[2]) * S[2], r = mulM(R, [x, y, z]);
          acc[k * 3] += r[0] + c[0] + T[0]; acc[k * 3 + 1] += r[1] + c[1] + T[1]; acc[k * 3 + 2] += r[2] + c[2] + T[2]; cnt[k]++;
        }
      }
      for (let k = 0; k < cnt.length; k++) if (cnt[k]) { P[k * 3] = acc[k * 3] / cnt[k]; P[k * 3 + 1] = acc[k * 3 + 1] / cnt[k]; P[k * 3 + 2] = acc[k * 3 + 2] / cnt[k]; }
      return retopo({ ...m, points: pts, instances: undefined, source: undefined });
    }
    let c: V3 = [0, 0, 0];
    if (v.pivote === 'Centro del grupo') { let k0 = 0; for (let k = 0; k < nPts(m); k++) if (!pmask || pmask[k]) { c = [c[0] + P[k * 3], c[1] + P[k * 3 + 1], c[2] + P[k * 3 + 2]]; k0++; } c = [c[0] / (k0 || 1), c[1] / (k0 || 1), c[2] / (k0 || 1)]; }
    for (let k = 0; k < nPts(m); k++) if (!pmask || pmask[k]) apply(k, c);
    const out: Mesh = { ...m, points: pts, source: undefined, instances: undefined };
    return pmask ? retopo(out) : { ...out, indices: m.polys ? triangulate(P, m.polys) : m.indices };
  },
});

/* fields acting on meshes ----------------------------------------------------------------------- */
defineOp({
  id: 'geo.desplazar', label: 'Desplazar con un campo', family: 'geometria', hint: 'Empuja los puntos a lo largo de su normal según un campo escalar, o los arrastra con un campo vectorial; opcionalmente solo un grupo',
  inputs: [{ key: 'malla', label: 'Malla', type: 'mesh' }, { key: 'campo', label: 'Campo escalar', type: 'field', optional: true }, { key: 'flujo', label: 'o campo vectorial', type: 'vfield', optional: true }],
  output: 'mesh', backends: ['js'], domain: 'puntos', temporal: 'estático', cost: 'medio',
  params: [nump('amplitud', 'Amplitud', 0.1, -10, 10, 0.001), nump('centro', 'Valor neutro del campo', 0.5, -10, 10), textp('grupo', 'Grupo (vacío = todo)', ''), selp('nivel', 'El grupo es de', ['caras', 'puntos']), nump('tiempo', 'Instante (s)', 0, 0, 60, 0.05)],
  cook: (_c, i, v) => {
    const m = meshIn(i), F = i.campo ? compileField(i.campo as FieldValue) : null, V = i.flujo ? compileVField(i.flujo as VFieldValue) : null;
    if (!F && !V) throw new Error('conecta un campo escalar o uno vectorial');
    const fmask = v.grupo && v.nivel === 'caras' ? groupMask(m, 'caras', v.grupo as string) : null;
    const mask = v.grupo ? (fmask ? pointsOfFaces(m, fmask) : groupMask(m, 'puntos', v.grupo as string)) : null;
    if (v.grupo && !mask) throw new Error(`no existe el grupo «${v.grupo}»`);
    const pts = clonePoints(m), P = pts.P.data, N = m.points.N.data, a = n(v, 'amplitud'), t = n(v, 'tiempo'), out = new Float64Array(3);
    // points that coincide (UV seams) must move together: compute once per position
    const done = new Map<string, V3>();
    for (let k = 0; k < nPts(m); k++) {
      if (mask && !mask[k]) continue;
      const key = `${Math.round(P[k * 3] * 1e5)},${Math.round(P[k * 3 + 1] * 1e5)},${Math.round(P[k * 3 + 2] * 1e5)}`;
      let d = done.get(key);
      if (!d) {
        const x = P[k * 3], y = P[k * 3 + 1], z = P[k * 3 + 2];
        if (V) { V(x, y, z, t, out); d = [out[0] * a, out[1] * a, out[2] * a]; }
        else { const s = (F!(x, y, z, t) - n(v, 'centro')) * a; d = [N[k * 3] * s, N[k * 3 + 1] * s, N[k * 3 + 2] * s]; }
        done.set(key, d);
      }
      P[k * 3] += d[0]; P[k * 3 + 1] += d[1]; P[k * 3 + 2] += d[2];
    }
    return weldSeamNormals(retopo({ ...m, points: pts, source: undefined, instances: undefined }));
  },
});

/* attributes ------------------------------------------------------------------------------------ */
export const ATTR_SOURCES = ['Constante', 'Campo conectado', 'Posición', 'Normal', 'Aleatorio', 'Área (caras)', 'Índice'];
defineOp({
  id: 'atrib.crear', label: 'Crear atributo', family: 'atributos', hint: 'Escribe un atributo en puntos o caras: constante, desde un campo, posición, normal, azar, área o índice',
  inputs: [{ key: 'malla', label: 'Malla', type: 'mesh' }, { key: 'campo', label: 'Campo', type: 'field', optional: true }], output: 'mesh', backends: ['js'], domain: 'puntos', temporal: 'estático', cost: 'ligero',
  params: [textp('nombre', 'Nombre', 'valor'), selp('nivel', 'Nivel', ['puntos', 'caras']), selp('fuente', 'Fuente', ATTR_SOURCES, 'Campo conectado'), nump('valor', 'Valor (constante) / escala', 1, -1000, 1000)],
  cook: (ctx, i, v) => {
    const m = meshIn(i), faces = v.nivel === 'caras', p = facesOf(m), count = faces ? p.counts.length : nPts(m), k0 = n(v, 'valor');
    const info = faces ? faceInfo(m.points.P.data, p) : null;
    const pos = (k: number) => (faces ? info!.centroids : m.points.P.data).subarray(k * 3, k * 3 + 3);
    const nor = (k: number) => (faces ? info!.normals : m.points.N.data).subarray(k * 3, k * 3 + 3);
    const rnd = prng(`${ctx.seed}|atrib|${v.nombre}`);
    let size: 1 | 3 = 1, data: Float32Array;
    switch (v.fuente) {
      case 'Posición': size = 3; data = new Float32Array(count * 3); for (let k = 0; k < count; k++) data.set(pos(k), k * 3); break;
      case 'Normal': size = 3; data = new Float32Array(count * 3); for (let k = 0; k < count; k++) data.set(nor(k), k * 3); break;
      case 'Campo conectado': { if (!i.campo) throw new Error('conecta un campo'); const F = compileField(i.campo as FieldValue); data = new Float32Array(count); for (let k = 0; k < count; k++) { const q = pos(k); data[k] = F(q[0], q[1], q[2]) * k0; } break; }
      case 'Aleatorio': data = Float32Array.from({ length: count }, () => rnd() * k0); break;
      case 'Área (caras)': { if (!faces) throw new Error('el área es de las caras'); data = Float32Array.from(info!.areas, a => a * k0); break; }
      case 'Índice': data = Float32Array.from({ length: count }, (_, k) => k * k0); break;
      default: data = new Float32Array(count).fill(k0);
    }
    const name = String(v.nombre || 'valor');
    return faces ? { ...m, prims: { ...m.prims, [name]: { size, data } } } : { ...m, points: { ...m.points, [name]: { size, data } } };
  },
});
defineOp({
  id: 'atrib.promover', label: 'Promover atributo', family: 'atributos', hint: 'Pasa un atributo de los puntos a las caras (media de sus esquinas) o de las caras a los puntos (media de las caras que lo tocan)',
  inputs: [{ key: 'malla', label: 'Malla', type: 'mesh' }], output: 'mesh', backends: ['js'], domain: 'puntos', temporal: 'estático', cost: 'ligero',
  params: [textp('nombre', 'Atributo', 'valor'), selp('direccion', 'Dirección', ['Puntos → caras', 'Caras → puntos']), boolp('borrar', 'Borrar el original', false)],
  cook: (_c, i, v) => {
    const m = meshIn(i), p = facesOf(m), st = starts(p), name = v.nombre as string, toFaces = v.direccion === 'Puntos → caras';
    const src = (toFaces ? m.points : m.prims)[name]; if (!src) throw new Error(`no hay atributo «${name}» en ${toFaces ? 'los puntos' : 'las caras'}`);
    const s = src.size, F = p.counts.length;
    let out: Float32Array;
    if (toFaces) { out = new Float32Array(F * s); for (let f = 0; f < F; f++) { for (let q = 0; q < p.counts[f]; q++) { const k = p.verts[st[f] + q]; for (let c = 0; c < s; c++) out[f * s + c] += src.data[k * s + c]; } for (let c = 0; c < s; c++) out[f * s + c] /= p.counts[f]; } }
    else { const np = nPts(m), cnt = new Uint32Array(np); out = new Float32Array(np * s); for (let f = 0; f < F; f++) for (let q = 0; q < p.counts[f]; q++) { const k = p.verts[st[f] + q]; cnt[k]++; for (let c = 0; c < s; c++) out[k * s + c] += src.data[f * s + c]; } for (let k = 0; k < np; k++) if (cnt[k]) for (let c = 0; c < s; c++) out[k * s + c] /= cnt[k]; }
    const pts = { ...m.points }, prims = { ...m.prims };
    if (v.borrar) delete (toFaces ? pts : prims)[name];
    (toFaces ? prims : pts)[name] = { size: s, data: out };
    return { ...m, points: pts, prims };
  },
});

/* scatter and copy ------------------------------------------------------------------------------ */
defineOp({
  id: 'puntos.dispersar', label: 'Dispersar puntos', family: 'geometria', hint: 'Puntos al azar sobre la superficie (uniformes por área), con normal, escala (pscale) y giro; opcionalmente solo en un grupo de caras',
  inputs: [{ key: 'malla', label: 'Malla', type: 'mesh' }], output: 'mesh', backends: ['js'], domain: 'puntos', temporal: 'estático', cost: 'ligero',
  params: [nump('cantidad', 'Cantidad', 200, 1, 200000, 1), textp('grupo', 'Grupo de caras (vacío = todas)', ''), nump('escalaMin', 'Escala mínima', 0.6, 0, 10), nump('escalaMax', 'Escala máxima', 1, 0, 10), nump('semilla', 'Semilla', 1, 0, 9999, 1)],
  cook: (ctx, i, v) => {
    const m = meshIn(i), I = m.indices, P = m.points.P.data, Nn = m.points.N.data;
    const fmask = groupMask(m, 'caras', v.grupo as string);
    if (v.grupo && !fmask) throw new Error(`no existe el grupo «${v.grupo}»`);
    // triangle → polygon (for group masks on polygon meshes)
    const triFace = new Uint32Array(I.length / 3);
    if (m.polys) { const p = m.polys; let t = 0; for (let f = 0; f < p.counts.length; f++) for (let k = 0; k < p.counts[f] - 2; k++) triFace[t++] = f; }
    else triFace.forEach((_, t) => (triFace[t] = t));
    const cum = new Float64Array(I.length / 3); let tot = 0;
    for (let t = 0; t < I.length / 3; t++) {
      if (fmask && !fmask[triFace[t]]) { cum[t] = tot; continue; }
      const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      tot += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2; cum[t] = tot;
    }
    if (tot <= 0) throw new Error('no hay superficie donde dispersar');
    const rnd = prng(`${ctx.seed}|dispersar|${n(v, 'semilla')}`), cnt = Math.round(n(v, 'cantidad'));
    const out = new Float32Array(cnt * 3), N = new Float32Array(cnt * 3), ps = new Float32Array(cnt), rot = new Float32Array(cnt);
    for (let k = 0; k < cnt; k++) {
      const r = rnd() * tot; let lo = 0, hi = cum.length - 1; while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] < r) lo = mid + 1; else hi = mid; }
      let s = rnd(), t = rnd(); if (s + t > 1) { s = 1 - s; t = 1 - t; }
      const a = I[lo * 3], b = I[lo * 3 + 1], c = I[lo * 3 + 2];
      for (let q = 0; q < 3; q++) { out[k * 3 + q] = P[a * 3 + q] + (P[b * 3 + q] - P[a * 3 + q]) * s + (P[c * 3 + q] - P[a * 3 + q]) * t; N[k * 3 + q] = Nn[a * 3 + q] * (1 - s - t) + Nn[b * 3 + q] * s + Nn[c * 3 + q] * t; }
      const l = Math.hypot(N[k * 3], N[k * 3 + 1], N[k * 3 + 2]) || 1; N[k * 3] /= l; N[k * 3 + 1] /= l; N[k * 3 + 2] /= l;
      ps[k] = n(v, 'escalaMin') + (n(v, 'escalaMax') - n(v, 'escalaMin')) * rnd(); rot[k] = rnd() * Math.PI * 2;
    }
    return { kind: 'mesh', points: { P: { size: 3, data: out }, N: { size: 3, data: N }, pscale: { size: 1, data: ps }, rot: { size: 1, data: rot } }, indices: new Uint32Array(0), polys: { counts: new Uint32Array(0), verts: new Uint32Array(0) }, prims: {}, detail: { puntos: cnt } };
  },
});
/** quaternion rotating +Y onto n, then spinning by `ang` around n */
function alignQuat(nx: number, ny: number, nz: number, ang: number): [number, number, number, number] {
  let qx = nz, qy = 0, qz = -nx, qw = 1 + ny;   // shortest arc from (0,1,0) to n
  if (qw < 1e-6) { qx = 1; qy = 0; qz = 0; qw = 0; }
  const l = Math.hypot(qx, qy, qz, qw); qx /= l; qy /= l; qz /= l; qw /= l;
  const s = Math.sin(ang / 2), c = Math.cos(ang / 2), sx = nx * s, sy = ny * s, sz = nz * s;   // spin about n (world), applied after
  return [c * qx + sx * qw + sy * qz - sz * qy, c * qy - sx * qz + sy * qw + sz * qx, c * qz + sx * qy - sy * qx + sz * qw, c * qw - sx * qx - sy * qy - sz * qz];
}
const rotQ = (q: number[], x: number, y: number, z: number): V3 => {
  const [qx, qy, qz, qw] = q, tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
  return [x + qw * tx + qy * tz - qz * ty, y + qw * ty + qz * tx - qx * tz, z + qw * tz + qx * ty - qy * tx];
};
defineOp({
  id: 'geo.copiar', label: 'Copiar a puntos', family: 'geometria', hint: 'Una copia de la pieza en cada punto, orientada por su normal y escalada por pscale; se exporta como instancias de GPU si se pide',
  inputs: [{ key: 'pieza', label: 'Pieza', type: 'mesh' }, { key: 'puntos', label: 'Puntos (cualquier malla)', type: 'mesh' }], output: 'mesh', backends: ['js'], domain: 'puntos', temporal: 'estático', cost: 'medio',
  params: [nump('escala', 'Escala', 1, 0, 100), boolp('alinear', 'Alinear a la normal', true), boolp('girar', 'Usar el giro de cada punto', true), nump('maximo', 'Máximo de copias', 5000, 1, 100000, 1)],
  cook: (_c, i, v) => {
    const piece = meshIn(i, 'pieza'), pts = meshIn(i, 'puntos');
    const P = pts.points.P.data, N = pts.points.N?.data, ps = pts.points.pscale?.data, rot = pts.points.rot?.data;
    const count = Math.min(P.length / 3, Math.round(n(v, 'maximo')));
    const trs = new Float32Array(count * 10), copies: Mesh[] = [];
    for (let k = 0; k < count; k++) {
      const q = v.alinear && N ? alignQuat(N[k * 3], N[k * 3 + 1], N[k * 3 + 2], v.girar && rot ? rot[k] : 0) : alignQuat(0, 1, 0, v.girar && rot ? rot[k] : 0);
      const s = n(v, 'escala') * (ps ? ps[k] : 1);
      trs.set([P[k * 3], P[k * 3 + 1], P[k * 3 + 2], ...q, s, s, s], k * 10);
    }
    // merged geometry (what later operators and the viewer use)
    const base = piece.points.P.data, bn = piece.points.N.data, np = base.length / 3;
    for (let k = 0; k < count; k++) {
      const t = trs.subarray(k * 10, k * 10 + 10), q = Array.from(t.subarray(3, 7)), s = t[7];
      const cp = Object.fromEntries(Object.entries(piece.points).map(([name, a]) => [name, { size: a.size, data: new Float32Array(a.data) }])) as Record<string, Attribute>;
      for (let j = 0; j < np; j++) {
        const r = rotQ(q, base[j * 3] * s, base[j * 3 + 1] * s, base[j * 3 + 2] * s); cp.P.data[j * 3] = r[0] + t[0]; cp.P.data[j * 3 + 1] = r[1] + t[1]; cp.P.data[j * 3 + 2] = r[2] + t[2];
        const rn = rotQ(q, bn[j * 3], bn[j * 3 + 1], bn[j * 3 + 2]); cp.N.data[j * 3] = rn[0]; cp.N.data[j * 3 + 1] = rn[1]; cp.N.data[j * 3 + 2] = rn[2];
      }
      copies.push({ ...piece, points: cp, source: undefined, instances: undefined });
    }
    if (!copies.length) throw new Error('no hay puntos donde copiar');
    const merged = mergeMeshes(copies);
    return { ...merged, detail: { ...piece.detail, copias: count }, instances: { base: piece, trs }, source: undefined };
  },
});

/* normals and UVs ------------------------------------------------------------------------------- */
defineOp({
  id: 'geo.normales', label: 'Normales', family: 'geometria', hint: 'Suaviza las normales salvo donde dos caras forman un ángulo mayor que el de corte (aristas duras)',
  inputs: [{ key: 'malla', label: 'Malla', type: 'mesh' }], output: 'mesh', backends: ['js'], domain: 'puntos', temporal: 'estático', cost: 'ligero',
  params: [nump('corte', 'Ángulo de corte (grados)', 40, 0, 180, 1)],
  cook: (_c, i, v) => {
    const m = meshIn(i), p = facesOf(m), st = starts(p), info = faceInfo(m.points.P.data, p), cosC = Math.cos((n(v, 'corte') * Math.PI) / 180);
    // faces around each welded position (UV seams must not become hard edges)
    const P = m.points.P.data, wkey = (k: number) => `${Math.round(P[k * 3] * 1e5)},${Math.round(P[k * 3 + 1] * 1e5)},${Math.round(P[k * 3 + 2] * 1e5)}`;
    const around = new Map<string, number[]>();
    for (let f = 0; f < p.counts.length; f++) for (let q = 0; q < p.counts[f]; q++) { const kk = wkey(p.verts[st[f] + q]); (around.get(kk) ?? around.set(kk, []).get(kk)!).push(f); }
    const cornerN = new Float32Array(p.verts.length * 3);
    for (let f = 0; f < p.counts.length; f++) for (let q = 0; q < p.counts[f]; q++) {
      const c = st[f] + q, fs = around.get(wkey(p.verts[c]))!; let x = 0, y = 0, z = 0;
      for (const g of fs) { const d = info.normals[f * 3] * info.normals[g * 3] + info.normals[f * 3 + 1] * info.normals[g * 3 + 1] + info.normals[f * 3 + 2] * info.normals[g * 3 + 2]; if (d >= cosC - 1e-6) { const a = info.areas[g]; x += info.normals[g * 3] * a; y += info.normals[g * 3 + 1] * a; z += info.normals[g * 3 + 2] * a; } }
      const l = Math.hypot(x, y, z) || 1; cornerN[c * 3] = x / l; cornerN[c * 3 + 1] = y / l; cornerN[c * 3 + 2] = z / l;
    }
    const q3 = (c: number) => `${Math.round(cornerN[c * 3] * 1e3)},${Math.round(cornerN[c * 3 + 1] * 1e3)},${Math.round(cornerN[c * 3 + 2] * 1e3)}`;
    const { mesh, cornerPoint } = splitPoints({ ...m, polys: p }, (f, k) => q3(st[f] + k));
    const N = mesh.points.N.data;
    for (let c = 0; c < cornerPoint.length; c++) { const k = cornerPoint[c]; N[k * 3] = cornerN[c * 3]; N[k * 3 + 1] = cornerN[c * 3 + 1]; N[k * 3 + 2] = cornerN[c * 3 + 2]; }
    return { ...mesh, polys: m.polys ? mesh.polys : undefined, indices: m.polys ? mesh.indices : triangulate(mesh.points.P.data, mesh.polys ?? { counts: p.counts, verts: cornerPoint }) };
  },
});
export const UV_MODES = ['Plana (desde arriba)', 'Plana (de frente)', 'Caja', 'Cilíndrica', 'Esférica'];
defineOp({
  id: 'geo.uv', label: 'Proyectar UV', family: 'geometria', hint: 'Coordenadas de textura por proyección plana, de caja, cilíndrica o esférica (con costuras donde hace falta)',
  inputs: [{ key: 'malla', label: 'Malla', type: 'mesh' }], output: 'mesh', backends: ['js'], domain: 'puntos', temporal: 'estático', cost: 'ligero',
  params: [selp('modo', 'Proyección', UV_MODES, 'Caja'), nump('escala', 'Repeticiones', 1, 0.01, 100)],
  cook: (_c, i, v) => {
    const m = meshIn(i), p = facesOf(m), st = starts(p), info = faceInfo(m.points.P.data, p), P = m.points.P.data, sc = n(v, 'escala');
    let lo: V3 = [Infinity, Infinity, Infinity], hi: V3 = [-Infinity, -Infinity, -Infinity];
    for (let k = 0; k < P.length; k += 3) { lo = [Math.min(lo[0], P[k]), Math.min(lo[1], P[k + 1]), Math.min(lo[2], P[k + 2])]; hi = [Math.max(hi[0], P[k]), Math.max(hi[1], P[k + 1]), Math.max(hi[2], P[k + 2])]; }
    const size = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1, ctr: V3 = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
    const cornerUV = new Float32Array(p.verts.length * 2);
    for (let f = 0; f < p.counts.length; f++) {
      const nx = Math.abs(info.normals[f * 3]), ny = Math.abs(info.normals[f * 3 + 1]), nz = Math.abs(info.normals[f * 3 + 2]);
      const ax = nx > ny ? (nx > nz ? 0 : 2) : (ny > nz ? 1 : 2);
      const us: number[] = [];
      for (let q = 0; q < p.counts[f]; q++) {
        const k = p.verts[st[f] + q], x = (P[k * 3] - ctr[0]) / size, y = (P[k * 3 + 1] - ctr[1]) / size, z = (P[k * 3 + 2] - ctr[2]) / size;
        let u: number, w: number;
        // caps of a cylindrical / spherical projection (faces looking along the axis) get a planar one
        const capMode = (v.modo === 'Cilíndrica' || v.modo === 'Esférica') && ny > 0.85 ? 'Plana (desde arriba)' : v.modo;
        switch (capMode) {
          case 'Plana (desde arriba)': u = x + 0.5; w = -z + 0.5; break;
          case 'Plana (de frente)': u = x + 0.5; w = y + 0.5; break;
          case 'Cilíndrica': u = Math.atan2(-z, x) / (2 * Math.PI) + 0.5; w = y + 0.5; break;
          case 'Esférica': u = Math.atan2(-z, x) / (2 * Math.PI) + 0.5; w = Math.acos(Math.max(-1, Math.min(1, -y / (Math.hypot(x, y, z) || 1)))) / Math.PI; break;
          default: [u, w] = ax === 0 ? [z * Math.sign(info.normals[f * 3] || 1) * -1 + 0.5, y + 0.5] : ax === 1 ? [x + 0.5, -z * Math.sign(info.normals[f * 3 + 1] || 1) + 0.5] : [x * Math.sign(info.normals[f * 3 + 2] || 1) + 0.5, y + 0.5];
        }
        us.push(u); cornerUV[(st[f] + q) * 2] = u; cornerUV[(st[f] + q) * 2 + 1] = w;
      }
      // a face that straddles the wrap-around seam gets its small u values moved past 1
      if ((v.modo === 'Cilíndrica' || v.modo === 'Esférica') && ny <= 0.85) { const mx = Math.max(...us), mn = Math.min(...us); if (mx - mn > 0.5) for (let q = 0; q < p.counts[f]; q++) if (cornerUV[(st[f] + q) * 2] < 0.5) cornerUV[(st[f] + q) * 2] += 1; }
    }
    for (let c = 0; c < cornerUV.length; c++) cornerUV[c] *= sc;
    const key = (f: number, k: number) => `${Math.round(cornerUV[(st[f] + k) * 2] * 1e4)},${Math.round(cornerUV[(st[f] + k) * 2 + 1] * 1e4)}`;
    const { mesh, cornerPoint } = splitPoints({ ...m, polys: p }, key);
    const uv = new Float32Array(mesh.points.P.data.length / 3 * 2);
    for (let c = 0; c < cornerPoint.length; c++) { uv[cornerPoint[c] * 2] = cornerUV[c * 2]; uv[cornerPoint[c] * 2 + 1] = cornerUV[c * 2 + 1]; }
    return { ...mesh, points: { ...mesh.points, uv: { size: 2, data: uv } }, polys: m.polys ? mesh.polys : undefined, indices: m.polys ? mesh.indices : triangulate(mesh.points.P.data, mesh.polys ?? { counts: p.counts, verts: cornerPoint }) };
  },
});

/* import, reduce -------------------------------------------------------------------------------- */
defineOp({
  id: 'geo.importar', label: 'Importar modelo', family: 'geometria', hint: 'Un modelo OBJ o glTF guardado dentro del documento; se puede centrar y ajustar de tamaño',
  inputs: [], output: 'mesh', backends: ['js'], domain: 'puntos', temporal: 'estático', cost: 'medio',
  params: [textp('recurso', 'Recurso del documento', ''), boolp('ajustar', 'Centrar y ajustar a la vista', true), nump('tamano', 'Tamaño al ajustar', 2.4, 0.01, 100)],
  validate: p => (p.recurso ? null : 'importa un archivo .obj, .glb o .gltf'),
  cook: (ctx, _i, v) => {
    const a = ctx.assets?.[v.recurso as string]; if (!a) throw new Error(`el documento no tiene el recurso «${v.recurso}»`);
    let m = parseModel(a.name, fromBase64(a.data));
    if (v.ajustar) {
      const P = new Float32Array(m.points.P.data); let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (let k = 0; k < P.length; k += 3) for (let q = 0; q < 3; q++) { lo[q] = Math.min(lo[q], P[k + q]); hi[q] = Math.max(hi[q], P[k + q]); }
      const c = lo.map((x, q) => (x + hi[q]) / 2), s = n(v, 'tamano') / (Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1);
      for (let k = 0; k < P.length; k += 3) for (let q = 0; q < 3; q++) P[k + q] = (P[k + q] - c[q]) * s;
      m = { ...m, points: { ...m.points, P: { size: 3, data: P } } };
    }
    return { ...m, detail: { ...m.detail, archivo: a.name } };
  },
});
defineOp({
  id: 'geo.reducir', label: 'Reducir polígonos', family: 'malla', hint: 'Menos triángulos con la menor pérdida de forma (métrica de error cuádrica); los bordes abiertos se conservan',
  inputs: [{ key: 'malla', label: 'Malla', type: 'mesh' }], output: 'mesh', backends: ['js'], domain: 'puntos', temporal: 'estático', cost: 'pesado',
  params: [nump('proporcion', 'Conservar (proporción de triángulos)', 0.25, 0.01, 1, 0.01)],
  cook: (ctx, i, v) => { const m = meshIn(i); if (n(v, 'proporcion') >= 0.999) return m; return decimate(m, Math.max(4, Math.round((m.indices.length / 3) * n(v, 'proporcion'))), ctx.signal); },
});
export const _keep = pointNormals;
