// Emberfall Vale III — canvas renderer + HUD. Reads world state only.
// All visual randomness is a deterministic hash of (index, time) so the
// same world state always paints the same frame. No emoji in the HUD.
import { VIEW_W, VIEW_H, WORLD_W, WORLD_H, DAY_LEN, BUILD_DEFS, BUILD_ORDER, CRAFT_DEFS, biomeAt, isWater, dayPhase, lightLevel } from './world.js';
import { hash2, clamp, lerp } from './rng.js';

const GROUND = {
  meadow: ['#79a854', '#7fae5a', '#74a24f'],
  grove: ['#6a9a4c', '#639548', '#71a252'],
  forest: ['#4c7a3c', '#477239', '#527f40'],
  mountain: ['#8d9096', '#86898f', '#94979d'],
  water: '#3f7fa8',
};

export function cameraFor(world) {
  const p = world.player;
  return {
    x: clamp(p.x - VIEW_W / 2, 0, WORLD_W - VIEW_W),
    y: clamp(p.y - VIEW_H / 2, 0, WORLD_H - VIEW_H),
  };
}

function groundColor(world, cx, cy) {
  const wx = cx * 64 + 32, wy = cy * 64 + 32;
  const b = biomeAt(world, wx, wy);
  const pal = GROUND[b] || GROUND.meadow;
  return pal[Math.floor(hash2(cx, cy, world.seed) * pal.length)];
}

function drawGround(ctx, world, cam) {
  const x0 = Math.max(0, Math.floor(cam.x / 64)), x1 = Math.min(40, Math.ceil((cam.x + VIEW_W) / 64));
  const y0 = Math.max(0, Math.floor(cam.y / 64)), y1 = Math.min(25, Math.ceil((cam.y + VIEW_H) / 64));
  for (let cy = y0; cy < y1; cy++) {
    for (let cx = x0; cx < x1; cx++) {
      const wx = cx * 64, wy = cy * 64;
      ctx.fillStyle = groundColor(world, cx, cy);
      ctx.fillRect(wx - cam.x, wy - cam.y, 64, 64);
      // Grass tufts / pebbles for texture.
      const n = hash2(cx, cy, world.seed + 5);
      if (n > 0.72) {
        ctx.strokeStyle = 'rgba(0,0,0,0.18)';
        ctx.beginPath();
        const gx = wx + 10 + hash2(cx, cy, 7) * 44 - cam.x;
        const gy = wy + 10 + hash2(cx, cy, 11) * 44 - cam.y;
        ctx.moveTo(gx, gy); ctx.lineTo(gx + 3, gy - 6);
        ctx.moveTo(gx + 5, gy); ctx.lineTo(gx + 8, gy - 5);
        ctx.stroke();
      }
    }
  }
  // Water shimmer: animated sine bands over water cells.
  ctx.save();
  for (let cy = y0; cy < y1; cy++) {
    for (let cx = x0; cx < x1; cx++) {
      const wx = cx * 64, wy = cy * 64;
      if (biomeAt(world, wx + 32, wy + 32) !== 'water') continue;
      ctx.fillStyle = '#3f7fa8';
      ctx.fillRect(wx - cam.x, wy - cam.y, 64, 64);
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.beginPath();
      for (let i = 0; i < 3; i++) {
        const yy = wy + 14 + i * 18 + Math.sin(world.time * 1.6 + cx * 1.3 + i * 2.1) * 3 - cam.y;
        ctx.moveTo(wx + 8 - cam.x, yy);
        ctx.lineTo(wx + 56 - cam.x, yy);
      }
      ctx.stroke();
    }
  }
  ctx.restore();
}

function shadow(ctx, x, y, r) {
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.42, 0, 0, Math.PI * 2); ctx.fill();
}

