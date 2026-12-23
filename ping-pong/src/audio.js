// All sounds are synthesised, so there are no audio files to ship.
let ctx, noise;
let on = true;

export const setSound = (v) => { on = v; };

/** Browsers only allow audio after a tap. */
export function unlock() {
  try {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      noise = ctx.createBuffer(1, ctx.sampleRate * 0.2, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state !== 'running') ctx.resume();
  } catch { ctx = undefined; }
}

function tone(freq, end, len, gain, type = 'sine', at = 0, pan = 0) {
  if (!on || !ctx) return;
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(end, t + len);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0008, t + len);
  p.pan.value = Math.max(-1, Math.min(1, pan));
  o.connect(g).connect(p).connect(ctx.destination);
  o.start(t);
  o.stop(t + len);
}

function click(freq, len, gain) {
  if (!on || !ctx) return;
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise;
  f.type = 'bandpass';
  f.frequency.value = freq;
  g.gain.setValueAtTime(gain, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0008, ctx.currentTime + len);
  s.connect(f).connect(g).connect(ctx.destination);
  s.start();
  s.stop(ctx.currentTime + len);
}

export const sfx = {
  hit(speed, x, far) {
    const v = Math.min(1, 0.45 + speed * 0.07) * (far ? 0.55 : 1);
    tone(far ? 860 : 720, 420, 0.07, 0.5 * v, 'triangle', 0, x);
    click(1900, 0.04, 0.6 * v);
  },
  bounce(x, far) {
    tone(far ? 1350 : 1180, 900, 0.05, far ? 0.2 : 0.32, 'sine', 0, x);
    click(3200, 0.02, 0.16);
  },
  net() { click(500, 0.16, 0.5); },
  win() { tone(660, 660, 0.12, 0.16, 'triangle'); tone(990, 990, 0.22, 0.16, 'triangle', 0.1); },
  lose() { tone(330, 220, 0.25, 0.16, 'triangle'); },
  over(won) { (won ? [523, 659, 784, 1047] : [440, 370, 294]).forEach((f, i) => tone(f, f, 0.3, 0.18, 'triangle', i * 0.14)); },
};
