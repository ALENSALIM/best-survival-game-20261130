// Hearthlight Hollow — all sound is synthesised with WebAudio: no audio files,
// no network. The context starts only after the first user gesture; M mutes.
let ctx = null;
let muted = false;
let crackleTimer = null;

export function ensureAudio() {
  if (!ctx) {
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      ctx = null;
    }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function setMuted(m) {
  muted = m;
  if (ctx) {
    if (m && crackleTimer) { clearInterval(crackleTimer); crackleTimer = null; }
  }
}
export function isMuted() {
  return muted;
}

// A short burst of filtered noise — the raw material for chops, clinks and thuds.
function noiseBurst(ac, dur, filterFreq, gain, type = 'bandpass') {
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const filter = ac.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = filterFreq;
  const g = ac.createGain();
  g.gain.setValueAtTime(gain, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
  src.connect(filter).connect(g).connect(ac.destination);
  src.start();
}

function tone(ac, freq, dur, gain, type = 'sine', slideTo = null, delay = 0) {
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

export function playSound(name) {
  if (muted) return;
  const ac = ensureAudio();
  if (!ac) return;
  switch (name) {
    case 'chop': // wood thock: low knock + woody noise
      noiseBurst(ac, 0.09, 900, 0.5, 'lowpass');
      tone(ac, 160, 0.09, 0.35, 'triangle', 70);
      break;
    case 'clink': // stone clink: bright metallic ping
      tone(ac, 1900, 0.12, 0.22, 'sine', 1200);
      tone(ac, 2600, 0.08, 0.12, 'sine', 1800);
      noiseBurst(ac, 0.05, 3200, 0.18, 'highpass');
      break;
    case 'pluck': // berry pluck: soft pop
      tone(ac, 620, 0.1, 0.3, 'sine', 940);
      noiseBurst(ac, 0.05, 1600, 0.12);
      break;
    case 'eat': // munch: two soft crunches
      noiseBurst(ac, 0.07, 700, 0.4, 'lowpass');
      setTimeout(() => noiseBurst(ac, 0.07, 650, 0.35, 'lowpass'), 130);
      break;
    case 'build': // hammer: three wooden knocks
      for (let i = 0; i < 3; i++) {
        setTimeout(() => { noiseBurst(ac, 0.07, 1100, 0.45, 'bandpass'); tone(ac, 220, 0.06, 0.25, 'triangle', 140); }, i * 130);
      }
      break;
    case 'growl': // wolf growl: low sawtooth rumble with wobble
      tone(ac, 68, 0.9, 0.32, 'sawtooth', 46);
      tone(ac, 92, 0.7, 0.18, 'sawtooth', 58, 0.1);
      break;
    case 'hurt': // hurt thud
      noiseBurst(ac, 0.16, 320, 0.6, 'lowpass');
      tone(ac, 130, 0.18, 0.4, 'sine', 60);
      break;
    case 'swing': // torch whoosh
      noiseBurst(ac, 0.18, 900, 0.3, 'bandpass');
      break;
    case 'deny': // dull refusal buzz
      tone(ac, 140, 0.12, 0.25, 'square', 110);
      break;
    case 'chime': // daybreak chime: two clear bells
      tone(ac, 880, 0.9, 0.16, 'sine');
      tone(ac, 1318, 1.1, 0.12, 'sine', null, 0.12);
      break;
    case 'drone': // nightfall drone: low dark hum
      tone(ac, 55, 1.8, 0.22, 'sine', 49);
      tone(ac, 82, 1.6, 0.1, 'triangle', 73, 0.1);
      break;
    case 'click':
      tone(ac, 700, 0.05, 0.2, 'sine', 500);
      break;
    case 'sleep':
      tone(ac, 523, 0.5, 0.14, 'sine');
      tone(ac, 659, 0.6, 0.14, 'sine', null, 0.18);
      tone(ac, 784, 0.9, 0.14, 'sine', null, 0.36);
      break;
    default:
      break;
  }
}

// A soft looping campfire crackle while a campfire is on screen. Called once per
// frame by main.js; it schedules its own pops.
export function updateCrackle(hasFire) {
  if (muted || !hasFire) {
    if (crackleTimer) { clearInterval(crackleTimer); crackleTimer = null; }
    return;
  }
  const ac = ensureAudio();
  if (!ac) return;
  if (!crackleTimer) {
    crackleTimer = setInterval(() => {
      if (!muted && Math.random() < 0.6) noiseBurst(ac, 0.04 + Math.random() * 0.05, 1800 + Math.random() * 2200, 0.05 + Math.random() * 0.08, 'bandpass');
    }, 170);
  }
}
