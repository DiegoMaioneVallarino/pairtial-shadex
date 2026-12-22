/**
 * Explicit geometry (SOP-like): parametric primitives with UVs, curves, and the generators that turn
 * curves into surfaces (revolve, loft, sweep) plus polygon extrusion.
 */
import { defineOp, type ParamValues, type Inputs } from '../registry';
import { buildMesh, polys, facesOf, starts, faceInfo, triangulate, pointNormals, GROUP, groupMask, type V3 } from '../geo';
import { parsePoints, bezier, catmullRom, bspline, resample, rmFrames, curveLength, type Pt } from '../curvemath';
import { nump, selp, boolp } from './fields';
import type { Attribute, CurvesValue, Mesh } from '../types';

const n = (p: ParamValues, k: string) => p[k] as number;
const TAU = Math.PI * 2;
export const textp = (key: string, label: string, def: string, hint?: string) => ({ key, label, type: 'text' as const, default: def, hint });

/* curves value helpers ------------------------------------------------------------------------- */
export function curvesFrom(list: Pt[][], closed: boolean[] = []): CurvesValue {
  const pts: number[] = [], off = [0]; let ext = 0.5;
  for (const c of list) { for (const p of c) { pts.push(p[0], p[1], p[2]); ext = Math.max(ext, Math.abs(p[0]), Math.abs(p[1]), Math.abs(p[2])); } off.push(pts.length / 3); }
  return { kind: 'curves', points: new Float32Array(pts), offsets: new Uint32Array(off), speed: new Float32Array(pts.length / 3).fill(1), extent: ext * 1.1, closed: Uint8Array.from(list.map((_, i) => (closed[i] ? 1 : 0))) };
}
export function curveList(cv: CurvesValue): { pts: Pt[]; closed: boolean }[] {
  const out: { pts: Pt[]; closed: boolean }[] = [];
  for (let c = 0; c + 1 < cv.offsets.length; c++) {
    const pts: Pt[] = []; for (let i = cv.offsets[c]; i < cv.offsets[c + 1]; i++) pts.push([cv.points[i * 3], cv.points[i * 3 + 1], cv.points[i * 3 + 2]]);
    out.push({ pts, closed: !!cv.closed?.[c] });
  }
  return out;
}
/** flip every polygon when the (closed) mesh has negative volume, so faces point outwards */
export function orientOutward(m: Mesh): Mesh {
  const P = m.points.P.data, I = m.indices; let vol = 0;
  for (let t = 0; t < I.length; t += 3) { const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3; vol += P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c]); }
  if (vol >= 0) return m;
  return flipFaces(m);
}
export function flipFaces(m: Mesh): Mesh {
  const p = facesOf(m), st = starts(p), verts = new Uint32Array(p.verts.length);
  for (let f = 0; f < p.counts.length; f++) { const o = st[f], c = p.counts[f]; for (let k = 0; k < c; k++) verts[o + k] = p.verts[o + (c - k) % c]; }
  const np = { counts: p.counts, verts };
  const N = m.points.N ? { size: 3 as const, data: Float32Array.from(m.points.N.data, x => -x) } : undefined;
  return { ...m, polys: m.polys ? np : undefined, indices: m.polys ? triangulate(m.points.P.data, np) : verts, points: N ? { ...m.points, N } : m.points };
}

/* primitives ------------------------------------------------------------------------------------ */
const prim = (id: string, label: string, hint: string, params: ReturnType<typeof nump>[], build: (v: ParamValues) => Mesh) =>
  defineOp({ id, label, hint, family: 'geometria', inputs: [], output: 'mesh', backends: ['js'], domain: 'puntos', temporal: 'estático', cost: 'ligero', params, cook: (_c, _i, v) => build(v) });

