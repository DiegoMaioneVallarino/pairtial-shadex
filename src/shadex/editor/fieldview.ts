/**
 * Field slice viewer (GPU): a plane through the field, drawn live by the same GLSL the engine emits.
 *  - distance fields: inside / outside bands, contour lines, the surface as a white line
 *  - scalar fields: colour map with isolines
 *  - vector fields: direction as hue, magnitude as brightness, arrows on a grid
 *  - sampled grids: the same, read from a 3D texture
 * Animated fields (they read `time`) play in real time.
 */
import { toGLSL, toJS, toJSVec, usesTime, P, resetExprTable, glslGridIds } from '../engine/expr';
import { getGrid } from '../engine/gridstore';
import type { FieldValue, GridValue, VFieldValue } from '../engine/types';

export type SliceAxis = 'xy' | 'xz' | 'yz';
type Source = { kind: 'sdf' | 'field' | 'vfield'; glsl: string; animated: boolean; extent: number; range: [number, number] } | { kind: 'grid'; grid: GridValue; range: [number, number] };

const VS = `#version 300 es
void main(){ vec2 v=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); gl_Position=vec4(v,0.,1.); }`;
const HEAD = `#version 300 es
precision highp float; precision highp sampler3D;
uniform vec2 uRes; uniform vec2 uOff; uniform float uTime; uniform float uExt; uniform float uPos; uniform int uAxis; uniform vec2 uRange; uniform sampler3D uGrid; uniform int uComps;
out vec4 o;
vec3 slicePoint(vec2 uv){ vec2 q=(uv*2.-1.)*uExt; if(uAxis==0) return vec3(q.x,q.y,uPos); if(uAxis==1) return vec3(q.x,uPos,q.y); return vec3(uPos,q.x,q.y); }
vec2 inPlane(vec3 v){ if(uAxis==0) return v.xy; if(uAxis==1) return v.xz; return v.yz; }
vec3 cmap(float t){ t=clamp(t,0.,1.); // perceptual ramp (dark violet → magenta → orange → pale yellow)
  vec3 a=vec3(.05,.03,.12), b=vec3(.55,.12,.55), c=vec3(.98,.47,.25), d=vec3(.99,.95,.75);
  return t<.33?mix(a,b,t/.33):t<.66?mix(b,c,(t-.33)/.33):mix(c,d,(t-.66)/.34); }
vec3 hue(float a){ return .5+.5*cos(a+vec3(0.,2.094,4.189)); }
float segD(vec2 p,vec2 a,vec2 b){ vec2 pa=p-a,ba=b-a; float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.); return length(pa-ba*h); }
`;
const MAIN_SCALAR = (sdf: boolean, call: string) => `
void main(){
  vec2 uv=(gl_FragCoord.xy-uOff)/uRes; float px=2.*uExt/uRes.y;
  vec3 p=slicePoint(uv); float d=${call};
  vec3 col;
  ${sdf ? `
  col = d>0. ? vec3(.93,.58,.32) : vec3(.36,.62,.95);
  col *= 1.-exp(-6.*abs(d)/uExt*2.);
  col *= .78+.22*cos(abs(d)/uExt*90.);                                   // distance bands
  col = mix(col, vec3(1.), 1.-smoothstep(0.,1.5*px,abs(d)));             // the surface
  ` : `
  float t=(d-uRange.x)/max(uRange.y-uRange.x,1e-6);
  col=cmap(t);
  float iso=abs(fract(t*10.+.5)-.5)/max(fwidth(t*10.),1e-5);
  col=mix(col*.55,col,smoothstep(0.,1.2,iso));                           // isolines
  `}
  o=vec4(pow(col,vec3(.95)),1.);
}`;
const MAIN_VECTOR = (call: string) => `
void main(){
  vec2 uv=(gl_FragCoord.xy-uOff)/uRes; float px=2.*uExt/uRes.y;
  vec3 p=slicePoint(uv); vec3 v=${call};
  float m=length(v), mt=clamp(m/max(uRange.y,1e-6),0.,1.);
  vec2 w=inPlane(v);
  vec3 col=mix(vec3(.04),hue(atan(w.y,w.x)),.55)*(.18+.82*sqrt(mt));
  // arrows on a grid, sampled at each tile centre
  float tile=uExt*2./22.;
  vec2 q=(uv*2.-1.)*uExt; vec2 c=(floor(q/tile)+.5)*tile;
  vec3 pc; if(uAxis==0) pc=vec3(c,uPos); else if(uAxis==1) pc=vec3(c.x,uPos,c.y); else pc=vec3(uPos,c);
  vec3 vc=${call.replace(/\bp\b/g, 'pc')}; vec2 wc=inPlane(vc); float lc=length(wc);
  if(lc>1e-6){
    vec2 dir=wc/lc; float L=tile*.42*clamp(lc/max(uRange.y,1e-6),.25,1.);
    vec2 a=c-dir*L, b=c+dir*L, nrm=vec2(-dir.y,dir.x);
    float dd=min(segD(q,a,b),min(segD(q,b,b-dir*L*.45+nrm*L*.3),segD(q,b,b-dir*L*.45-nrm*L*.3)));
    col=mix(col,vec3(1.),(1.-smoothstep(.6*px,1.6*px,dd))*.9);
  }
  o=vec4(col,1.);
}`;

