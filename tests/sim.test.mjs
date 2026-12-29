// Plays whole matches between bots with no graphics and checks the rules hold.
import { buildArena } from '../src/arena.js';
import { buildLobby } from '../src/lobby-map.js';
import { Physics } from '../src/physics.js';
import { Nav } from '../src/nav.js';
import { Sim, RULES } from '../src/sim.js';
import { GUNS } from '../src/guns-data.js';
import { V } from '../src/util.js';
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('FAIL', m); } };
const ready = (a) => { const phys = new Physics(a), nav = new Nav(phys); // every place that matters must be free to stand in and reachable
  for (const p of [...a.spawns.flat(), ...a.ffa, ...a.pickups, ...a.poi.map(([x, y, z]) => ({ x, y, z }))]) { const v = V(p.x, p.y, p.z), n = nav.N[nav.near(v)]; ok(n && Math.hypot(n.x - p.x, n.z - p.z) < 0.8 && Math.abs(n.y - p.y) < 0.6 && !phys.hits(v, 0.33, 0.78, 1.45), `${a.name}: ${[p.x, p.y, p.z]} is blocked or cut off`); } return { arena: a, phys, nav }; };
const roof = ready(buildArena()), lobby = ready(buildLobby());
for (const [{ arena, phys, nav }, mode, skill] of [[roof, 'teams', 1], [roof, 'teams', 2], [roof, 'ffa', 1], [roof, 'ffa', 2], [lobby, 'teams', 1], [lobby, 'teams', 2], [lobby, 'ffa', 1], [lobby, 'ffa', 2]]) {
  const ev = {}, kg = {}, len = []; let t0 = 0, far = 0; const dist = []; const sim = new Sim(arena, { mode, skill, phys, nav, on: (t, d) => { ev[t] = (ev[t] || 0) + 1; if (t === 'kill') { kg[d.gun] = (kg[d.gun] || 0) + 1; } if (t === 'live') t0 = sim.time; if (mode === 'ffa') race(t, d); if (t === 'end') len.push(+(sim.time - t0).toFixed(0)); if (t === 'slot' && d.ev === 'win') ev['win' + d.i] = (ev['win' + d.i] || 0) + 1; } });
  // free for all: everyone comes back after three seconds, somewhere free, far from enemies, and safe for a moment
  const died = new Map(), born = new Map(), gap = [], seen = [], life = []; function race(t, d) {
    if (t === 'kill') { died.set(d.id, sim.time); if (born.has(d.id)) life.push(sim.time - born.get(d.id)); }
    if (t === 'hurt') { const b = born.get(d.id); ok(b == null || sim.time - b >= RULES.shield - 0.02 || sim.ents.get(d.id).safe === 0, `${d.id} was hurt while protected`); }
    if (t === 'spawn') { const e = sim.ents.get(d.id), w = sim.time - died.get(d.id); ok(Math.abs(w - RULES.respawn) < 0.05, `respawned after ${w.toFixed(2)} s`); ok(e.alive && e.hp === 100 && e.ammo === e.g.mag && e.dice === RULES.dice, 'comes back fresh'); ok(!phys.hits(e.pos, 0.33, 0.78, 1.45) && phys.floor(V(e.pos.x, e.pos.y + 0.1, e.pos.z), 0.62, 0.6), `spawned inside something at ${d.p}`); born.set(d.id, sim.time); let near = 99, eye = false; for (const o of sim.ents.values()) if (o !== e && o.alive) { near = Math.min(near, o.pos.distanceTo(e.pos)); if (phys.clear(V(o.pos.x, o.pos.y + 1.6, o.pos.z), V(e.pos.x, e.pos.y + 1.3, e.pos.z))) eye = true; } gap.push(near); seen.push(eye ? 1 : 0); }
  }
  for (let i = 0; i < RULES.size; i++) sim.add({ id: 'b' + i, name: 'Bot ' + i, bot: true, team: i % 2, gun: GUNS[(i * 3 + 1) % 8].id }); sim.startMatch(); const w0 = performance.now(); let n = 0; const trail = new Map(); while (sim.phase !== 'done' && n < 60 * 60 * 45) { sim.tick(1 / 60); n++; for (const e of sim.ents.values()) { ok(Number.isFinite(e.pos.x + e.pos.y + e.pos.z), 'position is a number'); ok(e.pos.y > -1, 'nobody falls out of the map ' + e.pos.toArray()); const l = trail.get(e.id); if (l && n % 60 === 0) { dist.push(l.distanceTo(e.pos)); l.copy(e.pos); } else if (!l) trail.set(e.id, e.pos.clone()); } if (fail > 5) break; }
  ok(sim.phase === 'done', mode + ' match finishes'); const P = [...sim.ents.values()]; void far; if (mode === 'teams') { const top = Math.max(...sim.score); ok(top === RULES.target, 'winner has exactly 5, got ' + top); ok(!ev.spawn, 'nobody respawns in teams'); }
  else { const k = P.map((e) => e.kills).sort((a, b) => b - a), q = (l, f) => [...l].sort((a, b) => a - b)[Math.floor(l.length * f)]; ok(k[0] === RULES.kills && k[1] < RULES.kills, 'one winner with exactly 30, got ' + k.slice(0, 3)); ok(P.filter((e) => e.wins).length === 1 && P.find((e) => e.wins).kills === RULES.kills, 'the one with 30 wins'); ok(ev.round === 1 && ev.end === 1, 'one race, not rounds'); console.log(`  ${gap.length} respawns: nearest enemy ${q(gap, 0.02).toFixed(0)} m at worst, ${q(gap, 0.5).toFixed(0)} m typical; in sight of someone ${(seen.reduce((a, b) => a + b, 0) / seen.length * 100).toFixed(1)}%; lives last ${q(life, 0.5).toFixed(0)} s typical, under 3 s ${(life.filter((x) => x < 3).length / life.length * 100).toFixed(1)}%`); }
  console.log(`${arena.name}, ${mode} skill ${skill}: ${sim.phase}, score ${mode === 'teams' ? `${sim.score.join('-')}, round seconds ${len.join(',')}` : P.map((e) => e.kills).sort((a, b) => b - a).join('/')}, chips each ${Math.round(P.reduce((a, e) => a + e.earned, 0) / P.length)}, match ${(sim.time / 60).toFixed(1)} min, simulated in ${((performance.now() - w0) / 1000).toFixed(1)}s (${((performance.now() - w0) / n).toFixed(2)} ms/tick)`);
  console.log('  events', JSON.stringify(ev)); console.log('  kills by gun', JSON.stringify(kg), 'avg metres/second', (dist.reduce((a, b) => a + b, 0) / dist.length).toFixed(2));
}
console.log(fail ? `${fail} problems` : 'all rules hold'); process.exit(fail ? 1 : 0);
