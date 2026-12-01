// Emberfall Vale III — simulation. Deterministic: all randomness comes from
// the seeded RNG on the world object. No DOM, no Math.random, no Date.
// Fixed timestep 1/60 s. The renderer only reads this state.
import { mulberry32, makeNoise, hash2, clamp, dist, lerp } from './rng.js';

export const WORLD_W = 2560;
export const WORLD_H = 1600;
export const VIEW_W = 1280;
export const VIEW_H = 480;
export const DAY_LEN = 120;          // seconds per day
export const WIN_DAY = 6;            // survive to the dawn of day 6
export const DT = 1 / 60;

export const BUILD_DEFS = {
  campfire: { name: 'Campfire', key: '1', cost: { wood: 5, stone: 3 }, r: 16 },
  wall:     { name: 'Wall',     key: '2', cost: { wood: 4 }, r: 18 },
  torch:    { name: 'Torch',    key: '3', cost: { wood: 2 }, r: 10 },
  trap:     { name: 'Trap',     key: '4', cost: { wood: 3, iron: 1 }, r: 14 },
  shelter:  { name: 'Shelter',  key: '5', cost: { wood: 8, stone: 4 }, r: 26 },
  plot:     { name: 'Farm plot', key: '6', cost: { wood: 2 }, r: 16 },
};
export const BUILD_ORDER = ['campfire', 'wall', 'torch', 'trap', 'shelter', 'plot'];

export const CRAFT_DEFS = {
  axe:   { name: 'Iron axe',    key: 'Q', cost: { iron: 2, wood: 3 } },
  rod:   { name: 'Fishing rod', key: 'R', cost: { wood: 2, iron: 1 } },
  armor: { name: 'Hide armor',  key: 'T', cost: { pelt: 3 } },
  pot:   { name: 'Cooking pot', key: 'Y', cost: { iron: 2, stone: 2 } },
};

const QUESTS = [
  { text: 'Gather 8 wood', kind: 'wood', target: 8 },
  { text: 'Build a shelter', kind: 'shelter', target: 1 },
  { text: 'Cook 2 meals', kind: 'cook', target: 2 },
  { text: 'Catch 2 fish', kind: 'fish', target: 2 },
  { text: 'Drive off 3 foes', kind: 'kill', target: 3 },
];

const ENEMY_DEFS = {
  wolf:   { hp: 75,  speed: 96,  dmg: 10, fireAvoid: 150, score: 50, drop: { pelt: 1 } },
  bear:   { hp: 220, speed: 62,  dmg: 22, fireAvoid: 90,  score: 50, drop: { meat: 3, pelt: 1 } },
  bandit: { hp: 60,  speed: 132, dmg: 12, fireAvoid: 0,   score: 50, drop: { iron: 2, cookedMeat: 1 } },
};

const FOOD = {
  berry:      { hunger: 30, hp: 6 },
  cookedMeat: { hunger: 48, hp: 12 },
  cookedFish: { hunger: 42, hp: 10 },
  cookedMush: { hunger: 34, hp: 8 },
  cookedVeg:  { hunger: 36, hp: 8 },
  veg:        { hunger: 14, hp: 2 },
  fish:       { hunger: 12, hp: 0 },
  mushroom:   { hunger: 12, hp: -5 },
  meat:       { hunger: 15, hp: -8 },
};