prim('geo.rejilla', 'Rejilla (plano)', 'Plano en XZ dividido en cuadriláteros, con UV', [nump('x', 'Ancho', 2, 0.01, 50), nump('z', 'Fondo', 2, 0.01, 50), nump('nx', 'Divisiones X', 10, 1, 400, 1), nump('nz', 'Divisiones Z', 10, 1, 400, 1)], v => {
  const nx = Math.round(n(v, 'nx')), nz = Math.round(n(v, 'nz')), P: number[] = [], uv: number[] = [], N: number[] = [], c: number[] = [], vs: number[] = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { P.push((i / nx - 0.5) * n(v, 'x'), 0, (j / nz - 0.5) * n(v, 'z')); uv.push(i / nx, j / nz); N.push(0, 1, 0); }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; c.push(4); vs.push(a, a + nx + 1, a + nx + 2, a + 1); }
  return buildMesh(P, polys(c, vs), { uv, N, detail: { primitiva: 'rejilla' } });
});
/** each face of the box is its own grid (UV seams and hard edges, as a box should have) */
prim('geo.caja', 'Caja', 'Caja de seis caras subdivididas, con UV por cara y aristas duras', [nump('x', 'Ancho', 1, 0.01, 50), nump('y', 'Alto', 1, 0.01, 50), nump('z', 'Fondo', 1, 0.01, 50), nump('div', 'Divisiones por cara', 1, 1, 64, 1)], v => {
  const d = Math.round(n(v, 'div')), S: V3 = [n(v, 'x') / 2, n(v, 'y') / 2, n(v, 'z') / 2];
  const P: number[] = [], uv: number[] = [], N: number[] = [], c: number[] = [], vs: number[] = [];
  // face = normal axis, sign; (u, w) axes chosen so the winding faces outwards
  const faces: [number, number, number, number][] = [[0, 1, 2, 1], [0, -1, 1, 2], [1, 1, 0, 2], [1, -1, 2, 0], [2, 1, 1, 0], [2, -1, 0, 1]];
  // reorder so u × w = +axis for sign +1
  for (const [ax, sg, u0, w0] of faces) {
    let u = u0, w = w0;
    const cr = (u === 0 && w === 1) || (u === 1 && w === 2) || (u === 2 && w === 0) ? 1 : -1;   // sign of (e_u × e_w)·e_ax
    if (cr * sg < 0) [u, w] = [w, u];
    const base = P.length / 3;
    for (let j = 0; j <= d; j++) for (let i = 0; i <= d; i++) {
      const p: V3 = [0, 0, 0]; p[ax] = sg * S[ax]; p[u] = (i / d * 2 - 1) * S[u]; p[w] = (j / d * 2 - 1) * S[w];
      P.push(...p); uv.push(i / d, j / d); const nn: V3 = [0, 0, 0]; nn[ax] = sg; N.push(...nn);
    }
    for (let j = 0; j < d; j++) for (let i = 0; i < d; i++) { const a = base + j * (d + 1) + i; c.push(4); vs.push(a, a + 1, a + d + 2, a + d + 1); }
  }
  return buildMesh(P, polys(c, vs), { uv, N, detail: { primitiva: 'caja' } });
});
prim('geo.esfera', 'Esfera UV', 'Esfera por meridianos y paralelos, con UV y normales exactas', [nump('radio', 'Radio', 1, 0.01, 50), nump('filas', 'Paralelos', 16, 3, 256, 1), nump('columnas', 'Meridianos', 32, 3, 512, 1)], v => {
  const R = n(v, 'radio'), rows = Math.round(n(v, 'filas')), cols = Math.round(n(v, 'columnas'));
  const P: number[] = [], uv: number[] = [], N: number[] = [], c: number[] = [], vs: number[] = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const th = (j / rows) * Math.PI, ph = (i / cols) * TAU;
    const x = Math.sin(th) * Math.cos(ph), y = -Math.cos(th), z = -Math.sin(th) * Math.sin(ph);
    P.push(x * R, y * R, z * R); N.push(x, y, z); uv.push(i / cols, j / rows);
  }
  const id = (i: number, j: number) => j * (cols + 1) + i;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const a = id(i, j), b = id(i + 1, j), cc = id(i + 1, j + 1), d = id(i, j + 1);
    if (j === 0) { c.push(3); vs.push(a, cc, d); } else if (j === rows - 1) { c.push(3); vs.push(a, b, d); } else { c.push(4); vs.push(a, b, cc, d); }
  }
  return buildMesh(P, polys(c, vs), { uv, N, detail: { primitiva: 'esfera' } });
});
prim('geo.cilindro', 'Cilindro / cono', 'Cilindro o tronco de cono con tapas; radio superior 0 = cono', [nump('radio', 'Radio inferior', 0.5, 0, 50), nump('radioArriba', 'Radio superior', 0.5, 0, 50), nump('alto', 'Altura', 2, 0.01, 50), nump('lados', 'Lados', 24, 3, 512, 1), nump('pisos', 'Divisiones de altura', 1, 1, 256, 1), { key: 'tapas', label: 'Tapas', type: 'bool', default: true } as never], v => {
  const r0 = n(v, 'radio'), r1 = n(v, 'radioArriba'), H = n(v, 'alto'), sides = Math.round(n(v, 'lados')), rows = Math.round(n(v, 'pisos'));
  const P: number[] = [], uv: number[] = [], N: number[] = [], c: number[] = [], vs: number[] = [];
  const slope = (r0 - r1) / H;
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= sides; i++) {
    const t = j / rows, r = r0 + (r1 - r0) * t, a = (i / sides) * TAU, cx = Math.cos(a), sz = -Math.sin(a);
    P.push(r * cx, -H / 2 + H * t, r * sz); const l = Math.hypot(1, slope); N.push(cx / l, slope / l, sz / l); uv.push(i / sides, t);
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < sides; i++) {
    const a = j * (sides + 1) + i, b = a + 1, cc = a + sides + 2, d = a + sides + 1;
    // a ring of radius 0 is a tip: triangles meet there instead of zero-area quads
    if (j === 0 && r0 < 1e-6) { c.push(3); vs.push(a, cc, d); } else if (j === rows - 1 && r1 < 1e-6) { c.push(3); vs.push(a, b, d); } else { c.push(4); vs.push(a, b, cc, d); }
  }
  if (v.tapas) for (const [y, r, up] of [[-H / 2, r0, -1], [H / 2, r1, 1]] as const) {
    if (r < 1e-6) continue;
    const base = P.length / 3, ring: number[] = [];
    for (let i = 0; i < sides; i++) { const a = (i / sides) * TAU; P.push(r * Math.cos(a), y, -r * Math.sin(a)); N.push(0, up, 0); uv.push(0.5 + 0.5 * Math.cos(a), 0.5 + 0.5 * Math.sin(a)); ring.push(base + i); }
    c.push(sides); vs.push(...(up > 0 ? ring : ring.slice().reverse()));
  }
  return buildMesh(P, polys(c, vs), { uv, N, detail: { primitiva: 'cilindro' } });
});
prim('geo.toro', 'Toro', 'Anillo con UV y normales exactas', [nump('mayor', 'Radio del anillo', 1, 0.01, 50), nump('menor', 'Grosor', 0.3, 0.005, 25), nump('lados', 'Lados del tubo', 16, 3, 256, 1), nump('anillos', 'Segmentos del anillo', 48, 3, 512, 1)], v => {
  const R = n(v, 'mayor'), r = n(v, 'menor'), s = Math.round(n(v, 'lados')), m = Math.round(n(v, 'anillos'));
  const P: number[] = [], uv: number[] = [], N: number[] = [], c: number[] = [], vs: number[] = [];
  for (let j = 0; j <= m; j++) for (let i = 0; i <= s; i++) {
    const u = (j / m) * TAU, w = (i / s) * TAU, cx = Math.cos(u), sz = -Math.sin(u);
    const nx = Math.cos(w) * cx, ny = Math.sin(w), nz = Math.cos(w) * sz;
    P.push(R * cx + r * nx, r * ny, R * sz + r * nz); N.push(nx, ny, nz); uv.push(j / m, i / s);
  }
  for (let j = 0; j < m; j++) for (let i = 0; i < s; i++) { const a = j * (s + 1) + i, b = a + s + 1; c.push(4); vs.push(a, b, b + 1, a + 1); }
  return buildMesh(P, polys(c, vs), { uv, N, detail: { primitiva: 'toro' } });
});

