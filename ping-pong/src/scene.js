import * as THREE from 'three';
import { TABLE, BALL_R, PLANE } from './sim.js';

const C = { floor: '#d9553b', wall: '#f3c9a5', table: '#1257a6', ink: '#10243b', paper: '#fff8ec', ball: '#ffffff' };
const BALL_SCALE = 1.35; // drawn a little larger than life so it reads on a phone

const mat = (color, roughness = 0.8, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });

function box(parent, w, h, d, material, x, y, z, cast = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function makeTable() {
  const g = new THREE.Group();
  const { w, l, h, net, netOver } = TABLE;
  const top = canvasTexture(768, 1380, (c, W, H) => {
    c.fillStyle = C.table;
    c.fillRect(0, 0, W, H);
    c.fillStyle = '#fff';
    const e = W * 0.02 / w;
    c.fillRect(0, 0, W, e); c.fillRect(0, H - e, W, e);
    c.fillRect(0, 0, e, H); c.fillRect(W - e, 0, e, H);
    c.fillRect(W / 2 - 2, 0, 4, H);
  });
  const edge = mat('#e9eef5', 0.6);
  const face = mat('#fff', 0.5, { map: top });
  const slab = box(g, w, 0.03, l, [edge, edge, face, edge, edge, edge], 0, h - 0.015, 0);
  slab.receiveShadow = true;
  const dark = mat(C.ink, 0.6);
  box(g, w * 0.86, 0.06, l * 0.9, dark, 0, h - 0.06, 0);
  for (const x of [-1, 1]) for (const z of [-1.05, -0.3, 0.3, 1.05]) box(g, 0.05, h - 0.08, 0.05, dark, x * w * 0.38, (h - 0.08) / 2, z);

  const mesh = canvasTexture(1024, 96, (c, W, H) => {
    c.strokeStyle = 'rgba(16,36,59,.85)';
    c.lineWidth = 2;
    for (let x = 0; x <= W; x += 12) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
    for (let y = 0; y <= H; y += 12) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
    c.fillStyle = '#fff';
    c.fillRect(0, 0, W, 13);
  });
  const nw = w + netOver * 2;
  const n = new THREE.Mesh(new THREE.PlaneGeometry(nw, net), new THREE.MeshStandardMaterial({ map: mesh, transparent: true, side: THREE.DoubleSide, roughness: 1 }));
  n.position.set(0, h + net / 2, 0);
  g.add(n);
  for (const x of [-1, 1]) box(g, 0.025, net + 0.05, 0.03, dark, x * nw / 2, h + net / 2 - 0.02, 0);
  return g;
}

function makePaddle(color, opacity = 1) {
  const g = new THREE.Group();
  const R = 0.125;
  const disc = (r, d, material, z) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d, 40), material);
    m.rotation.x = Math.PI / 2;
    m.scale.z = 1.06;
    m.position.z = z;
    m.castShadow = true;
    g.add(m);
  };
  disc(R, 0.012, mat('#d8a566', 0.7, { transparent: opacity < 1, opacity }), 0);
  disc(R * 0.97, 0.008, mat(color, 0.55, { transparent: opacity < 1, opacity }), 0.009);
  disc(R * 0.97, 0.008, mat(color, 0.55, { transparent: opacity < 1, opacity }), -0.009);
  box(g, 0.05, 0.05, 0.02, mat('#d8a566', 0.7), 0, -R, 0);
  const handle = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.1, 4, 12), mat('#8a5528', 0.7));
  handle.position.y = -R - 0.07;
  handle.scale.x = 1.25;
  handle.castShadow = true;
  g.add(handle);
  return g;
}

function makeHall(scene) {
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), mat(C.floor, 0.95));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const white = new THREE.MeshBasicMaterial({ color: '#ffe9dd' });
  const line = (w, d, x, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), white);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.003, z);
    scene.add(m);
  };
  for (const x of [-2.6, 2.6]) line(0.05, 9, x, 0);
  line(5.2, 0.05, 0, -3.6);

  // painted wall: broad colour fields and tall windows
  const wall = canvasTexture(2048, 1024, (c, W, H) => {
    c.fillStyle = C.wall;
    c.fillRect(0, 0, W, H);
    c.fillStyle = '#ee9d72';
    c.beginPath(); c.arc(W / 2, H * 0.94, H * 0.62, 0, 7); c.fill();
    c.fillStyle = '#f7b84b';
    c.beginPath(); c.arc(W / 2, H * 0.94, H * 0.42, 0, 7); c.fill();
    c.fillStyle = '#fff4df';
    for (const x of [0.06, 0.16, 0.26, 0.68, 0.78, 0.88]) c.fillRect(W * x, H * 0.08, W * 0.07, H * 0.4);
    c.fillStyle = C.wall;
    for (const x of [0.06, 0.16, 0.26, 0.68, 0.78, 0.88]) c.fillRect(W * x, H * 0.27, W * 0.07, 10);
    c.fillStyle = '#b8432c';
    c.fillRect(0, H * 0.94, W, H * 0.06);
  });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(18, 9), new THREE.MeshBasicMaterial({ map: wall }));
  back.position.set(0, 4.5, -7);
  scene.add(back);
  const side = new THREE.MeshBasicMaterial({ color: '#e9b48b' });
  for (const s of [-1, 1]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(20, 9), side);
    m.position.set(s * 8, 4.5, 0);
    m.rotation.y = -s * Math.PI / 2;
    scene.add(m);
  }

  // court barriers
  const text = canvasTexture(1024, 256, (c, W, H) => {
    c.fillStyle = C.ink;
    c.fillRect(0, 0, W, H);
    c.fillStyle = C.paper;
    c.font = '190px Lalezar, Impact, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.direction = 'rtl';
    c.fillText('بينج بونج', W / 2, H / 2 + 8);
  });
  const ink = mat(C.ink, 0.9);
  const labelled = mat('#fff', 0.9, { map: text });
  for (const x of [-2.9, 0, 2.9]) box(scene, 2.8, 0.7, 0.06, [ink, ink, ink, ink, x ? mat(C.table, 0.9) : labelled, ink], x, 0.36, -4.4);
  for (const s of [-1, 1]) for (const z of [-3, -0.4]) box(scene, 0.06, 0.7, 2.4, mat(z < -1 ? C.ink : C.table, 0.9), s * 4.1, 0.36, z);
}

