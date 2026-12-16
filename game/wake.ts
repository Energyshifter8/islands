import * as THREE from 'three';
import { C } from './palette';

const N = 72;      // samples kept along the trail
const LIFE = 2.8;  // seconds a wake sample lives

interface Sample {
  x: number;
  z: number;
  /** boat's right vector when the sample was dropped */
  rx: number;
  rz: number;
  t: number;
  /** 0..1, how strong the wake was (depends on speed) */
  s: number;
}

interface RibbonSpec {
  side: number;    // -1 left arm, +1 right arm, 0 centre wash
  offset: number;  // distance from the centre line at birth
  spread: number;  // how fast the arm moves outward (units/s at full strength)
  width: number;   // width at birth
  grow: number;    // width growth per second
  alpha: number;
}

const RIBBONS: RibbonSpec[] = [
  { side: -1, offset: 0.7, spread: 4.2, width: 0.28, grow: 0.35, alpha: 0.9 },
  { side: 1, offset: 0.7, spread: 4.2, width: 0.28, grow: 0.35, alpha: 0.9 },
  { side: 0, offset: 0, spread: 0, width: 1.1, grow: 1.4, alpha: 0.6 },
];

const vertexShader = /* glsl */ `
  attribute float aAlpha;
  attribute float aAcross;
  attribute float aAlong;
  varying float vAlpha;
  varying float vAcross;
  varying float vAlong;
  void main() {
    vAlpha = aAlpha;
    vAcross = aAcross;
    vAlong = aAlong;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const fragmentShader = /* glsl */ `
  uniform vec3 uColor;
  varying float vAlpha;
  varying float vAcross;
  varying float vAlong;
  void main() {
    float edge = 1.0 - smoothstep(0.55, 1.0, abs(vAcross));
    float broken = 0.65 + 0.35 * sin(vAlong * 2.3 + vAcross * 4.0);
    float a = vAlpha * edge * broken;
    if (a < 0.02) discard;
    gl_FragColor = vec4(uColor, a);
    #include <colorspace_fragment>
  }
`;

export interface Wake {
  update(t: number, stern: THREE.Vector3, rightX: number, rightZ: number, speed: number): void;
}

/** V-shaped foam trail behind the boat, built from three ribbons. */
export function createWake(scene: THREE.Scene): Wake {
  const samples: Sample[] = [];
  const material = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(C.foam) } },
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });

  const ribbons = RIBBONS.map((spec) => {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(N * 2 * 3);
    const alpha = new Float32Array(N * 2);
    const across = new Float32Array(N * 2);
    const along = new Float32Array(N * 2);
    for (let i = 0; i < N; i++) { across[i * 2] = -1; across[i * 2 + 1] = 1; }
    const index: number[] = [];
    for (let i = 0; i < N - 1; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      index.push(a, c, b, b, c, d);
    }
    geo.setIndex(index);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aAcross', new THREE.BufferAttribute(across, 1));
    geo.setAttribute('aAlong', new THREE.BufferAttribute(along, 1).setUsage(THREE.DynamicDrawUsage));
    const mesh = new THREE.Mesh(geo, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 1;
    scene.add(mesh);
    return { spec, geo, pos, alpha, along };
  });

  let lastT = -1;

  function update(t: number, stern: THREE.Vector3, rx: number, rz: number, speed: number) {
    const strength = Math.min(1, Math.max(0, (speed - 0.8) / 12));
    const head = samples[0];
    const moved = head ? Math.hypot(stern.x - head.x, stern.z - head.z) : Infinity;
    if (strength > 0 && (moved > 0.45 || t - lastT > 0.12)) {
      samples.unshift({ x: stern.x, z: stern.z, rx, rz, t, s: strength });
      if (samples.length > N - 1) samples.pop();
      lastT = t;
    }

    for (const r of ribbons) {
      const { spec, pos, alpha, along } = r;
      for (let i = 0; i < N; i++) {
        // vertex pair 0 follows the boat live; the rest come from samples
        const s: Sample | undefined = i === 0 ? { x: stern.x, z: stern.z, rx, rz, t, s: strength } : samples[i - 1];
        const o = i * 6, a = i * 2;
        if (!s) {
          alpha[a] = alpha[a + 1] = 0;
          const prev = i > 0 ? (i - 1) * 6 : 0;
          for (let k = 0; k < 6; k++) pos[o + k] = pos[prev + (k % 3)];
          continue;
        }
        const age = t - s.t;
        const k = age / LIFE;
        const off = spec.side * (spec.offset + spec.spread * age * s.s);
        const cx = s.x + s.rx * off, cz = s.z + s.rz * off;
        const w = (spec.width + spec.grow * age) * 0.5;
        pos[o] = cx - s.rx * w; pos[o + 1] = 0.05; pos[o + 2] = cz - s.rz * w;
        pos[o + 3] = cx + s.rx * w; pos[o + 4] = 0.05; pos[o + 5] = cz + s.rz * w;
        const fade = k >= 1 ? 0 : Math.pow(1 - k, 1.6) * s.s * spec.alpha * Math.min(1, age * 6 + 0.25);
        alpha[a] = alpha[a + 1] = fade;
        along[a] = along[a + 1] = s.x * 0.7 + s.z * 0.7;
      }
      r.geo.attributes.position.needsUpdate = true;
      r.geo.attributes.aAlpha.needsUpdate = true;
      r.geo.attributes.aAlong.needsUpdate = true;
    }
  }

  return { update };
}
