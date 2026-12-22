/**
 * Post-process pass: depth of field and bloom over the finished frame (after Shane's two-pass shaders).
 *
 * The scene shader then writes the distance of the nearest traced surface, divided by 20, in alpha; the
 * frame is rendered into a texture (half float when the GPU can render to it), mipmapped for the bloom,
 * and this pass draws the result:
 *   depth of field  25 taps spread by how far each pixel is from the focus, plus a blur at the top and
 *                   bottom edges (a tilt-shift look that works for 2D scenes too)
 *   bloom           8 jittered taps from ever blurrier mip levels; only the bright part is added back,
 *                   then a soft shoulder keeps highlights from clipping
 */
import type { Finish, Scene } from './ir';

export const postOn = (f?: Partial<Finish>) => !!f && ((f.dof ?? 0) > 0 || (f.bloom ?? 0) > 0);
export const postKey = (s: Scene) => postOn(s.finish) ? `post${(s.finish?.bloom ?? 0) > 0 ? 'b' : ''}` : '';

/** the pass's body; `T(uv)` / `TL(uv, lod)` read the frame, D, B and R are the settings */
const BODY = /* glsl */ `
float sxp_h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
vec3 sxp_run(vec2 uv,vec2 res,float time,vec4 D,vec3 B){
  vec4 c0=T(uv);
  vec3 col=c0.rgb;
  if(D.x>0.){
    float l=abs(c0.a*20.-D.y)-D.z;
    float dof=clamp(l/max(D.z,1e-3),0.,1.);
    dof=mix(dof*2.,smoothstep(.2,.6,abs(uv.y-.5))*4.*D.w,.5)*D.x;
    vec3 acc=vec3(0.);
    vec2 iRes=vec2(res.x/res.y,1.)*450.;
    for(int i=0;i<25;i++) acc+=T(uv+(vec2(float(i/5),float(i%5))-2.)/iRes*dof).rgb;
    col=acc/25.;
  }
  if(B.x>0.){
    float a=1., w=1.; vec3 cb=vec3(0.);
    for(int i=0;i<8;i++){
      vec2 jit=(vec2(sxp_h(uv*91.7+float(i)*7.31+fract(time)),sxp_h(uv*57.3-float(i)*3.17+fract(time)*1.3))-.5)/res;
      cb+=TL(uv+jit*16.*B.z,(float(i)*.5+1.5)*B.z).rgb*w;
      a+=w; w*=.7071;
    }
    cb/=a;
    col+=smoothstep(vec3(B.y),vec3(1.),cb)*4.*B.x;
  }
  // a soft shoulder above .75 so the added light rolls off instead of clipping
  vec3 k=max(col-.75,0.);
  col=min(col,.75)+.25*(1.-exp(-k*4.));
  return col;
}`;

export const POST_FRAG = `#version 300 es
precision highp float;
uniform sampler2D u_tex; uniform vec2 u_res; uniform float u_time; uniform vec4 u_dof; uniform vec3 u_bloom;
out vec4 sx_o;
#define T(uv) texture(u_tex,uv)
#define TL(uv,l) textureLod(u_tex,uv,l)
${BODY}
void main(){ sx_o=vec4(sxp_run(gl_FragCoord.xy/u_res,u_res,u_time,u_dof,u_bloom),1.); }`;

const fx = (f: Partial<Finish>) => ({
  dof: [f.dof ?? 0, f.focus ?? 0.6, f.focusRange ?? 0.3, f.dofEdges ?? 1] as const,
  bloom: [f.bloom ?? 0, f.bloomThreshold ?? 0.1, f.bloomRadius ?? 1] as const,
});
const n = (v: number) => { const s = (+v.toFixed(5)).toString(); return s.includes('.') || s.includes('e') ? s : s + '.'; };

/** The pass as Shadertoy's Image tab: the scene goes in Buffer A, iChannel0 = Buffer A (filter mipmap). */
export function postShadertoy(f: Partial<Finish>): string {
  const { dof, bloom } = fx(f);
  return `// Shadex · post-proceso (profundidad de campo + resplandor)
// Pon la escena en "Buffer A" y este código en "Image", con iChannel0 = Buffer A (filtro: mipmap).
#define T(uv) texture(iChannel0,uv)
#define TL(uv,l) textureLod(iChannel0,uv,l)
${BODY}
void mainImage(out vec4 o,in vec2 fc){
  o=vec4(sxp_run(fc/iResolution.xy,iResolution.xy,iTime,vec4(${dof.map(n).join(',')}),vec3(${bloom.map(n).join(',')})),1.);
}`;
}

/** Renders a frame through the pass. One per GL context; resizes its target as needed. */
export class PostFX {
  private prog: WebGLProgram | null = null;
  private fbo: WebGLFramebuffer | null = null;
  private tex: WebGLTexture | null = null;
  private w = 0; private h = 0; private half = false;
  private loc: Record<string, WebGLUniformLocation | null> = {};
  failed = false;

