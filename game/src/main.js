// EMBERWOOD — main.js
// The game itself: state, the 60 Hz loop, the day/night rhythm, and every
// interaction (gather, craft, cook, eat, fight). Screens: title, play, pause,
// win, game over. ?shot=<name> runs a scripted scene for screenshots.

import {
  VIEW_W, VIEW_H, WORLD_W, WORLD_H, DAY_SECONDS, DAY_LENGTH, WIN_DAY,
  AXE_RANGE, SPEAR_RANGE, AXE_DAMAGE, SPEAR_DAMAGE,
  TREE_WOOD, ROCK_STONE, BUSH_BERRIES, BERRY_HUNGER, COOKED_HUNGER, RAW_HUNGER,
  HUNGER_DRAIN_PER_SEC, STARVE_DAMAGE_PER_SEC, REGEN_NEAR_FIRE_PER_SEC,
  REGEN_HUNGER_FLOOR, FIRE_FUEL_SECONDS,
} from './config.js';
import { createWorld, nearestNode, nearestLitFire, updateFires, killNode } from './world.js';
import {
  createPlayer, updatePlayerMovement, startRoll, startSwing, tickSwing,
  hurtPlayer, eatFood, inReach,
} from './player.js';
import { spawnNightPack, updateWolf, hurtWolf, retreatPack } from './wolves.js';
import { craft, refuelFire, cookMeat, ghostSpotValid, recipeById } from './crafting.js';
import { createInput, keyDown, keyPressed, moveVector, endFrame } from './input.js';
import { drawScene, cameraFor, nightFactor } from './render.js';
import { drawHud, drawTitle, drawPause, drawWin, drawGameOver } from './hud.js';
import { burst, floater, updateParticles } from './particles.js';
import { sfx, unlockAudio, setMuted, isMuted, setFireCrackle } from './audio.js';
import { setupShot } from './shots.js';
import { mulberry32, clamp, dist, randRange } from './random.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const SEED = parseInt(params.get('seed') || '7', 10);

/** A fresh run: world, player, empty pockets, morning of Day 1. */
export function createState(seed) {
  const world = createWorld(seed);
  const rng = mulberry32(seed ^ 0x9e3779b9);
  const state = {
    seed,
    rng,
    world,
    player: createPlayer(world.spawn.x, world.spawn.y),
    wolves: [],
    drops: [],
    particles: [],
    floaters: [],
    snow: [],
    messages: [],
    events: [],
    inv: { wood: 0, stone: 0, berry: 0, meat: 0, cooked: 0 },
    stats: { chopped: 0, mined: 0, picked: 0, crafted: 0, wolvesSlain: 0, meatCooked: 0 },
    screen: 'title',
    day: 1,
    night: 0, // nights survived so far
    timeOfDay: 6, // morning: a few seconds after dawn
    elapsed: 0,
    nightSpawned: false,
    cam: { x: 0, y: 0 },
    craftOpen: false,
    craftSel: 'campfire',
    ghost: null,
    ghostAngle: 0,
    banner: null,
    shake: 0,
    lastFarMsg: -10,
    muted: false,
  };
  for (let i = 0; i < 130; i++) {
    state.snow.push({
      x: world.spawn.x + randRange(rng, -700, 700),
      y: world.spawn.y + randRange(rng, -500, 500),
      r: randRange(rng, 1, 2.6),
      fall: randRange(rng, 22, 55),
      drift: randRange(rng, -12, 12),
      phase: randRange(rng, 0, Math.PI * 2),
    });
  }
  state.cam = cameraFor(state.player);
  return state;
}

let state = createState(SEED);
const input = createInput(canvas);

function toast(text, color) {
  state.messages.push({ text, color: color || '#f2e6c8', t: state.elapsed });
  if (state.messages.length > 4) state.messages.shift();
}

function showBanner(text, sub) {
  state.banner = { text, sub: sub || '', t: state.elapsed };
}

/** Drain the event queue into sounds and particles. */
function drainEvents() {
  for (const e of state.events) {
    if (e.type === 'growl') sfx.growl();
    else if (e.type === 'bite') { sfx.bite(); burst(state.particles, e.x, e.y - 10, { n: 12, colors: ['#d64541', '#a33d2e'], speed: 140 }); }
    else if (e.type === 'wolfdown') { sfx.wolfDown(); burst(state.particles, e.x, e.y, { n: 16, colors: ['#7d838c', '#ffd34d'], speed: 160 }); }
    else if (e.type === 'craft') { sfx.craft(); burst(state.particles, e.x, e.y, { n: 14, colors: ['#ffd34d', '#ff8a2a', '#e8c85a'], speed: 110, up: 60 }); }
    else if (e.type === 'refuel') { sfx.fireIgnite(); burst(state.particles, e.x, e.y - 10, { n: 12, colors: ['#ffd34d', '#ff8a2a'], speed: 90, up: 80 }); }
    else if (e.type === 'cook') { sfx.pickup(); burst(state.particles, e.x, e.y, { n: 8, colors: ['#e08a2e', '#ffd34d'], speed: 70, up: 50 }); }
  }
  state.events.length = 0;
}

