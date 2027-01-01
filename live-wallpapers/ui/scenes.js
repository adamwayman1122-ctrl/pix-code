// Every scene is a GLSL function: vec3 scene(vec2 u, vec2 p)
//   u = 0..1 across the screen, p = centred coordinates (y from -.5 to .5, x scaled by aspect ratio)
//   T = seconds, A = aspect ratio. To add a wallpaper, add one entry here.
const GLSL_HEAD = `
precision highp float;
uniform vec2 R; uniform float T; uniform float H;
#define A (R.x/R.y)
#define S(a,b,x) smoothstep(a,b,x)
float h1(float x){return fract(sin(x*127.1)*43758.5453);}
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n2(p);p=p*2.03+vec2(17.1,9.2);a*=.5;}return s;}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
vec3 pal(float t){return .5+.5*cos(6.2831*(t+vec3(0.,.33,.67)));}
float ridge(float x,float k){return (fbm(vec2(x*2.2+k*13.7,k))-.5);}
float stars(vec2 p,float k){vec2 g=p*k,i=floor(g),f=fract(g)-.5;float r=h2(i+3.1);
  vec2 o=(vec2(h2(i+7.),h2(i+19.))-.5)*.7;
  return step(.72,r)*S(.11,.0,length(f-o))*(.55+.45*sin(T*(1.+3.*r)+r*50.));}
`;
const GLSL_TAIL = `
void main(){vec2 u=gl_FragCoord.xy/R;vec2 p=(gl_FragCoord.xy-.5*R)/R.y;
  vec3 c=clamp(scene(u,p),0.,1.);
  if(abs(H)>.001){float a=H*6.2831;vec3 k=vec3(.57735);c=c*cos(a)+cross(k,c)*sin(a)+k*dot(k,c)*(1.-cos(a));}
  c+=(h2(gl_FragCoord.xy+fract(T))-.5)/255.;
  gl_FragColor=vec4(clamp(c,0.,1.),1.);}`;

