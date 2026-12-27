// Offline light baker: traces rays through the arena on the CPU and stores, for every cubic metre,
// how much sky it sees plus the light that reaches it from lamps and by bouncing off surfaces.
import * as THREE from 'three';
import { writeFileSync } from 'node:fs';
import { MeshBVH } from 'three-mesh-bvh';
import { buildArena, colliderGeometry, SUN as SUN0, VOL as VOL0 } from '../src/arena.js';
import { buildCasino, MOON, CVOL } from '../src/casino-map.js';
import { buildLobby, LSUN, LVOL } from '../src/lobby-map.js';
import { sunTransmittance, SUN_E } from '../src/sky.js';
import { rng } from '../src/util.js';

// node tools/bake-light.mjs [rays] [casino|lobby]
const CAS = process.argv[3] === 'casino', LOB = process.argv[3] === 'lobby', SUN = LOB ? LSUN : CAS ? MOON : SUN0, VOL = LOB ? LVOL : CAS ? CVOL : VOL0, OUT = LOB ? '../src/lobbyvol.js' : CAS ? '../src/casinovol.js' : '../src/lightvol.js';
const a = LOB ? buildLobby() : CAS ? buildCasino() : buildArena(); if (LOB) { const T = [], S = []; for (let i = 0; i < a.surf.length; i += 3) if (a.surf[i] !== 5) { S.push(a.surf[i], a.surf[i], a.surf[i]); for (let k = 0; k < 9; k++) T.push(a.tri[i * 3 + k]); } a.tri = T; a.surf = S; } // daylight passes through the stained glass
const surf = a.surf, g = colliderGeometry(a), bvh = new MeshBVH(g, { maxLeafTris: 4 });
const ALB = { stone: [0.52, 0.45, 0.36], carpet: [0.12, 0.03, 0.035], wood: [0.18, 0.1, 0.05], metal: [0.3, 0.2, 0.1], soft: [0.18, 0.12, 0.07], glass: [0.3, 0.3, 0.3], card: [0.6, 0.5, 0.4] }, NAMES = ['stone', 'carpet', 'wood', 'metal', 'soft', 'glass', 'card'];
if (CAS) ALB.soft = [0.05, 0.12, 0.09]; if (LOB) { ALB.soft = [0.15, 0.035, 0.04]; ALB.stone = [0.26, 0.18, 0.13]; } // painted walls
const T = sunTransmittance(SUN), E = LOB ? [17, 10.5, 5.6] : CAS ? [1.5, 2.1, 3.2] : T.map((v) => v * SUN_E), SKY = LOB ? [2.4, 1.6, 1.2] : CAS ? [0.10, 0.15, 0.26] : [1.5, 1.35, 1.6], K = 24, LAMP = 5.2;
const [nx, ny, nz] = VOL.n, N = nx * ny * nz, RAYS = +process.argv[2] || 128, ray = new THREE.Ray(), p = new THREE.Vector3(), q = new THREE.Vector3();
const dirs = Array.from({ length: RAYS }, (_, i) => { const y = 1 - (2 * (i + 0.5)) / RAYS, r = Math.sqrt(1 - y * y), t = i * 2.399963; return new THREE.Vector3(Math.cos(t) * r, y, Math.sin(t) * r); });
const lamps = a.lamps.map((l) => ({ p: new THREE.Vector3(...l.p), c: new THREE.Color(l.color).toArray().map((v) => v * l.k * LAMP) }));
const blocked = (from, to) => { ray.origin.copy(from); ray.direction.copy(to).sub(from); const L = ray.direction.length(); ray.direction.divideScalar(L); const h = bvh.raycastFirst(ray, THREE.DoubleSide); return h && h.distance < L - 0.12; };
const lampAt = (at, n, out) => { for (const l of lamps) { const d2 = l.p.distanceToSquared(at); if (d2 > 170) continue; let c = 0.25; if (n) { q.copy(l.p).sub(at).normalize(); c = Math.max(0, q.dot(n)); if (!c) continue; } if (blocked(at, l.p)) continue; const f = (c * (1 - d2 / 170) ** 2) / (d2 + 0.6); for (let i = 0; i < 3; i++) out[i] += l.c[i] * f; } };
const sky = new Float32Array(N); let ind = new Float32Array(N * 3); const direct = new Float32Array(N * 3), rand = rng(9), hits = new Map(); const t0 = Date.now();
const idx = (i, j, k) => i + nx * (j + ny * k), sample = (v) => { const i = Math.min(nx - 1, Math.max(0, Math.floor((v.x - VOL.min[0]) / VOL.step))), j = Math.min(ny - 1, Math.max(0, Math.floor((v.y - VOL.min[1]) / VOL.step))), k = Math.min(nz - 1, Math.max(0, Math.floor((v.z - VOL.min[2]) / VOL.step))); return idx(i, j, k); };
const store = new Float32Array(N * RAYS), nrm = new Int32Array(N * RAYS), inside = new Uint8Array(N), triN = []; { const P = g.attributes.position, I = g.index.array, A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(); for (let t = 0; t < I.length / 3; t++) { A.fromBufferAttribute(P, I[t * 3]); B.fromBufferAttribute(P, I[t * 3 + 1]); C.fromBufferAttribute(P, I[t * 3 + 2]); triN.push(B.sub(A).cross(C.sub(A)).normalize().clone()); } }
const pos = (o, i, j, k) => o.set(VOL.min[0] + (i + 0.5) * VOL.step, VOL.min[1] + (j + 0.5) * VOL.step, VOL.min[2] + (k + 0.5) * VOL.step);
for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
  const o = idx(i, j, k); pos(p, i, j, k); let s = 0, back = 0;
  for (let r = 0; r < RAYS; r++) { ray.origin.copy(p); ray.direction.copy(dirs[r]); const h = bvh.raycastFirst(ray, THREE.DoubleSide); if (!h) { store[o * RAYS + r] = -1; if (dirs[r].y > -0.1) s++; } else { store[o * RAYS + r] = h.distance; nrm[o * RAYS + r] = h.faceIndex; if (triN[h.faceIndex].dot(dirs[r]) > 0) back++; } }
  sky[o] = s / RAYS / 0.55; inside[o] = back > RAYS * 0.45 ? 1 : 0; if (!inside[o]) { const c = [0, 0, 0]; lampAt(p, null, c); direct.set(c, o * 3); }
}
console.log('visibility', Date.now() - t0, 'ms');
const cache = new Float32Array(N * RAYS * 0 + 1); void cache; void hits;
for (let pass = 0; pass < 2; pass++) {
  const out = new Float32Array(N * 3), n = new THREE.Vector3(), hp = new THREE.Vector3(), step = pass ? 1 : 1;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const o = idx(i, j, k); if (inside[o]) continue; pos(p, i, j, k); let R = 0, G = 0, B = 0, c = 0;
    for (let r = (o + pass) % 2; r < RAYS; r += 2 * step) { c++; const d = store[o * RAYS + r]; if (d < 0) continue; const f = nrm[o * RAYS + r]; n.copy(triN[f]); if (n.dot(dirs[r]) > 0) n.negate(); hp.copy(dirs[r]).multiplyScalar(d).add(p).addScaledVector(n, 0.05); const s = sample(q.copy(hp).addScaledVector(n, 0.5)), al = ALB[NAMES[surf[g.index.array[f * 3]]]]; const e = [SKY[0] * sky[s] + ind[s * 3] + direct[s * 3] * 1.6, SKY[1] * sky[s] + ind[s * 3 + 1] + direct[s * 3 + 1] * 1.6, SKY[2] * sky[s] + ind[s * 3 + 2] + direct[s * 3 + 2] * 1.6]; const nl = n.dot(SUN); if (nl > 0) { ray.origin.copy(hp); ray.direction.copy(SUN); if (!bvh.raycastFirst(ray, THREE.DoubleSide)) for (let z = 0; z < 3; z++) e[z] += E[z] * nl; } R += e[0] * al[0]; G += e[1] * al[1]; B += e[2] * al[2]; }
    out[o * 3] = R / c; out[o * 3 + 1] = G / c; out[o * 3 + 2] = B / c;
  } ind = out; console.log('bounce', pass + 1, Date.now() - t0, 'ms');
}
// fill cells inside walls from their neighbours so filtering never leaks darkness
const rgb = new Float32Array(N * 3); for (let i = 0; i < N * 3; i++) rgb[i] = ind[i] + direct[i]; for (let it = 0; it < 3; it++) { const mark = []; for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const o = idx(i, j, k); if (!inside[o]) continue; let c = 0, s = 0; const v = [0, 0, 0]; for (const [x, y, z] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) { const a1 = i + x, b1 = j + y, c1 = k + z; if (a1 < 0 || b1 < 0 || c1 < 0 || a1 >= nx || b1 >= ny || c1 >= nz) continue; const m = idx(a1, b1, c1); if (inside[m]) continue; c++; s += sky[m]; for (let e = 0; e < 3; e++) v[e] += rgb[m * 3 + e]; } if (c) { sky[o] = s / c; rgb.set(v.map((e) => e / c), o * 3); mark.push(o); } } for (const o of mark) inside[o] = 0; }
const out = new Uint8Array(N * 4); let mx = 0; for (let i = 0; i < N; i++) { for (let e = 0; e < 3; e++) { mx = Math.max(mx, rgb[i * 3 + e]); out[i * 4 + e] = Math.min(255, Math.round(Math.sqrt(rgb[i * 3 + e] / K) * 255)); } out[i * 4 + 3] = Math.min(255, Math.round(Math.min(1, sky[i]) * 255)); }
writeFileSync(new URL(OUT, import.meta.url), `// Generated by tools/bake-light.mjs\nexport default '${Buffer.from(out).toString('base64')}';\n`); console.log('done', Date.now() - t0, 'ms, peak', mx.toFixed(1), 'cells', N); void rand;