/** The swing's hit lands: damage a node or a wolf. */
function resolveSwingHit() {
  const p = state.player;
  const target = p.swingTarget;
  if (!target || target.dead) return;
  if (target.kind === 'wolf') {
    const dmg = p.hasSpear ? SPEAR_DAMAGE : AXE_DAMAGE;
    const killed = hurtWolf(state, target, dmg);
    burst(state.particles, target.x, target.y - 8, { n: 10, colors: ['#d64541', '#ffd34d'], speed: 150 });
    floater(state.floaters, target.x, target.y - 30, `-${dmg}`, '#ffb0a0');
    if (!killed) sfx.chop();
    return;
  }
  // A resource node.
  target.hp -= 1;
  target.shake = 0.35;
  if (target.kind === 'tree') {
    sfx.chop();
    burst(state.particles, target.x, target.y - 40, { n: 8, colors: ['#7ba75e', '#4d7a3d', '#a8763e'], speed: 90, grav: 300 });
  } else if (target.kind === 'rock') {
    sfx.rockHit();
    burst(state.particles, target.x, target.y - 10, { n: 8, colors: ['#9aa0a6', '#5c5f63'], speed: 110, grav: 320 });
  } else {
    sfx.pick();
    burst(state.particles, target.x, target.y - 8, { n: 8, colors: ['#c93a4d', '#d96a7a'], speed: 80, grav: 200 });
  }
  if (target.hp > 0) return;
  killNode(target);
  if (target.kind === 'tree') {
    state.inv.wood += TREE_WOOD;
    state.stats.chopped += 1;
    floater(state.floaters, target.x, target.y - 50, `+${TREE_WOOD} Wood`, '#e8c85a');
    sfx.pickup();
  } else if (target.kind === 'rock') {
    state.inv.stone += ROCK_STONE;
    state.stats.mined += 1;
    floater(state.floaters, target.x, target.y - 30, `+${ROCK_STONE} Stone`, '#cfd3d6');
    sfx.pickup();
  } else {
    const n = target.berries;
    state.inv.berry += n;
    state.stats.picked += 1;
    floater(state.floaters, target.x, target.y - 30, `+${n} Berries`, '#ff8fa0');
    sfx.pickup();
  }
}

/** What a click at world coords (wx, wy) does: fight or gather. */
function handleClick(wx, wy) {
  const p = state.player;
  const range = p.hasSpear ? SPEAR_RANGE : AXE_RANGE;
  // A wolf near the click, within reach: attack it.
  let wolf = null;
  let wolfD = 55;
  for (const w of state.wolves) {
    if (w.dead) continue;
    const d = dist(wx, wy, w.x, w.y);
    if (d < wolfD && inReach(p, w.x, w.y, range)) {
      wolfD = d;
      wolf = w;
    }
  }
  if (wolf) {
    if (startSwing(p, 'attack', wolf)) {
      p.face = wolf.x >= p.x ? 1 : -1;
    }
    return;
  }
  // A resource node near the click, within reach: gather it.
  let node = null;
  let nodeD = 60;
  for (const n of [...state.world.trees, ...state.world.rocks, ...state.world.bushes]) {
    if (n.dead) continue;
    const d = dist(wx, wy, n.x, n.y);
    if (d < nodeD && inReach(p, n.x, n.y, range)) {
      nodeD = d;
      node = n;
    }
  }
  if (node) {
    if (startSwing(p, 'gather', node)) {
      p.face = node.x >= p.x ? 1 : -1;
    }
    return;
  }
  // Something clicked, but out of reach: say so (throttled).
  const near = nearestNode(state.world, wx, wy, 60);
  const nearWolf = state.wolves.find((w) => !w.dead && dist(wx, wy, w.x, w.y) < 55);
  if ((near || nearWolf) && state.elapsed - state.lastFarMsg > 1.5) {
    state.lastFarMsg = state.elapsed;
    toast('Too far away — move closer.', '#b8a67e');
  }
}

