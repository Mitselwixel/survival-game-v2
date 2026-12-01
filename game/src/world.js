// Cinderwild — the game's rules and state, with no drawing and no browser in
// it: the lantern-keeper, the valley's resources, needs, crafting, building,
// farming, fishing, cooking, weather, foes, the wandering trader, quests and
// the five-night win condition. step() advances one fixed 1/60 s step and
// returns what happened as bit flags, so the caller can react (sounds, HUD)
// without the world knowing about screens or sound. Nothing here allocates
// after createWorld returns, and the only randomness is the seeded RNG:
// no Math.random, no Date in the simulation.
import { BUILD, BUILD_ORDER, CRAFT, DAY_LENGTH, DAYS_TO_WIN, ENEMY, FIELD, NEEDS, NODE, PLAYER, RECIPES, SCORE, WORLD } from './config.js';

export const EVENT_SWING = 1;
export const EVENT_PICKUP = 2;
export const EVENT_EAT = 4;
export const EVENT_COOK = 8;
export const EVENT_CRAFT = 16;
export const EVENT_BUILD = 32;
export const EVENT_KILL = 64;
export const EVENT_HIT = 128;
export const EVENT_QUEST = 256;
export const EVENT_OVER = 512;
export const EVENT_WIN = 1024;
export const EVENT_BITE = 2048;
export const EVENT_CATCH = 4096;
export const EVENT_TRADE = 8192;
export const EVENT_SPLASH = 16384;
export const EVENT_HOWl = 32768;

export const PHASE_DAWN = 'dawn';
export const PHASE_DAY = 'day';
export const PHASE_DUSK = 'dusk';
export const PHASE_NIGHT = 'night';

const TAU = Math.PI * 2;

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function dist(ax, ay, bx, by) { const dx = bx - ax; const dy = by - ay; return Math.sqrt(dx * dx + dy * dy); }
function len(x, y) { return Math.sqrt(x * x + y * y); }

// The lake and the winding stream, as circles the renderer draws and the
// simulation tests for "in water" and fishing.
export const LAKE = { x: 560, y: 1180, rx: 330, ry: 205 };
export const STREAM = [
  { x: 820, y: 1000, r: 52 }, { x: 1010, y: 880, r: 48 }, { x: 1180, y: 760, r: 46 },
  { x: 1360, y: 640, r: 48 }, { x: 1560, y: 560, r: 50 }, { x: 1780, y: 500, r: 48 },
  { x: 1990, y: 430, r: 50 }, { x: 2180, y: 340, r: 52 }, { x: 2330, y: 230, r: 55 },
];
export function inWater(x, y) {
  const dx = (x - LAKE.x) / LAKE.rx;
  const dy = (y - LAKE.y) / LAKE.ry;
  if (dx * dx + dy * dy <= 1) return true;
  for (const c of STREAM) { if (dist(x, y, c.x, c.y) < c.r) return true; }
  return false;
}
function inDeepWater(x, y) {
  const dx = (x - LAKE.x) / (LAKE.rx * 0.7);
  const dy = (y - LAKE.y) / (LAKE.ry * 0.7);
  return dx * dx + dy * dy <= 1;
}

const QUESTS = [
  { type: 'gather', item: 'wood', n: 8, text: 'Gather 8 wood' },
  { type: 'build', n: 2, text: 'Raise 2 buildings' },
  { type: 'trade', n: 1, text: 'Trade with the wanderer' },
  { type: 'cook', n: 3, text: 'Cook 3 meals at the fire' },
  { type: 'bloodmoon', n: 5, text: 'Drive off 5 foes on the blood moon' },
];

const ITEM_NAMES = {
  wood: 'wood', stone: 'stone', iron: 'iron', berry: 'berries', herb: 'herbs',
  mushroom: 'mushrooms', seed: 'seeds', meat: 'meat', fish: 'fish', honey: 'honey',
  pelt: 'pelts', arrow: 'arrows', veg: 'vegetables', meal: 'meals', bandage: 'bandages', ember: 'embers',
};

