// Scène d'accueil : un dragon perché au-dessus des montagnes, au crépuscule.
// Sculpté en champs de distance et éclairé par lancer de rayons (ombres douces, lumière du ciel, reflets).
// Rendu en image par tools/generer-dragon.mjs.
#define PI 3.14159265
uniform vec2 R;          // taille de l'image
uniform vec2 OFF;        // position du carreau
uniform float SEED;      // numéro du passage
uniform int VUE;         // 0 : accueil, 1 : écran de connexion
uniform vec4 S[NS];      // colonne vertébrale, de la tête à la queue : position et rayon
uniform float L[NS];     // longueur cumulée
uniform float Q[NS];     // la même, comptée en rayons (trame des écailles)
uniform vec2 W[WN];      // contour d'une aile
uniform vec2 B[7];       // os de l'aile : épaule, coude, poignet, bouts des doigts

/* ---------- Bruits ---------- */
float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float h3(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
vec3 h33(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+1.),f.x),f.y); }
float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+1.),f.x),f.y),f.z); }
float fbm(vec2 p,int n){ float a=.5,s=0.; for(int i=0;i<n;i++){ s+=a*n2(p); p=mat2(1.6,1.2,-1.2,1.6)*p+3.1; a*=.5; } return s; }
float fb3(vec3 p,int n){ float a=.5,s=0.; for(int i=0;i<n;i++){ s+=a*n3(p); p=p.yzx*2.03+1.7; a*=.5; } return s; }
uint sd; float rnd(){ sd=sd*747796405u+2891336453u; uint w=((sd>>((sd>>28u)+4u))^sd)*277803737u; return float((w>>22u)^w)/4294967296.; }

