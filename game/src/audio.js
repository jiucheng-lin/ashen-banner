// Tiny WebAudio synth for Ashen Banner: every sound is generated, no audio files.
let ctx = null;
let muted = false;

function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (muted) return;
  const ac = ensure();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noise(dur, gain = 0.1, delay = 0, lowpass = 1200) {
  if (muted) return;
  const ac = ensure();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = lowpass;
  const g = ac.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(g).connect(ac.destination);
  src.start(t0);
}

export const sfx = {
  get muted() { return muted; },
  toggleMute() { muted = !muted; return muted; },
  select() { tone(660, 0.07, 'triangle', 0.07); },
  move() { noise(0.09, 0.05, 0, 700); tone(220, 0.08, 'sine', 0.04, 180); },
  cancel() { tone(330, 0.08, 'triangle', 0.06, 240); },
  sword() { noise(0.14, 0.16, 0, 3200); tone(1400, 0.1, 'sawtooth', 0.03, 500); },
  bow() { tone(900, 0.12, 'sine', 0.08, 300); noise(0.06, 0.06, 0.02, 2400); },
  magic() { tone(520, 0.28, 'sine', 0.1, 1240); tone(780, 0.24, 'triangle', 0.07, 1560, 0.05); },
  heal() { [523, 659, 784].forEach((f, i) => tone(f, 0.22, 'sine', 0.08, null, i * 0.09)); },
  hurt() { tone(160, 0.16, 'square', 0.07, 90); noise(0.1, 0.1, 0, 900); },
  miss() { noise(0.12, 0.07, 0, 2600); },
  crit() { tone(1180, 0.2, 'sawtooth', 0.09, 420); noise(0.18, 0.18, 0, 3600); },
  death() { tone(320, 0.5, 'triangle', 0.11, 70); noise(0.35, 0.08, 0.05, 600); },
  levelup() { [440, 554, 659, 880].forEach((f, i) => tone(f, 0.24, 'triangle', 0.09, null, i * 0.1)); },
  turn() { tone(392, 0.14, 'triangle', 0.08); tone(523, 0.18, 'triangle', 0.08, null, 0.12); },
  enemyTurn() { tone(233, 0.18, 'triangle', 0.09); tone(185, 0.24, 'triangle', 0.09, null, 0.14); },
  victory() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.4, 'triangle', 0.11, null, i * 0.16)); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.45, 'triangle', 0.1, null, i * 0.2)); },
};
