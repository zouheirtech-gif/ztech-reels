// Target-shooting simulation: aiming, sway, bullet flight and scoring. No rendering, no DOM.
// Metres, seconds, radians. The shooter stands at the origin; targets hang `dist` metres ahead.

export const SHOTS = 10;
export const RADIUS = 0.3; // target face
export const PASS = 60; // percent needed to open the next stage
const BULLET = 120; // m/s
const DRIFT = 0.034; // sideways metres on the wind stage, per m/s of wind
const PACE = 1.05; // how fast the moving target sweeps, rad/s
const SHOW = 3.2; // seconds a pop-up target faces the shooter
const HIDE = 1.1;

export const STAGES = [
  { id: 'near', dist: 8, sway: 0.0055 },
  { id: 'far', dist: 15, sway: 0.0062 },
  { id: 'moving', dist: 9, sway: 0.005, move: 0.75 },
  { id: 'wind', dist: 12, sway: 0.005, wind: 6 },
  { id: 'popup', dist: 9, sway: 0.0055, popup: true },
];

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;

/** Hit quality: 100 inside the bullseye dot, falling evenly to 0 at the rim. */
export function percent(offset) {
  return Math.round(clamp((1 - offset / RADIUS) / 0.93, 0, 1) * 100);
}

export class Range {
  constructor(stage = 0, random = Math.random) {
    this.index = stage;
    this.stage = STAGES[stage];
    this.random = random;
    this.time = 0;
    this.aim = { yaw: 0.05, pitch: -0.03 };
    this.sway = { yaw: 0, pitch: 0 };
    this.holding = false;
    this.held = 0;
    this.shots = []; // { x, y, percent, missed } with x, y relative to the target centre
    this.target = { x: 0, y: 0, facing: 1 };
    this.wind = 0;
    this.events = [];
    this.state = 'ready'; // ready -> flight -> scored -> ready | over
    this.clock = 0;
    this.next();
  }

  emit(type, data = {}) { this.events.push({ type, ...data }); }

  drain() {
    const e = this.events;
    this.events = [];
    return e;
  }

  get left() { return SHOTS - this.shots.length; }

  /** Average over the shots fired so far. */
  get total() {
    return this.shots.length ? Math.round(this.shots.reduce((s, h) => s + h.percent, 0) / this.shots.length) : 0;
  }

  next() {
    this.state = 'ready';
    this.clock = 0;
    if (this.stage.wind) {
      const strength = lerp(1.5, this.stage.wind, this.random());
      this.wind = Math.round((this.random() < 0.5 ? -1 : 1) * strength * 10) / 10;
    }
    if (this.stage.popup) {
      this.target.x = (this.random() * 2 - 1) * 0.8;
      this.target.y = (this.random() * 2 - 1) * 0.3;
      this.target.facing = 0;
    }
    this.emit('ready');
  }

  /** Turn by a finger movement, in radians. */
  turn(yaw, pitch) {
    this.aim.yaw = clamp(this.aim.yaw + yaw, -0.32, 0.32);
    this.aim.pitch = clamp(this.aim.pitch + pitch, -0.2, 0.2);
  }

  hold(on) {
    this.holding = on;
    this.held = 0;
  }

  /** 0 = shaky, 1 = steadiest. Settles over a second, then the arms tire. */
  get steady() {
    if (!this.holding) return 0;
    return Math.min(clamp(this.held / 1.2, 0, 1), clamp(1 - (this.held - 3.5) / 2.5, 0, 1));
  }

  get sight() {
    return { yaw: this.aim.yaw + this.sway.yaw, pitch: this.aim.pitch + this.sway.pitch };
  }

  fire() {
    if (this.state !== 'ready') return false;
    const s = this.sight;
    const d = this.stage.dist;
    this.bullet = { x: Math.tan(s.yaw) * d + this.wind * DRIFT, y: Math.tan(s.pitch) * d };
    this.state = 'flight';
    this.clock = 0;
    this.emit('fire');
    return true;
  }

  record(x, y, score, missed = false) {
    this.shots.push({ x, y, percent: score, missed });
    this.state = 'scored';
    this.clock = 0;
    this.emit('hit', this.shots.at(-1));
  }

  step(dt) {
    this.time += dt;
    this.clock += dt;
    if (this.holding) this.held += dt;
    const t = this.time;
    const amp = this.stage.sway * lerp(1.7, 0.5, this.steady);
    this.sway.yaw = amp * (0.62 * Math.sin(t * 1.55) + 0.38 * Math.sin(t * 3.7 + 1));
    this.sway.pitch = amp * (0.62 * Math.sin(t * 1.9 + 2) + 0.38 * Math.sin(t * 3.1));

    const { move, popup, dist } = this.stage;
    if (move) this.target.x = move * Math.sin(t * PACE);
    if (popup) {
      const up = this.state === 'scored' ? 1 : clamp((this.clock - HIDE + 0.25) / 0.25, 0, 1);
      this.target.facing = this.state === 'flight' ? this.target.facing : up;
      if (this.state === 'ready' && this.clock > HIDE + SHOW) this.record(0, 0, 0, true);
    }

    if (this.state === 'flight' && this.clock >= dist / BULLET) {
      const x = this.bullet.x - this.target.x;
      const y = this.bullet.y - this.target.y;
      const off = Math.hypot(x, y);
      const missed = off > RADIUS || this.target.facing < 0.5;
      this.record(x, y, missed ? 0 : percent(off), missed);
    } else if (this.state === 'scored' && this.clock > 1.15) {
      if (this.left > 0) this.next();
      else {
        this.state = 'over';
        this.emit('over', { total: this.total });
      }
    }
  }
}

/** Where to point to hit dead centre right now, allowing for wind and target speed. */
export function solution(r) {
  const d = r.stage.dist;
  const lead = r.stage.move ? r.stage.move * PACE * Math.cos(r.time * PACE) * (d / BULLET) : 0;
  return {
    yaw: Math.atan((r.target.x + lead - r.wind * DRIFT) / d),
    pitch: Math.atan(r.target.y / d),
  };
}
