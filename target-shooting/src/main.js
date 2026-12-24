import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { PASS, RADIUS, Range, SHOTS, STAGES, solution } from './sim.js';
import { createStage } from './scene.js';
import { setSound, sfx, unlock } from './audio.js';

const $ = (id) => document.getElementById(id);
const KEY = 'rimaya';
const saved = { best: {}, sound: true };
try { Object.assign(saved, JSON.parse(localStorage.getItem(KEY))); } catch { /* storage unavailable */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* storage unavailable */ } };

const TEXT = {
  near: ['هدف قريب', '8 أمتار، ثابت', 'طوّل إصبعك لتصوّب، حرّكه، وارفعه لتقوّص'],
  far: ['هدف بعيد', '15 متر، ثابت', 'استنّى المنظار يهدى قبل ما ترفع إصبعك'],
  moving: ['هدف متحرّك', 'رايح جاي قدامك', 'صوّب قدام الهدف شوي'],
  wind: ['يوم هوا', 'الهوا بيزيح الطلقة', 'صوّب بعكس اتجاه الهوا'],
  popup: ['طلع واختفى', '3 ثواني لكل هدف', 'قوّص قبل ما يختفي الهدف'],
};

// ---------- state ----------
let view = 'home'; // home | play | paused | result
let game = new Range(0);
let stage;

const isOpen = (i) => i === 0 || (saved.best[STAGES[i - 1].id] ?? -1) >= PASS;

function show(next) {
  view = next;
  $('home').hidden = next !== 'home';
  $('hud').hidden = next === 'home';
  $('low').hidden = next !== 'play';
  $('paused').hidden = next !== 'paused';
  $('result').hidden = next !== 'result';
  $('pause').hidden = next !== 'play';
  if (next !== 'play') release(false);
}

function start(i) {
  unlock();
  game = new Range(i);
  stage.setup(game);
  $('stage-name').textContent = TEXT[game.stage.id][0];
  $('pct').textContent = '–';
  $('wind').hidden = !game.stage.wind;
  $('hint').textContent = TEXT[game.stage.id][2];
  $('call').classList.remove('on');
  drawFace($('face'), []);
  drawAmmo();
  show('play');
}

function goHome() {
  game = new Range(0);
  game.drain();
  stage.setup(game);
  renderHome();
  show('home');
}

function renderHome() {
  const lock = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 10V8a6 6 0 0 1 12 0v2h1.5v11h-15V10zm3 0h6V8a3 3 0 0 0-6 0z"/></svg>';
  const now = STAGES.findIndex((s, i) => isOpen(i) && (saved.best[s.id] ?? -1) < PASS);
  $('stages').innerHTML = STAGES.map((s, i) => {
    const [name, about] = TEXT[s.id];
    const best = saved.best[s.id];
    const open = isOpen(i);
    return `<button id="st-${s.id}" data-i="${i}" class="${i === now ? 'now' : ''}" ${open ? '' : 'disabled'}>
      <span>${name}<small>${open ? about : `بتفتح لما تجيب ${PASS}% بالمرحلة اللي قبلها`}</small></span>${open ? `<b>${Number.isFinite(best) ? `${best}%` : ''}</b>` : lock}</button>`;
  }).join('');
  $('sound').textContent = saved.sound ? 'الصوت شغّال' : 'الصوت مطفي';
  $('sound').setAttribute('aria-pressed', saved.sound);
  setSound(saved.sound);
}

// ---------- feedback ----------
function drawFace(svg, shots) {
  const ring = (r, fill) => `<circle r="${r}" fill="${fill}"/>`;
  svg.innerHTML = ring(100, '#efe3c4') + ring(60, '#20241d') + ring(20, '#d3281f') + ring(7, '#fdf6e3')
    + shots.filter((s) => !s.missed).map((s, i, a) =>
      `<circle cx="${s.x / RADIUS * 100}" cy="${-s.y / RADIUS * 100}" r="6.5" fill="${i === a.length - 1 ? '#ffd23e' : '#8fd0dc'}" stroke="#10160e" stroke-width="2.5"/>`).join('');
}

function drawAmmo() {
  $('ammo').innerHTML = Array.from({ length: SHOTS }, (_, i) => `<i class="${i < game.left ? '' : 'used'}"></i>`).join('');
}

function replay(el, cls) {
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}

const buzz = (style) => { Haptics.impact({ style }).catch(() => {}); };

function handle(e) {
  if (view === 'home') return;
  if (e.type === 'ready' && game.stage.wind) {
    const w = game.wind;
    $('wind-v').textContent = `${Math.abs(w).toFixed(1)} م/ث`;
    $('wind').querySelector('svg').style.transform = w < 0 ? 'scaleX(-1)' : '';
  }
  if (e.type === 'fire') {
    stage.shot();
    sfx.shot();
    buzz(ImpactStyle.Heavy);
    $('hint').textContent = '';
  }
  if (e.type === 'hit') {
    if (!e.missed) stage.hole(e);
    e.missed ? sfx.miss() : sfx.paper(e.percent);
    const c = $('call');
    c.textContent = e.missed ? (game.bullet || !game.stage.popup ? 'برّا' : 'فاتك') : `${e.percent}%`;
    c.classList.toggle('word', e.missed);
    c.classList.toggle('top', e.percent >= 90);
    replay(c, 'on');
    game.bullet = null;
    $('pct').textContent = `${game.total}%`;
    replay($('total'), 'bump');
    drawFace($('face'), game.shots);
    drawAmmo();
  }
  if (e.type === 'over') finish(e.total);
}

