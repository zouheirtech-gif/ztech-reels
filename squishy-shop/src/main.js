import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { CATALOG, Day, PARTS, SQUEEZES, Squishy, buy, loadSave } from './shop.js';
import { createStage } from './scene.js';
import { setSound, sfx, unlock } from './audio.js';

const $ = (id) => document.getElementById(id);
const KEY = 'squishy-shop';
let stored = null;
try { stored = JSON.parse(localStorage.getItem(KEY)); } catch { /* storage unavailable */ }
const save = loadSave(stored);
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* storage unavailable */ } };

const LABEL = { shape: 'الشكل', color: 'اللون', filling: 'الحشوة', extra: 'للمحل' };
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const buzz = (style) => { Haptics.impact({ style }).catch(() => {}); };

// ---------- state ----------
let view = 'home'; // home | play | free | shop | paused | result
let day = null;
let free = null; // the squishy in free play
let gap = 0; // seconds until the next customer
let visitor = Math.floor(Math.random() * 7);
let stage;
let pumping = false;
let pumpTick = 0;
let deaf = false; // the finger that burst a squishy must not press the buttons that replace the pump

const item = () => (view === 'free' ? free : day?.item);

function show(next) {
  view = next;
  $('home').hidden = next !== 'home';
  $('shop').hidden = next !== 'shop';
  $('paused').hidden = next !== 'paused';
  $('result').hidden = next !== 'result';
  $('hud').hidden = !['play', 'free'].includes(next);
  $('bench').hidden = !['play', 'free'].includes(next);
  $('bubble').hidden = next !== 'play' || !day?.order;
  $('day-tag').hidden = next === 'free';
  stopPump();
  stage.dropAll();
}

function openShop() {
  unlock();
  day = new Day(save);
  free = null;
  gap = 0.3;
  stage.clear();
  show('play');
  drawHud();
  drawBench();
}

function freePlay() {
  unlock();
  day = null;
  free = new Squishy([0.45, 1.1]);
  stage.clear();
  show('free');
  drawHud();
  drawBench();
}

function goHome() {
  day = null;
  stage.clear();
  stage.setToy({ shape: pick(save.owned.shape), color: pick(save.owned.color), filling: 'plain' }, 0.9);
  stage.arrive(visitor);
  drawHome();
  show('home');
}

// ---------- drawing the interface ----------
function drawHome() {
  $('open').textContent = `افتح المحل، اليوم ${save.day}`;
  $('sound').textContent = save.sound ? 'الصوت شغّال' : 'الصوت مطفي';
  $('sound').setAttribute('aria-pressed', save.sound);
  setSound(save.sound);
}

function drawHud() {
  $('coins').textContent = save.coins;
  if (day) $('day-tag').textContent = `زبون ${Math.min(day.served + 1, day.total)} من ${day.total}`;
}

const REDO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12a7 7 0 1 0 2.2-5.1M5 4v4h4"/></svg>';

/** Preview spec for a choice, using whatever has been picked so far. */
const preview = (part, id, q) => ({
  shape: part === 'shape' ? id : q?.shape ?? 'ball',
  color: part === 'color' ? id : q?.color ?? (part === 'shape' ? null : 'pink'),
  filling: part === 'filling' ? id : 'plain',
});

