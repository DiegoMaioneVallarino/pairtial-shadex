/**
 * IR → GLSL. Output is a Shadertoy-style `mainImage` so the same source runs in the editor,
 * in embeds and pasted into Shadertoy.
 *  - mode 'runtime': every number/colour is a uniform → moving a slider never recompiles.
 *  - mode 'export' : values are inlined as constants → one self-contained shader.
 * Only structural changes recompile: layers added/removed/reordered, shape/shade/blend type,
 * lights added/removed, masks, symbol membership, and which parameters are animated.
 *
 * Coordinate chain for a layer:  world ─(symbol instance)→ symbol space ─(layer transform)→ layer space
 *                                  ─(deform: twist/bend/wave/pinch)→ ─(organic warp)→ shape
 */
import { postOn, postKey } from './post';
import { INFL_CURVES, MAX_INSTANCES, MAX_LIGHTS, MAX_REPEAT, MAX_SHEETS, MAX_INFLUENCES, EASES, type Scene, type Layer, type Influence, type Anim, type Ease } from './ir';
import { SHAPES, SHADES, GLSL_COMMON, GLSL_SHAPES, GLSL_SHADES, GLSL_PERIM, PERIM_FN, SHAPE_FN, SHADE_FN, formaGLSL } from './primitives';
import { parseEscena, escenaFunction, escenaKey, escenaParamUsed, escenaLibraries, ESCENA_LIBRARY, DEFAULT_ESCENA_TEXT } from './escena';
import { parseProgram, programGLSL, measureProgram, programHash, DEFAULT_PROGRAM, DEFAULT_PROGRAM_TEXT, type ProgNode } from '../engine/program';

/* procedural forms: one GLSL function per program, measured once and cached */
const formaCache = new Map<string, { name: string; code: string }>();
const formaText = (l: Layer) => (l.shape.type === 'forma' && parseProgram(l.shape.program) ? l.shape.program! : DEFAULT_PROGRAM_TEXT);
export function formaFunction(text: string): { name: string; code: string } {
  let c = formaCache.get(text);
  if (c) return c;
  let prog: ProgNode = parseProgram(text) ?? DEFAULT_PROGRAM;
  let info = measureProgram(prog);
  if (!info) { prog = DEFAULT_PROGRAM; info = measureProgram(prog)!; }
  const name = `shapeForma_${programHash(text)}`;
  const { code } = programGLSL(prog, `${name}_f`);
  c = { name, code: `${code}\n${formaGLSL(name, `${name}_f`, info.radius / 1.3, 0.85 / info.lip)}` };
  if (formaCache.size > 64) formaCache.delete(formaCache.keys().next().value!);
  formaCache.set(text, c);
  return c;
}
const escenaText = (l: Layer) => (parseEscena(l.shape.program) ? l.shape.program! : DEFAULT_ESCENA_TEXT);
const escenaOf = (l: Layer) => escenaFunction(escenaText(l), l.shape.params);
const shapeFn = (type: Layer['shape']['type'], owner: Layer) =>
  type === 'forma' ? formaFunction(formaText(owner)).name : type === 'escena' ? (owner.shape.type === 'escena' ? escenaOf(owner).name : SHAPE_FN.circle) : SHAPE_FN[type];

export type Vec3 = [number, number, number];
/**
 * Every editable value lives in one of two packed uniform arrays:
 *   u_pk[] (vec4): numbers, 4 per vector     u_pc[] (vec3): colours, 1 per vector
 * Mobile GPUs often allow only ~224 uniform vectors; packing uses ~4× fewer than one uniform per value,
 * and the whole state is uploaded with two calls per frame.
 */
export interface UniformBinding {
  name: string;
  type: 'f' | 'v3';
  slot: number; // float index into u_pk (f) or vector index into u_pc (v3)
  get: (s: Scene) => number | Vec3;
}
export interface Compiled {
  source: string;
  uniforms: UniformBinding[];
  floats: number;   // values in u_pk
  colors: number;   // vectors in u_pc
  vectors: number;  // uniform vectors used by the packed state (+ a few built-ins)
  key: string;
}

export const num = (x: number) => {
  if (!Number.isFinite(x)) return '0.0';
  const v = Number(x.toFixed(5));
  const s = Math.abs(v).toString();
  const lit = s.includes('.') || s.includes('e') ? s : `${s}.0`;
  // negatives are parenthesised: "-(-0.15)" must never become "--0.15"
  return v < 0 ? `(-${lit})` : lit;
};

/** hex → working colour. `linear` 1: linear light (gamma 2.2) · 0: display values as-is · between: mixed */
export const hexToLinear = (hex: string, linear = 1): Vec3 => {
  const h = /^#?([0-9a-f]{6})$/i.exec(hex.trim())?.[1] ?? '000000';
  const g = 1 + 1.2 * Math.min(1, Math.max(0, linear));
  return [0, 2, 4].map(i => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, g)) as Vec3;
};

/* JS twins of sx_ease / sx_anim, so the editor's sliders move exactly like the shader */
export const easeIndex = (e: Ease | undefined) => Math.max(0, EASES.indexOf(e ?? 'linear'));
export function ease(x: number, m: number): number {
  if (m < 0.5) return x;
  if (m < 1.5) return x * x * (3 - 2 * x);
  if (m < 2.5) return x < 0.5 ? 16 * x ** 5 : 1 - Math.pow(-2 * x + 2, 5) * 0.5;
  if (m < 3.5) return 1 - Math.exp(-6 * x) * Math.cos(9 * x) * (1 - x);
  if (m > 5.5) return x >= 1 ? 1 : 1 - Math.pow(2, -10 * x);
  if (m > 4.5) return 1 - (1 - x) ** 4;
  const n = 7.5625, d = 2.75;
  if (x < 1 / d) return n * x * x;
  if (x < 2 / d) { x -= 1.5 / d; return n * x * x + 0.75; }
  if (x < 2.5 / d) { x -= 2.25 / d; return n * x * x + 0.9375; }
  x -= 2.625 / d; return n * x * x + 0.984375;
}
export function animCurve(ph: number, hold: number, m: number, loop = false): number {
  if (loop) {
    const x = Math.min(1, Math.max(0, (((ph % 1) + 1) % 1) / Math.max(1 - hold, 1e-3)));
    return ease(x, m);
  }
  const c = ((((ph * 0.5) % 1) + 1) % 1) * 2;
  const up = c < 1;
  let x = up ? c : c - 1;
  x = Math.min(1, Math.max(0, (x - hold * 0.5) / Math.max(1 - hold, 1e-3)));
  const e = ease(x, m);
  return up ? e : 1 - e;
}
export const animValue = (a: Anim, t: number) =>
  a.min + (a.max - a.min) * animCurve(a.phase + t * a.speed, a.hold ?? 0, easeIndex(a.ease), !!a.loop);

