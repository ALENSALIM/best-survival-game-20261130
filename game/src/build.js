// Hearthlight Hollow — building: the campfire, the lean-to shelter, the carryable
// torch and the stone hatchet. Costs are checked first; building with too little
// material refuses with a "NEED 5 WOOD, 3 STONE" message. Built things appear in
// the world immediately.
import { CONFIG } from './config.js';
import { groundHeight } from './world.js';

export const RECIPES = [
  { id: 'campfire', key: '1', name: 'CAMPFIRE', cost: CONFIG.BUILD.CAMPFIRE, blurb: 'Lights the night, cooks mushrooms, keeps wolves at bay.' },
  { id: 'shelter', key: '2', name: 'LEAN-TO SHELTER', cost: CONFIG.BUILD.SHELTER, blurb: 'Sleep in it at night to heal and skip to dawn.' },
  { id: 'torch', key: '3', name: 'TORCH', cost: CONFIG.BUILD.TORCH, blurb: 'Carryable light. Scares wolves at close range.' },
  { id: 'hatchet', key: '4', name: 'STONE HATCHET', cost: CONFIG.BUILD.HATCHET, blurb: 'Chop a tree down in one hit instead of three.' },
];

export function costText(cost) {
  return Object.entries(cost)
    .map(([item, n]) => `${n} ${item.toUpperCase()}`)
    .join(', ');
}

export function canAfford(G, cost) {
  return Object.entries(cost).every(([item, n]) => G.player.inv[item] >= n);
}

function pay(G, cost) {
  for (const [item, n] of Object.entries(cost)) G.player.inv[item] -= n;
}

// Build the recipe at Wren's feet. Returns {ok, text, sound}.
export function build(G, recipeId) {
  const recipe = RECIPES.find((r) => r.id === recipeId);
  if (!recipe) return { ok: false, text: '', sound: 'deny' };
  if (!canAfford(G, recipe.cost)) {
    return { ok: false, text: `NEED ${costText(recipe.cost)}`, sound: 'deny' };
  }
  const p = G.player;
  pay(G, recipe.cost);
  const x = p.x + 70 * p.facing;
  if (recipeId === 'campfire') {
    G.buildings.campfires.push({ x, lit: true, born: G.time });
    G.floats.push({ x, y: groundHeight(x) - 90, text: 'CAMPFIRE BUILT', life: 1.6, maxLife: 1.6, colour: '#ffb347' });
  } else if (recipeId === 'shelter') {
    G.buildings.shelters.push({ x, born: G.time });
    G.floats.push({ x, y: groundHeight(x) - 110, text: 'LEAN-TO BUILT', life: 1.6, maxLife: 1.6, colour: '#ffe9a8' });
  } else if (recipeId === 'torch') {
    p.inv.torch += 1;
    p.torchLit = true;
    G.floats.push({ x: p.x, y: p.y - 90, text: 'TORCH LIT', life: 1.4, maxLife: 1.4, colour: '#ffe9a8' });
  } else if (recipeId === 'hatchet') {
    p.hatchet = true;
    G.floats.push({ x: p.x, y: p.y - 90, text: 'STONE HATCHET CRAFTED', life: 1.6, maxLife: 1.6, colour: '#ffe9a8' });
  }
  G.stats.built += 1;
  return { ok: true, text: `${recipe.name} BUILT`, sound: 'build' };
}

// Plant a carried torch in the ground beside Wren (only when one is in the satchel
// and not already lit in hand).
export function plantTorch(G) {
  const p = G.player;
  if (p.inv.torch <= 0) return { ok: false, text: 'NO TORCH TO PLANT', sound: 'deny' };
  p.inv.torch -= 1;
  if (p.inv.torch === 0) p.torchLit = false;
  const x = p.x + 60 * p.facing;
  G.buildings.torches.push({ x, born: G.time });
  return { ok: true, text: 'TORCH PLANTED', sound: 'build' };
}

// Is Wren standing under a lean-to, able to sleep?
export function shelterHere(G) {
  const p = G.player;
  return G.buildings.shelters.find((s) => Math.abs(s.x - p.x) < 70) ?? null;
}
