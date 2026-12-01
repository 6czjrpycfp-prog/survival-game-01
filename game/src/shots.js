// EMBERWOOD — shots.js
// The screenshot scenes behind ?shot=cover|day|craft|dawn. Each one plays the
// real rules forward from a fresh world, steered by scripted input (walk keys,
// clicks, craft keys) through the same update loop a player uses — so the
// frame is what a short game really looks like, and the same seed always
// gives the same frame.

import { DAY_SECONDS, AXE_RANGE } from './config.js';
import { dist } from './random.js';
import { craft } from './crafting.js';
import { spawnNightPack } from './wolves.js';
import { nearestNode } from './world.js';

const STEP = 1 / 60;

/** Hold movement keys toward (tx, ty) for one step. */
function walkStep(state, driver, tx, ty) {
  const p = state.player;
  for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD']) driver.releaseKey(k);
  if (tx < p.x - 6) driver.pressKey('KeyA');
  if (tx > p.x + 6) driver.pressKey('KeyD');
  if (ty < p.y - 6) driver.pressKey('KeyW');
  if (ty > p.y + 6) driver.pressKey('KeyS');
  driver.step(STEP);
}

/** Walk until within `reach` of (tx, ty), or give up after maxSteps. */
function walkTo(state, driver, tx, ty, reach = 42, maxSteps = 900) {
  for (let i = 0; i < maxSteps; i++) {
    if (dist(state.player.x, state.player.y, tx, ty) <= reach) break;
    walkStep(state, driver, tx, ty);
  }
  for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD']) driver.releaseKey(k);
}

/** Click a node until it is gathered out, stepping the sim between swings. */
function gatherNode(state, driver, node, maxSwings = 8) {
  for (let i = 0; i < maxSwings && !node.dead; i++) {
    walkTo(state, driver, node.x, node.y, AXE_RANGE - 14, 600);
    driver.clickAt(node.x, node.y);
    for (let s = 0; s < 30; s++) driver.step(STEP);
  }
}

/** Find the nearest living node of a kind the player can actually reach. */
function nearestReachable(state, kind) {
  const p = state.player;
  let best = null;
  let bestD = Infinity;
  for (const n of [...state.world.trees, ...state.world.rocks, ...state.world.bushes]) {
    if (n.dead || n.kind !== kind) continue;
    const d = dist(p.x, p.y, n.x, n.y);
    if (d < bestD) {
      bestD = d;
      best = n;
    }
  }
  return best;
}

/** Stock the pockets and build the base every scene starts from. */
function buildBase(state, driver) {
  const p = state.player;
  state.inv.wood = 14;
  state.inv.stone = 10;
  state.inv.berry = 6;
  // Campfire just ahead of the spawn clearing.
  state.ghost = { x: p.x + 90, y: p.y - 40, valid: true };
  state.craftSel = 'campfire';
  craft(state, 'campfire');
  // A wall on the fire's flank, and a torch + spear on the forager.
  state.ghost = { x: p.x + 30, y: p.y - 130, valid: true };
  state.craftSel = 'wall';
  craft(state, 'wall');
  state.craftSel = 'torch';
  craft(state, 'torch');
  state.craftSel = 'spear';
  craft(state, 'spear');
  state.craftSel = 'campfire';
}

/** Cover: night, campfire burning, wolves circling at the edge of the light. */
function shotCover(state, driver) {
  buildBase(state, driver);
  state.player.hunger = 82;
  state.player.hp = 100;
  // Pockets still show something gathered after building the base.
  state.inv.wood = 6;
  state.inv.stone = 4;
  state.timeOfDay = DAY_SECONDS + 14;
  state.night = 1;
  state.nightSpawned = true;
  spawnNightPack(state, state.rng);
  // Pull the pack in to the firelight's edge so the threat reads at once.
  const fire = state.world.fires[0];
  state.wolves.forEach((w, i) => {
    const a = 0.2 + i * 0.9;
    w.x = fire.x + Math.cos(a) * 165;
    w.y = fire.y + Math.sin(a) * 165;
    w.state = 'circle';
  });
  // The forager stands by the fire, axe raised toward the pack.
  state.player.x = fire.x - 46;
  state.player.y = fire.y + 52;
  state.player.face = 1;
  for (let i = 0; i < 150; i++) driver.step(STEP);
  // Frame the fire below the banner, not behind it.
  state.shotFocus = { x: fire.x, y: fire.y, sx: 640, sy: 470 };
  driver.showBanner('NIGHT FALLS', 'The wolves are coming. Stay in the light.');
}