let drawn = '';
function drawBench() {
  const q = item();
  const waiting = view === 'play' && !day?.order;
  const state = waiting ? 'wait' : [q.step, q.shape, q.color, q.filling, q.squeezes, view].join();
  if (state === drawn && !$('work').hidden) return;
  drawn = state;
  const locked = waiting || q.fill > 0;
  $('steps').innerHTML = PARTS.map((p) =>
    `<button data-goto="${p}" id="step-${p}" class="${!waiting && q.step === p ? 'now' : ''}" ${locked || !q[p] ? 'disabled' : ''}>${!waiting && q[p] ? CATALOG[p][q[p]].name : LABEL[p]}</button>`).join('')
    + `<button class="redo" id="redo" aria-label="ابدأ من جديد" ${waiting || !q.shape ? 'disabled style="opacity:.35"' : ''}>${REDO}</button>`;

  const work = $('work');
  if (waiting) work.innerHTML = '<p class="note">الزبون جايي...</p>';
  else if (PARTS.includes(q.step)) {
    work.innerHTML = `<div class="picks">${save.owned[q.step].map((id) =>
      `<button data-pick="${id}" id="pick-${id}"><img src="${stage.portrait(preview(q.step, id, q))}" alt="">${CATALOG[q.step][id].name}</button>`).join('')}</div>`;
  } else if (q.step === 'fill') {
    const [a, b] = q.zone;
    work.innerHTML = `<div class="pumping"><div id="gauge">${view === 'free' ? '' : `<u style="bottom:${a / 1.12 * 100}%;height:${(b - a) / 1.12 * 100}%"></u>`}<i style="height:${q.fill / 1.12 * 100}%"></i></div>
      <button class="go" id="pump">طوّل إصبعك لتنفخ<small>${view === 'free' ? 'انتبه لا تفقع' : 'وقّف بالأخضر، وانتبه لا تفقع'}</small></button></div>`;
  } else if (q.step === 'squeeze') {
    work.innerHTML = `<p class="note">اعصرها بإصبعك لتجرّبها</p><div class="dots">${Array.from({ length: SQUEEZES }, (_, i) => `<i class="${i < q.squeezes ? 'on' : ''}"></i>`).join('')}</div>`;
  } else {
    work.innerHTML = view === 'free'
      ? '<p class="note">اعصرها وشدّها قد ما بدك</p><button class="go" id="fresh">اعمل وحدة جديدة</button>'
      : '<p class="note">طرية ومظبوطة!</p><button class="go" id="give">سلّمها للزبون</button>';
  }
}

function drawOrder() {
  const o = day.order;
  $('want').src = stage.portrait(o);
  const f = o.filling === 'plain' ? '' : o.filling === 'glitter' ? ' لمّاع' : ' بحبيبات';
  $('want-text').textContent = `${CATALOG.shape[o.shape].name}، ${CATALOG.color[o.color].name}${f}`;
  $('bubble').hidden = false;
}

function drawShop() {
  $('purse').textContent = save.coins;
  $('goods').innerHTML = ['shape', 'color', 'filling', 'extra'].map((kind) => {
    const cards = Object.entries(CATALOG[kind]).filter(([, i]) => i.cost).map(([id, i]) => {
      const own = save.owned[kind].includes(id);
      const img = kind === 'extra' ? '' : `<img src="${stage.portrait({ shape: kind === 'shape' ? id : 'ball', color: kind === 'color' ? id : 'pink', filling: kind === 'filling' ? id : 'plain' })}" alt="">`;
      return `<button id="buy-${id}" data-kind="${kind}" data-id="${id}" class="${own ? 'own' : save.coins < i.cost ? 'dear' : ''}" ${own ? 'disabled' : ''}>${img}<span>${i.name}</span>${i.about ? `<small>${i.about}</small>` : ''}<span class="cost">${own ? 'عندك' : i.cost}</span></button>`;
    }).join('');
    return `<h3>${kind === 'extra' ? 'تحسينات المحل' : { shape: 'أشكال', color: 'ألوان', filling: 'حشوات' }[kind]}</h3><div class="shelf">${cards}</div>`;
  }).join('');
}

function call(text) {
  const el = $('call');
  el.textContent = text;
  el.classList.remove('on');
  void el.offsetWidth;
  el.classList.add('on');
}

// ---------- playing ----------
function syncToy() {
  const q = item();
  if (q) stage.setToy(q.shape ? { shape: q.shape, color: q.color, filling: q.filling } : null, q.fill);
}

