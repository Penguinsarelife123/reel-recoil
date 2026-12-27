// Every surface is painted by the graphics card at load time. Each material below is a small
// formula giving colour, height, roughness, metalness and cavity; the baker turns that into
// colour, normal, displacement and roughness/metalness maps for physically based rendering.
import * as THREE from 'three';

const tri = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
const quad = new THREE.Mesh(tri); quad.frustumCulled = false;
const scn = new THREE.Scene(); scn.add(quad); scn.matrixWorldAutoUpdate = false;
const cam = new THREE.Camera();
export const FSV = 'varying vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }';
export function blit(r, mat, target) { quad.material = mat; r.setRenderTarget(target); r.render(scn, cam); }

const LIB = /* glsl */`
precision highp float; varying vec2 vUv;
float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float vn(vec2 p,float P){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); vec2 a=mod(i,P),b=mod(i+1.,P);
  return mix(mix(h1(a),h1(vec2(b.x,a.y)),f.x),mix(h1(vec2(a.x,b.y)),h1(b),f.x),f.y); }
float vn2(vec2 p,vec2 P){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); vec2 a=mod(i,P),b=mod(i+1.,P);
  return mix(mix(h1(a),h1(vec2(b.x,a.y)),f.x),mix(h1(vec2(a.x,b.y)),h1(b),f.x),f.y); }
float fbm(vec2 p,float P){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*vn(p,P); p*=2.; P*=2.; a*=.5; } return s*1.032; }
vec3 voro(vec2 p,float P){ vec2 i=floor(p),f=fract(p); float d1=9.,d2=9.,id=0.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),c=mod(i+g,P),r=g+h2(c+7.)-f; float d=dot(r,r);
    if(d<d1){d2=d1;d1=d;id=h1(c+3.);} else if(d<d2) d2=d; } return vec3(sqrt(d1),sqrt(d2),id); }
float sat(float x){ return clamp(x,0.,1.); }
vec3 srgb(vec3 c){ return pow(c,vec3(2.2)); }
// overlapping deco fans; returns distance from the fan centre (0..1), angle and an id
vec3 fan(vec2 p){ for(int k=0;k<6;k++){ float j=ceil((p.y-.5)/.25)+float(k); float ox=mod(j,2.)*.5; vec2 c=vec2(floor(p.x-ox+.5)+ox,j*.25); vec2 d=p-c; float l=length(d)/.5; if(l<1.) return vec3(l,atan(d.x,d.y),h1(mod(vec2(c.x,j),vec2(2.,8.)))); } return vec3(1.,0.,0.); }
`;

