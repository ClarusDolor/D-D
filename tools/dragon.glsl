// Scène d'accueil : un dragon géant perché sous la lune, sculpté en champs de distance.
// Rendue en image par tools/generer-dragon.mjs.
#define PI 3.14159265
uniform vec2 R;          // taille de l'image
uniform vec2 OFF;        // décalage d'anticrénelage
uniform vec2 W[WN];      // contour d'une aile
uniform vec2 B[6];       // os : épaule, coude, poignet... doigts

float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float h3(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+1.),f.x),f.y); }
float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+1.),f.x),f.y),f.z); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<7;i++){ s+=a*n2(p); p=mat2(1.6,1.2,-1.2,1.6)*p+3.1; a*=.5; } return s; }
float fb3(vec3 p,int n){ float a=.5,s=0.; for(int i=0;i<n;i++){ s+=a*n3(p); p=p.yzx*2.03+1.7; a*=.5; } return s; }
float smin(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
float smax(float a,float b,float k){ return -smin(-a,-b,k); }

// segment effilé ; y = position le long du segment
float cone(vec3 p,vec3 a,vec3 b,float r1,float r2){ vec3 d=b-a; float t=clamp(dot(p-a,d)/dot(d,d),0.,1.); return length(p-a-d*t)-mix(r1,r2,t); }
float ell(vec3 p,vec3 r){ float k=length(p/r); return k*(k-1.)/max(length(p/(r*r)),1e-3); }
// courbe de Bézier : distance au trait et position
vec2 bez(vec3 p,vec3 A,vec3 Bb,vec3 C){
  vec3 a=Bb-A,b=A-2.*Bb+C,c=a*2.,d=A-p; float kk=1./dot(b,b),kx=kk*dot(a,b),ky=kk*(2.*dot(a,a)+dot(d,b))/3.,kz=kk*dot(d,a);
  float q1=ky-kx*kx,q3=q1*q1*q1,q=kx*(2.*kx*kx-3.*ky)+kz,h=q*q+4.*q3; vec2 res;
  if(h>=0.){ h=sqrt(h); vec2 x=(vec2(h,-h)-q)/2.,uv=sign(x)*pow(abs(x),vec2(1./3.)); float t=clamp(uv.x+uv.y-kx,0.,1.); vec3 v=d+(c+b*t)*t; res=vec2(dot(v,v),t); }
  else { float z=sqrt(-q1),v=acos(clamp(q/(q1*z*2.),-1.,1.))/3.,m=cos(v),n=sin(v)*1.732050808; vec2 t=clamp(vec2(m+m,-n-m)*z-kx,0.,1.);
    vec3 u=d+(c+b*t.x)*t.x,w=d+(c+b*t.y)*t.y; float du=dot(u,u),dw=dot(w,w); res=du<dw?vec2(du,t.x):vec2(dw,t.y); }
  return vec2(sqrt(res.x),res.y); }

float scales(vec2 u){ // écailles en quinconce, bord inférieur relevé
  float h=0.; for(int i=0;i<2;i++){ vec2 g=u+float(i)*vec2(.5,.5),f=fract(g)-.5; float r=h1(floor(g)+float(i)*17.);
    float e=1.-smoothstep(.30,.56,length(f*vec2(1.,.92)+vec2(0,.06))); h=max(h,e*(.62+.38*(f.y+.5)+.16*r)); } return h; }

// blocs de pierre : x = hauteur du bloc, y = distance à la fissure
vec2 blocks(vec3 p){ vec3 i=floor(p),f=fract(p); float a=9.,b=9.,id=0.; for(int x=-1;x<2;x++) for(int y=-1;y<2;y++) for(int z=-1;z<2;z++){ vec3 g=vec3(x,y,z),c=i+g; vec3 o=vec3(h3(c),h3(c+17.3),h3(c+41.7)); vec3 w=g+o-f; float d=dot(w,w); if(d<a){ b=a; a=d; id=h3(c+5.1)+dot(w,o-.5)*.9; } else if(d<b) b=d; } return vec2(id,sqrt(b)-sqrt(a)); }

struct Hit{ float d; float m; float s; vec2 uv; };  // m : 1 peau 2 membrane 3 corne 4 roche 5 œil 6 gueule ; s : ventre
Hit gH;
void tube(vec3 p,vec3 A,vec3 C0,vec3 C,float r1,float r2,float bulge,float len,float s0,float N,float spike,float belly){
  vec2 q=bez(p,A,C0,C); float t=q.y,r=mix(r1,r2,t)+bulge*sin(PI*t);
  if(q.x-r>.45+abs(gH.d)*2.){ gH.d=min(gH.d,max(q.x-r,.3)); return; }
  vec3 c=mix(mix(A,C0,t),mix(C0,C,t),t),T=normalize(mix(C0-A,C-C0,t)+1e-4),D=normalize(cross(vec3(0,0,1),T)),S=cross(T,D),v=p-c;
  float up=dot(v,D),sd=dot(v,S),a=atan(sd,up),s=s0+t*len; vec2 uv=vec2(a/(2.*PI)*N,s*N*.36);
  float vent=belly*smoothstep(2.15,2.45,abs(a)); float bump=mix(scales(uv)*.026,(.5+.5*abs(sin(s*13.)))*.03,vent)*smoothstep(0.,.25,r+.05);
  float d=q.x-r-bump;
  if(spike>0.){ float per=.27,H=spike*1.5,y=(up-r+.05)/H,g=mod(s,per)-per*.5; if(y<1.3){ float yy=clamp(y,0.,1.);
      float k=max(abs(sd)-.05*(1.-yy)-.004,abs(g-yy*yy*.13+.04)-.10*(1.-yy)); k=max(k,(y-1.)*H); k=max(max(k,-up),abs(dot(v,T))-.03); if(k*.6<d-.01&&k*.6<gH.d) gH=Hit(k*.6,3.,0.,uv); } }
  float o=gH.d; float m=smin(o,d,.14); if(d<o) gH=Hit(m,1.,vent,uv); else gH.d=m; }
void add(float d,float m,vec2 uv){ if(d<gH.d) gH=Hit(d,m,0.,uv); }
void flesh(float d,float k,vec2 uv){ float o=gH.d,m=smin(o,d,k); if(d<o) gH=Hit(m,1.,0.,uv); else gH.d=m; }

void claws(vec3 f,vec3 p,float s){ for(int i=-1;i<2;i++){ float z=float(i); vec3 b=f+vec3(-.17,-.02,z*.1)*s,e=b+vec3(-.13,-.11,z*.04)*s; flesh(cone(p,f,b,.085*s,.06*s)-.008*scales(p.xz*22.),.05,p.xz*9.); add(cone(p,b+vec3(-.02,.01,0)*s,e,.045*s,.004),3.,p.xy); } }

void wing(vec3 p,vec3 O,vec3 X,vec3 Y,float k){
  vec3 N=normalize(cross(X,Y)); vec3 l=vec3(dot(p-O,X),dot(p-O,Y),dot(p-O,N))/k; vec2 q=l.xy;
  float bb=length(max(abs(q-vec2(1.5,1.1))-vec2(1.75,1.75),0.)); bb=length(vec2(bb,max(abs(l.z)-.5,0.))); if(bb>.35){ gH.d=min(gH.d,bb*k*.9); return; }
  float f=1e9; for(int i=2;i<6;i++){ vec2 a=B[2],b=B[i]; if(i==2) b=vec2(.2,-.35); vec2 e=b-a; float t=clamp(dot(q-a,e)/dot(e,e),0.,1.); f=min(f,length(q-a-e*t)); }
  { vec2 a=B[2],e=W[3]-a; float t=clamp(dot(q-a,e)/dot(e,e),0.,1.); f=min(f,length(q-a-e*t)); }
  float z=l.z+.07*dot(q,q)*.4+.2*(1.-exp(-f*2.6))+.012*sin(q.x*9.+q.y*7.)*smoothstep(0.,.3,f);
  float d=dot(q-W[0],q-W[0]),s=1.; for(int i=0,j=WN-1;i<WN;j=i,i++){ vec2 e=W[j]-W[i],w=q-W[i],b=w-e*clamp(dot(w,e)/dot(e,e),0.,1.); d=min(d,dot(b,b)); bvec3 c=bvec3(q.y>=W[i].y,q.y<W[j].y,e.x*w.y>e.y*w.x); if(all(c)||all(not(c))) s*=-1.; }
  d=s*sqrt(d); float mem=max(abs(z)-.008,d); add(mem*k*.62,2.,vec2(f,d));
  vec3 g=vec3(q,l.z+.07*dot(q,q)*.4); float bn=.006*scales(q*15.);
  float a=cone(g,vec3(B[0],0.),vec3(B[1],.05),.17,.115)-bn; a=smin(a,cone(g,vec3(B[1],.05),vec3(B[2],0.),.12,.085)-bn,.09);
  for(int i=2;i<6;i++){ vec2 e=i==2?W[3]:B[i]; vec2 m=mix(B[2],e,.5); vec2 pr=normalize(vec2(-(e-B[2]).y,(e-B[2]).x)); m+=pr*(i==2?.03:.16); vec2 bz=bez(g,vec3(B[2],0.),vec3(m,0.),vec3(e,0.)); a=smin(a,bz.x-mix(.06,.012,bz.y)-.018*exp(-60.*(bz.y-.45)*(bz.y-.45)),.04); }
  flesh(a*k*.8,.05,q*6.); add(cone(g,vec3(B[2],0.),vec3(B[2]+vec2(-.14,.36),.08),.06,.004)*k*.8,3.,q); }

const vec3 HO=vec3(-2.08,2.86,.5);
void head(vec3 p){
  vec3 X=normalize(vec3(-.9,-.2,.42)),Z=normalize(cross(X,vec3(0,1,0))),Y=cross(Z,X); vec3 q=vec3(dot(p-HO,X),dot(p-HO,Y),dot(p-HO,Z))/1.3; q.x+=.12;
  if(length(q-vec3(.0,0,0))>1.75){ gH.d=min(gH.d,(length(q)-1.45)*1.3); return; }
  vec3 a=vec3(q.xy,abs(q.z)); vec2 uv=q.xz*13.+q.y*5.; float sc=.011*scales(vec2(q.z*12.+q.y*4.,q.x*13.));
  float d=ell(q-vec3(0.,.03,0.),vec3(.34,.22,.23));
  vec3 sn=q*vec3(1.,1.12,1.); d=smin(d,cone(sn,vec3(.12,.05,0.),vec3(.86,-.05,0.),.185,.105),.1);
  d=smin(d,length(a-vec3(.87,.03,.06))-.062,.05);                                   // naseaux
  d=smin(d,cone(a,vec3(-.1,.19,.17),vec3(.38,.135,.125),.06,.035),.05);            // arcades
  d=smin(d,cone(a,vec3(.35,.13,0.),vec3(.8,.06,0.),.045,.03),.06);                 // arête du museau
  d=smin(d,cone(a,vec3(-.1,-.1,.17),vec3(.35,-.1,.12),.09,.05),.08);               // joues
  d=smax(d,-(length(a-vec3(.945,.045,.07))-.03),.02);
  d=smax(d,-(length((a-vec3(.22,.085,.2))*vec3(.75,1.25,1.))-.062),.03);           // orbites
  float lips=.012*smoothstep(.04,.0,abs(q.y+.13-.02*sin(q.x*14.))); d-=sc*smoothstep(.95,.5,q.x)+lips*.4;
  float j=cone(q*vec3(1,1.1,1),vec3(-.08,-.2,0.),vec3(.74,-.47,0.),.12,.062); j=smin(j,cone(a,vec3(-.1,-.14,.12),vec3(.5,-.36,.085),.06,.04),.05)-sc*.8;
  j=smin(j,cone(q,vec3(.7,-.49,0.),vec3(.76,-.66,0.),.045,.004),.04);
  d=smin(d,j,.05); flesh(d*1.2,.12,uv);
  add((cone(q,vec3(.0,-.17,0.),vec3(.62,-.36,0.),.07,.035))*1.2,6.,uv);            // langue
  for(int i=0;i<7;i++){ float t=float(i)/6.,x=.3+.56*t,l=i==6?.17:i==4?.14:.085; add(cone(a,vec3(x,-.095-.02*t,.125-.05*t),vec3(x-.02,-.095-l,.125-.05*t),.024,.002)*1.1,3.,q.xy);
    float y=-.235-.2*t; add(cone(a,vec3(x-.08,y,.095-.035*t),vec3(x-.06,y+(i==6?.14:.075),.1-.035*t),.02,.002)*1.1,3.,q.xy); }
  vec2 h=bez(a,vec3(-.12,.16,.13),vec3(-.55,.52,.2),vec3(-1.05,.38,.42)); add((h.x-mix(.095,.006,h.y)-.007*sin(h.y*64.)*(1.-h.y))*1.1,3.,vec2(h.y*20.,0.));
  h=bez(a,vec3(-.18,.02,.19),vec3(-.48,.05,.3),vec3(-.74,.2,.42)); add((h.x-mix(.06,.004,h.y)-.005*sin(h.y*46.)*(1.-h.y))*1.1,3.,vec2(h.y*14.,0.));
  add(cone(a,vec3(-.2,-.12,.18),vec3(-.56,-.16,.34),.05,.004)*1.1,3.,q.xy); add(cone(a,vec3(-.12,-.2,.14),vec3(-.4,-.36,.25),.04,.003)*1.1,3.,q.xy);
  add(cone(a,vec3(.12,.2,.15),vec3(-.02,.33,.2),.035,.003)*1.1,3.,q.xy);
  add((length(a-vec3(.22,.085,.155))-.052)*1.2,5.,vec2(a.x-.225,a.y-.085)); }

Hit map(vec3 p){
  gH=Hit(1e3,0.,0.,vec2(0.));
  { // piton rocheux
    vec3 q=p-vec3(.35,-1.22,.1); float r=1.42+.42*max(-q.y,0.)+.2*sin(q.y*2.); float d=length(vec2(q.x*.82+.12,q.z*1.1))-r; d=smax(d,q.y,.3)*.7;
    if(d<.9){ float st=fb3(p*vec3(1.1,.75,1.1),5); vec2 bk=blocks(p*vec3(1.7,1.15,1.7)+st*.6),b2=blocks(p*vec3(4.6,3.2,4.6)+st); d-=.5*(st-.5)+.30*(bk.x-.5)*smoothstep(0.,.22,bk.y)+.07*(b2.x-.5)*smoothstep(0.,.2,b2.y); d+=.05*smoothstep(.1,0.,bk.y); }
    add(d*.62,4.,p.xz); }
  float b=length(p-vec3(0.,.6,.2))-4.6; if(b>.6){ gH.d=min(gH.d,b); return gH; }
  tube(p,vec3(-1.9,2.85,.42),vec3(-1.2,2.95,.22),vec3(-1.24,2.12,.12),.235,.27,0.,1.15,0.,13.,.2,1.);
  tube(p,vec3(-1.24,2.12,.12),vec3(-1.28,1.35,.02),vec3(-.7,.82,0.),.27,.54,0.,1.5,1.15,17.,.25,1.);
  tube(p,vec3(-.7,.82,0.),vec3(.1,.5,0.),vec3(1.05,.02,0.),.54,.42,.12,1.95,2.65,25.,.27,1.);
  tube(p,vec3(1.05,.02,0.),vec3(2.15,-.35,0.),vec3(2.35,-1.2,.35),.4,.23,0.,1.95,4.6,17.,.22,1.);
  tube(p,vec3(2.35,-1.2,.35),vec3(2.5,-2.05,.75),vec3(1.65,-2.1,1.35),.23,.13,0.,1.6,6.55,11.,.12,0.);
  tube(p,vec3(1.65,-2.1,1.35),vec3(.85,-2.15,1.9),vec3(.35,-1.6,1.85),.13,.02,0.,1.5,8.15,7.,0.,0.);
  { vec3 q=p-vec3(.35,-1.6,1.85); add(max(cone(q,vec3(.1,-.08,0.),vec3(-.2,.33,-.02),.13,.0),abs(q.z)-.03)*.7,3.,q.xy); }
  for(int i=0;i<2;i++){ float s=i==0?1.:-1.; vec3 q=vec3(p.xy,p.z*s); float w=.012*scales(vec2(q.z*11.+q.x*5.,q.y*12.));
    flesh(cone(q,vec3(-.55,.5,.36),vec3(-.28,-.28,.66),.36,.2)-w,.16,q.xy*9.); flesh(cone(q,vec3(-.28,-.28,.66),vec3(-.72,-.86,.62),.17,.1)-w,.07,q.xy*9.);
    add(cone(q,vec3(-.26,-.3,.68),vec3(-.02,-.36,.8),.06,.004),3.,q.xy); claws(vec3(-.76,-.95,.62),q,1.25);
    flesh(ell(q-vec3(.92,-.12,.36),vec3(.4,.5,.27))-w,.15,q.xy*9.); flesh(cone(q,vec3(.85,-.3,.46),vec3(.42,-.62,.72),.27,.17)-w,.12,q.xy*9.);
    flesh(cone(q,vec3(.42,-.62,.72),vec3(.92,-1.0,.68),.16,.09)-w,.06,q.xy*9.); flesh(cone(q,vec3(.92,-1.0,.68),vec3(.55,-1.12,.7),.09,.09)-w,.05,q.xy*9.); claws(vec3(.55,-1.12,.7),q,1.3); }
  wing(p,vec3(-.25,1.05,.3),normalize(vec3(.93,-.02,.3)),normalize(vec3(.12,1.,-.2)),1.36);
  wing(p,vec3(-.35,1.0,-.32),normalize(vec3(.62,.72,-.32)),normalize(vec3(-.74,.64,.0)),1.24);
  head(p); return gH; }

vec3 nor(vec3 p,float e){ vec3 n=vec3(0.); for(int i=0;i<4;i++){ vec3 k=2.*vec3(float(((i+3)>>1)&1),float((i>>1)&1),float(i&1))-1.; n+=k*map(p+k*e).d; } return normalize(n); }
float shadow(vec3 p,vec3 l){ float r=1.,t=.06; for(int i=0;i<34;i++){ float d=map(p+l*t).d; r=min(r,9.*d/t); t+=clamp(d,.03,.35); if(r<.01||t>6.) break; } return clamp(r,0.,1.); }

const vec2 MO=vec2(.30,.15);
vec3 sky(vec2 u){
  float y=u.y; vec3 c=mix(vec3(.25,.085,.05),vec3(.050,.040,.085),smoothstep(-.32,.12,y)); c=mix(c,vec3(.012,.018,.045),smoothstep(0.,.55,y));
  float st=h1(floor(u*420.)); c+=vec3(.8,.85,1.)*smoothstep(.9975,1.,st)*smoothstep(-.05,.25,y)*(.3+.7*h1(floor(u*420.)+9.));
  vec2 m=u-MO; float r=length(m),Rm=.335; c+=vec3(1.,.62,.32)*(.20*exp(-max(r-Rm,0.)*4.2)+.10*exp(-max(r-Rm,0.)*14.));
  if(r<Rm){ float z=sqrt(1.-r*r/(Rm*Rm)); vec2 q=m/(.55+.45*z); float a=fbm(q*7.+4.),b=fbm(q*26.+9.); float mar=smoothstep(.42,.62,fbm(q*4.2+1.3));
    vec3 k=mix(vec3(1.02,.83,.56),vec3(.60,.43,.28),mar*.75)*(.72+.5*a*.6+.28*b);
    for(int i=0;i<26;i++){ vec2 cc=(vec2(h1(vec2(i,1.)),h1(vec2(i,2.)))-.5)*.62; float cr=.006+.026*pow(h1(vec2(i,3.)),3.),l=length(q-cc)/cr; k*=1.+.30*exp(-pow((l-1.)*4.,2.))-.2*smoothstep(1.,.5,l); k+=.05*exp(-l*.35)*step(.8,h1(vec2(i,4.))); }
    c=mix(c,k*k*vec3(1.22,1.02,.86)*(.62+.4*z)*1.7,smoothstep(Rm,Rm-.0025,r)); }
  float cl=fbm(vec2(u.x*1.7,y*6.5)+vec2(fbm(u*3.),0.)*.9); float de=smoothstep(.50,.78,cl)*smoothstep(.62,.1,abs(y-.02)); float li=exp(-r*2.2);
  c=mix(c,mix(vec3(.055,.035,.05),vec3(.80,.42,.20),li*.85)*(.45+cl*.8),de*.80);
  // montagnes
  for(int i=0;i<4;i++){ float f=float(i),x=u.x*(1.5+f*.55)+f*7.3+(f>2.5?3.4:0.); float rg=1.-abs(2.*fbm(vec2(x,f*3.))-1.); float H=-.17-f*.062+.19*(rg-.62)+.035*fbm(vec2(x*7.,f)); float d=y-H;
    if(d<0.){ vec3 k=mix(vec3(.135,.065,.075),vec3(.014,.013,.024),(f+.6)/4.); float tx=fbm(vec2(u.x*22.+d*22.,y*34.)+f*5.); k*=.55+.9*tx; k+=vec3(.5,.24,.11)*smoothstep(.022,0.,-d)*(.36-.07*f)*tx*2.;
      float fog=smoothstep(0.,-.15,d)*(.5-.07*f)*(.5+fbm(vec2(u.x*3.+f,y*9.))); c=mix(k,vec3(.22,.088,.058),clamp(fog,0.,.75)); } }
  // village et château minuscules, pour donner l'échelle
  float win=0.,glow=0.,g=-.415+.012*fbm(vec2(u.x*5.,2.))+.07*exp(-pow((u.x+.34)*5.5,2.)); vec3 dark=vec3(.013,.010,.014);
  { vec2 q=u-vec2(-.34,-.352); float T[7]=float[7](-.060,-.038,-.017,.003,.021,.043,.062),H[7]=float[7](.040,.066,.052,.112,.074,.050,.034),L[7]=float[7](.0075,.0065,.0050,.0090,.0060,.0065,.0080);
    if(abs(q.x)<.06&&q.y<.026+.003*step(.5,fract(q.x*170.))) c=dark*1.5; if(abs(q.x-.006)<.022&&q.y<.044+.003*step(.5,fract(q.x*170.))) c=dark*1.3;
    for(int i=0;i<7;i++){ vec2 k=q-vec2(T[i],0.); float w=L[i],e=H[i]; if(k.y<e&&abs(k.x)<w||k.y>=e&&k.y<e+w*3.4&&abs(k.x)<(w+.002)*(1.-(k.y-e)/(w*3.4))) c=dark*(1.+2.5*smoothstep(0.,w,k.x));
      vec2 o=vec2(abs(k.x)-.0010,abs(fract(k.y/.019+.3*float(i))-.5)*.019-.0020); if(max(o.x,o.y)<0.&&k.y>.02&&k.y<e-.004&&h1(vec2(i,floor(k.y/.019+.3*float(i))))>.35) win=1.; } }
  for(int j=0;j<3;j++) for(int i=0;i<86;i++){ float f=float(i),J=float(j),x=-1.36+f*.0172+.014*h1(vec2(f,5.+J)),w=.0055+.0065*h1(vec2(f,6.+J)),e=.006+.009*h1(vec2(f,7.+J)); if(x>.12) break;
    vec2 q=u-vec2(x,-.420-.011*J+.06*exp(-pow((x+.34)*5.5,2.))+.004*h1(vec2(f,8.+J))); if(abs(q.x)>w*1.2) continue; float roof=e+w*1.5*(1.-abs(q.x)/(w*1.15)); if(q.y<roof&&q.y>-.03){ c=q.y>e?mix(vec3(.030,.018,.020),vec3(.12,.055,.035),smoothstep(-w,w,q.x)):dark*(1.1+.5*J); win=0.; }
    vec2 k=abs(q-vec2((h1(vec2(f,3.+J))-.5)*w,e*.5))-vec2(.0012,.0016); if(max(k.x,k.y)<0.&&h1(vec2(f,9.+J))>.35) win=1.; }
  glow=exp(-abs(u.y+.405)*26.)*smoothstep(.15,-.2,u.x);
  if(y<g-.035) c=mix(c,dark*(1.+2.6*fbm(u*vec2(26.,60.))),smoothstep(.0,.012,g-.035-y));
  c+=vec3(1.,.42,.13)*glow*.10*(.4+fbm(u*vec2(9.,22.))); c=mix(c,vec3(2.6,1.35,.42),win);
  return c; }

vec3 shade(vec2 u){
  vec3 bg=sky(u);
  vec3 ro=vec3(-1.,-.75,12.3),ta=vec3(-1.0,.98,0.),f=normalize(ta-ro),s=normalize(cross(f,vec3(0,1,0))),v=cross(s,f); u.x-=.27; vec3 rd=normalize(f*1.42+s*(u.x+.02)+v*u.y);
  ro+=vec3(.75,0.,0.)*0.; ro+=s*.85;
  float t=5.; Hit h; bool ok=false; for(int i=0;i<230;i++){ h=map(ro+rd*t); if(h.d<.0007*t*.35){ ok=true; break; } t+=h.d*.82; if(t>18.) break; }
  if(!ok) return bg;
  vec3 p=ro+rd*t; h=map(p); vec3 n=nor(p,.0022),V=-rd; float e=1.-max(dot(n,V),0.);
  vec3 Lm=normalize(vec3(.12,.42,-.75)),Lf=normalize(vec3(-.72,.18,.66)),Ls=normalize(vec3(.45,.9,.35));
  float ao=0.,a=.5; for(int i=1;i<6;i++){ float q=.07*float(i); ao+=a*(q-map(p+n*q).d); a*=.62; } ao=clamp(1.-2.1*ao,0.08,1.);
  vec3 al=vec3(.3); float gl=24.,sp=.35,rimK=1.; float ns=fb3(p*5.,5);
  if(h.m<1.5){ float sc=scales(h.uv); al=mix(vec3(.016,.006,.008),vec3(.26,.020,.014),smoothstep(.2,.95,sc))*(.35+1.2*ns); al=mix(al,vec3(.34,.14,.055)*(.4+.8*ns),h.s); al=mix(al,vec3(.035,.02,.025),smoothstep(.5,.72,fb3(p*1.7+3.,4))*.65*(1.-h.s)); sp=.75; gl=30.; }
  else if(h.m<2.5){ float vn=abs(fbm(p.xy*5.+p.z*3.)-.5); al=vec3(.13,.016,.013)*(.5+ns); al*=.55+.45*smoothstep(0.,.05,vn); sp=.22; gl=14.; }
  else if(h.m<3.5){ al=mix(vec3(.10,.065,.045),vec3(.62,.50,.34),smoothstep(.2,.8,ns))*(.65+.35*sin(h.uv.x*3.)); sp=.5; gl=40.; }
  else if(h.m<4.5){ al=mix(vec3(.055,.045,.05),vec3(.17,.135,.12),fb3(p*3.,6)); al=mix(al,vec3(.055,.075,.03),smoothstep(.55,.95,n.y)*smoothstep(.45,.6,fb3(p*2.3,4))*.7); sp=.12; gl=10.; }
  else if(h.m<5.5){ float r=length(h.uv)/.05; return mix(vec3(3.2,1.7,.25),vec3(1.8,.35,.03),r)*smoothstep(.10,.2,abs(h.uv.x)/.05+.02/(.25+r)); }
  else return vec3(2.6,.75,.12)*(.5+ns);
  if(h.m<4.5){ float w=h.m<1.5?26.:h.m<2.5?14.:h.m<3.5?30.:17.; vec3 q=p*w; float z=fb3(q,4); vec3 g=vec3(fb3(q+vec3(.25,0,0),4),fb3(q+vec3(0,.25,0),4),fb3(q+vec3(0,0,.25),4))-z; n=normalize(n-g*(h.m>3.5?2.4:1.5)); al*=.55+.9*z; }
  float dm=max(dot(n,Lm),0.),df=max(dot(n,Lf),0.),ds=max(dot(n,Ls),0.); float sf=df>0.?shadow(p+n*.02,Lf):0.,sm=dm>0.?shadow(p+n*.02,Lm):0.,ss=ds>0.?shadow(p+n*.02,Ls):0.;
  vec3 cm=vec3(1.,.74,.45)*5.2,cf=vec3(1.,.50,.24)*1.75,cs=vec3(.40,.52,1.)*.75;
  vec3 c=al*(cm*dm*sm+cf*df*sf+cs*ds*ss+vec3(.16,.11,.15)*ao*(1.2+.8*n.y));
  c+=al*vec3(1.,.36,.12)*.55*ao*max(-n.y,0.);
  { vec3 m=vec3(-2.75,2.42,.82)-p; float q=dot(m,m); c+=al*vec3(1.,.36,.07)*3.2*max(dot(n,m/sqrt(q)),0.)/(.10+q*1.6)*ao; } // lueur du feu dans la gueule
  c+=sp*(cm*pow(max(dot(n,normalize(Lm+V)),0.),gl)*sm*.5+cf*pow(max(dot(n,normalize(Lf+V)),0.),gl)*sf*.30+cs*pow(max(dot(n,normalize(Ls+V)),0.),gl)*ss*.5);
  c+=vec3(1.,.55,.26)*pow(e,4.)*.55*ao*smoothstep(-.5,.7,dot(n,Lm)+.35);
  if(h.m>1.5&&h.m<2.5){ // la lune traverse la membrane
    float th=exp(-h.uv.x*1.5); float vn=abs(fbm(p.xy*3.4+p.z*2.)-.5),v2=abs(fbm(p.xy*9.+2.)-.5); float tr=(.35+.9*length(bg))*(1.-.55*th); tr*=.42+.58*smoothstep(.0,.045,vn); tr*=.7+.3*smoothstep(0.,.05,v2); c+=vec3(1.,.21,.065)*tr*.52*(.55+.9*ns); }
  c=mix(c,vec3(.17,.075,.05),smoothstep(-1.9,-4.6,p.y)*.75);
  return c; }

void main(){
  vec2 u=(gl_FragCoord.xy+OFF-.5*R)/R.y; vec3 c=shade(u)*.50;
  c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14); c=pow(clamp(c,0.,1.),vec3(1./2.2)); c=mix(c,c*c*(3.-2.*c),.28);
  O=vec4(c,1.); }
