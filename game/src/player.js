// EMBERWOOD — player.js
// The forager: movement, dodge-roll, and the swing that gathers and fights.

import {
  PLAYER_RADIUS, PLAYER_SPEED, PLAYER_MAX_HP, PLAYER_MAX_HUNGER,
  ROLL_SPEED, ROLL_SECONDS, ROLL_COOLDOWN, SWING_SECONDS,
} from './config.js';
import { clamp, dist } from './random.js';
import { blockedAt } from './world.js';
import { moveVector } from './input.js';

/** Fresh player at the spawn clearing. */
export function createPlayer(x, y) {
  return {
    x, y, r: PLAYER_RADIUS,
    hp: PLAYER_MAX_HP, hunger: PLAYER_MAX_HUNGER,
    face: 1, // -1 left, 1 right
    moving: false,
    walkPhase: 0,
    swing: 0, // seconds left of the current swing; 0 = not swinging
    swingKind: null, // 'gather' | 'attack'
    swingTarget: null,
    roll: 0, // seconds left of the dodge-roll
    rollCooldown: 0,
    rollDir: { x: 1, y: 0 },
    invuln: 0, // brief grace after being bitten
    hasTorch: false,
    hasSpear: false,
    torchLit: false,
    dead: false,
  };
}

/**
 * Move the player. Returns the move vector used (for the dodge-roll direction).
 * Walls, trunks and rocks block; the roll passes through nothing, it is just fast.
 */
export function updatePlayerMovement(player, world, input, dt) {
  const mv = moveVector(input);
  player.moving = mv.x !== 0 || mv.y !== 0;
  if (player.moving) {
    player.walkPhase += dt * 11;
    if (mv.x !== 0) player.face = mv.x > 0 ? 1 : -1;
  }
  if (player.rollCooldown > 0) player.rollCooldown -= dt;
  if (player.invuln > 0) player.invuln -= dt;

  if (player.roll > 0) {
    // Rolling: fast, in the direction the roll started, briefly untouchable.
    player.roll -= dt;
    tryMove(player, world, player.rollDir.x * ROLL_SPEED * dt, player.rollDir.y * ROLL_SPEED * dt);
    return mv;
  }

  const speed = PLAYER_SPEED;
  tryMove(player, world, mv.x * speed * dt, mv.y * speed * dt);
  return mv;
}

/** Start a dodge-roll in the current move direction (or facing direction). */
export function startRoll(player, mv) {
  if (player.roll > 0 || player.rollCooldown > 0 || player.swing > 0) return false;
  let dx = mv.x;
  let dy = mv.y;
  if (dx === 0 && dy === 0) {
    dx = player.face;
    dy = 0;
  }
  const len = Math.hypot(dx, dy) || 1;
  player.rollDir = { x: dx / len, y: dy / len };
  player.roll = ROLL_SECONDS;
  player.rollCooldown = ROLL_COOLDOWN;
  player.invuln = Math.max(player.invuln, ROLL_SECONDS + 0.08);
  return true;
}

/** Begin a swing (chop / mine / pick / attack). The hit lands mid-swing. */
export function startSwing(player, kind, target) {
  if (player.swing > 0 || player.roll > 0) return false;
  player.swing = SWING_SECONDS;
  player.swingKind = kind;
  player.swingTarget = target;
  player.swingHitDone = false;
  return true;
}

/** Advance the swing timer. Returns true on the frame the hit lands. */
export function tickSwing(player, dt) {
  if (player.swing <= 0) return false;
  const before = player.swing;
  player.swing -= dt;
  const hitAt = SWING_SECONDS * 0.55;
  if (before > hitAt && player.swing <= hitAt && !player.swingHitDone) {
    player.swingHitDone = true;
    return true;
  }
  if (player.swing <= 0) {
    player.swingKind = null;
    player.swingTarget = null;
  }
  return false;
}

/** Hurt the player (wolf bite, starvation). Returns true if it landed. */
export function hurtPlayer(player, dmg) {
  if (player.invuln > 0 || player.dead || player.roll > 0) return false;
  player.hp -= dmg;
  player.invuln = 0.6;
  if (player.hp <= 0) {
    player.hp = 0;
    player.dead = true;
  }
  return true;
}

/** Eat: returns the hunger restored, or 0 if the player is already full. */
export function eatFood(player, amount) {
  if (player.hunger >= PLAYER_MAX_HUNGER) return 0;
  const before = player.hunger;
  player.hunger = clamp(player.hunger + amount, 0, PLAYER_MAX_HUNGER);
  return player.hunger - before;
}

function tryMove(player, world, dx, dy) {
  const nx = player.x + dx;
  if (!blockedAt(world, nx, player.y, player.r)) player.x = nx;
  const ny = player.y + dy;
  if (!blockedAt(world, player.x, ny, player.r)) player.y = ny;
}

/** Is the player close enough to reach (wx, wy)? */
export function inReach(player, wx, wy, range) {
  return dist(player.x, player.y, wx, wy) <= range;
}
