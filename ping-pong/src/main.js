import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { Game, STEP, predict } from './sim.js';
import { createStage } from './scene.js';
import { setSound, sfx, unlock } from './audio.js';

const $ = (id) => document.getElementById(id);
const KEY = 'ping-pong';
const saved = { level: 'easy', sound: true, best: 0, played: false };
try { Object.assign(saved, JSON.parse(localStorage.getItem(KEY))); } catch { /* storage unavailable */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* storage unavailable */ } };

const LINES = {
  won: ['حلوة!', 'نقطة إلك', 'ضربة معلّم'],
  lost: ['راحت', 'نقطة للخصم'],
};
const pick = (a) => a[Math.floor(Math.random() * a.length)];

// ---------- state ----------
let view = 'home'; // home | play | paused | result
let mode = 'match';
let game = demo();
let stage;

/** The game that plays itself behind the home screen. */
function demo() {
  const g = new Game({ mode: 'rally', level: 'medium' });
  g.demo = true;
  return g;
}

function show(next) {
  view = next;
  $('home').hidden = next !== 'home';
  $('hud').hidden = next === 'home';
  $('paused').hidden = next !== 'paused';
  $('result').hidden = next !== 'result';
  $('pause').hidden = next !== 'play';
  if (next !== 'play') $('hint').textContent = '';
  if (next !== 'play') $('call').classList.remove('on');
}

function start(m) {
  unlock();
  mode = m;
  game = new Game({ mode, level: saved.level });
  $('board').hidden = mode === 'rally';
  $('counter').hidden = mode !== 'rally';
  for (const id of ['s-player', 's-ai', 's-rally']) $(id).textContent = '0';
  stage.clearTrail();
  show('play');
}

function goHome() {
  game = demo();
  stage.clearTrail();
  renderMenu();
  show('home');
}

function renderMenu() {
  for (const b of document.querySelectorAll('[data-level]')) b.setAttribute('aria-checked', b.dataset.level === saved.level);
  $('best').textContent = saved.best ? `أفضل رقم: ${saved.best}` : '';
  $('sound').textContent = saved.sound ? 'الصوت شغّال' : 'الصوت مطفي';
  $('sound').setAttribute('aria-pressed', saved.sound);
  setSound(saved.sound);
}

// ---------- feedback ----------
function setCard(id, value) {
  const el = $(id);
  if (el.textContent === String(value)) return;
  el.textContent = value;
  el.classList.remove('flip');
  void el.offsetWidth;
  el.classList.add('flip');
}

function call(text) {
  const el = $('call');
  el.textContent = text;
  el.classList.remove('on');
  void el.offsetWidth;
  el.classList.add('on');
}

const buzz = (style) => { Haptics.impact({ style }).catch(() => {}); };

function matchPoint() {
  const { player: p, ai: a } = game.score;
  const wins = (x, y) => x + 1 >= game.target && x + 1 - y >= 2;
  if (p === a && p >= game.target - 1) return 'تعادل، بدها فرق نقطتين';
  if (wins(p, a)) return 'نقطة المباراة إلك';
  if (wins(a, p)) return 'انتبه، نقطة المباراة للخصم';
  return '';
}

function handle(e) {
  if (game.demo) {
    if (e.type === 'hit') stage.swing(e.side, 0);
    if (e.type === 'bounce') stage.landed(e.x, e.z);
    return;
  }
  switch (e.type) {
    case 'ready':
      stage.clearTrail();
      $('d-player').classList.toggle('on', e.side === 1);
      $('d-ai').classList.toggle('on', e.side === -1);
      if (e.side === 1) $('hint').textContent = 'اسحب لفوق أو المس الشاشة لترسل';
      else if (!saved.played) $('hint').textContent = 'حرّك إصبعك يمين وشمال، واسحب بقوة لتضرب أقوى';
      else $('hint').textContent = mode === 'match' ? matchPoint() : '';
      break;
    case 'toss':
      if (e.side === 1) $('hint').textContent = saved.played ? '' : 'حرّك إصبعك يمين وشمال لتلحق الطابة';
      break;
    case 'hit':
      stage.swing(e.side, Math.min(1, e.speed / 7));
      sfx.hit(e.speed, e.x, e.side === -1);
      if (e.side === 1) {
        buzz(e.speed > 5.5 ? ImpactStyle.Medium : ImpactStyle.Light);
        if (mode === 'rally') setCard('s-rally', game.returns);
      }
      if (game.hits > 3) $('hint').textContent = '';
      break;
    case 'bounce':
      stage.landed(e.x, e.z);
      sfx.bounce(e.x, e.side === -1);
      break;
    case 'net':
      sfx.net();
      break;
    case 'point':
      $('hint').textContent = '';
      if (mode === 'match') {
        setCard('s-player', game.score.player);
        setCard('s-ai', game.score.ai);
        if (!game.finished) call(pick(e.side === 1 ? LINES.won : LINES.lost));
      }
      e.side === 1 ? sfx.win() : sfx.lose();
      saved.played = true;
      break;
    case 'over':
      finish(e.side === 1);
  }
}

