// Screenshot staging: each scene plays the real rules forward from a fresh
// world (seed 1) with a goal-driven autopilot — walk to the nearest needed
// resource, chop/mine/pick, build, stand by the fire at night and swing at
// wolves, then hold for the final frame. No mocks: every pixel is the game.
import { createWorld, stepWorld, DT, DAY_LEN, BUILD_DEFS, isWater, dayPhase, lightLevel } from './world.js';
import { dist, clamp } from './rng.js';

export const SCENES = [
  { name: '1-day.jpg', shot: 'day' },
  { name: '2-build.jpg', shot: 'build' },
  { name: '3-night.jpg', shot: 'night' },
  { name: '4-dawn.jpg', shot: 'dawn' },
];

const BUILD_SPOTS = {
  campfire: [[52, 12], [40, 44], [60, -30], [24, 48]],
  wall: [[88, -22], [96, 8], [78, -44], [104, -16]],
  torch: [[-46, 30], [-40, -38], [-58, 6], [-30, 48]],
  shelter: [[-72, -42], [-84, 10], [-64, -64], [-96, -30]],
};

function spotFree(world, kind, x, y) {
  const def = BUILD_DEFS[kind];
  if (isWater(world, x, y)) return false;
  for (const b of world.buildings) if (dist(x, y, b.x, b.y) < def.r + BUILD_DEFS[b.kind].r + 6) return false;
  for (const r of world.resources) if (!r.depleted && dist(x, y, r.x, r.y) < def.r + 16) return false;
  return true;
}

function nearestRes(world, kinds) {
  const p = world.player;
  let best = null, bd = 1e9;
  for (const r of world.resources) {
    if (r.depleted || r.gone || !kinds.includes(r.kind)) continue;
    const d = dist(p.x, p.y, r.x, r.y);
    if (d < bd) { bd = d; best = r; }
  }
  return best;
}

