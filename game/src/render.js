// Hearthlight Hollow — rendering: the valley, Wren, the Gloomhounds, the firelight
// and the DOM HUD. All art is drawn in code on a 1280x720 canvas; the camera
// follows Wren across the three-screen-wide valley with parallax ridges.
import { CONFIG, SLOTS, SLOT_LABELS, skyAt } from './config.js';
import { groundHeight } from './world.js';
import { isNight } from './player.js';

let hudHp = 100;
let hudHunger = 100;

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function parseColour(c) {
  if (c.startsWith('#')) return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  const m = c.match(/rgb\((\d+),(\d+),(\d+)\)/);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : [0, 0, 0];
}

function mixHex(h1, h2, t) {
  const a = parseColour(h1);
  const b = parseColour(h2);
  return `rgb(${Math.round(lerp(a[0], b[0], t))},${Math.round(lerp(a[1], b[1], t))},${Math.round(lerp(a[2], b[2], t))})`;
}

// Camera follows Wren, clamped to the valley.
export function cameraX(G) {
  const target = G.player.x - CONFIG.VIEW_W / 2;
  return clamp(target, 0, CONFIG.WORLD_WIDTH - CONFIG.VIEW_W);
}

export function render(G, ctx) {
  const cam = cameraX(G);
  G.camX = cam;
  const shakeX = G.shake > 0 ? (Math.random() - 0.5) * G.shake : 0;
  const shakeY = G.shake > 0 ? (Math.random() - 0.5) * G.shake : 0;
  ctx.save();
  ctx.translate(-cam + shakeX, shakeY);
  drawSky(G, ctx, cam);
  drawRidges(G, ctx, cam);
  drawTerrain(G, ctx, cam);
  drawPond(G, ctx);
  drawSignpostAndHearth(G, ctx);
  drawWorldObjects(G, ctx);
  drawBuildings(G, ctx);
  drawWolves(G, ctx);
  drawWren(G, ctx);
  drawParticles(G, ctx);
  drawFloats(G, ctx);
  drawLighting(G, ctx, cam);
  ctx.restore();
  updateHUD(G);
}

