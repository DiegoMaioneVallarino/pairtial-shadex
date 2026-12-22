/**
 * GLSL for the sixth batch of Escena programable modules, after four of Shane's shaders. Every constant is
 * an argument (packed in vec4s) so the scene exposes it as a parameter:
 *
 *   filigree     a hexagonal filigree: central ring of dots, arcs through the mid-edges, double lines,
 *                quads and rivets, as a 2D distance (lines, dots) to extrude
 *   relief       the extruded relief tracer: gold lines and rivets standing on a coloured floor, seen
 *                from a camera gliding over it (BRDF, soft shadow, AO, curvature, environment reflection)
 *   Cairo        the Cairo pentagon tiling, each pentagon cut in five triangles, some of them spinning
 *                wheels, bump-lit, with a hatch of random lines
 *   blocks       isometric blocks on a triangle grid (quads built from rotated rays) with a pencil overlay
 *   enamel       a netted sphere of enamel and platinum in front of a gyroid wall, with subsurface glow
 *
 * The textures of the originals (a noise texture and a cube map) are replaced by procedural ones.
 */
export const ESCENA_HELPERS3 = /* glsl */ `
mat2 sxk_rot(float a){ float c=cos(a), s=sin(a); return mat2(c,-s,s,c); }
float sxk_h21(vec2 p){ return fract(sin(dot(p,vec2(27.619,57.583)))*43758.5453); }
float sxk_h31(vec3 p){ return fract(sin(dot(p,vec3(12.989,78.233,57.263)))*43758.5453); }
vec3 sxk_h33(vec3 p){ return fract(sin(vec3(dot(p,vec3(127.1,311.7,74.7)),dot(p,vec3(269.5,183.3,246.1)),dot(p,vec3(113.5,271.9,124.6))))*43758.5453); }
// integer hash (Fabrice's fork of IQ's Integer Hash III), as in the Cairo shader
float sxk_ih(vec2 f){ uvec2 p=floatBitsToUint(f+16384.); p=1664525U*(p>>1U^p.yx); return float(1103515245U*(p.x^(p.y>>3U)))/float(0xffffffffU); }
float sxk_dl(vec2 p,vec2 a,vec2 b){ p-=a; b-=a; float h=clamp(dot(p,b)/dot(b,b),0.,1.); return length(p-b*h); }
float sxk_dls(vec2 p,vec2 a,vec2 b){ p-=a; b-=a; float h=clamp(dot(p,b)/dot(b,b),0.,1.); float s=b.x*p.y<b.y*p.x?-1.:1.; return length(p-b*h)*s; }
float sxk_smax(float a,float b,float k){ float f=max(0.,1.-abs(b-a)/k); return max(a,b)+k*.25*f*f; }
float sxk_smin(float a,float b,float k){ float f=max(0.,1.-abs(b-a)/k); return min(a,b)-k*.25*f*f; }
// Shane's BRDF (his Common tab): GGX distribution, Schlick-Smith geometry with the Disney remapping
float sxk_ggx(float nv,float rough){ float r=.5+.5*rough, k=r*r/2.; return max(nv,.001)/(nv*(1.-k)+k); }
vec3 sxk_spec(vec3 FS,float nh,float nr,float nl,float rough){
  float alpha=pow(rough,4.), b=nh*nh*(alpha-1.)+1., D=alpha/(3.14159265*b*b);
  return FS*D*sxk_ggx(nl,rough)*sxk_ggx(nr,rough)/(4.*max(nr,.001))*3.14159265;
}
vec3 sxk_diff(vec3 FS,float nl,float type){ return (1.-FS)*(1.-type)*nl; }
float sxk_vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(sxk_h21(i),sxk_h21(i+vec2(1.,0.)),f.x),mix(sxk_h21(i+vec2(0.,1.)),sxk_h21(i+1.),f.x),f.y); }
float sxk_fbm(vec2 p){ float s=0., a=.5; for(int i=0;i<5;i++){ s+=sxk_vn(p)*a; p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return s; }
// procedural stand-ins for the originals' textures
vec3 sxk_tex(vec2 p){ float n=sxk_fbm(p*8.); return vec3(.42+.4*n)*vec3(1.,.97,.93); }
vec3 sxk_env(vec3 d){
  vec3 c=mix(vec3(.12,.11,.1),vec3(.95,.9,.85),smoothstep(-.3,.9,d.y));
  c+=smoothstep(.9,1.,abs(sin(atan(d.z,d.x)*3.)))*smoothstep(0.,.4,d.y)*.8;
  return c;
}
vec3 sxk_tex3(vec3 p,vec3 n){ n=max(n*n-.2,.001); n/=dot(n,vec3(1.)); vec3 tx=sxk_tex(p.zy), ty=sxk_tex(p.xz), tz=sxk_tex(p.xy); return mat3(tx*tx,ty*ty,tz*tz)*n; }
float sxk_extrude(float sdf,float pz,float h){ float sf=.0035; vec2 w=vec2(sdf,abs(pz)-h)+sf; return min(max(w.x,w.y),0.)+length(max(w,0.))-sf; }

/* ---- hexagonal filigree: A hex size, line width, dot size (× line), central ring (× vertex radius)
        B arc curvature, ring dots, arc dots, inner detail · returns (lines, dots, cell id) */
vec2 sxk_hv(int i,float R){ float a=3.66519143-float(i)*1.04719755; return R*vec2(cos(a),sin(a)); }
vec3 sxk_circ(vec2 a,vec2 b,vec2 c){
  vec2 ba=b-a, ca=c-a; float d=2.*(ba.x*ca.y-ba.y*ca.x);
  vec2 o=vec2(ca.y*dot(ba,ba)-ba.y*dot(ca,ca),ba.x*dot(ca,ca)-ca.x*dot(ba,ba))/d;
  return vec3(a+o,length(o));
}
vec4 sxk_fili(vec2 P,vec4 A,vec4 B){
  float gSc=A.x; vec2 s=vec2(1.,1.7320508)*gSc;
  vec4 ip=floor(vec4(P/s,P/s-.5));
  vec4 q4=P.xyxy-vec4(ip.xy+.5,ip.zw+1.)*s.xyxy;
  vec4 g=dot(q4.xy,q4.xy)<dot(q4.zw,q4.zw)?vec4(q4.xy,ip.xy):vec4(q4.zw,ip.zw+.5);
  vec2 p=g.xy;
  float lw=A.y, pw=lw*A.z, line=1e5, vert=1e5;
  float vL=gSc/1.7320508, cntrR=vL*A.w;
  float cntrRing=abs(length(p)-cntrR)-lw;
  // central ring dots
  float aN=B.y; vec2 q=p;
  float ia=floor(atan(q.y,q.x)/6.2831853*aN);
  ia=mod(ia+1.,6.)>=2.?ia:2.;
  float a2=(ia+.5)/aN;
  q=sxk_rot(-a2*6.2831853)*q; q.x-=cntrR;
  vert=min(vert,length(q)-pw);
  // the polar segment this point is in, and its arc through two mid-edges
  float a=fract(atan(p.y,-p.x)/6.2831853);
  int i=int(a*6.+1.)%6, ipN=(i+5)%6;
  vec2 vi=sxk_hv(i,vL), ei=(vi+sxk_hv(i+1,vL))*.5, eN=(sxk_hv(ipN,vL)+vi)*.5;
  vec3 cirI=sxk_circ(eN,ei,vi*B.x);
  float lineI=abs(abs(length(p-cirI.xy)-cirI.z)-lw*1.25)-lw;
  float ccLn=lineI;
  // arc dots
  q=p-cirI.xy; aN=B.z;
  ia=floor(atan(q.y,q.x)/6.2831853*aN);
  ia=mod(ia+float(i%2)*6.,12.)>=6.?ia:6.;
  a2=(ia+.5)/aN;
  q=sxk_rot(-a2*6.2831853)*q; q.x-=cirI.z; q.x=abs(q.x)-lw*1.25;
  vert=min(vert,length(q)-pw);
  // mid-edge dots
  mat2 mRD=sxk_rot(1.04719755*float(i)+.78539816);
  q=abs(mRD*(p-ei))-lw*1.25; vert=min(vert,length(q)-pw);
  q=abs((sxk_rot(.52359878)*mRD)*(p-eN))-lw*1.25; vert=min(vert,length(q)-pw);
  vec2 svQ=sxk_rot(1.04719755*(float(i)-.5))*p;
  if(B.w>.5){
    if(i%2==1){
      q=svQ; q.x+=vL*.535; q.y=abs(q.y)-lw*1.25; q=abs(q)-vec2(vL*.365,lw); line=min(line,max(q.x,q.y));
      q=svQ; q.x+=vL*.1; q=abs(q)-vec2(lw,vL*.1); line=min(line,max(q.x,q.y));
    } else {
      q=svQ; q.x+=vL*.21; q.y=abs(q.y)-lw*1.25;
      line=min(line,sxk_dl(q,vec2(0.,lw*1.6),vec2(-vL*.14,0.))-lw);
      q=svQ; q.x+=vL*.1; q.y=abs(q.y)-vL*.1*.57735; q=sxk_rot(-2.0943951)*q; q=abs(q)-vec2(lw,lw*1.8); line=min(line,max(q.x,q.y));
    }
    q=svQ; q.x+=vL*.535; q.y=abs(q.y)-lw*2.5; q.y=abs(q.y)-lw*1.25; q=abs(q)-vec2(vL*.365,0.); vert=min(vert,length(q)-pw);
    q=svQ; q.x+=vL*.62; q.y=abs(q.y)-lw*2.5; q.y=abs(q.y)-lw*1.25; q=abs(q)-vec2(vL*.28,lw); line=min(line,max(q.x,q.y));
  }
  line=max(line,-ccLn+.005); line=max(line,-cntrRing+.005);
  line=min(line,ccLn); line=min(line,cntrRing);
  line=max(line,-vert);
  return vec4(line,vert,g.zw);
}

/* ---- Cairo pentagons: A scale, vertex skew, pivot (× side/8), wheel chance · B wheel radius, spin
        period, smoothing, - · writes the triangle distance, the local point and whether it is a wheel */
vec4 sxk_cairo(vec2 p,float t,vec4 A,vec4 B,out float gTri,out vec2 gP,out float wheelOn){
  vec2 s=vec2(1.25)*A.x, sD=s/12.;
  float ySkew=sD.y*2./3.*A.y;
  vec2 v[6]; vec2 e[6];
  v[0]=vec2(-6.,-2.)*sD; v[1]=vec2(-6.,2.)*sD; v[2]=vec2(0.,4.)*sD; v[3]=vec2(6.,2.)*sD; v[4]=vec2(6.,-2.)*sD; v[5]=vec2(0.,-4.)*sD;
  for(int i=0;i<6;i++){ if(i!=2&&i!=5) v[i].y-=sign(v[i].y)*ySkew; else v[i].y+=sign(v[i].y)*ySkew; }
  for(int i=0;i<6;i++) e[i]=mix(v[i],v[(i+1)%6],.5);
  // hexagonal grid (the cell whose skewed hexagon contains the point)
  vec4 ip=floor(vec4(p/s,p/s-.5));
  vec4 q=p.xyxy-vec4(ip.xy+.5,ip.zw+1.)*s.xyxy;
  float h1=-1e5, h2=-1e5; vec2 a1=abs(q.xy), a2=abs(q.zw);
  for(int i=0;i<3;i++){ h1=max(h1,sxk_dls(a1,v[i],v[i+1])); h2=max(h2,sxk_dls(a2,v[i],v[i+1])); }
  vec4 p4=h1<h2?vec4(q.xy,ip.xy*12.):vec4(q.zw,ip.zw*12.+6.);
  // four pentagons around two pivots
  float sL=length(e[0]-e[3]);
  vec2 p0=vec2(-sL/8.*.8660254*A.z,0.), p1=p0*vec2(-1.,1.);
  vec2 e4[4]; e4[0]=e[1]; e4[1]=e[2]; e4[2]=e[4]; e4[3]=e[5];
  vec4 lnS;
  for(int i=0;i<4;i++){ vec2 pp=i==0||i==3?p0:p1; lnS[i]=sxk_dls(p4.xy,pp,e4[i]); }
  float dv=sxk_dls(p4.xy,p0,p1);
  lnS=max(lnS,-lnS.yzwx);
  lnS.xz=max(lnS.xz,vec2(-dv,dv));
  int pID=0;
  for(int i=0;i<4;i++){ if(lnS[i]<0.){ pID=i; break; } }
  vec2 pV[5];
  if(pID==0||pID==2){
    pV[0]=e4[pID]; pV[1]=pID==0?v[2]:v[5]; pV[2]=e4[(pID+1)%4];
    if(pID==0){ pV[3]=p1; pV[4]=p0; } else { pV[3]=p0; pV[4]=p1; }
  } else {
    pV[0]=e4[pID]; pV[1]=pID==1?v[3]:v[0]; pV[2]=pID==1?v[4]:v[1]; pV[3]=e4[(pID+1)%4]; pV[4]=pID==1?p1:p0;
  }
  float poly=-1e5;
  for(int i=0;i<5;i++) poly=max(poly,sxk_dls(p4.xy,pV[i],pV[(i+1)%5]));
  vec2 cntr=vec2(0.);
  for(int i=0;i<5;i++) cntr+=pV[i]/5.;
  p4.xy-=cntr; for(int i=0;i<5;i++) pV[i]-=cntr;
  // spinning wheels
  wheelOn=0.;
  float fp=float(pID)/4.;
  bool wheel=sxk_ih(p4.zw+fp+.057)<A.w;
  if(wheel&&length(p4.xy)-B.x<0.){
    float dir=sxk_ih(p4.zw+fp+.06)<.5?-1.:1.;
    float tw=smoothstep(.4,.6,fract(t/B.y+sxk_ih(p4.zw+fp+.18)))*6.2831853;
    p4.xy=sxk_rot(tw*dir)*p4.xy;
    wheelOn=1.;
  }
  float ln[5];
  for(int i=0;i<5;i++) ln[i]=sxk_dls(p4.xy,vec2(0.),pV[i]);
  float tri=0.;
  for(int i=0;i<5;i++){
    float lnI=sxk_smax(ln[i],-ln[(i+1)%5],B.z);
    if(lnI<0.){ tri=sxk_smax(poly,lnI,B.z); break; }
  }
  if(wheel) tri=sxk_smax(tri,-abs(length(p4.xy)-B.x),B.z);
  gTri=tri; gP=p4.xy;
  return vec4(poly,float(pID),p4.zw);
}
float sxk_cairoBump(vec2 p,float t,vec4 A,vec4 B){
  float gT, w; vec2 gP;
  float poly=sxk_cairo(p,t,A,B,gT,gP,w).x;
  float ew=.005;
  return -(poly+.0025)-smoothstep(0.,ew*1.5,-(gT+ew*3.))*.005;
}
float sxk_randLines(vec2 p,float sc){
  p*=sc;
  p.x+=sxk_ih(vec2(floor(p.y),7.)+.2)*sc;
  vec2 ip=floor(p); p-=ip+.5;
  float d;
  if(sxk_ih(ip+.34)<.333&&mod(ip.x,2.)==0.) d=min(length(p-vec2(-.5,0.)),length(p-vec2(.5,0.)));
  else d=abs(sxk_dls(p,vec2(-1.,0.),vec2(1.,0.)));
  return (d-1./6.)/sc;
}
// the lit Cairo pattern · C bump, light sway, line density, ambient · D colour spread (÷), colour offset, -, -
vec3 sxk_cairoCol(vec2 p,vec2 uv,float t,float sf,vec4 A,vec4 B,vec4 C,vec4 D,vec3 pa,vec3 pb,vec3 pc,float tint){
  vec3 rd=normalize(vec3(uv,.5));
  vec3 n=vec3(0.,0.,-1.);
  vec2 e=vec2(.002,0.);
  float fxL=sxk_cairoBump(p-e.xy,t,A,B), fyL=sxk_cairoBump(p-e.yx,t,A,B), fxR=sxk_cairoBump(p+e.xy,t,A,B);
  vec3 grad=vec3(fxL-fxR,fyL-fxR,0.)/e.x/2.;
  grad-=n*dot(n,grad);
  n=normalize(n+grad*C.x);
  vec3 lp=vec3(sin(t)*.3*C.y,cos(t*1.3)*.3*C.y,-1.)-vec3(uv,0.);
  float lDist=max(length(lp),.001); vec3 ld=lp/lDist;
  float atten=1./(.25+lDist*lDist*.5);
  float diff=pow(max(dot(n,ld),0.),4.);
  float spec=pow(max(dot(reflect(-ld,n),-rd),0.),16.);
  float fre=min(pow(max(1.+dot(rd,n),0.),4.),2.);
  float tri, wheel; vec2 gP;
  vec4 d4=sxk_cairo(p,t,A,B,tri,gP,wheel);
  float rnd=sxk_ih(d4.zw+d4.y/4.+.3);
  vec3 pCol=mix(.55+.45*cos(6.2831853*rnd/D.x+D.y+vec3(0.,1.,2.)),sx_pal(pa,pb,pc,rnd),tint);
  if(wheel>.5) pCol/=(.5+pCol)/1.25;
  float ew=.005;
  vec3 sv=pCol;
  pCol=mix(vec3(0.),pCol,1.-smoothstep(0.,sf,tri+ew));
  pCol=mix(pCol,min(pCol,1.)*.1,1.-smoothstep(0.,sf,tri+ew*3.));
  pCol=mix(pCol,sv,1.-smoothstep(0.,sf,tri+ew*4.));
  float pat=sxk_randLines(sxk_rot(.78539816)*gP,C.z);
  pCol=mix(pCol*1.2,pCol*.7,1.-smoothstep(0.,sf,max(pat,tri+ew*3.)));
  float amb=length(sin(n*2.)*.5+.5)/1.7320508*smoothstep(-1.,1.,-n.z)*C.w;
  vec3 col=pCol*(diff+amb+spec*vec3(1.,.7,.3)*8.+fre*vec3(.1,.3,1.)*12.);
  col*=max(-d4.x*7.+.05,0.);
  col=mix(col*1.2,col*.8,1.-smoothstep(0.,sf*2.,abs(tri+ew*5.)-ew/2.));
  return col*atten;
}

/* ---- isometric blocks on a triangle grid: A scale, ray turn, small size, large size · B colour scheme,
        pencil, inner edges, faux AO · C size beat speed, -, -, - */
vec4 sxk_triVerts(vec2 p,float scale,out mat3x2 vID,out mat3x2 v,out float gTri){
  vec2 rect=vec2(1./.8660254,1.)*scale;
  vec2 sk=vec2(rect.x*.5,0.)/scale;
  mat2 S=mat2(1.,-sk.y,-sk.x,1.), Si=inverse(S);
  p=S*p;
  vec2 id=floor(p/rect)+.5;
  p-=id*rect;
  gTri=dot(p,1./rect)<0.?1.:-1.;
  p=Si*p;
  if(gTri<0.) vID=mat3x2(vec2(-1.5,1.5),vec2(1.5,-1.5),vec2(1.5));
  else vID=mat3x2(vec2(1.5,-1.5),vec2(-1.5,1.5),vec2(-1.5));
  for(int i=0;i<3;i++) v[i]=Si*(vID[i]*rect/3.);
  vec2 ctr=(v[0]+v[1]+v[2])/3.;
  p-=ctr; v[0]-=ctr; v[1]-=ctr; v[2]-=ctr;
  return vec4(p,id*3.+(vID[0]+vID[1]+vID[2])/3.);
}
float sxk_rayLine(vec2 ro,vec2 rd,vec2 p,vec2 n){ float dn=dot(rd,n); return dn>0.?dot(p-ro,n)/dn:1e8; }
vec3 sxk_blockCol(vec3 a,vec3 b,float scheme){
  float rnd2=sxk_h31(a+.23), rnd3=sxk_h31(a+.34), rnd4=sxk_h31(a+.41);
  vec3 col=mix(a,b,.25);
  if(scheme<1.5&&rnd2<.4) col=mix(col,vec3(1.2)*dot(col,vec3(.299,.587,.114)),.9);
  if(scheme>3.5) col=mix(col,vec3(1.2)*dot(col,vec3(.299,.587,.114)),.9);
  if(scheme<2.5&&rnd3<.35){
    if(scheme<1.5) col=col.zyx;
    else { if(rnd4<.33) col=col.zyx; else if(rnd4<.66) col=col.yxz; else col=col.xzy/(3.+col.xzy)*3.5; }
  }
  if(scheme>.5&&scheme<1.5){ col=col.yxz; col/=(3.+col)/3.5; }
  return col;
}
vec3 sxk_pencil(vec3 col,vec2 p){
  float l=dot(col,vec3(.299,.587,.114));
  float n=sxk_fbm(p*3.);
  float h1=smoothstep(.35,.5,abs(fract((sxk_rot(.7)*p*6.).x+n*1.5)-.5)*2.);
  float h2=smoothstep(.35,.5,abs(fract((sxk_rot(-.7)*p*6.).x+n*1.5)-.5)*2.);
  float dark=1.-l;
  float hatch=mix(1.,h1,smoothstep(.2,.6,dark))*mix(1.,h2,smoothstep(.5,.9,dark));
  return vec3(hatch*(.85+.15*sxk_fbm(p*20.)))*vec3(1.,.98,.95)*.7;
}
vec3 sxk_blocks(vec2 p,float t,float sf,vec4 A,vec4 B,vec4 C,vec3 pa,vec3 pb,vec3 pc,float tint){
  if(B.y>.5){ vec2 offs=vec2(sxk_fbm(p*64.),sxk_fbm(p*64.+.35)); p-=(offs-.5)*.001; }
  vec2 oP=p;
  mat3x2 vID, v; float gTri;
  vec4 p4=sxk_triVerts(p,A.x,vID,v,gTri);
  p=p4.xy; vec2 ctrID=p4.zw;
  float sL=length(v[0]-v[1]);
  float ew=B.y>.5?.0055*(sxk_fbm(p*40.)*.35+.65):.004;
  mat3x2 eID;
  for(int i=0;i<3;i++) eID[i]=mix(vID[i],vID[(i+1)%3],.5);
  vec3 quad=vec3(1e5), quad1=vec3(1e5), quad2=vec3(1e5), quad3=vec3(1e5), lnDivC;
  for(int i=0;i<3;i++){
    int ip1=(i+1)%3, ip2=(i+2)%3;
    mat2 rA=sxk_rot(A.y);
    vec2 rd=-rA*normalize(v[i]);
    float tt=sxk_rayLine(v[i],rd,v[ip2],sxk_rot(A.y)*normalize(v[ip2].yx*vec2(1.,-1.)));
    vec2 rV0=v[i]-rA*normalize(v[i])*tt, rV1=v[ip1]-rA*normalize(v[ip1])*tt, rV2=v[ip2]-rA*normalize(v[ip2])*tt;
    float ln0=sxk_dls(p,rV0,v[i]), ln2=sxk_dls(p,rV2,v[ip2]);
    quad[i]=max(ln0,-ln2);
    float triL=length(rV0-rV2);
    if(gTri>0.){
      vec2 sid=ctrID+eID[ip2]*2.;
      float smSL=mix(sL*A.z,sL*A.w,smoothstep(.5,.7,sin(6.2831*sxk_h21(sid)+t*C.x)*.5+.5));
      float lnA=sxk_dls(p,rV0,rV1), lnB=sxk_dls(p,rV1,rV2), lnC=sxk_dls(p,rV2,rV0);
      quad1[i]=max(lnA+(tt-smSL-triL)*.8660254,lnB-triL*.8660254);
      quad2[(i+1)%3]=max(-lnC+(tt-smSL-triL)*.8660254,-(lnB-triL*.8660254));
      vec2 sp=rV0-normalize(rV2-v[ip2])*(tt-triL-smSL);
      lnDivC[i]=-sxk_dls(p,sp,sp+rV1-rV0);
    } else {
      float smSL=mix(sL*A.z,sL*A.w,smoothstep(.5,.7,sin(6.2831*sxk_h21(ctrID)+t*C.x)*.5+.5));
      vec2 rVA=rV0+normalize(v[i]-rV0)*(triL+smSL);
      vec2 rVB=rVA+normalize(v[ip2]-rV2)*smSL;
      vec2 rVC=rVB-normalize(v[i]-rV0)*(triL+smSL);
      vec2 rVD=rV0-normalize(v[i]-rV0)*smSL;
      quad1[i]=max(max(sxk_dls(p,rV1,rVB),sxk_dls(p,rVB,rVC)),max(sxk_dls(p,rVC,rVD),sxk_dls(p,rVD,rV1)));
      lnDivC[i]=-sxk_dls(p,rVB,rVB+rV0-v[i]);
    }
  }
  float quads=min(min(quad1[0],quad1[1]),quad1[2]);
  quads=min(quads,min(min(quad2[0],quad2[1]),quad2[2]));
  quads=min(quads,min(min(quad3[0],quad3[1]),quad3[2]));
  for(int i=0;i<3;i++){ quad3[(i+1)%3]=max(max(quad[i],-quads),-lnDivC[i]); quad[i]=max(quad[i],lnDivC[i]); }
  vec3 col=vec3(.1), shade=vec3(.9,.6,.3);
  vec3 c3B[3];
  float rmW=B.z>.5?sL/32.:-ew*1.25;
  vec3 c3[3]; c3[0]=mix(vec3(1.,1.,.5),pa*1.3,tint); c3[1]=mix(vec3(.2,.4,1.),pb*1.3,tint); c3[2]=mix(vec3(1.,.3,.6),pc*1.3,tint);
  float aoW=sf*24.*1.6;
  for(int i=0;i<3;i++){
    vec2 id=gTri<0.?ctrID:ctrID+eID[(i+2)%3]*2.;
    c3B[i]=.5+.45*cos(6.2831589*sxk_h21(id)/6.+vec3(0.,1.,2.)*1.2);
    vec3 lCol=sxk_blockCol(c3B[i],c3[i],B.x)*shade[i];
    if(B.w>.5) col=mix(col,col*.5,1.-smoothstep(0.,aoW,quad[i]));
    if(B.z>.5){ col=mix(col,(lCol+.9)*lCol,1.-smoothstep(0.,sf,quad[i]+ew)); col=mix(col,col*.2,1.-smoothstep(0.,sf,quad[i]+rmW+ew)); }
    col=mix(col,lCol,1.-smoothstep(0.,sf,quad[i]+rmW+ew*2.));
  }
  for(int i=0;i<3;i++){
    int ip1=(i+1)%3, ip2=(i+2)%3;
    vec3 lCol=sxk_blockCol(c3B[i],c3[i],B.x)*shade[ip1];
    if(B.z>.5){ col=mix(col,(lCol+.9)*lCol,1.-smoothstep(0.,sf,quad1[i]+ew)); col=mix(col,col*.2,1.-smoothstep(0.,sf,quad1[i]+rmW+ew)); }
    col=mix(col,lCol,1.-smoothstep(0.,sf,quad1[i]+rmW+ew*2.));
    lCol=sxk_blockCol(c3B[ip2],c3[i],B.x)*shade[ip1];
    if(B.z>.5){ col=mix(col,(lCol+.9)*lCol,1.-smoothstep(0.,sf,quad2[i]+ew)); col=mix(col,col*.2,1.-smoothstep(0.,sf,quad2[i]+rmW+ew)); }
    col=mix(col,lCol,1.-smoothstep(0.,sf,quad2[i]+rmW+ew*2.));
    lCol=sxk_blockCol(c3B[ip2],c3[i],B.x)*shade[ip2];
    if(B.z>.5){ col=mix(col,(lCol+.9)*lCol,1.-smoothstep(0.,sf,quad3[i]+ew)); col=mix(col,col*.2,1.-smoothstep(0.,sf,quad3[i]+rmW+ew)); }
    col=mix(col,lCol,1.-smoothstep(0.,sf,quad3[i]+rmW+ew*2.));
  }
  if(B.w>.5) col*=smoothstep(0.,.5,length(p)/sL)*.85+.5;
  if(B.y>.5){ vec3 colP=sxk_pencil(col,oP*9.*1.6); col*=colP*1.5+.5; }
  return sqrt(max(col,0.));
}

/* ---- enamel: a netted sphere in front of a gyroid wall.
   W wall distance, gyroid scale, frame width, sway · N ball radius, net frequency, net speed, net width
   R net threshold, inner shell, spin xy, spin yz · returns the distance; ids in o (inner enamel, frame, net) */
vec3 sxk_objRot(vec3 p,float t,vec4 R){ p.xy*=sxk_rot(t*R.z); p.yz*=sxk_rot(t*R.w); return p; }
float sxk_gyr(vec3 p){ return dot(sin(p),cos(p.yzx)); }
float sxk_enamelMap(vec3 p,float t,vec4 W,vec4 N,vec4 R,float useF,float fv,out vec3 o){
  vec3 q=p;
  q.xz*=sxk_rot(W.w*sin(t/4.));
  float fl=-q.z+W.x;
  q.z=mix(q.z,W.x,1.-smoothstep(0.,.05,abs(fl-.1)-.1));
  q.xy*=sxk_rot(.39269908+1.72/6.);
  q.yz*=sxk_rot(.39269908+1.72/8.);
  float srf=sxk_gyr(q*W.y)/W.y;
  float fr2D=abs(srf-.05)-W.z;
  float fr=sxk_smax(fr2D,abs(fl+.5)-.6,.05);
  float inner=sxk_smax(max(-srf+.1,-(fr2D-.05)),abs(fl+.5)-.5,.05);
  inner-=fr2D*.25;
  p=sxk_objRot(p,t,R);
  float ball=useF>.5?fv:length(p)-N.x;
  float rTaper=smoothstep(0.,.025,ball+.1);
  vec3 pn=mix(p,normalize(p)*N.x/1.1,rTaper*(1.-useF));
  float tt=t*N.z;
  float net=(dot(sin(pn*N.y+tt),cos(pn.zxy*N.y+tt))-R.x)/N.y/1.5;
  float o2D=abs(net)-N.w-rTaper*.015;
  float obj=sxk_smax(ball,o2D,.02);
  float obj2=sxk_smax(abs(obj+.01)-R.y,ball+R.y,.02);
  inner=sxk_smin(obj2,inner,.02);
  o=vec3(inner,fr,obj);
  return min(obj,min(inner,fr));
}

/* ---- the extruded relief: floor, raised lines and raised dots · RA/RB the filigree, RH heights, CA/CB the
        Cairo tiling (mode 1) · obj: (floor, lines, dots, -) · gv: (2D value, cell id, height) */
float sxk_reliefMap(vec3 p3,float t,float mode,vec4 RA,vec4 RB,vec4 RH,vec4 CA,vec4 CB,out vec4 obj,out vec4 gv){
  float fl=p3.y, line, vert; vec2 id;
  if(mode<.5){ vec4 f=sxk_fili(p3.xz,RA,RB); line=f.x; vert=f.y; id=f.zw; }
  else { float tri, w; vec2 gP; vec4 c=sxk_cairo(p3.xz,t,CA,CB,tri,gP,w); line=tri+RA.y*.5; vert=1e5; id=c.zw+c.y*.25; }
  float h=RH.x, h2=RH.y;
  float d=sxk_extrude(line,p3.y-h/2.,h/2.)+line*.05;
  float dV=sxk_extrude(vert,p3.y-h2/2.,h2/2.)+vert*.05;
  gv=vec4(min(line,vert),id,d<dV?h:h2);
  obj=vec4(fl,d,dV,1e5);
  return min(fl,min(d,dV));
}
`;
