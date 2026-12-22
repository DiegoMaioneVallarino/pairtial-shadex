/**
 * Graphic value types shared by every engine (fields, geometry, scenes). Operators declare these in their
 * contracts; the graph checks them before anything is cooked.
 */
import type { E } from './expr';
import type { Scene, Layer } from '../core/ir';

export type GType = 'number' | 'vec3' | 'color' | 'field' | 'sdf' | 'vfield' | 'grid' | 'curves' | 'mesh' | 'scene' | 'layer' | 'any';
export const TYPE_LABEL: Record<GType, string> = {
  number: 'Número', vec3: 'Vector 3D', color: 'Color', field: 'Campo', sdf: 'Campo de distancia', vfield: 'Campo vectorial', grid: 'Rejilla muestreada', curves: 'Curvas', mesh: 'Malla', scene: 'Escena de shader', layer: 'Capa de shader', any: 'Cualquiera',
};
/** can a value of type `from` feed an input that expects `to`? (an SDF is a field; anything feeds `any`) */
export const assignable = (from: GType, to: GType) => from === to || to === 'any' || (from === 'sdf' && to === 'field');

/** a field is built, not sampled: given a position expression it returns its value expression */
export interface FieldValue {
  kind: 'field';
  /** true when the value is a signed distance (negative inside), so it can be meshed and combined as a solid */
  sdf: boolean;
  at: (p: E) => E;
  /** half size of the region where the interesting part lives (meshing and preview use it) */
  extent: number;
}
/** a vector field: a 3D vector at every point (velocity, force, flow…) */
export interface VFieldValue { kind: 'vfield'; at: (p: E) => E; extent: number }
/** a field sampled on a regular grid of (n+1)³ points covering [-extent, extent]³; `comps` values per point */
export interface GridValue { kind: 'grid'; n: number; extent: number; comps: 1 | 3; data: Float32Array; time: number; sdf: boolean }
/** polylines (streamlines, paths): points xyz, `offsets[i]..offsets[i+1]` are the points of curve i */
export interface CurvesValue { kind: 'curves'; points: Float32Array; offsets: Uint32Array; speed: Float32Array; extent: number; closed?: Uint8Array }
/** point attribute: `size` floats per point */
export interface Attribute { size: 1 | 2 | 3 | 4; data: Float32Array }
export interface Mesh {
  kind: 'mesh';
  /** point attributes; P (position) and N (normal) always exist, Cd (colour) is optional */
  points: Record<string, Attribute>;
  /** triangle list (always present: what is drawn and exported) */
  indices: Uint32Array;
  /** polygons, when the mesh has faces of any size (quads, n-gons): face i uses verts[start_i .. start_i+counts[i]] */
  polys?: Polys;
  /** primitive attributes: one per polygon when `polys` exists, else one per triangle. Groups are 0/1 attributes named `grupo:<nombre>` */
  prims: Record<string, Attribute>;
  /** detail (whole-object) attributes */
  detail: Record<string, number | string | number[]>;
  /** field the mesh came from, when there is one (not serialised): lets later operators sample it */
  source?: FieldValue;
  /** copies of one mesh placed at many points: exported as real GPU instances when asked */
  instances?: Instances;
}
export interface Polys { counts: Uint32Array; verts: Uint32Array }
/** instance transforms: translation xyz, rotation quaternion xyzw, scale xyz (10 floats each) */
export interface Instances { base: Mesh; trs: Float32Array; /** geometry joined with the copies that is not instanced (exported as its own node) */ rest?: Mesh }
export interface SceneValue { kind: 'scene'; scene: Scene }
export interface LayerValue { kind: 'layer'; layer: Layer }
export interface NumberValue { kind: 'number'; v: number }
export type Value = FieldValue | VFieldValue | GridValue | CurvesValue | Mesh | SceneValue | LayerValue | NumberValue;

export const typeOf = (v: Value): GType => (v.kind === 'field' ? (v.sdf ? 'sdf' : 'field') : v.kind);
export const pointCount = (m: Mesh) => m.points.P.data.length / 3;
export const triCount = (m: Mesh) => m.indices.length / 3;