/* curves ---------------------------------------------------------------------------------------- */
export const CURVE_KINDS = ['Polilínea', 'Bézier', 'Catmull-Rom (pasa por los puntos)', 'B-spline (suave)'];
defineOp({
  id: 'curva.puntos', label: 'Curva por puntos', family: 'curvas', hint: 'Curva desde puntos de control escritos como «x, y, z; x, y, z; …» (z opcional)',
  inputs: [], output: 'curves', backends: ['js'], domain: 'puntos', temporal: 'estático', cost: 'ligero',
  params: [textp('puntos', 'Puntos de control', '0, -1; 0.6, -0.9; 0.35, 0; 0.5, 0.8; 0.3, 1'), selp('tipo', 'Tipo', CURVE_KINDS, 'Catmull-Rom (pasa por los puntos)'), nump('muestras', 'Muestras por tramo', 12, 1, 200, 1), boolp('cerrada', 'Cerrada', false)],
  validate: p => (parsePoints(p.puntos as string).length < 2 ? 'hacen falta al menos dos puntos' : null),
  cook: (_c, _i, v) => {
    const ctrl = parsePoints(v.puntos as string), per = Math.round(n(v, 'muestras')), closed = !!v.cerrada;
    let pts: Pt[];
    switch (v.tipo) {
      case 'Bézier': pts = bezier(closed ? [...ctrl, ctrl[0]] : ctrl, per * Math.max(1, ctrl.length - 1)); break;
      case 'B-spline (suave)': pts = bspline(ctrl, per, closed); break;
      case 'Polilínea': pts = ctrl; break;
      default: pts = catmullRom(ctrl, per, closed);
    }
    if (closed && v.tipo === 'Bézier') pts.pop();
    return curvesFrom([pts], [closed]);
  },
});
defineOp({
  id: 'curva.circulo', label: 'Círculo / estrella', family: 'curvas', hint: 'Círculo cerrado; con ondas da flores, estrellas o engranajes',
  inputs: [], output: 'curves', backends: ['js'], domain: 'puntos', temporal: 'estático', cost: 'ligero',
  params: [nump('radio', 'Radio', 0.5, 0.001, 50), nump('lados', 'Puntos', 64, 3, 2048, 1), selp('plano', 'Plano', ['XZ', 'XY', 'YZ']), nump('ondas', 'Ondas', 0, 0, 64, 1), nump('profundidad', 'Profundidad de las ondas', 0.2, -1, 1)],
  cook: (_c, _i, v) => {
    const k = Math.round(n(v, 'lados')), pts: Pt[] = [];
    for (let i = 0; i < k; i++) {
      const a = (i / k) * TAU, r = n(v, 'radio') * (1 + n(v, 'profundidad') * (n(v, 'ondas') ? Math.cos(a * Math.round(n(v, 'ondas'))) : 0));
      const x = r * Math.cos(a), y = r * Math.sin(a);
      pts.push(v.plano === 'XY' ? [x, y, 0] : v.plano === 'YZ' ? [0, x, y] : [x, 0, -y]);
    }
    return curvesFrom([pts], [true]);
  },
});
defineOp({
  id: 'curva.helice', label: 'Hélice', family: 'curvas', hint: 'Espiral alrededor del eje vertical; con radio final distinto, espiral cónica',
  inputs: [], output: 'curves', backends: ['js'], domain: 'puntos', temporal: 'estático', cost: 'ligero',
  params: [nump('radio', 'Radio', 0.5, 0, 50), nump('radioFinal', 'Radio final', 0.5, 0, 50), nump('alto', 'Altura', 2, 0, 50), nump('vueltas', 'Vueltas', 3, 0.1, 100), nump('muestras', 'Muestras', 200, 4, 5000, 1)],
  cook: (_c, _i, v) => {
    const k = Math.round(n(v, 'muestras')), pts: Pt[] = [];
    for (let i = 0; i <= k; i++) { const t = i / k, a = t * n(v, 'vueltas') * TAU, r = n(v, 'radio') + (n(v, 'radioFinal') - n(v, 'radio')) * t; pts.push([r * Math.cos(a), -n(v, 'alto') / 2 + n(v, 'alto') * t, -r * Math.sin(a)]); }
    return curvesFrom([pts]);
  },
});
defineOp({
  id: 'curva.remuestrear', label: 'Remuestrear curva', family: 'curvas', hint: 'Puntos a distancias iguales a lo largo de cada curva (por cantidad o por longitud de tramo)',
  inputs: [{ key: 'curvas', label: 'Curvas', type: 'curves' }], output: 'curves', backends: ['js'], domain: 'puntos', temporal: 'estático', cost: 'ligero',
  params: [selp('modo', 'Modo', ['Cantidad', 'Longitud del tramo']), nump('cantidad', 'Puntos por curva', 32, 2, 10000, 1), nump('tramo', 'Longitud del tramo', 0.05, 0.0005, 10, 0.0005)],
  cook: (_c, i, v) => {
    const cs = curveList(i.curvas as CurvesValue);
    return curvesFrom(cs.map(c => resample(c.pts, v.modo === 'Cantidad' ? Math.round(n(v, 'cantidad')) : Math.max(2, Math.round(curveLength(c.pts, c.closed) / n(v, 'tramo')) + (c.closed ? 0 : 1)), c.closed)), cs.map(c => c.closed));
  },
});
defineOp({
  id: 'curva.transformar', label: 'Transformar curvas', family: 'curvas', hint: 'Mueve, gira (grados) y escala las curvas',
  inputs: [{ key: 'curvas', label: 'Curvas', type: 'curves' }], output: 'curves', backends: ['js'], domain: 'puntos', temporal: 'estático', cost: 'ligero',
  params: [nump('tx', 'Mover X', 0, -50, 50), nump('ty', 'Mover Y', 0, -50, 50), nump('tz', 'Mover Z', 0, -50, 50), nump('rx', 'Girar X', 0, -180, 180, 1), nump('ry', 'Girar Y', 0, -180, 180, 1), nump('rz', 'Girar Z', 0, -180, 180, 1), nump('s', 'Escala', 1, 0.001, 100)],
  cook: (_c, i, v) => {
    const cs = curveList(i.curvas as CurvesValue), R = rotMatrix(n(v, 'rx'), n(v, 'ry'), n(v, 'rz')), s = n(v, 's');
    return curvesFrom(cs.map(c => c.pts.map(p => { const q = mulM(R, p); return [q[0] * s + n(v, 'tx'), q[1] * s + n(v, 'ty'), q[2] * s + n(v, 'tz')] as Pt; })), cs.map(c => c.closed));
  },
});
export function rotMatrix(ax: number, ay: number, az: number): number[] {
  const r = (d: number) => (d * Math.PI) / 180, [cx, sx, cy, sy, cz, sz] = [Math.cos(r(ax)), Math.sin(r(ax)), Math.cos(r(ay)), Math.sin(r(ay)), Math.cos(r(az)), Math.sin(r(az))];
  return [cz * cy, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx, sz * cy, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx, -sy, cy * sx, cy * cx];
}
export const mulM = (R: number[], p: ArrayLike<number>): V3 => [R[0] * p[0] + R[1] * p[1] + R[2] * p[2], R[3] * p[0] + R[4] * p[1] + R[5] * p[2], R[6] * p[0] + R[7] * p[1] + R[8] * p[2]];