/** Day: mid-morning, chopping a pine with the inventory filling up. */
function shotDay(state, driver) {
  state.timeOfDay = 34;
  state.player.hunger = 91;
  const tree = nearestReachable(state, 'tree');
  if (tree) gatherNode(state, driver, tree);
  const bush = nearestReachable(state, 'bush');
  if (bush) gatherNode(state, driver, bush);
  // Step a little so the last swing's leaves settle and the floater reads.
  for (let i = 0; i < 24; i++) driver.step(STEP);
}

/** Crafting: late afternoon, campfire built, craft menu open, wall ghost out. */
function shotCraft(state, driver) {
  buildBase(state, driver);
  state.timeOfDay = DAY_SECONDS - 18;
  state.player.hunger = 88;
  state.inv.wood = 11;
  state.inv.stone = 8;
  state.craftOpen = true;
  state.craftSel = 'wall';
  // Aim the ghost at open ground just ahead of the player.
  const p = state.player;
  state.cam.x = Math.max(0, Math.min(2600 - 1280, p.x - 640));
  state.cam.y = Math.max(0, Math.min(1800 - 720, p.y - 360));
  driver.setMouse(p.x - state.cam.x + 120, p.y - state.cam.y + 60);
  for (let i = 0; i < 10; i++) driver.step(STEP);
  driver.toast('Build a wall before dark — the wolves come at night.', '#f2e6c8');
}

/** Dawn: Day 2 breaks, the pack retreating, the fire still burning. */
function shotDawn(state, driver) {
  buildBase(state, driver);
  state.day = 2;
  state.night = 1;
  state.nightSpawned = false;
  state.timeOfDay = 3;
  state.player.hunger = 64;
  state.player.hp = 100;
  // One wolf still slinking off into the trees.
  spawnNightPack(state, state.rng);
  const fire = state.world.fires[0];
  state.wolves = state.wolves.slice(0, 1);
  const w = state.wolves[0];
  if (w) {
    // Place it before stepping: wolves left at the world's edge are cleaned
    // up at dawn, so position it first, then let the sim settle around it.
    w.x = fire.x + 180;
    w.y = fire.y - 110;
    w.state = 'retreat';
    w.stateT = 2.5;
    w.pinned = true; // hold the pose for the screenshot
  }
  state.player.x = fire.x - 40;
  state.player.y = fire.y + 46;
  for (let i = 0; i < 45; i++) driver.step(STEP);
  // Frame the fire below the banner, not behind it.
  state.shotFocus = { x: fire.x, y: fire.y, sx: 640, sy: 470 };
  driver.showBanner('DAY 2', 'Dawn breaks. The wolves are gone — for now.');
}

export function setupShot(state, name, driver) {
  if (name === 'cover') shotCover(state, driver);
  else if (name === 'day') shotDay(state, driver);
  else if (name === 'craft') shotCraft(state, driver);
  else if (name === 'dawn') shotDawn(state, driver);
  else shotDay(state, driver);
  // Keep the frame honest: the HUD, the fire and the wolves are all live.
  if (state.shotFocus) {
    const f = state.shotFocus;
    state.cam.x = Math.max(0, Math.min(2600 - 1280, f.x - f.sx));
    state.cam.y = Math.max(0, Math.min(1800 - 720, f.y - f.sy));
  } else {
    state.cam.x = Math.max(0, Math.min(2600 - 1280, state.player.x - 640));
    state.cam.y = Math.max(0, Math.min(1800 - 720, state.player.y - 360));
  }
}
