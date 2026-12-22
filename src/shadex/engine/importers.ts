/**
 * Importers: Wavefront OBJ (polygons, UV, normals, groups) and glTF 2.0 (.glb, or .gltf with embedded
 * buffers): every triangle primitive of the default scene, with node transforms applied.
 */
import { buildMesh, mergeMeshes, polys, GROUP, triangulate, pointNormals } from './geo';
import type { Mesh, Attribute } from './types';

export function parseOBJ(text: string): Mesh {
  const v: number[] = [], vt: number[] = [], vn: number[] = [], vc: number[] = [];
  const P: number[] = [], uv: number[] = [], N: number[] = [], Cd: number[] = [];
  const counts: number[] = [], verts: number[] = [], groupOf: string[] = [];
  const map = new Map<string, number>();
  let group = '', hasUV = false, hasN = false, hasC = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim(); if (!line || line[0] === '#') continue;
    const t = line.split(/\s+/), k = t[0];
    if (k === 'v') { v.push(+t[1], +t[2], +t[3]); if (t.length >= 7) { vc.push(+t[4], +t[5], +t[6]); hasC = true; } else vc.push(1, 1, 1); }
    else if (k === 'vt') vt.push(+t[1], +(t[2] ?? 0));
    else if (k === 'vn') vn.push(+t[1], +t[2], +t[3]);
    else if (k === 'g' || k === 'o' || k === 'usemtl') { if (k !== 'o') group = (t[1] ?? '').replace(/[^\p{L}\p{N}_-]/gu, '_'); }
    else if (k === 'f') {
      const face: number[] = [];
      for (const c of t.slice(1)) {
        const [a, b, d] = c.split('/');
        const res = (x: string | undefined, len: number) => { if (!x) return -1; const i = parseInt(x, 10); return i < 0 ? len + i : i - 1; };
        const pi = res(a, v.length / 3), ti = res(b, vt.length / 2), ni = res(d, vn.length / 3);
        const key = `${pi}/${ti}/${ni}`;
        let id = map.get(key);
        if (id === undefined) {
          id = P.length / 3; map.set(key, id);
          P.push(v[pi * 3], v[pi * 3 + 1], v[pi * 3 + 2]); Cd.push(vc[pi * 3], vc[pi * 3 + 1], vc[pi * 3 + 2]);
          if (ti >= 0) { uv.push(vt[ti * 2], vt[ti * 2 + 1]); hasUV = true; } else uv.push(0, 0);
          if (ni >= 0) { N.push(vn[ni * 3], vn[ni * 3 + 1], vn[ni * 3 + 2]); hasN = true; } else N.push(0, 0, 0);
        }
        face.push(id);
      }
      if (face.length >= 3) { counts.push(face.length); verts.push(...face); groupOf.push(group); }
    }
  }
  if (!counts.length) throw new Error('el OBJ no tiene caras');
  const prims: Record<string, Attribute> = {};
  for (const g of new Set(groupOf)) if (g) prims[GROUP(g)] = { size: 1, data: Float32Array.from(groupOf, x => (x === g ? 1 : 0)) };
  return buildMesh(P, polys(counts, verts), { uv: hasUV ? uv : undefined, N: hasN ? N : undefined, Cd: hasC ? Cd : undefined, prims, detail: { importado: 'obj' } });
}

const COMP: Record<number, [Int8ArrayConstructor | Uint8ArrayConstructor | Int16ArrayConstructor | Uint16ArrayConstructor | Uint32ArrayConstructor | Float32ArrayConstructor, number]> = {
  5120: [Int8Array, 127], 5121: [Uint8Array, 255], 5122: [Int16Array, 32767], 5123: [Uint16Array, 65535], 5125: [Uint32Array, 4294967295], 5126: [Float32Array, 1],
};
const SIZE: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
function b64(s: string): Uint8Array { const bin = atob(s); const out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; }

