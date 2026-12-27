// Frame renderer: shadow map, planar floor reflection, lit scene, then contact shadows, ambient
// occlusion, volumetric sunlight, distance haze, bloom and film-style tone mapping.
import * as THREE from 'three';
import { blit, FSV } from './textures.js';

export const QUALITY = {
  low: { name: 'Low', scale: 0.7, msaa: 0, shadow: 1024, refl: 0, vol: 10, ao: 6, bloom: 5, tex: 512, dpr: 1, lights: 0, shadowEvery: 3 },
  medium: { name: 'Medium', scale: 0.9, msaa: 2, shadow: 2048, refl: 0.35, vol: 16, ao: 9, bloom: 5, tex: 1024, dpr: 1, lights: 2, shadowEvery: 2 },
  high: { name: 'High', scale: 1, msaa: 4, shadow: 4096, refl: 0.5, vol: 22, ao: 12, bloom: 6, tex: 1024, dpr: 1, lights: 3 },
  ultra: { name: 'Ultra', scale: 1, msaa: 4, shadow: 4096, refl: 0.8, vol: 36, ao: 18, bloom: 6, tex: 2048, dpr: 1.5, lights: 4 },
};

// Values shared by every material in the arena.
export const U = {
  uVol: { value: null }, uVolMin: { value: new THREE.Vector3() }, uVolSize: { value: new THREE.Vector3(1, 1, 1) },
  uRefl: { value: null }, uReflM: { value: new THREE.Matrix4() }, uReflOn: { value: 0 }, uTime: { value: 0 }, uVolK: { value: 24 },
};

