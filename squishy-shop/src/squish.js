// Squishy bodies: shape generation and a springy surface you can press, drag and jiggle.
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CATALOG } from './shop.js';

const { sin, cos, abs, sqrt, atan2, hypot, max, sign, PI, exp } = Math;

/** Outline radius at an angle, for shapes that are a puffed-up flat outline. */
const OUTLINE = {
  heart: (() => {
    const inside = (x, y) => (x * x + y * y - 1) ** 3 - x * x * y ** 3 < 0;
    return (a) => {
      const cy = 0.18;
      let lo = 0, hi = 2;
      for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (inside(cos(a) * m, cy + sin(a) * m)) lo = m; else hi = m; }
      return lo * 0.98;
    };
  })(),
  star: (a) => 0.86 + 0.24 * (1 - 2 * Math.acos(0.94 * cos(5 * (a - PI / 2))) / PI),
  cat: (a) => {
    const ear = (at) => 0.4 * max(0, 1 - abs(Math.atan2(sin(a - at), cos(a - at))) / 0.36) ** 0.85;
    return 0.92 + ear(PI / 2 - 0.68) + ear(PI / 2 + 0.68) + 0.05 * abs(cos(a));
  },
};

function place(shape, d) {
  if (shape === 'cube') {
    const p = 5, k = (abs(d.x) ** p + abs(d.y) ** p + abs(d.z) ** p) ** (-1 / p);
    return d.multiplyScalar(k * 0.84);
  }
  const outline = OUTLINE[shape];
  if (!outline) return d;
  const flat = hypot(d.x, d.y);
  const a = atan2(d.y, d.x);
  const r = outline(a) * sin(Math.min(1, flat) ** 1.05 * PI / 2) ** 0.95;
  const depth = shape === 'cat' ? 0.78 : 0.56;
  return d.set(cos(a) * r, sin(a) * r, sign(d.z) * depth * sqrt(max(0, 1 - flat * flat)) ** 0.85);
}

const cache = {};
function geometryFor(shape, low) {
  const id = shape + (low ? '-low' : '');
  if (cache[id]) return cache[id];
  let g;
  if (shape === 'donut') g = new THREE.TorusGeometry(0.68, 0.38, low ? 14 : 30, low ? 32 : 76);
  else g = new THREE.IcosahedronGeometry(1, low ? 9 : 19);
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  g = mergeVertices(g, 1e-4);
  if (shape !== 'donut') {
    const p = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { place(shape, v.fromBufferAttribute(p, i).normalize()); p.setXYZ(i, v.x, v.y, v.z); }
  }
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return (cache[id] = g);
}

const FACE = {
  cat: { eyes: [[-0.34, 0.08], [0.34, 0.08]], nose: [0, -0.1] },
};

