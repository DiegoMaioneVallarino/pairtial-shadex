// Phase III checks (node): explicit geometry against known answers.
import * as en from '../src/shadex/engine';
import { readGLB } from '../src/shadex/engine/exporters';

let fail = 0;
const ok = (c: boolean, m: string) => { if (!c) { fail++; console.log('FAIL', m); } };
const log = (...a: unknown[]) => console.log(...a);
const cook = async (nodes: en.GNode[], out: string, assets?: en.GraphDoc['assets']) => { const d = en.graph('t', nodes, out); if (assets) d.assets = assets; return (await new en.Cooker().cook(d)).value; };
const near = (a: number, b: number, rel: number) => Math.abs(a / b - 1) < rel;
const PI = Math.PI;

// 1 primitives: volume, closure, Euler characteristic, UVs
for (const [op, params, vol, chi] of [
  ['geo.caja', { x: 1, y: 2, z: 3, div: 3 }, 6, 2],
  ['geo.esfera', { radio: 1, filas: 64, columnas: 128 }, 4 / 3 * PI, 2],
  ['geo.cilindro', { radio: 0.5, radioArriba: 0.5, alto: 2, lados: 256 }, PI * 0.25 * 2, 2],
  ['geo.cilindro', { radio: 0.5, radioArriba: 0, alto: 2, lados: 256 }, PI * 0.25 * 2 / 3, 2],
  ['geo.toro', { mayor: 1, menor: 0.25, lados: 96, anillos: 192 }, 2 * PI * PI * 1 * 0.0625, 0],
] as const) {
  const m = await cook([{ id: 'p', op, params }], 'p') as en.Mesh, r = en.inspectMesh(m);
  // Euler on the welded topology (UV seams split points)
  const w = weld(m), x = en.eulerCharacteristic(w);
  const uv = m.points.uv?.data ?? new Float32Array(0);
  ok(near(r.volume, vol, 0.01), `${op} ${JSON.stringify(params)}: volumen ${r.volume.toFixed(4)} ≠ ${vol.toFixed(4)}`);
  ok(r.boundaryEdges === 0 && r.nonManifoldEdges === 0, `${op}: cerrada (${r.boundaryEdges} bordes)`);
  ok(x === chi, `${op}: Euler ${x} ≠ ${chi}`);
  ok(uv.length === m.points.P.data.length / 3 * 2 && uv.every(u => u >= -1e-6 && u <= 1 + 1e-6), `${op}: UV en [0,1]`);
  log(`  ${op.padEnd(13)} volumen ${r.volume.toFixed(4)} (exacto ${vol.toFixed(4)}) · χ=${x} · ${en.faceCount(m)} caras`);
}
function weld(m: en.Mesh): en.Mesh {
  const P = m.points.P.data, map = new Map<string, number>(), id = new Uint32Array(P.length / 3), out: number[] = [];
  for (let i = 0; i < id.length; i++) { const k = `${Math.round(P[i * 3] * 1e5)},${Math.round(P[i * 3 + 1] * 1e5)},${Math.round(P[i * 3 + 2] * 1e5)}`; let w = map.get(k); if (w === undefined) { w = out.length / 3; map.set(k, w); out.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); } id[i] = w; }
  const f = en.facesOf(m), counts: number[] = [], verts: number[] = []; let o = 0;
  for (const c of f.counts) { const vs = Array.from(f.verts.subarray(o, o + c), v => id[v]).filter((v, k, a) => v !== a[(k + a.length - 1) % a.length]); o += c; if (vs.length >= 3) { counts.push(vs.length); verts.push(...vs); } }
  return en.buildMesh(out, { counts: Uint32Array.from(counts), verts: Uint32Array.from(verts) });
}

