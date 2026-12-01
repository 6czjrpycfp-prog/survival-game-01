// EMBERWOOD — hud.js
// The HUD and every screen: health and hunger, the day clock, the inventory,
// the crafting panel, toasts, and the title / pause / win / game-over screens.
// Same wood-and-lantern art as the world.

import {
  VIEW_W, VIEW_H, DAY_SECONDS, DAY_LENGTH, WIN_DAY,
  RECIPES, PALETTE, PLAYER_MAX_HP, PLAYER_MAX_HUNGER,
} from './config.js';
import { canCraft } from './crafting.js';

const RES_LABEL = { wood: 'Wood', stone: 'Stone', berry: 'Berries', meat: 'Raw Meat', cooked: 'Cooked Meat' };
const RES_COLOR = { wood: '#a8763e', stone: '#9aa0a6', berry: '#c93a4d', meat: '#a33d2e', cooked: '#e08a2e' };

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.hudPanel;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = PALETTE.hudBorder;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
}

function bar(ctx, x, y, w, h, frac, color, label, text) {
  ctx.fillStyle = PALETTE.barBg;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x + 2, y + 2, (w - 4) * Math.max(0, Math.min(1, frac)), h - 4);
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 8, y + h / 2 + 0.5);
  ctx.textAlign = 'right';
  ctx.fillText(text, x + w - 8, y + h / 2 + 0.5);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

