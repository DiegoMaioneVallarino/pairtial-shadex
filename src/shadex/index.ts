/** Public API of Shadex 0.1 */
export * from './core/ir';
export { SHAPES, SHADES } from './core/primitives';
export { compile, structureKey, animValue } from './core/compiler';
export { ShadexRenderer } from './core/runtime';
export { PRESETS, PRESET_LABELS, makeLayer, makeLight, makeGroup } from './core/presets';
export { toEmbed, toShadertoy, toJSON, encodeScene, decodeScene, validateScene } from './core/export';
export { ShadexEditor } from './editor/editor';
export { ShadexPage } from './page/page';
export type { PageOptions, PieceOptions } from './page/page';
export { generate, mutate, newSeed, rng, ARCHETYPES } from './core/generate';
export type { Archetype } from './core/generate';
export { detectStore, IdbStore, ClaudeDbStore, MemoryStore } from './editor/library';
export type { LibraryItem, LibraryStore } from './editor/library';
/** Open Procedural Engine: typed graph, fields with CPU+GPU backends, geometry, exporters */
export * as engine from './engine';
