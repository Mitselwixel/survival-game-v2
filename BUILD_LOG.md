# Emberfall Vale III — build log

## 2026-12-01 — v3 (post-opening rebuild for round 3)

Rebuilt from scratch in a fresh post-opening session for round 3
(cutoff 1 Dec 23:00 WIB; this session started 18:20 WIB 1 Dec). The v2
entry ("Blithe Lantern") scored 312.186 in both rounds — rank 5,329/5,597
in round 1 and 6,523/6,802 in round 2, far outside the top 50 — so this
is a full rebuild, not a rebundle: only README.md, BUILD_LOG.md and
shots.json from v2 were read for direction. All game source was written
fresh here, in the same folder and the same repository (created after
the opening, so it can be reused).

### Game

- Top-down survival on a 2560×1600 valley (camera follows the player),
  logical field 1280×480, fixed 1/60 s simulation steps, deterministic
  seeded RNG (no Math.random in the sim, no Date in the dossier).
- Biomes: forest, grove, meadow, mountains (iron ore), plus a lake and a
  winding stream (water slows movement; fishing happens there).
- Day/night: 120 s days (dawn → day → dusk → night), sun dot on a
  day-progress bar, stars and fireflies at night, campfire/torch light
  pools and a moonlight pool around the player, smooth dawn/dusk fades.
- Needs: health, hunger, stamina (sprint/chop), warmth (drains at night
  and in rain/storms, restored by fire and shelter; at zero it drains
  health). Resting by a lit fire while fed regens health.
- Resources: pine/oak (3/4 wood), rock (2 stone), mountain iron (2 iron),
  berry bushes (2 berries, sometimes +1 seed, regrow), herbs (+22 HP),
  mushrooms (cookable, risky raw).
- Crafting (Q/R/T/Y): iron axe (2× chop, 40 dmg), fishing rod, hide
  armor (−30% damage taken), cooking pot (unlocks fish/mushroom/veg meals).
- Building (1–6): campfire (wolves will not enter its 150 px light),
  wall (blocks movement), torch, trap (catches a rabbit every 60 s),
  shelter (warmth + healing at night), farm plot (plant seeds, harvest
  3 vegetables; rain speeds growth).
- Farming & fishing: seeds from berry bushes; cast a line in lake/stream
  with a rod, hold still until the bite.
- Cooking (F at a lit fire): roast meat on a stick without a pot; with a
  pot, cook fish, mushroom and vegetables into filling meals.
- Weather: rain and storms roll in from day 2 (30% at dawn) — fires burn
  2–2.5× faster, warmth drains faster, lightning flashes; rain waters
  crops.
- Enemies: wolves (night 1+, circle firelight, 75 HP), bears (night 3+,
  220 HP, drop 3 meat + pelt), bandits (night 4+, fast, ignore firelight,
  drop 2 iron + cooked meat). Kills pay +50 and feed the quest line.
- Daily quests (+150 score, +10 HP): gather wood, build a shelter, cook
  2 meals, catch 2 fish, drive off 3 foes. Minimap shows biomes,
  buildings, foes and the camera frame.
- Win at dawn of day 6 (5 days survived); lose at 0 HP. Score = days×100
  + gathered×2 + kills×50 + built×25 + cooked×10 + fished×15 + quests×150
  + win bonus 500.
- WebAudio synth sounds (chop, pickup, bite, build, eat, cook, craft,
  win/lose), no audio files, silent until the first gesture.

### Screenshots (real renders, Playwright Chromium, 1280×480 JPEG)

Staged by `game/src/shots.js`: each `?shot=` scene plays the real rules
forward from a fresh world (seed 1) with a goal-driven autopilot — walk to
the nearest needed resource, chop/mine/pick, build, stand by the fire at
night and swing at wolves, hold position for the final frame. Browser
staging matches the Node headless sim exactly (same summaries).

- `1-day.jpg` — day 1 morning (t=20.0): wood 8, stone 4, berries 4,
  quest DONE, score 162 (60,877 bytes)
- `2-build.jpg` — day 1 dusk (t=86.0, light 0.66): campfire + wall +
  torch built, firelight pooling, score 263 (58,191 bytes)
- `3-night.jpg` — night (t=100.4, light 0.38): player mid-swing by the
  fire, 2 live wolves framed clear of the HUD, 1 pelt taken, score 245
  (59,965 bytes)
- `4-dawn.jpg` — day 2 dawn (t=128.0, light 0.70): fire and torch still
  burning, 2 pelts, quest "Build a shelter", score 420 (61,003 bytes)

Fixes during visual review: the first build run built every kind twice
(the queue was advanced before the build landed — now the autopilot
detects the landing on the next tick); the build scene stopped too early
in dusk (light 0.97, fire barely visible — now stops at t>86, light
0.66) and the dawn scene too early (light 0.39 — now t>128, light 0.70).
The smoke test caught two real bugs: clicking to start never set the
game's started flag (the input state was never synced into the loop),
and pause could not be un-paused (the paused branch returned before
reading input, so P was never consumed — now polled separately). A
favicon 404 in the console was fixed with an inline data: icon.

### Verification

- Node headless sim of all four shot scenes: day/build/night/dawn all
  stage correctly (fires/walls/wolves/inventory as listed above), no
  game over.
- Full 5-day autopilot run: WON at dawn of day 6 (t=600.0), score 2,613,
  26 foes driven off, HP 100, 3 buildings, 2 quests done — the game is
  winnable end to end.
- Scripted systems test: all 4 crafts, all 6 buildings, 5/5 cooks
  (meat, fish, mushroom, vegetable), farm plant → growth 100 → harvest
  +3 veg, fishing cast → catch, trap catch → +2 meat, herb +22 HP, eat
  priority (cooked first), day rollover to rain with a new quest.
- Browser smoke test (Playwright): title → click to start → move (x
  1280→1340) / swing / arm build / eat / pause / resume (paused flag
  toggles both ways, time advances), zero page errors, zero external
  requests.
- `main.ts` run twice with `MAKEFUN_OUTPUT_DIR`: outputs byte-identical
  (`diff -r` empty), `dossier.json` written (12 files, sha256 listed).