function finish(total) {
  const id = game.stage.id;
  const old = saved.best[id];
  const record = old === undefined || total > old;
  const last = game.index === STAGES.length - 1;
  if (record) saved.best[id] = total;
  save();
  const passed = total >= PASS;
  $('r-title').textContent = total >= 90 ? 'قنّاص من الآخر!' : total >= 75 ? 'إيدك ثابتة!' : passed ? 'منيح، نجحت' : 'بدها شوية تمرين';
  $('r-pct').textContent = `${total}%`;
  drawFace($('r-face'), game.shots);
  const top = Math.max(...game.shots.map((s) => s.percent));
  $('r-note').textContent = `أحسن طلقة ${top}%. ` + (!passed && !last ? `بدك ${PASS}% لتفتح المرحلة الجاي.` : record && old !== undefined ? 'هيدا رقمك القياسي الجديد!' : `أفضل نتيجة إلك ${saved.best[id]}%.`);
  $('next').hidden = last || !isOpen(game.index + 1);
  $('again').className = $('next').hidden ? 'go' : 'alt';
  sfx.over(passed);
  Haptics.notification({ type: passed ? 'SUCCESS' : 'WARNING' }).catch(() => {});
  show('result');
}

// ---------- controls: hold to look through the scope, drag to aim, let go to fire ----------
const canvas = $('stage');
const finger = { id: null, x: 0, y: 0, trail: [] };
const GAIN = 0.62;

canvas.addEventListener('pointerdown', (e) => {
  unlock();
  if (view !== 'play' || finger.id !== null || e.button > 0) return;
  try { canvas.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
  Object.assign(finger, { id: e.pointerId, x: e.clientX, y: e.clientY, trail: [] });
  game.hold(true);
});
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerId !== finger.id) return;
  const k = stage.perPixel * GAIN;
  finger.trail.push({ t: e.timeStamp, yaw: game.aim.yaw, pitch: game.aim.pitch });
  if (finger.trail.length > 24) finger.trail.shift();
  game.turn((e.clientX - finger.x) * k, (finger.y - e.clientY) * k);
  finger.x = e.clientX;
  finger.y = e.clientY;
});
canvas.addEventListener('pointerup', (e) => {
  if (e.pointerId !== finger.id) return;
  // lifting a finger smears it across the glass: undo the last instant of movement
  const smear = finger.trail.find((p) => e.timeStamp - p.t < 55);
  if (smear) Object.assign(game.aim, { yaw: smear.yaw, pitch: smear.pitch });
  release(true);
});
canvas.addEventListener('pointercancel', (e) => { if (e.pointerId === finger.id) release(false); });

function release(shoot) {
  finger.id = null;
  if (!game.holding) return;
  if (shoot && view === 'play' && game.state === 'ready') {
    if (game.held > 0.22) game.fire();
    else $('hint').textContent = 'طوّل إصبعك عالشاشة لتصوّب، وارفعه لتقوّص';
  }
  game.hold(false);
}

const keys = new Set();
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') return void back();
  if (view !== 'play' || e.target.closest?.('button')) return;
  if (e.key.startsWith('Arrow') || e.key === ' ') e.preventDefault();
  if (e.key === ' ' && !e.repeat && finger.id === null) game.hold(true);
  keys.add(e.key);
});
addEventListener('keyup', (e) => {
  if (e.key === ' ' && keys.has(' ') && finger.id === null) release(true);
  keys.delete(e.key);
});
addEventListener('blur', () => { keys.clear(); release(false); });

const pause = () => { if (view === 'play') show('paused'); };
const resume = () => { unlock(); show('play'); };
/** Android back button and Escape. Returns false when there is nowhere to go back to. */
function back() {
  if (view === 'play') pause();
  else if (view === 'paused') resume();
  else if (view === 'result') goHome();
  else return false;
  return true;
}

$('stages').onclick = (e) => { const b = e.target.closest('button'); if (b && !b.disabled) start(+b.dataset.i); };
$('next').onclick = () => start(game.index + 1);
$('again').onclick = () => start(game.index);
$('back').onclick = goHome;
$('quit').onclick = goHome;
$('pause').onclick = (e) => { e.currentTarget.blur(); pause(); };
$('resume').onclick = resume;
$('sound').onclick = () => { saved.sound = !saved.sound; save(); renderHome(); unlock(); sfx.paper(95); };
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
document.addEventListener('contextmenu', (e) => e.preventDefault());
if (Capacitor.isNativePlatform()) App.addListener('backButton', () => { if (!back()) App.exitApp(); });

// ---------- loop ----------
let last = 0;
let clock = 0;
let scopeUntil = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
  last = now;
  const running = view === 'play' || view === 'home';
  if (running) clock += dt;
  if (view === 'play') {
    const turn = 0.09 * dt * (game.holding ? 1 : 2.5);
    game.turn(turn * (keys.has('ArrowRight') - keys.has('ArrowLeft')), turn * (keys.has('ArrowUp') - keys.has('ArrowDown')));
    game.step(dt);
    for (const e of game.drain()) {
      // stay on the glass a moment so the hole can be seen
      if (e.type === 'fire') scopeUntil = clock + 0.95;
      handle(e);
    }
  }
  const scoped = view === 'play' && (game.holding || clock < scopeUntil);
  $('scope').classList.toggle('on', scoped);
  $('breath').style.strokeDasharray = `${game.holding ? game.steady * 100 : 0} 100`;
  stage.draw(game, running ? dt : 0, { scoped, menu: view === 'home', time: clock });
}

stage = createStage(canvas);
if (import.meta.env.DEV) window.__r = { get game() { return game; }, solution, stage };
goHome();
requestAnimationFrame(frame);