function dough(color) {
  const m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.45, envMapIntensity: 0.55 });
  // light soaking through thin edges, so it reads as dough and not plastic
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float rim = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 2.2);
      totalEmissiveRadiance += diffuseColor.rgb * (0.05 + rim * 0.38);`);
  };
  return m;
}

export class SquishyMesh extends THREE.Group {
  constructor({ shape, color, filling = 'plain', low = false }) {
    super();
    const rest = geometryFor(shape, low);
    this.rest = rest.attributes.position.array;
    this.normals = rest.attributes.normal.array;
    this.n = this.rest.length / 3;
    this.off = new Float32Array(this.rest.length);
    this.vel = new Float32Array(this.rest.length);
    this.goal = new Float32Array(this.rest.length);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.rest.slice(), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(this.normals.slice(), 3));
    geo.setIndex(rest.index);
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2.4); // stays valid while it stretches
    this.body = new THREE.Mesh(geo, dough(color ? CATALOG.color[color].hex : '#e9dfe6'));
    this.body.castShadow = true;
    this.body.receiveShadow = true;
    this.add(this.body);
    this.still = new THREE.Mesh(rest); // undeformed copy for picking
    this.riders = [];
    this.addFilling(filling, color);
    this.addFace(FACE[shape]);
    this.presses = new Map();
    this.awake = 1;
    this.follow();
  }

  addFilling(kind, color) {
    if (kind === 'plain') return;
    const beads = kind === 'beads';
    const count = beads ? 150 : 260;
    const geo = beads ? new THREE.SphereGeometry(0.085, 10, 8) : new THREE.OctahedronGeometry(0.034);
    const mat = beads
      ? new THREE.MeshStandardMaterial({ roughness: 0.35, envMapIntensity: 0.5 })
      : new THREE.MeshStandardMaterial({ roughness: 0.15, metalness: 0.5, emissive: '#fff', emissiveIntensity: 0.25 });
    const im = new THREE.InstancedMesh(geo, mat, count);
    im.frustumCulled = false;
    const base = new THREE.Color(CATALOG.color[color]?.hex ?? '#fff');
    const c = new THREE.Color();
    const picks = [];
    for (let i = 0; i < count; i++) {
      picks.push(Math.floor(((i * 0.61803399) % 1) * this.n));
      if (beads) c.copy(base).lerp(new THREE.Color(i % 3 ? '#ffffff' : '#ffe27a'), 0.35 + (i % 4) * 0.14);
      else c.set(['#ffffff', '#fff0a8', '#ffd1ea', '#c9f1ff'][i % 4]);
      im.setColorAt(i, c);
    }
    this.add(im);
    this.riders.push({ mesh: im, picks, lift: beads ? -0.035 : 0.004, spin: true });
  }

  addFace(face) {
    if (!face) return;
    const nearest = (x, y) => {
      let best = 0, bd = 9;
      for (let i = 0; i < this.n; i++) {
        const d = hypot(this.rest[i * 3] - x, this.rest[i * 3 + 1] - y);
        if (this.rest[i * 3 + 2] > 0 && d < bd) { bd = d; best = i; }
      }
      return best;
    };
    const eyes = new THREE.InstancedMesh(new THREE.SphereGeometry(0.095, 14, 10), new THREE.MeshStandardMaterial({ color: '#23235b', roughness: 0.25 }), 2);
    const nose = new THREE.InstancedMesh(new THREE.SphereGeometry(0.06, 12, 8).scale(1.3, 0.8, 1), new THREE.MeshStandardMaterial({ color: '#fffaf3', roughness: 0.5 }), 1);
    for (const m of [eyes, nose]) { m.frustumCulled = false; this.add(m); }
    this.riders.push({ mesh: eyes, picks: face.eyes.map((e) => nearest(...e)), lift: -0.01 }, { mesh: nose, picks: [nearest(...face.nose)], lift: 0 });
  }

  /** Find where a ray touches, in the squishy's own space. */
  touch(raycaster) {
    this.still.matrixWorld.copy(this.matrixWorld);
    const hit = raycaster.intersectObject(this.still, false)[0];
    return hit ? this.worldToLocal(hit.point.clone()) : null;
  }

  /** Start or move a finger. `drag` is how far it has pulled, in local units. */
  press(id, point, drag) {
    const p = this.presses.get(id);
    if (!p) this.presses.set(id, { at: point.clone(), drag: new THREE.Vector3(), depth: 0.18 });
    else {
      if (point) p.at.lerp(point, 0.35);
      if (drag) p.drag.copy(drag).clampLength(0, 1.1);
    }
    this.awake = 1;
  }

  release(id) { this.presses.delete(id); this.awake = 1; }

  /** A soft knock over the whole body. */
  jolt(force = 1) {
    for (let i = 0; i < this.n; i++) {
      const y = this.rest[i * 3 + 1];
      this.vel[i * 3] += this.rest[i * 3] * force * 1.6;
      this.vel[i * 3 + 1] -= y * force * 2.2;
      this.vel[i * 3 + 2] += this.rest[i * 3 + 2] * force * 1.6;
    }
    this.awake = 1;
  }

  update(dt) {
    if (!this.awake || !dt) return;
    const { rest, goal, off, vel, n } = this;
    goal.fill(0);
    for (const p of this.presses.values()) {
      p.depth += (0.62 - p.depth) * (1 - exp(-5 * dt));
      const { at, drag, depth } = p;
      const len = at.length() || 1;
      // the finger pushes mostly away from the viewer, partly towards the middle
      const ix = -at.x / len * 0.45, iy = -at.y / len * 0.45, iz = -0.9;
      for (let i = 0; i < n; i++) {
        const j = i * 3;
        const dx = rest[j] - at.x, dy = rest[j + 1] - at.y, dz = rest[j + 2] - at.z;
        const d2 = dx * dx + dy * dy + dz * dz;
        const w = exp(-d2 / 0.2), wide = exp(-d2 / 0.75);
        const swell = depth * 0.42 * (1 - w) * exp(-d2 / 2.2); // displaced dough has to go somewhere
        const flat = hypot(dx, dy) || 1;
        goal[j] += ix * depth * w + drag.x * wide * 0.75 + (dx / flat) * swell;
        goal[j + 1] += iy * depth * w + drag.y * wide * 0.75 + (dy / flat) * swell;
        goal[j + 2] += iz * depth * w + drag.z * wide;
      }
    }
    const held = this.presses.size > 0;
    const k = held ? 260 : 95; // squashes quickly, rises slowly
    const c = held ? 22 : 8.5;
    const steps = Math.ceil(dt / 0.009), h = dt / steps;
    let energy = 0;
    for (let s = 0; s < steps; s++) for (let i = 0; i < off.length; i++) {
      vel[i] += ((goal[i] - off[i]) * k - vel[i] * c) * h;
      off[i] += vel[i] * h;
    }
    const pos = this.body.geometry.attributes.position;
    for (let i = 0; i < off.length; i++) {
      pos.array[i] = rest[i] + off[i];
      energy = max(energy, abs(vel[i]) + abs(off[i]));
    }
    pos.needsUpdate = true;
    this.body.geometry.computeVertexNormals();
    this.follow();
    if (!held && energy < 0.002) this.awake = 0;
  }

  /** Beads, glitter and faces ride on the surface. */
  follow() {
    const p = this.body.geometry.attributes.position.array, q = this.body.geometry.attributes.normal.array;
    const m = new THREE.Matrix4();
    for (const { mesh, picks, lift, spin } of this.riders) {
      picks.forEach((v, i) => {
        const j = v * 3;
        if (spin) m.makeRotationX(i * 1.7);
        else m.identity();
        m.setPosition(p[j] + q[j] * lift, p[j + 1] + q[j + 1] * lift, p[j + 2] + q[j + 2] * lift);
        mesh.setMatrixAt(i, m);
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose() {
    this.removeFromParent();
    this.body.geometry.dispose();
    this.body.material.dispose();
    for (const { mesh } of this.riders) { mesh.geometry.dispose(); mesh.material.dispose(); mesh.dispose(); }
  }
}
