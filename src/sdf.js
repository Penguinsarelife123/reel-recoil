// Procedural modelling with signed distance fields: shapes are blended as formulas,
// then turned into triangles with surface nets.
import { BufferGeometry, Float32BufferAttribute } from 'three';

const { sqrt, abs, max, min } = Math;
export const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
export const smax = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return max(a, b) + h * h * k * 0.25; };
export const sph = (x, y, z, r) => sqrt(x * x + y * y + z * z) - r;
export const ell = (x, y, z, a, b, c) => {
  const x1 = x / a, y1 = y / b, z1 = z / c;
  const k0 = sqrt(x1 * x1 + y1 * y1 + z1 * z1);
  const x2 = x1 / a, y2 = y1 / b, z2 = z1 / c;
  const k1 = sqrt(x2 * x2 + y2 * y2 + z2 * z2);
  return k1 < 1e-9 ? -min(a, b, c) : (k0 * (k0 - 1)) / k1;
};
// Capsule from a to b whose radius goes from ra to rb.
export const cap = (x, y, z, ax, ay, az, bx, by, bz, ra, rb = ra) => {
  const px = x - ax, py = y - ay, pz = z - az, dx = bx - ax, dy = by - ay, dz = bz - az;
  let h = (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz);
  h = h < 0 ? 0 : h > 1 ? 1 : h;
  const qx = px - dx * h, qy = py - dy * h, qz = pz - dz * h;
  return sqrt(qx * qx + qy * qy + qz * qz) - (ra + (rb - ra) * h);
};
export const rbox = (x, y, z, hx, hy, hz, r) => {
  const qx = abs(x) - hx + r, qy = abs(y) - hy + r, qz = abs(z) - hz + r;
  const mx = max(qx, 0), my = max(qy, 0), mz = max(qz, 0);
  return sqrt(mx * mx + my * my + mz * mz) + min(max(qx, qy, qz), 0) - r;
};
// Ring around the y axis.
export const tor = (x, y, z, R, r) => { const q = sqrt(x * x + z * z) - R; return sqrt(q * q + y * y) - r; };

const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];

// f(x,y,z) -> distance. Returns an indexed geometry with smooth normals.
export function polygonise(f, lo, hi, h) {
  const nx = Math.ceil((hi[0] - lo[0]) / h) + 1, ny = Math.ceil((hi[1] - lo[1]) / h) + 1, nz = Math.ceil((hi[2] - lo[2]) / h) + 1;
  const g = new Float32Array(nx * ny * nz), sx = 1, sy = nx, sz = nx * ny;
  const B = 4, rad = 0.5 * B * h * 1.7321 * 1.35;
  for (let k0 = 0; k0 < nz; k0 += B) for (let j0 = 0; j0 < ny; j0 += B) for (let i0 = 0; i0 < nx; i0 += B) {
    const c = f(lo[0] + (i0 + 1.5) * h, lo[1] + (j0 + 1.5) * h, lo[2] + (k0 + 1.5) * h);
    const far = abs(c) > rad;
    for (let k = k0; k < min(k0 + B, nz); k++) for (let j = j0; j < min(j0 + B, ny); j++) for (let i = i0; i < min(i0 + B, nx); i++)
      g[i + j * sy + k * sz] = far ? c : f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h);
  }
  const cell = new Int32Array(nx * ny * nz).fill(-1), pos = [], ind = [], v = new Float64Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const o = i + j * sy + k * sz; let m = 0;
    for (let c = 0; c < 8; c++) { v[c] = g[o + (c & 1) + ((c >> 1) & 1) * sy + ((c >> 2) & 1) * sz]; if (v[c] < 0) m |= 1 << c; }
    if (m === 0 || m === 255) continue;
    let x = 0, y = 0, z = 0, n = 0;
    for (const [a, b] of E) {
      if (((m >> a) & 1) === ((m >> b) & 1)) continue;
      const t = v[a] / (v[a] - v[b]);
      x += (a & 1) + ((b & 1) - (a & 1)) * t; y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; z += ((a >> 2) & 1) + (((b >> 2) & 1) - ((a >> 2) & 1)) * t; n++;
    }
    cell[o] = pos.length / 3;
    pos.push(lo[0] + (i + x / n) * h, lo[1] + (j + y / n) * h, lo[2] + (k + z / n) * h);
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) ind.push(a, c, b, a, d, c); else ind.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const o = i + j * sy + k * sz, s = g[o] < 0;
    if (s !== g[o + sx] < 0) quad(cell[o - sy - sz], cell[o - sz], cell[o], cell[o - sy], !s);
    if (s !== g[o + sy] < 0) quad(cell[o - sx - sz], cell[o - sx], cell[o], cell[o - sz], !s);
    if (s !== g[o + sz] < 0) quad(cell[o - sx - sy], cell[o - sy], cell[o], cell[o - sx], !s);
  }
  const nor = new Float32Array(pos.length), e = h * 0.6;
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i], y = pos[i + 1], z = pos[i + 2];
    const a = f(x + e, y - e, z - e), b = f(x - e, y - e, z + e), c = f(x - e, y + e, z - e), d = f(x + e, y + e, z + e);
    let X = a - b - c + d, Y = -a - b + c + d, Z = -a + b - c + d; const l = sqrt(X * X + Y * Y + Z * Z) || 1;
    nor[i] = X / l; nor[i + 1] = Y / l; nor[i + 2] = Z / l;
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  geo.setIndex(ind);
  return geo;
}
