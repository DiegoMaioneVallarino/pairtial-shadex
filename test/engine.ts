// Open Procedural Engine checks, headless (node). node out/engine.mjs
import * as en from '../src/shadex/engine';
import { PRESETS } from '../src/shadex/core/presets';
import '../src/shadex/core/generate';   // registers the Crisol templates into PRESETS
import { compile } from '../src/shadex/core/compiler';
import { sdBox } from '../src/shadex/engine/ops/fields';
import { P, toJS, vec3 } from '../src/shadex/engine/expr';

let fail = 0;
const ok = (c: boolean, m: string) => { if (!c) { fail++; console.log('FAIL', m); } };
const log = (...a: unknown[]) => console.log(...a);

// 1 registry + contracts
const ops = en.listOps();
log(`operadores: ${ops.length} (${[...new Set(ops.map(o => o.family))].join(', ')})`);
for (const o of ops) ok(!!o.label && !!o.output && o.backends.length > 0 && !!o.domain && !!o.cost, `contrato incompleto ${o.id}`);

// 2 one expression, CPU value
const box = toJS(sdBox(P, vec3(0.5, 0.5, 0.5)));
ok(Math.abs(box(1, 0, 0) - 0.5) < 1e-9 && Math.abs(box(0, 0, 0) + 0.5) < 1e-9, 'sdBox en CPU');

// 3 validation
const bad = en.graph('malo', [
  { id: 'a', op: 'sdf.esfera' },
  { id: 'b', op: 'malla.superficie', inputs: { campo: en.ln('c') } },
  { id: 'c', op: 'malla.suavizar', inputs: { malla: en.ln('b') } },
  { id: 'd', op: 'no.existe' },
  { id: 'e', op: 'comb.resta', inputs: { a: en.ln('a') } },
  { id: 'f', op: 'malla.suavizar', inputs: { malla: en.ln('a') } },
], 'b');
const issues = en.validateGraph(bad).map(i => i.msg);
log('validación detecta:', issues.length, 'problemas');
ok(issues.some(m => /Ciclo/.test(m)), 'detecta ciclos'); ok(issues.some(m => /desconocido/.test(m)), 'detecta operador desconocido');
ok(issues.some(m => /falta la entrada/.test(m)), 'detecta entradas que faltan'); ok(issues.some(m => /espera mesh y recibe sdf/.test(m)), 'detecta tipos incompatibles');
ok(issues.some(m => /espera sdf y recibe mesh/.test(m)), 'detecta malla donde va un campo');

// 4 mesh correctness: unit sphere
const sphere = en.graph('esfera', [{ id: 's', op: 'sdf.esfera', params: { radio: 1 } }, { id: 'm', op: 'malla.superficie', params: { resolucion: 64, extension: 1.3 }, inputs: { campo: en.ln('s') } }], 'm');
const cooker = new en.Cooker();
const rs = await cooker.cook(sphere);
const rep = en.inspectMesh(rs.value as en.Mesh);
log(`esfera r=1 · ${rep.points} puntos, ${rep.triangles} triángulos, volumen ${rep.volume.toFixed(4)} (exacto ${(4 / 3 * Math.PI).toFixed(4)}), bordes abiertos ${rep.boundaryEdges}, no-variedad ${rep.nonManifoldEdges}`);
ok(Math.abs(rep.volume / (4 / 3 * Math.PI) - 1) < 0.02, 'volumen de la esfera (y orientación hacia fuera)');
ok(rep.boundaryEdges === 0 && rep.nonManifoldEdges === 0 && !rep.nan && rep.degenerate === 0, 'malla cerrada y limpia');
// normals point outwards
{ const m = rs.value as en.Mesh, p = m.points.P.data, nn = m.points.N.data; let good = 0; for (let i = 0; i < p.length; i += 3) if (p[i] * nn[i] + p[i + 1] * nn[i + 1] + p[i + 2] * nn[i + 2] > 0.9) good++; ok(good / (p.length / 3) > 0.99, 'normales del gradiente'); }