/* ---------- Formes ---------- */
float smin(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
float smax(float a,float b,float k){ return -smin(-a,-b,k); }
float cone(vec3 p,vec3 a,vec3 b,float r1,float r2){ vec3 d=b-a; float t=clamp(dot(p-a,d)/dot(d,d),0.,1.); return length(p-a-d*t)-mix(r1,r2,t); }
float ell(vec3 p,vec3 r){ float k=length(p/r); return k*(k-1.)/max(length(p/(r*r)),1e-3); }
vec2 bez(vec3 p,vec3 A,vec3 Bb,vec3 C){
  vec3 a=Bb-A,b=A-2.*Bb+C,c=a*2.,d=A-p; float kk=1./max(dot(b,b),1e-6),kx=kk*dot(a,b),ky=kk*(2.*dot(a,a)+dot(d,b))/3.,kz=kk*dot(d,a);
  float q1=ky-kx*kx,q3=q1*q1*q1,q=kx*(2.*kx*kx-3.*ky)+kz,h=q*q+4.*q3; vec2 res;
  if(h>=0.){ h=sqrt(h); vec2 x=(vec2(h,-h)-q)/2.,uv=sign(x)*pow(abs(x),vec2(1./3.)); float t=uv.x+uv.y-kx; for(int i=0;i<3;i++) t-=(((t+3.*kx)*t+3.*ky)*t+kz)/max(3.*((t+2.*kx)*t+ky),1e-4); t=clamp(t,0.,1.); vec3 v=d+(c+b*t)*t; res=vec2(dot(v,v),t); }
  else { float z=sqrt(-q1),v=acos(clamp(q/(q1*z*2.),-1.,1.))/3.,m=cos(v),n=sin(v)*1.732050808; vec2 t=clamp(vec2(m+m,-n-m)*z-kx,0.,1.);
    vec3 u=d+(c+b*t.x)*t.x,w=d+(c+b*t.y)*t.y; float du=dot(u,u),dw=dot(w,w); res=du<dw?vec2(du,t.x):vec2(dw,t.y); }
  return vec2(sqrt(res.x),res.y); }

struct Hit{ float d; float m; float s; vec2 uv; };  // m : 1 peau 2 membrane 3 corne 4 roche 5 œil 6 gueule ; s : ventre
Hit gH; vec3 gE; float gK;   // gE : place sur le corps (tour, longueur, rayon) ; gK : 1 sur le corps, 0 sur les membres
vec2 gA;                     // place sur l'aile (angle depuis le poignet, distance)
float gN; vec3 gV;           // écailles par tour ; écaille au point touché (hauteur, creux, numéro)
void muscle(float d,float k){ gH.d=smin(gH.d,d,k); }   // gonfle la chair sans toucher au sens des écailles
/** Muscle allongé le long d'un os : il s'épaissit au milieu et s'affine vers les tendons. */
float fuseau(vec3 p,vec3 a,vec3 b,float r1,float r2,float g){ vec3 d=b-a; float t=clamp(dot(p-a,d)/dot(d,d),0.,1.); return length(p-a-d*t)-mix(r1,r2,t)-g*sin(PI*sqrt(t))*(1.-t*.3); }
void add(float d,float m,vec2 uv){ if(d<gH.d) gH=Hit(d,m,0.,uv); }
void flesh(float d,float k){ float o=gH.d,m=smin(o,d,k); gK*=smoothstep(-k*.5,k,d-o); if(d<o) gH=Hit(m,1.,gH.m==1.&&o-d<k?gH.s*smoothstep(k,0.,o-d):0.,gH.uv); else gH.d=m; }

/** Membre : un os habillé de chair, avec ses propres rangs d'écailles. */
void limb(vec3 p,vec3 a,vec3 b,float r1,float r2,float k,float id){
  vec3 d=b-a; float l=length(d); vec3 T=d/l; float t=clamp(dot(p-a,T)/l,0.,1.),r=mix(r1,r2,t); vec3 v=p-a-d*t; float dd=length(v)-r,o=gH.d;
  vec3 U=normalize(cross(T,vec3(.31,.2,.93))),V=cross(T,U);
  if(dd<o){ gE=vec3(atan(dot(v,V),dot(v,U)),id*9.+l*log(r/r1)/(r2-r1)+(dot(p-a,T)-t*l)/r,r); gK=smoothstep(0.,k*.7,o-dd); gN=40.; } else gK*=smoothstep(0.,k*.7,dd-o);
  float m=smin(o,dd,k); if(dd<o) gH=Hit(m,1.,0.,gH.uv); else gH.d=m; }

/* ---------- Corps ---------- */
void spine(vec3 p){
  float best=1e3; vec2 bu=vec2(0.); gK=0.; float bv=0.,sp=1e3,bq=1e3;
  for(int i=1;i<NS-1;i++){
    vec4 A=i==1?S[0]:.5*(S[i-1]+S[i]),C0=S[i],C=i==NS-2?S[NS-1]:.5*(S[i]+S[i+1]);
    vec3 md=(A.xyz+C0.xyz+C.xyz)/3.; float rr=max(length(A.xyz-md),length(C.xyz-md))+max(A.w,max(C0.w,C.w)); float bd=length(p-md)-rr;
    if(bd>.4&&bd>.0){ best=min(best,bd); continue; }
    vec2 q=bez(p,A.xyz,C0.xyz,C.xyz); float t=q.y,r=mix(mix(A.w,C0.w,t),mix(C0.w,C.w,t),t);
    vec3 c=mix(mix(A.xyz,C0.xyz,t),mix(C0.xyz,C.xyz,t),t),T=normalize(mix(C0.xyz-A.xyz,C.xyz-C0.xyz,t)+1e-4),D=normalize(cross(vec3(0,0,1),T)),Z=cross(T,D),v=p-c;
    float up=dot(v,D),sd=dot(v,Z),a=atan(sd,up),s=mix(L[i-1],L[i],t);
    float keel=.06*r*smoothstep(.5,.0,abs(a));                      // arête du dos
    float d=q.x-r-keel; float vent=smoothstep(2.05,2.5,abs(a))*smoothstep(8.2,6.6,s);
    if(d<best){ best=d; bu=vec2(a,s); bv=vent; gK=1.; gN=62.; }
    if(q.x<bq){ bq=q.x; gE=vec3(a,mix(Q[i-1],Q[i],t),r); }          // l'axe le plus proche, pas la sphère la plus grosse : sinon les écailles s'étirent aux jointures
    float per=.19+.15*smoothstep(0.,2.8,s),H=(.20+.30*smoothstep(.2,2.2,s)*smoothstep(9.,4.,s))*smoothstep(13.5,9.,s)+.02; // crête
    float y=(up-r+.05)/H; if(y<1.6&&up>0.&&t>0.&&t<1.){ float yy=clamp(y,0.,1.),g=mod(s,per)-per*.5+.04,cv=g-yy*yy*H*.75; float k=length(vec2(max(abs(cv)-.30*per*(1.-yy)*(1.-.35*yy),0.),max(abs(sd)-.035*(1.-yy),0.)))-.006; k=max(k,(y-1.)*H); sp=min(sp,k*.6); } }
  float o=gH.d; if(best<o) gH=Hit(best,1.,bv,bu); add(sp,3.,bu); }

void foot(vec3 f,vec3 p,float s,vec3 fw){ // quatre doigts griffus
  vec3 sd=normalize(vec3(-fw.z,0.,fw.x)); flesh(ell(p-f-fw*.02*s,vec3(.14,.09,.14)*s),.08);
  for(int i=0;i<4;i++){ float a=i==3?PI*.93:(float(i)-1.)*.46; vec3 d=fw*cos(a)+sd*sin(a); float l=i==3?.15:i==1?.27:.23; vec3 b=f+(d*l*.55+vec3(0.,.05,0.))*s,e=f+(d*l+vec3(0.,-.03,0.))*s,g=e+(d*.17+vec3(0.,-.085,0.))*s;
    flesh(cone(p,f,b,.075*s,.062*s),.05*s); flesh(cone(p,b,e,.062*s,.05*s),.03*s); vec2 h=bez(p,e,e+(d*.11+vec3(0.,.03,0.))*s,g); add(h.x-mix(.043,.003,h.y)*s,3.,vec2(h.y*6.,0.)); } }

void legs(vec3 p){
  float sg=p.z<0.?1.:0.; vec3 q=vec3(p.xy,abs(p.z)); float b=length(q-vec3(.5,.8,.8))-2.35; if(b>.4){ gH.d=min(gH.d,b); return; }
  vec3 w=q; w.x+=sg*.42; // avant : une patte en retrait de l'autre
  muscle(ell(w-vec3(-.36,1.78,.60),vec3(.46,.70,.34)),.36);                                   // épaule
  limb(w,vec3(-.42,1.56,.80),vec3(.04,.74,1.00),.31,.19,.17,1.); muscle(fuseau(w,vec3(-.36,1.50,.86),vec3(.02,.80,1.02),.20,.10,.07),.14);
  limb(w,vec3(.04,.74,1.00),vec3(-.62,-.32,1.00),.19,.110,.09,2.); muscle(fuseau(w,vec3(.02,.68,1.00),vec3(-.52,-.20,1.00),.15,.07,.05),.12);
  add(cone(w,vec3(.10,.78,1.0),vec3(.52,.92,1.10),.085,.004),3.,w.xy*3.); add(cone(w,vec3(.0,.50,1.04),vec3(.26,.50,1.12),.05,.003),3.,w.xy*3.);
  foot(vec3(-.70,-.46,1.01),w,1.75,normalize(vec3(-1.,0.,.16)));
  w=q; w.x-=sg*.38; // arrière : fléchies, prêtes à bondir
  muscle(ell(w-vec3(1.62,.78,.66),vec3(.62,.68,.40)),.34);
  limb(w,vec3(1.72,.78,.74),vec3(1.06,.26,1.12),.42,.23,.16,3.); muscle(fuseau(w,vec3(1.70,.74,.82),vec3(1.10,.28,1.10),.32,.17,.06),.16);
  limb(w,vec3(1.06,.26,1.12),vec3(1.86,-.08,1.08),.22,.115,.09,4.); muscle(fuseau(w,vec3(1.10,.22,1.10),vec3(1.80,-.08,1.08),.17,.08,.05),.12);
  limb(w,vec3(1.86,-.08,1.08),vec3(1.52,-.42,1.08),.15,.135,.06,5.); add(cone(w,vec3(1.90,-.06,1.08),vec3(2.22,.10,1.10),.07,.004),3.,w.xy*3.);
  foot(vec3(1.40,-.46,1.09),w,1.75,normalize(vec3(-1.,0.,.22))); }

/* ---------- Ailes ---------- */
float poly(vec2 q){ float d=dot(q-W[0],q-W[0]),s=1.; for(int i=0,j=WN-1;i<WN;j=i,i++){ vec2 e=W[j]-W[i],w=q-W[i],b=w-e*clamp(dot(w,e)/dot(e,e),0.,1.); d=min(d,dot(b,b)); bvec3 c=bvec3(q.y>=W[i].y,q.y<W[j].y,e.x*w.y>e.y*w.x); if(all(c)||all(not(c))) s*=-1.; } return s*sqrt(d); }
float cup(vec2 q){ return .045*dot(q-vec2(.9,1.2),q-vec2(.9,1.2))-.06; }                       // creux général de l'aile
void wing(vec3 p){
  float sg=p.z<0.?-1.:1.; vec3 q3=vec3(p.xy,abs(p.z)); float k=1.50; vec3 O=vec3(-.10,2.36,.40);
  vec3 X=normalize(sg>0.?vec3(.90,-.22,.40):vec3(.76,.64,.10)),Y=normalize(sg>0.?vec3(.32,1.,.16):vec3(-.64,.76,.34)); Y=normalize(Y-X*dot(X,Y)); vec3 N=cross(X,Y);
  vec3 l=vec3(dot(q3-O,X),dot(q3-O,Y),dot(q3-O,N))/k; vec2 q=l.xy;
  vec3 bx=max(abs(vec3(q-vec2(1.6,.9),l.z-.3))-vec3(1.85,2.2,.9),0.); float bb=length(bx); if(bb>.25){ gH.d=min(gH.d,bb*k*.8); return; }
  float g=cup(q),lz=(l.z-g); float f=1e3,an=0.; // distance au doigt le plus proche
  for(int i=3;i<7;i++){ vec2 a=B[2],e=B[i]-a; float t=clamp(dot(q-a,e)/dot(e,e),0.,1.); f=min(f,length(q-a-e*t-vec2(-e.y,e.x)*.10*t*(1.-t)*2.)); }
  { vec2 a=B[0],e=B[1]-a; float t=clamp(dot(q-a,e)/dot(e,e),0.,1.); f=min(f,length(q-a-e*t)); a=B[1]; e=B[2]-a; t=clamp(dot(q-a,e)/dot(e,e),0.,1.); f=min(f,length(q-a-e*t)); }
  vec2 w=q-B[2]; an=atan(w.y,w.x); float far=length(w);
  float z=lz+.11*(1.-exp(-f*f*9.))+.006*sin(an*38.+1.5*sin(far*2.))*smoothstep(.0,.25,f)*smoothstep(.2,1.4,far);
  float d=poly(q)+.008*(n2(q*7.)-.5); float mem=smax(abs(z)-.026,d,.03); if(mem*k*.55<gH.d) gA=vec2(an,far); add(mem*k*.55,2.,vec2(f,d));   // bord net : plus de trous ni de coulures
  vec3 u=vec3(q,lz); float a=cone(u,vec3(B[0],0.),vec3(B[1],.03),.15,.10); a=smin(a,ell(u-vec3(mix(B[0],B[1],.45),.0),vec3(.17,.22,.13)),.12); a=smin(a,cone(u,vec3(B[1],.03),vec3(B[2],0.),.105,.06),.06); a=smin(a,length(u-vec3(B[2],0.))-.075,.05);
  for(int i=3;i<7;i++){ vec2 e=B[i]-B[2],m=B[2]+e*.5+vec2(-e.y,e.x)*.10; vec2 h=bez(u,vec3(B[2],0.),vec3(m,0.),vec3(B[i],0.)); float j=exp(-90.*(h.y-.42)*(h.y-.42))+exp(-120.*(h.y-.74)*(h.y-.74)); a=smin(a,h.x-mix(.048,.007,sqrt(h.y))-.010*j*(1.-h.y*.6),.03); }
  { float o=gH.d,x=a*k*.75; bool c=x<o; float mm=gH.m; gE=c?vec3(an*2.,far*9.,.09):gE; gN=c?40.:gN; gK=c?0.:gK; gH.d=smin(o,x,.13); if(c){ gH.m=min(B[2].y,q.y)<B[2].y&&q.x<.75&&f<.16&&far>.2&&q.y<B[2].y-.1&&q.x<.62?1.:2.; gH.s=0.; gH.uv=vec2(f,-1.); gA=vec2(an,far); } } vec2 h=bez(u,vec3(B[2],0.),vec3(B[2]+vec2(-.02,.17),.02),vec3(B[2]+vec2(-.20,.26),.05)); add((h.x-mix(.042,.003,h.y))*k*.75,3.,vec2(h.y*6.,0.)); }

uniform vec3 HO,HX;
/* ---------- Tête ---------- */
float wedge(vec3 q,float x0,float x1,vec4 a,vec4 b,float r){ // museau à pans : (y, demi-hauteur, demi-largeur)
  float t=clamp((q.x-x0)/(x1-x0),0.,1.); vec4 k=mix(a,b,t); vec3 d=vec3(q.x-mix(x0,x1,t),abs(q.y-k.x)-k.y+r,abs(q.z)-k.z+r); return length(vec3(d.x,max(d.yz,0.)))+min(max(d.y,d.z),0.)-r; }
void head(vec3 p){
  vec3 X=HX,Z=normalize(cross(X,vec3(0,1,0))),Y=cross(Z,X); const float K=.82; vec3 q=vec3(dot(p-HO,X),dot(p-HO,Y),dot(p-HO,Z))/1.02; q.x-=max(q.x-.22,0.)*.04; q.yz*=1.08;
  float bd=length(q-vec3(-.15,.10,0.))-1.5; if(bd>.3){ gH.d=min(gH.d,bd*K); return; }
  vec3 a=vec3(q.xy,abs(q.z));
  float d=ell(q-vec3(-.04,.02,0.),vec3(.38,.22,.24));
  d=smin(d,wedge(q,.04,.93,vec4(.02,.165,.165,0.),vec4(-.105,.052,.058,0.),.045),.10);
  d=smin(d,cone(q,vec3(.90,-.085,0.),vec3(1.01,-.205,0.),.050,.012),.05);                               // bec crochu
  d=smin(d,ell(a-vec3(.86,-.015,.055),vec3(.12,.060,.052)),.05);                              // naseaux
  d=smin(d,cone(a,vec3(.40,.135,.07),vec3(.80,.035,.050),.036,.024),.05);                    // arêtes du museau
  d=smin(d,cone(a,vec3(-.28,.25,.23),vec3(.42,.115,.135),.090,.022),.035);                   // arcade lourde au-dessus de l'œil
  d=smin(d,ell(a-vec3(-.12,-.08,.19),vec3(.24,.17,.10)),.07);                                // muscle de la mâchoire
  d=smin(d,cone(a,vec3(-.06,-.03,.245),vec3(.52,-.075,.125),.050,.018),.03);                 // pommette
  d=smax(d,-ell(a-vec3(.915,-.020,.092),vec3(.050,.020,.025)),.02);                          // narine
  d=smax(d,-ell(a-vec3(.205,.045,.215),vec3(.105,.050,.058)),.03);                           // orbite
  d=smax(d,-ell(a-vec3(.46,.015,.190),vec3(.21,.052,.060)),.04);                             // creux sous l'arête
  for(int i=0;i<4;i++){ float f=float(i); d=smin(d,cone(a,vec3(.52+.09*f,.07-.02*f,.05),vec3(.47+.09*f,-.02-.012*f,.135-.012*f),.013,.007),.02); } // plis du museau
  float lip=q.y+.135+.035*sin(q.x*9.+.4)*smoothstep(.2,.5,q.x)+.02*q.x+.05*smoothstep(.86,.95,q.x); d=smax(d,-(lip+.012),.02);
  // mâchoire, ouverte
  float ja=.36; vec3 j=q-vec3(-.12,-.13,0.); j.xy=mat2(cos(ja),sin(ja),-sin(ja),cos(ja))*j.xy; vec3 ab=vec3(j.xy,abs(j.z));
  float m=wedge(j,-.02,.90,vec4(-.045,.080,.170,0.),vec4(-.022,.022,.040,0.),.020); m=smin(m,cone(ab,vec3(-.08,-.02,.14),vec3(.42,-.085,.11),.085,.03),.06); m=smin(m,cone(j,vec3(.80,-.02,0.),vec3(.98,.060,0.),.030,.004),.04);
  float jm=smax(m,-ell(j-vec3(.46,.035,0.),vec3(.44,.060,.085)),.02);
  d=smin(d,jm,.022); float o=gH.d; flesh(d*K*.9,.24); if(d*K*.9<o) gE.z=-1.;
  muscle(cone(a,vec3(-.12,-.08,.15),vec3(.08,-.20,.13),.085,.040)*K,.08);                     // coin de la gueule
  vec2 tg=bez(j,vec3(.02,.0,0.),vec3(.40,.07,0.),vec3(.74,.02,.0)); add((tg.x-mix(.060,.018,tg.y))*K*.8,6.,q.xy);           // langue
  for(int i=0;i<10;i++){ float t=float(i)/9.,x=.24+.66*t,s=i==8?.115:i==5?.085:i%2==0?.048:.034,z=mix(.126,.056,t); vec2 h=bez(a,vec3(x,-.105-.035*t,z),vec3(x+.016,-.13-.035*t-s*.5,z+.010),vec3(x-.024,-.12-.035*t-s,z-.004)); add((h.x-mix(.019,.0012,h.y)*(.7+s*4.))*K,3.,vec2(h.y,99.));
    s=i==9?.105:i==6?.07:i%2==0?.044:.032; z=mix(.098,.046,t); x=.22+.60*t; h=bez(ab,vec3(x,-.01,z),vec3(x+.012,.02+s*.5,z+.010),vec3(x-.020,.02+s,z)); add((h.x-mix(.018,.0012,h.y)*(.7+s*3.))*K,3.,vec2(h.y,99.)); }
  add(cone(j,vec3(.80,-.035,0.),vec3(.64,-.22,0.),.030,.002)*K,3.,vec2(3.,0.)); add(cone(j,vec3(.62,-.050,0.),vec3(.46,-.21,0.),.028,.002)*K,3.,vec2(3.,0.)); add(cone(q,vec3(.84,.03,0.),vec3(.68,.19,0.),.040,.002)*K,3.,vec2(3.,0.));   // pointes du menton et du nez
  // cornes : deux grandes, puis une couronne de pointes
  vec2 h=bez(a,vec3(-.20,.20,.165),vec3(-.66,.50,.34),vec3(-1.36,.36,.40)); float rg=.0065*sin(h.y*h.y*34.+h.y*60.)*(1.-h.y); add((h.x-mix(.115,.004,pow(h.y,.75))-rg)*K*.9,3.,vec2(h.y*9.,0.));
  h=bez(a,vec3(-.26,.10,.215),vec3(-.60,.20,.40),vec3(-.98,.10,.50)); add((h.x-mix(.068,.003,h.y)-rg*.6)*K*.9,3.,vec2(h.y*7.,0.));
  h=bez(ab,vec3(-.04,-.06,.17),vec3(-.24,-.16,.25),vec3(-.46,-.32,.26)); add((h.x-mix(.045,.003,h.y))*K*.9,3.,vec2(h.y*6.,0.));
  for(int i=0;i<4;i++){ float t=float(i); vec3 b=vec3(.30-.15*t,.135+.030*t,.135+.022*t); add((cone(a,b,b+vec3(-.16-.04*t,.055+.030*t,.030),.022+.004*t,.002))*K,3.,vec2(3.,0.)); add((cone(ab,vec3(.20+.17*t,-.078+.013*t,.098-.015*t),vec3(.06+.17*t,-.165+.02*t,.125-.015*t),.022,.002))*K,3.,vec2(3.,0.)); }
  // couronne de pointes couchées vers l'arrière, de la nuque à la mâchoire
  for(int i=0;i<9;i++){ float f=float(i),g=-1.0+.28*f,l=.42+.34*h1(vec2(f,3.)); vec3 b=vec3(-.16-.05*cos(g*2.),.03+.20*sin(g),.21*cos(g)),e=b+vec3(-l,.20*l+.42*l*sin(g),.30*l*cos(g)); vec2 c=bez(a,b,mix(b,e,.5)+vec3(-.03,-.05,.04),e); add((c.x-mix(.036,.002,c.y))*K*.9,3.,vec2(c.y*6.,0.)); }
  muscle(ell(a-vec3(.205,.092,.175),vec3(.115,.026,.052))*K,.02);                              // paupière
  add((length(a-vec3(.205,.050,.155))-.050)*K,5.,vec2(a.x-.215,a.y-.050)); }

/* ---------- Rocher ---------- */
float crag(vec2 p,int n){ // sommet érodé : plat sous les pattes, arêtes autour
  vec2 c=p-vec2(1.8,.9); float r=length(c*vec2(.30,.40))+.35*(n2(p*.9+4.)-.5); float e=smoothstep(.95,2.6,r); float a=1.,s=0.,w=1.; vec2 q=p*.62+vec2(1.7,5.2);
  for(int i=0;i<n;i++){ float k=1.-abs(2.*n2(q)-1.); k*=k; s+=a*k*w; w=clamp(k*1.6,0.,1.); q=mat2(1.6,1.2,-1.2,1.6)*q*1.03+1.3; a*=.48; }
  return -.66+.14*(s-.8)*smoothstep(.5,1.3,r)-.1*e+e*(s-.95)*1.5-.95*pow(max(r-1.0,0.),1.15); }
float appui(vec2 p,float h){ // le sol monte ou descend jusqu'à toucher les pattes et la queue
  for(int i=0;i<4;i++){ vec2 f=i==0?vec2(-.98,1.03):i==1?vec2(-1.42,-1.03):i==2?vec2(1.14,1.11):vec2(1.52,-1.11); f=p-f; h=mix(h,-.585,exp(-pow(dot(f,f)*2.0,2.))); }
  for(int i=10;i<NS-2;i++){ vec4 a=.5*(S[i-1]+S[i]),b=.5*(S[i]+S[i+1]); vec2 d=b.xz-a.xz; float t=clamp(dot(p-a.xz,d)/dot(d,d),0.,1.); vec2 v=p-a.xz-d*t; vec4 m=mix(a,b,t); if(m.y-m.w<-.2) h=mix(h,m.y-m.w*.90,exp(-pow(dot(v,v)*5.,2.))); }
  return h; }
float rock(vec3 p){ if(p.y>1.2) return (p.y-.75)*.6; float h=p.y-appui(p.xz,crag(p.xz,9)),e=smoothstep(-.62,-1.1,p.y); h-=e*(.95*(1.-abs(2.*fb3(p*vec3(.85,1.0,.85)+2.,6)-1.)-.72)+.16*(fb3(vec3(p.x*1.2,p.y*5.+p.x,p.z*1.2),4)-.5)); return h*.24; }
float gHd,gSc;
vec3 vor(vec3 p){ vec3 i=floor(p),f=fract(p); float a=9.,b=9.,id=0.; for(int x=-1;x<2;x++) for(int y=-1;y<2;y++) for(int z=-1;z<2;z++){ vec3 g=vec3(x,y,z),o=h33(i+g); vec3 w=g+o*.85-f; float d=dot(w,w); if(d<a){ b=a; a=d; id=h3(i+g+7.); } else if(d<b) b=d; } return vec3(sqrt(a),sqrt(b)-sqrt(a),id); }
vec3 peau(vec3 p);
Hit map(vec3 p){
  gH=Hit(1e3,0.,0.,vec2(0.)); add(rock(p),4.,p.xz); float o=gH.d; gH.d=1e3; gH.m=0.;
  float b=length(p-vec3(1.,2.1,.4))-6.3; if(b>.6) return Hit(min(b,o),4.,0.,p.xz);
  spine(p); muscle(ell(p-vec3(-.52,1.78,0.),vec3(.74,.86,.62)),.25); legs(p); head(p); wing(p);
  if(gH.m<1.5){ if(gH.d<.07){ gV=peau(p); gH.d-=gV.x; } else gH.d-=.05; }                       // les écailles ont une vraie épaisseur
  else if(gH.m<2.5){ if(gH.d<.09){ // membrane de cuir tendue : plis fins qui rayonnent du poignet, grain très léger
      vec2 u=gA+.05*vec2(n3(p*2.)-.5,n3(p*2.+6.)-.5); float a=.5+.5*sin(u.x*30.+2.*n2(vec2(u.x*4.,u.y*1.3))),b=.5+.5*sin(u.x*71.+u.y*3.);
      gV=vec3(0.,a,b); float e=smoothstep(.0,.16,-gH.uv.y*step(gH.uv.y,-.0001)+.04)*smoothstep(.06,.50,gA.y)*smoothstep(.02,.14,gH.uv.x);
      gH.d-=e*(.006*a*a+.002*b)+.0012*fb3(p*34.,2); } else gH.d-=.04; }
  if(o<gH.d) gH=Hit(o,4.,0.,p.xz); return gH; }

vec3 nor(vec3 p,float e){ vec3 n=vec3(0.); for(int i=0;i<4;i++){ vec3 k=2.*vec3(float(((i+3)>>1)&1),float((i>>1)&1),float(i&1))-1.; n+=k*map(p+k*e).d; } return normalize(n); }
float march(vec3 ro,vec3 rd,float t,float tm,int n){ for(int i=0;i<n;i++){ float d=map(ro+rd*t).d; if(d<.0005*(1.+t*.3)) return t; t+=d*.72; if(t>tm) return -1.; } return t; }

/* ---------- Ciel, montagnes, brume ---------- */
const vec3 SUN=normalize(vec3(.83,.105,-.50));      // soleil couchant, derrière le dragon
const vec3 KEY=normalize(vec3(-.62,.62,.12));       // grande lumière douce, devant à gauche
vec3 env(vec3 d){ // lumière du ciel sans détail, pour l'éclairage
  float y=d.y,s=max(dot(normalize(vec3(d.x,0.,d.z)+1e-4),normalize(vec3(SUN.x,0.,SUN.z))),0.);
  vec3 c=mix(vec3(.30,.20,.20),vec3(.085,.12,.20),smoothstep(-.02,.45,y)); c=mix(c,vec3(1.25,.56,.22),pow(s,3.)*exp(-abs(y)*4.5)); c=mix(c,vec3(.045,.038,.042),smoothstep(.0,-.25,y)); return c; }

vec3 skyc(vec3 d){
  float y=max(d.y,0.),s=max(dot(d,SUN),0.),az=max(dot(normalize(d.xz),normalize(SUN.xz)),0.);
  vec3 c=mix(vec3(.25,.180,.150),vec3(.072,.088,.122),smoothstep(0.,.16,y)); c=mix(c,vec3(.028,.042,.080),smoothstep(.08,.55,y));
  c+=vec3(.95,.36,.11)*exp(-y*9.)*pow(az,5.)*.9; c+=vec3(1.,.55,.24)*(.55*pow(s,42.)+1.6*pow(s,700.));
  // nuages étirés, éclairés par-dessous
  if(d.y>.005){ vec2 q=d.xz/(d.y+.09); vec2 wq=q*vec2(.75,.75)+vec2(7.3,2.); wq+=1.1*vec2(fbm(wq*.8,4),fbm(wq*.8+5.2,4)); float k=fbm(wq,7),k2=fbm(wq+normalize(SUN.xz)*.28,6);
    float de=smoothstep(.47,.78,k)*smoothstep(.0,.07,d.y)*smoothstep(.85,.2,d.y); float li=clamp((k-k2)*3.2+.45,0.,1.4);
    vec3 cc=mix(vec3(.046,.053,.070),vec3(.90,.42,.20)*(.25+.95*pow(az,3.)),li*li*exp(-d.y*2.2)); c=mix(c,cc,de*.85); }
  return c; }

float terr(vec2 p,int n){ float a=1.,s=0.,w=1.; vec2 q=p*.115+vec2(3.7,8.4); for(int i=0;i<n;i++){ float r=1.-abs(2.*n2(q)-1.); r*=r; s+=a*r*w; w=clamp(r*1.5,0.,1.); q=mat2(1.6,1.2,-1.2,1.6)*q*1.02+1.3; a*=.47; } return s*3.6; }
vec3 back(vec3 rd){
  vec3 sk=skyc(rd); if(rd.y>.17) return sk;
  vec3 ro=vec3(0.,5.6,0.); float t=7.,h=0.; bool hit=false; for(int i=0;i<480;i++){ vec3 p=ro+rd*t; h=p.y-terr(p.xz,8); if(h<.0003*t){ hit=true; break; } t+=h*.28; if(t>190.||(rd.y>0.&&p.y>9.5)) break; }
  vec3 hz=skyc(normalize(vec3(rd.x,.012,rd.z)))*.92; vec3 c=sk;
  if(hit){ vec3 p=ro+rd*t; float e=.0016*t; float a=terr(p.xz,12); vec3 n=normalize(vec3(a-terr(p.xz+vec2(e,0.),12),e,a-terr(p.xz+vec2(0.,e),12)));
    float sn=smoothstep(.50,.72,n.y+.10*fbm(p.xz*3.,4))*smoothstep(3.2,5.2,p.y+fbm(p.xz*1.5,4)); vec3 al=mix(vec3(.045,.040,.042)*(.6+fbm(p.xz*5.,5)),vec3(.50,.53,.60),sn*.85);
    float sh=1.,u=.15; for(int i=0;i<26;i++){ vec3 q=p+SUN*u; float k=q.y-terr(q.xz,6); sh=min(sh,10.*k/u); if(sh<0.) break; u+=clamp(k,.06,1.4); } sh=clamp(sh,0.,1.);
    c=al*(vec3(1.7,.72,.30)*max(dot(n,SUN),0.)*sh*1.6+vec3(.20,.25,.38)*(.45+.55*n.y)+vec3(.30,.30,.36)*max(dot(n,KEY),0.)*.6);
    float f=1.-exp(-pow(t*.0125,1.35)); c=mix(c,hz,f); }
  else t=190.;
  // mer de brume dans les vallées
  if(rd.y<.05){ float m=0.,y0=3.15; for(int i=0;i<18;i++){ float u=t*(float(i)+.5)/18.; vec3 p=ro+rd*u; float dn=smoothstep(y0+.8*fbm(p.xz*.11,4),y0-1.6,p.y)*(.55+.9*fbm(p.xz*.2+p.y*.6,4)); m+=dn*t/18.; } c=mix(c,mix(hz,vec3(.20,.19,.25),.35)*1.06,1.-exp(-m*.075)); }
  return c; }

/* ---------- Matières ---------- */
float gM,gS,nY;
/** Écailles en rangs décalés, couchées vers la queue comme des tuiles : hauteur, creux, numéro. po : bout pointu. */
vec3 tuiles(vec3 e,vec3 p,float N,float po){
  vec2 u=vec2(e.x,e.y)*N/(2.*PI)*vec2(1.,.78); u+=.40*(vec2(n3(p*5.),n3(p*5.+9.))-.5); float j=floor(u.y);
  for(int i=0;i<2;i++){ float r=j-1.+float(i),x=u.x+.5*mod(r,2.),c=floor(x),a=x-c-.5,y=u.y-r,id=h1(vec2(mod(c,N)+3.,r+7.)),t=1.+mix(.80*sqrt(max(1.-4.*a*a,0.)),1.05*(1.-2.*abs(a)),po)*(.85+.15*id); if(i==1||y<t){ float b=t-y,q=y/t;
    float lat=smoothstep(.5,.40,abs(a)); return vec3(((.25+.75*q)*smoothstep(0.,.13,b)*(1.-1.1*a*a)+.20*exp(-70.*a*a)*q)*mix(1.,lat,.35),smoothstep(0.,.22,b)*smoothstep(.0,.45,y-(i==1?.0:.6)),id); } }
  return vec3(0.); }
/** Écailles irrégulières des articulations et de la tête. */
vec3 gravier(vec3 p){ vec3 w=p+.05*vec3(n3(p*4.),n3(p*4.+5.),n3(p*4.+11.)); if(gHd>0.) w-=HX*dot(w-HO,HX)*.38; else w.y*=.75;
  if(gHd>0.){ vec3 d=p-HO,Z=normalize(cross(HX,vec3(0,1,0)));  gSc=dot(d,cross(Z,HX))+.22*dot(d,HX)-.45*abs(dot(d,Z))+.06*(n3(p*15.)-.5)>.045?30.:82.; }
  vec3 v=vor(w*gSc); float k=smoothstep(.0,.30,v.y); return vec3(k*(1.-.80*v.x*v.x),k,v.z); }
vec3 peau(vec3 p){
  float hd=length(p-HO-HX*.5); gHd=gE.z<0.?1.:0.; gSc=gHd>0.?66.:40.; float s=gH.s,k=gE.z<0.?0.:step(.5,smoothstep(.25,.75,gK+.35*(n3(p*13.)-.5))); vec3 v;
  if(k<.5){ v=gravier(p); v.x*=.17/gSc*1.5; }
  else { float N=gN,po=0.,am=.36; if(gN>50.&&abs(gE.x)<.95+.22*(n3(p*9.)-.5)){ N=28.; po=.85; am=.36; } v=tuiles(gE,p,N,po); v.x*=min(gE.z*2.*PI/N*am,.062); }     // grandes plaques sur le dos
  { float u=gH.uv.y*4.2+.10*n3(p*6.),pl=fract(u); v.x*=1.-.45*s; v.x+=s*.030*pl*smoothstep(1.,.88,pl); v.y=mix(v.y,smoothstep(0.,.16,pl)*smoothstep(1.,.93,pl),s); }      // plaques du ventre, qui se recouvrent
  v.x+=.009*(1.-abs(2.*fb3(p*vec3(3.6,2.0,3.6)+2.,4)-1.))-.005+.004*fb3(p*13.,3); return v; }             // plis et tendons sous les écailles
float relief(vec3 p){ // petit relief de surface
  if(gM<3.5) return .010*fb3(vec3(p.x*11.,p.y*46.,p.z*30.),4);
  return .05*fb3(p*6.,6)+.02*(1.-abs(2.*fb3(p*13.,4)-1.)); }

vec3 cosd(vec3 n){ float a=rnd()*2.*PI,z=rnd()*2.-1.; return normalize(n+vec3(sqrt(1.-z*z)*vec2(cos(a),sin(a)),z)*.999); }
vec3 ball(){ float a=rnd()*2.*PI,z=rnd()*2.-1.,r=pow(rnd(),1./3.); return r*vec3(sqrt(1.-z*z)*vec2(cos(a),sin(a)),z); }

const vec3 CS=vec3(1.,.50,.20)*6.5, CK=vec3(.80,.86,1.)*2.3;

float gEm; float gMet;                                                // écailles de métal : le reflet prend leur couleur
vec3 albedo(Hit h,vec3 p,out float ro,out float f0){
  float ns=fb3(p*2.2+3.,5); ro=.5; f0=.04; gMet=0.; gEm=0.; vec3 al;
  if(h.m<1.5){ map(p); vec3 v=gV; float fin=fb3(p*11.,3),dos=gK>.5&&gN>50.?smoothstep(1.9,.35,abs(gE.x)+1.1*(ns-.5)):smoothstep(.2,.95,nY+.9*(ns-.5));
    al=mix(vec3(.030,.021,.018),vec3(.060,.030,.022),smoothstep(.35,.68,fb3(p*1.3+4.,5)));                // cuir noirci
    al=mix(al,vec3(.105,.020,.010),smoothstep(.55,.75,fb3(p*2.1+9.,5))*.65*(1.-dos));                     // reflets de sang séché
    al=mix(al,vec3(.018,.016,.016),dos*.8);
    al*=.50+.66*v.z; al=mix(al,al*1.5+vec3(.016,.012,.008),smoothstep(.45,1.,v.z)*.6);                    // bout des écailles usé
    al=mix(al,vec3(.105,.078,.056)*(.4+.8*ns)*(.6+.6*v.z),h.s*.62); al*=mix(.42,1.,v.y)*(.78+.44*fin);
    al=mix(al,vec3(.075,.066,.058),smoothstep(.55,.8,fin)*.22); ro=.22+.30*fin; f0=.065; }
  else if(h.m<2.5){ map(p); al=mix(vec3(.016,.011,.010),vec3(.030,.017,.014),ns)*(.80+.25*gV.y+.10*gV.z)*(.88+.24*fb3(p*9.,3)); ro=.27+.22*ns; f0=.06; }
  else if(h.m<3.5){ if(h.uv.y>50.){ al=mix(vec3(.30,.22,.13),vec3(.62,.55,.42),smoothstep(0.,.6,h.uv.x)); ro=.25; } else { al=mix(vec3(.060,.046,.036),vec3(.014,.012,.012),smoothstep(1.,7.,h.uv.x+2.*fb3(p*6.,3)))*(.55+.9*n2(vec2(h.uv.x*7.+fb3(p*14.,2)*2.,3.)))*(.6+.7*fb3(p*29.,3)); ro=.30; } f0=.05; }
  else if(h.m<4.5){ float k=fb3(p*2.6,6); al=mix(vec3(.022,.020,.020),vec3(.070,.060,.053),k); al=mix(al,vec3(.48,.51,.57),smoothstep(.62,.80,nY+.12*fb3(p*4.,4))*smoothstep(.46,.56,fb3(p*1.3+2.,4))*.8); ro=.8; f0=.03; }
  else if(h.m<5.5){ float r=length(h.uv)/.05; al=mix(vec3(.95,.46,.05),vec3(.30,.06,.01),smoothstep(.1,.85,r))*(.7+.6*n2(vec2(atan(h.uv.y,h.uv.x)*9.,r*2.))); al*=smoothstep(.06,.13,abs(h.uv.x)/.05+.05*r); ro=.06; f0=.06; gEm=.9; }
  else { al=vec3(.20,.035,.030); ro=.3; }
  return al; }

float vis(vec3 p,vec3 l,float tm){ return march(p,l,.012,tm,70)<0.?1.:0.; }
vec3 direct(vec3 p,vec3 n,vec3 al){ vec3 c=vec3(0.); vec3 l=normalize(KEY+ball()*.16); float d=dot(n,l); if(d>0.) c+=CK*d*vis(p,l,7.); l=normalize(SUN+ball()*.05); d=dot(n,l); if(d>0.) c+=CS*d*vis(p,l,7.); return c*al; }

vec3 trace(vec3 ro,vec3 rd,vec3 bg,float t0){
  float t=march(ro,rd,t0,26.,300); if(t<0.) return bg;
  vec3 p=ro+rd*t; Hit h=map(p); vec3 n=nor(p,.0009*t*.25+.0006),g=n,V=-rd; float rgh,f0;
  gM=h.m; gS=h.s; nY=g.y; 
  if(h.m>2.5&&h.m<4.5){ float e=.0012*t*.25+.001,z=relief(p); vec3 gr=vec3(relief(p+vec3(e,0,0)),relief(p+vec3(0,e,0)),relief(p+vec3(0,0,e)))-z; gr=gr/e; gr-=g*dot(g,gr); n=normalize(g-gr*(h.m>3.5?1.3:.85)); if(dot(n,V)<.02) n=normalize(n+V*(.04-dot(n,V))); }
  vec3 al=albedo(h,p,rgh,f0),o=p+g*.004*(dot(g,V)>0.?1.:-1.);
  vec3 c=direct(o,n,al)+al*gEm;
  if(h.m<1.5) c+=al*vec3(1.,.25,.12)*.02;                                                         // chair : un peu de lumière sous la peau
  if(h.m>1.5&&h.m<2.5){ // la lumière traverse la membrane
    map(p); vec2 w2=gA+vec2(.05,.22)*(vec2(fb3(p*2.4,4),fb3(p*2.4+7.,4))-.5); float vn=smoothstep(0.,.10,abs(sin(w2.x*11.+.9*n2(vec2(w2.y*2.2,w2.x*3.))))),v2=smoothstep(0.,.14,abs(sin(w2.x*29.+w2.y*.8+1.4*n2(vec2(w2.y*4.,w2.x*6.)))));   // veines : elles partent du poignet en rayons, sans boucles
    vec3 l=normalize(SUN+ball()*.08); float w=abs(dot(g,l)); vec3 q=p-g*sign(dot(g,V))*.13;
    vec3 tr=vec3(.060,.0110,.0045)*(.45+.55*vn)*(.72+.28*v2)*(1.-.25*gV.y)*(.88+.24*fb3(p*5.,3))*(.62+.30*fb3(p*1.1+2.,3))*(.20+.80*smoothstep(0.,.42,h.uv.x))*(.45+.55*smoothstep(0.,.12,-h.uv.y)); c+=tr*(CS*.42*w*vis(q,l,7.)+env(normalize(-V+ball()*.6))*.8); }   // bord plus épais, donc plus sombre
  // lumière du ciel et rebonds
  vec3 d=cosd(n); if(dot(d,g)<0.&&dot(g,V)>0.) d=reflect(d,g); float tt=march(o,d,.012,5.,60);
  if(tt<0.) c+=al*env(d)*2.1; else { vec3 q=o+d*tt; Hit k=map(q); float a,b; vec3 a2=k.m<1.5?vec3(.13,.03,.02):k.m<2.5?vec3(.14,.03,.02):vec3(.10,.09,.085); vec3 m=nor(q,.004); c+=al*(direct(q+m*.006,m,a2)+a2*env(m)*.8); }
  // reflets (GGX)
  { float a=rgh*rgh,u=rnd(),v=rnd()*2.*PI,ct=sqrt((1.-u)/(1.+(a*a-1.)*u)),st=sqrt(1.-ct*ct); vec3 T=normalize(cross(abs(n.y)<.9?vec3(0,1,0):vec3(1,0,0),n)),Bt=cross(n,T),H=normalize(T*st*cos(v)+Bt*st*sin(v)+n*ct),l=reflect(-V,H);
    vec3 F0=mix(vec3(f0),al*2.4+.05,gMet*.8),F=F0+(1.-F0)*pow(1.-max(dot(H,V),0.),5.); if(dot(l,g)*sign(dot(g,V))>0.){ vec3 e=env(l)*2.1; float kd=max(dot(l,KEY),0.),sdn=max(dot(l,SUN),0.); e+=CK*3.5*smoothstep(.90,.97,kd)+CS*5.*smoothstep(.985,.997,sdn); e=min(e,vec3(h.m>1.5&&h.m<2.5?.45+.9*max(dot(g,V),0.):14.)); c+=F*e*vis(o,l,4.)*(h.m>3.5&&h.m<4.5?.5:1.); } }
  // air entre la caméra et la scène
  float fy=smoothstep(-.9,-5.,p.y); c=mix(c,mix(env(normalize(vec3(rd.x,.02,rd.z))),vec3(.17,.16,.21),.5)*.85,.035+.80*fy);
  return c; }

void main(){
  vec2 px=gl_FragCoord.xy+OFF; sd=uint(px.x)*1973u+uint(px.y)*9277u+uint(SEED)*26699u+1u; rnd(); rnd();
  vec3 ro,ta; float fl; vec2 sh;
  if(VUE==0){ ro=vec3(-8.3,.15,10.2); ta=vec3(.6,2.60,0.); fl=1.64; sh=vec2(.33,-.022); }
  else { ro=HO+vec3(-2.3,-.45,4.2); ta=HO; fl=1.85; sh=vec2(.52,-.02); }
  vec3 f=normalize(ta-ro),s=normalize(cross(f,vec3(0,1,0))),v=cross(s,f); vec3 sum=vec3(0.),bg=vec3(0.);
  for(int i=0;i<SPP;i++){ vec2 u=(px-.5+vec2(rnd(),rnd())-.5*R)/R.y-sh; vec3 rd=normalize(f*fl+s*u.x+v*u.y); if(i==0) bg=back(rd); vec3 c=trace(ro,rd,bg,2.); sum+=min(c,vec3(9.)); }
  vec3 c=sum/float(SPP); vec2 k=px/R-.5; c*=1.-.45*dot(k,k)*1.4; c*=.80;
  c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14); c=pow(clamp(c,0.,1.),vec3(1./2.2)); c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,.84);
  O=vec4(c,1.); }
