import { compile } from '../src/shadex/core/compiler';
import { wrapFragment } from '../src/shadex/core/runtime';
import { PRESETS } from '../src/shadex/core/presets';
import '../src/shadex/core/generate';
import { applyQuality, sceneCost, type Tier } from '../src/shadex/core/quality';
const VERT = `#version 300 es
in vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;
(window as any).perf = (key: string, tier: Tier, w: number, h: number, only = -1, noLights = false) => {
  const c = document.getElementById('c') as HTMLCanvasElement; c.width = w; c.height = h;
  const gl = c.getContext('webgl2', { preserveDrawingBuffer: true })!;
  const raw = PRESETS[key](); if (noLights) raw.lights = []; if (only >= 0) raw.layers.forEach((l, i) => { l.visible = i === only; });
  const sc = applyQuality(raw, tier);
  const src = wrapFragment(compile(sc, 'export').source);
  const t0 = performance.now();
  const sh = (t: number, s: string) => { const o = gl.createShader(t)!; gl.shaderSource(o, s); gl.compileShader(o); return o; };
  const vs = sh(gl.VERTEX_SHADER, VERT), fs = sh(gl.FRAGMENT_SHADER, src);
  const p = gl.createProgram()!; gl.bindAttribLocation(p, 0, 'a'); gl.attachShader(p, vs); gl.attachShader(p, fs); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return { key, tier, error: (gl.getShaderInfoLog(fs) || '').slice(0, 300) };
  const compileMs = performance.now() - t0;
  const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,3,-1,-1,3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.viewport(0, 0, w, h); gl.useProgram(p);
  gl.uniform3f(gl.getUniformLocation(p, 'iResolution'), w, h, 1);
  const px = new Uint8Array(4); const ms: number[] = [];
  for (let i = 0; i < 4; i++) {
    gl.uniform1f(gl.getUniformLocation(p, 'iTime'), 1.5 + i * 0.37);
    const t1 = performance.now(); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); ms.push(performance.now() - t1);
  }
  ms.shift(); // first draw may include lazy work
  return { key, tier, compileMs: Math.round(compileMs), frameMs: +(ms.reduce((a, b) => a + b, 0) / ms.length).toFixed(1), cost: sceneCost(sc), srcKB: +(src.length / 1024).toFixed(1) };
};
(window as any).presetKeys = () => Object.keys(PRESETS).filter(k => k !== 'blank');
(window as any).perfMod = (key: string, only: number, mod: string) => {
  const raw = PRESETS[key](); raw.layers.forEach((l, i) => { l.visible = i === only; });
  const l = raw.layers[only]; (new Function('l', 's', mod))(l, raw);
  (PRESETS as any).__tmp = () => raw;
  return (window as any).perf('__tmp', 'alta', 256, 160);
};
(window as any).__anillos = () => PRESETS.anillos();
(window as any).dumpBg = (key: string) => JSON.stringify(PRESETS[key]().background);
(window as any).__c3 = () => PRESETS.crisol3();