/** E: pick up a drop, cook meat, or feed / relight the campfire. */
function handleInteract() {
  const p = state.player;
  // Pick up meat (or anything dropped) nearby.
  for (let i = 0; i < state.drops.length; i++) {
    const d = state.drops[i];
    if (dist(p.x, p.y, d.x, d.y) < 60) {
      state.drops.splice(i, 1);
      if (d.kind === 'meat') {
        state.inv.meat += 1;
        floater(state.floaters, p.x, p.y - 30, '+1 Raw Meat', '#e8a090');
        toast('Raw meat — cook it at a campfire (E).', '#f2e6c8');
      }
      sfx.pickup();
      return;
    }
  }
  // Campfire: cook first, then feed or relight.
  const fire = nearestLitFire(state.world, p.x, p.y, 95);
  const cold = state.world.fires.find((f) => !f.lit && dist(p.x, p.y, f.x, f.y) < 95);
  if (fire && state.inv.meat > 0) {
    const msg = cookMeat(state);
    if (msg) toast(msg, '#8fd97a');
    return;
  }
  if (cold) {
    if (state.inv.wood >= 2) {
      state.inv.wood -= 2;
      cold.lit = true;
      cold.fuel = FIRE_FUEL_SECONDS;
      sfx.fireIgnite();
      toast('The campfire catches again.', '#8fd97a');
    } else {
      toast('Need 2 wood to relight the fire.', '#ffb0a0');
      sfx.denied();
    }
    return;
  }
  if (fire) {
    const msg = refuelFire(state);
    if (msg) toast(msg, msg.startsWith('Need') ? '#ffb0a0' : '#8fd97a');
  }
}

/** Keep the placement ghost glued to the mouse (or ahead of the player). */
function updateGhost() {
  const p = state.player;
  if (!state.craftOpen || (state.craftSel !== 'campfire' && state.craftSel !== 'wall')) {
    state.ghost = null;
    return;
  }
  // Mouse world position, pulled back inside 150 px of the player.
  const wx = input.mouseX + state.cam.x;
  const wy = input.mouseY + state.cam.y;
  const d = dist(p.x, p.y, wx, wy);
  const maxD = 150;
  let gx = wx;
  let gy = wy;
  if (d > maxD) {
    gx = p.x + ((wx - p.x) / d) * maxD;
    gy = p.y + ((wy - p.y) / d) * maxD;
  }
  state.ghost = { x: gx, y: gy, valid: ghostSpotValid(state.world, gx, gy, state.craftSel) };
}

