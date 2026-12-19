import * as THREE from 'three';
import { C } from './palette';
import { part } from './toon';
import { angleDiff, rng } from './util';
import { DECK_MIDDLE, DECK_SPOTS, PLANK_STEP, PLANK_TOP, type Ship } from './ship';
import type { Island, Wander } from './islands';
import { bridgeHeight } from './sakura';
import { mergeStatic } from './merge';

const WALK = 2.6;   // units/s along routes
const STROLL = 1.5; // units/s while wandering ashore

type HatKind = 'bandana' | 'cap' | 'bun' | 'beanie' | 'hardhat' | 'goggles';
interface Look {
  shirt: number;
  pants: number;
  skin: number;
  hat: HatKind;
  hatColor: number;
}

// Six sailors, each with their own colours and headwear.
const LOOKS: Look[] = [
  { shirt: 0xe2613f, pants: 0x2c2f45, skin: 0xf2c29b, hat: 'bandana', hatColor: 0xffc83d },
  { shirt: 0x3d8fd1, pants: 0x8a5a3b, skin: 0x8d5a3b, hat: 'cap', hatColor: 0xfbefd5 },
  { shirt: 0x2fae7a, pants: 0x2c2f45, skin: 0xd9a273, hat: 'goggles', hatColor: 0x3a2a20 },
  { shirt: 0x8a5cc7, pants: 0x4a4f6a, skin: 0xf5d3b8, hat: 'bun', hatColor: 0x5a3a22 },
  { shirt: 0xffc83d, pants: 0x2f4f7a, skin: 0xa86f4c, hat: 'beanie', hatColor: 0xc8413b },
  { shirt: 0xff7aa2, pants: 0x6b4a3a, skin: 0xc68a5e, hat: 'hardhat', hatColor: 0xf08a3c },
];

type Mode = 'aboard' | 'toShore' | 'ashore' | 'toShip';

interface Member {
  root: THREE.Group;
  legs: THREE.Group[];
  arms: THREE.Group[];
  head: THREE.Group;
  spot: THREE.Vector3;
  /** Facing on deck (ship-local yaw) */
  spotYaw: number;
  mode: Mode;
  phase: number;
  /** Walking a list of world points */
  path: THREE.Vector3[];
  wait: number;
  /** Ashore: polar position on the terrace ring */
  theta: number;
  rho: number;
  thetaT: number;
  rhoT: number;
  pause: number;
  walking: boolean;
  /** Boarding: still walking round the terrace to the top of the path */
  toPath: boolean;
  stride: number;
  wave: number;
}

