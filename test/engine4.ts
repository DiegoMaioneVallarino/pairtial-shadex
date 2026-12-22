// Phase IV checks (node): advanced geometry against known answers.
import * as en from '../src/shadex/engine';
import { readGLB } from '../src/shadex/engine/exporters';

let fail = 0;
const ok = (c: boolean, m: string) => { if (!c) { fail++; console.log('FAIL', m); } };
const log = (...a: unknown[]) => console.log(...a);
const cook = async (nodes: en.GNode[], out: string) => (await new en.Cooker().cook(en.graph('t', nodes, out))).value;
const near = (a: number, b: number, rel: number) => Math.abs(a / b - 1) < rel;
const PI = Math.PI;
const box = (id: string, s: number, extra: Record<string, unknown> = {}) => ({ id, op: 'geo.caja', params: { x: s, y: s, z: s, div: 1, ...extra } });
const mv = (id: string, src: string, x: number, y = 0, z = 0) => ({ id, op: 'geo.transformar', params: { tx: x, ty: y, tz: z }, inputs: { malla: en.ln(src) } });
const vol = (m: en.Mesh) => en.inspectMesh(m).volume;
const closed = (m: en.Mesh) => { const r = en.inspectMesh(m); return r.boundaryEdges === 0 && r.nonManifoldEdges === 0 && !r.nan; };

// 1 mesh → signed distance field
{
  const nodes: en.GNode[] = [{ id: 's', op: 'geo.esfera', params: { radio: 1, filas: 48, columnas: 96 } }, { id: 'f', op: 'campo.desdeMalla', params: { resolucion: 48 }, inputs: { malla: en.ln('s') } }];
  const f = await cook(nodes, 'f') as en.FieldValue, fn = en.compileField(f);
  let err = 0, signOk = 0, cnt = 0;
  for (let i = 0; i < 400; i++) { const x = Math.sin(i * 1.3) * 1.15, y = Math.sin(i * 2.1) * 1.15, z = Math.sin(i * 0.7) * 1.15, exact = Math.hypot(x, y, z) - 1, d = fn(x, y, z); err = Math.max(err, Math.abs(d - exact)); if (Math.sign(d) === Math.sign(exact) || Math.abs(exact) < 0.03) signOk++; cnt++; }
  log(`malla → campo: error máx ${err.toFixed(4)} (celda ${(2 * 1.17 / 48).toFixed(3)}), signo correcto ${signOk}/${cnt}`);
  ok(err < 0.05 && signOk === cnt, 'distancia con signo de una esfera');
  // the field joins any field operator: smooth union with an analytic one, then a mesh again
  const u = await cook([...nodes, { id: 't', op: 'sdf.toro', params: { mayor: 1.2, menor: 0.2 } }, { id: 'u', op: 'comb.union', params: { suavidad: 0.2 }, inputs: { campos: [en.ln('f'), en.ln('t')] } }, { id: 'm', op: 'malla.superficie', params: { resolucion: 64 }, inputs: { campo: en.ln('u') } }], 'm') as en.Mesh;
  ok(closed(u) && vol(u) > 4.2, `malla convertida en campo y fundida con un toro (volumen ${vol(u).toFixed(3)})`);
  // a sheet (open) as an unsigned field with thickness
  const sheet = await cook([{ id: 'r', op: 'geo.rejilla', params: { nx: 4, nz: 4 } }, { id: 'f', op: 'campo.desdeMalla', params: { signo: false, grosor: 0.05, resolucion: 48 } , inputs: { malla: en.ln('r') } }, { id: 'm', op: 'malla.superficie', params: { resolucion: 64 }, inputs: { campo: en.ln('f') } }], 'm') as en.Mesh;
  ok(closed(sheet) && near(vol(sheet), 4 * 0.1, 0.25), `lámina abierta con grosor (volumen ${vol(sheet).toFixed(3)} ≈ 0.4)`);
}