const stacked = (l: Layer) => !!l.stack && (l.stack.count > 1 || l.stack.irid > 0);
const chromatic = (l: Layer) => (l.chroma?.amount ?? 0) > 0;
const infls = (l: Layer) => (l.influences ?? []).slice(0, MAX_INFLUENCES);
const formaKey = (l: Layer) => (l.shape.type === 'forma' || l.morph?.to === 'forma' ? '~' + programHash(formaText(l)) : '') + (l.shape.type === 'escena' ? '~' + escenaKey(escenaText(l), l.shape.params) : '');
const inflKey = (l: Layer) => infls(l).map(i => `${i.source[0]}${i.source === 'layer' ? '@' + (i.from ?? '') : ''}${i.channel[0]}${i.target[0]}${i.curve && i.curve !== 'lineal' ? '~' + i.curve : ''}${i.target === 'param' ? ':' + (i.param ?? '') : ''}`).join(',');

/** Anything that changes the shape of the program. Values are not part of it. */
export function structureKey(s: Scene): string {
  const lights = (s.lights ?? []).slice(0, MAX_LIGHTS).map(l => l.enabled ? l.kind[0] + (l.role ?? 'both')[0] : '-').join('');
  const groups = (s.groups ?? []).map(g => `${g.id}:${g.mode}`).join(',');
  const layers = s.layers
    .map(l => l.visible ? `${l.id}/${l.shape.type}${formaKey(l)}/${l.shade.type}/${l.blend}/${l.group ?? ''}/${l.mask?.source ?? ''}/${l.morph?.to ?? ''}/${l.fusion?.copies ? 1 : 0}/${l.fusion?.with ?? ''}/${stacked(l) ? 's' : ''}${chromatic(l) ? 'c' : ''}/${inflKey(l)}` : '-')
    .join('|');
  const anims = Object.keys(s.anims ?? {}).sort().join(',');
  return `${lights}#${groups}#${layers}#${anims}#${postKey(s)}`;
}

const safeComment = (s: string) => s.replace(/[^\w áéíóúñÁÉÍÓÚÑ-]/g, '');