// 2 curves
{
  const cr = await cook([{ id: 'c', op: 'curva.puntos', params: { puntos: '0,0; 1,1; 2,0; 3,1', tipo: 'Catmull-Rom (pasa por los puntos)', muestras: 8 } }], 'c') as en.CurvesValue;
  const pts = Array.from({ length: cr.points.length / 3 }, (_, i) => [cr.points[i * 3], cr.points[i * 3 + 1]]);
  ok([[0, 0], [1, 1], [2, 0], [3, 1]].every(([x, y]) => pts.some(p => Math.hypot(p[0] - x, p[1] - y) < 1e-6)), 'Catmull-Rom pasa por los puntos de control');
  const bz = await cook([{ id: 'c', op: 'curva.puntos', params: { puntos: '0,0; 0,1; 1,1; 1,0', tipo: 'Bézier', muestras: 16 } }], 'c') as en.CurvesValue;
  const n = bz.points.length / 3;
  ok(Math.hypot(bz.points[0], bz.points[1]) < 1e-9 && Math.hypot(bz.points[(n - 1) * 3] - 1, bz.points[(n - 1) * 3 + 1]) < 1e-9 && Math.abs(bz.points[Math.floor(n / 2) * 3 + 1] - 0.75) < 0.02, 'Bézier: extremos y punto medio (0.5, 0.75)');
  const rs = await cook([{ id: 'c', op: 'curva.circulo', params: { radio: 1, lados: 400 } }, { id: 'r', op: 'curva.remuestrear', params: { cantidad: 37 }, inputs: { curvas: en.ln('c') } }], 'r') as en.CurvesValue;
  const seg = Array.from({ length: 37 }, (_, i) => { const j = (i + 1) % 37; return Math.hypot(rs.points[j * 3] - rs.points[i * 3], rs.points[j * 3 + 2] - rs.points[i * 3 + 2]); });
  ok(Math.max(...seg) - Math.min(...seg) < 1e-3, `remuestreo uniforme (${Math.min(...seg).toFixed(4)}–${Math.max(...seg).toFixed(4)})`);
}

// 3 generators against exact volumes
{
  const rev = await cook([{ id: 'p', op: 'curva.puntos', params: { puntos: '1,-1; 1,1', tipo: 'Polilínea' } }, { id: 'r', op: 'geo.revolucion', params: { segmentos: 512 }, inputs: { perfil: en.ln('p') } }], 'r') as en.Mesh;
  const rr = en.inspectMesh(rev);
  ok(near(rr.volume, 2 * PI, 0.001) && rr.boundaryEdges === 0, `revolución de una recta = cilindro (${rr.volume.toFixed(4)} vs ${(2 * PI).toFixed(4)}, bordes ${rr.boundaryEdges})`);
  const cone = await cook([{ id: 'p', op: 'curva.puntos', params: { puntos: '0,-1; 1,-1; 0,1', tipo: 'Polilínea' } }, { id: 'r', op: 'geo.revolucion', params: { segmentos: 512 }, inputs: { perfil: en.ln('p') } }], 'r') as en.Mesh;
  ok(near(en.inspectMesh(cone).volume, (PI * 2) / 3, 0.002) && en.inspectMesh(cone).boundaryEdges === 0, `revolución con extremos en el eje = cono cerrado (${en.inspectMesh(cone).volume.toFixed(4)})`);
  const sw = await cook([
    { id: 'h', op: 'curva.helice', params: { radio: 1, radioFinal: 1, alto: 2, vueltas: 2, muestras: 800 } },
    { id: 's', op: 'geo.barrido', params: { radio: 0.1, lados: 64 }, inputs: { camino: en.ln('h') } }], 's') as en.Mesh;
  const L = Math.hypot(2 * PI * 2, 2), sr = en.inspectMesh(sw);
  ok(near(sr.volume, PI * 0.01 * L, 0.01) && sr.boundaryEdges === 0, `barrido de un círculo por una hélice (${sr.volume.toFixed(4)} vs ${(PI * 0.01 * L).toFixed(4)})`);
  const lo = await cook([
    { id: 'a', op: 'curva.circulo', params: { radio: 1, lados: 256 } }, { id: 'b', op: 'curva.circulo', params: { radio: 1, lados: 256 } }, { id: 'bt', op: 'curva.transformar', params: { ty: 2 }, inputs: { curvas: en.ln('b') } },
    { id: 'l', op: 'geo.loft', params: { puntos: 256, interpolar: 'Recto', tapar: true }, inputs: { curvas: [en.ln('a'), en.ln('bt')] } }], 'l') as en.Mesh;
  ok(near(en.inspectMesh(lo).volume, 2 * PI, 0.002) && en.inspectMesh(lo).boundaryEdges === 0, `loft de dos círculos tapado = cilindro (${en.inspectMesh(lo).volume.toFixed(4)})`);
  // extrusion adds area × distance
  const ex = await cook([{ id: 'c', op: 'geo.caja', params: { div: 1 } }, { id: 'g', op: 'geo.grupo', params: { nombre: 'arriba', modo: 'Por normal', dy: 1, angulo: 10 }, inputs: { malla: en.ln('c') } }, { id: 'e', op: 'geo.extruir', params: { grupo: 'arriba', distancia: 0.5, inset: 0 }, inputs: { malla: en.ln('g') } }], 'e') as en.Mesh;
  ok(near(en.inspectMesh(ex).volume, 1.5, 0.001) && en.inspectMesh(ex).boundaryEdges === 0 && en.faceCount(ex) === 10, `extruir la cara de arriba 0.5 (${en.inspectMesh(ex).volume.toFixed(4)}, ${en.faceCount(ex)} caras)`);
  const ex2 = await cook([{ id: 'c', op: 'geo.caja', params: { div: 2 } }, { id: 'e', op: 'geo.extruir', params: { distancia: 0.1, inset: 0.2 }, inputs: { malla: en.ln('c') } }], 'e') as en.Mesh;
  ok(en.inspectMesh(ex2).volume > 1 && en.inspectMesh(ex2).boundaryEdges === 0 && en.faceCount(ex2) === 24 * 5, `extrusión individual con borde de las 24 caras (${en.faceCount(ex2)} caras, cerrada)`);
}

