// Atmospheric scattering: sunlight is traced through Rayleigh (air), Mie (haze) and ozone layers.
// The result colours the sky, the clouds, the sunlight itself and the haze over the far city.
import * as THREE from 'three';
import { blit, FSV } from './textures.js';

const RE = 6360e3, RA = 6460e3, HR = 8000, HM = 1200;
const BR = [5.802e-6, 13.558e-6, 33.1e-6], BM = 3.996e-6 * 1.9, BO = [0.65e-6, 1.881e-6, 0.085e-6];
export const SUN_E = 21;

export function sunTransmittance(sun) { // same integral as the shader, so light and sky always agree
  const N = 64, oy = RE + 150, b = oy * sun.y, c = oy * oy - RA * RA, t = -b + Math.sqrt(b * b - c), dt = t / N; let r = 0, m = 0, o = 0;
  for (let i = 0; i < N; i++) { const s = (i + 0.5) * dt, h = Math.sqrt(oy * oy + s * s + 2 * oy * s * sun.y) - RE; r += Math.exp(-h / HR) * dt; m += Math.exp(-h / HM) * dt; o += Math.max(0, 1 - Math.abs(h - 25e3) / 15e3) * dt; }
  return BR.map((v, i) => Math.exp(-(v * r + BM * 1.11 * m + BO[i] * o)));
}

export function bakeSky(renderer, sun, w = 1024) {
  const target = new THREE.WebGLRenderTarget(w, w / 2, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping, minFilter: THREE.LinearFilter });
  target.texture.mapping = THREE.EquirectangularReflectionMapping;
  const mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: FSV, uniforms: { uSun: { value: sun } }, fragmentShader: /* glsl */`
    precision highp float; varying vec2 vUv; uniform vec3 uSun;
    const float Re=6360e3,Ra=6460e3; const vec3 bR=vec3(5.802e-6,13.558e-6,33.1e-6),bO=vec3(.650e-6,1.881e-6,.085e-6); const float bM=${BM.toExponential(4)};
    float far(vec3 o,vec3 d,float r){ float b=dot(o,d); return -b+sqrt(max(b*b-dot(o,o)+r*r,0.)); }
    vec3 dens(float h){ return vec3(exp(-h/8000.),exp(-h/1200.),max(0.,1.-abs(h-25e3)/15e3)); }
    vec3 ext(vec3 od){ return exp(-(bR*od.x+bM*1.11*od.y+bO*od.z)); }
    vec3 toSun(vec3 p){ float t=far(p,uSun,Ra)/8.; vec3 od=vec3(0.); for(int i=0;i<8;i++){ vec3 q=p+uSun*t*(float(i)+.5); od+=dens(max(length(q)-Re,0.))*t; } return ext(od); }
    float hg(float c,float g){ float g2=g*g; return .0795775*(1.-g2)/pow(1.+g2-2.*g*c,1.5); }
    vec3 sky(vec3 d,out vec3 tr){ vec3 o=vec3(0.,Re+150.,0.); float L=far(o,d,Ra),c=dot(d,uSun); vec3 od=vec3(0.),R=vec3(0.),M=vec3(0.),S=vec3(0.); float pt=0.;
      for(int i=0;i<40;i++){ float u=(float(i)+1.)/40.; float t=L*u*u*u; float dt=t-pt; vec3 p=o+d*(pt+dt*.5); pt=t; vec3 q=dens(max(length(p)-Re,0.))*dt; od+=q; vec3 a=ext(od),s=toSun(p); R+=a*s*q.x; M+=a*s*q.y; S+=a*sqrt(s)*(q.x*bR+q.y*bM); }
      tr=ext(od); return ${SUN_E}.*(R*bR*.0596831*(1.+c*c)+M*bM*hg(c,.78))+S*.62; }
    float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
    float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+1.),f.x),f.y); }
    float fbm(vec2 p){ float s=0.,a=.5; mat2 m=mat2(1.6,1.2,-1.2,1.6); for(int i=0;i<6;i++){ s+=a*vn(p); p=m*p; a*=.5; } return s; }
    float cum(vec2 p){ vec2 w=vec2(fbm(p*.7),fbm(p*.7+5.2)); return smoothstep(.50,.86,fbm(p+w*1.1)); }
    float cir(vec2 p){ p=vec2(p.x*.42+p.y*.2,p.y*1.5-p.x*.3); return smoothstep(.44,.98,fbm(p*1.1+vec2(fbm(p*.5)*2.2,3.)))*.75; }
    void main(){ float th=(1.-vUv.y)*3.14159265,ph=(vUv.x-.5)*6.2831853; vec3 d=vec3(cos(ph)*sin(th),cos(th),sin(ph)*sin(th));
      vec3 e=normalize(vec3(d.x,max(d.y,.004),d.z)),tr; vec3 c=sky(e,tr);
      vec3 sunC=toSun(vec3(0.,Re+3000.,0.))*${SUN_E}.; float mu=dot(e,uSun); vec3 zen=vec3(.20,.30,.48);
      if(e.y>.004){ float k=1./(e.y+.07);
        vec2 p2=e.xz*k*1.5+vec2(4.7,1.3); float a=cir(p2)*smoothstep(.02,.24,e.y); c=mix(c,sunC*(.050+.42*hg(mu,.6))+zen*.22,a*.62);
        vec2 p1=e.xz*k*1.02+vec2(1.9,7.4); float b=cum(p1); vec2 s=uSun.xz*.10; float sh=exp(-(cum(p1+s)+cum(p1+s*2.2)*.7)*1.5);
        vec3 cc=sunC*(.16*sh+.9*sh*hg(mu,.55)+.6*pow(1.-b,2.)*hg(mu,.8))+zen*.34; float al=b*smoothstep(.035,.20,e.y); c=mix(c,mix(c,cc,smoothstep(.02,.30,e.y)*.55+.45),al*.92); }
      if(d.y<.004){ float g=smoothstep(.004,-.30,d.y); vec3 gr=c*.55*vec3(1.,.86,.72); c=mix(c,gr,g); }
      gl_FragColor=vec4(min(c,vec3(60.)),1.); }` });
  const prev = renderer.autoClear; renderer.autoClear = false; blit(renderer, mat, target); renderer.setRenderTarget(null); renderer.autoClear = prev; mat.dispose();
  const T = sunTransmittance(sun), mx = Math.max(...T);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { t: { value: target.texture }, uSun: { value: sun }, uT: { value: new THREE.Vector3(...T) } },
    vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position*500.,1.); gl_Position=p.xyww; }',
    fragmentShader: /* glsl */`varying vec3 vD; uniform sampler2D t; uniform vec3 uSun,uT; void main(){ vec3 d=normalize(vD); vec2 uv=vec2(atan(d.z,d.x)*.15915494+.5,asin(clamp(d.y,-1.,1.))*.31830989+.5);
      vec3 c=textureLod(t,uv,0.).rgb; float m=dot(d,uSun); c+=uT*(smoothstep(.99985,.99992,m)*90.+pow(max(m,0.),1800.)*5.+pow(max(m,0.),160.)*.55); gl_FragColor=vec4(c,1.); }` }));
  dome.frustumCulled = false; dome.renderOrder = -10;
  return { target, texture: target.texture, dome, sunColor: new THREE.Color(T[0] / mx, T[1] / mx, T[2] / mx), sunLevel: mx };
}
