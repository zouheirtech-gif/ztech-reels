import * as THREE from 'three';
import { RADIUS } from './sim.js';

const EYE = 1.55;
const mat = (color, roughness = 0.9, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });

function mesh(parent, geometry, material, x = 0, y = 0, z = 0, cast = true) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
const box = (p, w, h, d, m, x, y, z, cast) => mesh(p, new THREE.BoxGeometry(w, h, d), m, x, y, z, cast);

function seeded(n) {
  return () => {
    n = (n * 16807) % 2147483647;
    return n / 2147483647;
  };
}

function targetTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const g = c.getContext('2d');
  const R = 512;
  const disc = (r, fill) => { g.fillStyle = fill; g.beginPath(); g.arc(R, R, r * R, 0, 7); g.fill(); };
  disc(1, '#fdf6e3');
  disc(0.6, '#20241d');
  disc(0.2, '#d3281f');
  g.lineWidth = 4;
  for (let i = 1; i < 10; i++) {
    g.strokeStyle = i > 6 ? '#20241d' : '#fdf6e3';
    g.beginPath(); g.arc(R, R, (i / 10) * R, 0, 7); g.stroke();
  }
  disc(0.07, '#fdf6e3');
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function hills(scene) {
  // three painted ridges, paler with distance
  for (const [z, base, amp, color, seed] of [[-95, 17, 7, '#a9cdbd', 5], [-70, 9, 5, '#7fb08f', 11], [-48, 4.2, 2.6, '#568a5f', 23]]) {
    const r = seeded(seed);
    const a = r() * 6, b = r() * 6;
    const s = new THREE.Shape();
    s.moveTo(-90, -4);
    for (let x = -90; x <= 90; x += 3) s.lineTo(x, base + amp * (Math.sin(x * 0.055 + a) * 0.65 + Math.sin(x * 0.13 + b) * 0.35));
    s.lineTo(90, -4);
    const m = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshBasicMaterial({ color }));
    m.position.z = z;
    scene.add(m);
  }
}

function pines(scene) {
  const r = seeded(77);
  const spots = [];
  for (let i = 0; i < 90; i++) {
    const side = i % 2 ? 1 : -1;
    const z = -4 - r() * 36;
    spots.push([side * (4.6 + r() * 12 + Math.max(0, -z - 24) * -0.05), z, 0.75 + r() * 0.7, r()]);
  }
  for (let i = 0; i < 26; i++) spots.push([(r() * 2 - 1) * 15, -27 - r() * 12, 0.9 + r() * 0.6, r()]);
  // umbrella pines: a bare trunk under two flattened crowns
  const parts = [
    [new THREE.CylinderGeometry(0.09, 0.16, 2.6, 7), mat('#7a4b2b'), 1.3, null],
    [new THREE.SphereGeometry(1.15, 9, 6).scale(1, 0.42, 1), mat('#fff', 1, { flatShading: true }), 2.75, ['#2f6b3c', '#3f7d42']],
    [new THREE.SphereGeometry(0.75, 9, 6).scale(1, 0.5, 1), mat('#fff', 1, { flatShading: true }), 3.2, ['#4a8c4a', '#5b9c50']],
  ];
  const o = new THREE.Object3D(), c = new THREE.Color();
  for (const [geo, material, y, tints] of parts) {
    const im = new THREE.InstancedMesh(geo, material, spots.length);
    spots.forEach(([x, z, s, k], i) => {
      o.position.set(x, y * s, z);
      o.scale.setScalar(s);
      o.rotation.y = k * 6;
      o.updateMatrix();
      im.setMatrixAt(i, o.matrix);
      if (tints) im.setColorAt(i, c.set(tints[0]).lerp(new THREE.Color(tints[1]), k));
    });
    scene.add(im);
  }
}

