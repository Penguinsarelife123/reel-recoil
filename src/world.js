// Dresses the arena for the browser: materials, neon, water, moving parts, skyline and lighting.
import * as THREE from 'three';
import { buildArena, SUN, POOL, VOL, TEAM } from './arena.js';
import { bakeTextures, TILE } from './textures.js';
import { bakeSky, SUN_E } from './sky.js';
import { lit, U } from './pipeline.js';
import { merge, chamferBox, cyl, M4, paint } from './geo.js';
import { reelStrip, drawSymbol } from './symbols.js';
import { rng, damp, clamp } from './util.js';
import LIGHT from './lightvol.js';

export const C = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
export const tex = (c, o = {}) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; Object.assign(t, o); return t; };

export function signTexture(s) {
  const k = s.main ? 110 : 170, [c, x] = C(Math.round(s.w * k), Math.round(s.h * k)), W = c.width, H = c.height; const f = (px) => { x.font = `${px}px Limelight, serif`; }; let px = H * 0.78; f(px); const m = x.measureText(s.kind).width; if (m > W * 0.9) { px *= (W * 0.9) / m; f(px); }
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; const cy = H * 0.54;
  if (s.main) { x.fillStyle = '#3a0a10'; x.fillText(s.kind, W / 2, cy); }
  x.shadowColor = s.color; x.shadowBlur = px * 0.16; x.strokeStyle = s.color; x.lineWidth = px * 0.055; x.strokeText(s.kind, W / 2, cy); x.shadowBlur = px * 0.05; x.strokeText(s.kind, W / 2, cy);
  x.shadowBlur = 0; x.strokeStyle = '#fff6df'; x.lineWidth = px * 0.02; x.strokeText(s.kind, W / 2, cy); return tex(c);
}