function serve(result) {
  const { mood, wrong, pay, tip } = result;
  const gave = mood !== 'left' && mood !== 'angry';
  if (!gave) stage.setToy(null, 0);
  stage.leave(mood === 'left' ? 'angry' : mood, gave);
  if (mood === 'happy') call(`${pick(['بتجنّن!', 'حبّيتها!', 'طرية كتير!'])} +${pay + tip}`);
  else if (mood === 'ok') call(wrong.length ? `${LABEL[wrong[0]]} غلط، +${pay}` : `الحجم مش مظبوط، +${pay + tip}`);
  else call(mood === 'left' ? 'زهق وفلّ' : 'مش هيدي اللي طلبتها!');
  pay ? sfx.cash() : sfx.sad();
  buzz(pay ? ImpactStyle.Medium : ImpactStyle.Heavy);
  $('bubble').hidden = true;
  persist();
  drawHud();
  stopPump();
  gap = 1.9;
  drawBench();
}

function endDay() {
  const d = day;
  d.finish();
  persist();
  $('r-title').textContent = d.happy === d.total ? 'كل الزباين مبسوطين!' : d.happy >= d.total / 2 ? 'يوم منيح بالمحل' : 'بكرا بيكون أحسن';
  $('r-sum').textContent = d.earned + d.tips;
  $('r-list').innerHTML = `<dt>زباين مبسوطين</dt><dd>${d.happy} من ${d.total}</dd><dt>بيع</dt><dd>${d.earned}</dd><dt>بقشيش</dt><dd>${d.tips}</dd><dt>كل اللي معك</dt><dd>${save.coins}</dd>`;
  day = null;
  show('result');
}

function startPump() {
  const q = item();
  if (!q || q.step !== 'fill') return;
  pumping = true;
  pumpTick = 0;
  $('pump')?.classList.add('down');
}

function stopPump() {
  if (!pumping) return;
  pumping = false;
  $('pump')?.classList.remove('down');
  const q = item();
  if (!q) return;
  q.seal();
  if (q.step === 'squeeze') {
    if (view === 'play' && q.rightSize) call('حجم مظبوط!');
    stage.jolt(1.2);
    drawBench();
  }
}

function pump(dt) {
  const q = item();
  if (!q) { pumping = false; return; }
  if (q.pump(dt)) {
    pumping = false;
    deaf = true;
    stage.burst();
    sfx.pop();
    buzz(ImpactStyle.Heavy);
    call('فقعت!');
    syncToy();
    drawBench();
    return;
  }
  const bar = $('gauge')?.querySelector('i');
  if (bar) bar.style.height = `${q.fill / 1.12 * 100}%`;
  syncToy();
  pumpTick -= dt;
  if (pumpTick <= 0) {
    pumpTick = 0.13;
    sfx.pump(q.fill);
    stage.jolt(0.35);
    buzz(ImpactStyle.Light);
  }
}

// ---------- controls ----------
const canvas = $('stage');
canvas.addEventListener('pointerdown', (e) => {
  unlock();
  if (!['play', 'free', 'home'].includes(view) || !stage.grab(e.pointerId, e.clientX, e.clientY)) return;
  try { canvas.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
  sfx.press();
  buzz(ImpactStyle.Light);
});
canvas.addEventListener('pointermove', (e) => stage?.drag(e.pointerId, e.clientX, e.clientY));
function lift(e) {
  if (!stage.drop(e.pointerId)) return;
  sfx.release();
  const q = item();
  if (q && (view === 'play' || view === 'free') && e.type === 'pointerup') {
    q.squeeze();
    drawBench();
  }
}
canvas.addEventListener('pointerup', lift);
canvas.addEventListener('pointercancel', lift);

$('bench').addEventListener('click', (e) => {
  if (deaf) return;
  const b = e.target.closest('button');
  const q = item();
  if (!b || b.disabled || !q || (view === 'play' && !day.order)) return;
  if (b.dataset.goto) { q.goto(b.dataset.goto); sfx.tap(); }
  else if (b.dataset.pick) { q.pick(q.step, b.dataset.pick); sfx.tap(); buzz(ImpactStyle.Light); }
  else if (b.id === 'redo' || b.id === 'fresh') { q.reset(); sfx.tap(); }
  else if (b.id === 'give') { serve(day.deliver()); return; }
  else return;
  syncToy();
  drawBench();
});
addEventListener('pointerdown', () => { deaf = false; }, true);
addEventListener('keydown', () => { deaf = false; }, true);
$('bench').addEventListener('pointerdown', (e) => {
  const b = e.target.closest('#pump');
  if (!b) return;
  unlock();
  try { b.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
  startPump();
});
for (const t of ['pointerup', 'pointercancel']) $('bench').addEventListener(t, stopPump);
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') back();
  else if ((e.key === ' ' || e.key === 'Enter') && e.target.id === 'pump') { e.preventDefault(); if (!e.repeat) startPump(); }
});
addEventListener('keyup', (e) => { if (e.target.id === 'pump') stopPump(); });
addEventListener('blur', stopPump);