// 2 exact booleans
{
  const sub = await cook([box('a', 2), box('b', 1), { id: 'r', op: 'geo.booleana', params: { operacion: 'Resta (A − B)' }, inputs: { a: en.ln('a'), b: en.ln('b') } }], 'r') as en.Mesh;
  ok(near(vol(sub), 7, 1e-6) && closed(sub), `caja hueca: 8 − 1 = ${vol(sub).toFixed(6)}`);
  const uni = await cook([box('a', 2), box('b0', 2), mv('b', 'b0', 1), { id: 'r', op: 'geo.booleana', params: { operacion: 'Unión' }, inputs: { a: en.ln('a'), b: en.ln('b') } }], 'r') as en.Mesh;
  ok(near(vol(uni), 12, 1e-6) && closed(uni), `unión de cajas solapadas = ${vol(uni).toFixed(6)} (12)`);
  const int = await cook([box('a', 2), box('b0', 2), mv('b', 'b0', 1, 0.5), { id: 'r', op: 'geo.booleana', params: { operacion: 'Intersección' }, inputs: { a: en.ln('a'), b: en.ln('b') } }], 'r') as en.Mesh;
  ok(near(vol(int), 1 * 1.5 * 2, 1e-6) && closed(int), `intersección = ${vol(int).toFixed(6)} (3)`);
  const sides = 48, polyA = (sides / 2) * 0.25 * Math.sin((2 * PI) / sides);
  const hole = await cook([box('a', 2), { id: 'c', op: 'geo.cilindro', params: { radio: 0.5, radioArriba: 0.5, alto: 3, lados: sides } }, { id: 'r', op: 'geo.booleana', inputs: { a: en.ln('a'), b: en.ln('c') } }], 'r') as en.Mesh;
  ok(near(vol(hole), 8 - polyA * 2, 1e-5) && closed(hole), `caja con agujero cilíndrico = ${vol(hole).toFixed(5)} (${(8 - polyA * 2).toFixed(5)}), cerrada tras reparar uniones en T`);
  const cut = hole.prims['grupo:de_b'].data.reduce((a, b) => a + b, 0);
  ok(cut > 0, `las caras del corte quedan en el grupo «de_b» (${cut})`);
  const t0 = Date.now();
  const sph = await cook([{ id: 'a', op: 'geo.esfera', params: { radio: 1, filas: 32, columnas: 64 } }, { id: 'b0', op: 'geo.esfera', params: { radio: 1, filas: 32, columnas: 64 } }, mv('b', 'b0', 1), { id: 'r', op: 'geo.booleana', params: { operacion: 'Intersección' }, inputs: { a: en.ln('a'), b: en.ln('b') } }], 'r') as en.Mesh;
  const lens = (PI * (4 + 1) * (2 - 1) ** 2) / 12;   // lens of two unit spheres at distance 1
  log(`  lente de esferas: ${vol(sph).toFixed(4)} (exacto ${lens.toFixed(4)}) en ${Date.now() - t0} ms · ${en.inspectMesh(sph).triangles} triángulos`);
  ok(near(vol(sph), lens, 0.02) && closed(sph), 'intersección de esferas (lente)');
  const fld = await cook([{ id: 'a', op: 'geo.esfera', params: { radio: 1, filas: 32, columnas: 64 } }, { id: 'b0', op: 'geo.esfera', params: { radio: 1, filas: 32, columnas: 64 } }, mv('b', 'b0', 1), { id: 'r', op: 'geo.booleana', params: { operacion: 'Intersección', modo: 'Por campo', suavidad: 0, resolucion: 96 }, inputs: { a: en.ln('a'), b: en.ln('b') } }], 'r') as en.Mesh;
  ok(near(vol(fld), lens, 0.04) && en.inspectMesh(fld).boundaryEdges === 0, `la misma intersección por campo: ${vol(fld).toFixed(4)} (aristas finas en el filo: ${en.inspectMesh(fld).nonManifoldEdges})`);
}

// 3 subdivision
{
  const cc = await cook([box('c', 1), { id: 's', op: 'geo.subdividir', params: { niveles: 3 }, inputs: { malla: en.ln('c') } }], 's') as en.Mesh;
  ok(en.faceCount(cc) === 6 * 64 && closed(cc) && cc.polys!.counts.every(c => c === 4), `Catmull-Clark ×3 de un cubo: ${en.faceCount(cc)} cuadriláteros, cerrada`);
  ok(vol(cc) < 0.4 && vol(cc) > 0.3, `el cubo se redondea (volumen ${vol(cc).toFixed(4)})`);
  const crease = await cook([box('c', 1), { id: 's', op: 'geo.subdividir', params: { niveles: 2, pliegue: 30 }, inputs: { malla: en.ln('c') } }], 's') as en.Mesh;
  ok(near(vol(crease), 1, 1e-9) && en.faceCount(crease) === 96, `con aristas vivas el cubo sigue siendo un cubo (${vol(crease)})`);
  const lp = await cook([{ id: 'o', op: 'geo.esfera', params: { radio: 1, filas: 6, columnas: 8 } }, { id: 's', op: 'geo.subdividir', params: { esquema: 'Loop', niveles: 3 }, inputs: { malla: en.ln('o') } }], 's') as en.Mesh;
  ok(closed(lp) && lp.indices.length / 3 === en.faceCount(lp), `Loop ×3: ${en.faceCount(lp)} triángulos, cerrada`);
  const seam = await cook([{ id: 'o', op: 'geo.esfera', params: { radio: 1, filas: 8, columnas: 16 } }, { id: 's', op: 'geo.subdividir', params: { niveles: 2 }, inputs: { malla: en.ln('o') } }], 's') as en.Mesh;
  ok(closed(seam) && !!seam.points.uv, 'la costura de UV no se abre ni se pliega al subdividir');
}