// 4 groups, transforms, attributes
{
  const nodes: en.GNode[] = [{ id: 'r', op: 'geo.rejilla', params: { nx: 10, nz: 10 } }, { id: 'g', op: 'geo.grupo', params: { nombre: 'mitad', modo: 'Rango en un eje', eje: 'x', desde: 0, hasta: 1 }, inputs: { malla: en.ln('r') } }];
  const g = await cook(nodes, 'g') as en.Mesh;
  ok(g.prims['grupo:mitad'].data.reduce((a, b) => a + b, 0) === 50, 'grupo por rango: la mitad de las caras');
  const t = await cook([...nodes, { id: 't', op: 'geo.transformar', params: { grupo: 'mitad', ty: 1 }, inputs: { malla: en.ln('g') } }], 't') as en.Mesh;
  let up = 0; for (let i = 0; i < t.points.P.data.length; i += 3) if (t.points.P.data[i + 1] > 0.5) up++;
  ok(up === 66, `transformar solo el grupo (${up} puntos subidos, esperados 66)`);
  const a = await cook([...nodes, { id: 'a', op: 'atrib.crear', params: { nombre: 'h', nivel: 'puntos', fuente: 'Posición' }, inputs: { malla: en.ln('g') } }, { id: 'p', op: 'atrib.promover', params: { nombre: 'h' }, inputs: { malla: en.ln('a') } }], 'p') as en.Mesh;
  ok(a.prims.h?.size === 3 && Math.abs(a.prims.h.data[0] - (-0.9)) < 1e-6, 'atributo de posición promovido a las caras (centroide)');
  const ns = await cook([{ id: 'c', op: 'geo.caja', params: { div: 1 } }, { id: 'u', op: 'atrib.crear', params: { nombre: 'x', fuente: 'Constante' }, inputs: { malla: en.ln('c') } }], 'u') as en.Mesh;
  ok(ns.points.x.data.every(v => v === 1), 'atributo constante');
}

