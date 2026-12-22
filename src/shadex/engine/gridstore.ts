/**
 * Sampled scalar grids that expressions can read (a mesh turned into a distance field, a stored field…).
 * Expressions refer to a grid by id; the JS backend reads it here, the GLSL backend from a 3D texture
 * bound by whoever draws (see glslGridIds). Both interpolate the same way (trilinear over texel values,
 * plus the distance to the grid box outside of it), so CPU and GPU agree.
 */
export interface StoredGrid { n: number; extent: number; data: Float32Array }
const store = new Map<string, StoredGrid>();
const order: string[] = [];
const LIMIT = 48;

/** content id: same data → same id (so cooking twice does not duplicate memory, and caches hit) */
export function putGrid(g: StoredGrid): string {
  let h = 2166136261 ^ g.n;
  const step = Math.max(1, Math.floor(g.data.length / 4096));
  for (let i = 0; i < g.data.length; i += step) { h ^= Math.round(g.data[i] * 1e5); h = Math.imul(h, 16777619); }
  const id = `g${(h >>> 0).toString(36)}${g.data.length.toString(36)}${Math.round(g.extent * 1e4).toString(36)}`;
  if (!store.has(id)) { store.set(id, g); order.push(id); while (order.length > LIMIT) store.delete(order.shift()!); }
  return id;
}
export const getGrid = (id: string) => store.get(id);

/** CPU sampler: trilinear inside the box, plus the distance to the box outside it */
export function gridSampler(id: string): (x: number, y: number, z: number) => number {
  const g = store.get(id); if (!g) throw new Error(`rejilla ${id} no disponible (vuelve a cocinar)`);
  const { n: N, extent: B, data } = g, S = N + 1, s = N / (2 * B);
  return (x, y, z) => {
    const qx = Math.min(Math.max(x, -B), B), qy = Math.min(Math.max(y, -B), B), qz = Math.min(Math.max(z, -B), B);
    const fx = (qx + B) * s, fy = (qy + B) * s, fz = (qz + B) * s;
    const i = Math.min(Math.floor(fx), N - 1), j = Math.min(Math.floor(fy), N - 1), k = Math.min(Math.floor(fz), N - 1);
    const u = fx - i, v = fy - j, w = fz - k, o = i + S * (j + S * k);
    const c00 = data[o] + (data[o + 1] - data[o]) * u, c10 = data[o + S] + (data[o + S + 1] - data[o + S]) * u;
    const c01 = data[o + S * S] + (data[o + S * S + 1] - data[o + S * S]) * u, c11 = data[o + S * S + S] + (data[o + S * S + S + 1] - data[o + S * S + S]) * u;
    const c0 = c00 + (c10 - c00) * v, c1 = c01 + (c11 - c01) * v;
    return c0 + (c1 - c0) * w + Math.hypot(x - qx, y - qy, z - qz);
  };
}
/** GLSL for one grid: the uniform and the sampling function (same arithmetic as gridSampler) */
export function gridGLSL(id: string, k: number): string {
  const g = store.get(id); if (!g) throw new Error(`rejilla ${id} no disponible`);
  const B = g.extent.toPrecision(9), N = g.n;
  return `uniform highp sampler3D sxg${k};
float sxgf${k}(vec3 p){
  const float B=${B}; const float N=${N}.;
  vec3 q=clamp(p,-B,B); vec3 f=(q+B)*(N/(2.*B));
  vec3 fi=min(floor(f),vec3(N-1.)); vec3 t=f-fi; ivec3 i=ivec3(fi);
  float c00=mix(texelFetch(sxg${k},i,0).r,texelFetch(sxg${k},i+ivec3(1,0,0),0).r,t.x);
  float c10=mix(texelFetch(sxg${k},i+ivec3(0,1,0),0).r,texelFetch(sxg${k},i+ivec3(1,1,0),0).r,t.x);
  float c01=mix(texelFetch(sxg${k},i+ivec3(0,0,1),0).r,texelFetch(sxg${k},i+ivec3(1,0,1),0).r,t.x);
  float c11=mix(texelFetch(sxg${k},i+ivec3(0,1,1),0).r,texelFetch(sxg${k},i+ivec3(1,1,1),0).r,t.x);
  return mix(mix(c00,c10,t.y),mix(c01,c11,t.y),t.z)+length(p-q);
}`;
}
