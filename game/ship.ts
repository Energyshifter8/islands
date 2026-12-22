import * as THREE from 'three';
import { C } from './palette';
import { part, outline, toon, toonVertexColors } from './toon';
import { angleDiff, clamp } from './util';
import { createWake } from './wake';
import { mergeStatic } from './merge';
import { WORLD_RADIUS } from '@/config/world';

// ── size ─────────────────────────────────────────────────────────
// The ship is about 2.5x the old motorboat. Forward is +z, the waterline is y = 0.
const W = 2.2;               // half beam
const L = 4.4;               // half length (bow tip at +L)
const D = 1.9;               // hull depth below the rim
const STERN = -0.85 * L;     // flat transom
/** Height of the hull's rim above the water */
export const RIM = 1.3;
/** Deck surface the crew stand on (local y) */
export const DECK_Y = RIM - 0.08;
/** From the centre to the bowsprit tip: how much room the ship needs in front */
export const BOW_REACH = 6.4;
/** Six places on deck where the crew stand (local x, z), kept clear of masts, wheel and cargo */
export const DECK_SPOTS: readonly THREE.Vector3[] = [
  [-0.95, 2.5], [0.95, 2.5], [-1.45, 0.4], [1.45, 0.4], [-1.35, -1.25], [1.35, -1.25],
].map(([x, z]) => new THREE.Vector3(x, DECK_Y, z));
/** Middle of the deck: crew on the far side walk through here to reach the gangplank */
export const DECK_MIDDLE = new THREE.Vector3(0, DECK_Y, 0.35);
/** Gangplank hinge on top of the starboard rail, amidships. Facing the bow, +x is port (left), so starboard is -x. */
export const PLANK_TOP = new THREE.Vector3(-(W - 0.12), RIM + 0.52, 0);
/** Where the crew step up to the gangplank */
export const PLANK_STEP = new THREE.Vector3(-(W - 0.55), DECK_Y, 0);
/** Collision: circles of this radius along the keel */
const HULL_R = 1.9;
const HULL_SAMPLES = [-2.4, 0, 2.6];

// ── handling (tuned for the 3x world: quick to cruise, Space to boost) ──
const THRUST = 16;          // forward acceleration (units/s²)
const REVERSE = 5;
const BOOST_THRUST = 31;
const DRAG = 0.45;          // top speed ≈ THRUST / DRAG ≈ 36, ≈ 69 while boosting
const BOOST_DRAIN = 0.22;   // the tank lasts ~4.5 s…
const BOOST_REFILL = 0.13;  // …and refills in ~8 s
const GRIP = 1.4;           // how fast sideways sliding dies out (lower = more drift)
const TURN = 0.85;          // max turn rate at speed (rad/s)
const TURN_RESPONSE = 2.4;  // how quickly the helm answers
export const TOP_SPEED = THRUST / DRAG;
export const KNOTS = 0.7;   // display factor: units/s → knots

// ── colours: warm wood, cream, one red accent ────────────────────
const HULL = 0xa8693a;
const HULL_LOW = 0x6e4226;
const DECK = 0xd9a066;
const RAIL = 0x8a5530;
const CREAM = 0xfbefd5;
const ACCENT = 0xc8413b;
const ROPE = 0x5a4030;
const GOLD = 0xffc83d;
const SUN_CORE = 0xff9a2e;

export interface Collider {
  x: number;
  z: number;
  r: number;
}

export interface Controls {
  /** -1 reverse … 1 full ahead */
  throttle: number;
  /** -1 left … 1 right */
  steer: number;
  boost: boolean;
}

export interface Ship {
  readonly position: THREE.Vector3;
  /** Facing angle; forward is (sin h, cos h) on the x/z plane */
  readonly heading: number;
  /** Speed over water, units/s */
  readonly speed: number;
  /** Boost tank, 0..1 */
  readonly boost: number;
  /** Moves with the ship's bob and roll: things standing on the deck go here */
  readonly deck: THREE.Group;
  /** True from moor() until unmoor(): the helm is ignored */
  readonly moored: boolean;
  /** The mooring glide has finished */
  readonly settled: boolean;
  /** 0 = gangplank stowed, 1 = resting on the pier */
  readonly plank: number;
  update(dt: number, t: number, controls: Controls, colliders: Collider[]): void;
  teleport(pos: THREE.Vector3, heading: number): void;
  /** Glide to a mooring position and hold there */
  moor(pos: THREE.Vector3, heading: number): void;
  unmoor(): void;
  /** Swing the gangplank down onto a world point, or up again with null */
  setPlank(landing: THREE.Vector3 | null): void;
}

// ── hull shape ───────────────────────────────────────────────────
const bowF = (z: number) => (z > 0 ? 1 - 0.5 * (z / L) ** 2 : 1);

