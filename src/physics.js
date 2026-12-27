// Collision for everything that moves, on one bounding volume hierarchy of the arena.
import * as THREE from 'three';
import { MeshBVH, ExtendedTriangle } from 'three-mesh-bvh';
import { colliderGeometry, SURF, BOUNDS } from './arena.js';
import { V } from './util.js';

const RAY = new THREE.Ray(), BX = new THREE.Box3(), SEG = new THREE.Line3(), TP = V(), CP = V(), N = V(); void ExtendedTriangle;
export class Physics {
  constructor(arena) { this.bounds = arena.bounds || BOUNDS; this.pool = arena.pool || null; this.home = arena.home || [0, 0, 6]; this.geo = colliderGeometry(arena); this.surf = arena.surf; this.bvh = new MeshBVH(this.geo, { maxLeafTris: 4 }); this.idx = this.geo.index.array; this.contacts = []; }
  ray(o, d, far = 200) { RAY.origin.copy(o); RAY.direction.copy(d); const h = this.bvh.raycastFirst(RAY, THREE.DoubleSide, 0, far); if (!h || h.distance > far) return null; const n = h.face.normal; if (n.dot(d) > 0) n.negate(); return { dist: h.distance, point: h.point, normal: n, surf: SURF[this.surf[this.idx[h.faceIndex * 3]]] }; }
  clear(a, b) { N.copy(b).sub(a); const l = N.length(); if (l < 0.01) return true; RAY.origin.copy(a); RAY.direction.copy(N).divideScalar(l); const h = this.bvh.raycastFirst(RAY, THREE.DoubleSide, 0, l); return !h || h.distance > l - 0.05; }
  // Pushes a standing capsule out of walls. y0/y1 are the heights of its end points above pos.
  push(pos, r, y0, y1) {
    this.contacts.length = 0; SEG.start.set(pos.x, pos.y + y0, pos.z); SEG.end.set(pos.x, pos.y + Math.max(y0 + 0.01, y1), pos.z); BX.makeEmpty(); BX.expandByPoint(SEG.start); BX.expandByPoint(SEG.end); BX.expandByScalar(r + 0.05); const x0 = SEG.start.x, z0 = SEG.start.z, sy = SEG.start.y;
    this.bvh.shapecast({ intersectsBounds: (b) => b.intersectsBox(BX), intersectsTriangle: (t) => { const d = t.closestPointToSegment(SEG, TP, CP); if (d >= r) return; const dir = CP.sub(TP); if (d < 1e-5) t.getNormal(dir); else dir.multiplyScalar(1 / d); const k = r - d; SEG.start.addScaledVector(dir, k); SEG.end.addScaledVector(dir, k); this.contacts.push([dir.x, dir.y, dir.z]); } });
    pos.x += SEG.start.x - x0; pos.z += SEG.start.z - z0; const dy = SEG.start.y - sy; pos.y += dy; { const B = this.bounds; pos.x = Math.max(-B.x, Math.min(B.x, pos.x)); pos.z = Math.max(-B.z, Math.min(B.z, pos.z)); } return this.contacts;
  }
  hits(pos, r, y0, y1) { SEG.start.set(pos.x, pos.y + y0, pos.z); SEG.end.set(pos.x, pos.y + y1, pos.z); BX.makeEmpty(); BX.expandByPoint(SEG.start); BX.expandByPoint(SEG.end); BX.expandByScalar(r); return this.bvh.shapecast({ intersectsBounds: (b) => b.intersectsBox(BX), intersectsTriangle: (t) => t.closestPointToSegment(SEG, TP, CP) < r }); }
  // Highest floor under the feet, looking from up above them to down below.
  floor(pos, up, down, r = 0.2) { let best = null; RAY.direction.set(0, -1, 0); for (let i = 0; i < 5; i++) { RAY.origin.set(pos.x + (i === 1 ? r : i === 2 ? -r : 0), pos.y + up, pos.z + (i === 3 ? r : i === 4 ? -r : 0)); const h = this.bvh.raycastFirst(RAY, THREE.DoubleSide, 0, up + down); if (h && Math.abs(h.face.normal.y) > 0.6 && (!best || h.point.y > best.y)) best = { y: h.point.y, surf: SURF[this.surf[this.idx[h.faceIndex * 3]]], n: h.face.normal.y }; } return best; }
}
