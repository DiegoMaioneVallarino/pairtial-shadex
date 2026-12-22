/**
 * Headless command line: cook a graph document (or a built-in template) and write the result.
 *   node shadex-engine.mjs plantillas
 *   node shadex-engine.mjs giroide giroide.glb
 *   node shadex-engine.mjs mi-grafo.json salida.obj --resolucion 128
 *   node shadex-engine.mjs giroide grafo.json        (writes the graph document itself)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import * as en from './index';

const [src, out, ...rest] = process.argv.slice(2);
const flag = (k: string) => { const i = rest.indexOf(`--${k}`); return i >= 0 ? rest[i + 1] : undefined; };
if (!src || src === 'plantillas' || src === '--help') {
  console.log('Shadex Open Procedural Engine · uso: shadex-engine <plantilla|grafo.json> <salida.glb|.obj|.json> [--resolucion N]');
  console.log('Plantillas:'); for (const [k, t] of Object.entries(en.TEMPLATES)) console.log(`  ${k.padEnd(12)} ${t.label} — ${t.hint}`);
  process.exit(0);
}
const doc = en.TEMPLATES[src] ? en.template(src) : en.migrateGraph(JSON.parse(readFileSync(src, 'utf8')));
const res = flag('resolucion');
if (res) for (const n of doc.nodes) if (n.op === 'malla.superficie') n.params = { ...n.params, resolucion: Number(res) };
if (!out) { console.error('falta el archivo de salida'); process.exit(1); }
if (out.endsWith('.json')) { writeFileSync(out, JSON.stringify(doc, null, 2)); console.log(`grafo escrito: ${out}`); process.exit(0); }
for (const w of en.graphWarnings(doc)) console.warn('aviso:', w.msg);
const r = await new en.Cooker().cook(doc, { onNode: (id, f) => { if (process.stdout.isTTY) process.stdout.write(`\r${id} ${(f * 100).toFixed(0)}%   `); } });
if (r.value.kind !== 'mesh') { console.error(`la salida del grafo es ${r.value.kind}: este comando exporta mallas`); process.exit(1); }
const mesh = r.value as en.Mesh;
const rep = en.inspectMesh(mesh);
if (out.endsWith('.obj')) writeFileSync(out, en.toOBJ(mesh, doc.name));
else writeFileSync(out, en.toGLB(mesh, doc.name));
console.log(`\n${doc.name}: ${rep.points} puntos, ${rep.triangles} triángulos, ${r.cooked} nodos en ${r.ms.toFixed(0)} ms → ${out}`);
if (rep.boundaryEdges || rep.nonManifoldEdges || rep.nan) console.log(`integridad: ${rep.boundaryEdges} bordes abiertos, ${rep.nonManifoldEdges} aristas no-variedad${rep.nan ? ', valores NaN' : ''}`);
