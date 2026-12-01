// WebAudio synth sounds. No audio files. Silent until the first gesture.
let ctx = null;
function ac() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ctx = null; }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function tone(freq, dur, type, vol, slide) {
  const c = ac();
  if (!c) return;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type || 'sine';
  o.frequency.setValueAtTime(freq, c.currentTime);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), c.currentTime + dur);
  g.gain.setValueAtTime(vol || 0.08, c.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
  o.connect(g); g.connect(c.destination);
  o.start(); o.stop(c.currentTime + dur);
}
export const sfx = {
  unlock() { ac(); },
  chop() { tone(180, 0.08, 'square', 0.05, 90); },
  pickup() { tone(660, 0.09, 'sine', 0.06, 990); },
  bite() { tone(140, 0.15, 'sawtooth', 0.07, 60); },
  build() { tone(320, 0.12, 'triangle', 0.07, 480); },
  eat() { tone(520, 0.1, 'sine', 0.06, 700); },
  cook() { tone(440, 0.2, 'triangle', 0.05, 880); },
  splash() { tone(300, 0.18, 'sine', 0.05, 120); },
  craft() { tone(500, 0.14, 'square', 0.05, 750); },
  win() { [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.25, 'sine', 0.07), i * 130)); },
  lose() { [330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'sawtooth', 0.05), i * 160)); },
};
