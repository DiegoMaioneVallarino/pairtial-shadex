/**
 * Side channels of a field. Some operators know more than a distance: a fractal knows how much it has
 * been folded (its orbit trap, used to colour it), a band around a curve knows where along the curve and
 * how far from it a point is (its own coordinates, used to lay patterns on it). They tag the distance
 * expression they return; whoever compiles the field finds the channel by walking down from the root,
 * through whatever wrapped it (scales, unions, intersections, complements…), to the first tagged node.
 */
import type { E } from './expr';

export interface Aux {
  /** orbit trap: a scalar the colouring can read (fractals: log2 of the accumulated scale) */
  trap?: E;
  /** curve frame: parameter along the curve */
  u?: E;
  /** curve frame: distance to the curve */
  v?: E;
  /** half range of the parameter (where patterns along the curve end) */
  uw?: E;
  /** radius of the band around the curve */
  vr?: E;
  /** polyhedra: distance to the face planes (the solid without its edges and vertices) */
  plane?: E;
  /** distance to the edges (polyhedra) or to the border of a tile (geodesic dome, signed) */
  edge?: E;
  /** polyhedra: distance to the vertices */
  corner?: E;
  /** tiles: 0 on the outer face, 1 on the inner one */
  face?: E;
}
const TAGS = new WeakMap<E, Aux>();

/** attaches side channels to a distance expression (returns it, for chaining) */
export function tag(d: E, aux: Aux): E {
  TAGS.set(d, { ...TAGS.get(d), ...aux });
  return d;
}

/** the first channel `key` found below `root` (depth first, children in order), if any */
export function auxOf(root: E, key: keyof Aux): E | undefined {
  const seen = new Set<number>();
  const stack: E[] = [root];
  while (stack.length) {
    const e = stack.pop()!;
    if (seen.has(e.id)) continue;
    seen.add(e.id);
    const a = TAGS.get(e)?.[key];
    if (a) return a;
    for (let i = e.a.length - 1; i >= 0; i--) stack.push(e.a[i]);
    if (seen.size > 20000) break;
  }
  return undefined;
}
