import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { IsletSpec, Project } from '@/types/portfolio';
import { C } from './palette';
import { part, toon, toonVertexColors, outline } from './toon';
import { rng } from './util';
import { Construction } from './buildings';
import { BOW_REACH } from './ship';
import { mergeStatic } from './merge';

/** Top of the lowest grass level */
export const ISLAND_TOP = 1.3;
/** Height of each grass level above the one below */
export const TIER_H = 0.85;
/** Where the building stands: two levels above the lowest */
export const SITE_Y = ISLAND_TOP + TIER_H * 2;
/** The sloping beach meets the water at this fraction of the island radius */
export const SHORE = 1.2;

const GRASS_TOPS = [0x8cc85e, 0x7fbd56, 0x98d06a];
const GRASS_SIDE = 0x5d9a47;

export interface Island {
  project: Project;
  index: number;
  group: THREE.Group;
  site: Construction;
  x: number;
  z: number;
  r: number;
  /** The ship's keel can't get closer to the centre than this */
  collideR: number;
  /** Where the ship waits when you jump to this island (end of the pier) */
  dockPoint: THREE.Vector3;
  dockHeading: number;
  /** World position of the floating name sign */
  signPos: THREE.Vector3;
  /** Where the ship ties up alongside the pier (bow toward the island, pier on its right) */
  moorPoint: THREE.Vector3;
  moorHeading: number;
  /** Spot on the pier where the gangplank lands */
  plankLanding: THREE.Vector3;
  /** Walk from the plank landing to the lowest terrace: pier, stairs, path */
  shoreRoute: THREE.Vector3[];
  /** Ring on the lowest terrace where the crew wander */
  wander: Wander;
}

export interface Wander {
  x: number;
  z: number;
  y: number;
  rMin: number;
  rMax: number;
  /** Angle (atan2(z, x) around the island) where the route arrives */
  entryAngle: number;
  entryR: number;
}

/** How far to the side of the pier's centre line the moored ship sits */
const MOOR_OFFSET = 3.75;

export interface Islet {
  group: THREE.Group;
  x: number;
  z: number;
  r: number;
  collideR: number;
}

type Wobble = [amount: number, p1: number, p2: number];

/** Make the round edge irregular; every level of one island uses the same shape. */
function wobble(geo: THREE.BufferGeometry, [amt, p1, p2]: Wobble) {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const a = Math.atan2(z, x);
    const k = 1 + amt * (Math.sin(3 * a + p1) * 0.6 + Math.sin(5 * a + p2) * 0.4);
    pos.setX(i, x * k);
    pos.setZ(i, z * k);
  }
  pos.needsUpdate = true;
}

