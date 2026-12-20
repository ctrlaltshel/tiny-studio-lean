// Web Audio synth for the 3 sound cues and the music loop. Unlocked on the first tap.
let ctx = null;
let musicTimer = null;

export function audioSupported() {
  return typeof window !== 'undefined' && !!(window.AudioContext || window.webkitAudioContext);
}

export function unlockAudio() {
  if (!audioSupported()) return null;
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, start, dur, { type = 'square', vol = 0.18, slideTo = null } = {}) {
  const t0 = ctx.currentTime + start;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

/** Sound recipes: [freq, start, dur, opts] lists. Exported so tests can check every preset exists. */
export const RECIPES = {
  boing: [[220, 0, 0.25, { type: 'sine', slideTo: 660, vol: 0.25 }]],
  zip: [[900, 0, 0.12, { type: 'sawtooth', slideTo: 1800, vol: 0.1 }]],
  pop: [[500, 0, 0.06, { type: 'square', vol: 0.15 }], [800, 0.04, 0.05, { type: 'square', vol: 0.1 }]],
  ding: [[1320, 0, 0.3, { type: 'sine', vol: 0.22 }]],
  chime: [[880, 0, 0.15, { type: 'triangle' }], [1175, 0.08, 0.15, { type: 'triangle' }], [1568, 0.16, 0.25, { type: 'triangle' }]],
  coin: [[988, 0, 0.07, { type: 'square', vol: 0.12 }], [1319, 0.07, 0.2, { type: 'square', vol: 0.12 }]],
  bonk: [[180, 0, 0.2, { type: 'square', slideTo: 70, vol: 0.22 }]],
  buzz: [[120, 0, 0.3, { type: 'sawtooth', vol: 0.14 }]],
  fanfare: [[523, 0, 0.12, { type: 'square', vol: 0.12 }], [659, 0.12, 0.12, { type: 'square', vol: 0.12 }], [784, 0.24, 0.3, { type: 'square', vol: 0.12 }]],
};

export function playPreset(name) {
  if (!unlockAudio() || !RECIPES[name]) return false;
  for (const [f, s, d, o] of RECIPES[name]) tone(f, s, d, o);
  return true;
}

/** Map game events to the kid's chosen cues. */
export function playEvent(sounds, event) {
  if (!sounds) return;
  const cue = { move: sounds.move, collect: sounds.collect, hit: sounds.hit, win: sounds.hit === 'fanfare' ? 'fanfare' : sounds.collect, level: sounds.collect }[event];
  if (cue) playPreset(cue);
}

const TUNE = [523, 659, 784, 659, 587, 698, 880, 698, 523, 659, 784, 1047, 988, 784, 659, 587];
export function startMusic() {
  if (!unlockAudio() || musicTimer) return;
  let i = 0;
  musicTimer = setInterval(() => {
    tone(TUNE[i % TUNE.length] / 2, 0, 0.18, { type: 'triangle', vol: 0.06 });
    if (i % 4 === 0) tone(TUNE[i % TUNE.length] / 4, 0, 0.3, { type: 'sine', vol: 0.06 });
    i++;
  }, 220);
}
export function stopMusic() {
  if (musicTimer) clearInterval(musicTimer);
  musicTimer = null;
}
