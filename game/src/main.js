// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between five screens:
// title, play, paused, game over and win.
//
// ?seed=N fixes the valley. ?shot=day|build|night|dawn (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './rng.js';
import { createWorld, EVENT_BITE, EVENT_BUILD, EVENT_CATCH, EVENT_COOK, EVENT_CRAFT, EVENT_EAT, EVENT_HIT, EVENT_HOWl, EVENT_KILL, EVENT_OVER, EVENT_PICKUP, EVENT_QUEST, EVENT_SPLASH, EVENT_TRADE, EVENT_WIN } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  window.__shotSummary = world.summary();
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, {});
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, (sx, sy) => renderer.worldFromScreen(sx, sy));
  let screen = SCREEN_TITLE;
  let best = readBest();
  let showHelp = false;
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    input.takeGameInput(); // discard the click that started the game
    screen = SCREEN_PLAY;
    audio.unlock();
    audio.startWind();
    announce('Playing. Survive five nights — dawn of day 6 is yours.');
  }

  function endGame(won) {
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(won ? `You survived! Score ${world.state.score}. Best ${best}.` : `The dark took you on day ${world.state.day}. Score ${world.state.score}. Best ${best}.`);
  }

  function playSound(events) {
    if (events & EVENT_PICKUP) audio.pickup();
    if (events & EVENT_EAT) audio.eat();
    if (events & EVENT_COOK) audio.cook();
    if (events & EVENT_CRAFT) audio.craft();
    if (events & EVENT_BUILD) audio.build();
    if (events & EVENT_KILL) audio.hit();
    if (events & EVENT_HIT) { audio.hurt(); renderer.shake(7); }
    if (events & EVENT_QUEST) audio.quest();
    if (events & EVENT_BITE) audio.bite();
    if (events & EVENT_CATCH) audio.splash();
    if (events & EVENT_SPLASH) audio.splash();
    if (events & EVENT_TRADE) audio.trade();
    if (events & EVENT_HOWl) audio.howl();
    if (events & EVENT_WIN) audio.win();
    if (events & EVENT_OVER) audio.lose();
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN)) {
      startGame();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, null, true);
      return;
    }
    const dir = input.direction();
    const gi = input.takeGameInput();
    if (gi.help !== showHelp) showHelp = gi.help;
    // A keyboard swing (Space) with no fresh click aims where the keeper faces.
    let aimX = gi.aimX; let aimY = gi.aimY;
    if (gi.swing && !gi.aimFresh) {
      aimX = world.state.player.x + world.state.player.face * 70;
      aimY = world.state.player.y;
    }
    const events = world.step(STEP, {
      moveX: dir.x, moveY: dir.y, sprint: dir.sprint,
      swing: gi.swing, eat: gi.eat, cook: gi.cook, feed: gi.feed, trade: gi.trade,
      craft: gi.craft, build: gi.build, aimX, aimY,
    }, false);
    playSound(events);
    if (events & EVENT_WIN) endGame(true);
    else if (events & EVENT_OVER) endGame(false);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, { buildSel: input.buildSel(), help: showHelp });
  }

  // Leaving the tab pauses a running game rather than letting wolves hunt unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // A handle for the smoke test: read the live state without touching the DOM.
  window.__cinderwild = { world, get screen() { return screen; }, get best() { return best; } };

  announce('Cinderwild. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
