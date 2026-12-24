import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG, Day, PARTS, POP, Squishy, buy, customersOn, loadSave, newSave } from '../src/shop.js';

function make(day, { spoil = [], size = true } = {}) {
  const { item, order, save } = day;
  for (const p of PARTS) {
    const other = Object.keys(CATALOG[p]).find((k) => k !== order[p]);
    assert.ok(item.pick(p, spoil.includes(p) ? other : order[p]));
  }
  const goal = size ? (item.zone[0] + item.zone[1]) / 2 : 0.3;
  while (item.fill < goal) item.pump(1 / 60);
  item.seal();
  for (let i = 0; i < 3; i++) item.squeeze();
  assert.equal(item.step, 'done');
  return day.deliver();
}

test('a perfect, quick order pays full price plus tips', () => {
  const s = newSave(), d = new Day(s);
  d.arrive();
  const price = d.price;
  const r = make(d);
  assert.deepEqual([r.mood, r.pay, r.tip], ['happy', price, 5]);
  assert.equal(s.coins, price + 5);
});

test('one wrong part pays half, two wrong pays nothing', () => {
  const d = new Day(newSave());
  d.arrive();
  const price = d.price;
  const a = make(d, { spoil: ['color'] });
  assert.deepEqual([a.mood, a.pay, a.tip, a.wrong], ['ok', Math.floor(price / 2), 0, ['color']]);
  d.arrive();
  const b = make(d, { spoil: ['color', 'shape'] });
  assert.deepEqual([b.mood, b.pay], ['angry', 0]);
});

test('a badly sized one still sells, without the size tip', () => {
  const d = new Day(newSave());
  d.arrive();
  const r = make(d, { size: false });
  assert.deepEqual([r.mood, r.tip], ['ok', 2]);
});

test('customers leave when patience runs out and the day ends', () => {
  const s = newSave(), d = new Day(s);
  let left = 0;
  while (!d.over) { d.arrive(); let r; while (!(r = d.tick(0.5))); assert.equal(r.mood, 'left'); left++; }
  assert.equal(left, customersOn(1));
  assert.equal(s.coins, 0);
});

test('overfilling bursts and starts again', () => {
  const q = new Squishy();
  q.pick('shape', 'ball'); q.pick('color', 'pink'); q.pick('filling', 'plain');
  let burst = false, t = 0;
  while (!burst) { burst = q.pump(1 / 60); t += 1 / 60; }
  assert.ok(Math.abs(t - POP / 0.42) < 0.05);
  assert.deepEqual([q.step, q.fill, q.shape], ['shape', 0, null]);
});

test('parts can be changed before filling, not after', () => {
  const q = new Squishy();
  q.pick('shape', 'ball'); q.pick('color', 'pink');
  assert.ok(q.goto('shape'));
  q.pick('shape', 'cube');
  assert.equal(q.step, 'filling');
  q.pick('filling', 'plain');
  q.pump(0.1);
  assert.equal(q.pick('shape', 'ball'), false);
  q.seal();
  assert.equal(q.step, 'fill'); // nearly empty: keep pumping
});

test('orders only use what the shop owns, and the size zone is always reachable', () => {
  const s = newSave(), d = new Day(s);
  for (let i = 0; i < 300; i++) {
    const o = d.arrive();
    for (const p of PARTS) assert.ok(s.owned[p].includes(o[p]));
    assert.ok(d.item.zone[0] > 0.3 && d.item.zone[1] < POP - 0.05);
  }
});

test('buying needs coins and happens once', () => {
  const s = newSave();
  assert.equal(buy(s, 'shape', 'heart'), false);
  s.coins = 60;
  assert.equal(buy(s, 'shape', 'heart'), true);
  assert.equal(s.coins, 10);
  s.coins = 500;
  assert.equal(buy(s, 'shape', 'heart'), false);
});

test('damaged saves are repaired', () => {
  assert.deepEqual(loadSave(null), newSave());
  const s = loadSave({ coins: -5, day: 'x', owned: { shape: ['heart', 'nope'], color: 7 } });
  assert.equal(s.coins, 0);
  assert.equal(s.day, 1);
  assert.deepEqual(s.owned.shape, ['ball', 'cube', 'heart']);
  assert.deepEqual(s.owned.color, newSave().owned.color);
});

test('a good player can buy everything in a reasonable number of days', () => {
  const s = newSave();
  const wants = Object.entries(CATALOG).flatMap(([k, v]) => Object.entries(v).filter(([, i]) => i.cost).map(([id, i]) => [k, id, i.cost])).sort((a, b) => a[2] - b[2]);
  while (wants.length && s.day < 60) {
    const d = new Day(s);
    while (!d.over) { d.arrive(); d.tick(12); make(d); }
    d.finish();
    while (wants.length && buy(s, wants[0][0], wants[0][1])) wants.shift();
  }
  console.log('everything bought by day', s.day);
  assert.ok(s.day >= 6 && s.day <= 20);
});