function hemisphere(r: number): THREE.SphereGeometry {
  return new THREE.SphereGeometry(r, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
}

function makeSailor(look: Look): Pick<Member, 'root' | 'legs' | 'arms' | 'head'> {
  const root = new THREE.Group();
  root.name = 'sailor';
  const body = new THREE.Group();
  root.add(body);

  const legs = [-1, 1].map((s) => {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.1, 0.46, 0);
    const leg = part(new THREE.BoxGeometry(0.15, 0.46, 0.17).translate(0, -0.23, 0), look.pants, { outline: 0 });
    const shoe = part(new THREE.BoxGeometry(0.16, 0.08, 0.22).translate(0, -0.42, 0.03), C.dark, { outline: 0 });
    pivot.add(leg, shoe);
    body.add(pivot);
    return pivot;
  });

  const torso = part(new THREE.BoxGeometry(0.44, 0.5, 0.28), look.shirt, { outline: 0.025 });
  torso.position.y = 0.71;
  const belt = part(new THREE.BoxGeometry(0.46, 0.07, 0.3), C.door, { outline: 0 });
  belt.position.y = 0.49;
  body.add(torso, belt);

  const arms = [-1, 1].map((s) => {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.29, 0.92, 0);
    const arm = part(new THREE.BoxGeometry(0.12, 0.4, 0.13).translate(0, -0.2, 0), look.shirt, { outline: 0 });
    const hand = part(new THREE.BoxGeometry(0.11, 0.1, 0.11).translate(0, -0.44, 0), look.skin, { outline: 0 });
    pivot.add(arm, hand);
    body.add(pivot);
    return pivot;
  });

  const head = new THREE.Group();
  head.position.y = 1.17;
  const face = part(new THREE.IcosahedronGeometry(0.2, 1), look.skin, { outline: 0.025 });
  head.add(face);
  for (const s of [-1, 1]) {
    const eye = part(new THREE.BoxGeometry(0.045, 0.06, 0.03), C.dark, { outline: 0 });
    eye.position.set(s * 0.075, 0.02, 0.185);
    head.add(eye);
  }

  const hat = (geo: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0, t = 0.02) => {
    const m = part(geo, color, { outline: t });
    m.position.set(x, y, z);
    head.add(m);
    return m;
  };
  switch (look.hat) {
    case 'bandana':
      hat(new THREE.CylinderGeometry(0.212, 0.212, 0.13, 10), look.hatColor, 0, 0.09, 0);
      hat(new THREE.BoxGeometry(0.1, 0.12, 0.1), look.hatColor, 0, 0.06, -0.24, 0);
      break;
    case 'cap':
      hat(hemisphere(0.215), look.hatColor, 0, 0.04, 0);
      hat(new THREE.BoxGeometry(0.26, 0.03, 0.17), look.hatColor, 0, 0.06, 0.2, 0.015);
      break;
    case 'goggles': {
      hat(hemisphere(0.212), look.hatColor, 0, 0.03, 0);
      hat(new THREE.CylinderGeometry(0.218, 0.218, 0.05, 12), C.dark, 0, 0.1, 0, 0);
      for (const s of [-1, 1]) {
        const lens = hat(new THREE.CylinderGeometry(0.055, 0.055, 0.05, 10), 0x8fd3e8, s * 0.075, 0.11, 0.2, 0.015);
        lens.rotation.x = Math.PI / 2;
      }
      break;
    }
    case 'bun':
      hat(hemisphere(0.214), look.hatColor, 0, 0.03, -0.01);
      hat(new THREE.SphereGeometry(0.095, 8, 6), look.hatColor, 0, 0.2, -0.12);
      break;
    case 'beanie': {
      const b = hat(hemisphere(0.22), look.hatColor, 0, 0.03, 0);
      b.scale.y = 1.25;
      hat(new THREE.SphereGeometry(0.07, 8, 6), C.foam, 0, 0.31, 0, 0.015);
      break;
    }
    case 'hardhat':
      hat(hemisphere(0.225), look.hatColor, 0, 0.05, 0);
      hat(new THREE.CylinderGeometry(0.27, 0.27, 0.035, 14), look.hatColor, 0, 0.06, 0.02, 0.015);
      break;
  }
  body.add(head);
  // Only the bigger parts cast shadows (eyes, hands and outlines don't show in the shadow
  // anyway), and the head with its face and hat is baked into a few meshes: fewer draw calls.
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    o.geometry.computeBoundingSphere();
    const isOutline = (o.material as THREE.Material).side === THREE.BackSide;
    o.castShadow = !isOutline && o.geometry.boundingSphere!.radius * Math.max(o.scale.x, o.scale.y, o.scale.z) > 0.15;
  });
  mergeStatic(head);
  return { root, legs, arms, head };
}

export interface Crew {
  readonly allAboard: boolean;
  readonly allAshore: boolean;
  update(dt: number, t: number): void;
  /** Walk everyone down the gangplank onto the island (ship must be moored, plank down) */
  goAshore(island: Island): void;
  /** Walk everyone back to their spots */
  board(island: Island): void;
  /** Put everyone back on deck at once (e.g. when jumping to another island) */
  recall(): void;
}