/* generators ------------------------------------------------------------------------------------ */
/** ring helper: grid of rows × cols points (cols+1 with a UV seam when the ring is closed) → quads */
function gridFaces(rows: number, cols: number, closedU: boolean, c: number[], vs: number[], base = 0) {
  const W = cols + (closedU ? 1 : 0);
  for (let j = 0; j + 1 < rows; j++) for (let i = 0; i < (closedU ? cols : cols - 1); i++) { const a = base + j * W + i; c.push(4); vs.push(a, a + W, a + W + 1, a + 1); }
}
function capFace(P: number[], uv: number[], N: number[], ring: V3[], flip: boolean, c: number[], vs: number[]) {
  // planar cap: own points (hard edge), UV from the ring's bounding box in its plane
  let cx = 0, cy = 0, cz = 0; for (const p of ring) { cx += p[0]; cy += p[1]; cz += p[2]; } cx /= ring.length; cy /= ring.length; cz /= ring.length;
  const base = P.length / 3; let rmax = 1e-6;
  for (const p of ring) rmax = Math.max(rmax, Math.hypot(p[0] - cx, p[1] - cy, p[2] - cz));
  ring.forEach(p => { P.push(...p); N.push(0, 0, 0); uv.push(0.5 + (p[0] - cx) / (2 * rmax), 0.5 + (p[2] - cz + p[1] - cy) / (2 * rmax)); });
  const ids = ring.map((_, i) => base + i);
  c.push(ring.length); vs.push(...(flip ? ids.reverse() : ids));
}
defineOp({
  id: 'geo.revolucion', label: 'Revolución', family: 'geometria', hint: 'Gira un perfil (x = radio, y = altura) alrededor del eje vertical: jarrones, columnas, copas, peones',
  inputs: [{ key: 'perfil', label: 'Perfil', type: 'curves' }], output: 'mesh', backends: ['js'], domain: 'puntos', temporal: 'estático', cost: 'ligero',
  params: [nump('segmentos', 'Segmentos', 48, 3, 1024, 1), nump('angulo', 'Ángulo (grados)', 360, 1, 360, 1), boolp('tapar', 'Tapar los extremos abiertos', true)],
  cook: (_c, i, v) => {
    const prof = curveList(i.perfil as CurvesValue)[0]; if (!prof || prof.pts.length < 2) throw new Error('el perfil necesita al menos dos puntos');
    const segs = Math.round(n(v, 'segmentos')), full = n(v, 'angulo') >= 359.999, A = (n(v, 'angulo') * Math.PI) / 180;
    const pr = prof.pts, rows = pr.length, cols = full ? segs : segs + 1;
    const L = curveLength(pr); let acc = 0;
    const P: number[] = [], uv: number[] = [], N: number[] = [], c: number[] = [], vs: number[] = [];
    for (let j = 0; j < rows; j++) {
      if (j) acc += Math.hypot(pr[j][0] - pr[j - 1][0], pr[j][1] - pr[j - 1][1]);
      const r = Math.abs(pr[j][0]);
      for (let k = 0; k <= (full ? segs : segs); k++) { const a = (k / segs) * A; P.push(r * Math.cos(a), pr[j][1], -r * Math.sin(a)); uv.push(k / segs, acc / (L || 1)); N.push(0, 0, 0); }
    }
    const W = (full ? segs : segs) + 1;
    for (let j = 0; j + 1 < rows; j++) for (let k = 0; k < segs; k++) {
      const a = j * W + k, b = a + 1, cc = a + W + 1, d = a + W;
      const ra = Math.abs(pr[j][0]) < 1e-6, rb = Math.abs(pr[j + 1][0]) < 1e-6;
      if (ra && rb) continue;
      if (ra) { c.push(3); vs.push(a, cc, d); } else if (rb) { c.push(3); vs.push(a, b, d); } else { c.push(4); vs.push(a, b, cc, d); }
    }
    void cols;
    if (v.tapar && full && !prof.closed) for (const j of [0, rows - 1]) {
      if (Math.abs(pr[j][0]) < 1e-6) continue;
      const ring: V3[] = []; for (let k = 0; k < segs; k++) { const a = (k / segs) * A; ring.push([Math.abs(pr[j][0]) * Math.cos(a), pr[j][1], -Math.abs(pr[j][0]) * Math.sin(a)]); }
      capFace(P, uv, N, ring, j === 0, c, vs);
    }
    let m = buildMesh(P, polys(c, vs), { uv, detail: { generador: 'revolución' } });
    m = orientOutward(m);
    return weldSeamNormals(m);
  },
});
/** points that coincide (UV seams) share one averaged normal, so seams do not show in the shading */
export function weldSeamNormals(m: Mesh): Mesh {
  const P = m.points.P.data, N = new Float32Array(m.points.N.data), key = new Map<string, number[]>();
  for (let i = 0; i < P.length / 3; i++) { const k = `${Math.round(P[i * 3] * 1e5)},${Math.round(P[i * 3 + 1] * 1e5)},${Math.round(P[i * 3 + 2] * 1e5)}`; (key.get(k) ?? key.set(k, []).get(k)!).push(i); }
  for (const ids of key.values()) {
    if (ids.length < 2) continue;
    // only merge normals that already agree roughly (a seam), never a hard edge
    const a = ids[0]; let sx = 0, sy = 0, sz = 0; const ok = ids.filter(i => N[i * 3] * N[a * 3] + N[i * 3 + 1] * N[a * 3 + 1] + N[i * 3 + 2] * N[a * 3 + 2] > 0.5);
    for (const i of ok) { sx += N[i * 3]; sy += N[i * 3 + 1]; sz += N[i * 3 + 2]; }
    const l = Math.hypot(sx, sy, sz) || 1; for (const i of ok) { N[i * 3] = sx / l; N[i * 3 + 1] = sy / l; N[i * 3 + 2] = sz / l; }
  }
  return { ...m, points: { ...m.points, N: { size: 3, data: N } } };
}

