// Emberfall Vale — canvas rendering and HUD. One frame is pure drawing
// from the world plus a clock for flame flicker, so the same world always
// paints the same picture. Night is a uniform veil drawn over the scene
// with the fires repainted on top — it never punches through to black.
import { FIELD, VALLEY, DAY_SECONDS, COSTS, FIRE_LIGHT, TORCH_LIGHT, darknessAt, phaseAt } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSE = 'pause';
export const SCREEN_OVER = 'over';

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

function cameraFor(world) {
  return {
    x: clamp(world.player.x - FIELD.width / 2, 0, VALLEY.width - FIELD.width),
    y: clamp(world.player.y - FIELD.height / 2, 0, VALLEY.height - FIELD.height),
  };
}

function drawGround(ctx, world, cam, now) {
  const g = ctx.createLinearGradient(0, 0, 0, FIELD.height);
  g.addColorStop(0, '#5d7d43');
  g.addColorStop(1, '#4a6b36');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  // Mown patches of lighter grass for texture.
  ctx.fillStyle = 'rgba(255,255,210,0.05)';
  for (let i = 0; i < 26; i += 1) {
    const x = ((i * 397) % VALLEY.width) - cam.x;
    const y = ((i * 211) % VALLEY.height) - cam.y;
    ctx.beginPath();
    ctx.ellipse(x, y, 90, 46, 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  // The stream: a winding band of water crossing the valley.
  ctx.strokeStyle = '#3f7fa8';
  ctx.lineWidth = 84;
  ctx.lineCap = 'round';
  ctx.beginPath();
  world.stream.points.forEach((pt, i) => {
    const x = pt.x - cam.x;
    const y = pt.y - cam.y;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();
  ctx.strokeStyle = '#5fa8cf';
  ctx.lineWidth = 66;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  world.stream.points.forEach((pt, i) => {
    const x = pt.x - cam.x + Math.sin(now * 0.7 + i) * 8;
    const y = pt.y - cam.y;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();
  // Decor: grass tufts, flowers, pebbles.
  for (const d of world.decor) {
    const x = d.x - cam.x;
    const y = d.y - cam.y;
    if (x < -20 || x > FIELD.width + 20 || y < -20 || y > FIELD.height + 20) continue;
    if (d.kind === 'grass') {
      ctx.strokeStyle = '#6f9a4e';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 3 * d.s, y - 7 * d.s);
      ctx.moveTo(x + 2, y);
      ctx.lineTo(x + 3 * d.s, y - 8 * d.s);
      ctx.stroke();
    } else if (d.kind === 'flower') {
      ctx.fillStyle = '#e8a2c0';
      ctx.beginPath();
      ctx.arc(x, y, 2.5 * d.s, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#8a8f7a';
      ctx.beginPath();
      ctx.arc(x, y, 2.5 * d.s, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawTree(ctx, t, cam) {
  const x = t.x - cam.x;
  const y = t.y - cam.y;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(t.lean);
  ctx.fillStyle = '#5a3d24';
  ctx.fillRect(-2.5 * t.size, -4, 5 * t.size, 14);
  if (t.kind === 'pine') {
    ctx.fillStyle = '#2c5a2e';
    for (let i = 0; i < 3; i += 1) {
      const w = (26 - i * 6) * t.size;
      const top = -46 * t.size + i * 13 * t.size;
      ctx.beginPath();
      ctx.moveTo(0, top);
      ctx.lineTo(-w / 2, top + 20 * t.size);
      ctx.lineTo(w / 2, top + 20 * t.size);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#3a7a3a';
    ctx.beginPath();
    ctx.moveTo(0, -46 * t.size);
    ctx.lineTo(-13 * t.size, -26 * t.size);
    ctx.lineTo(13 * t.size, -26 * t.size);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillStyle = '#3f7a35';
    ctx.beginPath();
    ctx.arc(-10 * t.size, -22 * t.size, 13 * t.size, 0, Math.PI * 2);
    ctx.arc(10 * t.size, -22 * t.size, 13 * t.size, 0, Math.PI * 2);
    ctx.arc(0, -34 * t.size, 15 * t.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5a9a48';
    ctx.beginPath();
    ctx.arc(-4 * t.size, -30 * t.size, 8 * t.size, 0, Math.PI * 2);
    ctx.fill();
  }
  // Remaining chops as gold dots — never a mark that reads as damage text.
  for (let i = 0; i < t.hp; i += 1) {
    ctx.fillStyle = '#f2c14e';
    ctx.beginPath();
    ctx.arc(-8 * t.size + i * 8 * t.size, 12, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawRock(ctx, r, cam) {
  const x = r.x - cam.x;
  const y = r.y - cam.y;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(r.rot);
  ctx.fillStyle = '#8d8d94';
  ctx.beginPath();
  ctx.moveTo(-16 * r.size, 6);
  ctx.lineTo(-10 * r.size, -10 * r.size);
  ctx.lineTo(8 * r.size, -12 * r.size);
  ctx.lineTo(16 * r.size, 2);
  ctx.lineTo(6 * r.size, 10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#a9a9b0';
  ctx.beginPath();
  ctx.moveTo(-10 * r.size, -10 * r.size);
  ctx.lineTo(8 * r.size, -12 * r.size);
  ctx.lineTo(2 * r.size, -2);
  ctx.closePath();
  ctx.fill();
  // Cracks show how many hits are left.
  ctx.strokeStyle = '#5c5c62';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 3 - r.hp; i += 1) {
    ctx.beginPath();
    ctx.moveTo(-8 * r.size + i * 8, -6);
    ctx.lineTo(-4 * r.size + i * 8, 4);
    ctx.stroke();
  }
  ctx.restore();
}

function drawBush(ctx, b, cam) {
  const x = b.x - cam.x;
  const y = b.y - cam.y;
  ctx.fillStyle = '#2f6b2a';
  ctx.beginPath();
  ctx.arc(x - 9 * b.size, y - 2, 10 * b.size, 0, Math.PI * 2);
  ctx.arc(x + 9 * b.size, y - 2, 10 * b.size, 0, Math.PI * 2);
  ctx.arc(x, y - 9 * b.size, 11 * b.size, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d23b4e';
  for (let i = 0; i < b.berries; i += 1) {
    ctx.beginPath();
    ctx.arc(x - 7 * b.size + i * 14 * b.size, y - 6 * b.size, 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFlame(ctx, x, y, size, now, seed) {
  const flick = 1 + Math.sin(now * 9 + seed) * 0.12 + Math.sin(now * 23 + seed * 2) * 0.06;
  const h = 22 * size * flick;
  ctx.fillStyle = '#e86a17';
  ctx.beginPath();
  ctx.moveTo(x, y - h);
  ctx.quadraticCurveTo(x + 9 * size, y - h * 0.4, x + 5 * size, y);
  ctx.quadraticCurveTo(x, y + 3, x - 5 * size, y);
  ctx.quadraticCurveTo(x - 9 * size, y - h * 0.4, x, y - h);
  ctx.fill();
  ctx.fillStyle = '#f7c948';
  ctx.beginPath();
  ctx.moveTo(x, y - h * 0.62);
  ctx.quadraticCurveTo(x + 5 * size, y - h * 0.25, x + 3 * size, y);
  ctx.quadraticCurveTo(x, y + 2, x - 3 * size, y);
  ctx.quadraticCurveTo(x - 5 * size, y - h * 0.25, x, y - h * 0.62);
  ctx.fill();
}

function drawFire(ctx, f, cam, now, afterVeil) {
  const x = f.x - cam.x;
  const y = f.y - cam.y;
  if (!afterVeil) {
    ctx.fillStyle = '#7d7d84';
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * 15, y + Math.sin(a) * 9, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#6b4423';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x - 9, y + 2);
    ctx.lineTo(x + 9, y - 2);
    ctx.moveTo(x - 9, y - 2);
    ctx.lineTo(x + 9, y + 2);
    ctx.stroke();
    if (!f.lit) {
      ctx.fillStyle = '#3a3a3a';
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('unlit', x, y + 26);
    }
  } else if (f.lit) {
    drawFlame(ctx, x, y - 2, 1, now, f.x);
  }
}

function drawWall(ctx, w, cam) {
  const x = w.x - cam.x;
  const y = w.y - cam.y;
  ctx.fillStyle = '#8a6a3f';
  ctx.fillRect(x - 20, y - 16, 40, 26);
  ctx.strokeStyle = '#5d4423';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i += 1) {
    ctx.beginPath();
    ctx.moveTo(x - 20, y - 8 + i * 9);
    ctx.lineTo(x + 20, y - 8 + i * 9);
    ctx.stroke();
  }
  ctx.fillStyle = '#6b4e2a';
  ctx.fillRect(x - 22, y - 18, 4, 30);
  ctx.fillRect(x + 18, y - 18, 4, 30);
}

function drawTorch(ctx, t, cam, now, afterVeil) {
  const x = t.x - cam.x;
  const y = t.y - cam.y;
  if (!afterVeil) {
    ctx.strokeStyle = '#6b4423';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x, y + 12);
    ctx.lineTo(x, y - 10);
    ctx.stroke();
  } else {
    drawFlame(ctx, x, y - 10, 0.55, now, t.x);
  }
}

function drawWolf(ctx, w, cam, night) {
  const x = w.x - cam.x;
  const y = w.y - cam.y;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#5f6a72';
  ctx.beginPath();
  ctx.ellipse(0, 0, 20, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(18, -4, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(14, -10);
  ctx.lineTo(16, -18);
  ctx.lineTo(20, -11);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-18, 2);
  ctx.lineTo(-28, -4);
  ctx.lineTo(-26, 6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#4a545b';
  ctx.beginPath();
  ctx.arc(22, -2, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Eyes glow after the veil at night, dark by day.
  ctx.fillStyle = night ? '#ffd94d' : '#222';
  ctx.beginPath();
  ctx.arc(x + 19, -7, 1.8, 0, Math.PI * 2);
  ctx.arc(x + 23, -6, 1.8, 0, Math.PI * 2);
  ctx.fill();
}

function drawPlayer(ctx, world, cam, now) {
  const p = world.player;
  const x = p.x - cam.x;
  const y = p.y - cam.y;
  const bob = p.moving ? Math.sin(now * 12) * 1.5 : 0;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(x, y + 12, 13, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.fillStyle = '#2e7d6b';
  ctx.beginPath();
  ctx.arc(0, 0, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8c39a';
  ctx.beginPath();
  ctx.arc(0, -4, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7a4a21';
  ctx.beginPath();
  ctx.ellipse(0, -8, 10, 4, 0, Math.PI, 0);
  ctx.fill();
  ctx.fillRect(-10, -10, 20, 3);
  // Axe, swung in the facing direction.
  const ang = p.swingT > 0 ? p.swingAngle + (0.22 - p.swingT) * 9 : p.facing;
  ctx.save();
  ctx.rotate(ang);
  ctx.strokeStyle = '#8a6a3f';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(10, 0);
  ctx.lineTo(24, 0);
  ctx.stroke();
  ctx.fillStyle = '#c8ccd2';
  ctx.beginPath();
  ctx.moveTo(24, -6);
  ctx.lineTo(31, 0);
  ctx.lineTo(24, 6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.restore();
}

function drawLights(ctx, world, cam, darkness) {
  if (darkness <= 0.02) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const pool = (x, y, r, alpha) => {
    const g = ctx.createRadialGradient(x, y, 8, x, y, r);
    g.addColorStop(0, `rgba(255,190,90,${alpha})`);
    g.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const f of world.fires) {
    if (f.lit) pool(f.x - cam.x, f.y - cam.y, FIRE_LIGHT, 0.55);
  }
  for (const t of world.torches) pool(t.x - cam.x, t.y - cam.y, TORCH_LIGHT, 0.4);
  // Moonlight: a soft pool that follows the player so night stays readable.
  pool(world.player.x - cam.x, world.player.y - cam.y, 200, 0.12);
  ctx.restore();
}

function bar(ctx, x, y, w, h, frac, fill, label) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = '#2b2b2b';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w * clamp(frac, 0, 1), h);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 5, y + h / 2 + 0.5);
}

function drawHud(ctx, world, screen, selected) {
  const p = world.player;
  const fraction = world.time / DAY_SECONDS;
  const phase = phaseAt(fraction);
  ctx.fillStyle = 'rgba(12,18,12,0.72)';
  ctx.fillRect(0, 0, FIELD.width, 46);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`Day ${world.day} — ${phase}`, 14, 15);
  // Day-progress bar (horizontal; the sun dot rides along it).
  ctx.fillStyle = '#2b2b2b';
  ctx.fillRect(14, 30, 220, 8);
  const dayGrad = ctx.createLinearGradient(14, 0, 234, 0);
  dayGrad.addColorStop(0, '#f7c948');
  dayGrad.addColorStop(0.55, '#e8862e');
  dayGrad.addColorStop(0.8, '#33415e');
  dayGrad.addColorStop(1, '#f7c948');
  ctx.fillStyle = dayGrad;
  ctx.fillRect(14, 30, 220 * fraction, 8);
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(14 + 220 * fraction, 34, 5, 0, Math.PI * 2);
  ctx.fill();
  bar(ctx, 260, 8, 150, 14, p.hp / 100, p.hp > 30 ? '#4caf50' : '#d23b4e', `HP ${Math.ceil(p.hp)}`);
  bar(ctx, 260, 26, 150, 14, p.hunger / 100, '#e8862e', `Hunger ${Math.ceil(p.hunger)}`);
  // Inventory: plain labels with colour swatches, no emoji.
  const items = [
    ['Wood', world.inv.wood, '#a9803e'],
    ['Stone', world.inv.stone, '#9a9aa2'],
    ['Berry', world.inv.berry, '#d23b4e'],
    ['Pelt', world.inv.pelt, '#c8b490'],
  ];
  let ix = 440;
  ctx.font = 'bold 13px sans-serif';
  for (const [label, count, colour] of items) {
    ctx.fillStyle = colour;
    ctx.fillRect(ix, 16, 12, 12);
    ctx.fillStyle = '#fff';
    ctx.fillText(`${label} ${count}`, ix + 16, 22);
    ix += 96;
  }
  ctx.textAlign = 'right';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText(`Score ${world.score}`, FIELD.width - 14, 15);
  ctx.font = '12px sans-serif';
  ctx.fillStyle = '#cfe3c2';
  ctx.fillText(`Wolves ${world.wolves.length}`, FIELD.width - 14, 33);
  // Build bar, bottom left.
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(12,18,12,0.72)';
  ctx.fillRect(0, FIELD.height - 30, 560, 30);
  const builds = [
    ['1', 'Fire', `5W+3S`, COSTS.campfire, 'campfire'],
    ['2', 'Wall', `4W`, COSTS.wall, 'wall'],
    ['3', 'Torch', `2W`, COSTS.torch, 'torch'],
  ];
  let bx = 12;
  ctx.font = '13px sans-serif';
  for (const [key, label, cost, , kind] of builds) {
    const afford = world.inv.wood >= (COSTS[kind].wood ?? 0) && world.inv.stone >= (COSTS[kind].stone ?? 0);
    ctx.fillStyle = selected === kind ? '#f7c948' : afford ? '#fff' : '#8a8a8a';
    ctx.fillText(`[${key}] ${label} ${cost}`, bx, FIELD.height - 15);
    bx += 130;
  }
  ctx.fillStyle = '#cfe3c2';
  ctx.font = '12px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('WASD move · Click swing · E eat · 1/2/3 build · P pause', FIELD.width - 12, FIELD.height - 15);
  if (screen === SCREEN_PAUSE) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Paused', FIELD.width / 2, FIELD.height / 2 - 8);
    ctx.font = '15px sans-serif';
    ctx.fillText('Press P to resume', FIELD.width / 2, FIELD.height / 2 + 22);
  }
}

function drawTitle(ctx, world) {
  ctx.fillStyle = 'rgba(10,16,10,0.78)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.fillStyle = '#f7c948';
  ctx.font = 'bold 44px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('EMBERFALL VALE', FIELD.width / 2, 150);
  ctx.fillStyle = '#fff';
  ctx.font = '19px sans-serif';
  ctx.fillText('Gather by day. Build a fire before dark. Outlast the wolves.', FIELD.width / 2, 190);
  ctx.font = '15px sans-serif';
  ctx.fillStyle = '#cfe3c2';
  ctx.fillText('WASD / arrows — move      Click — swing the axe', FIELD.width / 2, 250);
  ctx.fillText('E — eat a berry      1 / 2 / 3 — build, then click the ground      P — pause', FIELD.width / 2, 276);
  ctx.fillText('Survive 5 days. The dawn of day 6 is yours.', FIELD.width / 2, 310);
  ctx.fillStyle = '#f7c948';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('Click to start', FIELD.width / 2, 360);
}

function drawOver(ctx, world) {
  ctx.fillStyle = 'rgba(10,16,10,0.72)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.fillStyle = world.won ? '#f7c948' : '#e86a5a';
  ctx.font = 'bold 38px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(world.won ? 'You survived the vale!' : 'The valley claims another traveller', FIELD.width / 2, 190);
  ctx.fillStyle = '#fff';
  ctx.font = '19px sans-serif';
  ctx.fillText(
    world.won ? `Five days survived — final score ${world.score}` : `You fell on day ${world.day} — score ${world.score}`,
    FIELD.width / 2,
    232,
  );
  ctx.font = '15px sans-serif';
  ctx.fillStyle = '#cfe3c2';
  ctx.fillText('Click to play again', FIELD.width / 2, 272);
}

export function render(ctx, world, screen, now, selected) {
  const cam = cameraFor(world);
  const fraction = world.time / DAY_SECONDS;
  const darkness = darknessAt(fraction);
  const night = darkness > 0.25;
  ctx.clearRect(0, 0, FIELD.width, FIELD.height);
  drawGround(ctx, world, cam, now);
  const entities = [];
  for (const t of world.trees) entities.push({ y: t.y, draw: () => drawTree(ctx, t, cam) });
  for (const r of world.rocks) entities.push({ y: r.y, draw: () => drawRock(ctx, r, cam) });
  for (const b of world.bushes) entities.push({ y: b.y, draw: () => drawBush(ctx, b, cam) });
  for (const w of world.walls) entities.push({ y: w.y, draw: () => drawWall(ctx, w, cam) });
  for (const f of world.fires) entities.push({ y: f.y, draw: () => drawFire(ctx, f, cam, now, false) });
  for (const t of world.torches) entities.push({ y: t.y, draw: () => drawTorch(ctx, t, cam, now, false) });
  for (const w of world.wolves) entities.push({ y: w.y, draw: () => drawWolf(ctx, w, cam, night) });
  entities.push({ y: world.player.y, draw: () => drawPlayer(ctx, world, cam, now) });
  entities.sort((a, b) => a.y - b.y);
  for (const e of entities) e.draw();
  // Night: one uniform veil, then light pools, then flames and eyes on top.
  if (darkness > 0.01) {
    ctx.fillStyle = `rgba(16,22,52,${(darkness * 0.8).toFixed(3)})`;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Stars at night.
    if (darkness > 0.3) {
      ctx.fillStyle = `rgba(255,255,255,${((darkness - 0.3) * 2.2).toFixed(3)})`;
      for (let i = 0; i < 60; i += 1) {
        const sx = ((i * 173 + 41) % FIELD.width);
        const sy = ((i * 97 + 13) % 200);
        ctx.fillRect(sx, sy, 2, 2);
      }
    }
    drawLights(ctx, world, cam, darkness);
    for (const f of world.fires) drawFire(ctx, f, cam, now, true);
    for (const t of world.torches) drawTorch(ctx, t, cam, now, true);
    // Wolf eyes glow again over the veil.
    for (const w of world.wolves) {
      ctx.fillStyle = '#ffd94d';
      ctx.beginPath();
      ctx.arc(w.x - cam.x + 19, w.y - cam.y - 7, 1.8, 0, Math.PI * 2);
      ctx.arc(w.x - cam.x + 23, w.y - cam.y - 6, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  drawHud(ctx, world, screen, selected);
  if (screen === SCREEN_TITLE) drawTitle(ctx, world);
  if (screen === SCREEN_OVER) drawOver(ctx, world);
}
