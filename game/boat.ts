import * as THREE from 'three';
import { C } from './palette';
import { part } from './toon';
import { clamp } from './util';
import { createWake } from './wake';

// ── handling ─────────────────────────────────────────────────────
const THRUST = 14;          // forward acceleration (units/s²)
const REVERSE = 6;
const BOOST_THRUST = 22;
const DRAG = 0.85;          // top speed ≈ THRUST / DRAG ≈ 16
const GRIP = 2.0;           // how fast sideways sliding dies out (lower = more drift)
const TURN = 1.9;           // max turn rate at speed (rad/s)
const WORLD_RADIUS = 115;
export const KNOTS = 1.6;   // display factor: units/s → knots

export interface Collider {
  x: number;
  z: number;
  r: number;
}

export interface Controls {
  /** -1 reverse … 1 full ahead */
  throttle: number;
  /** -1 left … 1 right */
  steer: number;
  boost: boolean;
}

export interface Boat {
  readonly position: THREE.Vector3;
  /** Facing angle; forward is (sin h, cos h) on the x/z plane */
  readonly heading: number;
  /** Speed over water, units/s */
  readonly speed: number;
  /** Boost tank, 0..1 */
  readonly boost: number;
  update(dt: number, t: number, controls: Controls, colliders: Collider[]): void;
  teleport(pos: THREE.Vector3, heading: number): void;
}

function makeSprayTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.beginPath();
  g.arc(16, 16, 14, 0, Math.PI * 2);
  g.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBoat(scene: THREE.Scene): Boat {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  scene.add(root);

  // Hull: a pointed outline extruded downward. Front is +z.
  const s = new THREE.Shape();
  s.moveTo(-0.8, -1.4);
  s.lineTo(0.8, -1.4);
  s.lineTo(0.9, 0.4);
  s.quadraticCurveTo(0.6, 1.4, 0, 1.95);
  s.quadraticCurveTo(-0.6, 1.4, -0.9, 0.4);
  s.closePath();
  const hullGeo = new THREE.ExtrudeGeometry(s, { depth: 0.7, bevelEnabled: false });
  hullGeo.rotateX(Math.PI / 2);
  hullGeo.translate(0, 0.45, 0);
  body.add(part(hullGeo, C.hull, { outline: 0.05 }));

  // White stripe along the hull
  const stripeGeo = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: false });
  stripeGeo.rotateX(Math.PI / 2);
  stripeGeo.scale(1.02, 1, 1.01);
  stripeGeo.translate(0, 0.32, 0);
  body.add(part(stripeGeo, C.foam, { outline: 0 }));

  const deck = part(new THREE.BoxGeometry(1.5, 0.08, 2.5), C.wood, { outline: 0 });
  deck.position.set(0, 0.47, -0.1);
  body.add(deck);

  const cabin = part(new THREE.BoxGeometry(1.2, 0.8, 1.0), C.wall, { outline: 0.04 });
  cabin.position.set(0, 0.9, 0.35);
  const roof = part(new THREE.BoxGeometry(1.4, 0.12, 1.2), C.deep, { outline: 0.03 });
  roof.position.set(0, 1.36, 0.35);
  const glass = part(new THREE.BoxGeometry(1.0, 0.35, 0.05), C.glass, { outline: 0 });
  glass.position.set(0, 1.05, 0.87);
  body.add(cabin, roof, glass);

  // Captain in a hard hat.
  const torso = part(new THREE.CylinderGeometry(0.2, 0.25, 0.55, 8), C.deep, { outline: 0.03 });
  torso.position.set(0, 0.78, -0.6);
  const head = part(new THREE.SphereGeometry(0.2, 10, 8), C.skin, { outline: 0.03 });
  head.position.set(0, 1.22, -0.6);
  const hat = part(new THREE.SphereGeometry(0.23, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), C.hazard, { outline: 0.03 });
  hat.position.set(0, 1.28, -0.6);
  body.add(torso, head, hat);

  // Outboard motor: tilts up a little under power.
  const motor = new THREE.Group();
  motor.position.set(0, 0.55, -1.42);
  const cowl = part(new THREE.BoxGeometry(0.45, 0.5, 0.4), C.dark, { outline: 0.03 });
  cowl.position.set(0, 0.15, -0.15);
  const leg = part(new THREE.BoxGeometry(0.12, 0.7, 0.14), C.dark, { outline: 0 });
  leg.position.set(0, -0.35, -0.18);
  motor.add(cowl, leg);
  body.add(motor);

  const pole = part(new THREE.CylinderGeometry(0.04, 0.04, 1.5, 5), C.dark, { outline: 0 });
  pole.position.set(0.55, 1.2, -1.15);
  const flagPivot = new THREE.Group();
  flagPivot.position.set(0.55, 1.75, -1.15);
  const flag = part(new THREE.BoxGeometry(0.03, 0.38, 0.6), C.hazard, { outline: 0.02 });
  flag.position.z = -0.3;
  flagPivot.add(flag);
  body.add(pole, flagPivot);

  // ── wake + spray ──
  const wake = createWake(scene);
  const SPRAY = 90;
  const sprayPos = new Float32Array(SPRAY * 3);
  const sprayVel = new Float32Array(SPRAY * 3);
  const sprayLife = new Float32Array(SPRAY);
  const sprayGeo = new THREE.BufferGeometry();
  sprayGeo.setAttribute('position', new THREE.BufferAttribute(sprayPos, 3).setUsage(THREE.DynamicDrawUsage));
  const spray = new THREE.Points(
    sprayGeo,
    new THREE.PointsMaterial({ color: C.foam, size: 0.22, map: makeSprayTexture(), transparent: true, alphaTest: 0.5, depthWrite: false }),
  );
  spray.frustumCulled = false;
  scene.add(spray);
  let sprayNext = 0;
  for (let i = 0; i < SPRAY; i++) sprayPos[i * 3 + 1] = -10;

  function emitSpray(x: number, z: number, vx: number, vy: number, vz: number) {
    const i = sprayNext++ % SPRAY;
    sprayPos[i * 3] = x; sprayPos[i * 3 + 1] = 0.25; sprayPos[i * 3 + 2] = z;
    sprayVel[i * 3] = vx; sprayVel[i * 3 + 1] = vy; sprayVel[i * 3 + 2] = vz;
    sprayLife[i] = 0.35 + Math.random() * 0.25;
  }

  // ── state ──
  let heading = Math.PI; // facing north (−z)
  const vel = new THREE.Vector2(0, 0); // x, z
  let yawRate = 0, roll = 0, pitch = 0, prevFwd = 0, boost = 1, sprayT = 0;
  const stern = new THREE.Vector3();

  function update(dt: number, t: number, c: Controls, colliders: Collider[]) {
    const fx = Math.sin(heading), fz = Math.cos(heading); // forward
    const rx = -fz, rz = fx;                               // right
    let fwd = vel.x * fx + vel.y * fz;
    let lat = vel.x * rx + vel.y * rz;

    // Boost tank drains while used, refills slowly.
    const boosting = c.boost && c.throttle > 0 && boost > 0.02;
    boost = clamp(boost + (boosting ? -0.45 : 0.18) * dt, 0, 1);

    const thrust = c.throttle > 0 ? c.throttle * (boosting ? BOOST_THRUST : THRUST) : c.throttle * REVERSE;
    fwd += (thrust - fwd * DRAG) * dt;
    lat *= Math.exp(-dt * GRIP);

    // Steering bites harder with speed, and flips in reverse.
    const authority = clamp(Math.abs(fwd) / 6, 0, 1) * 0.7 + 0.3;
    const targetYaw = -c.steer * TURN * authority * Math.sign(fwd || 1);
    yawRate += (targetYaw - yawRate) * (1 - Math.exp(-dt * 5));
    heading += yawRate * dt;

    const nfx = Math.sin(heading), nfz = Math.cos(heading);
    vel.set(nfx * fwd + -nfz * lat, nfz * fwd + nfx * lat);

    const p = root.position;
    p.x += vel.x * dt;
    p.z += vel.y * dt;

    // Bump off islands: remove the velocity going into the shore.
    for (const col of colliders) {
      const dx = p.x - col.x, dz = p.z - col.z;
      const d = Math.hypot(dx, dz);
      if (d < col.r && d > 1e-4) {
        const nx = dx / d, nz = dz / d;
        p.x = col.x + nx * col.r;
        p.z = col.z + nz * col.r;
        const vn = vel.x * nx + vel.y * nz;
        if (vn < 0) vel.set(vel.x - nx * vn * 1.4, vel.y - nz * vn * 1.4).multiplyScalar(0.8);
      }
    }
    const fromCenter = Math.hypot(p.x, p.z);
    if (fromCenter > WORLD_RADIUS) {
      p.x *= WORLD_RADIUS / fromCenter;
      p.z *= WORLD_RADIUS / fromCenter;
      vel.multiplyScalar(0.9);
    }

    const speed = vel.length();
    const sf = clamp(speed / 16, 0, 1.4);
    const accel = (fwd - prevFwd) / Math.max(dt, 1e-4);
    prevFwd = fwd;

    // Lean into turns, bow lifts with speed and when accelerating.
    root.rotation.y = heading;
    const targetRoll = clamp(-yawRate * sf * 0.32, -0.32, 0.32);
    roll += (targetRoll - roll) * (1 - Math.exp(-dt * 4));
    const targetPitch = -sf * 0.11 - clamp(accel * 0.012, -0.05, 0.08);
    pitch += (targetPitch - pitch) * (1 - Math.exp(-dt * 3));
    const chop = Math.sin(p.x * 0.6 + t * 3.1) * Math.cos(p.z * 0.5 - t * 2.3);
    body.rotation.z = roll + Math.sin(t * 1.7) * 0.035 * (1 - sf * 0.5);
    body.rotation.x = pitch + Math.sin(t * 1.3) * 0.025 + chop * 0.03 * sf;
    body.position.y = Math.sin(t * 2.1) * 0.07 + sf * 0.12 + chop * 0.05 * sf;
    motor.rotation.x = -clamp(c.throttle, 0, 1) * 0.25;
    flagPivot.rotation.y = Math.sin(t * (6 + sf * 8)) * (0.25 - sf * 0.1) + sf * 0.15;

    // Wake from the stern
    stern.set(p.x - nfx * 1.6, 0, p.z - nfz * 1.6);
    wake.update(t, stern, -nfz, nfx, speed);

    // Spray from the bow sides when fast or turning hard
    sprayT -= dt;
    const sprayAmount = sf * 1.2 + Math.abs(yawRate) * sf * 0.8;
    if (sprayAmount > 0.45 && sprayT <= 0) {
      sprayT = 0.05 / sprayAmount;
      for (const side of [-1, 1]) {
        const bx = p.x + nfx * 0.9 + -nfz * side * 0.7;
        const bz = p.z + nfz * 0.9 + nfx * side * 0.7;
        const out = 1.2 + Math.random() * 1.6;
        emitSpray(bx, bz, -nfz * side * out + vel.x * 0.5, 1.5 + Math.random() * 2 * sf, nfx * side * out + vel.y * 0.5);
      }
    }
    for (let i = 0; i < SPRAY; i++) {
      if (sprayLife[i] <= 0) continue;
      sprayLife[i] -= dt;
      sprayVel[i * 3 + 1] -= 12 * dt;
      sprayPos[i * 3] += sprayVel[i * 3] * dt;
      sprayPos[i * 3 + 1] += sprayVel[i * 3 + 1] * dt;
      sprayPos[i * 3 + 2] += sprayVel[i * 3 + 2] * dt;
      if (sprayLife[i] <= 0 || sprayPos[i * 3 + 1] < 0) { sprayLife[i] = 0; sprayPos[i * 3 + 1] = -10; }
    }
    sprayGeo.attributes.position.needsUpdate = true;
  }

  function teleport(pos: THREE.Vector3, h: number) {
    root.position.set(pos.x, 0, pos.z);
    heading = h;
    root.rotation.y = h;
    vel.set(0, 0);
    yawRate = 0;
    prevFwd = 0;
  }

  return {
    position: root.position,
    get heading() { return heading; },
    get speed() { return vel.length(); },
    get boost() { return boost; },
    update,
    teleport,
  };
}
