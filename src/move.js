// Movement shared by players and bots: run, sprint, slide, lean, wall jump, ledge climb, stamina.
import { POOL } from './arena.js';
import { V, clamp, damp } from './util.js';

export const SIZE = { r: 0.34, step: 0.42, stand: 1.8, crouch: 1.16, slide: 0.92, eye: 1.64 };
const G = 20.5, F = V(), S = V(), W = V(), T = V(), D = V(), DIRS = Array.from({ length: 8 }, (_, i) => V(Math.cos(i * Math.PI / 4), 0, Math.sin(i * Math.PI / 4)));
export const fresh = () => ({ ground: true, crouch: 0, slide: 0, slideT: 0, lean: 0, stam: 100, rest: 0, winded: false, wj: 0, wallN: null, mantle: null, sprint: false, ads: 0, airT: 0, jumpHeld: false, crouchHeld: false, wet: false, coyote: 0, buf: 0 });
export const eyeHeight = (m) => SIZE.eye - 0.62 * Math.max(m.crouch, 0) - 0.30 * m.slide;
export const height = (m) => (m.slide > 0.5 ? SIZE.slide : m.crouch > 0.5 ? SIZE.crouch : SIZE.stand);
// Where the eyes are, including the sideways shift of a lean.
export function eyePos(e, o = V()) { const m = e.m, l = m.lean; return o.set(e.pos.x + Math.cos(e.yaw) * l * 0.46, e.pos.y + eyeHeight(m) - Math.abs(l) * 0.07, e.pos.z - Math.sin(e.yaw) * l * 0.46); }
export const fwd = (yaw, pitch, o = V()) => o.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));

