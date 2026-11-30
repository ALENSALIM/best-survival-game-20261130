// Hearthlight Hollow — the valley of Mossfen Hollow: terrain, pond, trees, bushes,
// boulders, fallen logs, mushroom clusters, grass, the ruined hearth and the signpost.
// The layout is seeded, so every load of the game grows the same valley.
import { CONFIG, mulberry32 } from './config.js';

// Rolling mossy hills: a sum of sines, gentle enough to walk and jump over.
export function groundHeight(x) {
  return (
    CONFIG.GROUND_Y +
    26 * Math.sin(x * 0.0021) +
    14 * Math.sin(x * 0.0053 + 1.7) +
    8 * Math.sin(x * 0.011 + 4.2)
  );
}

export function createWorld(seed) {
  const rng = mulberry32(seed);
  const world = {
    seed,
    trees: [], // {x, kind:'pine'|'birch', size, hp, maxHp, shake, fallen, fallT}
    bushes: [], // {x, berries, regrow}
    boulders: [], // {x, size, hp, maxHp, shake}
    logs: [], // {x, hp}
    mushrooms: [], // {x, count}
    grass: [], // {x, h, sway}
    flowers: [], // {x, colour}
    stars: [], // {x, y, r, tw} fixed night-sky stars
    fireflies: [], // {x, y, phase} night fireflies
    pond: { x: CONFIG.POND_X, w: CONFIG.POND_W },
    hearth: { x: CONFIG.HEARTH_X },
    signpost: { x: CONFIG.SIGNPOST_X },
  };

  const clearOf = (x, margin) =>
    Math.abs(x - CONFIG.POND_X) > CONFIG.POND_W / 2 + margin &&
    Math.abs(x - CONFIG.HEARTH_X) > 130 &&
    Math.abs(x - CONFIG.SIGNPOST_X) > 60;

  // Pines and birches along the valley.
  for (let i = 0; i < 30; i++) {
    const x = 120 + rng() * (CONFIG.WORLD_WIDTH - 240);
    if (!clearOf(x, 90)) continue;
    const kind = rng() < 0.62 ? 'pine' : 'birch';
    world.trees.push({
      x,
      kind,
      size: 0.8 + rng() * 0.55,
      hp: CONFIG.GATHER.TREE_HITS,
      maxHp: CONFIG.GATHER.TREE_HITS,
      shake: 0,
      fallen: false,
      fallT: 0,
    });
  }
  // Berry bushes with red clusters.
  for (let i = 0; i < 9; i++) {
    const x = 200 + rng() * (CONFIG.WORLD_WIDTH - 400);
    if (!clearOf(x, 70)) continue;
    world.bushes.push({ x, berries: CONFIG.GATHER.BUSH_YIELD, regrow: false });
  }
  // Grey boulders.
  for (let i = 0; i < 9; i++) {
    const x = 160 + rng() * (CONFIG.WORLD_WIDTH - 320);
    if (!clearOf(x, 60)) continue;
    world.boulders.push({ x, size: 0.7 + rng() * 0.7, hp: CONFIG.GATHER.BOULDER_HITS, maxHp: CONFIG.GATHER.BOULDER_HITS, shake: 0 });
  }
  // Fallen logs to strip for fibre.
  for (let i = 0; i < 7; i++) {
    const x = 220 + rng() * (CONFIG.WORLD_WIDTH - 440);
    if (!clearOf(x, 50)) continue;
    world.logs.push({ x, hp: 1 });
  }
  // Mushroom clusters near birches and logs.
  for (let i = 0; i < 7; i++) {
    const x = 200 + rng() * (CONFIG.WORLD_WIDTH - 400);
    if (!clearOf(x, 50)) continue;
    world.mushrooms.push({ x, count: CONFIG.GATHER.MUSHROOM_YIELD });
  }
  // Tall grass and small flowers.
  for (let i = 0; i < 150; i++) {
    const x = 40 + rng() * (CONFIG.WORLD_WIDTH - 80);
    world.grass.push({ x, h: 10 + rng() * 16, sway: rng() * Math.PI * 2 });
  }
  const flowerColours = ['#e8e6ff', '#ffd76a', '#ff9db1', '#ffffff'];
  for (let i = 0; i < 42; i++) {
    const x = 60 + rng() * (CONFIG.WORLD_WIDTH - 120);
    world.flowers.push({ x, colour: flowerColours[Math.floor(rng() * flowerColours.length)] });
  }
  // Fixed stars for the night sky.
  for (let i = 0; i < 130; i++) {
    world.stars.push({ x: rng() * CONFIG.VIEW_W, y: rng() * 300, r: 0.6 + rng() * 1.4, tw: rng() * Math.PI * 2 });
  }
  // Fireflies that drift over the dark valley.
  for (let i = 0; i < 26; i++) {
    world.fireflies.push({ x: rng() * CONFIG.WORLD_WIDTH, y: 300 + rng() * 220, phase: rng() * Math.PI * 2 });
  }
  return world;
}

// At dawn the valley recovers: berry bushes refill, felled trees and mined boulders return.
export function regrowAtDawn(world) {
  for (const bush of world.bushes) bush.berries = CONFIG.GATHER.BUSH_YIELD;
  for (const tree of world.trees) {
    if (tree.fallen) {
      tree.fallen = false;
      tree.fallT = 0;
      tree.hp = tree.maxHp;
    }
  }
  for (const boulder of world.boulders) {
    if (boulder.hp <= 0) boulder.hp = boulder.maxHp;
  }
  for (const log of world.logs) {
    if (log.hp <= 0) log.hp = 1;
  }
  for (const shroom of world.mushrooms) {
    if (shroom.count <= 0) shroom.count = CONFIG.GATHER.MUSHROOM_YIELD;
  }
}

// The nearest gatherable of any kind to a world x, within reach.
export function nearestGatherable(world, x, reach) {
  let best = null;
  let bestD = reach;
  const consider = (kind, obj, ox) => {
    const d = Math.abs(ox - x);
    if (d < bestD) {
      bestD = d;
      best = { kind, obj };
    }
  };
  for (const t of world.trees) if (!t.fallen) consider('tree', t, t.x);
  for (const b of world.bushes) if (b.berries > 0) consider('bush', b, b.x);
  for (const b of world.boulders) if (b.hp > 0) consider('boulder', b, b.x);
  for (const l of world.logs) if (l.hp > 0) consider('log', l, l.x);
  for (const m of world.mushrooms) if (m.count > 0) consider('mushroom', m, m.x);
  return best;
}
