// Cinderwild — every tuning number and colour in one place.
// The playfield is a fixed 1280x480 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size. The valley itself
// is 2560x1600 and the camera follows the lantern-keeper.
export const FIELD = { width: 1280, height: 480 };
export const WORLD = { width: 2560, height: 1600 };
export const STEP = 1 / 60;
export const DAY_LENGTH = 120; // seconds per day: dawn, day, dusk, night
export const DAYS_TO_WIN = 5; // survive to the dawn of day 6

export const PLAYER = {
  radius: 13,
  speed: 168,
  sprintSpeed: 238,
  swingRange: 104,
  swingCooldown: 0.34,
  axeCooldown: 0.26,
  baseDamage: 20,
  axeDamage: 42,
  bowDamage: 32,
  bowRange: 340,
  arrowSpeed: 620,
  invulnerable: 0.9,
};

export const NEEDS = {
  hungerDay1Seconds: 280, // a full belly lasts this long on day 1 (generous start)
  hungerSeconds: 210,
  warmthNightSeconds: 170, // warmth outside firelight at night
  warmthRainMult: 1.6,
  warmthStormMult: 2.0,
  fireWarmthPerSec: 7,
  shelterWarmthPerSec: 5,
  dayWarmthPerSec: 1.6,
  starveDps: 2.2,
  freezeDps: 2.2,
  regenPerSec: 1.3, // health regen while fed and warm
  staminaMax: 100,
  staminaSprintPerSec: 9,
  staminaChopCost: 6,
  staminaRegenPerSec: 13,
};

export const NODE = {
  pine: { hits: 2, yield: { wood: 3 }, radius: 15 },
  oak: { hits: 3, yield: { wood: 4 }, radius: 17 },
  rock: { hits: 3, yield: { stone: 2 }, radius: 15 },
  iron: { hits: 4, yield: { iron: 2 }, radius: 15 },
  bush: { hits: 1, yield: { berry: 2, seed: 1 }, radius: 13, regrow: 45 },
  herb: { hits: 1, yield: { herb: 1 }, radius: 11 },
  shroom: { hits: 1, yield: { mushroom: 1 }, radius: 11 },
  pumpkin: { hits: 1, yield: { veg: 2, seed: 1 }, radius: 13 },
  hive: { hits: 1, yield: { honey: 2 }, radius: 13, stingChance: 0.3, stingDamage: 5 },
  chest: { hits: 1, yield: { iron: 3, arrow: 5, meal: 1 }, radius: 16 },
};

// What each build costs, and what it does. Keys 1-8 in play order.
export const BUILD = {
  fire: { key: '1', name: 'Campfire', cost: { wood: 4, stone: 2 }, light: 175, fuelMax: 150, desc: 'Light, warmth, cooking. Wolves keep out.' },
  wall: { key: '2', name: 'Log Wall', cost: { wood: 3 }, blocks: true, desc: 'Blocks beasts and bandits.' },
  torch: { key: '3', name: 'Torch', cost: { wood: 2, stone: 1 }, light: 135, desc: 'A steady pool of light.' },
  trap: { key: '4', name: 'Snare Trap', cost: { wood: 2 }, catchSeconds: 50, desc: 'Catches a rabbit every minute.' },
  shelter: { key: '5', name: 'Shelter', cost: { wood: 6, stone: 2 }, blocks: true, desc: 'Warmth and healing at night.' },
  farm: { key: '6', name: 'Farm Plot', cost: { wood: 2, stone: 1 }, desc: 'Plant seeds, harvest vegetables.' },
  spike: { key: '7', name: 'Spike Barricade', cost: { wood: 3, stone: 1 }, damage: 14, desc: 'Hurts anything that touches it.' },
  well: { key: '8', name: 'Rain Well', cost: { wood: 2, stone: 3 }, desc: 'Catches rain. Stew needs its water.' },
};
export const BUILD_ORDER = ['fire', 'wall', 'torch', 'trap', 'shelter', 'farm', 'spike', 'well'];

