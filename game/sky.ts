import * as THREE from 'three';
import { C } from './palette';
import { toon } from './toon';
import { rng } from './util';

export interface Sky {
  update(dt: number, camPos: THREE.Vector3): void;
}

/** Gradient sky dome, drifting low-poly clouds, and hazy hills on the horizon. */
export function createSky(scene: THREE.Scene): Sky {
  // ── dome ──
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(540, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTop: { value: new THREE.Color(0x5fb0de) },
        uHorizon: { value: new THREE.Color(C.sky) },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTop, uHorizon;
        varying vec3 vDir;
        void main() {
          float h = clamp(vDir.y, 0.0, 1.0);
          gl_FragColor = vec4(mix(uHorizon, uTop, pow(h, 0.55)), 1.0);
          #include <colorspace_fragment>
        }
      `,
    }),
  );
  dome.renderOrder = -1;
  scene.add(dome);

  const rand = rng(4242);

  // ── clouds ──
  const cloudMat = toon(0xffffff);
  const puff = new THREE.IcosahedronGeometry(1, 1);
  const clouds: THREE.Group[] = [];
  for (let i = 0; i < 14; i++) {
    const g = new THREE.Group();
    const n = 3 + Math.floor(rand() * 3);
    for (let k = 0; k < n; k++) {
      const m = new THREE.Mesh(puff, cloudMat);
      const s = 2.5 + rand() * 2.5;
      m.scale.set(s * 1.3, s * 0.75, s);
      m.position.set((k - n / 2) * 3 + rand() * 1.5, rand() * 1.2, rand() * 2 - 1);
      m.castShadow = true;
      g.add(m);
    }
    const a = rand() * Math.PI * 2, d = 40 + rand() * 240;
    g.position.set(Math.cos(a) * d, 46 + rand() * 26, Math.sin(a) * d);
    g.rotation.y = rand() * Math.PI;
    scene.add(g);
    clouds.push(g);
  }

  // ── horizon hills (far away, softened by fog) ──
  const hillColors = [0x7fae86, 0x8fb99a, 0x6f9f86, 0x9cc1a6];
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + rand() * 0.15;
    const d = 310 + rand() * 60;
    const radius = 30 + rand() * 34;
    const hill = new THREE.Mesh(
      new THREE.ConeGeometry(radius, 16 + rand() * 30, 7 + Math.floor(rand() * 3)),
      toon(hillColors[i % hillColors.length]),
    );
    hill.position.set(Math.cos(a) * d, 2, Math.sin(a) * d);
    hill.rotation.y = rand() * 3;
    scene.add(hill);
  }

  function update(dt: number, camPos: THREE.Vector3) {
    dome.position.copy(camPos);
    for (const c of clouds) {
      c.position.x += dt * 1.6;
      if (c.position.x > 300) c.position.x -= 600;
    }
  }

  return { update };
}
