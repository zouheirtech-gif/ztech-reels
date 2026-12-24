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
  shot() {
    click(900, 0.19, 1.6);
    click(2600, 0.07, 0.8);
    tone(170, 45, 0.16, 0.6, 'triangle');
  },
  paper(pct) {
    tone(520 + pct * 6, 480 + pct * 6, 0.16, 0.2, 'triangle');
    if (pct >= 90) tone(1560, 1560, 0.35, 0.13, 'sine', 0.09);
  },
  miss() { tone(240, 130, 0.22, 0.2, 'triangle'); },
  tick() { click(3400, 0.02, 0.2); },
  over(good) { (good ? [523, 659, 784, 1047] : [440, 392, 330]).forEach((f, i) => tone(f, f, 0.3, 0.17, 'triangle', i * 0.13)); },
};