function cardAtlas() {
  const w = 400, h = 644, [c, x] = C(w * 6, h); const red = '#a3182b', blk = '#15181b', gold = '#b9822c';
  const suit = { s: (r) => { x.beginPath(); x.moveTo(0, -r); x.bezierCurveTo(r * 0.3, -r * 0.45, r, -r * 0.1, r, r * 0.3); x.bezierCurveTo(r, r * 0.8, r * 0.3, r * 0.8, r * 0.1, r * 0.45); x.lineTo(r * 0.34, r); x.lineTo(-r * 0.34, r); x.lineTo(-r * 0.1, r * 0.45); x.bezierCurveTo(-r * 0.3, r * 0.8, -r, r * 0.8, -r, r * 0.3); x.bezierCurveTo(-r, -r * 0.1, -r * 0.3, -r * 0.45, 0, -r); x.fill(); },
    h: (r) => { x.beginPath(); x.moveTo(0, r); x.bezierCurveTo(-r * 0.5, r * 0.4, -r, r * 0.1, -r, -r * 0.35); x.bezierCurveTo(-r, -r * 0.95, -r * 0.2, -r * 0.95, 0, -r * 0.4); x.bezierCurveTo(r * 0.2, -r * 0.95, r, -r * 0.95, r, -r * 0.35); x.bezierCurveTo(r, r * 0.1, r * 0.5, r * 0.4, 0, r); x.fill(); },
    d: (r) => { x.beginPath(); x.moveTo(0, -r); x.quadraticCurveTo(r * 0.3, -r * 0.35, r * 0.78, 0); x.quadraticCurveTo(r * 0.3, r * 0.35, 0, r); x.quadraticCurveTo(-r * 0.3, r * 0.35, -r * 0.78, 0); x.quadraticCurveTo(-r * 0.3, -r * 0.35, 0, -r); x.fill(); },
    c: (r) => { x.beginPath(); x.arc(0, -r * 0.45, r * 0.46, 0, 7); x.fill(); x.beginPath(); x.arc(-r * 0.5, r * 0.2, r * 0.46, 0, 7); x.fill(); x.beginPath(); x.arc(r * 0.5, r * 0.2, r * 0.46, 0, 7); x.fill(); x.beginPath(); x.moveTo(-r * 0.1, 0); x.lineTo(r * 0.1, 0); x.lineTo(r * 0.32, r); x.lineTo(-r * 0.32, r); x.fill(); } };
  [['A', 's'], ['K', 'h'], ['Q', 'd'], ['J', 'c'], ['7', 'h'], ['X', 's']].forEach(([n, s], i) => {
    x.save(); x.translate(i * w, 0); const col = s === 'h' || s === 'd' ? red : blk; x.fillStyle = '#efe3c6'; x.fillRect(0, 0, w, h); x.strokeStyle = gold; x.lineWidth = 5; x.strokeRect(62, 22, w - 124, h - 44); x.lineWidth = 1.6; x.strokeRect(70, 30, w - 140, h - 60);
    x.save(); x.beginPath(); x.rect(70, 30, w - 140, h - 60); x.clip(); x.translate(w / 2, h / 2); for (let a = 0; a < 48; a++) { x.rotate(Math.PI / 24); x.fillStyle = a % 2 ? 'rgba(185,130,44,.22)' : 'rgba(185,130,44,.04)'; x.beginPath(); x.moveTo(0, 0); x.lineTo(-22, 420); x.lineTo(22, 420); x.fill(); }
    x.fillStyle = '#efe3c6'; x.beginPath(); x.arc(0, 0, 118, 0, 7); x.fill(); x.strokeStyle = gold; x.lineWidth = 5; x.stroke(); x.beginPath(); x.arc(0, 0, 106, 0, 7); x.lineWidth = 1.6; x.stroke(); x.fillStyle = col; suit[s](n === 'A' ? 88 : 46); if (n !== 'A') { x.font = '150px Limelight, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; for (const f of [1, -1]) { x.save(); x.scale(f, f); x.translate(0, -196); x.fillText(n, 0, 0); x.restore(); } } x.restore();
    for (const f of [0, 1]) { x.save(); if (f) { x.translate(w, h); x.rotate(Math.PI); } x.translate(32, 54); x.fillStyle = col; x.font = '58px Limelight, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(n, 0, 0); x.translate(0, 54); suit[s](19); x.restore(); } x.restore();
  }); return tex(c);
}

export function decodeVolume(LIGHT, VOL) {
  const [nx, ny, nz] = VOL.n; let d; if (LIGHT) { const s = atob(LIGHT); d = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) d[i] = s.charCodeAt(i); } else { d = new Uint8Array(nx * ny * nz * 4); for (let i = 0; i < d.length; i += 4) { d[i] = 40; d[i + 1] = 34; d[i + 2] = 30; d[i + 3] = 180; } }
  const t = new THREE.Data3DTexture(d, nx, ny, nz); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true;
  return () => { U.uVol.value = t; U.uVolMin.value.fromArray(VOL.min); U.uVolSize.value.set(nx * VOL.step, ny * VOL.step, nz * VOL.step); };
}

// Turns a described place into meshes: merged surfaces, neon, bulbs and leaves.
export function dress(scene, arena, M, W) {
  for (const [n, list] of Object.entries(arena.parts)) {
    const rm = n === 'paint' || n === 'cloth' || n === 'frond', g = merge(list, rm ? { color: 3, aRM: 4 } : n === 'screen' || n === 'stained' ? { aSeed: 1 } : {}); const m = new THREE.Mesh(g, M[n]); m.name = n; m.castShadow = !['floor', 'floorDry', 'lobbyFloor', 'ice', 'glass', 'stained', 'screen', 'mosaic', 'carpet'].includes(n); m.receiveShadow = true; if (n === 'glass') m.renderOrder = 5; if (n === 'pebbleD' || n === 'carpet' || n === 'floor' || n === 'floorDry' || n === 'lobbyFloor' || n === 'ice') m.layers.set(1); m.matrixAutoUpdate = false; scene.add(m); list.length = 0;
  }
  // neon
  for (const s of arena.signs) { const m = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h), new THREE.MeshBasicMaterial({ map: signTexture(s), transparent: true, side: THREE.DoubleSide, depthWrite: false, color: new THREE.Color(4, 4, 4) })); m.position.fromArray(s.p); m.rotation.y = s.ry; m.renderOrder = 6; scene.add(m); if (s.main) W.mainSign = m; }
  // bulbs
  { const b = arena.bulbs, g = new THREE.InstancedBufferGeometry(); const sp = new THREE.IcosahedronGeometry(1, 1); g.setAttribute('position', sp.attributes.position); const a = new Float32Array(b.length * 4), c = new Float32Array(b.length * 4), k = new THREE.Color(); b.forEach(([x, y, z, s, col, ph], i) => { a.set([x, y, z, s], i * 4); k.set(col); c.set([k.r, k.g, k.b, ph], i * 4); }); g.setAttribute('aP', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aC', new THREE.InstancedBufferAttribute(c, 4)); g.instanceCount = b.length;
    W.bulbMat = new THREE.ShaderMaterial({ uniforms: { uTime: U.uTime, uParty: { value: 0 } }, vertexShader: 'attribute vec4 aP,aC; varying vec3 vC; uniform float uTime,uParty; void main(){ float k=aC.w<-.5?1.:mix(.22+1.0*smoothstep(-.1,.7,sin(aC.w*6.2832-uTime*5.)),.3+1.4*step(0.,sin(uTime*26.+aC.w*12.)),uParty); vC=aC.rgb*k*7.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position*aP.w+aP.xyz,1.); }', fragmentShader: 'varying vec3 vC; void main(){ gl_FragColor=vec4(vC,1.); }' }); const m = new THREE.Mesh(g, W.bulbMat); m.frustumCulled = false; scene.add(m); }
  // leaves
  { const L = arena.leaves, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, -0.42, 0.75, 0.10, 0, 0.8, -0.05, 0.42, 0.75, 0.10, 0, 1.6, 0.12], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, -0.1, 1, -0.5, 0, 0.85, 0, 0, 1, 0.5, 0, 0.85, 0, 0.3, 0.95], 3)); g.setIndex([0, 2, 1, 0, 3, 2, 1, 2, 4, 2, 3, 4]); const m = new THREE.InstancedMesh(g, lit(new THREE.MeshStandardMaterial({ roughness: 0.42, side: THREE.DoubleSide }), { key: 'I', femis: 'totalEmissiveRadiance+=diffuseColor.rgb*vec3(.14,.12,.03);' }), Math.max(1, L.length)), R = rng(5), o = new THREE.Object3D(), k = new THREE.Color();
    L.forEach(([x, y, z, nx, ny, nz, s, h], i) => { o.position.set(x, y, z); o.lookAt(x + nx, y + ny, z + nz); o.rotateZ(R() * 6.28); o.scale.setScalar(s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, k.setHSL(0.24 + h * 0.09, 0.42, 0.10 + h * 0.13)); }); m.receiveShadow = true; m.layers.set(1); m.frustumCulled = false; if (L.length) scene.add(m); W.leaves = m; }
}