export function parseGLTF(bytes: Uint8Array): Mesh {
  let json: any, bin: Uint8Array | null = null;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length >= 12 && dv.getUint32(0, true) === 0x46546c67) {
    const jl = dv.getUint32(12, true);
    json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jl)));
    const b0 = 20 + jl; if (b0 + 8 <= bytes.length) { const bl = dv.getUint32(b0, true); bin = bytes.slice(b0 + 8, b0 + 8 + bl); }
  } else json = JSON.parse(new TextDecoder().decode(bytes));
  const buffers: Uint8Array[] = (json.buffers ?? []).map((b: any, i: number) => {
    if (b.uri === undefined) { if (i === 0 && bin) return bin; throw new Error('búfer sin datos'); }
    const m = /^data:[^;]*;base64,(.*)$/.exec(b.uri); if (!m) throw new Error('el .gltf apunta a archivos externos: usa un .glb o un .gltf con los datos incrustados');
    return b64(m[1]);
  });
  const read = (ai: number): { data: Float32Array | Uint32Array; size: number } => {
    const acc = json.accessors[ai], size = SIZE[acc.type], [Ctor, max] = COMP[acc.componentType];
    const out = acc.componentType === 5125 || (acc.componentType !== 5126 && !acc.normalized && acc.type === 'SCALAR') ? new Uint32Array(acc.count * size) : new Float32Array(acc.count * size);
    if (acc.bufferView === undefined) return { data: out, size };
    const bv = json.bufferViews[acc.bufferView], buf = buffers[bv.buffer];
    const csz = Ctor.BYTES_PER_ELEMENT, stride = bv.byteStride || csz * size, base = (bv.byteOffset ?? 0) + (acc.byteOffset ?? 0);
    const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    const get = (off: number) => { switch (acc.componentType) { case 5120: return view.getInt8(off); case 5121: return view.getUint8(off); case 5122: return view.getInt16(off, true); case 5123: return view.getUint16(off, true); case 5125: return view.getUint32(off, true); default: return view.getFloat32(off, true); } };
    for (let i = 0; i < acc.count; i++) for (let k = 0; k < size; k++) { let x = get(base + i * stride + k * csz); if (acc.normalized) x = Math.max(x / max, -1); out[i * size + k] = x; }
    return { data: out, size };
  };
  const parts: Mesh[] = [];
  const visit = (ni: number, parent: number[]) => {
    const node = json.nodes[ni], M = mul4(parent, localMatrix(node));
    if (node.mesh !== undefined) for (const prim of json.meshes[node.mesh].primitives) {
      if ((prim.mode ?? 4) !== 4 || prim.attributes.POSITION === undefined) continue;
      const pos = read(prim.attributes.POSITION).data as Float32Array, cnt = pos.length / 3;
      const P = new Float32Array(pos.length);
      for (let i = 0; i < cnt; i++) { const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]; P[i * 3] = M[0] * x + M[4] * y + M[8] * z + M[12]; P[i * 3 + 1] = M[1] * x + M[5] * y + M[9] * z + M[13]; P[i * 3 + 2] = M[2] * x + M[6] * y + M[10] * z + M[14]; }
      const idx = prim.indices !== undefined ? Uint32Array.from(read(prim.indices).data) : Uint32Array.from({ length: cnt }, (_, i) => i);
      const p = polys(new Uint32Array(idx.length / 3).fill(3), idx);
      let N: Float32Array | undefined;
      if (prim.attributes.NORMAL !== undefined) {
        const n0 = read(prim.attributes.NORMAL).data as Float32Array; N = new Float32Array(n0.length);
        for (let i = 0; i < cnt; i++) { const x = n0[i * 3], y = n0[i * 3 + 1], z = n0[i * 3 + 2]; let a = M[0] * x + M[4] * y + M[8] * z, b = M[1] * x + M[5] * y + M[9] * z, c = M[2] * x + M[6] * y + M[10] * z; const l = Math.hypot(a, b, c) || 1; a /= l; b /= l; c /= l; N[i * 3] = a; N[i * 3 + 1] = b; N[i * 3 + 2] = c; }
      }
      const uv = prim.attributes.TEXCOORD_0 !== undefined ? read(prim.attributes.TEXCOORD_0).data as Float32Array : undefined;
      let Cd: Float32Array | undefined;
      if (prim.attributes.COLOR_0 !== undefined) { const c = read(prim.attributes.COLOR_0); Cd = new Float32Array(cnt * 3); for (let i = 0; i < cnt; i++) for (let k = 0; k < 3; k++) Cd[i * 3 + k] = srgb(c.data[i * c.size + k]); }
      parts.push(buildMesh(P, p, { N, uv: uv ? Float32Array.from(uv, (x, i) => (i % 2 ? 1 - x : x)) : undefined, Cd, detail: { importado: 'gltf' } }));
    }
    for (const c of node.children ?? []) visit(c, M);
  };
  const scene = json.scenes?.[json.scene ?? 0];
  const roots: number[] = scene?.nodes ?? (json.nodes ?? []).map((_: unknown, i: number) => i);
  for (const r of roots) visit(r, I4);
  if (!parts.length) throw new Error('el glTF no tiene mallas de triángulos');
  const m = parts.length === 1 ? parts[0] : mergeMeshes(parts);
  // glTF has no polygons: keep triangles as polygons so every editing operator works
  return { ...m, indices: triangulate(m.points.P.data, m.polys!), points: m.points.N ? m.points : { ...m.points, N: { size: 3, data: pointNormals(m.points.P.data, m.polys!) } } };
}
const srgb = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);   // vertex colours are linear in glTF
const I4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
function localMatrix(n: any): number[] {
  if (n.matrix) return n.matrix;
  const [tx, ty, tz] = n.translation ?? [0, 0, 0], [x, y, z, w] = n.rotation ?? [0, 0, 0, 1], [sx, sy, sz] = n.scale ?? [1, 1, 1];
  return [
    (1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0,
    tx, ty, tz, 1];
}
function mul4(a: number[], b: number[]): number[] { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; }

/** detect the format from the name or the bytes */
export function parseModel(name: string, bytes: Uint8Array): Mesh {
  const lower = name.toLowerCase();
  if (lower.endsWith('.obj')) return parseOBJ(new TextDecoder().decode(bytes));
  if (lower.endsWith('.glb') || lower.endsWith('.gltf')) return parseGLTF(bytes);
  const head = new TextDecoder().decode(bytes.subarray(0, 64));
  if (head.startsWith('glTF') || head.trimStart().startsWith('{')) return parseGLTF(bytes);
  return parseOBJ(new TextDecoder().decode(bytes));
}
export const toBase64 = (bytes: Uint8Array) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };
export const fromBase64 = b64;
export const _attr = (a: Attribute) => a;