defineOp({
  id: 'geo.loft', label: 'Loft entre curvas', family: 'geometria', hint: 'Superficie que pasa por varias curvas en orden (secciones): las remuestrea al mismo número de puntos y las une',
  inputs: [{ key: 'curvas', label: 'Secciones', type: 'curves', multi: true }], output: 'mesh', backends: ['js'], domain: 'puntos', temporal: 'estático', cost: 'ligero',
  params: [nump('puntos', 'Puntos por sección', 48, 3, 2048, 1), selp('interpolar', 'Entre secciones', ['Recto', 'Suave (Catmull-Rom)']), nump('pasos', 'Pasos entre secciones (suave)', 6, 1, 64, 1), boolp('tapar', 'Tapar primera y última', true)],
  cook: (_c, i, v) => {
    const all = ((i.curvas as CurvesValue[]) ?? []).flatMap(curveList);
    if (all.length < 2) throw new Error('hacen falta al menos dos secciones');
    const k = Math.round(n(v, 'puntos')), closedU = all.every(c => c.closed);
    let secs = all.map(c => resample(c.pts, k, closedU));
    if (v.interpolar !== 'Recto') {
      // smooth through the sections: each column of points becomes a Catmull-Rom curve
      const per = Math.round(n(v, 'pasos')), cols = secs[0].map((_, q) => catmullRom(secs.map(s => s[q]), per, false));
      secs = cols[0].map((_, r) => cols.map(col => col[r]));
    }
    const rows = secs.length, P: number[] = [], uv: number[] = [], N: number[] = [], c: number[] = [], vs: number[] = [];
    for (let r = 0; r < rows; r++) { const s = secs[r]; for (let q = 0; q <= (closedU ? k : k - 1); q++) { const p = s[q % k]; P.push(...p); uv.push(q / (closedU ? k : k - 1), r / (rows - 1)); N.push(0, 0, 0); } }
    gridFaces(rows, closedU ? k : k, closedU, c, vs);
    // caps wound like the side quads (first ring as is, last ring reversed); orientOutward then fixes the whole
    if (v.tapar && closedU) { capFace(P, uv, N, secs[0] as V3[], false, c, vs); capFace(P, uv, N, secs[rows - 1] as V3[], true, c, vs); }
    let m = buildMesh(P, polys(c, vs), { uv, detail: { generador: 'loft' } });
    if (v.tapar && closedU) m = orientOutward(m);
    return weldSeamNormals(m);
  },
});

