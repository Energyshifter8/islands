import * as THREE from 'three';
import type { IsletSpec, Project } from '@/types/portfolio';
import { C } from './palette';
import { part, toon, outline } from './toon';
import { rng } from './util';
import { Construction } from './buildings';

export const ISLAND_TOP = 1.3;

export interface Island {
  project: Project;
  index: number;
  group: THREE.Group;
  site: Construction;
  x: number;
  z: number;
  r: number;
  /** The boat can't get closer to the centre than this */
  collideR: number;
  /** Where the boat waits when you jump to this island */
  dockPoint: THREE.Vector3;
  dockHeading: number;
  /** World position of the floating name sign */
  signPos: THREE.Vector3;
}

export interface Islet {
  group: THREE.Group;
  x: number;
  z: number;
  r: number;
  collideR: number;
}

/** Make the round cylinder edge irregular, the same way for sand and grass. */
function wobble(geo: THREE.BufferGeometry, amt: number, p1: number, p2: number) {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const a = Math.atan2(z, x);
    const k = 1 + amt * (Math.sin(3 * a + p1) * 0.6 + Math.sin(5 * a + p2) * 0.4);
    pos.setX(i, x * k);
    pos.setZ(i, z * k);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
}

function islandBase(r: number, rand: () => number): THREE.Group {
  const g = new THREE.Group();
  const p1 = rand() * 6.28, p2 = rand() * 6.28;

  const sandGeo = new THREE.CylinderGeometry(r * 1.18, r * 1.34, 1.4, 18, 1);
  wobble(sandGeo, 0.08, p1, p2);
  sandGeo.translate(0, -0.4, 0);
  const sand = new THREE.Mesh(sandGeo, toon(C.sand));
  sand.receiveShadow = true;
  outline(sand, 0.08);

  const topGeo = new THREE.CylinderGeometry(r, r * 1.07, 1.0, 18, 1);
  wobble(topGeo, 0.08, p1, p2);
  topGeo.translate(0, 0.8, 0);
  // Cylinder groups: side, top cap, bottom cap
  const top = new THREE.Mesh(topGeo, [toon(C.cliff), toon(C.grass), toon(C.cliff)]);
  top.castShadow = true;
  top.receiveShadow = true;
  outline(top, 0.08);

  g.add(sand, top);
  return g;
}

function tree(rand: () => number): THREE.Group {
  const g = new THREE.Group();
  const trunk = part(new THREE.CylinderGeometry(0.15, 0.22, 1, 6), C.trunk, { outline: 0.04 });
  trunk.position.y = 0.5;
  g.add(trunk);
  if (rand() < 0.6) {
    const c1 = part(new THREE.ConeGeometry(1.1, 1.6, 7), C.leaf);
    c1.position.y = 1.5;
    const c2 = part(new THREE.ConeGeometry(0.8, 1.3, 7), C.leaf);
    c2.position.y = 2.3;
    g.add(c1, c2);
  } else {
    const b = part(new THREE.IcosahedronGeometry(1, 0), C.leaf2);
    b.position.y = 1.7;
    g.add(b);
  }
  g.scale.setScalar(0.8 + rand() * 0.6);
  g.rotation.y = rand() * 6.28;
  return g;
}

function rock(rand: () => number): THREE.Mesh {
  const m = part(new THREE.DodecahedronGeometry(0.4 + rand() * 0.45, 0), C.rock, { outline: 0.04 });
  m.rotation.set(rand() * 3, rand() * 3, rand() * 3);
  return m;
}

/** Wooden pier pointing along +x before rotation. */
function dock(r: number): THREE.Group {
  const g = new THREE.Group();
  const start = r * 0.95, len = r * 0.6 + 2.5;
  const deck = part(new THREE.BoxGeometry(len, 0.18, 1.7), C.wood, { outline: 0.04 });
  deck.position.set(start + len / 2, 0.6, 0);
  const step = part(new THREE.BoxGeometry(1.2, 0.18, 1.7), C.wood, { outline: 0.04 });
  step.position.set(start - 0.3, 0.95, 0);
  g.add(deck, step);
  for (let i = 0; i < 3; i++) {
    for (const s of [-1, 1]) {
      const post = part(new THREE.CylinderGeometry(0.12, 0.12, 1.8, 6), C.trunk, { outline: 0.03 });
      post.position.set(start + len * (0.3 + i * 0.33), 0, s * 0.85);
      g.add(post);
    }
  }
  return g;
}

export function createIsland(project: Project, index: number): Island {
  const rand = rng(1000 + index * 7919);
  const r = project.radius || 9;
  const [x, z] = project.position;
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.add(islandBase(r, rand));

  // The pier and the building face the start point at the origin.
  const angle = Math.atan2(-z, -x);
  const pier = dock(r);
  pier.rotation.y = -angle;
  group.add(pier);

  const awayFromDock = (a: number) => Math.abs(Math.atan2(Math.sin(a - angle), Math.cos(a - angle))) > 0.65;

  let placed = 0;
  for (let tries = 0; placed < 6 && tries < 80; tries++) {
    const a = rand() * Math.PI * 2;
    if (!awayFromDock(a)) continue;
    const dist = r * (0.66 + rand() * 0.24);
    const t = tree(rand);
    t.position.set(Math.cos(a) * dist, ISLAND_TOP, Math.sin(a) * dist);
    group.add(t);
    placed++;
  }
  for (let i = 0; i < 5; i++) {
    const a = rand() * Math.PI * 2;
    if (!awayFromDock(a)) continue;
    const m = rock(rand);
    m.position.set(Math.cos(a) * r * 1.14, 0.3, Math.sin(a) * r * 1.14);
    group.add(m);
  }

  const site = new Construction(project.building, project.accent);
  site.group.position.y = ISLAND_TOP;
  site.group.rotation.y = Math.PI / 2 - angle;
  group.add(site.group);

  const approach = r * 1.34 + 5;
  return {
    project, index, group, site, x, z, r,
    collideR: r * 1.34 + 0.8,
    dockPoint: new THREE.Vector3(x + Math.cos(angle) * approach, 0, z + Math.sin(angle) * approach),
    dockHeading: Math.atan2(-Math.cos(angle), -Math.sin(angle)),
    signPos: new THREE.Vector3(x, ISLAND_TOP + site.height + 2.5, z),
  };
}

export function createIslet([x, z, r]: IsletSpec, index: number): Islet {
  const rand = rng(50 + index * 331);
  const group = islandBase(r, rand);
  group.position.set(x, 0, z);
  if (rand() < 0.6) {
    const t = tree(rand);
    t.position.y = ISLAND_TOP;
    group.add(t);
  } else {
    const m = rock(rand);
    m.position.y = ISLAND_TOP + 0.2;
    m.scale.setScalar(1.5);
    group.add(m);
  }
  return { group, x, z, r, collideR: r * 1.34 + 0.8 };
}
