import * as THREE from 'three';
import { C } from './palette';

export interface Bursts {
  fire(pos: THREE.Vector3): void;
  update(dt: number): void;
}

interface Confetto {
  m: THREE.Mesh;
  v: THREE.Vector3;
  life: number;
}

/** Confetti burst when a building is finished. */
export function createBursts(scene: THREE.Scene): Bursts {
  const geo = new THREE.BoxGeometry(0.28, 0.28, 0.08);
  const colors = [C.hazard, C.hull, C.foam, C.leaf2, 0x3d8fd1];
  const pool: Confetto[] = [];
  for (let i = 0; i < 70; i++) {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: colors[i % colors.length] }));
    m.visible = false;
    scene.add(m);
    pool.push({ m, v: new THREE.Vector3(), life: 0 });
  }

  function fire(pos: THREE.Vector3) {
    let n = 0;
    for (const p of pool) {
      if (p.m.visible) continue;
      const a = Math.random() * Math.PI * 2;
      const out = 2 + Math.random() * 4;
      p.v.set(Math.cos(a) * out, 7 + Math.random() * 6, Math.sin(a) * out);
      p.m.position.copy(pos);
      p.life = 1.8;
      p.m.visible = true;
      if (++n >= 45) break;
    }
  }

  function update(dt: number) {
    for (const p of pool) {
      if (!p.m.visible) continue;
      p.v.y -= 16 * dt;
      p.m.position.addScaledVector(p.v, dt);
      p.m.rotation.x += dt * 6;
      p.m.rotation.y += dt * 4;
      p.life -= dt;
      p.m.scale.setScalar(Math.min(1, p.life));
      if (p.life <= 0 || p.m.position.y < 0) p.m.visible = false;
    }
  }

  return { fire, update };
}