function nearestEnemy(world, maxD) {
  const p = world.player;
  let best = null, bd = maxD;
  for (const e of world.enemies) {
    const d = dist(p.x, p.y, e.x, e.y);
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}

function fireOf(world) {
  return world.buildings.find(b => b.kind === 'campfire' && b.lit) || null;
}

// One autopilot tick. S is mutable scene state.
export function autopilot(world, scene, S) {
  const p = world.player;
  const input = { mx: 0, my: 0, sprint: false, click: false, clickX: 0, clickY: 0,
                  eat: false, cook: false, craft: null, pause: false, build: null };
  // A build issued last tick lands during stepWorld: if the queued kind's
  // count grew since the last snapshot, advance the queue.
  if (S.buildQueue.length > 0) {
    const kind = S.buildQueue[0];
    const now = world.buildings.filter(b => b.kind === kind).length;
    if (now > (S.lastBuilt[kind] || 0)) S.buildQueue.shift();
  }
  S.lastBuilt = {};
  for (const b of world.buildings) S.lastBuilt[b.kind] = (S.lastBuilt[b.kind] || 0) + 1;
  const moveTo = (tx, ty, sprint) => {
    const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
    if (d < 10) return false;
    if (S.detourT > 0) {
      S.detourT--;
      const px = -dy / d * S.detourDir, py = dx / d * S.detourDir;
      input.mx = px; input.my = py;
    } else {
      input.mx = dx / d; input.my = dy / d;
    }
    input.sprint = !!sprint && p.stamina > 25;
    return true;
  };
  const swingAt = (tx, ty) => { input.click = true; input.clickX = tx; input.clickY = ty; };

  // Stuck detection: barely moved while chasing a target.
  const moved = dist(p.x, p.y, S.lastX, S.lastY);
  if (world.time - S.lastT > 1.5) {
    if (moved < 6 && S.hasTarget) {
      S.detourT = 50;
      S.detourDir = -S.detourDir;
    }
    S.lastX = p.x; S.lastY = p.y; S.lastT = world.time;
  }

  // Eat when hungry or hurt (berries first via eatBest).
  if ((p.hunger < 45 || p.hp < 50) && (p.inv.berry > 0 || p.inv.cookedMeat > 0 || p.inv.cookedFish > 0)) {
    input.eat = true;
  }

  // Combat: nearest foe close by — chase and swing; retreat to the fire if hurt.
  // Wolves and bandits are engaged freely; bears only when healthy (they hit hard).
  const foe = nearestEnemy(world, 200);
  const engage = foe && (scene === 'night' || scene === 'dawn' || dayPhase(world).name === 'night') &&
    (foe.kind !== 'bear' || p.hp > 70) && (foe.kind === 'wolf' || foe.kind === 'bandit' || p.hp > 55);
  if (engage) {
    S.hasTarget = true;
    if (p.hp < 35) {
      const f = fireOf(world);
      if (f) moveTo(f.x, f.y);
    } else {
      const d = dist(p.x, p.y, foe.x, foe.y);
      if (d < 55) swingAt(foe.x, foe.y);
      else moveTo(foe.x, foe.y, true);
    }
    return input;
  }

  // Fire discipline: if the campfire burned out (and this is not the pure
  // gathering day scene), rebuild it before anything else.
  if (scene !== 'day' && !fireOf(world) && !S.buildQueue.includes('campfire')) {
    S.buildQueue.unshift('campfire');
    S.needs = { wood: Math.max(S.needs.wood || 0, 5), stone: Math.max(S.needs.stone || 0, 3), berry: S.needs.berry || 0 };
  }

  // Build queue: try each spot until one sticks.
  if (S.buildQueue.length > 0) {
    const kind = S.buildQueue[0];
    const def = BUILD_DEFS[kind];
    const afford = Object.entries(def.cost).every(([k, v]) => (p.inv[k] || 0) >= v);
    if (afford) {
      S.hasTarget = true;
      for (const [dx, dy] of BUILD_SPOTS[kind]) {
        const bx = p.x + dx, by = p.y + dy;
        if (spotFree(world, kind, bx, by)) {
          input.build = kind; input.click = true; input.clickX = bx; input.clickY = by;
          return input;
        }
      }
      // No free spot nearby: step aside and retry next tick.
      moveTo(p.x + 60, p.y + 40);
      return input;
    }
    // Cannot afford yet: fall through to gathering.
  }

  // Gathering: pick the nearest resource that still serves a need.
  const need = S.needs;
  const kinds = [];
  if ((p.inv.wood || 0) < (need.wood || 0)) kinds.push('pine', 'oak');
  if ((p.inv.stone || 0) < (need.stone || 0)) kinds.push('rock');
  if ((p.inv.berry || 0) < (need.berry || 0)) kinds.push('bush');
  if ((p.inv.berry || 0) < 2 && dayPhase(world).name !== 'night') kinds.push('bush'); // keep food topped up
  if (kinds.length === 0 && scene === 'build' && world.buildings.filter(b => b.kind === 'campfire').length === 0) {
    kinds.push('pine', 'oak');
  }
  const target = kinds.length ? nearestRes(world, kinds) : null;
  if (target) {
    S.hasTarget = true;
    const d = dist(p.x, p.y, target.x, target.y);
    if (d < 50) swingAt(target.x, target.y);
    else moveTo(target.x, target.y, d > 260);
    return input;
  }

  // Nothing to gather: stand by the fire (or spawn) and wait for the phase.
  S.hasTarget = false;
  const f = fireOf(world);
  if (f) {
    const d = dist(p.x, p.y, f.x, f.y);
    if (d > 46) moveTo(f.x, f.y);
  }
  return input;
}

function scenePlan(scene) {
  if (scene === 'day') return {
    needs: { wood: 8, stone: 4, berry: 4 }, buildQueue: [],
    stop: (w) => {
      const p = w.player;
      return p.inv.wood >= 8 && p.inv.stone >= 4 && p.inv.berry >= 4 && w.time > 20;
    },
  };
  if (scene === 'build') return {
    needs: { wood: 19, stone: 7 }, buildQueue: ['campfire', 'wall', 'torch'],
    stop: (w) => {
      const kinds = w.buildings.map(b => b.kind);
      return kinds.includes('campfire') && kinds.includes('wall') && kinds.includes('torch') &&
        dayPhase(w).name === 'dusk' && w.time > 86;
    },
  };
  if (scene === 'night') return {
    needs: { wood: 11, stone: 3, berry: 4 }, buildQueue: ['campfire'],
    stop: (w) => {
      if (dayPhase(w).name !== 'night') return false;
      if ((w.player.inv.pelt || 0) < 1) return false;
      // A live wolf framed clear of the HUD (below stats, above inventory).
      const camX = clamp(w.player.x - 640, 0, 2560 - 1280);
      const camY = clamp(w.player.y - 240, 0, 1600 - 480);
      return w.enemies.some(e => {
        const sx = e.x - camX, sy = e.y - camY;
        return sx > 240 && sx < 1040 && sy > 155 && sy < 395;
      });
    },
  };
  // dawn
  return {
    needs: { wood: 11, stone: 3, berry: 4 }, buildQueue: ['campfire', 'torch'],
    stop: (w) => w.day >= 2 && dayPhase(w).name === 'dawn' && w.time > 128,
  };
}

export function newPilotState(scene) {
  const plan = scenePlan(scene);
  return {
    needs: { ...plan.needs }, buildQueue: [...plan.buildQueue],
    lastX: 1280, lastY: 700, lastT: 0,
    detourT: 0, detourDir: 1, hasTarget: false, lastBuilt: {},
  };
}

export function stageShot(seed, scene) {
  const world = createWorld(seed);
  const plan = scenePlan(scene);
  const S = {
    needs: { ...plan.needs }, buildQueue: [...plan.buildQueue],
    lastX: world.player.x, lastY: world.player.y, lastT: 0,
    detourT: 0, detourDir: 1, hasTarget: false, lastBuilt: {},
  };
  // Campfire first for build/night/dawn: gather its cost, build, then the rest.
  const maxSteps = 42000;
  let steps = 0;
  while (steps++ < maxSteps) {
    const input = autopilot(world, scene, S);
    stepWorld(world, input, DT);
    if (world.over) return { ok: false, reason: 'player died: ' + world.overReason, world, steps };
    if (world.won) return { ok: false, reason: 'game won early', world, steps };
    // Once the campfire is up, keep topping up wood for later builds.
    if (plan.stop(world)) {
      return { ok: true, world, steps, summary: summarize(world) };
    }
  }
  return { ok: false, reason: 'max steps reached', world, steps };
}

function summarize(world) {
  const p = world.player;
  return {
    t: +world.time.toFixed(1), day: world.day, phase: dayPhase(world).name,
    weather: world.weather, score: world.score,
    hp: Math.round(p.hp), hunger: Math.round(p.hunger),
    inv: { ...p.inv },
    buildings: world.buildings.map(b => b.kind),
    enemies: world.enemies.map(e => e.kind + ':' + Math.round(e.hp)),
    kills: world.stats.kills, light: +lightLevel(world).toFixed(2),
  };
}

export function stageAllShots(seed) {
  const out = {};
  for (const s of SCENES) out[s.shot] = stageShot(seed, s.shot);
  return out;
}