export function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(C.wall);
  scene.add(new THREE.HemisphereLight('#fff6e8', '#e08a6a', 1.9));
  const sun = new THREE.DirectionalLight('#fff1da', 2.6);
  sun.position.set(-1.8, 5, 1.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -2.4, right: 2.4, top: 2.8, bottom: -2.8, near: 1, far: 9 });
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.01;
  scene.add(sun);

  makeHall(scene);
  scene.add(makeTable());
  const player = makePaddle('#cf2436', 0.82);
  const ai = makePaddle('#0fa89a');
  const ball = new THREE.Mesh(new THREE.SphereGeometry(BALL_R * BALL_SCALE, 24, 16), mat(C.ball, 0.45, { emissive: C.ball, emissiveIntensity: 0.35 }));
  ball.castShadow = true;
  scene.add(player, ai, ball);

  const trail = Array.from({ length: 9 }, (_, i) => {
    const m = new THREE.Mesh(ball.geometry, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.4 * (1 - i / 9), depthWrite: false }));
    m.scale.setScalar(0.92 - i * 0.075);
    scene.add(m);
    return m;
  });
  const path = [];

  const rings = Array.from({ length: 4 }, () => {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.75, 1, 36), new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.y = TABLE.h + 0.003;
    m.userData.age = 9;
    scene.add(m);
    return m;
  });
  let ring = 0;

  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 40);
  const look = new THREE.Vector3();
  let camX = 0, home = 1, kick = 0, spin = 0;
  const swings = { player: 0, ai: 0 };
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // keep the near edge of the table, with room for the paddle, inside a narrow phone
    const half = Math.max(1.0 / camera.aspect, 1.2);
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(half / 3.5));
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  function pose(mesh, p, side, swing) {
    mesh.position.set(p.x, p.y, side * (PLANE + 0.03) - side * Math.sin(swing * Math.PI) * 0.16);
    mesh.rotation.set(-side * (0.12 + Math.sin(swing * Math.PI) * 0.5), 0, -p.x * 0.45 * side * (side === 1 ? 1 : -1), 'YXZ');
  }

  return {
    camera,
    landed(x, z) {
      const m = rings[ring++ % rings.length];
      m.position.x = x;
      m.position.z = z;
      m.userData.age = 0;
    },
    swing(side, strength) {
      swings[side === 1 ? 'player' : 'ai'] = 1;
      if (side === 1 && !calm) kick = strength;
    },
    clearTrail() { path.length = 0; },
    /** `game` is the simulation; `menu` pulls the camera back to a slow beauty shot. */
    draw(game, dt, menu, time) {
      for (const k of ['player', 'ai']) swings[k] = Math.max(0, swings[k] - dt * 4.5);
      pose(player, game.player, 1, swings.player);
      pose(ai, game.ai, -1, swings.ai);
      const b = game.ball;
      ball.position.set(b.x, b.y, b.z);

      const moving = game.state === 'play';
      if (dt > 0) path.unshift([b.x, b.y, b.z]);
      path.length = Math.min(path.length, trail.length + 1);
      trail.forEach((m, i) => {
        const q = path[i + 1];
        m.visible = moving && !!q;
        if (q) m.position.set(...q);
      });
      for (const m of rings) {
        m.userData.age += dt;
        const k = m.userData.age / 0.4;
        m.visible = k < 1;
        m.scale.setScalar(0.03 + k * 0.09);
        m.material.opacity = 0.7 * (1 - k);
      }

      home += ((menu ? 1 : 0) - home) * (1 - Math.exp(-3.5 * dt));
      camX += (game.player.x * 0.32 - camX) * (1 - Math.exp(-5 * dt));
      kick *= Math.exp(-9 * dt);
      spin = calm ? 0.35 : Math.sin(time * 0.25) * 0.4;
      const x = THREE.MathUtils.lerp(camX, Math.sin(spin) * 4.4, home);
      camera.position.set(x, THREE.MathUtils.lerp(2.95, 2.15, home), THREE.MathUtils.lerp(4.3 - kick * 0.05, 4.5, home));
      look.set(camX * 0.5 * (1 - home), THREE.MathUtils.lerp(0.62, 0.6, home), THREE.MathUtils.lerp(-0.1, 0, home));
      camera.lookAt(look);
      renderer.render(scene, camera);
    },
  };
}
