// Synthesized sound effects (WebAudio, no assets). Starts on first input.
let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensureContext() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.12, when = 0, slideTo = null) {
  const ac = ensureContext();
  if (!ac || muted) return;
  const t = ac.currentTime + when;
  const osc = ac.createOscillator(), amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t); osc.stop(t + dur + 0.02);
}

export const sfx = {
  gem: () => { tone(880, 0.12, 'sine', 0.1); tone(1318, 0.16, 'sine', 0.08, 0.06); },
  key: () => { tone(659, 0.12, 'triangle', 0.12); tone(988, 0.2, 'triangle', 0.12, 0.1); },
  door: () => tone(140, 0.55, 'sawtooth', 0.07, 0, 70),
  snare: () => tone(220, 0.25, 'square', 0.06, 0, 110),
  oil: () => tone(523, 0.18, 'sine', 0.1, 0, 784),
  hit: () => tone(392, 0.35, 'sawtooth', 0.1, 0, 98),
  bump: () => tone(90, 0.06, 'triangle', 0.04),
  hint: () => tone(1046, 0.2, 'sine', 0.07, 0, 1568),
  win: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.28, 'triangle', 0.12, i * 0.13)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.32, 'triangle', 0.11, i * 0.16)),
  click: () => tone(700, 0.05, 'sine', 0.05),
};
