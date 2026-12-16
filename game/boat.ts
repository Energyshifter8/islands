import * as THREE from 'three';
import { C } from './palette';
import { part } from './toon';
import { angleDiff, clamp, type Vec2 } from './util';

const MAX_SPEED = 15;
const WORLD_RADIUS = 80;

export interface Collider {
  x: number;
  z: number;
  r: number;
}

export interface Boat {
  readonly position: THREE.Vector3;
  /** Facing angle; forward is (sin h, cos h) on the x/z plane */
  readonly heading: number;
  readonly speed: number;
  /** input is screen-relative: x = right, z = down the screen */
  update(dt: number, t: number, input: Vec2, colliders: Collider[]): void;
  teleport(pos: THREE.Vector3, heading: number): void;
}

interface WakePuff {
  m: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  life: number;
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

  const pole = part(new THREE.CylinderGeometry(0.04, 0.04, 1.5, 5), C.dark, { outline: 0 });
  pole.position.set(0, 1.2, -1.2);
  const flagPivot = new THREE.Group();
  flagPivot.position.set(0, 1.75, -1.2);
  const flag = part(new THREE.BoxGeometry(0.03, 0.38, 0.6), C.hazard, { outline: 0.02 });
  flag.position.z = -0.3;
  flagPivot.add(flag);
  body.add(pole, flagPivot);

  // Wake foam puffs, recycled from a pool.
  const wakeGeo = new THREE.CircleGeometry(0.5, 10);
  wakeGeo.rotateX(-Math.PI / 2);
  const wake: WakePuff[] = [];
  for (let i = 0; i < 48; i++) {
    const m = new THREE.Mesh(
      wakeGeo,
      new THREE.MeshBasicMaterial({ color: C.foam, transparent: true, opacity: 0, depthWrite: false }),
    );
    m.visible = false;
    scene.add(m);
    wake.push({ m, life: 0 });
  }

  let heading = Math.PI; // facing north (−z)
  let speed = 0, prevHeading = heading, roll = 0, spawnT = 0, wi = 0, side = 1;

  function update(dt: number, t: number, input: Vec2, colliders: Collider[]) {
    const mag = Math.min(1, Math.hypot(input.x, input.z));
    if (mag > 0.05) {
      const target = Math.atan2(input.x, input.z);
      const diff = angleDiff(heading, target);
      heading += diff * (1 - Math.exp(-dt * 3.2));
      const align = Math.max(0.2, Math.cos(diff));
      speed += (MAX_SPEED * mag * align - speed) * (1 - Math.exp(-dt * 1.5));
    } else {
      speed *= Math.exp(-dt * 1.1);
    }

    const p = root.position;
    p.x += Math.sin(heading) * speed * dt;
    p.z += Math.cos(heading) * speed * dt;

    for (const c of colliders) {
      const dx = p.x - c.x, dz = p.z - c.z;
      const d = Math.hypot(dx, dz);
      if (d < c.r && d > 1e-4) {
        p.x = c.x + (dx / d) * c.r;
        p.z = c.z + (dz / d) * c.r;
        speed *= 0.92;
      }
    }
    const fromCenter = Math.hypot(p.x, p.z);
    if (fromCenter > WORLD_RADIUS) {
      p.x *= WORLD_RADIUS / fromCenter;
      p.z *= WORLD_RADIUS / fromCenter;
      speed *= 0.9;
    }

    root.rotation.y = heading;
    const turnRate = angleDiff(prevHeading, heading) / Math.max(dt, 1e-4);
    prevHeading = heading;
    roll += (clamp(turnRate * 0.12, -0.25, 0.25) - roll) * (1 - Math.exp(-dt * 5));
    body.rotation.z = roll + Math.sin(t * 1.7) * 0.04;
    body.rotation.x = -(speed / MAX_SPEED) * 0.08 + Math.sin(t * 1.3) * 0.03;
    body.position.y = Math.sin(t * 2.1) * 0.08;
    flagPivot.rotation.y = Math.sin(t * 7) * 0.25 + (speed / MAX_SPEED) * 0.1;

    spawnT -= dt;
    if (speed > 2 && spawnT <= 0) {
      spawnT = 0.055;
      side = -side;
      const w = wake[wi++ % wake.length];
      w.life = 1;
      w.m.visible = true;
      const sx = Math.cos(heading) * 0.35 * side, sz = -Math.sin(heading) * 0.35 * side;
      w.m.position.set(p.x - Math.sin(heading) * 1.5 + sx, 0.05, p.z - Math.cos(heading) * 1.5 + sz);
    }
    for (const w of wake) {
      if (!w.m.visible) continue;
      w.life -= dt / 1.3;
      if (w.life <= 0) {
        w.m.visible = false;
        continue;
      }
      w.m.scale.setScalar(0.5 + (1 - w.life) * 2.2);
      w.m.material.opacity = w.life * 0.55;
    }
  }

  function teleport(pos: THREE.Vector3, h: number) {
    root.position.set(pos.x, 0, pos.z);
    heading = prevHeading = h;
    root.rotation.y = h;
    speed = 0;
  }

  return {
    position: root.position,
    get heading() { return heading; },
    get speed() { return speed; },
    update,
    teleport,
  };
}
