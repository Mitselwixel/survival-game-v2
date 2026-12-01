// Keyboard and pointer input for Cinderwild. Held keys steer; one-shot presses
// (swing, eat, cook, feed, trade, craft, build-select, pause) are queued as
// flags and taken once by the loop, so a press between two frames is never
// lost and never counted twice. The pointer gives the world position the
// player clicked, so a click swings, shoots, casts or builds at that spot.
import { BUILD_ORDER, CRAFT } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(canvas, toWorld) {
  const keys = { up: false, down: false, left: false, right: false, sprint: false };
  let actions = 0;
  let swing = false;
  let eat = false;
  let cook = false;
  let feed = false;
  let trade = false;
  let craftKey = '';
  let buildSel = '';
  let aimX = 0;
  let aimY = 0;
  let aimFresh = false;
  let help = false;

  function keyBuild(code) {
    const idx = BUILD_ORDER.findIndex((k, i) => code === `Digit${i + 1}`);
    return idx >= 0 ? BUILD_ORDER[idx] : '';
  }
  function keyCraft(code) {
    for (const k of Object.keys(CRAFT)) { if (code === `Key${CRAFT[k].key}`) return k; }
    return '';
  }

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code)) keys.up = true;
    else if (DOWN.has(event.code)) keys.down = true;
    else if (LEFT.has(event.code)) keys.left = true;
    else if (RIGHT.has(event.code)) keys.right = true;
    else if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') keys.sprint = true;
    else if (CONFIRM.has(event.code)) { if (!event.repeat) { actions |= ACTION_CONFIRM; swing = true; } }
    else if (PAUSE.has(event.code)) { if (!event.repeat) actions |= ACTION_PAUSE; }
    else if (event.code === 'KeyE') { if (!event.repeat) eat = true; }
    else if (event.code === 'KeyF') { if (!event.repeat) { cook = true; trade = true; } }
    else if (event.code === 'KeyG') { if (!event.repeat) feed = true; }
    else if (event.code === 'KeyH') { if (!event.repeat) help = !help; }
    else if (keyBuild(event.code)) { if (!event.repeat) buildSel = buildSel === keyBuild(event.code) ? '' : keyBuild(event.code); }
    else if (keyCraft(event.code)) { if (!event.repeat) craftKey = keyCraft(event.code); }
    else if (event.code === 'KeyQ' || event.code === 'KeyR' || event.code === 'KeyT' || event.code === 'KeyY' || event.code === 'KeyU' || event.code === 'KeyI' || event.code === 'KeyO') {
      // Craft keys are handled by keyCraft above; this branch only stops the
      // browser from treating them as anything else.
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (UP.has(event.code)) keys.up = false;
    else if (DOWN.has(event.code)) keys.down = false;
    else if (LEFT.has(event.code)) keys.left = false;
    else if (RIGHT.has(event.code)) keys.right = false;
    else if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') keys.sprint = false;
  });
  window.addEventListener('blur', () => {
    keys.up = keys.down = keys.left = keys.right = keys.sprint = false;
  });

  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    const w = toWorld(event.clientX - rect.left, event.clientY - rect.top);
    aimX = w.x; aimY = w.y;
    aimFresh = true;
    swing = true;
    actions |= ACTION_CONFIRM;
  });
  canvas.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    buildSel = '';
  });

  return {
    direction() {
      return {
        x: (keys.right ? 1 : 0) - (keys.left ? 1 : 0),
        y: (keys.down ? 1 : 0) - (keys.up ? 1 : 0),
        sprint: keys.sprint,
      };
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    // The one-shot gameplay presses since the last call, plus the click point.
    takeGameInput() {
      const out = { swing, eat, cook, feed, trade, craft: craftKey, build: buildSel, aimX, aimY, aimFresh, help };
      swing = false; eat = false; cook = false; feed = false; trade = false; craftKey = '';
      aimFresh = false;
      return out;
    },
    buildSel() { return buildSel; },
    clearBuild() { buildSel = ''; },
    aim() { return { x: aimX, y: aimY }; },
  };
}
