// Hearthlight Hollow — Gloomhounds: gaunt shadow wolves with pale glowing eyes.
// They emerge from the treeline at nightfall (1 on night 1, 2 on night 2, 3 from
// night 3), stalk Wren, then lunge. A bite deals 15 damage. They will not enter
// a campfire's light, and a swung torch or hatchet drives them off. At dawn the
// survivors melt back into the treeline.
import { CONFIG } from './config.js';
import { groundHeight } from './world.js';
import { hurtPlayer } from './player.js';

export function spawnNightWolves(G) {
  const night = G.day; // night 1 on day 1, night 2 on day 2, 3 from day 3
  const count = Math.min(night, 3);
  for (let i = 0; i < count; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const x = Math.max(
      60,
      Math.min(
        CONFIG.WORLD_WIDTH - 60,
        G.player.x + side * (620 + i * 160 + Math.random() * 120),
      ),
    );
    G.wolves.push({
      x,
      y: groundHeight(x),
      vx: 0,
      hp: CONFIG.WOLF.HITS_TO_KILL,
      state: 'stalk', // stalk | lunge | flee | dying
      stateT: 0,
      facing: -side,
      lungeVx: 0,
      runPhase: Math.random() * Math.PI * 2,
      biteCooldown: 0,
    });
  }
  return count;
}

function fireDistance(G, x) {
  let d = Infinity;
  for (const f of G.buildings.campfires) d = Math.min(d, Math.abs(f.x - x));
  for (const t of G.buildings.torches) d = Math.min(d, Math.abs(t.x - x));
  return d;
}

export function updateWolves(G, dt) {
  const p = G.player;
  const cfg = CONFIG.WOLF;
  for (const w of G.wolves) {
    w.stateT += dt;
    w.runPhase += dt * 10;
    if (w.biteCooldown > 0) w.biteCooldown -= dt;

    if (w.state === 'dying') {
      w.stateT += dt;
      continue;
    }

    const dx = p.x - w.x;
    const dist = Math.abs(dx);
    w.facing = dx >= 0 ? 1 : -1;

    if (w.state === 'flee') {
      // Driven off: run for the treeline and vanish.
      w.x += -w.facing * 300 * dt;
      w.y = groundHeight(w.x);
      if (w.x < 40 || w.x > CONFIG.WORLD_WIDTH - 40 || Math.abs(w.x - p.x) > 900) {
        w.gone = true;
      }
      continue;
    }

    if (w.state === 'retreat') {
      // A hatchet hit knocks the wolf back; it circles and comes again.
      w.x += -w.facing * 170 * dt;
      w.y = groundHeight(w.x);
      if (w.stateT > 0.7) {
        w.state = 'stalk';
        w.stateT = 0.6;
      }
      continue;
    }

    // A lit torch in Wren's hand keeps a close wolf at bay.
    const torchScare = p.torchLit && dist < 150;

    if (w.state === 'stalk') {
      if (torchScare) {
        w.state = 'flee';
        w.stateT = 0;
        continue;
      }
      // Will not enter the campfire's light: circle the firelight at its edge.
      const fireD = fireDistance(G, w.x);
      if (fireD < CONFIG.BUILD.WOLF_FIRE_FEAR && dist > 120) {
        const fireX = nearestFireX(G, w.x);
        const away = Math.sign(w.x - fireX) || 1;
        w.x += away * cfg.STALK_SPEED * 0.5 * dt;
      } else if (dist > 190) {
        w.x += Math.sign(dx) * cfg.STALK_SPEED * dt;
      } else if (dist < 120) {
        w.x -= Math.sign(dx) * cfg.STALK_SPEED * 0.4 * dt;
      } else if (dist <= cfg.LUNGE_RANGE && w.stateT > 1.2) {
        w.state = 'lunge';
        w.stateT = 0;
        w.lungeVx = Math.sign(dx) * cfg.LUNGE_SPEED;
      }
      w.y = groundHeight(w.x);
    } else if (w.state === 'lunge') {
      w.x += w.lungeVx * dt;
      w.y = groundHeight(w.x);
      if (dist < cfg.BITE_RANGE && w.biteCooldown <= 0) {
        hurtPlayer(G, cfg.BITE_DAMAGE, w.x);
        w.biteCooldown = 1.1;
        w.state = 'stalk';
        w.stateT = 0;
      } else if (w.stateT > 0.55) {
        w.state = 'stalk';
        w.stateT = 0.4;
      }
    }
  }
  G.wolves = G.wolves.filter((w) => !w.gone && w.state !== 'dying-gone');
}

function nearestFireX(G, x) {
  let best = null;
  let bestD = Infinity;
  for (const f of G.buildings.campfires) {
    const d = Math.abs(f.x - x);
    if (d < bestD) { bestD = d; best = f.x; }
  }
  for (const t of G.buildings.torches) {
    const d = Math.abs(t.x - x);
    if (d < bestD) { bestD = d; best = t.x; }
  }
  return best ?? x;
}

// Resolve a hatchet/torch swing: wolves in range and in front of Wren react.
// A lit torch swung at a wolf drives it off; a hatchet hit wounds it — three
// hits kill it and drop torn hide (+2 fibre).
export function resolveSwing(G) {
  const p = G.player;
  const cfg = CONFIG.WOLF;
  let hits = 0;
  for (const w of G.wolves) {
    if (w.state === 'dying' || w.state === 'flee') continue;
    const dx = w.x - p.x;
    if (Math.abs(dx) < cfg.SWING_RANGE && Math.sign(dx) === p.facing) {
      hits++;
      if (p.torchLit) {
        w.state = 'flee';
        w.stateT = 0;
        G.message = { text: 'GLOOMHOUND DRIVEN OFF BY TORCHLIGHT', t: 2.0 };
        continue;
      }
      w.hp -= 1;
      w.x += p.facing * 34; // knockback
      w.y = groundHeight(w.x);
      if (w.hp <= 0) {
        w.state = 'dying';
        w.stateT = 0;
        w.gone = true;
        G.stats.wolves += 1;
        p.inv.fibre += cfg.FIBRE_DROP;
        G.floats.push({ x: w.x, y: w.y - 90, text: `+${cfg.FIBRE_DROP} FIBRE`, life: 1.4, maxLife: 1.4, colour: '#ffe9a8' });
        G.message = { text: 'GLOOMHOUND DRIVEN OFF', t: 2.2 };
      } else {
        w.state = 'retreat';
        w.stateT = 0;
      }
    }
  }
  return hits;
}

// At dawn the survivors melt back into the treeline.
export function dawnWolves(G) {
  G.wolves = [];
}
