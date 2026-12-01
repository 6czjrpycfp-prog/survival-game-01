// EMBERWOOD — audio.js
// Every sound is synthesised with WebAudio: no audio files, no network.
// The context is created on the first real input (browsers demand a gesture).

let ctx = null;
let master = null;
let muted = false;
let crackleNodes = null;
let unlocked = false; // true only after a real user gesture (browsers demand one)

function ensureCtx() {
  if (!unlocked) return null;
  if (ctx) return ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
  } catch {
    ctx = null;
  }
  return ctx;
}

/** Call from the first key/click so later sounds are allowed to play. */
export function unlockAudio() {
  unlocked = true;
  const c = ensureCtx();
  if (c && c.state === 'suspended') c.resume().catch(() => {});
}

export function setMuted(m) {
  muted = m;
  if (master) master.gain.value = m ? 0 : 0.5;
}
export function isMuted() {
  return muted;
}

/** A short oscillator blip with a pitch slide and a decay. */
function blip(freqFrom, freqTo, dur, type, vol, when = 0) {
  const c = ensureCtx();
  if (!c || !master) return;
  const t0 = c.currentTime + when;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqFrom, t0);
  osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqTo), t0 + dur);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(g);
  g.connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

/** Filtered noise burst (chop, rustle, thud). */
function noiseBurst(dur, filterFreq, vol, type = 'lowpass', when = 0) {
  const c = ensureCtx();
  if (!c || !master) return;
  const t0 = c.currentTime + when;
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource();
  src.buffer = buf;
  const filter = c.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = filterFreq;
  const g = c.createGain();
  g.gain.value = vol;
  src.connect(filter);
  filter.connect(g);
  g.connect(master);
  src.start(t0);
}

export const sfx = {
  chop() { noiseBurst(0.09, 900, 0.5); blip(190, 90, 0.08, 'triangle', 0.25); },
  rockHit() { noiseBurst(0.07, 2400, 0.4, 'highpass'); blip(320, 140, 0.06, 'square', 0.12); },
  pick() { blip(660, 880, 0.09, 'sine', 0.3); blip(990, 1320, 0.08, 'sine', 0.18, 0.06); },
  pickup() { blip(520, 780, 0.1, 'sine', 0.28); },
  craft() { blip(300, 300, 0.07, 'square', 0.16); blip(420, 420, 0.07, 'square', 0.16, 0.08); blip(600, 600, 0.12, 'square', 0.2, 0.16); },
  eat() { blip(300, 180, 0.12, 'sine', 0.3); noiseBurst(0.08, 700, 0.2); },
  hurt() { blip(220, 70, 0.25, 'sawtooth', 0.35); noiseBurst(0.15, 500, 0.3); },
  bite() { noiseBurst(0.12, 600, 0.5); blip(160, 60, 0.18, 'sawtooth', 0.3); },
  wolfDown() { blip(320, 60, 0.4, 'sawtooth', 0.25); },
  growl() { blip(90, 65, 0.5, 'sawtooth', 0.1); noiseBurst(0.4, 300, 0.08); },
  howl() { blip(620, 940, 0.7, 'sine', 0.12); blip(940, 700, 0.6, 'sine', 0.1, 0.55); },
  fireIgnite() { noiseBurst(0.5, 1200, 0.35, 'bandpass'); blip(180, 420, 0.4, 'triangle', 0.15); },
  roll() { noiseBurst(0.16, 500, 0.2); },
  click() { blip(800, 800, 0.04, 'square', 0.1); },
  denied() { blip(180, 140, 0.12, 'square', 0.16); },
  win() {
    [523, 659, 784, 1047].forEach((f, i) => blip(f, f, 0.35, 'triangle', 0.25, i * 0.16));
  },
  lose() {
    [392, 330, 262, 196].forEach((f, i) => blip(f, f * 0.94, 0.4, 'triangle', 0.22, i * 0.2));
  },
  dawn() { blip(392, 587, 0.5, 'sine', 0.18); blip(523, 784, 0.5, 'sine', 0.14, 0.2); },
};

/** A soft looping fire crackle while a campfire burns nearby. */
export function setFireCrackle(on) {
  const c = ensureCtx();
  if (!c || !master) return;
  if (on && !crackleNodes) {
    const len = c.sampleRate * 2;
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02; // brown-ish noise
      data[i] = last * 3.2;
    }
    const src = c.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const g = c.createGain();
    g.gain.value = 0.12;
    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start();
    crackleNodes = { src, g };
  } else if (!on && crackleNodes) {
    try { crackleNodes.src.stop(); } catch { /* already stopped */ }
    crackleNodes.g.disconnect();
    crackleNodes = null;
  }
}
