// The rooftop casino. This file only describes shapes, colliders, lamps and gameplay points, with
// no browser calls, so the same code builds the level in the game and in the offline light baker.
import * as THREE from 'three';
import { chamferBox, lathe, cyl, panel, extrude, tube, M4, boxUV, paint } from './geo.js';
import { TILE } from './textures.js';
import { rng } from './util.js';

const { PI } = Math, H = PI / 2;
export const BOUNDS = { x: 33.45, z: 24.45 };
export const SUN = new THREE.Vector3(-0.36, 0.150, 0.92).normalize();
export const POOL = { x0: -9, x1: 9, z0: 13.6, z1: 20.8, y: -0.07, floor: -0.55 };
export const DECK = 4.2;
export const SURF = ['stone', 'carpet', 'wood', 'metal', 'soft', 'glass', 'card'];
export const TEAM = [{ name: 'Emerald', hex: '#17a679', deep: '#0b4f3d', neon: '#38ffba' }, { name: 'Ruby', hex: '#d2334a', deep: '#66101f', neon: '#ff4058' }];
export const VOL = { min: [-36, -1, -27], n: [72, 12, 54], step: 1 };

export class Builder {
  constructor() { this.parts = {}; this.tri = []; this.surf = []; this.lamps = []; this.signs = []; this.bulbs = []; this.leaves = []; this.spots = []; this.foot = []; this.M = new THREE.Matrix4(); this.r = rng(77); }
  at(x, y, z, ry, fn) { const o = this.M; this.M = o.clone().multiply(M4(x, y, z, ry)); fn(); this.M = o; }
  put(mat, g, m, o = {}) {
    if (m) g.applyMatrix4(m); g.applyMatrix4(this.M); const t = TILE[mat.replace(/D$/, '')] || 1;
    if (!o.uv) boxUV(g, t, o.off || 0); else if (o.uv === 'm') { const a = g.attributes.uv.array; for (let i = 0; i < a.length; i++) a[i] /= t; }
    if (o.color) paint(g, o.color, o.rm || [0.45, 0, 0, 0]);
    if (o.seed != null) g.setAttribute('aSeed', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(o.seed), 1));
    (this.parts[mat] ||= []).push(g); return g;
  }
  paint(g, m, color, rough = 0.45, metal = 0, glow = 0) { return this.put('paint', g, m, { color, rm: [rough, metal, glow, 0] }); }
  tris(g, m, surf) { g = g.index ? g.toNonIndexed() : g; if (m) g.applyMatrix4(m); g.applyMatrix4(this.M); const p = g.attributes.position.array, s = SURF.indexOf(surf); for (let i = 0; i < p.length; i++) this.tri.push(p[i]); for (let i = 0; i < p.length / 3; i++) this.surf.push(s); }
  solid(w, h, d, x = 0, y = 0, z = 0, ry = 0, surf = 'stone') { this.tris(new THREE.BoxGeometry(w, h, d), M4(x, y + h / 2, z, ry), surf); this.print(h, M4(x, y, z, ry), [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]]); }
  // Outline at chest height, for the minimap of indoor places.
  print(h, m, pts) { m.premultiply(this.M); const y = m.elements[13]; if (y < 1 && y + h > 1) this.foot.push(pts.map(([a, c]) => { const p = new THREE.Vector3(a, 0, c).applyMatrix4(m); return [p.x, p.z]; })); }
  post(r, h, x = 0, y = 0, z = 0, surf = 'stone', n = 12) { this.tris(new THREE.CylinderGeometry(r, r, h, n), M4(x, y + h / 2, z), surf); this.print(h, M4(x, y, z), Array.from({ length: 12 }, (_, i) => [Math.cos(i * PI / 6) * r, Math.sin(i * PI / 6) * r])); }
  ramp(w, len, h, x, y, z, ry, surf = 'stone') { // climbs h metres along local +z
    const a = w / 2, v = [[-a, 0, 0], [a, 0, 0], [-a, 0, len], [a, 0, len], [-a, h, len], [a, h, len]], f = [[0, 5, 1], [0, 4, 5], [2, 3, 5], [2, 5, 4], [0, 1, 3], [0, 3, 2], [0, 2, 4], [1, 5, 3]];
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(f.flat().flatMap((i) => v[i]), 3)); this.tris(g, M4(x, y, z, ry), surf);
  }
  box(mat, w, h, d, x, y, z, o = {}) { const g = chamferBox(w, h, d, o.r ?? 0.02), m = M4(x, y + h / 2, z, o.ry || 0); if (o.color) this.paint(g, m, o.color, ...(o.rm || [])); else this.put(mat, g, m); if (o.solid !== 0) this.solid(w, h, d, x, y, z, o.ry || 0, o.solid || 'stone'); }
  lamp(x, y, z, color, k = 1, glow = 1) { const p = new THREE.Vector3(x, y, z).applyMatrix4(this.M); this.lamps.push({ p: p.toArray(), color, k, glow }); }
  bulb(x, y, z, color = '#ffc46b', s = 0.045, phase = 0) { const p = new THREE.Vector3(x, y, z).applyMatrix4(this.M); this.bulbs.push([p.x, p.y, p.z, s, color, phase]); }
  sign(kind, w, h, x, y, z, ry, o = {}) { const p = new THREE.Vector3(x, y, z).applyMatrix4(this.M), q = new THREE.Quaternion().setFromRotationMatrix(this.M), e = new THREE.Euler().setFromQuaternion(q, 'YXZ'); this.signs.push({ kind, w, h, p: p.toArray(), ry: ry + e.y, ...o }); }
  // A place where a visitor can do something: where to stand, what to face, and the camera to use.
  spot(kind, o) { const w = (a) => new THREE.Vector3(...a).applyMatrix4(this.M).toArray(); this.spots.push({ kind, id: this.spots.length, r: o.r || 1.25, fov: o.fov || 50, label: o.label, i: o.i, at: w(o.at), look: w(o.look), cam: w(o.cam), to: w(o.to), M: this.M.toArray() }); }
  // Leafy volume: a dark core plus leaves scattered over its surface.
  hedge(w, h, d, x, y, z, n = 205) {
    this.paint(chamferBox(w * 0.86, h * 0.9, d * 0.8, 0.08), M4(x, y + h * 0.45, z), '#1a3014', 0.95);
    const r = this.r, A = [w * d, w * h, d * h], tot = A[0] + 2 * A[1] + 2 * A[2];
    for (let i = 0, c = Math.round(tot * n); i < c; i++) {
      let t = r() * tot, p, nn; const a = r() - 0.5, b = r() - 0.5, j = (r() - 0.35) * 0.09;
      if ((t -= A[0]) < 0) { p = [a * w, h + j, b * d]; nn = [0, 1, 0]; } else if ((t -= 2 * A[1]) < 0) { const s = r() < 0.5 ? -1 : 1; p = [a * w, (b + 0.5) * h, s * (d / 2 + j)]; nn = [0, 0, s]; } else { const s = r() < 0.5 ? -1 : 1; p = [s * (w / 2 + j), (b + 0.5) * h, a * d]; nn = [s, 0, 0]; }
      const v = new THREE.Vector3(p[0] + x, p[1] + y, p[2] + z).applyMatrix4(this.M), k = new THREE.Vector3(...nn).transformDirection(this.M); this.leaves.push([v.x, v.y, v.z, k.x + (r() - 0.5) * 1.3, k.y + (r() - 0.2) * 1.1, k.z + (r() - 0.5) * 1.3, 0.06 + r() * 0.05, r()]);
    }
  }
}

export const IV = '#efe3c6', GOLD = '#d49a3a';
const ring = (r, y0, y1, r2 = r) => [[r, y0], [r2, y1]];

export function column(b, x, z, y0, h, r = 0.4) {
  b.at(x, y0, z, 0, () => {
    b.put('terrazzo', lathe([[r * 1.6, 0], [r * 1.6, 0.16], [r * 1.38, 0.23], [r * 1.38, 0.34], [r * 1.12, 0.43]], 28), null, { uv: 'm' });
    b.put('limestone', lathe(ring(r, 0.4, h - 0.6, r * 0.93), 80, { flute: 16, depth: 0.1 }), null, { uv: 'm' });
    b.put('brass', lathe([[r * 0.95, h - 0.64], [r * 1.1, h - 0.58], [r * 1.1, h - 0.5], [r * 1.24, h - 0.43], [r * 1.24, h - 0.3], [r * 1.45, h - 0.22], [r * 1.45, h - 0.09], [r * 1.65, h - 0.02], [r * 1.65, h]], 28), null, { uv: 'm' });
    b.post(r * 1.15, h);
  });
}

