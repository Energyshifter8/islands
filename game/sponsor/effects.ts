import * as THREE from 'three';

/** Every effect fades with distance through this one uniform, so far away they cost nothing to look at. */
export type FadeUniform = { value: number };

const header = /* glsl */ `
  uniform float uTime;
  uniform float uFade;
`;

/**
 * Sparkles drifting up and round the logo: one Points draw call, all motion on the GPU.
 */
export function sparkles(count: number, radius: [number, number], height: number, colors: THREE.Color[], time: { value: number }, fade: FadeUniform): THREE.Points {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3); // unused (the shader computes positions) but three needs it
  const seed = new Float32Array(count * 4);
  const col = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    for (let k = 0; k < 4; k++) seed[i * 4 + k] = Math.random();
    const c = colors[i % colors.length];
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
  geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Math.max(radius[1], height));

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: time, uFade: fade,
      uR: { value: new THREE.Vector2(...radius) },
      uH: { value: height },
      uPx: { value: Math.min(window.devicePixelRatio, 2) * 420 },
    },
    vertexShader: /* glsl */ `
      ${header}
      uniform vec2 uR;
      uniform float uH, uPx;
      attribute vec4 aSeed;
      attribute vec3 aColor;
      varying vec3 vColor;
      varying float vA;
      void main() {
        float life = fract(uTime * (0.025 + aSeed.z * 0.035) + aSeed.x);
        float ang = aSeed.y * 6.2832 + uTime * (0.08 + aSeed.w * 0.1) * (aSeed.z > 0.5 ? 1.0 : -1.0);
        float r = mix(uR.x, uR.y, aSeed.w) * (1.0 + 0.15 * sin(uTime * 0.7 + aSeed.x * 9.0));
        vec3 p = vec3(cos(ang) * r, life * uH, sin(ang) * r);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float twinkle = 0.55 + 0.45 * sin(uTime * (2.0 + aSeed.z * 3.0) + aSeed.y * 30.0);
        vA = sin(life * 3.1416) * twinkle * uFade;
        vColor = aColor;
        gl_PointSize = (1.4 + aSeed.z * 1.6) * uPx / -mv.z;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vA;
      void main() {
        vec2 q = gl_PointCoord - 0.5;
        float d = length(q);
        // round core + a little four-pointed star
        float core = smoothstep(0.5, 0.0, d);
        float star = max(0.0, 1.0 - abs(q.x * q.y) * 90.0 - d * 2.0);
        float a = (core * core * 0.8 + star) * vA;
        if (a < 0.01) discard;
        gl_FragColor = vec4(mix(vColor, vec3(1.0), 0.35), min(a, 1.0)); // additive: three multiplies by alpha
        #include <colorspace_fragment>
      }
    `,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return pts;
}

/** A flat glowing band on the ground (under the ring): soft, breathing light. */
export function glowBand(rIn: number, rOut: number, color: THREE.Color, time: { value: number }, fade: FadeUniform): THREE.Mesh {
  const geo = new THREE.RingGeometry(rIn, rOut, 96, 1).rotateX(-Math.PI / 2);
  const mid = (rIn + rOut) / 2, half = (rOut - rIn) / 2;
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: time, uFade: fade, uColor: { value: color }, uMid: { value: mid }, uHalf: { value: half } },
    vertexShader: /* glsl */ `
      varying vec2 vP;
      void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      ${header}
      uniform vec3 uColor;
      uniform float uMid, uHalf;
      varying vec2 vP;
      void main() {
        float d = abs(length(vP) - uMid) / uHalf;
        float breathe = 0.75 + 0.25 * sin(uTime * 1.3);
        float a = pow(1.0 - clamp(d, 0.0, 1.0), 2.2) * 0.55 * breathe * uFade;
        gl_FragColor = vec4(uColor, a);
        #include <colorspace_fragment>
      }
    `,
  });
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = 2;
  return m;
}

/**
 * Light from the monument mirrored on the sea: shimmering brand-coloured streaks on the
 * water between the island and the viewer. The mesh lies along +z from its origin.
 */
export function waterGlow(width: number, length: number, near: THREE.Color, far: THREE.Color, time: { value: number }, fade: FadeUniform): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(width, length, 1, 1).rotateX(-Math.PI / 2).translate(0, 0, length / 2);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: time, uFade: fade, uNear: { value: near }, uFar: { value: far } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      ${header}
      uniform vec3 uNear, uFar;
      varying vec2 vUv;
      void main() {
        float along = vUv.y;                // 0 at the island, 1 far out
        float across = abs(vUv.x - 0.5) * 2.0;
        float wob = sin(vUv.x * 9.0 + uTime * 0.9) * 1.6 + sin(vUv.x * 23.0 - uTime * 1.7) * 0.6;
        float bands = smoothstep(0.35, 1.0, sin(along * 70.0 - uTime * 1.2 + wob));
        float width = 1.0 - smoothstep(0.15 + along * 0.35, 0.55 + along * 0.45, across);
        float a = bands * width * pow(1.0 - along, 1.4) * 0.75 * uFade;
        gl_FragColor = vec4(mix(uNear, uFar, along), a);
        #include <colorspace_fragment>
      }
    `,
  });
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = 1;
  return m;
}

/** Gentle waves rolling out from the shore: thin foam rings that fade as they go. */
export function shoreWaves(shore: number, reach: number, time: { value: number }, fade: FadeUniform): THREE.Mesh {
  const geo = new THREE.RingGeometry(shore - 1, shore + reach, 128, 1).rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: time, uFade: fade, uShore: { value: shore }, uReach: { value: reach } },
    vertexShader: /* glsl */ `
      varying vec2 vP;
      void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      ${header}
      uniform float uShore, uReach;
      varying vec2 vP;
      void main() {
        float ang = atan(vP.y, vP.x);
        float d = length(vP) - uShore + sin(ang * 7.0 + uTime * 0.4) * 1.2 + sin(ang * 13.0 - uTime * 0.3) * 0.6;
        float band = fract((d - uTime * 2.0) / 8.0);
        float line = smoothstep(0.0, 0.06, band) * (1.0 - smoothstep(0.06, 0.2, band));
        // broken crests, like real foam
        line *= smoothstep(-0.3, 0.6, sin(ang * 31.0 + floor((d - uTime * 2.0) / 8.0) * 2.3));
        float a = line * (1.0 - smoothstep(0.0, uReach, d)) * smoothstep(-1.0, 1.5, d) * 0.55 * uFade;
        gl_FragColor = vec4(vec3(0.96, 0.99, 0.97), a);
      }
    `,
  });
  const m = new THREE.Mesh(geo, mat);
  m.position.y = 0.04;
  m.renderOrder = 1;
  return m;
}