// 5 incremental cooking
const doc = en.template('escultura');
const c2 = new en.Cooker();
const r1 = await c2.cook(doc);
log(`escultura: ${r1.cooked} nodos cocinados en ${r1.ms.toFixed(0)} ms`);
const recolor = structuredClone(doc); recolor.nodes.find(n => n.id === 'color')!.params!.paleta = ['#000000', '#ff0000', '#ffffff'];
const r2 = await c2.cook(recolor);
log(`cambio de paleta: ${r2.cooked} cocinados, ${r2.reused} reutilizados, ${r2.ms.toFixed(0)} ms`);
ok(r2.cooked === 2 && r2.stats.find(s => s.id === 'superficie')!.reused, 'cambiar la paleta solo recocina color y material');
const reshape = structuredClone(recolor); reshape.nodes.find(n => n.id === 'esfera')!.params!.radio = 1;
const r3 = await c2.cook(reshape);
ok(r3.stats.find(s => s.id === 'toro')!.reused && !r3.stats.find(s => s.id === 'superficie')!.reused, 'cambiar la esfera recocina lo que depende de ella y nada más');
log(`cambio de radio: ${r3.cooked} cocinados (${r3.stats.filter(s => !s.reused).map(s => s.id).join(', ')}), ${r3.reused} reutilizados`);

// 6 cancellation
{ const ac = new AbortController(); const big = structuredClone(sphere); big.nodes[1].params!.resolucion = 220; setTimeout(() => ac.abort(), 5);
  let msg = ''; try { await new en.Cooker().cook(big, { signal: ac.signal }); } catch (e) { msg = (e as Error).message; } ok(/Cancelado/.test(msg), 'cancelación: ' + msg); }

// 7 every template: closed, clean, exportable, reproducible
for (const [k, t] of Object.entries(en.TEMPLATES)) {
  const d = t.make();
  ok(!en.validateGraph(d).length, `plantilla ${k} válida`);
  const r = await new en.Cooker().cook(d);
  const m = r.value as en.Mesh, ir = en.inspectMesh(m);
  const glb = en.toGLB(m, k), back = en.readGLB(glb);
  ok(back.positions.length === m.points.P.data.length && back.indices.length === m.indices.length && !!back.colors && !!back.normals, `glb ${k} se relee igual`);
  ok(ir.boundaryEdges === 0 && !ir.nan && ir.volume > 0, `${k}: cerrada (${ir.boundaryEdges} bordes), sin NaN, volumen ${ir.volume.toFixed(3)}`);
  const again = en.toGLB((await new en.Cooker().cook(t.make())).value as en.Mesh, k);
  ok(again.length === glb.length && again.every((b, i) => b === glb[i]), `${k}: mismos parámetros, mismo archivo byte a byte`);
  log(`  ${k.padEnd(11)} ${String(ir.points).padStart(7)} pts ${String(ir.triangles).padStart(7)} tri · ${(glb.length / 1024).toFixed(0).padStart(5)} KB · ${r.ms.toFixed(0)} ms · no-variedad ${ir.nonManifoldEdges}`);
}
const obj = en.toOBJ((rs.value as en.Mesh));
ok(obj.split('\n').filter(l => l.startsWith('f ')).length === en.faceCount(rs.value as en.Mesh), 'OBJ con todas las caras (cuadriláteros incluidos)');

// 8 documents: serialise, migrate, reject the future
const json = JSON.stringify(doc);
ok(en.stableStringify(en.migrateGraph(JSON.parse(json))) === en.stableStringify(en.migrateGraph(doc)), 'documento JSON ida y vuelta');
let threw = false; try { en.migrateGraph({ ...doc, v: 99 }); } catch { threw = true; } ok(threw, 'rechaza versiones futuras');

// 9 every shader scene ↔ graph, lossless, same GLSL
let scenes = 0;
for (const [k, mk] of Object.entries(PRESETS)) {
  const s = mk();
  const g = en.sceneToGraph(s);
  ok(!en.validateGraph(g).length, `grafo de ${k} válido: ${en.validateGraph(g).map(i => i.msg).join('; ')}`);
  const back = en.graphToScene(JSON.parse(JSON.stringify(g)));
  ok(en.stableStringify(back) === en.stableStringify(s), `escena ${k} sobrevive al grafo`);
  const cooked = (await new en.Cooker().cook(g)).value as en.SceneValue;
  ok(compile(cooked.scene, 'export').source === compile(s, 'export').source, `${k}: mismo GLSL tras cocinar el grafo`);
  scenes++;
}
log(`escenas de shader migradas a grafo y de vuelta: ${scenes}`);

// 10 fractal-journey layers become geometry
let fromJourney = 0;
for (const mk of Object.values(PRESETS)) for (const l of mk().layers) { const g = en.graphFromViajeLayer(l); if (g) { fromJourney++; ok(!en.validateGraph(g).length, 'grafo desde capa de viaje'); } }
log(`capas del Viaje convertibles en malla: ${fromJourney}`);

console.log(fail ? `${fail} FALLOS` : 'engine ok');
process.exit(fail ? 1 : 0);
