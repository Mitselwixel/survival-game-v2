// Emberfall Vale III — bootstrap + fixed-timestep loop.
// ?shot=day|build|night|dawn&seed=N stages a screenshot scene synchronously
// (real rules, deterministic autopilot), renders one frame and signals done.
import { createWorld, stepWorld, DT } from './world.js';
import { drawWorld, cameraFor } from './render.js';
import { createInput } from './input.js';
import { sfx } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seed = parseInt(params.get('seed') || '1', 10);

if (shotName) {
  const res = stageShot(seed, shotName);
  const world = res.world;
  const ui = { started: true, paused: false, buildSel: null };
  drawWorld(ctx, world, ui);
  window.__shotDone = true;
  window.__shotSummary = res.ok ? res.summary : { error: res.reason };
  document.title = res.ok ? 'shot-ready' : 'shot-failed';
} else {
  const world = createWorld(seed);
  const input = createInput(canvas);
  const ui = { started: false, paused: false, buildSel: null };
  window.__game = { world, ui };

  let last = performance.now();
  let acc = 0;
  let prevBuilt = 0, prevCooked = 0;
  let wonPlayed = false, lostPlayed = false;

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.25, (now - last) / 1000);
    last = now;
    if (input.state.started && !ui.started) { ui.started = true; sfx.unlock(); }
    if (!ui.started) {
      drawWorld(ctx, world, ui);
      return;
    }
    if (ui.paused) {
      if (input.pollPause()) ui.paused = false;
      drawWorld(ctx, world, ui);
      return;
    }
    acc += dt;
    while (acc >= DT) {
      acc -= DT;
      const cam = cameraFor(world);
      const inp = input.read(cam);
      ui.buildSel = inp.buildSel;
      if (inp.pause) { ui.paused = true; break; }
      if (inp.click) sfx.chop();
      if (inp.eat) sfx.eat();
      if (inp.cook) sfx.cook();
      if (inp.craft) sfx.craft();
      stepWorld(world, inp, DT);
      if (world.stats.built > prevBuilt) { sfx.build(); prevBuilt = world.stats.built; }
      if (world.stats.cooked > prevCooked) { sfx.cook(); prevCooked = world.stats.cooked; }
      if (world.won && !wonPlayed) { sfx.win(); wonPlayed = true; }
      if (world.over && !lostPlayed) { sfx.lose(); lostPlayed = true; }
      if (world.won || world.over) break;
    }
    drawWorld(ctx, world, ui);
  }
  canvas.addEventListener('mousedown', () => sfx.unlock(), { once: true });
  requestAnimationFrame(frame);
}