// 4 remesh, relax, bevel, solidify
{
  const rem = await cook([{ id: 'o', op: 'geo.esfera', params: { radio: 1, filas: 12, columnas: 24 } }, { id: 'r', op: 'geo.remallar', params: { resolucion: 64 }, inputs: { malla: en.ln('o') } }], 'r') as en.Mesh;
  ok(closed(rem) && near(vol(rem), 4 / 3 * PI, 0.05), `remallado por vóxeles (${vol(rem).toFixed(3)})`);
  const rel = await cook([{ id: 'o', op: 'geo.esfera', params: { radio: 1, filas: 24, columnas: 48 } }, { id: 'r', op: 'geo.relajar', params: { pasadas: 8 }, inputs: { malla: en.ln('o') } }], 'r') as en.Mesh;
  let off = 0; for (let i = 0; i < rel.points.P.data.length; i += 3) off = Math.max(off, Math.abs(Math.hypot(rel.points.P.data[i], rel.points.P.data[i + 1], rel.points.P.data[i + 2]) - 1));
  ok(off < 0.01 && closed(rel), `relajar mantiene los puntos sobre la superficie (desvío ${off.toFixed(4)})`);
  const bev = await cook([box('c', 1), { id: 'b', op: 'geo.biselar', params: { ancho: 0.1 }, inputs: { malla: en.ln('c') } }], 'b') as en.Mesh;
  ok(en.faceCount(bev) === 26 && closed(bev) && vol(bev) < 1 && vol(bev) > 0.9, `chaflán de un cubo: 6 + 12 + 8 = ${en.faceCount(bev)} caras, cerrada, volumen ${vol(bev).toFixed(4)}`);
  const sheet = await cook([{ id: 'r', op: 'geo.rejilla', params: { nx: 6, nz: 6 } }, { id: 's', op: 'geo.solidificar', params: { grosor: 0.1, lado: 'Fuera' }, inputs: { malla: en.ln('r') } }], 's') as en.Mesh;
  ok(near(vol(sheet), 0.4, 1e-4) && closed(sheet), `lámina con grosor: ${vol(sheet).toFixed(5)} (0.4)`);
  const hollow = await cook([box('c', 2, { div: 2 }), { id: 's', op: 'geo.solidificar', params: { grosor: 0.1, lado: 'Dentro' }, inputs: { malla: en.ln('c') } }], 's') as en.Mesh;
  ok(closed(hollow) && vol(hollow) > 0 && vol(hollow) < 8, `caja hueca por cáscara (volumen ${vol(hollow).toFixed(3)})`);
}

// 5 deformers
{
  const base: en.GNode[] = [{ id: 'c', op: 'geo.caja', params: { x: 0.5, y: 2, z: 0.5, div: 12 } }];
  const tw = await cook([...base, { id: 'd', op: 'geo.torcer', params: { angulo: 120 }, inputs: { malla: en.ln('c') } }], 'd') as en.Mesh;
  ok(near(vol(tw), 0.5, 0.01) && closed(tw), `torcer conserva el volumen (${vol(tw).toFixed(4)})`);
  const tp = await cook([...base, { id: 'd', op: 'geo.estrechar', params: { abajo: 1, arriba: 0.5 }, inputs: { malla: en.ln('c') } }], 'd') as en.Mesh;
  const frustum = 0.25 * 2 * (1 + 0.5 + 0.25) / 3;
  ok(near(vol(tp), frustum, 0.01), `estrechar = tronco de pirámide (${vol(tp).toFixed(4)} vs ${frustum.toFixed(4)})`);
  const bd = await cook([...base, { id: 'd', op: 'geo.doblar', params: { angulo: 90 }, inputs: { malla: en.ln('c') } }], 'd') as en.Mesh;
  ok(near(vol(bd), 0.5, 0.03) && closed(bd), `doblar 90° (${vol(bd).toFixed(4)})`);
  const ffd = await cook([...base, { id: 'd', op: 'geo.jaula', params: { fuerza: 0.5 }, inputs: { malla: en.ln('c') } }], 'd') as en.Mesh;
  ok(closed(ffd) && Math.abs(vol(ffd) - 0.5) > 1e-4, 'la jaula deforma');
}

