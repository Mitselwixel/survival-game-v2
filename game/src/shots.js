// Emberfall Vale — screenshot scenes. Each scene plays the real rules
// forward from a fresh world (seed 1) with a deterministic autopilot, so
// the frame is what a short game really looks like and the same seed always
// gives the same frame.
import { STEP, DAY_SECONDS, VALLEY } from './config.js';
import { createWorld, stepWorld, inStream } from './world.js';
import { SCREEN_PLAY } from './render.js';

const SCENES = {
  day: { untilDay: 1, untilTime: 35, need: { wood: 6, stone: 2, berry: 4 }, build: false },
  build: { untilDay: 1, untilTime: 63.6, need: { wood: 9, stone: 3, berry: 2 }, build: true },
  // Night ends as soon as a wolf is clearly on screen (not under the HUD)
  // after at least one kill, or at the cap — so the threat is visible.
  night: { untilDay: 1, untilTime: 86.4, minTime: 76, need: { wood: 9, stone: 3, berry: 2 }, build: true },
  dawn: { untilDay: 2, untilTime: 16.8, need: { wood: 9, stone: 3, berry: 2 }, build: true },
};

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function nearest(list, x, y, test) {
  let best = null;
  let bestD = Infinity;
  for (const item of list) {
    if (test && !test(item)) continue;
    const d = dist(x, y, item.x, item.y);
    if (d < bestD) {
      bestD = d;
      best = item;
    }
  }
  return { item: best, d: bestD };
}

// A build spot near the player that the world will accept: inside the
// valley, out of the stream, clear of trees, rocks, walls and fires.
function pickSpot(world, cx, cy) {
  const offsets = [
    [80, 0], [-80, 0], [0, 80], [0, -80],
    [80, 80], [-80, 80], [80, -80], [-80, -80], [110, 30], [-110, -30],
  ];
  for (const [dx, dy] of offsets) {
    const x = cx + dx;
    const y = cy + dy;
    if (x < 40 || x > VALLEY.width - 40 || y < 40 || y > VALLEY.height - 40) continue;
    if (inStream(world.stream, x, y)) continue;
    if (dist(x, y, world.player.x, world.player.y) < 34) continue;
    if (world.trees.some((t) => dist(x, y, t.x, t.y) < 44)) continue;
    if (world.rocks.some((r) => dist(x, y, r.x, r.y) < 40)) continue;
    if (world.walls.some((w) => dist(x, y, w.x, w.y) < 44)) continue;
    if (world.fires.some((f) => dist(x, y, f.x, f.y) < 60)) continue;
    return { x, y };
  }
  return null;
}

function wallSpot(world) {
  const f = world.fires[0];
  if (!f) return null;
  const offsets = [[70, 45], [-70, 45], [70, -45], [-70, -45], [95, 0], [-95, 0], [0, 95], [0, -95]];
  for (const [dx, dy] of offsets) {
    const x = f.x + dx;
    const y = f.y + dy;
    if (x < 40 || x > VALLEY.width - 40 || y < 40 || y > VALLEY.height - 40) continue;
    if (inStream(world.stream, x, y)) continue;
    if (dist(x, y, world.player.x, world.player.y) < 34) continue;
    if (world.trees.some((t) => dist(x, y, t.x, t.y) < 44)) continue;
    if (world.rocks.some((r) => dist(x, y, r.x, r.y) < 40)) continue;
    if (world.walls.some((w) => dist(x, y, w.x, w.y) < 44)) continue;
    if (world.fires.some((ff) => dist(x, y, ff.x, ff.y) < 60)) continue;
    return { x, y };
  }
  return null;
}

