// Escena programable: random module combinations and the templates compile and draw finite pixels
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const N = +(process.argv[2] ?? 60);
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const pg = await b.newPage(); await pg.goto('file:///home/claude/shadex/out/escena.html');
const res = await pg.evaluate((N) => {
  const c = document.getElementById('c'); c.width = 96; c.height = 60;
  const gl = c.getContext('webgl2', { preserveDrawingBuffer: true });
  const VS = '#version 300 es\nin vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
  const bf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.viewport(0, 0, 96, 60);
  const out = [];
  for (const { label, src } of window.escenaCombos(N)) {
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
    const vs = sh(gl.VERTEX_SHADER, VS), fs = sh(gl.FRAGMENT_SHADER, src);
    if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) { out.push({ label, err: gl.getShaderInfoLog(fs).slice(0, 400) }); continue; }
    const p = gl.createProgram(); gl.attachShader(p, vs); gl.attachShader(p, fs); gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { out.push({ label, err: 'link: ' + gl.getProgramInfoLog(p) }); continue; }
    gl.useProgram(p); gl.uniform3f(gl.getUniformLocation(p, 'iResolution'), 96, 60, 1); gl.uniform1f(gl.getUniformLocation(p, 'iTime'), 2.3);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const px = new Uint8Array(96 * 60 * 4); gl.readPixels(0, 0, 96, 60, gl.RGBA, gl.UNSIGNED_BYTE, px);
    let lum = 0; for (let i = 0; i < px.length; i += 4) lum += px[i] + px[i + 1] + px[i + 2];
    out.push({ label, lum: lum / (96 * 60 * 3), kb: Math.round(src.length / 1024) });
    gl.deleteProgram(p); gl.deleteShader(vs); gl.deleteShader(fs);
  }
  return out;
}, N);
const bad = res.filter(r => r.err);
for (const r of bad) console.log('ERROR', r.label, '\n ', r.err);
const tpl = res.filter(r => r.label.startsWith('plantilla'));
for (const r of tpl) console.log(r.label, 'luminancia media', r.lum?.toFixed(1), `${r.kb} KB`);
const black = res.filter(r => !r.err && r.lum < 0.5 && !r.label.startsWith('plantilla')).length;
console.log(`${res.length} combinaciones · ${bad.length} errores · ${black} negras (posible según la cámara)`);
console.log(bad.length || tpl.some(r => !(r.lum > 2)) ? 'escena FALLA' : 'escena ok');
await b.close();