// ---- terrain -------------------------------------------------------------
export function streamY(world, x) {
  return 820 + 170 * Math.sin(x / 430 + world.streamPhase) + 55 * Math.sin(x / 173 + world.streamPhase * 2.7);
}
export function isWater(world, x, y) {
  const dx = (x - 2050) / 330, dy = (y - 1260) / 205;
  if (dx * dx + dy * dy < 1) return true;                       // lake (SE)
  return Math.abs(y - streamY(world, x)) < 34;                  // stream
}
export function biomeAt(world, x, y) {
  if (isWater(world, x, y)) return 'water';
  if (x > 1830 && y < 680 && world.noise(x * 0.004, y * 0.004) > 0.34) return 'mountain';
  const n = world.noise(x * 0.0045, y * 0.0045);
  if (n > 0.58) return 'forest';
  if (n < 0.40) return 'meadow';
  return 'grove';
}
export function dayPhase(world) {
  const t = world.time % DAY_LEN;
  if (t < 15) return { name: 'dawn', t };
  if (t < 75) return { name: 'day', t };
  if (t < 95) return { name: 'dusk', t };
  return { name: 'night', t };
}
// 1 = full daylight, 0 = deep night.
export function lightLevel(world) {
  const { name, t } = dayPhase(world);
  if (name === 'day') return 1;
  if (name === 'dawn') return lerp(0.35, 1, t / 15);
  if (name === 'dusk') return lerp(1, 0.38, (t - 75) / 20);
  return 0.38;
}

// ---- world creation ------------------------------------------------------
export function createWorld(seed) {
  const rng = mulberry32(seed);
  const world = {
    seed, rng, time: 0, day: 1, won: false, over: false, overReason: '',
    noise: makeNoise(seed * 7919 + 13),
    streamPhase: rng() * 6.28,
    weather: 'clear', weatherT: 0, lightningT: 0,
    score: 0,
    stats: { gathered: 0, kills: 0, built: 0, cooked: 0, fished: 0, quests: 0, woodGathered: 0 },
    quest: null, questHave: 0,
    resources: [], enemies: [], buildings: [],
    log: [],
    player: {
      x: 1280, y: 700, dir: 1, hp: 100, hunger: 100, stamina: 100, warmth: 100,
      swingT: 0, swingCd: 0, hurtT: 0, moving: false, sprinting: false,
      axe: 1, armor: false, rod: false, pot: false,
      inv: { wood: 0, stone: 0, berry: 0, herb: 0, mushroom: 0, iron: 0, pelt: 0,
             meat: 0, fish: 0, veg: 0, seed: 0, cookedMeat: 0, cookedFish: 0,
             cookedMush: 0, cookedVeg: 0 },
    },
    fishing: null,
    spawnedNight: 0,
  };
  scatter(world);
  setQuest(world);
  addLog(world, 'Day 1 — gather wood, stone and berries before dark.');
  return world;
}

function scatter(world) {
  const rng = world.rng;
  const place = (kind, n, ok) => {
    let put = 0, guard = 0;
    while (put < n && guard++ < n * 40) {
      const x = 60 + rng() * (WORLD_W - 120);
      const y = 60 + rng() * (WORLD_H - 120);
      if (dist(x, y, 1280, 700) < 130) continue;
      if (isWater(world, x, y)) continue;
      if (!ok(world, x, y)) continue;
      const b = biomeAt(world, x, y);
      world.resources.push({ kind, x, y, hp: kind === 'bush' || kind === 'herb' || kind === 'mushroom' ? 1 : 3,
        maxHp: kind === 'bush' || kind === 'herb' || kind === 'mushroom' ? 1 : 3,
        depleted: false, regrowT: 0, seed: rng() * 1000, biome: b });
      put++;
    }
  };
  place('pine', 62, (w, x, y) => biomeAt(w, x, y) === 'forest');
  place('oak', 34, (w, x, y) => biomeAt(w, x, y) !== 'mountain');
  place('rock', 42, () => true);
  place('rock', 10, (w, x, y) => biomeAt(w, x, y) === 'mountain');
  place('bush', 30, (w, x, y) => biomeAt(w, x, y) !== 'mountain');
  place('herb', 24, (w, x, y) => biomeAt(w, x, y) === 'meadow' || biomeAt(w, x, y) === 'grove');
  place('mushroom', 20, (w, x, y) => biomeAt(w, x, y) === 'forest');
  place('iron', 16, (w, x, y) => biomeAt(w, x, y) === 'mountain');
}

function setQuest(world) {
  const q = QUESTS[(world.day - 1) % QUESTS.length];
  world.quest = { ...q };
  world.questHave = 0;
  addLog(world, 'Quest — ' + q.text + ' (+150 score)');
}
function addLog(world, text) {
  world.log.push({ t: world.time, text });
  if (world.log.length > 6) world.log.shift();
}
function addScore(world, n) { world.score += n; }

