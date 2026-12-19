import * as THREE from 'three';
import { C } from './palette';
import { part, toon } from './toon';

// ─────────────────────────────────────────────────────────────
//  Sakura Cove: blossom trees, falling and floating petals, stone lanterns,
//  a koi pond with an arched bridge, a blossom gate and a pink mist.
//  Everything here is built from simple shapes.
// ─────────────────────────────────────────────────────────────

export const SAKURA = {
  grassTops: [0xf4c3d3, 0xf6cdda, 0xf9d8e2],
  grassSide: 0xd593aa,
  blossoms: [0xf8b4cc, 0xf5a3c0, 0xfcc8da, 0xffd9e6],
  petals: [0xffc2d6, 0xffd6e4, 0xf7a9c4, 0xffffff],
  carpet: 0xf4b9cc,
  bark: 0x6b4436,
  bridge: 0xb5573f,
  stone: 0xbdb6aa,
  water: 0x86d3e2,
  fog: 0xf3d2de,
  skyTop: 0xa9c8ea,
} as const;

/** Bridge across the koi pond, on the crew's terrace ring (crew walk over it) */
export interface BridgeSpan {
  /** angle around the island and distance from its centre of the bridge's middle */
  theta: number;
  rho: number;
  halfLen: number;
  /** height of the arch's top above the terrace */
  lift: number;
}

/** Height above the terrace when standing `s` along the bridge from its middle */
export function bridgeHeight(b: BridgeSpan, s: number): number {
  const u = s / b.halfLen;
  return Math.abs(u) >= 1 ? 0 : b.lift * (1 - u * u) + 0.14;
}

// ── blossom tree ─────────────────────────────────────────────────
export function sakuraTree(rand: () => number): THREE.Group {
  const g = new THREE.Group();
  const lean = (rand() - 0.5) * 0.3;
  const trunk = part(new THREE.CylinderGeometry(0.16, 0.27, 1.7, 7), SAKURA.bark, { outline: 0.04 });
  trunk.position.y = 0.85;
  trunk.rotation.z = lean;
  const branch = part(new THREE.CylinderGeometry(0.07, 0.12, 1.1, 6), SAKURA.bark, { outline: 0.03 });
  branch.position.set(0.35 - lean, 1.75, 0.1);
  branch.rotation.z = -0.9 + lean;
  g.add(trunk, branch);
  // a round, cloudy crown of pink puffs
  const n = 5 + Math.floor(rand() * 2);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rand();
    const rad = i === 0 ? 0 : 0.55 + rand() * 0.35;
    const puff = part(new THREE.IcosahedronGeometry(0.7 + rand() * 0.4, 1), SAKURA.blossoms[Math.floor(rand() * 4)], { outline: 0.04 });
    puff.position.set(Math.cos(a) * rad - lean * 1.5, 2.35 + (i === 0 ? 0.35 : rand() * 0.5), Math.sin(a) * rad);
    g.add(puff);
  }
  // fallen petals on the grass
  const carpet = part(new THREE.CircleGeometry(1.5 + rand() * 0.4, 18).rotateX(-Math.PI / 2), SAKURA.carpet, { outline: 0, cast: false });
  carpet.position.y = 0.03;
  g.add(carpet);
  g.scale.setScalar(1.0 + rand() * 0.3);
  g.rotation.y = rand() * Math.PI * 2;
  return g;
}

// ── soft glow (lanterns, mist) ───────────────────────────────────
let glowTex: THREE.Texture | undefined;
function glowTexture(): THREE.Texture {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(c);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  return glowTex;
}

