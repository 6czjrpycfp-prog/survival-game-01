// EMBERWOOD — crafting.js
// Recipes: what each craftable costs, whether the player can afford it, and
// what placing it does. One resource spent to save another is the whole game.

import { RECIPES, FIRE_REFUEL_WOOD, FIRE_REFUEL_SECONDS, WALL_W, WALL_H } from './config.js';
import { buildCampfire, buildWall, nearestLitFire } from './world.js';
import { dist } from './random.js';

/** The recipe for an id, or null. */
export function recipeById(id) {
  return RECIPES.find((r) => r.id === id) || null;
}

/** Can the inventory afford this recipe? Returns the missing resource name or null. */
export function missingCost(inv, recipe) {
  for (const [res, n] of Object.entries(recipe.cost)) {
    if ((inv[res] || 0) < n) return res;
  }
  return null;
}

/** True when the player can afford the recipe right now. */
export function canCraft(inv, recipe) {
  return missingCost(inv, recipe) === null;
}

/** Pay a recipe's cost out of the inventory. */
export function payCost(inv, recipe) {
  for (const [res, n] of Object.entries(recipe.cost)) inv[res] -= n;
}

/**
 * Craft a recipe. Campfire and wall are placed in the world (at the ghost spot
 * the player is aiming at); torch and spear go straight onto the player.
 * Returns a message for the HUD, or null when it cannot be done.
 */
export function craft(state, recipeId) {
  const recipe = recipeById(recipeId);
  if (!recipe) return null;
  const missing = missingCost(state.inv, recipe);
  if (missing) return `Need more ${missing} for ${recipe.name}.`;
  const p = state.player;

  if (recipeId === 'campfire') {
    const spot = state.ghost;
    if (!spot || !spot.valid) return 'No room for a campfire there — aim at open ground.';
    payCost(state.inv, recipe);
    buildCampfire(state.world, spot.x, spot.y);
    state.stats.crafted += 1;
    state.events.push({ type: 'craft', x: spot.x, y: spot.y });
    return 'Campfire built — its light holds the wolves back.';
  }
  if (recipeId === 'wall') {
    const spot = state.ghost;
    if (!spot || !spot.valid) return 'No room for a wall there — aim at open ground.';
    payCost(state.inv, recipe);
    buildWall(state.world, spot.x, spot.y, state.ghostAngle || 0);
    state.stats.crafted += 1;
    state.events.push({ type: 'craft', x: spot.x, y: spot.y });
    return 'Wall raised. Wolves must go around it.';
  }
  if (recipeId === 'torch') {
    if (p.hasTorch) return 'You already carry a torch.';
    payCost(state.inv, recipe);
    p.hasTorch = true;
    p.torchLit = true;
    state.stats.crafted += 1;
    state.events.push({ type: 'craft', x: p.x, y: p.y - 20 });
    return 'Torch lit — carry the fire with you.';
  }
  if (recipeId === 'spear') {
    if (p.hasSpear) return 'You already carry a spear.';
    payCost(state.inv, recipe);
    p.hasSpear = true;
    state.stats.crafted += 1;
    state.events.push({ type: 'craft', x: p.x, y: p.y - 20 });
    return 'Spear ready — longer reach, harder hits.';
  }
  return null;
}

/** Is the ghost spot (where a campfire/wall would land) free and in reach? */
export function ghostSpotValid(world, x, y, kind) {
  const hw = kind === 'wall' ? WALL_W / 2 : 34;
  const hh = kind === 'wall' ? WALL_H / 2 : 34;
  if (x < hw + 20 || x > 2600 - hw - 20 || y < hh + 20 || y > 1800 - hh - 20) return false;
  for (const t of world.trees) {
    if (!t.dead && dist(x, y, t.x, t.y) < hw + 12) return false;
  }
  for (const r of world.rocks) {
    if (!r.dead && dist(x, y, r.x, r.y) < hw + r.r * 0.5) return false;
  }
  for (const f of world.fires) {
    if (dist(x, y, f.x, f.y) < 70) return false;
  }
  for (const w of world.walls) {
    if (Math.abs(x - w.x) < WALL_W && Math.abs(y - w.y) < WALL_H + 10) return false;
  }
  return true;
}

/** Feed a lit campfire wood to keep it burning. Returns a message or null. */
export function refuelFire(state) {
  const p = state.player;
  const fire = nearestLitFire(state.world, p.x, p.y, 90);
  if (!fire) return null;
  if (state.inv.wood < FIRE_REFUEL_WOOD) return 'Need 2 wood to feed the fire.';
  state.inv.wood -= FIRE_REFUEL_WOOD;
  fire.fuel += FIRE_REFUEL_SECONDS;
  state.events.push({ type: 'refuel', x: fire.x, y: fire.y });
  return 'You feed the fire. It burns brighter.';
}

/** Cook raw meat at a lit campfire. Returns a message or null. */
export function cookMeat(state) {
  const p = state.player;
  const fire = nearestLitFire(state.world, p.x, p.y, 90);
  if (!fire) return null;
  if (state.inv.meat <= 0) return null;
  state.inv.meat -= 1;
  state.inv.cooked += 1;
  state.stats.meatCooked += 1;
  state.events.push({ type: 'cook', x: fire.x, y: fire.y - 10 });
  return 'Meat roasts over the fire. Smells like survival.';
}