/** A point on the hull: angle `a` around (0 = bow), `d` = depth below the rim. */
function hullPoint(a: number, d: number, w = W, l = L, stern = STERN): [number, number, number] {
  const s = Math.sqrt(Math.max(0, 1 - (d / D) ** 2));
  const z = l * s * Math.cos(a);
  return [w * s * Math.sin(a) * bowF(z), RIM - d, Math.max(z, stern)];
}

/** Outline of the rim as a 2D shape in (x, z). */
function rimShape(w: number, l: number, stern: number, n = 48): THREE.Vector2[] {
  const pts: THREE.Vector2[] = [];
  for (let j = 0; j < n; j++) {
    const [x, , z] = hullPoint((j / n) * Math.PI * 2, 0, w, l, stern);
    pts.push(new THREE.Vector2(x, z));
  }
  return pts;
}

/**
 * Round-bellied hull from a grid of rings. Each colour band gets its own
 * rows so the stripes stay crisp: red gunwale, cream line, wood, dark boot.
 */
function makeHull(): THREE.Mesh {
  const bands: [from: number, to: number, color: number][] = [
    [0, 0.26, ACCENT],
    [0.26, 0.34, CREAM],
    [0.34, 1.12, HULL],
    [1.12, D, HULL_LOW],
  ];
  const U = 44;
  const pos: number[] = [], col: number[] = [], index: number[] = [];
  const c = new THREE.Color();
  let rows = 0;
  for (const [from, to, color] of bands) {
    c.setHex(color);
    const steps = Math.max(1, Math.round((to - from) / 0.12));
    const start = rows;
    for (let k = 0; k <= steps; k++) {
      const d = from + ((to - from) * k) / steps;
      for (let j = 0; j <= U; j++) {
        pos.push(...hullPoint((j / U) * Math.PI * 2, d));
        col.push(c.r, c.g, c.b);
      }
      rows++;
    }
    for (let r = start; r < rows - 1; r++) {
      for (let j = 0; j < U; j++) {
        const a = r * (U + 1) + j, b = a + U + 1;
        index.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, toonVertexColors());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  outline(mesh, 0.06);
  return mesh;
}

/** Flat slab following the rim outline (deck), or a ring (bulwark) when `inset` is given. */
function rimSlab(height: number, color: number, inset?: number): THREE.Mesh {
  const shape = new THREE.Shape(rimShape(W, L, STERN));
  if (inset) shape.holes.push(new THREE.Path(rimShape(W - inset, L - inset, STERN + inset)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, curveSegments: 1 });
  geo.rotateX(Math.PI / 2); // shape y → world z, extrusion goes downward
  const m = part(geo, color, { outline: inset ? 0.04 : 0 });
  if (inset) {
    // the ring's inner wall faces the wrong way after extrusion: draw both sides
    const mat = toon(color).clone();
    mat.side = THREE.DoubleSide;
    m.material = mat;
  }
  return m;
}

// ── small parts ──────────────────────────────────────────────────
const UP = new THREE.Vector3(0, 1, 0);
function rope(a: THREE.Vector3, b: THREE.Vector3, r = 0.03): THREE.Mesh {
  const m = part(new THREE.CylinderGeometry(r, r, a.distanceTo(b), 4), ROPE, { outline: 0, cast: false });
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize());
  return m;
}

/** Square sail that bellies forward (+z). Its top edge hangs from the yard. */
function sail(w: number, h: number): THREE.Mesh {
  const geo = new THREE.BoxGeometry(w, h, 0.07, 10, 8, 1);
  const p = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const nx = p.getX(i) / (w / 2);
    const down = 0.5 - p.getY(i) / h; // 0 at the yard, 1 at the foot
    p.setZ(i, p.getZ(i) + (1 - nx * nx) * Math.sin(Math.min(1, down * 1.15) * Math.PI * 0.85) * 0.75);
  }
  geo.translate(0, -h / 2, 0);
  geo.computeVertexNormals();
  return part(geo, CREAM, { outline: 0.04, receive: false });
}

/** Triangular jib between three points in the ship's centre plane (x = 0). */
function jib(a: [number, number], b: [number, number], c: [number, number]): THREE.Mesh {
  const s = new THREE.Shape([new THREE.Vector2(a[1], a[0]), new THREE.Vector2(b[1], b[0]), new THREE.Vector2(c[1], c[0])]);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false });
  geo.translate(0, 0, -0.03);
  geo.rotateY(-Math.PI / 2); // shape x → world z, shape y stays up
  return part(geo, CREAM, { outline: 0.03, receive: false });
}

/**
 * Figurehead: a big, round, cheerful sun face on the bow, with a slowly
 * turning crown of long gold and short orange rays.
 */
