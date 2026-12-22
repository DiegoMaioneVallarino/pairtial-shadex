/**
 * Graphic value types shared by every engine (fields, geometry, scenes). Operators declare these in their
 * contracts; the graph checks them before anything is cooked.
 */
import type { E } from './expr';
import type { Scene, Layer } from '../core/ir';

export type GType = 'number' | 'vec3' | 'color' | 'field' | 'sdf' | 'mesh' | 'scene' | 'layer' | 'any';
export const TYPE_LABEL: Record<GType, string> = {
  number: 'Número', vec3: 'Vector 3D', color: 'Color', field: 'Campo', sdf: 'Campo de distancia', mesh: 'Malla', scene: 'Escena de shader', layer: 'Capa de shader', any: 'Cualquiera',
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
/** point attribute: `size` floats per point */
export interface Attribute { size: 1 | 2 | 3 | 4; data: Float32Array }
export interface Mesh {
  kind: 'mesh';
  /** point attributes; P (position) and N (normal) always exist, Cd (colour) is optional */
  points: Record<string, Attribute>;
  /** triangle list */
  indices: Uint32Array;
  /** primitive (triangle) attributes */
  prims: Record<string, Attribute>;
  /** detail (whole-object) attributes */
  detail: Record<string, number | string | number[]>;
  /** field the mesh came from, when there is one (not serialised): lets later operators sample it */
  source?: FieldValue;
}
export interface SceneValue { kind: 'scene'; scene: Scene }
export interface LayerValue { kind: 'layer'; layer: Layer }
export interface NumberValue { kind: 'number'; v: number }
export type Value = FieldValue | Mesh | SceneValue | LayerValue | NumberValue;

export const typeOf = (v: Value): GType => (v.kind === 'field' ? (v.sdf ? 'sdf' : 'field') : v.kind);
export const pointCount = (m: Mesh) => m.points.P.data.length / 3;
export const triCount = (m: Mesh) => m.indices.length / 3;