// ---- helpers -------------------------------------------------------------
function nearestFire(world, x, y, maxD) {
  let best = null, bd = maxD;
  for (const b of world.buildings) {
    if (b.kind !== 'campfire' || !b.lit) continue;
    const d = dist(x, y, b.x, b.y);
    if (d < bd) { bd = d; best = b; }
  }
  return best;
}
function nearShelter(world, x, y) {
  return world.buildings.some(b => b.kind === 'shelter' && dist(x, y, b.x, b.y) < 70);
}
function blockedAt(world, x, y) {
  if (x < 24 || x > WORLD_W - 24 || y < 24 || y > WORLD_H - 24) return true;
  for (const r of world.resources) {
    if (r.depleted) continue;
    if ((r.kind === 'pine' || r.kind === 'oak' || r.kind === 'rock' || r.kind === 'iron') &&
        dist(x, y, r.x, r.y) < 18) return true;
  }
  for (const b of world.buildings) {
    if (dist(x, y, b.x, b.y) < BUILD_DEFS[b.kind].r + 8) return true;
  }
  return false;
}
function moveEntity(world, e, dx, dy) {
  const nx = e.x + dx;
  if (!blockedAt(world, nx, e.y)) e.x = nx;
  const ny = e.y + dy;
  if (!blockedAt(world, e.x, ny)) e.y = ny;
  e.x = clamp(e.x, 24, WORLD_W - 24);
  e.y = clamp(e.y, 24, WORLD_H - 24);
}
function canAfford(inv, cost) {
  for (const k in cost) if ((inv[k] || 0) < cost[k]) return false;
  return true;
}
function pay(inv, cost) { for (const k in cost) inv[k] -= cost[k]; }

// ---- player actions ------------------------------------------------------
function tryBuild(world, kind, x, y) {
  const p = world.player, def = BUILD_DEFS[kind];
  if (!canAfford(p.inv, def.cost)) { addLog(world, 'Not enough for ' + def.name + '.'); return false; }
  if (isWater(world, x, y)) { addLog(world, 'Cannot build on water.'); return false; }
  if (dist(x, y, p.x, p.y) > 150) { addLog(world, 'Too far to build there.'); return false; }
  for (const b of world.buildings) if (dist(x, y, b.x, b.y) < def.r + BUILD_DEFS[b.kind].r + 6) return false;
  for (const r of world.resources) {
    if (!r.depleted && dist(x, y, r.x, r.y) < def.r + 16) return false;
  }
  pay(p.inv, def.cost);
  const b = { kind, x, y, hp: 100, lit: kind === 'campfire' || kind === 'torch',
              fuel: kind === 'campfire' ? 300 : 0, t: 0, caught: false, planted: false, growth: 0 };
  world.buildings.push(b);
  world.stats.built++;
  addScore(world, 25);
  questProgress(world, 'shelter', kind === 'shelter' ? 1 : 0);
  addLog(world, 'Built a ' + def.name + '.');
  return true;
}

function tryCraft(world, kind) {
  const p = world.player, def = CRAFT_DEFS[kind];
  if (kind === 'axe' && p.axe >= 2) return;
  if (kind === 'rod' && p.rod) return;
  if (kind === 'armor' && p.armor) return;
  if (kind === 'pot' && p.pot) return;
  if (!canAfford(p.inv, def.cost)) { addLog(world, 'Not enough for ' + def.name + '.'); return; }
  pay(p.inv, def.cost);
  if (kind === 'axe') p.axe = 2;
  if (kind === 'rod') p.rod = true;
  if (kind === 'armor') p.armor = true;
  if (kind === 'pot') p.pot = true;
  addScore(world, 20);
  addLog(world, 'Crafted: ' + def.name + '.');
}

