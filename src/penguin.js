// Penguins: dealers, bartender, racers and one very large golden one. Modelled as formulas, like the people.
import * as THREE from 'three';
import { polygonise, smin, sph, ell, cap } from './sdf.js';
import { merge, paint, M4, lathe, chamferBox, cyl } from './geo.js';
import { clamp, smooth } from './util.js';

const { abs, sin, cos, PI } = Math;
const bodyF = (x, y, z) => { let d = ell(x, y - 0.4, z, 0.222, 0.35, 0.2); d = smin(d, ell(x, y - 0.2, z + 0.008, 0.236, 0.205, 0.214), 0.1); d = smin(d, sph(x, y - 0.832, z - 0.016, 0.138), 0.11); d = smin(d, cap(x, y, z, 0, 0.1, -0.16, 0, 0.025, -0.285, 0.055, 0.012), 0.05); return d; };
const flipF = (x, y, z) => { const t = clamp(-y / 0.4); return Math.max(ell(x - 0.012 - t * 0.035, y + 0.175, z + 0.01 + t * 0.02, 0.034, 0.225, 0.092 - 0.02 * t), -0.4 - y); };
let cache = null;
function shapes() {
  if (cache) return cache; const C = (h) => new THREE.Color(h), blk = C('#14181d'), wht = C('#f3efe4'), yel = C('#f2b23c'), k = new THREE.Color();
  const tint = (g, f, rm) => { paint(g, '#fff', rm); const p = g.attributes.position, c = g.attributes.color, r = g.attributes.aRM; for (let i = 0; i < p.count; i++) { const w = f(p.getX(i), p.getY(i), p.getZ(i)); c.setXYZ(i, k.r, k.g, k.b); r.setX(i, 0.34 + 0.4 * w); } return g; };
  const body = tint(polygonise(bodyF, [-0.3, -0.03, -0.34], [0.3, 1.02, 0.28], 0.0175), (x, y, z) => { const b = smooth(1.12, 0.96, Math.hypot(x / 0.172, (y - 0.37) / 0.35)) * smooth(0.0, 0.05, z), fc = smooth(0.082, 0.07, Math.hypot(abs(x) - 0.056, (y - 0.848) * 0.95)) * smooth(0.02, 0.06, z), w = Math.max(b, fc); k.copy(blk).lerp(wht, w); if (b > 0.2 && y > 0.6) k.lerp(yel, smooth(0.61, 0.71, y) * b * 0.9); return w; }, [0.5, 0, 0.02, 0]);
  const flip = tint(polygonise(flipF, [-0.06, -0.44, -0.13], [0.11, 0.08, 0.12], 0.0165), (x) => { const w = smooth(0.012, -0.012, x - 0.012); k.copy(blk).lerp(wht, w * 0.9); return w; }, [0.5, 0, 0.02, 0]);
  const org = '#ef8a24', bits = []; const add = (g, m, c, rm = [0.45, 0, 0.03, 0]) => { if (m) g.applyMatrix4(m); if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i)); bits.push(paint(g, c, rm)); };
  add(polygonise((x, y, z) => smin(cap(x, y - 0.826, z, 0, 0.012, 0.125, 0, -0.002, 0.235, 0.036, 0.011), cap(x, y - 0.826, z, 0, -0.018, 0.125, 0, -0.018, 0.2, 0.024, 0.009), 0.012), [-0.06, 0.76, 0.08], [0.06, 0.89, 0.27], 0.011), null, org); for (const s of [-1, 1]) { add(new THREE.SphereGeometry(0.0255, 16, 12), M4(s * 0.058, 0.868, 0.121), '#0b0c0e', [0.05, 0, 0, 0]); add(new THREE.SphereGeometry(0.0075, 8, 6), M4(s * 0.0515, 0.8765, 0.1435), '#ffffff', [0.2, 0, 0.7, 0]); }
  const foot = polygonise((x, y, z) => { let d = ell(x, y - 0.012, z - 0.03, 0.05, 0.022, 0.06); for (const a of [-0.42, 0, 0.42]) d = smin(d, cap(x, y, z, 0, 0.012, 0.04, sin(a) * 0.115, 0.01, 0.03 + cos(a) * 0.1, 0.02, 0.014), 0.018); return Math.max(d, -y); }, [-0.09, -0.02, -0.06], [0.09, 0.05, 0.17], 0.0125); paint(foot, org, [0.5, 0, 0.03, 0]);
  return (cache = { body: merge([body, ...bits], { color: 3, aRM: 4 }), flip, foot });
}
export class Penguin { // wear: 'bow', 'scarf', 'visor', 'tophat'; size is the standing height in metres
  constructor(W, size, colour, wear = [], gold = false) {
    const S = shapes(), m = W.mat.paint, g = (q) => { if (!gold) return q; const c = q.clone(), n = c.attributes.position.count, a = new Float32Array(n * 3), r = new Float32Array(n * 4), k = new THREE.Color('#ffd07c'); for (let i = 0; i < n; i++) { a.set([k.r, k.g, k.b], i * 3); r.set([0.2, 1, 0.03, 0], i * 4); } c.setAttribute('color', new THREE.BufferAttribute(a, 3)); c.setAttribute('aRM', new THREE.BufferAttribute(r, 4)); return c; };
    this.root = new THREE.Group(); this.tilt = new THREE.Group(); this.root.add(this.tilt); this.root.scale.setScalar(size); this.t = Math.random() * 9; const add = (geo, par) => { const o = new THREE.Mesh(geo, m); o.castShadow = o.receiveShadow = true; par.add(o); return o; };
    this.body = add(g(S.body), this.tilt); this.fl = [-1, 1].map((s) => { const h = new THREE.Group(); h.position.set(s * 0.205, 0.6, 0.0); h.scale.x = 1; const f = add(g(s > 0 ? S.flip : (S.flipR ||= mirror(S.flip))), h); void f; this.tilt.add(h); return h; }); this.ft = [-1, 1].map((s) => { const f = add(g(S.foot), this.root); f.position.set(s * 0.1, 0, 0.03); f.rotation.y = s * 0.22; return f; });
    const l = [], P = (geo, mt, c, rm = [0.5, 0, 0.05, 0]) => { if (mt) geo.applyMatrix4(mt); if (!geo.index) geo.setIndex(Array.from({ length: geo.attributes.position.count }, (_, i) => i)); l.push(paint(geo, gold ? '#ffd07c' : c, gold ? [0.18, 1, 0.03, 0] : rm)); };
    if (wear.includes('bow')) { for (const s of [-1, 1]) P(new THREE.SphereGeometry(0.05, 14, 10).scale(1.15, 0.72, 0.42), M4(s * 0.056, 0.694, 0.17, 0, -0.25, s * 0.12), colour, [0.35, 0, 0.05, 0]); P(new THREE.SphereGeometry(0.02, 12, 8), M4(0, 0.694, 0.182), colour, [0.35, 0, 0.05, 0]); }
    if (wear.includes('scarf')) { P(new THREE.TorusGeometry(0.142, 0.036, 10, 28).rotateX(PI / 2), M4(0, 0.706, 0.008, 0, 0.12), colour, [0.85, 0, 0.12, 0]); P(chamferBox(0.062, 0.2, 0.024, 0.01), M4(0.085, 0.61, 0.185, 0.35, -0.2, 0.18), colour, [0.85, 0, 0.12, 0]); }
    if (wear.includes('visor')) { P(lathe([[0.139, 0], [0.145, 0.003], [0.145, 0.032], [0.139, 0.035]], 30), M4(0, 0.888, 0.012, 0, -0.12), '#1b1512'); P(lathe([[0.138, 0], [0.225, -0.012], [0.227, -0.008], [0.138, 0.009]], 22, { arc: PI * 0.84, start: PI * 0.08 }), M4(0, 0.896, 0.012, 0, 0.08), '#1fae78', [0.08, 0, 0.3, 0]); }
    if (wear.includes('tophat')) { P(lathe([[0, 0], [0.185, 0.002], [0.19, 0.01], [0.115, 0.014], [0.112, 0.17], [0.122, 0.182], [0, 0.182]], 34), M4(0, 0.938, -0.005, 0, -0.1), '#121417', [0.35, 0, 0, 0]); P(lathe([[0.116, 0.02], [0.119, 0.024], [0.118, 0.056], [0.114, 0.06]], 34), M4(0, 0.938, -0.005, 0, -0.1), colour, [0.4, 0, 0.05, 0]); }
    if (l.length) this.wear = add(merge(l, { color: 3, aRM: 4 }), this.tilt); void cyl;
  }
  // mode: idle, deal, cheer, walk (speed), slide
  update(dt, mode = 'idle', speed = 1) {
    this.t += dt * (mode === 'walk' ? 1 + speed * 5 : mode === 'cheer' ? 2.6 : 1); const t = this.t, T = this.tilt, [L, R] = this.fl; let rz = sin(t * 1.3) * 0.035, rx = 0, y = abs(sin(t * 1.3)) * 0.006, fl = 0.1 + sin(t * 1.9) * 0.04, fx = 0, lift = 0;
    if (mode === 'walk') { rz = sin(t * 2.2) * 0.2; y = abs(sin(t * 2.2)) * 0.05; fl = 0.55 + sin(t * 4.4) * 0.16; lift = sin(t * 2.2); } if (mode === 'cheer') { y = abs(sin(t * 3)) * 0.13; fl = 1.5 + sin(t * 9) * 0.5; } if (mode === 'deal') { rx = 0.13 + sin(t * 5) * 0.03; fx = -0.95 + sin(t * 7) * 0.3; } if (mode === 'slide') { rx = 1.32; y = 0.17; fl = 0.75 + sin(t * 5) * 0.06; rz = sin(t * 3) * 0.05; }
    const k = 1 - Math.exp(-dt * 11); T.rotation.x += (rx - T.rotation.x) * k; T.rotation.z += (rz - T.rotation.z) * k; T.position.y += (y - T.position.y) * k; const z = mode === 'slide' ? -0.42 : 0; T.position.z += (z - T.position.z) * k; R.rotation.z += (fl - R.rotation.z) * k; L.rotation.z += (-fl - L.rotation.z) * k; R.rotation.x += (fx - R.rotation.x) * k; L.rotation.x += (fx * 0.6 - L.rotation.x) * k; this.ft[0].position.y = Math.max(0, lift) * 0.06; this.ft[1].position.y = Math.max(0, -lift) * 0.06; const hide = mode === 'slide' ? 0.001 : 1; for (const f of this.ft) f.scale.setScalar(f.scale.x + (hide - f.scale.x) * k);
  }
}
function mirror(g) { const c = g.clone(), p = c.attributes.position, n = c.attributes.normal, a = c.index.array; for (let i = 0; i < p.count; i++) { p.setX(i, -p.getX(i)); n.setX(i, -n.getX(i)); } for (let i = 0; i < a.length; i += 3) { const t = a[i]; a[i] = a[i + 1]; a[i + 1] = t; } return c; }
