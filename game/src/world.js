// Emberfall Vale — the world simulation. Pure logic, no DOM: the browser
// game loop and the headless screenshot stager both step this same world at
// a fixed 1/60 s, so a scene is what a short game really looks like.
import {
  STEP,
  DAY_SECONDS,
  VALLEY,
  WIN_DAY,
  PLAYER,
  NEEDS,
  COSTS,
  FIRE_FUEL,
  FIRE_SAFE_RADIUS,
  RESOURCE,
  WOLF,
  SCORE,
  phaseAt,
  wolvesTonight,
} from './config.js';
import { makeRng } from './random.js';

export const KIND_TREE = 'tree';
export const KIND_ROCK = 'rock';
export const KIND_BUSH = 'bush';
export const EVENT_CHOP = 'chop';
export const EVENT_PICKUP = 'pickup';
export const EVENT_BITE = 'bite';
export const EVENT_BUILD = 'build';
export const EVENT_EAT = 'eat';
export const EVENT_WIN = 'win';
export const EVENT_LOSE = 'lose';
export const EVENT_SPAWN = 'spawn';

const TREE_COUNT = 90;
const ROCK_COUNT = 42;
const BUSH_COUNT = 30;
const SPAWN_CLEAR = 220;

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

// A winding stream that crosses the valley top to bottom. It is a polyline
// of x positions, one per 100 px of height, so the renderer and the slow
// check agree on where the water is.
function buildStream(rng) {
  const points = [];
  let x = VALLEY.width * 0.58 + rng.range(-80, 80);
  for (let y = 0; y <= VALLEY.height; y += 100) {
    points.push({ x, y });
    x += rng.range(-90, 90);
    x = clamp(x, VALLEY.width * 0.35, VALLEY.width * 0.8);
  }
  return { points, halfWidth: 42 };
}

function streamXAt(stream, y) {
  const pts = stream.points;
  const i = clamp(Math.floor(y / 100), 0, pts.length - 2);
  const a = pts[i];
  const b = pts[i + 1];
  const t = clamp((y - a.y) / 100, 0, 1);
  return a.x + (b.x - a.x) * t;
}

export function inStream(stream, x, y) {
  return Math.abs(x - streamXAt(stream, y)) < stream.halfWidth;
}

function scatter(rng, count, minGap, avoid, place) {
  const placed = [];
  let guard = 0;
  while (placed.length < count && guard < count * 40) {
    guard += 1;
    const x = rng.range(60, VALLEY.width - 60);
    const y = rng.range(60, VALLEY.height - 60);
    if (avoid.some((p) => dist(x, y, p.x, p.y) < minGap)) continue;
    if (placed.some((p) => dist(x, y, p.x, p.y) < 52)) continue;
    placed.push({ x, y });
    place(x, y);
  }
  return placed;
}

export function createWorld(seed) {
  const rng = makeRng(seed);
  const spawn = { x: VALLEY.width / 2, y: VALLEY.height / 2 };
  const stream = buildStream(rng);
  const world = {
    seed,
    day: 1,
    time: 0,
    totalTime: 0,
    player: {
      x: spawn.x,
      y: spawn.y,
      hp: PLAYER.startHp,
      hunger: PLAYER.startHunger,
      facing: -Math.PI / 2,
      swing: 0,
      swingAngle: 0,
      swingT: 0,
      moving: false,
    },
    inv: { wood: 0, stone: 0, berry: 0, pelt: 0 },
    stats: { gathered: 0, kills: 0, built: 0 },
    trees: [],
    rocks: [],
    bushes: [],
    fires: [],
    walls: [],
    torches: [],
    wolves: [],
    spawnedTonight: false,
    over: false,
    won: false,
    score: 0,
    events: [],
    stream,
    decor: [],
  };
  const avoid = [spawn];
  scatter(rng, TREE_COUNT, SPAWN_CLEAR, avoid, (x, y) => {
    world.trees.push({
      x,
      y,
      kind: rng.pick(['pine', 'pine', 'oak']),
      hp: RESOURCE.treeHits,
      max: RESOURCE.treeHits,
      lean: rng.range(-0.08, 0.08),
      size: rng.range(0.9, 1.25),
    });
  });
  scatter(rng, ROCK_COUNT, SPAWN_CLEAR, avoid, (x, y) => {
    world.rocks.push({ x, y, hp: RESOURCE.rockHits, max: RESOURCE.rockHits, size: rng.range(0.8, 1.3), rot: rng.range(0, Math.PI) });
  });
  scatter(rng, BUSH_COUNT, SPAWN_CLEAR, avoid, (x, y) => {
    world.bushes.push({ x, y, berries: RESOURCE.bushBerries, regrow: 0, size: rng.range(0.9, 1.2) });
  });
  for (let i = 0; i < 420; i += 1) {
    world.decor.push({
      x: rng.range(0, VALLEY.width),
      y: rng.range(0, VALLEY.height),
      kind: rng.pick(['grass', 'grass', 'grass', 'flower', 'pebble']),
      s: rng.range(0.7, 1.4),
    });
  }
  return world;
}

