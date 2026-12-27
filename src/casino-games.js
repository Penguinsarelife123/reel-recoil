// The casino's rules and odds. No graphics here, so the tests can play millions of rounds.
// Every "pays" is the total handed back for one chip staked, so 2 means your chip plus one more.
import { SYMBOLS } from './symbols.js';
import { rng } from './util.js';

export const rnd = () => { const a = new Uint32Array(1); globalThis.crypto.getRandomValues(a); return a[0] / 4294967296; };
export const LIMITS = { slots: [10, 25, 50, 100, 250], blackjack: [25, 50, 100, 250, 500, 1000], roulette: [10, 25, 100, 250], wheel: [10, 25, 50, 100, 250], derby: [10, 50, 100, 250, 500] };

// ---- slot machines
export const SLOT_PAYS = [
  { id: 'seven', name: 'Three sevens', pays: 100, p: 0.001, tier: 5 }, { id: 'gem', name: 'Three gems', pays: 40, p: 0.0025, tier: 4 }, { id: 'clover', name: 'Three clovers', pays: 20, p: 0.005, tier: 4 }, { id: 'bell', name: 'Three bells', pays: 12, p: 0.0095, tier: 3 },
  { id: 'bar', name: 'Three bars', pays: 8, p: 0.0145, tier: 3 }, { id: 'shoe', name: 'Three horseshoes', pays: 5, p: 0.0235, tier: 2 }, { id: 'cherry', name: 'Three cherries', pays: 3, p: 0.045, tier: 2 }, { id: 'cherry2', name: 'Two cherries', pays: 2, p: 0.084, tier: 1 },
];
const CH = SYMBOLS.indexOf('cherry');
export function spinSlots(R = rnd) {
  const n = SYMBOLS.length, any = () => Math.floor(R() * n); let r = R(), w = null; for (const s of SLOT_PAYS) { if (r < s.p) { w = s; break; } r -= s.p; }
  if (w?.id === 'cherry2') { const reels = [CH, CH, CH], at = Math.floor(R() * 3); do reels[at] = any(); while (reels[at] === CH); return { reels, win: w, pays: w.pays }; } if (w) { const k = SYMBOLS.indexOf(w.id); return { reels: [k, k, k], win: w, pays: w.pays }; }
  for (;;) { const q = [any(), any(), any()]; if ((q[0] === q[1] && q[1] === q[2]) || q.filter((x) => x === CH).length === 2) continue; return { reels: q, win: null, pays: 0 }; }
}

// ---- blackjack: six decks shuffled for every hand, dealer stands on 17, blackjack pays 3 to 2
export const rank = (c) => c % 13, suit = (c) => Math.floor(c / 13) % 4, value = (c) => (rank(c) === 0 ? 11 : Math.min(10, rank(c) + 1));
export function total(cards) { let n = 0, aces = 0; for (const c of cards) { n += value(c); if (rank(c) === 0) aces++; } while (n > 21 && aces) { n -= 10; aces--; } return { n, soft: aces > 0 }; }
export class Blackjack {
  constructor(R = rnd) { this.R = R; this.state = 'bet'; this.you = []; this.house = []; }
  draw() { for (;;) { const i = Math.floor(this.R() * 312); if (!this.used.has(i)) { this.used.add(i); return i % 52; } } }
  deal(bet) { this.used = new Set(); this.bet = bet; this.doubled = false; this.you = [this.draw(), this.draw()]; this.house = [this.draw(), this.draw()]; this.state = 'play'; this.result = null; if (total(this.you).n === 21 || total(this.house).n === 21) this.settle(); return this; }
  hit() { if (this.state !== 'play') return; this.you.push(this.draw()); const t = total(this.you).n; if (t >= 21) this.stand(); }
  double() { if (this.state !== 'play' || this.you.length !== 2) return false; this.doubled = true; this.bet *= 2; this.you.push(this.draw()); this.stand(); return true; }
  stand() { if (this.state !== 'play') return; if (total(this.you).n <= 21) while (total(this.house).n < 17) this.house.push(this.draw()); this.settle(); }
  settle() { this.state = 'done'; const y = total(this.you).n, h = total(this.house).n, yb = y === 21 && this.you.length === 2, hb = h === 21 && this.house.length === 2; this.result = yb && !hb ? { kind: 'blackjack', pays: 2.5 } : hb && !yb ? { kind: 'lose', pays: 0, note: 'Dealer has blackjack' } : y > 21 ? { kind: 'bust', pays: 0 } : h > 21 ? { kind: 'win', pays: 2, note: 'Dealer busts' } : y > h ? { kind: 'win', pays: 2 } : y === h ? { kind: 'push', pays: 1 } : { kind: 'lose', pays: 0 }; }
}