// Crafting. Keys Q R T Y U I O. A recipe is available when its cost is met.
export const CRAFT = {
  axe: { key: 'Q', name: 'Iron Axe', cost: { iron: 3, wood: 2 }, desc: 'Chops twice as fast, hits twice as hard.' },
  rod: { key: 'R', name: 'Fishing Rod', cost: { wood: 3, stone: 1 }, desc: 'Cast a line in the lake or stream.' },
  armor: { key: 'T', name: 'Hide Armour', cost: { pelt: 2 }, desc: 'Takes 30% less damage.' },
  pot: { key: 'Y', name: 'Cooking Pot', cost: { iron: 2, stone: 1 }, desc: 'Unlocks fish, mushroom and stew recipes.' },
  bow: { key: 'U', name: 'Longbow', cost: { wood: 3, stone: 2 }, desc: 'Shoot arrows: click far away to fire.' },
  lantern: { key: 'I', name: 'Bright Lantern', cost: { iron: 2, herb: 2 }, desc: 'Your lantern light grows much wider.' },
  bandage: { key: 'O', name: 'Bandage', cost: { herb: 2 }, desc: 'Heals 30 health when eaten (E).' },
};
export const CRAFT_ORDER = ['axe', 'rod', 'armor', 'pot', 'bow', 'lantern', 'bandage'];

// Cooking, best first. F near a lit campfire cooks the best affordable recipe.
export const RECIPES = [
  { name: 'Lantern Stew', needs: { fish: 1, veg: 1 }, pot: true, well: true, hunger: 55, heal: 18 },
  { name: 'Roast Trout', needs: { fish: 1 }, pot: true, hunger: 34, heal: 9 },
  { name: 'Mushroom Skewer', needs: { mushroom: 2 }, pot: true, hunger: 26, heal: 11 },
  { name: 'Baked Pumpkin', needs: { veg: 1 }, pot: false, hunger: 22, heal: 5 },
  { name: 'Roast Meat', needs: { meat: 1 }, pot: false, hunger: 30, heal: 7 },
  { name: 'Honey Glaze', needs: { honey: 1 }, pot: false, hunger: 16, heal: 11 },
];

// Enemies: kind, health, damage, speed, what it drops, which nights it hunts.
export const ENEMY = {
  boar: { hp: 55, dmg: 10, speed: 112, chargeSpeed: 185, score: 50, drop: { meat: 3 } },
  wolf: { hp: 60, dmg: 8, speed: 98, score: 50, drop: { pelt: 1, meat: 1 } },
  bear: { hp: 210, dmg: 18, speed: 72, score: 100, drop: { meat: 3, pelt: 2 } },
  bandit: { hp: 95, dmg: 12, speed: 132, score: 80, drop: { iron: 2, meal: 1 } },
  wisp: { hp: 32, dmg: 6, speed: 152, score: 100, drop: { ember: 1 } },
};

export const SCORE = {
  perDay: 100,
  perGather: 2,
  perKill: 50,
  perBuild: 25,
  perCook: 15,
  perFish: 20,
  perQuest: 150,
  perChest: 40,
  perTrade: 30,
  win: 500,
};

export const PALETTE = {
  backdrop: '#1a1210',
  meadow: '#7d9b4a',
  meadowDry: '#a8a05c',
  forest: '#4c7a3f',
  forestDeep: '#35603a',
  mountain: '#8d8578',
  mountainSnow: '#cfc8ba',
  sand: '#c9b078',
  water: '#3f7d9e',
  waterDeep: '#2c5d7d',
  night: '#0d1526',
  dusk: '#e2703a',
  dawn: '#f2a65a',
  fire: '#ff9a3c',
  fireCore: '#ffd23c',
  lantern: '#ffcf6e',
  wood: '#8a5a33',
  woodDark: '#6b4423',
  leaf: '#e2703a',
  leafGold: '#f2c94c',
  leafRed: '#c94f38',
  pine: '#2f5d33',
  stone: '#9a938a',
  iron: '#b8c4cc',
  berry: '#c94f6e',
  herb: '#7dc96e',
  shroom: '#e8e0d0',
  pumpkin: '#e2703a',
  honey: '#f2c94c',
  player: '#e8b04b',
  cloak: '#7a4a8f',
  hood: '#5d3670',
  wolf: '#6e6a72',
  boar: '#7a5a44',
  bear: '#5d4632',
  bandit: '#3d3a45',
  wisp: '#ff5a6e',
  panel: '#2a1d16',
  panelEdge: '#8a5a33',
  parchment: '#f2e3c2',
  parchmentDark: '#d9c49a',
  text: '#f5ead2',
  textDark: '#2a1d16',
  muted: '#b8a888',
  hp: '#e5534b',
  hunger: '#f2a03c',
  stamina: '#7dc96e',
  warmth: '#4fc3f7',
  quest: '#f2c94c',
  danger: '#ff5a6e',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const BEST_KEY = 'cinderwild.best';