export function phase(world) {
  return phaseAt(world.time / DAY_SECONDS);
}

export function scoreOf(world) {
  return (world.day - 1) * SCORE.day + world.stats.gathered * SCORE.gathered + world.stats.kills * SCORE.kill + world.stats.built * SCORE.built;
}

function nearestFire(world, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const f of world.fires) {
    if (!f.lit) continue;
    const d = dist(x, y, f.x, f.y);
    if (d < bestD) {
      bestD = d;
      best = f;
    }
  }
  return { fire: best, d: bestD };
}

function collideCircle(world, p, radius) {
  // Push the player/wolf out of solid things: trees, rocks, walls.
  const solids = [];
  for (const t of world.trees) solids.push({ x: t.x, y: t.y, r: 15 * t.size });
  for (const r of world.rocks) solids.push({ x: r.x, y: r.y, r: 14 * r.size });
  for (const w of world.walls) solids.push({ x: w.x, y: w.y, r: 22 });
  for (const s of solids) {
    const d = dist(p.x, p.y, s.x, s.y);
    const min = radius + s.r;
    if (d > 0.01 && d < min) {
      const push = (min - d) / d;
      p.x += (p.x - s.x) * push;
      p.y += (p.y - s.y) * push;
    }
  }
  p.x = clamp(p.x, 24, VALLEY.width - 24);
  p.y = clamp(p.y, 24, VALLEY.height - 24);
}

function swingHit(world) {
  const p = world.player;
  const ax = Math.cos(p.swingAngle);
  const ay = Math.sin(p.swingAngle);
  let best = null;
  let bestD = Infinity;
  const consider = (x, y, d, ref) => {
    if (d > PLAYER.swingRange + 18 || d < 1) return;
    const dx = (x - p.x) / d;
    const dy = (y - p.y) / d;
    if (dx * ax + dy * ay < 0.45) return;
    if (d < bestD) {
      bestD = d;
      best = ref;
    }
  };
  for (const t of world.trees) consider(t.x, t.y, dist(p.x, p.y, t.x, t.y), { type: KIND_TREE, ref: t });
  for (const r of world.rocks) consider(r.x, r.y, dist(p.x, p.y, r.x, r.y), { type: KIND_ROCK, ref: r });
  for (const b of world.bushes) {
    if (b.berries > 0) consider(b.x, b.y, dist(p.x, p.y, b.x, b.y), { type: KIND_BUSH, ref: b });
  }
  for (const w of world.wolves) consider(w.x, w.y, dist(p.x, p.y, w.x, w.y), { type: 'wolf', ref: w });
  if (!best) return;
  if (best.type === KIND_TREE) {
    const t = best.ref;
    t.hp -= 1;
    world.events.push(EVENT_CHOP);
    if (t.hp <= 0) {
      world.inv.wood += RESOURCE.treeWood;
      world.stats.gathered += RESOURCE.treeWood;
      world.trees.splice(world.trees.indexOf(t), 1);
      world.events.push(EVENT_PICKUP);
    }
  } else if (best.type === KIND_ROCK) {
    const r = best.ref;
    r.hp -= 1;
    world.events.push(EVENT_CHOP);
    if (r.hp <= 0) {
      world.inv.stone += RESOURCE.rockStone;
      world.stats.gathered += RESOURCE.rockStone;
      world.rocks.splice(world.rocks.indexOf(r), 1);
      world.events.push(EVENT_PICKUP);
    }
  } else if (best.type === KIND_BUSH) {
    const b = best.ref;
    world.inv.berry += b.berries;
    world.stats.gathered += b.berries;
    b.berries = 0;
    b.regrow = RESOURCE.bushRegrow;
    world.events.push(EVENT_PICKUP);
  } else {
    const w = best.ref;
    w.hp -= WOLF.axeDamage;
    world.events.push(EVENT_CHOP);
    if (w.hp <= 0) {
      world.inv.pelt += WOLF.pelt;
      world.stats.kills += 1;
      world.wolves.splice(world.wolves.indexOf(w), 1);
      world.events.push(EVENT_PICKUP);
    }
  }
}

