import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { IsletSpec, Project } from '@/types/portfolio';
import { C } from './palette';
import { part, toon, outline } from './toon';
import { rng } from './util';
import { Construction } from './buildings';

export const ISLAND_TOP = 1.3;
/** Height of the raised terrace the building stands on */
export const TERRACE_H = 0.9;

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
  // lamp posts at the end of the pier, a crate and a barrel
  for (const side of [-1, 1]) {
    const lamp = lampPost(1.9);
    lamp.position.set(start + len - 0.35, 0.69, side * 0.7);
    g.add(lamp);
  }
  const crate = part(new THREE.BoxGeometry(0.6, 0.6, 0.6), C.wood, { outline: 0.03 });
  crate.position.set(start + len * 0.45, 0.99, -0.45);
  crate.rotation.y = 0.3;
  const barrel = part(new THREE.CylinderGeometry(0.28, 0.28, 0.65, 10), C.brick, { outline: 0.03 });
  barrel.position.set(start + len * 0.55, 1.01, 0.5);
  g.add(crate, barrel);
  for (let i = 0; i < 3; i++) {
    for (const s of [-1, 1]) {
      const post = part(new THREE.CylinderGeometry(0.12, 0.12, 1.8, 6), C.trunk, { outline: 0.03 });
      post.position.set(start + len * (0.3 + i * 0.33), 0, s * 0.85);
      g.add(post);
    }
  }
  return g;
}


function lampPost(h: number): THREE.Group {
  const g = new THREE.Group();
  const pole = part(new THREE.CylinderGeometry(0.06, 0.08, h, 6), C.dark, { outline: 0.02 });
  pole.position.y = h / 2;
  const head = part(new THREE.BoxGeometry(0.28, 0.32, 0.28), C.window, { outline: 0.03, emissive: 0xffb000 });
  head.position.y = h + 0.12;
  const cap = part(new THREE.ConeGeometry(0.26, 0.2, 4), C.dark, { outline: 0.02 });
  cap.rotation.y = Math.PI / 4;
  cap.position.y = h + 0.36;
  g.add(pole, head, cap);
  return g;
}

function bush(rand: () => number): THREE.Group {
  const g = new THREE.Group();
  const leaves = part(new THREE.IcosahedronGeometry(0.45 + rand() * 0.2, 0), C.leaf2, { outline: 0.03 });
  leaves.position.y = 0.35;
  leaves.scale.y = 0.75;
  g.add(leaves);
  const flowerColors = [0xff7aa2, 0xffd36b, 0xffffff, 0xe2613f];
  for (let i = 0; i < 3; i++) {
    const f = part(new THREE.SphereGeometry(0.09, 6, 4), flowerColors[Math.floor(rand() * 4)], { outline: 0 });
    const a = rand() * 6.28;
    f.position.set(Math.cos(a) * 0.38, 0.5 + rand() * 0.15, Math.sin(a) * 0.38);
    g.add(f);
  }
  return g;
}

/** One merged mesh: fence posts + rails around the terrace edge, open at the stairs. */
function terraceFence(R: number, openAngle: number): THREE.Mesh {
  const geos: THREE.BufferGeometry[] = [];
  const n = Math.max(12, Math.round((Math.PI * 2 * R) / 1.1));
  const step = (Math.PI * 2) / n;
  const near = (a: number) => Math.abs(Math.atan2(Math.sin(a - openAngle), Math.cos(a - openAngle))) < 0.32;
  for (let i = 0; i < n; i++) {
    const a = i * step, b = a + step;
    if (!near(a)) {
      const post = new THREE.BoxGeometry(0.12, 0.6, 0.12);
      post.translate(Math.cos(a) * R, 0.3, Math.sin(a) * R);
      geos.push(post);
    }
    if (!near(a) && !near(b)) {
      const m = a + step / 2;
      const len = 2 * R * Math.sin(step / 2);
      for (const y of [0.25, 0.5]) {
        const rail = new THREE.BoxGeometry(len, 0.07, 0.06);
        rail.rotateY(-(m + Math.PI / 2));
        rail.translate(Math.cos(m) * R * Math.cos(step / 2), y, Math.sin(m) * R * Math.cos(step / 2));
        geos.push(rail);
      }
    }
  }
  const mesh = new THREE.Mesh(mergeGeometries(geos), toon(C.wall));
  mesh.castShadow = true;
  geos.forEach((g) => g.dispose());
  return mesh;
}