// 6 attribute transfer
{
  const nodes: en.GNode[] = [
    { id: 'a', op: 'geo.esfera', params: { radio: 1, filas: 32, columnas: 64 } }, { id: 'ca', op: 'malla.color', params: { modo: 'Altura', paleta: ['#000000', '#808080', '#ffffff'] }, inputs: { malla: en.ln('a') } },
    { id: 'b', op: 'geo.esfera', params: { radio: 1.02, filas: 20, columnas: 40 } }, { id: 't', op: 'atrib.transferir', inputs: { malla: en.ln('b'), origen: en.ln('ca') } }];
  const t = await cook(nodes, 't') as en.Mesh, P = t.points.P.data, C = t.points.Cd.data;
  let corr = 0; for (let i = 0; i < P.length / 3; i++) corr += (P[i * 3 + 1]) * (C[i * 3] - 0.5);
  ok(corr > 0 && C.length === P.length, 'el color transferido sigue la altura del origen');
}

// 7 Voronoi fracture
{
  const f = await cook([{ id: 'a', op: 'geo.esfera', params: { radio: 1, filas: 24, columnas: 48 } }, { id: 'r', op: 'geo.fracturar', params: { trozos: 8, separacion: 0 }, inputs: { malla: en.ln('a') } }], 'r') as en.Mesh;
  const sphereV = vol(await cook([{ id: 'a', op: 'geo.esfera', params: { radio: 1, filas: 24, columnas: 48 } }], 'a') as en.Mesh);
  log(`fractura: ${f.detail.trozos} trozos · volumen ${vol(f).toFixed(4)} (esfera ${sphereV.toFixed(4)}) · bordes ${en.inspectMesh(f).boundaryEdges}`);
  ok(f.detail.trozos === 8 && near(vol(f), sphereV, 1e-4), 'los trozos suman el volumen de la esfera');
  ok(en.inspectMesh(f).boundaryEdges === 0, 'cada trozo está cerrado');
}

// 8 reconstruction from points
{
  const r = await cook([{ id: 'a', op: 'geo.esfera', params: { radio: 1, filas: 32, columnas: 64 } }, { id: 'p', op: 'puntos.dispersar', params: { cantidad: 3000 }, inputs: { malla: en.ln('a') } }, { id: 'r', op: 'puntos.reconstruir', params: { resolucion: 48 }, inputs: { puntos: en.ln('p') } }], 'r') as en.Mesh;
  ok(closed(r) && near(vol(r), 4 / 3 * PI, 0.05), `superficie desde 3000 puntos (${vol(r).toFixed(3)} vs 4.189)`);
}

// 9 levels of detail
{
  const m = (await new en.Cooker().cook(en.template('celosia'))).value as en.Mesh;
  const g = readGLB(en.toGLB(m, 'c', { lods: [0.3, 0.08] }));
  const ids = g.json.nodes[0].extensions?.MSFT_lod?.ids;
  const tris = [0, 1, 2].map(k => g.json.accessors[g.json.meshes[k].primitives[0].indices].count / 3);
  ok(ids?.length === 2 && g.json.scenes[0].nodes.length === 1 && tris[1] < tris[0] * 0.35 && tris[2] < tris[0] * 0.1, `glTF con niveles de detalle: ${tris.join(' → ')} triángulos`);
}

// 10 the new templates
for (const k of ['pieza', 'criatura', 'rotura', 'fusion', 'lamina', 'reconstruida']) {
  if (!en.TEMPLATES[k]) { ok(false, `falta la plantilla ${k}`); continue; }
  const d = en.template(k);
  ok(!en.validateGraph(d).length, `plantilla ${k} válida: ${en.validateGraph(d).map(i => i.msg).join('; ')}`);
  const r = await new en.Cooker().cook(d), m = r.value as en.Mesh, ir = en.inspectMesh(m);
  ok(!ir.nan && ir.volume > 0 && ir.boundaryEdges === 0, `${k}: cerrada (bordes ${ir.boundaryEdges}, volumen ${ir.volume.toFixed(3)})`);
  log(`  ${k.padEnd(12)} ${String(ir.points).padStart(7)} pts ${String(ir.triangles).padStart(7)} tri · ${String(en.faceCount(m)).padStart(6)} caras · ${r.ms.toFixed(0)} ms`);
}
console.log(fail ? `${fail} FALLOS` : 'engine fase IV ok');
process.exit(fail ? 1 : 0);