function eatBest(world) {
  const p = world.player;
  if (p.hp < 45 && p.inv.herb > 0) {
    p.inv.herb--; p.hp = clamp(p.hp + 22, 0, 100);
    addLog(world, 'Used a herb (+22 health).'); return;
  }
  const order = ['cookedMeat', 'cookedFish', 'cookedVeg', 'cookedMush', 'berry', 'veg', 'fish', 'mushroom', 'meat'];
  for (const k of order) {
    if (p.inv[k] > 0) {
      p.inv[k]--;
      const f = FOOD[k];
      p.hunger = clamp(p.hunger + f.hunger, 0, 100);
      p.hp = clamp(p.hp + f.hp, 0, 100);
      addLog(world, 'Ate ' + k + ' (+' + f.hunger + ' food).');
      return;
    }
  }
  addLog(world, 'Nothing to eat.');
}

function cookAtFire(world) {
  const p = world.player;
  const fire = nearestFire(world, p.x, p.y, 95);
  if (!fire) { addLog(world, 'Need a lit campfire nearby to cook.'); return; }
  const inv = p.inv;
  const tryCook = (raw, cooked) => {
    if (inv[raw] > 0) { inv[raw]--; inv[cooked]++; world.stats.cooked++; addScore(world, 10);
      questProgress(world, 'cook', 1); addLog(world, 'Cooked ' + cooked + '.'); return true; }
    return false;
  };
  if (tryCook('meat', 'cookedMeat')) return;                 // roast on a stick
  if (p.pot) {
    if (tryCook('fish', 'cookedFish')) return;
    if (tryCook('mushroom', 'cookedMush')) return;
    if (tryCook('veg', 'cookedVeg')) return;
  } else if (inv.fish > 0 || inv.mushroom > 0 || inv.veg > 0) {
    addLog(world, 'A cooking pot is needed for that (craft with Y).');
  } else addLog(world, 'Nothing raw to cook.');
}

function harvest(world, r) {
  const p = world.player, rng = world.rng;
  const give = (k, n) => { p.inv[k] = (p.inv[k] || 0) + n; };
  let msg = '';
  if (r.kind === 'pine') { give('wood', 3); msg = '+3 wood'; world.stats.woodGathered += 3; questProgress(world, 'wood', 3); }
  if (r.kind === 'oak') { give('wood', 4); msg = '+4 wood'; world.stats.woodGathered += 4; questProgress(world, 'wood', 4); }
  if (r.kind === 'rock') { give('stone', 2); msg = '+2 stone'; }
  if (r.kind === 'iron') { give('iron', 2); msg = '+2 iron'; }
  if (r.kind === 'bush') {
    give('berry', 2); msg = '+2 berries';
    if (rng() < 0.3) { give('seed', 1); msg += ', +1 seed'; }
  }
  if (r.kind === 'herb') { give('herb', 1); msg = '+1 herb'; }
  if (r.kind === 'mushroom') { give('mushroom', 1); msg = '+1 mushroom'; }
  world.stats.gathered++;
  addScore(world, 2);
  addLog(world, msg + '.');
  if (r.kind === 'bush' || r.kind === 'herb' || r.kind === 'mushroom') {
    r.depleted = true;
    r.regrowT = r.kind === 'bush' ? 60 : 90;
  } else {
    r.gone = true;
  }
}

