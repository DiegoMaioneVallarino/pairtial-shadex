import { decimate } from './decimate';
/**
 * Geometry exporters: binary glTF 2.0 (.glb) and Wavefront OBJ. Plus a small GLB reader used by the tests
 * to check that what we write is what a viewer will read.
 */
import type { Mesh } from './types';

const ARRAY_BUFFER = 34962, ELEMENT_ARRAY_BUFFER = 34963, FLOAT = 5126, UINT = 5125;

/** sRGB → linear, because glTF vertex colours and base colour factors are linear */
const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

export interface GLBOptions {
  /** export copies as real GPU instances (EXT_mesh_gpu_instancing) when the mesh has them */ instances?: boolean;
  /** extra levels of detail, as fractions of the triangles (e.g. [0.4, 0.1]): MSFT_lod, viewers without it show the full mesh */
  lods?: number[];
}
/** per-vertex tangents (xyz, handedness w) from UVs: what normal maps need */
export function computeTangents(P: Float32Array, N: Float32Array, uv: Float32Array, I: Uint32Array): Float32Array {
  const n = P.length / 3, t1 = new Float64Array(n * 3), t2 = new Float64Array(n * 3);
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t], b = I[t + 1], c = I[t + 2];
    const x1 = P[b * 3] - P[a * 3], y1 = P[b * 3 + 1] - P[a * 3 + 1], z1 = P[b * 3 + 2] - P[a * 3 + 2], x2 = P[c * 3] - P[a * 3], y2 = P[c * 3 + 1] - P[a * 3 + 1], z2 = P[c * 3 + 2] - P[a * 3 + 2];
    const s1 = uv[b * 2] - uv[a * 2], v1 = uv[b * 2 + 1] - uv[a * 2 + 1], s2 = uv[c * 2] - uv[a * 2], v2 = uv[c * 2 + 1] - uv[a * 2 + 1];
    const r = s1 * v2 - s2 * v1; if (Math.abs(r) < 1e-20) continue; const k = 1 / r;
    const sx = (v2 * x1 - v1 * x2) * k, sy = (v2 * y1 - v1 * y2) * k, sz = (v2 * z1 - v1 * z2) * k, tx = (s1 * x2 - s2 * x1) * k, ty = (s1 * y2 - s2 * y1) * k, tz = (s1 * z2 - s2 * z1) * k;
    for (const q of [a, b, c]) { t1[q * 3] += sx; t1[q * 3 + 1] += sy; t1[q * 3 + 2] += sz; t2[q * 3] += tx; t2[q * 3 + 1] += ty; t2[q * 3 + 2] += tz; }
  }
  const out = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2]; let x = t1[i * 3], y = t1[i * 3 + 1], z = t1[i * 3 + 2];
    const d = nx * x + ny * y + nz * z; x -= nx * d; y -= ny * d; z -= nz * d;   // Gram-Schmidt
    let l = Math.hypot(x, y, z);
    if (l < 1e-12) { [x, y, z] = Math.abs(nx) < 0.9 ? [0, -nz, ny] : [nz, 0, -nx]; l = Math.hypot(x, y, z) || 1; }
    x /= l; y /= l; z /= l;
    const w = (ny * z - nz * y) * t2[i * 3] + (nz * x - nx * z) * t2[i * 3 + 1] + (nx * y - ny * x) * t2[i * 3 + 2] < 0 ? -1 : 1;
    out.set([x, y, z, w], i * 4);
  }
  return out;
}