export class FieldView {
  readonly canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext | null;
  private prog: WebGLProgram | null = null;
  private tex: WebGLTexture | null = null;
  private src: Source | null = null;
  private raf = 0;
  private t0 = performance.now();
  axis: SliceAxis = 'xz';
  pos = 0;
  playing = true;
  error = '';
  /** called after each frame (for the HUD) */
  onInfo: ((s: string) => void) | null = null;

  constructor(host: HTMLElement) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'sx-geo__canvas sx-geo__canvas--field';
    host.append(this.canvas);
    this.gl = this.canvas.getContext('webgl2', { preserveDrawingBuffer: true });
    if (!this.gl) this.error = 'WebGL2 no disponible';
    const loop = () => { if (this.src && (this.animated || this.dirty)) this.draw(); this.raf = requestAnimationFrame(loop); };
    this.raf = requestAnimationFrame(loop);
  }
  private dirty = true;
  /** sampled grids the current field reads (mesh → field): bound as 3D textures sxg0, sxg1… */
  private gridIds: string[] = [];
  private gridTex: WebGLTexture[] = [];
  get animated() { return !!this.src && this.src.kind !== 'grid' && this.src.animated && this.playing; }
  get isAnimatedField() { return !!this.src && this.src.kind !== 'grid' && this.src.animated; }
  get range(): [number, number] { return this.src?.range ?? [0, 1]; }
  get extent() { return this.src ? (this.src.kind === 'grid' ? this.src.grid.extent : this.src.extent) : 1; }

  /** show a scalar field, a distance field or a vector field */
  setField(v: FieldValue | VFieldValue) {
    const e = v.at(P);
    const animated = usesTime(e);
    const vec = v.kind === 'vfield';
    // value range on a coarse sample of the current slice (CPU), for the colour map and the arrows
    let lo = Infinity, hi = -Infinity;
    if (vec) { const fn = toJSVec(e), out = new Float64Array(3); this.sampleSlice(v.extent, (x, y, z) => { fn(x, y, z, 0, out); const m = Math.hypot(out[0], out[1], out[2]); lo = Math.min(lo, m); hi = Math.max(hi, m); }); }
    else { const fn = toJS(e); this.sampleSlice(v.extent, (x, y, z) => { const d = fn(x, y, z, 0); if (isFinite(d)) { lo = Math.min(lo, d); hi = Math.max(hi, d); } }); }
    const glsl = toGLSL(e, 'F');
    this.gridIds = glslGridIds(e);
    resetExprTable();
    this.src = { kind: vec ? 'vfield' : v.sdf ? 'sdf' : 'field', glsl, animated, extent: v.extent, range: [isFinite(lo) ? lo : 0, isFinite(hi) ? hi : 1] };
    this.pos = Math.max(-v.extent, Math.min(v.extent, this.pos));
    this.build();
  }
  setGrid(g: GridValue) {
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < g.data.length; i += g.comps) { const m = g.comps === 1 ? g.data[i] : Math.hypot(g.data[i], g.data[i + 1], g.data[i + 2]); lo = Math.min(lo, m); hi = Math.max(hi, m); }
    this.src = { kind: 'grid', grid: g, range: [lo, hi] };
    const gl = this.gl; if (!gl) return;
    if (this.tex) gl.deleteTexture(this.tex);
    this.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_3D, this.tex);
    const S = g.n + 1;
    gl.texImage3D(gl.TEXTURE_3D, 0, g.comps === 1 ? gl.R32F : gl.RGB32F, S, S, S, 0, g.comps === 1 ? gl.RED : gl.RGB, gl.FLOAT, g.data);
    const lin = gl.getExtension('OES_texture_float_linear') ? gl.LINEAR : gl.NEAREST;
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, lin); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, lin);
    for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, w, gl.CLAMP_TO_EDGE);
    this.pos = Math.max(-g.extent, Math.min(g.extent, this.pos));
    this.build();
  }
  private sampleSlice(ext: number, f: (x: number, y: number, z: number) => void) {
    const n = 40;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const a = (-1 + (2 * (i + 0.5)) / n) * ext, b = (-1 + (2 * (j + 0.5)) / n) * ext;
      if (this.axis === 'xy') f(a, b, this.pos); else if (this.axis === 'xz') f(a, this.pos, b); else f(this.pos, a, b);
    }
  }
  private build() {
    const gl = this.gl, s = this.src; if (!gl || !s) return;
    for (const t of this.gridTex) gl.deleteTexture(t);
    this.gridTex = (s.kind === 'grid' ? [] : this.gridIds).map(id => {
      const g = getGrid(id)!, S = g.n + 1, t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_3D, t);
      gl.texImage3D(gl.TEXTURE_3D, 0, gl.R32F, S, S, S, 0, gl.RED, gl.FLOAT, g.data);
      gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      return t;
    });
    let body: string;
    if (s.kind === 'grid') {
      const g = s.grid, look = `texture(uGrid,(p/uExt)*.5+.5)`;
      body = g.comps === 1 ? MAIN_SCALAR(g.sdf, `${look}.r`) : `vec3 G(vec3 p){ return ${look}.rgb; }\n${MAIN_VECTOR('G(p)')}`;
    } else {
      const call = s.animated ? 'F(p,uTime)' : 'F(p)';
      body = `${s.glsl}\n${s.kind === 'vfield' ? MAIN_VECTOR(call) : MAIN_SCALAR(s.kind === 'sdf', call)}`;
    }
    const mk = (t: number, src: string) => { const x = gl.createShader(t)!; gl.shaderSource(x, src); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x) ?? 'shader'); return x; };
    try {
      const p = gl.createProgram()!; gl.attachShader(p, mk(gl.VERTEX_SHADER, VS)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, HEAD + body)); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'link');
      if (this.prog) gl.deleteProgram(this.prog);
      this.prog = p; this.error = '';
    } catch (e) { this.error = `El corte no compiló: ${(e as Error).message.slice(0, 200)}`; this.prog = null; }
    this.dirty = true;
  }
  setSlice(axis: SliceAxis, pos: number) { this.axis = axis; this.pos = pos; this.dirty = true; }
  draw() {
    const gl = this.gl, c = this.canvas, s = this.src; if (!gl || !this.prog || !s) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2), w = Math.max(1, Math.round(c.clientWidth * dpr)), h = Math.max(1, Math.round(c.clientHeight * dpr));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    // square slice centred in the canvas
    const side = Math.min(w, h);
    gl.viewport((w - side) >> 1, (h - side) >> 1, side, side);
    gl.clearColor(0.035, 0.038, 0.055, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.prog);
    const u = (n: string) => gl.getUniformLocation(this.prog!, n);
    const time = this.animated ? (performance.now() - this.t0) / 1000 : this.frozen;
    if (this.animated) this.frozen = time;
    gl.uniform2f(u('uRes'), side, side); gl.uniform2f(u('uOff'), (w - side) >> 1, (h - side) >> 1); gl.uniform1f(u('uTime'), time); gl.uniform1f(u('uExt'), this.extent);
    gl.uniform1f(u('uPos'), this.pos); gl.uniform1i(u('uAxis'), this.axis === 'xy' ? 0 : this.axis === 'xz' ? 1 : 2);
    gl.uniform2f(u('uRange'), s.range[0], s.range[1]);
    if (s.kind === 'grid' && this.tex) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, this.tex); gl.uniform1i(u('uGrid'), 0); }
    this.gridTex.forEach((t, k) => { gl.activeTexture(gl.TEXTURE1 + k); gl.bindTexture(gl.TEXTURE_3D, t); gl.uniform1i(u(`sxg${k}`), 1 + k); });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.dirty = false;
    this.onInfo?.(time ? `t = ${time.toFixed(1)} s` : '');
  }
  private frozen = 0;
  /** time shown when paused */
  get time() { return this.frozen; }
  dispose() {
    cancelAnimationFrame(this.raf);
    const gl = this.gl; if (gl) { if (this.prog) gl.deleteProgram(this.prog); if (this.tex) gl.deleteTexture(this.tex); gl.getExtension('WEBGL_lose_context')?.loseContext(); }
    this.canvas.remove();
  }
}
