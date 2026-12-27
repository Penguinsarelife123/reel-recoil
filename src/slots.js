// The gamble: every spin is one draw from this table, and the reels are set to match it.
import { SYMBOLS } from './symbols.js';

export const WINS = [
  { id: 'seven', label: 'JACKPOT', mult: 5, p: 0.025, tier: 5, color: '#ffd45a' },
  { id: 'gem', label: 'Triple gems', mult: 4, p: 0.045, tier: 4, color: '#6fe3ff' },
  { id: 'clover', label: 'Triple clovers', mult: 3.2, p: 0.06, tier: 3, color: '#5dffa0' },
  { id: 'bell', label: 'Triple bells', mult: 2.7, p: 0.08, tier: 3, color: '#ffbe4a' },
  { id: 'bar', label: 'Triple bars', mult: 2.3, p: 0.1, tier: 2, color: '#ffe9c0' },
  { id: 'shoe', label: 'Triple horseshoes', mult: 2, p: 0.11, tier: 2, color: '#a8d4f5' },
  { id: 'cherry', label: 'Triple cherries', mult: 1.75, p: 0.13, tier: 2, color: '#ff6b7d' },
  { id: 'pair', label: 'Pair', mult: 1.35, p: 0.27, tier: 1, color: '#f0dfb8' },
  { id: 'bust', label: 'Bust', mult: 1, p: 0.18, tier: 0, color: '#8f8a80' },
];
export const EXPECTED = WINS.reduce((a, w) => a + w.p * w.mult, 0);
export function roll(R = Math.random, lucky = false) {
  let r = R(), w = 0; if (lucky) { const good = WINS.slice(0, 7), sum = good.reduce((a, x) => a + x.p, 0); r *= sum; } for (; w < WINS.length - 1; w++) if ((r -= WINS[w].p) < 0) break;
  const W = WINS[w], n = SYMBOLS.length, pick = () => (R() * n) | 0; let a = pick(), b, c;
  if (w < 7) a = b = c = SYMBOLS.indexOf(W.id); else if (W.id === 'pair') { do b = pick(); while (b === a); c = pick() % 3; const t = [a, a, a]; t[c] = b; [a, b, c] = t; } else { do b = pick(); while (b === a); do c = pick(); while (c === a || c === b); }
  return { w, r: [a, b, c] };
}

// One gun's slot machine: cold -> spinning -> hot -> cold.
export class Slot {
  constructor() { this.state = 'cold'; this.t = 0; this.pos = [Math.random(), Math.random(), Math.random()]; this.res = null; this.reels = [0, 1, 2]; this.stopped = 3; this.boost = 0; this.boostMax = 1; }
  get win() { return this.state === 'hot' ? WINS[this.res.w] : null; }
  get mult() { return this.state === 'hot' ? WINS[this.res.w].mult : 1; }
  start(res, time, boost) { this.state = 'spin'; this.t = 0; this.time = time; this.res = res; this.reels = res.r; this.boostMax = boost; this.stopped = 0; this.from = [...this.pos]; }
  // Calls on(event, index) for 'tick', 'stop', 'win' and 'end'.
  update(dt, on = () => {}) {
    if (this.state === 'spin') {
      const p = this.t; this.t += dt; const at = [0.55, 0.78, 1].map((k) => k * this.time), n = SYMBOLS.length;
      for (let i = 0; i < 3; i++) { const goal = (this.reels[i] + 0.5) / n, end = Math.ceil(this.from[i] + at[i] * 2.6 - goal) + goal, u = Math.min(1, this.t / at[i]); this.pos[i] = this.from[i] + (end - this.from[i]) * (u < 1 ? u * (1.25 - 0.25 * u) : 1); if (p < at[i] && this.t >= at[i]) { this.stopped = i + 1; on('stop', i); } }
      if (Math.floor(p * 22) !== Math.floor(this.t * 22)) on('tick'); if (this.t >= this.time) { this.state = 'hot'; this.boost = this.boostMax; on('win', this.res.w); }
    } else if (this.state === 'hot') { this.boost -= dt; if (this.boost <= 0) { this.state = 'cold'; this.boost = 0; on('end'); } }
  }
  reset() { this.state = 'cold'; this.boost = 0; this.stopped = 3; }
}