// ---- sky, sun, moon, stars ----
function drawSky(G, ctx, cam) {
  const sky = skyAt(G.clock);
  const grad = ctx.createLinearGradient(0, 0, 0, CONFIG.VIEW_H);
  grad.addColorStop(0, sky.top);
  grad.addColorStop(0.62, sky.horizon);
  grad.addColorStop(1, mixHex(sky.horizon, '#3d5a3a', 0.25));
  ctx.fillStyle = grad;
  ctx.fillRect(cam - 20, -20, CONFIG.VIEW_W + 40, CONFIG.VIEW_H + 40);

  const night = isNight(G);
  // Stars, visible at night.
  if (sky.darkness > 0.25) {
    ctx.save();
    ctx.globalAlpha = (sky.darkness - 0.25) / 0.75;
    for (const s of G.world.stars) {
      const tw = 0.5 + 0.5 * Math.sin(G.time * 1.7 + s.tw);
      ctx.globalAlpha = ((sky.darkness - 0.25) / 0.75) * (0.4 + 0.6 * tw);
      ctx.fillStyle = '#e8ecff';
      ctx.beginPath();
      ctx.arc(cam + s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Sun by day, moon by night, travelling across the sky with the clock.
  if (!night) {
    const t = G.clock / CONFIG.DAY_SECONDS; // 0..1 across the day
    const sx = cam + 120 + t * (CONFIG.VIEW_W - 240);
    const sy = 150 - Math.sin(t * Math.PI) * 95;
    const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, 90);
    glow.addColorStop(0, 'rgba(255,236,170,0.9)');
    glow.addColorStop(1, 'rgba(255,236,170,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - 90, sy - 90, 180, 180);
    ctx.fillStyle = '#ffdf6b';
    ctx.beginPath();
    ctx.arc(sx, sy, 30, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const t = (G.clock - CONFIG.DAY_SECONDS) / CONFIG.NIGHT_SECONDS;
    const mx = cam + 140 + t * (CONFIG.VIEW_W - 280);
    const my = 130 - Math.sin(t * Math.PI) * 60;
    const glow = ctx.createRadialGradient(mx, my, 4, mx, my, 70);
    glow.addColorStop(0, 'rgba(210,220,255,0.5)');
    glow.addColorStop(1, 'rgba(210,220,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(mx - 70, my - 70, 140, 140);
    ctx.fillStyle = '#e8ecff';
    ctx.beginPath();
    ctx.arc(mx, my, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(160,170,210,0.6)';
    ctx.beginPath();
    ctx.arc(mx - 8, my - 5, 5, 0, Math.PI * 2);
    ctx.arc(mx + 7, my + 8, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Drifting mist bands.
  ctx.save();
  ctx.globalAlpha = 0.10 + sky.darkness * 0.12;
  ctx.fillStyle = '#dfe8f2';
  for (let i = 0; i < 3; i++) {
    const my = 300 + i * 90;
    const off = ((G.time * (6 + i * 3) + i * 500) % (CONFIG.WORLD_WIDTH + 800)) - 400;
    ctx.beginPath();
    ctx.ellipse(off, my, 420, 26, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// Distant pine ridges, fading into mist — two parallax layers.
function drawRidges(G, ctx, cam) {
  const sky = skyAt(G.clock);
  const d = sky.darkness;
  const layers = [
    { f: 0.18, base: 430, amp: 46, col: mixHex('#7d9bb5', '#1a2340', d), alpha: 0.75 },
    { f: 0.42, base: 490, amp: 38, col: mixHex('#5c7d68', '#141b33', d), alpha: 0.9 },
  ];
  for (const L of layers) {
    ctx.save();
    ctx.globalAlpha = L.alpha;
    ctx.fillStyle = L.col;
    ctx.beginPath();
    ctx.moveTo(cam - 20, CONFIG.VIEW_H);
    const off = cam * L.f;
    for (let sx = -20; sx <= CONFIG.VIEW_W + 20; sx += 16) {
      const wx = sx + off;
      const y = L.base + Math.sin(wx * 0.006) * L.amp + Math.sin(wx * 0.017 + 2) * 14;
      ctx.lineTo(cam + sx, y);
    }
    ctx.lineTo(cam + CONFIG.VIEW_W + 20, CONFIG.VIEW_H);
    ctx.closePath();
    ctx.fill();
    // Pine silhouettes along the ridge.
    ctx.fillStyle = L.col;
    for (let sx = 0; sx < CONFIG.VIEW_W; sx += 90) {
      const wx = sx + off;
      const y = L.base + Math.sin(wx * 0.006) * L.amp + Math.sin(wx * 0.017 + 2) * 14;
      const h = 26 + ((wx * 7) % 20);
      ctx.beginPath();
      ctx.moveTo(cam + sx, y - h);
      ctx.lineTo(cam + sx - 9, y);
      ctx.lineTo(cam + sx + 9, y);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

// Rolling mossy ground with a dirt path winding past the hearth to the pond.
function drawTerrain(G, ctx, cam) {
  const sky = skyAt(G.clock);
  const d = sky.darkness;
  ctx.beginPath();
  ctx.moveTo(cam - 20, CONFIG.VIEW_H + 20);
  for (let sx = -20; sx <= CONFIG.VIEW_W + 20; sx += 16) {
    ctx.lineTo(cam + sx, groundHeight(cam + sx));
  }
  ctx.lineTo(cam + CONFIG.VIEW_W + 20, CONFIG.VIEW_H + 20);
  ctx.closePath();
  const grad = ctx.createLinearGradient(0, 480, 0, CONFIG.VIEW_H);
  grad.addColorStop(0, mixHex('#6da24f', '#232d3a', d));
  grad.addColorStop(0.25, mixHex('#557f3e', '#1d2632', d));
  grad.addColorStop(1, mixHex('#4a3826', '#171c26', d));
  ctx.fillStyle = grad;
  ctx.fill();

  // Dirt path from the hearth toward the pond.
  ctx.save();
  ctx.fillStyle = mixHex('#9a7d54', '#2c2a33', d);
  const x0 = Math.max(cam, 560);
  const x1 = Math.min(cam + CONFIG.VIEW_W, 2050);
  for (let x = x0; x < x1; x += 14) {
    const y = groundHeight(x) + 4;
    ctx.beginPath();
    ctx.ellipse(x, y, 16, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawPond(G, ctx) {
  const sky = skyAt(G.clock);
  const d = sky.darkness;
  const { x, w } = G.world.pond;
  const y = groundHeight(x) + 8;
  ctx.save();
  const grad = ctx.createLinearGradient(0, y - 18, 0, y + 22);
  grad.addColorStop(0, mixHex('#a8d8ee', '#1a2348', d));
  grad.addColorStop(1, mixHex('#4f8fb8', '#101736', d));
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(x, y, w / 2, 20, 0, 0, Math.PI * 2);
  ctx.fill();
  // Glinting sky reflection.
  ctx.strokeStyle = `rgba(255,255,255,${0.5 - d * 0.35})`;
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    const gx = x - w / 3 + i * (w / 5) + Math.sin(G.time * 1.3 + i * 2) * 8;
    ctx.beginPath();
    ctx.moveTo(gx - 26, y - 6 + i * 5);
    ctx.lineTo(gx + 26, y - 6 + i * 5);
    ctx.stroke();
  }
  ctx.restore();
}

function drawSignpostAndHearth(G, ctx) {
  const sky = skyAt(G.clock);
  const d = sky.darkness;
  // Broken signpost reading MOSSFEN HOLLOW.
  const sx = G.world.signpost.x;
  const sy = groundHeight(sx);
  ctx.save();
  ctx.fillStyle = mixHex('#6b4a2c', '#241d18', d);
  ctx.fillRect(sx - 4, sy - 86, 8, 86);
  ctx.save();
  ctx.translate(sx, sy - 78);
  ctx.rotate(-0.06);
  ctx.fillStyle = mixHex('#8a6a42', '#2e241a', d);
  ctx.fillRect(-52, -14, 104, 28);
  ctx.fillStyle = mixHex('#3a2a18', '#d8cfc0', d * 0.4);
  ctx.font = 'bold 11px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('MOSSFEN', 0, -1);
  ctx.fillText('HOLLOW', 0, 11);
  ctx.restore();
  ctx.restore();

  // Ruined stone hearth where the story starts — cold grey stones, dead ash.
  const hx = G.world.hearth.x;
  const hy = groundHeight(hx);
  ctx.save();
  ctx.fillStyle = mixHex('#8d8d94', '#3a3a44', d);
  for (let i = 0; i < 7; i++) {
    const a = Math.PI * (0.15 + (i / 6) * 0.7);
    const px = hx + Math.cos(a) * 46;
    const py = hy - 6 - Math.sin(a) * 10;
    ctx.beginPath();
    ctx.ellipse(px, py, 13, 9, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = mixHex('#5a5a60', '#23232c', d);
  ctx.beginPath();
  ctx.ellipse(hx, hy - 2, 34, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// ---- valley objects ----
function drawWorldObjects(G, ctx) {
  const sky = skyAt(G.clock);
  const d = sky.darkness;
  const cam = G.camX;

  // Grass swaying in the foreground.
  ctx.save();
  ctx.strokeStyle = mixHex('#7fb35a', '#2c3a2e', d);
  ctx.lineWidth = 2;
  for (const g of G.world.grass) {
    if (g.x < cam - 40 || g.x > cam + CONFIG.VIEW_W + 40) continue;
    const y = groundHeight(g.x);
    const sway = Math.sin(G.time * 1.6 + g.sway) * 3;
    ctx.beginPath();
    ctx.moveTo(g.x, y);
    ctx.quadraticCurveTo(g.x + sway * 0.4, y - g.h * 0.6, g.x + sway, y - g.h);
    ctx.moveTo(g.x + 4, y);
    ctx.quadraticCurveTo(g.x + 4 + sway * 0.3, y - g.h * 0.5, g.x + 4 + sway * 0.8, y - g.h * 0.8);
    ctx.stroke();
  }
  ctx.restore();

  // Flowers.
  for (const f of G.world.flowers) {
    if (f.x < cam - 20 || f.x > cam + CONFIG.VIEW_W + 20) continue;
    const y = groundHeight(f.x);
    ctx.fillStyle = mixHex('#5c8a44', '#2c3a2e', d);
    ctx.fillRect(f.x, y - 10, 2, 10);
    ctx.fillStyle = f.colour;
    ctx.beginPath();
    ctx.arc(f.x + 1, y - 12, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fallen logs.
  for (const log of G.world.logs) {
    if (log.hp <= 0) continue;
    const y = groundHeight(log.x);
    ctx.save();
    ctx.translate(log.x, y - 10);
    ctx.fillStyle = mixHex('#8a6a42', '#2e241a', d);
    ctx.beginPath();
    ctx.ellipse(0, 0, 34, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = mixHex('#b08d5f', '#4a3826', d);
    ctx.beginPath();
    ctx.ellipse(32, 0, 7, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = mixHex('#6b4a2c', '#241d18', d);
    ctx.beginPath();
    ctx.ellipse(32, 0, 4, 6, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Mushroom clusters.
  for (const m of G.world.mushrooms) {
    if (m.count <= 0) continue;
    const y = groundHeight(m.x);
    for (let i = 0; i < m.count; i++) {
      const mx = m.x - 10 + i * 10;
      ctx.fillStyle = mixHex('#e8dcc8', '#8a8090', d);
      ctx.fillRect(mx - 2, y - 12, 4, 12);
      ctx.fillStyle = mixHex('#d97b8f', '#6b3244', d);
      ctx.beginPath();
      ctx.arc(mx, y - 12, 7, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.fillRect(mx - 4, y - 16, 2, 2);
      ctx.fillRect(mx + 2, y - 15, 2, 2);
    }
  }

  // Berry bushes.
  for (const b of G.world.bushes) {
    const y = groundHeight(b.x);
    ctx.save();
    ctx.fillStyle = mixHex('#3f6b34', '#1c2b1e', d);
    ctx.beginPath();
    ctx.arc(b.x - 14, y - 22, 18, 0, Math.PI * 2);
    ctx.arc(b.x + 12, y - 26, 20, 0, Math.PI * 2);
    ctx.arc(b.x, y - 14, 20, 0, Math.PI * 2);
    ctx.fill();
    if (b.berries > 0) {
      ctx.fillStyle = '#d94f5c';
      for (let i = 0; i < b.berries; i++) {
        const bx = b.x - 22 + (i % 4) * 14;
        const by = y - 34 + Math.floor(i / 4) * 12;
        ctx.beginPath();
        ctx.arc(bx, by, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.beginPath();
        ctx.arc(bx - 1, by - 1, 1.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#d94f5c';
      }
    }
    ctx.restore();
  }

  // Boulders.
  for (const b of G.world.boulders) {
    if (b.hp <= 0) continue;
    const y = groundHeight(b.x);
    const sh = b.shake > 0 ? Math.sin(G.time * 42) * b.shake * 8 : 0;
    ctx.save();
    ctx.translate(b.x + sh, y);
    ctx.fillStyle = mixHex('#8a8f99', '#3c4048', d);
    ctx.beginPath();
    ctx.moveTo(-26 * b.size, 0);
    ctx.lineTo(-20 * b.size, -30 * b.size);
    ctx.lineTo(4 * b.size, -38 * b.size);
    ctx.lineTo(26 * b.size, -18 * b.size);
    ctx.lineTo(24 * b.size, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = mixHex('#a8adb8', '#4c525e', d);
    ctx.beginPath();
    ctx.moveTo(-20 * b.size, -30 * b.size);
    ctx.lineTo(4 * b.size, -38 * b.size);
    ctx.lineTo(10 * b.size, -22 * b.size);
    ctx.lineTo(-8 * b.size, -18 * b.size);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Trees — pines and birches; a felled tree lies on the ground.
  for (const t of G.world.trees) {
    const y = groundHeight(t.x);
    const sh = t.shake > 0 ? Math.sin(G.time * 40) * t.shake * 7 : 0;
    ctx.save();
    ctx.translate(t.x + sh, y);
    if (t.fallen) {
      ctx.rotate(-Math.PI / 2.15);
      ctx.translate(0, -t.size * 40);
      drawTreeShape(ctx, t, d, true);
      ctx.restore();
      continue;
    }
    drawTreeShape(ctx, t, d, false);
    ctx.restore();
  }
}

function drawTreeShape(ctx, t, d, fallen) {
  const s = t.size;
  if (t.kind === 'pine') {
    ctx.fillStyle = mixHex('#5a3d24', '#241a10', d);
    ctx.fillRect(-5 * s, -34 * s, 10 * s, 34 * s);
    ctx.fillStyle = mixHex('#2f5d33', '#16281a', d);
    for (let i = 0; i < 3; i++) {
      const w = (52 - i * 12) * s;
      const ty = -30 * s - i * 34 * s;
      ctx.beginPath();
      ctx.moveTo(0, ty - 34 * s);
      ctx.lineTo(-w / 2, ty);
      ctx.lineTo(w / 2, ty);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = mixHex('#3f7a44', '#1e3622', d);
    ctx.beginPath();
    ctx.moveTo(0, -132 * s);
    ctx.lineTo(-26 * s, -98 * s);
    ctx.lineTo(26 * s, -98 * s);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillStyle = mixHex('#e8e2d4', '#6a6558', d);
    ctx.fillRect(-5 * s, -96 * s, 10 * s, 96 * s);
    ctx.fillStyle = mixHex('#3a3a3a', '#1a1a1a', d);
    ctx.fillRect(-5 * s, -70 * s, 10 * s, 3 * s);
    ctx.fillRect(-5 * s, -44 * s, 10 * s, 3 * s);
    ctx.fillStyle = mixHex('#7fae4e', '#2e4423', d);
    ctx.beginPath();
    ctx.arc(-16 * s, -104 * s, 26 * s, 0, Math.PI * 2);
    ctx.arc(16 * s, -108 * s, 24 * s, 0, Math.PI * 2);
    ctx.arc(0, -122 * s, 28 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = mixHex('#93c25e', '#3a552b', d);
    ctx.beginPath();
    ctx.arc(-8 * s, -116 * s, 16 * s, 0, Math.PI * 2);
    ctx.fill();
  }
  if (fallen) {
    // Scattered leaves where the tree came down.
    ctx.fillStyle = mixHex('#7fae4e', '#2e4423', d);
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.arc(-40 + i * 18, 8 + (i % 2) * 6, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// ---- buildings ----
function drawBuildings(G, ctx) {
  const sky = skyAt(G.clock);
  const d = sky.darkness;
  for (const fire of G.buildings.campfires) {
    const y = groundHeight(fire.x);
    // Stone ring.
    ctx.fillStyle = mixHex('#8d8d94', '#3a3a44', d);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.ellipse(fire.x + Math.cos(a) * 26, y - 4 + Math.sin(a) * 5, 9, 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Log teepee.
    ctx.strokeStyle = mixHex('#6b4a2c', '#241d18', d);
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(fire.x - 12, y - 4);
    ctx.lineTo(fire.x + 2, y - 26);
    ctx.moveTo(fire.x + 12, y - 4);
    ctx.lineTo(fire.x - 2, y - 26);
    ctx.stroke();
    // Flames: three flickering teardrops.
    const fl = 1 + Math.sin(G.time * 11 + fire.x) * 0.12 + Math.sin(G.time * 23) * 0.07;
    drawFlame(ctx, fire.x, y - 24, 26 * fl, '#ff7b2f');
    drawFlame(ctx, fire.x, y - 22, 17 * fl, '#ffb347');
    drawFlame(ctx, fire.x, y - 20, 10 * fl, '#ffe9a8');
  }
  for (const s of G.buildings.shelters) {
    const y = groundHeight(s.x);
    ctx.save();
    ctx.strokeStyle = mixHex('#6b4a2c', '#241d18', d);
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(s.x - 52, y);
    ctx.lineTo(s.x - 44, y - 78);
    ctx.moveTo(s.x + 52, y);
    ctx.lineTo(s.x + 44, y - 78);
    ctx.stroke();
    // Slanted plank roof.
    ctx.fillStyle = mixHex('#8a6a42', '#2e241a', d);
    ctx.save();
    ctx.translate(s.x, y - 82);
    ctx.rotate(0.22);
    for (let i = 0; i < 5; i++) {
      ctx.fillRect(-58 + i * 2, -8 + i * 3, 118, 9);
    }
    ctx.restore();
    // Moss on the roof.
    ctx.fillStyle = mixHex('#5c8a44', '#24351f', d);
    ctx.beginPath();
    ctx.ellipse(s.x + 6, y - 88, 34, 8, 0.16, 0, Math.PI * 2);
    ctx.fill();
    // Bedroll under the lean-to.
    ctx.fillStyle = mixHex('#7a5a8f', '#33263d', d);
    ctx.beginPath();
    ctx.ellipse(s.x - 6, y - 6, 26, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  for (const t of G.buildings.torches) {
    const y = groundHeight(t.x);
    ctx.save();
    ctx.fillStyle = mixHex('#6b4a2c', '#241d18', d);
    ctx.fillRect(t.x - 3, y - 44, 6, 44);
    ctx.fillStyle = mixHex('#3a2a18', '#1c140c', d);
    ctx.fillRect(t.x - 5, y - 52, 10, 10);
    drawFlame(ctx, t.x, y - 52, 12 + Math.sin(G.time * 13 + t.x) * 1.5, '#ff9a3c');
    drawFlame(ctx, t.x, y - 51, 7, '#ffe9a8');
    ctx.restore();
  }
}

function drawFlame(ctx, x, y, h, colour) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(x, y - h);
  ctx.bezierCurveTo(x + h * 0.42, y - h * 0.55, x + h * 0.3, y - h * 0.1, x, y);
  ctx.bezierCurveTo(x - h * 0.3, y - h * 0.1, x - h * 0.42, y - h * 0.55, x, y - h);
  ctx.fill();
}

// ---- Gloomhounds ----
function drawWolves(G, ctx) {
  const sky = skyAt(G.clock);
  const d = sky.darkness;
  for (const w of G.wolves) {
    const y = w.y;
    const lunge = w.state === 'lunge';
    const stretch = lunge ? 1.35 : 1;
    ctx.save();
    ctx.translate(w.x, y);
    ctx.scale(w.facing * stretch, 1 / Math.sqrt(stretch));
    const body = mixHex('#23232e', '#0c0c14', 0.4 + d * 0.3);
    // Tail.
    ctx.strokeStyle = body;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-26, -34);
    ctx.quadraticCurveTo(-42, -40 - Math.sin(G.time * 3 + w.runPhase) * 4, -46, -26);
    ctx.stroke();
    // Legs — running cycle, stretched forward in a lunge.
    const ph = w.runPhase;
    const legSwing = w.state === 'stalk' ? Math.sin(ph) * 6 : Math.sin(ph) * 12;
    ctx.strokeStyle = body;
    ctx.lineWidth = 5;
    const legs = lunge
      ? [[-14, -18, -30, 0], [14, -18, 30, 0], [-8, -18, -22, 0], [8, -18, 22, 0]]
      : [[-16, -18, -16 + legSwing, 0], [16, -18, 16 - legSwing, 0], [-8, -18, -8 - legSwing, 0], [8, -18, 8 + legSwing, 0]];
    for (const [x1, y1, x2, y2] of legs) {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
    // Body — gaunt, low-slung.
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(0, -30, 30, 13, lunge ? 0.12 : 0, 0, Math.PI * 2);
    ctx.fill();
    // Head with pointed ears.
    ctx.beginPath();
    ctx.ellipse(28, -44, 13, 9, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(22, -50);
    ctx.lineTo(24, -60);
    ctx.lineTo(30, -51);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(30, -51);
    ctx.lineTo(33, -61);
    ctx.lineTo(38, -50);
    ctx.closePath();
    ctx.fill();
    // Snout.
    ctx.beginPath();
    ctx.ellipse(40, -42, 7, 4.5, 0.2, 0, Math.PI * 2);
    ctx.fill();
    // Pale glowing eyes — the thing a player sees first in the dark.
    ctx.save();
    ctx.shadowColor = '#bfe8ff';
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#d8f2ff';
    ctx.beginPath();
    ctx.arc(30, -47, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(36, -46, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.restore();
  }
}

// ---- Wren ----
function drawWren(G, ctx) {
  const p = G.player;
  const sky = skyAt(G.clock);
  const d = sky.darkness;
  const y = p.y;
  const bob = p.moving && p.onGround ? Math.abs(Math.sin(p.walkPhase)) * 2 : Math.sin(G.time * 2) * 0.8;
  ctx.save();
  ctx.translate(p.x, y - bob);
  ctx.scale(p.facing, 1);

  // Boots.
  const step = p.moving && p.onGround ? Math.sin(p.walkPhase) * 7 : 0;
  ctx.fillStyle = mixHex('#4a3220', '#241a10', d);
  ctx.fillRect(-9 + step, -8, 9, 8);
  ctx.fillRect(1 - step, -8, 9, 8);

  // Moss-green hooded cloak.
  ctx.fillStyle = mixHex('#4d7a3f', '#243d1f', d);
  ctx.beginPath();
  ctx.moveTo(0, -62);
  ctx.quadraticCurveTo(13, -58, 15, -38);
  ctx.lineTo(17, -8);
  ctx.quadraticCurveTo(8, -4, 0, -6);
  ctx.quadraticCurveTo(-8, -4, -17, -8);
  ctx.lineTo(-15, -38);
  ctx.quadraticCurveTo(-13, -58, 0, -62);
  ctx.fill();
  // Cloak shading and hem.
  ctx.fillStyle = mixHex('#3c6132', '#1c3018', d);
  ctx.beginPath();
  ctx.moveTo(-15, -38);
  ctx.lineTo(-17, -8);
  ctx.quadraticCurveTo(-8, -4, 0, -6);
  ctx.lineTo(0, -30);
  ctx.closePath();
  ctx.fill();
  // Hood.
  ctx.fillStyle = mixHex('#557f45', '#2a4523', d);
  ctx.beginPath();
  ctx.arc(0, -56, 13, Math.PI * 0.95, Math.PI * 2.05);
  ctx.quadraticCurveTo(13, -44, 0, -42);
  ctx.quadraticCurveTo(-13, -44, -13, -56);
  ctx.fill();
  // Face in shadow, two determined eyes.
  ctx.fillStyle = mixHex('#2c2016', '#120d08', d);
  ctx.beginPath();
  ctx.ellipse(2, -52, 8, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffe9c8';
  ctx.beginPath();
  ctx.arc(0, -53, 1.4, 0, Math.PI * 2);
  ctx.arc(5, -53, 1.4, 0, Math.PI * 2);
  ctx.fill();

  // Woven satchel at the hip.
  ctx.fillStyle = mixHex('#8a6a42', '#3a2c1a', d);
  ctx.fillRect(-16, -30, 9, 11);
  ctx.strokeStyle = mixHex('#5a3d24', '#241a10', d);
  ctx.lineWidth = 1;
  ctx.strokeRect(-16, -30, 9, 11);

  // Brass lantern in the front hand — the warm light Wren carries.
  const lx = 18;
  const ly = -30;
  ctx.strokeStyle = mixHex('#3a2a18', '#1c140c', d);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(8, -38);
  ctx.lineTo(lx, ly - 6);
  ctx.stroke();
  ctx.fillStyle = mixHex('#c9a227', '#6b5514', d);
  ctx.fillRect(lx - 3, ly - 8, 9, 13);
  ctx.fillStyle = '#ffe9a8';
  ctx.fillRect(lx - 1, ly - 5, 5, 7);

  // Hatchet or torch swing: an arc in front of Wren.
  if (p.swingT > 0) {
    const prog = 1 - p.swingT / 0.32;
    const ang = -1.4 + prog * 2.2;
    const hx = 14 + Math.cos(ang) * 26;
    const hy = -36 + Math.sin(ang) * 26;
    ctx.strokeStyle = mixHex('#6b4a2c', '#2e241a', d);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(8, -36);
    ctx.lineTo(hx, hy);
    ctx.stroke();
    if (p.torchLit) {
      ctx.save();
      ctx.shadowColor = '#ffb347';
      ctx.shadowBlur = 12;
      ctx.fillStyle = '#ff9a3c';
      ctx.beginPath();
      ctx.arc(hx, hy - 4, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      ctx.fillStyle = mixHex('#9aa0ad', '#4c525e', d);
      ctx.beginPath();
      ctx.arc(hx, hy, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    // Swing arc trail.
    ctx.strokeStyle = 'rgba(255,233,168,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(8, -36, 30, -1.4, -1.4 + prog * 2.2);
    ctx.stroke();
  }
  ctx.restore();
}

// ---- particles, floating labels, lighting ----
function drawParticles(G, ctx) {
  for (const pt of G.particles) {
    const a = Math.max(0, pt.life / pt.maxLife);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = pt.colour;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawFloats(G, ctx) {
  ctx.save();
  ctx.font = 'bold 17px Georgia, serif';
  ctx.textAlign = 'center';
  for (const f of G.floats) {
    const a = Math.max(0, f.life / f.maxLife);
    ctx.globalAlpha = a;
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(20,16,8,0.8)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.colour;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.restore();
}

function drawLighting(G, ctx, cam) {
  const sky = skyAt(G.clock);
  const d = sky.darkness;
  const p = G.player;

  // Night darkness, then warm pools of light cut back into it.
  if (d > 0.02) {
    ctx.save();
    ctx.fillStyle = `rgba(8,10,38,${d * 0.58})`;
    ctx.fillRect(cam - 20, -20, CONFIG.VIEW_W + 40, CONFIG.VIEW_H + 40);
    ctx.globalCompositeOperation = 'lighter';
    const glow = (x, y, r, colour, alpha) => {
      const g = ctx.createRadialGradient(x, y, 4, x, y, r);
      g.addColorStop(0, colour.replace('A', String(alpha)));
      g.addColorStop(1, colour.replace('A', '0'));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    };
    for (const fire of G.buildings.campfires) {
      const fl = 1 + Math.sin(G.time * 9 + fire.x) * 0.08;
      glow(fire.x, groundHeight(fire.x) - 22, CONFIG.BUILD.FIRE_LIGHT_RADIUS * fl, 'rgba(255,150,50,A)', 0.4);
    }
    for (const t of G.buildings.torches) {
      glow(t.x, groundHeight(t.x) - 48, CONFIG.BUILD.TORCH_RADIUS, 'rgba(255,160,60,A)', 0.4);
    }
    // Wren's lantern.
    glow(p.x, p.y - 30, CONFIG.BUILD.LANTERN_RADIUS, 'rgba(255,200,110,A)', 0.28);
    if (p.torchLit) glow(p.x + 18 * p.facing, p.y - 30, CONFIG.BUILD.TORCH_RADIUS, 'rgba(255,170,70,A)', 0.35);
    ctx.restore();
  }

  // Fireflies in the dark.
  if (d > 0.4) {
    ctx.save();
    for (const f of G.world.fireflies) {
      if (f.x < cam - 20 || f.x > cam + CONFIG.VIEW_W + 20) continue;
      const pulse = 0.3 + 0.7 * Math.max(0, Math.sin(G.time * 2.2 + f.phase));
      const fy = f.y + Math.sin(G.time * 0.9 + f.phase) * 14;
      const fx = f.x + Math.cos(G.time * 0.6 + f.phase) * 18;
      ctx.globalAlpha = pulse * (d - 0.3);
      ctx.fillStyle = '#d8f7a0';
      ctx.beginPath();
      ctx.arc(fx, fy, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Red vignette when hurt.
  if (G.flash > 0) {
    ctx.save();
    const g = ctx.createRadialGradient(cam + 640, 360, 240, cam + 640, 360, 720);
    g.addColorStop(0, 'rgba(200,30,30,0)');
    g.addColorStop(1, `rgba(200,30,30,${G.flash * 0.55})`);
    ctx.fillStyle = g;
    ctx.fillRect(cam - 20, -20, CONFIG.VIEW_W + 40, CONFIG.VIEW_H + 40);
    ctx.restore();
  }

  // Cold blue edge when the cold meter is high.
  if (p.cold > 55) {
    ctx.save();
    const a = ((p.cold - 55) / 45) * 0.28;
    const g = ctx.createRadialGradient(cam + 640, 360, 260, cam + 640, 360, 720);
    g.addColorStop(0, 'rgba(120,180,255,0)');
    g.addColorStop(1, `rgba(120,180,255,${a})`);
    ctx.fillStyle = g;
    ctx.fillRect(cam - 20, -20, CONFIG.VIEW_W + 40, CONFIG.VIEW_H + 40);
    ctx.restore();
  }
}

// ---- DOM HUD ----
export function updateHUD(G) {
  const p = G.player;
  // Bars animate: the displayed value eases toward the real one.
  hudHp = lerp(hudHp, p.health, 0.12);
  hudHunger = lerp(hudHunger, p.hunger, 0.12);
  const hpFill = document.getElementById('hp-fill');
  if (hpFill) {
    hpFill.style.width = `${hudHp}%`;
    document.getElementById('hp-num').textContent = `${Math.ceil(p.health)}`;
    document.getElementById('hunger-fill').style.width = `${hudHunger}%`;
    document.getElementById('hunger-num').textContent = `${Math.ceil(p.hunger)}`;
  }
  const coldWrap = document.getElementById('cold-wrap');
  if (coldWrap) {
    const showCold = isNight(G) || p.cold > 1;
    coldWrap.style.display = showCold ? 'flex' : 'none';
    document.getElementById('cold-fill').style.width = `${p.cold}%`;
  }
  const dayLabel = document.getElementById('day-label');
  if (dayLabel) dayLabel.textContent = `DAY ${G.day}`;
  const dial = document.getElementById('dial');
  if (dial) {
    const ang = (G.clock / CONFIG.DAY_LENGTH) * 360;
    const sun = document.getElementById('dial-sun');
    const moon = document.getElementById('dial-moon');
    sun.style.transform = `rotate(${ang}deg) translateY(-26px)`;
    moon.style.transform = `rotate(${ang + 180}deg) translateY(-26px)`;
    dial.classList.toggle('night', isNight(G));
  }
  const wolvesEl = document.getElementById('wolves-count');
  if (wolvesEl) wolvesEl.textContent = `${G.stats.wolves}`;
  const builtEl = document.getElementById('built-count');
  if (builtEl) builtEl.textContent = `${G.stats.built}`;
  const hotbar = document.getElementById('hotbar');
  if (hotbar) {
    const slots = hotbar.children;
    for (let i = 0; i < SLOTS.length; i++) {
      const name = SLOTS[i];
      const slot = slots[i];
      if (!slot) continue;
      slot.querySelector('.count').textContent = p.inv[name];
      slot.classList.toggle('selected', p.selected === i);
      slot.classList.toggle('empty', p.inv[name] === 0);
    }
  }
  const msg = document.getElementById('message');
  if (msg) {
    if (G.message && G.message.t > 0) {
      msg.textContent = G.message.text;
      msg.style.opacity = '1';
    } else {
      msg.style.opacity = '0';
    }
  }
  const muteBtn = document.getElementById('mute-btn');
  if (muteBtn) muteBtn.textContent = G.muted ? 'SOUND OFF' : 'SOUND ON';
}

// Small helper used by main.js to reset the animated bars on a fresh run.
export function resetHudBars() {
  hudHp = 100;
  hudHunger = 100;
}