const LAC = ['#0b4a3a', '#5c1020', '#15203a', '#141414'];
function cabinet(b, x, z, ry, seed) { // one slot machine, 0.8 m wide, front towards local +z
  b.at(x, 0, z, ry, () => {
    const prof = [[-0.36, 0], [0.30, 0], [0.30, 0.62], [0.38, 0.76], [0.37, 0.83], [0.13, 0.97], [0.06, 1.60], [0.18, 1.74], [0.16, 1.96], [-0.36, 1.96]].map(([a, c]) => [-a, c]).reverse(), side = (g, px) => g.applyMatrix4(M4(px, 0, 0, H));
    const lac = LAC[(seed * 97 | 0) % 4], grow = (k) => prof.map(([a, c]) => [a * k, c === 0 ? 0 : c + (k - 1) * 0.45]); b.paint(side(extrude(prof, 0.68, 0.01), 0), null, '#111314', 0.3);
    for (const s of [-1, 1]) { b.paint(side(extrude(grow(1.05), 0.05, 0.006), s * 0.365), null, lac, 0.14); b.put('brass', side(extrude(grow(1.085), 0.014), s * 0.365)); }
    const q = panel(0.6, 0.56, 0.3); q.applyMatrix4(M4(0, 1.005, 0.137, 0, -0.112)); const uv = q.attributes.uv.array; for (let i = 0; i < uv.length; i += 2) { uv[i] /= 0.6; uv[i + 1] /= 0.56; } b.put('screen', q, null, { uv: 'keep', seed });
    b.paint(chamferBox(0.6, 0.16, 0.02, 0.008), M4(0, 1.85, 0.182), ['#ffb648', '#ff5a5f', '#53f0c0', '#ffe2a0'][(seed * 53 | 0) % 4], 0.4, 0, 2.6);
    for (let i = 0; i < 4; i++) b.paint(cyl(0.028, 0.02, 10, 0.004), M4(-0.2 + i * 0.13, 0.895 + 0.0, 0.265, 0, 0.53), ['#ff5a4a', '#ffcf6a', '#ffcf6a', '#58ffc0'][i], 0.3, 0, 1.6);
    if (seed > 0.5) { b.put('brass', cyl(0.014, 0.42, 8, 0.004), M4(0.42, 0.98, 0.02, 0, 0.25)); b.paint(new THREE.SphereGeometry(0.045, 12, 8), M4(0.42, 1.42, 0.13), '#b3142b', 0.12); }
  });
}
export function cabinetRow(b, x, z, n) { for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * 0.8; cabinet(b, x + 0.38, z + o, H, b.r()); cabinet(b, x - 0.38, z + o, -H, b.r()); } b.solid(1.5, 1.98, n * 0.8, x, 0, z, 0, 'metal'); }

