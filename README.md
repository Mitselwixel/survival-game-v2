# survival-game-v2

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/Mitselwixel/survival-game-v2/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/Mitselwixel/survival-game-v2/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

Emberfall Vale is a complete, original top-down survival game that runs offline in a desktop browser from static files — no network requests, no libraries, just a canvas and vanilla JS. You are a traveller in a forested valley. Gather by day, build a fire before dark, and outlast the wolves for five days.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 (or just open `game/index.html` in desktop Chrome).

- **WASD / arrow keys** — move
- **Click** — swing the axe: chop trees, mine rocks, pick berries, fight wolves
- **E** — eat a berry (+30 hunger, +6 health)
- **1 / 2 / 3** — select campfire / wall / torch, then click the ground to build
- **P** — pause

## The survival loop

- **Day/night cycle** — one day lasts 120 seconds: dawn, morning, dusk, a dark night lit only by your campfire and torch, then dawn again. A bar in the HUD tracks the day.
- **Health & hunger** — hunger drains constantly; at 0, health drains. Eat berries to recover; rest by a lit campfire while well fed to slowly heal.
- **Gather** — trees give 3 wood, rocks 2 stone, berry bushes 2 berries (and regrow after a minute). A stream crosses the valley and slows you down.
- **Build** — campfire (5 wood + 3 stone) keeps wolves at bay and heals you nearby; wall (4 wood) blocks movement; torch (2 wood) widens your light.
- **Threat** — wolves spawn at nightfall, more each night. They circle firelight, afraid to enter it — step out and fight them with the axe (3 hits), and each one leaves a pelt.
- **Win / lose** — survive 5 days to win at the dawn of day 6; die when health hits 0. Score counts days, gathering, building and wolves driven off.

## Screenshots

Real renders of the game's own code, staged with `?shot=day|build|night|dawn&seed=1` (see `shots.json` and `game/src/shots.js` — each scene plays the real rules forward from a fresh world with a deterministic autopilot):

1. `1-day.jpg` — morning gathering: wood, stone and berries in the inventory
2. `2-build.jpg` — dusk: campfire lit, wall built, firelight pooling
3. `3-night.jpg` — night: the player by the fire, wolves with glowing eyes at the edge of the light
4. `4-dawn.jpg` — day 2: the fire still burning, pelts in the inventory

## Layout

- `main.ts` — the entry program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json` (deterministic: two runs are byte-identical). Run locally with `MAKEFUN_OUTPUT_DIR=out node main.ts`.
- `game/` — the playable game: `index.html` + ES modules under `game/src/` (`world.js` simulation, `render.js` canvas + HUD, `input.js`, `audio.js` WebAudio synth, `shots.js` screenshot scenes).
- `vendor/makefun-game.ts` — copied from the kit, unchanged.
- `screenshots/` — the four JPEGs above (each ≤ 256 KiB, 1280×480).
- `serve.ts` — a tiny static server for local play-testing.

## License

MIT — see `LICENSE`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=gtfg5ct9&utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