function drawResource(ctx, world, cam, r) {
  if (r.gone || r.depleted) return;
  const x = r.x - cam.x, y = r.y - cam.y;
  const hit = r.hitT > 0;
  ctx.save();
  if (hit) ctx.globalAlpha = 0.6;
  if (r.kind === 'pine' || r.kind === 'oak') {
    shadow(ctx, x, y + 12, 16);
    ctx.fillStyle = '#5d4126';
    ctx.fillRect(x - 3, y - 2, 6, 14);
    if (r.kind === 'pine') {
      ctx.fillStyle = '#2c5a2e';
      ctx.beginPath(); ctx.moveTo(x, y - 34); ctx.lineTo(x - 15, y - 4); ctx.lineTo(x + 15, y - 4); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#357034';
      ctx.beginPath(); ctx.moveTo(x, y - 46); ctx.lineTo(x - 11, y - 20); ctx.lineTo(x + 11, y - 20); ctx.closePath(); ctx.fill();
    } else {
      ctx.fillStyle = '#3f7a33';
      ctx.beginPath(); ctx.arc(x, y - 22, 15, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#4c8a3d';
      ctx.beginPath(); ctx.arc(x - 9, y - 14, 10, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x + 9, y - 14, 10, 0, Math.PI * 2); ctx.fill();
    }
    if (r.hp < r.maxHp) { // damage dots
      ctx.fillStyle = '#e8c33c';
      ctx.beginPath(); ctx.arc(x - 6, y - 26, 2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x + 5, y - 18, 2, 0, Math.PI * 2); ctx.fill();
    }
  } else if (r.kind === 'rock' || r.kind === 'iron') {
    shadow(ctx, x, y + 6, 13);
    ctx.fillStyle = r.kind === 'iron' ? '#7d7468' : '#8a8d90';
    ctx.beginPath(); ctx.moveTo(x - 13, y + 6); ctx.lineTo(x - 9, y - 10); ctx.lineTo(x + 4, y - 13); ctx.lineTo(x + 13, y + 2); ctx.lineTo(x + 8, y + 8); ctx.closePath(); ctx.fill();
    if (r.kind === 'iron') {
      ctx.fillStyle = '#d97b2f';
      ctx.beginPath(); ctx.arc(x - 4, y - 4, 3, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x + 5, y + 1, 2, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = '#b9bcbf';
      ctx.beginPath(); ctx.arc(x - 3, y - 5, 3, 0, Math.PI * 2); ctx.fill();
    }
  } else if (r.kind === 'bush') {
    shadow(ctx, x, y + 5, 11);
    ctx.fillStyle = '#2f6b2a';
    ctx.beginPath(); ctx.arc(x, y - 4, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3f8a35';
    ctx.beginPath(); ctx.arc(x - 6, y - 1, 7, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 6, y - 1, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#d9384a';
    for (let i = 0; i < 4; i++) {
      const a = hash2(i, r.seed | 0, 3) * Math.PI * 2;
      ctx.beginPath(); ctx.arc(x + Math.cos(a) * 7, y - 4 + Math.sin(a) * 5, 2.2, 0, Math.PI * 2); ctx.fill();
    }
  } else if (r.kind === 'herb') {
    ctx.strokeStyle = '#3f8a35'; ctx.lineWidth = 2;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath(); ctx.moveTo(x + i * 5, y + 4); ctx.lineTo(x + i * 6, y - 8); ctx.stroke();
    }
    ctx.fillStyle = '#b678e0';
    ctx.beginPath(); ctx.arc(x, y - 10, 3, 0, Math.PI * 2); ctx.fill();
  } else if (r.kind === 'mushroom') {
    ctx.fillStyle = '#e8e0c8'; ctx.fillRect(x - 2, y - 4, 4, 8);
    ctx.fillStyle = '#c23b2e';
    ctx.beginPath(); ctx.arc(x, y - 4, 7, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(x - 3, y - 7, 1.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 3, y - 6, 1.4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function flame(ctx, x, y, t, s) {
  const f = 1 + 0.18 * Math.sin(t * 9 + x * 0.05) + 0.1 * Math.sin(t * 23 + y * 0.07);
  ctx.fillStyle = '#e8641e';
  ctx.beginPath(); ctx.moveTo(x, y - 16 * s * f); ctx.quadraticCurveTo(x + 7 * s, y - 4 * s, x, y + 2); ctx.quadraticCurveTo(x - 7 * s, y - 4 * s, x, y - 16 * s * f); ctx.fill();
  ctx.fillStyle = '#f6c945';
  ctx.beginPath(); ctx.moveTo(x, y - 10 * s * f); ctx.quadraticCurveTo(x + 4 * s, y - 2 * s, x, y + 2); ctx.quadraticCurveTo(x - 4 * s, y - 2 * s, x, y - 10 * s * f); ctx.fill();
}

function drawBuilding(ctx, world, cam, b) {
  const x = b.x - cam.x, y = b.y - cam.y;
  if (b.kind === 'campfire') {
    shadow(ctx, x, y + 8, 18);
    ctx.fillStyle = '#8a8d90';
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2;
      ctx.beginPath(); ctx.arc(x + Math.cos(a) * 13, y + Math.sin(a) * 7 + 2, 4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = '#5d4126'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x - 9, y + 3); ctx.lineTo(x + 9, y - 3); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + 9, y + 3); ctx.lineTo(x - 9, y - 3); ctx.stroke();
    if (b.lit) flame(ctx, x, y + 2, world.time, 1);
    else { ctx.fillStyle = '#3a3a3a'; ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill(); }
  } else if (b.kind === 'wall') {
    shadow(ctx, x, y + 12, 16);
    ctx.fillStyle = '#7a5a34';
    ctx.fillRect(x - 16, y - 22, 32, 30);
    ctx.fillStyle = '#8d6a3e';
    ctx.fillRect(x - 16, y - 22, 32, 7);
    ctx.fillRect(x - 16, y - 8, 32, 7);
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.strokeRect(x - 16, y - 22, 32, 30);
  } else if (b.kind === 'torch') {
    ctx.fillStyle = '#5d4126'; ctx.fillRect(x - 2, y - 14, 4, 20);
    flame(ctx, x, y - 12, world.time, 0.6);
  } else if (b.kind === 'trap') {
    ctx.fillStyle = '#7a5a34';
    ctx.fillRect(x - 12, y - 8, 24, 14);
    ctx.strokeStyle = '#4a3419'; ctx.lineWidth = 2;
    ctx.strokeRect(x - 12, y - 8, 24, 14);
    ctx.beginPath(); ctx.moveTo(x - 12, y - 1); ctx.lineTo(x + 12, y - 1); ctx.stroke();
    if (b.caught) {
      ctx.fillStyle = '#b9a58c';
      ctx.beginPath(); ctx.ellipse(x, y - 12, 7, 5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(x - 4, y - 19, 2, 5, -0.2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(x + 1, y - 19, 2, 5, 0.2, 0, Math.PI * 2); ctx.fill();
    }
  } else if (b.kind === 'shelter') {
    shadow(ctx, x, y + 10, 24);
    ctx.fillStyle = '#6b4a26';
    ctx.fillRect(x - 22, y - 6, 5, 16); ctx.fillRect(x + 17, y - 6, 5, 16);
    ctx.fillStyle = '#8d6a3e';
    ctx.beginPath(); ctx.moveTo(x - 26, y - 4); ctx.lineTo(x, y - 34); ctx.lineTo(x + 26, y - 4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7a5a34';
    ctx.beginPath(); ctx.moveTo(x - 20, y - 6); ctx.lineTo(x, y - 28); ctx.lineTo(x + 20, y - 6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#2c1f10';
    ctx.fillRect(x - 8, y - 8, 16, 14);
  } else if (b.kind === 'plot') {
    ctx.fillStyle = '#5d4126';
    ctx.fillRect(x - 16, y - 10, 32, 22);
    ctx.fillStyle = '#6f4e2e';
    for (let i = 0; i < 3; i++) { ctx.fillRect(x - 14, y - 8 + i * 7, 28, 3); }
    if (b.planted) {
      const h = 4 + (b.growth / 100) * 10;
      ctx.strokeStyle = b.growth >= 100 ? '#e8a13c' : '#4c8a3d';
      ctx.lineWidth = 2;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath(); ctx.moveTo(x + i * 9, y + 8); ctx.lineTo(x + i * 9, y + 8 - h); ctx.stroke();
      }
      if (b.growth >= 100) {
        ctx.fillStyle = '#e8a13c';
        ctx.beginPath(); ctx.arc(x, y - 6, 3, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
}

function drawEnemy(ctx, world, cam, e) {
  const x = e.x - cam.x, y = e.y - cam.y;
  const night = lightLevel(world) < 0.6;
  ctx.save();
  if (e.hitT > 0) ctx.globalAlpha = 0.55;
  if (e.kind === 'wolf') {
    shadow(ctx, x, y + 8, 14);
    ctx.fillStyle = '#6d6f75';
    ctx.beginPath(); ctx.ellipse(x, y, 15, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 13, y - 5, 7, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x + 9, y - 11); ctx.lineTo(x + 11, y - 17); ctx.lineTo(x + 14, y - 11); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - 14, y - 2); ctx.lineTo(x - 24, y - 10); ctx.lineTo(x - 20, y + 1); ctx.closePath(); ctx.fill();
    if (night) {
      ctx.fillStyle = '#ffe14d';
      ctx.beginPath(); ctx.arc(x + 15, y - 7, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x + 11, y - 7, 1.8, 0, Math.PI * 2); ctx.fill();
    }
  } else if (e.kind === 'bear') {
    shadow(ctx, x, y + 10, 20);
    ctx.fillStyle = '#5d4126';
    ctx.beginPath(); ctx.ellipse(x, y, 22, 13, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 19, y - 8, 10, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 13, y - 17, 4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 24, y - 17, 4, 0, Math.PI * 2); ctx.fill();
    if (night) {
      ctx.fillStyle = '#ff5a3c';
      ctx.beginPath(); ctx.arc(x + 22, y - 10, 2, 0, Math.PI * 2); ctx.fill();
    }
  } else if (e.kind === 'bandit') {
    shadow(ctx, x, y + 10, 12);
    ctx.fillStyle = '#3a2e4a';
    ctx.beginPath(); ctx.ellipse(x, y, 10, 14, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c9a37e';
    ctx.beginPath(); ctx.arc(x, y - 16, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c23b2e';
    ctx.fillRect(x - 7, y - 20, 14, 3);
    ctx.strokeStyle = '#8a8d90'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x + 9, y - 4); ctx.lineTo(x + 16, y + 6); ctx.stroke();
  }
  // HP bar for hurt enemies.
  if (e.hp < e.maxHp) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(x - 14, y - 30, 28, 4);
    ctx.fillStyle = '#e84a3c';
    ctx.fillRect(x - 14, y - 30, 28 * (e.hp / e.maxHp), 4);
  }
  ctx.restore();
}

function drawPlayer(ctx, world, cam) {
  const p = world.player;
  const x = p.x - cam.x, y = p.y - cam.y;
  ctx.save();
  if (p.hurtT > 0 && Math.floor(world.time * 12) % 2 === 0) ctx.globalAlpha = 0.5;
  shadow(ctx, x, y + 12, 13);
  // Axe swing arc.
  if (p.swingT > 0) {
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, 34, p.dir > 0 ? -1.2 : Math.PI - 1.2, p.dir > 0 ? 1.2 : Math.PI + 1.2);
    ctx.stroke();
  }
  ctx.fillStyle = '#2e7d6b'; // tunic
  ctx.beginPath(); ctx.ellipse(x, y, 11, 13, 0, 0, Math.PI * 2); ctx.fill();
  if (p.armor) {
    ctx.fillStyle = '#8a6f4d';
    ctx.beginPath(); ctx.ellipse(x, y - 2, 11, 9, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#c9a37e'; // head
  ctx.beginPath(); ctx.arc(x, y - 16, 7, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#4a3419'; // hair
  ctx.beginPath(); ctx.arc(x, y - 18, 7, Math.PI, 0); ctx.fill();
  // Axe in hand.
  const ax = x + p.dir * 13, ay = y + 2;
  ctx.strokeStyle = '#6b4a26'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(ax, ay - 8); ctx.lineTo(ax, ay + 8); ctx.stroke();
  ctx.fillStyle = p.axe === 2 ? '#c8ccd2' : '#9aa0a6';
  ctx.beginPath(); ctx.moveTo(ax, ay - 8); ctx.lineTo(ax + p.dir * 8, ay - 4); ctx.lineTo(ax, ay); ctx.closePath(); ctx.fill();
  if (p.rod) {
    ctx.strokeStyle = '#8a6f4d'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x - p.dir * 10, y + 4); ctx.lineTo(x - p.dir * 22, y - 16); ctx.stroke();
  }
  ctx.restore();
}

function drawParticles(ctx, world, cam) {
  // Fire embers: deterministic per ember index + time bucket.
  for (const b of world.buildings) {
    if (b.kind !== 'campfire' || !b.lit) continue;
    for (let i = 0; i < 8; i++) {
      const bucket = Math.floor(world.time * 6 + i * 0.37);
      const px = b.x - cam.x + (hash2(i, bucket, 21) - 0.5) * 26;
      const py = b.y - cam.y - ((world.time * 22 + i * 13) % 34);
      ctx.fillStyle = 'rgba(246,180,60,' + (0.75 - ((world.time * 22 + i * 13) % 34) / 45) + ')';
      ctx.fillRect(px, py, 2, 2);
    }
  }
  // Rain / storm streaks.
  if (world.weather === 'rain' || world.weather === 'storm') {
    const n = world.weather === 'storm' ? 130 : 80;
    ctx.strokeStyle = 'rgba(180,200,230,0.4)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const rx = hash2(i, 3, world.seed) * (VIEW_W + 40);
      const fall = (hash2(i, 7, world.seed) * 480 + world.time * 420) % 520 - 20;
      ctx.moveTo(rx, fall);
      ctx.lineTo(rx - 4, fall + 12);
    }
    ctx.stroke();
  }
  // Drifting leaves by day, fireflies by night.
  const night = lightLevel(world) < 0.6;
  for (let i = 0; i < 14; i++) {
    const lx = (hash2(i, 31, world.seed) * WORLD_W + world.time * (night ? 6 : 12)) % WORLD_W;
    const ly = hash2(i, 47, world.seed) * WORLD_H + Math.sin(world.time + i) * 8;
    const sx = lx - cam.x, sy = ly - cam.y;
    if (sx < -10 || sx > VIEW_W + 10 || sy < -10 || sy > VIEW_H + 10) continue;
    if (night) {
      const tw = 0.4 + 0.6 * Math.abs(Math.sin(world.time * 2 + i * 1.7));
      ctx.fillStyle = 'rgba(220,255,140,' + tw.toFixed(2) + ')';
      ctx.beginPath(); ctx.arc(sx, sy, 1.8, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(90,140,60,0.5)';
      ctx.fillRect(sx, sy, 3, 2);
    }
  }
}

function drawLighting(ctx, world, cam) {
  const light = lightLevel(world);
  const dark = 1 - light;
  if (dark <= 0.01 && world.lightningT <= 0) return;
  ctx.save();
  ctx.fillStyle = 'rgba(6,8,32,' + (dark * 0.62).toFixed(3) + ')';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Light pools cut through the dark (additive).
  ctx.globalCompositeOperation = 'lighter';
  const pool = (x, y, r, a) => {
    const g = ctx.createRadialGradient(x, y, 4, x, y, r);
    g.addColorStop(0, 'rgba(255,190,90,' + a + ')');
    g.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  };
  for (const b of world.buildings) {
    const x = b.x - cam.x, y = b.y - cam.y;
    if (b.kind === 'campfire' && b.lit) pool(x, y, 190, 0.55 * dark + 0.12);
    if (b.kind === 'torch') pool(x, y, 95, 0.4 * dark + 0.08);
  }
  // Moonlight around the player.
  const p = world.player;
  const mg = ctx.createRadialGradient(p.x - cam.x, p.y - cam.y, 4, p.x - cam.x, p.y - cam.y, 110);
  mg.addColorStop(0, 'rgba(150,180,255,' + (0.28 * dark + 0.05) + ')');
  mg.addColorStop(1, 'rgba(150,180,255,0)');
  ctx.fillStyle = mg;
  ctx.beginPath(); ctx.arc(p.x - cam.x, p.y - cam.y, 110, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // Stars at night.
  if (dark > 0.25) {
    ctx.save();
    for (let i = 0; i < 70; i++) {
      const sx = hash2(i, 101, world.seed) * VIEW_W;
      const sy = hash2(i, 103, world.seed) * VIEW_H * 0.6;
      const tw = 0.3 + 0.7 * Math.abs(Math.sin(world.time * 1.5 + i));
      ctx.fillStyle = 'rgba(255,255,255,' + (tw * dark).toFixed(2) + ')';
      ctx.fillRect(sx, sy, 1.6, 1.6);
    }
    ctx.restore();
  }
  // Lightning flash.
  if (world.lightningT > 0) {
    ctx.fillStyle = 'rgba(255,255,255,' + (world.lightningT * 1.4).toFixed(2) + ')';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
}

// ---- HUD -----------------------------------------------------------------
function bar(ctx, x, y, w, h, frac, color, label, val) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x + 1, y + 1, (w - 2) * clamp(frac, 0, 1), h - 2);
  ctx.fillStyle = '#fff';
  ctx.font = '11px monospace';
  ctx.textAlign = 'left';
  ctx.fillText(label + ' ' + val, x + 4, y + h - 3);
}

const INV_LABELS = [
  ['wood', 'Wood', '#a8763e'], ['stone', 'Stone', '#9aa0a6'], ['iron', 'Iron', '#d97b2f'],
  ['berry', 'Berry', '#d9384a'], ['herb', 'Herb', '#b678e0'], ['mushroom', 'Mushroom', '#c23b2e'],
  ['meat', 'Meat', '#c96a5a'], ['fish', 'Fish', '#5aa8c9'], ['veg', 'Veg', '#7fae3c'],
  ['seed', 'Seed', '#e8c33c'], ['pelt', 'Pelt', '#b9a58c'],
  ['cookedMeat', 'Cooked meat', '#e8641e'], ['cookedFish', 'Cooked fish', '#e8a13c'],
  ['cookedMush', 'Cooked mush', '#c98a4a'], ['cookedVeg', 'Cooked veg', '#a8c94a'],
];

function drawMinimap(ctx, world) {
  const mw = 150, mh = 94, mx = VIEW_W - mw - 10, my = 44;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(mx - 2, my - 2, mw + 4, mh + 4);
  const sx = mw / WORLD_W, sy = mh / WORLD_H;
  for (let gy = 0; gy < 12; gy++) {
    for (let gx = 0; gx < 19; gx++) {
      const b = biomeAt(world, gx * 140 + 70, gy * 140 + 70);
      ctx.fillStyle = b === 'water' ? '#3f7fa8' : b === 'forest' ? '#3c5f30' : b === 'mountain' ? '#7d8087' : b === 'meadow' ? '#6a9a4c' : '#5d8a44';
      ctx.fillRect(mx + gx * 8, my + gy * 8, 8, 8);
    }
  }
  for (const b of world.buildings) {
    ctx.fillStyle = b.kind === 'campfire' ? '#ff9a2e' : '#e8c33c';
    ctx.fillRect(mx + b.x * sx - 2, my + b.y * sy - 2, 4, 4);
  }
  for (const e of world.enemies) {
    ctx.fillStyle = '#ff3b30';
    ctx.beginPath(); ctx.arc(mx + e.x * sx, my + e.y * sy, 2.5, 0, Math.PI * 2); ctx.fill();
  }
  const p = world.player;
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(mx + p.x * sx, my + p.y * sy, 3.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.strokeRect(mx + (p.x - VIEW_W / 2) * sx, my + (p.y - VIEW_H / 2) * sy, VIEW_W * sx, VIEW_H * sy);
  ctx.fillStyle = '#fff';
  ctx.font = '10px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('MAP', mx, my - 4);
}

export function drawHUD(ctx, world, ui) {
  const p = world.player;
  const ph = dayPhase(world);
  // Top bar.
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(0, 0, VIEW_W, 34);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px monospace';
  ctx.textAlign = 'left';
  const wlabel = world.weather === 'clear' ? 'Clear' : world.weather === 'rain' ? 'Rain' : 'Storm';
  ctx.fillText('Day ' + world.day + ' / 5  ·  ' + ph.name + '  ·  ' + wlabel, 10, 15);
  // Day progress bar with sun dot.
  const bx = 300, bw = 220;
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.fillRect(bx, 8, bw, 6);
  ctx.fillStyle = ph.name === 'night' ? '#cdd6ff' : '#f6c945';
  const prog = (world.time % DAY_LEN) / DAY_LEN;
  ctx.beginPath(); ctx.arc(bx + prog * bw, 11, 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = '11px monospace';
  ctx.fillText('dawn', bx - 2, 26);
  ctx.fillText('night', bx + bw - 26, 26);
  ctx.textAlign = 'right';
  ctx.font = 'bold 13px monospace';
  ctx.fillText('Score ' + world.score, VIEW_W - 10, 15);
  ctx.textAlign = 'left';
  // Stat bars.
  bar(ctx, 10, 42, 150, 14, p.hp / 100, '#d9384a', 'HP', Math.round(p.hp));
  bar(ctx, 10, 60, 150, 14, p.hunger / 100, '#e8641e', 'Food', Math.round(p.hunger));
  bar(ctx, 10, 78, 150, 14, p.stamina / 100, '#4c8a3d', 'Stamina', Math.round(p.stamina));
  bar(ctx, 10, 96, 150, 14, p.warmth / 100, '#3f7fa8', 'Warmth', Math.round(p.warmth));
  // Quest.
  if (world.quest) {
    ctx.fillStyle = '#fff';
    ctx.font = '11px monospace';
    const q = world.quest;
    ctx.fillText('Quest: ' + q.text + '  ' + Math.min(world.questHave, q.target) + '/' + q.target + (q.done ? '  DONE' : ''), 10, 128);
  }
  ctx.fillStyle = '#cfe3b8';
  ctx.font = '11px monospace';
  ctx.fillText('Survive to dawn of day 6.' + (p.axe === 2 ? '  Iron axe.' : '') + (p.armor ? '  Armor.' : '') + (p.rod ? '  Rod.' : '') + (p.pot ? '  Pot.' : ''), 10, 144);
  drawMinimap(ctx, world);
  // Message log.
  ctx.font = '11px monospace';
  let ly = VIEW_H - 108;
  for (const m of world.log.slice(-3)) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    const w = ctx.measureText(m.text).width + 8;
    ctx.fillRect(10, ly - 11, w, 15);
    ctx.fillStyle = '#fff';
    ctx.fillText(m.text, 14, ly);
    ly += 17;
  }
  // Fishing progress.
  if (world.fishing) {
    const f = world.fishing;
    const frac = 1 - f.t / f.total;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(VIEW_W / 2 - 90, VIEW_H / 2 - 46, 180, 18);
    ctx.fillStyle = '#5aa8c9';
    ctx.fillRect(VIEW_W / 2 - 89, VIEW_H / 2 - 45, 178 * clamp(frac, 0, 1), 16);
    ctx.fillStyle = '#fff';
    ctx.font = '11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('Fishing... stay still', VIEW_W / 2, VIEW_H / 2 - 50);
    ctx.textAlign = 'left';
  }
  // Inventory strip.
  let ix = 10;
  ctx.font = '11px monospace';
  for (const [key, label, color] of INV_LABELS) {
    const n = p.inv[key] || 0;
    if (n <= 0 && key !== 'wood' && key !== 'stone') continue;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    const txt = label + ' ' + n;
    const w = ctx.measureText(txt).width + 18;
    ctx.fillRect(ix, VIEW_H - 58, w, 16);
    ctx.fillStyle = color;
    ctx.fillRect(ix + 4, VIEW_H - 54, 8, 8);
    ctx.fillStyle = '#fff';
    ctx.fillText(txt, ix + 16, VIEW_H - 46);
    ix += w + 4;
    if (ix > VIEW_W - 60) break;
  }
  // Build bar.
  let bx2 = 10;
  const by = VIEW_H - 38;
  ctx.font = '11px monospace';
  for (const kind of BUILD_ORDER) {
    const def = BUILD_DEFS[kind];
    const cost = Object.entries(def.cost).map(([k, v]) => v + ' ' + k).join('+');
    const txt = def.key + ' ' + def.name + ' (' + cost + ')';
    const w = ctx.measureText(txt).width + 14;
    const sel = ui.buildSel === kind;
    ctx.fillStyle = sel ? 'rgba(246,201,69,0.85)' : 'rgba(0,0,0,0.55)';
    ctx.fillRect(bx2, by, w, 17);
    ctx.fillStyle = sel ? '#000' : '#fff';
    ctx.fillText(txt, bx2 + 7, by + 12);
    bx2 += w + 4;
  }
  // Craft / action hints.
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(10, VIEW_H - 18, VIEW_W - 20, 15);
  ctx.fillStyle = '#d8e6c8';
  ctx.font = '11px monospace';
  const craftTxt = 'Q iron axe (2 iron+3 wood)  ·  R fishing rod (2 wood+1 iron)  ·  T hide armor (3 pelt)  ·  Y cooking pot (2 iron+2 stone)';
  const actTxt = 'E eat  ·  F cook at fire  ·  Click chop/fight  ·  Shift sprint  ·  P pause';
  ctx.fillText(craftTxt + '    ' + actTxt, 14, VIEW_H - 7);
}

// ---- overlays ------------------------------------------------------------
function overlay(ctx, title, lines) {
  ctx.fillStyle = 'rgba(0,0,0,0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 26px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(title, VIEW_W / 2, VIEW_H / 2 - 40);
  ctx.font = '13px monospace';
  lines.forEach((l, i) => ctx.fillText(l, VIEW_W / 2, VIEW_H / 2 - 8 + i * 20));
  ctx.textAlign = 'left';
}

export function drawWorld(ctx, world, ui) {
  const cam = cameraFor(world);
  drawGround(ctx, world, cam);
  // Draw in y order: buildings + resources + enemies + player.
  const items = [];
  for (const r of world.resources) items.push({ y: r.y, f: () => drawResource(ctx, world, cam, r) });
  for (const b of world.buildings) items.push({ y: b.y, f: () => drawBuilding(ctx, world, cam, b) });
  for (const e of world.enemies) items.push({ y: e.y, f: () => drawEnemy(ctx, world, cam, e) });
  items.push({ y: world.player.y, f: () => drawPlayer(ctx, world, cam) });
  items.sort((a, b) => a.y - b.y);
  for (const it of items) {
    if (it.y < cam.y - 60 || it.y > cam.y + VIEW_H + 60) continue;
    it.f();
  }
  drawParticles(ctx, world, cam);
  drawLighting(ctx, world, cam);
  drawHUD(ctx, world, ui);
  if (!ui.started) {
    overlay(ctx, 'EMBERFALL VALE III', [
      'A traveller, a valley, five nights. Gather by day, build a fire, cook,',
      'farm, fish, craft — and hold the dark against wolves, bears and bandits.',
      'WASD move · Click chop / fight · E eat · F cook · 1-6 build · Q/R/T/Y craft · P pause',
      'Click to start.',
    ]);
  } else if (world.won) {
    overlay(ctx, 'YOU SURVIVED', [
      'Dawn of day 6. The vale is yours.',
      'Score ' + world.score + '  ·  Days 5  ·  Foes driven off ' + world.stats.kills,
      'Refresh to play again.',
    ]);
  } else if (world.over) {
    overlay(ctx, 'THE VALE CLAIMS YOU', [
      world.overReason,
      'Score ' + world.score + '  ·  Reached day ' + world.day,
      'Refresh to try again.',
    ]);
  } else if (ui.paused) {
    overlay(ctx, 'PAUSED', ['Press P to resume.']);
  }
  return cam;
}
