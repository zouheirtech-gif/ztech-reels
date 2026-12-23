// Ping-pong simulation: ball physics, rules and opponent. No rendering, no DOM.
// Units are metres and seconds. The player stands at +z, the opponent at -z.

export const TABLE = { w: 1.525, l: 2.74, h: 0.76, net: 0.1525, netOver: 0.12 };
export const BALL_R = 0.02;
export const PLANE = 1.62; // |z| at which both paddles meet the ball
export const REACH = 0.2; // how far off-centre a paddle still makes contact
export const STEP = 1 / 240;

const G = 9.81;
const FLOOR = BALL_R;
const TOP = TABLE.h + BALL_R;
const BOUNCE = 0.88;
const GRIP = 0.96;
const RANGE_X = 1.15;
const HW = TABLE.w / 2;
const HL = TABLE.l / 2;

export const LEVELS = {
  easy: { speed: 0.75, delay: 0.24, error: 0.09, fault: 0.12, time: [0.84, 0.94], spread: 0.36, curve: 0 },
  medium: { speed: 1.25, delay: 0.17, error: 0.06, fault: 0.07, time: [0.68, 0.78], spread: 0.5, curve: 0.5 },
  hard: { speed: 1.9, delay: 0.1, error: 0.04, fault: 0.035, time: [0.54, 0.63], spread: 0.62, curve: 1.1 },
};

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;

function advance(b, dt) {
  b.vx += b.ax * dt;
  b.vy -= G * dt;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  b.z += b.vz * dt;
}

function bounce(b) {
  b.y = TOP;
  b.vy = -b.vy * BOUNCE;
  b.vx *= GRIP;
  b.vz *= GRIP;
}

const overTable = (b) => Math.abs(b.x) <= HW + BALL_R && Math.abs(b.z) <= HL + BALL_R;

/** Velocity that carries the ball from `from` to `to` in `t` seconds, slowed until it clears the net. */
export function aim(from, to, t, ax = 0, clearNet = true) {
  for (let i = 0; i < 60; i++, t += 0.02) {
    const vz = (to.z - from.z) / t;
    const vy = (to.y - from.y + 0.5 * G * t * t) / t;
    const tn = -from.z / vz;
    const atNet = from.y + vy * tn - 0.5 * G * tn * tn;
    if (!clearNet || atNet > TABLE.h + TABLE.net + BALL_R + 0.03) {
      return { vx: (to.x - from.x) / t - 0.5 * ax * t, vy, vz, ax };
    }
  }
  throw new Error('no arc clears the net');
}

/** Where the ball will cross a paddle plane, or null if it never gets there. */
export function predict(ball, side) {
  const b = { ...ball };
  const goal = side * PLANE;
  for (let t = 0; t < 4; t += STEP) {
    const z0 = b.z;
    advance(b, STEP);
    if (b.vy < 0 && b.y <= TOP && b.y > TOP - 0.08 && overTable(b)) bounce(b);
    if ((z0 - goal) * side < 0 && (b.z - goal) * side >= 0) return { x: b.x, y: b.y, t };
    if (b.y < FLOOR) return null;
  }
  return null;
}

/** A legal serve: down onto the server's half, then over the net to (tx, -side * tz). */
function serveArc(x, side, tx, tz, t2) {
  const z0 = side * PLANE;
  const z1 = side * 0.95;
  const vz2 = (-side * tz - z1) / t2;
  const vz = vz2 / GRIP;
  const t1 = (z1 - z0) / vz;
  const vyLand = -(0.5 * G * t2) / BOUNCE;
  const vy = vyLand + G * t1;
  const vx = (tx - x) / (t1 + t2 * GRIP);
  return { y: TOP - vy * t1 + 0.5 * G * t1 * t1, vx, vy, vz, ax: 0 };
}

export class Game {
  /** mode: 'match' (first to `target`, win by two) or 'rally' (count returns until a miss). */
  constructor({ mode = 'match', level = 'easy', target = 11, random = Math.random } = {}) {
    this.mode = mode;
    this.level = LEVELS[level];
    this.target = target;
    this.random = random;
    this.score = { player: 0, ai: 0 };
    this.returns = 0;
    this.longest = 0;
    this.firstServer = mode === 'rally' ? -1 : 1;
    this.events = [];
    this.time = 0;
    this.player = { x: 0, y: 1, goal: 0, vx: 0, power: 0 };
    this.ai = { x: 0, y: 1, goal: 0, wait: 0 };
    this.ball = { x: 0, y: 1, z: PLANE, vx: 0, vy: 0, vz: 0, ax: 0 };
    this.startServe();
  }

  emit(type, data = {}) {
    this.events.push({ type, ...data });
  }

  drain() {
    const e = this.events;
    this.events = [];
    return e;
  }

  get server() {
    if (this.mode === 'rally') return -1;
    const { player, ai } = this.score;
    const total = player + ai;
    const deuce = this.target - 1;
    const turns = player >= deuce && ai >= deuce ? total : Math.floor(total / 2);
    return turns % 2 === 0 ? this.firstServer : -this.firstServer;
  }