function swing(world, tx, ty) {
  const p = world.player;
  if (p.swingCd > 0) return;
  p.swingCd = 0.38; p.swingT = 0.28;
  p.stamina = Math.max(0, p.stamina - 4);
  const ang = Math.atan2(ty - p.y, tx - p.x);
  p.dir = Math.cos(ang) >= 0 ? 1 : -1;
  const range = 58, dmg = p.axe === 2 ? 40 : 25;
  // Enemies first.
  let best = null, bd = 1e9;
  for (const e of world.enemies) {
    const d = dist(p.x, p.y, e.x, e.y);
    if (d < range + 10 && d < bd) { bd = d; best = e; }
  }
  if (best) {
    best.hp -= dmg; best.hitT = 0.25;
    best.x += Math.cos(ang) * 14; best.y += Math.sin(ang) * 14;
    if (best.hp <= 0) killEnemy(world, best);
    return;
  }
  // Plots / traps.
  for (const b of world.buildings) {
    const d = dist(p.x, p.y, b.x, b.y);
    if (d > 62) continue;
    if (b.kind === 'plot' && b.planted && b.growth >= 100) {
      b.planted = false; b.growth = 0; p.inv.veg += 3;
      addLog(world, 'Harvested +3 vegetables.'); return;
    }
    if (b.kind === 'plot' && !b.planted && p.inv.seed > 0) {
      b.planted = true; b.growth = 0; p.inv.seed--;
      addLog(world, 'Planted seeds.'); return;
    }
    if (b.kind === 'trap' && b.caught) {
      b.caught = false; b.t = 0; p.inv.meat += 2;
      addLog(world, 'Trap caught a rabbit: +2 meat.'); return;
    }
  }
  // Resources.
  let br = null; bd = 1e9;
  for (const r of world.resources) {
    if (r.depleted || r.gone) continue;
    const d = dist(p.x, p.y, r.x, r.y);
    if (d < range && d < bd) { bd = d; br = r; }
  }
  if (br) {
    br.hp -= p.axe === 2 ? 2 : 1;
    br.hitT = 0.2;
    if (br.hp <= 0) harvest(world, br);
  }
}

function killEnemy(world, e) {
  const p = world.player;
  world.enemies.splice(world.enemies.indexOf(e), 1);
  const def = ENEMY_DEFS[e.kind];
  for (const k in def.drop) p.inv[k] = (p.inv[k] || 0) + def.drop[k];
  world.stats.kills++;
  addScore(world, def.score);
  questProgress(world, 'kill', 1);
  addLog(world, 'Drove off a ' + e.kind + ' (+' + def.score + ').');
}

function questProgress(world, kind, n) {
  if (!world.quest || world.quest.done || world.quest.kind !== kind) return;
  world.questHave += n;
  if (world.questHave >= world.quest.target) {
    world.quest.done = true;
    world.stats.quests++;
    addScore(world, 150);
    world.player.hp = clamp(world.player.hp + 10, 0, 100);
    addLog(world, 'Quest complete! +150 score, +10 health.');
  }
}

// ---- night spawns --------------------------------------------------------
function spawnNight(world) {
  const rng = world.rng, p = world.player;
  const wolves = Math.min(2 + world.day, 6);
  const bears = world.day >= 3 ? (world.day >= 5 ? 2 : 1) : 0;
  const bandits = world.day >= 4 ? (world.day >= 5 ? 2 : 1) : 0;
  const spawn = (kind) => {
    for (let i = 0; i < 12; i++) {
      const a = rng() * Math.PI * 2, r = 420 + rng() * 260;
      const x = clamp(p.x + Math.cos(a) * r, 60, WORLD_W - 60);
      const y = clamp(p.y + Math.sin(a) * r, 60, WORLD_H - 60);
      if (isWater(world, x, y)) continue;
      if (dist(x, y, p.x, p.y) < 380) continue;
      const def = ENEMY_DEFS[kind];
      world.enemies.push({ kind, x, y, hp: def.hp, maxHp: def.hp, cd: 0, hitT: 0, strafe: rng() < 0.5 ? 1 : -1 });
      return;
    }
  };
  for (let i = 0; i < wolves; i++) spawn('wolf');
  for (let i = 0; i < bears; i++) spawn('bear');
  for (let i = 0; i < bandits; i++) spawn('bandit');
  addLog(world, 'Night ' + world.day + ': something moves in the dark...');
}

