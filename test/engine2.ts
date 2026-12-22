// Phase II checks (node): vector calculus against analytic answers, noises, adaptive sampling = full sampling,
// time, sampled grids, streamlines and tubes, new templates.
import * as en from '../src/shadex/engine';
import { P, vec3, X, Y, dot, mul, toJS, toJSVec, usesTime } from '../src/shadex/engine/expr';
import { gradientOf, divergenceOf, curlOf, laplacianOf } from '../src/shadex/engine/ops/vectors';

let fail = 0;
const ok = (c: boolean, m: string) => { if (!c) { fail++; console.log('FAIL', m); } };
const log = (...a: unknown[]) => console.log(...a);
const pts = Array.from({ length: 200 }, (_, i) => [Math.sin(i * 12.9898) * 1.3, Math.sin(i * 78.233) * 1.3, Math.sin(i * 37.719) * 1.3]);
const out = new Float64Array(3);
const cookV = async (nodes: en.GNode[], output: string) => (await new en.Cooker().cook(en.graph('t', nodes, output))).value;

// 1 differential operators, analytic
{
  const g = toJSVec(gradientOf(p => dot(p, p), P, 1e-3));       // ∇|p|² = 2p
  const d = toJS(divergenceOf(p => p, P, 1e-3));                  // ∇·p = 3
  const c = toJSVec(curlOf(p => vec3(mul(Y(p), -1), X(p), 0), P, 1e-3));   // ∇×(−y,x,0) = (0,0,2)
  const l = toJS(laplacianOf(p => dot(p, p), P, 1e-2));           // ∇²|p|² = 6
  let eg = 0, ed = 0, ec = 0, el = 0;
  for (const [x, y, z] of pts) {
    g(x, y, z, 0, out); eg = Math.max(eg, Math.abs(out[0] - 2 * x), Math.abs(out[1] - 2 * y), Math.abs(out[2] - 2 * z));
    ed = Math.max(ed, Math.abs(d(x, y, z) - 3));
    c(x, y, z, 0, out); ec = Math.max(ec, Math.abs(out[0]), Math.abs(out[1]), Math.abs(out[2] - 2));
    el = Math.max(el, Math.abs(l(x, y, z) - 6));
  }
  log(`analítico · error máx: gradiente ${eg.toExponential(1)}, divergencia ${ed.toExponential(1)}, rotacional ${ec.toExponential(1)}, laplaciano ${el.toExponential(1)}`);
  ok(eg < 1e-6 && ed < 1e-6 && ec < 1e-6 && el < 1e-6, 'operadores diferenciales exactos en polinomios');
  // normals of a sphere: unit gradient of its distance
  const sph = await cookV([{ id: 's', op: 'sdf.esfera', params: { radio: 1 } }, { id: 'g', op: 'vec.gradiente', params: { paso: 1e-3 }, inputs: { campo: en.ln('s') } }], 'g') as en.VFieldValue;
  const gs = en.compileVField(sph); let en1 = 0;
  for (const [x, y, z] of pts) { const r = Math.hypot(x, y, z); if (r < 0.05) continue; gs(x, y, z, 0, out); en1 = Math.max(en1, Math.abs(out[0] - x / r), Math.abs(out[1] - y / r), Math.abs(out[2] - z / r)); }
  ok(en1 < 1e-5, `gradiente de la esfera = normal (${en1.toExponential(1)})`);
}
// 2 curl noise has no divergence; a vortex without suction neither
{
  const mean = async (nodes: en.GNode[], out_: string) => { const f = en.compileField(await cookV(nodes, out_) as en.FieldValue); return pts.reduce((a, [x, y, z]) => a + Math.abs(f(x, y, z)), 0) / pts.length; };
  const divCurl = await mean([{ id: 'c', op: 'vec.curl', params: { frecuencia: 1, octavas: 2 } }, { id: 'd', op: 'vec.divergencia', params: { paso: 0.01 }, inputs: { flujo: en.ln('c') } }], 'd');
  const divGrad = await mean([{ id: 'n', op: 'campo.perlin', params: { frecuencia: 1, octavas: 2 } }, { id: 'g', op: 'vec.gradiente', inputs: { campo: en.ln('n') } }, { id: 'd', op: 'vec.divergencia', params: { paso: 0.01 }, inputs: { flujo: en.ln('g') } }], 'd');
  const curlMag = await mean([{ id: 'c', op: 'vec.curl', params: { frecuencia: 1, octavas: 2 } }, { id: 'm', op: 'vec.magnitud', inputs: { flujo: en.ln('c') } }], 'm');
  const divVort = await mean([{ id: 'v', op: 'vec.vortice', params: { fuerza: 1, aspiracion: 0, subida: 0 } }, { id: 'd', op: 'vec.divergencia', params: { paso: 0.005 }, inputs: { flujo: en.ln('v') } }], 'd');
  log(`curl noise · |v| medio ${curlMag.toFixed(3)}, |∇·v| medio ${divCurl.toExponential(1)} (un gradiente de ruido: ${divGrad.toFixed(3)}); vórtice |∇·v| ${divVort.toExponential(1)}`);
  ok(divCurl < 0.02 * divGrad && divCurl < 0.01 * curlMag + 1e-3, 'el curl noise es solenoidal');
  ok(divVort < 1e-4, 'el vórtice puro no tiene divergencia');
}
// 3 noises: ranges and variety
for (const [op, params] of [['campo.perlin', {}], ['campo.simplex', {}], ['campo.perlin', { estilo: 'Crestas' }], ['campo.worley', { modo: 'Distancia (F1)' }], ['campo.worley', { modo: 'Bordes (F2 − F1)' }], ['campo.worley', { modo: 'Celdas planas' }]] as const) {
  const f = en.compileField(await cookV([{ id: 'n', op, params: { ...params, frecuencia: 2.3 } }], 'n') as en.FieldValue);
  const vs = Array.from({ length: 3000 }, (_, i) => f(Math.sin(i * 1.7) * 3, Math.sin(i * 2.3) * 3, Math.sin(i * 0.37) * 3));
  const m = vs.reduce((a, b) => a + b, 0) / vs.length, sd = Math.sqrt(vs.reduce((a, b) => a + (b - m) ** 2, 0) / vs.length);
  const lo = Math.min(...vs), hi = Math.max(...vs);
  log(`  ${op} ${JSON.stringify(params)} · media ${m.toFixed(2)} · desv ${sd.toFixed(2)} · rango [${lo.toFixed(2)}, ${hi.toFixed(2)}]`);
  ok(sd > 0.04 && lo > -0.25 && hi < 1.6 && vs.every(isFinite), `${op} con variación y rango razonable`);
}
// 4 adaptive sampling gives exactly the same mesh
{
  let saved = 0, full = 0, same = 0, total = 0;
  for (const [k, t] of Object.entries(en.TEMPLATES)) {
    const d = t.make(); const s = d.nodes.find(n => n.op === 'malla.superficie'); if (!s) continue;
    const sub = { ...d, output: s.id };
    s.params = { ...s.params, adaptativo: true }; const a = (await new en.Cooker().cook(sub)).value as en.Mesh;
    s.params = { ...s.params, adaptativo: false }; const b = (await new en.Cooker().cook(sub)).value as en.Mesh;
    const eq = a.indices.length === b.indices.length && a.indices.every((x, i) => x === b.indices[i]) && a.points.P.data.every((x, i) => x === b.points.P.data[i]);
    total++; if (eq) same++; else log(`  adaptativo distinto en ${k}: ${a.indices.length} vs ${b.indices.length}`);
    saved += a.detail.evaluations as number; full += a.detail.fullEvaluations as number;
  }
  log(`muestreo adaptativo · mallas idénticas ${same}/${total} · evaluaciones ${(saved / full * 100).toFixed(0)} % de las completas`);
  ok(same === total, 'adaptativo = completo');
}
// 5 time
{
  const f = await cookV([{ id: 'g', op: 'viaje.geometria', params: { geoA: 'Mar', animacion: 1 } }], 'g') as en.FieldValue;
  ok(usesTime(f.at(P)), 'el mar animado depende del tiempo');
  const fn = en.compileField(f);
  ok(Math.abs(fn(0.3, 0, 0.2, 0) - fn(0.3, 0, 0.2, 1.5)) > 1e-4, 'el valor cambia con el tiempo');
  const doc = en.template('mar'); doc.nodes.find(n => n.id === 'geo')!.params!.animacion = 1;
  const m0 = (await new en.Cooker().cook(doc)).value as en.Mesh;
  doc.nodes.find(n => n.id === 'superficie')!.params!.tiempo = 2;
  const m1 = (await new en.Cooker().cook(doc)).value as en.Mesh;
  ok(m0.points.P.data.length !== m1.points.P.data.length || m0.points.P.data.some((x, i) => x !== m1.points.P.data[i]), 'la malla en otro instante es otra');
}
// 6 sampled grids
{
  const g = await cookV([{ id: 's', op: 'sdf.esfera', params: { radio: 1 } }, { id: 'r', op: 'rejilla.muestrear', params: { resolucion: 48, extension: 1.3 }, inputs: { campo: en.ln('s') } }, { id: 'm', op: 'rejilla.superficie', inputs: { rejilla: en.ln('r') } }], 'm') as en.Mesh;
  const rep = en.inspectMesh(g);
  log(`rejilla · esfera 48³: volumen ${rep.volume.toFixed(4)} (exacto 4.1888), bordes ${rep.boundaryEdges}`);
  ok(Math.abs(rep.volume / (4 / 3 * Math.PI) - 1) < 0.02 && rep.boundaryEdges === 0, 'superficie desde rejilla');
  const vg = await cookV([{ id: 'v', op: 'vec.vortice' }, { id: 'r', op: 'rejilla.muestrear', params: { resolucion: 16 }, inputs: { flujo: en.ln('v') } }, { id: 'b', op: 'rejilla.desenfocar', params: { pasadas: 3 }, inputs: { rejilla: en.ln('r') } }], 'b') as en.GridValue;
  ok(vg.comps === 3 && vg.data.length === 17 ** 3 * 3 && vg.data.every(isFinite), 'rejilla vectorial desenfocada');
}
// 7 streamlines and tubes
{
  const doc = en.template('flujo');
  const lines = (await new en.Cooker().cook({ ...doc, output: 'lineas' })).value as en.CurvesValue;
  const again = (await new en.Cooker().cook({ ...doc, output: 'lineas' })).value as en.CurvesValue;
  ok(lines.points.length === again.points.length && lines.points.every((x, i) => x === again.points[i]), 'líneas reproducibles');
  const esc = en.compileField((await new en.Cooker().cook({ ...doc, output: 'escultura' })).value as en.FieldValue);
  let inside = 0; for (let i = 0; i < lines.points.length; i += 3) if (esc(lines.points[i], lines.points[i + 1], lines.points[i + 2]) < -0.03) inside++;
  log(`líneas · ${lines.offsets.length - 1} curvas, ${lines.points.length / 3} puntos, dentro del sólido: ${inside}`);
  ok(lines.offsets.length > 100 && inside === 0, 'las líneas no atraviesan el sólido');
  const tubes = (await new en.Cooker().cook({ ...doc, output: 'tubos' })).value as en.Mesh;
  const tr = en.inspectMesh(tubes);
  ok(tr.boundaryEdges === 0 && !tr.nan && tr.volume > 0, `tubos cerrados y hacia fuera (bordes ${tr.boundaryEdges}, volumen ${tr.volume.toExponential(2)})`);
}
// 8 the new templates
for (const k of ['flujo', 'celulas', 'isla', 'remolino', 'nube', 'bloques', 'pasillo', 'cubos', 'mar']) {
  const d = en.template(k);
  ok(!en.validateGraph(d).length, `plantilla ${k} válida: ${en.validateGraph(d).map(i => i.msg).join('; ')}`);
  const r = await new en.Cooker().cook(d);
  const m = r.value as en.Mesh, ir = en.inspectMesh(m), glb = en.toGLB(m, k);
  ok(!ir.nan && ir.volume > 0 && ir.triangles > 100, `${k}: malla válida`);
  ok(ir.boundaryEdges === 0, `${k}: cerrada (${ir.boundaryEdges} bordes abiertos)`);
  log(`  ${k.padEnd(9)} ${String(ir.points).padStart(7)} pts ${String(ir.triangles).padStart(7)} tri · ${(glb.length / 1024).toFixed(0).padStart(5)} KB · ${r.ms.toFixed(0)} ms · finas ${ir.nonManifoldEdges}`);
}
console.log(fail ? `${fail} FALLOS` : 'engine fase II ok');
process.exit(fail ? 1 : 0);