// ── stone lantern ────────────────────────────────────────────────
export function stoneLantern(): { group: THREE.Group; glow: THREE.Sprite } {
  const g = new THREE.Group();
  const s = SAKURA.stone;
  const base = part(new THREE.CylinderGeometry(0.32, 0.38, 0.18, 6), s, { outline: 0.03 });
  base.position.y = 0.09;
  const post = part(new THREE.CylinderGeometry(0.12, 0.14, 0.72, 6), s, { outline: 0.03 });
  post.position.y = 0.54;
  const shelf = part(new THREE.CylinderGeometry(0.31, 0.26, 0.12, 6), s, { outline: 0.03 });
  shelf.position.y = 0.96;
  const light = part(new THREE.BoxGeometry(0.34, 0.32, 0.34), C.window, { outline: 0.03, emissive: 0xffa040 });
  light.position.y = 1.18;
  const roof = part(new THREE.ConeGeometry(0.44, 0.32, 6), s, { outline: 0.03 });
  roof.position.y = 1.5;
  const knob = part(new THREE.SphereGeometry(0.08, 8, 6), s, { outline: 0.02 });
  knob.position.y = 1.7;
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(), color: 0xffb060, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  glow.position.y = 1.18;
  glow.scale.setScalar(1.5);
  g.add(base, post, shelf, light, roof, knob, glow);
  return { group: g, glow };
}

// ── blossom gate (posts, a gentle arch, garlands, a flower sign) ──
/** Opening faces local ±x: walk through it along x. Posts at z = ±1.45. */
export function blossomGate(rand: () => number): THREE.Group {
  const g = new THREE.Group();
  const wood = 0x5a3a2e;
  for (const z of [-1.45, 1.45]) {
    const foot = part(new THREE.BoxGeometry(0.5, 0.3, 0.5), SAKURA.stone, { outline: 0.03 });
    foot.position.set(0, 0.15, z);
    const post = part(new THREE.CylinderGeometry(0.13, 0.16, 2.6, 8), wood, { outline: 0.03 });
    post.position.set(0, 1.55, z);
    g.add(foot, post);
  }
  // shallow arch: a slice of a big ring
  const R = 2.6, half = Math.asin(1.6 / R);
  const arch = part(new THREE.TorusGeometry(R, 0.11, 6, 22, half * 2), SAKURA.bridge, { outline: 0.03 });
  arch.rotation.set(0, Math.PI / 2, Math.PI / 2 - half);
  arch.position.y = 2.85 - R * Math.cos(half);
  const beam = part(new THREE.BoxGeometry(0.14, 0.14, 3.3), wood, { outline: 0.03 });
  beam.position.y = 2.4;
  g.add(arch, beam);
  // hanging sign with a five-petal blossom on both faces
  const sign = part(new THREE.BoxGeometry(0.08, 0.5, 0.9), C.wood, { outline: 0.02 });
  sign.position.y = 2.02;
  g.add(sign);
  for (const sx of [-0.06, 0.06]) {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const p = part(new THREE.SphereGeometry(0.075, 8, 6), SAKURA.blossoms[1], { outline: 0 });
      p.scale.x = 0.4;
      p.position.set(sx, 2.02 + Math.sin(a) * 0.1, Math.cos(a) * 0.1);
      g.add(p);
    }
    const mid = part(new THREE.SphereGeometry(0.045, 6, 4), C.window, { outline: 0 });
    mid.position.set(sx * 1.3, 2.02, 0);
    g.add(mid);
  }
  // blossom puffs along the arch, and short garlands hanging from it
  for (let i = 0; i <= 8; i++) {
    const a = -half + (i / 8) * half * 2;
    const z = Math.sin(a) * R, y = arch.position.y + Math.cos(a) * R;
    const puff = part(new THREE.IcosahedronGeometry(0.26 + rand() * 0.12, 1), SAKURA.blossoms[i % 4], { outline: 0.03 });
    puff.position.set((rand() - 0.5) * 0.15, y + 0.05, z);
    g.add(puff);
    if (i % 2 === 1) {
      for (let k = 1; k <= 3; k++) {
        const bead = part(new THREE.SphereGeometry(0.1 - k * 0.015, 6, 5), SAKURA.blossoms[(i + k) % 4], { outline: 0 });
        bead.position.set(0, y - k * 0.2, z * 0.98);
        g.add(bead);
      }
    }
  }
  return g;
}

