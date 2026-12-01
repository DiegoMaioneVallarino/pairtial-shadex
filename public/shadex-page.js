(()=>{var Oe=["linear","smooth","apple","spring","bounce"],he=8,me=8,ze=12,ue=()=>({twist:0,twistRadius:0.5,bend:0,wave:0,waveFreq:6,waveSpeed:1,pinch:0}),ge=()=>({source:null,invert:!1,feather:0}),be=()=>({to:null,params:{},amount:0}),xe=()=>({copies:!1,with:null,smooth:0.08});function Ge(e){e.lights??=[];for(let a of e.lights)a.role??="both";e.field=Object.assign({warp:0,detail:0,speed:1},e.field),e.groups??=[],e.anims??={};for(let a of e.layers){if(a.deform={...ue(),...a.deform},a.mask={...ge(),...a.mask},a.morph={...be(),...a.morph},a.fusion={...xe(),...a.fusion},a.group===void 0)a.group=null;if(a.group&&!e.groups.some((s)=>s.id===a.group))a.group=null}e.finish.linear??=1;for(let a of Object.values(e.anims))a.ease??="linear",a.hold??=0;return e}var lt=0,oe=()=>`L${Date.now().toString(36).slice(-4)}${(lt++).toString(36)}`;var o=(e,a,s,r,i,l=0.01,m={})=>({key:e,label:a,min:s,max:r,step:l,default:i,...m}),D={circle:{label:"Círculo",hint:"Disco plano 2D: la luz le da volumen",instanced:!1,params:[o("radius","Radio",0.03,0.9,0.32,0.005,{safe:[0.2,0.42]})]},box:{label:"Rectángulo",hint:"Rectángulo con esquinas redondeadas: tarjetas, botones, paneles",instanced:!1,params:[o("width","Ancho",0.02,1.6,0.5,0.005,{safe:[0.3,0.7]}),o("height","Alto",0.02,1,0.32,0.005,{safe:[0.2,0.45]}),o("corner","Esquinas",0,0.5,0.08,0.005,{safe:[0.03,0.15]})]},polygon:{label:"Polígono",hint:"Triángulo, rombo, hexágono… con esquinas suaves",instanced:!1,params:[o("sides","Lados",3,12,4,1,{int:!0,safe:[3,8]}),o("radius","Tamaño",0.03,0.9,0.34,0.005,{safe:[0.22,0.42]}),o("roundness","Redondeo",0,0.3,0.04,0.005,{safe:[0,0.1]})]},ribbon:{label:"Cinta",hint:"Bandas onduladas que se tuercen: seda, luz, aurora",instanced:!0,params:[o("count","Cantidad",1,8,3,1,{int:!0,safe:[1,5]}),o("width","Grosor",0.005,0.5,0.08,0.005,{safe:[0.02,0.22]}),o("frequency","Ondulación",0.1,6,1.6,0.05,{safe:[0.6,3]}),o("amplitude","Altura de onda",0,0.8,0.18,0.01,{safe:[0.05,0.35]}),o("spread","Separación",0,0.5,0.07,0.005,{safe:[0.01,0.15]}),o("twist","Torsión",0,1,0.6,0.01),o("speed","Velocidad",0,2,0.25,0.01,{safe:[0.05,0.5]}),o("seed","Variante",0,100,1,1,{int:!0})]},arc:{label:"Arco",hint:"Anillos y estelas de luz alrededor de un centro",instanced:!0,params:[o("count","Cantidad",1,8,3,1,{int:!0,safe:[1,5]}),o("radius","Radio",0.05,1.5,0.45,0.01,{safe:[0.25,0.8]}),o("thickness","Grosor",0.001,0.2,0.012,0.001,{safe:[0.004,0.04]}),o("spacing","Separación",0,0.4,0.06,0.005,{safe:[0.02,0.15]}),o("length","Longitud",0.05,1,0.55,0.01,{safe:[0.25,0.9]}),o("speed","Giro",-2,2,0.08,0.01,{safe:[-0.3,0.3]}),o("seed","Variante",0,100,3,1,{int:!0})]},orb:{label:"Esfera",hint:"Esferas con volumen: vidrio, perlas, burbujas",instanced:!0,params:[o("count","Cantidad",1,6,3,1,{int:!0,safe:[1,4]}),o("radius","Tamaño",0.03,0.8,0.24,0.01,{safe:[0.12,0.35]}),o("spacing","Separación",0,0.8,0.3,0.01,{safe:[0.15,0.4]}),o("falloff","Reducción",0.4,1.3,0.82,0.01,{safe:[0.6,1]}),o("float","Flotación",0,0.15,0.02,0.005,{safe:[0,0.05]}),o("speed","Velocidad",0,2,0.4,0.01,{safe:[0.1,0.8]})]},blob:{label:"Gota",hint:"Forma orgánica que respira",instanced:!1,params:[o("radius","Tamaño",0.05,0.9,0.3,0.01,{safe:[0.15,0.45]}),o("wobble","Deformación",0,0.6,0.18,0.01,{safe:[0.05,0.3]}),o("lobes","Lóbulos",1,8,3,1,{int:!0,safe:[2,5]}),o("speed","Velocidad",0,2,0.35,0.01,{safe:[0.1,0.7]})]},particles:{label:"Partículas",hint:"Polvo de estrellas y destellos",instanced:!1,params:[o("density","Densidad",4,120,40,1,{int:!0,safe:[20,70]}),o("size","Tamaño",0.1,4,1,0.05,{safe:[0.5,1.5]}),o("amount","Cantidad",0,1,0.35,0.01,{safe:[0.15,0.5]}),o("twinkle","Destello",0,1,0.6,0.01),o("speed","Deriva",0,1,0.05,0.01,{safe:[0,0.15]}),o("seed","Variante",0,100,5,1,{int:!0})]}},J=o("flow","Flujo de color",0,1,0.08,0.01,{safe:[0,0.2]}),Y={lit:{label:"Luz espacial",hint:"La forma lee las luces de la escena: el borde se enciende donde llega la luz y su resplandor se esparce dentro y fuera como en una superficie real",params:[{...J,group:"Superficie"},o("opacity","Opacidad del cuerpo",0,1,1,0.01,{safe:[0.7,1],group:"Superficie"}),o("surface","Reflectancia superficial",0,3,0.9,0.01,{safe:[0.5,1.4],group:"Superficie"}),o("ambient","Luz ambiente",0,1,0.2,0.01,{safe:[0.1,0.35],group:"Superficie"}),o("lightTint","Color de las luces en la superficie",0,2,0.35,0.01,{safe:[0.2,0.8],group:"Superficie"}),o("bevel","Tamaño del bisel",0,0.3,0.06,0.002,{safe:[0.02,0.12],group:"Bisel y relieve"}),o("depth","Profundidad",0,4,1.2,0.01,{safe:[0.6,2],group:"Bisel y relieve"}),o("volume","Volumen esférico",0,1,0.3,0.01,{safe:[0,0.8],group:"Bisel y relieve"}),o("texture","Textura",0,2,0,0.01,{safe:[0,0.5],group:"Bisel y relieve"}),o("texScale","Escala de textura",1,80,18,0.5,{safe:[8,40],group:"Bisel y relieve"}),o("specular","Brillo especular",0,3,0.9,0.01,{safe:[0.4,1.4],group:"Bisel y relieve"}),o("gloss","Pulido",2,128,28,1,{safe:[12,60],group:"Bisel y relieve"}),o("edge","Reflectancia de borde",0,3,1,0.01,{safe:[0.6,1.6],group:"Borde"}),o("edgeWidth","Grosor de borde",0.001,0.1,0.012,0.001,{safe:[0.005,0.025],group:"Borde"}),o("rimVar","Grosor irregular",0,1,0.4,0.01,{safe:[0.2,0.8],group:"Borde"}),o("rimHot","Núcleo blanco del borde",0,2,0.6,0.01,{safe:[0.3,1],group:"Borde"}),o("bands","Ciclos en el borde",0,16,0,1,{int:!0,safe:[0,0],group:"Borde"}),o("glowSamples","Calidad del resplandor (0 = rápido)",0,96,40,8,{int:!0,safe:[32,48],group:"Resplandor espacial"}),o("glowInner","Resplandor interior",0,4,1,0.01,{safe:[0.6,1.6],group:"Resplandor espacial"}),o("inner","Alcance interior",0.005,0.6,0.12,0.005,{safe:[0.08,0.2],group:"Resplandor espacial"}),o("glowOuter","Resplandor exterior",0,4,1.2,0.01,{safe:[0.8,2],group:"Resplandor espacial"}),o("outer","Alcance exterior",0.005,0.8,0.16,0.005,{safe:[0.1,0.25],group:"Resplandor espacial"}),o("emission","Emisión (modo rápido)",0,3,0.85,0.01,{safe:[0.5,1.3],group:"Resplandor espacial"}),o("bounce","Rebote al fondo (modo rápido)",0,2,0.5,0.01,{safe:[0.2,0.9],group:"Resplandor espacial"}),o("shadow","Sombra proyectada",0,1,0.35,0.01,{safe:[0.15,0.6],group:"Sombra"}),o("shadowDist","Distancia de sombra",0,0.3,0.05,0.002,{safe:[0.02,0.1],group:"Sombra"})]},glow:{label:"Luz",hint:"Emite luz: núcleo brillante y halo suave",params:[J,o("intensity","Intensidad",0,4,1.2,0.01,{safe:[0.7,2]}),o("core","Núcleo",0,3,1,0.01,{safe:[0.4,1.6]}),o("fill","Relleno",0,1,0.3,0.01,{safe:[0.05,0.5]}),o("halo","Halo",0,2,0.5,0.01,{safe:[0.2,0.9]}),o("edge","Borde",0,2,0.6,0.01,{safe:[0.2,1.2]})]},silk:{label:"Seda",hint:"Superficie satinada con sombra y brillo",params:[J,o("light","Dirección de luz",0,6.283,0.9,0.01,{angle:!0}),o("sheen","Brillo",0,3,1,0.01,{safe:[0.4,1.6]}),o("gloss","Pulido",2,96,18,1,{safe:[8,40]}),o("shadow","Sombra",0,1,0.55,0.01,{safe:[0.3,0.8]}),o("rim","Borde",0,2,0.5,0.01,{safe:[0.2,1]}),o("opacity","Opacidad",0,1,1,0.01,{safe:[0.7,1]})]},glass:{label:"Vidrio",hint:"Refracta el fondo, refleja el entorno, brillo especular",params:[J,o("transparency","Transparencia",0,1,0.75,0.01,{safe:[0.5,0.95]}),o("refraction","Refracción",0,0.4,0.1,0.005,{safe:[0.04,0.2]}),o("fresnel","Reflejo de borde",0,3,1.2,0.01,{safe:[0.7,1.8]}),o("highlight","Brillo especular",0,3,1,0.01,{safe:[0.5,1.5]}),o("iridescence","Iridiscencia",0,1,0.15,0.01,{safe:[0,0.6]}),o("tint","Tinte",0,1,0.3,0.01,{safe:[0.1,0.6]})]},solid:{label:"Sólido",hint:"Relleno plano con volumen sutil",params:[J,o("shading","Volumen",0,1,0.35,0.01),o("sheen","Brillo",0,2,0.3,0.01,{safe:[0,0.8]}),o("opacity","Opacidad",0,1,1,0.01,{safe:[0.6,1]})]}},we=(e)=>Object.fromEntries(e.map((a)=>[a.key,a.default])),Be=`
#define PI 3.14159265359
#define TAU 6.28318530718
struct Hit { float cov; float dc; float w; float v; float t; vec3 n; float m; float sd; vec2 g; };
// sd: signed distance to the outline (<0 inside) · g: unit direction away from the outline


float sx_hash(vec2 p){ vec3 p3=fract(vec3(p.xyx)*.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
vec2 sx_hash2(vec2 p){ vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); p3+=dot(p3,p3.yzx+33.33); return fract((p3.xx+p3.yz)*p3.zy); }
float sx_noise(vec2 p){ vec2 i=floor(p),f=fract(p); vec2 u=f*f*(3.-2.*f);
  return mix(mix(sx_hash(i),sx_hash(i+vec2(1,0)),u.x),mix(sx_hash(i+vec2(0,1)),sx_hash(i+vec2(1,1)),u.x),u.y); }
vec2 sx_warp(vec2 p,float amt,float sc,float sp,float t){
  if(amt<=0.) return p;
  vec2 q=p*sc;
  vec2 o=vec2(sx_noise(q+vec2(0.,t*sp))+.5*sx_noise(q*2.03+vec2(3.1,-t*sp*1.3)),
              sx_noise(q+vec2(5.2,1.3)-t*sp*.8)+.5*sx_noise(q*1.97+vec2(-1.7,t*sp)))/1.5-.5;
  return p+amt*o*2.;
}
mat2 sx_rot(float a){ float c=cos(a),s=sin(a); return mat2(c,s,-s,c); }
// Distort filters, in layer space: swirl (twist), bend, wave, inflate/pinch
vec2 sx_deform(vec2 p,float t,float tw,float twr,float bend,float wv,float wf,float ws,float pinch){
  if(tw!=0.){ float r=length(p); float k=max(0.,1.-r/max(twr,.01)); p=sx_rot(-tw*k*k)*p; }
  if(bend!=0.) p.y-=bend*p.x*p.x;
  if(wv!=0.) p.y+=wv*sin(p.x*wf+t*ws);
  if(pinch!=0.){ float r=length(p); p*=pow(max(r,1e-4)/.4,clamp(pinch,-.9,.9)); }
  return p;
}
// Easing (0 linear · 1 smooth · 2 apple: quint in-out · 3 spring: overshoot · 4 bounce)
float sx_ease(float x,float m){
  if(m<.5) return x;
  if(m<1.5) return x*x*(3.-2.*x);
  if(m<2.5) return x<.5?16.*x*x*x*x*x:1.-pow(-2.*x+2.,5.)*.5;
  if(m<3.5) return 1.-exp(-6.*x)*cos(9.*x)*(1.-x);
  float n=7.5625,d=2.75;
  if(x<1./d) return n*x*x;
  if(x<2./d){ x-=1.5/d; return n*x*x+.75; }
  if(x<2.5/d){ x-=2.25/d; return n*x*x+.9375; }
  x-=2.625/d; return n*x*x+.984375;
}
// Ping-pong 0→1→0 (period 2) with easing on each stretch and a rest at both ends
float sx_anim(float ph,float hold,float m){
  float c=fract(ph*.5)*2.;
  bool up=c<1.;
  float x=up?c:c-1.;
  x=clamp((x-hold*.5)/max(1.-hold,1e-3),0.,1.);
  float e=sx_ease(x,m);
  return up?e:1.-e;
}
// Smooth union of two outlines (liquid merge). k=0 → plain union.
Hit sx_smin(Hit a,Hit b,float k,float px){
  if(k<=1e-5){ if(a.sd<=b.sd) return a; return b; }
  float hh=clamp(.5+.5*(b.sd-a.sd)/k,0.,1.);
  Hit r;
  r.sd=mix(b.sd,a.sd,hh)-k*hh*(1.-hh);
  r.g=normalize(mix(b.g,a.g,hh)+1e-6);
  r.n=normalize(mix(b.n,a.n,hh)+vec3(0.,0.,1e-4));
  r.t=mix(b.t,a.t,hh); r.w=mix(b.w,a.w,hh); r.v=mix(b.v,a.v,hh); r.m=max(mix(b.m,a.m,hh),max(a.m,b.m)*step(r.sd,0.));
  r.dc=max(r.sd+r.w,0.);
  r.cov=1.-smoothstep(-px,px,r.sd);
  return r;
}
// Morph: blend two outlines of the same point
Hit sx_morph(Hit a,Hit b,float k,float px){
  k=clamp(k,0.,1.);
  if(k<=0.) return a;
  Hit r;
  r.sd=mix(a.sd,b.sd,k);
  r.g=normalize(mix(a.g,b.g,k)+1e-6);
  r.n=normalize(mix(a.n,b.n,k)+vec3(0.,0.,1e-4));
  r.t=mix(a.t,b.t,k); r.w=mix(a.w,b.w,k); r.v=mix(a.v,b.v,k); r.m=mix(a.m,b.m,k);
  r.dc=mix(a.dc,b.dc,k);
  r.cov=1.-smoothstep(-px,px,r.sd);
  return r;
}
// Express a hit from another layer (scale S2, rotation R2) in this layer's units (S, R)
Hit sx_rebase(Hit o,float S2,float R2,float S,float R){
  float k=S2/max(S,1e-4);
  o.sd*=k; o.dc*=k; o.w*=k;
  mat2 m=sx_rot(R2-R);
  o.g=m*o.g; o.n.xy=m*o.n.xy;
  return o;
}
vec3 sx_lin(vec3 c){ return pow(c,vec3(2.2)); }
float sx_pp(float t){ return 1.-abs(fract(t*.5)*2.-1.); } // ping-pong 0..1..0
vec3 sx_pal(vec3 a,vec3 b,vec3 c,float t){ t=sx_pp(t); t=t*t*(3.-2.*t); return t<.5?mix(a,b,t*2.):mix(b,c,t*2.-1.); }
`,ve=(e)=>`
  Hit h;
  h.sd=sd; h.g=g; h.cov=${e};
  h.dc=abs(sd); h.w=.004; h.v=clamp(-sd/.1,0.,1.);
  h.n=vec3(0.,0.,1.); h.m=1.;`,Ve={circle:`
Hit shapeCircle(vec2 p,float i,float t,float px,float radius){
  float l=length(p);
  float sd=l-radius; vec2 g=p/max(l,1e-5);${ve("1.-smoothstep(-px,px,sd)")}
  h.t=.5-.5*p.y/radius;
  return h;
}`,box:`
float sx_sdBox(vec2 p,vec2 b,float r){ r=min(r,min(b.x,b.y)); vec2 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
Hit shapeBox(vec2 p,float i,float t,float px,float wd,float ht,float corner){
  vec2 b=vec2(wd,ht)*.5;
  float sd=sx_sdBox(p,b,corner);
  float e=.0015;
  vec2 g=normalize(vec2(sx_sdBox(p+vec2(e,0.),b,corner)-sx_sdBox(p-vec2(e,0.),b,corner),
                        sx_sdBox(p+vec2(0.,e),b,corner)-sx_sdBox(p-vec2(0.,e),b,corner))+1e-6);${ve("1.-smoothstep(-px,px,sd)")}
  h.t=.5-.5*p.y/max(b.y,1e-3);
  return h;
}`,polygon:`
float sx_sdPoly(vec2 p,float r,float n,float rr){
  float an=PI/n; vec2 acs=vec2(cos(an),sin(an));
  r=max(r-rr,.001);
  float bn=mod(atan(p.x,p.y),2.*an)-an;
  p=length(p)*vec2(cos(bn),abs(sin(bn)));
  p-=r*acs; p.y+=clamp(-p.y,0.,r*acs.y);
  return length(p)*sign(p.x)-rr;
}
Hit shapePolygon(vec2 p,float i,float t,float px,float sides,float radius,float roundness){
  float n=max(3.,floor(sides+.5));
  float sd=sx_sdPoly(p,radius,n,roundness);
  float e=.0015;
  vec2 g=normalize(vec2(sx_sdPoly(p+vec2(e,0.),radius,n,roundness)-sx_sdPoly(p-vec2(e,0.),radius,n,roundness),
                        sx_sdPoly(p+vec2(0.,e),radius,n,roundness)-sx_sdPoly(p-vec2(0.,e),radius,n,roundness))+1e-6);${ve("1.-smoothstep(-px,px,sd)")}
  h.t=.5-.5*p.y/radius;
  return h;
}`,ribbon:`
Hit shapeRibbon(vec2 p,float i,float t,float px,float cnt,float width,float freq,float amp,float spread,float twist,float speed,float seed){
  float o=(i-(cnt-1.)*.5)*spread;
  float ph=seed*1.37+i*.83;
  float a1=freq*p.x+ph+t*speed, a2=freq*1.73*p.x-ph*.7-t*speed*.63;
  float y=amp*(sin(a1)+.35*sin(a2))+o*(1.+.25*sin(p.x*1.3+ph));
  float dy=amp*freq*(cos(a1)+.35*1.73*cos(a2));
  float ta=freq*.55*p.x+ph*1.3+t*speed*.45;
  float ct=cos(ta), st=sin(ta);
  float w=width*mix(1.,.08+.92*abs(ct),twist);
  float d=(p.y-y)/sqrt(1.+dy*dy);
  Hit h;
  h.dc=abs(d); h.w=w; h.v=clamp(d/max(w,1e-4),-1.,1.);
  h.cov=1.-smoothstep(w-px,w+px,abs(d));
  h.t=.15+.7*(.5+.5*sin(p.x*.8+ph+t*speed*.3))+(cnt>1.?(i/(cnt-1.)-.5)*.3:0.);
  h.n=normalize(vec3(-dy*.35, st*twist+h.v*.75, abs(ct)*twist+(1.-twist)+.12));
  h.m=1.;
  h.sd=abs(d)-w; h.g=(d<0.?-1.:1.)*vec2(-dy,1.)/sqrt(1.+dy*dy);
  return h;
}`,arc:`
Hit shapeArc(vec2 p,float i,float t,float px,float cnt,float radius,float th,float spacing,float len,float speed,float seed){
  float r=radius+i*spacing;
  float ang=fract((atan(p.y,p.x)+PI)/TAU - t*speed*(1.+i*.37)*.15 + sx_hash(vec2(seed,i))+i*.21);
  float u=clamp(ang/max(len,.001),0.,1.);
  float taper=ang<len?pow(sin(PI*u),.7):0.;
  float l=length(p);
  float w=th*taper;
  Hit h;
  h.dc=abs(l-r); h.w=max(w,1e-5);
  h.v=clamp((l-r)/max(w,1e-4),-1.,1.);
  h.cov=(1.-smoothstep(w-px,w+px,abs(l-r)))*step(.001,taper);
  h.t=u;
  vec2 dir=p/max(l,1e-4);
  h.n=normalize(vec3(dir*h.v*.85, sqrt(max(0.,1.-h.v*h.v))+.1));
  h.m=taper;
  h.sd=abs(l-r)-w; h.g=(l<r?-1.:1.)*dir;
  return h;
}`,orb:`
Hit shapeOrb(vec2 p,float i,float t,float px,float cnt,float radius,float spacing,float falloff,float flt,float speed){
  float k=i-(cnt-1.)*.5;
  float r=radius*pow(falloff,abs(k)+i*.15);
  vec2 c=vec2(k*spacing, sin(t*speed+i*1.7)*flt+ cos(i*2.3)*spacing*.12);
  vec2 q=(p-c)/r;
  float l=length(q);
  Hit h;
  h.dc=abs(l-1.)*r; h.w=r*.035; h.v=l;
  h.cov=1.-smoothstep(1.-px/r,1.+px/r,l);
  h.t=.5-.5*q.y;
  h.n=vec3(q*min(1.,1./max(l,1e-4)), sqrt(max(0.,1.-l*l)));
  h.m=1.;
  h.sd=(l-1.)*r; h.g=q/max(l,1e-5);
  return h;
}`,blob:`
Hit shapeBlob(vec2 p,float i,float t,float px,float radius,float wobble,float lobes,float speed){
  float a=atan(p.y,p.x);
  float def=1.+wobble*(.6*sin(lobes*a+t*speed*1.3)+.4*(sx_noise(vec2(a*1.5+t*speed*.4, t*speed*.3))*2.-1.));
  float r=radius*def;
  float l=length(p)/r;
  Hit h;
  h.dc=abs(l-1.)*r; h.w=r*.035; h.v=l;
  h.cov=1.-smoothstep(1.-px/r,1.+px/r,l);
  h.t=.5-.5*p.y/r;
  vec2 q=p/r;
  h.n=vec3(q*min(1.,1./max(l,1e-4)), sqrt(max(0.,1.-l*l)));
  h.m=1.;
  h.sd=(l-1.)*r; h.g=p/max(length(p),1e-5);
  return h;
}`,particles:`
Hit shapeParticles(vec2 p,float i,float t,float px,float density,float size,float amount,float twinkle,float speed,float seed){
  vec2 g=p*density+vec2(t*speed*density*.2,0.);
  vec2 cell=floor(g);
  vec2 rnd=sx_hash2(cell+seed*7.13);
  vec2 f=fract(g)-.5-(rnd-.5)*.7;
  float on=step(1.-amount,sx_hash(cell*1.37+seed));
  float dd=length(f)/density;
  float w=size*.0018*(.35+rnd.x*1.3);
  float tw=mix(1.,.5+.5*sin(t*4.+rnd.y*40.),twinkle);
  Hit h;
  h.dc=dd; h.w=w; h.v=clamp(dd/max(w,1e-5),0.,1.);
  h.cov=(1.-smoothstep(w-px,w+px,dd))*on;
  h.t=rnd.y;
  h.n=vec3(0.,0.,1.);
  float win=1.-smoothstep(.12,.42,length(f));
  h.m=on*tw*win;
  h.sd=dd-w; h.g=f/max(length(f),1e-5);
  return h;
}`},We={lit:`
vec4 shadeLit(Hit h,vec2 wp,vec2 cw,vec3 pa,vec3 pb,vec3 pc,float t,vec4 gI,vec4 gO,
  float flow,float opacity,float surface,float ambient,float lightTint,float bevel,float depth,float volume,float tex,float texScale,
  float specular,float gloss,float edge,float edgeW,float rimVar,float rimHot,float bands,
  float glowSamples,float glowInner,float inner,float glowOuter,float outer,float emission,float bounce,
  float shadowAmt,float shadowDist){
  float sd=h.sd;
  vec4 Lc=sx_lights(cw,t);        // rim/edge field at the nearest outline point
  vec4 Lp=sx_lightsS(wp,t);       // surface field at this pixel (includes interior foci)
  float s=atan(h.g.y,h.g.x);
  float nb=floor(bands+.5);
  float wave=nb>0.?.55+.45*(.72*cos(nb*s+t*.6)+.28*cos(2.*nb*s-.7+t*.4)):1.;
  float power=(1.-exp(-Lc.a*1.1))*1.15*wave;
  float din=max(-sd,0.);
  // normal: shape normal → optional dome → bevel → texture
  vec3 n=normalize(h.n+vec3(h.g*volume*(1.-smoothstep(0.,.35,din))*1.2,0.));
  if(bevel>0.){ float x=clamp(din/bevel,0.,1.); float dh=6.*x*(1.-x); n=normalize(n+vec3(h.g*dh*depth*.5,0.)); }
  if(tex>0.){
    vec2 q=wp*texScale; float e=.35; float n0=sx_noise(q)+.5*sx_noise(q*2.1);
    vec2 gr=vec2(sx_noise(q+vec2(e,0.))+.5*sx_noise((q+vec2(e,0.))*2.1)-n0, sx_noise(q+vec2(0.,e))+.5*sx_noise((q+vec2(0.,e))*2.1)-n0)/e;
    n=normalize(n+vec3(-gr*tex*.35,0.));
  }
  vec3 dif,spc; sx_litLights(wp,n,gloss,t,dif,spc);
  // body: palette driven by light reaching the point + the lights' own colours (interior foci)
  float k=clamp(Lp.a*surface,0.,1.);
  vec3 pal=sx_pal(pa,pb,pc,k*.92+t*flow);
  vec3 body=mix(pa*.35,pal,clamp(ambient+k,0.,1.))*(ambient+dif*1.1)+Lp.rgb*Lp.a*surface*lightTint+spc*specular;
  // rim: colour ramp dark → mid → highlight by received light, white-hot core, irregular thickness
  float rimL=clamp(power,0.,1.);
  vec3 rimCol=sx_pal(pa,pb,pc,pow(rimL,.75))*(.35+.65*rimL)+vec3(.55,.9,1.)*mix(vec3(1.),pc,.5)*pow(rimL,3.)*rimHot;
  float thick=edgeW*max(.15,1.+rimVar*(sx_noise(cw*9.+vec2(t*.12,-t*.08))*2.-1.));
  float rim=exp(-.5*pow((sd+thick*.5)/max(thick,1e-4),2.))*edge*(.3+.7*rimL);
  float a=h.cov*opacity*h.m;
  vec3 c=a*body+rimCol*rim*h.m;
  if(glowSamples>.5){
    // integral of light emitted along the WHOLE outline (computed by the layer): spreads naturally inside and out
    vec3 ci=gI.a>1e-6?gI.rgb/gI.a:pb, co=gO.a>1e-6?gO.rgb/gO.a:pb;
    ci=mix(ci,pb*1.4,.5); co=mix(co,pb*1.4,.5);
    c+=ci*gI.a*glowInner*h.cov*h.m;
    c+=co*gO.a*glowOuter*(1.-h.cov)*h.m;
  } else {
    // fast mode: glows read the nearest outline point only
    vec3 rc=mix(Lc.rgb,mix(pc,vec3(1.),.4),.35);
    float deep=smoothstep(.15,1.,din/max(inner*2.,1e-3));
    float powerIn=mix(power,(1.-exp(-Lp.a*1.1))*1.15,deep);
    float ig=step(sd,0.)*exp(-.5*pow(din/max(inner,1e-4),2.))*emission*.55*powerIn;
    float dout=max(sd,0.);
    float og=step(0.,sd)*exp(-.5*pow(dout/max(outer,1e-4),2.))*emission*.6*power;
    float bg=step(0.,sd)*exp(-.5*pow(dout/max(outer*3.,1e-4),2.))*bounce*.22*(1.-exp(-Lc.a));
    c+=rc*(ig+og+bg)*h.m;
  }
  return vec4(c,a);
}`,glow:`
vec4 shadeGlow(Hit h,vec2 wp,vec2 cw,vec3 pa,vec3 pb,vec3 pc,float t,float flow,float intensity,float core,float fill,float halo,float edge){
  vec3 col=sx_pal(pa,pb,pc,h.t+t*flow);
  vec3 hi=mix(pc,vec3(1.),.3);
  float line=exp(-h.dc/(h.w*.3+.0015))*core;
  float body=h.cov*fill;
  float hal=exp(-h.dc/(h.w*1.2+halo*.12+.002))*halo*.6;
  float e=h.cov*pow(abs(h.v),8.)*edge;
  vec3 c=(col*(body+hal)+mix(col,hi,.65)*line+hi*e)*intensity*h.m;
  float a=clamp(max(max(body,line*.9),hal+e)*h.m,0.,1.);
  return vec4(c,a);
}`,silk:`
vec4 shadeSilk(Hit h,vec2 wp,vec2 cw,vec3 pa,vec3 pb,vec3 pc,float t,float flow,float light,float sheen,float gloss,float shadow,float rim,float opacity){
  vec3 base=sx_pal(pa,pb,pc,h.t+h.n.y*.25+t*flow);
  vec3 L=normalize(vec3(cos(light),sin(light),1.1));
  float diff=max(dot(h.n,L),0.);
  float lam=mix(1.,.25+.95*diff,shadow);
  vec3 H=normalize(L+vec3(0.,0.,1.));
  float sp=pow(max(dot(h.n,H),0.),gloss)*sheen;
  float fr=pow(1.-max(h.n.z,0.),3.)*rim;
  vec3 hi=mix(pc,vec3(1.),.4);
  vec4 Ls=sx_lights(wp,t);
  vec3 c=base*lam+hi*(sp+fr*.6)+Ls.rgb*(1.-exp(-Ls.a))*sheen*(.25+fr*.8);
  float a=h.cov*opacity*h.m;
  return vec4(c*a,a);
}`,glass:`
vec4 shadeGlass(Hit h,vec2 wp,vec2 cw,vec3 pa,vec3 pb,vec3 pc,float t,float flow,float transp,float refr,float fres,float highlight,float irid,float tint){
  vec3 n=h.n; float nz=max(n.z,0.);
  vec3 bg=sx_background(wp-n.xy*refr*(1.2-nz),t);
  bg=mix(bg,bg*mix(vec3(1.),pb*2.,.8),tint);
  float F=clamp(.04+pow(1.-nz,3.)*fres,0.,1.);
  vec3 R=reflect(vec3(0.,0.,-1.),n);
  vec3 env=sx_pal(pa,pb,pc,.5+.5*R.y+t*flow);
  env*=.55+.9*smoothstep(-.2,.9,R.y);
  vec3 film=.5+.5*cos(TAU*(vec3(0.,.33,.67)+(1.-nz)*1.8+t*flow*.5));
  env=mix(env,env*film*1.8,irid);
  vec3 L=normalize(vec3(-.55,.65,1.));
  vec3 H=normalize(L+vec3(0.,0.,1.));
  float nh=max(dot(n,H),0.);
  float spec=(pow(nh,120.)*2.5+pow(nh,10.)*.12)*highlight;
  float caustic=pow(max(0.,dot(n.xy,-L.xy)),3.)*nz*.35*highlight;
  vec3 body=bg*(.8+.2*nz)+pc*caustic;
  // transparency = how much of the layers below shows through un-refracted
  // scene lights (incl. sweeps) glint on the glass, strongest at grazing angles
  vec4 Lg=sx_lights(wp,t);
  float glint=(1.-exp(-Lg.a))*highlight*(.35+F*1.4);
  float k=h.cov*h.m;
  float a=k*clamp(mix(1.,F+spec+glint*.5,transp),0.,1.);
  vec3 c=k*(body*(1.-F)*(1.-transp)+env*F+vec3(spec)+Lg.rgb*glint);
  return vec4(c,a);
}`,solid:`
vec4 shadeSolid(Hit h,vec2 wp,vec2 cw,vec3 pa,vec3 pb,vec3 pc,float t,float flow,float shading,float sheen,float opacity){
  vec3 col=sx_pal(pa,pb,pc,h.t+t*flow);
  col*=mix(1.,.45+.55*h.n.z,shading);
  col+=mix(pc,vec3(1.),.6)*pow(max(dot(h.n,normalize(vec3(-.4,.5,1.))),0.),24.)*sheen;
  float a=h.cov*opacity*h.m;
  return vec4(col*a,a);
}`},Ne={circle:"vec2 perimCircle(float u,float i,float t,float radius){ float a=TAU*u; return radius*vec2(cos(a),sin(a)); }",box:`vec2 perimBox(float u,float i,float t,float wd,float ht,float corner){
  vec2 b=vec2(wd,ht)*.5; float r=min(corner,min(b.x,b.y)); vec2 e=b-r; float rr=max(r,1e-5);
  float L1=2.*e.x,L2=2.*e.y,La=.5*PI*r; float s=u*(2.*(L1+L2)+4.*La);
  if(s<L1) return vec2(-e.x+s,b.y); s-=L1;
  if(s<La){ float a=.5*PI-s/rr; return e+r*vec2(cos(a),sin(a)); } s-=La;
  if(s<L2) return vec2(b.x,e.y-s); s-=L2;
  if(s<La){ float a=-s/rr; return vec2(e.x,-e.y)+r*vec2(cos(a),sin(a)); } s-=La;
  if(s<L1) return vec2(e.x-s,-b.y); s-=L1;
  if(s<La){ float a=-.5*PI-s/rr; return -e+r*vec2(cos(a),sin(a)); } s-=La;
  if(s<L2) return vec2(-b.x,-e.y+s); s-=L2;
  float a=PI-s/rr; return vec2(-e.x,e.y)+r*vec2(cos(a),sin(a));
}`,polygon:`vec2 perimPolygon(float u,float i,float t,float sides,float radius,float roundness){
  float n=max(3.,floor(sides+.5)); float an=PI/n; float R=radius-roundness*.4;
  float s=u*n; float k=floor(s); float f=s-k;
  float a0=.5*PI-an-2.*an*k, a1=a0-2.*an;
  return mix(R*vec2(cos(a0),sin(a0)),R*vec2(cos(a1),sin(a1)),f);
}`,orb:`vec2 perimOrb(float u,float i,float t,float cnt,float radius,float spacing,float falloff,float flt,float speed){
  float k=i-(cnt-1.)*.5; float r=radius*pow(falloff,abs(k)+i*.15);
  vec2 c=vec2(k*spacing,sin(t*speed+i*1.7)*flt+cos(i*2.3)*spacing*.12);
  float a=TAU*u; return c+r*vec2(cos(a),sin(a));
}`,blob:`vec2 perimBlob(float u,float i,float t,float radius,float wobble,float lobes,float speed){
  float a=TAU*u-PI;
  float def=1.+wobble*(.6*sin(lobes*a+t*speed*1.3)+.4*(sx_noise(vec2(a*1.5+t*speed*.4,t*speed*.3))*2.-1.));
  return radius*def*vec2(cos(a),sin(a));
}`},ye={circle:"perimCircle",box:"perimBox",polygon:"perimPolygon",orb:"perimOrb",blob:"perimBlob"},$e={circle:"shapeCircle",box:"shapeBox",polygon:"shapePolygon",ribbon:"shapeRibbon",arc:"shapeArc",orb:"shapeOrb",blob:"shapeBlob",particles:"shapeParticles"},Ue={lit:"shadeLit",glow:"shadeGlow",silk:"shadeSilk",glass:"shadeGlass",solid:"shadeSolid"};var V=(e)=>{if(!Number.isFinite(e))return"0.0";let a=Number(e.toFixed(5)),s=Math.abs(a).toString(),r=s.includes(".")||s.includes("e")?s:`${s}.0`;return a<0?`(-${r})`:r},je=(e,a=1)=>{let s=/^#?([0-9a-f]{6})$/i.exec(e.trim())?.[1]??"000000",r=1+1.2*Math.min(1,Math.max(0,a));return[0,2,4].map((i)=>Math.pow(parseInt(s.slice(i,i+2),16)/255,r))},Xe=(e)=>Math.max(0,Oe.indexOf(e??"linear"));function Ke(e){let a=(e.lights??[]).slice(0,me).map((l)=>l.enabled?l.kind[0]+(l.role??"both")[0]:"-").join(""),s=(e.groups??[]).map((l)=>`${l.id}:${l.mode}`).join(","),r=e.layers.map((l)=>l.visible?`${l.id}/${l.shape.type}/${l.shade.type}/${l.blend}/${l.group??""}/${l.mask?.source??""}/${l.morph?.to??""}/${l.fusion?.copies?1:0}/${l.fusion?.with??""}`:"-").join("|"),i=Object.keys(e.anims??{}).sort().join(",");return`${a}#${s}#${r}#${i}`}var re=(e)=>e.replace(/[^\w áéíóúñÁÉÍÓÚÑ-]/g,"");function ie(e,a="runtime"){let s=[],r=e.anims??{},i=new Set,l=new Map,m=0,k=0,v=(t,c,f)=>{if(!i.has(t)){i.add(t);let h=c==="f"?m++:k++;s.push({name:t,type:c,slot:h,get:f}),l.set(t,c==="f"?`u_pk[${h>>2}].${"xyzw"[h&3]}`:`u_pc[${h}]`)}return l.get(t)},u=(t,c,f)=>{let h=f?r[f]:void 0;if(h&&f){let x=(b)=>a==="export"?V(h[b]??0):v(`${t}_a${b[0]}${b[1]}`,"f",(n)=>n.anims[f]?.[b]??0),y=a==="export"?V(Xe(h.ease)):v(`${t}_aea`,"f",(b)=>Xe(b.anims[f]?.ease));return`mix(${x("min")},${x("max")},sx_anim(${x("phase")}+sx_T*${x("speed")},${x("hold")},${y}))`}if(a==="export")return V(c(e));return v(t,"f",c)},M=(t,c)=>{if(a==="export")return`vec3(${je(c(e),e.finish.linear??1).map(V).join(",")})`;return v(t,"v3",(f)=>je(c(f),f.finish.linear??1))},H=u("u_bg_drift",(t)=>t.background.drift,"bg.drift"),ne=[0,1,2,3].map((t)=>{let c=`bg.p${t}`,f=u(`u_bg_p${t}x`,(b)=>b.background.points[t].x,`${c}.x`),h=u(`u_bg_p${t}y`,(b)=>b.background.points[t].y,`${c}.y`),x=u(`u_bg_p${t}r`,(b)=>b.background.points[t].radius,`${c}.radius`),y=M(`u_bg_p${t}c`,(b)=>b.background.points[t].color);return`  { vec2 c=vec2(${f},${h})+vec2(sin(t*${H}+${V(t*1.7)}),cos(t*${H}*.8+${V(t*2.3)}))*.09;
    float r=max(${x},1e-4); vec2 d=p-c; col=mix(col,${y},exp(-dot(d,d)/(r*r))*step(.0005,${x})); }`}).join(`
`),le=`
vec3 sx_background(vec2 p,float t){
  vec3 col=${M("u_bg_base",(t)=>t.background.base)};
  p+=(vec2(sx_noise(p*1.3+t*${H}*.3),sx_noise(p*1.3-t*${H}*.3+4.1))-.5)*.18;
${ne}
  return col;
}`,W=(e.lights??[]).slice(0,me).map((t,c)=>({l:t,i:c})).filter((t)=>t.l.enabled),ce=W.map(({l:t,i:c})=>{let f=(P,z)=>u(`u_li${c}_${z}`,(G)=>G.lights[c][P],`${t.id}.${P}`),h=f("x","x"),x=f("y","y"),y=f("radius","r"),b=f("aspect","asp"),n=f("rotation","rot"),E=f("intensity","int"),_=f("height","h"),O=f("orbit","orb"),I=f("speed","sp"),F=f("phase","ph"),C=M(`u_li${c}_col`,(P)=>P.lights[c].color);if(t.kind==="sweep")return`void sx_L${c}(float t,vec2 p,out vec2 pos,out float w,out vec3 col,out float H,out float I){
  float cyc=fract(t*${I}+${F}/6.2831853);
  float x=clamp(cyc/max(1.-clamp(${b},0.,.9),.05),0.,1.);
  float e=sx_ease(x,2.);
  pos=vec2(${h},${x})+sx_rot(${n})*vec2(0.,mix(-1.,1.,e)*${O});
  vec2 d=p-pos; float cr=cos(${n}),sr=sin(${n}); vec2 q=vec2(dot(d,vec2(cr,sr)),dot(d,vec2(-sr,cr)));
  float r=max(${y},.01);
  I=${E}*sin(3.14159265*x); w=I*exp(-2.3*pow(q.y/r,2.)); col=${C}; H=${_};
}`;let j=t.kind==="radial"?`vec2 k=q/vec2(r,r*max(.15,${b})); float e=dot(k,k);`:"float e=pow(q.y/r,2.);";return`void sx_L${c}(float t,vec2 p,out vec2 pos,out float w,out vec3 col,out float H,out float I){
  pos=vec2(${h},${x})+vec2(cos(t*${I}+${F}),sin(t*${I}+${F})*.75)*${O};
  vec2 d=p-pos; float cr=cos(${n}),sr=sin(${n}); vec2 q=vec2(dot(d,vec2(cr,sr)),dot(d,vec2(-sr,cr)));
  float r=max(${y},.02); ${j}
  I=${E}; w=I*exp(-2.3*e); col=${C}; H=${_};
}`}),Le=u("u_fw",(t)=>t.field?.warp??0,"field.warp"),Pe=u("u_fd",(t)=>t.field?.detail??0,"field.detail"),ke=u("u_fsp",(t)=>t.field?.speed??1,"field.speed"),Ae=(t)=>e.lights[t].role??"both",Ze=W.filter(({i:t})=>Ae(t)!=="surface"),Re=W.filter(({i:t})=>Ae(t)!=="edge"),Q=(t,c)=>t.map(({i:f})=>`  sx_L${f}(t,fp,pos,w,col,H,I); w*=fd; ${c}`).join(`
`),pe="vec2 fp=sx_fieldP(p,t); float fd=sx_fieldD(p,t);",et=`
vec2 sx_fieldP(vec2 p,float t){
  if(${Le}<=0.) return p;
  float tf=t*${ke}; vec2 q=p*7.6;
  return p+${Le}*(vec2(sx_noise(q+vec2(tf*.07,-tf*.04)),sx_noise(q+vec2(13.7,8.3)+vec2(-tf*.05,tf*.06)))-.5)*2.;
}
float sx_fieldD(vec2 p,float t){ return ${Pe}>0.?mix(1.,.65+.7*sx_noise(p*8.6+vec2(t*${ke}*.025)),${Pe}):1.; }
${ce.join(`
`)}
// rim & glow field (lights with role both/edge)
vec4 sx_lights(vec2 p,float t){
  float sum=0.; vec3 rgb=vec3(0.); vec2 pos; float w,H,I; vec3 col; ${pe}
${Q(Ze,"sum+=w; rgb+=w*col;")}
  return vec4(sum>1e-5?rgb/sum:vec3(0.),sum);
}
// surface field (lights with role both/surface: includes interior foci)
vec4 sx_lightsS(vec2 p,float t){
  float sum=0.; vec3 rgb=vec3(0.); vec2 pos; float w,H,I; vec3 col; ${pe}
${Q(Re,"sum+=w; rgb+=w*col;")}
  return vec4(sum>1e-5?rgb/sum:vec3(0.),sum);
}
void sx_litLights(vec2 p,vec3 n,float gloss,float t,out vec3 dif,out vec3 spc){
  dif=vec3(0.); spc=vec3(0.); vec2 pos; float w,H,I; vec3 col; ${pe}
${Q(Re,"{ vec3 L=normalize(vec3(pos-p,max(H,.01))); float att=w+.15*I; dif+=col*max(dot(n,L),0.)*att; vec3 hv=normalize(L+vec3(0.,0.,1.)); spc+=col*pow(max(dot(n,hv),0.),gloss)*att; }")}
}
vec3 sx_lightCenter(float t){
  vec2 p=vec2(0.); vec3 acc=vec3(0.); vec2 pos; float w,H,I; vec3 col; vec2 fp=p; float fd=1.;
${Q(W,"acc+=vec3(pos*I,I);")}
  return acc.z>1e-5?vec3(acc.xy/acc.z,acc.z):vec3(-.6,.8,0.);
}`,Ee=(t,c,f)=>{let h=(p)=>p.layers[c],x=t.id,y=(p)=>`${f}${c}_${p}`,b=(p)=>u(y(`t${p}`),(S)=>h(S).transform[p],`${x}.transform.${p}`),n=(p)=>u(y(`d${p}`),(S)=>h(S).deform[p],`${x}.deform.${p}`),E=(p)=>u(y(`w${p}`),(S)=>h(S).warp[p],`${x}.warp.${p}`),_=D[t.shape.type].params.map((p)=>u(y(`s_${p.key}`),(S)=>h(S).shape.params[p.key]??p.default,`${x}.shape.${p.key}`)),O=b("x"),I=b("y"),F=b("rotation"),C=b("scale"),j=b("blur"),P=t.morph?.to??null,z=P?D[P].params.map((p)=>u(y(`g_${p.key}`),(S)=>h(S).morph.params[p.key]??p.default,`${x}.morph.${p.key}`)):[],G=P?u(y("mamt"),(p)=>h(p).morph.amount,`${x}.morph.amount`):"0.",ee=u(y("fk"),(p)=>h(p).fusion.smooth,`${x}.fusion.smooth`),te=`  float sc=max(${C},.01);
  vec2 q=sx_rot(-gr)*(wp-go)/gs;
  vec2 p=sx_rot(-${F})*(q-vec2(${O},${I}))/sc;
  float S=sc*gs, R=${F}+gr;
  float lpx=(px+${j})/S;
  p=sx_deform(p,t,${n("twist")},${n("twistRadius")},${n("bend")},${n("wave")},${n("waveFreq")},${n("waveSpeed")},${n("pinch")});
  p=sx_warp(p,${E("amount")},${E("scale")},${E("speed")},t);`,X=(p,S)=>`${$e[t.shape.type]}(${S},${p},t,lpx${_.length?","+_.join(","):""})`,B=(p,S="p")=>P?`sx_morph(${X(p,S)},${$e[P]}(${S},${p},t,lpx${z.length?","+z.join(","):""}),${G},lpx)`:X(p,S),N=D[t.shape.type].instanced;return{code:te,shapeCall:B,shapeArgs:_,tx:O,ty:I,rot:F,scl:C,unionInto:(p,S,ae)=>N?`Hit ${p}; for(int i=0;i<${he};i++){ if(float(i)>=${_[0]}) break; Hit hi=${B("float(i)",S)}; if(i==0) ${p}=hi; else ${p}=sx_smin(${p},hi,${ae},lpx); }`:`Hit ${p}=${B("0.",S)};`,fuseK:ee,inst:N,morphTo:P,morphArgs:z,morphAmt:G}},Z=new Set;for(let t of e.layers){if(!t.visible)continue;if(t.mask?.source)Z.add(t.mask.source);if(t.fusion?.with&&t.fusion.with!==t.id)Z.add(t.fusion.with)}let Te=[];e.layers.forEach((t,c)=>{if(!Z.has(t.id))return;let f=Ee(t,c,"u_k");Te.push(`
// outline of "${re(t.name)}" (for masks and fusion)
Hit sx_hit${c}(vec2 wp,float t,float px,vec2 go,float gr,float gs,out float SO,out float RO){
${f.code}
  ${f.unionInto("h","p",t.fusion?.copies?f.fuseK:"0.")}
  SO=S; RO=R;
  return h;
}`)});let He=[],U=new Map;e.layers.forEach((t,c)=>{if(!t.visible)return;let f=(d)=>d.layers[c],h=t.id,x=(d)=>`u_l${c}_${d}`,y=D[t.shape.type],b=Y[t.shade.type],n=Ee(t,c,"u_l"),E=b.params.map((d)=>u(x(`m_${d.key}`),(A)=>f(A).shade.params[d.key]??d.default,`${h}.shade.${d.key}`)),_=Object.fromEntries(b.params.map((d,A)=>[d.key,E[A]])),[O,I,F]=[0,1,2].map((d)=>M(x(`pal${d}`),(A)=>f(A).shade.palette[d])),C=t.blend==="add"||t.blend==="screen",j=C?"acc+=s;":"acc=acc*(1.-s.a)+s;",P=t.shade.type==="lit",z=`${Ue[t.shade.type]}(h,wp,cw,${O},${I},${F},t,${P?"gI,gO,":""}${E.join(",")})`,G=ye[t.shape.type],ee=n.morphTo?ye[n.morphTo]:void 0,te=(d,A)=>{let se=`${G}(${d},${A},t${n.shapeArgs.length?","+n.shapeArgs.join(","):""})`;return ee?`mix(${se},${ee}(${d},${A},t${n.morphArgs.length?","+n.morphArgs.join(","):""}),clamp(${n.morphAmt},0.,1.))`:se},X=(d,A)=>!P?"":!G?"vec4 gI=vec4(0.),gO=vec4(0.);":`vec4 gI=vec4(0.),gO=vec4(0.);
    { float GS=floor(${_.glowSamples}+.5);
      float ri=max(${_.inner},1e-3), ro=max(${_.outer},1e-3);
      // early out: beyond 3× the widest reach the kernel contributes ~nothing (huge win on small/repeated shapes)
      if(GS>.5 && h.sd*S<3.*max(ri,ro)){
        float cn=max(${A},1.), spi=max(GS/cn,1.);
        for(int k=0;k<96;k++){
          if(float(k)>=GS) break;
          float ug=(float(k)+.5)/GS*cn; float ii=floor(ug); float u=fract(ug);
          vec2 b=${te("u",d("ii"))};
          vec2 b2=${te("u+1./spi",d("ii"))};
          float ds=length(b2-b)*S;
          vec2 bw=go+sx_rot(gr)*((vec2(${n.tx},${n.ty})+sx_rot(${n.rot})*(b*sc))*gs);
          vec4 L=sx_lights(bw,t);
          float em=pow(clamp(1.-exp(-L.a*1.1),0.,1.),1.7)*ds;
          vec2 dv=(p-b)*S; float d2=dot(dv,dv);
          float wi=em*exp(-d2/(2.*ri*ri))/(2.5066*ri), wo=em*exp(-d2/(2.*ro*ro))/(2.5066*ro);
          gI+=vec4(L.rgb*wi,wi); gO+=vec4(L.rgb*wo,wo);
        }
      }
    }`,B=t.shade.type==="lit"&&!C,N=B?`  vec3 lc=sx_lightCenter(t);
  vec2 lcl=sx_rot(-${n.rot})*((sx_rot(-gr)*(lc.xy-go)/gs)-vec2(${n.tx},${n.ty}))/sc;
  vec2 so=-normalize(lcl+vec2(1e-4))*${_.shadowDist}/S;
`:"",De=(d)=>B?`{ Hit hs=${n.shapeCall(d,"p-so")};
      float sa=${_.shadow}*(1.-smoothstep(-${_.shadowDist}*.5-.004,${_.shadowDist}*.9+.01,hs.sd*S))*hs.m;
      acc=acc*(1.-sa)+vec4(0.,0.,0.,sa); }`:"",p=t.fusion?.with?e.layers.findIndex((d)=>d.id===t.fusion.with):-1,S=(d)=>p>=0&&p!==c?`{ float S2,R2; Hit o=sx_hit${p}(wp,t,px,go,gr,gs,S2,R2); ${d}=sx_smin(${d},sx_rebase(o,S2,R2,S,R),${n.fuseK},lpx); }`:"",ae=`vec2 cw=wp-(sx_rot(R)*h.g)*h.sd*S;
    vec4 s=${z};
    ${j}`,qe=(d)=>`${De(d)}
    Hit h=${n.shapeCall(d)};
    ${S("h")}
    ${X(()=>d,"1.")}
    ${ae}`,rt=y.instanced&&!!t.fusion?.copies?`${N}  {
    ${B?`{ ${n.unionInto("hs","p-so",n.fuseK)}
      float sa=${_.shadow}*(1.-smoothstep(-${_.shadowDist}*.5-.004,${_.shadowDist}*.9+.01,hs.sd*S))*hs.m;
      acc=acc*(1.-sa)+vec4(0.,0.,0.,sa); }`:""}
    ${n.unionInto("h","p",n.fuseK)}
    ${S("h")}
    ${X((d)=>d,n.shapeArgs[0])}
    ${ae}
  }`:y.instanced?`${N}  for(int i=0;i<${he};i++){
    if(float(i)>=${n.shapeArgs[0]}) break;
    ${qe("float(i)")}
  }`:`${N}  {${qe("0.")}
  }`,de=t.mask?.source?e.layers.findIndex((d)=>d.id===t.mask.source):-1,it=de>=0&&de!==c?`  { float S2,R2; float mk=sx_hit${de}(wp,t,px+${u(x("mf"),(d)=>f(d).mask.feather,`${h}.mask.feather`)},go,gr,gs,S2,R2).cov;
    acc*=mix(mk,1.-mk,${u(x("mi"),(d)=>f(d).mask.invert?1:0)}); }`:"";He.push(`
// ${re(t.name)} — ${y.label} · ${b.label}
vec4 sx_layer${c}(vec2 wp,float t,float px,vec2 go,float gr,float gs){
${n.code}
  vec4 acc=vec4(0.);
${rt}
${it}
  return acc;
}`);let K=u(x("op"),(d)=>f(d).opacity,`${h}.opacity`),nt={normal:`col=col*(1.-L.a*${K})+L.rgb*${K};`,add:`col+=L.rgb*${K};`,screen:`{ vec3 a=L.rgb*${K}; col=col+a-col*min(a,vec3(1.)); }`,multiply:`col=mix(col,col*(L.rgb/max(L.a,1e-4)),clamp(L.a*${K},0.,1.));`}[t.blend];U.set(t.id,(d,A,se)=>`{ vec4 L=sx_layer${c}(p,t,px,${d},${A},${se}); ${nt} }`)});let fe=[],Fe=new Set;for(let t of e.layers){if(!t.visible||!U.has(t.id))continue;let c=t.group?e.groups.findIndex((n)=>n.id===t.group):-1;if(c<0){fe.push(`  ${U.get(t.id)("vec2(0.)","0.","1.")}`);continue}let f=e.groups[c];if(Fe.has(f.id))continue;Fe.add(f.id);let h=(n,E)=>u(`u_g${c}_${E}`,(_)=>_.groups[c][n],`${f.id}.${n}`),x=e.layers.filter((n)=>n.group===f.id&&n.visible&&U.has(n.id)),y=h("count","n"),b=f.mode==="radial"?`vec2 go=vec2(${h("x","x")},${h("y","y")}); float gr=${h("rotation","r")}+t*${h("spin","sp")}+fk*TAU/max(${y},1.);`:`float gr=${h("rotation","r")}+t*${h("spin","sp")}; vec2 go=vec2(${h("x","x")},${h("y","y")})+sx_rot(${h("rotation","r")})*vec2((fk-(max(${y},1.)-1.)*.5)*${h("spacing","gap")},0.);`;fe.push(`  // symbol "${re(f.name)}"
  for(int k=0;k<${ze};k++){
    float fk=float(k);
    if(fk>=floor(${y}+.5)) break;
    ${b}
    float gs=${h("scale","s")}*pow(${h("scaleStep","ss")},fk);
${x.map((n)=>`    ${U.get(n.id)("go","gr","gs")}`).join(`
`)}
  }`)}let q=(t)=>u(`u_fin_${t}`,(c)=>c.finish[t],`finish.${t}`),tt=`
vec3 sx_finish(vec3 c,vec2 fc){
  c*=${q("exposure")};
  vec3 tm=c*(1.+c/4.)/(1.+c);
  c=mix(min(c,vec3(1.)),tm,${q("tonemap")});
  c=pow(max(c,0.),vec3(1./(1.+1.2*clamp(${q("linear")},0.,1.))));
  c=(c-.5)*${q("contrast")}+.5;
  float l=dot(c,vec3(.2126,.7152,.0722));
  c=mix(vec3(l),c,${q("saturation")});
  vec2 uv=fc/iResolution.xy-.5;
  c*=1.-${q("vignette")}*dot(uv,uv)*1.8;
  c+=(sx_hash(fc+fract(iTime*7.)*91.)-.5)*(${q("grain")}*.12+1.5/255.);
  return clamp(c,0.,1.);
}`,at=a==="export"?V(e.speed):v("u_speed","f",(t)=>t.speed),Me=Math.max(1,Math.ceil(m/4)),Ie=Math.max(1,k),st=a==="runtime"?`uniform vec4 u_pk[${Me}];
uniform vec3 u_pc[${Ie}];`:"",ot=e.layers.filter((t)=>t.visible||Z.has(t.id)),Ce=new Set(ot.flatMap((t)=>t.morph?.to?[t.shape.type,t.morph.to]:[t.shape.type]));return{source:`// Shadex 0.2 — "${re(e.name)}"
// Generated shader. Shadertoy-compatible: paste into the Image tab.
${st}
float sx_T; // scene time, drives ping-pong animations
${Be}
${le}
${et}
${[...Ce].map((t)=>Ve[t]).join(`
`)}
${[...Ce].map((t)=>Ne[t]??"").join(`
`)}
${[...new Set(e.layers.filter((t)=>t.visible).map((t)=>We[t.shade.type]))].join(`
`)}
${Te.join(`
`)}
${He.join(`
`)}
${tt}
void mainImage(out vec4 fragColor,in vec2 fragCoord){
  vec2 p=(fragCoord-.5*iResolution.xy)/iResolution.y;
  float t=iTime*${at};
  sx_T=t;
  float px=1.25/iResolution.y;
  vec3 col=sx_background(p,t);
${fe.join(`
`)}
  fragColor=vec4(sx_finish(col,fragCoord),1.);
}
`,uniforms:s,floats:m,colors:k,vectors:a==="runtime"?Me+Ie:0,key:Ke(e)}}var Se=(e)=>`#version 300 es
precision highp float;
uniform vec3 iResolution;
uniform float iTime;
out vec4 sx_out;
${e}
void main(){ mainImage(sx_out, gl_FragCoord.xy); }`;var ct=`#version 300 es
in vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`,Je="shadex-page-style",pt=`
.shadex-piece{isolation:isolate}
.shadex-piece>canvas.shadex-canvas{position:absolute;inset:0;width:100%;height:100%;display:block;border-radius:inherit;
  pointer-events:none;z-index:-1;opacity:0;transition:opacity var(--shadex-fade,600ms) ease}
.shadex-piece.shadex-live>canvas.shadex-canvas{opacity:1}
.shadex-hud{position:fixed;left:10px;bottom:10px;z-index:2147483000;max-width:min(360px,calc(100vw - 20px));
  padding:10px 12px;border-radius:12px;background:rgba(10,11,18,.86);color:#e9ecf6;backdrop-filter:blur(10px);
  font:11.5px/1.45 ui-monospace,Menlo,monospace;box-shadow:0 10px 30px rgba(0,0,0,.35);pointer-events:auto}
.shadex-hud b{color:#fff}.shadex-hud .w{color:#ffb36b}.shadex-hud .e{color:#ff7a8a}.shadex-hud .ok{color:#7dffb0}
.shadex-hud button{all:unset;cursor:pointer;float:right;margin-left:8px;color:#9aa3c0}
`;class _e{gl;glCanvas;pieces=[];progs=new Map;parallel=null;vao=null;io;ro;raf=0;t0=performance.now();still=matchMedia("(prefers-reduced-motion: reduce)").matches;scale;opts;frameTimes=[];lastFrame=0;lastDrop=0;fps=0;fpsFrames=0;fpsT=0;hud=null;gpu="";lost=!1;stillDrawn=!1;constructor(e={}){let a=matchMedia("(pointer: coarse)").matches;if(this.opts={quality:e.quality??"auto",minScale:e.minScale??0.35,maxScale:e.maxScale??(a?0.6:0.85),maxDpr:e.maxDpr??2,targetFps:e.targetFps??60,debug:e.debug??!1,fadeMs:e.fadeMs??600},this.scale=typeof this.opts.quality==="number"?this.opts.quality:this.opts.maxScale,!document.getElementById(Je)){let s=document.createElement("style");s.id=Je,s.textContent=pt,document.head.append(s)}if(document.documentElement.style.setProperty("--shadex-fade",`${this.opts.fadeMs}ms`),this.glCanvas=document.createElement("canvas"),this.gl=this.glCanvas.getContext("webgl2",{alpha:!1,antialias:!1,depth:!1,stencil:!1,premultipliedAlpha:!1,preserveDrawingBuffer:!1,powerPreference:"high-performance"}),this.gl)this.initGL();if(this.glCanvas.addEventListener("webglcontextlost",(s)=>{s.preventDefault(),this.lost=!0;for(let r of this.pieces)r.el.classList.remove("shadex-live")}),this.glCanvas.addEventListener("webglcontextrestored",()=>{this.lost=!1,this.initGL(),this.progs.clear();for(let s of this.pieces)s.prog=this.program(s.scene),s.shown=!1}),this.io=new IntersectionObserver((s)=>{for(let r of s){let i=this.pieces.find((l)=>l.el===r.target);if(i)i.visible=r.isIntersecting}},{rootMargin:"120px"}),this.ro=new ResizeObserver((s)=>{for(let r of s){let i=this.pieces.find((l)=>l.el===r.target);if(i)i.cssW=i.el.clientWidth,i.cssH=i.el.clientHeight}this.stillDrawn=!1}),this.opts.debug)this.showHud(!0);this.raf=requestAnimationFrame(this.frame)}initGL(){let e=this.gl;this.parallel=e.getExtension("KHR_parallel_shader_compile");let a=e.getExtension("WEBGL_debug_renderer_info");this.gpu=String(a?e.getParameter(a.UNMASKED_RENDERER_WEBGL):e.getParameter(e.RENDERER)),this.vao=e.createVertexArray(),e.bindVertexArray(this.vao),e.bindBuffer(e.ARRAY_BUFFER,e.createBuffer()),e.bufferData(e.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),e.STATIC_DRAW),e.enableVertexAttribArray(0),e.vertexAttribPointer(0,2,e.FLOAT,!1,0,0)}add(e,a,s={}){if(this.remove(e),getComputedStyle(e).position==="static")e.style.position="relative";e.classList.add("shadex-piece");let r=document.createElement("canvas");r.className="shadex-canvas",r.setAttribute("aria-hidden","true"),e.prepend(r);let i=r.getContext("2d",{alpha:!1}),l={el:e,name:s.name??a.name,scene:a,prog:this.program(a),canvas:r,ctx:i,visible:!1,scale:s.scale??1,cssW:e.clientWidth,cssH:e.clientHeight,shown:!1};return this.pieces.push(l),this.io.observe(e),this.ro.observe(e),this.stillDrawn=!1,l}scan(e,a=document){a.querySelectorAll("[data-shadex]").forEach((s)=>{let r=e[s.dataset.shadex??""];if(r)this.add(s,r,{name:s.dataset.shadex,scale:s.dataset.shadexScale?parseFloat(s.dataset.shadexScale):void 0})})}remove(e){let a=this.pieces.findIndex((r)=>r.el===e);if(a<0)return;this.pieces[a].canvas.remove(),e.classList.remove("shadex-piece","shadex-live"),this.io.unobserve(e),this.ro.unobserve(e),this.pieces.splice(a,1)}destroy(){cancelAnimationFrame(this.raf);for(let a of[...this.pieces])this.remove(a.el);this.io.disconnect(),this.ro.disconnect(),this.hud?.remove();let e=this.gl;if(e){for(let a of this.progs.values())if(a.program)e.deleteProgram(a.program)}this.progs.clear()}program(e){let a=Se(ie(e,"export").source),s=this.progs.get(a);if(s)return s;let r={key:a,program:null,state:"compiling",started:performance.now(),ms:0,uTime:null,uRes:null,source:a};this.progs.set(a,r);let i=this.gl;if(!i)return r.state="error",r.error="WebGL2 no disponible",r;let l=(u,M)=>{let H=i.createShader(u);return i.shaderSource(H,M),i.compileShader(H),H},m=l(i.VERTEX_SHADER,ct),k=l(i.FRAGMENT_SHADER,a),v=i.createProgram();if(i.bindAttribLocation(v,0,"a"),i.attachShader(v,m),i.attachShader(v,k),i.linkProgram(v),r.program=v,!this.parallel)this.finish(r,m,k);else r.shaders=[m,k];return r}finish(e,a,s){let r=this.gl,i=e.program;if(!r.getProgramParameter(i,r.LINK_STATUS))e.state="error",e.error=s&&r.getShaderInfoLog(s)||r.getProgramInfoLog(i)||"Error de compilación",console.error("[shadex] ",e.error);else e.state="ready",e.uTime=r.getUniformLocation(i,"iTime"),e.uRes=r.getUniformLocation(i,"iResolution");if(e.ms=Math.round(performance.now()-e.started),a)r.deleteShader(a);if(s)r.deleteShader(s)}poll(){if(!this.parallel||!this.gl)return;for(let e of this.progs.values()){if(e.state!=="compiling"||!e.program)continue;if(this.gl.getProgramParameter(e.program,this.parallel.COMPLETION_STATUS_KHR)){let a=e.shaders??[];this.finish(e,a[0],a[1])}}}frame=(e)=>{this.raf=requestAnimationFrame(this.frame);let a=this.gl;if(!a||this.lost||document.hidden){this.lastFrame=0;return}if(this.poll(),this.still&&this.stillDrawn)return;let s=this.lastFrame?e-this.lastFrame:0;this.lastFrame=e,this.adapt(s,e);let r=Math.min(window.devicePixelRatio||1,this.opts.maxDpr),i=this.still?8:(e-this.t0)/1000,l=0;for(let m of this.pieces){if(!m.visible||m.prog.state!=="ready"||m.cssW<2||m.cssH<2)continue;let k=r*this.scale*m.scale,v=Math.max(1,Math.round(m.cssW*k)),u=Math.max(1,Math.round(m.cssH*k));if(this.glCanvas.width<v||this.glCanvas.height<u)this.glCanvas.width=Math.max(this.glCanvas.width,v),this.glCanvas.height=Math.max(this.glCanvas.height,u);if(m.canvas.width!==v||m.canvas.height!==u)m.canvas.width=v,m.canvas.height=u;if(a.viewport(0,0,v,u),a.useProgram(m.prog.program),a.uniform1f(m.prog.uTime,i),a.uniform3f(m.prog.uRes,v,u,1),a.bindVertexArray(this.vao),a.drawArrays(a.TRIANGLES,0,3),m.ctx.drawImage(this.glCanvas,0,this.glCanvas.height-u,v,u,0,0,v,u),!m.shown)m.shown=!0,m.el.classList.add("shadex-live");l++}if(this.still&&l)this.stillDrawn=this.pieces.every((m)=>!m.visible||m.shown||m.prog.state==="error");if(this.fpsFrames++,e-this.fpsT>500)this.fps=Math.round(this.fpsFrames*1000/(e-this.fpsT)),this.fpsFrames=0,this.fpsT=e,this.renderHud()};adapt(e,a){if(this.opts.quality!=="auto"||!e||e>250)return;let s=1000/this.opts.targetFps;if(this.frameTimes.push(e),this.frameTimes.length<30)return;let r=this.frameTimes.reduce((i,l)=>i+l,0)/this.frameTimes.length;if(this.frameTimes=[],r>s*1.3&&this.scale>this.opts.minScale)this.scale=Math.max(this.opts.minScale,+(this.scale-0.1).toFixed(2)),this.lastDrop=a;else if(r<s*1.08&&this.scale<this.opts.maxScale&&a-this.lastDrop>6000)this.scale=Math.min(this.opts.maxScale,+(this.scale+0.05).toFixed(2))}stats(){return{gpu:this.gpu,fps:this.fps,scale:this.scale,dpr:Math.min(window.devicePixelRatio||1,this.opts.maxDpr),parallelCompile:!!this.parallel,maxFragmentUniformVectors:this.gl?this.gl.getParameter(this.gl.MAX_FRAGMENT_UNIFORM_VECTORS):0,pieces:this.pieces.map((e)=>({name:e.name,visible:e.visible,state:e.prog.state,compileMs:e.prog.ms,px:[e.canvas.width,e.canvas.height],error:e.prog.error}))}}showHud(e){if(!e){this.hud?.remove(),this.hud=null;return}if(this.hud)return;this.hud=document.createElement("div"),this.hud.className="shadex-hud",document.body.append(this.hud),this.renderHud()}renderHud(){if(!this.hud)return;let e=this.stats(),a=(r)=>r.replace(/[&<>"']/g,(i)=>`&#${i.charCodeAt(0)};`),s=e.fps>=this.opts.targetFps*0.9?"ok":e.fps>=30?"w":"e";this.hud.innerHTML=`<button type="button" aria-label="Ocultar diagnóstico">✕</button><b>Shadex</b> · <span class="${s}">${e.fps} fps</span> · escala ${e.scale.toFixed(2)} · dpr ${e.dpr}<br>GPU: ${a(e.gpu||"—")}<br>compilación ${e.parallelCompile?"en segundo plano":"bloqueante"} · máx. uniforms ${e.maxFragmentUniformVectors}<br>`+e.pieces.map((r)=>`${r.visible?"●":"○"} ${a(r.name)}: ${r.state==="ready"?`<span class="ok">${r.compileMs} ms</span> · ${r.px[0]}×${r.px[1]}`:r.state==="error"?'<span class="e">error</span>':'<span class="w">compilando…</span>'}`).join("<br>"),this.hud.querySelector("button")?.addEventListener("click",()=>this.showHud(!1))}}function w(e,a,s={}){return{id:oe(),name:s.name??`${D[e].label} ${Y[a].label.toLowerCase()}`,visible:s.visible??!0,shape:{type:e,params:{...we(D[e].params),...s.shape}},shade:{type:a,params:{...we(Y[a].params),...s.shade},palette:s.palette??["#2f6bff","#7fd4ff","#ffffff"]},warp:s.warp??{amount:0.04,scale:1.5,speed:0.15},deform:{...ue(),...s.deform},mask:{...ge(),...s.mask},morph:{...be(),...s.morph},fusion:{...xe(),...s.fusion},group:s.group??null,transform:{x:0,y:0,rotation:0,scale:1,blur:0,...s.transform},blend:s.blend??(a==="glow"?"add":"normal"),opacity:s.opacity??1}}function T(e={}){return{id:oe(),name:"Luz",enabled:!0,kind:"radial",x:0.3,y:0.3,radius:0.45,aspect:1,rotation:0,intensity:1.2,color:"#bfe9ff",height:0.35,orbit:0.12,speed:0.35,phase:0,role:"both",...e}}function ft(e={}){return{id:oe(),name:"Símbolo",x:0,y:0,rotation:0,scale:1,spin:0,count:1,mode:"radial",spacing:0.3,scaleStep:1,...e}}var g=(e,a,s,r)=>({x:e,y:a,radius:s,color:r}),L=g(0,0,0,"#000000"),dt=(e={})=>({exposure:1,tonemap:0.8,contrast:1.04,saturation:1.05,vignette:0.18,grain:0.22,linear:1,...e}),R=(e,a,s,r,i,l=1,m=[])=>({shadex:"0.1",name:e,speed:l,aspect:a,radius:22,background:s,lights:m,field:{warp:0,detail:0,speed:1},groups:[],layers:r,anims:{},finish:dt(i)}),Ye={esfera:()=>{let s=(l,m,k,v,u,M,H,ne,le,W=0,ce=0)=>T({name:l,x:+(m*0.0024330900243309003).toFixed(4),y:+(k*0.0024330900243309003).toFixed(4),radius:+(v*0.0030128953771289537).toFixed(4),aspect:+(u/v).toFixed(3),rotation:-M,intensity:H,color:ne,height:0.3,orbit:W,speed:ce,phase:0,role:le}),r=w("circle","lit",{name:"Esfera",palette:["#04132f","#179efa","#8ce6ff"],warp:{amount:0,scale:1,speed:0},shape:{radius:+0.35279805352798055 .toFixed(4)},shade:{flow:0,opacity:1,surface:0.35,ambient:0.08,lightTint:1.5,bevel:0,depth:0,volume:0,texture:0,texScale:18,specular:0,gloss:30,edge:0.75,edgeWidth:+0.00413625304136253 .toFixed(4),rimVar:0.7,rimHot:0.3,bands:0,glowSamples:48,glowInner:2.2,inner:+0.12652068126520682 .toFixed(4),glowOuter:4.4,outer:+0.18004866180048662 .toFixed(4),emission:0.85,bounce:0.5,shadow:0,shadowDist:0.03}}),i=R("Esfera Apple",1.7858880778588808,{base:"#010205",drift:0,points:[g(0,0,0,"#000000"),g(0,0,0,"#000000"),g(0,0,0,"#000000"),g(0,0,0,"#000000")]},[r],{tonemap:0.9,vignette:0,grain:0.1,contrast:1,saturation:1.05,linear:0,exposure:1.2},1,[s("Foco A",96,91,86,43,-0.55,1.75,"#0a61f2","edge",0.026763990267639905,0.081),s("Foco B",-112,-45,52,81,0.85,0.55,"#0a61f2","edge",0.019464720194647202,0.043199999999999995),s("Foco C",20,-108,110,32,0.2,0.25,"#0a61f2","edge"),s("Interior 1",68,58,100,75,-0.45,1,"#032e8a","surface"),s("Interior 2",-70,-30,115,55,0.7,1,"#021440","surface"),s("Interior 3",25,-92,58,90,-0.25,1,"#033357","surface")]);return i.field={warp:+0.03649635036496351 .toFixed(4),detail:0.25,speed:0.18},i},liquido:()=>{let e=(i)=>({surface:1.25,ambient:0.2,bevel:0.02,depth:1.2,volume:0.6,texture:0,texScale:18,specular:1.2,gloss:64,edge:1,edgeWidth:0.008,bands:0,emission:0.85,inner:0.08,outer:0.06,bounce:0.5,shadow:0.3,shadowDist:0.03,flow:0,opacity:1,...i}),a=w("orb","lit",{name:"Gotas",palette:["#0a0c2a","#5a6bff","#eef1ff"],shape:{count:4,radius:0.13,spacing:0.2,falloff:0.9,float:0.04,speed:0.6},shade:e({volume:0,bevel:0}),fusion:{copies:!0,smooth:0.11},transform:{x:-0.32,y:0,rotation:0.15,scale:1,blur:0},warp:{amount:0,scale:1,speed:0}}),s=w("polygon","lit",{name:"Triángulo → círculo",palette:["#2a0a24","#ff4f9a","#ffe0ee"],shape:{sides:3,radius:0.2,roundness:0.03},shade:e({bevel:0.035,depth:1.8,volume:0.3,texture:0.15,texScale:30}),morph:{to:"circle",params:{radius:0.17},amount:0},transform:{x:0.45,y:0.02,rotation:0,scale:1,blur:0},warp:{amount:0,scale:1,speed:0}}),r=R("Fusión líquida",1.6,{base:"#04040d",drift:0.08,points:[g(-0.3,0.3,0.5,"#121a4a"),g(0.45,-0.25,0.45,"#2a0b2a"),L,L]},[a,s],{tonemap:0.85,vignette:0.28,grain:0.18},1,[T({name:"Principal",x:-0.35,y:0.38,radius:0.55,intensity:1.3,color:"#dfe8ff",height:0.35,orbit:0.12,speed:0.3}),T({name:"Magenta",x:0.5,y:-0.32,radius:0.4,intensity:0.9,color:"#ff4fa8",height:0.25,orbit:0.12,speed:-0.35,phase:2}),T({name:"Barrido",kind:"sweep",x:0,y:0,radius:0.045,rotation:-0.55,intensity:1.7,color:"#ffffff",height:0.5,orbit:0.95,speed:0.2,aspect:0.5,phase:0})]);return r.anims={[`${a.id}.shape.spacing`]:{min:0.1,max:0.3,speed:0.22,phase:0,ease:"spring",hold:0.25},[`${s.id}.morph.amount`]:{min:0,max:1,speed:0.2,phase:0,ease:"apple",hold:0.35},[`${s.id}.transform.rotation`]:{min:-0.4,max:0.4,speed:0.1,phase:0.5,ease:"smooth",hold:0}},r},flor:()=>{let e=ft({name:"Pétalos",count:8,mode:"radial",spin:0.12}),a=w("circle","solid",{name:"Máscara (círculo)",visible:!1,shape:{radius:0.44},warp:{amount:0,scale:1,speed:0}}),s=w("ribbon","glow",{name:"Cinta enmascarada",palette:["#3d1bff","#b04bff","#ffd1f4"],shape:{count:3,width:0.05,frequency:2.2,amplitude:0.16,spread:0.09,twist:0.7,speed:0.3,seed:8},shade:{intensity:1.1,core:0.9,fill:0.35,halo:0.5,edge:0.9,flow:0.1},deform:{twist:1.6,twistRadius:0.5},mask:{source:a.id,feather:0.01},warp:{amount:0.02,scale:1.5,speed:0.1},opacity:0.9}),r=w("box","lit",{name:"Pétalo",palette:["#1a0b2e","#ff5aa8","#ffe1f0"],group:e.id,shape:{width:0.2,height:0.075,corner:0.037},shade:{surface:1.2,ambient:0.2,bevel:0.03,depth:1.6,volume:0.3,texture:0,specular:1,gloss:36,edge:1.1,edgeWidth:0.006,bands:0,emission:0.8,inner:0.05,outer:0.05,bounce:0.4,shadow:0.35,shadowDist:0.025,flow:0,opacity:1},transform:{x:0.25,y:0,rotation:0,scale:1,blur:0},warp:{amount:0,scale:1,speed:0}}),i=w("circle","lit",{name:"Centro",palette:["#20103a","#ffb347","#fff4d6"],shape:{radius:0.085},shade:{surface:1.3,ambient:0.25,bevel:0.02,depth:1.5,volume:0.9,texture:0.4,texScale:50,specular:1.2,gloss:48,edge:1,edgeWidth:0.006,bands:0,emission:0.9,inner:0.04,outer:0.06,bounce:0.6,shadow:0.4,shadowDist:0.02,flow:0,opacity:1},warp:{amount:0,scale:1,speed:0}}),l=R("Flor de luz",1,{base:"#07040f",drift:0.08,points:[g(0.3,0.35,0.5,"#2a0f45"),g(-0.4,-0.35,0.45,"#0c0f2e"),L,L]},[a,s,r,i],{tonemap:0.85,vignette:0.3,grain:0.18},1,[T({name:"Rosa",x:0.3,y:0.3,radius:0.5,intensity:1.3,color:"#ffc2e6",height:0.3,orbit:0.2,speed:0.4}),T({name:"Azul",x:-0.3,y:-0.25,radius:0.45,intensity:1,color:"#7fa8ff",height:0.25,orbit:0.15,speed:-0.3,phase:3})]);return l.groups=[e],l.anims={[`${s.id}.deform.twist`]:{min:-2.2,max:2.2,speed:0.12,phase:0.85,ease:"apple",hold:0.15},[`${r.id}.shape.width`]:{min:0.14,max:0.26,speed:0.25,phase:0,ease:"spring",hold:0.2}},l},materiallab:()=>R("Esfera de luz",1,{base:"#020309",drift:0.08,points:[g(0.3,0.35,0.45,"#081430"),g(-0.4,-0.35,0.4,"#060a1a"),L,L]},[w("circle","lit",{name:"Esfera",palette:["#060a1e","#2a62ff","#d4f3ff"],shape:{radius:0.3},shade:{surface:1.5,ambient:0.16,bevel:0,depth:0,volume:0.85,texture:0,specular:0.7,gloss:24,edge:1.2,edgeWidth:0.011,bands:0,emission:0.85,inner:0.2,outer:0.07,bounce:0.45,shadow:0,shadowDist:0.05,flow:0,opacity:1},warp:{amount:0,scale:1,speed:0}})],{tonemap:0.9,vignette:0.25,grain:0.18},1,[T({name:"Luz principal",x:0.22,y:0.24,radius:0.42,intensity:1.4,color:"#cfeeff",height:0.3,orbit:0.12,speed:0.3}),T({name:"Franja verde",kind:"linear",x:0.05,y:-0.05,radius:0.06,rotation:0.85,intensity:0.9,color:"#2cff6e",height:0.25,orbit:0.08,speed:0.22,phase:2}),T({name:"Rosa",x:-0.28,y:0.12,radius:0.22,aspect:0.7,intensity:0.8,color:"#ff3fa8",height:0.3,orbit:0.1,speed:0.4,phase:4})]),bisel:()=>R("Emblema biselado",1.35,{base:"#0b0a10",drift:0.06,points:[g(0.35,0.3,0.5,"#241a30"),g(-0.5,-0.3,0.5,"#111424"),L,L]},[w("box","lit",{name:"Placa",palette:["#14121c","#3b3550","#9e95c7"],shape:{width:1.05,height:0.66,corner:0.09},shade:{surface:0.6,ambient:0.22,bevel:0.035,depth:1.4,volume:0,texture:0.25,texScale:40,specular:0.5,gloss:30,edge:0.7,edgeWidth:0.008,bands:0,emission:0.5,inner:0.06,outer:0.05,bounce:0.4,shadow:0.5,shadowDist:0.04,flow:0,opacity:1},warp:{amount:0,scale:1,speed:0}}),w("polygon","lit",{name:"Hexágono",palette:["#3a1a08","#d9822b","#ffe2a8"],shape:{sides:6,radius:0.22,roundness:0.025},shade:{surface:1,ambient:0.25,bevel:0.06,depth:2.2,volume:0.15,texture:0.35,texScale:22,specular:1.3,gloss:40,edge:1.3,edgeWidth:0.007,bands:0,emission:0.9,inner:0.05,outer:0.06,bounce:0.6,shadow:0.6,shadowDist:0.05,flow:0,opacity:1},transform:{x:0,y:0,rotation:0.26,scale:1,blur:0},warp:{amount:0,scale:1,speed:0}})],{tonemap:0.85,vignette:0.3,grain:0.2,contrast:1.06},1,[T({name:"Cálida",x:-0.35,y:0.32,radius:0.5,intensity:1.3,color:"#ffd29a",height:0.28,orbit:0.22,speed:0.35}),T({name:"Fría",x:0.42,y:-0.25,radius:0.4,intensity:0.9,color:"#7fb4ff",height:0.22,orbit:0.18,speed:-0.28,phase:3})]),silvana:()=>R("Silvana",1.9,{base:"#010512",drift:0.12,points:[g(0.6,0.3,0.6,"#0838c8"),g(-0.7,-0.3,0.5,"#041046"),g(0.3,-0.45,0.4,"#0a52ff"),g(0.95,0.1,0.35,"#1a6dff")]},[w("ribbon","glow",{name:"Velo de luz",palette:["#0624d8","#1d6bff","#5cc8ff"],shape:{count:2,width:0.16,frequency:1.1,amplitude:0.22,spread:0.18,twist:0.7,speed:0.18,seed:4},shade:{intensity:0.75,core:0.3,fill:0.3,halo:0.55,edge:1,flow:0.05},transform:{x:0.1,y:0.02,rotation:0.38,scale:1,blur:0.004},opacity:0.9}),w("ribbon","glow",{name:"Hilos brillantes",palette:["#1f5bff","#4ab4ff","#c9efff"],shape:{count:4,width:0.006,frequency:1.25,amplitude:0.2,spread:0.035,twist:0.4,speed:0.22,seed:9},shade:{intensity:1.1,core:1.1,fill:0.2,halo:0.4,edge:0.4,flow:0.08},transform:{x:0.12,y:-0.02,rotation:0.42,scale:1,blur:0}})],{vignette:0.25}),hyprant:()=>R("Hyprant OS",1.9,{base:"#eef2fc",drift:0.1,points:[g(0.6,0.3,0.6,"#d8e2ff"),g(-0.5,-0.4,0.5,"#f7f3ff"),g(0.8,-0.35,0.35,"#cbd8ff"),L]},[w("ribbon","silk",{name:"Seda translúcida",palette:["#4d6bff","#9566ff","#55c6ff"],shape:{count:3,width:0.13,frequency:1.3,amplitude:0.2,spread:0.11,twist:0.85,speed:0.15,seed:12},shade:{light:1.2,sheen:1.3,gloss:22,shadow:0.5,rim:0.9,opacity:0.75,flow:0.06},transform:{x:0.35,y:0.05,rotation:0.3,scale:1,blur:0.003}}),w("ribbon","solid",{name:"Líneas finas",palette:["#4f6dff","#8c6bff","#38b6ff"],shape:{count:5,width:0.0035,frequency:1.35,amplitude:0.2,spread:0.028,twist:0.2,speed:0.17,seed:12},shade:{shading:0,sheen:0,opacity:0.55,flow:0.05},transform:{x:0.35,y:0.02,rotation:0.3,scale:1,blur:0}})],{tonemap:0.3,vignette:0,grain:0.15,contrast:1}),paix:()=>R("Paix Studio",1.9,{base:"#2a0748",drift:0.15,points:[g(0.35,0.25,0.55,"#c41f8f"),g(0.85,0.35,0.4,"#ff7a3d"),g(-0.7,-0.2,0.6,"#4b14a8"),g(0.1,-0.5,0.4,"#e0368f")]},[w("ribbon","silk",{name:"Pliegue grande",palette:["#5a0a5e","#e01f7c","#ff6f6a"],shape:{count:1,width:0.3,frequency:0.9,amplitude:0.28,spread:0,twist:0.9,speed:0.12,seed:21},shade:{light:0.7,sheen:0.9,gloss:16,shadow:0.9,rim:0.35,opacity:0.95,flow:0.04},transform:{x:0.35,y:0.05,rotation:0.35,scale:1,blur:0.004}}),w("ribbon","silk",{name:"Pliegue claro",palette:["#b0157a","#ff4f9a","#ff9a5c"],shape:{count:1,width:0.16,frequency:1.1,amplitude:0.22,spread:0,twist:0.85,speed:0.15,seed:34},shade:{light:1,sheen:1.1,gloss:22,shadow:0.85,rim:0.4,opacity:0.85,flow:0.06},transform:{x:0.45,y:-0.12,rotation:0.55,scale:1,blur:0.002}})],{tonemap:0.6,saturation:1.12}),pairtial:()=>R("Pairtial",1.35,{base:"#030206",drift:0.08,points:[g(0.2,0,0.45,"#3a1203"),g(-0.4,0.3,0.5,"#0d0814"),g(0.5,-0.3,0.3,"#2a0c02"),L]},[w("arc","glow",{name:"Arcos de luz",palette:["#ff3d00","#ff7a1a","#ffc27a"],shape:{count:3,radius:0.62,thickness:0.01,spacing:0.08,length:0.62,speed:0.06,seed:11},shade:{intensity:1.4,core:1.2,fill:0.25,halo:0.8,edge:0.3,flow:0.04},transform:{x:-0.25,y:-0.38,rotation:0.2,scale:1,blur:0.002}}),w("arc","glow",{name:"Arco cruzado",palette:["#ff4a00","#ff9a3c","#ffe3b8"],shape:{count:2,radius:0.5,thickness:0.008,spacing:0.06,length:0.5,speed:-0.05,seed:27},shade:{intensity:1.2,core:1.1,fill:0.2,halo:0.7,edge:0.2,flow:0.03},transform:{x:0.45,y:0.35,rotation:3.6,scale:1,blur:0.002}}),w("blob","solid",{name:"Núcleo",palette:["#ff6a10","#ffa850","#ffe2b0"],shape:{radius:0.06,wobble:0.1,lobes:3,speed:0.4},shade:{shading:0,sheen:0,opacity:0.8},transform:{x:0.2,y:0.05,rotation:0,scale:1,blur:0.12},blend:"add"}),w("particles","glow",{name:"Polvo",palette:["#ff8a3c","#ffc890","#ffffff"],shape:{density:60,size:0.8,amount:0.12,twinkle:0.7,speed:0.03,seed:4},shade:{intensity:1.2,core:1,fill:0.6,halo:0.25,edge:0,flow:0},warp:{amount:0,scale:1,speed:0},opacity:0.7})],{vignette:0.35,contrast:1.08}),glass:()=>R("Glass",1.9,{base:"#060607",drift:0.06,points:[g(0.55,0.3,0.55,"#3b3d44"),g(-0.5,0.35,0.45,"#1b1c21"),g(0.1,-0.5,0.4,"#101013"),L]},[w("orb","glass",{name:"Esferas de cristal",palette:["#25262c","#b4b8c2","#ffffff"],shape:{count:3,radius:0.3,spacing:0.34,falloff:0.85,float:0.015,speed:0.35},shade:{transparency:0.55,refraction:0.16,fresnel:2,highlight:0.8,iridescence:0.05,tint:0.05,flow:0},transform:{x:0.38,y:-0.05,rotation:-0.15,scale:1,blur:0},warp:{amount:0,scale:1,speed:0}})],{saturation:0.2,vignette:0.3,tonemap:0.7}),lazo:()=>R("Lazo iridiscente",1.6,{base:"#f7f7fa",drift:0.1,points:[g(0.3,0.25,0.45,"#ffe9f6"),g(-0.4,-0.3,0.45,"#eef0ff"),L,L]},[w("ribbon","silk",{name:"Lazo",palette:["#ff7a1a","#ff4fd8","#4a6bff"],shape:{count:2,width:0.17,frequency:2,amplitude:0.2,spread:0.12,twist:0.95,speed:0.15,seed:7},shade:{light:1.3,sheen:1.8,gloss:30,shadow:0.45,rim:1.2,opacity:0.8,flow:0.12},warp:{amount:0.08,scale:1.2,speed:0.12}})],{tonemap:0.4,vignette:0,grain:0.12,saturation:1.1}),blank:()=>R("Sin título",1.6,{base:"#07080f",drift:0.1,points:[g(0.4,0.3,0.5,"#1b2a6b"),g(-0.5,-0.3,0.45,"#2a0f4a"),L,L]},[w("ribbon","glow",{name:"Cinta de luz"})])};function Qe(e){let a=e;if(!a||typeof a!=="object"||!Array.isArray(a.layers)||!a.background||!a.finish)return null;if(!Array.isArray(a.background.points)||a.background.points.length!==4)return null;return Ge(a)}window.Shadex={ShadexPage:_e,PRESETS:Ye,validateScene:Qe};})();
