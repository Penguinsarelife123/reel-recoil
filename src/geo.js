// Procedural geometry helpers: chamfered boxes, lathes, displaced panels and a mesh batcher.
import * as THREE from 'three';
import { TAU } from './util.js';

const finish = (P, N, I, UV) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  if (UV) g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
  g.setIndex(I || Array.from({ length: P.length / 3 }, (_, i) => i)); return g;
};
class Poly {
  constructor() { this.P = []; this.N = []; }
  tri(a, b, c, n) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; if (!n) { const l = Math.hypot(x, y, z) || 1; n = [x / l, y / l, z / l]; }
    if (x * n[0] + y * n[1] + z * n[2] < 0) [b, c] = [c, b];
    this.P.push(...a, ...b, ...c); this.N.push(...n, ...n, ...n);
  }
  quad(a, b, c, d, n) { this.tri(a, b, c, n); this.tri(a, c, d, n); }
  geo() { return finish(this.P, this.N); }
}

// Box whose edges are cut at 45 degrees, so they catch the light.
export function chamferBox(w, h, d, r = 0.02) {
  const H = [w / 2, h / 2, d / 2], p = new Poly(), S = [-1, 1]; r = Math.min(r, H[0] * 0.9, H[1] * 0.9, H[2] * 0.9);
  for (let a = 0; a < 3; a++) {
    const u = (a + 1) % 3, v = (a + 2) % 3;
    for (const s of S) { const q = (su, sv) => { const o = []; o[a] = s * H[a]; o[u] = su * (H[u] - r); o[v] = sv * (H[v] - r); return o; }; const n = [0, 0, 0]; n[a] = s; p.quad(q(-1, -1), q(1, -1), q(1, 1), q(-1, 1), n); }
    for (const su of S) for (const sv of S) {
      const q = (t, f) => { const o = []; o[a] = t * (H[a] - r); o[u] = su * (f ? H[u] : H[u] - r); o[v] = sv * (f ? H[v] - r : H[v]); return o; };
      const n = [0, 0, 0]; n[u] = su * Math.SQRT1_2; n[v] = sv * Math.SQRT1_2; p.quad(q(-1, 1), q(1, 1), q(1, 0), q(-1, 0), n);
    }
  }
  for (const x of S) for (const y of S) for (const z of S) { const c = 0.57735; p.tri([x * H[0], y * (H[1] - r), z * (H[2] - r)], [x * (H[0] - r), y * H[1], z * (H[2] - r)], [x * (H[0] - r), y * (H[1] - r), z * H[2]], [x * c, y * c, z * c]); }
  return p.geo();
}

// Spin a profile [[radius, y], ...] around the y axis. `flute` carves vertical grooves.
export function lathe(pts, seg = 32, { flute = 0, depth = 0.06, arc = TAU, start = 0, soft = false } = {}) {
  const P = [], N = [], UV = [], I = []; let len = 0; const full = arc >= TAU - 1e-6;
  const R = (r, a) => (flute ? r * (1 - depth * Math.pow(Math.abs(Math.sin(a * flute * 0.5)), 0.7)) : r);
  const nrm = pts.map((_, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]; const x = b[1] - a[1], y = a[0] - b[0], l = Math.hypot(x, y) || 1; return [x / l, y / l]; });
  for (let i = 0; i < pts.length - 1; i++) {
    const [r0, y0] = pts[i], [r1, y1] = pts[i + 1], nx = y1 - y0, ny = r0 - r1, l = Math.hypot(nx, ny); if (l < 1e-6) continue; const base = P.length / 3;
    for (let j = 0; j <= seg; j++) {
      const a = start + (j / seg) * arc, c = Math.cos(a), s = Math.sin(a); const da = 0.01; let tx = 0; if (flute) tx = (R(1, a + da) - R(1, a - da)) / (2 * da);
      const add = (r, y, n) => { const q = R(r, a); P.push(c * q, y, s * q); let X = c * n[0] + s * tx * n[0], Z = s * n[0] - c * tx * n[0], Y = n[1]; const m = Math.hypot(X, Y, Z); N.push(X / m, Y / m, Z / m); };
      const f = [nx / l, ny / l]; add(r0, y0, soft ? nrm[i] : f); add(r1, y1, soft ? nrm[i + 1] : f); const uu = a * Math.max(r0, r1, 0.05); UV.push(uu, len, uu, len + l);
    }
    for (let j = 0; j < seg; j++) { const o = base + j * 2; I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    len += l;
  }
  void full; return finish(P, N, I, UV);
}
export const cyl = (r, h, seg = 32, bev = 0.02) => lathe([[0, 0], [r - bev, 0], [r, bev], [r, h - bev], [r - bev, h], [0, h]], seg);

// Dense flat panel facing +z for true displacement mapping. uv is in metres.
export function panel(w, h, res = 0.03, flip = false) {
  const nx = Math.max(2, Math.round(w / res)), ny = Math.max(2, Math.round(h / res)), P = [], N = [], UV = [], I = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const x = (i / nx - 0.5) * w, y = (j / ny) * h; P.push(x, y, 0); N.push(0, 0, 1); UV.push((i / nx) * w, (j / ny) * h); }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; I.push(a, b, d, a, d, c); }
  void flip; return finish(P, N, I, UV);
}
// Extrude a closed 2D outline [[x, y], ...] (counter-clockwise) along z, centred.
export function extrude(pts, d, bevel = 0) {
  const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: d - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: 10 }); g.translate(0, 0, -(d - bevel * 2) / 2); g.deleteAttribute('uv'); return g;
}
export const tube = (pts, r, seg = 24, rad = 8) => { const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, rad, false); return g; };

export const M4 = (x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s));

// uv from position, in metres, picked by the direction each face points.
export function boxUV(g, tile = 1, off = 0) {
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)); let u, v;
    if (ay > ax && ay >= az) { u = p.getX(i); v = p.getZ(i); } else if (ax >= az) { u = p.getZ(i); v = p.getY(i); } else { u = p.getX(i); v = p.getY(i); }
    uv[i * 2] = u / tile + off; uv[i * 2 + 1] = v / tile + off * 1.7;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}

// Joins many pieces into one mesh per material. Extra attributes are filled when missing.
export function merge(list, extra = {}) {
  let nv = 0, ni = 0; for (const g of list) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const specs = { position: 3, normal: 3, uv: 2, ...extra }, out = new THREE.BufferGeometry(), arr = {}; for (const k in specs) arr[k] = new Float32Array(nv * specs[k]);
  const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let v = 0, q = 0;
  for (const g of list) {
    const c = g.attributes.position.count;
    for (const k in specs) { const a = g.attributes[k]; if (a) arr[k].set(a.array.subarray ? a.array.subarray(0, c * specs[k]) : a.array, v * specs[k]); else if (k === 'color') arr[k].fill(1, v * 3, (v + c) * 3); }
    if (g.index) { const s = g.index.array; for (let i = 0; i < g.index.count; i++) idx[q++] = s[i] + v; } else for (let i = 0; i < c; i++) idx[q++] = i + v;
    v += c;
  }
  for (const k in specs) out.setAttribute(k, new THREE.BufferAttribute(arr[k], specs[k])); out.setIndex(new THREE.BufferAttribute(idx, 1)); return out;
}
export function paint(g, color, extra) { // flat vertex colour and optional [roughness, metal, glow, pattern]
  const n = g.attributes.position.count, c = new THREE.Color(color), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (extra) { const b = new Float32Array(n * 4); for (let i = 0; i < n; i++) b.set(extra, i * 4); g.setAttribute('aRM', new THREE.BufferAttribute(b, 4)); } return g;
}
