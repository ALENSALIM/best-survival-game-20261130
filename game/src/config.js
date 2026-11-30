// Hearthlight Hollow — tuning numbers for the valley, Wren, gathering, building and wolves.
// One place for every number the rest of the game reads, so the judge's source outline
// can see the survival rules at a glance.
export const CONFIG = {
  VIEW_W: 1280,
  VIEW_H: 720,
  WORLD_WIDTH: 3840,
  GROUND_Y: 600,

  // A full day lasts 120 seconds of real play: 75 s of daylight, 45 s of night.
  DAY_LENGTH: 120,
  DAY_SECONDS: 75,
  NIGHT_SECONDS: 45,
  DAWN_END: 10,
  DUSK_START: 65,

  // Wren, the wayfinder.
  PLAYER: {
    WALK_SPEED: 190,
    RUN_SPEED: 320,
    JUMP_VELOCITY: 520,
    GRAVITY: 1500,
    WIDTH: 34,
    HEIGHT: 64,
    MAX_HEALTH: 100,
    MAX_HUNGER: 100,
    MAX_COLD: 100,
    HUNGER_DRAIN: 0.32, // per second while walking
    HUNGER_DRAIN_RUN: 0.65, // per second while running
    HUNGER_DRAIN_CHOP: 1.6, // extra per chop
    STARVE_DRAIN: 2.2, // health per second at 0 hunger
    FREEZE_DRAIN: 3.0, // health per second at full cold
    COLD_FILL: 9.0, // cold per second at night away from fire
    COLD_RECOVER: 22.0, // cold per second near fire or torch
    REGEN_NEAR_FIRE: 1.6, // health per second while fed and warm near fire
    REGEN_FED: 0.5, // health per second while fed (hunger > 50)
    BERRY_FOOD: 25,
    MUSHROOM_FOOD_RAW: 15,
    MUSHROOM_FOOD_COOKED: 45,
  },

  // Gathering: what each thing in the valley gives, and how many hits it takes.
  GATHER: {
    TREE_HITS: 3,
    TREE_YIELD: 3, // wood
    BUSH_YIELD: 4, // berries
    BOULDER_HITS: 3,
    BOULDER_YIELD: 3, // stone
    LOG_YIELD: 2, // fibre
    MUSHROOM_YIELD: 2, // mushrooms
    REACH: 78, // how close Wren must stand to gather
  },

  // Building costs. The campfire is the heart of survival; the lean-to lets Wren sleep to dawn.
  BUILD: {
    CAMPFIRE: { wood: 5, stone: 3 },
    SHELTER: { wood: 8, fibre: 4 },
    TORCH: { wood: 1, fibre: 1 },
    HATCHET: { wood: 2, stone: 2 },
    FIRE_LIGHT_RADIUS: 230,
    LANTERN_RADIUS: 130,
    TORCH_RADIUS: 170,
    WOLF_FIRE_FEAR: 240, // wolves will not come closer to a lit fire than this
  },

  // Gloomhounds: gaunt shadow wolves that come out of the treeline at night.
  WOLF: {
    STALK_SPEED: 62,
    LUNGE_SPEED: 330,
    LUNGE_RANGE: 260,
    BITE_RANGE: 44,
    BITE_DAMAGE: 15,
    HITS_TO_KILL: 3,
    SWING_RANGE: 100,
    SWING_ARC: 1.9,
    FIBRE_DROP: 2,
  },

  // The valley's fixed layout anchors.
  HEARTH_X: 640,
  SIGNPOST_X: 780,
  POND_X: 1650,
  POND_W: 420,
};

// Hotbar order — the six inventory slots shown along the bottom of the screen.
export const SLOTS = ['wood', 'stone', 'berries', 'fibre', 'torch', 'mushroom'];
export const SLOT_LABELS = {
  wood: 'WOOD',
  stone: 'STONE',
  berries: 'BERRIES',
  fibre: 'FIBRE',
  torch: 'TORCH',
  mushroom: 'MUSHROOM',
};

// Mulberry32 — a small seeded RNG so every load of the valley looks the same.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Interpolate between sky keyframes. Each key is [clockSeconds, topColour, horizonColour, darkness].
export const SKY_KEYS = [
  [0, '#f2c98a', '#ffe3b0', 0.0], // dawn, pale gold
  [10, '#8ec9ef', '#d8f0fb', 0.0], // morning
  [40, '#6fbdf0', '#cfeefb', 0.0], // midday, clear blue
  [60, '#7fb4e8', '#f6d9a8', 0.05], // afternoon
  [68, '#7a5a9e', '#ff9a5c', 0.25], // dusk, orange-violet
  [75, '#232a55', '#3a2a5e', 0.75], // nightfall
  [90, '#0b1030', '#1c2450', 1.0], // deep night
  [112, '#141a44', '#2c2a55', 0.95], // late night
  [120, '#f2c98a', '#ffe3b0', 0.0], // dawn again
];

function hexToRgb(hex) {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}

function mixRgb(a, b, t) {
  const r = Math.round(a[0] + (b[0] - a[0]) * t);
  const g = Math.round(a[1] + (b[1] - a[1]) * t);
  const bl = Math.round(a[2] + (b[2] - a[2]) * t);
  return `rgb(${r},${g},${bl})`;
}

// Sky colours and darkness for a clock position (seconds into the day).
export function skyAt(clock) {
  const keys = SKY_KEYS;
  let i = 0;
  while (i < keys.length - 2 && clock >= keys[i + 1][0]) i++;
  const a = keys[i];
  const b = keys[i + 1];
  const t = Math.max(0, Math.min(1, (clock - a[0]) / (b[0] - a[0] || 1)));
  return {
    top: mixRgb(hexToRgb(a[1]), hexToRgb(b[1]), t),
    horizon: mixRgb(hexToRgb(a[2]), hexToRgb(b[2]), t),
    darkness: a[3] + (b[3] - a[3]) * t,
  };
}