// i: f, s (-1..1), jump, sprint, crouch, ads, lean (-1..1). on(event, data) reports sounds and effects.
export function move(e, i, dt, phys, speedK = 1, on = () => {}) {
  const m = e.m, p = e.pos, v = e.vel, jump = i.jump && !m.jumpHeld, duck = i.crouch && !m.crouchHeld; m.jumpHeld = !!i.jump; m.crouchHeld = !!i.crouch;
  if (m.mantle) { const q = m.mantle; q.t += dt / q.d; const u = clamp(q.t), a = clamp(u * 1.7), b = clamp((u - 0.38) / 0.62); p.set(q.a.x + (q.b.x - q.a.x) * b, q.a.y + (q.b.y - q.a.y) * (a * (2 - a)), q.a.z + (q.b.z - q.a.z) * b); m.crouch = damp(m.crouch, q.low ? 1 : 0.5 * Math.sin(u * 3.14), 14, dt); if (u >= 1) { m.mantle = null; v.set((q.b.x - q.a.x) * 1.6, 0, (q.b.z - q.a.z) * 1.6); m.ground = true; m.forceLow = q.low; } return; }
  F.set(-Math.sin(e.yaw), 0, -Math.cos(e.yaw)); S.set(Math.cos(e.yaw), 0, -Math.sin(e.yaw)); W.set(0, 0, 0).addScaledVector(F, i.f || 0).addScaledVector(S, i.s || 0); const wl = W.length(); if (wl > 1) W.divideScalar(wl); const wish = Math.min(1, wl), sp = Math.hypot(v.x, v.z);
  // stamina
  if (m.stam <= 0) m.winded = true; if (m.stam > 28) m.winded = false; const canRun = i.sprint && i.f > 0.3 && wish > 0.3 && !i.ads && !m.winded && m.crouch < 0.6 && m.slide < 0.5; m.sprint = canRun; if (canRun && m.ground) { m.stam -= 11 * dt; m.rest = 0.55; } else if ((m.rest -= dt) <= 0) m.stam = Math.min(100, m.stam + 27 * dt); m.stam = Math.max(0, m.stam);
  const spend = (n) => { m.stam = Math.max(0, m.stam - n); m.rest = 0.7; };
  // slide
  if (duck && m.ground && sp > 5.4 && m.slide < 0.1 && m.stam > 8) { m.slideT = 1.0; spend(13); const k = Math.max(sp + 2.6, 9.6) / (sp || 1); v.x *= k; v.z *= k; on('slide'); }
  if (m.slideT > 0) { m.slideT -= dt; if (!i.crouch || sp < 3 || (!m.ground && m.airT > 0.25)) m.slideT = 0; } const sliding = m.slideT > 0; m.slide = damp(m.slide, sliding ? 1 : 0, 16, dt);
  const low = i.crouch || sliding || m.forceLow, tall = low ? 0 : phys.hits(p, SIZE.r * 0.8, SIZE.step + SIZE.r, SIZE.stand - SIZE.r * 0.8) ? 1 : 0; if (m.forceLow && !phys.hits(p, SIZE.r * 0.8, SIZE.step + SIZE.r, SIZE.stand - SIZE.r * 0.8)) m.forceLow = false; m.crouch = damp(m.crouch, low || tall ? 1 : 0, 14, dt);
  // speed
  m.wet = p.y < POOL.y - 0.1 && p.x > POOL.x0 && p.x < POOL.x1 && p.z > POOL.z0 && p.z < POOL.z1; let top = (canRun ? 7.4 : m.crouch > 0.5 ? 2.7 : 4.9) * speedK; if (i.ads) top *= 0.66; if (m.wet) top *= 0.7; if (Math.abs(m.lean) > 0.3) top *= 0.75;
  if (m.ground) { const fr = sliding ? 1.15 : 10.5, drop = Math.max(sp, sliding ? 0 : 2) * fr * dt, k = sp > 0 ? Math.max(0, sp - drop) / sp : 0; v.x *= k; v.z *= k; if (!sliding) { const cur = v.x * W.x + v.z * W.z, add = top * wish - cur; if (add > 0) { const a = Math.min(add, 78 * dt * wish); v.x += W.x * a; v.z += W.z * a; } } }
  else { const cur = v.x * W.x + v.z * W.z, add = Math.min(top, 2.4) * wish - cur; if (add > 0) { const a = Math.min(add, 46 * dt); v.x += W.x * a; v.z += W.z * a; } }
  // jump, wall jump, ledge climb
  if (jump) m.buf = 0.12; else m.buf -= dt; m.coyote = m.ground ? 0.1 : m.coyote - dt;
  if (m.buf > 0) {
    if (m.coyote > 0 && !tall) { const L = ledge(e, phys, 0.95); if (L && i.f > 0.1) start(L); else { v.y = 6.9; m.ground = false; m.coyote = 0; m.buf = 0; if (sliding) { m.slideT = 0; } spend(5); m.wj = 0; m.wallN = null; on('jump'); } }
    else if (!m.ground) {
      const L = ledge(e, phys, 0.25); if (L && i.f > 0.1) start(L); else if (m.stam >= 9 && m.wj < 5) { let best = null; for (const d of DIRS) { T.set(p.x, p.y + 0.95, p.z); const h = phys.ray(T, d, SIZE.r + 0.42); if (h && Math.abs(h.normal.y) < 0.3 && (!best || h.dist < best.dist)) best = h; }
        if (best) { const n = best.normal, same = m.wallN && m.wallN.dot(n) > 0.8, into = v.x * n.x + v.z * n.z; if (into < 0) { v.x -= n.x * into; v.z -= n.z * into; } const push = i.f > 0 ? 2.7 : 0.6; v.x += n.x * 5.4 + F.x * push; v.z += n.z * 5.4 + F.z * push; v.y = same ? 4.2 : 7.6; m.wallN = n.clone(); m.wj++; m.buf = 0; spend(11); on('walljump', best); } }
    }
  }
  function start(L) { m.mantle = { a: p.clone(), b: L.to, t: 0, d: 0.2 + L.h * 0.13, low: L.low }; m.buf = 0; m.slideT = 0; v.set(0, 0, 0); spend(7); on('mantle'); }
  if (!m.ground && i.jump && i.f > 0.3 && v.y < 2.5 && m.airT > 0.12) { const L = ledge(e, phys, 0.35); if (L) { start(L); return; } }
  // integrate in small steps so fast slides never pass through thin walls
  v.y -= G * dt; if (v.y < -28) v.y = -28; const n = Math.max(1, Math.ceil((Math.hypot(v.x, v.y, v.z) * dt) / 0.22)), h = height(m); let was = m.ground, fallV = v.y;
  for (let k = 0; k < n; k++) {
    p.addScaledVector(v, dt / n); const cs = phys.push(p, SIZE.r, SIZE.step + SIZE.r, h - SIZE.r); for (const c of cs) { if (Math.abs(c[1]) < 0.6) { const into = v.x * c[0] + v.z * c[2]; if (into < 0) { v.x -= c[0] * into; v.z -= c[2] * into; } } else if (c[1] < 0 && v.y > 0) v.y = 0; }
    const fl = phys.floor(p, 0.62, was && v.y <= 0.5 ? 0.5 : 0.04); if (fl && v.y <= 0.5 && fl.y > p.y - (was ? 0.5 : 0.05)) { p.y = fl.y; m.surf = fl.surf; if (!m.ground || !was) { if (m.airT > 0.12) on('land', -fallV); m.wj = 0; m.wallN = null; } m.ground = true; was = true; v.y = 0; m.airT = 0; } else { m.ground = false; was = false; }
  }
  if (!m.ground) m.airT += dt; if (p.y < -20) { p.y = 1; v.set(0, 0, 0); }
  // lean, stopped by walls
  let ln = clamp(i.lean || 0, -1, 1); if (canRun || sliding || !m.ground) ln = 0; if (ln) { T.set(p.x, p.y + eyeHeight(m), p.z); D.copy(S).multiplyScalar(Math.sign(ln)); const hit = phys.ray(T, D, 0.78); if (hit) ln *= clamp((hit.dist - 0.3) / 0.48); } m.lean = damp(m.lean, ln, 13, dt); m.ads = damp(m.ads, i.ads ? 1 : 0, 14, dt);
}
function ledge(e, phys, min) { // a flat top in front that hands could reach
  const p = e.pos; F.set(-Math.sin(e.yaw), 0, -Math.cos(e.yaw)); let wall = null; for (const y of [0.6, 1.1, 1.6]) { T.set(p.x, p.y + y, p.z); const h = phys.ray(T, F, 0.85); if (h && Math.abs(h.normal.y) < 0.4) { wall = h; break; } } if (!wall) return null;
  T.set(p.x + F.x * (wall.dist + 0.42), p.y + 2.35, p.z + F.z * (wall.dist + 0.42)); D.set(0, -1, 0); const t = phys.ray(T, D, 2.35); if (!t || t.normal.y < 0.7) return null; const h = t.point.y - p.y; if (h < min || h > 2.2) return null; const to = V(T.x, t.point.y + 0.01, T.z); T.set(p.x, t.point.y + 0.4, p.z); if (!phys.clear(T.clone(), to.clone().setY(t.point.y + 0.4))) return null; if (phys.hits(to, 0.26, 0.4, SIZE.crouch - 0.28)) return null; return { to, h, low: phys.hits(to, 0.26, 0.4, SIZE.stand - 0.28) };
}
