/** Sampled fields: store a field on a lattice once, filter it, surface it. */
import { defineOp, type ParamValues } from '../registry';
import { compileField, compileVField, sampleLattice, extractSurface } from '../mesh';
import { nump } from './fields';
import type { FieldValue, GridValue, VFieldValue } from '../types';

const n = (p: ParamValues, k: string) => p[k] as number;
const yieldNow = () => new Promise<void>(r => setTimeout(r, 0));

defineOp({
  id: 'rejilla.muestrear', label: 'Muestrear en rejilla', family: 'rejilla',
  hint: 'Evalúa un campo (escalar o vectorial) en una rejilla regular y lo guarda: después se filtra o se convierte en superficie sin volver a calcularlo',
  inputs: [{ key: 'campo', label: 'Campo escalar', type: 'field', optional: true }, { key: 'flujo', label: 'o campo vectorial', type: 'vfield', optional: true }],
  output: 'grid', backends: ['js'], domain: 'espacio', temporal: 'estático', cost: 'pesado',
  params: [nump('resolucion', 'Celdas por eje', 48, 4, 160, 1), nump('extension', 'Tamaño de la región (0 = automático)', 0, 0, 20, 0.1), nump('tiempo', 'Instante (s)', 0, 0, 60, 0.05)],
  memory: p => (n(p, 'resolucion') + 1) ** 3 * 12,
  cook: async (ctx, i, v): Promise<GridValue> => {
    const f = i.campo as FieldValue | undefined, fl = i.flujo as VFieldValue | undefined;
    if (!f === !fl) throw new Error('conecta un campo escalar o uno vectorial (solo uno)');
    const N = Math.round(n(v, 'resolucion')), B = n(v, 'extension') || (f ?? fl)!.extent, t = n(v, 'tiempo');
    if (f) {
      const { vals } = await sampleLattice(compileField(f), N, B, { time: t, signal: ctx.signal, progress: ctx.progress });
      return { kind: 'grid', n: N, extent: B, comps: 1, data: vals, time: t, sdf: f.sdf };
    }
    const fn = compileVField(fl!), S = N + 1, h = (2 * B) / N, out = new Float64Array(3), data = new Float32Array(S * S * S * 3);
    for (let k = 0; k < S; k++) {
      for (let j = 0; j < S; j++) for (let ii = 0; ii < S; ii++) { fn(-B + ii * h, -B + j * h, -B + k * h, t, out); const o = (ii + S * (j + S * k)) * 3; data[o] = out[0]; data[o + 1] = out[1]; data[o + 2] = out[2]; }
      if ((k & 7) === 7) { ctx.progress?.(k / S); if (ctx.signal?.aborted) throw new Error('Cancelado'); await yieldNow(); }
    }
    return { kind: 'grid', n: N, extent: B, comps: 3, data, time: t, sdf: false };
  },
});

defineOp({
  id: 'rejilla.desenfocar', label: 'Desenfocar rejilla', family: 'rejilla', hint: 'Filtro separable [1 2 1] por eje, varias pasadas: suaviza el campo guardado',
  inputs: [{ key: 'rejilla', label: 'Rejilla', type: 'grid' }], output: 'grid', backends: ['js'], domain: 'espacio', temporal: 'estático', cost: 'medio',
  params: [nump('pasadas', 'Pasadas', 2, 0, 12, 1)],
  cook: (_c, i, v): GridValue => {
    const g = i.rejilla as GridValue, S = g.n + 1, C = g.comps;
    let a = new Float32Array(g.data), b = new Float32Array(a.length);
    const idx = (x: number, y: number, z: number) => (x + S * (y + S * z)) * C;
    for (let pass = 0; pass < Math.round(n(v, 'pasadas')); pass++) for (const axis of [0, 1, 2]) {
      for (let z = 0; z < S; z++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const c = [x, y, z], lo = [...c], hi = [...c];
        lo[axis] = Math.max(0, c[axis] - 1); hi[axis] = Math.min(S - 1, c[axis] + 1);
        const o = idx(x, y, z), ol = idx(lo[0], lo[1], lo[2]), oh = idx(hi[0], hi[1], hi[2]);
        for (let k = 0; k < C; k++) b[o + k] = (a[ol + k] + 2 * a[o + k] + a[oh + k]) * 0.25;
      }
      [a, b] = [b, a];
    }
    return { ...g, data: a };
  },
});

defineOp({
  id: 'rejilla.superficie', label: 'Superficie de la rejilla', family: 'rejilla', hint: 'Isosuperficie de una rejilla escalar al nivel elegido',
  inputs: [{ key: 'rejilla', label: 'Rejilla escalar', type: 'grid' }], output: 'mesh', backends: ['js'], domain: 'espacio', temporal: 'estático', cost: 'medio',
  params: [nump('nivel', 'Nivel', 0, -5, 5, 0.01), { key: 'cerrar', label: 'Cerrar en los bordes', type: 'bool', default: true }, { key: 'dentro', label: 'Sólido donde el valor es mayor', type: 'bool', default: false }],
  cook: async (ctx, i, v) => {
    const g = i.rejilla as GridValue;
    if (g.comps !== 1) throw new Error('la rejilla es vectorial: muestrea su magnitud o una componente');
    const S = g.n + 1, sign = v.dentro ? -1 : 1, vals = new Float32Array(S * S * S);
    for (let q = 0; q < vals.length; q++) vals[q] = sign * (g.data[q] - n(v, 'nivel'));
    if (v.cerrar) for (let z = 0; z < S; z++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++)
      if (x === 0 || y === 0 || z === 0 || x === S - 1 || y === S - 1 || z === S - 1) { const q = x + S * (y + S * z); vals[q] = Math.max(vals[q], 1e-4); }
    const m = await extractSurface(vals, g.n, g.extent, null, { signal: ctx.signal, progress: ctx.progress });
    m.detail = { ...m.detail, method: 'surface-nets (rejilla)' };
    return m;
  },
});