export function toGLB(m: Mesh, name = 'Shadex', opts: GLBOptions = {}): Uint8Array {
  const inst = opts.instances && m.instances ? m.instances : null;
  const geo = inst ? inst.base : m;
  const P = geo.points.P.data, N = geo.points.N?.data, Cd = geo.points.Cd?.data, UV = geo.points.uv?.data;
  const chunks: { data: Uint8Array; target?: number }[] = [];
  const accessors: Record<string, unknown>[] = [];
  const bufferViews: Record<string, unknown>[] = [];
  let offset = 0;
  const add = (arr: Float32Array | Uint32Array, target: number | undefined, acc: Record<string, unknown>) => {
    const bytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
    bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: bytes.byteLength, ...(target ? { target } : {}) });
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
  if (UV) {
    attributes.TEXCOORD_0 = add(Float32Array.from(UV, (x, i) => (i % 2 ? 1 - x : x)), ARRAY_BUFFER, { componentType: FLOAT, count, type: 'VEC2' });   // glTF's v runs downwards
    if (N && geo.indices.length) attributes.TANGENT = add(computeTangents(P, N, Float32Array.from(UV, (x, i) => (i % 2 ? 1 - x : x)), geo.indices), ARRAY_BUFFER, { componentType: FLOAT, count, type: 'VEC4' });
  }
  if (Cd) attributes.COLOR_0 = add(Float32Array.from(Cd, lin), ARRAY_BUFFER, { componentType: FLOAT, count, type: 'VEC3' });
  const prim: Record<string, unknown> = { attributes, material: 0, mode: geo.indices.length ? 4 : 0 };
  if (geo.indices.length) prim.indices = add(geo.indices, ELEMENT_ARRAY_BUFFER, { componentType: UINT, count: geo.indices.length, type: 'SCALAR' });
  const node: Record<string, unknown> = { mesh: 0, name };
  const nodes: Record<string, unknown>[] = [node], meshes: Record<string, unknown>[] = [];
  let sceneNodes: number[] | null = null;
  const extra: Record<string, unknown> = {};
  if (inst) {
    const k = inst.trs.length / 10, T = new Float32Array(k * 3), R = new Float32Array(k * 4), S = new Float32Array(k * 3);
    for (let i = 0; i < k; i++) { T.set(inst.trs.subarray(i * 10, i * 10 + 3), i * 3); R.set(inst.trs.subarray(i * 10 + 3, i * 10 + 7), i * 4); S.set(inst.trs.subarray(i * 10 + 7, i * 10 + 10), i * 3); }
    node.extensions = { EXT_mesh_gpu_instancing: { attributes: {
      TRANSLATION: add(T, undefined, { componentType: FLOAT, count: k, type: 'VEC3' }),
      ROTATION: add(R, undefined, { componentType: FLOAT, count: k, type: 'VEC4' }),
      SCALE: add(S, undefined, { componentType: FLOAT, count: k, type: 'VEC3' }) } } };
    extra.extensionsUsed = ['EXT_mesh_gpu_instancing']; extra.extensionsRequired = ['EXT_mesh_gpu_instancing'];
    if (inst.rest) {
      // the non-instanced part as a second, ordinary mesh node
      const r = inst.rest, rc = r.points.P.data.length / 3, rmin = [Infinity, Infinity, Infinity], rmax = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < r.points.P.data.length; i += 3) for (let k = 0; k < 3; k++) { rmin[k] = Math.min(rmin[k], r.points.P.data[i + k]); rmax[k] = Math.max(rmax[k], r.points.P.data[i + k]); }
      const ra: Record<string, number> = { POSITION: add(r.points.P.data, ARRAY_BUFFER, { componentType: FLOAT, count: rc, type: 'VEC3', min: rmin, max: rmax }) };
      if (r.points.N) ra.NORMAL = add(r.points.N.data, ARRAY_BUFFER, { componentType: FLOAT, count: rc, type: 'VEC3' });
      if (r.points.Cd) ra.COLOR_0 = add(Float32Array.from(r.points.Cd.data, lin), ARRAY_BUFFER, { componentType: FLOAT, count: rc, type: 'VEC3' });
      if (r.points.uv) ra.TEXCOORD_0 = add(Float32Array.from(r.points.uv.data, (x, i) => (i % 2 ? 1 - x : x)), ARRAY_BUFFER, { componentType: FLOAT, count: rc, type: 'VEC2' });
      meshes.push({ name: `${name} base`, primitives: [{ attributes: ra, indices: add(r.indices, ELEMENT_ARRAY_BUFFER, { componentType: UINT, count: r.indices.length, type: 'SCALAR' }), material: 0, mode: 4 }] });
      nodes.push({ mesh: 1, name: `${name} base` });
    }
  }
  if (!inst && opts.lods?.length && geo.indices.length) {
    // each level: its own mesh and node, referenced from the main node, not placed in the scene
    const ids: number[] = [];
    for (const r of opts.lods) {
      const red = decimate(geo, Math.max(8, Math.round((geo.indices.length / 3) * r)));
      const rc = red.points.P.data.length / 3, a: Record<string, number> = {};
      a.POSITION = add(red.points.P.data, ARRAY_BUFFER, { componentType: FLOAT, count: rc, type: 'VEC3', min, max });
      a.NORMAL = add(red.points.N.data, ARRAY_BUFFER, { componentType: FLOAT, count: rc, type: 'VEC3' });
      if (red.points.Cd) a.COLOR_0 = add(Float32Array.from(red.points.Cd.data, lin), ARRAY_BUFFER, { componentType: FLOAT, count: rc, type: 'VEC3' });
      if (red.points.uv) a.TEXCOORD_0 = add(Float32Array.from(red.points.uv.data, (x, i) => (i % 2 ? 1 - x : x)), ARRAY_BUFFER, { componentType: FLOAT, count: rc, type: 'VEC2' });
      meshes.push({ name: `${name} LOD${ids.length + 1}`, primitives: [{ attributes: a, indices: add(red.indices, ELEMENT_ARRAY_BUFFER, { componentType: UINT, count: red.indices.length, type: 'SCALAR' }), material: 0, mode: 4 }] });
      ids.push(nodes.length);
      nodes.push({ mesh: meshes.length, name: `${name}_LOD${ids.length}` });
    }
    node.extensions = { MSFT_lod: { ids } };
    node.extras = { MSFT_screencoverage: [...opts.lods.map(r => r * 0.5), 0] };
    extra.extensionsUsed = ['MSFT_lod'];
    sceneNodes = [0];
  }
  const base = (m.detail.baseColor as number[] | undefined) ?? [1, 1, 1, 1];
  const json = {
    asset: { version: '2.0', generator: 'Shadex Open Procedural Engine' }, ...extra,
    scene: 0, scenes: [{ nodes: sceneNodes ?? nodes.map((_, i) => i) }], nodes,
    meshes: [{ name, primitives: [prim] }, ...meshes],
    materials: [{ name: `${name} material`, doubleSided: !geo.indices.length, pbrMetallicRoughness: { baseColorFactor: [lin(base[0]), lin(base[1]), lin(base[2]), base[3] ?? 1], metallicFactor: (m.detail.metallic as number) ?? 0, roughnessFactor: (m.detail.roughness as number) ?? 0.5 } }],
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
  const P = m.points.P.data, N = m.points.N?.data, Cd = m.points.Cd?.data, UV = m.points.uv?.data;
  const lines = [`# Shadex Open Procedural Engine`, `o ${name}`];
  for (let i = 0; i < P.length; i += 3) lines.push(`v ${f(P[i])} ${f(P[i + 1])} ${f(P[i + 2])}${Cd ? ` ${f(Cd[i])} ${f(Cd[i + 1])} ${f(Cd[i + 2])}` : ''}`);
  if (UV) for (let i = 0; i < UV.length; i += 2) lines.push(`vt ${f(UV[i])} ${f(UV[i + 1])}`);
  if (N) for (let i = 0; i < N.length; i += 3) lines.push(`vn ${f(N[i])} ${f(N[i + 1])} ${f(N[i + 2])}`);
  const corner = (k: number) => { const a = k + 1; return UV && N ? `${a}/${a}/${a}` : UV ? `${a}/${a}` : N ? `${a}//${a}` : `${a}`; };
  // polygons are written as polygons (quads stay quads in Blender)
  const counts = m.polys ? m.polys.counts : new Uint32Array(m.indices.length / 3).fill(3), verts = m.polys ? m.polys.verts : m.indices;
  let o = 0;
  for (let c = 0; c < counts.length; c++) { const vs: string[] = []; for (let k = 0; k < counts[c]; k++) vs.push(corner(verts[o + k])); o += counts[c]; lines.push(`f ${vs.join(' ')}`); }
  return lines.join('\n') + '\n';
}
const f = (x: number) => (Math.round(x * 1e5) / 1e5).toString();