function tryBuild(world, kind, x, y) {
  const cost = COSTS[kind];
  if (!cost) return false;
  if (world.inv.wood < (cost.wood ?? 0) || world.inv.stone < (cost.stone ?? 0)) return false;
  if (x < 40 || x > VALLEY.width - 40 || y < 40 || y > VALLEY.height - 40) return false;
  if (inStream(world.stream, x, y)) return false;
  if (dist(x, y, world.player.x, world.player.y) < 34) return false;
  for (const t of world.trees) if (dist(x, y, t.x, t.y) < 44) return false;
  for (const r of world.rocks) if (dist(x, y, r.x, r.y) < 40) return false;
  for (const w of world.walls) if (dist(x, y, w.x, w.y) < 44) return false;
  for (const f of world.fires) if (dist(x, y, f.x, f.y) < 60) return false;
  world.inv.wood -= cost.wood ?? 0;
  world.inv.stone -= cost.stone ?? 0;
  if (kind === 'campfire') world.fires.push({ x, y, fuel: FIRE_FUEL, lit: true });
  else if (kind === 'wall') world.walls.push({ x, y });
  else if (kind === 'torch') world.torches.push({ x, y });
  world.stats.built += 1;
  world.events.push(EVENT_BUILD);
  return true;
}

function spawnWolves(world) {
  const count = wolvesTonight(world.day);
  const p = world.player;
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2 + 0.7;
    const r = 520;
    world.wolves.push({
      x: clamp(p.x + Math.cos(angle) * r, 60, VALLEY.width - 60),
      y: clamp(p.y + Math.sin(angle) * r, 60, VALLEY.height - 60),
      hp: WOLF.hp,
      biteCd: 0,
      wander: angle,
    });
  }
  world.spawnedTonight = true;
  world.events.push(EVENT_SPAWN);
}

function stepWolves(world, dt) {
  const p = world.player;
  for (const w of world.wolves) {
    w.biteCd = Math.max(0, w.biteCd - dt);
    const dPlayer = dist(w.x, w.y, p.x, p.y);
    const { fire, d: dFire } = nearestFire(world, w.x, w.y);
    let tx = p.x;
    let ty = p.y;
    let speed = WOLF.speed;
    if (fire && dFire < FIRE_SAFE_RADIUS + 40) {
      // Circle the firelight: orbit the fire, never stepping inside it.
      const a = Math.atan2(w.y - fire.y, w.x - fire.x) + dt * 0.9;
      const r = FIRE_SAFE_RADIUS + 26;
      tx = fire.x + Math.cos(a) * r;
      ty = fire.y + Math.sin(a) * r;
      speed = WOLF.speed * 0.55;
    } else if (dPlayer > 900) {
      w.wander += dt * 0.4;
      tx = w.x + Math.cos(w.wander) * 100;
      ty = w.y + Math.sin(w.wander) * 100;
      speed = WOLF.speed * 0.4;
    }
    const d = dist(w.x, w.y, tx, ty);
    if (d > 1) {
      w.x += ((tx - w.x) / d) * speed * dt;
      w.y += ((ty - w.y) / d) * speed * dt;
    }
    collideCircle(world, w, 12);
    if (dist(w.x, w.y, p.x, p.y) < 30 && w.biteCd <= 0) {
      p.hp -= WOLF.biteDamage;
      w.biteCd = WOLF.biteCooldown;
      world.events.push(EVENT_BITE);
      if (p.hp <= 0) {
        p.hp = 0;
        world.over = true;
        world.events.push(EVENT_LOSE);
      }
    }
  }
}

