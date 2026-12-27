// The Grand Lobby for the browser: the described place plus the roulette wheel turning overhead.
import * as THREE from 'three';
import { indoors } from './indoors.js';
import { buildLobby, LSUN, LVOL, WHEEL } from './lobby-map.js';
import { wheelTexture } from './casino-world.js';
import { lit } from './pipeline.js';
import { Effects } from './fx.js';
import { merge, chamferBox, cyl, lathe, boxUV, M4 } from './geo.js';
import { damp } from './util.js';
import LIGHT from './lobbyvol.js';

const { PI, sin, cos } = Math;
export function buildLobbyWorld(pipe, W, q) {
  const M = W.mat, K = indoors(pipe, W, q, buildLobby(), LIGHT, LVOL, { dir: LSUN, color: '#ffb676', power: 9.5, beam: [13, 8.2, 4.1], haze: [0.020, 0.014, 0.012, 0.020], exposure: 1.06, box: [34, 30], map: 3072, eye: [0, 2.8, 5.6] }), scene = K.scene;
  // the hanging wheel spins up at the start of every round
  const g = new THREE.Group(), turn = K.wheel = new THREE.Group(); g.position.set(0, WHEEL.y, 0); const t = wheelTexture(), face = new THREE.Mesh(new THREE.CircleGeometry(WHEEL.r, 96).rotateX(PI / 2), lit(new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: new THREE.Color(1.5, 1.35, 1.1), roughness: 0.3 }), { key: 'KE' })); turn.add(face); const l = [];
  const add = (o, m) => { if (m) o.applyMatrix4(m); boxUV(o, 0.6); l.push(o); }; add(new THREE.TorusGeometry(WHEEL.r, 0.17, 12, 96).rotateX(PI / 2)); add(new THREE.TorusGeometry(WHEEL.r * 0.5, 0.06, 8, 72).rotateX(PI / 2)); add(lathe([[0, -0.62], [0.3, -0.5], [0.42, -0.2], [1.0, -0.06], [1.05, 0]], 48)); for (let i = 0; i < 37; i++) { const a = ((i + 0.5) / 37) * PI * 2, r = WHEEL.r * 0.75; add(chamferBox(WHEEL.r * 0.5, 0.12, 0.045, 0.01), M4(cos(a) * r, -0.05, sin(a) * r, -a)); } add(lathe([[WHEEL.r, 0.02], [WHEEL.r * 0.8, 0.5], [0.8, 0.9], [0.3, 1.2], [0, 1.2]], 72)); const metal = new THREE.Mesh(merge(l), M.gold); metal.castShadow = true; turn.add(metal); g.add(turn);
  const rod = new THREE.Mesh(boxUV(cyl(0.09, 12 - WHEEL.y - 1.1, 14, 0.01), 0.6), M.gold); rod.position.y = 1.1; g.add(rod); const ball = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 14), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.6, 3.8) })); g.add(ball); scene.add(g);
  let speed = 0.12, ang = 0, ballV = 0; K.pull = () => { speed = 5.5; ballV = -7.5; };
  K.fx = new Effects(K); K.animateCity = () => {};
  K.update = (dt, time, cam) => { speed = damp(speed, 0.12, 0.75, dt); ballV = damp(ballV, 0, 0.8, dt); turn.rotation.y += speed * dt; ang += (ballV + 0.12) * dt; const r = WHEEL.r * (0.9 - 0.1 * Math.min(1, Math.max(0, 1 - Math.abs(ballV) / 3))); ball.position.set(cos(ang) * r, -0.24, sin(ang) * r); if (K.mainSign) K.mainSign.material.color.setScalar(4.2 * (sin(time * 0.7) > 0.985 ? 0.4 : 1)); K.lights(dt, cam); };
  return K;
}
