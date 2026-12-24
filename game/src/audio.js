// Procedural WebAudio: soft pad chords, footsteps of the UI, quest chimes.
// Everything is synthesized; the game ships no audio files.
let ctx = null;
let master = null;
let muted = false;
let padTimer = 0;
let chordStep = 0;

const CHORDS = [
  [261.63, 329.63, 392.0],   // C major
  [220.0, 261.63, 329.63],   // A minor
  [174.61, 220.0, 261.63],   // F major
  [196.0, 246.94, 293.66],   // G major
];

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

function tone(freq, dur, type, vol, slideTo) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(vol, t + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

export const sfx = {
  pickup() { tone(880, 0.16, 'sine', 0.16, 1318); },
  shard() { tone(1174, 0.22, 'triangle', 0.18, 1760); setTimeout(() => tone(1568, 0.2, 'sine', 0.1), 60); },
  talk() { tone(520, 0.09, 'triangle', 0.1, 660); },
  quest() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.34, 'triangle', 0.14), i * 95)); },
  beacon() { tone(392, 0.7, 'sine', 0.2, 784); setTimeout(() => tone(784, 0.6, 'sine', 0.14, 1174), 140); },
  swing() { tone(720, 0.12, 'sawtooth', 0.045, 240); },
  hit() { tone(180, 0.18, 'square', 0.12, 90); },
  hurt() { tone(300, 0.25, 'square', 0.13, 140); },
  splash() { tone(420, 0.2, 'sine', 0.07, 180); },
  win() { [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => setTimeout(() => tone(f, 0.5, 'triangle', 0.16), i * 150)); },
};

// Gentle rotating pad, called once per frame with the frame delta.
export function updatePad(dt) {
  if (!ctx || muted) return;
  padTimer -= dt;
  if (padTimer > 0) return;
  padTimer = 4.2;
  const chord = CHORDS[chordStep % CHORDS.length];
  chordStep++;
  for (const freq of chord) {
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    osc.type = 'sine';
    osc.frequency.value = freq;
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.035, t + 1.4);
    gain.gain.linearRampToValueAtTime(0, t + 4.4);
    osc.connect(filter).connect(gain).connect(master);
    osc.start(t);
    osc.stop(t + 4.5);
  }
}