export function stepWorld(world, dt, input) {
  if (world.over || world.won) return;
  const p = world.player;
  const prevFraction = world.time / DAY_SECONDS;
  world.time += dt;
  world.totalTime += dt;
  const fraction = world.time / DAY_SECONDS;
  if (world.time >= DAY_SECONDS) {
    world.time -= DAY_SECONDS;
    world.day += 1;
    world.spawnedTonight = false;
    if (world.day >= WIN_DAY) {
      world.won = true;
      world.events.push(EVENT_WIN);
      world.score = scoreOf(world);
      return;
    }
  }
  // Nightfall spawns the wolves; dawn sends the survivors away.
  if (!world.spawnedTonight && prevFraction < 0.6 && fraction >= 0.6) spawnWolves(world);
  if (phaseAt(fraction) === 'dawn' && world.wolves.length > 0 && prevFraction >= 0.9) {
    world.wolves.length = 0;
  }

  // Hunger, starvation, and healing by a lit fire while fed.
  p.hunger = Math.max(0, p.hunger - NEEDS.hungerDrain * dt);
  if (p.hunger <= 0) {
    p.hp -= NEEDS.starveDrain * dt;
    if (p.hp <= 0) {
      p.hp = 0;
      world.over = true;
      world.events.push(EVENT_LOSE);
      world.score = scoreOf(world);
      return;
    }
  } else if (p.hp < PLAYER.startHp) {
    const { d } = nearestFire(world, p.x, p.y);
    if (d < NEEDS.regenRange && p.hunger > NEEDS.fedAbove) p.hp = Math.min(PLAYER.startHp, p.hp + NEEDS.fireRegen * dt);
  }

  // Movement, slowed in the stream, blocked by solid things.
  const mx = input.mx || 0;
  const my = input.my || 0;
  const len = Math.hypot(mx, my);
  p.moving = len > 0.01;
  if (p.moving) {
    const speed = PLAYER.speed * (inStream(world.stream, p.x, p.y) ? 0.65 : 1);
    p.x += (mx / len) * speed * dt;
    p.y += (my / len) * speed * dt;
    p.facing = Math.atan2(my, mx);
    collideCircle(world, p, PLAYER.radius);
  }

  // Axe swing.
  p.swing = Math.max(0, p.swing - dt);
  if (p.swingT > 0) p.swingT -= dt;
  if (input.swing && p.swing <= 0) {
    p.swing = PLAYER.swingCooldown;
    p.swingT = 0.22;
    if (typeof input.swingAngle === 'number') p.swingAngle = input.swingAngle;
    else p.swingAngle = p.facing;
    swingHit(world);
  }

  // Eat a berry.
  if (input.eat && world.inv.berry > 0 && p.hunger < 100) {
    world.inv.berry -= 1;
    p.hunger = Math.min(100, p.hunger + NEEDS.berryHunger);
    p.hp = Math.min(100, p.hp + NEEDS.berryHeal);
    world.events.push(EVENT_EAT);
  }

  // Build on the ground.
  if (input.build && input.buildX !== undefined) {
    tryBuild(world, input.build, input.buildX, input.buildY);
  }

  // Bushes regrow; fires burn down.
  for (const b of world.bushes) {
    if (b.berries === 0) {
      b.regrow -= dt;
      if (b.regrow <= 0) b.berries = RESOURCE.bushBerries;
    }
  }
  for (const f of world.fires) {
    if (!f.lit) continue;
    f.fuel -= dt;
    if (f.fuel <= 0) f.lit = false;
  }

  stepWolves(world, dt);
  world.score = scoreOf(world);
}

export { STEP, DAY_SECONDS, VALLEY };