export function createWorld(random) {
  const state = {
    time: 0, day: 1, phase: PHASE_DAWN, light: 0.7, weather: 'clear', fog: false,
    bloodMoon: false, won: false, over: false, score: 0,
    player: null, inv: null, crafted: null,
    nodes: [], buildings: [], enemies: [], arrows: [], floats: [], bursts: [],
    fishing: null, trader: { x: 2050, y: 1250, active: false, tradeCool: 0 },
    quest: null, stats: null, spawnQueue: [],
  };

  function newInventory() {
    return { wood: 2, stone: 0, iron: 0, berry: 3, herb: 0, mushroom: 0, seed: 1, meat: 0, fish: 0, honey: 0, pelt: 0, arrow: 0, veg: 0, meal: 0, bandage: 0, ember: 0 };
  }

  function scatter(kind, count, opts) {
    const def = NODE[kind];
    let placed = 0;
    let guard = 0;
    while (placed < count && guard < count * 40) {
      guard += 1;
      const x = 70 + random() * (WORLD.width - 140);
      const y = 70 + random() * (WORLD.height - 140);
      if (opts && opts.avoid && dist(x, y, opts.avoid.x, opts.avoid.y) < opts.avoid.r) continue;
      if (inWater(x, y)) continue;
      if (opts && opts.region && !opts.region(x, y)) continue;
      let ok = true;
      for (const n of state.nodes) { if (dist(x, y, n.x, n.y) < 52) { ok = false; break; } }
      if (!ok) continue;
      state.nodes.push({ kind, x, y, hits: def.hits, maxHits: def.hits, regrow: 0, r: def.radius });
      placed += 1;
    }
  }

  function placeNode(kind, x, y) {
    const def = NODE[kind];
    state.nodes.push({ kind, x, y, hits: def.hits, maxHits: def.hits, regrow: 0, r: def.radius });
  }

  function generate() {
    state.nodes = [];
    state.buildings = [];
    state.enemies = [];
    state.arrows = [];
    const spawn = { x: 1280, y: 800, r: 300 };
    // The home clearing: a lit campfire, and the first resources a few steps away.
    state.buildings.push({ kind: 'fire', x: 1372, y: 756, fuel: BUILD.fire.fuelMax, lit: true, t: 0, growth: 0, planted: false, seed: 0 });
    placeNode('pine', 1180, 690); placeNode('pine', 1150, 880); placeNode('oak', 1420, 900);
    placeNode('bush', 1240, 700); placeNode('bush', 1440, 830); placeNode('rock', 1300, 920);
    placeNode('herb', 1210, 840);
    scatter('pine', 88, { avoid: spawn });
    scatter('oak', 38, { avoid: spawn });
    scatter('rock', 52, { avoid: spawn });
    scatter('iron', 24, { avoid: spawn, region: (x, y) => x > 1850 || y < 320 });
    scatter('bush', 52, { avoid: spawn });
    scatter('herb', 38, { avoid: spawn });
    scatter('shroom', 30, { avoid: spawn, region: (x, y) => y > 900 || x < 900 });
    scatter('pumpkin', 16, { avoid: spawn, region: (x, y) => x > 1400 && y > 1000 });
    scatter('hive', 6, { avoid: spawn });
    // Three ruined shrines, each with a chest of salvaged iron and arrows.
    placeNode('chest', 2050, 1180); placeNode('chest', 420, 420); placeNode('chest', 2190, 1330);
  }

  function reset() {
    state.time = 0; state.day = 1; state.phase = PHASE_DAWN; state.light = 0.7;
    state.weather = 'clear'; state.fog = false; state.bloodMoon = false;
    state.won = false; state.over = false; state.score = 0;
    state.player = {
      x: 1280, y: 800, face: 1, hp: 100, hunger: 100, stamina: 100, warmth: 100,
      swingT: 0, cookT: 0, invuln: 0, sprinting: false, moving: false, inWater: false,
      swingAnim: 0, hurtT: 0, walkPhase: 0,
    };
    state.inv = newInventory();
    state.crafted = { axe: false, rod: false, armor: false, pot: false, bow: false, lantern: false };
    state.floats = []; state.bursts = []; state.fishing = null;
    state.trader = { x: 2050, y: 1250, active: false, tradeCool: 0 };
    state.quest = { ...QUESTS[0], have: 0, done: false };
    state.buildFailT = -10;
    state.stats = { gathered: 0, kills: 0, wispKills: 0, built: 0, cooked: 0, fished: 0, quests: 0, chests: 0, trades: 0, daysSurvived: 0 };
    state.spawnQueue = [];
    generate();
  }

  function addFloat(x, y, text, color) {
    if (state.floats.length > 24) state.floats.shift();
    state.floats.push({ x, y, text, color: color || '#f5ead2', t: 0, life: 1.6 });
  }
  function addBurst(x, y, kind) {
    if (state.bursts.length > 40) state.bursts.shift();
    state.bursts.push({ x, y, kind, t: 0 });
  }
  function addScore(n) { state.score += n; }
  function give(item, n) {
    state.inv[item] = (state.inv[item] || 0) + n;
    state.stats.gathered += n;
    addScore(n * SCORE.perGather);
    questProgress('gather', item, n);
  }
  function canAfford(cost) {
    for (const k in cost) { if ((state.inv[k] || 0) < cost[k]) return false; }
    return true;
  }
  function pay(cost) {
    for (const k in cost) state.inv[k] -= cost[k];
  }
  function costText(cost) {
    return Object.keys(cost).map((k) => `${cost[k]} ${ITEM_NAMES[k] || k}`).join(' + ');
  }

  function phaseOf(t) {
    const tod = t % DAY_LENGTH;
    if (tod < 15) return PHASE_DAWN;
    if (tod < 75) return PHASE_DAY;
    if (tod < 90) return PHASE_DUSK;
    return PHASE_NIGHT;
  }
  function lightOf(t) {
    const tod = t % DAY_LENGTH;
    if (tod < 15) return 0.55 + (tod / 15) * 0.4;
    if (tod < 75) return 1;
    if (tod < 90) return 1 - ((tod - 75) / 15) * 0.62;
    return state.bloodMoon ? 0.32 : 0.22;
  }

  function nearestFire(x, y) {
    // The nearest campfire, lit or out (a dead fire can be relit with wood).
    let best = null; let bd = 1e9;
    for (const b of state.buildings) {
      if (b.kind !== 'fire') continue;
      const d = dist(x, y, b.x, b.y);
      if (d < bd) { bd = d; best = b; }
    }
    return best ? { b: best, d: bd } : null;
  }
  function nearShelter(x, y) {
    for (const b of state.buildings) {
      if (b.kind === 'shelter' && dist(x, y, b.x, b.y) < 120) return true;
    }
    return false;
  }
  function wellBuilt() { return state.buildings.some((b) => b.kind === 'well'); }
  function questProgress(type, item, n) {
    const q = state.quest;
    if (q.done || q.type !== type) return;
    if (item && q.item && q.item !== item) return;
    q.have += n;
    if (q.have >= q.n) {
      q.done = true; q.have = q.n;
      state.stats.quests += 1;
      addScore(SCORE.perQuest);
      state.player.hp = Math.min(100, state.player.hp + 10);
      addFloat(state.player.x, state.player.y - 30, `Quest done! +${SCORE.perQuest}`, '#f2c94c');
    }
  }

  function spawnEnemy(kind, x, y) {
    const e = ENEMY[kind];
    state.enemies.push({
      kind, x, y, hp: e.hp, maxHp: e.hp, dmg: e.dmg, speed: e.speed,
      cool: 0, spikeCool: 0, restT: 0, state: 'hunt', tx: x, ty: y, wanderT: 0, chargeT: 0, wob: random() * TAU,
    });
  }
  function spawnPointNearPlayer(minD, maxD) {
    for (let tries = 0; tries < 12; tries += 1) {
      const a = random() * TAU;
      const d = minD + random() * (maxD - minD);
      const x = clamp(state.player.x + Math.cos(a) * d, 60, WORLD.width - 60);
      const y = clamp(state.player.y + Math.sin(a) * d, 60, WORLD.height - 60);
      if (!inWater(x, y)) return { x, y };
    }
    return { x: clamp(state.player.x + 500, 60, WORLD.width - 60), y: state.player.y };
  }
  function nightfallSpawns(night) {
    // Night N: wolves 2+N, bears from night 3, bandits from night 4, wisps on the blood moon.
    // They den close enough to reach the firelight while the night is young.
    const wolves = 2 + night;
    for (let i = 0; i < wolves; i += 1) { const p = spawnPointNearPlayer(380, 620); spawnEnemy('wolf', p.x, p.y); }
    if (night >= 3) { const p = spawnPointNearPlayer(420, 640); spawnEnemy('bear', p.x, p.y); }
    if (night >= 4) { for (let i = 0; i < 2; i += 1) { const p = spawnPointNearPlayer(400, 620); spawnEnemy('bandit', p.x, p.y); } }
    if (night >= 5) { for (let i = 0; i < 4; i += 1) { const p = spawnPointNearPlayer(380, 620); spawnEnemy('wisp', p.x, p.y); } }
  }

  function rollDawn(day) {
    // Weather for the new day, and the day's quest.
    if (day === 1) { state.weather = 'clear'; }
    else {
      const r = random();
      if (day >= 3 && r < 0.14) state.weather = 'storm';
      else if (r < 0.45) state.weather = 'rain';
      else state.weather = 'clear';
    }
    state.fog = day >= 2 && random() < 0.25;
    state.bloodMoon = day === DAYS_TO_WIN;
    state.quest = { ...QUESTS[Math.min(day - 1, QUESTS.length - 1)], have: 0, done: false };
    // Dawn breaks the hunt: wolves, bears, bandits and wisps melt back into
    // the dark. Boars are daytime animals and stay.
    let fled = 0;
    for (let i = state.enemies.length - 1; i >= 0; i -= 1) {
      const e = state.enemies[i];
      if (e.kind === 'wolf' || e.kind === 'bear' || e.kind === 'bandit' || e.kind === 'wisp') {
        state.enemies.splice(i, 1);
        fled += 1;
      }
    }
    if (fled > 0) addFloat(state.player.x, state.player.y - 52, `Dawn breaks — ${fled} ${fled === 1 ? 'foe flees' : 'foes flee'}!`, '#f2c94c');
    // Boars wander in by day from day 2.
    if (day >= 2 && day <= 4) {
      const n = 1 + Math.floor(random() * 2);
      for (let i = 0; i < n; i += 1) { const p = spawnPointNearPlayer(420, 700); spawnEnemy('boar', p.x, p.y); }
    }
    // The wanderer sets up by the ruins from day 3.
    state.trader.active = day >= 3;
  }

  // ---- player actions ----

  function nearestTarget(x, y, aimX, aimY, maxD) {
    // Nearest node or enemy to the aim point, within reach of the player.
    let best = null; let bd = 1e9; let bestKind = '';
    for (const n of state.nodes) {
      if (n.hits <= 0) continue;
      const d = dist(x, y, n.x, n.y);
      if (d > maxD) continue;
      const aim = dist(aimX, aimY, n.x, n.y);
      const score = aim + d * 0.2;
      if (score < bd) { bd = score; best = n; bestKind = 'node'; }
    }
    for (const e of state.enemies) {
      const d = dist(x, y, e.x, e.y);
      if (d > maxD) continue;
      const aim = dist(aimX, aimY, e.x, e.y);
      const score = aim + d * 0.2 - 40; // foes are preferred: defence first
      if (score < bd) { bd = score; best = e; bestKind = 'enemy'; }
    }
    return best ? { target: best, kind: bestKind } : null;
  }

  function harvestNode(n) {
    const def = NODE[n.kind];
    n.hits -= 1;
    // A node pays its yield when the last hit lands, not on every swing.
    if (n.hits <= 0) {
      const yields = def.yield;
      for (const k in yields) {
        let amount = yields[k];
        if (n.kind === 'bush' && k === 'seed' && random() < 0.5) amount = 0; // seeds are a sometimes-bonus
        if (amount > 0) { give(k, amount); addFloat(n.x, n.y - 18, `+${amount} ${ITEM_NAMES[k]}`, '#f2c94c'); }
      }
      if (n.kind === 'hive' && random() < def.stingChance) {
        state.player.hp = Math.max(1, state.player.hp - def.stingDamage);
        addFloat(state.player.x, state.player.y - 30, `Bees sting! -${def.stingDamage}`, '#ff5a6e');
      }
      if (n.kind === 'chest') {
        state.stats.chests += 1;
        addScore(SCORE.perChest);
        addFloat(n.x, n.y - 30, 'Salvaged supplies!', '#f2c94c');
      }
      addBurst(n.x, n.y, n.kind === 'iron' || n.kind === 'rock' ? 'chip' : 'leaf');
      if (n.kind === 'bush') { n.hits = 0; n.regrow = def.regrow; }
      else state.nodes.splice(state.nodes.indexOf(n), 1);
    } else {
      addBurst(n.x, n.y, n.kind === 'iron' || n.kind === 'rock' ? 'chip' : 'leaf');
    }
  }

  function damageEnemy(e, dmg, kx, ky) {
    e.hp -= dmg;
    addBurst(e.x, e.y, 'hit');
    addFloat(e.x, e.y - 22, `-${dmg}`, '#ff8a7a');
    const d = len(kx, ky) || 1;
    e.x += (kx / d) * 10; e.y += (ky / d) * 10;
    if (e.hp <= 0) {
      state.enemies.splice(state.enemies.indexOf(e), 1);
      state.stats.kills += 1;
      const base = ENEMY[e.kind].score;
      const bonus = e.kind === 'wisp' ? base : 0; // wisps pay double on the blood moon
      addScore(base + bonus);
      if (e.kind === 'wisp') state.stats.wispKills += 1;
      const drop = ENEMY[e.kind].drop;
      for (const k in drop) { give(k, drop[k]); addFloat(e.x, e.y - 18, `+${drop[k]} ${ITEM_NAMES[k]}`, '#7dc96e'); }
      addFloat(e.x, e.y - 34, `${e.kind} driven off! +${base + bonus}`, '#f2c94c');
      questProgress('bloodmoon', null, 1);
      return EVENT_KILL;
    }
    return 0;
  }

  function doSwing(input) {
    const p = state.player;
    if (p.swingT > 0) return 0;
    const cool = state.crafted.axe ? PLAYER.axeCooldown : PLAYER.swingCooldown;
    p.swingT = cool;
    p.swingAnim = 0.22;
    if (p.stamina > 0) p.stamina = Math.max(0, p.stamina - NEEDS.staminaChopCost * 0.5);
    // A build is armed: the click places it instead of swinging.
    if (input.build) {
      return tryBuild(input.build, input.aimX, input.aimY);
    }
    // Fishing: a click on water casts; a click while a bite waits reels in.
    if (state.fishing && state.fishing.bite) return reelFish();
    const aimInWater = inWater(input.aimX, input.aimY);
    if (aimInWater && state.crafted.rod && !state.fishing) return castLine(input.aimX, input.aimY);
    // A click far away is a shot, not a chop: with a bow, loose an arrow
    // toward it instead of harvesting whatever happens to be in reach.
    const aimD = dist(p.x, p.y, input.aimX, input.aimY);
    if (aimD > 130 && state.crafted.bow && state.inv.arrow > 0) {
      const dx = input.aimX - p.x; const dy = input.aimY - p.y;
      const d = len(dx, dy) || 1;
      state.inv.arrow -= 1;
      state.arrows.push({ x: p.x, y: p.y - 6, vx: (dx / d) * PLAYER.arrowSpeed, vy: (dy / d) * PLAYER.arrowSpeed, life: 1.1 });
      addBurst(p.x + (dx / d) * 24, p.y - 6 + (dy / d) * 24, 'shoot');
      return EVENT_SWING;
    }
    // Harvesting a farm plot or collecting from a trap is a click, not a swing.
    const farm = state.buildings.find((b) => b.kind === 'farm' && dist(p.x, p.y, b.x, b.y) < 120 && dist(input.aimX, input.aimY, b.x, b.y) < 40);
    if (farm) {
      if (farm.planted && farm.growth >= 100) return harvestFarm(farm);
      if (!farm.planted) return plantFarm(farm);
      addFloat(farm.x, farm.y - 24, 'Still growing…', '#f5ead2');
      return EVENT_SWING;
    }
    const hit = nearestTarget(p.x, p.y, input.aimX, input.aimY, PLAYER.swingRange);
    if (hit) {
      p.face = hit.target.x >= p.x ? 1 : -1;
      if (hit.kind === 'node') { harvestNode(hit.target); return EVENT_SWING | EVENT_PICKUP; }
      const dmg = state.crafted.axe ? PLAYER.axeDamage : PLAYER.baseDamage;
      return EVENT_SWING | damageEnemy(hit.target, dmg, hit.target.x - p.x, hit.target.y - p.y);
    }
    // Nothing in reach: with a bow and arrows, shoot toward the click.
    if (state.crafted.bow && state.inv.arrow > 0) {
      const dx = input.aimX - p.x; const dy = input.aimY - p.y;
      const d = len(dx, dy) || 1;
      if (d > 60) {
        state.inv.arrow -= 1;
        state.arrows.push({ x: p.x, y: p.y - 6, vx: (dx / d) * PLAYER.arrowSpeed, vy: (dy / d) * PLAYER.arrowSpeed, life: 1.1 });
        addBurst(p.x + (dx / d) * 24, p.y - 6 + (dy / d) * 24, 'shoot');
        return EVENT_SWING;
      }
    }
    return EVENT_SWING;
  }

  function tryBuild(kind, ax, ay) {
    const p = state.player;
    const def = BUILD[kind];
    if (!def) return 0;
    // A failed placement says so once, then stays quiet for a while, so a
    // stuck builder does not spam the screen with the same complaint.
    const failFloat = (x, y, text) => {
      if (state.time - state.buildFailT < 2.5) return;
      state.buildFailT = state.time;
      addFloat(x, y, text, '#ff8a7a');
    };
    if (!canAfford(def.cost)) {
      failFloat(p.x, p.y - 30, `Need ${costText(def.cost)}`);
      return 0;
    }
    const d = dist(p.x, p.y, ax, ay);
    const bx = d > 170 ? p.x + ((ax - p.x) / d) * 170 : ax;
    const by = d > 170 ? p.y + ((ay - p.y) / d) * 170 : ay;
    const cx = clamp(bx, 50, WORLD.width - 50);
    const cy = clamp(by, 50, WORLD.height - 50);
    if (inWater(cx, cy)) { failFloat(cx, cy - 20, 'Too wet to build'); return 0; }
    for (const b of state.buildings) { if (dist(cx, cy, b.x, b.y) < 48) { failFloat(cx, cy - 20, 'Too close to another build'); return 0; } }
    for (const n of state.nodes) { if (dist(cx, cy, n.x, n.y) < 34) { failFloat(cx, cy - 20, 'Something is in the way'); return 0; } }
    if (dist(cx, cy, p.x, p.y) < 30) { failFloat(cx, cy - 20, 'Too close to you'); return 0; }
    pay(def.cost);
    const b = { kind, x: cx, y: cy, fuel: kind === 'fire' ? BUILD.fire.fuelMax : 0, lit: kind === 'fire', t: 0, growth: 0, planted: false, seed: Math.floor(random() * 1000) };
    state.buildings.push(b);
    state.stats.built += 1;
    addScore(SCORE.perBuild);
    addFloat(cx, cy - 24, `${def.name} built!`, '#7dc96e');
    addBurst(cx, cy, 'build');
    questProgress('build', null, 1);
    return EVENT_BUILD;
  }

  function tryCraft(kind) {
    const def = CRAFT[kind];
    if (!def || (kind === 'bandage' ? false : state.crafted[kind])) return 0;
    if (!canAfford(def.cost)) {
      addFloat(state.player.x, state.player.y - 30, `Need ${costText(def.cost)}`, '#ff8a7a');
      return 0;
    }
    pay(def.cost);
    if (kind === 'bandage') { state.inv.bandage += 1; }
    else state.crafted[kind] = true;
    addFloat(state.player.x, state.player.y - 30, `Crafted ${def.name}!`, '#7dc96e');
    addBurst(state.player.x, state.player.y - 10, 'craft');
    return EVENT_CRAFT;
  }

  function eatPriority() {
    const p = state.player;
    const inv = state.inv;
    if (inv.bandage > 0 && p.hp < 75) { inv.bandage -= 1; p.hp = Math.min(100, p.hp + 30); addFloat(p.x, p.y - 30, '+30 health', '#7dc96e'); return EVENT_EAT; }
    if (inv.herb > 0 && p.hp < 75) { inv.herb -= 1; p.hp = Math.min(100, p.hp + 22); addFloat(p.x, p.y - 30, '+22 health', '#7dc96e'); return EVENT_EAT; }
    if (inv.meal > 0) { inv.meal -= 1; p.hunger = Math.min(100, p.hunger + 42); p.hp = Math.min(100, p.hp + 12); addFloat(p.x, p.y - 30, 'Ate a cooked meal', '#f2c94c'); return EVENT_EAT; }
    if (inv.honey > 0) { inv.honey -= 1; p.hunger = Math.min(100, p.hunger + 16); p.hp = Math.min(100, p.hp + 10); addFloat(p.x, p.y - 30, 'Ate honey', '#f2c94c'); return EVENT_EAT; }
    if (inv.berry > 0) { inv.berry -= 1; p.hunger = Math.min(100, p.hunger + 12); addFloat(p.x, p.y - 30, 'Ate berries', '#f2c94c'); return EVENT_EAT; }
    if (inv.veg > 0) { inv.veg -= 1; p.hunger = Math.min(100, p.hunger + 10); addFloat(p.x, p.y - 30, 'Ate a vegetable', '#f2c94c'); return EVENT_EAT; }
    if (inv.mushroom > 0) {
      inv.mushroom -= 1; p.hunger = Math.min(100, p.hunger + 8);
      if (random() < 0.3) { p.hp = Math.max(1, p.hp - 4); addFloat(p.x, p.y - 30, 'Raw mushroom… -4', '#ff8a7a'); }
      else addFloat(p.x, p.y - 30, 'Ate a mushroom', '#f2c94c');
      return EVENT_EAT;
    }
    addFloat(p.x, p.y - 30, 'Nothing to eat', '#ff8a7a');
    return 0;
  }

  function tryCook() {
    const p = state.player;
    if (p.cookT > 0) return 0;
    const near = nearestFire(p.x, p.y);
    if (!near || near.d > 120) { addFloat(p.x, p.y - 30, 'Cook at a lit campfire', '#ff8a7a'); return 0; }
    if (!near.b.lit) { addFloat(p.x, p.y - 30, 'The fire is out — feed it with wood (G)', '#ff8a7a'); return 0; }
    for (const r of RECIPES) {
      if (r.pot && !state.crafted.pot) continue;
      if (r.well && !wellBuilt()) continue;
      if (!canAfford(r.needs)) continue;
      pay(r.needs);
      state.inv.meal += 1;
      state.stats.cooked += 1;
      addScore(SCORE.perCook);
      p.hunger = Math.min(100, p.hunger + 4);
      p.cookT = 1.0;
      addFloat(near.b.x, near.b.y - 30, `Cooked ${r.name}!`, '#f2c94c');
      addBurst(near.b.x, near.b.y - 10, 'cook');
      questProgress('cook', null, 1);
      return EVENT_COOK;
    }
    addFloat(p.x, p.y - 30, 'Nothing to cook (gather food first)', '#ff8a7a');
    return 0;
  }

  function tryFeed() {
    const p = state.player;
    const near = nearestFire(p.x, p.y);
    if (!near || near.d > 120) { addFloat(p.x, p.y - 30, 'Stand by the campfire', '#ff8a7a'); return 0; }
    if (state.inv.wood <= 0) { addFloat(p.x, p.y - 30, 'No wood to feed the fire', '#ff8a7a'); return 0; }
    if (!near.b.lit) {
      // Relight a dead fire with a single log.
      state.inv.wood -= 1;
      near.b.lit = true;
      near.b.fuel = 40;
      addFloat(near.b.x, near.b.y - 30, 'Relit the fire!', '#ff9a3c');
      addBurst(near.b.x, near.b.y - 10, 'cook');
      return EVENT_PICKUP;
    }
    if (near.b.fuel >= BUILD.fire.fuelMax) { addFloat(p.x, p.y - 30, 'The fire is full', '#f2c94c'); return 0; }
    state.inv.wood -= 1;
    near.b.fuel = Math.min(BUILD.fire.fuelMax, near.b.fuel + 35);
    addFloat(near.b.x, near.b.y - 30, 'Fed the fire +35', '#ff9a3c');
    return EVENT_PICKUP;
  }

  function tryTrade() {
    const p = state.player;
    const t = state.trader;
    if (!t.active || dist(p.x, p.y, t.x, t.y) > 100 || t.tradeCool > 0) return 0;
    const inv = state.inv;
    let done = '';
    if (inv.pelt >= 3) { inv.pelt -= 3; inv.iron += 2; done = 'Traded 3 pelts for 2 iron'; }
    else if (inv.pelt >= 1) { inv.pelt -= 1; inv.arrow += 5; done = 'Traded 1 pelt for 5 arrows'; }
    else if (inv.meat >= 2) { inv.meat -= 2; inv.bandage += 1; done = 'Traded 2 meat for 1 bandage'; }
    else if (inv.fish >= 2) { inv.fish -= 2; inv.iron += 1; done = 'Traded 2 fish for 1 iron'; }
    if (!done) { addFloat(t.x, t.y - 30, 'Bring pelts, meat or fish to trade', '#f5ead2'); return 0; }
    t.tradeCool = 1;
    state.stats.trades += 1;
    addScore(SCORE.perTrade);
    addFloat(t.x, t.y - 30, done, '#f2c94c');
    questProgress('trade', null, 1);
    return EVENT_TRADE;
  }

  function castLine(ax, ay) {
    const p = state.player;
    if (dist(p.x, p.y, ax, ay) > 150) { addFloat(p.x, p.y - 30, 'Too far to cast there', '#ff8a7a'); return 0; }
    state.fishing = { x: ax, y: ay, biteAt: state.time + 3 + random() * 3, bite: false, biteEnd: 0, deep: inDeepWater(ax, ay) };
    addFloat(ax, ay - 14, 'Cast!', '#4fc3f7');
    return EVENT_SPLASH;
  }
  function reelFish() {
    const f = state.fishing;
    state.fishing = null;
    const kind = f.deep ? (random() < 0.35 ? 'catfish' : 'trout') : 'perch';
    const amount = kind === 'catfish' ? 2 : 1;
    state.inv.fish += amount;
    state.stats.fished += 1;
    addScore(SCORE.perFish);
    addFloat(f.x, f.y - 18, `Caught ${amount} ${kind}! +${SCORE.perFish}`, '#4fc3f7');
    addBurst(f.x, f.y, 'splash');
    return EVENT_CATCH;
  }
  function harvestFarm(farm) {
    if (!farm.planted || farm.growth < 100) { addFloat(farm.x, farm.y - 24, farm.planted ? 'Still growing…' : 'Plant seeds here (click with seeds)', '#f5ead2'); return 0; }
    farm.planted = false; farm.growth = 0;
    state.inv.veg += 3;
    state.stats.gathered += 3;
    addScore(3 * SCORE.perGather);
    addFloat(farm.x, farm.y - 24, '+3 vegetables', '#7dc96e');
    return EVENT_PICKUP;
  }
  function plantFarm(farm) {
    if (farm.planted) return 0;
    if (state.inv.seed <= 0) { addFloat(farm.x, farm.y - 24, 'No seeds — berry bushes sometimes give them', '#ff8a7a'); return 0; }
    state.inv.seed -= 1;
    farm.planted = true; farm.growth = 0;
    addFloat(farm.x, farm.y - 24, 'Seeds planted', '#7dc96e');
    return EVENT_PICKUP;
  }

  // ---- movement and collision ----
  // Walls and shelters keep beasts out — but the keeper who raised them can
  // always step through their own camp. Only foes are blocked by buildings,
  // so no one can ever be locked out of their own fire.
  function blockedAt(x, y, radius, forEnemy) {
    if (x < 24 + radius || x > WORLD.width - 24 - radius || y < 24 + radius || y > WORLD.height - 24 - radius) return true;
    if (forEnemy) {
      for (const b of state.buildings) {
        if (!BUILD[b.kind].blocks) continue;
        const r = b.kind === 'shelter' ? 34 : 24;
        if (dist(x, y, b.x, b.y) < r + radius) return true;
      }
    }
    for (const n of state.nodes) {
      if (n.kind === 'bush' || n.kind === 'herb' || n.kind === 'shroom' || n.kind === 'pumpkin') continue;
      if (dist(x, y, n.x, n.y) < n.r + radius - 4) return true;
    }
    return false;
  }
  function moveCircle(e, dx, dy, radius, forEnemy) {
    const nx = e.x + dx;
    if (!blockedAt(nx, e.y, radius, forEnemy)) e.x = nx;
    const ny = e.y + dy;
    if (!blockedAt(e.x, ny, radius, forEnemy)) e.y = ny;
  }

  // ---- enemies ----

  function updateEnemy(e, dt) {
    const p = state.player;
    if (e.cool > 0) e.cool -= dt;
    if (e.spikeCool > 0) e.spikeCool -= dt;
    const dPlayer = dist(e.x, e.y, p.x, p.y);
    let speed = e.speed;
    let tx = p.x; let ty = p.y;

    if (e.kind === 'boar') {
      if (e.restT > 0) e.restT -= dt;
      if (e.state === 'charge') {
        e.chargeT -= dt;
        if (e.chargeT <= 0) { e.state = 'hunt'; e.restT = 2.5; }
        speed = ENEMY.boar.chargeSpeed;
      } else if (dPlayer < 70 && e.restT <= 0) {
        e.state = 'charge'; e.chargeT = 1.4;
        speed = ENEMY.boar.chargeSpeed;
      } else {
        // Graze: wander slowly, and only charge when the keeper gets close.
        e.wanderT -= dt;
        if (e.wanderT <= 0) { e.wanderT = 2 + random() * 2; const a = random() * TAU; e.tx = e.x + Math.cos(a) * 90; e.ty = e.y + Math.sin(a) * 90; }
        tx = e.tx; ty = e.ty; speed = 42;
      }
    } else if (e.kind === 'wolf') {
      // Wolves will not enter firelight: they circle it, waiting for a mistake.
      const fire = nearestFire(e.x, e.y);
      const inLight = fire && fire.b.lit && fire.d < BUILD.fire.light;
      if (e.hp < 15) { tx = e.x + (e.x - p.x); ty = e.y + (e.y - p.y); speed = e.speed * 1.2; }
      else if (inLight) {
        const a = Math.atan2(e.y - fire.b.y, e.x - fire.b.x) + dt * 0.9;
        tx = fire.b.x + Math.cos(a) * (BUILD.fire.light + 26);
        ty = fire.b.y + Math.sin(a) * (BUILD.fire.light + 26);
      } else if (dPlayer > 300) {
        e.wanderT -= dt;
        if (e.wanderT <= 0) { e.wanderT = 2 + random() * 3; const a = random() * TAU; e.tx = p.x + Math.cos(a) * 150; e.ty = p.y + Math.sin(a) * 150; }
        tx = e.tx; ty = e.ty; speed = 85;
      }
    } else if (e.kind === 'bear') {
      if (dPlayer > 340) {
        e.wanderT -= dt;
        if (e.wanderT <= 0) { e.wanderT = 3 + random() * 2; const a = random() * TAU; e.tx = p.x + Math.cos(a) * 260; e.ty = p.y + Math.sin(a) * 260; }
        tx = e.tx; ty = e.ty; speed = 70;
      }
    } else if (e.kind === 'bandit') {
      // Bandits ignore firelight and come straight for the keeper.
      if (dPlayer > 420) { tx = e.tx; ty = e.ty; speed = 90; }
    } else if (e.kind === 'wisp') {
      const wob = Math.sin(state.time * 3 + e.wob) * 60;
      tx = p.x + wob; ty = p.y + Math.cos(state.time * 2.4 + e.wob) * 40;
    }

    const dx = tx - e.x; const dy = ty - e.y;
    const d = len(dx, dy);
    if (d > 4) moveCircle(e, (dx / d) * speed * dt, (dy / d) * speed * dt, 13, true);

    // Spike barricades hurt anything that touches them.
    for (const b of state.buildings) {
      if (b.kind !== 'spike' || e.spikeCool > 0) continue;
      if (dist(e.x, e.y, b.x, b.y) < 34) {
        e.spikeCool = 0.6;
        e.hp -= BUILD.spike.damage;
        addBurst(e.x, e.y, 'hit');
        addFloat(e.x, e.y - 22, `-${BUILD.spike.damage}`, '#ff8a7a');
        if (e.hp <= 0) {
          state.enemies.splice(state.enemies.indexOf(e), 1);
          state.stats.kills += 1;
          addScore(ENEMY[e.kind].score);
          const drop = ENEMY[e.kind].drop;
          for (const k in drop) give(k, drop[k]);
          return EVENT_KILL;
        }
      }
    }

    // Attack the keeper.
    if (dPlayer < 30 && e.cool <= 0 && p.invuln <= 0 && !state.over) {
      e.cool = 1.0;
      const dmg = state.crafted.armor ? Math.round(e.dmg * 0.7) : e.dmg;
      p.hp -= dmg;
      p.invuln = PLAYER.invulnerable;
      p.hurtT = 0.4;
      addFloat(p.x, p.y - 30, `-${dmg}`, '#ff5a6e');
      addBurst(p.x, p.y, 'hurt');
      if (p.hp <= 0) { p.hp = 0; state.over = true; return EVENT_HIT | EVENT_OVER; }
      return EVENT_HIT;
    }
    return 0;
  }

  function updateArrows(dt) {
    for (let i = state.arrows.length - 1; i >= 0; i -= 1) {
      const a = state.arrows[i];
      a.x += a.vx * dt; a.y += a.vy * dt; a.life -= dt;
      let dead = a.life <= 0 || a.x < 0 || a.x > WORLD.width || a.y < 0 || a.y > WORLD.height;
      if (!dead) {
        for (const e of state.enemies) {
          if (dist(a.x, a.y, e.x, e.y) < 20) { damageEnemy(e, PLAYER.bowDamage, a.vx, a.vy); dead = true; break; }
        }
      }
      if (dead) state.arrows.splice(i, 1);
    }
  }

  // ---- the step ----

  function step(dt, input, harmless) {
    let events = 0;
    const p = state.player;
    const prevPhase = state.phase;
    const prevDay = state.day;
    state.time += dt;
    state.day = 1 + Math.floor(state.time / DAY_LENGTH);
    state.phase = phaseOf(state.time);
    state.light = lightOf(state.time);

    // The title screen's backdrop: time passes, nothing else happens.
    if (harmless) {
      for (let i = state.floats.length - 1; i >= 0; i -= 1) {
        state.floats[i].t += dt;
        if (state.floats[i].t > state.floats[i].life) state.floats.splice(i, 1);
      }
      return events;
    }
    // Day rollover: new weather, new quest, boars, the trader.
    if (state.day !== prevDay && state.day <= DAYS_TO_WIN) {
      rollDawn(state.day);
      state.stats.daysSurvived += 1;
      addScore(SCORE.perDay);
      addFloat(p.x, p.y - 40, `Day ${state.day} — ${state.weather}${state.bloodMoon ? ' · BLOOD MOON' : ''}`, '#f2c94c');
      if (state.day === DAYS_TO_WIN) addFloat(p.x, p.y - 62, 'The blood moon rises tonight. Hold the light!', '#ff5a6e');
    }
    // Nightfall: the hunt begins.
    if (state.phase === PHASE_NIGHT && prevPhase !== PHASE_NIGHT && !harmless) {
      nightfallSpawns(state.day);
      events |= EVENT_HOWl;
    }
    // Dawn of day 6: survived.
    if (state.day > DAYS_TO_WIN && !state.won) {
      state.won = true;
      addScore(SCORE.win);
      events |= EVENT_WIN;
    }
    if (state.won || state.over) return events;

    // Trader cooldown.
    if (state.trader.tradeCool > 0) state.trader.tradeCool -= dt;

    // ---- input ----
    if (!harmless && input) {
      if (input.craft) events |= tryCraft(input.craft);
      if (input.eat) events |= eatPriority();
      if (input.cook) events |= tryCook();
      if (input.feed) events |= tryFeed();
      // F by the trader trades; F by the fire cooks (cook wins when both are near).
      if (input.trade) events |= tryTrade();
      if (input.swing) events |= doSwing(input);

      const mx = input.moveX || 0;
      const my = input.moveY || 0;
      const moving = mx !== 0 || my !== 0;
      p.moving = moving;
      if (moving) {
        const d = len(mx, my) || 1;
        const sprint = input.sprint && p.stamina > 1 && p.hunger > 5;
        const speed = (sprint ? PLAYER.sprintSpeed : PLAYER.speed) * (p.inWater ? 0.55 : 1);
        p.sprinting = sprint;
        if (sprint) p.stamina = Math.max(0, p.stamina - NEEDS.staminaSprintPerSec * dt);
        p.face = mx !== 0 ? Math.sign(mx) : p.face;
        p.walkPhase += dt * (sprint ? 13 : 9);
        moveCircle(p, (mx / d) * speed * dt, (my / d) * speed * dt, PLAYER.radius, false);
      } else p.sprinting = false;
      p.inWater = inWater(p.x, p.y);
    }
    if (p.swingT > 0) p.swingT -= dt;
    if (p.cookT > 0) p.cookT -= dt;
    if (p.swingAnim > 0) p.swingAnim -= dt;
    if (p.invuln > 0) p.invuln -= dt;
    if (p.hurtT > 0) p.hurtT -= dt;
    if (p.stamina < NEEDS.staminaMax && !p.sprinting) p.stamina = Math.min(NEEDS.staminaMax, p.stamina + NEEDS.staminaRegenPerSec * dt);

    // ---- needs ----
    if (!harmless) {
      const hungerRate = 100 / (state.day === 1 ? NEEDS.hungerDay1Seconds : NEEDS.hungerSeconds);
      p.hunger = Math.max(0, p.hunger - hungerRate * dt);
      const nearFire = nearestFire(p.x, p.y);
      const byFire = nearFire && nearFire.b.lit && nearFire.d < BUILD.fire.light;
      const sheltered = nearShelter(p.x, p.y);
      if (state.phase === PHASE_NIGHT || state.phase === PHASE_DUSK) {
        if (byFire) p.warmth = Math.min(100, p.warmth + NEEDS.fireWarmthPerSec * dt);
        else if (sheltered) p.warmth = Math.min(100, p.warmth + NEEDS.shelterWarmthPerSec * dt);
        else {
          let rate = 100 / NEEDS.warmthNightSeconds;
          if (state.weather === 'rain') rate *= NEEDS.warmthRainMult;
          if (state.weather === 'storm') rate *= NEEDS.warmthStormMult;
          p.warmth = Math.max(0, p.warmth - rate * dt);
        }
      } else if (state.weather === 'rain' || state.weather === 'storm') {
        p.warmth = Math.max(0, p.warmth - (100 / NEEDS.warmthNightSeconds) * 0.4 * dt);
      } else {
        p.warmth = Math.min(100, p.warmth + NEEDS.dayWarmthPerSec * dt);
      }
      if (p.hunger <= 0) p.hp -= NEEDS.starveDps * dt;
      if (p.warmth <= 0) p.hp -= NEEDS.freezeDps * dt;
      if (p.hunger > 55 && p.warmth > 35 && p.hp > 0) {
        p.hp = Math.min(100, p.hp + NEEDS.regenPerSec * dt);
        if (sheltered && state.phase === PHASE_NIGHT) p.hp = Math.min(100, p.hp + NEEDS.regenPerSec * dt);
      }
      if (p.hp <= 0) { p.hp = 0; state.over = true; events |= EVENT_OVER; return events; }
    }

    // ---- fishing ----
    if (state.fishing) {
      const f = state.fishing;
      if (!f.bite && state.time >= f.biteAt) { f.bite = true; f.biteEnd = state.time + 2.5; events |= EVENT_BITE; addFloat(f.x, f.y - 18, 'Bite! Click to reel!', '#4fc3f7'); }
      else if (f.bite && state.time > f.biteEnd) { state.fishing = null; addFloat(f.x, f.y - 18, 'It got away…', '#b8a888'); }
      else if (!f.bite && dist(p.x, p.y, f.x, f.y) > 220) { state.fishing = null; }
    }

    // ---- buildings ----
    for (const b of state.buildings) {
      if (b.kind === 'fire' && b.lit) {
        let burn = 1;
        if (state.weather === 'rain') burn = 1.6;
        if (state.weather === 'storm') burn = 1.9;
        b.fuel -= burn * dt;
        if (b.fuel <= 0) { b.fuel = 0; b.lit = false; addFloat(b.x, b.y - 30, 'The fire went out!', '#ff8a7a'); }
      }
      if (b.kind === 'trap') {
        b.t += dt;
        if (b.t >= BUILD.trap.catchSeconds) {
          b.t = 0;
          state.inv.meat += 2;
          state.stats.gathered += 2;
          addScore(2 * SCORE.perGather);
          addFloat(b.x, b.y - 24, 'Trap caught a rabbit! +2 meat', '#7dc96e');
          events |= EVENT_PICKUP;
        }
      }
      if (b.kind === 'farm' && b.planted && b.growth < 100) {
        let rate = 100 / 90;
        if (state.weather === 'rain') rate *= 1.5;
        b.growth = Math.min(100, b.growth + rate * dt);
        if (b.growth >= 100) addFloat(b.x, b.y - 24, 'Vegetables ready!', '#7dc96e');
      }
    }

    // ---- nodes regrow ----
    for (const n of state.nodes) {
      if (n.kind === 'bush' && n.hits <= 0) {
        n.regrow -= dt;
        if (n.regrow <= 0) n.hits = n.maxHits;
      }
    }

    // ---- enemies ----
    if (!harmless) {
      for (let i = state.enemies.length - 1; i >= 0; i -= 1) {
        const ev = updateEnemy(state.enemies[i], dt);
        events |= ev;
        if (state.over) return events;
      }
      updateArrows(dt);
    }

    // ---- floats and bursts age out ----
    for (let i = state.floats.length - 1; i >= 0; i -= 1) {
      state.floats[i].t += dt;
      if (state.floats[i].t > state.floats[i].life) state.floats.splice(i, 1);
    }
    for (let i = state.bursts.length - 1; i >= 0; i -= 1) {
      state.bursts[i].t += dt;
      if (state.bursts[i].t > 0.6) state.bursts.splice(i, 1);
    }
    return events;
  }

  function summary() {
    const p = state.player;
    return {
      time: Math.round(state.time * 10) / 10,
      day: state.day, phase: state.phase, weather: state.weather,
      light: Math.round(state.light * 100) / 100,
      score: state.score,
      hp: Math.round(p.hp), hunger: Math.round(p.hunger), stamina: Math.round(p.stamina), warmth: Math.round(p.warmth),
      x: Math.round(p.x), y: Math.round(p.y),
      inv: { ...state.inv },
      crafted: { ...state.crafted },
      buildings: state.buildings.map((b) => `${b.kind}@${Math.round(b.x)},${Math.round(b.y)}${b.kind === 'fire' ? (b.lit ? `(fuel ${Math.round(b.fuel)})` : '(out)') : ''}${b.kind === 'farm' ? `(growth ${Math.round(b.growth)}${b.planted ? ', planted' : ''})` : ''}`),
      enemies: state.enemies.map((e) => `${e.kind}(${Math.round(e.hp)})`),
      kills: state.stats.kills, gathered: state.stats.gathered, cooked: state.stats.cooked,
      fished: state.stats.fished, quests: state.stats.quests, chests: state.stats.chests, trades: state.stats.trades,
      quest: state.quest ? `${state.quest.text} ${state.quest.have}/${state.quest.n}${state.quest.done ? ' DONE' : ''}` : 'none',
      fishing: state.fishing ? (state.fishing.bite ? 'BITE!' : 'waiting') : 'no',
      won: state.won, over: state.over,
    };
  }

  reset();
  return {
    state, reset, step, summary,
    debug: {
      give(item, n) { give(item, n); },
      spawn(kind) { const p = spawnPointNearPlayer(200, 300); spawnEnemy(kind, p.x, p.y); },
      setTime(t) { state.time = t; state.day = 1 + Math.floor(t / DAY_LENGTH); state.phase = phaseOf(t); state.light = lightOf(t); },
      teleport(x, y) { state.player.x = x; state.player.y = y; },
      hurt(n) { state.player.hp = Math.max(1, state.player.hp - n); },
      rollDawn(day) { rollDawn(day); },
    },
  };
}