export function rouletteTable(b, x, z, ry) {
  b.at(x, 0, z, ry, () => {
    b.put('felt', chamferBox(1.36, 0.03, 3.1, 0.01), M4(0, 0.925, 0)); b.put('walnut', chamferBox(1.5, 0.12, 3.26, 0.03), M4(0, 0.85, 0));
    for (const s of [-1, 1]) { b.put('leather', chamferBox(0.13, 0.12, 3.3, 0.045), M4(s * 0.72, 0.93, 0)); b.put('leather', chamferBox(1.3, 0.12, 0.13, 0.045), M4(0, 0.93, s * 1.6)); b.at(0, 0, s * 1.0, 0, () => { b.put('walnut', lathe([[0.42, 0], [0.42, 0.06], [0.2, 0.14], [0.16, 0.5], [0.26, 0.72], [0.4, 0.8]], 24, { flute: 12, depth: 0.08 }), null, { uv: 'm' }); b.put('brass', cyl(0.45, 0.05, 24, 0.015)); }); }
    b.at(0, 0.93, -1.0, 0, () => { b.put('walnut', lathe([[0.52, 0], [0.52, 0.09], [0.47, 0.13], [0.43, 0.1], [0.3, 0.04]], 40), null, { uv: 'm' }); for (let i = 0; i < 36; i++) { const a = (i / 36) * PI * 2; b.paint(chamferBox(0.052, 0.012, 0.085, 0.003), M4(Math.cos(a) * 0.345, 0.06, Math.sin(a) * 0.345, -a + H), i === 0 ? '#0c7d4a' : i % 2 ? '#9c1526' : '#0d0f10', 0.2); } b.put('brass', lathe([[0.3, 0.05], [0.16, 0.075], [0.07, 0.1], [0.03, 0.2], [0.05, 0.23], [0, 0.26]], 24), null, { uv: 'm' }); });
    for (let i = 0; i < 7; i++) { const c = ['#a31528', '#0d6f52', '#101214', '#c78f2e'][i % 4]; b.paint(cyl(0.026, 0.02 + (i % 3) * 0.02, 12, 0.004), M4(-0.45 + b.r() * 0.9, 0.94, 0.1 + b.r() * 1.3), c, 0.35); }
    b.solid(1.6, 1.0, 3.35, 0, 0, 0, 0, 'wood');
  });
}
export function blackjackTable(b, x, z, ry) {
  b.at(x, 0, z, ry, () => {
    const arc = (r, n = 20) => Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * PI; return [Math.cos(a) * r, Math.sin(a) * r * 0.92]; }), lay = (g, y) => M4(0, y, 0, 0, H);
    b.put('felt', extrude(arc(1.16), 0.03, 0.004), lay(0, 0.925)); b.put('walnut', extrude(arc(1.3), 0.11, 0.02), lay(0, 0.86));
    b.put('leather', tube(arc(1.24, 16).map(([a, c]) => [a, 0.945, c]), 0.062, 40, 8)); for (const s of [-0.62, 0.62]) b.put('walnut', lathe([[0.3, 0], [0.3, 0.05], [0.13, 0.12], [0.11, 0.55], [0.2, 0.8]], 20), M4(s, 0, 0.45), { uv: 'm' });
    b.solid(2.6, 1.0, 1.25, 0, 0, 0.55, 0, 'wood');
  });
}
export function giantCard(b, x, z, ry, id, id2) { // monolith-sized playing card
  b.at(x, 0, z, ry, () => {
    b.paint(chamferBox(2.6, 4.1, 0.2, 0.05), M4(0, 2.3, 0), IV, 0.28); b.put('brass', chamferBox(3.0, 0.26, 0.9, 0.05), M4(0, 0.13, 0)); b.put('terrazzo', chamferBox(3.3, 0.1, 1.2, 0.03), M4(0, 0.05, 0));
    for (const [s, c] of [[1, id], [-1, id2]]) { const g = panel(2.46, 3.96, 4); const uv = g.attributes.uv.array; for (let i = 0; i < uv.length; i += 2) { uv[i] = (uv[i] / 2.46 + c) / 6; uv[i + 1] /= 3.96; } b.put('cards', g, M4(0, 0.32, s * 0.102, s > 0 ? 0 : PI), { uv: 'keep' }); }
    b.solid(2.6, 4.1, 0.24, 0, 0.25, 0, 0, 'card'); b.solid(3.0, 0.26, 0.9, 0, 0, 0, 0, 'metal'); b.lamp(0, 0.5, 0.7, '#ffcf8a', 0.5, 0.25); b.lamp(0, 0.5, -0.7, '#ffcf8a', 0.5, 0.25);
  });
}
const PIPS = [[], [[0, 0]], [[-1, -1], [1, 1]], [[-1, -1], [0, 0], [1, 1]], [[-1, -1], [1, 1], [-1, 1], [1, -1]], [[-1, -1], [1, 1], [-1, 1], [1, -1], [0, 0]], [[-1, -1], [1, 1], [-1, 1], [1, -1], [-1, 0], [1, 0]]];
export function dieGeo(put, s, col, pip, rough = 0.12) {
  put(chamferBox(s, s, s, s * 0.09), null, col, rough); const faces = [[0, 0, 1], [PI, 0, 6], [H, 0, 2], [-H, 0, 5], [0, -H, 3], [0, H, 4]];
  for (const [ry, rx, n] of faces) for (const [u, v] of PIPS[n]) put(cyl(s * 0.082, s * 0.012, 16, s * 0.004), M4(0, 0, 0, ry, rx).multiply(M4(u * s * 0.25, v * s * 0.25, s / 2 - s * 0.006, 0, H)), pip, 0.35);
}
export function die(b, x, y, z, s, ry, red) { b.at(x, y + s / 2, z, ry, () => dieGeo((g, m, c, r) => b.paint(g, m, c, r), s, red ? '#a80f22' : IV, red ? IV : '#15171a')); b.solid(s, s, s, x, y, z, ry, 'card'); }
export function chipGeo(r, h, color, spot = IV) {
  const l = lathe([[r * 0.95, 0], [r, h * 0.12], [r, h * 0.88], [r * 0.95, h], [r * 0.74, h], [r * 0.72, h * 0.95], [r * 0.56, h * 0.95], [r * 0.54, h], [0, h]], 40), A = new THREE.Color(color), S = new THREE.Color(spot);
  const I = l.index.array, P = l.attributes.position, N = l.attributes.normal, p = [], n = [], c = [], q = [], rm = []; // every quad owns its corners, so the painted spots have hard edges
  for (let i = 0; i < I.length; i += 6) { const o = p.length / 3; let x = 0, z = 0; for (const k of [0, 1, 2, 4]) { const v = I[i + k]; p.push(P.getX(v), P.getY(v), P.getZ(v)); n.push(N.getX(v), N.getY(v), N.getZ(v)); x += P.getX(v) / 4; z += P.getZ(v) / 4; } const R = Math.hypot(x, z) / r, a = ((Math.atan2(z, x) / (PI * 2) + 1) * 8) % 1, k = (R > 0.72 && a < 0.4) || (R < 0.72 && R > 0.6) ? S : A; for (let e = 0; e < 4; e++) { c.push(k.r, k.g, k.b); rm.push(0.38, 0, 0, 0); } q.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('aRM', new THREE.Float32BufferAttribute(rm, 4)); g.setIndex(q); return g;
}
export function chips(b, x, z, n, r, y = 0, h = 0.24) {
  const C = ['#9c1426', '#0d5f48', '#16181b', '#c08a2c', '#1f3566']; for (let i = 0; i < n; i++) { const g = chipGeo(r, h * 0.985, C[(b.r() * 5) | 0]); g.applyMatrix4(M4(x + (b.r() - 0.5) * 0.09, y + i * h, z + (b.r() - 0.5) * 0.09, b.r() * 6)); g.applyMatrix4(b.M); (b.parts.paint ||= []).push(g); } b.post(r, n * h, x, y, z, 'card', 16);
}
export function planter(b, x, z, w, d, ry, hh = 0.9, palm = 0) {
  b.at(x, 0, z, ry, () => {
    b.put('limestone', chamferBox(w, 0.62, d, 0.03), M4(0, 0.31, 0)); b.put('brass', chamferBox(w + 0.05, 0.05, d + 0.05, 0.015), M4(0, 0.1, 0)); b.put('terrazzo', chamferBox(w + 0.1, 0.07, d + 0.1, 0.02), M4(0, 0.63, 0));
    b.put('pebbleD', panel(d - 0.14, w - 0.14, 0.05), M4((w - 0.14) / 2, 0.668, 0, H, -H), { uv: 'm' });
    if (hh) b.hedge(w - 0.34, hh, d - 0.34, 0, 0.62, 0); if (palm) palmTree(b, 0, 0.6, 0, palm); b.solid(w, 0.66 + hh * 0.96, d, 0, 0, 0, 0, hh ? 'soft' : 'stone'); b.lamp(0, 0.3, d / 2 + 0.25, '#ffcf8a', 0.18, 0);
  });
}
export function palmTree(b, x, y, z, h) {
  const r = b.r, lean = (r() - 0.5) * 0.5, lz = (r() - 0.5) * 0.4; const top = [x + lean, y + h, z + lz];
  const g = tube([[x, y, z], [x + lean * 0.25, y + h * 0.4, z + lz * 0.2], [x + lean * 0.7, y + h * 0.8, z + lz * 0.7], top], 0.12, 22, 9); const p = g.attributes.position; void p; b.put('walnut', g);
  for (let i = 1; i < 16; i++) { const t = i / 16; b.put('walnut', lathe([[0.125, 0], [0.155, 0.05], [0.12, 0.08]], 9), M4(x + lean * t * t * (1.6 - 0.6 * t), y + h * t, z + lz * t * t * (1.6 - 0.6 * t)), { uv: 'm' }); }
  const P = [], N = []; const n = 13;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * PI * 2 + r() * 0.4, up = 0.55 + r() * 0.6, L = 1.7 + r() * 0.6, ca = Math.cos(a), sa = Math.sin(a); const at = (t) => [top[0] + ca * L * t, top[1] + up * t * 1.2 - 1.75 * t * t, top[2] + sa * L * t];
    for (let k = 1; k < 24; k++) { const t = k / 24, c = at(t), c2 = at(t + 0.035), w = 0.52 * Math.sin(Math.min(1, t * 1.25 + 0.12) * PI * 0.92) + 0.05; for (const s of [-1, 1]) { const tip = [c[0] - sa * s * w + ca * w * 0.5, c[1] - w * 0.42, c[2] + ca * s * w + sa * w * 0.5]; P.push(...c, ...c2, ...tip); const ux = c2[0] - c[0], uy = c2[1] - c[1], uz = c2[2] - c[2], vx = tip[0] - c[0], vy = tip[1] - c[1], vz = tip[2] - c[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) * (ny < 0 ? -1 : 1); nx /= l; ny /= l; nz /= l; for (let q = 0; q < 3; q++) N.push(nx, ny, nz); } }
  }
  const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); f.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); f.setIndex(P.map((_, i) => i).slice(0, P.length / 3)); b.put('frond', f, null, { color: '#2f5a24', rm: [0.55, 0, 0, 0] });
}
export function booth(b, x, z, ry, w = 3.2) { // tufted leather sofa; the back is high enough to crouch behind
  b.at(x, 0, z, ry, () => {
    b.put('walnut', chamferBox(w, 0.16, 1.05, 0.03), M4(0, 0.08, 0)); b.put('leather', chamferBox(w - 0.3, 0.34, 0.78, 0.08), M4(0, 0.33, 0.1)); b.put('leather', chamferBox(w, 1.02, 0.2, 0.07), M4(0, 0.67, -0.42));
    b.put('leatherD', panel(w - 0.36, 0.66, 0.035), M4(0, 0.5, -0.315), { uv: 'm' }); for (const s of [-1, 1]) b.put('leather', chamferBox(0.2, 0.62, 1.0, 0.07), M4(s * (w / 2 - 0.1), 0.46, 0.02)); b.put('brass', chamferBox(w + 0.03, 0.035, 0.24, 0.01), M4(0, 1.195, -0.42));
    b.solid(w, 1.2, 0.26, 0, 0, -0.42, 0, 'soft'); b.solid(w, 0.52, 0.8, 0, 0, 0.1, 0, 'soft');
  });
}
export function bar(b, x, z, s, name = s < 0 ? 'HIGH TIDE' : 'LAST CALL', neon) {
  const T = neon ? { neon } : TEAM[s < 0 ? 0 : 1];
  b.at(x, 0, z, 0, () => {
    const W = 5.4, D = 3.4, wall = (w, px, pz, ry) => b.at(px, 0, pz, ry, () => {
      b.put('walnut', chamferBox(w, 0.98, 0.3, 0.02), M4(0, 0.55, 0)); b.put('gunmetal', chamferBox(w, 0.1, 0.24, 0.01), M4(0, 0.05, 0)); b.put('terrazzo', chamferBox(w + 0.24, 0.07, 0.62, 0.025), M4(0, 1.075, 0)); b.put('brass', chamferBox(w + 0.26, 0.03, 0.64, 0.01), M4(0, 1.03, 0));
      for (let i = 0, n = Math.round(w / 0.62); i < n; i++) b.put('reliefD', panel(0.5, 0.72, 0.06), M4(-w / 2 + (i + 0.5) * (w / n), 0.2, 0.152), { uv: 'm' }); b.put('brass', cyl(0.022, w, 8, 0.004), M4(-w / 2, 0.2, 0.34, 0, 0, -H)); b.solid(w, 1.11, 0.5, 0, 0, 0, 0, 'wood');
    });
    wall(W, 0, -D / 2 + 0.25, PI); wall(D - 1.0, -W / 2 + 0.25, 0, -H); wall(D - 1.0, W / 2 - 0.25, 0, H); wall(1.5, -W / 2 + 0.75, D / 2 - 0.25, 0); wall(1.5, W / 2 - 0.75, D / 2 - 0.25, 0);
    for (const px of [-W / 2 + 0.25, W / 2 - 0.25]) for (const pz of [-D / 2 + 0.25, D / 2 - 0.25]) { b.put('brass', cyl(0.07, 1.95, 14, 0.01), M4(px, 1.1, pz)); b.solid(0.16, 1.95, 0.16, px, 1.1, pz, 0, 'metal'); }
    b.put('walnut', chamferBox(W + 0.9, 0.26, D + 0.9, 0.05), M4(0, 3.18, 0)); b.put('brass', chamferBox(W + 0.98, 0.07, D + 0.98, 0.02), M4(0, 3.1, 0)); b.paint(chamferBox(W + 0.3, 0.05, D + 0.3, 0.02), M4(0, 3.045, 0), '#ffd79a', 0.6, 0, 1.0); b.solid(W + 0.9, 0.32, D + 0.9, 0, 3.02, 0, 0, 'wood');
    b.put('walnut', chamferBox(2.0, 2.9, 0.5, 0.03), M4(0, 1.5, 0)); b.solid(2.0, 3.0, 0.56, 0, 0, 0, 0, 'wood');
    for (const f of [-1, 1]) for (let k = 0; k < 3; k++) { const y = 1.12 + k * 0.52; b.paint(chamferBox(1.86, 0.44, 0.02, 0.005), M4(0, y + 0.27, f * 0.246), '#ffb561', 0.5, 0, 0.9); b.put('brass', chamferBox(1.94, 0.03, 0.2, 0.008), M4(0, y, f * 0.33)); for (let i = 0; i < 12; i++) { const c = ['#2c5b3a', '#7a2f14', '#c98b2b', '#e8dcc0', '#5b1022', '#1f4c66'][(b.r() * 6) | 0], hh = 0.26 + b.r() * 0.1; b.paint(lathe([[0, 0], [0.036, 0], [0.038, 0.02], [0.038, hh * 0.58], [0.014, hh * 0.76], [0.013, hh], [0, hh]], 9), M4(-0.84 + i * 0.152, y + 0.016, f * 0.34), c, 0.08, 0, 0.12); } }
    b.sign(name, 3.6, 0.82, 0, 3.78, -D / 2 - 0.35, PI, { color: T.neon }); b.sign(name, 3.6, 0.82, 0, 3.78, D / 2 + 0.35, 0, { color: T.neon });
    for (const px of [-1.9, 1.9]) for (const f of [-1, 1]) b.put('gunmetal', chamferBox(0.05, 0.62, 0.05, 0.01), M4(px * 0.85, 3.5, f * (D / 2 + 0.3))); b.lamp(0, 2.7, -1.1, '#ffb866', 2.2, 0.8); b.lamp(0, 2.7, 1.1, '#ffb866', 2.2, 0.8); b.lamp(0, 3.8, -2.6, T.neon, 1.7, 1); b.lamp(0, 3.8, 2.6, T.neon, 1.2, 1);
    for (let i = 0; i < 5; i++) b.at(-2.0 + i * 1.0, 0, -D / 2 - 0.62, 0, () => { b.put('brass', lathe([[0, 0], [0.17, 0], [0.17, 0.02], [0.03, 0.05], [0.025, 0.66], [0.1, 0.7]], 14), null, { uv: 'm' }); b.put('leather', cyl(0.18, 0.1, 18, 0.035), M4(0, 0.68, 0)); });
  });
}
function cabana(b, x, z, s) {
  b.at(x, 0, z, 0, () => {
    const W = 3.4, D = 2.8; for (const a of [-1, 1]) for (const c of [-1, 1]) { b.put('brass', cyl(0.045, 2.6, 10, 0.01), M4(a * W / 2, 0, c * D / 2)); b.solid(0.12, 2.6, 0.12, a * W / 2, 0, c * D / 2, 0, 'metal'); }
    const cloth = (g, m, c) => b.put('cloth', g, m, { color: c, rm: [0.92, 0, 0, 0] }); const T = s > 0 ? '#8a1c2c' : s < 0 ? '#0f5a46' : '#b98a3c';
    const roof = panel(W + 0.2, D + 0.2, 0.2), p = roof.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / (W + 0.2) * 2, v = (p.getY(i) / (D + 0.2)) * 2 - 1; p.setZ(i, 0.42 * (1 - Math.max(Math.abs(u), Math.abs(v))) - 0.05 * Math.sin(u * 9) * Math.abs(v)); } roof.computeVertexNormals(); cloth(roof, M4(0, 2.58, D / 2 + 0.1, 0, -H), '#e9dcc0');
    for (const a of [-1, 1]) { const g = panel(0.95, 2.45, 0.055), q = g.attributes.position; for (let i = 0; i < q.count; i++) { const t = 1 - q.getY(i) / 2.45, pinch = 1 - 0.55 * Math.exp(-(((t - 0.62) * 4.2) ** 2)); q.setX(i, q.getX(i) * pinch); q.setZ(i, 0.07 * Math.sin((q.getX(i) / pinch) * 26) * (0.5 + t * 0.5)); } g.computeVertexNormals(); cloth(g, M4(a * W / 2, 0.1, D / 2 - 0.5, H), T); }
    b.put('walnut', chamferBox(2.5, 0.22, 1.7, 0.04), M4(0, 0.13, 0.2)); cloth(chamferBox(2.4, 0.26, 1.6, 0.1), M4(0, 0.36, 0.2), '#eadfca'); for (const a of [-0.7, 0, 0.7]) cloth(chamferBox(0.62, 0.42, 0.2, 0.09), M4(a, 0.66, 0.88, 0, -0.3), a ? T : '#c7963f'); b.solid(2.5, 0.5, 1.7, 0, 0, 0.2, 0, 'soft'); b.solid(W, 0.08, D, 0, 2.58, 0, 0, 'soft'); b.lamp(0, 2.2, 0, '#ffc77d', 0.7, 0.4);
  });
}
function lounger(b, x, z, ry) { b.at(x, 0, z, ry, () => { b.put('walnut', chamferBox(0.72, 0.08, 1.9, 0.02), M4(0, 0.28, 0)); const c = (g, m) => b.put('cloth', g, m, { color: '#eadfca', rm: [0.95, 0, 0, 0] }); c(chamferBox(0.66, 0.12, 1.25, 0.05), M4(0, 0.38, 0.3)); c(chamferBox(0.66, 0.12, 0.8, 0.05), M4(0, 0.56, -0.62, 0, 0.6)); for (const s of [-1, 1]) for (const t of [-1, 1]) b.put('brass', cyl(0.025, 0.26, 8, 0.004), M4(s * 0.3, 0, t * 0.8)); b.solid(0.72, 0.44, 1.9, 0, 0, 0, 0, 'soft'); }); }

