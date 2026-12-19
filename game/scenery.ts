import * as THREE from 'three';
import { C } from './palette';
import { part } from './toon';
import { rng } from './util';
import type { Island } from './islands';

export interface Scenery {
  update(dt: number, t: number, shipPos: THREE.Vector3, shipHeading: number): void;
}

// ── buoys ────────────────────────────────────────────────────────
function makeBuoy(color: number): THREE.Group {
  const g = new THREE.Group();
  const float = part(new THREE.CylinderGeometry(0.55, 0.65, 0.5, 10), C.foam, { outline: 0.04 });
  float.position.y = 0.15;
  const band = part(new THREE.CylinderGeometry(0.62, 0.62, 0.14, 10), color, { outline: 0 });
  band.position.y = 0.2;
  const cone = part(new THREE.ConeGeometry(0.42, 1.1, 8), color, { outline: 0.04 });
  cone.position.y = 0.95;
  const pole = part(new THREE.CylinderGeometry(0.04, 0.04, 1.2, 4), C.dark, { outline: 0 });
  pole.position.y = 1.9;
  const flag = part(new THREE.BoxGeometry(0.03, 0.35, 0.55), C.dark, { outline: 0 });
  flag.position.set(0, 2.3, 0.28);
  g.add(float, band, cone, pole, flag);
  return g;
}

// ── seagull ──────────────────────────────────────────────────────
function makeGull(): { group: THREE.Group; left: THREE.Group; right: THREE.Group } {
  const group = new THREE.Group();
  const body = part(new THREE.BoxGeometry(0.28, 0.24, 0.8), 0xffffff, { outline: 0.03 });
  const beak = part(new THREE.ConeGeometry(0.06, 0.2, 4), C.hazard, { outline: 0 });
  beak.rotation.x = Math.PI / 2;
  beak.position.z = 0.5;
  group.add(body, beak);
  const wing = (side: number) => {
    const pivot = new THREE.Group();
    pivot.position.x = side * 0.12;
    const w = part(new THREE.BoxGeometry(0.9, 0.04, 0.34), 0xffffff, { outline: 0.03 });
    w.position.x = side * 0.45;
    const tip = part(new THREE.BoxGeometry(0.3, 0.045, 0.3), C.dark, { outline: 0 });
    tip.position.x = side * 0.95;
    pivot.add(w, tip);
    group.add(pivot);
    return pivot;
  };
  const left = wing(1), right = wing(-1);
  return { group, left, right };
}

// ── dolphin ──────────────────────────────────────────────────────
function makeDolphin(): THREE.Group {
  const g = new THREE.Group();
  const bodyGeo = new THREE.SphereGeometry(0.5, 10, 8);
  bodyGeo.scale(0.9, 0.85, 2.6);
  const body = part(bodyGeo, 0x6c8fb3, { outline: 0.05 });
  const belly = part(new THREE.SphereGeometry(0.42, 8, 6).scale(0.8, 0.6, 2.2), 0xdfe9f2, { outline: 0 });
  belly.position.y = -0.14;
  const fin = part(new THREE.ConeGeometry(0.18, 0.55, 4), 0x5a7c9e, { outline: 0.03 });
  fin.position.set(0, 0.55, -0.15);
  fin.rotation.x = -0.4;
  const tail = part(new THREE.BoxGeometry(0.9, 0.08, 0.35), 0x5a7c9e, { outline: 0.03 });
  tail.position.z = -1.35;
  const nose = part(new THREE.ConeGeometry(0.14, 0.4, 6), 0x6c8fb3, { outline: 0 });
  nose.rotation.x = Math.PI / 2;
  nose.position.z = 1.35;
  g.add(body, belly, fin, tail, nose);
  g.visible = false;
  return g;
}

function makeSplash(): THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial> {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.6, 0.95, 20).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: C.foam, transparent: true, opacity: 0, depthWrite: false }),
  );
  ring.position.y = 0.06;
  ring.visible = false;
  return ring;
}

