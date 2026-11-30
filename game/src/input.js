// Emberfall Vale — keyboard and mouse input. The game reads this each
// fixed step; clicks are queued so a fast click between steps is not lost.
export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  const clicks = [];
  let mouse = { x: 0, y: 0 };
  let down = false;

  const keyName = (e) => e.key.toLowerCase();
  window.addEventListener('keydown', (e) => {
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(keyName(e))) e.preventDefault();
    // Edge-triggered: a fast tap can end before the next animation frame,
    // so record the press separately from the held set.
    if (!keys.has(keyName(e))) pressed.add(keyName(e));
    keys.add(keyName(e));
  });
  window.addEventListener('keyup', (e) => keys.delete(keyName(e)));
  window.addEventListener('blur', () => {
    keys.clear();
    pressed.clear();
  });
  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    mouse = { x: (e.clientX - r.left) * (canvas.width / r.width), y: (e.clientY - r.top) * (canvas.height / r.height) };
  });
  canvas.addEventListener('mousedown', (e) => {
    down = true;
    const r = canvas.getBoundingClientRect();
    clicks.push({ x: (e.clientX - r.left) * (canvas.width / r.width), y: (e.clientY - r.top) * (canvas.height / r.height) });
  });
  window.addEventListener('mouseup', () => {
    down = false;
  });

  return {
    keys,
    get mouse() {
      return mouse;
    },
    get mouseDown() {
      return down;
    },
    takeClicks() {
      return clicks.splice(0, clicks.length);
    },
    moveVector() {
      let mx = 0;
      let my = 0;
      if (keys.has('a') || keys.has('arrowleft')) mx -= 1;
      if (keys.has('d') || keys.has('arrowright')) mx += 1;
      if (keys.has('w') || keys.has('arrowup')) my -= 1;
      if (keys.has('s') || keys.has('arrowdown')) my += 1;
      return { mx, my };
    },
    eatPressed() {
      if (pressed.has('e')) {
        pressed.delete('e');
        return true;
      }
      return false;
    },
    pausePressed() {
      if (pressed.has('p')) {
        pressed.delete('p');
        return true;
      }
      return false;
    },
    takeBuildKey() {
      // Consumed on read: pressing 1/2/3 arms one build, the next click
      // places it, then plain clicks swing the axe again.
      for (const [key, kind] of [['1', 'campfire'], ['2', 'wall'], ['3', 'torch']]) {
        if (pressed.has(key)) {
          pressed.delete(key);
          return kind;
        }
      }
      return null;
    },
    clearPressed() {
      pressed.clear();
    },
  };
}
