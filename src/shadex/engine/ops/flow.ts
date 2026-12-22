/** Curves from vector fields (streamlines, RK4), tubes swept along curves, and merging meshes. */
import { defineOp, type ParamValues } from '../registry';
import { compileField, compileVField, faceNormals } from '../mesh';
import { hash } from '../graph';
import { nump, selp, boolp } from './fields';
import { hex, ramp } from './mesh';
import type { CurvesValue, FieldValue, Mesh, VFieldValue } from '../types';

const n = (p: ParamValues, k: string) => p[k] as number;
const yieldNow = () => new Promise<void>(r => setTimeout(r, 0));
/** mulberry32: small seeded PRNG for reproducible seeding */
export function prng(seed: string) {
  let a = parseInt(hash(seed), 36) >>> 0 || 1;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

defineOp({
  id: 'curvas.flujo', label: 'Líneas de flujo', family: 'curvas',
  hint: 'Sigue el campo vectorial desde semillas repartidas (Runge-Kutta 4): visualiza el flujo y sirve de guía para tubos, pelo o trazos',
  inputs: [{ key: 'flujo', label: 'Campo vectorial', type: 'vfield' }, { key: 'region', label: 'Sembrar dentro de (sólido)', type: 'sdf', optional: true }, { key: 'evitar', label: 'Detenerse en (sólido)', type: 'sdf', optional: true }],
  output: 'curves', backends: ['js'], domain: 'espacio', temporal: 'estático', cost: 'medio',
  params: [nump('semillas', 'Semillas', 300, 1, 3000, 1), selp('reparto', 'Reparto de semillas', ['Aleatorio', 'Rejilla', 'Superficie del sólido «evitar»']),
    nump('pasos', 'Pasos por línea', 120, 4, 800, 1), nump('paso', 'Longitud del paso', 0.03, 0.002, 0.3, 0.001), boolp('ambos', 'Trazar en los dos sentidos', true),
    nump('extension', 'Tamaño de la región (0 = automático)', 0, 0, 20, 0.1), nump('tiempo', 'Instante (s)', 0, 0, 60, 0.05)],
  cook: async (ctx, i, v): Promise<CurvesValue> => {
    const fl = i.flujo as VFieldValue, reg = i.region as FieldValue | undefined, avoid = i.evitar as FieldValue | undefined;
    const F = compileVField(fl), R = reg ? compileField(reg) : null, A = avoid ? compileField(avoid) : null;
    const B = n(v, 'extension') || Math.max(fl.extent, reg?.extent ?? 0, avoid?.extent ?? 0), t = n(v, 'tiempo');
    const rnd = prng(`${ctx.seed}|curvas|${JSON.stringify(v)}`);
    const count = Math.round(n(v, 'semillas')), seeds: number[] = [];
    if (v.reparto === 'Rejilla') {
      const k = Math.max(1, Math.round(Math.cbrt(count)));
      for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) for (let c = 0; c < k; c++) {
        const s = [-B + (2 * B * (a + 0.5)) / k, -B + (2 * B * (b + 0.5)) / k, -B + (2 * B * (c + 0.5)) / k];
        if ((!R || R(s[0], s[1], s[2], t) < 0) && (!A || A(s[0], s[1], s[2], t) > 0)) seeds.push(...s);
      }
    } else if (v.reparto === 'Superficie del sólido «evitar»' && A) {
      // points just outside the obstacle: random points pushed onto the surface along the gradient
      for (let tries = 0; seeds.length / 3 < count && tries < count * 40; tries++) {
        let x = (rnd() * 2 - 1) * B, y = (rnd() * 2 - 1) * B, z = (rnd() * 2 - 1) * B;
        for (let it = 0; it < 12; it++) { const d = A(x, y, z, t), e = 1e-3; const gx = A(x + e, y, z, t) - A(x - e, y, z, t), gy = A(x, y + e, z, t) - A(x, y - e, z, t), gz = A(x, y, z + e, t) - A(x, y, z - e, t); const l = Math.hypot(gx, gy, gz) || 1; const step = d - 0.02; x -= (gx / l) * step; y -= (gy / l) * step; z -= (gz / l) * step; }
        if (Math.abs(A(x, y, z, t) - 0.02) < 0.01 && Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) < B) seeds.push(x, y, z);
      }
    } else {
      for (let tries = 0; seeds.length / 3 < count && tries < count * 40; tries++) {
        const x = (rnd() * 2 - 1) * B, y = (rnd() * 2 - 1) * B, z = (rnd() * 2 - 1) * B;
        if ((!R || R(x, y, z, t) < 0) && (!A || A(x, y, z, t) > 0)) seeds.push(x, y, z);
      }
    }
    const h = n(v, 'paso'), steps = Math.round(n(v, 'pasos'));
    const k1 = new Float64Array(3), k2 = new Float64Array(3), k3 = new Float64Array(3), k4 = new Float64Array(3);
    const points: number[] = [], speed: number[] = [], offsets: number[] = [0];
    const trace = (x0: number, y0: number, z0: number, dir: number) => {
      const out: number[] = [], sp: number[] = [];
      let x = x0, y = y0, z = z0;
      for (let s = 0; s < steps; s++) {
        F(x, y, z, t, k1); const m = Math.hypot(k1[0], k1[1], k1[2]);
        out.push(x, y, z); sp.push(m);
        if (m < 1e-6 || !isFinite(m)) break;
        // RK4 on the normalised direction: constant arc length per step, whatever the speed
        const nd = (k: Float64Array) => { const l = Math.hypot(k[0], k[1], k[2]) || 1; k[0] /= l; k[1] /= l; k[2] /= l; };
        nd(k1); const hh = h * dir;
        F(x + k1[0] * hh / 2, y + k1[1] * hh / 2, z + k1[2] * hh / 2, t, k2); nd(k2);
        F(x + k2[0] * hh / 2, y + k2[1] * hh / 2, z + k2[2] * hh / 2, t, k3); nd(k3);
        F(x + k3[0] * hh, y + k3[1] * hh, z + k3[2] * hh, t, k4); nd(k4);
        x += (hh / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]); y += (hh / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]); z += (hh / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]);
        if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) > B) break;
        if (A && A(x, y, z, t) < 0) break;
      }
      return { out, sp };
    };
    for (let s = 0; s < seeds.length; s += 3) {
      const fwd = trace(seeds[s], seeds[s + 1], seeds[s + 2], 1);
      let pts = fwd.out, sp = fwd.sp;
      if (v.ambos) {
        const back = trace(seeds[s], seeds[s + 1], seeds[s + 2], -1);
        const bp: number[] = [], bs: number[] = [];
        for (let q = back.out.length / 3 - 1; q >= 1; q--) { bp.push(back.out[q * 3], back.out[q * 3 + 1], back.out[q * 3 + 2]); bs.push(back.sp[q]); }
        pts = [...bp, ...pts]; sp = [...bs, ...sp];
      }
      if (pts.length >= 9) { points.push(...pts); speed.push(...sp); offsets.push(points.length / 3); }
      if ((s / 3) % 64 === 63) { ctx.progress?.(s / seeds.length); if (ctx.signal?.aborted) throw new Error('Cancelado'); await yieldNow(); }
    }
    return { kind: 'curves', points: new Float32Array(points), offsets: new Uint32Array(offsets), speed: new Float32Array(speed), extent: B };
  },
});

