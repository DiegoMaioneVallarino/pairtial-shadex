/**
 * Small WebGL2 mesh viewer for the geometry lab: orbit (drag), zoom (wheel / pinch), slow auto-turn until
 * touched. Studio lighting (key, fill, rim, sky/ground ambient) over the vertex colour and the PBR values
 * the mesh carries, so what you see is close to what a glTF viewer will show.
 */
import type { Mesh } from '../engine/types';

const VS = `#version 300 es
in vec3 aP; in vec3 aN; in vec3 aC;
uniform mat4 uMVP; uniform mat4 uM; uniform float uPt;
out vec3 vN; out vec3 vC; out vec3 vW;
void main(){ vN=mat3(uM)*aN; vC=aC; vW=(uM*vec4(aP,1.)).xyz; gl_Position=uMVP*vec4(aP,1.); gl_PointSize=uPt; }`;
const FS = `#version 300 es
precision highp float;
in vec3 vN; in vec3 vC; in vec3 vW;
uniform vec3 uEye; uniform vec3 uBase; uniform float uMetal; uniform float uRough; uniform float uWire; uniform float uFlat;
out vec4 o;
void main(){
  if(uFlat>.5){ o=vec4(uBase,1.); return; }   // wire overlay / points
  vec3 n=normalize(vN); if(!gl_FrontFacing) n=-n;
  vec3 v=normalize(uEye-vW);
  vec3 alb=vC*uBase;
  vec3 col=alb*mix(vec3(.10,.09,.12),vec3(.30,.33,.40),.5+.5*n.y);           // sky / ground ambient
  vec3 L[3]=vec3[3](normalize(vec3(.6,.8,.5)),normalize(vec3(-.7,.3,.4)),normalize(vec3(-.2,.4,-.9)));
  vec3 Lc[3]=vec3[3](vec3(1.,.96,.9)*1.15,vec3(.55,.65,.85)*.45,vec3(.9,.95,1.)*.8);
  float sh=mix(8.,128.,(1.-uRough)*(1.-uRough));
  for(int i=0;i<3;i++){
    float d=max(dot(n,L[i]),0.);
    vec3 hv=normalize(L[i]+v);
    float s=pow(max(dot(n,hv),0.),sh)*(1.-uRough*.7);
    vec3 spec=mix(vec3(.04),alb,uMetal)*s*4.;
    col+=Lc[i]*(alb*d*(1.-uMetal*.85)+spec*d);
  }
  col+=pow(1.-max(dot(n,v),0.),3.)*.25*mix(vec3(1.),alb,.5);                // rim
  col=col/(1.+col*.35);                                                       // soft tonemap
  o=vec4(pow(col,vec3(1./2.2)),1.);
}`;

type Mat = Float32Array;
const persp = (fov: number, a: number, n: number, f: number): Mat => { const t = 1 / Math.tan(fov / 2); return new Float32Array([t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, (2 * f * n) / (n - f), 0]); };
function lookAt(e: number[], c: number[]): Mat {
  let zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2]; const zl = Math.hypot(zx, zy, zz); zx /= zl; zy /= zl; zz /= zl;
  let xx = zz, xy = 0, xz = -zx; const xl = Math.hypot(xx, xy, xz) || 1; xx /= xl; xy /= xl; xz /= xl;   // up = +y
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  return new Float32Array([xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0, -(xx * e[0] + xy * e[1] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1]);
}
const mul = (a: Mat, b: Mat): Mat => { const o = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = s; } return o; };
const I4 = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

export class MeshViewer {
  readonly canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext | null;
  private prog: WebGLProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private bufs: WebGLBuffer[] = [];
  private count = 0;
  private lineCount = 0;
  private pointCount = 0;
  private lineBuf: WebGLBuffer | null = null;
  private triBuf: WebGLBuffer | null = null;
  /** draw the polygon edges over the surface */
  wire = false;
  private radius = 2;
  private yaw = 0.7; private pitch = 0.35; private dist = 3.2;
  private auto = true;
  private raf = 0;
  private mat = { base: [1, 1, 1], metal: 0, rough: 0.45 };
  private ro: ResizeObserver | null = null;
  error = '';
  /** while true the auto-turn stops drawing (the CPU is busy cooking) */
  busy = false;
  /** next mesh resets the camera distance to fit it */
  reframe = true;