function rangeGround(scene) {
  const grass = mesh(scene, new THREE.PlaneGeometry(200, 160), mat('#8fae4f', 1), 0, -0.01, -60, false);
  grass.rotation.x = -Math.PI / 2;
  const lane = mesh(scene, new THREE.PlaneGeometry(5.4, 30), mat('#e3c48a', 1), 0, 0, -10, false);
  lane.rotation.x = -Math.PI / 2;
  const rail = mat('#f4ead0');
  const post = new THREE.BoxGeometry(0.1, 0.75, 0.1);
  for (const x of [-2.75, 2.75]) {
    for (let z = -2; z > -21; z -= 2.3) mesh(scene, post, rail, x, 0.37, z);
    box(scene, 0.06, 0.09, 19, rail, x, 0.62, -11.5);
  }
  // straw backstop
  const straw = [mat('#d9a441', 1), mat('#c98f33', 1), mat('#e4b456', 1)];
  for (let row = 0; row < 4; row++) for (let i = -3; i <= 3; i++) {
    box(scene, 1.02, 0.56, 0.7, straw[(row * 2 + i + 9) % 3], i * 1.05 + (row % 2 ? 0.5 : 0), 0.29 + row * 0.57, -18.6 + (i % 2) * 0.05);
  }
}

function makeRifle() {
  const g = new THREE.Group();
  const steel = mat('#2b302c', 0.45, { metalness: 0.4 });
  const wood = mat('#8a4b25', 0.6);
  const along = (r1, r2, l, m, y, z) => {
    const c = mesh(g, new THREE.CylinderGeometry(r1, r2, l, 28), m, 0, y, z, false);
    c.rotation.x = -Math.PI / 2;
    return c;
  };
  along(0.011, 0.013, 0.62, steel, 0.012, -0.6);
  box(g, 0.05, 0.055, 0.34, steel, 0, 0, -0.2, false);
  box(g, 0.056, 0.05, 0.46, wood, 0, -0.036, -0.42, false);
  box(g, 0.054, 0.09, 0.3, wood, 0, -0.05, 0.02, false);
  along(0.024, 0.024, 0.26, steel, 0.066, -0.2);
  along(0.032, 0.024, 0.06, steel, 0.066, -0.35);
  along(0.03, 0.024, 0.05, steel, 0.066, -0.05);
  for (const z of [-0.27, -0.12]) box(g, 0.02, 0.04, 0.025, steel, 0, 0.037, z, false);
  g.position.set(0.13, -0.19, -0.28);
  g.rotation.set(0.03, 0.1, 0);
  return g;
}

