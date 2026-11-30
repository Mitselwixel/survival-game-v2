// Emberfall Vale — tuning constants. One place for every number the
// simulation, the renderer and the screenshot autopilot share, so a balance
// change never drifts between them.
export const STEP = 1 / 60;
export const DAY_SECONDS = 120;
export const FIELD = { width: 1280, height: 480 };
export const VALLEY = { width: 2560, height: 1600 };
export const WIN_DAY = 6;

export const PLAYER = {
  speed: 175,
  radius: 14,
  swingRange: 62,
  swingArc: 1.35,
  swingCooldown: 0.38,
  startHp: 100,
  startHunger: 100,
};

export const NEEDS = {
  hungerDrain: 0.42,
  starveDrain: 2.2,
  berryHunger: 30,
  berryHeal: 6,
  fireRegen: 1.4,
  fedAbove: 50,
  regenRange: 130,
};

export const COSTS = {
  campfire: { wood: 5, stone: 3 },
  wall: { wood: 4 },
  torch: { wood: 2 },
};
export const FIRE_FUEL = 300;
export const FIRE_SAFE_RADIUS = 150;
export const TORCH_LIGHT = 190;
export const FIRE_LIGHT = 260;

export const RESOURCE = {
  treeWood: 3,
  treeHits: 3,
  rockStone: 2,
  rockHits: 3,
  bushBerries: 2,
  bushRegrow: 60,
};

export const WOLF = {
  hp: 75,
  axeDamage: 25,
  biteDamage: 10,
  biteCooldown: 1.0,
  speed: 132,
  pelt: 1,
};

export const SCORE = { day: 100, gathered: 2, kill: 50, built: 25 };

export const BUILD_ORDER = ['campfire', 'wall', 'torch'];

// Day fraction boundaries: dawn 0-0.15, morning 0.15-0.45, dusk 0.45-0.6,
// night 0.6-0.95, dawn again 0.95-1.
export function phaseAt(fraction) {
  if (fraction < 0.15 || fraction >= 0.95) return 'dawn';
  if (fraction < 0.45) return 'morning';
  if (fraction < 0.6) return 'dusk';
  return 'night';
}

// How dark the world is, 0 (full daylight) to 1 (deep night).
export function darknessAt(fraction) {
  if (fraction < 0.15) return 0.12;
  if (fraction < 0.45) return 0;
  if (fraction < 0.6) return ((fraction - 0.45) / 0.15) * 0.62;
  if (fraction < 0.95) return 0.62;
  return 0.62 - ((fraction - 0.95) / 0.05) * 0.5;
}

export function wolvesTonight(day) {
  return Math.min(5, 2 + day);
}