function colossus(b, x, z) { // the giant slot machine in the middle; reels and lever move, so world.js adds those
  b.at(x, 0, z, 0, () => {
    const oct = (r) => Array.from({ length: 8 }, (_, i) => { const a = ((i + 0.5) / 8) * PI * 2; return [Math.cos(a) * r, Math.sin(a) * r]; });
    for (const [r, h] of [[4.5, 0.26], [3.7, 0.52]]) { b.put('terrazzo', extrude(oct(r), h, 0.03), M4(0, h / 2, 0, 0, H)); b.put('brass', extrude(oct(r + 0.012), 0.05, 0.005), M4(0, h - 0.07, 0, 0, H)); b.tris(new THREE.CylinderGeometry(r, r, h, 8, 1, false, PI / 8), M4(0, h / 2, 0), 'stone'); }
    b.at(0, 0.52, 0, 0, () => {
      const LQ = '#0a1512'; b.put('brass', chamferBox(2.7, 0.3, 5.0, 0.06), M4(0, 0.15, 0)); b.paint(chamferBox(2.3, 1.9, 4.6, 0.05), M4(0, 1.2, 0), LQ, 0.14);
      for (const s of [-1, 1]) { for (const pz of [-1.5, 0, 1.5]) b.put('reliefD', panel(1.3, 1.3, 0.04), M4(s * 1.153, 0.5, pz, s * H), { uv: 'm' }); b.at(s * 1.2, 1.98, 0, 0, () => b.put('brass', chamferBox(0.62, 0.12, 4.7, 0.05), M4(0, 0.1, 0))); }
      for (const s of [-1, 1]) for (const e of [-1, 1]) b.put('brass', cyl(0.13, 3.3, 20, 0.03), M4(s * 1.05, 2.1, e * 2.2)); for (const e of [-1, 1]) b.paint(chamferBox(2.1, 3.3, 0.5, 0.05), M4(0, 3.75, e * 2.05), LQ, 0.14); for (const e of [-0.6, 0.6]) b.put('brass', chamferBox(2.36, 3.2, 0.12, 0.03), M4(0, 3.75, e));
      b.put('brass', chamferBox(2.6, 0.3, 4.9, 0.06), M4(0, 5.4, 0)); let y = 5.55; for (const [w, h, d] of [[2.3, 0.75, 4.3], [1.9, 0.42, 3.3], [1.4, 0.42, 2.2], [0.9, 0.42, 1.2]]) { b.paint(chamferBox(w, h, d, 0.04), M4(0, y + h / 2, 0), LQ, 0.14); b.put('brass', chamferBox(w + 0.1, 0.07, d + 0.1, 0.02), M4(0, y + h, 0)); y += h; }
      b.put('brass', cyl(0.05, 1.5, 12, 0.01), M4(0, y, 0)); b.paint(new THREE.SphereGeometry(0.17, 18, 12), M4(0, y + 1.55, 0), '#ffd27a', 0.3, 0, 3.5);
      for (const s of [-1, 1]) { b.sign('JACKPOT', 3.7, 0.62, s * 1.19, 5.93, 0, s * H, { color: '#ffb52e' }); for (let i = 0; i < 26; i++) { b.bulb(s * 1.36, 5.4, -2.3 + i * 0.184, '#ffc670', 0.055, i / 4); b.bulb(s * 1.36, 0.68 + 1.42, -2.3 + i * 0.184, '#ffc670', 0.045, i / 4); } for (let i = 0; i < 17; i++) for (const e of [-1, 1]) b.bulb(s * 1.19, 2.25 + i * 0.184, e * 2.2, '#ffc670', 0.05, i / 4); }
      for (const s of [-1, 1]) { b.put('brass', extrude([[-1.0, 0], [1.0, 0], [1.2, 0.3], [-1.2, 0.3]], 0.5, 0.03), M4(s * 1.42, 0.3, 0, H)); for (let i = 0; i < 46; i++) b.paint(cyl(0.085, 0.02, 14, 0.005), M4(s * (1.42 + (b.r() - 0.5) * 0.36), 0.6 + b.r() * 0.13, (b.r() - 0.5) * 2.0, b.r() * 6, (b.r() - 0.5) * 1.1), GOLD, 0.22, 1); }
      b.solid(2.6, 8.0, 5.0, 0, 0, 0, 0, 'metal'); b.lamp(2.5, 3.4, 0, '#ffb650', 4.2, 1); b.lamp(-2.5, 3.4, 0, '#ffb650', 4.2, 1); b.lamp(0, 9.2, 0, '#ffd27a', 1.6, 1.2);
    });
  });
}

