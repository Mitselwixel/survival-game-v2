// The screenshot scenes behind ?shot=day|build|night|dawn. Each one plays the
// real rules forward from a fresh world (seed 1) with a goal-driven autopilot
// — gather, craft, build, fish, cook, hold the fire at night — so the frame
// is what a real game looks like and the same seed always gives the same
// frame. The same autopilot is reused by the headless full-run test, which
// must win the game end to end.
import { BUILD, DAY_LENGTH, DAYS_TO_WIN, FIELD, STEP } from './config.js';
import { EVENT_OVER, EVENT_WIN } from './world.js';
import { SCREEN_PLAY, SCREEN_WIN } from './render.js';

function dist(ax, ay, bx, by) { const dx = bx - ax; const dy = by - ay; return Math.sqrt(dx * dx + dy * dy); }
function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

/** A goal-driven autopilot: returns the input for one fixed step. */
export function autopilotInput(state, mem) {
  const p = state.player;
  const inv = state.inv;
  const input = {
    moveX: 0, moveY: 0, sprint: false, swing: false, eat: false, cook: false,
    feed: false, trade: false, craft: '', build: '', aimX: p.x + p.face * 70, aimY: p.y,
  };
  const fire = state.buildings.find((b) => b.kind === 'fire');
  const fireD = fire ? dist(p.x, p.y, fire.x, fire.y) : 1e9;
  const isNight = state.phase === 'night' || state.phase === 'dusk';

  // A build that failed to land (blocked spot): try another angle, later.
  if (mem.buildTry) {
    if (state.buildings.length > mem.buildTry.count) mem.buildTry = null;
    else if (state.time - mem.buildTry.time > 0.5) {
      mem.buildSkip[mem.buildTry.kind] = state.time + 3;
      mem.buildTry = null;
    }
  }

  // Stuck tracking, once per tick: if a move was commanded last tick and the
  // keeper barely moved, something (a tree, a wall) is in the way.
  if (mem.wasMoving) {
    const moved = dist(p.x, p.y, mem.px, mem.py);
    if (moved < 0.8) mem.stuck += 1;
    else mem.stuck = 0;
  }
  mem.px = p.x; mem.py = p.y; mem.wasMoving = false;

  function nearestNode(pred) {
    let best = null; let bd = 1e9;
    for (const n of state.nodes) {
      if (n.hits <= 0 || !pred(n)) continue;
      const d = dist(p.x, p.y, n.x, n.y);
      if (d < bd) { bd = d; best = n; }
    }
    return best ? { n: best, d: bd } : null;
  }
  function nearestEnemy(maxD) {
    let best = null; let bd = 1e9;
    for (const e of state.enemies) {
      const d = dist(p.x, p.y, e.x, e.y);
      if (d < bd && d < maxD) { bd = d; best = e; }
    }
    return best ? { e: best, d: bd } : null;
  }
  function moveTo(tx, ty, sprint) {
    const dx = tx - p.x; const dy = ty - p.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < 6) return;
    mem.wasMoving = true;
    if (mem.stuck > 25) {
      mem.detour = 50;
      mem.detourSign = mem.detourSign > 0 ? -1 : 1;
      mem.stuck = 0;
    }
    let mx = dx / d; let my = dy / d;
    if (mem.detour > 0) {
      // Slide purely sideways, alternating sides each time we get stuck.
      mem.detour -= 1;
      const nx = -my * mem.detourSign;
      const ny = mx * mem.detourSign;
      mx = nx; my = ny;
    }
    input.moveX = mx; input.moveY = my;
    input.sprint = !!sprint && d > 160 && p.stamina > 25;
  }
  function swingAt(x, y) { input.aimX = x; input.aimY = y; input.swing = true; }
  function hasFood() { return inv.meal > 0 || inv.honey > 0 || inv.berry > 0 || inv.veg > 0 || inv.mushroom > 0; }
  function canCook() {
    return (inv.meat > 0 || inv.fish > 0 || inv.mushroom >= 2 || inv.veg > 0 || inv.honey > 0) && fire && fire.lit;
  }

  // 1. Reel in a biting fish.
  if (state.fishing && state.fishing.bite) { swingAt(state.fishing.x, state.fishing.y); return input; }
  // 2. Eat when hurt or hungry — a cooked meal beats cooking another one.
  if ((p.hp < 55 && (inv.bandage > 0 || inv.herb > 0 || hasFood())) || p.hunger < 55 && hasFood()) {
    input.eat = true;
    return input;
  }
  // 3. Night combat: hunt the nearest foe, bow at range, axe up close.
  // Never stray far from the fire, and never let it die mid-fight.
  if (isNight && fire && fireD > 200) { moveTo(fire.x, fire.y, true); return input; }
  if (isNight && fire && (!fire.lit || fire.fuel < 30) && inv.wood > 0) {
    if (fireD > 110) { moveTo(fire.x, fire.y); return input; }
    input.feed = true;
    return input;
  }
  const foe = nearestEnemy(220);
  if (isNight && foe && p.hp > 30) {
    if (foe.d > 130 && state.crafted.bow && inv.arrow > 0) { swingAt(foe.e.x, foe.e.y); return input; }
    if (foe.d > 100) { moveTo(foe.e.x, foe.e.y, true); return input; }
    swingAt(foe.e.x, foe.e.y);
    return input;
  }
  if (isNight && p.hp <= 30) {
    // Fall back to the fire and eat.
    if (fireD > 60) { moveTo(fire.x, fire.y); return input; }
    if (hasFood() || inv.herb > 0 || inv.bandage > 0) input.eat = true;
    return input;
  }
  // 3b. Daytime self-defence: a boar that charges gets an axe, not a free hit.
  const closeFoe = nearestEnemy(70);
  if (!isNight && closeFoe) { swingAt(closeFoe.e.x, closeFoe.e.y); return input; }
  // 4. Cook when hungry, by a lit fire — walk back to the fire for it.
  // Keep a stock of three meals; more than that is hoarding, and the fire
  // needs the wood more than the pot does.
  if (!isNight && fireD < 110 && p.hunger < 72 && canCook() && inv.meal < 3) { input.cook = true; return input; }
  if (!isNight && p.hunger < 55 && canCook() && inv.meal < 3 && fire && fire.lit) {
    moveTo(fire.x, fire.y);
    return input;
  }
  // 5. Keep the fire alive — feed early, and relight it if it ever goes out.
  if (fire && (!fire.lit || fire.fuel < 70) && inv.wood > 0) {
    if (fireD > 110) { moveTo(fire.x, fire.y); return input; }
    input.feed = true;
    return input;
  }
  // 6. The wanderer's trade (day 3 quest).
  if (state.trader.active && state.quest && state.quest.type === 'trade' && !state.quest.done) {
    const td = dist(p.x, p.y, state.trader.x, state.trader.y);
    if (td > 95) { moveTo(state.trader.x, state.trader.y, true); return input; }
    if (inv.pelt >= 1 || inv.meat >= 2 || inv.fish >= 2) { input.trade = true; return input; }
  }
  // 7. Craft, in the order that unlocks the most: axe, rod, pot, bow, armour, lantern.
  const craftOrder = ['axe', 'rod', 'pot', 'bow', 'armor', 'lantern'];
  for (const kind of craftOrder) {
    if (state.crafted[kind]) continue;
    const cost = { axe: { iron: 3, wood: 2 }, rod: { wood: 3, stone: 1 }, pot: { iron: 2, stone: 1 }, bow: { wood: 3, stone: 2 }, armor: { pelt: 2 }, lantern: { iron: 2, herb: 2 } }[kind];
    let ok = true;
    for (const k in cost) { if ((inv[k] || 0) < cost[k]) { ok = false; break; } }
    if (ok) { input.craft = kind; return input; }
  }
  if (inv.herb >= 2 && p.hp < 70 && inv.bandage < 2) { input.craft = 'bandage'; return input; }
  // 8. Build the camp: torch and wall before dusk, farm, then shelter, spikes, well.
  const have = (kind) => state.buildings.filter((b) => b.kind === kind).length;
  const buildPlan = [];
  if (state.day === 1) buildPlan.push(['torch', 1], ['wall', 2], ['farm', 1]);
  if (state.day >= 2) buildPlan.push(['shelter', 1], ['spike', 2]);
  if (state.day >= 3) buildPlan.push(['well', 1], ['wall', 4]);
  for (const [kind, want] of buildPlan) {
    if (have(kind) >= want) continue;
    if ((mem.buildSkip[kind] || 0) > state.time) continue;
    const cost = BUILD[kind].cost;
    let ok = true;
    for (const k in cost) { if ((inv[k] || 0) < cost[k]) { ok = false; break; } }
    if (!ok) break; // gather first
    const angle = mem.buildAngle[kind] || 0;
    const a = (angle * 1.15) + (kind === 'farm' ? 2.4 : kind === 'shelter' ? 4.2 : 0.6);
    const bx = fire.x + Math.cos(a) * 110;
    const by = fire.y + Math.sin(a) * 90;
    const bd = dist(p.x, p.y, bx, by);
    if (bd > 150) { moveTo(bx, by); return input; }
    input.build = kind;
    swingAt(bx, by);
    mem.buildAngle[kind] = angle + 1; // a failed spot is not tried twice
    mem.buildTry = { kind, count: state.buildings.length, time: state.time };
    return input;
  }
  // 9. Farm: plant seeds, harvest ripe vegetables.
  const farm = state.buildings.find((b) => b.kind === 'farm');
  if (farm) {
    if (farm.planted && farm.growth >= 100) {
      if (dist(p.x, p.y, farm.x, farm.y) > 100) { moveTo(farm.x, farm.y); return input; }
      swingAt(farm.x, farm.y);
      return input;
    }
    if (!farm.planted && inv.seed > 0) {
      if (dist(p.x, p.y, farm.x, farm.y) > 100) { moveTo(farm.x, farm.y); return input; }
      swingAt(farm.x, farm.y);
      return input;
    }
  }
  // 10. Night: hold the fire. Day: gather, fish, loot.
  if (isNight) {
    if (fireD > 70) { moveTo(fire.x + 30, fire.y + 10); return input; }
    return input; // stand by the fire and wait for the foe branch above
  }
  // Fish when the rod is ready and the day's gathering is done.
  if (state.crafted.rod && !state.fishing && inv.wood >= 12 && inv.stone >= 6) {
    const shore = { x: 1180, y: 760 }; // beside the stream, south of the fire
    if (dist(p.x, p.y, shore.x, shore.y) > 40) { moveTo(shore.x, shore.y, true); return input; }
    swingAt(1360, 640); // cast into the stream
    return input;
  }
  // Gather what is needed most.
  const wants = [];
  if (inv.wood < 16) wants.push([(n) => n.kind === 'pine' || n.kind === 'oak', 3]);
  if (inv.stone < 8) wants.push([(n) => n.kind === 'rock', 2]);
  if (inv.iron < 6 && state.day >= 2) wants.push([(n) => n.kind === 'iron', 2]);
  if (inv.berry < 6) wants.push([(n) => n.kind === 'bush', 1]);
  if (inv.herb < 3) wants.push([(n) => n.kind === 'herb', 1]);
  if (inv.mushroom < 2) wants.push([(n) => n.kind === 'shroom', 1]);
  if (inv.veg < 2) wants.push([(n) => n.kind === 'pumpkin', 1]);
  if (state.day >= 2) wants.push([(n) => n.kind === 'chest', 1]);
  if (state.day >= 2 && inv.honey < 2) wants.push([(n) => n.kind === 'hive', 1]);
  wants.sort((a, b) => b[1] - a[1]);
  for (const [pred] of wants) {
    const found = nearestNode(pred);
    if (!found) continue;
    if (found.d > 95) { moveTo(found.n.x, found.n.y, found.d > 200); return input; }
    swingAt(found.n.x, found.n.y);
    return input;
  }
  // Nothing pressing: chop the nearest tree to keep the fire fed.
  const tree = nearestNode((n) => n.kind === 'pine' || n.kind === 'oak');
  if (tree) {
    if (tree.d > 95) { moveTo(tree.n.x, tree.n.y); return input; }
    swingAt(tree.n.x, tree.n.y);
    return input;
  }
  return input;
}

