# Emberfall Vale — build log

## 2026-12-01 — v2 (post-opening rebuild)

Rebuilt from scratch in a fresh post-opening session (bounty opened
2026-11-30T22:00:00Z; this session started 05:15 WIB 1 Dec). The v1 entry
was built before the opening and could not be submitted (competition_open +
thinking_in_window); only its README, BUILD_LOG and shots.json were read as
the spec — all game source was written fresh here, and the repository is new.

### Game

- Top-down survival on a 2560×1600 valley (camera follows the player),
  logical field 1280×480, fixed 1/60 s simulation steps.
- Day/night: 120 s days (dawn → morning → dusk → night → dawn), sun dot on
  a day-progress bar in the HUD, stars at night, campfire/torch light pools
  and a moonlight pool around the player.
- Resources: pine/oak trees (3 wood, 3 chops), rocks (2 stone, 3 hits),
  berry bushes (2 berries, regrow after 60 s). A winding stream crosses the
  valley and slows movement.
- Hunger drains 0.42/s; starving drains 2.2 HP/s; eating a berry restores
  30 hunger + 6 HP; resting by a fire while fed regens 1.4 HP/s.
- Building: campfire (5 wood + 3 stone, 300 s fuel, wolves will not enter a
  150 px radius), wall (4 wood, blocks movement), torch (2 wood, wider
  light). Pressing 1/2/3 arms one build; the next click places it.
- Wolves: spawn at nightfall (2 + day, max 5), chase the player, circle
  firelight, bite for 10 HP; 75 HP each, 3 axe hits (25 dmg) to kill, +1 pelt.
- Win at dawn of day 6 (5 days survived); lose at 0 HP. Score = days×100 +
  gathered×2 + kills×50 + built×25.
- WebAudio synth sounds (chop, pickup, bite, build, eat, win/lose), no audio
  files, silent until the first gesture.

### Screenshots (real renders, Playwright Chromium, 1280×480 JPEG)

Staged by `game/src/shots.js`: each `?shot=` scene plays the real rules
forward from a fresh world (seed 1) with a goal-driven autopilot — walk to
the nearest tree/rock/bush, chop/mine/pick, build, stand by the fire at night
and swing at wolves, hold position for the final frame. The night scene ends
as soon as a live wolf is framed clear of the HUD with a pelt already taken.

- `1-day.jpg` — day 1 morning: wood 6, stone 2, berries 4 (29,183 bytes)
- `2-build.jpg` — day 1 dusk (t=63.6): campfire + wall built, score 102 (35,490 bytes)
- `3-night.jpg` — day 1 night (t=76.0): player by the fire, 2 wolves with
  glowing eyes at the edge of the light, 1 pelt taken, score 152 (34,427 bytes)
- `4-dawn.jpg` — day 2 dawn (t=16.8): fire still burning, 3 pelts, score 352 (36,717 bytes)

Fixes during visual review: the first night frame was barely darker than
day — the night veil was strengthened (darkness 0.62, veil 0.8×) with
brighter stars, and the frame now ends with two wolves visibly circling;
the first night frame hid its only wolf under the HUD bar — the scene now
stops only when a wolf is framed clear of the HUD. A fast key tap could end
before the next animation frame, so P/E/1/2/3 are edge-triggered, not read
from the held-key set (the smoke test caught this: P did not pause).
No emoji in the HUD (plain labels + colour swatches); the day-progress
indicator is a horizontal bar; damaged trees show gold dots.

### Verification

- Node headless sim of all four shot scenes: day/build/night/dawn all stage
  correctly (fires/walls/wolves/inventory as listed above), no game over.
- Browser smoke test (Playwright): title → click to start → move/swing/
  select build/eat/pause/resume, zero page errors, zero external requests.
- `main.ts` run twice with `MAKEFUN_OUTPUT_DIR`: outputs byte-identical
  (`diff -r` empty), `dossier.json` written.
