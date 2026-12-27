// Gun numbers for the shop and the rules. No graphics here, so the simulation can import it.
export const GUNS = [
  { id: 'penny', name: 'Penny Pincher', kind: 'Pistol', price: 0, dmg: 20, rate: 6, auto: false, mag: 12, spin: 1.15, boost: 5, hip: 0.018, ads: 0.004, kick: 1, fall: [18, 42], zoom: 1.25, move: 1.04, blurb: 'Where everyone starts. Honest, light and quick on the draw.' },
  { id: 'nickel', name: 'Quick Nickel', kind: 'Machine pistol', price: 2000, dmg: 12, rate: 12.5, auto: true, mag: 22, spin: 0.55, boost: 4, hip: 0.026, ads: 0.010, kick: 0.62, fall: [13, 32], zoom: 1.2, move: 1.06, tag: 'Fastest spin', blurb: 'Twin flywheels finish a spin in half a second. Gamble constantly.' },
  { id: 'change', name: 'Loose Change', kind: 'Submachine gun', price: 3000, dmg: 12, rate: 15.5, auto: true, mag: 34, spin: 1.1, boost: 5, hip: 0.024, ads: 0.010, kick: 0.6, fall: [15, 36], zoom: 1.25, move: 1.0, tag: 'Fastest fire', blurb: 'A coin drum that empties itself at fifteen rounds a second.' },
  { id: 'full', name: 'Full House', kind: 'Shotgun', price: 4000, dmg: 12, rate: 1.5, auto: false, mag: 5, pellets: 9, spin: 1.2, boost: 6, hip: 0.052, ads: 0.038, kick: 2.6, fall: [8, 20], zoom: 1.15, move: 0.98, blurb: 'Nine pellets a pull. With triple gems, one is plenty.' },
  { id: 'house', name: 'House Edge', kind: 'Assault rifle', price: 5000, dmg: 21, rate: 9, auto: true, mag: 28, spin: 1.2, boost: 5.5, hip: 0.024, ads: 0.0045, kick: 0.85, fall: [28, 60], zoom: 1.45, move: 0.96, tag: 'All-rounder', blurb: 'Walnut, brass and steady odds at any distance.' },
  { id: 'roller', name: 'High Roller', kind: 'Hand cannon', price: 6000, dmg: 54, rate: 2.3, auto: false, mag: 6, spin: 1.25, boost: 5.5, hip: 0.022, ads: 0.003, kick: 2.8, fall: [24, 55], zoom: 1.4, move: 1.0, tag: 'Hardest hitting sidearm', blurb: 'A roulette wheel for a cylinder. Two shots cold, one shot hot.' },
  { id: 'marker', name: 'The Marker', kind: 'Marksman rifle', price: 7500, dmg: 80, rate: 1.05, auto: false, mag: 5, spin: 1.45, boost: 7, hip: 0.07, ads: 0.0004, kick: 3.2, fall: [80, 140], zoom: 3.6, move: 0.92, scope: true, tag: 'Most damage', blurb: 'Call in the debt from across the roof. A headshot always clears it.' },
  { id: 'bandit', name: 'One-Armed Bandit', kind: 'Light machine gun', price: 9000, dmg: 17, rate: 11, auto: true, mag: 70, spin: 1.9, boost: 9, hip: 0.034, ads: 0.010, kick: 0.8, fall: [26, 58], zoom: 1.35, move: 0.86, tag: 'Longest boost', blurb: 'Slow to spin, but a good win keeps paying for nine seconds.' },
];
export const gunById = (id) => GUNS.find((g) => g.id === id) || GUNS[0];
export const TRACKS = [{ k: 'spin', name: 'Reel motor', text: 'faster spins' }, { k: 'rate', name: 'Trigger job', text: 'fire rate' }, { k: 'dmg', name: 'Loaded barrel', text: 'damage' }];
export const STEP = { spin: [0, 12, 22, 32], rate: [0, 7, 14, 21], dmg: [0, 7, 14, 21] };
export const upgradeCost = (g, lvl) => Math.round((300 + g.price * 0.08) * [1, 1.8, 3][lvl] / 50) * 50;
// Final numbers for a gun with its workshop levels applied.
export function tuned(id, up) { const g = gunById(id), u = up || {}, q = (k) => STEP[k][Math.min(3, Math.max(0, u[k] | 0))] / 100; return { ...g, spin: g.spin * (1 - q('spin')), rate: g.rate * (1 + q('rate')), dmg: g.dmg * (1 + q('dmg')) }; }