// 5 normals, UV, tangents
{
  const smooth = await cook([{ id: 'c', op: 'geo.caja', params: { div: 1 } }, { id: 'w', op: 'geo.normales', params: { corte: 180 }, inputs: { malla: en.ln('c') } }], 'w') as en.Mesh;
  const hard = await cook([{ id: 'c', op: 'geo.caja', params: { div: 1 } }, { id: 'w', op: 'geo.normales', params: { corte: 30 }, inputs: { malla: en.ln('c') } }], 'w') as en.Mesh;
  const N = smooth.points.N.data; let diag = 0; for (let i = 0; i < N.length; i += 3) if (Math.abs(Math.abs(N[i]) - 0.577) < 0.01 && Math.abs(Math.abs(N[i + 1]) - 0.577) < 0.01) diag++;
  ok(diag === smooth.points.P.data.length / 3, 'ángulo de corte 180: normales suaves en las esquinas');
  ok(hard.points.N.data.every(x => Math.abs(x) < 1e-6 || Math.abs(Math.abs(x) - 1) < 1e-6), 'ángulo de corte 30: aristas duras');
  const uvm = await cook([{ id: 's', op: 'geo.esfera', params: { filas: 12, columnas: 24 } }, { id: 'u', op: 'geo.uv', params: { modo: 'Caja' }, inputs: { malla: en.ln('s') } }], 'u') as en.Mesh;
  ok(!!uvm.points.uv && en.inspectMesh(uvm).boundaryEdges === 0, 'proyección de caja: UV con costuras, la malla sigue cerrada');
  const cyl = await cook([{ id: 's', op: 'geo.cilindro', params: { lados: 32 } }, { id: 'u', op: 'geo.uv', params: { modo: 'Cilíndrica' }, inputs: { malla: en.ln('s') } }], 'u') as en.Mesh;
  ok(cyl.points.uv.data.every(u => u >= -1e-6 && u <= 1.05), 'proyección cilíndrica sin caras que crucen la costura');
  const glb = readGLB(en.toGLB(cyl, 't'));
  const acc = glb.json.meshes[0].primitives[0].attributes;
  ok(acc.TEXCOORD_0 !== undefined && acc.TANGENT !== undefined, 'el glTF lleva UV y tangentes');
  const tg = en.computeTangents(cyl.points.P.data, cyl.points.N.data, cyl.points.uv.data, cyl.indices);
  let worst = 0; for (let i = 0; i < tg.length / 4; i++) worst = Math.max(worst, Math.abs(tg[i * 4] * cyl.points.N.data[i * 3] + tg[i * 4 + 1] * cyl.points.N.data[i * 3 + 1] + tg[i * 4 + 2] * cyl.points.N.data[i * 3 + 2]));
  ok(worst < 1e-5, `tangentes perpendiculares a las normales (${worst.toExponential(1)})`);
}

