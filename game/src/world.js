// EMBERWOOD — world.js
// The forest: seeded generation of trees, rocks and berry bushes, plus the things
// the player builds (campfires, walls) and the helpers that find and hit them.

import {
  WORLD_W, WORLD_H, TREE_HITS, ROCK_HITS, BUSH_HITS,
  WALL_W, WALL_H, WALL_HP, FIRE_FUEL_SECONDS,
} from './config.js';
import { mulberry32, randRange, randInt, dist } from './random.js';

/** Build a fresh forest from a seed. Clearings stay open around the spawn point. */
export function createWorld(seed) {
  const rng = mulberry32(seed);
  const world = {
    seed,
    trees: [],
    rocks: [],
    bushes: [],
    fires: [], // {x, y, fuel, lit, kind:'campfire'}
    walls: [], // {x, y, angle, hp}
    groundBlobs: [], // pre-rolled mottling for the ground
    flowers: [],
    spawn: { x: WORLD_W / 2, y: WORLD_H / 2 },
  };

  // Ground mottling: soft darker / paler patches so the grass is not flat.
  for (let i = 0; i < 220; i++) {
    world.groundBlobs.push({
      x: randRange(rng, 0, WORLD_W),
      y: randRange(rng, 0, WORLD_H),
      r: randRange(rng, 26, 90),
      shade: rng() < 0.5 ? 'dark' : 'pale',
      a: randRange(rng, 0.05, 0.13),
    });
  }
  for (let i = 0; i < 90; i++) {
    world.flowers.push({
      x: randRange(rng, 0, WORLD_W),
      y: randRange(rng, 0, WORLD_H),
      kind: rng() < 0.6 ? 'mushroom' : 'flower',
      c: ['#d96a7a', '#e8c85a', '#e8eef2'][randInt(rng, 0, 2)],
    });
  }

  const farFromSpawn = (x, y, r) => dist(x, y, world.spawn.x, world.spawn.y) > r;
  const scatter = (list, count, minGap, make) => {
    let placed = 0;
    let tries = 0;
    while (placed < count && tries < count * 30) {
      tries++;
      const x = randRange(rng, 60, WORLD_W - 60);
      const y = randRange(rng, 60, WORLD_H - 60);
      if (!farFromSpawn(x, y, 170)) continue;
      if (list.some((o) => dist(o.x, o.y, x, y) < minGap)) continue;
      list.push(make(x, y, rng));
      placed++;
    }
  };

  scatter(world.trees, 150, 52, (x, y, r) => ({
    kind: 'tree', x, y, r: 16,
    hp: TREE_HITS, maxHp: TREE_HITS,
    h: randRange(r, 74, 116), lean: randRange(r, -0.06, 0.06),
    snow: r() < 0.75, shake: 0, dead: false,
  }));
  scatter(world.rocks, 46, 70, (x, y, r) => ({
    kind: 'rock', x, y, r: randRange(r, 15, 22),
    hp: ROCK_HITS, maxHp: ROCK_HITS,
    grey: randRange(r, 0.75, 1.05), shake: 0, dead: false,
  }));
  scatter(world.bushes, 42, 60, (x, y, r) => ({
    kind: 'bush', x, y, r: 17,
    hp: BUSH_HITS, maxHp: BUSH_HITS,
    berries: randInt(r, 2, 4), shake: 0, dead: false,
  }));

  return world;
}

/** All resource nodes (trees, rocks, bushes) in one list, alive ones first. */
export function allNodes(world) {
  return [...world.trees, ...world.rocks, ...world.bushes];
}

/** Nearest living node of any kind within maxDist of (x, y), or null. */
export function nearestNode(world, x, y, maxDist) {
  let best = null;
  let bestD = maxDist;
  for (const n of allNodes(world)) {
    if (n.dead) continue;
    const d = dist(x, y, n.x, n.y) - n.r;
    if (d < bestD) {
      bestD = d;
      best = n;
    }
  }
  return best;
}

/** Nearest lit campfire within maxDist, or null. */
export function nearestLitFire(world, x, y, maxDist) {
  let best = null;
  let bestD = maxDist;
  for (const f of world.fires) {
    if (!f.lit) continue;
    const d = dist(x, y, f.x, f.y);
    if (d < bestD) {
      bestD = d;
      best = f;
    }
  }
  return best;
}

/** Is (x, y) blocked by a tree trunk, rock, wall or the world's edge? */
export function blockedAt(world, x, y, radius) {
  if (x < radius + 8 || x > WORLD_W - radius - 8 || y < radius + 8 || y > WORLD_H - radius - 8) return true;
  for (const t of world.trees) {
    if (!t.dead && dist(x, y, t.x, t.y) < radius + 9) return true;
  }
  for (const r of world.rocks) {
    if (!r.dead && dist(x, y, r.x, r.y) < radius + r.r * 0.7) return true;
  }
  for (const w of world.walls) {
    const dx = Math.abs(x - w.x);
    const dy = Math.abs(y - w.y);
    const hw = (w.angle === 0 ? WALL_W : WALL_H) / 2;
    const hh = (w.angle === 0 ? WALL_H : WALL_W) / 2;
    if (dx < hw + radius * 0.6 && dy < hh + radius * 0.6) return true;
  }
  return false;
}

/** Place a campfire. Returns the fire object. */
export function buildCampfire(world, x, y) {
  const fire = { x, y, fuel: FIRE_FUEL_SECONDS, lit: true, kind: 'campfire', flicker: 0 };
  world.fires.push(fire);
  return fire;
}

/** Place a wooden wall, horizontal (angle 0) or vertical (angle 1). */
export function buildWall(world, x, y, angle) {
  const wall = { x, y, angle, hp: WALL_HP, maxHp: WALL_HP };
  world.walls.push(wall);
  return wall;
}

/** Tick fires: fuel burns down, unlit fires stay cold. Returns nothing. */
export function updateFires(world, dt) {
  for (const f of world.fires) {
    if (!f.lit) continue;
    f.fuel -= dt;
    f.flicker += dt;
    if (f.fuel <= 0) {
      f.fuel = 0;
      f.lit = false;
    }
  }
}

/** A node has been felled/mined/stripped: mark dead, keep it for the stump. */
export function killNode(node) {
  node.dead = true;
  node.hp = 0;
}