// ---- main step -----------------------------------------------------------
export function stepWorld(world, input, dt) {
  if (world.over || world.won) return;
  const p = world.player;
  const prevPhase = dayPhase(world).name;
  world.time += dt;

  // Day rollover.
  const nd = Math.floor(world.time / DAY_LEN) + 1;
  if (nd !== world.day) {
    world.day = nd;
    if (world.day >= WIN_DAY) {
      world.won = true;
      addScore(world, 500);
      addLog(world, 'Dawn of day 6 — you survived the vale!');
      return;
    }
    addScore(world, 100);
    setQuest(world);
    // Weather roll at dawn.
    const r = world.rng();
    if (world.day >= 2 && r < 0.32) {
      world.weather = world.day >= 3 && world.rng() < 0.3 ? 'storm' : 'rain';
      world.weatherT = 30 + world.rng() * 35;
      addLog(world, world.weather === 'storm' ? 'A storm rolls in — keep the fire fed.' : 'Rain sets in — the fire burns faster.');
    } else { world.weather = 'clear'; world.weatherT = 0; }
  }
  // Nightfall spawns.
  const ph = dayPhase(world);
  if (prevPhase !== 'night' && ph.name === 'night' && world.spawnedNight !== world.day) {
    world.spawnedNight = world.day;
    spawnNight(world);
  }
  // Weather clock.
  if (world.weatherT > 0) {
    world.weatherT -= dt;
    if (world.weather === 'storm' && world.rng() < dt * 0.25) world.lightningT = 0.18;
    if (world.weatherT <= 0) { world.weather = 'clear'; addLog(world, 'The sky clears.'); }
  }
  if (world.lightningT > 0) world.lightningT -= dt;

  // --- player movement ---
  const speed = input.sprint && p.stamina > 1 ? 228 : 150;
  p.sprinting = !!input.sprint && p.stamina > 1 && (input.mx !== 0 || input.my !== 0);
  let mx = input.mx || 0, my = input.my || 0;
  const ml = Math.hypot(mx, my);
  if (ml > 1) { mx /= ml; my /= ml; }
  p.moving = ml > 0.1;
  if (p.moving) {
    if (mx !== 0) p.dir = mx > 0 ? 1 : -1;
    let sp = speed;
    if (isWater(world, p.x, p.y)) sp *= 0.55;
    moveEntity(world, p, mx * sp * dt, my * sp * dt);
    if (p.sprinting) p.stamina = Math.max(0, p.stamina - 12 * dt);
  }
  if (!p.sprinting) p.stamina = Math.min(100, p.stamina + 9 * dt);
  if (p.swingCd > 0) p.swingCd -= dt;
  if (p.swingT > 0) p.swingT -= dt;
  if (p.hurtT > 0) p.hurtT -= dt;

  // Fishing: moving or clicking cancels; timer completes the catch.
  if (world.fishing) {
    const f = world.fishing;
    if (p.moving || input.click) { world.fishing = null; addLog(world, 'Fishing line pulled away.'); }
    else {
      f.t -= dt;
      if (f.t <= 0) {
        world.fishing = null;
        p.inv.fish++;
        world.stats.fished++;
        addScore(world, 15);
        questProgress(world, 'fish', 1);
        addLog(world, 'Caught a fish! (+1 fish)');
      }
    }
  }

  // Click: build, fish, or swing.
  if (input.click && !world.fishing) {
    if (input.build) tryBuild(world, input.build, input.clickX, input.clickY);
    else if (p.rod && isWater(world, input.clickX, input.clickY) &&
             dist(p.x, p.y, input.clickX, input.clickY) < 90) {
      world.fishing = { x: input.clickX, y: input.clickY, t: 3 + world.rng() * 5, total: 8 };
      addLog(world, 'Fishing...');
    } else swing(world, input.clickX, input.clickY);
  }
  if (input.eat) eatBest(world);
  if (input.cook) cookAtFire(world);
  if (input.craft) tryCraft(world, input.craft);

  // --- needs ---
  const fire = nearestFire(world, p.x, p.y, 130);
  const shelter = nearShelter(world, p.x, p.y);
  p.hunger = Math.max(0, p.hunger - (0.35 + (p.sprinting ? 0.18 : 0)) * dt);
  if (p.hunger <= 0) p.hp -= 2.2 * dt;
  // Warmth.
  let warmRate = 0;
  if (ph.name === 'day') warmRate = 1.0;
  if (ph.name === 'night') warmRate = -0.4;
  if (ph.name === 'dusk') warmRate = -0.15;
  if (world.weather === 'rain') warmRate -= 0.5;
  if (world.weather === 'storm') warmRate -= 0.8;
  if (fire) warmRate = Math.max(warmRate, 6);
  if (shelter) warmRate = Math.max(warmRate, 4);
  if (warmRate < 0 && p.armor) warmRate *= 0.7;
  p.warmth = clamp(p.warmth + warmRate * dt, 0, 100);
  if (p.warmth <= 0) p.hp -= 1.0 * dt;
  // Resting regen.
  if (fire && p.hunger > 50) p.hp = Math.min(100, p.hp + 1.4 * dt);
  if (shelter && ph.name === 'night') p.hp = Math.min(100, p.hp + 1.0 * dt);
  if (p.hp <= 0) { p.hp = 0; world.over = true; world.overReason = 'You did not survive the vale.'; return; }

  // --- buildings ---
  for (const b of world.buildings) {
    if (b.kind === 'campfire' && b.lit) {
      const burn = world.weather === 'storm' ? 2.5 : world.weather === 'rain' ? 2 : 1;
      b.fuel -= burn * dt;
      if (b.fuel <= 0) { b.lit = false; b.fuel = 0; addLog(world, 'The campfire burned out!'); }
    }
    if (b.kind === 'trap' && !b.caught) {
      b.t += dt;
      if (b.t >= 60) { b.caught = true; addLog(world, 'Something is in the trap!'); }
    }
    if (b.kind === 'plot' && b.planted && b.growth < 100) {
      b.growth += (world.weather === 'rain' ? 1.5 : 1) * dt;
      if (b.growth >= 100) { b.growth = 100; addLog(world, 'Crops are ready to harvest.'); }
    }
  }
  // --- regrow ---
  for (const r of world.resources) {
    if (r.depleted && r.regrowT > 0) {
      r.regrowT -= dt;
      if (r.regrowT <= 0) { r.depleted = false; r.hp = r.maxHp; }
    }
    if (r.hitT > 0) r.hitT -= dt;
  }

  // --- enemies ---
  for (const e of [...world.enemies]) {
    const def = ENEMY_DEFS[e.kind];
    if (e.hitT > 0) e.hitT -= dt;
    if (e.cd > 0) e.cd -= dt;
    const d = dist(e.x, e.y, p.x, p.y);
    const f = nearestFire(world, e.x, e.y, def.fireAvoid + 40);
    let tx = p.x, ty = p.y;
    if (f && dist(e.x, e.y, f.x, f.y) < def.fireAvoid) {
      // Circle the firelight at its edge.
      const a = Math.atan2(e.y - f.y, e.x - f.x) + e.strafe * 0.55 * dt;
      tx = f.x + Math.cos(a) * (def.fireAvoid + 12);
      ty = f.y + Math.sin(a) * (def.fireAvoid + 12);
    }
    const dd = dist(e.x, e.y, tx, ty);
    if (dd > 4) {
      const sp = def.speed * (e.hitT > 0 ? 0.4 : 1);
      moveEntity(world, e, (tx - e.x) / dd * sp * dt, (ty - e.y) / dd * sp * dt);
    }
    // Separation.
    for (const o of world.enemies) {
      if (o === e) continue;
      const od = dist(e.x, e.y, o.x, o.y);
      if (od > 0.01 && od < 26) {
        e.x += (e.x - o.x) / od * 14 * dt;
        e.y += (e.y - o.y) / od * 14 * dt;
      }
    }
    // Attack.
    if (d < 30 && e.cd <= 0) {
      e.cd = 0.9;
      let dmg = def.dmg;
      if (p.armor) dmg = Math.round(dmg * 0.7);
      p.hp -= dmg; p.hurtT = 0.4;
      addLog(world, 'A ' + e.kind + ' hits you (-' + dmg + ' health).');
      if (p.hp <= 0) { p.hp = 0; world.over = true; world.overReason = 'Slain by a ' + e.kind + '.'; return; }
    }
  }
}