// name: [tile size in metres, height amplitude in metres, resolution factor, formula]
const M = {
  floor: [8, 0.0015, 2, `
    vec2 p=uv*4.,id=floor(p),f=fract(p)-.5; float ck=mod(id.x+id.y,2.);
    vec2 q=uv*8.; vec2 w=vec2(fbm(q+vec2(3.1,1.7),8.),fbm(q+vec2(8.3,2.9),8.))*2.8;
    float a=abs(vn(q*1.5+w*1.6+id*3.7,512.)-.5)*2., b=abs(vn(q*4.+w*2.4+id*5.1,512.)-.5)*2., cl=fbm(q*2.+w,16.);
    float v1=pow(1.-sat(a*4.5),2.), v2=pow(1.-sat(b*6.),2.);
    vec3 ivory=mix(vec3(.78,.73,.64),vec3(.60,.53,.43),cl*cl); ivory=mix(ivory,vec3(.36,.30,.23),v1*.7); ivory=mix(ivory,vec3(.62,.42,.20),v2*.35);
    vec3 noir=mix(vec3(.010,.016,.015),vec3(.028,.045,.040),cl); noir=mix(noir,vec3(.52,.50,.42),v1*.55+v2*.16);
    c=mix(noir,ivory,ck); r=mix(.055,.10,ck)+.07*cl; m=0.;
    vec2 e=abs(abs(f)-.5); float ln=1.-smoothstep(.011,.0135,min(e.x,e.y)); float dm=1.-smoothstep(.10,.104,e.x+e.y); float br=max(ln,dm);
    float gr=smoothstep(.0135,.018,min(e.x,e.y))*smoothstep(.104,.112,e.x+e.y);
    c=mix(c,vec3(.83,.55,.20),br); r=mix(r,.24+.12*cl,br); m=br; h=mix(.35,1.,max(gr,br)); ao=1.;`],
  terrazzo: [2, 0.0008, 1, `
    vec3 a=voro(uv*22.,22.),b=voro(uv*48.+9.,48.),d=voro(uv*11.+3.,11.); vec3 base=mix(vec3(.63,.57,.47),vec3(.55,.49,.40),fbm(uv*6.,6.));
    c=base; float r0=.34;
    float ca=smoothstep(.36,.32,a.x)*step(.35,a.z); vec3 ka=a.z<.55?vec3(.26,.035,.045):a.z<.75?vec3(.035,.12,.09):a.z<.9?vec3(.05,.05,.05):vec3(.62,.40,.14);
    float cb=smoothstep(.34,.29,b.x)*step(.45,b.z); vec3 kb=b.z<.7?vec3(.75,.70,.60):b.z<.85?vec3(.20,.16,.12):vec3(.38,.10,.08);
    float cd=smoothstep(.30,.27,d.x)*step(.7,d.z); vec3 kd=d.z<.85?vec3(.70,.64,.55):vec3(.06,.10,.09);
    c=mix(c,kb,cb); c=mix(c,ka,ca); c=mix(c,kd,cd); r=mix(r0,.16,max(ca,max(cb,cd))); m=0.; h=.5+.5*max(ca,max(cb,cd)); ao=1.;`],
  limestone: [3, 0.010, 1, `
    vec2 p=uv*vec2(3.,6.); float row=floor(p.y); p.x+=mod(row,2.)*.5; vec2 id=vec2(mod(floor(p.x),3.),row),f=fract(p)-.5; vec2 e=(.5-abs(f))*vec2(1.,.5);
    float j=min(e.x,e.y); float n=fbm(uv*9.,9.),n2=fbm(uv*40.,40.),pit=voro(uv*70.,70.).x; float t=h1(id+2.);
    c=mix(vec3(.60,.50,.37),vec3(.70,.61,.47),t*.6+n*.5); c*=.80+.32*n2; c=mix(c,vec3(.38,.31,.24),sat((n-.55)*2.2)*.5);
    float gv=smoothstep(.004,.016,j+(n2-.5)*.004); c=mix(c*.52,c,gv); float pt=smoothstep(.10,.24,pit);
    h=gv*(.80+.10*n2+.06*t)+.04*pt; r=.80+.14*n2; m=0.; ao=mix(.55,1.,gv)*mix(.8,1.,pt);`],
  relief: [1, 0.045, 1, `
    vec3 s=fan(uv*2.); float l=s.x,a=s.y; float rib=.5+.5*cos(a*26.); float inb=smoothstep(.22,.26,l)*smoothstep(.86,.82,l);
    float rim=smoothstep(.84,.88,l); float eye=1.-smoothstep(.18,.215,l); float n=fbm(uv*24.,24.);
    float ribs=inb*pow(rib,.6)*(.35+.4*l); h=sat(.12+ribs*.75+rim*.88+eye*(.95-l*1.6)); h=mix(h,h*.97,n);
    float g=max(max(rim,eye),smoothstep(.55,.75,rib)*inb); vec3 lac=mix(vec3(.012,.085,.062),vec3(.02,.12,.085),n);
    c=mix(lac,vec3(.86,.57,.21),g); r=mix(.22+.1*n,.26+.22*n,g); m=g; ao=mix(.45,1.,sat(h*1.5));`],
  leather: [1, 0.055, 1, `
    vec2 p=uv*3.; vec2 q=vec2(p.x+p.y,p.x-p.y); vec2 f=abs(fract(q)-.5)*2.; vec2 nd=.5-abs(fract(q)-.5);
    float pil=pow(sat(1.-pow(f.x,2.6)),.55)*pow(sat(1.-pow(f.y,2.6)),.55); float bd=length(nd); float bt=1.-smoothstep(.075,.10,bd);
    float gr=voro(uv*90.,90.).x, n=fbm(uv*14.,14.); float crease=smoothstep(.0,.05,min(nd.x,nd.y));
    h=sat(.08+.86*pil-.10*(1.-crease))+.012*gr; h=mix(h,.22+.12*sqrt(sat(1.-bd*bd*110.)),bt);
    c=mix(vec3(.17,.012,.018),vec3(.27,.024,.028),n*.7+pil*.3); c*=.75+.35*crease; c=mix(c,vec3(.80,.52,.19),bt);
    r=mix(.34+.18*gr+.10*n,.25,bt); m=bt; ao=mix(.40,1.,sat(pil*1.3))*mix(.7,1.,crease);`],
  brass: [1, 0.0009, 1, `
    float b=vn2(uv*vec2(6.,420.),vec2(6.,420.))*.6+vn2(uv*vec2(14.,190.),vec2(14.,190.))*.4, n=fbm(uv*7.,7.),n2=fbm(uv*30.,30.);
    c=mix(vec3(.86,.56,.20),vec3(.93,.68,.32),b*.7); float t=smoothstep(.56,.78,n)*.45; c=mix(c,vec3(.42,.24,.09),t); r=.20+.16*b+.28*t+.06*n2; m=1.; h=b; ao=1.;`],
  gunmetal: [1, 0.0008, 1, `
    float b=vn2(uv*vec2(260.,10.),vec2(260.,10.)),n=fbm(uv*9.,9.),n2=fbm(uv*46.,46.); float s=pow(vn2(uv*vec2(5.,300.)+n*3.,vec2(5.,300.)),10.);
    c=mix(vec3(.17,.18,.20),vec3(.30,.31,.33),n*.6+s*.6); r=.36+.22*n2-.1*s; m=1.; h=n2*.6+b*.3-s*.4; ao=1.;`],
  walnut: [1.5, 0.0012, 1, `
    float w=fbm(uv*vec2(3.,3.),3.); float g=vn2(vec2(uv.x*46.+w*5.,uv.y*3.),vec2(46.,3.)), fi=vn2(uv*vec2(220.,9.),vec2(220.,9.)); float ring=.5+.5*sin((uv.x*9.+w*2.4)*6.2831);
    c=mix(vec3(.105,.042,.018),vec3(.26,.115,.048),ring*.45+g*.45); c*=.70+.45*fi; r=.30+.18*fi; m=0.; h=.5*fi+.4*g; ao=1.;`],
  felt: [0.6, 0.0012, 0.5, `
    float a=fbm(uv*60.,60.),b=vn2(uv*vec2(160.,40.)+a*4.,vec2(160.,40.)),n=fbm(uv*5.,5.); c=mix(vec3(.010,.115,.066),vec3(.018,.175,.098),a*.6+b*.4)*(.86+.28*n); r=.94; m=0.; h=a*.6+b*.4; ao=1.;`],
  carpet: [2, 0.004, 1, `
    vec3 s=fan(uv*4.); float l=s.x,a=s.y; float pi=vn(uv*230.,230.),n=fbm(uv*5.,5.); float rays=smoothstep(.1,.3,cos(a*14.)); float ring=smoothstep(.90,.92,l),r2=smoothstep(.70,.72,l)*smoothstep(.80,.78,l),core=1.-smoothstep(.30,.32,l);
    vec3 ox=vec3(.155,.012,.022),nv=vec3(.010,.045,.050),au=vec3(.50,.27,.07); c=mix(ox,nv,rays*(1.-core)); c=mix(c,au,max(ring,r2)); c=mix(c,au*.85,core*step(.16,l)); c*=.62+.55*pi; c*=.85+.3*n; r=.97; m=0.; h=pi*.8+.2*max(ring,core); ao=.75+.25*pi;`],
  plaster: [2, 0.003, 1, `
    float n=fbm(uv*8.,8.),n2=fbm(uv*50.,50.); c=mix(vec3(.60,.53,.42),vec3(.70,.63,.51),n)*(.9+.16*n2); r=.86; m=0.; h=n*.6+n2*.4; ao=1.;`],
  smudge: [1, 0.0006, 0.5, `
    float n=fbm(uv*5.,5.),n2=fbm(uv*26.,26.); c=vec3(.94+.06*n); r=.80+.45*smoothstep(.42,.72,n)+.12*n2; m=1.; h=n2; ao=1.;`],
  weave: [0.05, 0.0006, 0.5, `
    vec2 p=uv*16.; vec2 f=fract(p)-.5,i=floor(p); float o=mod(i.x+i.y,2.); float a=cos(f.x*3.1416)*(.55+.45*cos(f.y*6.283)),b=cos(f.y*3.1416)*(.55+.45*cos(f.x*6.283)); float n=vn(uv*120.,120.);
    h=mix(a,b,o)*.85+.15*n; c=vec3(1.); r=1.; m=0.; ao=mix(.7,1.,h);`],
  pebble: [1.2, 0.05, 1, `
    vec3 a=voro(uv*13.,13.),b=voro(uv*26.+5.,26.); float A=sat(1.-a.x*1.35),B=sat(1.-b.x*1.4)*.55; float n=fbm(uv*40.,40.); float up=step(B,A); float id=mix(b.z,a.z,up);
    h=sat(sqrt(max(A,B))); c=mix(vec3(.23,.20,.17),vec3(.60,.55,.47),id)*(.7+.4*n); r=.72+.2*n; m=0.; ao=smoothstep(.1,.75,h);`],
};