// Adds the baked light volume (sky visibility + bounced light + lamps) to a standard material,
// plus optional planar reflection and per-vertex roughness/metal/glow.
export function lit(mat, o = {}) {
  const key = `rr${o.planar ? 'P' : ''}${o.rm ? 'R' : ''}${o.key || ''}`;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, o.uniforms || {});
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      varying vec3 vWP; ${o.rm ? 'attribute vec4 aRM; varying vec4 vRM;' : ''} ${o.vdecl || ''}`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
      { vec4 q=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        q=instanceMatrix*q;
      #endif
      vWP=(modelMatrix*q).xyz; ${o.rm ? 'vRM=aRM;' : ''} ${o.vmain || ''} }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWP; uniform sampler3D uVol; uniform vec3 uVolMin,uVolSize; uniform float uTime,uVolK; ${o.rm ? 'varying vec4 vRM;' : ''} ${o.planar ? 'uniform sampler2D uRefl; uniform mat4 uReflM; uniform float uReflOn;' : ''} ${o.fdecl || ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${o.fcolor || ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${o.rm ? 'roughnessFactor*=vRM.x;' : ''} ${o.frough || ''}`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${o.rm ? 'metalnessFactor=vRM.y;' : ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${o.fnormal || ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${o.rm ? 'totalEmissiveRadiance+=diffuseColor.rgb*vRM.z;' : ''} ${o.femis || ''}`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      #if defined( RE_IndirectDiffuse )
      { vec3 wN=inverseTransformDirection(geometryNormal,viewMatrix); vec4 vv=texture(uVol,((vWP+wN*.7-uVolMin)/uVolSize)); vv.rgb*=vv.rgb*uVolK;
        iblIrradiance*=vv.a; irradiance+=vv.rgb;
        #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
          float so=mix(vv.a,1.,.14); radiance=radiance*so+vv.rgb*.22;
          #ifdef USE_CLEARCOAT
            clearcoatRadiance=clearcoatRadiance*so+vv.rgb*.22;
          #endif
          ${o.planar ? `if(uReflOn>.5){ vec4 rc=uReflM*vec4(vWP,1.); vec2 ruv=rc.xy/rc.w+wN.xz*.05; float lod=clamp(material.roughness*9.-.5,0.,5.);
            vec3 pr=textureLod(uRefl,ruv,lod).rgb*.5+textureLod(uRefl,ruv+vec2(.0016,.0011)*(1.+lod),lod).rgb*.25+textureLod(uRefl,ruv-vec2(.0013,.0019)*(1.+lod),lod).rgb*.25; radiance=pr; }` : ''}
        #endif
      }
      #endif`);
    if (o.fopaque) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>\n${o.fopaque}`);
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}

const PACK = 'float unpackD(vec4 v){ return dot(v,vec4(255./256./(256.*256.*256.),255./256./(256.*256.),255./256./256.,255./256.)); }';

export class Pipeline {
  constructor(canvas) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: false, depth: false, powerPreference: 'high-performance' });
    r.autoClear = false; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.info.autoReset = false;
    this.w = 2; this.h = 2; this.dyn = 1; this.q = QUALITY.high; this.lamps = [];
    this.fx = { uHurt: { value: 0 }, uLow: { value: 0 }, uGold: { value: 0 }, uExp: { value: 0.74 }, uFade: { value: 0 }, uDof: { value: 0 } };
    this.reflCam = new THREE.PerspectiveCamera();
    this.sun = null; this.sky = null;
    this.makePasses();
  }
  pass(fragmentShader, uniforms, defines) { return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FSV.replace('varying', 'out').replace('attribute', 'in'), fragmentShader, uniforms, defines: defines || {}, depthTest: false, depthWrite: false }); }
  makePasses() {
    const cam = this.camU = { uPI: { value: new THREE.Matrix4() }, uP: { value: new THREE.Matrix4() }, uVI: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() }, tDepth: { value: null }, uTx: { value: new THREE.Vector2() } };
    this.lightU = { tShadow: { value: null }, uSM: { value: new THREE.Matrix4() }, uSunV: { value: new THREE.Vector3() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color(1, 1, 1) }, uSkyC: { value: new THREE.Color(0.2, 0.3, 0.5) }, uLp: { value: Array.from({ length: 14 }, () => new THREE.Vector3(0, -99, 0)) }, uLc: { value: Array.from({ length: 14 }, () => new THREE.Vector3()) }, tSky: { value: null }, uDens: { value: 0.008 } };
    const VP = 'vec3 vp(vec2 uv,float d){ vec4 c=uPI*vec4(vec3(uv,d)*2.-1.,1.); return c.xyz/c.w; }';
    // Half-resolution: ambient occlusion, sun contact shadows and volumetric light in one pass.
    this.mHalf = this.pass(/* glsl */`precision highp float; precision highp sampler2D; in vec2 vUv; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
      uniform sampler2D tDepth,tShadow; uniform mat4 uPI,uP,uVI,uSM; uniform vec3 uCam,uSunV,uSun,uSunC,uSkyC; uniform vec2 uTx; uniform vec3 uLp[14],uLc[14]; uniform float uDens;
      ${PACK} ${VP}
      float sh(vec3 w,float b){ vec4 s=uSM*vec4(w,1.); vec3 p=s.xyz/s.w; if(p.x<0.||p.y<0.||p.x>1.||p.y>1.||p.z>1.) return 1.; return step(p.z-b,unpackD(textureLod(tShadow,p.xy,0.))); }
      float hg(float c,float g){ float g2=g*g; return .0795775*(1.-g2)/pow(1.+g2-2.*g*c,1.5); }
      void main(){ vec2 vU=(floor(gl_FragCoord.xy)*2.+.5)*uTx; float d=textureLod(tDepth,vU,0.).r; float ign=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
        vec3 P=vp(vU,min(d,.99999)); bool sky=d>=.99999, vm=d<.02; float ao=1.,ct=0.; vec3 W=(uVI*vec4(P,1.)).xyz; float dist=length(P);
        if(!sky&&!vm){ vec2 t=uTx; vec3 l=vp(vU-vec2(t.x,0.),textureLod(tDepth,vU-vec2(t.x,0.),0.).r),r=vp(vU+vec2(t.x,0.),textureLod(tDepth,vU+vec2(t.x,0.),0.).r),b=vp(vU-vec2(0.,t.y),textureLod(tDepth,vU-vec2(0.,t.y),0.).r),u=vp(vU+vec2(0.,t.y),textureLod(tDepth,vU+vec2(0.,t.y),0.).r);
          vec3 dx=abs(l.z-P.z)<abs(r.z-P.z)?P-l:r-P, dy=abs(b.z-P.z)<abs(u.z-P.z)?P-b:u-P; vec3 N=normalize(cross(dx,dy));
          float R=.75,pr=R*uP[1][1]*.5/-P.z; pr=clamp(pr,.004,.16); float s=0.; vec2 asp=vec2(uP[0][0]/uP[1][1],1.);
          for(int i=0;i<AO;i++){ float k=(float(i)+ign)/float(AO); float a=ign*6.2832+float(i)*2.39996; vec2 uv=vU+vec2(cos(a),sin(a))*asp*pr*(k*.95+.05); uv=(floor(uv/uTx)+.5)*uTx; float dd=textureLod(tDepth,uv,0.).r; if(dd<.02) continue; vec3 v=vp(uv,dd)-P; float vv=dot(v,v); s+=max(dot(v,N)-.012-.002*-P.z,0.)/(vv+.02)*smoothstep(R*R*1.6,0.,vv); }
          ao=clamp(1.-s*1.35/float(AO)*R,0.,1.); ao*=ao;
          if(dist<45.&&dot(N,uSunV)>0.&&sh(W+uSun*.03,.0012)>.5){ float len=min(.10+dist*.022,.55); vec3 st=uSunV*len/12.,q=P+N*(.004+dist*.0012)+st*ign; float hit=0.;
            for(int i=0;i<12;i++){ q+=st; vec4 c=uP*vec4(q,1.); vec2 uv=c.xy/c.w*.5+.5; if(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.) break; float dd=textureLod(tDepth,uv,0.).r; if(dd<.02) continue; float z=vp(uv,dd).z-q.z; if(z>.006+dist*.0012&&z<.16+dist*.01){ hit=1.-float(i)/14.; break; } }
            ct=hit*smoothstep(45.,30.,dist); } }
        o0=vec4(ao,ct,sky?4000.:-P.z,1.);
        vec3 rd=normalize(W-uCam); float L=vm?0.:min(sky?90.:dist,90.),dt=L/float(VOL),T=1.; vec3 I=vec3(0.); float ph=hg(dot(rd,uSun),.68)+.035;
        for(int i=0;i<VOL;i++){ vec3 p=uCam+rd*dt*(float(i)+ign); float de=uDens*exp(-max(p.y,0.)*.11)*smoothstep(48.,40.,abs(p.x))*smoothstep(38.,30.,abs(p.z)); float a=exp(-de*dt); I+=T*(1.-a)*(uSunC*ph*sh(p,.0006)+uSkyC); T*=a; }
        for(int i=0;i<14;i++){ vec3 q=uCam-uLp[i]; float b=dot(rd,q),s=1./sqrt(max(dot(q,q)-b*b,.03)); I+=uLc[i]*s*(atan((L+b)*s)-atan(b*s))*.010; }
        o1=vec4(I,T); }`, { ...cam, ...this.lightU }, { AO: 12, VOL: 22 });
    this.mBlur = this.pass(/* glsl */`precision highp float; in vec2 vUv; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; uniform sampler2D a,b; uniform vec2 uTx;
      void main(){ vec4 c=textureLod(a,vUv,0.); vec4 s0=vec4(0.),s1=vec4(0.); float w=0.; for(int y=-2;y<2;y++)for(int x=-2;x<2;x++){ vec2 uv=vUv+(vec2(x,y)+.5)*uTx; vec4 q=textureLod(a,uv,0.); float k=1./(.02+abs(q.z-c.z)/(c.z*.03+.02)); s0+=q*k; s1+=textureLod(b,uv,0.)*k; w+=k; } o0=vec4((s0/w).xy,c.z,1.); o1=s1/w; }`, { a: { value: null }, b: { value: null }, uTx: { value: new THREE.Vector2() } });
    this.mComp = this.pass(/* glsl */`precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tCol,tDepth,a,b,tSky; uniform mat4 uPI,uVI; uniform vec2 uHalf; uniform vec3 uCam; ${VP}
      void main(){ vec3 c=min(textureLod(tCol,vUv,0.).rgb,vec3(120.)); float d=textureLod(tDepth,vUv,0.).r; if(d<.02){ o=vec4(c,1.); return; }
        vec3 P=vp(vUv,min(d,.99999)); float z=d>=.99999?4000.:-P.z; vec2 p=vUv*uHalf-.5,f=fract(p); ivec2 i=ivec2(floor(p)),mx=ivec2(uHalf)-1; vec4 A=vec4(0.),B=vec4(0.); float w=0.;
        for(int k=0;k<4;k++){ ivec2 q=ivec2(k&1,k>>1); vec4 s=texelFetch(a,clamp(i+q,ivec2(0),mx),0); float bw=(q.x==1?f.x:1.-f.x)*(q.y==1?f.y:1.-f.y)+.001; bw/=.02+abs(s.z-z)/(z*.03+.02); A+=s*bw; B+=texelFetch(b,clamp(i+q,ivec2(0),mx),0)*bw; w+=bw; } A/=w; B/=w;
        if(d<.99999){ float lum=dot(c,vec3(.3,.5,.2)); c*=mix(vec3(1.),mix(vec3(A.x),vec3(A.x,A.x*.96+.03,A.x*.92+.05),.5),mix(.95,.55,clamp(lum*.35,0.,1.))); c*=1.-A.y*.62;
          vec3 W=(uVI*vec4(P,1.)).xyz-uCam; float L=length(W); if(L>55.){ vec3 dr=W/L; dr.y=max(dr.y*.5,.012); dr=normalize(dr); vec3 hz=textureLod(tSky,vec2(atan(dr.z,dr.x)*.15915494+.5,asin(dr.y)*.31830989+.5),0.).rgb; vec3 t=exp(-(L-55.)*vec3(.00100,.00125,.00165)); c=c*t+min(hz,vec3(6.))*.92*(1.-t); } }
        o=vec4(c*B.a+B.rgb,1.); }`, { ...cam, tCol: { value: null }, a: { value: null }, b: { value: null }, uHalf: { value: new THREE.Vector2() }, tSky: this.lightU.tSky });
    this.mDown = this.pass(/* glsl */`precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D t; uniform vec2 uTx; uniform float uFirst; vec3 S(float x,float y){ return textureLod(t,vUv+vec2(x,y)*uTx,0.).rgb; } float k(vec3 c){ return uFirst>.5?1./(1.+max(c.r,max(c.g,c.b))*.35):1.; }
      void main(){ vec3 a=S(-2.,2.),b=S(0.,2.),c=S(2.,2.),d=S(-2.,0.),e=S(0.,0.),f=S(2.,0.),g=S(-2.,-2.),h=S(0.,-2.),i=S(2.,-2.),j=S(-1.,1.),l=S(1.,1.),m=S(-1.,-1.),n=S(1.,-1.);
        vec3 q0=(j+l+m+n)*.25,q1=(a+b+d+e)*.25,q2=(b+c+e+f)*.25,q3=(d+e+g+h)*.25,q4=(e+f+h+i)*.25; float w0=.5*k(q0),w1=.125*k(q1),w2=.125*k(q2),w3=.125*k(q3),w4=.125*k(q4); o=vec4((q0*w0+q1*w1+q2*w2+q3*w3+q4*w4)/(w0+w1+w2+w3+w4),1.); }`, { t: { value: null }, uTx: { value: new THREE.Vector2() }, uFirst: { value: 0 } });
    this.mUp = this.pass(/* glsl */`precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D t,u; uniform vec2 uTx; uniform float k; vec3 S(float x,float y){ return textureLod(t,vUv+vec2(x,y)*uTx,0.).rgb; }
      void main(){ vec3 c=S(0.,0.)*4.+(S(-1.,0.)+S(1.,0.)+S(0.,1.)+S(0.,-1.))*2.+S(-1.,-1.)+S(1.,-1.)+S(-1.,1.)+S(1.,1.); o=vec4(mix(textureLod(u,vUv,0.).rgb,c/16.,k),1.); }`, { t: { value: null }, u: { value: null }, uTx: { value: new THREE.Vector2() }, k: { value: 0.6 } });
    this.mFinal = this.pass(/* glsl */`precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D t,bl; uniform float uHurt,uLow,uGold,uExp,uFade,uT; uniform vec2 uRes;
      vec3 aces(vec3 v){ v=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*v; vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.4329510)+.238081; return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(a/b),0.,1.); }
      void main(){ vec2 q=vUv-.5; float r2=dot(q,q); vec2 ca=q*r2*(.004+.022*uHurt); vec3 c=vec3(textureLod(t,vUv+ca,0.).r,textureLod(t,vUv,0.).g,textureLod(t,vUv-ca,0.).b); vec3 b=textureLod(bl,vUv,0.).rgb; c=mix(c,b,.072)+b*.018;
        c*=uExp*(1.-.55*smoothstep(.12,.62,r2)); c=mix(c,c*vec3(1.22,1.02,.62)+vec3(.05,.03,0.)*smoothstep(.1,.5,r2),uGold*.55);
        c=aces(c*1.18); float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,mix(1.10,.25,uLow)); c=mix(c,c*c*(3.-2.*c),.22);
        c=mix(c,vec3(.55,.02,.02),uHurt*smoothstep(.06,.5,r2)*.75); c=mix(c,vec3(0.),uFade);
        c=mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,c)); float n=fract(52.9829189*fract(dot(gl_FragCoord.xy+uT*61.,vec2(.06711056,.00583715))))-.5; o=vec4(c+n*(1.6/255.)*(1.+2.*(1.-l)),1.); }`, { t: { value: null }, bl: { value: null }, uT: { value: 0 }, uRes: { value: new THREE.Vector2() }, ...this.fx });
  }
  setQuality(q) { this.q = q; this.fr = 0; this.mHalf.defines = { AO: q.ao, VOL: q.vol }; this.mHalf.needsUpdate = true; if (this.sun) { this.sun.shadow.mapSize.set(q.shadow, q.shadow); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; } this.dyn = 1; this.resize(this.cw, this.ch); }
  resize(w, h) {
    if (!w) return; this.cw = w; this.ch = h; const dpr = Math.min(window.devicePixelRatio || 1, this.q.dpr);
    this.r.setPixelRatio(dpr); this.r.setSize(w, h, false); this.alloc();
  }
  alloc() {
    const v = this.r.getDrawingBufferSize(new THREE.Vector2()), s = this.q.scale * this.dyn, W = this.w = Math.max(64, Math.round(v.x * s)), H = this.h = Math.max(64, Math.round(v.y * s));
    for (const t of this.all || []) t.dispose(); this.all = [];
    const mk = (w, h, o = {}) => { const t = new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), { type: THREE.HalfFloatType, depthBuffer: false, ...o }); this.all.push(t); return t; };
    const dt = new THREE.DepthTexture(W, H, THREE.UnsignedIntType);
    this.rt = mk(W, H, { depthBuffer: true, depthTexture: dt, samples: this.q.msaa });
    const hw = Math.ceil(W / 2), hh = Math.ceil(H / 2); const near = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, count: 2 };
    this.half = mk(hw, hh, near); this.half2 = mk(hw, hh, near); this.comp = mk(W, H);
    this.bl = []; for (let i = 0, a = hw, b = hh; i < this.q.bloom; i++, a = Math.ceil(a / 2), b = Math.ceil(b / 2)) this.bl.push([mk(a, b), mk(a, b)]);
    if (this.q.refl) { this.reflRT = mk(Math.round(W * this.q.refl), Math.round(H * this.q.refl), { depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); U.uRefl.value = this.reflRT.texture; U.uReflOn.value = 1; } else { this.reflRT = null; U.uReflOn.value = 0; }
  }
  // Mirror the camera in the floor (y = 0) and draw what it sees.
  reflect(scene, cam) {
    const c = this.reflCam, r = this.r, n = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld); if (p.y < 0.05) return false;
    const rot = new THREE.Matrix4().extractRotation(cam.matrixWorld), look = new THREE.Vector3(0, 0, -1).applyMatrix4(rot).add(p);
    c.position.set(p.x, -p.y, p.z); c.up.set(0, 1, 0).applyMatrix4(rot).reflect(n); c.lookAt(look.x, -look.y, look.z); c.near = cam.near; c.far = cam.far; c.updateMatrixWorld(); c.projectionMatrix.copy(cam.projectionMatrix); c.layers.mask = cam.layers.mask; c.layers.disable(1); c.layers.disable(3); c.layers.enable(4);
    U.uReflM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    const pl = new THREE.Plane(n, 0.0).applyMatrix4(c.matrixWorldInverse), cp = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), e = c.projectionMatrix.elements;
    const q = new THREE.Vector4((Math.sign(cp.x) + e[8]) / e[0], (Math.sign(cp.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); cp.multiplyScalar(2 / cp.dot(q));
    e[2] = cp.x; e[6] = cp.y; e[10] = cp.z + 1 - 0.003; e[14] = cp.w; c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    const on = U.uReflOn.value; U.uReflOn.value = 0; r.setRenderTarget(this.reflRT); r.clear(true, true, false); r.render(scene, c); U.uReflOn.value = on; return true;
  }
  render(scene, cam, vm, t) {
    const r = this.r, gl = r.getContext(); r.info.reset(); U.uTime.value = t; cam.updateMatrixWorld();
    this.fr = (this.fr || 0) + 1; r.shadowMap.autoUpdate = this.fr % (this.q.shadowEvery || 1) === 0 || this.fr < 4; // the sun stands still, so weaker cards refresh shadows less often
    if (this.reflRT && this.reflect(scene, cam)) r.shadowMap.autoUpdate = false;
    r.setRenderTarget(this.rt); r.setClearColor(0x000000, 1); r.clear(true, true, false); r.render(scene, cam);
    r.shadowMap.autoUpdate = false;
    if (vm) { gl.depthRange(0, 0.02); r.render(scene, vm); gl.depthRange(0, 1); }
    const cu = this.camU, lu = this.lightU; cu.uPI.value.copy(cam.projectionMatrixInverse); cu.uP.value.copy(cam.projectionMatrix); cu.uVI.value.copy(cam.matrixWorld); cu.uCam.value.setFromMatrixPosition(cam.matrixWorld); cu.tDepth.value = this.rt.depthTexture; cu.uTx.value.set(1 / this.w, 1 / this.h);
    if (this.sun?.shadow.map) { lu.tShadow.value = this.sun.shadow.map.texture; lu.uSM.value.copy(this.sun.shadow.matrix); }
    lu.uSunV.value.copy(lu.uSun.value).transformDirection(cam.matrixWorldInverse);
    const near = this.lamps.map((l) => [l.p.distanceToSquared(cu.uCam.value), l]).sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < 14; i++) { const l = near[i]?.[1]; if (l) { lu.uLp.value[i].copy(l.p); lu.uLc.value[i].set(l.c.r, l.c.g, l.c.b).multiplyScalar(l.k * (1 - Math.min(1, Math.max(0, Math.sqrt(near[i][0]) - 30) / 14))); } else lu.uLc.value[i].set(0, 0, 0); }
    blit(r, this.mHalf, this.half);
    this.mBlur.uniforms.a.value = this.half.textures[0]; this.mBlur.uniforms.b.value = this.half.textures[1]; this.mBlur.uniforms.uTx.value.set(1 / this.half.width, 1 / this.half.height); blit(r, this.mBlur, this.half2);
    { const u = this.mBlur.uniforms; u.a.value = this.half2.textures[0]; u.b.value = this.half2.textures[1]; u.uTx.value.multiplyScalar(2); blit(r, this.mBlur, this.half); } // a second, wider pass removes the grain left on nearby flat surfaces
    const c = this.mComp.uniforms; c.tCol.value = this.rt.texture; c.a.value = this.half.textures[0]; c.b.value = this.half.textures[1]; c.uHalf.value.set(this.half.width, this.half.height); blit(r, this.mComp, this.comp);
    let src = this.comp; const d = this.mDown.uniforms;
    this.bl.forEach(([a], i) => { d.t.value = src.texture; d.uTx.value.set(1 / src.width, 1 / src.height); d.uFirst.value = i === 0 ? 1 : 0; blit(r, this.mDown, a); src = a; });
    const u = this.mUp.uniforms; for (let i = this.bl.length - 2; i >= 0; i--) { u.t.value = src.texture; u.u.value = this.bl[i][0].texture; u.uTx.value.set(1 / src.width, 1 / src.height); blit(r, this.mUp, this.bl[i][1]); src = this.bl[i][1]; }
    const f = this.mFinal.uniforms; f.t.value = this.comp.texture; f.bl.value = src.texture; f.uT.value = t % 10; blit(r, this.mFinal, null);
  }
  // Keeps the frame rate up by lowering internal resolution when the graphics card falls behind.
  adapt(dt) {
    this.avg = (this.avg || dt) * 0.96 + dt * 0.04; this.hold = (this.hold || 0) + dt; if (this.hold < 2.5) return;
    if (this.avg > 1 / 50 && this.dyn > 0.55) { this.dyn -= 0.12; this.hold = 0; this.wait = Math.min(90, (this.wait || 5) * 1.7); this.alloc(); } else if (this.avg < 1 / 57 && this.dyn < 1 && this.hold > (this.wait || 5)) { this.dyn = Math.min(1, this.dyn + 0.08); this.hold = 0; this.alloc(); }
  }
}