export function compile(scene: Scene, mode: 'runtime' | 'export' = 'runtime'): Compiled {
  const uniforms: UniformBinding[] = [];
  const anims = scene.anims ?? {};
  const used = new Set<string>();
  const exprOf = new Map<string, string>();
  let nf = 0, nc = 0;
  const uni = (name: string, type: 'f' | 'v3', get: UniformBinding['get']) => {
    if (!used.has(name)) {
      used.add(name);
      const slot = type === 'f' ? nf++ : nc++;
      uniforms.push({ name, type, slot, get });
      exprOf.set(name, type === 'f' ? `u_pk[${slot >> 2}].${'xyzw'[slot & 3]}` : `u_pc[${slot}]`);
    }
    return exprOf.get(name)!;
  };
  /** a number; if `path` is animated it becomes a ping-pong between min and max over scene time */
  const f = (name: string, get: (s: Scene) => number, path?: string): string => {
    const a = path ? anims[path] : undefined;
    if (a && path) {
      const A = (k: 'min' | 'max' | 'speed' | 'phase' | 'hold') =>
        mode === 'export' ? num(a[k] ?? 0) : uni(`${name}_a${k[0]}${k[1]}`, 'f', s => s.anims[path]?.[k] ?? 0);
      const E = mode === 'export' ? num(easeIndex(a.ease)) : uni(`${name}_aea`, 'f', s => easeIndex(s.anims[path]?.ease));
      const LP = mode === 'export' ? num(a.loop ? 1 : 0) : uni(`${name}_alp`, 'f', s => (s.anims[path]?.loop ? 1 : 0));
      return `mix(${A('min')},${A('max')},sx_anim(${A('phase')}+sx_T*${A('speed')},${A('hold')},${E},${LP}))`;
    }
    if (mode === 'export') return num(get(scene));
    return uni(name, 'f', get);
  };
  const c = (name: string, get: (s: Scene) => string): string => {
    if (mode === 'export') return `vec3(${hexToLinear(get(scene), scene.finish.linear ?? 1).map(num).join(',')})`;
    return uni(name, 'v3', s => hexToLinear(get(s), s.finish.linear ?? 1));
  };

  /* background ----------------------------------------------------------------------------- */
  const drift = f('u_bg_drift', s => s.background.drift, 'bg.drift');
  const pts = [0, 1, 2, 3].map(k => {
    const P = `bg.p${k}`;
    const px = f(`u_bg_p${k}x`, s => s.background.points[k].x, `${P}.x`);
    const py = f(`u_bg_p${k}y`, s => s.background.points[k].y, `${P}.y`);
    const pr = f(`u_bg_p${k}r`, s => s.background.points[k].radius, `${P}.radius`);
    const pc = c(`u_bg_p${k}c`, s => s.background.points[k].color);
    return `  { vec2 c=vec2(${px},${py})+vec2(sin(t*${drift}+${num(k * 1.7)}),cos(t*${drift}*.8+${num(k * 2.3)}))*.09;
    float r=max(${pr},1e-4); vec2 d=p-c; col=mix(col,${pc},exp(-dot(d,d)/(r*r))*step(.0005,${pr})); }`;
  }).join('\n');
  const background = `
vec3 sx_background(vec2 p,float t){
  vec3 col=${c('u_bg_base', s => s.background.base)};
  p+=(vec2(sx_noise(p*1.3+t*${drift}*.3),sx_noise(p*1.3-t*${drift}*.3+4.1))-.5)*.18;
${pts}
  return col;
}`;

  /* spatial lights ------------------------------------------------------------------------- */
  const lightIdx = (scene.lights ?? []).slice(0, MAX_LIGHTS).map((l, i) => ({ l, i })).filter(x => x.l.enabled);
  const lightFns = lightIdx.map(({ l, i }) => {
    const g = (k: keyof typeof l & string, short: string) => f(`u_li${i}_${short}`, s => s.lights[i][k] as number, `${l.id}.${k}`);
    const x = g('x', 'x'), y = g('y', 'y'), r = g('radius', 'r'), asp = g('aspect', 'asp');
    const rot = g('rotation', 'rot'), it = g('intensity', 'int'), hh = g('height', 'h');
    const orb = g('orbit', 'orb'), sp = g('speed', 'sp'), ph = g('phase', 'ph');
    const col = c(`u_li${i}_col`, s => s.lights[i].color);
    if (l.kind === 'sweep') {
      // crosses once per cycle with an Apple ease, fades in and out, then rests
      return `void sx_L${i}(float t,vec2 p,out vec2 pos,out float w,out vec3 col,out float H,out float I){
  float cyc=fract(t*${sp}+${ph}/6.2831853);
  float x=clamp(cyc/max(1.-clamp(${asp},0.,.9),.05),0.,1.);
  float e=sx_ease(x,2.);
  pos=vec2(${x},${y})+sx_rot(${rot})*vec2(0.,mix(-1.,1.,e)*${orb});
  vec2 d=p-pos; float cr=cos(${rot}),sr=sin(${rot}); vec2 q=vec2(dot(d,vec2(cr,sr)),dot(d,vec2(-sr,cr)));
  float r=max(${r},.01);
  I=${it}*sin(3.14159265*x); w=I*exp(-2.3*pow(q.y/r,2.)); col=${col}; H=${hh};
}`;
    }
    const e = l.kind === 'radial'
      ? `vec2 k=q/vec2(r,r*max(.15,${asp})); float e=dot(k,k);`
      : `float e=pow(q.y/r,2.);`;
    return `void sx_L${i}(float t,vec2 p,out vec2 pos,out float w,out vec3 col,out float H,out float I){
  pos=vec2(${x},${y})+vec2(cos(t*${sp}+${ph}),sin(t*${sp}+${ph})*.75)*${orb};
  vec2 d=p-pos; float cr=cos(${rot}),sr=sin(${rot}); vec2 q=vec2(dot(d,vec2(cr,sr)),dot(d,vec2(-sr,cr)));
  float r=max(${r},.02); ${e}
  I=${it}; w=I*exp(-2.3*e); col=${col}; H=${hh};
}`;
  });
  const FW = f('u_fw', s => s.field?.warp ?? 0, 'field.warp');
  const FD = f('u_fd', s => s.field?.detail ?? 0, 'field.detail');
  const FS = f('u_fsp', s => s.field?.speed ?? 1, 'field.speed');
  const roleOf = (i: number) => scene.lights[i].role ?? 'both';
  const edgeSet = lightIdx.filter(({ i }) => roleOf(i) !== 'surface');
  const surfSet = lightIdx.filter(({ i }) => roleOf(i) !== 'edge');
  // the field is evaluated at a gently warped point and modulated by fine detail (organic light)
  const callEach = (set: typeof lightIdx, body: string) => set.map(({ i }) => `  sx_L${i}(t,fp,pos,w,col,H,I); w*=fd; ${body}`).join('\n');
  const fieldHead = `vec2 fp=sx_fieldP(p,t); float fd=sx_fieldD(p,t);`;
  const lights = `
vec2 sx_fieldP(vec2 p,float t){
  if(${FW}<=0.) return p;
  float tf=t*${FS}; vec2 q=p*7.6;
  return p+${FW}*(vec2(sx_noise(q+vec2(tf*.07,-tf*.04)),sx_noise(q+vec2(13.7,8.3)+vec2(-tf*.05,tf*.06)))-.5)*2.;
}
float sx_fieldD(vec2 p,float t){ return ${FD}>0.?mix(1.,.65+.7*sx_noise(p*8.6+vec2(t*${FS}*.025)),${FD}):1.; }
${lightFns.join('\n')}
// rim & glow field (lights with role both/edge)
vec4 sx_lights(vec2 p,float t){
  float sum=0.; vec3 rgb=vec3(0.); vec2 pos; float w,H,I; vec3 col; ${fieldHead}
${callEach(edgeSet, 'sum+=w; rgb+=w*col;')}
  return vec4(sum>1e-5?rgb/sum:vec3(0.),sum);
}
// surface field (lights with role both/surface: includes interior foci)
vec4 sx_lightsS(vec2 p,float t){
  float sum=0.; vec3 rgb=vec3(0.); vec2 pos; float w,H,I; vec3 col; ${fieldHead}
${callEach(surfSet, 'sum+=w; rgb+=w*col;')}
  return vec4(sum>1e-5?rgb/sum:vec3(0.),sum);
}
void sx_litLights(vec2 p,vec3 n,float gloss,float t,out vec3 dif,out vec3 spc){
  dif=vec3(0.); spc=vec3(0.); vec2 pos; float w,H,I; vec3 col; ${fieldHead}
${callEach(surfSet, '{ vec3 L=normalize(vec3(pos-p,max(H,.01))); float att=w+.15*I; dif+=col*max(dot(n,L),0.)*att; vec3 hv=normalize(L+vec3(0.,0.,1.)); spc+=col*pow(max(dot(n,hv),0.),gloss)*att; }')}
}
vec3 sx_lightCenter(float t){
  vec2 p=vec2(0.); vec3 acc=vec3(0.); vec2 pos; float w,H,I; vec3 col; vec2 fp=p; float fd=1.;
${callEach(lightIdx, 'acc+=vec3(pos*I,I);')}
  return acc.z>1e-5?vec3(acc.xy/acc.z,acc.z):vec3(-.6,.8,0.);
}`;

  /* layers --------------------------------------------------------------------------------- */
  /** shared by the colour pass and the mask pass: world → layer space, deform, warp */
  const layerSpace = (layer: Layer, idx: number, prefix: string) => {
    const L = (s: Scene) => s.layers[idx];
    const id = layer.id;
    const u = (k: string) => `${prefix}${idx}_${k}`;
    const T = (k: keyof Layer['transform']) => f(u(`t${k}`), s => L(s).transform[k], `${id}.transform.${k}`);
    const D = (k: keyof Layer['deform']) => f(u(`d${k}`), s => L(s).deform[k], `${id}.deform.${k}`);
    const W = (k: keyof Layer['warp']) => f(u(`w${k}`), s => L(s).warp[k], `${id}.warp.${k}`);
    const RPM: Record<string, number> = { none: 0, polar: 1, grid: 2, hex: 3 };
    const RP = (k: keyof Layer['repeat']) => k === 'mode'
      ? f(u('rpm'), s => RPM[L(s).repeat?.mode ?? 'none'] ?? 0)
      : f(u(`rp${k}`), s => (L(s).repeat?.[k] as number) ?? 0, `${id}.repeat.${k}`);
    // a programmable scene only takes the parameters of the modules it uses (its function has no others)
    const shapeArgs = SHAPES[layer.shape.type].params.filter(d => layer.shape.type !== 'escena' || escenaParamUsed(d.key, layer.shape.params)).map(d => {
      const base = f(u(`s_${d.key}`), s => L(s).shape.params[d.key] ?? d.default, `${id}.shape.${d.key}`);
      if (prefix !== 'u_l') return base;
      const k = infls(layer).findIndex(i => i.target === 'param' && i.param === d.key);
      return k < 0 ? base : `(${base}+sx_IV${k}*${num(d.max - d.min)})`;
    });
    const tx = T('x'), ty = T('y'), rot = T('rotation'), scl = T('scale'), blur = T('blur');
    const morphTo = layer.shape.type === 'escena' || layer.morph?.to === 'escena' ? null : (layer.morph?.to ?? null);
    const morphArgs = morphTo ? SHAPES[morphTo].params.map(d => f(u(`g_${d.key}`), s => L(s).morph.params[d.key] ?? d.default, `${id}.morph.${d.key}`)) : [];
    const morphAmt = morphTo ? f(u('mamt'), s => L(s).morph.amount, `${id}.morph.amount`) : '0.';
    const fuseK = f(u('fk'), s => L(s).fusion.smooth, `${id}.fusion.smooth`);
    const code = `  float sc=max(${scl},.01);
  vec2 q=sx_rot(-gr)*(wp-go)/gs;
  vec2 p=sx_rot(-${rot})*(q-vec2(${tx},${ty}))/sc;
  vec2 rpO; float rpR;
  p=sx_repeat(p,${RP('mode')},${RP('count')},${RP('radius')},${RP('spacing')},${RP('spacingY')},${RP('limit')},rpO,rpR);
  float S=sc*gs, R=${rot}+gr+rpR;
  float lpx=(px+${blur})/S;
  p=sx_deform(p,t,${D('twist')},${D('twistRadius')},${D('bend')},${D('wave')},${D('waveFreq')},${D('waveSpeed')},${D('pinch')},${D('polar')},${D('polarScale')},${D('lens')});
  p=sx_warp(p,${W('amount')},${W('scale')},${W('speed')},t);`;
    const palArgs = layer.shape.type === 'escena' ? ',' + [0, 1, 2].map(k => c(`u_l${idx}_pal${k}`, s => s.layers[idx].shade.palette[k])).join(',') : '';
    const raw = (i: string, at: string) => `${shapeFn(layer.shape.type, layer)}(${at},${i},t,lpx${shapeArgs.length ? ',' + shapeArgs.join(',') : ''}${palArgs})`;
    const shapeCall = (i: string, at = 'p') => morphTo
      ? `sx_morph(${raw(i, at)},${shapeFn(morphTo, layer)}(${at},${i},t,lpx${morphArgs.length ? ',' + morphArgs.join(',') : ''}),${morphAmt},lpx)`
      : raw(i, at);
    const inst = SHAPES[layer.shape.type].instanced;
    const maxI = SHAPES[layer.shape.type].maxInstances ?? MAX_INSTANCES;
    /** declares Hit `name`: every copy merged (smoothly when k>0) */
    const unionInto = (name: string, at: string, k: string) => inst
      ? `Hit ${name}; for(int i=0;i<${maxI};i++){ if(float(i)>=${shapeArgs[0]}) break; Hit hi=${shapeCall('float(i)', at)}; if(i==0) ${name}=hi; else ${name}=sx_smin(${name},hi,${k},lpx); }`
      : `Hit ${name}=${shapeCall('0.', at)};`;
    const OPS: Record<string, number> = { union: 0, subtract: 1, intersect: 2 };
    const fuseOp = f(u('fop'), s => OPS[L(s).fusion?.op ?? 'union'] ?? 0);
    return { code, shapeCall, shapeArgs, tx, ty, rot, scl, unionInto, fuseK, fuseOp, inst, maxI, morphTo, morphArgs, morphAmt };
  };

  // outline of another layer, evaluated in the caller's symbol space: used by masks and fusion
  const hitSources = new Set<string>();
  for (const l of scene.layers) {
    if (!l.visible) continue;
    if (l.mask?.source) hitSources.add(l.mask.source);
    if (l.fusion?.with && l.fusion.with !== l.id) hitSources.add(l.fusion.with);
  }
  const hitFns: string[] = [];
  // layers some other layer reads directly: they publish what they drew into indexed slots
  const readByLayer = new Set(scene.layers.flatMap(l => (l.visible ? infls(l) : []).filter(i => i.source === 'layer' && i.from).map(i => i.from as string)));
  scene.layers.forEach((layer, idx) => {
    if (!hitSources.has(layer.id)) return;
    const sp = layerSpace(layer, idx, 'u_k');
    hitFns.push(`
// outline of "${safeComment(layer.name)}" (for masks and fusion)
Hit sx_hit${idx}(vec2 wp,float t,float px,vec2 go,float gr,float gs,out float SO,out float RO){
${sp.code}
  ${sp.unionInto('h', 'p', layer.fusion?.copies ? sp.fuseK : '0.')}
  SO=S; RO=R;
  return h;
}`);
  });

  const layerFns: string[] = [];
  const layerCall = new Map<string, (go: string, gr: string, gs: string) => string>();
  scene.layers.forEach((layer: Layer, idx: number) => {
    if (!layer.visible) return;
    const L = (s: Scene) => s.layers[idx];
    const id = layer.id;
    const u = (k: string) => `u_l${idx}_${k}`;
    const shape = SHAPES[layer.shape.type];
    const shade = SHADES[layer.shade.type];
    const sp = layerSpace(layer, idx, 'u_l');
    const shadeArgs = shade.params.map(d => f(u(`m_${d.key}`), s => L(s).shade.params[d.key] ?? d.default, `${id}.shade.${d.key}`));
    const shadeArg = Object.fromEntries(shade.params.map((d, k) => [d.key, shadeArgs[k]]));
    const [pa, pb, pc] = [0, 1, 2].map(k => c(u(`pal${k}`), s => L(s).shade.palette[k]));
    const additive = layer.blend === 'add' || layer.blend === 'screen';
    const accumulate = additive ? 'acc+=s;' : 'acc=acc*(1.-s.a)+s;';
    const withIdx = layer.fusion?.with ? scene.layers.findIndex(l => l.id === layer.fusion.with) : -1;
    const isLit = layer.shade.type === 'lit';
    const shadeCall = `${SHADE_FN[layer.shade.type]}(h,wp,cw,${pa},${pb},${pc},t,${isLit ? 'gI,gO,' : ''}${shadeArgs.join(',')})`;
    // spatial glow: integrate the light emitted along the whole outline (lit material, closed shapes)
    const perimFn = PERIM_FN[layer.shape.type];
    const perimTo = sp.morphTo ? PERIM_FN[sp.morphTo] : undefined;
    const perimCall = (u: string, i: string) => {
      const a = `${perimFn}(${u},${i},t${sp.shapeArgs.length ? ',' + sp.shapeArgs.join(',') : ''})`;
      return perimTo ? `mix(${a},${perimTo}(${u},${i},t${sp.morphArgs.length ? ',' + sp.morphArgs.join(',') : ''}),clamp(${sp.morphAmt},0.,1.))` : a;
    };
    const glowCode = (instExpr: (u: string) => string, cntExpr: string) => !isLit ? '' : !perimFn
      ? 'vec4 gI=vec4(0.),gO=vec4(0.);'
      : `vec4 gI=vec4(0.),gO=vec4(0.);
    { float GS=floor(${shadeArg.glowSamples}+.5);
      float ri=max(${shadeArg.inner},1e-3), ro=max(${shadeArg.outer},1e-3);
      // early out: beyond 3× the widest reach the kernel contributes ~nothing (huge win on small/repeated shapes)
      if(GS>.5 && h.sd*S<3.*max(ri,ro)){
        float cn=max(${cntExpr},1.), spi=max(GS/cn,1.);
        for(int k=0;k<96;k++){
          if(float(k)>=GS) break;
          float ug=(float(k)+.5)/GS*cn; float ii=floor(ug); float u=fract(ug);
          vec2 b=${perimCall('u', instExpr('ii'))};
          vec2 b2=${perimCall('u+1./spi', instExpr('ii'))};
          float ds=length(b2-b)*S;
          vec2 bw=go+sx_rot(gr)*((vec2(${sp.tx},${sp.ty})+sx_rot(${sp.rot})*((rpO+sx_rot(rpR)*b)*sc))*gs);
          vec4 L=sx_lights(bw,t);
          float em=pow(clamp(1.-exp(-L.a*1.1),0.,1.),1.7)*ds;
          ${withIdx >= 0 && withIdx !== idx ? `{ float S3,R3; float od=sx_hit${withIdx}(bw,t,px,go,gr,gs,S3,R3).sd*S3; float kk=max(${sp.fuseK},.004);
            em*=${sp.fuseOp}>1.5?smoothstep(kk,-kk,od):smoothstep(-kk,kk,od); }` : ''}
          vec2 dv=(p-b)*S; float d2=dot(dv,dv);
          float wi=em*exp(-d2/(2.*ri*ri))/(2.5066*ri), wo=em*exp(-d2/(2.*ro*ro))/(2.5066*ro);
          gI+=vec4(L.rgb*wi,wi); gO+=vec4(L.rgb*wo,wo);
        }
      }
    }`;
    const castsShadow = layer.shade.type === 'lit' && !additive;
    const shadowPre = castsShadow
      ? `  vec3 lc=sx_lightCenter(t);
  vec2 lcl=sx_rot(-${sp.rot})*((sx_rot(-gr)*(lc.xy-go)/gs)-vec2(${sp.tx},${sp.ty}))/sc;
  vec2 so=sx_rot(-rpR)*(-normalize(lcl+vec2(1e-4)))*${shadeArg.shadowDist}/S;\n`
      : '';
    const shadowOf = (i: string) => castsShadow
      ? `{ Hit hs=${sp.shapeCall(i, 'p-so')};
      float sa=${shadeArg.shadow}*(1.-smoothstep(-${shadeArg.shadowDist}*.5-.004,${shadeArg.shadowDist}*.9+.01,hs.sd*S))*hs.m;
      acc=acc*(1.-sa)+vec4(0.,0.,0.,sa); }`
      : '';
    const fuseWith = (hn: string) => withIdx >= 0 && withIdx !== idx
      ? `{ float S2,R2; Hit o=sx_hit${withIdx}(wp,t,px,go,gr,gs,S2,R2); ${hn}=sx_bool(${hn},sx_rebase(o,S2,R2,S,R),${sp.fuseK},lpx,${sp.fuseOp}); }`
      : '';
    const spectral = f(u('csp'), s => L(s).chroma?.spectral ?? 0, `${id}.chroma.spectral`);
    const shadeHit = (i: string) => `vec2 cw=wp-(sx_rot(R)*h.g)*h.sd*S;
    vec4 s=${shadeCall};
    if(s.a>.02){ sx_HN=h.n; sx_HT=h.t; }
    ${shape.instanced && i !== '0.' ? `if(${spectral}!=0.) s.rgb=max(sx_hue(s.rgb,${spectral}*TAU*${i}/max(${sp.shapeArgs[0]},1.)),0.);` : ''}
    ${accumulate}`;
    const hitAndShade = (i: string) => `${shadowOf(i)}
    Hit h=${sp.shapeCall(i)};
    ${fuseWith('h')}
    ${glowCode(() => i, '1.')}
    ${shadeHit(i)}`;
    const fusedCopies = shape.instanced && !!layer.fusion?.copies;
    const body = fusedCopies
      ? `${shadowPre}  {
    ${castsShadow ? `{ ${sp.unionInto('hs', 'p-so', sp.fuseK)}
      float sa=${shadeArg.shadow}*(1.-smoothstep(-${shadeArg.shadowDist}*.5-.004,${shadeArg.shadowDist}*.9+.01,hs.sd*S))*hs.m;
      acc=acc*(1.-sa)+vec4(0.,0.,0.,sa); }` : ''}
    ${sp.unionInto('h', 'p', sp.fuseK)}
    ${fuseWith('h')}
    ${glowCode(ii => ii, sp.shapeArgs[0])}
    ${shadeHit('0.')}
  }`
      : shape.instanced
        ? `${shadowPre}  for(int i=0;i<${sp.maxI};i++){
    if(float(i)>=${sp.shapeArgs[0]}) break;
    ${hitAndShade('float(i)')}
  }`
        : `${shadowPre}  {${hitAndShade('0.')}
  }`;
    const srcIdx = layer.mask?.source ? scene.layers.findIndex(l => l.id === layer.mask.source) : -1;
    const masking = srcIdx >= 0 && srcIdx !== idx
      ? `  { float S2,R2; float mk=sx_hit${srcIdx}(wp,t,px+${f(u('mf'), s => L(s).mask.feather, `${id}.mask.feather`)},go,gr,gs,S2,R2).cov;
    acc*=mix(mk,1.-mk,${f(u('mi'), s => (L(s).mask.invert ? 1 : 0))}); }`
      : '';
    // ---- influences: read what lies beneath and drive this layer with it
    const IF = infls(layer);
    // any layer drawn earlier can be read; one that is not (missing, or above this one) falls back to the layer below
    const fromIdx = (i: Influence) => {
      if (i.source !== 'layer' || !i.from) return -1;
      const j = scene.layers.findIndex(x => x.id === i.from);
      return j >= 0 && j < idx && scene.layers[j].visible ? j : -1;
    };
    const ivRaw = (i: Influence) => {
      const j = fromIdx(i);
      const src = i.source === 'scene' ? 'vec4(sx_COL,1.)' : j >= 0 ? `sx_LO[${j}]` : 'sx_IN';
      switch (i.channel) {
        case 'cobertura': return `clamp(${src}.a,0.,1.)`;
        case 'tono': return i.source === 'scene' ? 'fract(atan(sx_COL.g-sx_COL.b,sx_COL.r-sx_COL.g)/TAU+.5)' : j >= 0 ? `sx_LT[${j}]` : 'sx_INT';
        case 'relieve': return j >= 0 ? `length(sx_LN[${j}].xy)` : 'length(sx_INN.xy)';
        default: return `dot(${src}.rgb,vec3(.3,.59,.11))`;
      }
    };
    const ivExpr = (i: Influence) => {
      const m = Math.max(0, INFL_CURVES.indexOf(i.curve ?? 'lineal'));
      return m ? `sx_curve(${ivRaw(i)},${m}.)` : ivRaw(i);
    };
    const nrmOf = (i: Influence) => { const j = fromIdx(i); return j >= 0 ? `sx_LN[${j}].xy` : 'sx_INN.xy'; };
    const inflPre: string[] = [], inflPost: string[] = [], inflEnd: string[] = [];
    IF.forEach((inf, k) => {
      const A = f(u(`if${k}`), s => L(s).influences?.[k]?.amount ?? 0, `${id}.infl${k}.amount`);
      inflPre.push(`float iv${k}=${ivExpr(inf)}; float ia${k}=${A};`);
      switch (inf.target) {
        case 'time': inflPre.push(`t+=iv${k}*ia${k}*3.;`); break;
        case 'scale': inflPre.push(`gs*=max(1.+iv${k}*ia${k},.05);`); break;
        case 'tint': inflPre.push(`sx_TOFF+=iv${k}*ia${k};`); break;
        case 'param': inflPre.push(`sx_IV${k}=iv${k}*ia${k};`); break;
        case 'warp': inflPost.push(inf.channel === 'relieve'
          ? `p+=sx_rot(-R)*${nrmOf(inf)}*ia${k}*.15;`
          : `p+=vec2(cos(iv${k}*TAU*2.),sin(iv${k}*TAU*2.))*iv${k}*ia${k}*.15;`); break;
        // remap: what is beneath becomes this layer's coordinates (brightness → x, tone → y): new patterns
        case 'remap': { const j = fromIdx(inf); const lum = j >= 0 ? `dot(sx_LO[${j}].rgb,vec3(.3,.59,.11))` : 'dot(sx_IN.rgb,vec3(.3,.59,.11))', tone = j >= 0 ? `sx_LT[${j}]` : 'sx_INT';
          inflPost.push(`p=mix(p,p+(vec2(iv${k},${inf.channel === 'tono' ? lum : tone})-.5)*2.,clamp(abs(ia${k}),0.,2.))*(ia${k}<0.?vec2(-1.,1.):vec2(1.));`); break; }
        case 'mask': inflEnd.push(`acc*=ia${k}>=0.?mix(1.,clamp(iv${k},0.,1.),ia${k}):mix(1.,1.-clamp(iv${k},0.,1.),-ia${k});`); break;
      }
    });
    layerFns.push(`
// ${safeComment(layer.name)} — ${shape.label} · ${shade.label}
vec4 sx_layer${idx}(vec2 wp,float t,float px,vec2 go,float gr,float gs){
  ${inflPre.join('\n  ')}
  sx_HN=vec3(0.,0.,1.); sx_HT=0.;
  sx_PM=${f(u('cpm'), s => (L(s).color?.mode === 'cosine' ? 1 : 0))}; sx_PF=${f(u('cpf'), s => L(s).color?.freq ?? 1, `${id}.color.freq`)}; sx_PS=${f(u('cps'), s => L(s).color?.spread ?? 0.33, `${id}.color.spread`)};
${sp.code}
  ${inflPost.join('\n  ')}
  vec4 acc=vec4(0.);
${body}
${masking}
  ${inflEnd.join('\n  ')}
  sx_TOFF=0.;
  return acc;
}`);
    let fn = `sx_layer${idx}`;
    if (chromatic(layer)) {
      // chromatic aberration: R, G and B read the layer at slightly different scales around its origin
      const ca = f(u('cam'), s => L(s).chroma.amount, `${id}.chroma.amount`);
      layerFns.push(`
vec4 sx_layerC${idx}(vec2 wp,float t,float px,vec2 go,float gr,float gs){
  float e=${ca}*.08;
  vec4 r=sx_layer${idx}(wp,t,px,go,gr,gs*(1.+e)), g=sx_layer${idx}(wp,t,px,go,gr,gs), b=sx_layer${idx}(wp,t,px,go,gr,gs*(1.-e));
  return vec4(r.r,g.g,b.b,(r.a+g.a+b.a)/3.);
}`);
      fn = `sx_layerC${idx}`;
    }
    const op = f(u('op'), s => L(s).opacity, `${id}.opacity`);
    const publish = readByLayer.has(layer.id) ? ` sx_LO[${idx}]=L; sx_LN[${idx}]=sx_HN; sx_LT[${idx}]=sx_HT;` : '';
    const blend = {
      normal: `col=col*(1.-L.a*${op})+L.rgb*${op};`,
      add: `col+=L.rgb*${op};`,
      screen: `{ vec3 a=L.rgb*${op}; col=col+a-col*min(a,vec3(1.)); }`,
      multiply: `col=mix(col,col*(L.rgb/max(L.a,1e-4)),clamp(L.a*${op},0.,1.));`,
    }[layer.blend];
    if (!stacked(layer)) {
      layerCall.set(layer.id, (go, gr, gs) => `{ vec4 L=${fn}(p,t,px,${go},${gr},${gs}); ${blend} sx_IN=L; sx_INN=sx_HN; sx_INT=sx_HT; sx_COL=col;${publish} }`);
    } else {
      // stack of glow sheets, drawn back to front; the front sheet (0) is the layer itself
      const ST = (k: keyof Layer['stack']) => f(u(`st${k}`), s => L(s).stack[k], `${id}.stack.${k}`);
      layerCall.set(layer.id, (go, gr, gs) => `for(int sh=${MAX_SHEETS - 1};sh>=0;sh--){
    float fs=float(sh); if(fs>=floor(${ST('count')}+.5)) continue;
    vec2 sgo=${go}+sx_rot(${gr})*(vec2(${ST('dx')},${ST('dy')})*fs)*${gs};
    vec4 L=${fn}(p,t,px,sgo,${gr}+${ST('rotate')}*fs,${gs}*pow(${ST('scale')},fs));
    L.rgb=sx_hue(L.rgb,${ST('hue')}*fs);
    float ir=${ST('irid')};
    if(ir>0.) L.rgb=mix(L.rgb,L.rgb*sx_film(dot(p,vec2(.8,.45))*${ST('iridScale')}*.25+fs*.17+t*${ST('iridSpeed')})*1.9,ir);
    L*=pow(${ST('fade')},fs);
    ${blend}
    sx_IN=L; sx_INN=sx_HN; sx_INT=sx_HT; sx_COL=col;${publish}
  }`);
    }
  });

  /* symbols: a symbol is drawn where its lowest layer sits in the stack, all its layers per instance */
  const calls: string[] = [];
  const emitted = new Set<string>();
  for (const layer of scene.layers) {
    if (!layer.visible || !layerCall.has(layer.id)) continue;
    const gi = layer.group ? scene.groups.findIndex(g => g.id === layer.group) : -1;
    if (gi < 0) { calls.push(`  ${layerCall.get(layer.id)!('vec2(0.)', '0.', '1.')}`); continue; }
    const g = scene.groups[gi];
    if (emitted.has(g.id)) continue;
    emitted.add(g.id);
    const G = (k: 'x' | 'y' | 'rotation' | 'scale' | 'spin' | 'count' | 'spacing' | 'scaleStep', short: string) =>
      f(`u_g${gi}_${short}`, s => s.groups[gi][k], `${g.id}.${k}`);
    const members = scene.layers.filter(l => l.group === g.id && l.visible && layerCall.has(l.id));
    const count = G('count', 'n');
    const place = g.mode === 'radial'
      ? `vec2 go=vec2(${G('x', 'x')},${G('y', 'y')}); float gr=${G('rotation', 'r')}+t*${G('spin', 'sp')}+fk*TAU/max(${count},1.);`
      : `float gr=${G('rotation', 'r')}+t*${G('spin', 'sp')}; vec2 go=vec2(${G('x', 'x')},${G('y', 'y')})+sx_rot(${G('rotation', 'r')})*vec2((fk-(max(${count},1.)-1.)*.5)*${G('spacing', 'gap')},0.);`;
    calls.push(`  // symbol "${safeComment(g.name)}"
  for(int k=0;k<${MAX_REPEAT};k++){
    float fk=float(k);
    if(fk>=floor(${count}+.5)) break;
    ${place}
    float gs=${G('scale', 's')}*pow(${G('scaleStep', 'ss')},fk);
${members.map(m => `    ${layerCall.get(m.id)!('go', 'gr', 'gs')}`).join('\n')}
  }`);
  }

  /* finish --------------------------------------------------------------------------------- */
  const F = (k: keyof Scene['finish']) => f(`u_fin_${k}`, s => s.finish[k] ?? 0, `finish.${k}`);
  const TM = f('u_fin_tmm', s => s.finish.tonemapMode ?? 0);
  const finish = `
vec3 sx_finish(vec3 c,vec2 fc){
  c*=${F('exposure')};
  vec3 tm;
  float m=${TM};
  if(m<.5) tm=c*(1.+c/4.)/(1.+c);                                        // soft roll-off
  else if(m<1.5) tm=clamp(c*(2.51*c+.03)/(c*(2.43*c+.59)+.14),0.,1.);    // ACES (Narkowicz)
  else if(m<2.5){ vec3 e2=exp(-2.*c); tm=(1.-e2)/(1.+e2); }              // tanh
  else tm=1.-exp(-c);                                                    // exponential
  c=mix(min(c,vec3(1.)),tm,${F('tonemap')});
  c=pow(max(c,0.),vec3(1./(1.+1.2*clamp(${F('linear')},0.,1.))));
  c=(c-.5)*${F('contrast')}+.5;
  float l=dot(c,vec3(.2126,.7152,.0722));
  c=mix(vec3(l),c,${F('saturation')});
  vec2 uv=fc/iResolution.xy-.5;
  c*=1.-${F('vignette')}*dot(uv,uv)*1.8;
  c+=(sx_hash(fc+fract(iTime*7.)*91.)-.5)*(${F('grain')}*.12+1.5/255.);
  return clamp(c,0.,1.);
}`;
  // global speed is never animated (it defines the clock the animations run on)
  const speed = mode === 'export' ? num(scene.speed) : uni('u_speed', 'f', s => s.speed);

  const pkVec = Math.max(1, Math.ceil(nf / 4)), pcVec = Math.max(1, nc);
  const decls = mode === 'runtime' ? `uniform vec4 u_pk[${pkVec}];\nuniform vec3 u_pc[${pcVec}];` : '';
  const visible = scene.layers.filter(l => l.visible || hitSources.has(l.id));
  const usedTypes = new Set(visible.flatMap(l => l.morph?.to ? [l.shape.type, l.morph.to] : [l.shape.type]));
  // Viaje fractal reuses the 3D helpers (rotations, rounded box, dice) of Volumen 3D: emit those first
  // Tejido 2D reuses the subdivision/box helpers of Viaje fractal, which in turn reuses Volumen 3D
  const needAccum = usedTypes.has('accum') || usedTypes.has('weave');
  const shapeTypes = new Set<string>([...(needAccum ? ['volume', 'accum'] : usedTypes.has('forma') ? ['volume'] : []), ...usedTypes]) as Set<typeof scene.layers[number]['shape']['type']>;

  const source = `// Shadex 0.2 — "${safeComment(scene.name)}"
// Generated shader. Shadertoy-compatible: paste into the Image tab.
${decls}
float sx_T; // scene time, drives ping-pong animations
float sx_D; // distance of the nearest traced surface (depth of field reads it)
${GLSL_COMMON}
${readByLayer.size ? `vec4 sx_LO[${scene.layers.length}]; vec3 sx_LN[${scene.layers.length}]; float sx_LT[${scene.layers.length}];` : ''}
${background}
${lights}
${[...shapeTypes].map(t => GLSL_SHAPES[t]).join('\n')}
${[...new Set(visible.filter(l => l.shape.type === 'escena').flatMap(l => escenaLibraries(l.shape.params)))].sort().map(k => ESCENA_LIBRARY[k]).join('\n')}
${[...new Set(visible.flatMap(l => (l.shape.type === 'forma' || l.morph?.to === 'forma' ? [formaText(l)] : [])))].map(x => formaFunction(x).code).join('\n')}
${[...new Map(visible.filter(l => l.shape.type === 'escena').map(l => [escenaOf(l).name, escenaOf(l).code])).values()].join('\n')}
${[...shapeTypes].map(t => GLSL_PERIM[t] ?? '').join('\n')}
${[...new Set(scene.layers.filter(l => l.visible).map(l => GLSL_SHADES[l.shade.type]))].join('\n')}
${hitFns.join('\n')}
${layerFns.join('\n')}
${finish}
void mainImage(out vec4 fragColor,in vec2 fragCoord){
  vec2 p=(fragCoord-.5*iResolution.xy)/iResolution.y;
  float t=iTime*${speed};
  sx_T=t; sx_D=1e3;
  float px=1.25/iResolution.y;
  vec3 col=sx_background(p,t);
${readByLayer.size ? `  for(int k=0;k<${scene.layers.length};k++){ sx_LO[k]=vec4(0.); sx_LN[k]=vec3(0.,0.,1.); sx_LT[k]=0.; }` : ''}
${calls.join('\n')}
  fragColor=vec4(sx_finish(col,fragCoord),${postOn(scene.finish) ? 'clamp(sx_D/20.,0.,1.)' : '1.'});
}
`;
  return { source, uniforms, floats: nf, colors: nc, vectors: mode === 'runtime' ? pkVec + pcVec : 0, key: structureKey(scene) };
}
