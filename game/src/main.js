// Emberfall Vale — the browser game loop. Fixed 1/60 s steps, a title
// screen until the first click, and a ?shot= mode that stages a screenshot
// scene from the real rules and paints one frame for the camera.
import { STEP, FIELD, COSTS } from './config.js';
import { createWorld, stepWorld, phase } from './world.js';
import { render, SCREEN_TITLE, SCREEN_PLAY, SCREEN_PAUSE, SCREEN_OVER } from './render.js';
import { createInput } from './input.js';
import { ensureAudio, sounds } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = FIELD.width;
canvas.height = FIELD.height;
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || 1) || 1;

let world;
let screen;
let selected = null;

if (shotName) {
  // Screenshot mode: stage the scene, paint it once, tell the camera.
  const staged = stageShot(shotName, seed);
  world = staged.world;
  screen = staged.screen;
  render(ctx, world, screen, world.totalTime, selected);
  document.title = `Emberfall Vale — ${shotName}`;
  window.__shotReady = true;
  window.__game = { world, screen };
} else {
  world = createWorld(Date.now() % 2147483647);
  screen = SCREEN_TITLE;
  const input = createInput(canvas);
  const eventsToSounds = {
    chop: () => sounds.chop(),
    pickup: () => sounds.pickup(),
    bite: () => sounds.bite(),
    build: () => sounds.build(),
    eat: () => sounds.eat(),
    win: () => sounds.win(),
    lose: () => sounds.lose(),
  };
  let last = performance.now();
  let acc = 0;

  const camToWorld = (mx, my) => {
    const camX = Math.max(0, Math.min(2560 - FIELD.width, world.player.x - FIELD.width / 2));
    const camY = Math.max(0, Math.min(1600 - FIELD.height, world.player.y - FIELD.height / 2));
    return { x: mx + camX, y: my + camY };
  };

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (input.pausePressed() && (screen === SCREEN_PLAY || screen === SCREEN_PAUSE)) {
      screen = screen === SCREEN_PLAY ? SCREEN_PAUSE : SCREEN_PLAY;
    }
    if (screen === SCREEN_TITLE) {
      for (const click of input.takeClicks()) {
        ensureAudio();
        input.clearPressed();
        screen = SCREEN_PLAY;
        status.textContent = 'Playing. Gather wood, stone and berries before dark.';
      }
    } else if (screen === SCREEN_PLAY) {
      const buildKey = input.takeBuildKey();
      if (buildKey) selected = buildKey;
      const move = input.moveVector();
      const clicks = input.takeClicks();
      let stepInput = { mx: move.mx, my: move.my, swing: false, eat: input.eatPressed() };
      for (const click of clicks) {
        ensureAudio();
        const w = camToWorld(click.x, click.y);
        if (selected) {
          stepInput = { ...stepInput, build: selected, buildX: w.x, buildY: w.y };
          selected = null;
        } else {
          stepInput.swing = true;
          stepInput.swingAngle = Math.atan2(w.y - world.player.y, w.x - world.player.x);
        }
      }
      acc += dt;
      while (acc >= STEP) {
        acc -= STEP;
        stepWorld(world, STEP, stepInput);
        stepInput = { mx: move.mx, my: move.my, swing: false, eat: false };
        for (const ev of world.events.splice(0)) {
          const play = eventsToSounds[ev];
          if (play) play();
        }
        if (world.over || world.won) {
          screen = SCREEN_OVER;
          status.textContent = world.won ? 'You survived the vale.' : 'You did not survive.';
          break;
        }
      }
      status.textContent = `Day ${world.day}, ${phase(world)}. Health ${Math.ceil(world.player.hp)}, hunger ${Math.ceil(world.player.hunger)}.`;
    } else if (screen === SCREEN_OVER) {
      for (const click of input.takeClicks()) {
        world = createWorld(Date.now() % 2147483647);
        input.clearPressed();
        selected = null;
        screen = SCREEN_TITLE;
      }
    }
    render(ctx, world, screen, now / 1000, selected);
  }
  requestAnimationFrame(frame);
  window.__game = {
    get world() {
      return world;
    },
    get screen() {
      return screen;
    },
    get selected() {
      return selected;
    },
  };
}
