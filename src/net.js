// Friends connect browser to browser. A free matchmaking server only swaps addresses for the room
// code; after that, all game traffic goes directly between players, with the host in charge.
import { Peer } from 'peerjs';

const PRE = 'reel-recoil-v1-', ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const newCode = () => Array.from({ length: 5 }, () => ABC[(Math.random() * ABC.length) | 0]).join('');
export const cleanCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
const broker = () => { const q = new URLSearchParams(location.search).get('broker'); if (!q || !/^(localhost|127\.0\.0\.1):\d+$/.test(q)) return {}; const [host, port] = q.split(':'); return { host, port: +port, path: '/', secure: false }; }; // only for local tests
const WHY = { 'peer-unavailable': 'No open room has that code. Check it with your friend.', network: 'Could not reach the matchmaking server. Check your internet connection.', 'server-error': 'The matchmaking server is not responding. Try again in a minute.', 'socket-error': 'Could not reach the matchmaking server. Check your internet connection.', 'browser-incompatible': 'This browser cannot connect to friends. Use a current Chrome, Edge or Firefox.', webrtc: 'The connection to your friend failed. A strict network or VPN may be blocking it.' };
export const reason = (e) => WHY[e?.type] || 'The connection failed. Try again.';

export class Room {
  constructor(on) { this.on = on; this.peers = new Map(); this.n = 0; this.isHost = false; this.code = null; this.closed = false; }
  host(tries = 4) { this.isHost = true; return new Promise((ok, no) => { const code = newCode(), p = this.peer = new Peer(PRE + code, { debug: 0, ...broker() }); let open = false; const to = setTimeout(() => { if (!open) { p.destroy(); no({ type: 'server-error' }); } }, 15000);
    p.on('open', () => { open = true; clearTimeout(to); this.code = code; ok(code); }); p.on('error', (e) => { if (e.type === 'unavailable-id' && tries > 0) { clearTimeout(to); p.destroy(); this.host(tries - 1).then(ok, no); } else if (!open) { clearTimeout(to); no(e); } }); p.on('disconnected', () => { if (!this.closed && !p.destroyed) setTimeout(() => { try { p.reconnect(); } catch { /* the room stays open for people already in it */ } }, 1500); }); p.on('connection', (c) => this.accept(c)); }); }
  accept(c) { c.on('open', () => { const id = 'p' + (++this.n), q = { id, c, fast: this.fast(c, (m) => this.on.msg?.(id, m)) }; this.peers.set(id, q); c.on('data', (m) => { if (m && typeof m === 'object' && this.peers.has(id)) this.on.msg?.(id, m); }); const bye = () => { if (this.peers.delete(id)) this.on.leave?.(id); }; c.on('close', bye); c.on('error', bye); this.watch(c, bye); this.on.join?.(id); }); }
  join(code) { return new Promise((ok, no) => { const p = this.peer = new Peer({ debug: 0, ...broker() }); let open = false; const fail = (e) => { if (!open) { clearTimeout(to); p.destroy(); no(e); } }, to = setTimeout(() => fail({ type: 'webrtc' }), 20000); p.on('error', fail); p.on('open', () => { const c = p.connect(PRE + cleanCode(code), { reliable: true }); c.on('open', () => { open = true; clearTimeout(to); this.code = cleanCode(code); const q = { id: 'host', c, fast: this.fast(c, (m) => this.on.msg?.('host', m)) }; this.peers.set('host', q); c.on('data', (m) => { if (m && typeof m === 'object') this.on.msg?.('host', m); }); const bye = () => { if (this.peers.delete('host')) this.on.closed?.(); }; c.on('close', bye); c.on('error', bye); this.watch(c, bye); ok(); }); c.on('error', fail); }); }); }
  watch(c, bye) { const pc = c.peerConnection; pc?.addEventListener('connectionstatechange', () => { if (pc.connectionState === 'failed' || pc.connectionState === 'closed') bye(); }); }
  // Positions go over a lossy channel: a late position is worthless, so it is never resent.
  fast(c, on) { try { const d = c.peerConnection.createDataChannel('fast', { negotiated: true, id: 101, ordered: false, maxRetransmits: 0 }); d.onmessage = (e) => { try { on(JSON.parse(e.data)); } catch { /* skip a damaged packet */ } }; return d; } catch { return null; } }
  send(m, to, except) { for (const [id, q] of this.peers) if ((to == null || id === to) && id !== except && q.c.open) q.c.send(m); }
  quick(m, to, except) { const s = JSON.stringify(m); for (const [id, q] of this.peers) { if ((to != null && id !== to) || id === except) continue; if (q.fast?.readyState === 'open') { if (q.fast.bufferedAmount < 60000) q.fast.send(s); } else if (q.c.open) q.c.send(m); } }
  close() { this.closed = true; for (const q of this.peers.values()) q.c.close(); this.peers.clear(); this.peer?.destroy(); }
}

const r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000;
export const pack = (e) => [r2(e.pos.x), r2(e.pos.y), r2(e.pos.z), r2(e.vel.x), r2(e.vel.y), r2(e.vel.z), r3(e.yaw), r3(e.pitch), r2(e.m.crouch), r2(e.m.slide), r2(e.m.lean), r2(e.m.ads), e.m.ground ? 1 : 0, e.ammo, Math.round(e.hp)];
// Keeps a short history per player and plays it back slightly late, so movement stays smooth.
export function feed(e, s, now) { if (!Array.isArray(s) || s.length < 15 || !s.every(Number.isFinite)) return; const n = e.net ||= { b: [] }; n.b.push([now, s]); if (n.b.length > 24) n.b.shift(); }
export function follow(e, now, delay) {
  const b = e.net?.b; if (!b?.length) return; const t = now - delay; let i = b.length - 1; while (i > 0 && b[i][0] > t) i--; const [ta, a] = b[i], n = b[i + 1]; let q = a, k = 0; if (n) { q = n[1]; k = Math.min(1, Math.max(0, (t - ta) / Math.max(1e-3, n[0] - ta))); }
  const L = (j) => a[j] + (q[j] - a[j]) * k, ex = n ? 0 : Math.min(0.15, Math.max(0, t - ta)); if (Math.hypot(q[0] - a[0], q[2] - a[2]) > 6) { k = 1; } e.pos.set(L(0) + a[3] * ex, L(1), L(2) + a[5] * ex); e.vel.set(L(3), L(4), L(5)); let d = (q[6] - a[6]) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; e.yaw = a[6] + d * k; e.pitch = L(7); e.m.crouch = L(8); e.m.slide = L(9); e.m.lean = L(10); e.m.ads = L(11); e.m.ground = !!a[12]; if (a[12]) e.m.airT = 0; else e.m.airT = 0.3;
}
