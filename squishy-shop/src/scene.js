import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { SquishyMesh } from './squish.js';

const mat = (color, roughness = 0.8) => new THREE.MeshStandardMaterial({ color, roughness, envMapIntensity: 0.35 });
const lerp = THREE.MathUtils.lerp;
const COUNTER = 1; // top of the counter
const SIZE = 0.24;

function add(parent, geo, material, x = 0, y = 0, z = 0, cast = true) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function painted(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function makeRoom(scene) {
  const wall = painted(1024, 1024, (c, W, H) => {
    c.fillStyle = '#ff9dbd';
    c.fillRect(0, 0, W, H);
    c.fillStyle = '#ffb1ca';
    for (let x = 0; x < W; x += 128) c.fillRect(x, 0, 64, H);
    c.fillStyle = '#fffaf3';
    c.fillRect(0, H * 0.86, W, H * 0.14);
  });
  add(scene, new THREE.PlaneGeometry(9, 5), new THREE.MeshStandardMaterial({ map: wall, roughness: 1 }), 0, 2.2, -2.6, false);
  const tiles = painted(512, 512, (c) => {
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { c.fillStyle = (i + j) % 2 ? '#fffaf3' : '#ff7fa8'; c.fillRect(i * 64, j * 64, 64, 64); }
  });
  add(scene, new THREE.PlaneGeometry(9, 9), new THREE.MeshStandardMaterial({ map: tiles, roughness: 0.7 }), 0, 0, 0.4, false).rotation.x = -Math.PI / 2;

  // counter: butter yellow top, blue front
  const top = add(scene, new THREE.BoxGeometry(5, 0.08, 0.95), mat('#ffd23f', 0.45), 0, COUNTER - 0.04, 0.35);
  top.receiveShadow = true;
  add(scene, new THREE.BoxGeometry(5, 0.92, 0.8), mat('#2f6fe0'), 0, 0.46, 0.35);
  add(scene, new THREE.CylinderGeometry(0.3, 0.33, 0.035, 48), mat('#fffaf3', 0.35), 0, COUNTER + 0.017, 0.38);

  // striped awning over the shelves
  const colors = ['#fffaf3', '#e62e74'];
  for (let i = 0; i < 16; i++) {
    const x = (i - 7.5) * 0.36;
    const s = add(scene, new THREE.BoxGeometry(0.36, 0.03, 0.62), mat(colors[i % 2]), x, 2.98, -2.2);
    s.rotation.x = 0.5;
    const lip = add(scene, new THREE.CylinderGeometry(0.18, 0.18, 0.03, 20, 1, false, -Math.PI / 2, Math.PI), mat(colors[i % 2]), x, 2.83, -1.93);
    lip.rotation.x = Math.PI / 2;
  }
  for (const y of [1.35, 1.85, 2.35]) add(scene, new THREE.BoxGeometry(3.7, 0.05, 0.4), mat('#fffaf3', 0.6), 0, y, -2.35);
}

/** A round little customer with a readable mood. */
class Customer extends THREE.Group {
  constructor(look) {
    super();
    const skin = mat(look.skin, 0.7), shirt = mat(look.shirt), hair = mat(look.hair, 0.9), ink = mat('#23235b', 0.4);
    add(this, new THREE.CapsuleGeometry(0.27, 0.42, 8, 24), shirt, 0, 0.82, 0);
    this.arms = [-1, 1].map((s) => {
      const a = new THREE.Group();
      a.position.set(s * 0.27, 1.05, 0);
      add(a, new THREE.CapsuleGeometry(0.072, 0.3, 6, 12), shirt, 0, -0.17, 0);
      add(a, new THREE.SphereGeometry(0.078, 14, 10), skin, 0, -0.38, 0);
      a.rotation.z = s * 0.22;
      this.add(a);
      return a;
    });
    const head = this.head = new THREE.Group();
    head.position.y = 1.5;
    this.add(head);
    const R = 0.29;
    add(head, new THREE.SphereGeometry(R, 32, 24), skin);
    if (look.style === 'scarf') {
      const wrap = add(head, new THREE.SphereGeometry(R * 1.13, 32, 24), hair, 0, 0.015, -0.055);
      wrap.scale.set(1.03, 1.07, 1);
      add(head, new THREE.CylinderGeometry(0.17, 0.31, 0.26, 24), hair, 0, -0.29, -0.01);
    } else {
      add(head, new THREE.SphereGeometry(R * 1.07, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.47), hair, 0, 0.03, -0.03).rotation.x = -0.32;
      if (look.style === 'bun') add(head, new THREE.SphereGeometry(0.13, 18, 14), hair, 0, 0.36, -0.05);
      if (look.style === 'tails') for (const s of [-1, 1]) add(head, new THREE.SphereGeometry(0.115, 18, 14), hair, s * 0.33, 0.06, -0.05).scale.y = 1.35;
      if (look.style === 'cap') {
        add(head, new THREE.SphereGeometry(R * 1.1, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.4), mat(look.cap), 0, 0.055, 0);
        add(head, new THREE.CylinderGeometry(0.2, 0.2, 0.025, 24), mat(look.cap), 0, 0.15, 0.2).scale.z = 0.85;
      }
    }
    for (const s of [-1, 1]) {
      const e = add(head, new THREE.SphereGeometry(0.036, 14, 10), ink, s * 0.105, 0.01, R * 0.93, false);
      e.scale.y = 1.25;
      add(head, new THREE.SphereGeometry(0.045, 14, 8), mat('#ff8a94'), s * 0.18, -0.075, R * 0.8, false).scale.z = 0.35;
    }
    this.brows = [-1, 1].map((s) => add(head, new THREE.BoxGeometry(0.085, 0.017, 0.02), ink, s * 0.105, 0.095, R * 0.93, false));
    this.mouths = {
      happy: new THREE.TorusGeometry(0.062, 0.014, 8, 20, Math.PI),
      ok: new THREE.CapsuleGeometry(0.012, 0.07, 4, 8).rotateZ(Math.PI / 2),
      angry: new THREE.TorusGeometry(0.05, 0.014, 8, 20, Math.PI),
    };
    this.mouth = add(head, this.mouths.ok, ink, 0, -0.1, R * 0.945, false);
    this.scale.setScalar(look.size);
    this.setMood('happy');
  }

  setMood(m) {
    if (this.mood === m) return;
    this.mood = m;
    this.mouth.geometry = this.mouths[m];
    this.mouth.rotation.z = m === 'happy' ? Math.PI : 0;
    this.mouth.position.y = m === 'happy' ? -0.07 : m === 'angry' ? -0.135 : -0.1;
    this.brows.forEach((b, i) => {
      b.rotation.z = m === 'angry' ? (i ? 0.4 : -0.4) : 0;
      b.position.y = m === 'happy' ? 0.105 : m === 'angry' ? 0.075 : 0.09;
    });
  }
}

const LOOKS = [
  { skin: '#f1c39b', shirt: '#2f6fe0', hair: '#4a2a1a', style: 'tails', size: 0.94 },
  { skin: '#d99c6c', shirt: '#ffd23f', hair: '#1f1a24', style: 'cap', cap: '#e62e74', size: 0.98 },
  { skin: '#f3c8a4', shirt: '#17a398', hair: '#6b4fd8', style: 'scarf', size: 1.05 },
  { skin: '#8d5a3a', shirt: '#ff7a1f', hair: '#1a1418', style: 'bun', size: 1.02 },
  { skin: '#efc09a', shirt: '#e8483f', hair: '#b8602a', style: 'short', size: 0.93 },
  { skin: '#c98b5e', shirt: '#fffaf3', hair: '#17a398', style: 'scarf', size: 1 },
  { skin: '#e2ab80', shirt: '#7a4fd6', hair: '#2a1b14', style: 'short', size: 1.08 },
];

export function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#ff9dbd');
  const env = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.05).texture;
  scene.environment = env;
  scene.environmentIntensity = 0.42;
  const lights = (to) => {
    to.add(new THREE.HemisphereLight('#fffdf8', '#ffb3c8', 0.95));
    const key = new THREE.DirectionalLight('#fff3df', 1.75);
    key.position.set(-1.6, 4.2, 3);
    to.add(key);
    return key;
  };
  const key = lights(scene);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -2.2, right: 2.2, top: 2.2, bottom: -2.2, near: 0.5, far: 9 });
  key.shadow.normalBias = 0.02;
  key.target.position.set(0, 1, -0.6);
  scene.add(key.target);
  makeRoom(scene);

  // ---- portraits of squishies for buttons and orders ----
  const studio = new THREE.Scene();
  studio.environment = env;
  studio.environmentIntensity = 0.42;
  lights(studio);
  const lens = new THREE.PerspectiveCamera(28, 1, 0.1, 20);
  lens.position.set(0.9, 0.9, 5);
  lens.lookAt(0, 0, 0);
  const album = new Map();
  function portrait(spec, S = 224) {
    const id = [spec.shape, spec.color, spec.filling, S].join();
    if (album.has(id)) return album.get(id);

    const m = new SquishyMesh(spec);
    studio.add(m);
    renderer.setPixelRatio(1);
    renderer.setSize(S, S, false);
    renderer.setClearColor(0, 0);
    renderer.render(studio, lens);
    const c = document.createElement('canvas');
    c.width = c.height = S;
    c.getContext('2d').drawImage(canvas, 0, 0);
    m.dispose();
    const url = c.toDataURL();
    album.set(id, url);
    resize();
    return url;
  }

  // ---- shelves show what the shop can make ----
  const stock = new THREE.Group();
  scene.add(stock);
  function restock(owned) {
    for (const m of [...stock.children]) m.dispose();
    let i = 0;
    for (const y of [1.375, 1.875, 2.375]) for (let c = 0; c < 7; c++, i++) {
      const m = new SquishyMesh({
        shape: owned.shape[(i * 5 + (i / 7 | 0)) % owned.shape.length],
        color: owned.color[(i * 3 + (i / 7 | 0)) % owned.color.length],
        filling: 'plain',
        low: true,
      });
      m.scale.setScalar(0.155);
      m.position.set((c - 3) * 0.5, y + 0.145, -2.33);
      m.rotation.y = 0.25 * Math.sin(i * 2.1);
      m.body.castShadow = false;
      stock.add(m);
    }
  }

  // ---- the squishy on the counter ----
  let toy = null, toyKey = '', gift = null;
  const grow = { now: 0.6, goal: 0.6 };
  const seat = new THREE.Vector3(0, 0, 0.38);
  function setToy(spec, fill) {
    const id = spec ? [spec.shape, spec.color, spec.filling].join() : '';
    if (id !== toyKey) {
      toy?.dispose();
      toy = null;
      toyKey = id;
      if (spec) {
        toy = new SquishyMesh({ ...spec, filling: spec.filling ?? 'plain' });
        scene.add(toy);
        toy.jolt(1);
      }
    }
    grow.goal = 0.6 + fill * 0.5;
  }

  let customer = null, leaving = [];
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 30);
  const look = new THREE.Vector3();
  let covered = 0, panel = 0, wide = 1, side = 0;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  const ray = new THREE.Raycaster();
  const ndc = (x, y) => new THREE.Vector2(x / canvas.clientWidth * 2 - 1, 1 - y / canvas.clientHeight * 2);
  const fingers = new Map();

  return {
    portrait,
    restock,
    setToy,
    camera,
    get toy() { return toy; },
    jolt(f) { toy?.jolt(f); },
    /** Finger down on the squishy. Returns true if it touched. */
    grab(id, x, y) {
      if (!toy) return false;
      ray.setFromCamera(ndc(x, y), camera);
      const at = toy.touch(ray);
      if (!at) return false;
      fingers.set(id, { x, y });
      toy.press(id, at);
      return true;
    },
    drag(id, x, y) {
      const f = fingers.get(id);
      if (!f || !toy) return;
      const perPixel = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.distanceTo(toy.position) / canvas.clientHeight / toy.scale.x;
      toy.press(id, null, new THREE.Vector3((x - f.x) * perPixel, (f.y - y) * perPixel, 0));
    },
    drop(id) {
      const had = fingers.delete(id);
      if (had) toy?.release(id);
      return had;
    },
    dropAll() { for (const id of [...fingers.keys()]) this.drop(id); },
    burst() {
      const m = toy;
      if (!m) return;
      const bits = new THREE.InstancedMesh(new THREE.SphereGeometry(0.035, 10, 8), m.body.material.clone(), 28);
      bits.frustumCulled = false;
      bits.userData = { age: 0, dirs: Array.from({ length: 28 }, () => new THREE.Vector3(Math.random() * 2 - 1, Math.random() * 1.6, Math.random() * 1.4 - 0.4).multiplyScalar(1.6)), from: m.position.clone() };
      scene.add(bits);
      leaving.push(bits);
    },
    arrive(n) {
      customer = new Customer(LOOKS[n % LOOKS.length]);
      customer.position.set(-2.1, 0, -0.62);
      customer.userData = { goal: -0.36, t: n };
      scene.add(customer);
    },
    mood(m) { customer?.setMood(m); },
    /** The customer goes; with `take`, the squishy on the counter goes with them. */
    leave(mood, take) {
      if (!customer) return;
      customer.setMood(mood);
      const c = customer;
      customer = null;
      c.userData.goal = -2.4;
      c.userData.pause = take ? 0.95 : 0.55;
      if (take && toy) {
        this.dropAll();
        c.userData.gift = toy;
        c.userData.from = toy.position.clone();
        c.userData.age = 0;
        toy = null;
        toyKey = '';
      }
      leaving.push(c);
    },
    clear() {
      customer?.removeFromParent();
      customer = null;
      for (const l of leaving) { l.userData.gift?.dispose(); l.removeFromParent(); }
      leaving = [];
      this.dropAll();
      setToy(null, 0);
    },
    /** cover: how many pixels the bottom panel hides; close: camera moves in for free play. */
    draw(dt, time, { cover, closeUp, sideways }) {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      const ease = 1 - Math.exp(-6 * dt);
      covered += (cover - covered) * (dt ? ease : 1);
      side += ((sideways ? 1 : 0) - side) * (dt ? ease : 1);
      panel += ((closeUp ? 1 : 0) - panel) * (dt ? ease : 1);

      const walk = (c) => {
        const u = c.userData;
        u.t += dt;
        const d = u.goal - c.position.x;
        const v = Math.sign(d) * Math.min(Math.abs(d) * 3.2, 1.9);
        c.position.x += v * dt;
        const pace = Math.min(1, Math.abs(v));
        c.position.y = Math.abs(Math.sin(u.t * 8)) * 0.055 * pace + Math.sin(u.t * 2) * 0.006;
        c.rotation.y = lerp(c.rotation.y, v * 0.5 + (pace < 0.2 ? 0.16 : 0), ease);
        c.head.rotation.z = Math.sin(u.t * 1.3) * 0.05;
        const holding = u.gift ? Math.min(1, u.age * 2.4) : 0;
        c.arms.forEach((a, i) => {
          a.rotation.x = lerp(Math.sin(u.t * 8 + i * Math.PI) * 0.5 * pace, -1.35, holding);
          a.rotation.y = holding * (i ? -0.55 : 0.55);
        });
      };
      if (customer) walk(customer);
      leaving = leaving.filter((l) => {
        const u = l.userData;
        if (u.dirs) { // burst pieces
          u.age += dt;
          const m = new THREE.Matrix4();
          u.dirs.forEach((v, i) => {
            const s = Math.max(0.001, 1 - u.age / 0.8);
            m.makeScale(s, s, s).setPosition(u.from.x + v.x * u.age, u.from.y + v.y * u.age - 3 * u.age * u.age, u.from.z + v.z * u.age);
            l.setMatrixAt(i, m);
          });
          l.instanceMatrix.needsUpdate = true;
          if (u.age < 0.8) return true;
          l.geometry.dispose(); l.material.dispose(); l.removeFromParent();
          return false;
        }
        if (u.pause > 0) {
          u.pause -= dt;
          const g = u.goal;
          u.goal = l.position.x;
          walk(l);
          u.goal = g;
          if (l.mood === 'happy') l.position.y = Math.abs(Math.sin(u.t * 9)) * 0.09;
        } else walk(l);
        if (u.gift) {
          u.age += dt;
          const k = THREE.MathUtils.smoothstep(u.age, 0, 0.45);
          const to = new THREE.Vector3(l.position.x, l.position.y + 1.14 * l.scale.y, l.position.z + 0.46);
          u.gift.position.lerpVectors(u.from, to, k);
          u.gift.position.y += Math.sin(k * Math.PI) * 0.22;
          u.gift.scale.setScalar(lerp(SIZE * grow.now, 0.16, k));
          u.gift.update(dt);
        }
        if (l.position.x > -2.2) return true;
        u.gift?.dispose();
        l.removeFromParent();
        return false;
      });

      grow.now += (grow.goal - grow.now) * (1 - Math.exp(-12 * dt));
      if (toy) {
        const s = SIZE * grow.now;
        toy.scale.setScalar(s);
        toy.position.set(seat.x, COUNTER + 0.035 + s * 0.88, seat.z);
        toy.rotation.y = calm || fingers.size ? toy.rotation.y : Math.sin(time * 0.8) * 0.16;
        toy.update(dt);
      }

      // frame the counter inside the part of the screen the panel leaves free
      const freeH = Math.max(120, h - covered), freeW = sideways ? w * 0.54 : w;
      const aspect = freeW / freeH;
      wide = Math.max(1.42 / aspect, 1.75) * lerp(1, 0.62, panel);
      const dist = 3;
      const half = wide / 2 / dist;
      camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(half * h / freeH));
      camera.position.set(0, lerp(1.95, 1.75, panel), 0.38 + dist);
      look.set(0, lerp(1.56, 1.36, panel), 0);
      camera.lookAt(look);
      camera.setViewOffset(w, h, side * -w * 0.23, covered / 2, w, h);
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
    },
  };
}