function newMem() {
  return { px: 0, py: 0, wasMoving: false, stuck: 0, detour: 0, detourSign: 1, buildAngle: {}, buildSkip: {}, buildTry: null };
}

/**
 * Set `world` to the named scene (day, build, night or dawn; any other name
 * is day) and return the screen to draw over it. The dawn scene plays the
 * whole five-night game to the win.
 */
export function stageShot(name, world) {
  const mem = newMem();
  world.reset();
  const state = world.state;
  mem.lastX = state.player.x; mem.lastY = state.player.y;
  const limit = name === 'dawn' ? (DAYS_TO_WIN * DAY_LENGTH + 2) : name === 'night' ? 114 : name === 'build' ? 90 : 26;
  for (let step = 0; step < limit / STEP; step += 1) {
    const events = world.step(STEP, autopilotInput(state, mem), false);
    if (events & EVENT_OVER) break;
    if (events & EVENT_WIN) break;
    if (name === 'day' && state.time >= 25) break;
    if (name === 'build' && state.time >= 86 && state.light <= 0.72) break;
    if (name === 'night' && state.time >= 100) {
      // A wolf close enough to read (or its eyes in the dark) counts.
      const near = state.enemies.some((e) => Math.hypot(e.x - state.player.x, e.y - state.player.y) < 220);
      if (near && (state.player.swingAnim > 0 || state.time >= 106)) break;
    }
  }
  return { screen: state.won ? SCREEN_WIN : SCREEN_PLAY, best: state.score };
}
