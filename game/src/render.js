// EMBERWOOD — render.js
// All drawing: the forest, the forager, the wolves, the firelight, the snow.
// The camera follows the player; night is a darkness layer with light punched
// through it around every fire, torch and lantern.

import {
  VIEW_W, VIEW_H, WORLD_W, WORLD_H, DAY_SECONDS, DAY_LENGTH,
  FIRE_LIGHT_RADIUS, TORCH_LIGHT_RADIUS, LANTERN_LIGHT_RADIUS,
  WALL_W, WALL_H, PALETTE,
} from './config.js';
import { clamp } from './random.js';

/** Camera top-left so the player stays centred, clamped to the world. */
export function cameraFor(player) {
  return {
    x: clamp(player.x - VIEW_W / 2, 0, WORLD_W - VIEW_W),
    y: clamp(player.y - VIEW_H / 2, 0, WORLD_H - VIEW_H),
  };
}

/** 0 = noon, 1 = deepest night. Also drives the palette and the light layer. */
export function nightFactor(state) {
  const t = state.timeOfDay;
  if (t < DAY_SECONDS) {
    // Day: bright at noon, dimming toward dusk in the last 12 s.
    const dusk = (DAY_SECONDS - t) / 12;
    return t > DAY_SECONDS - 12 ? 0.55 * (1 - dusk) : 0;
  }
  // Night: deepens for 8 s, holds, then lifts toward dawn in the last 10 s.
  const nt = t - DAY_SECONDS;
  const nightLen = DAY_LENGTH - DAY_SECONDS;
  if (nt < 8) return 0.55 + (0.45 * nt) / 8;
  if (nt > nightLen - 10) return 1 - (0.55 * (nt - (nightLen - 10))) / 10;
  return 1;
}

/** Draw the whole play scene (world first, then the night layer on top). */
export function drawScene(ctx, state) {
  const cam = state.cam;
  const night = nightFactor(state);
  ctx.save();
  if (state.shake > 0.2) {
    ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
  }
  drawGround(ctx, state, cam, night);
  drawWalls(ctx, state, cam);
  drawFires(ctx, state, cam, night);
  drawNodes(ctx, state, cam, night);
  drawDrops(ctx, state, cam);
  drawWolves(ctx, state, cam, night);
  drawPlayer(ctx, state, cam, night);
  drawParticles(ctx, state, cam);
  drawSnow(ctx, state, cam);
  if (state.craftOpen) drawGhost(ctx, state, cam);
  ctx.restore();
  if (night > 0.02) drawNight(ctx, state, cam, night);
}