// ── koi pond with an arched bridge ───────────────────────────────
/** Pond centred on the origin; the bridge runs along local x. Returns the koi to animate. */
export function koiPond(lift: number, halfLen: number): { group: THREE.Group; koi: THREE.Group } {
  const g = new THREE.Group();
  const water = part(new THREE.CircleGeometry(1.75, 28).rotateX(-Math.PI / 2), SAKURA.water, { outline: 0, cast: false });
  water.position.y = 0.05;
  const rim = part(new THREE.TorusGeometry(1.82, 0.15, 6, 26).rotateX(Math.PI / 2), SAKURA.stone, { outline: 0.03 });
  rim.position.y = 0.06;
  g.add(water, rim);
  for (const [x, z] of [[0.9, 0.7], [-1.0, -0.6], [0.3, -1.1]]) {
    const pad = part(new THREE.CircleGeometry(0.22, 10).rotateX(-Math.PI / 2), 0x6fae55, { outline: 0, cast: false });
    pad.position.set(x, 0.07, z);
    g.add(pad);
  }
  // bridge deck: planks following the arch
  const n = 11;
  for (let i = 0; i < n; i++) {
    const s = -halfLen + ((i + 0.5) / n) * halfLen * 2;
    const u = s / halfLen;
    const plank = part(new THREE.BoxGeometry((halfLen * 2) / n + 0.02, 0.08, 1.2), C.wood, { outline: 0.02 });
    plank.position.set(s, lift * (1 - u * u) + 0.1, 0);
    plank.rotation.z = Math.atan((-2 * lift * s) / (halfLen * halfLen));
    g.add(plank);
  }
  // railings: posts and rails along both sides
  const railY = (s: number) => lift * (1 - (s / halfLen) ** 2) + 0.65;
  for (const z of [-0.62, 0.62]) {
    const posts = [-halfLen + 0.1, -halfLen / 2, 0, halfLen / 2, halfLen - 0.1];
    for (const s of posts) {
      const p = part(new THREE.BoxGeometry(0.1, 0.6, 0.1), SAKURA.bridge, { outline: 0.02 });
      p.position.set(s, railY(s) - 0.28, z);
      g.add(p);
    }
    for (let i = 0; i < posts.length - 1; i++) {
      const a = new THREE.Vector3(posts[i], railY(posts[i]), z), b = new THREE.Vector3(posts[i + 1], railY(posts[i + 1]), z);
      const rail = part(new THREE.BoxGeometry(a.distanceTo(b) + 0.08, 0.08, 0.1), SAKURA.bridge, { outline: 0.02 });
      rail.position.copy(a).add(b).multiplyScalar(0.5);
      rail.rotation.z = Math.atan2(b.y - a.y, b.x - a.x);
      g.add(rail);
    }
  }
  // koi: animated, so kept apart from the merged island
  const koi = new THREE.Group();
  const colors = [0xff8a2a, 0xffffff, 0xf2503a];
  for (let i = 0; i < 3; i++) {
    const fish = part(new THREE.SphereGeometry(0.12, 8, 6), colors[i], { outline: 0, cast: false });
    fish.scale.set(0.75, 0.4, 1.9);
    fish.userData.phase = (i / 3) * Math.PI * 2;
    fish.userData.radius = 0.7 + i * 0.3;
    koi.add(fish);
  }
  koi.position.y = 0.1;
  return { group: g, koi };
}

// ── petals ───────────────────────────────────────────────────────
function petalGeometry(size: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.quadraticCurveTo(size * 0.55, size * 0.45, 0, size);
  s.quadraticCurveTo(-size * 0.55, size * 0.45, 0, 0);
  return new THREE.ShapeGeometry(s, 3).translate(0, -size / 2, 0);
}

interface Petal { x: number; y: number; z: number; vy: number; ph: number; spin: number; rx: number; ry: number; rz: number }

