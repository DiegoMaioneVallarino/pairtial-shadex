// node test/raw.mjs <glsl file> <time> <out.png>  — renders a raw Shadertoy mainImage at 640x400
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import fs from 'fs';
const [file, t, out] = process.argv.slice(2);
const src = fs.readFileSync(file, 'utf8');
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const pg = await b.newPage({ viewport: { width: 700, height: 450 } });
await pg.setContent('<canvas id=c width=640 height=400></canvas>');
const err = await pg.evaluate(([src, t]) => {
  const c = document.getElementById('c'), gl = c.getContext('webgl2', { preserveDrawingBuffer: true });
  const vs = `#version 300 es\nin vec2 a;void main(){gl_Position=vec4(a,0,1);}`;
  const fs = `#version 300 es\nprecision highp float;uniform vec3 iResolution;uniform float iTime;out vec4 oc;\n${src}\nvoid main(){vec4 c;mainImage(c,gl_FragCoord.xy);oc=vec4(c.rgb,1.);}`;
  const sh = (ty, s) => { const o = gl.createShader(ty); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw gl.getShaderInfoLog(o); return o; };
  try { const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr); gl.useProgram(pr);
    const bf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,3,-1,-1,3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.uniform3f(gl.getUniformLocation(pr, 'iResolution'), 640, 400, 1); gl.uniform1f(gl.getUniformLocation(pr, 'iTime'), +t);
    gl.drawArrays(gl.TRIANGLES, 0, 3); return null; } catch (e) { return String(e); } }, [src, t]);
if (err) console.log(err);
await pg.locator('#c').screenshot({ path: out });
await b.close();
