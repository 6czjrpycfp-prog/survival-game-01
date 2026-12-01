// EMBERWOOD — wolves.js
// The night's threat: wolves spawn at dark, stalk the forager, and keep their
// distance from firelight — until hunger (or a dead fire) lets them close in.

import {
  WOLF_RADIUS, WOLF_HP, WOLF_SPEED, WOLF_LUNGE_SPEED,
  WOLF_BITE_DAMAGE, WOLF_BITE_COOLDOWN, WOLF_SPAWN_PER_NIGHT,
  WOLF_MEAT_DROPS, FIRE_KEEPOUT_RADIUS, FIRE_LIGHT_RADIUS,
  WORLD_W, WORLD_H, DAY_SECONDS,
} from './config.js';
import { dist, randRange, clamp } from './random.js';
import { nearestLitFire, blockedAt } from './world.js';
import { hurtPlayer } from './player.js';

/** How many wolves a night brings: 2 on night 1, one more each night after. */
export function wolvesForNight(night) {
  return WOLF_SPAWN_PER_NIGHT + Math.max(0, night - 1);
}

/** Spawn one wolf at the world's edge, on the side nearest the player. */
export function spawnWolf(state, rng) {
  const p = state.player;
  const side = Math.floor(rng() * 4);
  let x;
  let y;
  if (side === 0) { x = randRange(rng, 100, WORLD_W - 100); y = 80; }
  else if (side === 1) { x = randRange(rng, 100, WORLD_W - 100); y = WORLD_H - 80; }
  else if (side === 2) { x = 80; y = randRange(rng, 100, WORLD_H - 100); }
  else { x = WORLD_W - 80; y = randRange(rng, 100, WORLD_H - 100); }
  // Never spawn on top of the player.
  if (dist(x, y, p.x, p.y) < 500) {
    x = clamp(WORLD_W - x, 80, WORLD_W - 80);
    y = clamp(WORLD_H - y, 80, WORLD_H - 80);
  }
  const wolf = {
    x, y, r: WOLF_RADIUS,
    kind: 'wolf',
    hp: WOLF_HP, maxHp: WOLF_HP,
    state: 'stalk', // stalk | lunge | circle | retreat
    stateT: randRange(rng, 0, 1.5),
    biteCooldown: 0,
    face: x < p.x ? 1 : -1,
    walkPhase: rng() * 6,
    growlT: randRange(rng, 2, 8),
    stuck: 0,
    sideT: 0,
    sideDir: 1,
    dead: false,
  };
  state.wolves.push(wolf);
  return wolf;
}

/** Spawn the night's pack (only once per night — the caller guards that). */
export function spawnNightPack(state, rng) {
  const count = wolvesForNight(state.night);
  for (let i = 0; i < count; i++) spawnWolf(state, rng);
}

/**
 * One wolf's brain. Wolves stalk, then lunge when close; a lit fire holds them
 * at the edge of its glow, where they circle and snarl. A wolf whose fire goes
 * out, or whose prey is far from any fire, closes in to bite.
 */
