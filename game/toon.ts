import * as THREE from 'three';

export const OUTLINE = 0x23263a;

let gradient: THREE.DataTexture | undefined;
function getGradient(): THREE.DataTexture {
  if (!gradient) {
    const data = new Uint8Array([105, 165, 225, 255]);
    gradient = new THREE.DataTexture(data, 4, 1, THREE.RedFormat);
    gradient.minFilter = THREE.NearestFilter;
    gradient.magFilter = THREE.NearestFilter;
    gradient.generateMipmaps = false;
    gradient.needsUpdate = true;
  }
  return gradient;
}

const cache = new Map<string, THREE.MeshToonMaterial>();

/** Cel-shaded material, shared between meshes of the same colour. */
export function toon(color: number, emissive?: number): THREE.MeshToonMaterial {
  const key = `${color}|${emissive ?? ''}`;
  let m = cache.get(key);
  if (!m) {
    m = new THREE.MeshToonMaterial({ color, gradientMap: getGradient() });
    if (emissive !== undefined) {
      m.emissive = new THREE.Color(emissive);
      m.emissiveIntensity = 0.9;
    }
    cache.set(key, m);
  }
  return m;
}

const outlineMat = new THREE.MeshBasicMaterial({ color: OUTLINE, side: THREE.BackSide });

/** Inverted-hull outline: a slightly bigger back-face copy of the mesh. */
export function outline<T extends THREE.Mesh>(mesh: T, t = 0.05): T {
  const g = mesh.geometry;
  if (!g.boundingBox) g.computeBoundingBox();
  const box = g.boundingBox!;
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const f = (v: number) => (v < 1e-3 ? 1 : (v + 2 * t) / v);
  const o = new THREE.Mesh(g, outlineMat);
  o.scale.set(f(size.x), f(size.y), f(size.z));
  o.position.copy(center).sub(center.clone().multiply(o.scale));
  o.raycast = () => {};
  mesh.add(o);
  return mesh;
}

export interface PartOptions {
  /** Outline thickness; 0 for none */
  outline?: number;
  cast?: boolean;
  receive?: boolean;
  emissive?: number;
}

export function part(
  geo: THREE.BufferGeometry,
  color: number,
  { outline: t = 0.05, cast = true, receive = true, emissive }: PartOptions = {},
): THREE.Mesh {
  const m = new THREE.Mesh(geo, toon(color, emissive));
  m.castShadow = cast;
  m.receiveShadow = receive;
  if (t) outline(m, t);
  return m;
}

let vertexColorMat: THREE.MeshToonMaterial | undefined;
/** Cel-shaded material that takes its colours from the geometry's `color` attribute. */
export function toonVertexColors(): THREE.MeshToonMaterial {
  vertexColorMat ??= new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: getGradient() });
  return vertexColorMat;
}
