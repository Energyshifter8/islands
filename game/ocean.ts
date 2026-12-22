import * as THREE from 'three';
import { C } from './palette';
import { SHORE } from './islands';

/** Shore distances are computed for this many islands per pixel: the nearest ones to the camera */
const MAX = 16;

export interface Spot {
  x: number;
  z: number;
  r: number;
}

export interface Ocean {
  mesh: THREE.Mesh;
  update: (t: number, camPos: THREE.Vector3, center: THREE.Vector3, fog: THREE.Fog) => void;
}

/**
 * Map-style sea: water gets lighter near the islands, white contour lines ring
 * each shore and meander across open water, foam laps the beaches and little
 * star-shaped glints twinkle on the surface.
 */
export function createOcean(spots: Spot[]): Ocean {
  const all = spots;
  const list: THREE.Vector3[] = Array.from({ length: MAX }, () => new THREE.Vector3(1e5, 1e5, 0));
  const order: { s: Spot; d: number }[] = [];
  const lastPick = new THREE.Vector2();
  /** Hand the shader the MAX islands nearest the camera (the rest are lost in the fog anyway). */
  function pick(cx: number, cz: number) {
    order.length = 0;
    for (const s of all) order.push({ s, d: Math.hypot(s.x - cx, s.z - cz) - s.r * SHORE });
    order.sort((a, b) => a.d - b.d);
    for (let i = 0; i < MAX; i++) {
      const s = order[i]?.s;
      if (s) list[i].set(s.x, s.z, s.r * SHORE);
      else list[i].set(1e5, 1e5, 0);
    }
    lastPick.set(cx, cz);
  }
  pick(0, 0);

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIslands: { value: list },
      uDeep: { value: new THREE.Color(0x1c5f97) },
      uMid: { value: new THREE.Color(0x2d8fc2) },
      uShallow: { value: new THREE.Color(0x76dcd2) },
      uLine: { value: new THREE.Color(0xe9fbff) },
      uFoam: { value: new THREE.Color(C.foam) },
      uFog: { value: new THREE.Color(C.sky) },
      uCam: { value: new THREE.Vector3() },
      uFogRange: { value: new THREE.Vector2(200, 420) },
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
      uniform vec3 uDeep, uMid, uShallow, uLine, uFoam, uFog, uCam;
      uniform vec2 uFogRange;
      varying vec3 vW;

      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x),
                   mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
      }
      float fbm(vec2 p) {
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 3; i++) { v += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; }
        return v;
      }
      // thin anti-aliased line wherever x crosses a whole number
      float isoLine(float x, float widthPx) {
        float fw = max(fwidth(x), 1e-4);
        float g = abs(fract(x - 0.5) - 0.5) / fw;
        return (1.0 - smoothstep(widthPx * 0.5, widthPx * 0.5 + 1.0, g)) * (1.0 - smoothstep(0.18, 0.45, fw));
      }

      void main() {
        vec2 p = vW.xz;

        // distance to the nearest shoreline (slightly ragged)
        float d = 1e4;
        for (int i = 0; i < ${MAX}; i++) {
          vec3 s = uIslands[i];
          d = min(d, length(p - s.xy) - s.z);
        }
        d -= (noise(p * 0.45) - 0.5) * 0.7;

        // water colour by depth
        float shallow = 1.0 - smoothstep(0.0, 8.0, d);
        float mid = 1.0 - smoothstep(4.0, 34.0, d);
        vec3 col = mix(uDeep, uMid, mid);
        col = mix(col, uShallow, shallow * shallow * 0.9 + shallow * 0.1);

        // contour lines: the shore distance, bent by slow noise so lines wander
        vec2 drift = vec2(uTime * 0.012, -uTime * 0.009);
        float warp = fbm(p * 0.028 + drift) * 15.0 + noise(p * 0.09 - drift * 2.0) * 2.5;
        float depth = d * mix(1.0, 0.55, smoothstep(5.0, 40.0, d)) + warp * smoothstep(0.0, 12.0, d);
        float lines = isoLine(depth / 3.2, 1.3);
        // a second, fainter set halfway between in the shallows
        lines += isoLine(depth / 3.2 + 0.5, 0.9) * 0.45 * shallow;
        float lineAlpha = mix(0.38, 0.75, shallow);
        col = mix(col, uLine, clamp(lines, 0.0, 1.0) * lineAlpha);

        // surf: thin lines rolling out from the beach
        float surf = isoLine((d - uTime * 0.55) / 1.6, 1.6) * (1.0 - smoothstep(0.5, 5.0, d));
        col = mix(col, uFoam, surf * 0.8);
        // foam lapping the sand
        float lap = d - 0.35 - (noise(p * 0.9 + vec2(uTime * 0.4, 0.0)) - 0.5) * 0.9 - sin(uTime * 1.6) * 0.15;
        col = mix(col, uFoam, (1.0 - smoothstep(0.0, 0.45, lap)) * 0.95);

        // four-pointed glints that twinkle
        float cellSize = 7.5;
        vec2 cell = floor(p / cellSize);
        vec2 c = (cell + 0.2 + vec2(hash(cell), hash(cell + 17.3)) * 0.6) * cellSize;
        vec2 q = p - c;
        float twinkle = pow(0.5 + 0.5 * sin(uTime * 2.2 + hash(cell + 3.1) * 40.0), 8.0);
        float star = max(0.0, 1.0 - abs(q.x * q.y) * 30.0 - length(q) * 1.5);
        star *= step(0.5, hash(cell + 9.7)) * twinkle * (1.0 - smoothstep(0.04, 0.12, fwidth(p.x)));
        col = mix(col, vec3(1.0), clamp(star * 1.6, 0.0, 1.0));

        float dist = length(vW - uCam);
        col = mix(col, uFog, smoothstep(uFogRange.x, uFogRange.y, dist));

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const geo = new THREE.PlaneGeometry(1400, 1400);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, material);

  function update(t: number, camPos: THREE.Vector3, center: THREE.Vector3, fog: THREE.Fog) {
    material.uniforms.uTime.value = t;
    material.uniforms.uFogRange.value.set(fog.near, fog.far * 0.98);
    if (Math.hypot(camPos.x - lastPick.x, camPos.z - lastPick.y) > 12) pick(camPos.x, camPos.z);
    material.uniforms.uCam.value.copy(camPos);
    mesh.position.set(Math.round(center.x / 50) * 50, 0, Math.round(center.z / 50) * 50);
  }

  return { mesh, update };
}