export function updateWolf(state, wolf, dt, rng) {
  const p = state.player;
  if (wolf.dead || p.dead) return;
  if (wolf.pinned) {
    // Screenshot scenes pin a wolf in place so it holds its pose.
    wolf.walkPhase += dt * 2;
    return;
  }
  wolf.stateT -= dt;
  wolf.biteCooldown -= dt;
  wolf.growlT -= dt;
  if (wolf.growlT <= 0) {
    wolf.growlT = randRange(rng, 5, 11);
    state.events.push({ type: 'growl', x: wolf.x, y: wolf.y });
  }

  const dPlayer = dist(wolf.x, wolf.y, p.x, p.y);
  const isNight = state.timeOfDay >= DAY_SECONDS;
  if (!isNight && wolf.state !== 'retreat') {
    wolf.state = 'retreat';
    wolf.stateT = 2.5;
  }
  const fire = nearestLitFire(state.world, wolf.x, wolf.y, FIRE_LIGHT_RADIUS + 60);
  const fireDist = fire ? dist(wolf.x, wolf.y, fire.x, fire.y) : Infinity;
  const playerNearFire = fire && dist(p.x, p.y, fire.x, fire.y) < FIRE_KEEPOUT_RADIUS;
  const heldByFire = fire && fireDist < FIRE_KEEPOUT_RADIUS && playerNearFire;

  let speed = WOLF_SPEED;
  let tx = p.x;
  let ty = p.y;

  if (wolf.state === 'retreat') {
    // Dawn or a torch in the face: run for the treeline.
    tx = wolf.x + (wolf.x - p.x);
    ty = wolf.y + (wolf.y - p.y);
    speed = WOLF_SPEED * 1.5;
    if (wolf.stateT <= 0) wolf.state = 'stalk';
  } else if (heldByFire) {
    // Circle the firelight, waiting for the fire to die or the prey to stray.
    wolf.state = 'circle';
    const ang = Math.atan2(wolf.y - fire.y, wolf.x - fire.x) + dt * 0.55;
    tx = fire.x + Math.cos(ang) * (FIRE_KEEPOUT_RADIUS + 18);
    ty = fire.y + Math.sin(ang) * (FIRE_KEEPOUT_RADIUS + 18);
    speed = WOLF_SPEED * 0.85;
  } else if (dPlayer < 90 && wolf.biteCooldown <= 0 && wolf.state !== 'lunge') {
    wolf.state = 'lunge';
    wolf.stateT = 0.45;
  } else if (wolf.state === 'lunge') {
    speed = WOLF_LUNGE_SPEED;
    if (wolf.stateT <= 0) {
      wolf.state = 'stalk';
      wolf.stateT = randRange(rng, 0.4, 1.1);
    }
  } else {
    wolf.state = 'stalk';
    // Stalk with a little weave so the pack does not walk in a straight line.
    const weave = Math.sin(state.elapsed * 1.7 + wolf.walkPhase) * 0.5;
    const ang = Math.atan2(p.y - wolf.y, p.x - wolf.x) + weave * 0.35;
    tx = wolf.x + Math.cos(ang) * 100;
    ty = wolf.y + Math.sin(ang) * 100;
  }

  const ox = wolf.x;
  const oy = wolf.y;
  let ang = Math.atan2(ty - wolf.y, tx - wolf.x);
  if (wolf.sideT > 0) {
    // Sidestepping around a trunk that blocked the last approach.
    wolf.sideT -= dt;
    ang += wolf.sideDir * 1.15;
  }
  const step = speed * dt;
  const nx = wolf.x + Math.cos(ang) * step;
  const ny = wolf.y + Math.sin(ang) * step;
  if (!blockedAt(state.world, nx, wolf.y, wolf.r)) wolf.x = nx;
  if (!blockedAt(state.world, wolf.x, ny, wolf.r)) wolf.y = ny;
  wolf.face = Math.cos(ang) >= 0 ? 1 : -1;
  wolf.walkPhase += dt * 9;

  // Stuck against a trunk: pick a side and step around it for a moment.
  if (wolf.state === 'stalk' || wolf.state === 'lunge') {
    if (dist(wolf.x, wolf.y, ox, oy) < 0.4) {
      wolf.stuck += dt;
      if (wolf.stuck > 0.4) {
        wolf.stuck = 0;
        wolf.sideDir = rng() < 0.5 ? 1 : -1;
        wolf.sideT = 0.7;
      }
    } else {
      wolf.stuck = 0;
    }
  }

  // Bite: close, cooldown ready, and the player is not rolling away.
  if (dPlayer < wolf.r + p.r + 6 && wolf.biteCooldown <= 0) {
    if (hurtPlayer(p, WOLF_BITE_DAMAGE)) {
      wolf.biteCooldown = WOLF_BITE_COOLDOWN;
      wolf.state = 'stalk';
      wolf.stateT = 0.8;
      state.events.push({ type: 'bite', x: p.x, y: p.y });
      state.shake = Math.max(state.shake, 7);
    }
  }
}

/** Damage a wolf. Returns true if the hit killed it. */
export function hurtWolf(state, wolf, dmg) {
  wolf.hp -= dmg;
  if (wolf.hp <= 0) {
    wolf.hp = 0;
    wolf.dead = true;
    state.stats.wolvesSlain += 1;
    // A slain wolf drops raw meat where it fell.
    for (let i = 0; i < WOLF_MEAT_DROPS; i++) {
      state.drops.push({
        kind: 'meat', x: wolf.x + (i - 0.5) * 26, y: wolf.y + 14,
        r: 9, t: 0,
      });
    }
    state.events.push({ type: 'wolfdown', x: wolf.x, y: wolf.y });
    return true;
  }
  // A hurt wolf backs off a step and snarls.
  wolf.state = 'stalk';
  wolf.stateT = 0.5;
  return false;
}

/** At dawn the pack gives up and melts back into the trees. */
export function retreatPack(state) {
  for (const w of state.wolves) {
    if (!w.dead) {
      w.state = 'retreat';
      w.stateT = 2.5;
    }
  }
}
