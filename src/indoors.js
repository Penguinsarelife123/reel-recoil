// Shared by rooms inside the building: surfaces, baked light, sun or moon through the windows, lamps.
import * as THREE from 'three';
import { dress, decodeVolume } from './world.js';
import { U } from './pipeline.js';
import { V, clamp, damp } from './util.js';

// o: dir, color, power of the outside light, beam (its colour in the air), haze [r, g, b, density], exposure, box (shadow size), eye (where reflections are photographed)
export function indoors(pipe, W, q, a, light, vol, o) {
  const r = pipe.r, scene = new THREE.Scene(), K = { scene, mat: W.mat, arena: a, tex: W.tex, strip: W.strip }; dress(scene, a, { ...W.mat, brass: W.mat.gold }, K); const useVol = decodeVolume(light, vol);
  const sun = K.sun = new THREE.DirectionalLight(o.color, o.power); sun.position.copy(o.dir).multiplyScalar(60); sun.castShadow = true; sun.shadow.mapSize.setScalar(Math.min(o.map || 2048, q.shadow)); Object.assign(sun.shadow.camera, { left: -o.box[0], right: o.box[0], top: o.box[1], bottom: -o.box[1], near: 5, far: 125 }); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04; sun.shadow.radius = 2.4; sun.layers.enableAll(); scene.add(sun, sun.target);
  const lamps = a.lamps.filter((l) => l.glow > 0).map((l) => ({ p: V(...l.p), c: new THREE.Color(l.color), k: l.k * l.glow })), [hr, hg, hb, dens] = o.haze;
  K.activate = () => { useVol(); pipe.sun = sun; pipe.fr = 0; pipe.lamps = lamps; const L = pipe.lightU; L.uSun.value.copy(o.dir); L.uSunC.value.set(...o.beam); L.uSkyC.value.set(hr, hg, hb); L.uDens.value = dens; pipe.fx.uExp.value = o.exposure; };
  K.near = Array.from({ length: q.lights ?? 3 }, () => { const l = new THREE.PointLight(0xffffff, 0, 9, 1.8); l.layers.enableAll(); scene.add(l); return l; }); K.flash = new THREE.PointLight('#ffc27a', 0, 11, 1.6); K.flash.layers.enableAll(); scene.add(K.flash); K.lampV = a.lamps.map((l) => ({ p: V(...l.p), c: new THREE.Color(l.color), k: clamp(l.k / 8, 0.4, 3.4) }));
  K.capture = () => { const pm = new THREE.PMREMGenerator(r), rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), cc = new THREE.CubeCamera(0.1, 300, rt); cc.position.set(...o.eye); const on = U.uReflOn.value; U.uReflOn.value = 0; for (let i = 0; i < 2; i++) { cc.update(r, scene); scene.environment = pm.fromCubemap(rt.texture).texture; } U.uReflOn.value = on; rt.dispose(); };
  // lamps near the camera become real lights so metal and leather catch highlights
  K.lights = (dt, cam) => { const p = cam.position; for (const l of K.lampV) l.d = l.p.distanceToSquared(p); const s = [...K.lampV].sort((x, y) => x.d / x.k - y.d / y.k); K.near.forEach((l, i) => { const e = s[i], z = s[K.near.length] || e, f = clamp(1 - (e.d / e.k) / (z.d / z.k + 1e-6)); l.position.copy(e.p); l.color.copy(e.c); l.intensity = 5 * e.k * Math.min(1, f * 3); }); K.flash.intensity = damp(K.flash.intensity, 0, 26, dt); };
  return K;
}
