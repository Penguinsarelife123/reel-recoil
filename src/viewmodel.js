// What you see in first person: your own customised arms holding the gun.
import * as THREE from 'three';
import { BONES } from './body.js';
import { poseArm } from './rig.js';
import { buildGun, showSlot } from './guns.js';
import { WINS } from './slots.js';
import { clamp, damp, lerp, V } from './util.js';

const { sin, cos, PI, abs } = Math, v = () => new THREE.Vector3(), E = new THREE.Euler(0, 0, 0, 'YXZ'), Q = new THREE.Quaternion();
export class ViewModel {
  constructor(W, aspect) { this.W = W; this.cam = new THREE.PerspectiveCamera(56, aspect, 0.01, 60); this.cam.layers.set(2); this.root = new THREE.Group(); this.root.matrixAutoUpdate = false; W.scene.add(this.root); this.guns = {}; this.s = { ads: 0, run: 0, bob: 0, spin: 0, kz: 0, kr: 0, kv: 0, sx: 0, sy: 0, land: 0, ln: 0, draw: 1, rx: 0, th: 0 }; this.ph = 0; this.P = Array.from({ length: 17 }, () => new THREE.Matrix4()); this.M = new THREE.Matrix4(); }
  toScene(s) { s.add(this.root); }
  setCharacter(ch) { // keep only the triangles that belong to the arms
    if (this.arms) { this.root.remove(this.arms); this.arms.geometry.dispose(); } const g = ch.mesh.geometry, si = g.attributes.skinIndex.array, sw = g.attributes.skinWeight.array, n = si.length / 4, on = new Uint8Array(n); for (let i = 0; i < n; i++) { let a = 0; for (let k = 0; k < 4; k++) if (si[i * 4 + k] >= 5 && si[i * 4 + k] <= 10) a += sw[i * 4 + k]; on[i] = a > 0.55 ? 1 : 0; }
    const I = g.index.array, o = []; for (let i = 0; i < I.length; i += 3) if (on[I[i]] && on[I[i + 1]] && on[I[i + 2]]) o.push(I[i], I[i + 1], I[i + 2]); const f = new THREE.BufferGeometry(); for (const k in g.attributes) f.setAttribute(k, g.attributes[k]); f.setIndex(o); const w2 = new Float32Array(sw); for (let i = 0; i < n; i++) { let a = 0; for (let k = 0; k < 4; k++) { const b = si[i * 4 + k]; if (b < 5 || b > 10) w2[i * 4 + k] = 0; else a += w2[i * 4 + k]; } if (a > 0) for (let k = 0; k < 4; k++) w2[i * 4 + k] /= a; } f.setAttribute('skinWeight', new THREE.BufferAttribute(w2, 4));
    this.bones = BONES.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; }); const m = new THREE.SkinnedMesh(f, ch.mat); m.bind(new THREE.Skeleton(this.bones, ch.bind.map((x) => x.clone().invert())), new THREE.Matrix4()); m.frustumCulled = false; m.receiveShadow = true; m.layers.set(2); this.arms = m; this.len = ch.len; this.sc = ch.J.s; this.root.add(m);
  }
  setGun(id) { if (this.gun?.id === id) return; if (this.gun) this.root.remove(this.gun.root); const g = this.guns[id] ||= buildGun(id, this.W, 2); g.root.matrixAutoUpdate = false; g.root.traverse((o) => { o.castShadow = false; }); this.gun = g; this.root.add(g.root); this.s.draw = 1; }
  kick(k) { this.s.kz += 0.016 * k; this.s.kv += 0.55 * k; if (this.gun.cyl) this.gun.cylT = (this.gun.cylT ?? this.gun.cyl.rotation.z) + PI / 3; }
  // st: ads, run, speed, ground, lean, slide, dx, dy (mouse), slot
  update(dt, main, st) {
    const s = this.s, g = this.gun; this.cam.position.copy(main.position); this.cam.quaternion.copy(main.quaternion); this.cam.updateMatrixWorld(); s.ads = damp(s.ads, st.ads ? 1 : 0, 15, dt); s.run = damp(s.run, st.run && !st.ads ? 1 : 0, 9, dt); s.spin = damp(s.spin, st.slot.state === 'spin' ? 1 : 0, st.slot.state === 'spin' ? 13 : 8, dt); s.bob = damp(s.bob, st.ground ? clamp(st.speed / 7) : 0, 9, dt); s.ln = damp(s.ln, st.lean || 0, 10, dt); s.land = damp(s.land, 0, 9, dt); s.draw = damp(s.draw, 0, 7, dt); s.th = damp(s.th, 0, 6, dt); s.sl = damp(s.sl || 0, st.slide ? 1 : 0, 10, dt);
    s.sx = damp(s.sx, clamp(st.dx * 0.0011, -0.05, 0.05), 10, dt); s.sy = damp(s.sy, clamp(st.dy * 0.0011, -0.05, 0.05), 10, dt); s.kz = damp(s.kz, 0, 16, dt); s.kv += (-s.kr * 420 - s.kv * 26) * dt; s.kr += s.kv * dt; this.ph += dt * (4.4 + st.speed * 0.95); const a = s.ads, na = 1 - a, B = s.bob * lerp(1, 0.1, a), k = 1 - a * 0.72, idle = sin(performance.now() * 0.0011) * 0.0016 * (na + 0.15), sh = g.def.kind === 'Pistol' || g.def.kind === 'Hand cannon' || g.def.kind === 'Machine pistol';
    const p = V(lerp(0.128, 0, a) - s.sx * 0.5 * k + sin(this.ph) * 0.011 * B - s.spin * 0.034 * na + s.run * 0.012 + s.ln * 0.02 * na, lerp(sh ? -0.172 : -0.182, -g.sightY, a) + s.sy * 0.4 * k - abs(cos(this.ph)) * 0.012 * B + idle - s.land * 0.05 + s.spin * lerp(0.026, 0.0, a) - s.run * 0.02 - s.draw * 0.2 - s.sl * 0.02, lerp(sh ? -0.36 : -0.31, g.def.scope ? -0.1 : sh ? -0.37 : -0.3, a) + s.kz + s.run * 0.03);
    E.set(lerp(0.0, 0, a) + s.kr * lerp(0.075, 0.03, a) + s.sy * 0.9 * k + s.spin * lerp(0.2, 0.05, a) - s.run * 0.24 - s.draw * 0.8 + s.th * 0.3, lerp(0.045, 0, a) + s.sx * 1.1 * k + s.run * 0.52 + s.spin * 0.12 * na, s.sx * 0.9 * k - s.ln * 0.05 + s.run * -0.1 + s.spin * 0.1 * na + s.sl * 0.35 * na + sin(this.ph) * 0.012 * B, 'YXZ');
    g.root.matrix.compose(p, Q.setFromEuler(E), V(1, 1, 1)); showSlot(g, st.slot, dt, WINS); if (g.dot) g.dot.material.opacity = 0.35 + 0.65 * a; const vis = !(g.def.scope && a > 0.9); g.root.visible = vis; if (this.arms) this.arms.visible = vis;
    if (this.arms) {
      const G = g.root.matrix, sc = this.sc, R = [this.P[8], this.P[9], this.P[10]], Lh = [this.P[5], this.P[6], this.P[7]], lv = s.lv = damp(s.lv || 0, st.slot.state === 'spin' && st.slot.t < Math.min(0.5, st.slot.time * 0.55) ? 1 : 0, 19, dt), h = (t) => { const al = V(...t.dir).transformDirection(G), up = V(...t.up).transformDirection(G); return [V(...t.p).applyMatrix4(G).addScaledVector(al, -0.075 * sc), al, up]; };
      const [w1, a1, u1] = h(g.right); poseArm(R, V(0.2, -0.27, 0.1), w1, a1, u1, V(0.65, -0.9, 0.15), this.len.ua, this.len.fa); const pull = g.leverG.rotation.x - 0.12, L0 = g.left, L1 = g.lever, mix = (x, y) => x.map((n, i) => lerp(n, y[i], lv)); const lp = [L1.p[0], L1.p[1] - pull * 0.045, L1.p[2] + pull * 0.05]; const [w2, a2, u2] = h({ p: mix(L0.p, lp), dir: mix(L0.dir, L1.dir), up: mix(L0.up, L1.up) }); w2.y -= s.th * 0.16; w2.x -= s.th * 0.1; poseArm(Lh, V(-0.2, -0.28, 0.09), w2, a2, u2, V(-0.6, -0.95, 0.1), this.len.ua, this.len.fa);
    }
    this.root.matrix.copy(main.matrixWorld); this.root.updateMatrixWorld(true); if (this.arms) for (let i = 5; i < 11; i++) this.bones[i].matrixWorld.multiplyMatrices(this.root.matrixWorld, this.P[i]);
  }
  // Where the muzzle appears on screen, expressed as a world position for tracers and flashes.
  muzzle(main, dist = 0.9, o = v()) { o.set(...this.gun.muzzle).applyMatrix4(this.gun.root.matrixWorld).project(this.cam); if (this.s.ads > 0.5) o.y -= 0.03; o.z = 0.5; o.unproject(main).sub(main.position).normalize().multiplyScalar(dist).add(main.position); return o; }
}
