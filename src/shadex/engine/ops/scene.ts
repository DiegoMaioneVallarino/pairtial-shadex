/**
 * The existing Shadex shader scene, as graph nodes. A scene becomes one node per layer plus one scene
 * node that stacks them; influences that read another layer are also graph links. The conversion is
 * lossless both ways, and the scene node is cooked by the existing shader compiler: preview = export holds.
 */
import { defineOp } from '../registry';
import { graph, ln, type GraphDoc, type GNode } from '../graph';
import { clone, type Scene, type Layer } from '../../core/ir';
import type { LayerValue, SceneValue } from '../types';

defineOp({
  id: 'shadex.capa', label: 'Capa de shader', family: 'escena', hint: 'Una capa del Shadex de shaders: forma, material, deformación, animación e influencias',
  inputs: [{ key: 'lee', label: 'Capas que lee (influencias)', type: 'layer', multi: true, optional: true }],
  output: 'layer', backends: ['glsl'], domain: 'escena', temporal: 'animado', cost: 'medio',
  params: [{ key: 'capa', label: 'Capa', type: 'json', default: null }],
  validate: p => (p.capa && typeof p.capa === 'object' ? null : 'falta la capa'),
  cook: (_c, _i, v): LayerValue => ({ kind: 'layer', layer: clone(v.capa as Layer) }),
});
defineOp({
  id: 'shadex.escena', label: 'Escena de shader', family: 'escena', hint: 'Apila capas en un shader de pantalla (el backend GLSL de siempre)',
  inputs: [{ key: 'capas', label: 'Capas (de abajo arriba)', type: 'layer', multi: true, optional: true }],
  output: 'scene', backends: ['glsl'], domain: 'escena', temporal: 'animado', cost: 'pesado',
  params: [{ key: 'escena', label: 'Ajustes de escena', type: 'json', default: null }],
  validate: p => (p.escena && typeof p.escena === 'object' ? null : 'faltan los ajustes de escena'),
  cook: (_c, i, v): SceneValue => ({ kind: 'scene', scene: { ...clone(v.escena as Omit<Scene, 'layers'>), layers: ((i.capas as LayerValue[]) ?? []).map(l => clone(l.layer)) } as Scene }),
});

export function sceneToGraph(scene: Scene): GraphDoc {
  const { layers, ...rest } = clone(scene);
  const nodes: GNode[] = layers.map(l => {
    const reads = [...new Set((l.influences ?? []).filter(i => i.source === 'layer' && i.from && layers.some(x => x.id === i.from)).map(i => i.from!))];
    return { id: `capa:${l.id}`, op: 'shadex.capa', label: l.name, params: { capa: l }, inputs: (reads.length ? { lee: reads.map(r => ln(`capa:${r}`)) } : {}) as GNode['inputs'] };
  });
  nodes.push({ id: 'escena', op: 'shadex.escena', label: scene.name, params: { escena: rest }, inputs: { capas: layers.map(l => ln(`capa:${l.id}`)) } });
  return graph(scene.name, nodes, 'escena', String(scene.meta?.seed ?? '1'));
}

/** inverse of sceneToGraph (reads the output scene node directly, without cooking) */
export function graphToScene(doc: GraphDoc): Scene {
  const byId = new Map(doc.nodes.map(n => [n.id, n]));
  const out = byId.get(doc.output);
  if (!out || out.op !== 'shadex.escena') throw new Error('La salida del grafo no es una escena de shader');
  const caps = out.inputs?.capas;
  const links = caps === undefined ? [] : Array.isArray(caps) ? caps : [caps];
  const layers = links.map(l => { const n = byId.get(l.node); if (!n || n.op !== 'shadex.capa') throw new Error(`Capa que falta: ${l.node}`); return clone(n.params!.capa as Layer); });
  return { ...clone(out.params!.escena as Omit<Scene, 'layers'>), layers } as Scene;
}