/** Things that make the sea feel alive: buoys, gulls, dolphins. */
export function createScenery(scene: THREE.Scene, islands: Island[]): Scenery {
  const rand = rng(777);

  // Buoys mark the way in to each island's pier: red on one side, green on the other.
  const buoys: { g: THREE.Group; phase: number; y: number }[] = [];
  for (const isl of islands) {
    // direction from the island out along its pier
    const ax = isl.dockPoint.x - isl.x, az = isl.dockPoint.z - isl.z;
    const len = Math.hypot(ax, az);
    const ux = ax / len, uz = az / len;
    const d = len + 9;
    for (const side of [-1, 1]) {
      const g = makeBuoy(side < 0 ? 0xd94a4a : 0x2fae7a);
      g.position.set(isl.x + ux * d - uz * side * 6.5, 0, isl.z + uz * d + ux * side * 6.5);
      scene.add(g);
      buoys.push({ g, phase: rand() * 6.28, y: 0 });
    }
  }

  // Gulls circle above the islands.
  const gulls = Array.from({ length: Math.max(9, islands.length + 2) }, (_, i) => {
    const { group, left, right } = makeGull();
    scene.add(group);
    const home = islands[i % islands.length];
    return {
      group, left, right,
      cx: home.x + (rand() - 0.5) * 8,
      cz: home.z + (rand() - 0.5) * 8,
      radius: 7 + rand() * 9,
      height: 17 + rand() * 7,
      speed: (0.35 + rand() * 0.3) * (rand() < 0.5 ? -1 : 1),
      angle: rand() * Math.PI * 2,
      flap: rand() * 10,
    };
  });

  // Dolphins leap now and then in front of the ship.
  const dolphins = Array.from({ length: 2 }, () => {
    const g = makeDolphin();
    const splashIn = makeSplash(), splashOut = makeSplash();
    scene.add(g, splashIn, splashOut);
    return {
      g, splashIn, splashOut,
      wait: 3 + rand() * 5, // seconds until next jump
      u: -1,                // jump progress 0..1, -1 = underwater
      from: new THREE.Vector3(),
      dir: new THREE.Vector3(),
      splashT: [9, 9] as [number, number],
    };
  });
  const JUMP_TIME = 1.25, JUMP_LEN = 6, JUMP_H = 2.4;

  function update(dt: number, t: number, shipPos: THREE.Vector3, heading: number) {
    for (const b of buoys) {
      b.g.position.y = Math.sin(t * 1.8 + b.phase) * 0.12 - 0.05;
      b.g.rotation.z = Math.sin(t * 1.3 + b.phase) * 0.12;
      b.g.rotation.x = Math.cos(t * 1.1 + b.phase) * 0.1;
    }

    for (const g of gulls) {
      g.angle += g.speed * dt / (g.radius / 8);
      const x = g.cx + Math.cos(g.angle) * g.radius;
      const z = g.cz + Math.sin(g.angle) * g.radius;
      g.group.position.set(x, g.height + Math.sin(t * 0.8 + g.flap) * 0.8, z);
      // face along the circle
      const tx = -Math.sin(g.angle) * Math.sign(g.speed), tz = Math.cos(g.angle) * Math.sign(g.speed);
      g.group.rotation.set(0, Math.atan2(tx, tz), -Math.sign(g.speed) * 0.35);
      // flap in bursts, glide in between
      const flapping = Math.sin(t * 0.7 + g.flap) > -0.2;
      const w = flapping ? Math.sin(t * 9 + g.flap) * 0.6 : 0.12;
      g.left.rotation.z = w;
      g.right.rotation.z = -w;
    }

    const fx = Math.sin(heading), fz = Math.cos(heading);
    for (const d of dolphins) {
      for (let k = 0; k < 2; k++) {
        const ring = k === 0 ? d.splashIn : d.splashOut;
        d.splashT[k] += dt;
        const s = d.splashT[k];
        ring.visible = s < 0.9;
        if (ring.visible) {
          ring.scale.setScalar(1 + s * 3);
          ring.material.opacity = (1 - s / 0.9) * 0.8;
        }
      }
      if (d.u < 0) {
        d.wait -= dt;
        if (d.wait <= 0) {
          // pick a spot ahead of the ship, off to one side
          const ahead = 26 + rand() * 18, side = (rand() - 0.5) * 34;
          d.from.set(shipPos.x + fx * ahead - fz * side, 0, shipPos.z + fz * ahead + fx * side);
          const a = rand() * Math.PI * 2;
          d.dir.set(Math.sin(a), 0, Math.cos(a));
          d.u = 0;
          d.g.visible = true;
          d.splashIn.position.set(d.from.x, 0.06, d.from.z);
          d.splashT[0] = 0;
        }
        continue;
      }
      d.u += dt / JUMP_TIME;
      if (d.u >= 1) {
        d.u = -1;
        d.g.visible = false;
        d.wait = 4 + rand() * 7;
        d.splashOut.position.set(d.from.x + d.dir.x * JUMP_LEN, 0.06, d.from.z + d.dir.z * JUMP_LEN);
        d.splashT[1] = 0;
        continue;
      }
      const u = d.u;
      d.g.position.set(d.from.x + d.dir.x * JUMP_LEN * u, Math.sin(Math.PI * u) * JUMP_H - 0.6, d.from.z + d.dir.z * JUMP_LEN * u);
      const slope = Math.cos(Math.PI * u) * Math.PI * JUMP_H / JUMP_LEN;
      d.g.rotation.set(-Math.atan(slope), Math.atan2(d.dir.x, d.dir.z), 0, 'YXZ');
    }
  }

  return { update };
}