  constructor(host: HTMLElement) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'sx-geo__canvas';
    host.append(this.canvas);
    this.gl = this.canvas.getContext('webgl2', { antialias: true, preserveDrawingBuffer: true });
    if (!this.gl) { this.error = 'WebGL2 no disponible'; return; }
    const gl = this.gl;
    const sh = (t: number, s: string) => { const x = gl.createShader(t)!; gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) this.error = gl.getShaderInfoLog(x) ?? 'shader'; return x; };
    const p = gl.createProgram()!; gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS));
    gl.bindAttribLocation(p, 0, 'aP'); gl.bindAttribLocation(p, 1, 'aN'); gl.bindAttribLocation(p, 2, 'aC');
    gl.linkProgram(p); this.prog = p;
    this.bindInput();
    this.ro = new ResizeObserver(() => this.draw()); this.ro.observe(this.canvas);
    const loop = () => { if (this.auto && this.count && !this.busy) { this.yaw += 0.004; this.draw(); } this.raf = requestAnimationFrame(loop); };
    this.raf = requestAnimationFrame(loop);
  }
  private bindInput() {
    const c = this.canvas; let drag: { x: number; y: number } | null = null; const pts = new Map<number, { x: number; y: number }>(); let pinch = 0;
    c.addEventListener('pointerdown', e => { this.auto = false; c.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); drag = { x: e.clientX, y: e.clientY }; });
    c.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) { const [a, b] = [...pts.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) this.zoom(pinch / d); pinch = d; return; }
      if (!drag) return;
      this.yaw += (e.clientX - drag.x) * 0.008; this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch + (e.clientY - drag.y) * 0.008));
      drag = { x: e.clientX, y: e.clientY }; this.draw();
    });
    const up = (e: PointerEvent) => { pts.delete(e.pointerId); pinch = 0; drag = pts.size ? { ...[...pts.values()][0] } : null; };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', e => { e.preventDefault(); this.auto = false; this.zoom(Math.exp(e.deltaY * 0.0012)); }, { passive: false });
    c.addEventListener('dblclick', () => { this.auto = true; });
  }
  private zoom(f: number) { this.dist = Math.max(this.radius * 0.6, Math.min(this.radius * 8, this.dist * f)); this.draw(); }

  setMesh(m: Mesh) {
    const gl = this.gl; if (!gl || !this.prog) return;
    for (const b of this.bufs) gl.deleteBuffer(b);
    if (this.vao) gl.deleteVertexArray(this.vao);
    const P = m.points.P.data, cnt = P.length / 3;
    const C = m.points.Cd?.data ?? new Float32Array(cnt * 3).fill(0.8);
    this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao);
    this.bufs = [P, m.points.N.data, C].map((d, i) => { const b = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 0, 0); return b; });
    const ib = gl.createBuffer()!; gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.indices, gl.STATIC_DRAW); this.bufs.push(ib); this.triBuf = ib;
    gl.bindVertexArray(null);
    this.count = m.indices.length;
    this.pointCount = this.count ? 0 : cnt;
    // polygon edges (quads stay quads), each once
    if (this.lineBuf) gl.deleteBuffer(this.lineBuf);
    const counts = m.polys ? m.polys.counts : new Uint32Array(m.indices.length / 3).fill(3), verts = m.polys ? m.polys.verts : m.indices;
    const seen = new Set<number>(), lines: number[] = []; let o = 0;
    for (let f = 0; f < counts.length && lines.length < 6e6; f++) { const c = counts[f]; for (let k = 0; k < c; k++) { const a = verts[o + k], b = verts[o + (k + 1) % c], key = a < b ? a * 4294967296 + b : b * 4294967296 + a; if (!seen.has(key)) { seen.add(key); lines.push(a, b); } } o += c; }
    gl.bindVertexArray(this.vao);
    this.lineBuf = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.lineBuf); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(lines), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bindVertexArray(null);
    this.lineCount = lines.length;
    let r = 0; for (let i = 0; i < P.length; i += 3) r = Math.max(r, Math.hypot(P[i], P[i + 1], P[i + 2]));
    this.radius = r || 1;
    if (this.reframe || this.dist < this.radius * 0.6 || this.dist > this.radius * 8) { this.dist = this.radius * 2.7; this.reframe = false; }
    const base = m.detail.baseColor as number[] | undefined;
    this.mat = { base: base ? base.slice(0, 3) : [1, 1, 1], metal: (m.detail.metallic as number) ?? 0, rough: (m.detail.roughness as number) ?? 0.45 };
    this.draw();
  }
  draw() {
    const gl = this.gl, c = this.canvas; if (!gl || !this.prog) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2), w = Math.max(1, Math.round(c.clientWidth * dpr)), hh = Math.max(1, Math.round(c.clientHeight * dpr));
    if (c.width !== w || c.height !== hh) { c.width = w; c.height = hh; }
    gl.viewport(0, 0, w, hh);
    gl.clearColor(0.035, 0.038, 0.055, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if ((!this.count && !this.pointCount) || !this.vao) return;
    gl.enable(gl.DEPTH_TEST);
    const e = [Math.cos(this.pitch) * Math.sin(this.yaw) * this.dist, Math.sin(this.pitch) * this.dist, Math.cos(this.pitch) * Math.cos(this.yaw) * this.dist];
    const aspect = w / hh, fovY = aspect < 1 ? 2 * Math.atan(Math.tan(0.375) / aspect) : 0.75;   // keep the object inside a tall viewer too
    const mvp = mul(persp(fovY, aspect, this.radius * 0.05, this.radius * 20), lookAt(e, [0, 0, 0]));
    gl.useProgram(this.prog);
    const u = (n: string) => gl.getUniformLocation(this.prog!, n);
    gl.uniformMatrix4fv(u('uMVP'), false, mvp); gl.uniformMatrix4fv(u('uM'), false, I4);
    gl.uniform3fv(u('uEye'), e); gl.uniform3fv(u('uBase'), this.mat.base); gl.uniform1f(u('uMetal'), this.mat.metal); gl.uniform1f(u('uRough'), this.mat.rough);
    gl.bindVertexArray(this.vao);
    gl.uniform1f(u('uFlat'), 0); gl.uniform1f(u('uPt'), 1);
    if (this.pointCount) {
      // a point cloud (scattered points): dots
      gl.uniform1f(u('uFlat'), 1); gl.uniform3f(u('uBase'), 0.95, 0.75, 0.4); gl.uniform1f(u('uPt'), Math.max(2, Math.min(w, hh) / 260));
      gl.drawArrays(gl.POINTS, 0, this.pointCount);
    } else {
      if (this.wire) { gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1, 1); }
      gl.drawElements(gl.TRIANGLES, this.count, gl.UNSIGNED_INT, 0);
      gl.disable(gl.POLYGON_OFFSET_FILL);
      if (this.wire && this.lineBuf) {
        gl.uniform1f(u('uFlat'), 1); gl.uniform3f(u('uBase'), 0.08, 0.09, 0.12);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.lineBuf);
        gl.drawElements(gl.LINES, this.lineCount, gl.UNSIGNED_INT, 0);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.triBuf);   // the index buffer is VAO state: put the triangles back
      }
    }
    gl.bindVertexArray(null);
  }
  dispose() {
    cancelAnimationFrame(this.raf); this.ro?.disconnect();
    const gl = this.gl; if (gl) { for (const b of this.bufs) gl.deleteBuffer(b); gl.getExtension('WEBGL_lose_context')?.loseContext(); }
    this.canvas.remove();
  }
}