/** Grass, mottling, the spawn clearing, and the world's dark edge. */
function drawGround(ctx, state, cam, night) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  if (night < 0.5) {
    g.addColorStop(0, '#557f43');
    g.addColorStop(1, '#42652f');
  } else {
    g.addColorStop(0, '#2c4a30');
    g.addColorStop(1, '#223a26');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  const w = state.world;
  for (const b of w.groundBlobs) {
    const sx = b.x - cam.x;
    const sy = b.y - cam.y;
    if (sx < -100 || sx > VIEW_W + 100 || sy < -100 || sy > VIEW_H + 100) continue;
    ctx.globalAlpha = b.a;
    ctx.fillStyle = b.shade === 'dark' ? '#1d3a22' : '#7ba75e';
    ctx.beginPath();
    ctx.ellipse(sx, sy, b.r, b.r * 0.7, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // The spawn clearing: worn dirt where the forager woke.
  const sx = w.spawn.x - cam.x;
  const sy = w.spawn.y - cam.y;
  ctx.fillStyle = 'rgba(107, 84, 58, 0.55)';
  ctx.beginPath();
  ctx.ellipse(sx, sy, 120, 84, 0, 0, Math.PI * 2);
  ctx.fill();

  // Flowers and mushrooms, tiny but there.
  for (const f of w.flowers) {
    const fx = f.x - cam.x;
    const fy = f.y - cam.y;
    if (fx < 0 || fx > VIEW_W || fy < 0 || fy > VIEW_H) continue;
    ctx.fillStyle = f.c;
    if (f.kind === 'mushroom') {
      ctx.fillRect(fx - 1, fy - 4, 2, 5);
      ctx.beginPath();
      ctx.arc(fx, fy - 4, 4, Math.PI, 0);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(fx, fy, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // World edge: a dark treeline wall so the bounds read.
  ctx.strokeStyle = 'rgba(10, 20, 12, 0.8)';
  ctx.lineWidth = 10;
  ctx.strokeRect(-cam.x - 5, -cam.y - 5, WORLD_W + 10, WORLD_H + 10);
}

function drawWalls(ctx, state, cam) {
  for (const w of state.world.walls) {
    const sx = w.x - cam.x;
    const sy = w.y - cam.y;
    if (sx < -80 || sx > VIEW_W + 80 || sy < -80 || sy > VIEW_H + 80) continue;
    ctx.save();
    ctx.translate(sx, sy);
    if (w.angle === 1) ctx.rotate(Math.PI / 2);
    ctx.fillStyle = '#6d4a26';
    ctx.fillRect(-WALL_W / 2, -WALL_H / 2, WALL_W, WALL_H);
    ctx.fillStyle = '#8a5f31';
    for (let i = -2; i <= 2; i++) {
      ctx.fillRect(i * 13 - 3, -WALL_H / 2 + 1, 6, WALL_H - 2);
    }
    ctx.fillStyle = '#a8845a';
    ctx.fillRect(-WALL_W / 2, -WALL_H / 2, WALL_W, 4);
    if (w.hp < w.maxHp) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(-WALL_W / 2, -WALL_H / 2 - 9, WALL_W, 5);
      ctx.fillStyle = '#e08a2e';
      ctx.fillRect(-WALL_W / 2, -WALL_H / 2 - 9, WALL_W * (w.hp / w.maxHp), 5);
    }
    ctx.restore();
  }
}

function drawFires(ctx, state, cam, night) {
  for (const f of state.world.fires) {
    const sx = f.x - cam.x;
    const sy = f.y - cam.y;
    if (sx < -220 || sx > VIEW_W + 220 || sy < -220 || sy > VIEW_H + 220) continue;
    // Stone ring.
    ctx.fillStyle = '#6f7276';
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(sx + Math.cos(a) * 26, sy + Math.sin(a) * 20, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    // Log cross.
    ctx.strokeStyle = '#4a3220';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx - 16, sy + 6);
    ctx.lineTo(sx + 16, sy - 6);
    ctx.moveTo(sx + 16, sy + 6);
    ctx.lineTo(sx - 16, sy - 6);
    ctx.stroke();
    if (!f.lit) {
      ctx.fillStyle = 'rgba(30,30,30,0.7)';
      ctx.font = 'bold 13px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('cold — feed it 2 wood (E)', sx, sy - 40);
      continue;
    }
    // Flame: three flickering tongues.
    const fl = Math.sin(f.flicker * 9) * 3 + Math.sin(f.flicker * 23) * 1.5;
    flameTongue(ctx, sx, sy - 4, 19 + fl * 0.4, 38 + fl, PALETTE.fireEdge);
    flameTongue(ctx, sx, sy - 2, 13 + fl * 0.3, 27 + fl * 0.7, PALETTE.fireMid);
    flameTongue(ctx, sx, sy, 8, 16 + fl * 0.5, PALETTE.fireCore);
    // Warm glow on the ground.
    const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, 90);
    glow.addColorStop(0, 'rgba(255, 160, 60, 0.28)');
    glow.addColorStop(1, 'rgba(255, 160, 60, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(sx, sy, 90, 0, Math.PI * 2);
    ctx.fill();
    // Fuel gauge.
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(sx - 22, sy + 30, 44, 5);
    ctx.fillStyle = '#ff8a2a';
    ctx.fillRect(sx - 22, sy + 30, 44 * (f.fuel / 75), 5);
  }
}

function flameTongue(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - w, y);
  ctx.quadraticCurveTo(x - w * 0.7, y - h * 0.7, x, y - h);
  ctx.quadraticCurveTo(x + w * 0.7, y - h * 0.7, x + w, y);
  ctx.quadraticCurveTo(x, y + h * 0.25, x - w, y);
  ctx.fill();
}

function drawNodes(ctx, state, cam, night) {
  const w = state.world;
  const drawList = [];
  for (const t of w.trees) drawList.push(t);
  for (const r of w.rocks) drawList.push(r);
  for (const b of w.bushes) drawList.push(b);
  // Painters order: further down the screen draws later (closer to the viewer).
  drawList.sort((a, b) => a.y - b.y);
  for (const n of drawList) {
    const sx = n.x - cam.x;
    const sy = n.y - cam.y;
    if (sx < -140 || sx > VIEW_W + 140 || sy < -160 || sy > VIEW_H + 140) continue;
    const shakeX = n.shake > 0 ? Math.sin(n.shake * 40) * 3 : 0;
    ctx.save();
    ctx.translate(sx + shakeX, sy);
    if (n.kind === 'tree') drawPine(ctx, n);
    else if (n.kind === 'rock') drawRock(ctx, n);
    else drawBush(ctx, n);
    ctx.restore();
    if (!n.dead && n.hp < n.maxHp) {
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(sx - 18, sy + 14, 36, 5);
      ctx.fillStyle = '#e8c85a';
      ctx.fillRect(sx - 18, sy + 14, 36 * (n.hp / n.maxHp), 5);
    }
  }
}

function drawPine(ctx, t) {
  if (t.dead) {
    ctx.fillStyle = '#4a3220';
    ctx.beginPath();
    ctx.ellipse(0, 0, 13, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6d4a26';
    ctx.beginPath();
    ctx.ellipse(0, -2, 9, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  const h = t.h;
  ctx.fillStyle = PALETTE.trunk;
  ctx.fillRect(-5, -14, 10, 16);
  const tiers = 3;
  for (let i = 0; i < tiers; i++) {
    const ty = -10 - (i * h) / tiers;
    const tw = 34 - i * 9;
    const th = h / tiers + 12;
    ctx.fillStyle = PALETTE.pine;
    ctx.beginPath();
    ctx.moveTo(-tw, ty);
    ctx.lineTo(0, ty - th);
    ctx.lineTo(tw, ty);
    ctx.closePath();
    ctx.fill();
    if (t.snow) {
      ctx.fillStyle = PALETTE.pineSnow;
      ctx.beginPath();
      ctx.moveTo(-tw * 0.45, ty - th * 0.55);
      ctx.lineTo(0, ty - th);
      ctx.lineTo(tw * 0.45, ty - th * 0.55);
      ctx.lineTo(0, ty - th * 0.28);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawRock(ctx, r) {
  if (r.dead) return; // mined out: nothing left but a scar
  ctx.fillStyle = '#5c5f63';
  ctx.beginPath();
  ctx.moveTo(-r.r, 4);
  ctx.lineTo(-r.r * 0.6, -r.r * 0.9);
  ctx.lineTo(r.r * 0.5, -r.r);
  ctx.lineTo(r.r, 0);
  ctx.lineTo(r.r * 0.6, 6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = `rgb(${Math.round(138 * r.grey)}, ${Math.round(141 * r.grey)}, ${Math.round(144 * r.grey)})`;
  ctx.beginPath();
  ctx.moveTo(-r.r * 0.8, 2);
  ctx.lineTo(-r.r * 0.5, -r.r * 0.7);
  ctx.lineTo(r.r * 0.4, -r.r * 0.8);
  ctx.lineTo(r.r * 0.8, -1);
  ctx.lineTo(r.r * 0.5, 4);
  ctx.closePath();
  ctx.fill();
}

function drawBush(ctx, b) {
  if (b.dead) {
    ctx.fillStyle = '#3a5a2e';
    ctx.beginPath();
    ctx.ellipse(0, 0, 14, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.fillStyle = '#2f5a26';
  ctx.beginPath();
  ctx.arc(-8, 2, 11, 0, Math.PI * 2);
  ctx.arc(8, 2, 11, 0, Math.PI * 2);
  ctx.arc(0, -6, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.berry;
  for (let i = 0; i < b.berries; i++) {
    const a = -0.6 + i * 0.6;
    ctx.beginPath();
    ctx.arc(Math.sin(a) * 12, -4 - Math.cos(a) * 6, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawDrops(ctx, state, cam) {
  for (const d of state.drops) {
    const sx = d.x - cam.x;
    const sy = d.y - cam.y;
    if (sx < -20 || sx > VIEW_W + 20 || sy < -20 || sy > VIEW_H + 20) continue;
    const bob = Math.sin(d.t * 4) * 2;
    ctx.fillStyle = '#a33d2e';
    ctx.beginPath();
    ctx.ellipse(sx, sy + bob, 10, 7, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8d8c0';
    ctx.beginPath();
    ctx.ellipse(sx + 6, sy + bob - 4, 4, 3, 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawWolves(ctx, state, cam, night) {
  for (const wolf of state.wolves) {
    if (wolf.dead) continue;
    const sx = wolf.x - cam.x;
    const sy = wolf.y - cam.y;
    if (sx < -80 || sx > VIEW_W + 80 || sy < -80 || sy > VIEW_H + 80) continue;
    const bob = Math.sin(wolf.walkPhase) * 2;
    const lunging = wolf.state === 'lunge';
    ctx.save();
    ctx.translate(sx, sy + bob);
    ctx.scale(wolf.face, 1);
    // Tail.
    ctx.strokeStyle = PALETTE.wolfDark;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-18, -4);
    ctx.quadraticCurveTo(-30, -8 - Math.sin(wolf.walkPhase * 0.7) * 4, -34, 2);
    ctx.stroke();
    // Legs.
    ctx.strokeStyle = PALETTE.wolfDark;
    ctx.lineWidth = 4;
    const lp = Math.sin(wolf.walkPhase) * 5;
    ctx.beginPath();
    ctx.moveTo(-10, 2); ctx.lineTo(-10 + lp, 12);
    ctx.moveTo(10, 2); ctx.lineTo(10 - lp, 12);
    ctx.moveTo(-2, 4); ctx.lineTo(-2 - lp, 12);
    ctx.moveTo(6, 4); ctx.lineTo(6 + lp, 12);
    ctx.stroke();
    // Body.
    ctx.fillStyle = PALETTE.wolf;
    ctx.beginPath();
    ctx.ellipse(0, -2, 22, 11, lunging ? -0.12 : 0, 0, Math.PI * 2);
    ctx.fill();
    // Head + snout + ears.
    ctx.beginPath();
    ctx.arc(20, -10, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(14, -18); ctx.lineTo(17, -26); ctx.lineTo(21, -18);
    ctx.moveTo(22, -18); ctx.lineTo(26, -26); ctx.lineTo(28, -17);
    ctx.fill();
    ctx.fillStyle = PALETTE.wolfDark;
    ctx.beginPath();
    ctx.ellipse(29, -8, 7, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Eye: a ember-yellow glint, brighter at night.
    ctx.fillStyle = PALETTE.wolfEye;
    ctx.beginPath();
    ctx.arc(22, -12, night > 0.4 ? 2.6 : 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Health bar when hurt.
    if (wolf.hp < wolf.maxHp) {
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(sx - 20, sy - 34, 40, 5);
      ctx.fillStyle = '#d64541';
      ctx.fillRect(sx - 20, sy - 34, 40 * (wolf.hp / wolf.maxHp), 5);
    }
    // Snarl mark when circling the fire.
    if (wolf.state === 'circle') {
      ctx.fillStyle = '#ffd34d';
      ctx.font = 'bold 15px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('!', sx, sy - 38);
    }
  }
}

function drawPlayer(ctx, state, cam, night) {
  const p = state.player;
  if (p.dead) return;
  const sx = p.x - cam.x;
  const sy = p.y - cam.y;
  const bob = p.moving ? Math.sin(p.walkPhase) * 2 : Math.sin(state.elapsed * 2) * 1;
  const rolling = p.roll > 0;
  ctx.save();
  ctx.translate(sx, sy + bob);
  if (p.invuln > 0 && Math.floor(state.elapsed * 12) % 2 === 0) ctx.globalAlpha = 0.45;
  if (rolling) ctx.rotate(p.rollDir.x * 0.5);
  ctx.scale(p.face, 1);
  // Cloak.
  ctx.fillStyle = PALETTE.playerCloak;
  ctx.beginPath();
  ctx.moveTo(-11, 12);
  ctx.quadraticCurveTo(-13, -6, -6, -12);
  ctx.lineTo(6, -12);
  ctx.quadraticCurveTo(13, -6, 11, 12);
  ctx.quadraticCurveTo(0, 16, -11, 12);
  ctx.fill();
  // Hood + face shadow.
  ctx.fillStyle = PALETTE.playerHood;
  ctx.beginPath();
  ctx.arc(0, -16, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2a1a10';
  ctx.beginPath();
  ctx.arc(3, -15, 6, 0, Math.PI * 2);
  ctx.fill();
  // Eyes in the hood.
  ctx.fillStyle = '#ffd34d';
  ctx.fillRect(4, -17, 2, 2);
  ctx.fillRect(8, -17, 2, 2);
  // Lantern in the off hand, swinging as the forager walks.
  const swing = p.moving ? Math.sin(p.walkPhase) * 0.3 : 0.08;
  ctx.save();
  ctx.translate(-12, -2);
  ctx.rotate(swing);
  ctx.strokeStyle = '#3a2a18';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-4, 8);
  ctx.stroke();
  ctx.fillStyle = '#2a1f14';
  ctx.fillRect(-8, 6, 9, 11);
  ctx.fillStyle = '#ffd34d';
  ctx.fillRect(-6, 8, 5, 7);
  ctx.restore();
  // Tool arm: axe, or spear when crafted. It rises through the swing.
  const armAngle = p.swing > 0 ? -1.5 + (1 - p.swing / 0.34) * 1.2 : -0.35;
  ctx.save();
  ctx.translate(10, -4);
  ctx.rotate(armAngle);
  ctx.strokeStyle = '#5a3d22';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(20, -2);
  ctx.stroke();
  if (p.hasSpear) {
    ctx.strokeStyle = '#8a8d90';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(20, -2);
    ctx.lineTo(30, -3);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#9aa0a6';
    ctx.beginPath();
    ctx.moveTo(20, -8);
    ctx.lineTo(28, -2);
    ctx.lineTo(20, 2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  // Torch flame on the back when carried.
  if (p.hasTorch && p.torchLit) {
    ctx.fillStyle = PALETTE.fireMid;
    ctx.beginPath();
    ctx.ellipse(-13, -18, 4, 7 + Math.sin(state.elapsed * 11) * 1.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawParticles(ctx, state, cam) {
  for (const pt of state.particles) {
    const sx = pt.x - cam.x;
    const sy = pt.y - cam.y;
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(sx, sy, pt.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  for (const f of state.floaters) {
    ctx.globalAlpha = Math.max(0, f.life / f.maxLife);
    ctx.font = 'bold 16px Georgia, serif';
    ctx.fillStyle = f.color;
    ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    ctx.lineWidth = 3;
    const sx = f.x - cam.x;
    const sy = f.y - cam.y;
    ctx.strokeText(f.text, sx, sy);
    ctx.fillText(f.text, sx, sy);
  }
  ctx.globalAlpha = 1;
}

function drawSnow(ctx, state, cam) {
  ctx.fillStyle = 'rgba(232, 238, 242, 0.85)';
  for (const fl of state.snow) {
    const sx = fl.x - cam.x;
    const sy = fl.y - cam.y;
    if (sx < -4 || sx > VIEW_W + 4 || sy < -4 || sy > VIEW_H + 4) continue;
    ctx.beginPath();
    ctx.arc(sx, sy, fl.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** The placement ghost: where a campfire or wall would land. Green = free, red = blocked. */
function drawGhost(ctx, state, cam) {
  const g = state.ghost;
  if (!g || !state.craftSel) return;
  const sx = g.x - cam.x;
  const sy = g.y - cam.y;
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = g.valid ? '#7ddc6a' : '#e2481f';
  if (state.craftSel === 'wall') {
    if (state.ghostAngle === 1) ctx.fillRect(sx - WALL_H / 2, sy - WALL_W / 2, WALL_H, WALL_W);
    else ctx.fillRect(sx - WALL_W / 2, sy - WALL_H / 2, WALL_W, WALL_H);
  } else {
    ctx.beginPath();
    ctx.arc(sx, sy, 26, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = g.valid ? '#7ddc6a' : '#e2481f';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 5]);
  if (state.craftSel === 'wall') {
    if (state.ghostAngle === 1) ctx.strokeRect(sx - WALL_H / 2, sy - WALL_W / 2, WALL_H, WALL_W);
    else ctx.strokeRect(sx - WALL_W / 2, sy - WALL_H / 2, WALL_W, WALL_H);
  } else {
    ctx.beginPath();
    ctx.arc(sx, sy, 26, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

// One cached darkness canvas, reused every frame.
let darkCanvas = null;
let darkCtx = null;

/** Night: a blue-black veil with warm light punched through around fires and lanterns. */
function drawNight(ctx, state, cam, night) {
  if (!darkCanvas) {
    darkCanvas = document.createElement('canvas');
    darkCanvas.width = VIEW_W;
    darkCanvas.height = VIEW_H;
    darkCtx = darkCanvas.getContext('2d');
  }
  const d = darkCtx;
  d.clearRect(0, 0, VIEW_W, VIEW_H);
  d.globalCompositeOperation = 'source-over';
  d.fillStyle = `rgba(8, 12, 34, ${0.82 * night})`;
  d.fillRect(0, 0, VIEW_W, VIEW_H);
  d.globalCompositeOperation = 'destination-out';
  const hole = (x, y, r, strength) => {
    const g = d.createRadialGradient(x, y, 4, x, y, r);
    g.addColorStop(0, `rgba(0,0,0,${strength})`);
    g.addColorStop(0.7, `rgba(0,0,0,${strength * 0.7})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    d.fillStyle = g;
    d.beginPath();
    d.arc(x, y, r, 0, Math.PI * 2);
    d.fill();
  };
  for (const f of state.world.fires) {
    if (!f.lit) continue;
    const flick = 1 + Math.sin(f.flicker * 9) * 0.06;
    hole(f.x - cam.x, f.y - cam.y, FIRE_LIGHT_RADIUS * flick, 0.96);
  }
  const p = state.player;
  if (!p.dead) {
    hole(p.x - cam.x, p.y - cam.y, LANTERN_LIGHT_RADIUS, 0.75);
    if (p.hasTorch && p.torchLit) hole(p.x - cam.x, p.y - cam.y, TORCH_LIGHT_RADIUS, 0.85);
  }
  ctx.drawImage(darkCanvas, 0, 0);
}
