// Shop rules: catalogue, orders, making a squishy, payment and upgrades. No rendering, no DOM.

export const CATALOG = {
  shape: {
    ball: { name: 'طابة', value: 8, cost: 0 },
    cube: { name: 'مكعب', value: 9, cost: 0 },
    heart: { name: 'قلب', value: 12, cost: 50 },
    star: { name: 'نجمة', value: 14, cost: 80 },
    cat: { name: 'بسّة', value: 17, cost: 130 },
    donut: { name: 'دونات', value: 20, cost: 190 },
  },
  color: {
    pink: { name: 'زهري', hex: '#ff4f93', cost: 0 },
    blue: { name: 'أزرق', hex: '#2f8dff', cost: 0 },
    yellow: { name: 'أصفر', hex: '#ffc91f', cost: 0 },
    green: { name: 'أخضر', hex: '#35c46a', cost: 30 },
    orange: { name: 'برتقالي', hex: '#ff7a1f', cost: 30 },
    purple: { name: 'بنفسجي', hex: '#9155f0', cost: 40 },
  },
  filling: {
    plain: { name: 'سادة', value: 0, cost: 0 },
    glitter: { name: 'لمّاع', value: 4, cost: 60 },
    beads: { name: 'حبيبات', value: 6, cost: 110 },
  },
  extra: {
    music: { name: 'موسيقى بالمحل', about: 'الزباين بيصبروا أكتر', cost: 70 },
    pump: { name: 'منفاخ مضبوط', about: 'أسهل توصل للحجم الصح', cost: 90 },
    sign: { name: 'لافتة جديدة', about: 'بقشيش أكبر من كل زبون', cost: 120 },
  },
};
export const PARTS = ['shape', 'color', 'filling'];
export const POP = 1.12; // filling past this bursts it
export const SQUEEZES = 3; // squeezes that finish the softness test

const free = (kind) => Object.keys(CATALOG[kind]).filter((k) => CATALOG[kind][k].cost === 0);

export const newSave = () => ({
  coins: 0, day: 1, sold: 0, sound: true,
  owned: { shape: free('shape'), color: free('color'), filling: free('filling'), extra: [] },
});

/** Repairs whatever was in storage into a valid save. */
export function loadSave(data) {
  const s = newSave();
  if (!data || typeof data !== 'object') return s;
  for (const k of ['coins', 'day', 'sold']) if (Number.isFinite(data[k]) && data[k] >= s[k]) s[k] = Math.floor(data[k]);
  if (typeof data.sound === 'boolean') s.sound = data.sound;
  for (const k of Object.keys(s.owned)) {
    const had = Array.isArray(data.owned?.[k]) ? data.owned[k] : [];
    s.owned[k] = Object.keys(CATALOG[k]).filter((id) => CATALOG[k][id].cost === 0 || had.includes(id));
  }
  return s;
}

export function buy(save, kind, id) {
  const item = CATALOG[kind]?.[id];
  if (!item || save.owned[kind].includes(id) || save.coins < item.cost) return false;
  save.coins -= item.cost;
  save.owned[kind].push(id);
  return true;
}

export const customersOn = (day) => Math.min(4 + Math.ceil(day / 2), 9);
export const patienceOn = (save) => Math.max(24, 46 - save.day * 2) * (save.owned.extra.includes('music') ? 1.3 : 1);

/** One squishy being made. steps: shape -> color -> filling -> fill -> squeeze -> done */
export class Squishy {
  constructor(zone = [0.72, 0.9]) {
    this.zone = zone;
    this.reset();
  }

  reset() {
    this.shape = this.color = this.filling = null;
    this.fill = 0;
    this.squeezes = 0;
    this.step = 'shape';
  }

  pick(part, id) {
    if (this.fill > 0 || !PARTS.includes(part)) return false;
    this[part] = id;
    this.step = PARTS.find((p) => !this[p]) ?? 'fill';
    return true;
  }

  goto(part) {
    if (this.fill > 0 || !this[part]) return false;
    this.step = part;
    return true;
  }

  /** Pump for `dt` seconds. Returns true if it burst. */
  pump(dt) {
    if (this.step !== 'fill') return false;
    this.fill += dt * 0.42;
    if (this.fill < POP) return false;
    this.reset();
    return true;
  }

  /** Letting go of the pump seals it, as long as there is something inside. */
  seal() {
    if (this.step === 'fill' && this.fill > 0.25) this.step = 'squeeze';
  }

  squeeze() {
    if (this.step !== 'squeeze') return;
    if (++this.squeezes >= SQUEEZES) this.step = 'done';
  }

  get rightSize() { return this.fill >= this.zone[0] && this.fill <= this.zone[1]; }
}

export class Day {
  constructor(save, random = Math.random) {
    this.save = save;
    this.random = random;
    this.total = customersOn(save.day);
    this.served = 0;
    this.happy = 0;
    this.earned = 0;
    this.tips = 0;
    this.order = null;
  }

  pick(list) { return list[Math.floor(this.random() * list.length)]; }

  get over() { return this.served >= this.total && !this.order; }

  /** The next customer's order. Never the same as the last one. */
  arrive() {
    const { owned } = this.save;
    let o;
    for (let i = 0; i < 8; i++) {
      o = Object.fromEntries(PARTS.map((p) => [p, this.pick(owned[p])]));
      if (PARTS.some((p) => o[p] !== this.last?.[p])) break;
    }
    this.last = o;
    const half = owned.extra.includes('pump') ? 0.13 : 0.085;
    const mid = 0.55 + this.random() * 0.33;
    this.patience = patienceOn(this.save);
    this.wait = this.patience;
    this.order = o;
    this.item = new Squishy([mid - half, mid + half]);
    return o;
  }

  get price() { return CATALOG.shape[this.order.shape].value + CATALOG.filling[this.order.filling].value; }

  /** Time passes for the waiting customer. Returns the result if they give up. */
  tick(dt) {
    if (!this.order) return null;
    this.wait -= dt;
    return this.wait <= 0 ? this.close({ mood: 'left', wrong: [], pay: 0, tip: 0 }) : null;
  }

  /** Hand over the finished squishy. */
  deliver() {
    if (this.item?.step !== 'done' || !this.order) return null;
    const wrong = PARTS.filter((p) => this.item[p] !== this.order[p]);
    if (wrong.length > 1) return this.close({ mood: 'angry', wrong, pay: 0, tip: 0 });
    const size = this.item.rightSize;
    const pay = wrong.length ? Math.floor(this.price / 2) : this.price;
    let tip = 0;
    if (!wrong.length) {
      if (size) tip += 3;
      if (this.wait > this.patience / 2) tip += 2;
      if (this.save.owned.extra.includes('sign') && tip) tip += 3;
    }
    return this.close({ mood: wrong.length || !size ? 'ok' : 'happy', wrong, size, pay, tip });
  }

  close(result) {
    this.order = null;
    this.served++;
    this.earned += result.pay;
    this.tips += result.tip;
    this.save.coins += result.pay + result.tip;
    if (result.pay) this.save.sold++;
    if (result.mood === 'happy') this.happy++;
    return result;
  }

  finish() { this.save.day++; }
}