const N2 = 'float hh(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); } float vnn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+1.),f.x),f.y); }';

// Materials drawn by formula for the Grand Lobby: black marble, safe-deposit boxes, the inlaid floor and stained glass.
const LOBBY = `${N2} vec4 lobC; vec4 lob(vec2 p,float px){ float R=length(p),br=0.; vec3 cr=vec3(.58,.50,.385),ox=vec3(.125,.013,.022),bk=vec3(.016,.017,.021),c; float cl=vnn(p*.8+3.),vn=vnn(p*1.15+vnn(p*2.9)*1.5),ve=smoothstep(.045,.0,abs(vn-.5));
  if(p.x<-15.4){ vec2 q=p/1.2,i=floor(q),f=min(fract(q),1.-fract(q))*1.2; float e=min(f.x,f.y); c=vec3(.095,.108,.125)*(.7+.6*hh(i))*(.8+.4*cl); br=(1.-smoothstep(.010,.010+px,e))*clamp(.03/px,0.,1.); c=mix(c,vec3(.30,.33,.36),br); return vec4(c,br*.8); }
  if(p.x>15.4){ vec2 q=p/vec2(1.7,.17); q.x+=floor(q.y)*.37; vec2 i=floor(q),f=min(fract(q),1.-fract(q))*vec2(1.7,.17); float e=min(f.x,f.y); c=mix(vec3(.105,.040,.018),vec3(.23,.095,.040),hh(i))*(.72+.5*vnn(p*vec2(3.,42.)+hh(i)*9.)); c*=1.-.6*(1.-smoothstep(.003,.003+px,e))*clamp(.01/px,0.,1.); return vec4(c,0.); }
  if(R<10.2){ float n=32.,s=atan(p.y,p.x)/6.2831853*n+(R>6.9?.5:0.),f=abs(fract(s)-.5)*2.,wa=px*n/(6.2831853*max(R,.5))*2.,k=smoothstep(.5-wa,.5+wa,f); c=mix(cr*(1.-.38*ve)*(.86+.28*cl),(R>6.9?bk:ox)*(1.+1.6*ve),k); float el=abs(f-.5)*3.14159*R/n; br=(1.-smoothstep(.016,.016+px,el))*clamp(.04/px,0.,1.); float ln=min(min(abs(R-3.75),abs(R-6.9)),abs(R-10.12)); br=max(br,1.-smoothstep(.055,.055+px,ln)); }
  else { vec2 q=mat2(.7071,-.7071,.7071,.7071)*p/1.5,i=floor(q),f=min(fract(q),1.-fract(q))*1.5; float e=min(f.x,f.y),ch=mod(i.x+i.y,2.); vec3 dk=mod(i.x,2.)<.5?ox:bk; c=mix(cr*(1.-.38*ve)*(.86+.28*cl),dk*(1.+1.6*ve),ch); c=mix(c,mix(cr,ox,.55),smoothstep(.35,1.3,px)); br=(1.-smoothstep(.020,.020+px,e))*clamp(.05/px,0.,1.); }
  return vec4(mix(c,vec3(.93,.64,.27),br),br); }`;
