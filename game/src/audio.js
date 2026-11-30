// Emberfall Vale — WebAudio synth sounds. No audio files: every sound is
// an oscillator or filtered noise built at play time, and nothing sounds
// until the player's first gesture creates the audio context.
let ctx = null;
let master = null;

export function ensureAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.25;
    master.connect(ctx.destination);
  } catch {
    ctx = null;
  }
}

function tone(freq, dur, type, gain, slideTo) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(g);
  g.connect(master);
  osc.start(t);
  osc.stop(t + dur);
}

function noise(dur, filterFreq, gain) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq;
  const g = ctx.createGain();
  g.gain.value = gain;
  src.connect(filter);
  filter.connect(g);
  g.connect(master);
  src.start(t);
}

export const sounds = {
  chop() {
    noise(0.08, 900, 0.5);
    tone(140, 0.08, 'triangle', 0.3, 70);
  },
  pickup() {
    tone(660, 0.09, 'sine', 0.35);
    tone(880, 0.12, 'sine', 0.3);
  },
  bite() {
    tone(220, 0.15, 'sawtooth', 0.4, 90);
    noise(0.12, 500, 0.4);
  },
  build() {
    tone(180, 0.1, 'square', 0.25);
    tone(240, 0.14, 'square', 0.25);
  },
  eat() {
    tone(520, 0.08, 'sine', 0.3, 760);
  },
  win() {
    [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'sine', 0.35), i * 130));
  },
  lose() {
    [330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'triangle', 0.3), i * 180));
  },
};
