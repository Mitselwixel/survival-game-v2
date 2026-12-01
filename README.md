# survival-game-v2

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/Mitselwixel/survival-game-v2/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/Mitselwixel/survival-game-v2/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

Emberfall Vale III is a complete, original top-down survival game that runs offline in a desktop browser from static files — no network requests, no libraries, just a canvas and vanilla JS. You are a traveller in a valley of forest, meadow, mountains and a lake. Gather by day, craft tools, farm and fish, cook at the fire — and hold the dark against wolves, bears and bandits for five nights.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 (or just open `game/index.html` in desktop Chrome).

- **WASD / arrow keys** — move (Shift to sprint, costs stamina)
- **Click** — swing the axe: chop trees, mine rock and iron, pick berries, herbs and mushrooms, fight foes, harvest crops, collect traps — or cast a line when clicking water with a rod
- **E** — eat the best food (herbs first when hurt)
- **F** — cook at a lit campfire (roast meat on a stick; fish, mushroom and vegetables need a cooking pot)
- **1 / 2 / 3 / 4 / 5 / 6** — select campfire / wall / torch / trap / shelter / farm plot, then click the ground to build
- **Q / R / T / Y** — craft iron axe / fishing rod / hide armor / cooking pot
- **P** — pause

## The survival loop

- **Day/night cycle** — one day lasts 120 seconds: dawn, day, dusk, a dark night lit by firelight and the moon, then dawn again. A bar in the HUD tracks the day.
- **Needs** — health, hunger, stamina and warmth. Hunger drains constantly; starving drains health. Warmth drains at night and in rain, and at zero it drains health. A lit campfire or a shelter restores warmth; resting by a fire while fed slowly heals.
- **Gather** — pines and oaks give wood, rocks give stone, mountain iron gives iron, berry bushes give berries (and sometimes seeds) and regrow, herbs heal, mushrooms can be cooked.
- **Craft** — iron axe (chops twice as fast, hits harder), fishing rod, hide armor (30% less damage), cooking pot (unlocks fish, mushroom and vegetable meals).
- **Build** — campfire (wolves will not enter its light), wall (blocks movement), torch (wider light), trap (catches rabbits for meat), shelter (warmth and healing at night), farm plot (plant seeds, harvest vegetables).
- **Farm & fish** — plant seeds in a plot and harvest vegetables; cast a line in the lake or the stream with a rod and wait for a bite.
- **Cook** — raw meat roasts at any fire; with a pot you can cook fish, mushrooms and vegetables into filling meals.
- **Weather** — rain and storms roll in from day 2: fires burn twice as fast, warmth drains faster, lightning flashes. Rain also waters crops.
- **Threat** — wolves circle firelight at night (more each night); bears appear from night 3; bandits from night 4. Each drops something useful: pelts, meat, iron.
- **Quests** — a new daily quest each dawn (gather, build, cook, fish, fight) worth +150 score.
- **Win / lose** — survive 5 days to win at the dawn of day 6; die when health hits 0. Score counts days, gathering, building, cooking, fishing, quests and foes driven off. A minimap tracks the valley, your buildings and nearby foes.

## Screenshots

Real renders of the game's own code, staged with `?shot=day|build|night|dawn&seed=1` (see `shots.json` and `game/src/shots.js` — each scene plays the real rules forward from a fresh world with a deterministic autopilot):

1. `1-day.jpg` — day 1 morning: gathering wood, stone and berries
2. `2-build.jpg` — day 1 dusk: campfire, wall and torch built, firelight pooling
3. `3-night.jpg` — night: the player by the fire, a wolf with glowing eyes at the edge of the light, a pelt taken
4. `4-dawn.jpg` — day 2 dawn: the fire still burning, camp held through the night

## Layout

- `main.ts` — the entry program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json` (deterministic: two runs are byte-identical). Run locally with `MAKEFUN_OUTPUT_DIR=out node main.ts`.
- `game/` — the playable game: `index.html` + ES modules under `game/src/` (`world.js` simulation, `render.js` canvas + HUD + minimap, `input.js`, `audio.js` WebAudio synth, `shots.js` screenshot scenes).
- `vendor/makefun-game.ts` — copied from the kit, unchanged.
- `screenshots/` — the four JPEGs above (each ≤ 256 KiB, 1280×480).
- `serve.ts` — a tiny static server for local play-testing.

## License

MIT — see `LICENSE`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=gtfg5ct9&utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