const lobbyMats = () => ({
  nero: lit(new THREE.MeshStandardMaterial({ color: '#131316', roughness: 0.13, metalness: 0 }), { key: 'n', fdecl: N2, fcolor: 'vec2 np=vWP.xz*.9+vWP.y*vec2(.63,.47); float nw=vnn(np*1.1)*1.6+vnn(np*3.1)*.7,ve=smoothstep(.034,.0,abs(vnn(np*1.3+nw)-.5))*.75+smoothstep(.018,.0,abs(vnn(np*2.7-nw*1.3+7.)-.5))*.35; diffuseColor.rgb=mix(diffuseColor.rgb*(.7+.6*vnn(np*6.)),vec3(.56,.45,.31),ve*.75);' }),
  lobbyFloor: lit(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.14, metalness: 0 }), { planar: true, key: 'y', fdecl: LOBBY, fcolor: 'lobC=lob(vWP.xz,length(fwidth(vWP.xz))*.75+1e-4); diffuseColor.rgb=lobC.rgb;', frough: 'roughnessFactor=mix(.11+.10*vnn(vWP.xz*7.)+(vWP.x>15.4?.12:0.),.2,lobC.a);', femis: 'metalnessFactor=lobC.a;' }),
  steel: lit(new THREE.MeshStandardMaterial({ color: '#8d949c', roughness: 0.34, metalness: 1 }), { key: 'z', fdecl: `${N2} vec3 swn; vec2 sf,sd; float sg;`, fcolor: 'swn=normalize((vec4(vNormal,0.)*viewMatrix).xyz); vec2 su=vec2(abs(swn.x)>.5?vWP.z:vWP.x,vWP.y); { vec2 g=su/vec2(.64,.37),i=floor(g); sf=fract(g); sd=min(sf,1.-sf)*vec2(.64,.37); float px=length(fwidth(su))*.7; sg=abs(swn.y)>.5?0.:(1.-smoothstep(.005,.012+px,min(sd.x,sd.y)))*clamp(.03/px,0.,1.); float h=hh(i); diffuseColor.rgb*=(.62+.5*h)*(.9+.2*vnn(su*vec2(90.,4.))); vec2 k=(sf-vec2(.5,.5))*vec2(.64,.37); float kh=1.-smoothstep(.020,.020+px,length(k-vec2(.10,0.))),pl=(1.-smoothstep(.0,px,max(abs(k.x+.10)-.075,abs(k.y)-.03))); if(abs(swn.y)<.5){ diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.92,.62,.26),max(kh,pl)*clamp(.04/px,0.,1.)); diffuseColor.rgb*=1.-.88*sg; } }', fnormal: 'if(abs(swn.y)<.5){ vec3 T=abs(swn.x)>.5?vec3(0.,0.,1.):vec3(1.,0.,0.); vec2 bv=sign(sf-.5)*smoothstep(vec2(.034),vec2(.008),sd)*.55; normal=normalize((viewMatrix*vec4(normalize(swn+T*bv.x+vec3(0.,1.,0.)*bv.y),0.)).xyz); }' }),
  stained: new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: 'attribute float aSeed; varying vec2 vUv; varying float vG; void main(){ vUv=uv; vG=aSeed; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `varying vec2 vUv; varying float vG; ${N2} void main(){ vec2 u=(vUv-vec2(.5,.02))*vec2(1.,1.38); float r=length(u),a=atan(u.x,u.y)/3.14159*18.,id=floor(a),fe=min(fract(a),1.-fract(a))*r*.1745,k=mod(id,2.); float re=min(min(abs(r-.24),abs(r-.60)),abs(r-1.0)),be=min(min(vUv.x,1.-vUv.x)-.045,min(vUv.y,1.-vUv.y)-.032); vec3 c=r<.24?vec3(1.,.17,.07):r<.60?mix(vec3(1.,.50,.10),vec3(1.,.78,.42),k):r<1.?mix(vec3(.92,.22,.07),vec3(1.,.60,.18),k):mix(vec3(.05,.40,.50),vec3(.16,.62,.55),k); if(be<0.) c=mix(vec3(.05,.42,.42),vec3(1.,.72,.3),step(.5,fract((vUv.x+vUv.y)*9.))); float ld=smoothstep(.004,.010,min(min(r<.24?1.:fe,re),abs(be))); c*=.62+.7*vnn(vUv*vec2(9.,13.))*(.7+.6*vnn(vUv*70.)); gl_FragColor=vec4(c*ld*vG*2.5+vec3(.004),1.); }` }),
});

