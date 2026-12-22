// CPU ↔ GPU parity: the same field expression, emitted to JavaScript and to GLSL, must agree.
// Also checks the port of the journey geometries against the ORIGINAL sx_geo of the shader.
import * as en from '../src/shadex/engine';
import { PRESETS } from '../src/shadex/core/presets';
import { compile } from '../src/shadex/core/compiler';
import { viajeGeo, VIAJE_GEO_INDEX, VIAJE_GEOS, VIAJE_GEO_REHASHED } from '../src/shadex/engine/ops/fields';
import { P, TIME, toGLSL, toJS, toJSVec, usesTime, dot, vec3, glslGridIds, type E } from '../src/shadex/engine/expr';
import { getGrid } from '../src/shadex/engine/gridstore';
import { buildField, randomProgram } from '../src/shadex/engine/program';
import { auxOf } from '../src/shadex/engine/aux';
import { swz } from '../src/shadex/engine/expr';

const R = 64;
const gl = document.createElement('canvas').getContext('webgl2')!;
gl.getExtension('EXT_color_buffer_float');
const fb = gl.createFramebuffer()!, tex = gl.createTexture()!;
gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, R, R, 0, gl.RGBA, gl.FLOAT, null);
gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
gl.viewport(0, 0, R, R);
const vs = `#version 300 es\nvoid main(){ vec2 v=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); gl_Position=vec4(v,0.,1.); }`;
let gridsNow: string[] = [];
function gpuSample(prelude: string, call: string, E: number, z: number): Float32Array | string {
  const fs = `#version 300 es\nprecision highp float;\nuniform vec3 iResolution; uniform float iTime;\nout vec4 o;\n${prelude}\nvoid main(){ vec2 uv=gl_FragCoord.xy/${R}.; vec3 p=vec3(mix(-${E.toFixed(4)},${E.toFixed(4)},uv.x),mix(-${E.toFixed(4)},${E.toFixed(4)},uv.y),${z.toFixed(4)}); o=vec4(${call},0.,0.,1.); }`;
  const mk = (t: number, s: string) => { const sh = gl.createShader(t)!; gl.shaderSource(sh, s); gl.compileShader(sh); return sh; };
  const pr = gl.createProgram()!, f = mk(gl.FRAGMENT_SHADER, fs);
  if (!gl.getShaderParameter(f, gl.COMPILE_STATUS)) return gl.getShaderInfoLog(f) ?? 'compile error';
  gl.attachShader(pr, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, f); gl.linkProgram(pr); gl.useProgram(pr);
  // sampled grids (mesh → field): one 3D float texture each, read with texelFetch
  gridsNow.forEach((id, k) => {
    const g = getGrid(id)!, S = g.n + 1, t = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE1 + k); gl.bindTexture(gl.TEXTURE_3D, t);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.R32F, S, S, S, 0, gl.RED, gl.FLOAT, g.data);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.uniform1i(gl.getUniformLocation(pr, `sxg${k}`), 1 + k);
  });
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  const out = new Float32Array(R * R * 4); gl.readPixels(0, 0, R, R, gl.RGBA, gl.FLOAT, out);
  return out.filter((_, i) => i % 4 === 0);
}
function compare(name: string, prelude: string, call: string, cpu: (x: number, y: number, z: number) => number, E: number) {
  const diffs: number[] = []; let err = '';
  for (const z of [-0.37 * E, 0.11 * E, 0.63 * E]) {
    const g = gpuSample(prelude, call, E, z);
    if (typeof g === 'string') { err = g.slice(0, 300); break; }
    for (let j = 0; j < R; j++) for (let i = 0; i < R; i++) { const x = -E + 2 * E * (i + 0.5) / R, y = -E + 2 * E * (j + 0.5) / R; diffs.push(Math.abs(cpu(x, y, z) - g[j * R + i])); }
  }
  if (err) return { name, err };
  diffs.sort((a, b) => a - b);
  return { name, n: diffs.length, median: diffs[diffs.length >> 1], p99: diffs[Math.floor(diffs.length * 0.99)], max: diffs[diffs.length - 1], over: diffs.filter(d => d > 1e-3).length / diffs.length };
}
(window as any).runParity = async () => {
  const res: unknown[] = [];
  // 1 every field operator inside the templates, plus the noise field
  // a scalar expression (time 0.7 when it is animated)
  const scalar = (name: string, e: E, E_: number) => { gridsNow = glslGridIds(e); const tm = usesTime(e); const fn = toJS(e); res.push(compare(name, toGLSL(e, 'F'), tm ? 'F(p,0.7)' : 'F(p)', (x, y, z) => fn(x, y, z, 0.7), E_)); };
  for (const [k, t] of Object.entries(en.TEMPLATES)) {
    const d = t.make(); const s = d.nodes.find(n => n.op === 'malla.superficie'); if (!s) continue;
    const src = s.inputs!.campo as en.Link;
    const f = (await new en.Cooker().cook({ ...d, output: src.node })).value as en.FieldValue;
    scalar(`plantilla ${k}`, f.at(P), f.extent);
  }
  const fieldOf = async (op: string, params: Record<string, unknown>) => (await new en.Cooker().cook(en.graph('r', [{ id: 'r', op, params }], 'r'))).value as en.FieldValue;
  for (const [op, params] of [['campo.ruido', { frecuencia: 3, octavas: 4 }], ['campo.perlin', { frecuencia: 2.5, octavas: 3, evolucion: 1 }], ['campo.simplex', { frecuencia: 2.5, octavas: 3 }], ['campo.simplex', { frecuencia: 2, octavas: 3, estilo: 'Crestas' }],
    ['campo.worley', { frecuencia: 2.5, modo: 'Distancia (F1)' }], ['campo.worley', { frecuencia: 2.5, modo: 'Bordes (F2 − F1)' }], ['campo.worley', { frecuencia: 2.5, modo: 'Celdas planas' }]] as const) {
    const f = await fieldOf(op, params); scalar(`${op} ${Object.values(params).join(' ')}`, f.at(P), 2);
  }
  // vector fields: compared through a fixed projection, so every component counts
  const proj = vec3(0.37, 0.61, 0.71);
  const vecGraphs: [string, en.GNode[]][] = [
    ['curl noise', [{ id: 'v', op: 'vec.curl', params: { frecuencia: 0.9, octavas: 2, evolucion: 0.5 } }]],
    ['vórtice + atractor', [{ id: 'a', op: 'vec.vortice', params: { aspiracion: 0.4, subida: 0.2 } }, { id: 'b', op: 'vec.atractor', params: { fuerza: -0.5 } }, { id: 'v', op: 'vec.sumar', inputs: { flujos: [en.ln('a'), en.ln('b')] } }]],
    ['gradiente de Worley', [{ id: 'w', op: 'campo.worley', params: { frecuencia: 2 } }, { id: 'v', op: 'vec.gradiente', inputs: { campo: en.ln('w') } }]],
    ['flujo que rodea una esfera', [{ id: 's', op: 'sdf.esfera', params: { radio: 0.8 } }, { id: 'c', op: 'vec.curl' }, { id: 'v', op: 'vec.rodear', inputs: { flujo: en.ln('c'), solido: en.ln('s') } }]],
  ];
  for (const [name, nodes] of vecGraphs) {
    const v = (await new en.Cooker().cook(en.graph('v', nodes, 'v'))).value as en.VFieldValue;
    scalar(`vectorial: ${name}`, dot(v.at(P), proj), 1.6);
  }
  const rot = (await new en.Cooker().cook(en.graph('v', [{ id: 'c', op: 'vec.vortice', params: { fuerza: 1 } }, { id: 'r', op: 'vec.rotacional', inputs: { flujo: en.ln('c') } }, { id: 'd', op: 'vec.divergencia', inputs: { flujo: en.ln('r') } }], 'd'))).value as en.FieldValue;
  scalar('divergencia del rotacional de un vórtice', rot.at(P), 1.5);
  // mesh → field: the sampled grid read the same way on both sides
  const mf = (await new en.Cooker().cook(en.graph('m', [{ id: 't', op: 'geo.toro', params: { mayor: 1, menor: 0.3 } }, { id: 'f', op: 'campo.desdeMalla', params: { resolucion: 40 }, inputs: { malla: en.ln('t') } }, { id: 's', op: 'sdf.esfera', params: { radio: 0.6 } }, { id: 'u', op: 'comb.union', params: { suavidad: 0.3 }, inputs: { campos: [en.ln('f'), en.ln('s')] } }], 'u'))).value as en.FieldValue;
  scalar('campo desde malla (toro) fundido con una esfera', mf.at(P), 1.8);
  gridsNow = [];
  // 2 journey geometries vs the original shader code
  const shader = compile(PRESETS.espejo(), 'export').source;
  VIAJE_GEOS.forEach((label, k) => {
    const g = VIAJE_GEO_INDEX[k], o = { size: 0.27, radius: 0.16, planes: 0.8, sfM: 5, sfN: 1.4, repeat: true };
    const e = viajeGeo(P, g, o);
    const fn = toJS(e);
    if (VIAJE_GEO_REHASHED.includes(g)) {
      // structure ported, randomness on the engine's exact hash: CPU against GPU of the same expression
      res.push(compare(`viaje ${label} (motor, CPU contra GPU)`, toGLSL(e, 'F'), 'F(p)', fn, 2.3));
      const ea = viajeGeo(P, g, { ...o, disorder: 0.5, time: TIME }); const fa = toJS(ea);
      res.push(compare(`viaje ${label} animado y con desorden`, toGLSL(ea, 'F'), 'F(p,0.7)', (x, y, z) => fa(x, y, z, 0.7), 2.3));
    } else res.push(compare(`viaje ${label} (contra sx_geo)`, `${shader}\nfloat G(vec3 p){ float tg=0.; return sx_geo(p,${g}.,0.,${o.size},${o.radius},${o.planes},${o.sfM}.,${o.sfN},0.,0.,tg); }`, 'G(p)', fn, 2.3));
  });
  { const e = viajeGeo(P, 12, { size: 0.27, radius: 0.16, planes: 0.8, sfM: 5, sfN: 1.4, repeat: true, disorder: 0.6 }); scalar('viaje Campo de cubos con desorden (motor)', e, 2.3); }
  // the new shape operators, one by one, and random procedural-form programs (what the wand compiles)
  for (const op of ['sdf.capsula', 'sdf.cono', 'sdf.prismaHex', 'sdf.eslabon', 'sdf.cruz', 'sdf.superelipsoide']) scalar(`forma ${op}`, buildField({ op }).at(P), 1.6);
  for (const op of ['dom.doblar', 'dom.polar', 'dom.girar', 'dom.ondular', 'dom.flotar', 'def.capas']) scalar(`forma ${op}`, buildField({ op, k: [{ op: 'sdf.toro', p: { mayor: 0.7, menor: 0.2 } }] }).at(P), 1.6);
  scalar('forma comb.pulso', buildField({ op: 'comb.pulso', k: [{ op: 'sdf.cruz' }, { op: 'sdf.esfera', p: { radio: 0.8 } }] }).at(P), 1.6);
  // scene operators (Escena programable): tunnels, paths, folded space, fractals and 2D bands with their side channels
  const tube = { op: 'sdf.tubo', p: { radio: 1 } };
  const sceneCases: [string, any, number][] = [
    ['tubo redondo', tube, 2], ['tubo hexagonal con giro', { op: 'sdf.tubo', p: { radio: 1, lados: 6, giroLados: 0.4 } }, 2],
    ['tubo por camino de puntos', { op: 'dom.camino', k: [tube, { op: 'camino.puntos', p: { semilla: 3 } }] }, 4],
    ['tubo por camino senoidal', { op: 'dom.camino', k: [tube, { op: 'camino.seno', p: { deriva: 0.5, a2: 0.4 } }] }, 4],
    ['rotar sobre un eje (sesgo)', { op: 'dom.rotarEje', p: { ex: 2, ey: 40, ez: -7, angulo: -2.6, oscila: 0.1, sesgo: 0.3 }, k: [{ op: 'sdf.caja' }] }, 1.5],
    ['turbulencia', { op: 'dom.turbulencia', k: [{ op: 'sdf.toro' }] }, 1.5],
    ['espiral log de inversión', { op: 'dom.espiralLog', p: { porRadio: true }, k: [{ op: 'sdf.inversion', p: { iteraciones: 5 } }] }, 1.5],
    ['inversión', { op: 'sdf.inversion', p: { iteraciones: 6 } }, 1.5],
    ['kifs (6 iteraciones)', { op: 'sdf.kifs', p: { iteraciones: 6 } }, 4],
    ['banda en parábola', { op: 'sdf2.parabola' }, 0.8], ['banda en onda', { op: 'sdf2.onda' }, 0.8], ['banda en anillo (arco)', { op: 'sdf2.anillo', p: { arco: 0.6 } }, 0.8],
  ];
  sceneCases.push(
    ['poliedro (tipo 3)', { op: 'sdf.poliedro', p: { tipo: 3 } }, 2.5], ['poliedro (tipo 5, sin aristas)', { op: 'sdf.poliedro', p: { tipo: 5, u: 0, v: 1, w: 1, aristas: 'no' } }, 2.5],
    ['cúpula geodésica', { op: 'sdf.geodesica', p: { subdivAmp: 0 } }, 2.4],
    ['mutación senoidal', { op: 'dom.cosenoidal', k: [{ op: 'sdf.esfera', p: { radio: 1.025 } }] }, 6],
    ['truchet 3D', { op: 'sdf.truchet3d' }, 3], ['anillos periódicos', { op: 'sdf.anillos' }, 6],
    ['retícula de luz', { op: 'dom.plieguePlano', k: [{ op: 'dom.cruzAsin', k: [{ op: 'sdf.barras', p: { radio: 0.05 } }] }] }, 4],
    ['pliegues ordenados (líneas)', { op: 'sdf.pliegueOrden' }, 20], ['pliegues ordenados (puntos)', { op: 'sdf.pliegueOrden', p: { medida: 'puntos', iteraciones: 6, oy: 12 } }, 6],
  );
  for (const [label, prog, ext] of sceneCases) {
    const root = buildField(prog).at(P);
    scalar(`escena ${label}`, root, ext);
    for (const ch of ['trap', 'u', 'v', 'plane', 'edge', 'corner', 'face'] as const) { const a = auxOf(root, ch); if (a) scalar(`escena ${label} · canal ${ch}`, a, ext); }
  }
  { const pv = (buildField({ op: 'camino.puntos', p: { semilla: 9 } }) as any).at(P); scalar('escena camino por puntos (x)', swz(pv, 'x'), 6); }
  let sd = 7; const rand = () => { sd = (sd * 1664525 + 1013904223) >>> 0; return sd / 4294967296; };
  for (let i = 0; i < 6; i++) { const g = randomProgram(rand); const f = buildField(g.program); scalar(`forma programa ${i} (${g.info.cost} car.)`, f.at(P), Math.max(1, g.info.radius)); }
  return res;
};