defineOp({
  id: 'malla.tubos', label: 'Tubos a lo largo de curvas', family: 'malla',
  hint: 'Barre un círculo a lo largo de cada curva (marcos de transporte paralelo) y cierra los extremos; colorea por velocidad',
  inputs: [{ key: 'curvas', label: 'Curvas', type: 'curves' }], output: 'mesh', backends: ['js'], domain: 'puntos', temporal: 'estático', cost: 'medio',
  params: [nump('radio', 'Radio', 0.012, 0.001, 0.3, 0.001), nump('lados', 'Lados', 6, 3, 16, 1), boolp('afinar', 'Afinar las puntas', true), boolp('porVelocidad', 'Grosor según velocidad', false),
    { key: 'paleta', label: 'Paleta (por velocidad)', type: 'palette', default: ['#1b2a6b', '#40c1d8', '#fff4d6'] }],
  cook: (_c, i, v): Mesh => {
    const cv = i.curvas as CurvesValue, sides = Math.round(n(v, 'lados')), R = n(v, 'radio');
    const [pa, pb, pc] = ((v.paleta as string[]) ?? []).map(hex);
    let smax = 0; for (const s of cv.speed) smax = Math.max(smax, s); const sref = smax || 1;
    const P: number[] = [], Cd: number[] = [], I: number[] = [];
    const col = new Float32Array(3);
    for (let c = 0; c + 1 < cv.offsets.length; c++) {
      const a = cv.offsets[c], b = cv.offsets[c + 1], len = b - a;
      if (len < 2) continue;
      const pt = (k: number) => [cv.points[(a + k) * 3], cv.points[(a + k) * 3 + 1], cv.points[(a + k) * 3 + 2]];
      // initial normal perpendicular to the first tangent, then parallel transport
      let t0 = sub3(pt(1), pt(0)); t0 = norm3(t0);
      let nrm = norm3(Math.abs(t0[1]) < 0.9 ? cross3(t0, [0, 1, 0]) : cross3(t0, [1, 0, 0]));
      const base = P.length / 3;
      for (let k = 0; k < len; k++) {
        const tg = norm3(sub3(pt(Math.min(k + 1, len - 1)), pt(Math.max(k - 1, 0))));
        // project the previous normal onto the plane of the new tangent (parallel transport)
        nrm = norm3(sub3(nrm, scale3(tg, dot3(nrm, tg))));
        const bin = cross3(tg, nrm);
        const u = len > 1 ? k / (len - 1) : 0, sp = cv.speed[a + k] / sref;
        let r = R * (v.porVelocidad ? 0.35 + 0.65 * sp : 1);
        if (v.afinar) r *= Math.min(1, Math.sin(Math.PI * u) * 3 + 0.15);
        ramp(sp, pa, pb, pc, col, 0);
        const p = pt(k);
        for (let s = 0; s < sides; s++) {
          const ang = (s / sides) * Math.PI * 2, cs = Math.cos(ang), sn = Math.sin(ang);
          P.push(p[0] + (nrm[0] * cs + bin[0] * sn) * r, p[1] + (nrm[1] * cs + bin[1] * sn) * r, p[2] + (nrm[2] * cs + bin[2] * sn) * r);
          Cd.push(col[0], col[1], col[2]);
        }
      }
      for (let k = 0; k + 1 < len; k++) for (let s = 0; s < sides; s++) {
        const a0 = base + k * sides + s, a1 = base + k * sides + ((s + 1) % sides), b0 = a0 + sides, b1 = a1 + sides;
        I.push(a0, a1, b0, a1, b1, b0);   // outward
      }
      // caps: a centre point at each end
      for (const [k, flip] of [[0, true], [len - 1, false]] as const) {
        const p = pt(k), ci = P.length / 3; P.push(p[0], p[1], p[2]); const ring = base + k * sides;
        Cd.push(Cd[ring * 3], Cd[ring * 3 + 1], Cd[ring * 3 + 2]);
        for (let s = 0; s < sides; s++) { const x0 = ring + s, x1 = ring + ((s + 1) % sides); if (flip) I.push(ci, x1, x0); else I.push(ci, x0, x1); }
      }
    }
    const P32 = new Float32Array(P), I32 = new Uint32Array(I);
    return { kind: 'mesh', points: { P: { size: 3, data: P32 }, N: { size: 3, data: faceNormals(P32, I32) }, Cd: { size: 3, data: new Float32Array(Cd) } }, indices: I32, prims: {}, detail: { curves: cv.offsets.length - 1, roughness: 0.35, metallic: 0 } };
  },
});

