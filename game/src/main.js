// Hearthlight Hollow — the game loop, the state machine (title / playing / build
// menu / paused / sleeping / game over), the day-night clock, and the deterministic
// screenshot mode (?shot=start|gather|build|night&seed=1).
import { CONFIG, mulberry32 } from './config.js';
import { createWorld, groundHeight, regrowAtDawn } from './world.js';
import { createPlayer, updatePlayer, eatSelected, swing, isNight } from './player.js';
import { gatherHit, gatherableAt } from './gather.js';
import { build, plantTorch, shelterHere, RECIPES, costText, canAfford } from './build.js';
import { spawnNightWolves, updateWolves, resolveSwing, dawnWolves } from './wolves.js';
import { createInput, attachInput, attachMouse } from './input.js';
import { render, resetHudBars, cameraX } from './render.js';
import { playSound, ensureAudio, setMuted, updateCrackle } from './audio.js';
import { applyShot, shotScript } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = CONFIG.VIEW_W;
canvas.height = CONFIG.VIEW_H;

// Errors are collected here so a headless play-test can read them from the page.
window.__errors = [];
window.addEventListener('error', (e) => window.__errors.push(String(e.message || e.error)));
window.addEventListener('unhandledrejection', (e) => window.__errors.push('rejection: ' + String(e.reason)));

function createGame(seed) {
  return {
    seed,
    mode: 'title',
    clock: 2, // seconds into the day (0..120)
    day: 1,
    time: 0, // total seconds since the run started
    player: createPlayer(),
    world: createWorld(seed),
    buildings: { campfires: [], shelters: [], torches: [] },
    wolves: [],
    particles: [],
    floats: [],
    stats: { wolves: 0, built: 0, gathered: 0 },
    message: { text: 'DAY 1 — GATHER BEFORE DARK', t: 6 },
    shake: 0,
    flash: 0,
    muted: false,
    camX: 0,
    nightAnnounced: false,
    duskAnnounced: false,
    sleepT: 0,
    breathT: 0,
    emberT: 0,
    shotTree: null,
  };
}

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || 1) || 1;
const G = createGame(seed);
window.__game = G;

const input = createInput();

// ---- DOM overlays ----
const $ = (id) => document.getElementById(id);
function show(id, on) {
  const el = $(id);
  if (el) el.style.display = on ? 'flex' : 'none';
}
function setMessage(text, seconds = 3) {
  G.message = { text, t: seconds };
}

function startGame() {
  ensureAudio();
  playSound('click');
  show('title-screen', false);
  show('gameover-screen', false);
  G.mode = 'playing';
  setMessage('DAY 1 — GATHER BEFORE DARK', 5);
}

function restartGame() {
  const fresh = createGame(G.seed);
  Object.keys(G).forEach((k) => delete G[k]);
  Object.assign(G, fresh);
  resetHudBars();
  show('gameover-screen', false);
  show('title-screen', false);
  G.mode = 'playing';
  setMessage('DAY 1 — GATHER BEFORE DARK', 5);
}

function openBuildMenu() {
  if (G.mode !== 'playing') return;
  G.mode = 'build';
  renderBuildMenu();
  show('build-menu', true);
  playSound('click');
}
function closeBuildMenu() {
  if (G.mode !== 'build') return;
  G.mode = 'playing';
  show('build-menu', false);
}

function renderBuildMenu() {
  const list = $('build-list');
  if (!list) return;
  list.innerHTML = '';
  for (const r of RECIPES) {
    const btn = document.createElement('button');
    btn.className = 'build-option';
    const afford = canAfford(G, r.cost);
    btn.disabled = !afford;
    btn.innerHTML = `<span class="build-name">${r.key}. ${r.name}</span><span class="build-cost">${costText(r.cost)}</span><span class="build-blurb">${r.blurb}</span>`;
    btn.addEventListener('click', () => tryBuild(r.id));
    list.appendChild(btn);
  }
}

function tryBuild(id) {
  const res = build(G, id);
  setMessage(res.text, res.ok ? 2.5 : 2.5);
  playSound(res.sound);
  if (res.ok) closeBuildMenu();
  else renderBuildMenu();
}

function togglePause() {
  if (G.mode === 'playing') {
    G.mode = 'paused';
    show('pause-screen', true);
  } else if (G.mode === 'paused') {
    G.mode = 'playing';
    show('pause-screen', false);
  }
}

function toggleMute() {
  G.muted = !G.muted;
  setMuted(G.muted);
}