// 6 scatter, copy, instancing
{
  const nodes: en.GNode[] = [
    { id: 's', op: 'geo.esfera', params: { radio: 1, filas: 32, columnas: 64 } },
    { id: 'p', op: 'puntos.dispersar', params: { cantidad: 300 }, inputs: { malla: en.ln('s') } },
    { id: 'c', op: 'geo.cilindro', params: { radio: 0.02, radioArriba: 0, alto: 0.2, lados: 6 } },
    { id: 'k', op: 'geo.copiar', inputs: { pieza: en.ln('c'), puntos: en.ln('p') } },
    { id: 'u', op: 'malla.unir', inputs: { mallas: [en.ln('s'), en.ln('k')] } }];
  const pts = await cook(nodes, 'p') as en.Mesh;
  let onSurf = 0; for (let i = 0; i < pts.points.P.data.length; i += 3) if (Math.abs(Math.hypot(pts.points.P.data[i], pts.points.P.data[i + 1], pts.points.P.data[i + 2]) - 1) < 0.01) onSurf++;
  ok(onSurf === 300, `puntos dispersos sobre la superficie (${onSurf}/300)`);
  const piece = await cook(nodes, 'c') as en.Mesh, copies = await cook(nodes, 'k') as en.Mesh;
  ok(copies.indices.length === piece.indices.length * 300 && copies.instances?.trs.length === 3000, 'copiar: 300 copias y 300 transformaciones');
  // the cone tips point away from the centre (aligned to the normal)
  let out = 0; const tipOff = piece.points.P.data.length / 3;
  for (let k = 0; k < 300; k++) { const tr = copies.instances!.trs.subarray(k * 10, k * 10 + 3); const r = Math.hypot(tr[0], tr[1], tr[2]); void r; }
  const P = copies.points.P.data; for (let k = 0; k < 300; k++) { let far = 0; for (let j = 0; j < tipOff; j++) far = Math.max(far, Math.hypot(P[(k * tipOff + j) * 3], P[(k * tipOff + j) * 3 + 1], P[(k * tipOff + j) * 3 + 2])); if (far > 1.05) out++; }
  ok(out >= 295, `copias orientadas por la normal (${out}/300 hacia fuera)`);
  const joined = await cook(nodes, 'u') as en.Mesh;
  const gi = readGLB(en.toGLB(joined, 'erizo', { instances: true })), gm = readGLB(en.toGLB(joined, 'erizo'));
  const ext = gi.json.nodes[0].extensions?.EXT_mesh_gpu_instancing;
  ok(!!ext && gi.json.extensionsRequired?.includes('EXT_mesh_gpu_instancing') && gi.json.nodes.length === 2 && gi.json.accessors[ext.attributes.ROTATION].count === 300, 'glTF con instancias reales (y la esfera como segundo nodo)');
  const si = en.toGLB(joined, 'erizo', { instances: true }).length, sm = en.toGLB(joined, 'erizo').length;
  log(`  instancias: ${(si / 1024).toFixed(0)} KB frente a ${(sm / 1024).toFixed(0)} KB fusionado`);
  ok(si < sm / 3 && gm.json.nodes.length === 1, 'las instancias pesan mucho menos');
}

// 7 import round trips
{
  const box = await cook([{ id: 'c', op: 'geo.caja', params: { div: 2 } }, { id: 'u', op: 'geo.uv', inputs: { malla: en.ln('c') } }], 'u') as en.Mesh;
  const obj = en.toOBJ(box, 'caja'), back = en.parseOBJ(obj);
  ok(en.faceCount(back) === 24 && back.polys!.counts.every(c => c === 4), 'OBJ: los cuadriláteros vuelven como cuadriláteros');
  ok(near(en.inspectMesh(back).volume, 1, 1e-4) && !!back.points.uv, 'OBJ: mismo volumen y con UV');
  const glb = en.toGLB(box, 'caja'), g2 = en.parseGLTF(glb);
  ok(near(en.inspectMesh(g2).volume, 1, 1e-4) && g2.points.uv && Math.abs(g2.points.uv.data[1] - box.points.uv.data[1]) < 1e-6, 'glTF: ida y vuelta con UV (v invertida dos veces)');
  // as a graph node, with the file inside the document
  const doc = en.importGraph('caja.obj', en.toBase64(new TextEncoder().encode(obj)));
  ok(!en.validateGraph(doc).length, 'grafo de importación válido');
  const imp = (await new en.Cooker().cook(JSON.parse(JSON.stringify(doc)))).value as en.Mesh;
  ok(en.faceCount(imp) === 24 && near(en.inspectMesh(imp).volume, (2.4) ** 3, 1e-3), `importado y ajustado a 2.4 (${en.inspectMesh(imp).volume.toFixed(3)})`);
}