function sunFigurehead(): { group: THREE.Group; rays: THREE.Group } {
  const group = new THREE.Group();
  const rays = new THREE.Group();
  rays.position.z = -0.06;
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const long = i % 2 === 0;
    const ray = part(new THREE.ConeGeometry(long ? 0.2 : 0.15, long ? 0.55 : 0.36, 4), long ? GOLD : SUN_CORE, { outline: 0.03, emissive: 0x4a2c00 });
    const r = long ? 1.2 : 1.1;
    ray.position.set(Math.cos(a) * r, Math.sin(a) * r, 0);
    ray.rotation.z = a - Math.PI / 2;
    rays.add(ray);
  }
  const disc = part(new THREE.CylinderGeometry(1, 1, 0.34, 28), GOLD, { outline: 0.05, emissive: 0x4a2c00 });
  disc.rotation.x = Math.PI / 2;
  const face = part(new THREE.CylinderGeometry(0.8, 0.8, 0.06, 28), 0xffdf7a, { outline: 0, emissive: 0x4a3000 });
  face.rotation.x = Math.PI / 2;
  face.position.z = 0.18;
  group.add(rays, disc, face);
  for (const s of [-1, 1]) {
    const eye = part(new THREE.SphereGeometry(0.1, 10, 8), C.dark, { outline: 0 });
    eye.scale.set(1, 1.45, 0.5);
    eye.position.set(s * 0.3, 0.17, 0.22);
    const sparkle = part(new THREE.SphereGeometry(0.035, 6, 4), 0xffffff, { outline: 0 });
    sparkle.position.set(s * 0.3 - 0.03, 0.24, 0.27);
    const cheek = part(new THREE.SphereGeometry(0.15, 10, 8), 0xff8a8a, { outline: 0 });
    cheek.scale.set(1, 0.7, 0.35);
    cheek.position.set(s * 0.53, -0.1, 0.21);
    group.add(eye, sparkle, cheek);
  }
  const smile = part(new THREE.TorusGeometry(0.3, 0.05, 6, 18, Math.PI), C.dark, { outline: 0 });
  smile.rotation.z = Math.PI; // the arc's open side up: a smile
  smile.position.set(0, -0.06, 0.22);
  const neck = part(new THREE.CylinderGeometry(0.26, 0.32, 0.9, 10), RAIL, { outline: 0.03 });
  neck.rotation.x = Math.PI / 2;
  neck.position.z = -0.55;
  group.add(smile, neck);
  return { group, rays };
}

// ── club flag ────────────────────────────────────────────────────
const FLAG_W = 2.7;
const FLAG_H = 2.42; // the logo is 1024 × 917
const FLAG_LOGO = '/syscotech-logo.png';

/**
 * Big flag with the Syscotech club logo, hoisted at the main masthead and
 * streaming toward the stern. The cloth waves (vertices move every frame) and
 * the logo reads the right way round from both sides of the ship.
 */
