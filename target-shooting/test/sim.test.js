import test from 'node:test';
import assert from 'node:assert/strict';
import { Range, RADIUS, SHOTS, STAGES, percent, solution } from '../src/sim.js';

const DT = 1 / 60;

/** Fires every shot after `wait` seconds of holding; `aimAt` picks the point to hold on. */
function shoot(stage, aimAt, wait = 1.4) {
  const r = new Range(stage);
  for (let i = 0; i < 60 * 120 && r.state !== 'over'; i++) {
    if (r.state === 'ready' && !r.holding && r.target.facing === 1) r.hold(true);
    if (r.holding) {
      const a = aimAt(r);
      r.turn(a.yaw - r.aim.yaw, a.pitch - r.aim.pitch);
      if (r.held > wait) { r.fire(); r.hold(false); }
    }
    r.step(DT);
  }
  return r;
}

test('percent runs from 100 at the centre to 0 at the rim', () => {
  assert.equal(percent(0), 100);
  assert.equal(percent(RADIUS), 0);
  assert.ok(percent(RADIUS / 2) > 50 && percent(RADIUS / 2) < 58);
});

test('good aim scores well on every stage, using exactly the shots given', () => {
  STAGES.forEach((s, i) => {
    const r = shoot(i, solution);
    assert.equal(r.state, 'over');
    assert.equal(r.shots.length, SHOTS);
    assert.ok(r.total >= 75, `${s.id}: ${r.total}%`);
  });
});

test('perfect aim without sway is 100% on every stage', () => {
  STAGES.forEach((s, i) => {
    const r = shoot(i, (g) => { const a = solution(g); return { yaw: a.yaw - g.sway.yaw, pitch: a.pitch - g.sway.pitch }; });
    assert.ok(r.total >= 97, `${s.id}: ${r.total}%`);
  });
});

test('total is the average, misses included', () => {
  const r = new Range(0);
  r.shots = [{ percent: 100 }, { percent: 50 }, { percent: 0 }];
  assert.equal(r.total, 50);
});

test('missing the paper is 0%', () => {
  const r = shoot(0, () => ({ yaw: 0.2, pitch: 0.1 }));
  assert.equal(r.total, 0);
  assert.ok(r.shots.every((s) => s.missed));
});

test('wind and target speed punish aiming straight at the bullseye', () => {
  const naive = (g) => ({ yaw: Math.atan(g.target.x / g.stage.dist), pitch: Math.atan(g.target.y / g.stage.dist) });
  for (const id of ['wind', 'moving']) {
    const i = STAGES.findIndex((s) => s.id === id);
    const bad = shoot(i, naive).total, good = shoot(i, solution).total;
    console.log(id, 'naive', bad, 'corrected', good);
    assert.ok(good > bad + 5);
  }
});

test('a pop-up target left alone costs the shot', () => {
  const r = new Range(STAGES.findIndex((s) => s.popup));
  for (let i = 0; i < 60 * 120 && r.state !== 'over'; i++) r.step(DT);
  assert.equal(r.shots.length, SHOTS);
  assert.equal(r.total, 0);
});

test('holding steadies the aim, holding too long tires it', () => {
  const r = new Range(0);
  r.hold(true);
  const at = (s) => { while (r.held < s) r.step(DT); return r.steady; };
  assert.ok(at(0.2) < 0.3);
  assert.equal(at(1.5), 1);
  assert.ok(at(6) < 0.1);
});

test('only one shot at a time', () => {
  const r = new Range(0);
  assert.equal(r.fire(), true);
  assert.equal(r.fire(), false);
});
