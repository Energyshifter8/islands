import * as THREE from 'three';
import { toon } from '../toon';

/**
 * Cel-shaded material with a soft emissive rim: edges that turn away from the
 * camera glow in `rim` colour, so the monument reads against sky and sea.
 */
export function rimToon(color: THREE.ColorRepresentation, rim: THREE.ColorRepresentation, strength = 0.9): THREE.MeshToonMaterial {
  const base = toon(0xffffff); // borrow the shared gradient map
  const m = new THREE.MeshToonMaterial({ color, gradientMap: base.gradientMap });
  const uniforms = { uRim: { value: new THREE.Color(rim) }, uRimStrength: { value: strength } };
  m.userData.rim = uniforms;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uRim;\nuniform float uRimStrength;')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float rimK = 1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0);
        totalEmissiveRadiance += uRim * pow(rimK, 2.6) * uRimStrength;`,
      );
  };
  m.customProgramCacheKey = () => 'rimToon';
  return m;
}

/** Soft round glow, for sprites (drawn once, shared). */
let glowTex: THREE.CanvasTexture | undefined;
export function glowTexture(): THREE.CanvasTexture {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  glowTex = new THREE.CanvasTexture(c);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  return glowTex;
}