// Exported for headless checks: one autopilot decision for this step.
export function decide(world, scene, mem) {
  const p = world.player;
  const input = { mx: 0, my: 0, swing: false, eat: false };
  const go = (tx, ty, arrive) => {
    const d = dist(p.x, p.y, tx, ty);
    if (d <= arrive) return true;
    let dx = (tx - p.x) / d;
    let dy = (ty - p.y) / d;
    if (mem.unstick > 0) {
      mem.unstick -= STEP;
      const px = -dy * mem.side;
      const py = dx * mem.side;
      dx = (dx + px) * 0.7071;
      dy = (dy + py) * 0.7071;
    } else if (d < mem.lastD - 2) {
      mem.lastD = d;
      mem.stuckT = 0;
    } else {
      mem.stuckT += STEP;
      if (mem.stuckT > 0.6) {
        mem.unstick = 0.5;
        mem.side = mem.side === 1 ? -1 : 1;
        mem.stuckT = 0;
        mem.lastD = Infinity;
      }
    }
    input.mx = dx;
    input.my = dy;
    return false;
  };
  const swingAt = (tx, ty) => {
    input.swing = true;
    input.swingAngle = Math.atan2(ty - p.y, tx - p.x);
  };

  // 1. Fight: a wolf close by is always the priority.
  const wolf = nearest(world.wolves, p.x, p.y);
  if (wolf.item && wolf.d < 170) {
    if (wolf.d < 55) swingAt(wolf.item.x, wolf.item.y);
    else go(wolf.item.x, wolf.item.y, 45);
    return input;
  }
  // 2. Eat when hungry and carrying berries.
  if (p.hunger < 35 && world.inv.berry > 0) input.eat = true;

  // 3. Gather what the scene still needs.
  const need = scene.need;
  if (world.inv.wood < need.wood) {
    const t = nearest(world.trees, p.x, p.y);
    if (t.item) {
      if (t.d < 50) swingAt(t.item.x, t.item.y);
      else go(t.item.x, t.item.y, 42);
      return input;
    }
  }
  if (world.inv.stone < need.stone) {
    const r = nearest(world.rocks, p.x, p.y);
    if (r.item) {
      if (r.d < 50) swingAt(r.item.x, r.item.y);
      else go(r.item.x, r.item.y, 42);
      return input;
    }
  }
  if (world.inv.berry < need.berry) {
    const b = nearest(world.bushes, p.x, p.y, (bush) => bush.berries > 0);
    if (b.item) {
      if (b.d < 50) swingAt(b.item.x, b.item.y);
      else go(b.item.x, b.item.y, 42);
      return input;
    }
  }

  // 4. Build: campfire, then a wall beside it.
  if (scene.build) {
    if (world.fires.length === 0) {
      if (!mem.fireSpot) mem.fireSpot = pickSpot(world, p.x, p.y);
      if (mem.fireSpot) {
        // Stop 42 px out: tryBuild refuses a spot closer than 34 px.
        if (go(mem.fireSpot.x, mem.fireSpot.y, 42)) {
          input.build = 'campfire';
          input.buildX = mem.fireSpot.x;
          input.buildY = mem.fireSpot.y;
        }
        return input;
      }
    }
    if (world.walls.length === 0) {
      if (!mem.wallSpot) mem.wallSpot = wallSpot(world);
      if (mem.wallSpot) {
        if (go(mem.wallSpot.x, mem.wallSpot.y, 42)) {
          input.build = 'wall';
          input.buildX = mem.wallSpot.x;
          input.buildY = mem.wallSpot.y;
        }
        return input;
      }
    }
  }

  // 5. Guard: stand by the fire (or where the player is) and wait.
  if (world.fires.length > 0) {
    const f = world.fires[0];
    const d = dist(p.x, p.y, f.x, f.y);
    if (d > 70) go(f.x + 60, f.y + 30, 10);
  }
  return input;
}

export function stageShot(name, seed = 1) {
  const scene = SCENES[name] || SCENES.day;
  const world = createWorld(seed);
  const mem = { unstick: 0, stuckT: 0, lastD: Infinity, side: 1, fireSpot: null, wallSpot: null };
  const limit = (scene.untilDay - 1) * DAY_SECONDS + scene.untilTime;
  const steps = Math.round(limit / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (world.over || world.won) break;
    stepWorld(world, STEP, decide(world, scene, mem));
    // Night: stop early once a live wolf is framed clear of the HUD and
    // at least one pelt is already in the inventory.
    if (scene.minTime !== undefined && world.time >= scene.minTime && world.stats.kills >= 1) {
      const camX = Math.min(VALLEY.width - 1280, Math.max(0, world.player.x - 640));
      const camY = Math.min(VALLEY.height - 480, Math.max(0, world.player.y - 240));
      const framed = world.wolves.some((w) => {
        const sx = w.x - camX;
        const sy = w.y - camY;
        return sx > 120 && sx < 1160 && sy > 90 && sy < 420;
      });
      if (framed) break;
    }
  }
  return { world, screen: SCREEN_PLAY };
}