/**
 * Petals drifting down from the trees and petals floating on the water
 * around the island. Both are instanced: two draw calls in all.
 */
export function createPetals(cx: number, cz: number, r: number, ground: (x: number, z: number) => number) {
  const group = new THREE.Group();
  const mat = toon(0xffffff).clone();
  mat.side = THREE.DoubleSide;
  const color = new THREE.Color();

  const FALL = 260, FLOAT = 150;
  const falling = new THREE.InstancedMesh(petalGeometry(0.24), mat, FALL);
  const floating = new THREE.InstancedMesh(petalGeometry(0.3), mat, FLOAT);
  falling.frustumCulled = floating.frustumCulled = false;
  group.add(falling, floating);

  const air: Petal[] = [];
  const spawn = (p: Petal, anywhere: boolean) => {
    const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * r * 0.85;
    p.x = cx + Math.cos(a) * d;
    p.z = cz + Math.sin(a) * d;
    const gy = ground(p.x - cx, p.z - cz);
    p.y = anywhere ? gy + Math.random() * 7 : gy + 3.5 + Math.random() * 3.5;
    p.vy = 0.35 + Math.random() * 0.45;
    p.ph = Math.random() * 10;
    p.spin = (Math.random() - 0.5) * 4;
    p.rx = Math.random() * 6; p.ry = Math.random() * 6; p.rz = Math.random() * 6;
  };
  for (let i = 0; i < FALL; i++) {
    const p = {} as Petal;
    spawn(p, true);
    air.push(p);
    falling.setColorAt(i, color.setHex(SAKURA.petals[i % 4]));
  }
  const water = Array.from({ length: FLOAT }, (_, i) => {
    floating.setColorAt(i, color.setHex(SAKURA.petals[(i + 1) % 4]));
    return { a: Math.random() * Math.PI * 2, d: r * (1.12 + Math.random() * 0.75), rot: Math.random() * 6, ph: Math.random() * 10, w: (Math.random() - 0.5) * 0.02 };
  });

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const wind = { x: 0.35, z: 0.18 };

  function update(dt: number, t: number) {
    for (let i = 0; i < FALL; i++) {
      const p = air[i];
      p.y -= p.vy * dt;
      p.x += (wind.x + Math.sin(t * 1.3 + p.ph) * 0.45) * dt;
      p.z += (wind.z + Math.cos(t * 1.1 + p.ph) * 0.45) * dt;
      p.rx += p.spin * dt; p.rz += p.spin * 0.7 * dt;
      const onIsland = Math.hypot(p.x - cx, p.z - cz) < r;
      if (p.y < (onIsland ? ground(p.x - cx, p.z - cz) + 0.04 : 0.08)) spawn(p, false);
      e.set(p.rx, p.ry, p.rz);
      m.compose(v.set(p.x, p.y, p.z), q.setFromEuler(e), one);
      falling.setMatrixAt(i, m);
    }
    falling.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < FLOAT; i++) {
      const f = water[i];
      f.a += f.w * dt;
      f.rot += f.w * 6 * dt;
      e.set(-Math.PI / 2, 0, f.rot);
      m.compose(v.set(cx + Math.cos(f.a) * f.d, 0.05 + Math.sin(t * 1.4 + f.ph) * 0.02, cz + Math.sin(f.a) * f.d), q.setFromEuler(e), one);
      floating.setMatrixAt(i, m);
    }
    floating.instanceMatrix.needsUpdate = true;
  }
  update(0, 0);
  return { group, update };
}

// ── pink mist around the island ──────────────────────────────────
export function pinkMist(cx: number, cz: number, r: number): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffd3e2, transparent: true, opacity: 0.32, depthWrite: false });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const s = new THREE.Sprite(mat);
    const d = r * (1.55 + (i % 3) * 0.18);
    s.position.set(cx + Math.cos(a) * d, 2 + (i % 2) * 1.2, cz + Math.sin(a) * d);
    s.scale.set(22, 7, 1);
    g.add(s);
  }
  return g;
}