function elevatorHouse(b, s) {
  const T = TEAM[s < 0 ? 0 : 1];
  b.at(s * 31.6, 0, 0, -s * H, () => { // local +z faces the plaza
    const W = 14, h = 4.7; b.put('limestone', chamferBox(W, h, 4.2, 0.04), M4(0, h / 2, 0)); b.solid(W, h, 4.2); b.put('terrazzo', chamferBox(W + 0.24, 0.5, 4.44, 0.04), M4(0, 0.25, 0));
    b.put('brass', chamferBox(W + 0.3, 0.12, 4.5, 0.03), M4(0, h - 0.5, 0)); for (const [w, y, dd] of [[W + 0.36, h, 4.56], [W - 3, h + 0.34, 3.9], [W - 7, h + 0.68, 3.2]]) b.put('limestone', chamferBox(w, 0.36, dd, 0.04), M4(0, y + 0.1, 0));
    for (const px of [-5.2, 5.2]) { b.put('reliefD', panel(2.4, 3.2, 0.045), M4(px, 0.62, 2.112), { uv: 'm' }); for (const e of [-1, 1]) b.put('brass', chamferBox(0.09, 3.3, 0.1, 0.02), M4(px + e * 1.25, 2.2, 2.13)); }
    for (const px of [-1.75, 1.75]) { b.put('gunmetal', chamferBox(2.5, 3.3, 0.14, 0.03), M4(px, 1.75, 2.1)); for (const e of [-1, 1]) b.put('brass', chamferBox(1.02, 2.9, 0.09, 0.02), M4(px + e * 0.54, 1.52, 2.17)); for (let i = 0; i < 6; i++) for (const e of [-1, 1]) b.paint(chamferBox(0.035, 2.3 - i * 0.3, 0.03, 0.008), M4(px + e * (0.12 + i * 0.16), 1.3 + 0.0, 2.225), T.deep, 0.2); b.paint(chamferBox(0.7, 0.18, 0.04, 0.01), M4(px, 3.22, 2.2), '#ffcf8a', 0.4, 0, 2.2); }
    for (const px of [-3.4, 0, 3.4]) { b.put('limestone', lathe(ring(0.26, 0.5, 3.7, 0.24), 60, { flute: 12, depth: 0.1 }), M4(px, 0, 2.2), { uv: 'm' }); b.put('brass', lathe([[0.24, 3.6], [0.34, 3.72], [0.34, 3.85], [0.42, 3.95], [0.42, 4.05]], 24), M4(px, 0, 2.2), { uv: 'm' }); }
    b.sign(T.name.toUpperCase(), 5.4, 1.15, 0, 5.75, 1.7, 0, { color: T.neon }); b.lamp(0, 5.6, 2.6, T.neon, 3.2, 1.3); for (const px of [-5.2, 0, 5.2]) b.lamp(px, 3.6, 2.9, '#ffcf8a', 1.0, 0.5);
    b.put('carpet', chamferBox(6.4, 0.02, 3.6, 0.004), M4(0, 0.012, 4.1)); for (const px of [-3.24, 3.24]) b.put('brass', chamferBox(0.06, 0.025, 3.6, 0.005), M4(px, 0.014, 4.1));
  });
}