/** Colour vertices by slope: flat parts get `top`, steep parts get `side`. */
function colorBySlope(geo: THREE.BufferGeometry, topHex: number, sideHex: number) {
  const n = geo.attributes.normal as THREE.BufferAttribute;
  const top = new THREE.Color(topHex), side = new THREE.Color(sideHex), c = new THREE.Color();
  const colors = new Float32Array(n.count * 3);
  for (let i = 0; i < n.count; i++) {
    const k = THREE.MathUtils.smoothstep(n.getY(i), 0.45, 0.85);
    c.copy(side).lerp(top, k);
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

/** One smooth, rounded grass level (a lathe: profile spun around the y axis). */
function tier(radius: number, yBottom: number, yTop: number, topColor: number, w: Wobble): THREE.Mesh {
  const round = Math.min(0.32, (yTop - yBottom) * 0.4);
  const pts = [
    new THREE.Vector2(radius * 1.03 + 0.05, yBottom),
    new THREE.Vector2(radius + 0.02, yTop - round),
  ];
  for (let i = 1; i <= 5; i++) {
    const a = (i / 5) * (Math.PI / 2);
    pts.push(new THREE.Vector2(radius - round + Math.cos(a) * round, yTop - round + Math.sin(a) * round));
  }
  pts.push(new THREE.Vector2(radius * 0.5, yTop), new THREE.Vector2(0.001, yTop));
  const geo = new THREE.LatheGeometry(pts, 64);
  wobble(geo, w);
  colorBySlope(geo, topColor, GRASS_SIDE);
  const mesh = new THREE.Mesh(geo, toonVertexColors());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  outline(mesh, 0.06);
  return mesh;
}

/** Wide sandy beach sloping down into the water. */
function beach(r: number, w: Wobble): THREE.Mesh {
  const pts = [
    new THREE.Vector2(r * 1.45, -1.2),
    new THREE.Vector2(r * SHORE, 0),
    new THREE.Vector2(r * 1.05, 0.32),
    new THREE.Vector2(r * 0.9, 0.36),
    new THREE.Vector2(0.001, 0.36),
  ];
  const geo = new THREE.LatheGeometry(pts, 64);
  wobble(geo, w);
  const mesh = new THREE.Mesh(geo, toon(C.sand));
  mesh.receiveShadow = true;
  return mesh;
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

/** One merged mesh: fence posts + rails around a level's edge, open at the stairs. */
function fence(R: number, openAngle: number): THREE.Mesh {
  const geos: THREE.BufferGeometry[] = [];
  const n = Math.max(12, Math.round((Math.PI * 2 * R) / 1.1));
  const step = (Math.PI * 2) / n;
  const near = (a: number) => Math.abs(Math.atan2(Math.sin(a - openAngle), Math.cos(a - openAngle))) < 0.3;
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

/** Steps going down and outward from a level's edge at `edge` (local +x direction). */
function stairs(edge: number, yTop: number, yLow: number): THREE.Group {
  const g = new THREE.Group();
  const n = 3, rise = (yTop - yLow) / n;
  for (let i = 0; i < n; i++) {
    const h = yTop - yLow - i * rise;
    const st = part(new THREE.BoxGeometry(0.5, h, 1.6), C.stone, { outline: 0.03 });
    st.position.set(edge - 0.15 + i * 0.5, yLow + h / 2, 0);
    g.add(st);
  }
  return g;
}

/** Flat sandy path from radius a to radius b along local +x. */
function path(a: number, b: number, y: number): THREE.Mesh {
  const len = Math.max(0.1, b - a);
  const m = part(new THREE.BoxGeometry(len, 0.05, 1.3), C.sand, { outline: 0 });
  m.position.set(a + len / 2, y + 0.03, 0);
  return m;
}

export const PIER_DECK = 0.65;

/** Wooden pier along +x from the lowest level out over the water, long enough for the ship to lie alongside. */
function pier(r: number): { group: THREE.Group; tip: number } {
  const g = new THREE.Group();
  const start = r * 1.0, len = r * 0.3 + 9, deckY = PIER_DECK;
  const deck = part(new THREE.BoxGeometry(len, 0.18, 1.7), C.wood, { outline: 0.04 });
  deck.position.set(start + len / 2, deckY, 0);
  g.add(deck);
  g.add(stairs(start - 0.2, ISLAND_TOP, deckY + 0.09));
  for (const side of [-1, 1]) {
    const lamp = lampPost(1.9);
    lamp.position.set(start + len - 0.35, deckY + 0.09, side * 0.7);
    g.add(lamp);
  }
  const crate = part(new THREE.BoxGeometry(0.6, 0.6, 0.6), C.wood, { outline: 0.03 });
  crate.position.set(start + len * 0.45, deckY + 0.39, -0.6);
  crate.rotation.y = 0.3;
  const barrel = part(new THREE.CylinderGeometry(0.28, 0.28, 0.65, 10), C.brick, { outline: 0.03 });
  barrel.position.set(start + len * 0.55, deckY + 0.41, 0.6);
  g.add(crate, barrel);
  const posts = Math.ceil(len / 2.6);
  for (let i = 0; i < posts; i++) {
    for (const s of [-1, 1]) {
      const post = part(new THREE.CylinderGeometry(0.12, 0.12, 2, 6), C.trunk, { outline: 0.03 });
      post.position.set(start + 1.6 + ((len - 2) * i) / Math.max(1, posts - 1), -0.2, s * 0.85);
      g.add(post);
    }
  }
  return { group: g, tip: start + len };
}

export function createIsland(project: Project, index: number): Island {
  const rand = rng(1000 + index * 7919);
  const r = project.radius || 12;
  const [x, z] = project.position;
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  const w: Wobble = [0.06, rand() * 6.28, rand() * 6.28];

  // The pier, stairs and building all face the start point at the origin.
  const angle = Math.atan2(-z, -x);
  const site = new Construction(project.building, project.accent);

  // Levels: L0 (whole island), L1 (middle), L2 (the building's terrace).
  const R2 = Math.min(r * 0.62, Math.max(r * 0.45, site.footprint + 0.6));
  const R1 = Math.max(R2 + 2.6, r * 0.72); // leaves a wide outer terrace for the crew to walk
  const y0 = ISLAND_TOP, y1 = y0 + TIER_H, y2 = y1 + TIER_H;
  group.add(beach(r, w));
  group.add(tier(r, 0.2, y0, GRASS_TOPS[0], w));
  group.add(tier(R1, y0 - 0.1, y1, GRASS_TOPS[1], w));
  group.add(tier(R2, y1 - 0.1, y2, GRASS_TOPS[2], [0.03, w[1], w[2]]));

  const f2 = fence(R2 - 0.35, angle);
  f2.position.y = y2;
  const f1 = fence(R1 - 0.3, angle);
  f1.position.y = y1;
  group.add(f2, f1);

  // The way up: pier → stairs → path → stairs → path → stairs → building.
  const way = new THREE.Group();
  way.add(stairs(R2 + 0.1, y2, y1), path(R2 + 1.3, R1 - 0.2, y1));
  way.add(stairs(R1 + 0.1, y1, y0), path(R1 + 1.3, r * 1.0, y0));
  for (const side of [-1, 1]) {
    const lamp = lampPost(1.7);
    lamp.position.set(R1 - 0.6, y1, side * 1.2);
    way.add(lamp);
  }
  way.rotation.y = -angle;
  group.add(way);

  const { group: pierGroup, tip } = pier(r);
  pierGroup.rotation.y = -angle;
  group.add(pierGroup);

  // Trees on the middle level, bushes on the lowest, rocks on the beach.
  const awayFromPath = (a: number, spread = 0.5) =>
    Math.abs(Math.atan2(Math.sin(a - angle), Math.cos(a - angle))) > spread;
  let placed = 0;
  for (let tries = 0; placed < 9 && tries < 120; tries++) {
    const a = rand() * Math.PI * 2;
    const dist = R2 + 1.1 + rand() * Math.max(0.1, R1 - R2 - 1.9);
    if (!awayFromPath(a, 0.45)) continue;
    const t = tree(rand);
    t.position.set(Math.cos(a) * dist, y1, Math.sin(a) * dist);
    group.add(t);
    placed++;
  }
  for (let i = 0; i < 10; i++) {
    const a = rand() * Math.PI * 2;
    if (!awayFromPath(a, 0.3)) continue;
    const dist = R1 + 0.7 + rand() * Math.max(0.1, r * 0.93 - R1 - 0.7);
    const b = bush(rand);
    b.position.set(Math.cos(a) * dist, y0, Math.sin(a) * dist);
    group.add(b);
  }
  for (let i = 0; i < 4; i++) {
    const a = rand() * Math.PI * 2;
    if (!awayFromPath(a, 0.4)) continue;
    const lamp = lampPost(1.6);
    lamp.position.set(Math.cos(a) * r * 0.94, y0, Math.sin(a) * r * 0.94);
    group.add(lamp);
  }
  for (let i = 0; i < 6; i++) {
    const a = rand() * Math.PI * 2;
    if (!awayFromPath(a, 0.4)) continue;
    const m = rock(rand);
    m.position.set(Math.cos(a) * r * 1.12, 0.25, Math.sin(a) * r * 1.12);
    group.add(m);
  }

  site.group.position.y = y2;
  site.group.rotation.y = Math.PI / 2 - angle;
  group.add(site.group);
  mergeStatic(group, [site.group]); // everything but the landmark is static

  const approach = tip + BOW_REACH + 1.5; // room for the ship's bowsprit
  // Island frame: rho along the pier (outward), lam to its side.
  const ca = Math.cos(angle), sa = Math.sin(angle);
  const at = (rho: number, lam: number, y: number) => new THREE.Vector3(x + ca * rho - sa * lam, y, z + sa * rho + ca * lam);
  const moorRho = tip - 3;
  const deckTop = PIER_DECK + 0.09;
  return {
    project, index, group, site, x, z, r,
    collideR: r * SHORE + 0.4,
    dockPoint: at(approach, 0, 0),
    dockHeading: Math.atan2(-ca, -sa),
    signPos: new THREE.Vector3(x, SITE_Y + site.height + 2.5, z),
    moorPoint: at(moorRho, MOOR_OFFSET, 0),
    moorHeading: Math.atan2(-ca, -sa),
    plankLanding: at(moorRho, 0.3, deckTop),
    shoreRoute: [at(moorRho, 0, deckTop), at(r + 1.0, 0, deckTop), at(r - 0.5, 0, ISLAND_TOP), at(r - 1.4, 0, ISLAND_TOP)],
    wander: { x, z, y: ISLAND_TOP, rMin: R1 + 0.9, rMax: r - 1.0, entryAngle: angle, entryR: r - 1.4 },
  };
}

export function createIslet([x, z, r]: IsletSpec, index: number): Islet {
  const rand = rng(50 + index * 331);
  const w: Wobble = [0.08, rand() * 6.28, rand() * 6.28];
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  group.add(beach(r, w), tier(r * 0.85, 0.2, 1.0, GRASS_TOPS[0], w));
  if (rand() < 0.65) {
    const t = tree(rand);
    t.position.y = 1.0;
    group.add(t);
  } else {
    const m = rock(rand);
    m.position.y = 1.2;
    m.scale.setScalar(1.6);
    group.add(m);
  }
  mergeStatic(group);
  return { group, x, z, r, collideR: r * SHORE + 0.4 };
}