function logoFlag(): { mesh: THREE.Mesh; wave: (t: number, sf: number) => void } {
  const geo = new THREE.PlaneGeometry(FLAG_W, FLAG_H, 18, 10);
  geo.translate(-FLAG_W / 2, 0, 0); // hoist edge at x = 0
  geo.rotateY(-Math.PI / 2);        // now in the y/z plane, flying toward -z
  // The front face (toward -x) shows the logo as drawn; the shader below
  // un-mirrors it on the back face.
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const base = Float32Array.from(pos.array as Float32Array);

  const tex = new THREE.TextureLoader().load(FLAG_LOGO);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = toon(0xffffff).clone();
  mat.map = tex;
  mat.emissiveMap = tex; // keep the logo's colours bright even on the shaded side
  mat.emissive = new THREE.Color(0xffffff);
  mat.emissiveIntensity = 0.45;
  mat.side = THREE.DoubleSide;
  mat.onBeforeCompile = (shader) => {
    const flip = (chunk: string) =>
      chunk.replace('texture2D( map, vMapUv )', 'texture2D( map, flagUv( vMapUv ) )')
        .replace('texture2D( emissiveMap, vEmissiveMapUv )', 'texture2D( emissiveMap, flagUv( vEmissiveMapUv ) )');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvec2 flagUv( vec2 uv ) { return gl_FrontFacing ? uv : vec2( 1.0 - uv.x, uv.y ); }')
      .replace('#include <map_fragment>', flip(THREE.ShaderChunk.map_fragment))
      .replace('#include <emissivemap_fragment>', flip(THREE.ShaderChunk.emissivemap_fragment));
  };
  mat.customProgramCacheKey = () => 'logo-flag';

  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;

  function wave(t: number, sf: number) {
    const speed = 5 + sf * 6, amp = 0.16 + sf * 0.12, droop = 0.35 * (1 - Math.min(1, sf));
    for (let i = 0; i < pos.count; i++) {
      const y = base[i * 3 + 1], z = base[i * 3 + 2];
      const d = Math.max(0, -z / FLAG_W); // 0 at the mast, 1 at the free end (z can be +1e-16 at the mast)
      const k = Math.pow(d, 1.2);
      const x = (Math.sin(d * 5.5 - t * speed + y * 0.6) * amp + Math.sin(d * 9 - t * speed * 1.7) * amp * 0.3) * k;
      pos.setXYZ(i, x, y - droop * d * d * (0.5 + y / FLAG_H), z * (1 - 0.04 * k));
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  }
  wave(0, 0);
  return { mesh, wave };
}

function shipWheel(): THREE.Group {
  const g = new THREE.Group();
  const stand = part(new THREE.BoxGeometry(0.22, 0.9, 0.22), RAIL, { outline: 0.03 });
  stand.position.y = 0.45;
  const wheel = new THREE.Group();
  wheel.position.set(0, 0.95, 0.15);
  const ring = part(new THREE.TorusGeometry(0.36, 0.05, 6, 16), RAIL, { outline: 0.02 });
  wheel.add(ring);
  for (let i = 0; i < 4; i++) {
    const spoke = part(new THREE.BoxGeometry(0.05, 0.98, 0.05), DECK, { outline: 0 });
    spoke.rotation.z = (i * Math.PI) / 4;
    wheel.add(spoke);
  }
  g.add(stand, wheel);
  return g;
}

function barrel(): THREE.Mesh {
  return part(new THREE.CylinderGeometry(0.26, 0.26, 0.6, 10), RAIL, { outline: 0.03 });
}

function makeSprayTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.beginPath();
  g.arc(16, 16, 14, 0, Math.PI * 2);
  g.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createShip(scene: THREE.Scene): Ship {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  scene.add(root);

  // ── hull, deck, bulwark ──
  body.add(makeHull());
  const deck = rimSlab(0.12, DECK);
  deck.position.y = DECK_Y;
  deck.receiveShadow = true;
  deck.castShadow = false;
  const bulwark = rimSlab(0.5, RAIL, 0.16);
  bulwark.position.y = RIM + 0.5;
  body.add(deck, bulwark);

  // Portholes along both sides
  for (const side of [-1, 1]) {
    for (const z of [-1.6, 0, 1.6]) {
      // hull surface at this depth and z (same ellipsoid as hullPoint)
      const d = 0.62, s = Math.sqrt(1 - (d / D) ** 2 - (z / L) ** 2);
      const hole = part(new THREE.CylinderGeometry(0.17, 0.17, 0.08, 12), C.dark, { outline: 0.03 });
      hole.rotation.z = Math.PI / 2;
      hole.position.set(side * (W * s * bowF(z) + 0.01), RIM - d, z);
      body.add(hole);
    }
  }

  // Rudder at the transom
  const rudder = part(new THREE.BoxGeometry(0.16, 1.5, 0.7), HULL_LOW, { outline: 0.04 });
  rudder.position.set(0, 0.45, STERN - 0.3);
  body.add(rudder);

  // ── stern cabin with windows, and the helm in front of it ──
  const cabin = part(new THREE.BoxGeometry(2.4, 1.3, 1.5), CREAM, { outline: 0.05 });
  cabin.position.set(0, DECK_Y + 0.65, -2.6);
  const cabinRoof = part(new THREE.BoxGeometry(2.7, 0.16, 1.8), ACCENT, { outline: 0.04 });
  cabinRoof.position.set(0, DECK_Y + 1.38, -2.6);
  const cabinDoor = part(new THREE.BoxGeometry(0.6, 0.95, 0.08), RAIL, { outline: 0.03 });
  cabinDoor.position.set(0, DECK_Y + 0.5, -1.83);
  body.add(cabin, cabinRoof, cabinDoor);
  for (const x of [-0.78, 0.78]) {
    const w = part(new THREE.BoxGeometry(0.42, 0.38, 0.08), C.window, { outline: 0.02, emissive: 0x7a4a00 });
    w.position.set(x, DECK_Y + 0.75, -1.83);
    const back = part(new THREE.BoxGeometry(0.42, 0.38, 0.08), C.window, { outline: 0.02, emissive: 0x7a4a00 });
    back.position.set(x * 0.8, DECK_Y + 0.75, -3.37);
    body.add(w, back);
  }
  const wheel = shipWheel();
  wheel.position.set(0, DECK_Y, -1.55);
  body.add(wheel);

  // ── stern lantern on its post ──
  const lanternGlass = new THREE.MeshToonMaterial({ color: C.window, emissive: new THREE.Color(0xffa200), emissiveIntensity: 1 });
  const lantern = new THREE.Group();
  lantern.position.set(0, RIM + 0.5, STERN + 0.12);
  const post = part(new THREE.CylinderGeometry(0.07, 0.09, 1.6, 6), C.dark, { outline: 0.02 });
  post.position.y = 0.8;
  const frame = part(new THREE.BoxGeometry(0.42, 0.06, 0.42), C.dark, { outline: 0.02 });
  frame.position.y = 1.62;
  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.32), lanternGlass);
  glass.position.y = 1.86;
  outline(glass, 0.03);
  const lanternCap = part(new THREE.ConeGeometry(0.3, 0.3, 4), C.dark, { outline: 0.02 });
  lanternCap.rotation.y = Math.PI / 4;
  lanternCap.position.y = 2.22;
  lantern.add(post, frame, glass, lanternCap);
  body.add(lantern);

  // ── masts, yards, sails, lookout nest ──
  const FORE_Z = 1.5, MAIN_Z = -0.9;
  const FORE_TOP = 8.4, MAIN_TOP = 12.4; // main mast is tall enough to fly the big club flag
  const foreMast = part(new THREE.CylinderGeometry(0.12, 0.17, FORE_TOP - DECK_Y, 8), RAIL, { outline: 0.03 });
  foreMast.position.set(0, (FORE_TOP + DECK_Y) / 2, FORE_Z);
  const mainMast = part(new THREE.CylinderGeometry(0.13, 0.19, MAIN_TOP - DECK_Y, 8), RAIL, { outline: 0.03 });
  mainMast.position.set(0, (MAIN_TOP + DECK_Y) / 2, MAIN_Z);
  body.add(foreMast, mainMast);

  const sails: THREE.Mesh[] = [];
  const rig = (z: number, yardY: number, w: number, h: number) => {
    const yard = part(new THREE.CylinderGeometry(0.08, 0.08, w + 0.6, 6), RAIL, { outline: 0.03 });
    yard.rotation.z = Math.PI / 2;
    yard.position.set(0, yardY, z + 0.18);
    const s = sail(w, h);
    s.position.set(0, yardY - 0.05, z + 0.2);
    body.add(yard, s);
    sails.push(s);
  };
  rig(FORE_Z, 7.5, 3.7, 3.9);
  rig(MAIN_Z, 8.5, 4.5, 5.2);

  // Lookout nest above the main yard
  const nest = part(new THREE.CylinderGeometry(0.62, 0.5, 0.55, 12), RAIL, { outline: 0.04 });
  nest.position.set(0, 9.25, MAIN_Z);
  const nestRim = part(new THREE.CylinderGeometry(0.66, 0.66, 0.1, 12), ACCENT, { outline: 0.02 });
  nestRim.position.set(0, 9.55, MAIN_Z);
  body.add(nest, nestRim);

  // Club flag at the main masthead, pennant on the fore mast
  const flagPivot = new THREE.Group();
  flagPivot.position.set(0, MAIN_TOP - 0.12 - FLAG_H / 2, MAIN_Z - 0.16);
  const clubFlag = logoFlag();
  flagPivot.add(clubFlag.mesh);
  const truck = part(new THREE.SphereGeometry(0.16, 10, 8), GOLD, { outline: 0.02 });
  truck.position.set(0, MAIN_TOP + 0.08, MAIN_Z);
  body.add(truck);
  const pennantPivot = new THREE.Group();
  pennantPivot.position.set(0, FORE_TOP - 0.1, FORE_Z);
  const pennant = part(new THREE.ConeGeometry(0.16, 0.9, 4), CREAM, { outline: 0.02 });
  pennant.rotation.x = -Math.PI / 2;
  pennant.position.z = -0.45;
  pennantPivot.add(pennant);
  body.add(flagPivot, pennantPivot);

  // ── bowsprit, jib, emblem ──
  // The bowsprit rides high, on a post, so the sun figurehead fits underneath.
  const spritFrom = new THREE.Vector3(0, RIM + 1.3, 3.3);
  const spritTo = new THREE.Vector3(0, RIM + 2.0, BOW_REACH);
  const spritPost = part(new THREE.CylinderGeometry(0.13, 0.15, spritFrom.y - DECK_Y + 0.1, 8), RAIL, { outline: 0.03 });
  spritPost.position.set(0, (spritFrom.y + DECK_Y) / 2, spritFrom.z);
  body.add(spritPost);
  const sprit = part(new THREE.CylinderGeometry(0.08, 0.12, spritFrom.distanceTo(spritTo), 6), RAIL, { outline: 0.03 });
  sprit.position.copy(spritFrom).add(spritTo).multiplyScalar(0.5);
  sprit.quaternion.setFromUnitVectors(UP, spritTo.clone().sub(spritFrom).normalize());
  body.add(sprit);
  body.add(jib([FORE_TOP - 0.6, FORE_Z + 0.25], [RIM + 1.95, BOW_REACH - 0.3], [RIM + 1.5, 3.5]));

  const figurehead = sunFigurehead();
  figurehead.group.scale.setScalar(0.9);
  figurehead.group.position.set(0, RIM + 0.15, L + 0.45);
  figurehead.group.rotation.x = -0.18; // face tilted up toward the horizon
  body.add(figurehead.group);

  // ── rigging ──
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  body.add(
    rope(v(0, FORE_TOP - 0.3, FORE_Z), spritTo),
    rope(v(0, MAIN_TOP - 0.3, MAIN_Z), v(0, FORE_TOP - 0.3, FORE_Z)),
    rope(v(0, MAIN_TOP - 0.3, MAIN_Z), v(0, RIM + 2.6, STERN + 0.15)),
  );
  for (const s of [-1, 1]) {
    body.add(rope(v(0, FORE_TOP - 0.8, FORE_Z), v(s * 1.75, RIM + 0.5, FORE_Z - 0.2)));
    body.add(rope(v(0, 9.0, MAIN_Z), v(s * 2.0, RIM + 0.5, MAIN_Z - 0.3)));
  }

  // ── deck clutter, kept clear of the six crew spots ──
  const crate = part(new THREE.BoxGeometry(0.62, 0.62, 0.62), C.wood, { outline: 0.03 });
  crate.position.set(0, DECK_Y + 0.31, 2.85);
  crate.rotation.y = 0.35;
  const b1 = barrel();
  b1.position.set(0, DECK_Y + 0.3, 2.15);
  const coil = part(new THREE.TorusGeometry(0.26, 0.09, 6, 14), 0xd8c39a, { outline: 0.02 });
  coil.rotation.x = Math.PI / 2;
  coil.position.set(0, DECK_Y + 0.08, 0.35);
  body.add(crate, b1, coil);

  // ── gangplank: hinged on the starboard (-x) rail, hidden while stowed ──
  const plankPivot = new THREE.Group();
  plankPivot.position.copy(PLANK_TOP);
  plankPivot.visible = false;
  const plankBoard = new THREE.Group(); // 1 unit long along +y, scaled to the gap
  const boardGeo = new THREE.BoxGeometry(0.09, 1, 0.95).translate(0, 0.5, 0);
  plankBoard.add(part(boardGeo, DECK, { outline: 0.03 }));
  for (let i = 1; i < 6; i++) {
    const cleat = part(new THREE.BoxGeometry(0.14, 0.05, 0.85), RAIL, { outline: 0 }); // sticks out on both faces
    cleat.position.set(0, i / 6, 0);
    plankBoard.add(cleat);
  }
  plankPivot.add(plankBoard);
  body.add(plankPivot);

  // Bake everything that doesn't move on its own into a few meshes (saves ~350 draw calls).
  mergeStatic(body, [...sails, flagPivot, pennantPivot, figurehead.rays, plankPivot]);
  const plankDown = new THREE.Quaternion();
  const plankLocal = new THREE.Vector3();
  let plankAmount = 0, plankWant = 0, plankLen = 2;

  // ── wake + spray ──
  const wake = createWake(scene);
  const SPRAY = 120;
  const sprayPos = new Float32Array(SPRAY * 3);
  const sprayVel = new Float32Array(SPRAY * 3);
  const sprayLife = new Float32Array(SPRAY);
  const sprayGeo = new THREE.BufferGeometry();
  sprayGeo.setAttribute('position', new THREE.BufferAttribute(sprayPos, 3).setUsage(THREE.DynamicDrawUsage));
  const spray = new THREE.Points(
    sprayGeo,
    new THREE.PointsMaterial({ color: C.foam, size: 0.42, map: makeSprayTexture(), transparent: true, alphaTest: 0.5, depthWrite: false }),
  );
  spray.frustumCulled = false;
  scene.add(spray);
  let sprayNext = 0;
  for (let i = 0; i < SPRAY; i++) sprayPos[i * 3 + 1] = -10;

  function emitSpray(x: number, z: number, vx: number, vy: number, vz: number) {
    const i = sprayNext++ % SPRAY;
    sprayPos[i * 3] = x; sprayPos[i * 3 + 1] = 0.3; sprayPos[i * 3 + 2] = z;
    sprayVel[i * 3] = vx; sprayVel[i * 3 + 1] = vy; sprayVel[i * 3 + 2] = vz;
    sprayLife[i] = 0.45 + Math.random() * 0.3;
  }

  // ── state ──
  let heading = Math.PI; // facing north (−z)
  const vel = new THREE.Vector2(0, 0); // x, z
  let yawRate = 0, roll = 0, pitch = 0, prevFwd = 0, boost = 1, sprayT = 0;
  const stern = new THREE.Vector3();

  // mooring glide
  let moored = false, moorT = 0, moorDur = 1, calm = 0;
  const moorFrom = new THREE.Vector3(), moorTo = new THREE.Vector3();
  let moorFromH = 0, moorToH = 0;

  function update(dt: number, t: number, c: Controls, colliders: Collider[]) {
    if (moored) glide(dt);
    else drive(dt, c, colliders);
    animate(dt, t, c);
  }

  function glide(dt: number) {
    moorT = Math.min(1, moorT + dt / moorDur);
    const k = moorT * moorT * (3 - 2 * moorT);
    root.position.lerpVectors(moorFrom, moorTo, k);
    heading = moorFromH + angleDiff(moorFromH, moorToH) * k;
    vel.set(0, 0);
    yawRate = 0;
    prevFwd = 0;
  }

  function drive(dt: number, c: Controls, colliders: Collider[]) {
    const fx = Math.sin(heading), fz = Math.cos(heading); // forward
    const rx = -fz, rz = fx;                               // right
    let fwd = vel.x * fx + vel.y * fz;
    let lat = vel.x * rx + vel.y * rz;

    // Boost tank drains while used, refills slowly.
    const boosting = c.boost && c.throttle > 0 && boost > 0.02;
    boost = clamp(boost + (boosting ? -BOOST_DRAIN : BOOST_REFILL) * dt, 0, 1);

    const thrust = c.throttle > 0 ? c.throttle * (boosting ? BOOST_THRUST : THRUST) : c.throttle * REVERSE;
    fwd += (thrust - fwd * DRAG) * dt;
    lat *= Math.exp(-dt * GRIP);

    // Steering bites harder with speed, and flips in reverse.
    const authority = clamp(Math.abs(fwd) / 10, 0, 1) * 0.7 + 0.3;
    const targetYaw = -c.steer * TURN * authority * Math.sign(fwd || 1);
    yawRate += (targetYaw - yawRate) * (1 - Math.exp(-dt * TURN_RESPONSE));
    heading += yawRate * dt;

    const nfx = Math.sin(heading), nfz = Math.cos(heading);
    vel.set(nfx * fwd + -nfz * lat, nfz * fwd + nfx * lat);

    const p = root.position;
    p.x += vel.x * dt;
    p.z += vel.y * dt;

    // Bump off islands: test a few circles along the keel, push out, and
    // remove the velocity going into the shore.
    for (const col of colliders) {
      for (const s of HULL_SAMPLES) {
        const dx = p.x + nfx * s - col.x, dz = p.z + nfz * s - col.z;
        const d = Math.hypot(dx, dz);
        const R = col.r + HULL_R - 0.4;
        if (d < R && d > 1e-4) {
          const nx = dx / d, nz = dz / d;
          p.x += nx * (R - d);
          p.z += nz * (R - d);
          const vn = vel.x * nx + vel.y * nz;
          if (vn < 0) vel.set(vel.x - nx * vn * 1.3, vel.y - nz * vn * 1.3).multiplyScalar(0.8);
        }
      }
    }
    const fromCenter = Math.hypot(p.x, p.z);
    if (fromCenter > WORLD_RADIUS) {
      // Edge of the world: stop going outward but keep sliding along it.
      const nx = p.x / fromCenter, nz = p.z / fromCenter;
      p.x = nx * WORLD_RADIUS;
      p.z = nz * WORLD_RADIUS;
      const vn = vel.x * nx + vel.y * nz;
      if (vn > 0) vel.set(vel.x - nx * vn, vel.y - nz * vn);
    }
  }

  function animate(dt: number, t: number, c: Controls) {
    const p = root.position;
    const nfx = Math.sin(heading), nfz = Math.cos(heading);
    const fwd = vel.x * nfx + vel.y * nfz;
    const speed = vel.length();
    const sf = clamp(speed / TOP_SPEED, 0, 1.5);
    const accel = (fwd - prevFwd) / Math.max(dt, 1e-4);
    prevFwd = fwd;

    // A big ship leans less and rides slow, long swells.
    root.rotation.y = heading;
    const targetRoll = clamp(-yawRate * sf * 0.3, -0.15, 0.15);
    roll += (targetRoll - roll) * (1 - Math.exp(-dt * 2));
    const targetPitch = -sf * 0.035 - clamp(accel * 0.006, -0.025, 0.04);
    pitch += (targetPitch - pitch) * (1 - Math.exp(-dt * 2));
    const swell = Math.sin(p.x * 0.18 + t * 1.3) * Math.cos(p.z * 0.15 - t * 1.0);
    // Tied up at a pier the ship barely moves, so the gangplank stays put.
    calm += ((moored ? 1 : 0) - calm) * (1 - Math.exp(-dt * 1.5));
    const sea = 1 - calm * 0.85;
    body.rotation.z = (roll + Math.sin(t * 0.9) * 0.03) * sea;
    body.rotation.x = (pitch + Math.sin(t * 0.7) * 0.018 + swell * 0.02) * sea;
    body.position.y = (Math.sin(t * 1.1) * 0.16 + swell * 0.12) * sea;

    // Gangplank swings from upright down onto the pier.
    plankAmount = clamp(plankAmount + (plankWant > plankAmount ? 1 : -1) * dt / 0.9, 0, 1);
    if (Math.abs(plankWant - plankAmount) < dt / 0.9) plankAmount = plankWant;
    plankPivot.visible = plankAmount > 0;
    if (plankPivot.visible) {
      const e = plankAmount * plankAmount * (3 - 2 * plankAmount);
      plankPivot.quaternion.identity().slerp(plankDown, e);
      plankBoard.scale.y = 1.2 + (plankLen - 1.2) * e;
    }

    // Sails fill with speed; flags stream back.
    const fill = 0.35 + clamp(sf, 0, 1.3) * 0.75;
    for (const s of sails) s.scale.z += (fill - s.scale.z) * (1 - Math.exp(-dt * 2));
    flagPivot.rotation.y = Math.sin(t * (1.3 + sf)) * (0.12 - sf * 0.06);
    clubFlag.wave(t, sf);
    figurehead.rays.rotation.z += dt * 0.25;
    pennantPivot.rotation.y = Math.sin(t * (5 + sf * 6) + 1) * (0.35 - sf * 0.15);
    lanternGlass.emissiveIntensity = 0.85 + Math.sin(t * 7.3) * 0.06 + Math.sin(t * 13.1) * 0.04;

    // Wake from the stern
    stern.set(p.x - nfx * 4.1, 0, p.z - nfz * 4.1);
    wake.update(t, stern, -nfz, nfx, speed);

    // Spray from the bow when fast or turning hard
    sprayT -= dt;
    const sprayAmount = sf * 1.2 + Math.abs(yawRate) * sf * 1.2;
    if (sprayAmount > 0.5 && sprayT <= 0) {
      sprayT = 0.04 / sprayAmount;
      for (const side of [-1, 1]) {
        const bx = p.x + nfx * 3.4 + -nfz * side * 1.0;
        const bz = p.z + nfz * 3.4 + nfx * side * 1.0;
        const out = 2 + Math.random() * 2.4;
        emitSpray(bx, bz, -nfz * side * out + vel.x * 0.5, 2 + Math.random() * 2.6 * sf, nfx * side * out + vel.y * 0.5);
      }
    }
    for (let i = 0; i < SPRAY; i++) {
      if (sprayLife[i] <= 0) continue;
      sprayLife[i] -= dt;
      sprayVel[i * 3 + 1] -= 12 * dt;
      sprayPos[i * 3] += sprayVel[i * 3] * dt;
      sprayPos[i * 3 + 1] += sprayVel[i * 3 + 1] * dt;
      sprayPos[i * 3 + 2] += sprayVel[i * 3 + 2] * dt;
      if (sprayLife[i] <= 0 || sprayPos[i * 3 + 1] < 0) { sprayLife[i] = 0; sprayPos[i * 3 + 1] = -10; }
    }
    sprayGeo.attributes.position.needsUpdate = true;
  }

  function teleport(pos: THREE.Vector3, h: number) {
    root.position.set(pos.x, 0, pos.z);
    heading = h;
    root.rotation.y = h;
    vel.set(0, 0);
    yawRate = 0;
    prevFwd = 0;
    moored = false;
    plankAmount = plankWant = 0;
    plankPivot.visible = false;
  }

  function moor(pos: THREE.Vector3, h: number) {
    moorFrom.copy(root.position);
    moorTo.set(pos.x, 0, pos.z);
    moorFromH = heading;
    moorToH = h;
    moorDur = clamp(moorFrom.distanceTo(moorTo) / 5 + Math.abs(angleDiff(heading, h)) * 0.9, 1.2, 4.5);
    moorT = 0;
    moored = true;
  }

  function setPlank(landing: THREE.Vector3 | null) {
    if (!landing) { plankWant = 0; return; }
    // Aim using where the ship will rest, not where the deck happens to bob right now.
    const m = new THREE.Matrix4().compose(moorTo, new THREE.Quaternion().setFromAxisAngle(UP, moorToH), new THREE.Vector3(1, 1, 1));
    plankLocal.copy(landing).applyMatrix4(m.invert()).sub(PLANK_TOP);
    plankLen = plankLocal.length();
    plankDown.setFromUnitVectors(UP, plankLocal.normalize());
    plankWant = 1;
  }

  return {
    position: root.position,
    get heading() { return heading; },
    get speed() { return vel.length(); },
    get boost() { return boost; },
    deck: body,
    get moored() { return moored; },
    get settled() { return moored && moorT >= 1; },
    get plank() { return plankAmount; },
    update,
    teleport,
    moor,
    unmoor() { moored = false; },
    setPlank,
  };
}