function updatePlay(dt) {
  const p = state.player;
  state.elapsed += dt;

  // --- The clock: day rolls over, night falls, dawn breaks. ---
  const wasNight = state.timeOfDay >= DAY_SECONDS;
  state.timeOfDay += dt;
  if (state.timeOfDay >= DAY_LENGTH) {
    state.timeOfDay -= DAY_LENGTH;
    state.day += 1;
    state.nightSpawned = false;
    if (state.day >= WIN_DAY) {
      state.screen = 'win';
      sfx.win();
      setFireCrackle(false);
      return;
    }
    showBanner(`DAY ${state.day}`, 'Dawn breaks. The wolves are gone — for now.');
    sfx.dawn();
    retreatPack(state);
  }
  const isNight = state.timeOfDay >= DAY_SECONDS;
  if (isNight && !wasNight && !state.nightSpawned) {
    state.nightSpawned = true;
    state.night += 1;
    showBanner('NIGHT FALLS', 'The wolves are coming. Stay in the light.');
    sfx.howl();
    spawnNightPack(state, state.rng);
  }

  // --- Hunger, starvation, and the fire's warmth. ---
  p.hunger = clamp(p.hunger - HUNGER_DRAIN_PER_SEC * dt, 0, 100);
  if (p.hunger <= 0) {
    // Starvation is steady attrition, not a hit: it ignores bite invulnerability.
    p.hp -= STARVE_DAMAGE_PER_SEC * dt;
    if (p.hp <= 0) {
      p.hp = 0;
      p.dead = true;
    }
  } else if (p.hunger > REGEN_HUNGER_FLOOR) {
    const fire = nearestLitFire(state.world, p.x, p.y, 130);
    if (fire && p.hp > 0) p.hp = clamp(p.hp + REGEN_NEAR_FIRE_PER_SEC * dt, 0, 100);
  }
  if (p.dead) {
    state.screen = 'over';
    sfx.lose();
    setFireCrackle(false);
    return;
  }

  // --- Movement, roll, swing. ---
  const mv = updatePlayerMovement(p, state.world, input, dt);
  if (keyPressed(input, 'Space')) {
    if (startRoll(p, mv)) sfx.roll();
  }
  if (tickSwing(p, dt)) resolveSwingHit();

  // --- Clicks and keys. ---
  for (const c of input.clicks) {
    // A click on the craft panel (screen coords) picks a recipe.
    if (state.craftOpen) {
      const px = VIEW_W - 380 - 14;
      const py = 100;
      if (c.x >= px && c.x <= px + 380 && c.y >= py + 58 && c.y <= py + 58 + 4 * 62) {
        const idx = Math.floor((c.y - (py + 58)) / 62);
        const recipe = recipeById(['campfire', 'torch', 'wall', 'spear'][idx]);
        if (recipe) {
          state.craftSel = recipe.id;
          const msg = craft(state, recipe.id);
          if (msg) {
            const bad = msg.startsWith('Need') || msg.startsWith('No room') || msg.startsWith('You already');
            toast(msg, bad ? '#ffb0a0' : '#8fd97a');
            if (bad) sfx.denied();
          }
          continue;
        }
      }
    }
    handleClick(c.x + state.cam.x, c.y + state.cam.y);
  }
  if (keyPressed(input, 'KeyE')) handleInteract();
  if (keyPressed(input, 'KeyC')) {
    state.craftOpen = !state.craftOpen;
    if (state.craftOpen) state.craftSel = 'campfire';
    sfx.click();
  }
  if (keyPressed(input, 'Digit1') || keyPressed(input, 'Numpad1')) tryCraftKey('campfire');
  if (keyPressed(input, 'Digit2') || keyPressed(input, 'Numpad2')) tryCraftKey('torch');
  if (keyPressed(input, 'Digit3') || keyPressed(input, 'Numpad3')) tryCraftKey('wall');
  if (keyPressed(input, 'Digit4') || keyPressed(input, 'Numpad4')) tryCraftKey('spear');
  if (keyPressed(input, 'KeyQ')) {
    if (state.inv.berry > 0) {
      const got = eatFood(p, BERRY_HUNGER);
      if (got > 0) {
        state.inv.berry -= 1;
        floater(state.floaters, p.x, p.y - 30, `+${Math.round(got)} Hunger`, '#ff8fa0');
        sfx.eat();
      }
    } else {
      toast('No berries — pick a bush (click it).', '#b8a67e');
    }
  }
  if (keyPressed(input, 'KeyF')) {
    if (state.inv.cooked > 0) {
      const got = eatFood(p, COOKED_HUNGER);
      if (got > 0) {
        state.inv.cooked -= 1;
        floater(state.floaters, p.x, p.y - 30, `+${Math.round(got)} Hunger`, '#e08a2e');
        sfx.eat();
      }
    } else if (state.inv.meat > 0) {
      toast('That meat is raw — cook it at a campfire (E).', '#b8a67e');
    } else {
      toast('No cooked meat. Wolves drop meat at night.', '#b8a67e');
    }
  }
  if (input.wheel !== 0) {
    state.ghostAngle = state.ghostAngle === 0 ? 1 : 0;
  }
  updateGhost();

  // --- Wolves, fires, drops, snow, particles. ---
  for (const w of state.wolves) updateWolf(state, w, dt, state.rng);
  // Dead wolves leave at once (their drops and burst are already out); wolves
  // that fled far away at dawn melt back into the trees.
  state.wolves = state.wolves.filter((w) => {
    if (w.dead) return false;
    if (state.timeOfDay < DAY_SECONDS && dist(w.x, w.y, p.x, p.y) > 900) return false;
    return true;
  });
  updateFires(state.world, dt);
  for (const d of state.drops) d.t += dt;
  for (const n of [...state.world.trees, ...state.world.rocks, ...state.world.bushes]) {
    if (n.shake > 0) n.shake = Math.max(0, n.shake - dt);
  }
  updateSnow(dt);
  updateParticles(state.particles, state.floaters, dt);
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 22);
  state.messages = state.messages.filter((m) => state.elapsed - m.t < 4);
  // Screenshot scenes pin the camera on their focus point; play follows the player.
  if (state.shotFocus) {
    const f = state.shotFocus;
    state.cam.x = clamp(f.x - f.sx, 0, WORLD_W - VIEW_W);
    state.cam.y = clamp(f.y - f.sy, 0, WORLD_H - VIEW_H);
  } else {
    state.cam = cameraFor(p);
  }
  drainEvents();

  // Fire crackle only when a lit fire is near.
  const nearFire = nearestLitFire(state.world, p.x, p.y, 260);
  setFireCrackle(!!nearFire);
}

