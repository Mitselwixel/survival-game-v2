# survival-game-v2

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/Mitselwixel/survival-game-v2/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/Mitselwixel/survival-game-v2/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

Cinderwild is a complete, original top-down survival game that runs offline in a desktop browser from static files — no network requests, no libraries, just a canvas and vanilla JS. You are a lantern-keeper in a valley of autumn forest, meadow, mountains, a lake and a winding river. Gather by day, craft tools, farm and fish, cook at the fire — and hold the light against wolves, boars, bears, bandits and the blood moon for five nights. Your own walls keep beasts out but never lock you out of your own camp.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 (or just open `game/index.html` in desktop Chrome).

- **WASD / arrow keys** — move (Shift to sprint, costs stamina)
- **Click or Space** — swing the axe: chop trees, mine rock and iron, pick berries, herbs and mushrooms, fight foes, harvest crops — or cast a line when clicking water with a rod, or loose an arrow when clicking far away with a bow
- **E** — eat the best food (bandage or herb first when hurt)
- **F** — cook at a lit campfire / trade with the wanderer
- **G** — feed the fire with wood (or relight it when it goes out)
- **1 / 2 / 3 / 4 / 5 / 6 / 7 / 8** — select campfire / wall / torch / trap / shelter / farm plot / spike barricade / rain well, then click the ground to build
- **Q / R / T / Y / U / I / O** — craft iron axe / fishing rod / hide armour / cooking pot / longbow / bright lantern / bandage
- **H** — help panel, **P** — pause

## The survival loop

- **Day/night cycle** — one day lasts 120 seconds: dawn, day, dusk, a dark night lit by firelight, the moon and your lantern, then dawn again. A bar in the HUD tracks the day, and night 5 rises a blood moon.
- **Needs** — health, hunger, stamina and warmth. Hunger drains constantly; starving drains health. Warmth drains at night and in rain and storms, and at zero it drains health. A lit campfire or a shelter restores warmth; resting by a fire while fed slowly heals. Day 1 is deliberately generous: needs drain slowly, no foe hunts before the first night, and the home clearing starts with a lit campfire and the first trees and berry bushes a few steps away.
- **Gather** — pines and oaks give wood, rocks give stone, mountain iron gives iron, berry bushes give berries (and sometimes seeds) and regrow, herbs heal, mushrooms can be cooked (risky raw), wild pumpkins give vegetables, beehives give honey (mind the sting), and three ruined shrines hide chests of salvaged iron and arrows.
- **Craft** — iron axe (hits harder, swings faster), fishing rod, hide armour (30% less damage), cooking pot (unlocks fish, mushroom and stew recipes), longbow (click far away to shoot), bright lantern (a much wider light), bandage (heals 30).
- **Build** — campfire (wolves will not enter its light; feed it with wood, relight it with G when it dies), wall (blocks beasts, never the keeper), torch (steady light), snare trap (catches a rabbit every minute), shelter (warmth and healing at night), farm plot (plant seeds, harvest vegetables; rain speeds growth), spike barricade (hurts anything that touches it), rain well (catches rain — the lantern stew needs its water).
- **Farm & fish** — plant seeds in a plot and harvest vegetables; cast a line in the lake or the river with a rod, wait for the bite, click to reel in perch, trout or catfish.
- **Cook** — six recipes at a lit fire, best first: lantern stew (fish + vegetable + pot + well), roast trout, mushroom skewer, baked pumpkin, roast meat, honey glaze. Cooking takes a moment; a stock of three meals is plenty.
- **Weather** — rain and storms roll in from day 2: fires burn faster, warmth drains faster, lightning flashes; rain waters crops. Fog can settle at night.
- **Threat** — wolves circle the firelight from night 1 (more each night); boars charge by day from day 2; bears appear from night 3; bandits from night 4 (they ignore firelight); wisps hunt only on the blood moon. Each drops something useful: pelts, meat, iron, embers.
- **The wanderer** — a trader sets up by the ruins from day 3 and swaps pelts, meat and fish for iron, arrows and bandages.
- **Quests** — a new daily quest each dawn (gather, build, trade, cook, survive the blood moon) worth +150 score and a small heal.
- **Win / lose** — survive 5 nights to win at the dawn of day 6; die when health hits 0. Score counts days, gathering, building, cooking, fishing, quests, chests, trades and foes driven off (wisps pay double on the blood moon). A minimap tracks the valley, your buildings, the trader and nearby foes, and an arrow points at what the current quest needs.

## Screenshots

Real renders of the game's own code, staged with `?shot=day|build|night|dawn&seed=1` (see `shots.json` and `game/src/shots.js` — each scene plays the real rules forward from a fresh world with a deterministic autopilot):

1. `1-day.jpg` — day 1 morning: wood 16, stone 7, berries 3, rod and bow crafted, campfire + torch + 2 walls + farm planted, quest done, score 334
2. `2-build.jpg` — day 1 dusk: the camp at dusk, fire and torch lit, farm growing, firelight pooling, score 334
3. `3-night.jpg` — night 1: the keeper mid-swing at a wounded wolf by the fire, armour crafted, a fish caught, vegetables harvested, score 462
4. `4-dawn.jpg` — dawn of day 6: **you survived** — score 4521, 153 gathered, 31 foes driven off, 6 meals cooked, all 10 buildings standing

## Layout

- `main.ts` — the entry program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json` (deterministic: two runs are byte-identical). Run locally with `MAKEFUN_OUTPUT_DIR=out node main.ts`.
- `game/` — the playable game: `index.html` + ES modules under `game/src/` (`world.js` simulation, `render.js` canvas + HUD + minimap, `input.js`, `audio.js` WebAudio synth, `shots.js` screenshot scenes and autopilot).
- `vendor/makefun-game.ts` — copied from the kit, unchanged.
- `screenshots/` — the four JPEGs above (each ≤ 256 KiB, 1280×480).
- `serve.ts` — a tiny static server for local play-testing.

## License

MIT — see `LICENSE`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=gtfg5ct9&utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
