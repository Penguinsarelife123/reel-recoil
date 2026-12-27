// Plays whole matches between bots with no graphics and checks the rules hold.
import { buildArena } from '../src/arena.js';
import { Physics } from '../src/physics.js';
import { Nav } from '../src/nav.js';
import { Sim, RULES } from '../src/sim.js';
import { GUNS } from '../src/guns-data.js';
const arena = buildArena(), phys = new Physics(arena), nav = new Nav(phys); let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('FAIL', m); } };
for (const [mode, skill] of [['teams', 1], ['teams', 2], ['ffa', 1]]) {
  const ev = {}, kg = {}, len = []; let t0 = 0, far = 0; const dist = []; const sim = new Sim(arena, { mode, skill, phys, nav, on: (t, d) => { ev[t] = (ev[t] || 0) + 1; if (t === 'kill') { kg[d.gun] = (kg[d.gun] || 0) + 1; } if (t === 'live') t0 = sim.time; if (t === 'end') len.push(+(sim.time - t0).toFixed(0)); if (t === 'slot' && d.ev === 'win') ev['win' + d.i] = (ev['win' + d.i] || 0) + 1; } });
  for (let i = 0; i < RULES.size; i++) sim.add({ id: 'b' + i, name: 'Bot ' + i, bot: true, team: i % 2, gun: GUNS[(i * 3 + 1) % 8].id }); sim.startMatch(); const w0 = performance.now(); let n = 0; const trail = new Map(); while (sim.phase !== 'done' && n < 60 * 60 * 45) { sim.tick(1 / 60); n++; for (const e of sim.ents.values()) { ok(Number.isFinite(e.pos.x + e.pos.y + e.pos.z), 'position is a number'); ok(e.pos.y > -1, 'nobody falls out of the map ' + e.pos.toArray()); const l = trail.get(e.id); if (l && n % 60 === 0) { dist.push(l.distanceTo(e.pos)); l.copy(e.pos); } else if (!l) trail.set(e.id, e.pos.clone()); } if (fail > 5) break; }
  const top = mode === 'teams' ? Math.max(...sim.score) : Math.max(...[...sim.ents.values()].map((e) => e.wins)); ok(sim.phase === 'done', mode + ' match finishes'); ok(top === RULES.target, 'winner has exactly 5, got ' + top); void far;
  console.log(`${mode} skill ${skill}: ${sim.phase}, score ${mode === 'teams' ? sim.score.join('-') : [...sim.ents.values()].map((e) => e.wins).join('/')}, rounds ${sim.round}, round seconds ${len.join(',')}, match ${(sim.time / 60).toFixed(1)} min, simulated in ${((performance.now() - w0) / 1000).toFixed(1)}s (${((performance.now() - w0) / n).toFixed(2)} ms/tick)`);
  console.log('  events', JSON.stringify(ev)); console.log('  kills by gun', JSON.stringify(kg), 'avg metres/second', (dist.reduce((a, b) => a + b, 0) / dist.length).toFixed(2));
}
console.log(fail ? `${fail} problems` : 'all rules hold'); process.exit(fail ? 1 : 0);
