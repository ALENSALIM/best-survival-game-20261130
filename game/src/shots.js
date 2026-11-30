// Hearthlight Hollow — deterministic screenshots: posed states plus an autopilot
// that plays the real rules forward a fixed number of fixed steps, so each shot
// is identical on every load. In shot mode main.js runs exactly these steps and
// then freezes on one rendered frame.
import { CONFIG } from './config.js';
import { groundHeight } from './world.js';

// Pose the game for a shot. `G` is the fresh game state from main.js.
export function applyShot(G, name) {
  const p = G.player;
  G.mode = 'playing';
  G.time = 0;
  // A wayfinder's starting satchel — never empty in a screenshot.
  p.inv.wood = 2;
  p.inv.berries = 2;

  if (name === 'start') {
    // Dawn at the ruined hearth: pale gold light, day one begins.
    G.clock = 3;
    G.day = 1;
    p.x = CONFIG.HEARTH_X + 90;
    p.y = groundHeight(p.x);
    p.facing = 1;
    p.health = 100;
    p.hunger = 96;
    G.message = { text: 'DAY 1 — GATHER BEFORE DARK', t: 999 };
  } else if (name === 'gather') {
    // Midday at a pine: three real chops fell it into +3 wood.
    G.clock = 35;
    G.day = 1;
    const tree = G.world.trees.find((t) => t.kind === 'pine' && t.x > 900 && t.x < 1400) || G.world.trees[3];
    // Clear anything else gatherable near the pine, so the three chops really hit it.
    const clearNear = (list) => {
      for (let i = list.length - 1; i >= 0; i--) {
        if (Math.abs(list[i].x - tree.x) < 140) list.splice(i, 1);
      }
    };
    clearNear(G.world.logs);
    clearNear(G.world.bushes);
    clearNear(G.world.boulders);
    clearNear(G.world.mushrooms);
    for (let i = G.world.trees.length - 1; i >= 0; i--) {
      if (G.world.trees[i] !== tree && Math.abs(G.world.trees[i].x - tree.x) < 130) G.world.trees.splice(i, 1);
    }
    p.x = tree.x - 52;
    p.y = groundHeight(p.x);
    p.facing = 1;
    p.health = 100;
    p.hunger = 88;
    p.inv.berries = 4;
    p.inv.wood = 0;
    G.shotTree = tree;
    G.message = { text: '', t: 0 };
  } else if (name === 'build') {
    // Dusk: the campfire is lit, the lean-to stands beside it, torches planted.
    G.clock = 68;
    G.day = 1;
    p.x = 1000;
    p.y = groundHeight(p.x);
    p.facing = -1; // facing the campfire to the left
    p.health = 92;
    p.hunger = 74;
    p.inv = { wood: 6, stone: 4, berries: 8, fibre: 2, torch: 1, mushroom: 3 };
    p.torchLit = true;
    // Clear trees right at the camp so Wren is not hidden behind a birch.
    for (let i = G.world.trees.length - 1; i >= 0; i--) {
      if (Math.abs(G.world.trees[i].x - p.x) < 110) G.world.trees.splice(i, 1);
    }
    G.buildings.campfires.push({ x: 880, lit: true, born: 0 });
    G.buildings.shelters.push({ x: 1050, born: 0 });
    G.buildings.torches.push({ x: 820, born: 0 });
    G.buildings.torches.push({ x: 1120, born: 0 });
    G.stats.built = 4;
    G.message = { text: 'CAMPFIRE BUILT — THE NIGHT WILL BE WARM', t: 999 };
  } else if (name === 'night') {
    // Night: a Gloomhound mid-lunge at the edge of the firelight, Wren's torch up.
    G.clock = 88;
    G.day = 1;
    p.x = 1000;
    p.y = groundHeight(p.x);
    p.facing = 1;
    p.health = 62;
    p.hunger = 48;
    p.cold = 30;
    p.inv = { wood: 4, stone: 2, berries: 6, fibre: 3, torch: 1, mushroom: 2 };
    p.torchLit = true;
    G.buildings.campfires.push({ x: 880, lit: true, born: 0 });
    G.stats.built = 1;
    G.wolves.push({
      x: 1210,
      y: groundHeight(1210),
      vx: 0,
      hp: 3,
      state: 'lunge',
      stateT: 0.1,
      facing: -1,
      lungeVx: -330,
      runPhase: 1.2,
      biteCooldown: 0,
    });
    G.wolves.push({
      x: 1420,
      y: groundHeight(1420),
      vx: 0,
      hp: 3,
      state: 'stalk',
      stateT: 2.0,
      facing: -1,
      lungeVx: 0,
      runPhase: 0.4,
      biteCooldown: 0,
    });
    G.message = { text: 'NIGHT FALLS — THE GLOOMHOUNDS STIR', t: 999 };
  }
}

// How many fixed steps each shot runs, and what the autopilot does on each step.
// The gather shot really chops: three E presses at fixed steps fell the pine.
export function shotScript(name) {
  if (name === 'gather') {
    return {
      steps: 60,
      inputAt(i) {
        if (i === 10 || i === 30 || i === 50) return { gatherQueued: true };
        return {};
      },
    };
  }
  if (name === 'night') return { steps: 12, inputAt: () => ({}) };
  if (name === 'build') return { steps: 60, inputAt: () => ({}) };
  return { steps: 30, inputAt: () => ({}) }; // start
}