  startServe() {
    this.state = 'serve'; // serve -> toss -> play -> dead -> serve | over
    this.serving = this.server;
    this.clock = 0;
    this.hits = 0;
    this.ai.goal = 0;
    this.emit('ready', { side: this.serving });
  }

  /** Finger input: move the paddle target by dx metres. `up` is upward finger speed, 0..1. */
  move(dx) {
    this.player.goal = clamp(this.player.goal + dx, -RANGE_X, RANGE_X);
  }

  swing(up) {
    this.player.power = Math.max(this.player.power, clamp(up, 0, 1));
  }

  serve() {
    if (this.state === 'serve' && this.serving === 1 && this.clock > 0.25) this.toss();
  }

  toss() {
    this.state = 'toss';
    this.clock = 0;
    const s = this.serving;
    const p = s === 1 ? this.player : this.ai;
    const tx = s === 1
      ? clamp(p.vx * 0.22, -0.6, 0.6)
      : (this.random() * 2 - 1) * this.level.spread;
    p.goal = clamp(p.goal, -0.6, 0.6);
    const x = clamp(p.x, -0.6, 0.6);
    this.arc = serveArc(x, s, tx, 0.85, 0.62);
    this.arc.x = x;
    this.emit('toss', { side: s });
  }

  strike(side, v) {
    Object.assign(this.ball, v);
    this.hitter = side;
    this.bounces = 0;
    this.ownBounce = false;
    this.hits++;
    this.ai.wait = this.level.delay;
    this.emit('hit', { side, speed: Math.hypot(v.vx, v.vy, v.vz), x: this.ball.x, y: this.ball.y, z: this.ball.z });
    this.plan(side);
  }

  /** Decide where each paddle should be for the ball now in flight. */
  plan(hitter) {
    const p = predict(this.ball, -hitter);
    this.meet = p;
    if (hitter === 1) {
      const err = this.mode === 'rally' ? 0 : (this.random() + this.random() - 1) * 2 * this.level.error;
      this.ai.next = p ? clamp(p.x + err, -RANGE_X, RANGE_X) : 0;
    } else {
      this.ai.next = this.ai.x * 0.3;
    }
  }

  /** Shots gain pace as a rally goes on. */
  pace() {
    return this.mode === 'rally' ? Math.max(0.56, 1 - this.returns * 0.013) : Math.max(0.78, 1 - this.hits * 0.012);
  }

  playerShot() {
    const p = this.player;
    const off = clamp((this.ball.x - p.x) / REACH, -1, 1);
    const pull = p.vx * 0.2 + off * 0.24;
    const limit = this.mode === 'rally' ? 0.62 : HW + 0.06; // a wild swing can miss the table
    const to = { x: clamp(pull, -limit, limit), y: TOP, z: -lerp(0.72, 1.16, p.power) };
    const ax = clamp(-p.vx * 0.35, -1.2, 1.2);
    const t = lerp(0.8, 0.5, p.power) * this.pace();
    this.strike(1, aim(this.ball, to, t, ax));
  }

  aiShot() {
    const l = this.level;
    const r = this.random;
    const rallyMode = this.mode === 'rally';
    const t = lerp(l.time[0], l.time[1], r()) * this.pace();
    const x = (r() * 2 - 1) * (rallyMode ? Math.min(0.6, 0.25 + this.returns * 0.02) : l.spread);
    const ax = (r() * 2 - 1) * l.curve;
    const incoming = Math.abs(this.ball.vz);
    const fault = rallyMode ? 0 : l.fault * clamp(incoming / 3, 0.6, 2);
    if (r() < fault) {
      if (r() < 0.5) this.strike(-1, aim(this.ball, { x: x * 0.6, y: TABLE.h + 0.07, z: 0 }, 0.42, 0, false));
      else this.strike(-1, aim(this.ball, { x, y: TOP, z: HL + 0.16 }, t, 0));
      return;
    }
    this.strike(-1, aim(this.ball, { x, y: TOP, z: lerp(0.65, 1.1, r()) }, t, ax));
  }

  award(side) {
    if (this.state !== 'play') return;
    this.state = 'dead';
    this.clock = 0;
    this.longest = Math.max(this.longest, this.hits);
    if (this.mode === 'rally') {
      this.emit('point', { side });
      if (side === -1) this.finished = -1;
      return;
    }
    this.score[side === 1 ? 'player' : 'ai']++;
    const { player: p, ai: a } = this.score;
    if (Math.max(p, a) >= this.target && Math.abs(p - a) >= 2) this.finished = p > a ? 1 : -1;
    this.emit('point', { side });
  }