// ---- keyboard actions ----
attachInput(input, {
  onKey(code) {
    if (shotName) return; // shots are fixed; no live input
    if (code === 'Enter' && G.mode === 'title') { startGame(); return; }
    if (code === 'Enter' && G.mode === 'gameover') { restartGame(); return; }
    if (code === 'KeyM') { toggleMute(); return; }
    if (code === 'KeyP') { togglePause(); return; }
    if (code === 'Escape') {
      if (G.mode === 'build') closeBuildMenu();
      else if (G.mode === 'playing' || G.mode === 'paused') togglePause();
      return;
    }
    if (code === 'KeyR' && G.mode === 'gameover') { restartGame(); return; }
    if (G.mode === 'build') {
      const idx = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(code);
      if (idx >= 0) tryBuild(RECIPES[idx].id);
      return;
    }
    if (G.mode !== 'playing') return;
    if (code === 'KeyB') { openBuildMenu(); return; }
    if (code === 'KeyQ') {
      const res = eatSelected(G);
      setMessage(res.text, 1.6);
      playSound(res.sound);
      return;
    }
    if (code === 'KeyE') {
      // Sleep first if under a lean-to at night; otherwise gather.
      const shelter = shelterHere(G);
      if (shelter && isNight(G)) {
        G.mode = 'sleeping';
        G.sleepT = 0;
        playSound('sleep');
        return;
      }
      input.gatherQueued = true;
      return;
    }
    if (code === 'KeyF') { input.swingQueued = true; return; }
    if (code === 'KeyT') {
      const res = plantTorch(G);
      setMessage(res.text, 1.6);
      playSound(res.sound);
      return;
    }
    const slot = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'].indexOf(code);
    if (slot >= 0) G.player.selected = slot;
  },
});

// ---- mouse ----
attachMouse(input, canvas, (sx, sy) => ({ x: G.camX + sx, y: sy }));
$('start-btn').addEventListener('click', startGame);
$('rematch-btn').addEventListener('click', restartGame);
$('build-btn').addEventListener('click', () => {
  if (G.mode === 'playing') openBuildMenu();
  else if (G.mode === 'build') closeBuildMenu();
});
$('mute-btn').addEventListener('click', toggleMute);
$('close-build-btn').addEventListener('click', closeBuildMenu);