// 8 polygon reduction
{
  const doc = en.graph('r', [{ id: 's', op: 'sdf.esfera', params: { radio: 1 } }, { id: 'm', op: 'malla.superficie', params: { resolucion: 96, extension: 1.3 }, inputs: { campo: en.ln('s') } }], 'm');
  const full = (await new en.Cooker().cook(doc)).value as en.Mesh;
  const t0 = Date.now();
  const red = en.decimate(full, Math.round(full.indices.length / 3 / 10));
  const r = en.inspectMesh(red), P = red.points.P.data; let dev = 0; for (let i = 0; i < P.length; i += 3) dev = Math.max(dev, Math.abs(Math.hypot(P[i], P[i + 1], P[i + 2]) - 1));
  log(`  reducir esfera: ${full.indices.length / 3} → ${r.triangles} triángulos en ${Date.now() - t0} ms · volumen ${r.volume.toFixed(4)} · desviación máx ${dev.toFixed(4)}`);
  ok(r.triangles <= full.indices.length / 30 + 4 && r.boundaryEdges === 0 && r.nonManifoldEdges === 0 && !r.nan, 'reducir al 10 %: cerrada y limpia');
  ok(near(r.volume, 4 / 3 * PI, 0.01) && dev < 0.02, 'reducir conserva la forma');
  const fly = (await new en.Cooker().cook(en.template('flythrough'))).value as en.Mesh;
  const t1 = Date.now(), fr = en.decimate(fly, Math.round(fly.indices.length / 3 / 4)), fi = en.inspectMesh(fr), f0 = en.inspectMesh(fly);
  log(`  reducir Flythrough: ${f0.triangles} → ${fi.triangles} en ${Date.now() - t1} ms · volumen ${f0.volume.toFixed(3)} → ${fi.volume.toFixed(3)} · bordes ${fi.boundaryEdges}`);
  ok(near(fi.volume, f0.volume, 0.03) && fi.boundaryEdges === 0 && !fi.nan, 'reducir una malla compleja conserva volumen y cierre');
}

{
  const lamp = (await new en.Cooker().cook(en.template('lampara'))).value as en.Mesh;
  const red = en.decimate(lamp, Math.round(lamp.indices.length / 3 / 4)), r = en.inspectMesh(red);
  ok(r.boundaryEdges === 0 && near(r.volume, en.inspectMesh(lamp).volume, 0.03), `reducir una malla con costuras de UV no la abre (bordes ${r.boundaryEdges}, ${r.triangles} triángulos)`);
}
// 9 graph editing
{
  const d0 = en.template('celosia');
  const { doc: d1, id } = en.insertAfter(d0, 'superficie', 'geo.reducir', { proporcion: 0.3 });
  ok(!en.validateGraph(d1).length && d1.nodes.find(n => n.id === 'suavizar')!.inputs!.malla && (d1.nodes.find(n => n.id === 'suavizar')!.inputs!.malla as en.Link).node === id, 'insertar un nodo lo cablea entre el anterior y sus consumidores');
  const d2 = en.removeNode(d1, id);
  ok(!en.validateGraph(d2).length && (d2.nodes.find(n => n.id === 'suavizar')!.inputs!.malla as en.Link).node === 'superficie', 'quitarlo restaura la conexión');
  const d3 = en.removeNode(d0, 'material');
  ok(d3.output === 'color' && !en.validateGraph(d3).length, 'quitar la salida pasa la salida a su entrada');
  const opts = en.compatibleOps(d0, 'superficie').map(o => o.id);
  ok(opts.includes('geo.extruir') && !opts.includes('vec.curl'), 'operadores compatibles con una malla');
}

// 10 the new templates
for (const k of ['jarron', 'panel', 'erizo', 'salomonica', 'lampara']) {
  const d = en.template(k);
  ok(!en.validateGraph(d).length, `plantilla ${k} válida: ${en.validateGraph(d).map(i => i.msg).join('; ')}`);
  const r = await new en.Cooker().cook(d), m = r.value as en.Mesh, ir = en.inspectMesh(m);
  ok(!ir.nan && ir.volume > 0 && ir.boundaryEdges === 0, `${k}: cerrada y hacia fuera (bordes ${ir.boundaryEdges}, volumen ${ir.volume.toFixed(3)})`);
  const glb = en.toGLB(m, k);
  log(`  ${k.padEnd(11)} ${String(ir.points).padStart(7)} pts ${String(ir.triangles).padStart(7)} tri · ${String(en.faceCount(m)).padStart(6)} caras · ${(glb.length / 1024).toFixed(0).padStart(5)} KB · ${r.ms.toFixed(0)} ms${m.points.uv ? ' · UV' : ''}${m.instances ? ' · instancias' : ''}`);
}
console.log(fail ? `${fail} FALLOS` : 'engine fase III ok');
process.exit(fail ? 1 : 0);
