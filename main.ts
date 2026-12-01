// Emberfall Vale III — entry program.
// Copies game/ and screenshots/ into the output directory and writes a
// deterministic dossier.json. Run: MAKEFUN_OUTPUT_DIR=out node main.ts
// Two runs with the same output must be byte-identical (no timestamps,
// no randomness; file list sorted, hashes over file bytes).
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname);
const OUT = resolve(process.env.MAKEFUN_OUTPUT_DIR || join(ROOT, 'out'));

function listFiles(dir, base = ''): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    const rel = base ? base + '/' + name : name;
    if (statSync(p).isDirectory()) out.push(...listFiles(p, rel));
    else out.push(rel);
  }
  return out;
}

function sha256(path: string): string {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

mkdirSync(OUT, { recursive: true });
const copied: { path: string; bytes: number; sha256: string }[] = [];
for (const sub of ['game', 'screenshots']) {
  const src = join(ROOT, sub);
  if (!existsSync(src)) continue;
  cpSync(src, join(OUT, sub), { recursive: true });
  for (const rel of listFiles(src)) {
    const full = join(src, rel);
    copied.push({ path: sub + '/' + rel, bytes: statSync(full).size, sha256: sha256(full) });
  }
}
copied.sort((a, b) => (a.path < b.path ? -1 : 1));

const dossier = {
  title: 'Emberfall Vale III',
  competition: 'best-survival-game-20261130-2200',
  version: 3,
  seed: 1,
  engine: 'canvas + vanilla JS, no libraries, no network requests',
  timestep: 'fixed 1/60 s',
  win: 'survive to the dawn of day 6 (5 days, 120 s each)',
  systems: [
    'gathering (pine, oak, rock, iron, berry, herb, mushroom)',
    'crafting (iron axe, fishing rod, hide armor, cooking pot)',
    'building (campfire, wall, torch, trap, shelter, farm plot)',
    'farming (plant seeds, harvest vegetables)',
    'fishing (rod, lake and stream)',
    'cooking (roast meat, pot meals: fish, mushroom, vegetable)',
    'weather (rain, storms: faster fire burn, warmth drain, lightning)',
    'needs (health, hunger, stamina, warmth)',
    'enemies (wolf, bear, bandit) with fire-avoidance AI',
    'daily quests (+150 score), minimap, day/night cycle',
  ],
  screenshots: [
    { file: 'screenshots/1-day.jpg', scene: 'day 1 morning gathering' },
    { file: 'screenshots/2-build.jpg', scene: 'dusk camp with fire, wall, torch' },
    { file: 'screenshots/3-night.jpg', scene: 'night: wolves at the firelight edge' },
    { file: 'screenshots/4-dawn.jpg', scene: 'day 2 dawn, fire still burning' },
  ],
  files: copied,
};
writeFileSync(join(OUT, 'dossier.json'), JSON.stringify(dossier, null, 2) + '\n');
console.log('wrote ' + join(OUT, 'dossier.json') + ' (' + copied.length + ' files copied)');
