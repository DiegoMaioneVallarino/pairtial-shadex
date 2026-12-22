/**
 * Geometry exporters: binary glTF 2.0 (.glb) and Wavefront OBJ. Plus a small GLB reader used by the tests
 * to check that what we write is what a viewer will read.
 */
import type { Mesh } from './types';

const ARRAY_BUFFER = 34962, ELEMENT_ARRAY_BUFFER = 34963, FLOAT = 5126, UINT = 5125;

/** sRGB → linear, because glTF vertex colours and base colour factors are linear */
const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

export function toGLB(m: Mesh, name = 'Shadex'): Uint8Array {
  const P = m.points.P.data, N = m.points.N?.data, Cd = m.points.Cd?.data;
  const chunks: { data: Uint8Array; target: number }[] = [];
  const accessors: Record<string, unknown>[] = [];
  const bufferViews: Record<string, unknown>[] = [];
  let offset = 0;
  const add = (arr: Float32Array | Uint32Array, target: number, acc: Record<string, unknown>) => {
    const bytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
    bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: bytes.byteLength, target });
    chunks.push({ data: bytes, target });
    offset += bytes.byteLength; offset = (offset + 3) & ~3;   // 4-byte alignment
    accessors.push({ bufferView: bufferViews.length - 1, ...acc });
    return accessors.length - 1;
  };
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], P[i + k]); max[k] = Math.max(max[k], P[i + k]); }
  const count = P.length / 3;
  const attributes: Record<string, number> = {};
  attributes.POSITION = add(P, ARRAY_BUFFER, { componentType: FLOAT, count, type: 'VEC3', min, max });
  if (N) attributes.NORMAL = add(N, ARRAY_BUFFER, { componentType: FLOAT, count, type: 'VEC3' });
  if (Cd) attributes.COLOR_0 = add(Float32Array.from(Cd, lin), ARRAY_BUFFER, { componentType: FLOAT, count, type: 'VEC3' });
  const indices = add(m.indices, ELEMENT_ARRAY_BUFFER, { componentType: UINT, count: m.indices.length, type: 'SCALAR' });
  const base = (m.detail.baseColor as number[] | undefined) ?? [1, 1, 1, 1];
  const json = {
    asset: { version: '2.0', generator: 'Shadex Open Procedural Engine' },
    scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name }],
    meshes: [{ name, primitives: [{ attributes, indices, material: 0, mode: 4 }] }],
    materials: [{ name: `${name} material`, doubleSided: false, pbrMetallicRoughness: { baseColorFactor: [lin(base[0]), lin(base[1]), lin(base[2]), base[3] ?? 1], metallicFactor: (m.detail.metallic as number) ?? 0, roughnessFactor: (m.detail.roughness as number) ?? 0.5 } }],
    accessors, bufferViews, buffers: [{ byteLength: offset }],
    extras: { shadex: { ...m.detail } },
  };
  let js = new TextEncoder().encode(JSON.stringify(json));
  const jsPad = (4 - (js.length % 4)) % 4;
  if (jsPad) { const t = new Uint8Array(js.length + jsPad); t.set(js); t.fill(0x20, js.length); js = t; }
  const bin = new Uint8Array(offset);
  let o = 0;
  for (const c of chunks) { bin.set(c.data, o); o += c.data.byteLength; o = (o + 3) & ~3; }
  const total = 12 + 8 + js.length + 8 + bin.length;
  const out = new Uint8Array(total), dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, total, true);   // 'glTF', v2
  dv.setUint32(12, js.length, true); dv.setUint32(16, 0x4e4f534a, true); out.set(js, 20);        // JSON chunk
  const b0 = 20 + js.length;
  dv.setUint32(b0, bin.length, true); dv.setUint32(b0 + 4, 0x004e4942, true); out.set(bin, b0 + 8);   // BIN chunk
  return out;
}

export interface GLBRead { json: Record<string, any>; positions: Float32Array; normals?: Float32Array; colors?: Float32Array; indices: Uint32Array }
export function readGLB(buf: Uint8Array): GLBRead {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('no es GLB');
  if (dv.getUint32(8, true) !== buf.byteLength) throw new Error('longitud GLB incorrecta');
  const jl = dv.getUint32(12, true);
  if (dv.getUint32(16, true) !== 0x4e4f534a) throw new Error('falta el bloque JSON');
  const json = JSON.parse(new TextDecoder().decode(buf.subarray(20, 20 + jl)));
  const b0 = 20 + jl, bl = dv.getUint32(b0, true);
  if (dv.getUint32(b0 + 4, true) !== 0x004e4942) throw new Error('falta el bloque BIN');
  const bin = buf.slice(b0 + 8, b0 + 8 + bl);
  const view = (a: number) => {
    const acc = json.accessors[a], bv = json.bufferViews[acc.bufferView];
    const n = acc.count * ({ SCALAR: 1, VEC3: 3, VEC4: 4 } as Record<string, number>)[acc.type];
    return acc.componentType === FLOAT ? new Float32Array(bin.buffer, bv.byteOffset, n) : new Uint32Array(bin.buffer, bv.byteOffset, n);
  };
  const prim = json.meshes[0].primitives[0];
  return {
    json, positions: view(prim.attributes.POSITION) as Float32Array, normals: prim.attributes.NORMAL !== undefined ? view(prim.attributes.NORMAL) as Float32Array : undefined,
    colors: prim.attributes.COLOR_0 !== undefined ? view(prim.attributes.COLOR_0) as Float32Array : undefined, indices: view(prim.indices) as Uint32Array,
  };
}

export function toOBJ(m: Mesh, name = 'shadex'): string {
  const P = m.points.P.data, N = m.points.N?.data, Cd = m.points.Cd?.data, I = m.indices;
  const lines = [`# Shadex Open Procedural Engine`, `o ${name}`];
  for (let i = 0; i < P.length; i += 3) lines.push(`v ${f(P[i])} ${f(P[i + 1])} ${f(P[i + 2])}${Cd ? ` ${f(Cd[i])} ${f(Cd[i + 1])} ${f(Cd[i + 2])}` : ''}`);
  if (N) for (let i = 0; i < N.length; i += 3) lines.push(`vn ${f(N[i])} ${f(N[i + 1])} ${f(N[i + 2])}`);
  for (let t = 0; t < I.length; t += 3) { const a = I[t] + 1, b = I[t + 1] + 1, c = I[t + 2] + 1; lines.push(N ? `f ${a}//${a} ${b}//${b} ${c}//${c}` : `f ${a} ${b} ${c}`); }
  return lines.join('\n') + '\n';
}
const f = (x: number) => (Math.round(x * 1e5) / 1e5).toString();