// ---- roulette, single zero
export const RING = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
export const colour = (n) => (n === 0 ? 'green' : REDS.has(n) ? 'red' : 'black');
export const spinRoulette = (R = rnd) => Math.floor(R() * 37);
export function roulettePays(k, n) { if (k[0] === 'n') return +k.slice(1) === n ? 36 : 0; if (n === 0) return 0; const hit = { red: colour(n) === 'red', black: colour(n) === 'black', odd: n % 2 === 1, even: n % 2 === 0, low: n <= 18, high: n > 18 }; if (k in hit) return hit[k] ? 2 : 0; if (k[0] === 'd') return Math.ceil(n / 12) === +k[1] ? 3 : 0; if (k[0] === 'c') return ((n - 1) % 3) + 1 === +k[1] ? 3 : 0; return 0; }
export const ROULETTE_KEYS = [...Array.from({ length: 37 }, (_, i) => 'n' + i), 'red', 'black', 'odd', 'even', 'low', 'high', 'd1', 'd2', 'd3', 'c1', 'c2', 'c3'];

// ---- the big wheel: 40 wedges
export const PRIZES = [{ id: 'cherry', n: 18, pays: 2.1, color: '#b3142b' }, { id: 'bell', n: 10, pays: 3.8, color: '#c78a24' }, { id: 'clover', n: 6, pays: 6.3, color: '#12734d' }, { id: 'gem', n: 4, pays: 9.5, color: '#1c6f94' }, { id: 'seven', n: 2, pays: 19, color: '#15171a' }];
export const WEDGES = (() => { const N = 40, a = Array(N).fill(-1); [4, 3, 2, 1].forEach((k) => { for (let i = 0; i < PRIZES[k].n; i++) { let j = Math.round(((i + 0.13 * k) * N) / PRIZES[k].n) % N; while (a[j] >= 0) j = (j + 1) % N; a[j] = k; } }); return a.map((v) => (v < 0 ? 0 : v)); })();
export const spinWheel = (R = rnd) => { const at = Math.floor(R() * WEDGES.length); return { at, prize: WEDGES[at] }; };

// ---- the penguin derby. Races run on the clock, so everyone in the building watches the same one.
export const RACERS = [{ name: 'Waddles', color: '#d2334a' }, { name: 'Sir Slides', color: '#2f6fd0' }, { name: 'Tux', color: '#e8b13a' }, { name: 'Ice Ace', color: '#38c7b4' }, { name: 'Flapjack', color: '#e8782a' }, { name: 'Chilly Willa', color: '#a45fd0' }];
export const RACE = { bet: 24, run: 15, show: 8, len: 47 };
const CHANCE = [0.3, 0.22, 0.17, 0.13, 0.11, 0.07];
export const racePays = (p) => Math.floor((0.95 / p) * 10 + 1e-9) / 10;
export function raceCard(n) {
  const R = rng((n * 2654435761) >>> 0); for (let i = 0; i < 6; i++) R(); const ch = [...CHANCE]; for (let i = 5; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [ch[i], ch[j]] = [ch[j], ch[i]]; }
  const left = [0, 1, 2, 3, 4, 5], order = []; while (left.length) { let r = R() * left.reduce((a, i) => a + ch[i], 0), k = 0; while (k < left.length - 1 && (r -= ch[left[k]]) > 0) k++; order.push(left.splice(k, 1)[0]); }
  const time = Array(6); let t = 11 + R() * 0.7; for (const i of order) { time[i] = t; t += 0.1 + R() * 0.55; } const wob = order.map(() => [0, 1, 2].map((k) => (R() - 0.5) * [0.09, 0.055, 0.026][k])); return { n, chance: ch, pays: ch.map(racePays), order, winner: order[0], time, wob, slide: order.map(() => 0.22 + R() * 0.45) };
}
export const raceAt = (sec) => { const n = Math.floor(sec / RACE.len), t = sec - n * RACE.len; return { n, t, phase: t < RACE.bet ? 'bet' : t < RACE.bet + RACE.run ? 'run' : 'show', left: RACE.bet - t }; };
// How far penguin i has got t seconds into the race; 1 is the finish line.
export function raceProgress(c, i, t) { const u = t / c.time[i]; if (u <= 0) return 0; if (u >= 1) return 1 + Math.min(0.085, (u - 1) * 0.8 * Math.exp(-(u - 1) * 5)); const w = c.wob[i]; return u + w[0] * Math.sin(2 * Math.PI * u) + w[1] * Math.sin(3 * Math.PI * u) + w[2] * Math.sin(5 * Math.PI * u); }
// What each game hands back on average, for the board at the cashier.
export const RETURNS = { slots: SLOT_PAYS.reduce((a, s) => a + s.p * s.pays, 0), roulette: 36 / 37, wheel: Math.max(...PRIZES.map((p) => (p.n / 40) * p.pays)), derby: 0.945, blackjack: 0.99 };
