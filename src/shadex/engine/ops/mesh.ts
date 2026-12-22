/** Mesh operators: surface a field, smooth, colour by attribute, set the material. */
import { defineOp, type ParamValues } from '../registry';
import { surfaceNets, taubin, compileField } from '../mesh';
import { facesOf, starts } from '../geo';
import { nump, selp } from './fields';
import type { FieldValue, Mesh } from '../types';

const n = (p: ParamValues, k: string) => p[k] as number;
const meshIn = (i: Record<string, unknown>) => i.malla as Mesh;

defineOp({
  id: 'malla.superficie', label: 'Superficie del campo', family: 'malla',
  hint: 'Convierte un campo de distancia en una malla de triángulos (Surface Nets) con normales del gradiente',
  inputs: [{ key: 'campo', label: 'Sólido', type: 'sdf' }], output: 'mesh', backends: ['js'], domain: 'espacio', temporal: 'estático', cost: 'pesado',
  params: [
    nump('resolucion', 'Resolución (celdas por eje)', 96, 16, 224, 1),
    nump('extension', 'Tamaño de la región (0 = automático)', 0, 0, 20, 0.1),
    { key: 'cerrar', label: 'Cerrar en los bordes de la región', type: 'bool', default: true },
    { key: 'adaptativo', label: 'Muestreo adaptativo (misma malla, menos cálculo)', type: 'bool', default: true },
    nump('tiempo', 'Instante (s) para campos animados', 0, 0, 60, 0.05),
  ],
  memory: p => (n(p, 'resolucion') + 1) ** 3 * 8,
  warn: p => (n(p, 'resolucion') > 176 ? 'más de 176 celdas por eje puede tardar varios segundos y pesar decenas de MB' : null),
  cook: (ctx, i, v) => {
    const f = i.campo as FieldValue;
    return surfaceNets(f, { resolution: n(v, 'resolucion'), extent: n(v, 'extension') || f.extent, close: !!v.cerrar, adaptive: !!v.adaptativo, time: n(v, 'tiempo'), signal: ctx.signal, progress: ctx.progress });
  },
});

defineOp({
  id: 'malla.suavizar', label: 'Suavizar', family: 'malla', hint: 'Suavizado de Taubin: quita el escalonado sin encoger la forma',
  inputs: [{ key: 'malla', label: 'Malla', type: 'mesh' }], output: 'mesh', backends: ['js'], domain: 'puntos', temporal: 'estático', cost: 'medio',
  params: [nump('pasadas', 'Pasadas', 4, 0, 30, 1)],
  cook: (_c, i, v) => (n(v, 'pasadas') > 0 ? taubin(meshIn(i), Math.round(n(v, 'pasadas'))) : meshIn(i)),
});

