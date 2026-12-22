import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { C } from './palette';
import { toon } from './toon';
import { rng } from './util';

export interface Sky {
  update(dt: number, camPos: THREE.Vector3): void;
  /** Blend the sky toward another top and horizon colour (k = 0…1) */
  setTint(top: THREE.Color, horizon: THREE.Color, k: number): void;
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
  for (let i = 0; i < 24; i++) {
    const g = new THREE.Group();
    const n = 3 + Math.floor(rand() * 3);
    // all puffs of one cloud in one mesh: one draw call per cloud
    const puffs: THREE.BufferGeometry[] = [];
    for (let k = 0; k < n; k++) {
      const s = 2.5 + rand() * 2.5;
      puffs.push(puff.clone().scale(s * 1.3, s * 0.75, s).translate((k - n / 2) * 3 + rand() * 1.5, rand() * 1.2, rand() * 2 - 1));
    }
    const m = new THREE.Mesh(mergeGeometries(puffs), cloudMat);
    puffs.forEach((p) => p.dispose());
    m.castShadow = true;
    g.add(m);
    const a = rand() * Math.PI * 2, d = 40 + rand() * 340;
    g.position.set(Math.cos(a) * d, 46 + rand() * 26, Math.sin(a) * d);
    g.rotation.y = rand() * Math.PI;
    scene.add(g);
    clouds.push(g);
  }

  // ── horizon hills: a ring that travels with the camera, so they always sit on the horizon ──
  const hills = new THREE.Group();
  scene.add(hills);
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
    hills.add(hill);
  }

  function update(dt: number, camPos: THREE.Vector3) {
    dome.position.copy(camPos);
    hills.position.set(camPos.x, 0, camPos.z);
    for (const c of clouds) {
      c.position.x += dt * 1.6;
      // keep the clouds around the camera as it travels
      if (c.position.x - camPos.x > 400) c.position.x -= 800;
      else if (c.position.x - camPos.x < -400) c.position.x += 800;
      if (c.position.z - camPos.z > 400) c.position.z -= 800;
      else if (c.position.z - camPos.z < -400) c.position.z += 800;
    }
  }

  const baseTop = new THREE.Color(0x5fb0de), baseHorizon = new THREE.Color(C.sky);
  const uniforms = (dome.material as THREE.ShaderMaterial).uniforms;
  function setTint(top: THREE.Color, horizon: THREE.Color, k: number) {
    uniforms.uTop.value.copy(baseTop).lerp(top, k);
    uniforms.uHorizon.value.copy(baseHorizon).lerp(horizon, k);
  }

  return { update, setTint };
}
