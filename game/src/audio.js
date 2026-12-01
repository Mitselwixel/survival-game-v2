// WebAudio synth sounds for Cinderwild: no audio files, everything is
// oscillator and filtered-noise, and nothing plays until the first gesture
// (the AudioContext is created lazily on that gesture).
export function createAudio() {
  let ctx = null;
  let master = null;
  let wind = null;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      return true;
    } catch { return false; }
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (!ensure()) return;
    const t0 = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }

  function noise(dur, vol, filterFreq, type) {
    if (!ensure()) return;
    const t0 = ctx.currentTime;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = type || 'lowpass';
    f.frequency.value = filterFreq || 1200;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t0); src.stop(t0 + dur);
  }

  return {
    unlock() { ensure(); },
    chop() { noise(0.09, 0.5, 900); tone(140, 0.08, 'triangle', 0.25, 70); },
    pickup() { tone(660, 0.09, 'sine', 0.3, 990); },
    eat() { tone(320, 0.12, 'sine', 0.3, 240); noise(0.08, 0.15, 600); },
    cook() { noise(0.4, 0.3, 2400, 'highpass'); tone(220, 0.3, 'triangle', 0.12, 330); },
    craft() { tone(523, 0.12, 'sine', 0.3); setTimeout(() => tone(784, 0.16, 'sine', 0.3), 90); },
    build() { noise(0.12, 0.4, 500); tone(180, 0.1, 'triangle', 0.3, 120); },
    hit() { noise(0.08, 0.45, 1600); tone(110, 0.12, 'sawtooth', 0.2, 60); },
    hurt() { tone(220, 0.25, 'sawtooth', 0.3, 90); noise(0.15, 0.3, 800); },
    shoot() { noise(0.1, 0.3, 3000, 'bandpass'); },
    splash() { noise(0.25, 0.35, 900); tone(300, 0.2, 'sine', 0.15, 520); },
    bite() { tone(880, 0.1, 'sine', 0.35, 1320); },
    trade() { tone(784, 0.12, 'sine', 0.3); setTimeout(() => tone(1046, 0.18, 'sine', 0.3), 100); },
    quest() { [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.18, 'sine', 0.3), i * 110)); },
    howl() { tone(420, 1.1, 'sine', 0.14, 640); setTimeout(() => tone(640, 0.9, 'sine', 0.1, 380), 500); },
    win() { [523, 659, 784, 1046, 1318].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'sine', 0.3), i * 140)); },
    lose() { tone(220, 1.2, 'sawtooth', 0.2, 55); },
    startWind() {
      if (!ensure() || wind) return;
      const len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = buf; src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = 320;
      const g = ctx.createGain();
      g.gain.value = 0.035;
      src.connect(f); f.connect(g); g.connect(master);
      src.start();
      wind = { src, gain: g };
    },
  };
}