function tryCraftKey(id) {
  state.craftSel = id;
  const msg = craft(state, id);
  if (msg) {
    const bad = msg.startsWith('Need') || msg.startsWith('No room') || msg.startsWith('You already');
    toast(msg, bad ? '#ffb0a0' : '#8fd97a');
    if (bad) sfx.denied();
  }
}

function updateSnow(dt) {
  const cam = state.cam;
  for (const fl of state.snow) {
    fl.y += fl.fall * dt;
    fl.x += (fl.drift + Math.sin(state.elapsed * 0.8 + fl.phase) * 14) * dt;
    if (fl.y > cam.y + VIEW_H + 10) {
      fl.y = cam.y - 10;
      fl.x = cam.x + Math.random() * (VIEW_W + 40) - 20;
    }
    if (fl.x < cam.x - 20) fl.x = cam.x + VIEW_W + 10;
    if (fl.x > cam.x + VIEW_W + 20) fl.x = cam.x - 10;
  }
}

function restart() {
  state = createState(SEED);
  state.screen = 'play';
  showBanner('DAY 1', 'Gather wood, stone and berries before dark.');
}

/** One frame: update by screen, then draw. */
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(1 / 30, (now - (frame.last || now)) / 1000 || 1 / 60);
  frame.last = now;

  if (input.anyKey) unlockAudio();
  if (keyPressed(input, 'KeyM')) {
    setMuted(!isMuted());
    toast(isMuted() ? 'Muted.' : 'Sound on.');
  }

  if (state.screen === 'title') {
    // A slow pan over the forest behind the title.
    state.elapsed += dt;
    state.cam.x = (Math.sin(state.elapsed * 0.05) * 0.5 + 0.5) * (2600 - VIEW_W);
    state.cam.y = 400 + Math.sin(state.elapsed * 0.03) * 200;
    updateSnow(dt);
    if (keyPressed(input, 'Enter') || input.clicks.length > 0) {
      state.screen = 'play';
      showBanner('DAY 1', 'Gather wood, stone and berries before dark.');
      sfx.click();
    }
  } else if (state.screen === 'play') {
    if (keyPressed(input, 'KeyP') || keyPressed(input, 'Escape')) {
      state.screen = 'pause';
      sfx.click();
    } else {
      updatePlay(dt);
    }
  } else if (state.screen === 'pause') {
    if (keyPressed(input, 'KeyP') || keyPressed(input, 'Escape')) {
      state.screen = 'play';
      sfx.click();
    } else if (keyPressed(input, 'KeyR')) {
      restart();
    }
  } else if (state.screen === 'over' || state.screen === 'win') {
    if (keyPressed(input, 'KeyR')) restart();
    else if (keyPressed(input, 'Enter')) {
      state = createState(SEED);
    }
  }

  // --- Draw. ---
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  if (state.screen === 'title') {
    drawScene(ctx, state);
    drawTitle(ctx, state);
  } else if (state.screen === 'pause') {
    drawScene(ctx, state);
    drawHud(ctx, state);
    drawPause(ctx);
  } else if (state.screen === 'win') {
    drawScene(ctx, state);
    drawHud(ctx, state);
    drawWin(ctx, state);
  } else if (state.screen === 'over') {
    drawScene(ctx, state);
    drawHud(ctx, state);
    drawGameOver(ctx, state);
  } else {
    drawScene(ctx, state);
    drawHud(ctx, state);
  }
  endFrame(input);
}

// --- Screenshot mode: build the scene with scripted input, then paint it. ---
if (SHOT) {
  state.screen = 'play';
  const step = (dt) => {
    updatePlay(dt);
    endFrame(input);
  };
  setupShot(state, SHOT, {
    toast,
    showBanner,
    step,
    clickAt: (wx, wy) => handleClick(wx, wy),
    interact: () => handleInteract(),
    pressKey: (code) => { input.keys.add(code); input.pressed.add(code); },
    releaseKey: (code) => { input.keys.delete(code); },
    setMouse: (x, y) => { input.mouseX = x; input.mouseY = y; },
  });
  state.cam = cameraFor(state.player);
  window.__shotReady = true;
}

requestAnimationFrame(frame);

// Test hooks: the headless play-test drives the game through these.
window.__emberwood = {
  getState: () => state,
  createState,
  setState: (s) => { state = s; },
  updatePlay,
  handleClick,
  handleInteract,
  input,
};
