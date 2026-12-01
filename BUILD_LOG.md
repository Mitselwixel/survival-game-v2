# Cinderwild — build log

## 2026-12-01 — v4 (post-opening rebuild for round 4, the final)

Rebuilt from scratch in a fresh post-opening session for round 4 (cutoff
2 Dec 05:00 WIB; this session started 23:15 WIB 1 Dec). The v3 entry
("Emberfall Vale III") scored NULL in round 3 — rank 7,473/7,488, almost
last, despite a complete game on paper (full 5-day autopilot win, score
2,613 locally). The v2 entry ("Blithe Lantern") scored 312.186 in both
rounds — rank 5,329/5,597 and 6,523/6,802, far outside the top 50. So
this is a full rebuild, not a rebundle: only README.md, BUILD_LOG.md and
shots.json from v3 were read for direction. All game source was written
fresh here, in the same folder and the same repository (created after
the opening, so it can be reused).

### What v3 got wrong, and what v4 changes

The judge compares entries pairwise from their screenshots and a source
outline, so v4 is designed to read at a glance and to play well for a
simple player, not just for its own autopilot:

- **The first 60 seconds are fun and safe.** The home clearing starts
  with a lit campfire (full tank) and the first trees, bushes and rock a
  few steps away; needs drain slowly on day 1; nothing hunts before
  night 1. A quest banner and an on-screen arrow say what to do next.
- **Simple play works.** Clicking (or Space) harvests the nearest thing
  in reach — no precise aiming — and clicking far away with a bow shoots.
  Eating, cooking and feeding the fire are one key each, and the game
  picks the best food and the best recipe for you.
- **The camp can never lock you out.** v4's first full-run autopilot
  died at night 3 because its own wall ring trapped it outside its
  fire: walls and shelters now block beasts, never the keeper.
- **The fire can be relit.** A dead fire takes one log (G) to relight;
  before v4 it was gone for good, which starved cooking and quests.
- **Cooking is capped, not spammed.** The autopilot once cooked 40+
  meals in a row while its firewood ran out; it now keeps a stock of
  three and goes back to gathering.
- **The threat arrives on time.** Wolves used to take 24 seconds to
  walk in from their dens and never reached the camp in the night
  screenshot; they now den closer and close in faster, so night 1
  shows a real fight.
- **The night shows the threat.** Foes outside the light were invisible
  under the darkness overlay; their glowing eyes are now drawn over it.

### Game

- Top-down survival on a 2560×1600 valley (camera follows the keeper),
  logical field 1280×480, fixed 1/60 s simulation steps, deterministic
  seeded RNG (no Math.random in the sim, no Date in the dossier).
- Biomes: autumn forest, gold meadow, grey mountains (iron ore), plus a
  lake and a winding river (water slows movement; fishing happens there),
  and three ruined shrines with loot chests.
- Day/night: 120 s days (dawn → day → dusk → night), sun/moon on a
  day-progress bar, stars and fireflies at night, campfire/torch light
  pools, a lantern glow that follows the keeper, smooth dawn/dusk fades,
  and a blood moon on night 5.
- Needs: health, hunger, stamina and warmth (drains at night and in
  rain/storms, restored by fire and shelter; at zero it drains health).
  Resting by a lit fire while fed regens health.
- Resources: pine/oak (wood on the final hit), rock (stone), mountain
  iron, berry bushes (berries, sometimes seeds, regrow), herbs (heal),
  mushrooms (cookable, risky raw), wild pumpkins, beehives (honey, bees
  sting), shrine chests (iron, arrows, a meal).
- Crafting (Q/R/T/Y/U/I/O): iron axe, fishing rod, hide armour (−30%
  damage), cooking pot, longbow, bright lantern (wider light), bandage.
- Building (1–8): campfire, wall, torch, snare trap (a rabbit a
  minute), shelter, farm plot, spike barricade, rain well.
- Farming & fishing: seeds in a plot, three growth stages, +3
  vegetables; cast a line, wait for the bite, reel in perch, trout or
  catfish (deep water pays better).
- Cooking (F at a lit fire): six recipes, best first — lantern stew
  (fish + vegetable + pot + well), roast trout, mushroom skewer, baked
  pumpkin, roast meat, honey glaze.
- Weather: rain and storms from day 2 (fires burn faster, warmth
  drains faster, lightning), fog at night; rain waters crops.
