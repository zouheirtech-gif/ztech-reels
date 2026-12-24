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

/** Wet, doughy noise that slides from one pitch to another. */
function squelch(from, to, len, gain) {
  if (!on || !ctx) return;
  const t = ctx.currentTime;
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise;
  s.loop = true;
  f.type = 'bandpass';
  f.Q.value = 5;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0.0008, t);
  g.gain.linearRampToValueAtTime(gain, t + len * 0.3);
  g.gain.exponentialRampToValueAtTime(0.0008, t + len);
  s.connect(f).connect(g).connect(ctx.destination);
  s.start(t);
  s.stop(t + len);
}

export const sfx = {
  tap() { tone(620, 760, 0.07, 0.16, 'sine'); },
  press() { squelch(900, 260, 0.26, 0.55); tone(210, 120, 0.2, 0.14, 'sine'); },
  release() { squelch(280, 760, 0.34, 0.35); },
  pump(fill) { tone(170 + fill * 330, 200 + fill * 360, 0.09, 0.1, 'triangle'); squelch(500 + fill * 500, 700 + fill * 500, 0.1, 0.18); },
  pop() { click(1300, 0.16, 1.5); tone(320, 60, 0.18, 0.4, 'triangle'); },
  door() { tone(1175, 1175, 0.35, 0.1); tone(1568, 1568, 0.5, 0.1, 'sine', 0.13); },
  cash() { click(5200, 0.07, 0.4); [1319, 1760, 2093].forEach((f, i) => tone(f, f, 0.22, 0.1, 'triangle', 0.05 + i * 0.07)); },
  sad() { tone(392, 370, 0.2, 0.13, 'triangle'); tone(311, 280, 0.35, 0.13, 'triangle', 0.18); },
  buy() { [659, 880, 1319].forEach((f, i) => tone(f, f, 0.2, 0.13, 'triangle', i * 0.08)); },
};
