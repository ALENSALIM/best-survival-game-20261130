// Hearthlight Hollow — gathering: chopping pines and birches, picking berries,
// mining boulders, stripping fallen logs and picking mushrooms. Every hit shakes
// the target, throws particles and plays its own sound; a finished gather drops
// a floating "+3 WOOD" label and the yield into Wren's satchel.
import { CONFIG } from './config.js';
import { groundHeight, nearestGatherable } from './world.js';

const YIELDS = {
  tree: { item: 'wood', amount: CONFIG.GATHER.TREE_YIELD, label: 'WOOD', sound: 'chop', particle: '#c98f4e' },
  bush: { item: 'berries', amount: CONFIG.GATHER.BUSH_YIELD, label: 'BERRIES', sound: 'pluck', particle: '#d94f5c' },
  boulder: { item: 'stone', amount: CONFIG.GATHER.BOULDER_YIELD, label: 'STONE', sound: 'clink', particle: '#9aa0ad' },
  log: { item: 'fibre', amount: CONFIG.GATHER.LOG_YIELD, label: 'FIBRE', sound: 'chop', particle: '#b08d5f' },
  mushroom: { item: 'mushroom', amount: CONFIG.GATHER.MUSHROOM_YIELD, label: 'MUSHROOMS', sound: 'pluck', particle: '#e8b4d8' },
};

export function gatherableAt(G, worldX, worldY) {
  const found = nearestGatherable(G.world, worldX, CONFIG.GATHER.REACH + 30);
  if (!found) return null;
  const top = targetTopY(G, found);
  if (worldY < top - 30 || worldY > top + 220) return null;
  return found;
}

// The on-screen top of a gatherable, for click hit-testing.
function targetTopY(G, found) {
  const { kind, obj } = found;
  if (kind === 'tree') return groundYOf(G, obj.x) - 150 * obj.size;
  if (kind === 'bush') return groundYOf(G, obj.x) - 46;
  if (kind === 'boulder') return groundYOf(G, obj.x) - 46 * obj.size;
  if (kind === 'log') return groundYOf(G, obj.x) - 26;
  return groundYOf(G, obj.x) - 24;
}

function groundYOf(G, x) {
  return groundHeight(x);
}

// One gather hit on the nearest gatherable in reach. Returns a result the caller
// turns into sound, particles and a floating label.
export function gatherHit(G) {
  const p = G.player;
  const found = nearestGatherable(G.world, p.x, CONFIG.GATHER.REACH);
  if (!found) return { ok: false, text: 'NOTHING TO GATHER HERE', sound: 'deny' };
  const { kind, obj } = found;
  const spec = YIELDS[kind];
  p.hunger = Math.max(0, p.hunger - CONFIG.PLAYER.HUNGER_DRAIN_CHOP * 0.5);
  p.swingT = 0.28;
  p.swingHitDone = true;

  const burst = (x, y, colour, n, spread) => {
    for (let i = 0; i < n; i++) {
      G.particles.push({
        x, y,
        vx: (Math.random() - 0.5) * spread,
        vy: -40 - Math.random() * 120,
        life: 0.5 + Math.random() * 0.4,
        maxLife: 0.9,
        size: 2 + Math.random() * 3,
        colour,
        grav: 500,
      });
    }
  };

  if (kind === 'tree') {
    const hits = p.hatchet ? obj.maxHp : 1;
    obj.hp -= hits;
    obj.shake = 0.35;
    burst(obj.x, groundHeight(obj.x) - 90 * obj.size, spec.particle, 10, 220);
    if (obj.hp <= 0) {
      obj.fallen = true;
      obj.fallT = 0;
      return finishGather(G, spec, obj.x, groundHeight(obj.x) - 120);
    }
    return { ok: true, text: '', sound: spec.sound, shakeTarget: obj };
  }
  if (kind === 'boulder') {
    obj.hp -= 1;
    obj.shake = 0.3;
    burst(obj.x, groundHeight(obj.x) - 30, spec.particle, 8, 180);
    if (obj.hp <= 0) return finishGather(G, spec, obj.x, groundHeight(obj.x) - 60);
    return { ok: true, text: '', sound: spec.sound, shakeTarget: obj };
  }
  if (kind === 'bush') {
    obj.berries = 0;
    burst(obj.x, groundHeight(obj.x) - 40, spec.particle, 10, 160);
    return finishGather(G, spec, obj.x, groundHeight(obj.x) - 60);
  }
  if (kind === 'log') {
    obj.hp = 0;
    burst(obj.x, groundHeight(obj.x) - 14, spec.particle, 8, 160);
    return finishGather(G, spec, obj.x, groundHeight(obj.x) - 40);
  }
  // mushroom
  obj.count = 0;
  burst(obj.x, groundHeight(obj.x) - 16, spec.particle, 8, 140);
  return finishGather(G, spec, obj.x, groundHeight(obj.x) - 40);
}

function finishGather(G, spec, x, y) {
  G.player.inv[spec.item] += spec.amount;
  G.stats.gathered += spec.amount;
  G.floats.push({ x, y, text: `+${spec.amount} ${spec.label}`, life: 1.4, maxLife: 1.4, colour: '#ffe9a8' });
  return { ok: true, text: `+${spec.amount} ${spec.label}`, sound: spec.sound, yielded: true };
}