const SCENES = [
{id:'sunset',name:'שקיעה בים',cat:'nature',glsl:`
vec3 scene(vec2 u,vec2 p){float hz=-.06;vec2 sun=vec2(.0,.05);
  float y=p.y-hz;vec3 c;
  if(y>0.){c=mix(vec3(1.,.55,.28),vec3(.95,.3,.42),S(0.,.22,y));c=mix(c,vec3(.25,.13,.42),S(.15,.6,y));
    float d=length(p-sun);c+=vec3(1.,.6,.25)*.28*exp(-d*5.);
    float cl=fbm(vec2(p.x*2.2+T*.02,y*9.));c=mix(c,vec3(.45,.16,.38),S(.5,.8,cl)*S(.04,.2,y)*.75);
    c=mix(c,vec3(1.,.9,.62),S(.125,.12,d)*(1.-.5*S(.5,.75,cl)));
  }else{float d=-y+.006;vec2 q=vec2(p.x/d,1./d);
    float w=n2(vec2(q.x*1.3,q.y*1.6-T*1.4))*.6+n2(vec2(q.x*3.+T*.4,q.y*3.2-T*2.))*.4;
    c=mix(vec3(.9,.38,.36),vec3(.1,.09,.28),S(0.,.38,d));c*=.72+.55*w;
    float gl=S(.1+d*.55,.0,abs(p.x-sun.x+(w-.5)*d*.7));c+=vec3(1.,.68,.35)*gl*S(.42,.72,w+.12*S(.2,.0,d))*1.1;}
  return c;}`},
{id:'aurora',name:'זוהר צפוני',cat:'nature',glsl:`
vec3 scene(vec2 u,vec2 p){vec3 c=mix(vec3(.02,.09,.16),vec3(.01,.02,.08),u.y);c+=stars(p,28.)*.7;
  for(int i=0;i<4;i++){float k=float(i);float b=-.06+k*.075+.13*(fbm(vec2(p.x*1.4+k*3.+T*.05,T*.06+k))-.5)*2.;
    float d=p.y-b;float ray=.35+.65*n2(vec2(p.x*22.+k*9.+T*.35,T*.25));
    float g=S(-.015,.015,d)*exp(-max(d,0.)*(7.+k))*ray;
    c+=mix(vec3(.1,1.,.55),vec3(.55,.2,.95),S(0.,.28,d))*g*.55;}
  float m=-.2+ridge(p.x,3.)*.45;c=mix(c,vec3(.05,.1,.16),S(.003,-.003,p.y-m));
  c=mix(c,vec3(.3,.45,.52),S(.003,-.003,p.y-m)*S(-.05,.0,p.y-m)*S(.45,.6,n2(p*vec2(30.,22.)))*.5);
  m=-.33+ridge(p.x*1.4,8.)*.35;c=mix(c,vec3(.01,.025,.05),S(.003,-.003,p.y-m));return c;}`},
{id:'snow',name:'שלג ביער',cat:'nature',glsl:`
float trees(vec2 p,float k,float s){vec2 g=vec2(p.x*s+k*5.3,p.y*s);float i=floor(g.x),f=fract(g.x)-.5;
  float h=.9+.7*h1(i+k*31.);float y=g.y/h;float w=(1.-y)*.42*(.62+.38*fract(-y*5.));return step(0.,1.-y)*S(.02,-.02,abs(f)-w);}
vec3 scene(vec2 u,vec2 p){vec3 c=mix(vec3(.72,.8,.9),vec3(.24,.36,.58),S(-.2,.5,p.y));
  float mo=length(p-vec2(.38,.27));c+=vec3(.9,.92,1.)*(S(.07,.065,mo)+.16*exp(-mo*6.));
  for(int i=0;i<4;i++){float k=float(i);float b=-.1-k*.09+ridge(p.x*.5,k+2.)*.14;vec2 q=p-vec2(0.,b);
    float s=8.-k*1.7;vec3 tc=mix(vec3(.42,.54,.7),vec3(.05,.13,.22),k/3.);
    float t=q.y>-.02?trees(vec2(p.x,q.y),k,s):0.;c=mix(c,tc,t);
    c=mix(c,mix(vec3(.74,.82,.92),vec3(.93,.96,1.),k/3.),S(.004,-.004,q.y));}
  for(int i=0;i<6;i++){float k=float(i);float s=22.-k*3.;vec2 g=p*s+vec2(sin(T*.5+k)*.8+k*7.,T*(1.3+k*.16));
    vec2 id=floor(g);vec2 f=fract(g)-.5-(vec2(h2(id+k),h2(id+k+9.))-.5)*.6;c=mix(c,vec3(1.),S(.13,.03,length(f))*step(.55,h2(id+k*3.))*.9);}
  return c;}`},
{id:'dunes',name:'דיונות במדבר',cat:'nature',glsl:`
vec3 scene(vec2 u,vec2 p){vec3 c=mix(vec3(1.,.8,.55),vec3(.32,.6,.78),S(-.05,.5,p.y));
  float d=length(p-vec2(-.35,.2));c=mix(c,vec3(1.,.97,.85),S(.085,.08,d));c+=vec3(1.,.7,.4)*.3*exp(-d*4.);
  for(int i=0;i<5;i++){float k=float(i);float x=p.x*(1.3-k*.1)+T*(.008+.007*k)+k*4.1;
    float h=.07-k*.115+.075*sin(x*2.6)+.035*sin(x*5.3+k);float dx=.195*cos(x*2.6)+.185*cos(x*5.3+k);
    float q=p.y-h;vec3 l=mix(vec3(.98,.7,.42),vec3(.86,.43,.2),k/4.);vec3 s=mix(vec3(.8,.46,.34),vec3(.42,.16,.14),k/4.);
    vec3 m=mix(l,s,S(-.02,.05,-dx*.5-q*.35));m*=.94+.08*sin((q*150.+sin(x*16.+q*30.)*2.));
    c=mix(c,m,S(.002,-.002,q));}
  float du=fbm(vec2(p.x*3.-T*.35,p.y*9.));return mix(c,vec3(1.,.82,.6),S(.5,.9,du)*.4*S(.2,-.3,p.y));}`},
{id:'sakura',name:'פריחת הדובדבן',cat:'nature',glsl:`
vec3 scene(vec2 u,vec2 p){vec3 c=mix(vec3(1.,.86,.84),vec3(.5,.74,.9),S(-.1,.5,p.y));
  float h=.24-abs(p.x+.1)*.62-.03*abs(p.x+.1)*sin(p.x*20.);h=min(h,.2+.008*sin(p.x*70.));h-=.0;float q=p.y-h;
  vec3 m=mix(vec3(.36,.44,.66),vec3(.62,.6,.76),S(.1,-.3,p.y));
  m=mix(m,vec3(1.,.98,.98),S(.0,.02,p.y-.09-.045*sin(p.x*38.)*sin(p.x*17.)));c=mix(c,m,S(.003,-.003,q));
  float f=fbm(vec2(p.x*2.+T*.03,p.y*7.));c=mix(c,vec3(1.,.93,.93),S(.35,.75,f)*S(.1,-.1,abs(p.y+.12)));
  for(int i=0;i<3;i++){float k=float(i);float b=-.2-k*.1+ridge(p.x*1.1,k+5.)*.22+.025*n2(vec2(p.x*26.,k));
    vec3 pk=mix(vec3(.98,.72,.8),vec3(.78,.28,.48),k/2.);pk*=.82+.35*n2(p*38.+k);c=mix(c,pk,S(.005,-.005,p.y-b));}
  for(int i=0;i<6;i++){float k=float(i);float s=5.+k*1.9;vec2 g=p*s+vec2(-T*(.35+.05*k)+k*3.,T*(.45+.05*k)+.35*sin(T*.7+k+p.x*2.));
    vec2 id=floor(g);float r=h2(id+k*5.);vec2 w=fract(g)-.5-(vec2(r,h2(id+2.))-.5)*.5;w*=rot(T*(r-.3)*2.+r*6.);
    w.x*=1.6+.9*sin(T*1.5+r*20.);c=mix(c,mix(vec3(1.,.66,.77),vec3(1.,.93,.95),r),S(.13,.1,length(w)+.15*abs(w.y))*step(.62,r));}
  return c;}`},
{id:'storm',name:'סופת ברקים',cat:'nature',glsl:`
vec3 scene(vec2 u,vec2 p){float k=floor(T/2.6),f=fract(T/2.6);float fl=exp(-f*9.)*(.6+.4*sin(f*90.))*step(.25,h1(k));
  float cl=fbm(p*vec2(2.2,3.6)+vec2(T*.05,0.)+fbm(p*3.+T*.04));float x0=(h1(k+4.)-.5)*A*.75;
  vec3 c=mix(vec3(.05,.07,.13),vec3(.3,.34,.46),cl*S(-.3,.4,p.y));c+=vec3(.5,.48,.85)*fl*cl*exp(-abs(p.x-x0)*1.6)*1.3;
  float y=.32-p.y;float bx=x0+(n2(vec2(y*9.,k*7.))-.5)*.24+(n2(vec2(y*34.,k*3.))-.5)*.06;
  float d=abs(p.x-bx);float v=step(0.,y)*step(-.24,p.y);c+=v*fl*(vec3(.9,.9,1.)*S(.005,.001,d)*1.6+vec3(.45,.4,1.)*.012/(d+.012));
  float b2=bx+(y-.18)*.55+(n2(vec2(y*40.,k))-.5)*.05;c+=v*step(.18,y)*step(y,.42)*fl*vec3(.8,.8,1.)*S(.004,.0,abs(p.x-b2));
  float m=-.24+ridge(p.x,1.)*.2;c=mix(c,vec3(.015,.02,.04)+fl*.03,S(.003,-.003,p.y-m));
  vec2 g=vec2(p.x*75.+p.y*12.,p.y*3.2+T*5.);float r=h2(floor(g));c+=vec3(.6,.7,.9)*step(.8,r)*S(.25,.0,abs(fract(g.x)-.5))*S(0.,.6,fract(g.y))*.16;return c;}`},
{id:'fireflies',name:'גחליליות',cat:'nature',glsl:`
vec3 scene(vec2 u,vec2 p){vec3 c=mix(vec3(.05,.2,.2),vec3(.01,.05,.11),S(-.3,.5,p.y));c+=vec3(.25,.45,.3)*.35*exp(-length(p*vec2(.8,1.5)-vec2(.0,-.05))*3.);
  for(int i=0;i<3;i++){float k=float(i);float s=5.5-k*1.5;float x=p.x*s+k*3.7+.12*sin(p.y*5.+k);float id=floor(x);
    float w=.06+.09*h1(id+k*9.);float t=S(w,w-.02,abs(fract(x)-.5-(h1(id+k)-.5)*.5));c=mix(c,mix(vec3(.035,.14,.14),vec3(.005,.025,.035),k/2.),t);
    float top=.34-k*.03+.1*(fbm(vec2(p.x*5.+k*4.,k))-.5)*2.;c=mix(c,mix(vec3(.03,.12,.12),vec3(.005,.03,.04),k/2.),S(-.01,.01,p.y-top));}
  float gr=-.34+.07*n2(vec2(p.x*65.+sin(T*.8+p.x*4.)*.5,1.))+.04*sin(p.x*3.);c=mix(c,vec3(.005,.03,.03),S(.006,-.006,p.y-gr));
  for(int i=0;i<34;i++){float k=float(i);vec2 q=vec2((h1(k)-.5)*A*1.1+.1*sin(T*.3*(.5+h1(k+3.))+k),-.36+.55*h1(k+9.)+.06*sin(T*.47+k*2.));
    float d=length(p-q);float b=pow(.5+.5*sin(T*(.6+h1(k+5.))+k*4.),2.);c+=b*(vec3(1.,.95,.45)*S(.006,.002,d)+vec3(.75,.9,.2)*.0012/(d*d*9.+.0025)*.35);}
  return c;}`},
{id:'fire',name:'מדורה',cat:'nature',glsl:`
vec3 scene(vec2 u,vec2 p){vec3 c=mix(vec3(.13,.045,.05),vec3(.015,.015,.05),S(-.4,.4,p.y));c+=stars(p,24.)*.5*S(-.05,.3,p.y);
  c+=vec3(1.,.35,.08)*.5*exp(-length((p-vec2(0.,-.22))*vec2(1.,1.2))*3.5);
  vec2 q=p-vec2(0.,-.33);float y=q.y;float n=fbm(vec2(q.x*6.,y*4.-T*1.7));float n3=fbm(vec2(q.x*13.+4.,y*8.-T*2.8));
  float x=q.x+(n-.5)*.28*S(0.,.4,y);float w=.21*(1.-S(0.,.62,y))*(.6+.8*n);float f=S(w,w*.15,abs(x))*S(-.03,.03,y)*(1.-S(.25,.62,y+n3*.18));
  c=mix(c,vec3(.95,.22,.04),S(.03,.35,f));c=mix(c,vec3(1.,.62,.1),S(.3,.7,f));c=mix(c,vec3(1.,.95,.62),S(.72,1.1,f+.22*n3*S(.25,.0,y)));
  float g=-.345+.014*n2(vec2(p.x*16.,2.));c=mix(c,vec3(.06,.025,.025)+vec3(.55,.18,.05)*exp(-abs(p.x)*4.5)*S(-.5,-.33,p.y),S(.004,-.004,p.y-g));
  for(int i=0;i<2;i++){float s=i==0?1.:-1.;vec2 l=(p-vec2(0.,-.345))*rot(s*.2);float d=max(abs(l.x)-.22,abs(l.y)-.021);
    vec3 b=mix(vec3(.17,.07,.04),vec3(.75,.24,.06),S(.0,.02,l.y)*.6+S(.6,.8,n2(l*vec2(35.,60.)+T*.4))*.5);c=mix(c,b,S(.003,-.003,d));}
  for(int i=0;i<26;i++){float k=float(i);float t=fract(T*(.1+.1*h1(k))+h1(k+2.));vec2 e=vec2((h1(k+7.)-.5)*.3+.1*sin(T+k*3.)*t+(h1(k+8.)-.5)*t*.5,-.28+t*.8);
    c+=vec3(1.,.5,.15)*S(.0042,.001,length(p-e))*(1.-t)*1.4;}return c;}`},

{id:'galaxy',name:'גלקסיה',cat:'space',glsl:`
vec3 scene(vec2 u,vec2 p){vec3 c=vec3(.012,.012,.04)+stars(p,34.)*vec3(.8,.9,1.)*.8+stars(p+4.,17.);
  vec2 q=p*rot(-.45);q.y*=2.1;float r=length(q),a=atan(q.y,q.x);float sp=a*2.+9.*log(r+.05)-T*.25;
  vec2 w=q*rot(-T*.05+r*2.);float n=fbm(w*7.);float arm=pow(.5+.5*cos(sp+n*1.8),1.8);float fall=exp(-r*3.6);
  c+=mix(vec3(.25,.35,1.),vec3(1.,.35,.65),S(.1,.6,n))*arm*fall*(.5+1.3*n)*1.7;
  c+=vec3(1.,.8,.55)*exp(-r*13.)*1.5+vec3(.9,.5,.5)*exp(-r*5.5)*.35;
  c+=S(.66,.9,n2(w*65.))*arm*fall*1.6;c-=vec3(.25,.3,.2)*S(.5,.7,fbm(w*11.+5.))*arm*fall;return c;}`},
{id:'planet',name:'כוכב עם טבעות',cat:'space',glsl:`
vec3 scene(vec2 u,vec2 p){vec3 c=mix(vec3(.05,.02,.11),vec3(.01,.03,.09),u.x)+stars(p,30.)*.8;c+=vec3(.3,.08,.35)*pow(fbm(p*2.2+T*.01),2.5)*1.6;
  vec2 o=p-vec2(.08,.0);float r=length(o),Rr=.25;vec2 L=normalize(vec2(-.7,.5));
  vec2 q=o*rot(.38);q.y*=3.6;float rr=length(q);float ring=S(.33,.34,rr)*S(.56,.55,rr)*(1.-.85*S(.008,.0,abs(rr-.455)));
  vec3 rc=mix(vec3(.95,.78,.6),vec3(.6,.42,.55),.5+.5*sin(rr*170.))*(.65+.35*n2(vec2(rr*130.,1.)));
  float sh=S(.2,.27,abs(dot(o,vec2(-L.y,L.x))));if(dot(o,L)<0.)ring*=.25+.75*sh;bool fr=q.y<0.;
  if(!fr)c=mix(c,rc,ring*.9);
  if(r<Rr+.004){float z=sqrt(max(0.,Rr*Rr-r*r));vec3 n=vec3(o,z)/Rr;vec2 b=o*rot(.38);float la=asin(clamp(b.y/Rr,-1.,1.));float lo=atan(b.x,z)+T*.07;
    float t=fbm(vec2(lo*2.,la*6.)+fbm(vec2(lo*4.-T*.02,la*9.)));vec3 m=mix(vec3(.95,.62,.36),vec3(.98,.88,.7),.5+.5*sin(la*19.+t*4.));m=mix(m,vec3(.68,.28,.3),S(.55,.8,t));
    float d=max(0.,dot(n,normalize(vec3(-.7,.5,.45))));c=mix(c,m*(.04+1.1*d),S(Rr+.002,Rr-.002,r));}
  c+=vec3(1.,.6,.4)*.14*exp(-abs(r-Rr)*26.)*S(-.1,.25,dot(o,L));if(fr)c=mix(c,rc,ring*.92);
  float an=T*.12;vec2 mo=p-vec2(cos(an)*.68,.24+.06*sin(an));float d=length(mo);c=mix(c,vec3(.7,.75,.85)*(.15+S(-.03,.035,dot(mo,L))),S(.036,.034,d));return c;}`},
{id:'warp',name:'מסע בין כוכבים',cat:'space',glsl:`
vec3 scene(vec2 u,vec2 p){p+=.05*vec2(sin(T*.2),cos(T*.27));float r=length(p),a=atan(p.y,p.x);vec3 c=vec3(.01,.015,.05)+vec3(.12,.2,.6)*.35*exp(-r*5.);
  for(int i=0;i<4;i++){float k=float(i);float s=70.+k*45.;float g=a/6.2831*s;float id=mod(floor(g),s);float h=h1(id+k*77.);
    float t=fract(h1(id+k*31.)+T*(.22+.35*h));float d=t*t*1.25;float len=.02+.3*d;float w=abs(fract(g)-.5)/s*6.2831*r;
    float l=S(.0028*(.4+d*2.),.0,w)*S(d-len,d,r)*step(r,d)*step(.25,h);c+=mix(vec3(.45,.7,1.),vec3(1.,.75,.95),h1(id))*l*1.5*S(0.,.12,r);}
  return c+vec3(.8,.9,1.)*.16*exp(-r*22.);}`},
{id:'nebula',name:'ערפילית',cat:'space',glsl:`
vec3 scene(vec2 u,vec2 p){vec2 q=p*1.7;float a=fbm(q+T*.025);float b=fbm(q*1.5+vec2(a*2.5,-a*2.)+vec2(-T*.02,4.));float d=fbm(q*2.4+b*2.4-T*.015);
  vec3 c=vec3(.015,.01,.05);c=mix(c,vec3(.06,.35,.55),S(.3,.8,a));c=mix(c,vec3(.85,.2,.45),S(.42,.8,b)*.9);c=mix(c,vec3(1.,.72,.42),S(.55,.85,d)*S(.35,.7,b));
  c*=.35+1.5*d;c+=stars(p+T*.002,26.)*.8+stars(p*1.1+2.,12.)*vec3(1.,.9,.8)*1.2;return c;}`},
{id:'meteors',name:'גשם מטאורים',cat:'space',glsl:`
vec3 scene(vec2 u,vec2 p){vec3 c=mix(vec3(.28,.22,.45),vec3(.02,.03,.13),S(-.35,.3,p.y));vec2 w=p*rot(.7);
  c+=vec3(.35,.3,.55)*pow(fbm(w*vec2(2.,5.)),2.)*exp(-abs(w.y)*5.)*1.3;c+=stars(p,32.)*.8+stars(p+9.,18.);
  for(int i=0;i<8;i++){float k=float(i);float s=T*(.16+.08*h1(k))+h1(k+3.);float id=floor(s),t=fract(s)*2.4;
    vec2 o=vec2((h1(id+k*7.)-.15)*A*1.1,.35+.35*h1(id+k*3.));vec2 d=normalize(vec2(-1.,-.55));vec2 q=p-o-d*t*.9;
    float al=dot(q,d),pr=abs(dot(q,vec2(-d.y,d.x)));float l=step(al,0.)*exp(al*7.);c+=vec3(.8,.9,1.)*(l*S(.0035,.0,pr)+.00006/(dot(q,q)+.00006))*S(0.,.1,t)*S(1.6,.8,t);}
  float m=-.3+ridge(p.x,6.)*.3;c=mix(c,vec3(.07,.06,.16),S(.003,-.003,p.y-m));m=-.39+ridge(p.x*1.5,2.)*.2;return mix(c,vec3(.02,.02,.06),S(.003,-.003,p.y-m));}`},

{id:'fish',name:'אקווריום',cat:'sea',glsl:`
vec3 scene(vec2 u,vec2 p){vec3 c=mix(vec3(.0,.16,.36),vec3(.08,.62,.78),S(-.5,.5,p.y));
  float x=p.x+p.y*.35;c+=vec3(.5,.9,.9)*.3*S(.45,.9,n2(vec2(x*6.+T*.12,T*.15)))*S(-.45,.5,p.y);
  for(int i=0;i<2;i++){float k=float(i);float b=-.33-k*.07+.1*(fbm(vec2(p.x*3.+k*6.,k))-.5);c=mix(c,mix(vec3(.05,.32,.45),vec3(.85,.72,.48)*(.75+.25*n2(p*vec2(70.,110.))),k),S(.006,-.006,p.y-b));}
  for(int i=0;i<15;i++){float k=float(i);float x0=(h1(k+40.)-.5)*A*1.05;float h=.17+.22*h1(k+50.);float y=p.y+.52;float sw=.035*sin(T*.9+k+y*9.)*y*3.;
    float d=abs(p.x-x0-sw)-.011*(1.-y/h)*(1.+.5*sin(y*70.));c=mix(c,mix(vec3(.04,.38,.3),vec3(.75,.24,.42),step(.6,h1(k+3.)))*(.6+y*2.),S(.003,-.002,d)*step(0.,y)*step(y,h));}
  for(int i=0;i<14;i++){float k=float(i);float dir=h1(k+6.)>.5?1.:-1.;float s=.035+.045*h1(k);float span=A+.5;
    float fx=(fract(h1(k+1.)+T*(.018+.03*h1(k+2.)))-.5)*span;vec2 q=(p-vec2(fx*dir,(h1(k+3.)-.42)*.72+.018*sin(T*.9+k*2.)))/s;q.x*=dir;
    q.y+=.1*sin(q.x*2.5-T*6.+k)*S(.5,-1.5,q.x);vec3 m=pal(h1(k+11.)*.45+.95);
    float tl=S(.04,-.04,abs(q.y)-(-q.x-.75)*.75)*step(-1.5,q.x)*step(q.x,-.7);float fn=S(.04,-.04,abs(q.x+.1+q.y*.3)-(.85-abs(q.y))*.5)*step(.3,abs(q.y));
    float bd=S(.05,-.05,length(q*vec2(1.,1.9))-1.);c=mix(c,m*.72,max(tl,fn));vec3 bm=mix(m,vec3(1.),S(.0,-.5,q.y)*.45);bm=mix(bm,vec3(1.),S(.1,.05,abs(q.x-.3))*.9);
    c=mix(c,bm,bd);c=mix(c,vec3(1.),S(.13,.1,length(q-vec2(.66,.1))));c=mix(c,vec3(.02),S(.08,.05,length(q-vec2(.69,.1))));}
  for(int i=0;i<22;i++){float k=float(i);float t=fract(T*.06*(1.+h1(k))+h1(k+4.));vec2 b=vec2((h1(k+8.)-.5)*A+.012*sin(T*2.+k),-.5+t*1.05);float r=.004+.009*h1(k+5.);float d=length(p-b);
    c+=vec3(.7,.95,1.)*(S(.003,.0,abs(d-r))*.5+S(r*.35,.0,length(p-b-vec2(-r,r)*.35))*.6);}return c;}`},
{id:'jelly',name:'מדוזות',cat:'sea',glsl:`
vec3 scene(vec2 u,vec2 p){vec3 c=mix(vec3(.01,.02,.1),vec3(.03,.16,.38),S(-.5,.6,p.y+.2*p.x));c+=vec3(.3,.6,.8)*S(.97,1.,n2(p*85.+T*.3))*.5;
  for(int i=0;i<8;i++){float k=float(i);float z=.35+.65*(k/7.);float s=.15*z;float t=fract(h1(k)+T*.011*(1.+h1(k+2.)));float pu=sin(T*1.6+k*2.);
    vec2 o=vec2((fract(k*.382+.1)-.5)*A*.95+.04*sin(T*.3+k),-.75+t*1.6);vec2 q=(p-o)/s*rot(.25*sin(T*.3+k));
    vec3 m=mix(vec3(1.,.4,.7),vec3(.4,.6,1.),h1(k+12.));float w=1.+.12*pu;vec2 b=vec2(q.x/w,q.y*(1.+.1*pu));
    float r=length(b*vec2(1.,1.15));float bell=S(1.02,.98,r)*S(-.13,-.06,b.y+.06*sin(b.x*16.));
    c+=m*bell*(.14+.6*pow(min(r,1.),5.)+.22*pow(abs(sin(atan(b.x,b.y+.35)*7.)),8.))*z;c+=vec3(1.,.85,.9)*S(.4,.1,length(b-vec2(0.,.35)))*.35*z*bell;
    for(int j=0;j<6;j++){float f=float(j);float y=-q.y;float tx=(f-2.5)*.3*w*(1.-y*.1)+.15*sin(y*3.+T*1.9+k+f)*y*.55;float L=2.+1.3*h1(f+k);
      c+=m*S(.055,.0,abs(q.x-tx))*step(.05,y)*S(L,.3,y)*.6*z;}
    c+=m*.13*exp(-length(q)*1.7)*z;}return c;}`},
{id:'bubbles',name:'בועות סבון',cat:'sea',glsl:`
vec3 scene(vec2 u,vec2 p){vec3 c=mix(vec3(.98,.78,.72),vec3(.42,.72,.9),S(-.4,.5,p.y+.15*sin(p.x*2.+T*.1)));c+=.12*(fbm(p*2.+T*.04)-.5);
  for(int i=0;i<20;i++){float k=float(i);float r=.022+.085*pow(h1(k+1.),1.8);float t=fract(h1(k)+T*.022*(1.2-r*5.));
    vec2 o=vec2((fract(k*.618)-.5)*A*1.05+.04*sin(T*.4+k*2.),-.65+t*1.3);vec2 q=(p-o)/r;q*=1.+.03*vec2(sin(T*2.+k),-sin(T*2.+k));float d=length(q);
    if(d<1.03){float e=S(1.02,.97,d);float f=pow(min(d,1.),4.);vec3 ir=pal(d*1.3+q.y*.35+.25*fbm(q*1.5+T*.15+k)+k*.1);
      c=mix(c,ir,e*(.1+.62*f));c+=e*(S(.3,.05,length((q-vec2(-.42,.5))*rot(-.8)*vec2(1.,2.)))*.85+S(.16,.0,length(q-vec2(.45,-.5)))*.4);}}
  return c;}`},

{id:'neoncity',name:'עיר בגשם',cat:'city',glsl:`
vec3 city(vec2 p){vec3 c=mix(vec3(.45,.12,.42),vec3(.04,.05,.18),S(-.1,.42,p.y));float m=length(p-vec2(.3,.25));c+=vec3(1.,.6,.75)*(S(.075,.07,m)*.8+.18*exp(-m*5.));
  for(int i=0;i<4;i++){float k=float(i);float s=13.-k*2.4;float x=p.x*s+k*9.3+T*.012*(k+1.);float id=floor(x),f=fract(x);
    float h=.28-k*.085+.2*(h1(id+k*17.)-.4);float w=step(.03,f)*step(f,.97);float y=p.y-h;float b=step(y,0.)*w;vec3 bc=mix(vec3(.24,.11,.34),vec3(.03,.025,.09),k/3.);
    vec2 g=vec2(f*7.,y*s*5.);vec2 wi=floor(g);vec2 wf=fract(g);float on=step(.55,h2(wi+id*3.1+k*11.))*step(.25,wf.x)*step(wf.x,.75)*step(.3,wf.y)*step(wf.y,.75)*step(.9,g.x)*step(g.x,6.1);
    on*=.75+.25*sin(T*.4+h2(wi+id)*40.);vec3 wc=mix(vec3(1.,.75,.4),vec3(.3,.9,1.),step(.68,h1(id+k)));bc+=wc*on*(.3+.2*k);
    if(h1(id+k*5.)>.6){float e=S(.07,.0,abs(f-.85))*S(-.03,-.05,y)*step(-.17,y);bc+=pal(h1(id+2.)*.4+.75)*e*(.8+.2*sin(T*9.+id));}
    c=mix(c,bc,b);}return c;}
vec3 scene(vec2 u,vec2 p){float g=-.27;vec3 c;if(p.y>g)c=city(p);else{float d=g-p.y;vec2 q=vec2(p.x+(n2(vec2(p.x*9.,d*70.-T*2.))-.5)*.07*(d*5.+.3),g+d*1.5);c=city(q)*vec3(.6,.55,.75)+vec3(.02,.01,.05);
    float x=p.x-T*.28;float id=floor(x*1.6);float car=S(.012,.0,abs(d-.07))*S(.22,.0,abs(fract(x*1.6)-.5))*step(.35,h1(id));c+=vec3(1.,.2,.25)*car;x=p.x+T*.33;car=S(.014,.0,abs(d-.13))*S(.2,.0,abs(fract(x*1.3)-.5))*step(.35,h1(floor(x*1.3)+8.));c+=vec3(1.,.9,.7)*car;}
  for(int i=0;i<3;i++){float k=float(i);float s=55.-k*13.;vec2 q=vec2(p.x*s+p.y*s*.1,p.y*(2.6-k*.4)+T*(3.5+k)+h1(floor(p.x*s+p.y*s*.1)+k)*9.);float r=h2(floor(q)+k);c+=vec3(.65,.7,1.)*step(.72,r)*S(.13,.0,abs(fract(q.x)-.5))*S(.35,1.,fract(q.y))*(.14+.06*k);}return c;}`},
{id:'synth',name:'רטרו ניאון',cat:'city',glsl:`
vec3 scene(vec2 u,vec2 p){float hz=-.05;float y=p.y-hz;vec3 c;if(y>0.){c=mix(vec3(.75,.1,.55),vec3(.06,.02,.2),S(0.,.42,y))+stars(p,26.)*S(.1,.3,y);
    vec2 s=p-vec2(0.,.14);float d=length(s);float cut=step(.0,s.y+.06)+step(.12+.5*clamp(-s.y-.0,0.,.3)*2.2,fract(s.y*26.+T*.35));
    c+=vec3(1.,.25,.5)*.35*exp(-max(d-.2,0.)*8.);c=mix(c,mix(vec3(1.,.15,.55),vec3(1.,.88,.3),S(-.18,.2,s.y)),S(.203,.198,d)*min(cut,1.));
    float m=abs(ridge(p.x*1.4,4.))*.75*S(.12,.55,abs(p.x))+.008;c=mix(c,vec3(.09,.02,.2),S(.002,-.002,y-m));c+=vec3(.2,.85,1.)*S(.004,.0,abs(y-m))*.9;
  }else{float d=-y+.001;vec2 g=vec2(p.x/d*.55,.35/d+T*1.1);vec2 f=abs(fract(g)-.5);vec2 w=vec2(.0026/d,.0014/(d*d));
    float l=max(S(.5-min(w.x,.3)-.02,.5,f.x),S(.5-min(w.y,.4)-.03,.5,f.y)*S(.0,.05,d));c=mix(vec3(.1,.02,.22),vec3(.03,.01,.1),S(0.,.4,d));c+=vec3(1.,.2,.85)*l*(.35+1.2*d)+vec3(1.,.3,.6)*.5*exp(-d*22.);}
  return c;}`},
{id:'fireworks',name:'זיקוקים',cat:'city',glsl:`
vec3 scene(vec2 u,vec2 p){vec3 c=mix(vec3(.13,.08,.25),vec3(.01,.015,.06),S(-.3,.4,p.y))+stars(p,28.)*.4;float w=-.3;bool re=p.y<w;vec2 q=p;if(re){q.y=w+(w-p.y)*1.3;q.x+=(n2(vec2(p.x*12.,p.y*90.+T*2.))-.5)*.035;}vec3 a=vec3(0.);
  for(int i=0;i<6;i++){float k=float(i);float s=T*.3+k*.37;float id=floor(s)+k*19.;float t=fract(s)*3.3;vec2 o=vec2((h1(id)-.5)*A*.8,.02+.33*h1(id+5.));vec3 m=pal(h1(id+9.));
    if(t<.8){float y=mix(w,o.y,1.-pow(1.-t/.8,2.));float d=abs(q.x-o.x);a+=vec3(1.,.8,.5)*S(.004,.0,d)*S(y-.1,y,q.y)*step(q.y,y);}
    else{float e=t-.8;float fa=exp(-e*1.5);float ra=.3*(1.-exp(-e*2.6))*(.7+.5*h1(id+3.));a+=m*.3*fa*exp(-length(q-o)*6.);
      vec2 v=q-o+vec2(0.,.05*e*e);float an=atan(v.y,v.x),r=length(v);for(int j=0;j<3;j++){float f=float(j);float n=18.+f*7.;float g=an/6.2831*n+f*.4;float rr=ra*(1.-f*.27)*(.93+.14*h1(floor(g)+id));
        float ac=abs(fract(g)-.5)/n*6.2831*r;float tr=S(rr-.1*(.3+fa),rr,r)*step(r,rr+.003);a+=mix(m,vec3(1.),.35*fa)*fa*1.7*(S(.0045,.0,ac)*tr+S(.008,.0,length(vec2(ac,r-rr))))*(.7+.3*sin(T*25.+floor(g)*5.));}}}
  c+=a*(re?.5:1.);float x=q.x*11.;float h=w+.035+.1*h1(floor(x))*step(.25,h1(floor(x)+4.));float b=step(q.y,h)*step(w,q.y);vec2 g=vec2(x*5.,q.y*75.);
  c=mix(c,vec3(.025,.02,.06)+vec3(1.,.7,.35)*step(.68,h2(floor(g)))*step(.3,fract(g.x))*step(.35,fract(g.y))*.75,b*(re?.5:1.));return c;}`},
{id:'matrix',name:'גשם של קוד',cat:'city',glsl:`
float gly(vec2 f,float s){vec2 g=floor(f*vec2(5.,6.));if(g.x>3.||g.y>4.)return 0.;vec2 q=fract(f*vec2(5.,6.))-.5;return step(.48,h2(g+s*7.3))*S(.5,.34,max(abs(q.x),abs(q.y)));}
vec3 scene(vec2 u,vec2 p){vec3 c=vec3(.0,.025,.02);for(int i=0;i<3;i++){float k=float(i);float s=18.+(2.-k)*13.;vec2 g=vec2(p.x*s*1.25+k*50.,p.y*s);vec2 id=floor(g);float h=h1(id.x+k*41.);
    float sp=4.+8.*h;float L=s*1.5;float hd=mod(-T*sp+h*200.,L)-L*.5;float d=id.y-floor(hd);float tr=d<0.?0.:exp(-d*.14);float ch=h2(id+floor(T*(1.+3.*h2(id))));float q=gly(fract(g),ch*91.);
    c+=mix(vec3(.1,.95,.5),vec3(.85,1.,.92),step(d,.5))*q*tr*(.3+.35*k);}return c;}`},

{id:'balloons',name:'כדורים פורחים',cat:'fun',glsl:`
vec3 scene(vec2 u,vec2 p){vec3 c=mix(vec3(1.,.83,.66),vec3(.3,.62,.88),S(-.25,.45,p.y));
  float cl=fbm(vec2(p.x*1.8+T*.025,p.y*4.));c=mix(c,vec3(1.,.97,.93),S(.48,.75,cl)*.8);
  for(int i=0;i<3;i++){float k=float(i);float m=-.2-k*.1+ridge(p.x*.8+T*.004*(k+1.),k+9.)*.34;c=mix(c,mix(vec3(.55,.66,.78),vec3(.16,.36,.4),k/2.),S(.003,-.003,p.y-m));}
  for(int i=0;i<9;i++){float k=float(i);float s=.045+.1*k/8.;float sp=A+.5;float x=(fract(k*.382+.13+T*.0035*(1.+k*.2))-.5)*sp;
    vec2 q=(p-vec2(x,-.1+.42*h1(k+3.)+.02*sin(T*.4+k*2.)))/s;q*=rot(.05*sin(T*.5+k));float y=q.y;float w=y>-.2?sqrt(max(0.,1.-y*y)):.98*(1.-pow(clamp((-y-.2)/1.05,0.,1.),1.5)*.78);
    float in_=S(.03,-.03,abs(q.x)-w)*step(-1.2,y)*step(y,1.);float a=asin(clamp(q.x/max(w,.01),-1.,1.));float st=floor(a*3.+.5+k);
    vec3 c1=pal(fract(k*.618)*.5+.78),c2=mod(k,2.)>.5?vec3(1.,.95,.85):vec3(1.,.78,.25);c1=mix(c1,vec3(.9,.25,.25),.35);vec3 m=mod(st,2.)>.5?c1:c2;if(abs(y)<.14)m=mix(c1*.7,c2,step(.5,fract(a*3.)));
    m*=.68+.42*S(1.,-.9,q.x*.8-q.y*.5);c=mix(c,m,in_);float rp=S(.025,.0,abs(abs(q.x)-(.2+(y+1.6)*.04)))*step(-1.62,y)*step(y,-1.2);c=mix(c,vec3(.3,.2,.16),rp);
    float bk=max(abs(q.x)-.2,abs(y+1.74)-.13);c=mix(c,vec3(.52,.31,.17)*(.85+.3*step(.5,fract(y*13.))),S(.02,-.02,bk));
    c+=vec3(1.,.7,.2)*S(.13,.0,length(q-vec2(0.,-1.33)))*S(.3,.9,sin(T*.8+k*3.));}return c;}`},
{id:'lava',name:'מנורת לבה',cat:'fun',glsl:`
vec3 scene(vec2 u,vec2 p){float f=0.;vec2 g=vec2(0.);for(int i=0;i<13;i++){float k=float(i);float r=.05+.075*h1(k);vec2 o=vec2((fract(k*.618)-.5)*A*.95+.06*sin(T*.21+k*2.),.55*sin(T*(.1+.1*h1(k+4.))+k*1.9));
    vec2 d=p-o;d.y*=.85;float q=r*r/(dot(d,d)+.0004);f+=q;g+=-2.*q*d/(dot(d,d)+.0004);}
  vec3 bg=mix(vec3(.5,.05,.35),vec3(.16,.03,.3),u.y);bg+=vec3(.7,.15,.2)*.35*min(f,1.);vec3 m=mix(vec3(1.,.28,.2),vec3(1.,.74,.22),S(.5,-.5,p.y));
  float iv=min(1./max(f,.01),1.);vec3 n=vec3(-g/(length(g)+.001)*sqrt(iv),sqrt(1.-iv));float l=dot(n,normalize(vec3(-.4,.6,.7)));m*=.6+.5*max(l,0.);m+=S(.95,1.,l)*.4;return mix(bg,m,S(.97,1.03,f));}`},
{id:'liquid',name:'צבעים נוזליים',cat:'fun',glsl:`
vec3 scene(vec2 u,vec2 p){vec2 q=p*1.6;for(int i=0;i<5;i++){float k=float(i)+1.;q+=vec2(.55/k*sin(k*q.y*1.7+T*.22+k),.55/k*cos(k*q.x*1.5+T*.19+k*1.7));}
  float a=.5+.5*sin(q.x*2.),b=.5+.5*sin(q.y*2.2+1.),d=.5+.5*sin((q.x+q.y)*1.6);vec3 c=mix(vec3(.05,.12,.5),vec3(.0,.72,.75),a);c=mix(c,vec3(1.,.38,.42),b*d);c=mix(c,vec3(1.,.82,.45),pow(d*a,3.));
  return c+.28*pow(.5+.5*sin(q.x*3.+q.y*4.),14.);}`},
{id:'kaleido',name:'קליידוסקופ',cat:'fun',glsl:`
vec3 scene(vec2 u,vec2 p){float r=length(p),a=atan(p.y,p.x)+T*.04;float s=6.2831/10.;a=abs(mod(a,s)-s*.5);float rr=abs(mod(r-T*.012+.3,.6)-.3);vec2 q=(rr+.03)*vec2(cos(a),sin(a));vec3 c=vec3(.06,.03,.16);
  for(int i=0;i<5;i++){float k=float(i);q=abs(q*1.38*rot(.35+.1*sin(T*.09+k)))-vec2(.17+.05*sin(T*.16),.09);float d=min(abs(length(q)-.16),abs(q.x+q.y)*.7);
    c=mix(c,pal(k*.16+r*.7-T*.03)*(1.-.1*k),S(.036,.018,d));c+=pal(k*.2+.3+T*.02)*S(.045,.03,length(q-vec2(.06)))*.7;}
  return c*(1.15-.5*r);}`},
{id:'tunnel',name:'מנהרת אור',cat:'fun',glsl:`
vec3 scene(vec2 u,vec2 p){p+=.1*vec2(sin(T*.3),cos(T*.23));float r=pow(pow(abs(p.x),6.)+pow(abs(p.y),6.),1./6.)+.0001;float a=atan(p.y,p.x)/6.2831;float z=.28/r+T*.7;
  vec2 g=vec2(a*16.+.4*sin(z*.3),z*2.);vec2 id=floor(g),f=abs(fract(g)-.5);float k=h2(vec2(mod(id.x,16.),id.y));float on=S(.7,.95,.5+.5*sin(T*1.3+k*40.));
  float e=S(.38,.47,max(f.x,f.y));vec3 m=pal(id.y*.035+k*.15+.5);vec3 c=m*(.1+.75*on)*(1.-e)+m*e*.35;c*=S(.0,.38,r)*1.35;return c+vec3(.9,.95,1.)*.35*exp(-r*18.);}`},
];
const CATS = [['all','הכול'],['nature','טבע'],['space','חלל'],['sea','מים'],['city','עיר ולילה'],['fun','צבעוני']];
