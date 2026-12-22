/**
 * GLSL for the seventh batch of Escena programable modules (three more of Shane's shaders). Every constant is
 * an argument, packed in vec4s, so the scene exposes it as a parameter. They reuse the sxk_ helpers of the
 * sixth batch (rotation, extrusion, BRDF, procedural texture and environment).
 *
 *   hyperbolic disc  rows of rounded tiles in the Cayley disc: log rows that shrink towards the rim,
 *                    sliding at their own speed, mirrored across the vertical axis, bump-lit
 *   polygon tunnel   a spiral tunnel of polygon segments with sunken control-panel lights (glow),
 *                    frames and pipes, seen through a slightly spherical lens
 *   lava tunnel      a rocky gyroid or cellular tunnel along a curving path, with a glowing spiral cable
 *                    of lights and an inner glowing layer
 */
export const ESCENA_HELPERS4 = /* glsl */ `
float sxl_hD(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float sxl_hS(vec2 p){ vec3 p3=fract(vec3(p.xyx)*.1031); p3+=dot(p3,p3.yzx+42.123); return fract((p3.x+p3.y)*p3.z); }
float sxl_h3S(vec3 p3){ p3=fract(p3*vec3(.6031,.5030,.4973)); p3+=dot(p3,p3.zyx+43.527); return fract((p3.x+p3.y)*p3.z); }
float sxl_box(vec2 p,vec2 b,float rf){ p=abs(p)-b+rf; return min(max(p.x,p.y),0.)+length(max(p,0.))-rf; }
vec2 sxl_path(float z,vec4 Pc){ float a=sin(z*.11), b=cos(z*.14); return vec2(a*Pc.x-b*Pc.y,b*Pc.z+a*Pc.w); }

/* ---- the hyperbolic disc: A tile width, tile height, rounding (× width), hole radius
        B mirror (0/1), half-plane model (0/1), periodic zoom (0 off), row speed */
vec2 sxl_cay(vec2 z){ z+=vec2(0.,1.); z*=2./dot(z,z); z-=vec2(0.,1.); return z; }
vec3 sxl_cayDist(vec2 p,float tm,vec4 A,vec4 B,out vec2 tuv){
  if(B.y>.5) p=sxl_cay(p+vec2(0.,1.));
  float flip=B.x>.5?(p.x<0.?-1.:1.):1.;
  p=sxl_cay(p*vec2(1.,flip));
  if(B.z>0.) p/=exp(flip*mod(tm/2.,B.z));
  vec2 sc=A.xy, ip;
  p.y=flip*log(max(abs(p.y),1e-12));
  ip.y=floor(p.y/sc.y);
  float speed=sxl_hD(vec2(7.,ip.y))+.5, dir=sxl_hD(vec2(3.5,ip.y))<.5?-1.:1.;
  p.x*=exp(-(floor(flip*p.y/sc.y)+.5)*sc.y);
  p.x+=dir*speed*tm*B.w;
  ip.x=floor(p.x/sc.x);
  tuv=p;
  p-=(ip+.5)*sc;
  float d=sxl_box(p,sc/2.,sc.x*A.z);
  if(A.w>0.) d=max(d,-(length(p)-A.w));
  return vec3(d,ip);
}
// C edge width, disc scale, colour scheme, colour only inside · D box vignette, -, -, -
vec3 sxl_cayCol(vec2 oP,float t,vec4 A,vec4 B,vec4 C,vec4 D,vec3 pa,vec3 pb,vec3 pc,float tint){
  vec2 p=B.y>.5?oP:oP*C.y;
  float disc=B.y>.5?(p.y+1.)/2.:length(p)-1.;
  float tm=t/2.; vec2 tuv, t2;
  vec3 d3=sxl_cayDist(p,tm,A,B,tuv);
  float d=d3.x; vec2 ip=d3.yz;
  float px=1e-4;
  vec3 dtX=sxl_cayDist(p+vec2(px,0.),tm,A,B,t2), dtY=sxl_cayDist(p+vec2(0.,px),tm,A,B,t2);
  float dt=max(length(vec2(dtX.x,dtY.x)-d)/px/1.4142136,1e-6);
  d/=dt; dtX.x/=dt; dtY.x/=dt;
  float sf=2./450., ew=C.x*mix(.57,1.,smoothstep(0.,.25,abs(disc)));
  d+=ew; dtX.x+=ew; dtY.x+=ew;
  float range=sxl_hD(ip+.15);
  vec3 pCol=.5+.45*cos(6.2831853*range/8.+vec3(0.,1.5707963,3.1415927)*.7+.5);
  if((C.w<.5||disc<0.||B.y>.5)&&mod(ip.y,2.)==1.){
    float sch=C.z;
    if(sch<.5) pCol=mix(pow(pCol.xzy,vec3(1.5))*2.,pCol,smoothstep(0.,.25,abs(disc)));
    else if(sch<1.5) pCol=mix(pCol.yzx*1.35,pCol.zyx,smoothstep(0.,.3,abs(disc)));
    else if(sch<2.5) pCol=mix(pCol.zxy*pCol.zxy,pCol.yxz,smoothstep(0.,.4,abs(disc)));
    else pCol=vec3(range*.1+.1);
    pCol=mix(pCol,sx_pal(pa,pb,pc,range*.5+smoothstep(0.,.4,abs(disc))*.5)*1.2,tint);
  } else pCol=vec3(range*.06+.1);
  vec3 tx=sxk_tex(tuv/2.); tx*=tx; tx=smoothstep(0.,.5,tx);
  pCol*=disc>0.?tx*2.:tx*2.+.25;
  vec3 n=normalize(vec3((dtX.x-d)/px,(dtY.x-d)/px,-1.));
  vec3 ld=normalize(vec3(4.,8.,-2.)-vec3(oP,0.)), rd=normalize(vec3(oP,1.));
  float diff=max(dot(ld,n),0.), spec=pow(max(dot(reflect(ld,n),rd),0.),64.);
  n.z-=pow(dot(tx,vec3(.299,.587,.114)),4.)*.25; n=normalize(n);
  vec3 col=mix(vec3(0.),pCol,1.-smoothstep(0.,sf,d+ew));
  col*=.5+diff+spec*8.;
  float speR=pow(max(dot(normalize(ld-rd),n),0.),8.);
  vec3 rTx=sxk_env(reflect(rd,n)); rTx*=rTx;
  rTx=mix(rTx*vec3(1.,1.,.25),rTx.zyx,oP.y*.5+.5);
  col=col+col*speR*rTx*16.;
  col*=1.1-smoothstep(0.,.15,sxl_box(oP,vec2(1.7778,1.),.15)+.15)*D.x;
  return col;
}

/* ---- the polygon tunnel: A sides, radius, segment length, twist per segment
        B window cell, window size, subdivision chance, lights-off chance · C pipes, pipe radius, pipe ring, frame
        returns the distance; vD (walls, frames, windows, light floor), the light colour and its distance,
        and the distance to the next segment (the march never steps over a segment) */
float sxl_polyD(vec2 p,float n,float r){ float a=mod(atan(p.x,p.y),6.2831853/n)-3.14159265/n; return cos(a)*length(p)-r*cos(3.14159265/n); }
float sxl_extr(float sdf,float pz,float h,float sf){ vec2 w=vec2(sdf,abs(pz)-h)+sf; return min(max(w.x,w.y),0.)+length(max(w,0.))-sf; }
float sxl_polyMap(vec3 p3,vec4 A,vec4 B,vec4 C,vec4 Pc,float rdz,float dirz,out vec4 vD,out vec3 lCol,out float portDist,out float gCD,vec3 pa,vec3 pb,vec3 pc,float tint){
  float scz=A.z;
  vec3 p=p3-vec3(sxl_path(p3.z,Pc),0.);
  vec3 svP=p;
  float ipZ=floor(p.z/scz)+.5;
  p.z-=ipZ*scz;
  p.xy*=sxk_rot(-floor(ipZ)*A.w);
  float d2=-sxl_polyD(p.xy,A.x,A.y);
  float d=sxl_extr(d2,p.z,scz/2.-.025,.01);
  float frame=sxl_extr(abs(-d2+C.w)-C.w,abs(p.z)-scz/2.+.15,.1,.03);
  p.xy*=sxk_rot(6.2831853/(4.*A.x));
  float aN=A.x, a=atan(p.y,p.x)/6.2831853, ia=(floor(a*aN)+.5)/aN;
  p.xy*=sxk_rot(-ia*6.2831853);
  p.x-=A.y*cos(3.14159265/A.x);
  float side=floor(ia*aN-.5);
  vec2 q=p.yz, wSc=vec2(B.x); float wSz=B.y;
  vec2 wID=floor(q/wSc)+.5;
  if(sxl_hS(wID+vec2(ipZ,side))<B.z){ wSc/=2.; wSz/=2.; wID=floor(q/wSc)+.5; }
  vec2 lim=vec2(A.y/3.,scz/4.);
  q=q-clamp(wID,-floor(lim/wSc)-.5,floor(lim/wSc)+.5)*wSc;
  float port=sxl_box(q,vec2(wSz),.05);
  float window=sxk_smax(max(port,-(port+.08)),d-.02,.03);
  if(sxl_hS(wID+vec2(ipZ,side)+.51)<B.w){ window=1e5; port=1e5; }
  float fl=d+.2;
  d=max(d,-port);
  vec3 qq=svP; qq.xy*=sxk_rot(3.14159265/12.);
  float a2=atan(qq.y,qq.x)/6.2831853, ia2=(floor(a2*C.x)+.5)/C.x;
  qq.xy*=sxk_rot(-ia2*6.2831853); qq.x-=C.z;
  qq.z=abs(abs(p.z)-scz/2.+.025)-.05;
  float pipe=length(qq.xy)-C.y;
  frame=min(frame,max(pipe-.05,qq.z));
  d=min(d,pipe);
  portDist=max(port+.2,d-.1);
  float lr=sxl_hS(wID+vec2(ipZ,side)+.011);
  lCol=mix(.5+.45*cos(6.2831853*lr/2.75+vec3(0.,1.57,3.14)*.9+3.),sx_pal(pa,pb,pc,lr),tint);
  gCD=min(max(abs((dirz*scz-p.z)/rdz),0.)+.0005,.5);
  vD=vec4(d,frame,window,fl);
  return min(min(d,frame),min(window,fl));
}

/* ---- the lava tunnel: L surface (0 cellular, 1 gyroid, 2 two gyroids, 3 reversed), tunnel radius,
        large craters, small craters · M spiral twist, spiral radius, light spacing, cable radius
        N tube shape, cable glow falloff, inner glow falloff, pulse speed · returns the distance; gAdd the
        glow this sample adds; gid 0 rock, 1 lights, 2 inner layer */
float sxl_n3(vec3 p){
  const vec3 s=vec3(113.,157.,1.);
  vec3 ip=floor(p);
  vec4 h=vec4(0.,s.yz,s.y+s.z)+dot(ip,s);
  p-=ip; p=p*p*(3.-2.*p);
  h=mix(fract(sin(mod(h,6.2831853))*43758.5453),fract(sin(mod(h+s.x,6.2831853))*43758.5453),p.x);
  h.xy=mix(h.xz,h.yw,p.y);
  return mix(h.x,h.y,p.z);
}
vec2 sxl_smin2(vec2 a,vec2 b,float k){ vec2 f=max(vec2(0.),1.-abs(b-a)/k); return min(a,b)-k*.25*f*f; }
float sxl_obj(vec3 p){ p=fract(p)-.5; return dot(p,p); }
float sxl_cell(vec3 p){
  vec4 v, d;
  d.x=sxl_obj(p-vec3(.81,.62,.53));
  p.xy=vec2(p.y-p.x,p.y+p.x)*.7071; d.y=sxl_obj(p-vec3(.39,.2,.11));
  p.yz=vec2(p.z-p.y,p.z+p.y)*.7071; d.z=sxl_obj(p-vec3(.62,.24,.06));
  p.xz=vec2(p.z-p.x,p.z+p.x)*.7071; d.w=sxl_obj(p-vec3(.2,.82,.64));
  v.xy=sxl_smin2(d.xz,d.yw,.05);
  return sxk_smin(v.x,v.y,.05);
}
float sxl_d2(vec2 p,float k){
  if(k<.5) return length(p);
  p=abs(p);
  if(k<1.5) return max(p.x,p.y);
  if(k<2.5) return max(max(p.x,p.y),(p.x+p.y)*.7071);
  if(k<3.5) return max(p.x*.8660254+p.y*.5,p.y);
  return (p.x+p.y)*.7071;
}
float sxl_lavaMap(vec3 p,float t,vec4 L,vec4 M,vec4 N,vec4 Pc,out vec3 gAdd,out float gid){
  float st=L.x, cav=0.;
  if(st>1.5){ vec3 q=p*3.14159265; cav=dot(cos(q/2.),sin(q.yzx/2.)); float cav2=dot(cos(q/4.),sin(q.yzx/4.)); cav=sxk_smin(cav,cav2/2.,1.); }
  float cav3=L.z>0.?sxl_cell(p/2.)*2.-.08:0., cav4=L.w>0.?sxl_cell(p*1.5+.5)/1.5-.01:0.;
  float sD=0.;
  if(st<.5) sD=(.05-sxl_cell(p/6.))*6.;
  p.xy-=sxl_path(p.z,Pc);
  if(st>.5&&st<1.5) sD=.5-abs(dot(cos(p*6.2831853/8.),sin(p.yzx*6.2831853/8.)));
  else if(st>1.5&&st<2.5) sD=cav+.2;
  else if(st>2.5) sD=-cav-.6;
  sD=sxk_smax(L.y-sxl_d2(p.xy,N.x),sD,2.);
  float innerSD=sD+.85;
  sD=sxk_smax(sD,-(innerSD-.1),.15);
  if(L.z>0.) sD=mix(sD,sxk_smax(sD,-cav3,.35),L.z);
  if(L.w>0.) sD=mix(sD,sxk_smax(sD,-cav4,.15),L.w);
  vec3 q3=p;
  q3.xy*=sxk_rot(p.z*M.x);
  q3.xy+=dot(cos(q3*6.2831853/8.),sin(q3.yzx*6.2831853/8.))*.125+.125;
  q3.xy-=M.y;
  float cable=sxl_d2(q3.xy+.025,N.x)-M.w;
  sD=min(sD,cable);
  float zSc=M.z; q3.z=p.z;
  float ipZ=floor(q3.z/zSc); q3.z-=(ipZ+.5)*zSc;
  float lgt2D=sxl_box(q3.xy+.025,vec2(.05),.02);
  float lgt=sxl_box(vec2(lgt2D,q3.z),vec2(.05,zSc/4.),.02);
  float gA=1./(.5+lgt*lgt*N.y);
  vec3 gCol=vec3(gA,gA*sqrt(gA)*.4,gA*gA*.2)*2.;
  if(lgt<innerSD) gCol=mix(gCol,gCol/5.,1.-smoothstep(.35,.45,sin(6.2831853*ipZ/16.-t*N.w)*.5));
  gAdd=vec3(0.);
  if(lgt<sD&&lgt<1.) gAdd+=gCol;
  gA=1./(.5+innerSD*innerSD*N.z);
  if(innerSD*innerSD/2.<sD&&innerSD<1.) gAdd+=vec3(gA,gA*sqrt(gA)*.4,gA*gA*.2)/2.;
  gid=sD<lgt&&sD<innerSD?0.:lgt<innerSD?1.:2.;
  return min(min(sD,lgt),innerSD);
}
`;