function hall(b) {
  const X = 22, z0 = -24.8, z1 = -14, mid = (z0 + z1) / 2, sk = { x: 3.1, z0: -20.6, z1: -16.2 };
  const slab = (x0, x1, a, c) => { const w = x1 - x0, d = c - a; b.put('limestone', chamferBox(w, 0.35, d, 0.02), M4((x0 + x1) / 2, DECK - 0.175, (a + c) / 2)); b.solid(w, 0.35, d, (x0 + x1) / 2, DECK - 0.35, (a + c) / 2); };
  slab(-X, -sk.x, z0, z1); slab(sk.x, X, z0, z1); slab(-sk.x, sk.x, z0, sk.z0); slab(-sk.x, sk.x, sk.z1, z1);
  for (const [w, d, x, z] of [[2 * sk.x + 0.3, 0.16, 0, sk.z0], [2 * sk.x + 0.3, 0.16, 0, sk.z1], [0.16, sk.z1 - sk.z0, -sk.x, (sk.z0 + sk.z1) / 2], [0.16, sk.z1 - sk.z0, sk.x, (sk.z0 + sk.z1) / 2]]) { b.put('brass', chamferBox(w, 0.62, d, 0.02), M4(x, DECK - 0.13, z)); b.paint(chamferBox(w * 0.98, 0.05, d * 1.25, 0.01), M4(x, DECK - 0.4, z), '#ffcf8a', 0.5, 0, 1.6); }
  // deck floor: walnut boards over the stone, underside: plaster coffers and light coves
  for (const [x0, x1, a, c] of [[-X + 0.1, -sk.x - 0.1, z0 + 0.3, z1 - 0.35], [sk.x + 0.1, X - 0.1, z0 + 0.3, z1 - 0.35], [-sk.x, sk.x, z0 + 0.3, sk.z0 - 0.1], [-sk.x, sk.x, sk.z1 + 0.1, z1 - 0.35]]) b.put('walnut', chamferBox(x1 - x0, 0.02, c - a, 0.004), M4((x0 + x1) / 2, DECK + 0.006, (a + c) / 2));
  for (let i = 0; i <= 8; i++) { const x = -X + 0.3 + i * (2 * X - 0.6) / 8; if (Math.abs(x) > sk.x) b.put('brass', chamferBox(0.22, 0.2, z1 - z0 - 0.2, 0.03), M4(x, DECK - 0.44, mid)); }
  for (const z of [-23.6, -15.4]) for (const s of [-1, 1]) { b.put('plaster', chamferBox(18.4, 0.18, 0.5, 0.04), M4(s * 12.6, DECK - 0.44, z)); b.paint(chamferBox(18.2, 0.04, 0.12, 0.01), M4(s * 12.6, DECK - 0.55, z), '#ffd49a', 0.6, 0, 1.7); }
  b.put('brass', chamferBox(2 * X + 0.3, 0.2, 0.14, 0.03), M4(0, DECK - 0.1, z1 + 0.05)); b.paint(chamferBox(2 * X, 0.05, 0.06, 0.01), M4(0, DECK - 0.27, z1 + 0.09), '#ffc06a', 0.5, 0, 2.2); for (let i = 0; i < 118; i++) b.bulb(-21.9 + i * 0.3743, DECK - 0.1, z1 + 0.16, '#ffc670', 0.035, i / 3);
  // back wall with lacquer relief, end walls with doorways
  b.put('plaster', chamferBox(2 * X, DECK - 0.35, 0.4, 0.01), M4(0, (DECK - 0.35) / 2, z0 + 0.1)); b.solid(2 * X, DECK, 0.5, 0, 0, z0 + 0.05); b.put('walnut', chamferBox(2 * X, 0.9, 0.08, 0.01), M4(0, 0.45, z0 + 0.34)); b.put('brass', chamferBox(2 * X, 0.05, 0.12, 0.01), M4(0, 0.93, z0 + 0.35));
  for (let i = 0; i < 9; i++) { const x = -19.2 + i * 4.8; if (Math.abs(x) < 4) continue; b.put('reliefD', panel(2.6, 2.4, 0.05), M4(x, 1.12, z0 + 0.31), { uv: 'm' }); for (const e of [-1, 1]) b.put('brass', chamferBox(0.07, 2.5, 0.08, 0.02), M4(x + e * 1.34, 2.32, z0 + 0.35)); b.lamp(x, 2.9, z0 + 0.9, '#ffbe73', 0.7, 0.2); }
  for (const s of [-1, 1]) { for (const [a, c] of [[z0, -21.4], [-17.2, z1]]) { b.put('limestone', chamferBox(0.5, DECK - 0.35, c - a, 0.03), M4(s * (X - 0.25), (DECK - 0.35) / 2, (a + c) / 2)); b.solid(0.5, DECK - 0.35, c - a, s * (X - 0.25), 0, (a + c) / 2); } b.put('brass', chamferBox(0.56, 0.18, 4.3, 0.03), M4(s * (X - 0.25), 3.1, -19.3)); b.put('limestone', chamferBox(0.5, 0.7, 4.2, 0.03), M4(s * (X - 0.25), 3.52, -19.3)); b.solid(0.5, 0.8, 4.2, s * (X - 0.25), 3.05, -19.3); }
  for (const x of [4.6, 9.9, 15.2, 20.6]) for (const s of [-1, 1]) { column(b, s * x, z1 - 0.55, 0, DECK - 0.35); b.lamp(s * x, 3.3, z1 + 0.35, '#ffc27a', 0.9, 0.4); }
  b.put('carpet', chamferBox(2 * X - 1, 0.02, z1 - z0 - 1.6, 0.004), M4(0, 0.006, mid - 0.4));
  for (const x of [7.4, 13, 18]) for (const s of [-1, 1]) { cabinetRow(b, s * x, -19.4, 5); b.lamp(s * x + 1.4 * s, 2.0, -19.4, ['#ffa14a', '#54e8c0', '#ff6b72'][x > 14 ? 2 : x > 9 ? 1 : 0], 0.7, 0.25); b.lamp(s * x - 2.7 * s, 3.3, -19.4, '#ffc987', 1.3, 0.3); }
  // cashier's cage
  b.at(0, 0, -22.9, 0, () => { b.put('walnut', chamferBox(8, 1.02, 0.5, 0.03), M4(0, 0.51, 0)); b.put('terrazzo', chamferBox(8.2, 0.07, 0.72, 0.02), M4(0, 1.05, 0)); b.solid(8.1, 1.1, 0.6, 0, 0, 0, 0, 'wood'); for (let i = 0; i < 6; i++) b.put('reliefD', panel(1.1, 0.78, 0.04), M4(-3.35 + i * 1.34, 0.12, 0.255), { uv: 'm' }); for (let i = 0; i <= 40; i++) b.put('brass', cyl(0.014, 1.5, 6, 0.003), M4(-4 + i * 0.2, 1.08, 0)); b.put('brass', chamferBox(8.2, 0.14, 0.16, 0.03), M4(0, 2.62, 0)); for (const x of [-4, -1.35, 1.35, 4]) b.put('brass', cyl(0.05, 1.55, 12, 0.01), M4(x, 1.08, 0)); b.solid(8.1, 1.65, 0.1, 0, 1.08, 0, 0, 'metal'); b.sign('CASHIER', 2.8, 0.5, 0, 3.02, 0.12, 0, { color: '#ffc862' }); b.lamp(0, 2.6, 0.9, '#ffc27a', 1.4, 0.3); });
  chips(b, -1.75, -17.3, 4, 1.05); chips(b, 0.35, -18.9, 8, 1.05); chips(b, 2.0, -17.3, 12, 1.0);
  // deck furniture, balustrade and the big sign
  const rail = (x0, x1) => { const w = x1 - x0, x = (x0 + x1) / 2, z = z1 - 0.12; b.put('terrazzo', chamferBox(w, 0.22, 0.26, 0.02), M4(x, DECK + 0.11, z)); b.put('glass', chamferBox(w - 0.1, 0.78, 0.03, 0.004), M4(x, DECK + 0.61, z)); b.put('brass', chamferBox(w, 0.06, 0.1, 0.02), M4(x, DECK + 1.03, z)); for (let i = 0, n = Math.max(1, Math.round(w / 1.8)); i <= n; i++) b.put('brass', chamferBox(0.06, 0.84, 0.08, 0.015), M4(x0 + 0.04 + (i / n) * (w - 0.08), DECK + 0.62, z)); b.solid(w, 1.06, 0.14, x, DECK, z, 0, 'glass'); };
  rail(-X, -19.2); rail(-14.4, -2.2); rail(2.2, 14.4); rail(19.2, X); for (const s of [-1, 1]) b.at(s * X, 0, 0, 0, () => { b.put('terrazzo', chamferBox(0.26, 0.9, 7.6, 0.03), M4(-s * 0.13, DECK + 0.45, -17.9)); b.put('brass', chamferBox(0.32, 0.06, 7.66, 0.02), M4(-s * 0.13, DECK + 0.92, -17.9)); b.solid(0.26, 0.95, 7.6, -s * 0.13, DECK, -17.9); });
  b.at(0, DECK, 0, 0, () => { for (const s of [-1, 1]) { booth(b, s * 9.5, -21.6, 0, 3.4); booth(b, s * 13.2, -18.2, s * H, 3.0); chips(b, s * 18.4, -21.3, 5, 0.95); } b.box('limestone', 2.4, 0.95, 0.7, -6.4, 0, -16.4); b.box('limestone', 2.4, 0.95, 0.7, 6.4, 0, -16.4); for (const s of [-1, 1]) b.hedge(2.1, 0.5, 0.42, s * 6.4, 0.92, -16.4, 170); });
  b.put('limestone', chamferBox(2 * X, 1.3, 0.4, 0.03), M4(0, DECK + 0.65, z0 + 0.1)); b.solid(2 * X, 1.3, 0.4, 0, DECK, z0 + 0.1); b.put('brass', chamferBox(2 * X + 0.1, 0.08, 0.5, 0.02), M4(0, DECK + 1.32, z0 + 0.1));
  for (let i = 0; i < 8; i++) { const x = -10.5 + i * 3; b.put('gunmetal', chamferBox(0.12, 6.4, 0.12, 0.02), M4(x, DECK + 4.4, z0 - 0.5)); b.put('gunmetal', chamferBox(0.08, 5.6, 0.08, 0.02), M4(x, DECK + 3.7, z0 - 1.6, 0, 0.36)); } for (const y of [1.9, 4.2, 6.9]) b.put('gunmetal', chamferBox(22, 0.12, 0.12, 0.02), M4(0, DECK + y, z0 - 0.5));
  b.sign('REEL RECOIL', 21, 4.6, 0, DECK + 4.7, z0 - 0.3, 0, { color: '#ffb43c', main: true }); for (let i = 0; i < 74; i++) { b.bulb(-11 + i * 0.3014, DECK + 7.25, z0 - 0.3, '#ffcf80', 0.07, i / 4); b.bulb(-11 + i * 0.3014, DECK + 2.1, z0 - 0.3, '#ffcf80', 0.07, i / 4); }
  for (const x of [-8, -2.7, 2.7, 8]) b.lamp(x, DECK + 4.5, z0 + 1.2, '#ffa63a', 3.6, 1.5);
  // stairs at both ends
  for (const s of [-1, 1]) { const run = 7.6, w = 3.0, n = 20, zc = z0 + 0.3 + w / 2; b.at(s * (X + run), 0, zc, -s * H, () => { for (let i = 0; i < n; i++) { const hh = (i + 1) * DECK / n; b.put('terrazzo', chamferBox(w, hh, run / n + 0.03, 0.015), M4(0, hh / 2, (i + 0.5) * run / n)); b.put('brass', chamferBox(w - 0.1, 0.02, 0.03, 0.004), M4(0, hh + 0.002, i * run / n + 0.03)); } b.ramp(w, run, DECK, 0, 0.02, 0, 0); });
    b.at(s * (X + run / 2), 0, z0 + 0.3 + w + 0.12, 0, () => { const L = Math.hypot(run, DECK), a = Math.atan2(DECK, run); b.put('limestone', extrude(s > 0 ? [[-run / 2, 0], [run / 2, 0], [run / 2, 0.85], [-run / 2, DECK + 0.85]] : [[-run / 2, 0], [run / 2, 0], [run / 2, DECK + 0.85], [-run / 2, 0.85]], 0.24, 0.02)); b.put('brass', chamferBox(L, 0.07, 0.32, 0.02), M4(0, DECK / 2 + 0.88, 0, 0, 0, -s * a)); const g = extrude(s > 0 ? [[-run / 2, 0], [run / 2, 0], [run / 2, 0.88], [-run / 2, DECK + 0.88]] : [[-run / 2, 0], [run / 2, 0], [run / 2, DECK + 0.88], [-run / 2, 0.88]], 0.24); b.tris(g, null, 'stone'); }); b.lamp(s * (X + 4), 3.6, -21, '#ffcf8a', 1.2, 0.4); }
}

