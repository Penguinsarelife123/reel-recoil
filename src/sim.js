// The match itself: people, guns, dice, pickups, rounds and scores. It has no graphics, so the
// same code runs a player's browser, a friend's browser and the automated tests.
import { Physics } from './physics.js';
import { Nav } from './nav.js';
import { Brain } from './bots.js';
import { move, fresh, eyePos, eyeHeight, fwd, height } from './move.js';
import { tuned, gunById } from './guns-data.js';
import { Slot, roll, WINS } from './slots.js';
import { V, clamp, lerp } from './util.js';

export const RULES = { target: 5, time: 110, freeze: 4, after: 5, size: 10, dice: 1, kills: 30, respawn: 3, shield: 1.5 }; // teams play rounds; free for all is a race to 30 kills with respawns
export const PAY = { kill: 50, head: 10, hot: 5, assist: 20, round: 75, match: 300, jackpot: 50 };
const PART = { head: 1.7, body: 1, legs: 0.8 }, O = V(), Dv = V(), A = V(), B = V(), P = V(), Q = V();

// Distance along a ray to a capsule, or -1.
export function rayCapsule(o, d, a, b, r) { P.copy(b).sub(a); Q.copy(o).sub(a); const m = P.dot(P), n = P.dot(d), k = Q.dot(P), c = Q.dot(d), den = m - n * n; let s = den > 1e-6 ? clamp((k - n * c) / den, 0, 1) : 0; const t = s * n - c; if (t < 0) return -1; const x = o.x + d.x * t - a.x - P.x * s, y = o.y + d.y * t - a.y - P.y * s, z = o.z + d.z * t - a.z - P.z * s, q = x * x + y * y + z * z; return q > r * r ? -1 : t - Math.sqrt(r * r - q); }

export class Sim {
  constructor(arena, o = {}) { this.arena = arena; this.phys = o.phys || new Physics(arena); this.nav = o.nav || (o.host === false ? null : new Nav(this.phys)); this.host = o.host !== false; this.mode = o.mode || 'teams'; this.skill = o.skill ?? 1; this.ents = new Map(); this.time = 0; this.phase = 'idle'; this.clock = 0; this.score = [0, 0]; this.round = 0; this.dice = []; this.on = o.on || (() => {}); this.send = o.send || (() => {}); this.localId = o.localId || null; this.picks = arena.pickups.map((p, i) => ({ i, kind: p.kind, p: V(p.x, p.y, p.z), on: true, t: 0 })); this.pathBudget = 3; this.marks = this.host && this.mode === 'ffa' ? this.standing() : []; }
  // Fires an event locally and shares it with everyone else in the room.
  emit(t, d) { this.on(t, d); this.send(t, d); }
  add(o) { const e = { id: o.id, name: o.name, look: o.look, bot: !!o.bot, team: o.team ?? 0, gun: o.gun || 'penny', up: o.up || {}, pos: V(), vel: V(), yaw: 0, pitch: 0, m: fresh(), hp: 100, alive: false, ammo: 0, cool: 0, bloom: 0, slot: new Slot(), in: { f: 0, s: 0, lean: 0 }, kills: 0, deaths: 0, assists: 0, wins: 0, dealt: 0, earned: 0, best: 0, dice: RULES.dice, lucky: false, hitBy: null, hitT: -9, by: new Map(), clipT: 0, deadT: 0, safe: 0 }; e.g = tuned(e.gun, e.up); if (o.bot && this.host) e.brain = new Brain(e, this); this.ents.set(e.id, e); return e; }
  remove(id) { const e = this.ents.get(id); if (!e) return; if (e.alive && this.host && this.phase === 'live') this.kill(e, null, {}); this.ents.delete(id); this.emit('left', { id }); if (this.host && this.mode === 'ffa') this.checkEnd(); }
  loadout(id, gun, up) { const e = this.ents.get(id); if (!e) return; e.gun = gunById(gun).id; e.up = up || {}; if (this.phase !== 'live') this.arm(e); }
  arm(e) { e.g = tuned(e.gun, e.up); e.ammo = e.g.mag; e.slot.reset(); }
  local(e) { return this.host ? e.bot || e.id === this.localId : e.id === this.localId; }
  enemies(a, b) { return a !== b && (this.mode === 'ffa' || a.team !== b.team); }
  alive(t) { let n = 0; for (const e of this.ents.values()) if (e.alive && (t == null || e.team === t)) n++; return n; }

