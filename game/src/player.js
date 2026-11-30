// Hearthlight Hollow — Wren, the wayfinder: walking, running, jumping, hunger,
// health, cold, eating, and the hatchet/torch swing.
import { CONFIG, SLOTS } from './config.js';
import { groundHeight } from './world.js';

export function createPlayer() {
  return {
    x: CONFIG.HEARTH_X + 90,
    y: groundHeight(CONFIG.HEARTH_X + 90),
    vx: 0,
    vy: 0,
    onGround: true,
    facing: 1, // 1 right, -1 left
    health: CONFIG.PLAYER.MAX_HEALTH,
    hunger: CONFIG.PLAYER.MAX_HUNGER,
    cold: 0,
    hatchet: false, // the stone hatchet: one chop instead of three
    torchLit: false, // carrying a lit torch
    swingT: 0, // seconds left of the swing animation
    swingHitDone: false,
    hurtT: 0, // seconds left of the red hurt flash
    targetX: null, // click-to-walk destination
    walkPhase: 0, // leg-swing animation
    moving: false,
    inv: { wood: 0, stone: 0, berries: 0, fibre: 0, torch: 0, mushroom: 0 },
    selected: 0, // hotbar slot index
  };
}

export function selectedSlotName(player) {
  return SLOTS[player.selected];
}

// Is Wren warm right now — near a lit campfire, a planted torch, or carrying a lit torch?
export function isWarm(G) {
  const p = G.player;
  if (p.torchLit) return true;
  for (const fire of G.buildings.campfires) {
    if (Math.abs(fire.x - p.x) < CONFIG.BUILD.FIRE_LIGHT_RADIUS) return true;
  }
  for (const t of G.buildings.torches) {
    if (Math.abs(t.x - p.x) < CONFIG.BUILD.TORCH_RADIUS) return true;
  }
  return false;
}

export function isNight(G) {
  return G.clock >= CONFIG.DAY_SECONDS;
}

// One fixed step of Wren's movement and survival needs.
export function updatePlayer(G, dt, input) {
  const p = G.player;
  const cfg = CONFIG.PLAYER;

  if (p.swingT > 0) p.swingT -= dt;
  if (p.hurtT > 0) p.hurtT -= dt;

  // --- movement: A/D or arrows to walk, Shift to run, Space/W/Up to jump ---
  let dir = 0;
  if (input.left) dir -= 1;
  if (input.right) dir += 1;
  if (p.targetX !== null) {
    const dx = p.targetX - p.x;
    if (Math.abs(dx) < 6) p.targetX = null;
    else dir = Math.sign(dx);
  }
  const running = input.run && p.hunger > 0;
  const speed = running ? cfg.RUN_SPEED : cfg.WALK_SPEED;
  p.vx = dir * speed;
  if (dir !== 0) p.facing = dir;
  p.moving = dir !== 0;
  if (p.moving && p.onGround) p.walkPhase += dt * (running ? 13 : 9);

  if (input.jump && p.onGround) {
    p.vy = -cfg.JUMP_VELOCITY;
    p.onGround = false;
    input.jump = false;
  }

  p.vy += cfg.GRAVITY * dt;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.x = Math.max(24, Math.min(CONFIG.WORLD_WIDTH - 24, p.x));
  const ground = groundHeight(p.x);
  if (p.y >= ground) {
    p.y = ground;
    p.vy = 0;
    p.onGround = true;
  }

  // --- hunger drains steadily, faster while running ---
  const drain = p.moving ? (running ? cfg.HUNGER_DRAIN_RUN : cfg.HUNGER_DRAIN) : cfg.HUNGER_DRAIN * 0.55;
  p.hunger = Math.max(0, p.hunger - drain * dt);
  if (p.hunger <= 0) {
    p.health = Math.max(0, p.health - cfg.STARVE_DRAIN * dt);
  }

  // --- cold: at night, away from fire or torch, the cold meter fills and health drains ---
  const night = isNight(G);
  if (night && !isWarm(G)) {
    p.cold = Math.min(cfg.MAX_COLD, p.cold + cfg.COLD_FILL * dt);
    if (p.cold >= cfg.MAX_COLD) p.health = Math.max(0, p.health - cfg.FREEZE_DRAIN * dt);
  } else if (isWarm(G) || !night) {
    p.cold = Math.max(0, p.cold - cfg.COLD_RECOVER * dt);
  }

  // --- health regenerates slowly while fed, faster warm near a fire ---
  if (p.health > 0 && p.health < cfg.MAX_HEALTH && p.hunger > 50) {
    const nearFire = G.buildings.campfires.some((f) => Math.abs(f.x - p.x) < CONFIG.BUILD.FIRE_LIGHT_RADIUS);
    p.health = Math.min(cfg.MAX_HEALTH, p.health + (nearFire ? cfg.REGEN_NEAR_FIRE : cfg.REGEN_FED) * dt);
  }

  if (p.health <= 0 && G.mode === 'playing') {
    G.mode = 'gameover';
  }
}

// Eat the selected food: berries restore 25 hunger; mushrooms restore 45 when a
// campfire is built (cooked over the fire) and 15 raw.
export function eatSelected(G) {
  const p = G.player;
  const name = selectedSlotName(p);
  if (name === 'berries' && p.inv.berries > 0) {
    p.inv.berries -= 1;
    p.hunger = Math.min(100, p.hunger + CONFIG.PLAYER.BERRY_FOOD);
    return { ok: true, text: 'ATE BERRIES  +25', sound: 'eat' };
  }
  if (name === 'mushroom' && p.inv.mushroom > 0) {
    p.inv.mushroom -= 1;
    const cooked = G.buildings.campfires.length > 0;
    p.hunger = Math.min(100, p.hunger + (cooked ? CONFIG.PLAYER.MUSHROOM_FOOD_COOKED : CONFIG.PLAYER.MUSHROOM_FOOD_RAW));
    return { ok: true, text: cooked ? 'ATE COOKED MUSHROOM  +45' : 'ATE MUSHROOM  +15', sound: 'eat' };
  }
  if (name === 'berries' || name === 'mushroom') return { ok: false, text: 'NOTHING TO EAT', sound: 'deny' };
  return { ok: false, text: 'THAT IS NOT FOOD', sound: 'deny' };
}

// Wren swings the hatchet or torch. The swing itself is instant; wolves.js resolves hits.
export function swing(G) {
  const p = G.player;
  if (p.swingT > 0) return false;
  p.swingT = 0.32;
  p.swingHitDone = false;
  return true;
}

export function hurtPlayer(G, damage, fromX) {
  const p = G.player;
  if (p.hurtT > 0.25 || G.mode !== 'playing') return;
  p.health = Math.max(0, p.health - damage);
  p.hurtT = 0.6;
  G.shake = 14;
  G.flash = 0.55;
  // Knockback away from the bite.
  p.x += Math.sign(p.x - fromX || 1) * 26;
  p.x = Math.max(24, Math.min(CONFIG.WORLD_WIDTH - 24, p.x));
  if (p.health <= 0) G.mode = 'gameover';
}