  step() {
    const dt = STEP;
    this.time += dt;
    this.clock += dt;
    this.movePaddles(dt);

    const b = this.ball;
    if (this.state === 'serve') {
      const p = this.serving === 1 ? this.player : this.ai;
      Object.assign(b, { x: p.x, y: 0.98 + Math.sin(this.time * 3) * 0.008, z: this.serving * (PLANE - 0.08), vx: 0, vy: 0, vz: 0, ax: 0 });
      if (this.serving === -1 && this.clock > 1) this.toss();
      return;
    }
    if (this.state === 'toss') {
      const T = 0.5;
      const k = Math.min(1, this.clock / T);
      const v = (this.arc.y - 0.98 + 0.5 * G * T * T) / T;
      const t = k * T;
      b.x = lerp(b.x, this.arc.x, k);
      b.y = 0.98 + v * t - 0.5 * G * t * t;
      b.z = this.serving * PLANE;
      if (k === 1) {
        const { vx, vy, vz, ax, y } = this.arc;
        b.x = this.arc.x;
        b.y = y;
        this.state = 'play';
        this.isServe = true;
        this.hits = 0;
        this.strike(this.serving, { vx, vy, vz, ax });
        this.player.power = 0;
      }
      return;
    }
    if (this.state === 'over') return;

    this.fly(dt);

    if (this.state === 'dead' && this.clock > 1.25) {
      if (this.finished) {
        this.state = 'over';
        this.emit('over', { side: this.finished });
      } else this.startServe();
    }
  }

  movePaddles(dt) {
    const { player: p, ai: a, ball: b } = this;
    const x0 = p.x;
    p.x += (p.goal - p.x) * (1 - Math.exp(-38 * dt));
    p.vx += ((p.x - x0) / dt - p.vx) * (1 - Math.exp(-22 * dt));
    p.power *= Math.exp(-4.5 * dt);

    const coming = (side) => this.state === 'play' && this.hitter === -side && this.meet;
    const follow = (q, side) => {
      let y = 0.98;
      if (this.state === 'toss' && this.serving === side) y = this.arc.y;
      else if (coming(side)) y = clamp(this.meet.y, 0.5, 1.7);
      else if (this.state === 'dead') y = q.y;
      q.y += (y - q.y) * (1 - Math.exp(-9 * dt));
    };
    follow(p, 1);
    follow(a, -1);

    if (this.state === 'play') {
      a.wait -= dt;
      if (a.wait <= 0) a.goal = a.next;
    }
    const max = this.mode === 'rally' ? 9 : this.level.speed;
    a.x += clamp(a.goal - a.x, -max * dt, max * dt);
    // keep a returning ball inside the frame of the paddle in rally mode
    if (this.mode === 'rally' && coming(-1) && Math.abs(b.z + PLANE) < 0.1) a.x = b.x;
  }

  fly(dt) {
    const b = this.ball;
    const y0 = b.y;
    const z0 = b.z;
    advance(b, dt);

    // net
    if (z0 !== 0 && Math.sign(z0) !== Math.sign(b.z || -z0)) {
      const top = TABLE.h + TABLE.net;
      if (b.y < top + BALL_R * 0.5 && b.y > TABLE.h && Math.abs(b.x) < HW + TABLE.netOver) {
        b.z = Math.sign(z0) * BALL_R;
        b.vz *= -0.12;
        b.vx *= 0.3;
        b.vy *= 0.4;
        b.ax = 0;
        this.emit('net', { x: b.x, y: b.y });
        if (this.state === 'play') this.meet = null;
      }
    }

    // table
    if (b.vy < 0 && y0 >= TOP && b.y < TOP && overTable(b)) {
      const side = b.z > 0 ? 1 : -1;
      bounce(b);
      this.emit('bounce', { x: b.x, z: b.z, side });
      this.onBounce(side);
    }

    // floor
    if (b.y < FLOOR) {
      b.y = FLOOR;
      b.vy = Math.abs(b.vy) * 0.7;
      b.vx *= 0.7;
      b.vz *= 0.7;
      b.ax = 0;
      this.outOfPlay();
    }

    if (this.state !== 'play') return;

    // paddles only play a ball that has bounced on their side
    const to = -this.hitter;
    if (this.bounces === 1 && (z0 - to * PLANE) * to < 0 && (b.z - to * PLANE) * to >= 0) {
      const p = to === 1 ? this.player : this.ai;
      if (Math.abs(b.x - p.x) <= REACH) {
        b.z = to * PLANE;
        this.isServe = false;
        if (to === 1) {
          this.returns++;
          this.playerShot();
        } else this.aiShot();
      } else this.emit('miss', { side: to });
    }
    if (Math.abs(b.z) > 4.2 || Math.abs(b.x) > 3.2) this.outOfPlay();
  }

  onBounce(side) {
    if (this.state !== 'play') return;
    if (side === this.hitter) {
      // only the first touch of a serve may land on the hitter's own half
      if (this.isServe && this.bounces === 0 && !this.ownBounce) this.ownBounce = true;
      else this.award(-this.hitter);
      return;
    }
    this.bounces++;
    if (this.bounces === 2) this.award(this.hitter);
  }

  outOfPlay() {
    if (this.state !== 'play') return;
    this.award(this.bounces > 0 ? this.hitter : -this.hitter);
  }
}