export const hex = (h: string): [number, number, number] => { const v = parseInt(String(h).replace('#', '').slice(0, 6).padEnd(6, '0'), 16); return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255]; };
/** three-stop ramp in linear-ish space */
export function ramp(t: number, a: number[], b: number[], c: number[], out: Float32Array, o: number) {
  t = Math.min(1, Math.max(0, t));
  const [x, y, u] = t < 0.5 ? [a, b, t * 2] : [b, c, t * 2 - 1];
  const s = u * u * (3 - 2 * u);
  out[o] = x[0] + (y[0] - x[0]) * s; out[o + 1] = x[1] + (y[1] - x[1]) * s; out[o + 2] = x[2] + (y[2] - x[2]) * s;
}
export const COLOR_MODES = ['Altura', 'Orientación', 'Oclusión', 'Campo conectado', 'Atributo'];
defineOp({
  id: 'malla.color', label: 'Color por atributo', family: 'malla',
  hint: 'Escribe el atributo de color (Cd) de cada punto desde la altura, la orientación, la oclusión del campo de origen o un campo conectado',
  inputs: [{ key: 'malla', label: 'Malla', type: 'mesh' }, { key: 'campo', label: 'Campo (modo «Campo conectado»)', type: 'field', optional: true }],
  output: 'mesh', backends: ['js'], domain: 'puntos', temporal: 'estático', cost: 'ligero',
  params: [selp('modo', 'Según', COLOR_MODES, 'Oclusión'), { key: 'atributo', label: 'Atributo (modo «Atributo»)', type: 'text', default: 'valor' }, { key: 'paleta', label: 'Paleta', type: 'palette', default: ['#1a1030', '#c2577a', '#ffe2b8'] }, nump('contraste', 'Contraste', 1, 0.2, 4)],
  cook: (_c, i, v) => {
    const m = meshIn(i), Pd = m.points.P.data, Nd = m.points.N.data, cnt = Pd.length / 3;
    const [a, b, c] = ((v.paleta as string[]) ?? []).map(hex);
    const raw = new Float32Array(cnt);
    const mode = v.modo as string;
    if (mode === 'Altura') for (let k = 0; k < cnt; k++) raw[k] = Pd[k * 3 + 1];
    else if (mode === 'Orientación') for (let k = 0; k < cnt; k++) raw[k] = Nd[k * 3 + 1] * 0.5 + 0.5;
    else if (mode === 'Atributo') {
      // a point attribute, or a primitive one averaged onto the points
      const name = v.atributo as string, pa = m.points[name], fa = m.prims[name];
      if (pa) for (let k = 0; k < cnt; k++) raw[k] = pa.size === 1 ? pa.data[k] : Math.hypot(...Array.from(pa.data.subarray(k * pa.size, k * pa.size + pa.size)));
      else if (fa) { const p = facesOf(m), st = starts(p), w = new Float32Array(cnt); for (let f = 0; f < p.counts.length; f++) for (let q = 0; q < p.counts[f]; q++) { const k = p.verts[st[f] + q]; raw[k] += fa.data[f * fa.size]; w[k]++; } for (let k = 0; k < cnt; k++) if (w[k]) raw[k] /= w[k]; }
      else throw new Error(`no hay atributo «${name}»`);
    }
    else if (mode === 'Campo conectado') {
      const f = i.campo as FieldValue | undefined; if (!f) throw new Error('conecta un campo para el modo «Campo conectado»');
      const fn = compileField(f); for (let k = 0; k < cnt; k++) raw[k] = fn(Pd[k * 3], Pd[k * 3 + 1], Pd[k * 3 + 2]);
    } else {
      // ambient occlusion from the source field: how much the field stays below the expected distance along the normal
      if (!m.source) throw new Error('la oclusión necesita una malla que venga de un campo');
      const fn = compileField(m.source), ext = (m.detail.extent as number) || m.source.extent, h = ext * 0.04;
      for (let k = 0; k < cnt; k++) {
        let occ = 0, w = 1;
        for (let s = 1; s <= 5; s++) { const d = s * h; occ += w * (d - fn(Pd[k * 3] + Nd[k * 3] * d, Pd[k * 3 + 1] + Nd[k * 3 + 1] * d, Pd[k * 3 + 2] + Nd[k * 3 + 2] * d)); w *= 0.6; }
        raw[k] = 1 - Math.min(1, Math.max(0, (occ / h) * 0.35));
      }
    }
    // normalise to 0..1 (robust: 2nd–98th percentile), then contrast
    const sorted = Float32Array.from(raw).sort();
    const lo = sorted[Math.floor(cnt * 0.02)] ?? 0, hi = sorted[Math.floor(cnt * 0.98)] ?? 1, span = hi - lo || 1;
    const Cd = new Float32Array(cnt * 3), con = n(v, 'contraste');
    for (let k = 0; k < cnt; k++) { const t = (raw[k] - lo) / span; ramp(0.5 + (t - 0.5) * con, a, b, c, Cd, k * 3); }
    return { ...m, points: { ...m.points, Cd: { size: 3, data: Cd } } };
  },
});

defineOp({
  id: 'malla.material', label: 'Material PBR', family: 'malla', hint: 'Material físico que viaja con la malla al exportar (glTF metallic-roughness)',
  inputs: [{ key: 'malla', label: 'Malla', type: 'mesh' }], output: 'mesh', backends: ['js'], domain: 'puntos', temporal: 'estático', cost: 'ligero',
  params: [{ key: 'color', label: 'Color base', type: 'color', default: '#ffffff' }, nump('metalico', 'Metálico', 0, 0, 1), nump('rugosidad', 'Rugosidad', 0.45, 0, 1)],
  cook: (_c, i, v) => { const m = meshIn(i); return { ...m, detail: { ...m.detail, baseColor: [...hex(v.color as string), 1], metallic: n(v, 'metalico'), roughness: n(v, 'rugosidad') } }; },
});
