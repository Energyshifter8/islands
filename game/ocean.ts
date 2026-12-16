import * as THREE from 'three';
import { C } from './palette';

export interface Spot {
  x: number;
  z: number;
  r: number;
}

export interface Ocean {
  mesh: THREE.Mesh;
  update: (t: number, camPos: THREE.Vector3, center: THREE.Vector3) => void;
}

const MAX = 16;

/** Toon sea. Water is lighter near islands, with foam rings rolling off the shore. */
export function createOcean(spots: Spot[]): Ocean {
  const list: THREE.Vector3[] = [];
  for (let i = 0; i < MAX; i++) {
    const s = spots[i];
    list.push(s ? new THREE.Vector3(s.x, s.z, s.r) : new THREE.Vector3(1e4, 1e4, 0));
  }

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIslands: { value: list },
      uDeep: { value: new THREE.Color(C.deep) },
      uShallow: { value: new THREE.Color(C.shallow) },
      uFoam: { value: new THREE.Color(C.foam) },
      uFog: { value: new THREE.Color(C.sky) },
      uCam: { value: new THREE.Vector3() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vW;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uIslands[${MAX}];
      uniform vec3 uDeep, uShallow, uFoam, uFog, uCam;
      varying vec3 vW;

      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x),
                   mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
      }

      void main() {
        vec2 p = vW.xz;
        float d = 1e4;
        for (int i = 0; i < ${MAX}; i++) {
          vec3 s = uIslands[i];
          float wob = noise(p * 0.35 + float(i) * 7.0) * 0.9;
          d = min(d, length(p - s.xy) - s.z * 1.2 - wob);
        }

        float shallow = 1.0 - smoothstep(0.0, 15.0, d);
        vec3 col = mix(uDeep, uShallow, shallow * shallow);

        // slow drifting light patches on open water
        float n = noise(p * 0.05 + vec2(uTime * 0.03, uTime * 0.02));
        float n2 = noise(p * 0.18 - vec2(uTime * 0.05, 0.0));
        col += (n * 0.6 + n2 * 0.4 - 0.5) * 0.08 * (1.0 - shallow);

        // shore waves rolling outward + contact foam
        float ring = sin(d * 2.0 - uTime * 2.2 + n2 * 2.0);
        float foam = smoothstep(0.7, 0.95, ring) * (1.0 - smoothstep(0.0, 6.0, d));
        foam += 1.0 - smoothstep(0.0, 0.7, d + 0.25);
        col = mix(col, uFoam, clamp(foam, 0.0, 1.0) * 0.85);

        // glints
        float g = step(0.985, noise(p * 1.6 + vec2(uTime * 0.7, -uTime * 0.4)));
        col += g * 0.18 * (1.0 - shallow);

        float dist = length(vW - uCam);
        col = mix(col, uFog, smoothstep(150.0, 330.0, dist));

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const geo = new THREE.PlaneGeometry(1400, 1400);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, material);

  function update(t: number, camPos: THREE.Vector3, center: THREE.Vector3) {
    material.uniforms.uTime.value = t;
    material.uniforms.uCam.value.copy(camPos);
    mesh.position.set(Math.round(center.x / 50) * 50, 0, Math.round(center.z / 50) * 50);
  }

  return { mesh, update };
}
