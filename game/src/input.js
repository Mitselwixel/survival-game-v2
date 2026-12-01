// Keyboard + mouse input. Edge-triggered action keys (P/E/F/Q/R/T/Y/1-6)
// are consumed once per press, never read from the held-key set.
import { BUILD_ORDER } from './world.js';

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();   // edge queue, drained by readInput()
  const state = {
    mouseX: 640, mouseY: 240,
    mouseDown: false, clicked: false, clickX: 0, clickY: 0,
    started: false,
  };
  const KEYMAP = {
    KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
    KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
    ShiftLeft: 'sprint', ShiftRight: 'sprint',
  };
  const EDGE = ['KeyP', 'KeyE', 'KeyF', 'KeyQ', 'KeyR', 'KeyT', 'KeyY',
    'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'];

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (KEYMAP[e.code]) keys.add(KEYMAP[e.code]);
    if (EDGE.includes(e.code) && !e.repeat) pressed.add(e.code);
  });
  window.addEventListener('keyup', (e) => {
    if (KEYMAP[e.code]) keys.delete(KEYMAP[e.code]);
  });
  const toLocal = (e) => {
    const r = canvas.getBoundingClientRect();
    state.mouseX = (e.clientX - r.left) * (canvas.width / r.width);
    state.mouseY = (e.clientY - r.top) * (canvas.height / r.height);
  };
  canvas.addEventListener('mousemove', toLocal);
  canvas.addEventListener('mousedown', (e) => {
    toLocal(e);
    state.mouseDown = true;
    if (!state.started) { state.started = true; return; }
    state.clicked = true;
    state.clickX = state.mouseX;
    state.clickY = state.mouseY;
  });
  window.addEventListener('mouseup', () => { state.mouseDown = false; });

  let buildSel = null; // currently armed build kind, or null

  return {
    state,
    // True once per P press, even while paused (the main loop is not
    // reading full input then, so pause must be pollable on its own).
    pollPause() {
      if (pressed.has('KeyP')) { pressed.delete('KeyP'); return true; }
      return false;
    },
    // Consume one frame of input. cam maps screen -> world coords.
    read(cam) {
      const out = {
        mx: (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0),
        my: (keys.has('down') ? 1 : 0) - (keys.has('up') ? 1 : 0),
        sprint: keys.has('sprint'),
        click: state.clicked,
        clickX: cam.x + state.clickX,
        clickY: cam.y + state.clickY,
        mouseWX: cam.x + state.mouseX,
        mouseWY: cam.y + state.mouseY,
        eat: false, cook: false, craft: null, pause: false,
        build: null,
      };
      state.clicked = false;
      if (pressed.has('KeyP')) out.pause = true;
      if (pressed.has('KeyE')) out.eat = true;
      if (pressed.has('KeyF')) out.cook = true;
      if (pressed.has('KeyQ')) out.craft = 'axe';
      if (pressed.has('KeyR')) out.craft = 'rod';
      if (pressed.has('KeyT')) out.craft = 'armor';
      if (pressed.has('KeyY')) out.craft = 'pot';
      for (let i = 0; i < 6; i++) {
        if (pressed.has('Digit' + (i + 1))) {
          const kind = BUILD_ORDER[i];
          buildSel = buildSel === kind ? null : kind;
        }
      }
      pressed.clear();
      out.build = out.click ? buildSel : null;
      out.buildSel = buildSel;
      return out;
    },
    // For tests / autopilot: arm a build without a keypress.
    setBuildSel(kind) { buildSel = kind; },
    getBuildSel() { return buildSel; },
  };
}