/** Raised round terrace (where the building stands) with stairs and a path down to the pier. */
function terrace(r: number, R: number, angle: number, rand: () => number): THREE.Group {
  const g = new THREE.Group();
  const geo = new THREE.CylinderGeometry(R, R * 1.05, TERRACE_H, 18, 1);
  wobble(geo, 0.03, rand() * 6, rand() * 6);
  geo.translate(0, ISLAND_TOP + TERRACE_H / 2, 0);
  const mesh = new THREE.Mesh(geo, [toon(C.stone), toon(0x97cc68), toon(C.stone)]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  outline(mesh, 0.06);
  g.add(mesh);

  const fence = terraceFence(R - 0.3, angle);
  fence.position.y = ISLAND_TOP + TERRACE_H;
  g.add(fence);

  // Stairs + path, built along +x then turned to face the pier.
  const way = new THREE.Group();
  [0.6, 0.3].forEach((h, i) => {
    const st = part(new THREE.BoxGeometry(0.5, h, 1.6), C.stone, { outline: 0.03 });
    st.position.set(R + 0.25 + i * 0.5, ISLAND_TOP + h / 2, 0);
    way.add(st);
  });
  const pathLen = r * 0.97 - (R + 1);
  if (pathLen > 0.2) {
    const path = part(new THREE.BoxGeometry(pathLen, 0.05, 1.3), C.sand, { outline: 0 });
    path.position.set(R + 1 + pathLen / 2, ISLAND_TOP + 0.03, 0);
    way.add(path);
  }
  for (const side of [-1, 1]) {
    const lamp = lampPost(1.7);
    lamp.position.set(R + 1.2, ISLAND_TOP, side * 1.1);
    way.add(lamp);
  }
  way.rotation.y = -angle;
  g.add(way);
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

  const site = new Construction(project.building, project.accent);
  const R = Math.min(r * 0.75, Math.max(r * 0.5, site.footprint + 0.6));
  group.add(terrace(r, R, angle, rand));

  // Trees and bushes on the lower ring, between the terrace and the beach.
  const ringIn = R + 0.9, ringOut = r * 0.92;
  let placed = 0;
  for (let tries = 0; placed < 7 && tries < 90 && ringOut > ringIn; tries++) {
    const a = rand() * Math.PI * 2;
    if (!awayFromDock(a)) continue;
    const dist = ringIn + rand() * (ringOut - ringIn);
    const t = tree(rand);
    t.position.set(Math.cos(a) * dist, ISLAND_TOP, Math.sin(a) * dist);
    group.add(t);
    placed++;
  }
  for (let i = 0; i < 6 && ringOut > ringIn; i++) {
    const a = rand() * Math.PI * 2;
    if (!awayFromDock(a)) continue;
    const b = bush(rand);
    const dist = ringIn + rand() * (ringOut - ringIn);
    b.position.set(Math.cos(a) * dist, ISLAND_TOP, Math.sin(a) * dist);
    group.add(b);
  }
  for (let i = 0; i < 5; i++) {
    const a = rand() * Math.PI * 2;
    if (!awayFromDock(a)) continue;
    const m = rock(rand);
    m.position.set(Math.cos(a) * r * 1.14, 0.3, Math.sin(a) * r * 1.14);
    group.add(m);
  }

  site.group.position.y = ISLAND_TOP + TERRACE_H;
  site.group.rotation.y = Math.PI / 2 - angle;
  group.add(site.group);

  const approach = r * 1.34 + 5;
  return {
    project, index, group, site, x, z, r,
    collideR: r * 1.34 + 0.8,
    dockPoint: new THREE.Vector3(x + Math.cos(angle) * approach, 0, z + Math.sin(angle) * approach),
    dockHeading: Math.atan2(-Math.cos(angle), -Math.sin(angle)),
    signPos: new THREE.Vector3(x, ISLAND_TOP + TERRACE_H + site.height + 2.5, z),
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