  constructor(private gl: WebGL2RenderingContext, private vao: WebGLVertexArrayObject | null) {
    this.half = !!gl.getExtension('EXT_color_buffer_float');
    const sh = (t: number, src: string) => { const s = gl.createShader(t)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const p = gl.createProgram()!;
    gl.attachShader(p, sh(gl.VERTEX_SHADER, `#version 300 es\nin vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, POST_FRAG));
    gl.bindAttribLocation(p, 0, 'a');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { this.failed = true; console.error('[shadex] post', gl.getProgramInfoLog(p)); return; }
    this.prog = p;
    for (const k of ['u_tex', 'u_res', 'u_time', 'u_dof', 'u_bloom']) this.loc[k] = gl.getUniformLocation(p, k);
  }

  private target(w: number, h: number) {
    const gl = this.gl;
    if (this.fbo && this.w === w && this.h === h) return;
    if (this.tex) gl.deleteTexture(this.tex);
    if (this.fbo) gl.deleteFramebuffer(this.fbo);
    this.tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    const levels = Math.floor(Math.log2(Math.max(w, h))) + 1;
    gl.texStorage2D(gl.TEXTURE_2D, levels, this.half ? gl.RGBA16F : gl.RGBA8, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE && this.half) {
      // the extension is there but this format is not renderable here: fall back to 8 bits
      this.half = false; gl.bindFramebuffer(gl.FRAMEBUFFER, null); this.fbo = null; this.w = 0; this.target(w, h); return;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.w = w; this.h = h;
  }

  /** draw(): renders the scene into the bound framebuffer with the given viewport */
  run(w: number, h: number, f: Partial<Finish>, time: number, draw: () => void) {
    const gl = this.gl;
    if (!this.prog) { draw(); return; }
    this.target(w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, w, h);
    draw();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const { dof, bloom } = fx(f);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    if (bloom[0] > 0) gl.generateMipmap(gl.TEXTURE_2D);
    gl.viewport(0, 0, w, h);
    gl.useProgram(this.prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(this.loc.u_tex, 0);
    gl.uniform2f(this.loc.u_res, w, h);
    gl.uniform1f(this.loc.u_time, time);
    gl.uniform4f(this.loc.u_dof, dof[0], dof[1], dof[2], dof[3]);
    gl.uniform3f(this.loc.u_bloom, bloom[0], bloom[1], bloom[2]);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }

  dispose() {
    const gl = this.gl;
    if (this.prog) gl.deleteProgram(this.prog);
    if (this.tex) gl.deleteTexture(this.tex);
    if (this.fbo) gl.deleteFramebuffer(this.fbo);
  }
}

/** a compact copy for the HTML embed (it has no module system): same pass, same settings, fixed */
export function postEmbedJS(f: Partial<Finish>): string {
  const { dof, bloom } = fx(f);
  return `var PF=${JSON.stringify(POST_FRAG)},PD=[${dof.join(',')}],PB=[${bloom.join(',')}],half=!!gl.getExtension("EXT_color_buffer_float"),pp=gl.createProgram(),tx=null,fb=null,tw=0,th=0;
  gl.attachShader(pp,sh(gl.VERTEX_SHADER,"#version 300 es\\nin vec2 a;void main(){gl_Position=vec4(a,0.,1.);}"));gl.attachShader(pp,sh(gl.FRAGMENT_SHADER,PF));
  gl.bindAttribLocation(pp,0,"a");gl.linkProgram(pp);
  function tgt(w,h){if(fb&&tw===w&&th===h)return;if(tx)gl.deleteTexture(tx);if(fb)gl.deleteFramebuffer(fb);tx=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tx);
    gl.texStorage2D(gl.TEXTURE_2D,Math.floor(Math.log2(Math.max(w,h)))+1,half?gl.RGBA16F:gl.RGBA8,w,h);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    fb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tx,0);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE&&half){half=false;gl.bindFramebuffer(gl.FRAMEBUFFER,null);fb=null;tgt(w,h);return}
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);tw=w;th=h}
  function post(w,h,t){gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindTexture(gl.TEXTURE_2D,tx);if(PB[0]>0)gl.generateMipmap(gl.TEXTURE_2D);
    gl.useProgram(pp);gl.uniform1i(gl.getUniformLocation(pp,"u_tex"),0);gl.uniform2f(gl.getUniformLocation(pp,"u_res"),w,h);gl.uniform1f(gl.getUniformLocation(pp,"u_time"),t);
    gl.uniform4fv(gl.getUniformLocation(pp,"u_dof"),PD);gl.uniform3fv(gl.getUniformLocation(pp,"u_bloom"),PB);gl.drawArrays(gl.TRIANGLES,0,3);gl.useProgram(p)}`;
}
