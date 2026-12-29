# Reel Recoil

A first-person shooter set in and on top of a casino. Every gun has a mini slot machine bolted to it: spin the reels, and the better the win, the harder you hit for the next few seconds. Then you spin again.

It runs in a desktop browser. Nothing to install.

**Play:** <https://penguinsarelife123.github.io/reel-recoil/>, or download [`docs/index.html`](docs/index.html) and double-click it.

## The modes

- **Teams, 5 v 5:** rounds. Clear out the other side to win one, first to 5 rounds wins the match. When you're out, you're out until the next round.
- **Free for all:** one non-stop race. First to 30 kills wins. You come back 3 seconds after you fall, away from the others, and nobody can hurt you for the first 1.5 seconds unless you attack first.

Bots fill every match up to 10 players.

## The maps

Every match flips a fair coin between two maps, and everyone in the room gets the same one.

| Map | What it is |
| --- | --- |
| Rooftop | A terrace at sunset around a giant slot machine, with a pool, a balcony and card walls to jump between |
| Grand Lobby | Inside the casino: a stained-glass atrium with a balcony all the way round, a prize car in the middle, a slot gallery and a bar as side lanes. One team starts in the bank vault, the other on a theatre stage |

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

## The casino floor

Press **Casino floor** in the lobby and the lift takes you down to a hall where nobody can shoot. Walk around, meet the friends in your room, and bet the chips you earned upstairs.

| Game | Pays back | How it works |
| --- | --- | --- |
| Blackjack (3 tables) | about 99% with careful play | Dealer stands on 17, blackjack pays 3 to 2, double on your first two cards |
| Roulette (2 tables) | 97.3% | One zero. Bet on numbers, dozens, columns, red or black |
| Slots (30 machines) | 95% | A win about every 5 spins, up to 100 times your bet |
| The Big Wheel | 94.5 to 95% | 40 wedges, five prizes from ×2.1 to ×19 |
| Penguin Derby | 93 to 95% | Six penguins, a new race every 47 seconds, the same race for everyone in the room |

The house keeps a little of every bet, so the reliable way to earn chips is still winning matches. The cashier shows these rates in the game. A bet is saved the moment you place it and a win the moment it is decided, so closing the page never loses either.

| Key | Action |
| --- | --- |
| W A S D, mouse | Walk and look |
| E | Sit down at a game, or leave it |
| Space | Spin or deal while seated |
| V | Switch between seeing your character and first person |
| Esc | Menu |

## Working on it

```
npm install
npm run build    # writes docs/index.html; copy it to the gh-pages branch to update the live game
npm test         # plays full bot matches on both maps and millions of casino rounds without graphics
npm run light    # re-bakes the lighting after changing any of the map files
```

| File | What it holds |
| --- | --- |
| `src/arena.js`, `src/lobby-map.js` | The two maps: shapes, colliders, lamps, spawns |
| `src/textures.js`, `src/world.js`, `src/indoors.js`, `src/lobby-world.js` | Materials with normal and displacement maps, water, neon, skyline, indoor rooms |
| `src/pipeline.js`, `src/sky.js` | Planar reflections, contact shadows, volumetric light, bloom, atmospheric scattering |
| `src/look.js`, `src/body.js`, `src/rig.js` | Character options, the models built from them, animation |
| `src/guns-data.js`, `src/guns.js`, `src/slots.js` | Gun numbers, gun models, reel odds |
| `src/move.js`, `src/bots.js`, `src/sim.js` | Movement, bots, rounds, respawns and scoring |
| `src/casino-games.js` | Casino rules and odds |
| `src/casino-map.js`, `src/casino-world.js`, `src/casino.js` | The hall, its moving parts, and playing in it |
| `src/cards.js`, `src/penguin.js` | Playing cards and penguins |
| `src/net.js` | Rooms and player-to-player traffic |
| `src/ui.js`, `src/hud.js`, `src/main.js` | Menus, in-game display, and the loop that joins it all |

Built with [three.js](https://threejs.org), [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) and PeerJS.