export function createCrew(scene: THREE.Scene, ship: Ship): Crew {
  const rand = rng(606);
  const members: Member[] = LOOKS.map((look, i) => {
    const parts = makeSailor(look);
    const spot = DECK_SPOTS[i];
    const m: Member = {
      ...parts,
      spot,
      spotYaw: Math.sign(spot.x) * (spot.z > 1 ? 0.5 : 1.1),
      mode: 'aboard',
      phase: rand() * 10,
      path: [],
      wait: 0,
      theta: 0, rho: 0, thetaT: 0, rhoT: 0,
      pause: 0,
      walking: false,
      toPath: false,
      stride: 0,
      wave: 0,
    };
    return m;
  });
  members.forEach(standOnDeck);
  let wander: Wander | null = null;

  function standOnDeck(m: Member) {
    ship.deck.attach(m.root);
    m.root.position.copy(m.spot);
    m.root.rotation.set(0, m.spotYaw, 0);
    m.mode = 'aboard';
    m.walking = false;
    m.path = [];
  }

  const onDeck = (local: THREE.Vector3) => ship.deck.localToWorld(local.clone());

  /** Deck part of the way between a spot and the gangplank, from the spot outward. */
  function deckLeg(m: Member): THREE.Vector3[] {
    const pts = [m.spot];
    if (m.spot.x > 0 || m.spot.z > 2) pts.push(DECK_MIDDLE); // port side or bow: go round the masts
    pts.push(PLANK_STEP, PLANK_TOP);
    return pts.map(onDeck);
  }

  function goAshore(island: Island) {
    wander = island.wander;
    // Nearest to the gangplank go first.
    const order = [...members].sort((a, b) => a.spot.distanceTo(PLANK_STEP) - b.spot.distanceTo(PLANK_STEP));
    order.forEach((m, i) => {
      if (m.mode !== 'aboard') return;
      scene.attach(m.root);
      m.path = [...deckLeg(m), island.plankLanding.clone(), ...island.shoreRoute.map((p) => p.clone())];
      m.mode = 'toShore';
      m.wait = i * 0.75;
    });
  }

  function board(island: Island) {
    wander = island.wander;
    const w = island.wander;
    const back = [...island.shoreRoute].reverse().map((p) => p.clone());
    // The ones closest to the path go first.
    const order = members
      .filter((m) => m.mode === 'ashore' || m.mode === 'toShore')
      .sort((a, b) => Math.abs(angleDiff(a.theta, w.entryAngle)) - Math.abs(angleDiff(b.theta, w.entryAngle)));
    order.forEach((m, i) => {
      if (m.mode === 'toShore') {
        // still on the way down: turn round from where they are
        m.path = [island.plankLanding.clone(), ...deckLeg(m).reverse()];
        m.toPath = false;
      } else {
        m.thetaT = w.entryAngle;
        m.rhoT = w.entryR;
        m.path = [...back, island.plankLanding.clone(), ...deckLeg(m).reverse()];
        m.toPath = true;
      }
      m.mode = 'toShip';
      m.pause = 0;
      m.wait = i * 0.35;
    });
  }

  function recall() {
    members.forEach(standOnDeck);
  }

  const tmp = new THREE.Vector3();

  /** Step along the path; returns true when it is finished. */
  function followPath(m: Member, dt: number): boolean {
    let step = WALK * dt;
    while (step > 0 && m.path.length) {
      const target = m.path[0];
      tmp.subVectors(target, m.root.position);
      const flat = Math.hypot(tmp.x, tmp.z);
      const d = tmp.length();
      if (flat > 0.02) m.root.rotation.y += angleDiff(m.root.rotation.y, Math.atan2(tmp.x, tmp.z)) * Math.min(1, dt * 12);
      if (d <= step) {
        m.root.position.copy(target);
        m.path.shift();
        step -= d;
      } else {
        m.root.position.addScaledVector(tmp, step / d);
        step = 0;
      }
    }
    m.walking = true;
    return m.path.length === 0;
  }

  /**
   * World position for a polar spot on the terrace. Near a bridge the walk
   * funnels onto its deck and climbs over the arch instead of crossing the water.
   */
  function standAt(w: Wander, theta: number, rho: number, out: THREE.Vector3) {
    let y = w.y;
    const b = w.bridge;
    if (b) {
      const s = Math.abs(angleDiff(b.theta, theta)) * rho;
      const k = Math.min(1, Math.max(0, (b.halfLen + 1.6 - s) / 1.7));
      if (k > 0) {
        const lim = 0.3 + (1 - k * k * (3 - 2 * k)) * 3;
        rho = b.rho + Math.min(lim, Math.max(-lim, rho - b.rho));
        y += bridgeHeight(b, s);
      }
    }
    return out.set(w.x + Math.cos(theta) * rho, y, w.z + Math.sin(theta) * rho);
  }

  /** Walk around the terrace ring in polar steps, so nobody cuts across the hill. */
  function strollTo(m: Member, w: Wander, dt: number, speed: number): boolean {
    const dTheta = angleDiff(m.theta, m.thetaT);
    const dRho = m.rhoT - m.rho;
    const dist = Math.hypot(dTheta * m.rho, dRho);
    if (dist < 0.03) return true;
    const f = Math.min(1, (speed * dt) / dist);
    m.theta += dTheta * f;
    m.rho += dRho * f;
    standAt(w, m.theta, m.rho, tmp);
    const dx = tmp.x - m.root.position.x, dz = tmp.z - m.root.position.z;
    if (Math.hypot(dx, dz) > 1e-4) m.root.rotation.y += angleDiff(m.root.rotation.y, Math.atan2(dx, dz)) * Math.min(1, dt * 10);
    m.root.position.copy(tmp);
    m.walking = true;
    return f >= 1;
  }

  function pickWanderTarget(m: Member, w: Wander) {
    m.thetaT = m.theta + (rand() - 0.5) * 1.6;
    m.rhoT = w.rMin + rand() * Math.max(0.1, w.rMax - w.rMin);
  }

  function animateLimbs(m: Member, dt: number, t: number) {
    const body = m.root.children[0];
    if (m.walking) {
      m.stride += dt * 9;
      const s = Math.sin(m.stride);
      m.legs[0].rotation.x = s * 0.6;
      m.legs[1].rotation.x = -s * 0.6;
      m.arms[0].rotation.x = -s * 0.5;
      m.arms[1].rotation.x = s * 0.5;
      m.arms[0].rotation.z = m.arms[1].rotation.z = 0;
      body.position.y = Math.abs(Math.cos(m.stride)) * 0.05;
      m.head.rotation.y *= 0.9;
    } else {
      // idle: breathe, look around, now and then wave
      const k = 1 - Math.exp(-dt * 8);
      for (const leg of m.legs) leg.rotation.x *= 1 - k;
      body.position.y = Math.sin(t * 2.2 + m.phase) * 0.012;
      m.head.rotation.y = Math.sin(t * 0.45 + m.phase) * 0.7;
      m.head.rotation.x = Math.sin(t * 0.3 + m.phase * 2) * 0.08;
      m.wave -= dt;
      if (m.wave < -6 - (m.phase % 5)) m.wave = 1.6;
      const waving = m.wave > 0;
      const right = m.arms[1];
      right.rotation.z += ((waving ? -2.6 : -0.08) - right.rotation.z) * k;
      right.rotation.x += ((waving ? Math.sin(t * 12) * 0.3 : Math.sin(t * 1.3 + m.phase) * 0.05) - right.rotation.x) * k;
      const left = m.arms[0];
      left.rotation.z += (0.08 - left.rotation.z) * k;
      left.rotation.x += (Math.sin(t * 1.3 + m.phase + 1) * 0.05 - left.rotation.x) * k;
    }
  }

  function update(dt: number, t: number) {
    for (const m of members) {
      m.walking = false;
      if (m.wait > 0) {
        m.wait -= dt;
      } else if (m.mode === 'toShore') {
        if (followPath(m, dt) && wander) {
          m.mode = 'ashore';
          m.theta = wander.entryAngle;
          m.rho = wander.entryR;
          pickWanderTarget(m, wander);
          m.pause = 0.3 + rand();
        }
      } else if (m.mode === 'ashore' && wander) {
        if (m.pause > 0) m.pause -= dt;
        else if (strollTo(m, wander, dt, STROLL)) {
          pickWanderTarget(m, wander);
          m.pause = 1 + rand() * 3;
        }
      } else if (m.mode === 'toShip' && wander) {
        // first back round the terrace to the top of the path, then the route home
        if (m.toPath) {
          if (strollTo(m, wander, dt, WALK)) m.toPath = false;
        } else if (followPath(m, dt)) {
          standOnDeck(m);
        }
      }
      animateLimbs(m, dt, t);
    }
  }

  return {
    get allAboard() { return members.every((m) => m.mode === 'aboard'); },
    get allAshore() { return members.every((m) => m.mode === 'ashore'); },
    update,
    goAshore,
    board,
    recall,
  };
}