  // ---- rounds (host only)
  startMatch() { this.score = [0, 0]; this.round = 0; for (const e of this.ents.values()) { e.kills = e.deaths = e.assists = e.wins = e.dealt = e.earned = e.best = 0; } this.emit('match', { mode: this.mode }); this.startRound(); }
  startRound() {
    this.round++; const sp = [], a = this.arena; const flip = this.mode === 'teams' && this.round % 2 === 0, used = [0, 0]; const f = [...a.ffa].sort(() => Math.random() - 0.5); let n = 0;
    for (const e of this.ents.values()) { let s; if (this.mode === 'teams') { const t = flip ? 1 - e.team : e.team, L = a.spawns[t]; s = L[used[t]++ % L.length]; } else s = f[n++ % f.length]; sp.push([e.id, s.x, s.y, s.z, s.yaw, e.gun, e.up]); }
    this.emit('round', { n: this.round, score: this.score, sp, wins: this.winsList() }); this.applyRound({ n: this.round, score: this.score, sp });
  }
  winsList() { return [...this.ents.values()].map((e) => [e.id, e.wins]); }
  applyRound(d) { this.round = d.n; this.score = [...d.score]; this.phase = 'freeze'; this.clock = RULES.freeze; this.dice = []; for (const [id, x, y, z, yaw, gun, up] of d.sp) { const e = this.ents.get(id); if (!e) continue; e.gun = gun; e.up = up; this.put(e, x, y, z, yaw); } if (d.wins) for (const [id, w] of d.wins) { const e = this.ents.get(id); if (e) e.wins = w; } for (const p of this.picks) p.on = true; }
  put(e, x, y, z, yaw) { e.pos.set(x, y, z); e.vel.set(0, 0, 0); e.yaw = yaw; e.pitch = 0; e.m = fresh(); e.hp = 100; e.alive = true; e.cool = 0; e.lucky = false; e.dice = RULES.dice; e.by.clear(); e.hitT = -9; e.hitBy = null; e.net = null; e.safe = 0; this.arm(e); e.brain?.reset(); }
  // ---- free for all: fall, wait, come back somewhere quiet
  standing() { // open floor all over the map, about three metres apart
    const N = this.nav.N, L = []; for (const n of N) { if (!this.nav.ok[n.id] || n.y < -0.05 || n.e.filter((v, i) => i % 2 === 0 && Math.abs(N[v].y - n.y) < 0.1).length < 8) continue; if (L.some((s) => Math.abs(s.p.y - n.y) < 1.5 && Math.hypot(s.p.x - n.x, s.p.z - n.z) < 2.9)) continue; const p = V(n.x, n.y, n.z); if (!this.phys.hits(p, 0.42, 0.8, 1.45)) L.push({ p, t: -99, k: 0 }); } return L;
  }
  quiet(e) { // far from every enemy, out of their sight, and not where someone just appeared
    const foes = [...this.ents.values()].filter((o) => o.alive && this.enemies(e, o)); for (const s of this.marks) { let d = 99; for (const o of foes) d = Math.min(d, Math.hypot(o.pos.x - s.p.x, (o.pos.y - s.p.y) * 1.5, o.pos.z - s.p.z)); s.k = Math.min(d, 24) + Math.random() * 5 - (this.time - s.t < 8 ? 14 : 0) - (e.pos.distanceTo(s.p) < 9 ? 6 : 0); }
    const L = [...this.marks].sort((a, b) => b.k - a.k).filter((q, i) => i < 24 || q.k > 9).slice(0, 190); let best = L[0], least = 1e9; for (const s of L) { A.set(s.p.x, s.p.y + 1.35, s.p.z); let risk = 0; for (const o of foes) { B.set(o.pos.x, o.pos.y + eyeHeight(o.m), o.pos.z); const d = B.distanceTo(A), look = -Math.sin(o.yaw) * (A.x - B.x) - Math.cos(o.yaw) * (A.z - B.z) > d * 0.3; if (d < 70 && this.phys.clear(B, A)) risk += (look ? 1 : 0.35) * clamp(1.5 - d / 40, 0.25, 1.2); if (risk >= least) break; } if (risk < least) { least = risk; best = s; if (!risk) break; } } best.t = this.time; return best.p;
  }
  view(p) { let yaw = 0, far = -1; const c = Math.hypot(p.x, p.z) || 1; for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; fwd(a, 0, Dv); O.set(p.x, p.y + 1.5, p.z); const h = this.phys.ray(O, Dv, 40), d = (h ? h.dist : 40) - ((Dv.x * p.x + Dv.z * p.z) / c) * 4; if (d > far) { far = d; yaw = a; } } return yaw; } // face the open room, not a wall
  respawn(e) { const p = this.quiet(e), d = { id: e.id, p: p.toArray().map((v) => +v.toFixed(2)), yaw: +this.view(p).toFixed(2) }; this.applySpawn(d); this.emit('spawn', d); }
  applySpawn(d) { const e = this.ents.get(d.id); if (!e) return; this.put(e, ...d.p, d.yaw); e.safe = this.time + RULES.shield; } // nobody can hurt you until this runs out or you attack
  checkEnd() {
    if (this.phase !== 'live') return; if (this.mode === 'ffa') { const L = [...this.ents.values()], w = L.find((e) => e.kills >= RULES.kills) || (L.length === 1 ? L[0] : null); if (w) { w.wins = 1; w.earned += PAY.match; this.close(w.id, 'kills', true); } return; }
    let win = null, why = 'wiped'; const timeUp = this.clock <= 0; { const a = this.alive(0), b = this.alive(1); if (a && b && !timeUp) return; if (a !== b && (!a || !b || timeUp)) win = a > b ? 0 : 1; else if (timeUp) { const h = [0, 0]; for (const e of this.ents.values()) if (e.alive) h[e.team] += e.hp; win = Math.abs(h[0] - h[1]) < 0.5 ? null : h[0] > h[1] ? 0 : 1; } if (timeUp) why = 'time'; if (win != null) { this.score[win]++; for (const e of this.ents.values()) if (e.team === win) { e.earned += PAY.round; e.wins++; } } }
    const last = Math.max(...this.score) >= RULES.target; if (last) for (const e of this.ents.values()) if (e.team === win) e.earned += PAY.match; this.close(win, why, last);
  }
  close(win, why, last) {
    this.phase = 'over'; this.clock = RULES.after; this.final = last; this.emit('end', { win, why, score: this.score, last, wins: this.winsList(), stats: [...this.ents.values()].map((e) => [e.id, e.kills, e.deaths, e.assists, Math.round(e.dealt), e.earned, e.best]) });
  }
  // ---- damage (host only)
  hurt(id, dmg, by, part = 'body', o = {}) {
    if (!this.host || this.phase !== 'live') return; const e = this.ents.get(id), s = this.ents.get(by); if (!e?.alive || this.time < e.safe || !Number.isFinite(dmg) || dmg <= 0 || (s && s !== e && !this.enemies(s, e))) return; dmg = Math.min(dmg, 600); const real = Math.min(e.hp, dmg); e.hp -= dmg; e.hitBy = by; e.hitT = this.time; if (s && s !== e) { s.dealt += real; e.by.set(by, (e.by.get(by) || 0) + real); } this.emit('hurt', { id, by, dmg: Math.round(dmg), part, hp: Math.max(0, Math.round(e.hp)), mult: o.mult || 1 }); if (e.hp <= 0) this.kill(e, s, { part, ...o });
  }
  kill(e, s, o) { e.alive = false; e.hp = 0; e.deaths++; e.deadT = RULES.respawn; if (s && s !== e) { s.kills++; s.earned += PAY.kill + (o.part === 'head' ? PAY.head : 0) + Math.round(((o.mult || 1) - 1) * PAY.hot); } const as = []; for (const [id, d] of e.by) if (d > 30 && id !== s?.id) { const a = this.ents.get(id); if (a) { a.assists++; a.earned += PAY.assist; as.push(id); } } this.emit('kill', { id: e.id, by: s?.id || null, gun: o.dice ? 'dice' : s?.gun, head: o.part === 'head', mult: o.mult || 1, as, earned: s?.earned }); this.checkEnd(); }

  // ---- actions by whoever controls the entity
  spin(e) { if (!e.alive || e.slot.state === 'spin' || (this.phase !== 'live' && this.phase !== 'freeze')) return false; const r = roll(Math.random, e.lucky); e.lucky = false; this.startSpin(e, r); this.emit('spin', { id: e.id, w: r.w, r: r.r }); return true; }
  startSpin(e, r) { e.slot.start(r, e.g.spin, e.g.boost); }
  // Nearest thing along a ray: wall, floor or enemy.
  cast(o, d, self, far = 140) {
    const w = this.phys.ray(o, d, far); let t = w ? w.dist : far, hit = null, part = null; for (const e of this.ents.values()) { if (!e.alive || !this.enemies(self, e)) continue; const h = eyeHeight(e.m), H1 = height(e.m), lx = Math.cos(e.yaw) * e.m.lean * 0.46, lz = -Math.sin(e.yaw) * e.m.lean * 0.46; if (Math.abs(e.pos.x - o.x) + Math.abs(e.pos.z - o.z) > t * 1.5 + 2) continue; const y = e.pos.y; A.set(e.pos.x + lx, y + h + 0.03, e.pos.z + lz); B.copy(A).setY(A.y + 0.07); let k = rayCapsule(o, d, A, B, 0.15); if (k >= 0 && k < t) { t = k; hit = e; part = 'head'; } A.set(e.pos.x + lx * 0.8, y + h - 0.24, e.pos.z + lz * 0.8); B.set(e.pos.x, y + Math.max(0.3, H1 * 0.48), e.pos.z); k = rayCapsule(o, d, A, B, 0.27); if (k >= 0 && k < t) { t = k; hit = e; part = 'body'; } A.set(e.pos.x, y + 0.16, e.pos.z); k = rayCapsule(o, d, A, B, 0.2); if (k >= 0 && k < t) { t = k; hit = e; part = 'legs'; } }
    return { t, e: hit, part, wall: hit ? null : w, p: V(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t) };
  }
  spread(e) { const g = e.g, m = e.m, sp = Math.hypot(e.vel.x, e.vel.z); return lerp(g.hip * (1 + sp * 0.075), g.ads * (1 + sp * 0.12), m.ads) * (m.ground ? 1 : 1.7) * (m.crouch > 0.6 && m.ground ? 0.72 : 1) + e.bloom * g.hip * 0.32 * (1 - m.ads * 0.55); }
  fire(e) {
    if (!e.alive || this.phase !== 'live' || e.cool > 0 || e.slot.state === 'spin' || e.ammo <= 0 || e.m.mantle) return false; const g = e.g, mult = e.slot.mult, n = g.pellets || 1, sp = this.spread(e); e.ammo--; e.safe = 0; e.cool = 1 / g.rate; e.bloom = Math.min(3, e.bloom + 0.42); eyePos(e, O); const o = O.clone(), to = [], sum = new Map();
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * sp; fwd(e.yaw + Math.cos(a) * r / Math.max(0.3, Math.cos(e.pitch)), e.pitch + Math.sin(a) * r, Dv); const h = this.cast(o, Dv, e); to.push([+h.p.x.toFixed(2), +h.p.y.toFixed(2), +h.p.z.toFixed(2), h.e ? 'hit' : h.wall ? h.wall.surf : '', ...(h.wall ? h.wall.normal.toArray().map((v) => +v.toFixed(2)) : [])]); if (h.e) { const fall = lerp(1, 0.5, clamp((h.t - g.fall[0]) / (g.fall[1] - g.fall[0]))), d = g.dmg * mult * PART[h.part] * fall, s = sum.get(h.e) || { d: 0, part: h.part }; s.d += d; if (h.part === 'head') s.part = 'head'; sum.set(h.e, s); } }
    this.emit('shot', { id: e.id, o: o.toArray().map((v) => +v.toFixed(2)), to, w: e.slot.state === 'hot' ? e.slot.res.w : 8 }); for (const [t, s] of sum) { if (this.host) this.hurt(t.id, s.d, e.id, s.part, { mult }); else this.send('claim', { id: t.id, dmg: +s.d.toFixed(1), part: s.part, mult }); } if (this.host) for (const b of this.ents.values()) if (b.brain && b.alive && this.enemies(e, b)) b.brain.heard(e.pos, e.id); return true;
  }
  throwDice(e) { if (!e.alive || this.phase !== 'live' || e.dice <= 0) return false; e.dice--; e.safe = 0; eyePos(e, O); fwd(e.yaw, e.pitch, Dv); const p = O.clone().addScaledVector(Dv, 0.35), v = Dv.clone().multiplyScalar(15.5).add(V(0, 3.1, 0)).addScaledVector(e.vel, 0.5), d = { id: e.id, p: p.toArray(), v: v.toArray(), a: 1 + (Math.random() * 6 | 0), b: 1 + (Math.random() * 6 | 0) }; this.emit('dice', d); this.addDice(d); return true; }
  addDice(d) { this.dice.push({ by: d.id, p: V(...d.p), v: V(...d.v), a: d.a, b: d.b, t: 1.55 }); }

  tick(dt) {
    this.time += dt; this.pathBudget = 2; const ffa = this.mode === 'ffa', race = ffa && this.phase === 'live'; if (this.phase !== 'idle') this.clock += race ? dt : -dt; // a race has no time limit
    if (this.host) { if (this.phase === 'freeze' && this.clock <= 0) { this.phase = 'live'; this.clock = ffa ? 0 : RULES.time; this.emit('live', {}); } else if (!ffa && this.phase === 'live' && this.clock <= 0) this.checkEnd(); else if (this.phase === 'over' && this.clock <= 0) { if (this.final) { this.phase = 'done'; this.clock = 0; this.emit('done', { score: this.score }); } else this.startRound(); } }
    for (const e of this.ents.values()) {
      e.slot.update(dt, (ev, i) => { if (ev === 'win') { e.ammo = e.g.mag; const w = WINS[i]; if (w.mult > e.best) e.best = w.mult; if (i === 0 && this.host) e.earned += PAY.jackpot; } this.on('slot', { id: e.id, ev, i }); }); if (e.cool > 0) e.cool -= dt; e.bloom = Math.max(0, e.bloom - dt * 5.5); if (!e.alive) { if (race && (e.deadT -= dt) <= 0 && this.host) this.respawn(e); continue; }
      if (this.local(e)) { if (e.brain) e.brain.tick(dt); const i = e.in; if (this.phase === 'live' || this.phase === 'over') move(e, i, dt, this.phys, e.g.move, (k, d) => this.emit('fx', { id: e.id, k, d: typeof d === 'number' ? +d.toFixed(1) : undefined })); if (i.spin) this.spin(e); if (i.fire && (e.g.auto || !e.held)) { if (e.ammo <= 0 && e.slot.state !== 'spin') { if (!e.held || e.bot) { this.on('dry', { id: e.id }); this.spin(e); } } else this.fire(e); } e.held = i.fire; if (i.dice && !e.diceHeld) this.throwDice(e); e.diceHeld = i.dice; }
      if (this.host && this.phase === 'live') { if (this.time - e.hitT > 5.5 && e.hp < 100) e.hp = Math.min(100, e.hp + 9 * dt); for (const q of this.picks) if (q.on && Math.abs(q.p.x - e.pos.x) < 0.9 && Math.abs(q.p.z - e.pos.z) < 0.9 && Math.abs(q.p.y - e.pos.y) < 1.2) { if (q.kind === 'martini' && e.hp >= 99) continue; if (q.kind === 'token' && e.lucky) continue; q.on = false; q.t = 24; this.emit('pick', { i: q.i, id: e.id }); this.applyPick(q, e); } }
    }
    if (this.host && this.phase === 'live') for (const q of this.picks) if (!q.on && (q.t -= dt) <= 0) { q.on = true; this.emit('refill', { i: q.i }); }
    for (const d of this.dice) { d.t -= dt; d.v.y -= 19 * dt; const l = d.v.length() * dt; if (l > 1e-4) { Dv.copy(d.v).normalize(); const h = this.phys.ray(d.p, Dv, l + 0.09); if (h) { d.p.copy(h.point).addScaledVector(h.normal, 0.09); const k = d.v.dot(h.normal); d.v.addScaledVector(h.normal, -1.45 * k).multiplyScalar(0.68); if (Math.abs(k) > 1.4) this.on('clack', { p: d.p }); } else d.p.addScaledVector(d.v, dt); } if (d.t <= 0 && !d.gone) { d.gone = true; this.on('boom', { p: d.p.clone(), a: d.a, b: d.b, id: d.by }); if (this.host) { const s = this.ents.get(d.by), pw = 9 * (d.a + d.b); if (s) for (const e of this.ents.values()) { if (!e.alive || (e !== s && !this.enemies(s, e))) continue; A.set(e.pos.x, e.pos.y + 0.9, e.pos.z); const r = A.distanceTo(d.p); if (r > 5 || !this.phys.clear(V(d.p.x, d.p.y + 0.25, d.p.z), A.clone())) continue; this.hurt(e.id, pw * (1 - (r / 5) ** 1.5) * (e === s ? 0.5 : 1), d.by, 'body', { dice: true }); } } } }
    if (this.dice.some((d) => d.gone)) this.dice = this.dice.filter((d) => !d.gone);
  }
  applyPick(q, e) { if (q.kind === 'martini') e.hp = Math.min(100, e.hp + 50); else e.lucky = true; }
}
export { WINS };
