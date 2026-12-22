import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { IsletSpec } from '@/types/portfolio';
import type { PlacedProject } from './layout';
import { C } from './palette';
import { part, toon, toonVertexColors, outline } from './toon';
import { rng } from './util';
import { Construction } from './buildings';
import { BOW_REACH } from './ship';
import { mergeStatic } from './merge';
import { SAKURA, sakuraTree, stoneLantern, blossomGate, koiPond, createPetals, pinkMist, type BridgeSpan } from './sakura';

/** Top of the lowest grass level */
export const ISLAND_TOP = 1.3;
/** Height of each grass level above the one below */
export const TIER_H = 0.85;
/** Where the building stands: two levels above the lowest */
export const SITE_Y = ISLAND_TOP + TIER_H * 2;
/** The sloping beach meets the water at this fraction of the island radius */
export const SHORE = 1.2;

export const GRASS_TOPS = [0x8cc85e, 0x7fbd56, 0x98d06a];
export const GRASS_SIDE = 0x5d9a47;

export interface Island {
  project: PlacedProject;
  index: number;
  /** One cheap mesh drawn instead of the island when it is far away */
  proxy: THREE.Mesh;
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
  /** The island's look, from the data file */
  theme?: 'sakura';
  /** Per-frame animation of the island's living bits (petals, koi, lanterns), when it is drawn */
  animate?: (dt: number, t: number) => void;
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
  /** A bridge on the ring that the crew walk over */
  bridge?: BridgeSpan;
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

export type Wobble = [amount: number, p1: number, p2: number];

/** Make the round edge irregular; every level of one island uses the same shape. */
export function wobble(geo: THREE.BufferGeometry, [amt, p1, p2]: Wobble) {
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
export function colorBySlope(geo: THREE.BufferGeometry, topHex: number, sideHex: number) {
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
export function tier(radius: number, yBottom: number, yTop: number, topColor: number, w: Wobble, side = GRASS_SIDE): THREE.Mesh {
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
  colorBySlope(geo, topColor, side);
  const mesh = new THREE.Mesh(geo, toonVertexColors());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  outline(mesh, 0.06);
  return mesh;
}

/** Wide sandy beach sloping down into the water. */
export function beach(r: number, w: Wobble): THREE.Mesh {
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

export function tree(rand: () => number): THREE.Group {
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

export function rock(rand: () => number): THREE.Mesh {
  const m = part(new THREE.DodecahedronGeometry(0.4 + rand() * 0.45, 0), C.rock, { outline: 0.04 });
  m.rotation.set(rand() * 3, rand() * 3, rand() * 3);
  return m;
}

export function lampPost(h: number): THREE.Group {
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

export function bush(rand: () => number): THREE.Group {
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
export function stairs(edge: number, yTop: number, yLow: number): THREE.Group {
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

export function createIsland(project: PlacedProject, index: number): Island {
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
  const sakura = project.theme === 'sakura';
  const tops = sakura ? SAKURA.grassTops : GRASS_TOPS, side = sakura ? SAKURA.grassSide : GRASS_SIDE;
  group.add(beach(r, w));
  group.add(tier(r, 0.2, y0, tops[0], w, side));
  group.add(tier(R1, y0 - 0.1, y1, tops[1], w, side));
  group.add(tier(R2, y1 - 0.1, y2, tops[2], [0.03, w[1], w[2]], side));
  const glows: THREE.Sprite[] = [];
  /** A light by the path: lamp posts, or glowing stone lanterns on a sakura island */
  const light = (h: number) => {
    if (!sakura) return lampPost(h);
    const l = stoneLantern();
    glows.push(l.glow);
    return l.group;
  };

  const f2 = fence(R2 - 0.35, angle);
  f2.position.y = y2;
  const f1 = fence(R1 - 0.3, angle);
  f1.position.y = y1;
  group.add(f2, f1);

  // The way up: pier → stairs → path → stairs → path → stairs → building.
  const way = new THREE.Group();
  way.add(stairs(R2 + 0.1, y2, y1), path(R2 + 1.3, R1 - 0.2, y1));
  way.add(stairs(R1 + 0.1, y1, y0), path(R1 + 1.3, r * 1.0, y0));
  for (const s of [-1, 1]) {
    const lamp = light(1.7);
    lamp.position.set(R1 - 0.6, y1, s * 1.2);
    way.add(lamp);
  }
  if (sakura) {
    // a blossom gate at the top of the pier stairs (the crew walk through it), lanterns either side
    const gate = blossomGate(rand);
    gate.position.set(r - 0.95, y0, 0);
    way.add(gate);
    for (const s of [-1, 1]) {
      const lamp = light(0);
      lamp.position.set(r - 1.9, y0, s * 2.2);
      way.add(lamp);
    }
  }
  way.rotation.y = -angle;
  group.add(way);

  const { group: pierGroup, tip } = pier(r);
  pierGroup.rotation.y = -angle;
  group.add(pierGroup);

  // Trees on the middle level, bushes on the lowest, rocks on the beach.
  const awayFromPath = (a: number, spread = 0.5) =>
    Math.abs(Math.atan2(Math.sin(a - angle), Math.cos(a - angle))) > spread;
  // Sakura: a koi pond with an arched bridge on the outer ring, to one side of the path.
  const pondScale = Math.min(1, Math.max(0.7, (r - R1 - 0.3) / 4.1));
  const bridge: BridgeSpan | undefined = sakura
    ? { theta: angle + 0.95, rho: R1 + 0.2 + 2.0 * pondScale, halfLen: 2.3 * pondScale, lift: 0.55 * pondScale }
    : undefined;
  const nearPond = (a: number, spread: number) =>
    !!bridge && Math.abs(Math.atan2(Math.sin(a - bridge.theta), Math.cos(a - bridge.theta))) < spread;

  let placed = 0;
  const treesUp = sakura ? 7 : 9;
  for (let tries = 0; placed < treesUp && tries < 120; tries++) {
    const a = rand() * Math.PI * 2;
    const dist = R2 + 1.1 + rand() * Math.max(0.1, R1 - R2 - 1.9);
    if (!awayFromPath(a, 0.45)) continue;
    const t = sakura ? sakuraTree(rand) : tree(rand);
    t.position.set(Math.cos(a) * dist, y1, Math.sin(a) * dist);
    group.add(t);
    placed++;
  }
  if (sakura) {
    // three more blossom trees out on the edge of the lowest level
    for (let i = 0, tries = 0; i < 3 && tries < 60; tries++) {
      const a = angle + 1.9 + i * 1.25 + (rand() - 0.5) * 0.4;
      if (!awayFromPath(a, 0.6) || nearPond(a, 0.4)) continue;
      const t = sakuraTree(rand);
      t.scale.multiplyScalar(0.85);
      t.position.set(Math.cos(a) * (r - 0.6), y0, Math.sin(a) * (r - 0.6));
      group.add(t);
      i++;
    }
  }
  for (let i = 0; i < (sakura ? 6 : 10); i++) {
    const a = rand() * Math.PI * 2;
    if (!awayFromPath(a, 0.3) || nearPond(a, 0.35)) continue;
    const dist = R1 + 0.7 + rand() * Math.max(0.1, r * 0.93 - R1 - 0.7);
    const b = bush(rand);
    b.position.set(Math.cos(a) * dist, y0, Math.sin(a) * dist);
    group.add(b);
  }
  for (let i = 0; i < 4; i++) {
    const a = rand() * Math.PI * 2;
    if (!awayFromPath(a, 0.4) || nearPond(a, 0.3)) continue;
    const lamp = light(1.6);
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

  // Living bits of a sakura island, kept out of the merge
  const keep: THREE.Object3D[] = [site.group];
  let animate: Island['animate'];
  if (sakura && bridge) {
    const pond = koiPond(0.55, 2.3); // built at full size, scaled to fit the ring (matches `bridge`)
    pond.group.scale.setScalar(pondScale);
    pond.group.position.set(Math.cos(bridge.theta) * bridge.rho, y0, Math.sin(bridge.theta) * bridge.rho);
    pond.group.rotation.y = -bridge.theta - Math.PI / 2; // bridge along the ring
    pond.group.add(pond.koi);
    group.add(pond.group);
    for (const s of [-1, 1]) {
      // lanterns at both ends of the bridge, just outside the walkway
      const lamp = light(0);
      const a = bridge.theta + (s * (bridge.halfLen + 0.6)) / bridge.rho;
      lamp.position.set(Math.cos(a) * (bridge.rho + 1.25), y0, Math.sin(a) * (bridge.rho + 1.25));
      group.add(lamp);
    }
    const ground = (px: number, pz: number) => {
      const d = Math.hypot(px, pz);
      return d < R2 ? y2 : d < R1 ? y1 : y0;
    };
    const petals = createPetals(0, 0, r, ground);
    group.add(petals.group, pinkMist(0, 0, r));
    keep.push(petals.group, pond.koi);
    animate = (dt, t) => {
      petals.update(dt, t);
      pond.koi.children.forEach((fish) => {
        const a = t * 0.5 + fish.userData.phase, rad = fish.userData.radius;
        fish.position.set(Math.cos(a) * rad, 0, Math.sin(a) * rad);
        fish.rotation.y = -a; // swim along the circle
      });
      glows.forEach((g, i) => {
        const f = 1 + Math.sin(t * 2.1 + i * 1.7) * 0.06 + Math.sin(t * 5.3 + i) * 0.03;
        g.scale.setScalar(1.5 * f);
      });
    };
  }
  mergeStatic(group, keep); // everything else is static

  const approach = tip + BOW_REACH + 1.5; // room for the ship's bowsprit
  // Island frame: rho along the pier (outward), lam to its side.
  const ca = Math.cos(angle), sa = Math.sin(angle);
  const at = (rho: number, lam: number, y: number) => new THREE.Vector3(x + ca * rho - sa * lam, y, z + sa * rho + ca * lam);
  const moorRho = tip - 3;
  const deckTop = PIER_DECK + 0.09;
  const proxy = createProxy(x, z, r, w, tops, project.accent, R1, R2, site.height);
  return {
    project, index, group, proxy, site, x, z, r,
    collideR: r * SHORE + 0.4,
    dockPoint: at(approach, 0, 0),
    dockHeading: Math.atan2(-ca, -sa),
    signPos: new THREE.Vector3(x, SITE_Y + site.height + 2.5, z),
    moorPoint: at(moorRho, MOOR_OFFSET, 0),
    moorHeading: Math.atan2(-ca, -sa),
    theme: project.theme,
    animate,
    plankLanding: at(moorRho, 0.3, deckTop),
    shoreRoute: [at(moorRho, 0, deckTop), at(r + 1.0, 0, deckTop), at(r - 0.5, 0, ISLAND_TOP), at(r - 1.4, 0, ISLAND_TOP)],
    wander: { x, z, y: ISLAND_TOP, rMin: R1 + 0.9, rMax: r - 1.0, entryAngle: angle, entryR: r - 1.4, bridge },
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

/**
 * A far-away island in one draw call: beach, three flat-shaded levels and a block in the
 * landmark's colour, all vertex-coloured. Shown between DETAIL_DISTANCE and DRAW_DISTANCE.
 */
function createProxy(
  x: number, z: number, r: number, w: Wobble, tops: readonly number[],
  accent: number, R1: number, R2: number, height: number,
): THREE.Mesh {
  const paint = (g: THREE.BufferGeometry, hex: number) => {
    const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return g;
  };
  const cyl = (rad: number, y0: number, y1: number, hex: number, wob: Wobble | null, seg = 18) => {
    const g = new THREE.CylinderGeometry(rad, rad * 1.04, y1 - y0, seg, 1).toNonIndexed();
    g.translate(0, (y0 + y1) / 2, 0);
    if (wob) wobble(g, wob);
    g.deleteAttribute('uv');
    return paint(g, hex);
  };
  const sand = new THREE.CylinderGeometry(r * 1.02, r * 1.45, 1.6, 18, 1).toNonIndexed();
  sand.translate(0, -0.44, 0);
  wobble(sand, w);
  sand.deleteAttribute('uv');
  const y0 = ISLAND_TOP, y1 = y0 + TIER_H, y2 = y1 + TIER_H;
  const block = new THREE.BoxGeometry(R2 * 0.75, height * 0.8, R2 * 0.75).toNonIndexed();
  block.translate(0, y2 + height * 0.4, 0);
  block.deleteAttribute('uv');
  const geo = mergeGeometries([
    paint(sand, C.sand),
    cyl(r, 0.2, y0, tops[0], w),
    cyl(R1, y0, y1, tops[1], w),
    cyl(R2, y1, y2, tops[2], [0.03, w[1], w[2]]),
    paint(block, accent),
  ]);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, toonVertexColors());
  mesh.position.set(x, 0, z);
  mesh.visible = false;
  mesh.raycast = () => {};
  return mesh;
}