defineOp({
  id: 'malla.unir', label: 'Unir mallas', family: 'malla', hint: 'Junta varias mallas en una (los atributos de color se completan en blanco donde falten)',
  inputs: [{ key: 'mallas', label: 'Mallas', type: 'mesh', multi: true }], output: 'mesh', backends: ['js'], domain: 'puntos', temporal: 'estático', cost: 'ligero', params: [],
  cook: (_c, i): Mesh => {
    const ms = (i.mallas as Mesh[]) ?? []; if (!ms.length) throw new Error('sin mallas que unir');
    const np = ms.reduce((a, m) => a + m.points.P.data.length, 0), ni = ms.reduce((a, m) => a + m.indices.length, 0);
    const P = new Float32Array(np), N = new Float32Array(np), Cd = new Float32Array(np), I = new Uint32Array(ni);
    let po = 0, io = 0;
    for (const m of ms) {
      P.set(m.points.P.data, po); N.set(m.points.N.data, po);
      if (m.points.Cd) Cd.set(m.points.Cd.data, po); else Cd.fill(1, po, po + m.points.P.data.length);
      const base = po / 3; for (let k = 0; k < m.indices.length; k++) I[io + k] = m.indices[k] + base;
      po += m.points.P.data.length; io += m.indices.length;
    }
    return { kind: 'mesh', points: { P: { size: 3, data: P }, N: { size: 3, data: N }, Cd: { size: 3, data: Cd } }, indices: I, prims: {}, detail: { ...ms[0].detail, parts: ms.length }, source: ms[0].source };
  },
});

const sub3 = (a: number[], b: number[]) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale3 = (a: number[], s: number) => [a[0] * s, a[1] * s, a[2] * s];
const dot3 = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm3 = (a: number[]) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
