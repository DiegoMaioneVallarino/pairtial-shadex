import { wrapFragment } from '../src/shadex/core/runtime';
(window as any).renderRaw = (src: string, w: number, h: number, t: number) => {
  const c = document.getElementById('c') as HTMLCanvasElement; c.width = w; c.height = h;
  const gl = c.getContext('webgl2', { preserveDrawingBuffer: true })!;
  const sh = (ty: number, s: string) => { const o = gl.createShader(ty)!; gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o) || ''); return o; };
  const p = gl.createProgram()!; gl.attachShader(p, sh(gl.VERTEX_SHADER, '#version 300 es\nin vec2 a;void main(){gl_Position=vec4(a,0.,1.);}')); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, wrapFragment(src)));
  gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); gl.useProgram(p);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,3,-1,-1,3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.viewport(0, 0, w, h); gl.uniform1f(gl.getUniformLocation(p, 'iTime'), t); gl.uniform3f(gl.getUniformLocation(p, 'iResolution'), w, h, 1);
  gl.drawArrays(gl.TRIANGLES, 0, 3); return c.toDataURL();
};