- Enemies: wolves (night 1+, circle firelight, flee when hurt), boars
  (day 2+, charge when close), bears (night 3+), bandits (night 4+,
  ignore firelight), wisps (blood moon only, double score). Each drops
  something useful.
- The wanderer: a trader by the ruins from day 3, swapping pelts, meat
  and fish for iron, arrows and bandages.
- Daily quests (+150 score, +10 HP): gather wood, raise 2 buildings,
  trade with the wanderer, cook 3 meals, drive off 5 foes on the blood
  moon. Minimap shows biomes, buildings, foes and the camera frame; an
  arrow points at the quest's target.
- Win at dawn of day 6 (5 nights survived); lose at 0 HP. Score =
  days×100 + gathered×2 + kills×50 (wisps ×2) + built×25 + cooked×15 +
  fished×20 + quests×150 + chests×40 + trades×30 + win bonus 500.
- WebAudio synth sounds (chop, pickup, bite, build, eat, cook, craft,
  win/lose, wolf howl, wind), no audio files, silent until the first
  gesture.

### Screenshots (real renders, Playwright Chromium, 1280×480 JPEG)

Staged by `game/src/shots.js`: each `?shot=` scene plays the real rules
forward from a fresh world (seed 1) with a goal-driven autopilot — walk
to the nearest needed resource, chop/mine/pick, build, fish, cook, keep
the fire fed, stand by the fire at night and swing at wolves, hold
position for the final frame. Browser staging matches the Node headless
sim exactly (same summaries).

- `1-day.jpg` — day 1 morning (t=25.0): wood 16, stone 7, berries 3,
  rod + bow crafted, campfire + torch + 2 walls + farm planted, quest
  DONE, score 334 (69,299 bytes)
- `2-build.jpg` — day 1 dusk (t=86.0, light 0.54): campfire + torch +
  2 walls + farm growing, firelight pooling, score 334 (61,266 bytes)
- `3-night.jpg` — night 1 (t=103.5, light 0.22): keeper mid-swing at a
  wolf at 40 HP ("-20" float, health bar showing), armour crafted,
  1 fish caught, vegetables harvested, score 462 (58,630 bytes)
- `4-dawn.jpg` — dawn of day 6 (t=600.0): **WON** — score 4,521,
  153 gathered, 31 foes driven off, 6 meals cooked, 10 buildings
  standing, all tools crafted, quest "Drive off 5 foes on the blood
  moon" DONE (62,359 bytes)

### Verification

- Node headless sim of all four shot scenes: day/build/night/dawn all
  stage correctly (fires/walls/wolves/inventory as listed above), no
  game over; the dawn scene wins.
- Full 5-day autopilot run (seed 7): WON at dawn of day 6 (t=600.0),
  score 3,957, 21 foes driven off, HP 100, fire lit (fuel 103), all 5
  quests done. Seed 1 dawn run: WON, score 4,521, 31 kills, 4/5 quests.
- Scripted systems test (20 checks, all pass): all 7 crafts, all 8
  buildings, all 6 recipes, farm plant → growth 100 → harvest +3 veg,
  fishing cast → bite → catch, trap catch → +2 meat, eat priority
  (bandage/herb first when hurt, then a cooked meal), trader swap
  (3 pelts → 2 iron), bow shot (wolf 60 → 28 HP), blood-moon wisps
  spawn (19 enemies at night 5), fire burns out → relights with 1
  wood, dawn rolls a new quest, deterministic day scene (two fresh
  seed-1 worlds byte-identical).
- Browser smoke test (Playwright): title → click to start (screen
  play) → move (x 1280→1487) / swing / arm build / eat a berry /
  pause (time frozen 3.8→3.8) / resume (time advances to 5.3), zero
  page errors, zero external requests.
- `main.ts` run twice with `MAKEFUN_OUTPUT_DIR`: outputs byte-identical
  (`diff -r` empty), `dossier.json` written (462,396 bytes).
- Fixes found by testing: the autopilot wedged itself on a tree by
  the spawn oak (stuck detection measured <3 px/tick while full speed
  is 2.8 px — now <0.8 px, with a sideways slide that alternates
  sides); walls trapped the keeper outside their own fire (walls now
  block beasts only); the fire could never be relit (G relights it);
  the autopilot cooked 40+ meals while its wood ran out (cooking now
  caps at a stock of three, and it eats meals at hunger <55); wolves
  arrived too late for the night screenshot (closer dens, faster
  approach); build-failure floats spammed the screen (throttled to one
  per 2.5 s, and the autopilot retries a failed spot at a new angle
  after 3 s).