export function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#8fd0dc');
  scene.add(new THREE.HemisphereLight('#f3fbff', '#b99c5c', 2));
  const sun = new THREE.DirectionalLight('#fff0cf', 2.7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 16 });
  sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);

  const disc = new THREE.Mesh(new THREE.CircleGeometry(6, 40), new THREE.MeshBasicMaterial({ color: '#fff3c4' }));
  disc.position.set(-13, 38, -110);
  scene.add(disc);
  hills(scene);
  pines(scene);
  rangeGround(scene);

  // target, its stand and its bullet holes
  const stand = new THREE.Group();
  const board = new THREE.Group();
  const wood = mat('#9a6233');
  const legs = [-1, 1].map((s) => box(stand, 0.05, EYE + 0.35, 0.05, wood, s * 0.24, -EYE + (EYE + 0.35) / 2, -0.07));
  box(stand, 0.6, 0.05, 0.05, wood, 0, -0.42, -0.06);
  const rim = mesh(board, new THREE.CylinderGeometry(RADIUS + 0.025, RADIUS + 0.025, 0.03, 48), wood);
  rim.rotation.x = Math.PI / 2;
  const face = mesh(board, new THREE.CircleGeometry(RADIUS, 64), mat('#fff', 0.95, { map: targetTexture() }), 0, 0, 0.017);
  face.castShadow = false;
  const rail = box(scene, 2.6, 0.05, 0.05, wood, 0, 0, 0);
  const railLegs = [-1.25, 1.25].map((x) => box(scene, 0.06, 1, 0.06, wood, x, 0.5, 0));
  stand.add(board);
  scene.add(stand);
  const holes = [];
  const dark = new THREE.MeshBasicMaterial({ color: '#0c0e0b' });
  const torn = new THREE.MeshBasicMaterial({ color: '#d8ccb0' });

  // wind flag
  const flag = new THREE.Group();
  const cloth = new THREE.PlaneGeometry(0.9, 0.42, 14, 1);
  const clothMesh = mesh(flag, cloth, mat('#d3281f', 0.9, { side: THREE.DoubleSide }), 0, 0, 0);
  const rest = cloth.attributes.position.array.slice();
  mesh(flag, new THREE.CylinderGeometry(0.02, 0.025, 2.6, 8), mat('#f4ead0'), 0, -1.05, 0);
  flag.position.set(-0.95, 2.45, -9);
  scene.add(flag);

  const camera = new THREE.PerspectiveCamera(46, 1, 0.05, 220);
  camera.rotation.order = 'YXZ';
  scene.add(camera);
  const rifle = makeRifle();
  camera.add(rifle);

  let zoom = 0, kick = 0, flat = 0;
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

  const wideFov = () => (camera.aspect < 1 ? 46 : 34);
  /** Vertical field of view that fits the target in the round scope. */
  const scopeFov = (stage) => {
    const across = (stage.move || stage.popup ? 2.5 : 1.75) * RADIUS;
    const scale = 1 / (0.92 * Math.min(camera.aspect, 1));
    return THREE.MathUtils.radToDeg(2 * Math.atan((across / stage.dist) * scale));
  };

  return {
    /** Radians of view per screen pixel, for finger movement. */
    get perPixel() { return THREE.MathUtils.degToRad(camera.fov) / canvas.clientHeight; },
    setup(game) {
      for (const h of holes) board.remove(h);
      holes.length = 0;
      const { dist, move, wind, popup } = game.stage;
      const rails = !!(move || popup);
      rail.visible = rails;
      railLegs.forEach((l) => { l.visible = rails; l.position.z = -dist - 0.12; });
      rail.position.set(0, 0.98, -dist - 0.12);
      legs.forEach((l) => { l.visible = true; });
      flag.visible = !!wind;
      sun.position.set(-3, 7, -dist + 5);
      sun.target.position.set(0, 0.8, -dist);
      flat = 0;
    },
    shot() { kick = calm ? 0.3 : 1; },
    hole(s) {
      if (Math.hypot(s.x, s.y) > RADIUS) return;
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.CircleGeometry(0.0125, 14), torn));
      const d = new THREE.Mesh(new THREE.CircleGeometry(0.0085, 14), dark);
      d.position.z = 0.001;
      g.add(d);
      g.position.set(s.x, s.y, 0.019 + holes.length * 0.0004);
      board.add(g);
      holes.push(g);
    },
    draw(game, dt, { scoped, menu, time }) {
      const d = game.stage.dist;
      stand.position.set(game.target.x, EYE + game.target.y, -d);
      flat += (1 - game.target.facing - flat) * (1 - Math.exp(-18 * dt));
      board.rotation.y = flat * Math.PI * 0.49;

      if (flag.visible) {
        const w = game.wind, dir = Math.sign(w) || 1, s = Math.min(1, Math.abs(w) / 6);
        const p = cloth.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const k = (rest[i * 3] + 0.45) / 0.9;
          const sag = (1 - s) * 0.75;
          p.setXYZ(i, dir * k * 0.9 * (1 - sag * 0.5), rest[i * 3 + 1] - k * k * sag * 0.55 + Math.sin(time * 7 - k * 5) * 0.05 * k * s, Math.sin(time * 6 - k * 6) * 0.1 * k);
        }
        p.needsUpdate = true;
        cloth.computeVertexNormals();
      }

      zoom += ((scoped ? 1 : 0) - zoom) * (1 - Math.exp(-14 * dt));
      kick *= Math.exp(-7 * dt);
      const fov = THREE.MathUtils.lerp(wideFov(), scopeFov(game.stage), zoom);
      if (Math.abs(camera.fov - fov) > 1e-4 || dt === 0) camera.fov = fov;
      camera.updateProjectionMatrix();

      if (menu) {
        const a = calm ? 0 : Math.sin(time * 0.3);
        camera.position.set(0.5 + a * 0.35, 1.7, -4.6);
        camera.rotation.set(-0.17, 0.14 + a * 0.08, 0);
        rifle.visible = false;
      } else {
        const s = game.sight;
        camera.position.set(0, EYE, 0);
        camera.rotation.set(s.pitch + kick * THREE.MathUtils.degToRad(fov) * 0.07, -s.yaw, 0);
        rifle.visible = zoom < 0.55;
        rifle.position.set(0.13 - zoom * 0.13, -0.19 + zoom * 0.1, -0.28 + kick * 0.05);
      }
      renderer.render(scene, camera);
    },
  };
}