defineOp({
  id: 'geo.barrido', label: 'Barrido (sweep)', family: 'geometria', hint: 'Lleva un perfil a lo largo de un camino con marcos que no giran solos; con estrechamiento y torsión',
  inputs: [{ key: 'camino', label: 'Camino', type: 'curves' }, { key: 'perfil', label: 'Perfil (en el plano XY)', type: 'curves', optional: true }], output: 'mesh', backends: ['js'], domain: 'puntos', temporal: 'estático', cost: 'medio',
  params: [nump('radio', 'Radio (sin perfil)', 0.1, 0.001, 20), nump('lados', 'Lados (sin perfil)', 12, 3, 256, 1), nump('escalaInicio', 'Escala al inicio', 1, 0, 10), nump('escalaFin', 'Escala al final', 1, 0, 10), nump('giro', 'Torsión total (grados)', 0, -7200, 7200, 1), boolp('tapar', 'Tapar los extremos', true)],
  cook: (_c, i, v) => {
    const paths = curveList(i.camino as CurvesValue);
    let prof: Pt[], profClosed = true;
    if (i.perfil) { const pc = curveList(i.perfil as CurvesValue)[0]; prof = pc.pts; profClosed = pc.closed; }
    else { const s = Math.round(n(v, 'lados')); prof = Array.from({ length: s }, (_, k) => [Math.cos((k / s) * TAU) * n(v, 'radio'), Math.sin((k / s) * TAU) * n(v, 'radio'), 0] as Pt); }
    const P: number[] = [], uv: number[] = [], N: number[] = [], c: number[] = [], vs: number[] = [];
    const k = prof.length;
    for (const path of paths) {
      const pts = path.pts; if (pts.length < 2) continue;
      const fr = rmFrames(pts, path.closed), rows = pts.length, base = P.length / 3, L = curveLength(pts); let acc = 0;
      for (let r = 0; r < rows; r++) {
        if (r) acc += Math.hypot(pts[r][0] - pts[r - 1][0], pts[r][1] - pts[r - 1][1], pts[r][2] - pts[r - 1][2]);
        const t = acc / (L || 1), sc = n(v, 'escalaInicio') + (n(v, 'escalaFin') - n(v, 'escalaInicio')) * t, tw = (n(v, 'giro') * Math.PI / 180) * t;
        const cs = Math.cos(tw), sn = Math.sin(tw);
        for (let q = 0; q <= (profClosed ? k : k - 1); q++) {
          const pp = prof[q % k], x = (pp[0] * cs - pp[1] * sn) * sc, y = (pp[0] * sn + pp[1] * cs) * sc;
          P.push(pts[r][0] + fr.N[r][0] * x + fr.B[r][0] * y, pts[r][1] + fr.N[r][1] * x + fr.B[r][1] * y, pts[r][2] + fr.N[r][2] * x + fr.B[r][2] * y);
          uv.push(q / (profClosed ? k : k - 1), t); N.push(0, 0, 0);
        }
      }
      gridFaces(rows, k, profClosed, c, vs, base);
      if (v.tapar && profClosed && !path.closed) {
        const W = k + 1, ring = (r: number) => Array.from({ length: k }, (_, q) => [P[(base + r * W + q) * 3], P[(base + r * W + q) * 3 + 1], P[(base + r * W + q) * 3 + 2]] as V3);
        if (n(v, 'escalaInicio') > 1e-6) capFace(P, uv, N, ring(0), false, c, vs);
        if (n(v, 'escalaFin') > 1e-6) capFace(P, uv, N, ring(rows - 1), true, c, vs);
      }
    }
    let m = buildMesh(P, polys(c, vs), { uv, detail: { generador: 'barrido' } });
    if (v.tapar && profClosed) m = orientOutward(m);
    return weldSeamNormals(m);
  },
});