function perimeter(b) {
  const X = 34, Z = 25, run = (len, x, z, ry) => b.at(x, 0, z, ry, () => { b.put('limestone', chamferBox(len, 0.5, 0.5, 0.03), M4(0, 0.25, 0)); b.put('terrazzo', chamferBox(len, 0.07, 0.6, 0.02), M4(0, 0.53, 0)); b.put('glass', chamferBox(len, 0.72, 0.03, 0.004), M4(0, 0.93, 0)); b.put('brass', chamferBox(len, 0.06, 0.12, 0.02), M4(0, 1.32, 0)); const n = Math.round(len / 2); for (let i = 0; i <= n; i++) b.put('brass', chamferBox(0.07, 0.78, 0.09, 0.015), M4(-len / 2 + (i / n) * len, 0.94, 0)); b.solid(len, 1.36, 0.4); });
  run(2 * X, 0, Z, 0); run(2 * Z, -X, 0, H); run(2 * Z, X, 0, H); for (const s of [-1, 1]) run(12, s * 28, -Z, 0);
  for (const s of [-1, 1]) for (const t of [-1, 1]) b.at(s * X, 0, t * Z, 0, () => { b.put('limestone', chamferBox(1.1, 2.0, 1.1, 0.05), M4(0, 1.0, 0)); b.put('brass', chamferBox(1.2, 0.1, 1.2, 0.03), M4(0, 2.02, 0)); b.paint(new THREE.SphereGeometry(0.34, 24, 16), M4(0, 2.4, 0), '#ffe0ae', 0.4, 0, 2.6); b.solid(1.1, 2, 1.1); b.lamp(-s * 0.4, 2.5, -t * 0.4, '#ffd49a', 2.0, 0.9); });
}

function rooftopPlant(b) { // service machinery and the water tower, so it still reads as a real roof
  for (const s of [-1, 1]) {
    b.at(s * 31.2, 0, -13.2, 0, () => { b.put('gunmetal', chamferBox(2.6, 1.9, 3.6, 0.05), M4(0, 1.05, 0)); b.solid(2.6, 2.0, 3.6, 0, 0, 0, 0, 'metal'); for (const z of [-0.9, 0.9]) { b.put('gunmetal', cyl(0.72, 0.14, 28, 0.03), M4(0, 2.0, z)); b.paint(cyl(0.6, 0.02, 24, 0.004), M4(0, 2.14, z), '#08090a', 0.7); for (let i = 0; i < 6; i++) b.put('brass', chamferBox(1.2, 0.02, 0.05, 0.004), M4(0, 2.17, z, (i / 6) * PI)); } for (let i = 0; i < 9; i++) for (const e of [-1, 1]) b.paint(chamferBox(0.03, 0.07, 3.2, 0.01), M4(e * 1.31, 0.5 + i * 0.16, 0, 0, 0, e * 0.5), '#2b2e31', 0.5, 0.8); });
    b.box('gunmetal', 1.7, 1.15, 1.1, s * 25.6, 0, 20.4, { ry: s * 0.25, solid: 'metal', r: 0.04 }); b.at(s * 25.6, 1.15, 20.4, s * 0.4, () => { b.box('gunmetal', 1.0, 0.72, 0.9, 0.1, 0, 0, { solid: 'metal', r: 0.04 }); });
  }
}