function finish(won) {
  if (mode === 'match') {
    $('r-title').textContent = won ? 'مبروك، ربحت!' : 'الجولة للخصم';
    $('r-score').textContent = `${game.score.player} – ${game.score.ai}`;
    $('r-note').textContent = `أطول تبادل: ${game.longest} ضربة`;
  } else {
    const record = game.returns > saved.best;
    won = record;
    if (record) saved.best = game.returns;
    $('r-title').textContent = record ? 'رقم قياسي جديد!' : 'خلصت الجولة';
    $('r-score').textContent = game.returns;
    $('r-note').textContent = record ? 'ردّة ورا بعضها' : `أفضل رقم إلك: ${saved.best}`;
  }
  save();
  sfx.over(won);
  Haptics.notification({ type: won ? 'SUCCESS' : 'WARNING' }).catch(() => {});
  show('result');
}

// ---------- controls ----------
const finger = { id: null, x: 0, y: 0, t: 0, up: 0 };
const canvas = $('stage');
const metresPerPixel = () => 2.7 / Math.min(canvas.clientWidth, 620);

canvas.addEventListener('pointerdown', (e) => {
  unlock();
  if (view !== 'play' || finger.id !== null) return;
  try { canvas.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
  Object.assign(finger, { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp });
});
canvas.addEventListener('pointermove', (e) => {
  if (view !== 'play') return;
  const hover = finger.id === null && e.pointerType === 'mouse';
  if (hover && !finger.t) return Object.assign(finger, { x: e.clientX, y: e.clientY, t: e.timeStamp });
  if (!hover && e.pointerId !== finger.id) return;
  const dt = Math.max(4, e.timeStamp - finger.t) / 1000;
  game.move((e.clientX - finger.x) * metresPerPixel());
  const up = (finger.y - e.clientY) / canvas.clientHeight / dt; // screen heights per second
  if (dt < 0.2) {
    game.swing(up / 2.2);
    if (!hover && up > 0.9) game.serve();
  }
  Object.assign(finger, { x: e.clientX, y: e.clientY, t: e.timeStamp });
});
const lift = (e) => {
  if (e.pointerId !== finger.id) return;
  finger.id = null;
  finger.t = 0;
  if (view === 'play' && e.type === 'pointerup') game.serve();
};
canvas.addEventListener('pointerup', lift);
canvas.addEventListener('pointercancel', lift);

const keys = new Set();
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') return back();
  if (view !== 'play') return;
  if (e.key.startsWith('Arrow') || e.key === ' ') e.preventDefault();
  keys.add(e.key);
  if (e.key === ' ') game.serve();
});
addEventListener('keyup', (e) => keys.delete(e.key));
addEventListener('blur', () => keys.clear());

const pause = () => { if (view === 'play') show('paused'); };
const resume = () => { unlock(); last = 0; show('play'); };
/** Android back button and Escape. Returns false when there is nowhere to go back to. */
function back() {
  if (view === 'play') pause();
  else if (view === 'paused') resume();
  else if (view === 'result') goHome();
  else return false;
  return true;
}

$('play').onclick = () => start('match');
$('rally').onclick = () => start('rally');
$('again').onclick = () => start(mode);
$('back').onclick = goHome;
$('quit').onclick = goHome;
$('pause').onclick = pause;
$('resume').onclick = resume;
$('sound').onclick = () => { saved.sound = !saved.sound; save(); renderMenu(); unlock(); sfx.win(); };
for (const b of document.querySelectorAll('[data-level]')) b.onclick = () => { saved.level = b.dataset.level; save(); renderMenu(); };
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
document.addEventListener('contextmenu', (e) => e.preventDefault());
if (Capacitor.isNativePlatform()) App.addListener('backButton', () => { if (!back()) App.exitApp(); });

// ---------- loop ----------
let last = 0;
let debt = 0;
let clock = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
  last = now;
  clock += dt;
  const running = view === 'play' || view === 'home';
  if (running) {
    if (keys.has('ArrowLeft')) game.move(-2.6 * dt);
    if (keys.has('ArrowRight')) game.move(2.6 * dt);
    if (keys.has('ArrowUp')) game.swing(0.9);
    debt += dt;
    while (debt >= STEP) {
      debt -= STEP;
      game.step();
      if (game.demo) {
        const p = game.state === 'play' && game.hitter === -1 && predict(game.ball, 1);
        if (p) game.move((p.x - game.player.goal) * 0.03);
        if (game.returns > 14) game.returns = 0; // hold the demo at an easy pace
      }
    }
    for (const e of game.drain()) handle(e);
    if (game.demo && game.state === 'over') game = demo();
  }
  stage.draw(game, running ? dt : 0, view === 'home', clock);
}

renderMenu();
show('home');
// the hall signage is painted with the title font, so wait for it (but never for long)
Promise.race([document.fonts.load('40px Lalezar', 'بينج'), new Promise((r) => setTimeout(r, 1500))]).catch(() => {}).then(() => {
  stage = createStage(canvas);
  if (import.meta.env.DEV) Object.assign(window, { __pp: { get game() { return game; }, predict, stage } });
  requestAnimationFrame(frame);
});