export async function buildWorld(pipe, q, step = async () => {}) {
  const r = pipe.r, scene = new THREE.Scene(), W = { scene, spin: [0, 0, 0], reelV: [0, 0, 0], leverA: 0 }; const T = W.tex = bakeTextures(r, q.tex); await step(0.2, 'Polishing the marble');
  const arena = W.arena = buildArena(); await step(0.45, 'Stacking the chips'); const useVol = decodeVolume(LIGHT, VOL); useVol();
  const sky = bakeSky(r, SUN, 1024); scene.add(sky.dome); const pm = new THREE.PMREMGenerator(r); scene.environment = pm.fromEquirectangular(sky.texture).texture; pipe.lightU.tSky.value = sky.texture;

  const sun = W.sun = pipe.sun = new THREE.DirectionalLight(sky.sunColor, SUN_E * sky.sunLevel); sun.position.copy(SUN).multiplyScalar(90); sun.castShadow = true; sun.shadow.mapSize.set(q.shadow, q.shadow); Object.assign(sun.shadow.camera, { left: -43, right: 43, top: 26, bottom: -26, near: 30, far: 150 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.035; sun.shadow.radius = 2.2; sun.layers.enableAll(); scene.add(sun, sun.target);
  pipe.lightU.uSun.value.copy(SUN); pipe.lightU.uSunC.value.copy(sky.sunColor).multiplyScalar(SUN_E * sky.sunLevel); pipe.lightU.uSkyC.value.set(0.052, 0.048, 0.062);
  pipe.lamps = arena.lamps.filter((l) => l.glow > 0).map((l) => ({ p: new THREE.Vector3(...l.p), c: new THREE.Color(l.color), k: l.k * l.glow }));

  // materials
  const std = (n, o = {}, l = {}) => { const t = T[n]; return lit(new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normal, roughnessMap: t.orm, metalnessMap: t.orm, aoMap: t.orm, metalness: 1, roughness: 1, ...o }), l); };
  const disp = (n, l) => std(n, { displacementMap: T[n].height, displacementScale: T[n].amp }, l);
  const M = W.mat = {
    floor: std('floor', {}, { planar: true, key: 'F', fdecl: N2, fcolor: 'float wt=smoothstep(.52,.74,vnn(vWP.xz*.21)*.62+vnn(vWP.xz*.83+7.)*.38)*smoothstep(-13.9,-13.2,vWP.z); diffuseColor.rgb*=1.-.32*wt;', frough: 'roughnessFactor=mix(roughnessFactor+.05,.025,wt);' }),
    floorDry: std('floor', {}, { planar: true, key: 'D' }), ice: lit(new THREE.MeshStandardMaterial({ color: '#a9d4e6', roughness: 0.1, metalness: 0 }), { planar: true, key: 'N', fdecl: N2, fcolor: 'float ic=vnn(vWP.xz*1.7)*.5+vnn(vWP.xz*5.3)*.3+vnn(vWP.xz*17.)*.2; float cr=smoothstep(.035,.0,abs(vnn(vWP.xz*1.25+3.)-.5))*.5+smoothstep(.03,.0,abs(vnn(vWP.xz*2.9+9.)-.5))*.3; diffuseColor.rgb*=.62+.5*ic; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.93,.98,1.),cr);', frough: 'roughnessFactor=mix(.06,.42,cr+smoothstep(.55,.8,ic)*.5);', femis: 'totalEmissiveRadiance+=diffuseColor.rgb*vec3(.05,.10,.14);' }),
    terrazzo: std('terrazzo'), limestone: std('limestone'), brass: std('brass'), gold: std('brass', { normalScale: new THREE.Vector2(0.3, 0.3) }, { key: 'G', fcolor: 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.95,.67,.30),.86);', frough: 'roughnessFactor=mix(roughnessFactor,.2,.75);' }), gunmetal: std('gunmetal'), walnut: std('walnut'), felt: std('felt'), carpet: std('carpet'), plaster: std('plaster'), emerald: std('plaster', { color: '#1f6a53' }), crimson: std('plaster', { color: '#8c1d2b' }), navy: std('plaster', { color: '#22375f' }), relief: std('relief'),
    ...lobbyMats(), leather: std('leather', { displacementScale: 0 }),
    reliefD: disp('relief'), leatherD: disp('leather'), pebbleD: disp('pebble'),
    paint: lit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 }), { rm: true }),
    cloth: lit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side: THREE.DoubleSide, normalMap: T.weave.normal, normalScale: new THREE.Vector2(0.6, 0.6) }), { rm: true, key: 'C', femis: 'totalEmissiveRadiance+=diffuseColor.rgb*vec3(.10,.055,.025);' }),
    frond: lit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side: THREE.DoubleSide }), { rm: true, key: 'L', femis: 'totalEmissiveRadiance+=diffuseColor.rgb*vec3(.22,.16,.05);' }),
    glass: lit(new THREE.MeshStandardMaterial({ color: '#9fb8b0', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.16, depthWrite: false }), { key: 'G' }),
    cards: lit(new THREE.MeshStandardMaterial({ map: cardAtlas(), roughness: 0.3 }), { key: 'K' }),
    mosaic: lit(new THREE.MeshStandardMaterial({ color: '#0d5a60', roughness: 0.3 }), { key: 'O', fcolor: 'vec2 mp=vWP.xz*8.; vec2 mi=floor(mp),mf=abs(fract(mp)-.5); float mh=fract(sin(dot(mi,vec2(12.9898,78.233)))*43758.5453),mg=smoothstep(.48,.44,max(mf.x,mf.y)); diffuseColor.rgb=mix(vec3(.10,.16,.16),mix(vec3(.006,.10,.12),vec3(.02,.30,.32),mh),mg);', femis: 'vec2 cp=vWP.xz*1.9; float ca=0.; for(int i=0;i<3;i++){ float fi=float(i); cp+=vec2(sin(cp.y*1.7+uTime*.7+fi),cos(cp.x*1.6-uTime*.6+fi*2.))*.45; ca+=1./(abs(sin(cp.x+cp.y*.6+fi))*9.+.35); } totalEmissiveRadiance+=diffuseColor.rgb*(1.1+ca*.9)+vec3(.0,.05,.05)*ca*.4;' }),
  };
  const strip = W.strip = tex(reelStrip(128), { wrapT: THREE.RepeatWrapping, wrapS: THREE.ClampToEdgeWrapping });
  M.screen = new THREE.ShaderMaterial({ uniforms: { t: { value: strip }, uTime: U.uTime }, vertexShader: 'attribute float aSeed; varying vec2 vUv; varying float vS; void main(){ vUv=uv; vS=aSeed; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform sampler2D t; uniform float uTime; varying vec2 vUv; varying float vS; float h(float x){ return fract(sin(x*127.1)*43758.5); }
      void main(){ vec3 tint=mix(vec3(.95,.55,.16),mix(vec3(.12,.75,.55),vec3(.85,.16,.24),step(.66,vS)),step(.33,vS)); vec2 u=vUv; vec3 c=tint*(.05+.10*u.y); float per=3.4+vS*3.,k=uTime/per+vS*9.,n=floor(k),f=fract(k)*per;
        vec2 w=vec2((u.x-.07)/.86,(u.y-.27)/.50); if(w.x>0.&&w.x<1.&&w.y>0.&&w.y<1.){ float i=floor(w.x*3.),x=fract(w.x*3.); float stop=.7+i*.45; float a=floor(h(n+i*7.3+vS)*7.),b=floor(h(n-1.+i*7.3+vS)*7.); float s=f<stop?b+f*13.+0.:a; float v=(s+.5+(w.y-.5)*1.55)/7.; float ed=smoothstep(0.,.06,min(x,1.-x)); vec3 q=texture2D(t,vec2(clamp((x-.5)*1.02+.5,0.,1.),v)).rgb; float cy=1.-pow(abs(w.y-.5)*2.,2.6); c=q*q*(.35+.75*cy)*ed; if(f>stop+.9&&h(n+vS)>.72) c*=1.+.7*sin(uTime*22.); }
        else { float b=step(.80,u.y); float bar=step(.86,u.y)*step(u.y,.93)*step(.1,u.x)*step(u.x,.9); c+=tint*b*.35+tint*bar*(.6+.4*sin(u.x*44.-uTime*7.)); float d=step(.08,u.y)*step(u.y,.18)*step(.1,fract(u.x*14.))*step(.12,u.x)*step(u.x,.12+.25+.5*h(n)); c+=vec3(1.,.72,.3)*d*.7; }
        float e=smoothstep(0.,.03,min(min(u.x,1.-u.x),min(u.y,1.-u.y))); gl_FragColor=vec4(c*1.5*e,1.); }` });
  await step(0.6, 'Wiring the slot machines');
  dress(scene, arena, M, W);
  // water
  const water = new THREE.Mesh(new THREE.PlaneGeometry(POOL.x1 - POOL.x0, POOL.z1 - POOL.z0).rotateX(-Math.PI / 2), lit(new THREE.MeshStandardMaterial({ color: '#04383c', roughness: 0.02, metalness: 0, transparent: true, opacity: 0.5 }), { planar: true, key: 'W', fdecl: N2, fnormal: 'vec2 wp=vWP.xz; vec2 g=vec2(0.); for(int i=0;i<4;i++){ float a=float(i)*2.1+.4,fq=2.2+float(i)*2.7; vec2 d=vec2(cos(a),sin(a)); g+=d*cos(dot(wp,d)*fq+uTime*(1.1+float(i)*.5)+vnn(wp*1.3+a)*3.)*(.05/(1.+float(i)*.35)); } normal=normalize((viewMatrix*vec4(normalize(vec3(-g.x,1.,-g.y)),0.)).xyz);', fopaque: 'float fr=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),3.); gl_FragColor.a=mix(.34,.96,fr);' }));
  water.position.set(0, POOL.y, (POOL.z0 + POOL.z1) / 2); water.receiveShadow = true; water.renderOrder = 4; water.layers.set(1); scene.add(water);
  // the giant reels and their lever
  { const cz = arena.colossus.z, cy = arena.colossus.y; W.reels = [-1.2, 0, 1.2].map((z) => { // the shader wraps the strip the right way up on both faces
      const rot = { value: 0 }, mt = lit(new THREE.MeshStandardMaterial({ roughness: 0.25 }), { key: 'S', uniforms: { uStrip: { value: strip }, uRot: rot, uZ: { value: cz + z } }, fdecl: 'uniform sampler2D uStrip; uniform float uRot,uZ; vec3 reelC;', fcolor: `{ float sd=vWP.x>0.?1.:-1.; float a=atan(vWP.y-${cy.toFixed(3)},abs(vWP.x))/6.2831853; reelC=textureGrad(uStrip,vec2(clamp(.5-sd*(vWP.z-uZ)/1.08,0.,1.),a+uRot),dFdx(vWP.yz)*.12,dFdy(vWP.yz)*.12).rgb; diffuseColor.rgb=reelC; }`, femis: 'totalEmissiveRadiance+=reelC*vec3(1.5,1.2,.82);' });
      const m = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 1.08, 70, 1, true).rotateX(Math.PI / 2), mt); m.position.set(arena.colossus.x, cy, cz + z); m.receiveShadow = true; m.rot = rot; scene.add(m); return m; });
    const lv = W.lever = new THREE.Group(); lv.position.set(0, 0.52 + 2.4, arena.colossus.z + 2.62); const arm = new THREE.Mesh(cyl(0.075, 2.3, 16, 0.02), M.brass); const ball = new THREE.Mesh(paint(new THREE.SphereGeometry(0.34, 28, 20), '#a80f24', [0.08, 0, 0.05, 0]), M.paint); ball.position.y = 2.45; const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.3, 24).rotateX(Math.PI / 2), M.brass); arm.castShadow = ball.castShadow = true; lv.add(arm, ball, hub); scene.add(lv); }
  buildCity(scene, W); await step(0.85, 'Lighting up the city');
  // lamps near the camera become real lights so metal and leather catch highlights
  W.near = Array.from({ length: q.lights ?? 3 }, () => { const l = new THREE.PointLight(0xffffff, 0, 9, 1.8); l.layers.enableAll(); scene.add(l); return l; }); W.lampV = arena.lamps.map((l) => ({ p: new THREE.Vector3(...l.p), c: new THREE.Color(l.color), k: l.k }));
  W.flash = new THREE.PointLight('#ffc27a', 0, 11, 1.6); W.flash.layers.enableAll(); scene.add(W.flash);
  // image based lighting: photograph the finished arena from the plaza and light everything with it
  W.capture = () => { const rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), cc = new THREE.CubeCamera(0.1, 2500, rt); cc.position.set(4.6, 2.6, 6.8); const on = U.uReflOn.value; U.uReflOn.value = 0; cc.update(r, scene); U.uReflOn.value = on; const e = pm.fromCubemap(rt.texture).texture; scene.environment = e; rt.dispose(); return e; };

  const lampsHere = pipe.lamps; W.activate = () => { useVol(); pipe.sun = sun; pipe.fr = 0; pipe.lamps = lampsHere; pipe.lightU.uSun.value.copy(SUN); pipe.lightU.uSunC.value.copy(sky.sunColor).multiplyScalar(SUN_E * sky.sunLevel); pipe.lightU.uSkyC.value.set(0.052, 0.048, 0.062); pipe.lightU.uDens.value = 0.008; pipe.fx.uExp.value = 0.74; };
  W.pull = () => { W.leverT = 1.1; W.reelV = [15, 17, 19]; W.reelStop = [0.9, 1.5, 2.1]; };
  W.update = (dt, t, cam) => {
    if (W.leverT > 0) W.leverT -= dt; W.lever.rotation.x = damp(W.lever.rotation.x, W.leverT > 0.5 ? 1.15 : 0, W.leverT > 0.5 ? 9 : 5, dt);
    W.reels.forEach((m, i) => { if (W.reelStop) W.reelStop[i] -= dt; const go = W.reelStop && W.reelStop[i] > 0; if (go) m.rot.value += W.reelV[i] * dt * 0.16; else m.rot.value = damp(m.rot.value, (Math.round(m.rot.value * 7 - 0.5) + 0.5) / 7, 9, dt); });
    if (W.mainSign) { const f = Math.sin(t * 0.7) > 0.985 ? 0.4 : 1; W.mainSign.material.color.setScalar(4.4 * f); }
    const p = cam.position; for (const l of W.lampV) l.d = l.p.distanceToSquared(p); const s = [...W.lampV].sort((a, b) => a.d / a.k - b.d / b.k); W.near.forEach((l, i) => { const a = s[i], z = s[W.near.length] || a, fade = clamp(1 - (a.d / a.k) / (z.d / z.k + 1e-6)); l.position.copy(a.p); l.color.copy(a.c); l.intensity = 5.5 * a.k * Math.min(1, fade * 3); });
    W.flash.intensity = damp(W.flash.intensity, 0, 26, dt);
  };
  return W;
}

function buildCity(scene, W) {
  const R = rng(2024), n = 620, g = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), base = -190;
  const m = new THREE.InstancedMesh(g, lit(new THREE.MeshStandardMaterial({ color: '#3b3431', roughness: 0.62, metalness: 0.1 }), { key: 'T', vdecl: 'varying vec3 vL,vNb; varying float vId;', vmain: 'vL=position*vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz)); vNb=normal; vId=fract(instanceMatrix[3].x*.137+instanceMatrix[3].z*.071);', fdecl: `varying vec3 vL,vNb; varying float vId; ${N2} vec4 win(){ if(vNb.y>.5) return vec4(0.); vec2 u=vec2(abs(vNb.x)>.5?vL.z:vL.x,vL.y)/vec2(2.3+vId*1.4,3.3); vec2 i=floor(u),f=fract(u); float g=step(.16,f.x)*step(f.x,.86)*step(.2,f.y)*step(f.y,.8); float h=hh(i+vId*91.); float fl=hh(vec2(i.y,vId*37.)); float on=step(.74-.34*step(.84,fl),h); vec3 c=mix(vec3(1.,.62,.28),mix(vec3(.75,.85,1.),vec3(1.,.42,.32),step(.93,h)),step(.82,hh(i+3.3))); return vec4(c*on*(.18+.7*hh(i+9.1)),g); }`, fcolor: 'vec4 wn=win(); diffuseColor.rgb=mix(diffuseColor.rgb*(.55+.7*vId),vec3(.03,.035,.045),wn.a); ', frough: 'roughnessFactor=mix(roughnessFactor,.12,wn.a);', femis: 'totalEmissiveRadiance+=wn.rgb*wn.a*1.7;' }), n);
  const o = new THREE.Object3D(); let c = 0; const crowns = [];
  while (c < n) {
    const a = R() * Math.PI * 2, d = 105 + Math.pow(R(), 1.7) * 1700, x = Math.cos(a) * d, z = Math.sin(a) * d * 0.95; if (Math.abs(x) < 62 && Math.abs(z) < 56) continue; const south = z > 0 && Math.abs(x) < z * 0.9; const w = 20 + R() * 34, dp = 20 + R() * 34; let h = 60 + R() * 95 + (R() < 0.22 ? R() * 130 : 0); if (south) h = Math.min(h, 60 + R() * 105 + d * 0.012); if (d < 190) h = Math.min(h, south ? 135 : 205);
    o.position.set(x, base, z); o.rotation.set(0, Math.round(R() * 4) * Math.PI / 2 + 0.12, 0); o.scale.set(w, h, dp); o.updateMatrix(); m.setMatrixAt(c++, o.matrix); if (c < n && R() < 0.4 && h > 100) { o.scale.set(w * 0.62, h * (1.12 + R() * 0.14), dp * 0.62); o.updateMatrix(); m.setMatrixAt(c++, o.matrix); } if (h > 175) crowns.push([x, base + h * 1.02, z, R()]);
  }
  m.castShadow = false; m.receiveShadow = false; m.frustumCulled = false; scene.add(m);
  const gr = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: { uTime: U.uTime }, vertexShader: 'varying vec3 p; void main(){ p=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }', fragmentShader: `varying vec3 p; uniform float uTime; ${N2} float rd(float a,float b,float s){ float l=abs(fract(a/90.+.5)-.5)*90.; float r=smoothstep(9.,7.,l); float ln=smoothstep(1.6,.6,abs(l-3.2)); float q=b*.06+s*uTime*.55*(fract(a/90.+.5)>.5?1.:-1.); float car=smoothstep(.36,.5,vnn(vec2(q*2.4,floor(a/90.+.5)*7.+s)))*ln; return r*.10+car*1.5; } void main(){ float k=rd(p.x,p.z,1.)+rd(p.z,p.x,2.); vec3 c=vec3(1.,.55,.22)*k*.75+vec3(.020,.017,.018); gl_FragColor=vec4(c,1.); }` })); gr.position.y = base; scene.add(gr);
  const cg = new THREE.IcosahedronGeometry(1.5, 1), cm = new THREE.InstancedMesh(cg, new THREE.ShaderMaterial({ uniforms: { uTime: U.uTime }, vertexShader: 'varying float k; uniform float uTime; void main(){ vec4 q=instanceMatrix*vec4(position,1.); k=smoothstep(.3,.9,sin(uTime*2.2+instanceMatrix[3].x)); gl_Position=projectionMatrix*viewMatrix*q; }', fragmentShader: 'varying float k; void main(){ gl_FragColor=vec4(vec3(7.,.5,.3)*(k+.05),1.); }' }), crowns.length); crowns.forEach(([x, y, z], i) => cm.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, y + 6, z))); cm.frustumCulled = false; scene.add(cm);
  // sweeping searchlights far below the horizon line
  W.beams = []; const bm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying float h; varying vec3 n,v; void main(){ h=uv.y; vec4 q=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); v=normalize(-q.xyz); gl_Position=projectionMatrix*q; }', fragmentShader: 'varying float h; varying vec3 n,v; void main(){ float e=pow(abs(dot(normalize(n),normalize(v))),2.4); gl_FragColor=vec4(vec3(1.,.86,.62)*e*pow(max(0.,1.-h),1.4)*.16,1.); }' }); for (const [x, z, s] of [[-240, -330, 0.5], [260, -300, -0.42], [420, 60, 0.36], [-430, 40, -0.4]]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(34, 2.5, 620, 28, 1, true).translate(0, 310, 0), bm); b.position.set(x, -60, z); b.renderOrder = 2; b.layers.set(1); scene.add(b); W.beams.push([b, s]); }
  const up = W.update; void up; W.animateCity = (t) => { for (const [b, s] of W.beams) b.rotation.set(0.32 * Math.sin(t * 0.21 * s * 3 + s * 9), 0, 0.42 * Math.cos(t * 0.17 * s * 3 + s * 4)); };
}
export { TEAM, SUN, drawSymbol, TILE, M4, chamferBox };