export function buildArena() {
  const b = new Builder(), P = POOL;
  // ground
  const slab = (mat, x0, x1, z0, z1, y = 0, t = 0.4) => { const w = x1 - x0, d = z1 - z0; b.put(mat, new THREE.PlaneGeometry(w, d).rotateX(-H), M4((x0 + x1) / 2, y, (z0 + z1) / 2)); b.solid(w, t, d, (x0 + x1) / 2, y - t, (z0 + z1) / 2, 0, 'stone'); };
  slab('floor', -34, 34, -25, 11.4); slab('terrazzo', -34, P.x0, 11.4, 25); slab('terrazzo', P.x1, 34, 11.4, 25); slab('terrazzo', P.x0, P.x1, 11.4, P.z0); slab('terrazzo', P.x0, P.x1, P.z1, 25);
  b.put('brass', chamferBox(68, 0.02, 0.09, 0.004), M4(0, 0.004, 11.4));
  // pool
  b.put('mosaic', new THREE.PlaneGeometry(P.x1 - P.x0, P.z1 - P.z0).rotateX(-H), M4(0, P.floor, (P.z0 + P.z1) / 2)); b.solid(P.x1 - P.x0 + 1, 0.4, P.z1 - P.z0 + 1, 0, P.floor - 0.4, (P.z0 + P.z1) / 2);
  for (const [w, d, x, z] of [[P.x1 - P.x0 + 1, 0.5, 0, P.z0 - 0.02], [P.x1 - P.x0 + 1, 0.5, 0, P.z1 + 0.02], [0.5, P.z1 - P.z0, P.x0 - 0.02, (P.z0 + P.z1) / 2], [0.5, P.z1 - P.z0, P.x1 + 0.02, (P.z0 + P.z1) / 2]]) { b.put('limestone', chamferBox(w, 0.62, d, 0.05), M4(x, -0.27, z)); b.solid(w, 0.62, d, x, -0.58, z); }
  b.put('limestone', chamferBox(2.6, 0.16, P.z1 - P.z0 + 0.4, 0.03), M4(0, 0.02, (P.z0 + P.z1) / 2)); b.solid(2.6, 0.16, P.z1 - P.z0 + 0.4, 0, -0.06, (P.z0 + P.z1) / 2); for (const s of [-1, 1]) b.put('brass', chamferBox(0.06, 0.05, P.z1 - P.z0, 0.01), M4(s * 1.32, 0.05, (P.z0 + P.z1) / 2));
  for (const s of [-1, 1]) { die(b, s * 4.7, P.floor, 16.6, 1.5, s * 0.5, s > 0); die(b, s * 5.5, P.floor, 18.7, 1.15, s * 1.1, s < 0); for (const z of [14.6, 17.2, 19.8]) b.lamp(s * 6.4, 0.1, z, '#3fd2d8', 1.3, 0.25); }

  perimeter(b); hall(b); colossus(b, 0, -1.6); for (const s of [-1, 1]) elevatorHouse(b, s); rooftopPlant(b);
  for (const s of [-1, 1]) {
    // team side: planters and sofas shield the lifts from the plaza
    planter(b, s * 24.4, 0, 1.1, 5.4, 0, 0.62); booth(b, s * 22.6, 6.6, s * H, 3.4); booth(b, s * 22.6, -6.6, s * H, 3.4);
    // the card alley: two facing giants to wall jump between, up to the open part of the balcony
    giantCard(b, s * 18.5, -11.0, H, s < 0 ? 0 : 1, s < 0 ? 2 : 3); giantCard(b, s * 15.6, -11.0, H, s < 0 ? 2 : 3, s < 0 ? 0 : 1); giantCard(b, s * 14.6, 5.0, H + s * 0.42, s < 0 ? 4 : 5, s < 0 ? 5 : 4); giantCard(b, s * 6.6, 9.4, s * 0.3, s < 0 ? 1 : 0, s < 0 ? 3 : 2);
    rouletteTable(b, s * 10.4, -4.2, s * 0.12); blackjackTable(b, s * 9.6, 3.6, s > 0 ? H + 0.4 : -H - 0.4); blackjackTable(b, s * 19.0, 1.4, s > 0 ? H : -H); blackjackTable(b, s * 27.4, -12.5, s > 0 ? -H : H);
    chips(b, s * 9.4, -10.4, 6, 0.95); chips(b, s * 11.2, -9.6, 3, 0.85); chips(b, s * 21.6, -11.4, 5, 0.9); chips(b, s * 18.9, 10.0, 6, 1.0); chips(b, s * 17.1, 10.9, 3, 0.85);
    planter(b, s * 4.9, -10.6, 1.5, 1.5, 0, 0.5, 3.1); planter(b, s * 12.4, 12.4, 3.6, 1.0, 0, 0.75); planter(b, s * 11.2, 22.9, 1.5, 1.5, 0, 0.4, 3.4); planter(b, s * 28.6, 10.9, 1.4, 1.4, 0, 0.5, 3.3); planter(b, s * 6.9, 5.2, 1.2, 1.2, 0, 1.25);
    die(b, s * 25.6, 0, 11.9, 1.35, s * 0.4, s < 0); die(b, s * 13.0, 0, -0.6, 1.25, s * 0.7, s > 0); die(b, s * 28.4, 0, -17.2, 1.3, s * 0.9, s > 0);
    bar(b, s * 17.6, 17.4, s); cabana(b, s * 6.4, 23.0, s); lounger(b, s * 2.6, 22.9, s * 0.1); lounger(b, s * 30.8, 16.5, s * H); lounger(b, s * 30.8, 18.2, s * H); chips(b, s * 22.6, 21.9, 4, 0.9);
  }
  // festoon lights from the balcony to the pool
  const wire = (a, c, n, sag) => { const pts = []; for (let i = 0; i <= 14; i++) { const t = i / 14; pts.push([a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (c[2] - a[2]) * t]); } b.paint(tube(pts, 0.012, 28, 5), null, '#14110c', 0.7); for (let i = 1; i < n; i++) { const t = i / n; const y = a[1] + (c[1] - a[1]) * t - sag * 4 * t * (1 - t) - 0.09, x = a[0] + (c[0] - a[0]) * t, z = a[2] + (c[2] - a[2]) * t; b.bulb(x, y, z, '#ffc878', 0.06, -1); if (i % 5 === 2) b.lamp(x, y - 0.1, z, '#ffc070', 0.5, 0.25); } };
  for (const s of [-1, 1]) { const mast = (x, z, h) => { b.put('brass', cyl(0.07, h, 12, 0.02), M4(x, 0, z)); b.put('terrazzo', cyl(0.3, 0.3, 20, 0.04), M4(x, 0, z)); b.solid(0.2, h, 0.2, x, 0, z, 0, 'metal'); b.paint(new THREE.SphereGeometry(0.11, 16, 12), M4(x, h + 0.08, z), '#ffd796', 0.4, 0, 3); }; mast(s * 10.6, 12.6, 5.6); mast(s * 27.0, 8.6, 5.6); wire([s * 10.6, 5.6, 12.6], [s * 4.6, 5.3, -14.0], 22, 1.0); wire([s * 10.6, 5.6, 12.6], [s * 18, 5.3, -14.0], 24, 1.1); wire([s * 27.0, 5.6, 8.6], [s * 21, 5.3, -14.0], 20, 0.9); wire([s * 10.6, 5.6, 12.6], [s * 27.0, 5.6, 8.6], 16, 0.8); } wire([-10.6, 5.6, 12.6], [10.6, 5.6, 12.6], 20, 0.9);

  // gameplay points
  const spawns = [[], []], ffa = []; for (let t = 0; t < 2; t++) { const s = t ? 1 : -1; for (const z of [0, -3.2, 3.2, -6.4, 6.4]) spawns[t].push({ x: s * 27.6, y: 0, z, yaw: s > 0 ? H : -H }); }
  for (const [x, y, z] of [[-27.5, 0, 0], [27.5, 0, 0], [-30.6, 0, 22.4], [30.6, 0, 22.4], [-26, 0, -18.2], [26, 0, -18.2], [-10.3, 0, -16.2], [10.3, 0, -16.2], [0, 0, 22.6], [0, DECK, -23.2]]) ffa.push({ x, y, z, yaw: Math.atan2(x, z) });
  const pickups = [{ kind: 'martini', x: -17.6, y: 0, z: 20.6 }, { kind: 'martini', x: 17.6, y: 0, z: 20.6 }, { kind: 'martini', x: 0, y: DECK, z: -22.6 }, { kind: 'token', x: 0, y: 0.1, z: 17.2 }, { kind: 'token', x: -10.2, y: 0, z: -22.6 }, { kind: 'token', x: 10.2, y: 0, z: -22.6 }];
  const poi = [[0, 0, 5.4], [0, 0, -9.4], [-12.2, 0, -7], [12.2, 0, -7], [-17, 0, -3.6], [17, 0, -3.6], [-17, 0, 7.8], [17, 0, 7.8], [-10.4, 0, -21], [10.4, 0, -21], [-15.6, 0, -16.8], [15.6, 0, -16.8], [0, DECK, -15.2], [-10, DECK, -17], [10, DECK, -17], [-16.8, DECK, -15.4], [16.8, DECK, -15.4], [-20, DECK, -23], [20, DECK, -23], [-22.6, 0, 12], [22.6, 0, 12], [-13.4, 0, 15.4], [13.4, 0, 15.4], [0, 0, 12.4], [-9.8, 0, 22], [9.8, 0, 22], [-25.4, 0, -8], [25.4, 0, -8], [-24, 0, -16.4], [24, 0, -16.4], [-22, 0, 17], [22, 0, 17]];
  return { ...b, name: 'Rooftop', pool: POOL, podium: [0, 0, 8.3], home: [0, 0, 6], colossus: { x: 0, y: 0.52 + 3.75, z: -1.6 }, spawns, ffa, pickups, poi };
}

export function colliderGeometry(a) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(a.tri), 3)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(a.tri.length / 3).map((_, i) => i), 1)); return g;
}