defineOp({
  id: 'geo.extruir', label: 'Extruir caras', family: 'geometria', hint: 'Saca cada cara (o las de un grupo) a lo largo de su normal, con borde hacia dentro (inset): paneles, almenas, detalles',
  inputs: [{ key: 'malla', label: 'Malla', type: 'mesh' }], output: 'mesh', backends: ['js'], domain: 'puntos', temporal: 'estático', cost: 'ligero',
  params: [textp('grupo', 'Grupo de caras (vacío = todas)', ''), nump('distancia', 'Distancia', 0.1, -10, 10, 0.001), nump('inset', 'Borde hacia dentro (0–1)', 0.2, 0, 0.95), nump('repetir', 'Repeticiones', 1, 1, 8, 1)],
  cook: (_c, i, v) => {
    let m = i.malla as Mesh;
    for (let rep = 0; rep < Math.round(n(v, 'repetir')); rep++) m = extrude(m, groupMask(m, 'caras', (v.grupo as string) || (rep ? 'extruidas' : '')), n(v, 'distancia'), n(v, 'inset'));
    return m;
  },
});
/** individual-face extrusion with inset; new tops form the group «extruidas», new sides «lados» */
export function extrude(m: Mesh, mask: Uint8Array | null, dist: number, inset: number): Mesh {
  const p = facesOf(m), st = starts(p), P0 = m.points.P.data, np0 = P0.length / 3;
  const info = faceInfo(P0, p);
  const pts: Record<string, number[]> = {}; for (const [k, a] of Object.entries(m.points)) pts[k] = Array.from(a.data);
  const counts: number[] = [], verts: number[] = [], primSrc: number[] = [], tops: number[] = [], sides: number[] = [];
  let next = np0;
  for (let f = 0; f < p.counts.length; f++) {
    const cnt = p.counts[f], o = st[f], vs = Array.from(p.verts.subarray(o, o + cnt));
    if (mask && !mask[f]) { counts.push(cnt); verts.push(...vs); primSrc.push(f); tops.push(0); sides.push(0); continue; }
    const nx = info.normals[f * 3], ny = info.normals[f * 3 + 1], nz = info.normals[f * 3 + 2], cx = info.centroids[f * 3], cy = info.centroids[f * 3 + 1], cz = info.centroids[f * 3 + 2];
    const top: number[] = [];
    for (const q of vs) {
      for (const [k, a] of Object.entries(m.points)) for (let s = 0; s < a.size; s++) pts[k].push(a.data[q * a.size + s]);
      const id = next++;
      const x = P0[q * 3], y = P0[q * 3 + 1], z = P0[q * 3 + 2];
      pts.P[id * 3] = x + (cx - x) * inset + nx * dist; pts.P[id * 3 + 1] = y + (cy - y) * inset + ny * dist; pts.P[id * 3 + 2] = z + (cz - z) * inset + nz * dist;
      top.push(id);
    }
    for (let k = 0; k < cnt; k++) { const a = vs[k], b = vs[(k + 1) % cnt], ta = top[k], tb = top[(k + 1) % cnt]; counts.push(4); verts.push(a, b, tb, ta); primSrc.push(f); tops.push(0); sides.push(1); }
    counts.push(cnt); verts.push(...top); primSrc.push(f); tops.push(1); sides.push(0);
  }
  const points: Record<string, Attribute> = {}; for (const [k, a] of Object.entries(m.points)) points[k] = { size: a.size, data: Float32Array.from(pts[k]) };
  const prims: Record<string, Attribute> = {};
  for (const [k, a] of Object.entries(m.prims)) { if (a.data.length !== p.counts.length * a.size) continue; const d = new Float32Array(primSrc.length * a.size); primSrc.forEach((f, j) => { for (let s = 0; s < a.size; s++) d[j * a.size + s] = a.data[f * a.size + s]; }); prims[k] = { size: a.size, data: d }; }
  prims[GROUP('extruidas')] = { size: 1, data: Float32Array.from(tops) };
  prims[GROUP('lados')] = { size: 1, data: Float32Array.from(sides) };
  const np = polys(counts, verts);
  return { ...m, points: { ...points, N: { size: 3, data: pointNormals(points.P.data, np) } }, polys: np, indices: triangulate(points.P.data, np), prims, source: undefined, instances: undefined };
}

export const _unused = (_: Inputs) => _;
