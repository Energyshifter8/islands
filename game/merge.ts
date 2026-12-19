import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Bakes every static mesh under `group` into one mesh per material, so an
 * island with hundreds of trees, lamps and outlines costs a handful of draw
 * calls. Anything inside `keep` (e.g. the animated construction site) is left alone.
 */
export function mergeStatic(group: THREE.Group, keep: THREE.Object3D[] = []): void {
  group.updateMatrixWorld(true);
  const toGroup = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const kept = new Set<THREE.Object3D>(keep);
  const buckets = new Map<string, { material: THREE.Material; cast: boolean; receive: boolean; geos: THREE.BufferGeometry[] }>();
  const remove: THREE.Mesh[] = [];

  const visit = (o: THREE.Object3D) => {
    if (kept.has(o)) return;
    if (o instanceof THREE.Mesh && !Array.isArray(o.material) && o.visible) {
      const material = o.material as THREE.Material;
      const key = `${material.uuid}|${o.castShadow}|${o.receiveShadow}`;
      let b = buckets.get(key);
      if (!b) buckets.set(key, (b = { material, cast: o.castShadow, receive: o.receiveShadow, geos: [] }));
      // Same attribute set for everyone: position, normal (+ color for vertex-coloured materials).
      let g = (o.geometry as THREE.BufferGeometry).clone();
      if (g.index) g = g.toNonIndexed();
      for (const name of Object.keys(g.attributes)) {
        if (name !== 'position' && name !== 'normal' && !(name === 'color' && (material as THREE.MeshToonMaterial).vertexColors)) {
          g.deleteAttribute(name);
        }
      }
      if (!g.attributes.normal) g.computeVertexNormals();
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(toGroup, o.matrixWorld));
      b.geos.push(g);
      remove.push(o);
    }
    o.children.forEach(visit);
  };
  group.children.forEach(visit);

  for (const m of remove) {
    // keep children that were not merged (e.g. a kept object parented to a merged mesh)
    for (const c of [...m.children]) if (!remove.includes(c as THREE.Mesh)) group.attach(c);
    m.removeFromParent();
  }
  // drop groups that are now empty (repeat: emptying a group can empty its parent).
  // Only plain groups: sprites, lights and points have no children either, and stay.
  for (;;) {
    const empties: THREE.Object3D[] = [];
    group.traverse((o) => { if (o !== group && o instanceof THREE.Group && o.children.length === 0 && !kept.has(o)) empties.push(o); });
    if (!empties.length) break;
    empties.forEach((o) => o.removeFromParent());
  }

  for (const { material, cast, receive, geos } of buckets.values()) {
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    mesh.raycast = () => {};
    group.add(mesh);
  }
}