export const TILE = Object.fromEntries(Object.entries(M).map(([k, v]) => [k, v[0]]));
export const AMP = Object.fromEntries(Object.entries(M).map(([k, v]) => [k, v[1]]));

export function bakeTextures(renderer, base = 1024) {
  const out = {}, aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const rt = (n, o) => { const t = new THREE.WebGLRenderTarget(n, n, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, ...o }); t.texture.anisotropy = aniso; return t; };
  const prev = renderer.autoClear; renderer.autoClear = false;
  for (const [name, [tile, amp, res, body]] of Object.entries(M)) {
    const n = Math.max(256, Math.round(base * res));
    const src = (o) => new THREE.ShaderMaterial({ vertexShader: FSV, depthTest: false, depthWrite: false, fragmentShader: `${LIB}
      void surf(vec2 uv,out vec3 c,out float h,out float r,out float m,out float ao){${body}}
      void main(){ vec3 c; float h,r,m,ao; surf(vUv,c,h,r,m,ao); gl_FragColor=${o}; }` });
    const map = rt(n, { colorSpace: THREE.SRGBColorSpace }), orm = rt(n), hgt = rt(n, { type: THREE.HalfFloatType }), nrm = rt(n);
    const passes = [[src('vec4(clamp(c,0.,1.),1.)'), map], [src('vec4(ao,r,m,1.)'), orm], [src('vec4(vec3(h),1.)'), hgt]];
    for (const [m, t] of passes) { blit(renderer, m, t); m.dispose(); }
    const nm = new THREE.ShaderMaterial({ vertexShader: FSV, depthTest: false, depthWrite: false, uniforms: { t: { value: hgt.texture }, e: { value: 1 / n }, k: { value: amp / (tile / n) * 0.5 } },
      fragmentShader: 'precision highp float; varying vec2 vUv; uniform sampler2D t; uniform float e,k; float H(vec2 o){return textureLod(t,vUv+o*e,0.).r;} void main(){ float x=H(vec2(1,0))-H(vec2(-1,0)),y=H(vec2(0,1))-H(vec2(0,-1)); vec3 n=normalize(vec3(-x*k,-y*k,1.)); gl_FragColor=vec4(n*.5+.5,1.); }' });
    blit(renderer, nm, nrm); nm.dispose();
    out[name] = { map: map.texture, orm: orm.texture, height: hgt.texture, normal: nrm.texture, tile, amp };
  }
  renderer.setRenderTarget(null); renderer.autoClear = prev;
  return out;
}
