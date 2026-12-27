# Reel Recoil

A first-person shooter on a rooftop casino. Every gun has a mini slot machine bolted to it: spin the reels, and the better the win, the harder you hit for the next few seconds. Then you spin again.

It runs in a desktop browser. Nothing to install.

**Play:** <https://penguinsarelife123.github.io/reel-recoil/>, or download [`docs/index.html`](docs/index.html) and double-click it.

## Playing with friends

1. In the lobby, press **Open a room**. You get a five-character code.
2. Press **Copy invite** and send it, or read the code out. Friends type it in and press **Join**.
3. Press **Play**. Friends join your side, and bots fill the table up to 10.

Everyone connects directly to the host's browser. GitHub only serves the page, and the free [PeerJS](https://peerjs.com) server only introduces the players to each other. The host needs to keep the tab open. Some school, work and VPN networks block direct connections.

## Controls

| Key | Action |
| --- | --- |
| W A S D, mouse | Move and look |
| Left mouse | Fire |
| Right mouse | Aim down sights |
| R | Spin the slot, which also reloads |
| Shift | Sprint (uses stamina) |
| Space | Jump, climb a ledge, or wall jump |
| C | Crouch, or slide while sprinting |
| Q and E | Lean |
| G | Throw the dice bomb: damage is whatever it rolls |
| Tab | Scoreboard |
| T | Chat |
| Esc | Pause |

## The reels

| Result | Damage | Chance |
| --- | --- | --- |
| Triple sevens | ×5 | 2.5% |
| Triple gems | ×4 | 4.5% |
| Triple clovers | ×3.2 | 6% |
| Triple bells | ×2.7 | 8% |
| Triple bars | ×2.3 | 10% |
| Triple horseshoes | ×2 | 11% |
| Triple cherries | ×1.75 | 13% |
| Pair | ×1.35 | 27% |
| Bust | ×1 | 18% |

Chips are play money, earned by playing. There is nothing to buy.

## Working on it

```
npm install
npm run build    # writes docs/index.html; copy it to the gh-pages branch to update the live game
npm test         # plays three full bot matches without graphics and checks the rules
npm run light    # re-bakes the arena's lighting after changing src/arena.js
```

| File | What it holds |
| --- | --- |
| `src/arena.js` | The map: shapes, colliders, lamps, spawns |
| `src/textures.js`, `src/world.js` | Materials with normal and displacement maps, water, neon, skyline |
| `src/pipeline.js`, `src/sky.js` | Planar reflections, contact shadows, volumetric light, bloom, atmospheric scattering |
| `src/look.js`, `src/body.js`, `src/rig.js` | Character options, the models built from them, animation |
| `src/guns-data.js`, `src/guns.js`, `src/slots.js` | Gun numbers, gun models, reel odds |
| `src/move.js`, `src/bots.js`, `src/sim.js` | Movement, bots, rounds and scoring |
| `src/net.js` | Rooms and player-to-player traffic |
| `src/ui.js`, `src/hud.js`, `src/main.js` | Menus, in-game display, and the loop that joins it all |

Built with [three.js](https://threejs.org), [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) and PeerJS.