/** The in-play HUD: bars, day clock, inventory, hints, toasts, banner. */
export function drawHud(ctx, state) {
  const p = state.player;
  // Top-left: health + hunger.
  panel(ctx, 14, 12, 300, 74);
  bar(ctx, 24, 22, 280, 20, p.hp / PLAYER_MAX_HP, PALETTE.barHp, '♥ Health', `${Math.ceil(p.hp)}`);
  bar(ctx, 24, 50, 280, 20, p.hunger / PLAYER_MAX_HUNGER, PALETTE.barHunger, '🍖 Hunger', `${Math.ceil(p.hunger)}`);

  // Top-centre: day + clock.
  panel(ctx, VIEW_W / 2 - 150, 12, 300, 74);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 22px Georgia, serif';
  ctx.textAlign = 'center';
  const isNight = state.timeOfDay >= DAY_SECONDS;
  ctx.fillText(`DAY ${state.day}  ${isNight ? '☾ NIGHT' : '☀ DAY'}`, VIEW_W / 2, 40);
  // Clock arc: a full circle is one day; the marker travels around it.
  const cx = VIEW_W / 2;
  const cy = 66;
  ctx.strokeStyle = PALETTE.hudDim;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 11, 0, Math.PI * 2);
  ctx.stroke();
  const frac = state.timeOfDay / DAY_LENGTH;
  const ang = -Math.PI / 2 + frac * Math.PI * 2;
  ctx.fillStyle = isNight ? '#c9d6ff' : '#ffd34d';
  ctx.beginPath();
  ctx.arc(cx + Math.cos(ang) * 11, cy + Math.sin(ang) * 11, 5, 0, Math.PI * 2);
  ctx.fill();
  // Dawn marker at the top.
  ctx.fillStyle = PALETTE.hudDim;
  ctx.fillRect(cx - 1, cy - 18, 2, 6);
  ctx.textAlign = 'left';

  // Objective line under the clock.
  ctx.font = '15px Georgia, serif';
  ctx.fillStyle = PALETTE.hudDim;
  ctx.textAlign = 'center';
  const objective = state.day >= WIN_DAY
    ? 'Dawn of Day 3 — you survived!'
    : `Survive until dawn of Day ${WIN_DAY} — gather by day, keep the fire lit.`;
  ctx.fillText(objective, VIEW_W / 2, 104);
  ctx.textAlign = 'left';

  drawInventory(ctx, state);
  drawHints(ctx, state);
  if (state.craftOpen) drawCraftPanel(ctx, state);
  drawToasts(ctx, state);
  drawBanner(ctx, state);

  // Low-health / starving vignette warning.
  if (p.hp < 30 || p.hunger <= 0) {
    ctx.fillStyle = `rgba(180, 20, 20, ${0.1 + 0.06 * Math.sin(state.elapsed * 5)})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#ffb0a0';
    ctx.font = 'bold 18px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(p.hunger <= 0 ? 'STARVING — eat berries (Q) or cooked meat (F)!' : 'LOW HEALTH — get to your campfire!', VIEW_W / 2, VIEW_H - 118);
    ctx.textAlign = 'left';
  }
}

function drawInventory(ctx, state) {
  const items = ['wood', 'stone', 'berry', 'meat', 'cooked'];
  const slotW = 86;
  const totalW = items.length * slotW + 16;
  const x0 = 14;
  const y0 = VIEW_H - 64;
  panel(ctx, x0, y0, totalW, 50);
  ctx.font = 'bold 13px Georgia, serif';
  items.forEach((res, i) => {
    const x = x0 + 8 + i * slotW;
    ctx.fillStyle = RES_COLOR[res];
    ctx.beginPath();
    ctx.arc(x + 10, y0 + 25, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = 'bold 14px Georgia, serif';
    ctx.fillText(`${RES_LABEL[res]}`, x + 22, y0 + 21);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = '13px Georgia, serif';
    ctx.fillText(`× ${state.inv[res]}`, x + 22, y0 + 38);
  });
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '13px Georgia, serif';
  ctx.fillText('Q eat berry · F eat cooked meat · E interact · Space dodge-roll', x0 + totalW + 12, y0 + 30);
}

function drawHints(ctx, state) {
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '13px Georgia, serif';
  ctx.textAlign = 'right';
  ctx.fillText('WASD move · Click chop / mine / pick / attack · C craft · P pause · M mute', VIEW_W - 16, VIEW_H - 16);
  ctx.textAlign = 'left';
}

function drawCraftPanel(ctx, state) {
  const pw = 380;
  const ph = 66 + RECIPES.length * 62;
  const x0 = VIEW_W - pw - 14;
  const y0 = 100;
  panel(ctx, x0, y0, pw, ph);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 19px Georgia, serif';
  ctx.fillText('Crafting', x0 + 16, y0 + 28);
  ctx.font = '13px Georgia, serif';
  ctx.fillStyle = PALETTE.hudDim;
  ctx.fillText('Click a recipe, or press its number key. Campfire / wall place at the green marker.', x0 + 16, y0 + 48);
  RECIPES.forEach((r, i) => {
    const y = y0 + 58 + i * 62;
    const afford = canCraft(state.inv, r);
    const sel = state.craftSel === r.id;
    ctx.fillStyle = sel ? 'rgba(201, 163, 92, 0.25)' : afford ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.25)';
    ctx.fillRect(x0 + 8, y, pw - 16, 54);
    ctx.strokeStyle = sel ? PALETTE.hudBorder : 'rgba(201,163,92,0.35)';
    ctx.lineWidth = sel ? 2 : 1;
    ctx.strokeRect(x0 + 8, y, pw - 16, 54);
    ctx.fillStyle = afford ? PALETTE.hudText : PALETTE.hudDim;
    ctx.font = 'bold 16px Georgia, serif';
    ctx.fillText(`[${r.key}] ${r.name}`, x0 + 20, y + 21);
    ctx.font = '13px Georgia, serif';
    ctx.fillStyle = PALETTE.hudDim;
    ctx.fillText(r.blurb, x0 + 20, y + 41);
    const cost = Object.entries(r.cost).map(([res, n]) => `${n} ${RES_LABEL[res]}`).join(' + ');
    ctx.textAlign = 'right';
    ctx.fillStyle = afford ? '#8fd97a' : '#d64541';
    ctx.font = 'bold 14px Georgia, serif';
    ctx.fillText(cost, x0 + pw - 20, y + 21);
    ctx.textAlign = 'left';
  });
}

function drawToasts(ctx, state) {
  ctx.textAlign = 'center';
  let y = VIEW_H - 140;
  const now = state.elapsed;
  for (let i = state.messages.length - 1; i >= 0; i--) {
    const m = state.messages[i];
    const age = now - m.t;
    if (age > 4) continue;
    ctx.globalAlpha = age > 3 ? 4 - age : 1;
    ctx.font = 'bold 17px Georgia, serif';
    ctx.fillStyle = m.color || PALETTE.hudText;
    ctx.strokeStyle = 'rgba(0,0,0,0.75)';
    ctx.lineWidth = 4;
    ctx.strokeText(m.text, VIEW_W / 2, y);
    ctx.fillText(m.text, VIEW_W / 2, y);
    y -= 26;
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
}

function drawBanner(ctx, state) {
  const b = state.banner;
  if (!b) return;
  const age = state.elapsed - b.t;
  if (age > 3.2) return;
  const alpha = age < 0.3 ? age / 0.3 : age > 2.6 ? (3.2 - age) / 0.6 : 1;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.textAlign = 'center';
  ctx.font = 'bold 52px Georgia, serif';
  ctx.fillStyle = '#ffd34d';
  ctx.strokeStyle = 'rgba(0,0,0,0.8)';
  ctx.lineWidth = 8;
  ctx.strokeText(b.text, VIEW_W / 2, VIEW_H / 2 - 40);
  ctx.fillText(b.text, VIEW_W / 2, VIEW_H / 2 - 40);
  if (b.sub) {
    ctx.font = '20px Georgia, serif';
    ctx.fillStyle = PALETTE.hudText;
    ctx.strokeText(b.sub, VIEW_W / 2, VIEW_H / 2);
    ctx.fillText(b.sub, VIEW_W / 2, VIEW_H / 2);
  }
  ctx.restore();
  ctx.textAlign = 'left';
}

/** Big centred screen with a title, body lines and a hint line. */
function bigScreen(ctx, title, titleColor, lines, hint) {
  ctx.fillStyle = 'rgba(8, 14, 10, 0.82)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = titleColor;
  ctx.font = 'bold 64px Georgia, serif';
  ctx.strokeStyle = 'rgba(0,0,0,0.8)';
  ctx.lineWidth = 8;
  ctx.strokeText(title, VIEW_W / 2, 210);
  ctx.fillText(title, VIEW_W / 2, 210);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = '20px Georgia, serif';
  let y = 280;
  for (const line of lines) {
    ctx.fillText(line, VIEW_W / 2, y);
    y += 34;
  }
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '17px Georgia, serif';
  ctx.fillText(hint, VIEW_W / 2, VIEW_H - 90);
  ctx.textAlign = 'left';
}

export function drawTitle(ctx, state) {
  bigScreen(ctx, 'EMBERWOOD', '#ffd34d', [
    'A lone forager. A lantern-lit pine forest. Winter closing in.',
    '',
    'Gather wood, stone and berries by day. Craft a campfire, a torch,',
    'walls and a spear. When night falls the wolves come — and only',
    'firelight holds them back. Survive until dawn of Day 3.',
    '',
    'WASD move · Click chop / mine / pick / attack · E interact · Space dodge-roll',
    'C craft · Q eat berry · F eat cooked meat · P pause · M mute',
  ], 'Press Enter or click to begin — your lantern is already lit.');
}

export function drawPause(ctx) {
  bigScreen(ctx, 'PAUSED', PALETTE.hudText, [
    'The forest waits. The fire does not — it keeps burning.',
    '',
    'P / Esc resume · M mute · R restart',
  ], '');
}

function statsLines(state) {
  const s = state.stats;
  return [
    `Days survived: ${state.day} · Wood chopped: ${s.chopped} · Stone mined: ${s.mined} · Berries picked: ${s.picked}`,
    `Built: ${s.crafted} · Wolves slain: ${s.wolvesSlain} · Meat cooked: ${s.meatCooked}`,
  ];
}

export function drawWin(ctx, state) {
  bigScreen(ctx, 'YOU SURVIVED', '#8fd97a', [
    'Dawn breaks on Day 3. The wolves are gone, the fire still burns,',
    'and Emberwood is yours — at least until next winter.',
    '',
    ...statsLines(state),
  ], 'Press R to play again · Enter for the title screen');
}

export function drawGameOver(ctx, state) {
  const cause = state.player.hp <= 0 && state.player.hunger <= 0
    ? 'Cold, hungry, and outnumbered — the forest keeps what it takes.'
    : state.player.hunger <= 0
      ? 'You starved in the pines. Berries grow in daylight — eat while you can.'
      : 'The wolves got you. Next time, keep the fire lit and the wall high.';
  bigScreen(ctx, 'THE FOREST KEEPS YOU', '#d64541', [
    cause,
    '',
    ...statsLines(state),
  ], 'Press R to try again · Enter for the title screen');
}
