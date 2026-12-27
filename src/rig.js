// Puts a built person on bones and animates them with inverse kinematics: feet, hands, leaning,
// sliding and aiming are all solved every frame, so there are no canned animation clips.
import * as THREE from 'three';
import { buildBody, bodyMaterial, paintFace, paintEyes, BONES, DX, DY, UA, FA } from './body.js';
import { lit } from './pipeline.js';
import { clamp, damp, lerp, smooth, V } from './util.js';

const v = () => new THREE.Vector3(), m4 = () => new THREE.Matrix4(), { sin, cos, PI, abs, max, min } = Math;
const X = v(), Y = v(), Z = v(), A = v(), Bv = v(), Cv = v(), D = v(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ');
export const basis = (o, p, y, zHint) => { Y.copy(y).normalize(); X.copy(Y).cross(zHint).normalize(); Z.copy(X).cross(Y); return o.makeBasis(X, Y, Z).setPosition(p); };
const rot = (o, p, y, x, z) => o.makeRotationFromEuler(E.set(x, y, z, 'YXZ')).setPosition(p);
// Middle joint of a two bone limb reaching from s to t, bending towards pole.
function knee(s, t, a, b, pole, out) { D.copy(t).sub(s); let l = D.length(); const mx = (a + b) * 0.998; if (l > mx) { t.copy(s).addScaledVector(D, mx / l); l = mx; } D.normalize(); const c = clamp((a * a + l * l - b * b) / (2 * a * l), -1, 1), h = a * Math.sqrt(1 - c * c); Cv.copy(pole).addScaledVector(D, -pole.dot(D)).normalize(); return out.copy(s).addScaledVector(D, a * c).addScaledVector(Cv, h); }
// Poses upper arm, forearm and hand (three matrices) so the palm lands where the grip is.
export function poseArm(out, S0, W, along, thumb, pole, la, lb) { const e = v(); knee(S0, W, la, lb, pole, e); basis(out[0], S0, D.copy(e).sub(S0), A.set(0, 0, 1)); basis(out[1], e, Bv.copy(W).sub(e), thumb); basis(out[2], W, along, thumb); }
const canvasTex = (c, srgb) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };

export class Character {
  constructor(look, o = {}) {
    this.root = new THREE.Group(); this.bones = BONES.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; }); this.P = BONES.map(m4); this.o = o; this.t = Math.random() * 9; this.ph = 0; this.blink = 2; this.s = { sp: 0, mx: 0, mz: 0, cr: 0, sl: 0, air: 0, ln: 0, pt: 0, ads: 0, py: 0, kick: 0, spin: 0, land: 0 };
    this.eyeMat = lit(new THREE.MeshStandardMaterial({ roughness: 0.06, metalness: 0 }), { key: 'E', fdecl: 'uniform float uGlow;', uniforms: this.eu = { uGlow: { value: 0 } }, femis: 'totalEmissiveRadiance+=diffuseColor.rgb*(uGlow*smoothstep(.55,.2,dot(diffuseColor.rgb,vec3(.33)))*9.+.05);' }); this.lidMat = lit(new THREE.MeshStandardMaterial({ roughness: 0.55, vertexColors: true, side: THREE.DoubleSide }), { key: 'V', femis: 'totalEmissiveRadiance+=diffuseColor.rgb*vec3(.13,.045,.03);' });
    this.head = new THREE.Group(); this.head.matrixAutoUpdate = false; this.root.add(this.head); this.setLook(look);
  }
  setLook(look, hi = this.o.hi) {
    this.look = look; const b = buildBody(look, hi), J = this.J = b.J, s = J.s; const old = this.mesh;
    const mat = bodyMaterial(look, this.o.strip); this.mat = mat; mat.u.uFy.value = J.face; mat.u.uFs.value = s; if (old) { mat.u.uRim.value.copy(old.material.u.uRim.value); }
    const [c, h] = paintFace(look, b.face, hi ? 1024 : 512); mat.u.uFace.value = canvasTex(c, true); mat.u.uFaceH.value = canvasTex(h);
    const bind = this.bind = BONES.map(m4), p = (k) => V(...J[k]).multiplyScalar(s), up = V(0, 1, 0), fz = V(0, 0, 1); ['hips', 'spine', 'chest', 'neck', 'head'].forEach((k, i) => bind[i].makeTranslation(p(k))); void up;
    for (const [o, q] of [[5, 1], [8, -1]]) { const d = V(q * DX, DY, 0); ['ua', 'fa', 'ha'].forEach((k, i) => { const w = p(k); w.x *= q; basis(bind[o + i], w, d, fz); }); }
    for (const [o, q] of [[11, 1], [14, -1]]) { const a = p('th'), k = p('sh'), f = p('ft'); for (const w of [a, k, f]) w.x *= q; basis(bind[o], a, D.copy(k).sub(a), fz); basis(bind[o + 1], k, D.copy(f).sub(k), fz); bind[o + 2].makeTranslation(f); }
    const mesh = new THREE.SkinnedMesh(b.g, mat); mesh.bind(new THREE.Skeleton(this.bones, bind.map((m) => m.clone().invert())), new THREE.Matrix4()); mesh.castShadow = mesh.receiveShadow = true; mesh.boundingSphere = new THREE.Sphere(V(0, 1, 0), 1.35); mesh.userData.keep = true; this.mesh = mesh; this.root.add(mesh);
    if (old) { this.root.remove(old); this.dispose(old); } this.len = { th: V(...J.th).distanceTo(V(...J.sh)) * s, sh: V(...J.sh).distanceTo(V(...J.ft)) * s, ua: UA * s, fa: FA * s };
    // eyes and lids
    for (const o of [...this.head.children]) { this.head.remove(o); o.geometry.dispose(); } this.lidTop = this.lidLow = null; if (b.headed && ![5, 7, 10, 11, 12].includes(look.mask)) {
      const { ex, er, ez } = b.face, hp = V(...J.head), at = (q) => V(q * ex, J.face - hp.y, ez - hp.z), list = [], top = [], low = [], sk = new THREE.Color(look.skin).multiplyScalar(0.9), dk = look.liner ? new THREE.Color('#0d0b0d') : sk.clone().multiplyScalar(0.3);
      for (const q of [1, -1]) { const e = new THREE.SphereGeometry(er, hi ? 26 : 14, hi ? 18 : 10), pp = e.attributes.position, uv = e.attributes.uv; for (let i = 0; i < pp.count; i++) uv.setXY(i, (pp.getX(i) / er * 0.5 + 0.5) * 0.5 + (q > 0 ? 0.5 : 0), pp.getZ(i) > 0 ? pp.getY(i) / er * 0.5 + 0.5 : 0.02); const c0 = at(q); e.translate(c0.x, c0.y, c0.z); list.push(e); const lid = (g, dst) => { const n = g.attributes.position, c = new Float32Array(n.count * 3); for (let i = 0; i < n.count; i++) { const k = abs(n.getY(i)) < er * 0.085 ? dk : sk; c.set([k.r, k.g, k.b], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.rotateZ(q * lerp(-0.16, 0.16, look.eyeTilt)); g.translate(q * ex, 0, 0); dst.push(g); }; const ls = hi ? 24 : 12; lid(new THREE.SphereGeometry(er * 1.075, ls, 14, 0, PI * 2, 0, PI / 2), top); lid(new THREE.SphereGeometry(er * 1.07, ls, 14, 0, PI * 2, PI / 2, PI / 2), low); }
      const join = (l) => { const g = new THREE.BufferGeometry(); for (const k of Object.keys(l[0].attributes)) { const n = l[0].attributes[k].itemSize, a = new Float32Array(l.reduce((t, e) => t + e.attributes[k].array.length, 0)); let o = 0; for (const e of l) { a.set(e.attributes[k].array, o); o += e.attributes[k].array.length; } g.setAttribute(k, new THREE.BufferAttribute(a, n)); } const I = []; let o = 0; for (const e of l) { for (const i of e.index.array) I.push(i + o); o += e.attributes.position.count; } g.setIndex(I); return g; };
      const eye = new THREE.Mesh(join(list), this.eyeMat); this.eyeMat.map?.dispose(); this.eyeMat.map = canvasTex(paintEyes(look), true); this.eyeMat.needsUpdate = true; this.eu.uGlow.value = look.eyeGlow; this.lidTop = new THREE.Mesh(join(top), this.lidMat); this.lidLow = new THREE.Mesh(join(low), this.lidMat); for (const l of [this.lidTop, this.lidLow]) l.position.set(0, J.face - hp.y, ez - hp.z); this.lidOpen = lerp(0.02, 0.52, look.eyeOpen); this.lidLow.rotation.x = lerp(0.12, 0.4, look.eyeOpen); this.head.add(eye, this.lidTop, this.lidLow); for (const o of this.head.children) o.layers.mask = this.layerMask ?? 1;
    }
    if (this.layerMask != null) this.mesh.layers.mask = this.layerMask;
  }
  setLayer(n) { this.layerMask = 1 << n; this.root.traverse((o) => { o.layers.mask = this.layerMask; }); }
  rim(color, k) { const c = new THREE.Color(color); this.mat.u.uRim.value.set(c.r, c.g, c.b, k); }
  // p: vx/vz local velocity, crouch, slide, air, lean, pitch, ads, mode, gun {right, left, off}
  update(dt, p) {
    const S = this.s, J = this.J, s = J.s, P = this.P, L = this.len; this.t += dt; const t = this.t, k = 12, mode = p.mode || 'gun'; const sp = Math.hypot(p.vx || 0, p.vz || 0);
    S.sp = damp(S.sp, sp, k, dt); if (sp > 0.3) { S.mx = damp(S.mx, p.vx / sp, 10, dt); S.mz = damp(S.mz, p.vz / sp, 10, dt); } S.cr = damp(S.cr, p.crouch || 0, 11, dt); S.sl = damp(S.sl, p.slide || 0, 12, dt); S.air = damp(S.air, p.air || 0, 12, dt); S.ln = damp(S.ln, p.lean || 0, 11, dt); S.pt = damp(S.pt, p.pitch || 0, 18, dt); S.ads = damp(S.ads, p.ads || 0, 12, dt); S.kick = damp(S.kick, 0, 14, dt); S.land = damp(S.land, 0, 8, dt); S.spin = damp(S.spin, p.spinning ? 1 : 0, 10, dt);
    const mv = clamp(S.sp / 1.6), run = smooth(4.8, 7.2, S.sp), st = lerp(0.5, 0.92, clamp(S.sp / 7.5)); this.ph = (this.ph + (S.sp * dt) / (st * 2 * 1.12)) % 1; const ph = this.ph, idle = sin(t * 1.7) * 0.004;
    const back = S.mz < -0.2 ? -1 : 1; S.py = damp(S.py, mv > 0.2 ? clamp(Math.atan2(S.mx * back, abs(S.mz) + 0.001), -0.75, 0.75) * 0.7 : 0.22 * (mode === 'gun' ? 1 : 0), 9, dt);
    const bob = abs(sin(ph * PI * 2)) * lerp(0.018, 0.05, run) * mv * (1 - S.air), drop = S.cr * 0.33 + S.sl * 0.56 + S.land * 0.16 + mv * 0.03 + S.air * 0.05;
    const hip = A.set(S.ln * 0.1 * s, (J.y - drop) * s + bob + idle, (-0.02 - S.cr * 0.06 - S.sl * 0.18) * s), tilt = run * 0.2 + S.cr * 0.2 - S.sl * 0.62 + S.land * 0.2;
    rot(P[0], hip, S.py, tilt * 0.4 - S.sl * 0.15, sin(ph * PI * 2) * 0.05 * mv); const next = (i, from, a, b, y, x, z) => rot(P[i], Bv.set(...J[b]).sub(D.set(...J[a])).multiplyScalar(s).applyMatrix4(P[from]), y, x, z);
    const pt = -S.pt, ln = S.ln; next(1, 0, 'hips', 'spine', S.py * 0.55, tilt * 0.75 + pt * 0.22, -ln * 0.16); next(2, 1, 'spine', 'chest', S.py * 0.12 + (mode === 'gun' ? 0.32 : 0), tilt + pt * 0.55 + S.kick * -0.1, -ln * 0.32); next(3, 2, 'chest', 'neck', 0.1, tilt * 0.4 + pt * 0.75, -ln * 0.2); const nod = mode === 'gun' ? 0 : sin(t * 0.7) * 0.02; next(4, 3, 'neck', 'head', (p.look || 0) + (mode === 'gun' ? 0.03 : sin(t * 0.43) * 0.05), pt * 0.95 + 0.02 + nod + S.ads * 0.05, -ln * 0.05 + (mode === 'gun' ? -0.09 * S.ads : 0));
    // hands
    const shp = (q) => v().set(J.ua[0] * q, J.ua[1], J.ua[2]).sub(D.set(...J.chest)).multiplyScalar(s).applyMatrix4(P[2]); const SL = shp(1), SR = shp(-1);
    const setArm = (o, q, S0, W, along, thumb, pole) => poseArm([P[o], P[o + 1], P[o + 2]], S0, W, along, thumb, pole, L.ua, L.fa);
    if (mode === 'gun' && p.gun) {
      const g = this.gunM = this.gunM || m4(), piv = v().copy(SR).lerp(SL, 0.5), low = S.sl * 0 + run * (1 - S.ads) * 0.0, off = V(lerp(-0.085, -0.03, S.ads) * s, lerp(-0.075, 0.095, S.ads) * s + S.kick * 0.01, (lerp(0.29, 0.31, S.ads) - S.kick * 0.05) * s); E.set(pt - S.kick * 0.09 + low + S.spin * 0.1 + run * (1 - S.ads) * 0.16, run * (1 - S.ads) * 0.25, -ln * 0.32 + S.spin * 0.12, 'YXZ'); Q.setFromEuler(E); off.applyQuaternion(Q).add(piv); g.makeRotationFromQuaternion(Q.multiply(new THREE.Quaternion(0, 1, 0, 0))).setPosition(off);
      const hold = (o, q, S0, grip, pole) => { const W = v(), al = v(), th = v(); al.set(...grip.dir).transformDirection(g); th.set(...grip.up).transformDirection(g); W.set(...grip.p).applyMatrix4(g).addScaledVector(al, -0.075 * s); setArm(o, q, S0, W, al, th, pole); };
      const lv = S.spin, gl = p.gun.left, gv = p.gun.lever || gl, mix = (a, b) => a.map((n, i) => lerp(n, b[i], lv)); hold(8, -1, SR, p.gun.right, V(-0.75, -0.8, -0.35)); hold(5, 1, SL, { p: mix(gl.p, gv.p), dir: mix(gl.dir, gv.dir), up: mix(gl.up, gv.up) }, V(0.55, -0.9, 0.05));
    } else { const relax = (o, q, S0) => { const sw = sin(ph * PI * 2) * q * -0.25 * mv, W = v().copy(S0).add(V(q * 0.115 * s, -0.455 * s, (0.055 + sw) * s)); let al = V(q * -0.03, -1, 0.12), th = V(q * -0.15, 0.1, 1); const wv = p.emote; if (wv === 'Flex') { W.copy(S0).add(V(q * 0.27, 0.2, 0.05).multiplyScalar(s)); al = V(-q * 0.55, 0.8, 0.1); th = V(-q * 0.2, 0, 1); } else if (wv === 'Point' && q < 0) { W.copy(S0).add(V(-0.02, 0.05, 0.5).multiplyScalar(s)); al = V(0.05, 0.12, 1); th = V(0.3, 1, 0); } else if (wv === 'Bow' && q < 0) { W.copy(S0).add(V(0.16, -0.2, 0.24).multiplyScalar(s)); al = V(1, 0.05, 0.2); th = V(0, 1, 0.2); } else if (wv === 'Cool') { W.copy(S0).add(V(-q * 0.2, -0.235 - (q < 0 ? 0.035 : 0), 0.25).multiplyScalar(s)); al = V(-q, 0.12, 0.1); th = V(0, 1, 0.1); } setArm(o, q, S0, W, al, th, wv === 'Cool' ? V(q * 0.9, -0.55, 0.1) : V(q * 0.5, -0.15, -1)); }; relax(5, 1, SL); relax(8, -1, SR); }
    // legs
    [[11, 1, 0], [14, -1, 0.5]].forEach(([o, q, u0]) => {
      const u = (ph + u0) % 1, stance = 0.56, S0 = v().set(J.th[0] * q, J.th[1], J.th[2]).sub(D.set(...J.hips)).multiplyScalar(s).applyMatrix4(P[0]); let f, lift, toe; if (u < stance) { f = 0.5 - u / stance; lift = 0; toe = 0.0 + max(0, (u / stance - 0.72)) * 1.6; } else { const w = (u - stance) / (1 - stance); f = -0.5 + w * w * (3 - 2 * w); lift = sin(w * PI) * lerp(0.09, 0.25, run); toe = lerp(0.45, -0.2, w); }
      const T = v().set((q * (J.ft[0] + 0.03 * S.cr) + S.mx * f * st) * mv + (1 - mv) * q * (J.ft[0] + (mode === 'gun' ? 0.045 : 0.012) + 0.03 * S.cr), J.ft[1] + lift * mv, S.mz * f * st * mv + (1 - mv) * (mode === 'gun' ? (q > 0 ? 0.15 : -0.13) : q > 0 ? 0.03 : -0.02) + J.ft[2]); toe *= mv; if (S.air > 0.01) { T.lerp(V(q * J.ft[0], 0.16 + (q > 0 ? 0.17 : 0), q > 0 ? 0.2 : -0.2), S.air); toe = lerp(toe, 0.5, S.air); } if (S.sl > 0.01) { T.lerp(q > 0 ? V(0.16, 0.13, 0.3) : V(-0.1, 0.1, 0.72), S.sl); toe = lerp(toe, -0.45, S.sl); }
      T.multiplyScalar(s); const kn = v(); knee(S0, T, L.th, L.sh, V(q * (0.16 + S.cr * 0.3) + sin(S.py) * 0.4, 0.05, 1), kn); basis(P[o], S0, D.copy(kn).sub(S0), Z.set(0, 0, 1)); basis(P[o + 1], kn, D.copy(T).sub(kn), Z.set(0, 0, 1)); rot(P[o + 2], T, S.py * 0.7 + q * (mode === 'gun' ? 0.16 : 0.2) * (1 - mv), toe, 0);
    });
    this.root.updateMatrixWorld(true); const W = this.root.matrixWorld; for (let i = 0; i < P.length; i++) this.bones[i].matrixWorld.multiplyMatrices(W, P[i]);
    this.head.matrix.copy(P[4]); if (s !== 1) this.head.matrix.scale(D.set(s, s, s)); this.head.updateMatrixWorld(true); this.blink -= dt; if (this.blink < -0.13) this.blink = 1.6 + Math.random() * 3.6; if (this.lidTop) { const b = this.blink < 0 ? sin(clamp(-this.blink / 0.13) * PI) : 0; this.lidTop.rotation.x = -lerp(this.lidOpen, -0.14, b); }
    const fl = this.mat.u.uFlash; fl.value = damp(fl.value, 0, 12, dt);
  }
  headPos(o = v()) { return o.setFromMatrixPosition(this.bones[4].matrixWorld).add(D.set(0, 0.1, 0)); }
  dispose(mesh = this.mesh) { mesh.geometry.dispose(); const u = mesh.material.u; u.uFace.value.dispose?.(); u.uFaceH.value.dispose?.(); mesh.skeleton.dispose?.(); mesh.material.dispose(); }
}
export { min };
