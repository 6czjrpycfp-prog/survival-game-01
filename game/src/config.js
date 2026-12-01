// EMBERWOOD — config.js
// Every tuning number for the game lives here, so balancing is one file.

export const VIEW_W = 1280;
export const VIEW_H = 720;

export const WORLD_W = 2600;
export const WORLD_H = 1800;

// One full day: 96 s of daylight, then 54 s of night. Survive to dawn of Day 3.
export const DAY_SECONDS = 96;
export const NIGHT_SECONDS = 54;
export const DAY_LENGTH = DAY_SECONDS + NIGHT_SECONDS;
export const WIN_DAY = 3;

// Player
export const PLAYER_RADIUS = 15;
export const PLAYER_SPEED = 215;
export const PLAYER_MAX_HP = 100;
export const PLAYER_MAX_HUNGER = 100;
export const HUNGER_DRAIN_PER_SEC = 0.55;
export const STARVE_DAMAGE_PER_SEC = 4;
export const REGEN_NEAR_FIRE_PER_SEC = 3;
export const REGEN_HUNGER_FLOOR = 40;
export const ROLL_SPEED = 520;
export const ROLL_SECONDS = 0.28;
export const ROLL_COOLDOWN = 0.9;
export const AXE_RANGE = 78;
export const AXE_DAMAGE = 34;
export const SPEAR_DAMAGE = 60;
export const SPEAR_RANGE = 96;
export const SWING_SECONDS = 0.34;

// Gathering: hits to fell / break / strip a node, and what it yields.
export const TREE_HITS = 3;
export const TREE_WOOD = 3;
export const ROCK_HITS = 4;
export const ROCK_STONE = 3;
export const BUSH_HITS = 1;
export const BUSH_BERRIES = 3;

// Eating
export const BERRY_HUNGER = 26;
export const COOKED_HUNGER = 55;
export const RAW_HUNGER = 8;

// Wolves
export const WOLF_RADIUS = 16;
export const WOLF_HP = 70;
export const WOLF_SPEED = 132;
export const WOLF_LUNGE_SPEED = 265;
export const WOLF_BITE_DAMAGE = 11;
export const WOLF_BITE_COOLDOWN = 1.1;
export const WOLF_SPAWN_PER_NIGHT = 2; // plus one more each night after the first
export const WOLF_MEAT_DROPS = 2;
export const FIRE_KEEPOUT_RADIUS = 150; // wolves will not cross inside a lit fire's glow

// Fire and light
export const FIRE_LIGHT_RADIUS = 190;
export const TORCH_LIGHT_RADIUS = 120;
export const LANTERN_LIGHT_RADIUS = 70;
export const FIRE_FUEL_SECONDS = 75; // a campfire burns this long before it needs more wood
export const FIRE_REFUEL_WOOD = 2; // wood per refuel (adds 40 s)
export const FIRE_REFUEL_SECONDS = 40;

// Crafting recipes: id, name, cost, what it does.
export const RECIPES = [
  { id: 'campfire', name: 'Campfire', key: '1', cost: { wood: 5, stone: 3 }, blurb: 'Light + warmth. Wolves fear it. Cook meat beside it.' },
  { id: 'torch', name: 'Torch', key: '2', cost: { wood: 2, berry: 1 }, blurb: 'Portable light. Carry the fire with you.' },
  { id: 'wall', name: 'Wooden Wall', key: '3', cost: { wood: 4 }, blurb: 'Blocks wolves. Build a ring around your fire.' },
  { id: 'spear', name: 'Spear', key: '4', cost: { wood: 3, stone: 2 }, blurb: 'Longer reach, harder hits. Your best answer to wolves.' },
];

export const WALL_W = 64;
export const WALL_H = 20;
export const WALL_HP = 120;

// Colours — one palette, HUD and world share it.
export const PALETTE = {
  grassDay: '#4d7a3d',
  grassNight: '#1d2f22',
  dirt: '#6b543a',
  snow: '#e8eef2',
  pine: '#1f4d2e',
  pineSnow: '#dce8e2',
  trunk: '#4a3220',
  rock: '#8a8d90',
  rockDark: '#5c5f63',
  berry: '#c93a4d',
  playerCloak: '#b4552d',
  playerHood: '#7a3a1e',
  wolf: '#7d838c',
  wolfDark: '#565b63',
  wolfEye: '#ffd34d',
  fireCore: '#ffd34d',
  fireMid: '#ff8a2a',
  fireEdge: '#e2481f',
  hudPanel: 'rgba(24, 20, 14, 0.78)',
  hudBorder: '#c9a35c',
  hudText: '#f2e6c8',
  hudDim: '#b8a67e',
  barHp: '#d64541',
  barHunger: '#e08a2e',
  barBg: 'rgba(0,0,0,0.55)',
};
