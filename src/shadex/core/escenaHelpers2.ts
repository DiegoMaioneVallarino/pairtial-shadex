/**
 * GLSL for the fifth batch of Escena programable modules. Every constant of the shaders these modules
 * come from is an argument here, so the scene exposes it as a parameter:
 *
 *   craters      a heightfield of crater rings in layers, lit from an orbiting light, with contour
 *                lines and a flame in every crater (rings on terraformed ground)
 *   oil          rotating cosine octaves divided by their own sum (oily ribbons)
 *   whirl        filaments swirled by a tanh vortex (Fabrice Neyret's style of golfed loops)
 *   orbs         glowing orbs that are born, live and die along a Lissajous curve
 *   4D kaliset   Kali's 4D fold read on zooming layers
 *   Kali field   Kali's "field" fractal over a scrolling simplex fbm
 *   4D mandelbox a colour field sampled at a few depths along the ray
 *   focus fog    an fbm seen on a turning sphere with two pulsing lights
 *   light ring   a noisy ring of light with a highlight orbiting it (a portal)
 *   happy star   the four-pointed sparkle many shaders add on top
 *   ripple       the screen ripple (a radial wave that bends the coordinates)
 *   star nest    lives in core/escena.ts (it is a tracer, not a pattern)
 */
export const ESCENA_HELPERS2 = /* glsl */ `
vec3 sxe_h33(vec3 p3){ p3=fract(p3*vec3(.1031,.11369,.13787)); p3+=dot(p3,p3.yxz+19.19); return -1.+2.*fract(vec3(p3.x+p3.y,p3.x+p3.z,p3.y+p3.z)*p3.zyx); }
// 3D simplex noise; K2, the falloff radius and the gain change its character (the two shaders differ)
float sxe_sn3(vec3 p,float K2,float fall,float gain){
  const float K1=.333333333;
  vec3 i=floor(p+(p.x+p.y+p.z)*K1);
  vec3 d0=p-(i-(i.x+i.y+i.z)*K2);
  vec3 e=step(vec3(0.),d0-d0.yzx);
  vec3 i1=e*(1.-e.zxy), i2=1.-e.zxy*(1.-e);
  vec3 d1=d0-(i1-K2), d2=d0-(i2-K1), d3=d0-.5;
  vec4 h=max(fall-vec4(dot(d0,d0),dot(d1,d1),dot(d2,d2),dot(d3,d3)),0.);
  vec4 n=h*h*h*h*vec4(dot(d0,sxe_h33(i)),dot(d1,sxe_h33(i+i1)),dot(d2,sxe_h33(i+i2)),dot(d3,sxe_h33(i+1.)));
  return dot(vec4(gain),n);
}
vec3 sxe_iq(float t){ return .5+.5*cos(6.28318*(t+vec3(0.,.33,.67))); }
vec2 sxe_tanh2(vec2 x){ vec2 e=exp(-2.*clamp(x,-15.,15.)); return (1.-e)/(1.+e); }

/* craters: A radius, radius spread, ridge sharpness, flame core · B halo, beat, noise scale, - */
vec2 sxe_ring(vec2 uv,float ct,vec4 A,vec4 B){
  float len=max(length(uv),1e-4);
  float n0=sxe_sn3(vec3(uv*.85*B.z,ct*.45),.166666667,.6,31.316)*.5+.5;
  float r0=mix(A.x-A.y,A.x+A.y,n0);
  float dist=abs(len-r0);
  float height=exp(-dist*dist*A.z)*smoothstep(1.25,.72,len)*smoothstep(.25,.65,len)*(.6+.4*n0);
  float flicker=sxe_sn3(vec3(uv*2.5*B.z,ct*2.4),.166666667,.6,31.316)*.5+.5;
  float pulse=.75+.35*sin(ct*B.y+flicker*3.);
  float fire=(exp(-len*len*A.w*pulse)+exp(-len*len*B.x)*.45)*(.7+.5*flicker);
  return vec2(height,fire);
}
// L layers, spacing near, spacing far, rows · M size near, size far, terraform speed, drift
void sxe_craterField(vec2 uv,float t,vec4 L,vec4 M,vec4 A,vec4 B,vec3 pa,vec3 pb,vec3 pc,float tint,out float H,out vec3 RC,out vec3 FC,out float FI){
  H=0.; RC=vec3(0.); FC=vec3(0.); FI=0.;
  for(int layer=0;layer<5;layer++){
    if(float(layer)>=L.x) break;
    float depth=L.x>1.5?float(layer)/(floor(L.x+.5)-1.):1.;
    float spacing=max(mix(L.y,L.z,depth),.02), layerScale=mix(M.x,M.y,depth), layerWeight=mix(.35,1.,depth);
    float reach=ceil((1.27*layerScale*1.35+.4*spacing+M.w)/spacing);
    float ci=floor(uv.x/spacing+.5);
    for(int jr=-1;jr<=1;jr++){
      if(L.w<.5&&jr!=0) continue;
      float row=L.w<.5?0.:floor(uv.y/1.6+.5)+float(jr);
      for(int k=-6;k<=6;k++){
        if(abs(float(k))>reach) continue;
        float i=ci+float(k);
        vec3 var=sxe_h33(vec3(i*1.13,float(layer)*31.+17.+row*7.31,41.));
        vec2 center=vec2(i*spacing+var.x*spacing*.4,var.y*.75+row*1.6);
        center+=vec2(sin(t*.3+var.z*6.28),cos(t*.25+var.x*6.28))*M.w;
        float scale=layerScale*mix(.75,1.35,var.z*.5+.5);
        vec2 lu=(uv-center)/scale;
        if(dot(lu,lu)>1.6) continue;
        float tp=sin(t*M.z+var.z*10.)*.5+.5;
        vec2 dat=sxe_ring(lu,t*.7+var.z*8.,A,B);
        float h=dat.x*tp*layerWeight, f=dat.y*(.3+.85*tp)*layerWeight;
        float hs=fract(var.x*2.31+var.y*1.73+float(layer)*.27+t*.04);
        H+=h; RC+=mix(sxe_iq(hs),sx_pal(pa,pb,pc,hs),tint)*h; FC+=mix(sxe_iq(hs+.42),sx_pal(pa,pb,pc,fract(hs+.42)),tint)*f; FI+=f;
      }
    }
  }
}
// C contour count, contour width, light orbit speed, flame brightness
vec3 sxe_craters(vec2 uv,float t,vec4 L,vec4 M,vec4 A,vec4 B,vec4 C,vec3 pa,vec3 pb,vec3 pc,float tint){
  float H,FI,hx,hy,fi2; vec3 RC,FC,rc2,fc2;
  sxe_craterField(uv,t,L,M,A,B,pa,pb,pc,tint,H,RC,FC,FI);
  sxe_craterField(uv+vec2(.004,0.),t,L,M,A,B,pa,pb,pc,tint,hx,rc2,fc2,fi2);
  sxe_craterField(uv+vec2(0.,.004),t,L,M,A,B,pa,pb,pc,tint,hy,rc2,fc2,fi2);
  vec3 nrm=normalize(vec3(H-hx,H-hy,.0072));
  vec3 ld=normalize(vec3(cos(t*C.z)*.7,sin(t*C.z)*.7,.8));
  float diff=max(dot(nrm,ld),0.), spec=pow(max(dot(nrm,normalize(ld+vec3(0.,0.,1.))),0.),32.);
  vec3 avg=RC/max(H,.001);
  vec3 col=mix(mix(vec3(.015,.018,.045),pa*.25,tint),avg*.85,smoothstep(.02,.55,H));
  col=col*(.28+.95*diff)+(avg+.4)*spec*.55;
  col+=(avg+.3)*smoothstep(C.y,0.,abs(fract(H*C.x)-.5))*smoothstep(.05,.2,H)*.32;
  vec3 af=FC/max(FI,.001);
  col+=af*smoothstep(.05,.65,H)*smoothstep(.05,.5,FI)*.65;
  col+=mix(af,vec3(1.,.98,.92),smoothstep(.45,1.25,FI))*FI*1.15*C.w;
  return col;
}

/* oil: A octaves, start scale, gain, scale growth · B rotation (deg), drift rotation (deg), drift growth,
   power · C contrast, speed */
vec3 sxe_oil(vec2 pos,float t,vec4 A,vec4 B,vec2 C,vec3 rgb){
  vec2 q=vec2(0.); float result=0., s=A.y;
  vec2 aPos=abs(fract(pos)-.5)*.5;
  float r1=B.x*.0174533, r2=B.y*.0174533;
  mat2 R1=mat2(cos(r1),-sin(r1),sin(r1),cos(r1)), R2=mat2(cos(r2),-sin(r2),sin(r2),cos(r2));
  float tm=(sin(t)*.5+.5)*.2+t*C.y;
  for(int i=0;i<24;i++){
    if(float(i)>=A.x) break;
    pos*=R1;
    q=cos(pos*s+aPos+tm);
    result+=(sin(dot(q,vec2(.3))*6.283184)*.25+.25)*A.z;
    s*=A.w;
    aPos+=cos(smoothstep(0.,.15,q));
    aPos*=R2; aPos*=B.z;
  }
  result=pow(max(result,1e-6),B.w);
  return clamp(rgb/max(abs(fract(dot(q,vec2(-.24,0.)))-.5),1e-4)*C.x/result,0.,1.);
}

/* whirl: A iterations, growth step, wave frequency, tanh push · B expansion, spin, brightness, - */
vec3 sxe_whirl(vec2 P2,float tt,vec4 A,vec4 B){
  vec2 u=P2, k=u, v=vec2(0.), w=vec2(0.);
  vec4 o=vec4(1.,2.,3.,0.);
  float a=.5, t=tt, i=0.;
  for(int n=0;n<40;n++){
    i+=1.; if(i>=A.x) break;
    a+=A.y; t+=1.;
    v=cos(t-7.*u*pow(a,i))-5.*u;
    u*=mat2(cos(i+t*B.y-vec4(0.,11.,33.,0.)));
    u+=A.w*sxe_tanh2(40.*dot(u,u)*cos(1e2*u.yx+t))+B.x*a*u+.003*cos(t+4.*exp(-.01*dot(o,o)));
    w=u/(1.-2.*dot(u,u));
    o+=(1.+cos(vec4(0.,1.,3.,0.)+t))/max(length((1.+i*dot(v,v))*sin(w*3.-A.z*u.yx+t)),1e-4);
  }
  o=pow(1.-sqrt(exp(-o*o*o/B.z)),vec4(.3));
  k-=u;
  return o.xyz-dot(k,k)/250.;
}

/* orbs: A count, size, life, phase step · B width, height, falloff, life offset step */
vec3 sxe_orbs(vec2 P2,float t,vec4 A,vec4 B,vec3 pa,vec3 pb,vec3 pc,float tint){
  vec3 fin=vec3(0.); vec2 uvc=P2*.28125;
  for(int i=0;i<96;i++){
    if(float(i)>=A.x) break;
    float fi=float(i);
    vec3 col=mix(.5+.5*cos(t+uvc.xyx+vec3(fi,2.*fi+4.,4.*fi+16.)),sx_pal(pa,pb,pc,fract(fi*.618+t*.05)),tint);
    float lo=fi*B.w, off=fi*A.w;
    float cyc=floor((t-lo)/A.z)*A.z;
    vec2 pos=vec2(cos(off+cyc)*B.x,sin(2.*off+cyc)*B.y);
    float d=max(length(P2-pos)/A.y,1e-4);
    float x=mod(t-lo,A.z)/A.z, y=2.*x-1.;
    fin+=col*(1./d-B.z)*(1.-y*y*y*y);
  }
  return fin;
}

/* 4D kaliset on zooming layers: A iterations, layer step, zoom speed, scale · B constants a, b, c,
   oscillation */
vec3 sxe_k4(vec2 P2,float t,vec4 A,vec4 B){
  vec4 o=vec4(0.);
  for(int l=0;l<60;l++){
    float i=-float(l)*A.y; if(i<=-1.) break;
    float d=fract(i-A.z*t);
    vec4 c=vec4(P2*.5*d,i,0.)*A.w;
    for(int j=0;j<40;j++){
      if(float(j)>=A.x) break;
      c.xzyw=abs(c/max(dot(c,c),1e-6)-vec4(B.x-B.w*sin(t),B.y,B.z,1.-cos(t/.8))/7.);
    }
    o-=c*c.yzww*d*(d-1.)/vec4(1.,4.,1.,1.);
  }
  return o.xyz;
}

/* Kali's field over a simplex fbm: A iterations, strength, weight decay, fbm scroll · B offset xyz, fbm
   divisor · C brightness, cut · returns (field, fbm) */
vec2 sxe_hk(vec2 p){ p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(175.,100.))); return -1.+2.*fract(sin(p)*45000.); }
float sxe_kn(vec2 p){
  const float K1=.36, K2=.22;
  vec2 i=floor(p+(p.x+p.y)*K1), a=p-i+(i.x+i.y)*K2;
  vec2 o=a.x>a.y?vec2(1.,0.):vec2(0.,1.), b=a-o+K2, c=a-1.+2.*K2;
  vec3 h=max(.5-vec3(dot(a,a),dot(b,b),dot(c,c)),0.);
  vec3 n=h*h*h*h*vec3(dot(a,sxe_hk(i)),dot(b,sxe_hk(i+o)),dot(c,sxe_hk(i+1.)));
  return dot(n,vec3(70.));
}
float sxe_kfbm(vec2 uv){
  mat2 m=mat2(1.6,1.2,-1.2,1.6); float f=.5*sxe_kn(uv); uv=m*uv;
  f+=.25*sxe_kn(uv); uv=m*uv; f+=.125*sxe_kn(uv); uv=m*uv; f+=.0625*sxe_kn(uv);
  return .5+.5*f;
}
vec2 sxe_kfield(vec2 pos,float t,vec4 A,vec4 B,vec2 C){
  float fb=sxe_kfbm(pos-vec2(0.,t*A.w)), s=fb/B.w;
  vec3 p=vec3(pos,1.);
  float strength=A.y+.03*log(1e-6+fract(sin(t*10.)*4500.));
  float accum=s*3., prev=0., tw=0.;
  for(int i=0;i<24;i++){
    if(float(i)>=A.x) break;
    float mag=max(dot(p,p)*s,1e-6);
    p=abs(p)/mag+B.xyz;
    float w=exp(-float(i)/A.z);
    accum+=w*exp(-strength*pow(abs(mag-prev),2.2)); tw+=w; prev=mag;
  }
  return vec2(max(0.,C.x*accum/max(tw,1e-6)-C.y),fb);
}

/* 4D mandelbox read as colour at a few depths: A iterations, spin, twist, - · B fold scales of xyz, yzw,
   zwx, - · C layers, spacing, camera distance, falloff */
vec3 sxe_m4F(vec3 p,float tt,vec4 A,vec4 B){
  vec4 q=vec4(p,1.), jc=q;
  float a=tt*A.y; q.xz*=mat2(cos(a),sin(a),-sin(a),cos(a));
  for(int i=0;i<20;i++){
    if(float(i)>=A.x) break;
    q=clamp(q,-1.,1.)*2.-q;
    q.xyz/=max(dot(q.xyz,q.xyz),1e-6); q.yzw/=max(dot(q.yzw,q.yzw),1e-6); q.zwx/=max(dot(q.zwx,q.zwx),1e-6);
    q.xyz*=B.x; q.yzw*=B.y; q.zwx*=B.z;
    float r=-p.z*p.z*A.z; q.xy*=mat2(cos(r),sin(r),-sin(r),cos(r));
    q+=jc;
  }
  return q.xyz;
}
vec3 sxe_m4(vec2 U,float tt,vec4 A,vec4 B,vec4 C){
  vec3 rd=normalize(vec3(U,2.)), ro=vec3(0.,0.,-C.z);
  float a=tt*A.y; rd.xy*=mat2(cos(a),sin(a),-sin(a),cos(a));
  vec3 col=vec3(0.);
  for(int i=0;i<8;i++){
    if(float(i)>=C.x) break;
    vec3 cx=sxe_m4F(ro+float(i)*C.y*rd,tt,A,B); cx=1.-exp(-cx*cx);
    col+=cx*cx*exp(-float(i)*float(i)/C.w);
  }
  return col;
}

/* fog with two pulsing lights: A octaves, zoom, turn speed, bass · B nudge speed, nudge width, focus 1,
   focus 2 */
float sxe_fr(vec2 p){ return fract(sin(dot(p,vec2(12.,90.)))*5e5); }
float sxe_fn(vec3 p){
  vec2 i=floor(p.yz), f=fract(p.yz), u=f*f*(3.-2.*f);
  return mix(mix(sxe_fr(i),sxe_fr(i+vec2(1.,0.)),u.x),mix(sxe_fr(i+vec2(0.,1.)),sxe_fr(i+vec2(1.,1.)),u.x),u.y);
}
float sxe_ffbm(vec3 p,float oct,float fs){ float v=0., a=.35; for(int i=0;i<8;i++){ if(float(i)>=oct) break; v+=a*sxe_fn(p); a*=.25*(1.2+fs); } return v; }
vec3 sxe_focus(vec2 P2,float t,vec4 A,vec4 B,vec3 pa,vec3 pb,vec3 pc,float tint){
  vec2 uv2=P2*A.y; vec3 rd=normalize(vec3(uv2,-1.2));
  float dl=t*A.z, c1=cos(-dl/2.), s1=sin(-dl/2.), c2=cos(dl*3.), s2=sin(dl*3.);
  rd.yz*=mat2(c1,-s1,s1,c1); rd.xz*=mat2(c2,-s2,s2,c2);
  float bass=A.w+.5*max(0.,2.*sin(t*3.));
  vec2 nudge=vec2(B.y*cos(t*B.x),sin(t*B.x));
  float f1=length(uv2+nudge); f1=B.z/(1.+f1)*bass;
  float f2=length(uv2-nudge); f2=B.w/(1.+f2*f2)/bass;
  float fs=f1+f2;
  vec3 q=vec3(sxe_ffbm(rd,A.x,fs),sxe_ffbm(rd.yzx,A.x,fs),sxe_ffbm(rd.zxy,A.x,fs));
  vec3 cc=q*20.*sxe_ffbm(rd+q,A.x,fs);
  cc+=mix(vec3(5.,3.5,0.),pc*6.,tint)*f1+mix(vec3(-3.5,0.,7.),pb*7.-pa*3.,tint)*f2;
  return cc/25.;
}

/* a noisy ring of light with an orbiting highlight: A inner radius, radius spread, noise scale, noise
   speed · B wobble, base falloff, highlight speed, colour turn */
vec3 sxe_ringLight(vec2 st2,float t,vec4 A,vec4 B,vec3 pa,vec3 pb,vec3 pc,float tint){
  vec2 st01=st2*.5+.5;
  float tw=t*.1+((.25+.05*sin(t*.1))/(length(st01)+.507))*1.2;
  mat2 ma=mat2(cos(tw),sin(tw),-sin(tw),cos(tw));
  vec3 c1=mix(vec3(.611765,.262745,.996078)*2.,pa*2.,tint), c2=mix(vec3(.298039,.760784,.913725)*2.,pc*2.,tint), c3=mix(vec3(.2),pb*.3,tint);
  float angle=atan(st2.y,st2.x), len=length(st2);
  float n0=sxe_sn3(vec3(st2*A.z,t*A.w),.866666667,.3,301.316)*.5+.5;
  float r=mix(A.x-A.y,A.x+A.y,n0);
  float baseLight=1./(1.+abs(len-r+cos(t)*B.x)*B.y);
  float a=t*B.z;
  vec2 pos=vec2(cos(a),sin(a))*r+cos(t)*B.x;
  pos*=ma;
  float dist=distance(st2,pos);
  float hl=5.5/(1.+dist*dist*5.)/(1.+dist*10.);
  vec3 col=mix(c3,mix(c1,c2,cos(angle+t*B.w)*.5+.5),baseLight);
  return (col+hl)*smoothstep(A.x*.5,A.x,len)*smoothstep(r*1.05,r,len);
}

/* the happy star and the screen ripple */
float sxe_star(vec2 uv,float anim){
  uv=abs(uv)+1e-5;
  vec2 pos=min(uv.xy/uv.yx,anim);
  float p=2.-pos.x-pos.y;
  return (2.+p*(p*p-1.5))/(uv.x+uv.y);
}
// W amplitude, frequency (× pi), speed, wobble; off: offset of the centre
vec2 sxe_onda(vec2 u,float t,vec4 W,float off){
  vec2 uv=u*.5625+vec2(0.,off)+W.w*vec2(cos(t),sin(t));
  float d=sqrt(max(uv.x*uv.x+(uv.y+.01)*uv.y,1e-8));
  float k=max(W.y,.01)*3.14159265;
  float nd=(k*d+W.x*sin(k*d-W.z*t)/d)/k;
  nd=abs(nd)<1e-6?1e-6:nd;
  return uv*d/nd;
}
`;
