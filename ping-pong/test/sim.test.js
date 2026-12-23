import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, LEVELS, PLANE, STEP, aim, predict, TABLE } from '../src/sim.js';

function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Plays a whole game with a bot whose finger moves at most `speed` m/s and errs by `err` metres. */
function play(opts, { speed, err, power = 0.4, wide = 0.12 }, seed = 1) {
  const r = rng(seed);
  const g = new Game({ ...opts, random: rng(seed + 99) });
  const log = [];
  let goal = 0, react = 0;
  for (let i = 0; i < 240 * 1800 && g.state !== 'over'; i++) {
    g.step();
    for (const e of g.drain()) {
      log.push(e);
      if (e.type === 'hit' && e.side === -1) {
        react = 0.2;
        const p = predict(g.ball, 1);
        goal = p ? p.x + (r() + r() - 1) * 2 * err + (r() * 2 - 1) * wide : 0;
      } else if (e.type === 'hit') { goal = 0; react = 0.1; }
      if (e.type === 'point') log.push({ type: 'score', ...g.score });
    }
    react -= STEP;
    if (react <= 0) {
      const d = goal - g.player.goal;
      g.move(Math.sign(d) * Math.min(Math.abs(d), speed * STEP));
    }
    if (g.state === 'play') g.swing(power);
    g.serve();
  }
  return { g, log };
}

test('aim lands on its target and clears the net', () => {
  const from = { x: 0.3, y: 1.05, z: PLANE };
  const b = { ...from, ...aim(from, { x: -0.5, y: 0.78, z: -1 }, 0.5, 0.8) };
  let net = 0;
  while (b.y >= 0.78 || b.vy > 0) {
    b.vx += b.ax * 1e-4; b.vy -= 9.81e-4;
    b.x += b.vx * 1e-4; b.y += b.vy * 1e-4; b.z += b.vz * 1e-4;
    if (!net && b.z < 0) net = b.y;
  }
  assert.ok(net > TABLE.h + TABLE.net);
  assert.ok(Math.abs(b.x + 0.5) < 0.01 && Math.abs(b.z + 1) < 0.01);
});

test('matches finish on a legal score with two-point margin', () => {
  for (const level of Object.keys(LEVELS)) for (let s = 0; s < 15; s++) {
    const { g } = play({ level }, { speed: 2.5, err: 0.1 }, s);
    assert.equal(g.state, 'over');
    const hi = Math.max(g.score.player, g.score.ai), lo = Math.min(g.score.player, g.score.ai);
    assert.ok(hi === 11 ? lo <= 9 : hi - lo === 2, `${hi}-${lo}`);
  }
});

test('serve changes every two points and every point at deuce', () => {
  const g = new Game();
  const at = (player, ai) => { g.score = { player, ai }; return g.server; };
  assert.deepEqual([at(0, 0), at(1, 0), at(1, 1), at(2, 1), at(2, 2)], [1, 1, -1, -1, 1]);
  assert.deepEqual([at(10, 10), at(11, 10), at(11, 11)], [1, -1, 1]);
});

test('serves are legal from anywhere with any swing', () => {
  for (const x of [-1.1, -0.4, 0, 0.7, 1.1]) for (const vx of [-6, 0, 6]) {
    const g = new Game({ random: rng(4) });
    g.player.x = g.player.goal = x;
    for (let i = 0; i < 100; i++) g.step();
    g.player.vx = vx;
    g.serve();
    const sides = [];
    for (let i = 0; i < 400 && sides.length < 2; i++) {
      g.step();
      for (const e of g.drain()) {
        assert.notEqual(e.type, 'net');
        if (e.type === 'bounce') sides.push(e.side);
      }
    }
    assert.deepEqual(sides, [1, -1], `x=${x} vx=${vx}`);
  }
});

test('a player who never moves loses', () => {
  const { g } = play({ level: 'medium' }, { speed: 0, err: 0 }, 3);
  assert.equal(g.finished, -1);
});

test('rally mode ends on a miss and counts returns', () => {
  const { g } = play({ mode: 'rally', level: 'medium' }, { speed: 2.2, err: 0.1 }, 5);
  assert.equal(g.state, 'over');
  assert.ok(g.returns > 0);
});

test('levels get harder', () => {
  const margin = (level) => {
    let m = 0;
    for (let s = 0; s < 40; s++) { const { g } = play({ level }, { speed: 2.2, err: 0.1 }, s); m += g.score.player - g.score.ai; }
    return m / 40;
  };
  const [e, m, h] = ['easy', 'medium', 'hard'].map(margin);
  assert.ok(e > m && m > h, `${e} ${m} ${h}`);
});

if (process.env.BALANCE) {
  for (const level of Object.keys(LEVELS)) for (const [n, bot] of Object.entries({ novice: { speed: 1.6, err: 0.15 }, ok: { speed: 2.4, err: 0.09 }, good: { speed: 3.5, err: 0.05, power: 0.8, wide: 0.17 } })) {
    let w = 0, p = 0, a = 0, hits = 0, pts = 0, t = 0, net = 0;
    for (let s = 0; s < 60; s++) { const { g, log } = play({ level }, bot, s); w += g.finished === 1; p += g.score.player; a += g.score.ai; hits += log.filter(e => e.type === 'hit').length; net += log.filter(e => e.type === 'net').length; pts += g.score.player + g.score.ai; t += g.time; }
    console.log(level, n, `win ${Math.round(w / .6)}%  ${(p / 60).toFixed(1)}-${(a / 60).toFixed(1)}  hits/pt ${(hits / pts).toFixed(1)}  net ${(net/60).toFixed(1)} ${(t / 60).toFixed(0)}s`);
  }
  for (const err of [0.15, 0.1, 0.06]) { const r = []; for (let s = 0; s < 40; s++) r.push(play({ mode: 'rally', level: 'medium' }, { speed: 2.6, err }, s).g.returns); r.sort((a, b) => a - b); console.log('rally', err, 'median', r[20], 'max', r[39]); }
}