let before = 'play';
const pause = () => { if (view === 'play') { before = view; show('paused'); } else if (view === 'free') goHome(); };
const resume = () => { unlock(); show(before); };
/** Android back button and Escape. Returns false when there is nowhere to go back to. */
function back() {
  if (view === 'play' || view === 'free') pause();
  else if (view === 'paused') resume();
  else if (view === 'shop' || view === 'result') goHome();
  else return false;
  return true;
}
function visitStore() { drawShop(); show('shop'); }

$('open').onclick = openShop;
$('free').onclick = freePlay;
$('store').onclick = visitStore;
$('r-shop').onclick = visitStore;
$('r-home').onclick = goHome;
$('shop-done').onclick = goHome;
$('pause').onclick = pause;
$('resume').onclick = resume;
$('quit').onclick = goHome;
$('sound').onclick = () => { save.sound = !save.sound; persist(); drawHome(); unlock(); sfx.buy(); };
$('goods').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b || b.disabled) return;
  unlock();
  if (buy(save, b.dataset.kind, b.dataset.id)) {
    persist();
    sfx.buy();
    buzz(ImpactStyle.Medium);
    stage.restock(save.owned);
    drawShop();
  } else sfx.sad();
};
document.addEventListener('visibilitychange', () => { if (document.hidden && view === 'play') pause(); });
document.addEventListener('contextmenu', (e) => e.preventDefault());
if (Capacitor.isNativePlatform()) App.addListener('backButton', () => { if (!back()) App.exitApp(); });

// ---------- loop ----------
let last = 0;
let clock = 0;

function tick(dt) {
  if (pumping) pump(dt);
  if (view !== 'play' || !day) return;
  if (!day.order) {
    gap -= dt;
    if (gap > 0) return;
    if (day.over) return endDay();
    day.arrive();
    stage.arrive(++visitor);
    sfx.door();
    drawHud();
    drawOrder();
    drawBench();
    return;
  }
  const gone = day.tick(dt);
  if (gone) return serve(gone);
  const k = day.wait / day.patience;
  $('wait').firstElementChild.style.transform = `scaleX(${k})`;
  $('wait').classList.toggle('low', k < 0.3);
  stage.mood(k > 0.5 ? 'happy' : k > 0.22 ? 'ok' : 'angry');
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
  last = now;
  if (view === 'shop') return;
  const running = view !== 'paused';
  if (running) { clock += dt; tick(dt); }
  const sideways = innerHeight <= 560;
  const bench = $('bench').hidden ? 0 : $('bench').offsetHeight;
  const cover = sideways ? 0 : view === 'home' ? innerHeight * 0.3 : bench || 236;
  stage.draw(running ? dt : 0, clock, { cover, closeUp: view === 'free', sideways: sideways && view !== 'home' });
}

stage = createStage(canvas);
stage.restock(save.owned);
if (import.meta.env.DEV) window.__s = { get day() { return day; }, get item() { return item(); }, get view() { return view; }, save, stage };
goHome();
requestAnimationFrame(frame);