// ---- one fixed step of the whole game ----
function stepGame(G, dt, inp) {
  G.time += dt;
  if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 40);
  if (G.flash > 0) G.flash = Math.max(0, G.flash - dt * 1.4);
  if (G.message.t > 0) G.message.t -= dt;

  // Tree and boulder shake decays.
  for (const t of G.world.trees) if (t.shake > 0) t.shake = Math.max(0, t.shake - dt);
  for (const b of G.world.boulders) if (b.shake > 0) b.shake = Math.max(0, b.shake - dt);
  for (const t of G.world.trees) if (t.fallen) t.fallT += dt;

  if (G.mode === 'sleeping') {
    G.sleepT += dt;
    if (G.sleepT > 2.2) {
      // Sleep skips to dawn, heals, and costs a little hunger.
      G.day += 1;
      G.clock = 0;
      G.player.health = Math.min(100, G.player.health + 30);
      G.player.hunger = Math.max(0, G.player.hunger - 10);
      G.player.cold = 0;
      regrowAtDawn(G.world);
      dawnWolves(G);
      G.nightAnnounced = false;
      G.duskAnnounced = false;
      G.mode = 'playing';
      setMessage(`DAY ${G.day} — DAWN BREAKS OVER MOSSFEN`, 4);
      playSound('chime');
    }
    return;
  }
  if (G.mode !== 'playing') return;

  // --- the day/night clock ---
  const prevClock = G.clock;
  G.clock += dt;
  if (prevClock < CONFIG.DUSK_START && G.clock >= CONFIG.DUSK_START && !G.duskAnnounced) {
    G.duskAnnounced = true;
    setMessage('DUSK — BUILD YOUR FIRE BEFORE DARK', 4);
  }
  if (prevClock < CONFIG.DAY_SECONDS && G.clock >= CONFIG.DAY_SECONDS && !G.nightAnnounced) {
    G.nightAnnounced = true;
    const n = spawnNightWolves(G);
    setMessage(n === 1 ? 'NIGHT FALLS — A GLOOMHOUND STIRS' : `NIGHT FALLS — ${n} GLOOMHOUNDS STIR`, 4);
    playSound('drone');
    setTimeout(() => playSound('growl'), 700);
  }
  if (G.clock >= CONFIG.DAY_LENGTH) {
    G.clock -= CONFIG.DAY_LENGTH;
    G.day += 1;
    G.nightAnnounced = false;
    G.duskAnnounced = false;
    regrowAtDawn(G.world);
    dawnWolves(G);
    setMessage(`DAY ${G.day} — DAWN BREAKS OVER MOSSFEN`, 4);
    playSound('chime');
  }

  // --- queued actions ---
  if (inp.gatherQueued) {
    inp.gatherQueued = false;
    const res = gatherHit(G);
    // A yield already shows as a floating "+3 WOOD" label; only failures and
    // notes go on the centre message line.
    if (res.text && !res.yielded) setMessage(res.text, 1.4);
    playSound(res.sound);
  }
  if (inp.swingQueued) {
    inp.swingQueued = false;
    if (swing(G)) {
      playSound('swing');
      const hits = resolveSwing(G);
      if (hits > 0) playSound('hurt');
    }
  }

  updatePlayer(G, dt, inp);
  updateWolves(G, dt);

  // --- campfire embers ---
  G.emberT -= dt;
  if (G.emberT <= 0) {
    G.emberT = 0.12;
    for (const fire of G.buildings.campfires) {
      if (Math.random() < 0.7) {
        G.particles.push({
          x: fire.x + (Math.random() - 0.5) * 16,
          y: groundHeight(fire.x) - 30,
          vx: (Math.random() - 0.5) * 14,
          vy: -34 - Math.random() * 30,
          life: 0.9 + Math.random() * 0.6,
          maxLife: 1.5,
          size: 1.5 + Math.random() * 2,
          colour: Math.random() < 0.5 ? '#ffb347' : '#ff7b2f',
          grav: -40,
        });
      }
    }
  }

  // --- breath puffs and snow motes in the cold night ---
  const p = G.player;
  G.breathT -= dt;
  if (isNight(G) && G.breathT <= 0) {
    G.breathT = 1.6;
    G.particles.push({
      x: p.x + p.facing * 14, y: p.y - 52,
      vx: p.facing * 12, vy: -8,
      life: 0.8, maxLife: 0.8, size: 4, colour: 'rgba(220,235,255,0.55)', grav: 0,
    });
  }
  if (p.cold > 50 && Math.random() < 0.35) {
    G.particles.push({
      x: p.x + (Math.random() - 0.5) * 120,
      y: p.y - 90 - Math.random() * 40,
      vx: (Math.random() - 0.5) * 10, vy: 22 + Math.random() * 18,
      life: 1.2, maxLife: 1.2, size: 1.6, colour: 'rgba(220,235,255,0.8)', grav: 0,
    });
  }

  // --- particles and floating labels ---
  for (const pt of G.particles) {
    pt.life -= dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += (pt.grav || 0) * dt;
  }
  G.particles = G.particles.filter((pt) => pt.life > 0);
  for (const f of G.floats) {
    f.life -= dt;
    f.y -= 26 * dt;
  }
  G.floats = G.floats.filter((f) => f.life > 0);

  // --- mouse click: gather, swing, or walk to the spot ---
  if (inp.clicked) {
    inp.clicked = false;
    const wx = inp.clickWorldX;
    const wy = inp.clickWorldY;
    const target = gatherableAt(G, wx, wy);
    if (target) {
      if (Math.abs(target.obj.x - p.x) <= CONFIG.GATHER.REACH) {
        inp.gatherQueued = true;
      } else {
        p.targetX = target.obj.x + (p.x < target.obj.x ? -50 : 50);
      }
    } else if (Math.abs(wx - p.x) < 120) {
      inp.swingQueued = true;
    } else {
      p.targetX = wx;
    }
  }

  updateCrackle(G.buildings.campfires.length > 0 && Math.abs(G.buildings.campfires[0].x - p.x) < 500);

  if (G.mode === 'gameover') {
    const stats = $('gameover-stats');
    if (stats) {
      stats.textContent = `DAYS SURVIVED ${G.day} · WOLVES DRIVEN OFF ${G.stats.wolves} · THINGS BUILT ${G.stats.built} · GATHERED ${G.stats.gathered}`;
    }
    show('gameover-screen', true);
    playSound('drone');
  }
}

// ---- the fixed-timestep loop: 60 Hz logic, decoupled from render ----
let last = 0;
let acc = 0;
function frame(t) {
  requestAnimationFrame(frame);
  if (!last) last = t;
  let dt = (t - last) / 1000;
  last = t;
  if (dt > 0.25) dt = 0.25;
  acc += dt;
  const step = 1 / 60;
  let n = 0;
  while (acc >= step && n < 5) {
    stepGame(G, step, input);
    acc -= step;
    n++;
  }
  render(G, ctx);
}

// ---- deterministic screenshot mode ----
if (shotName) {
  const rng = mulberry32(seed * 7919 + 13);
  Math.random = rng; // every random draw in the shot is seeded
  applyShot(G, shotName);
  const script = shotScript(shotName);
  const shotInput = createInput();
  for (let i = 0; i < script.steps; i++) {
    Object.assign(shotInput, script.inputAt(i));
    stepGame(G, 1 / 60, shotInput);
  }
  render(G, ctx);
  window.__shotReady = true;
  document.title = 'shot-ready';
} else {
  show('title-screen', true);
  requestAnimationFrame(frame);
}
