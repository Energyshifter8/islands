import * as THREE from 'three';
import type { BuildingType } from '@/types/portfolio';
import { C } from './palette';
import { part, toon, type PartOptions } from './toon';
import { clamp, easeOutBack, easeOutCubic, easeInCubic } from './util';

const BUILD_TIME = 3.4; // seconds for a full build

interface BuildingSpec {
  /** Always visible: the slab the building stands on */
  foundation: THREE.Object3D[];
  /** Appear one after another while building, in this order */
  parts: THREE.Object3D[];
  /** Footprint width / depth and total height, for scaffolding and crane */
  w: number;
  d: number;
  height: number;
  /** Optional per-frame animation (e.g. turbine blades) */
  tick?: (dt: number, done: boolean) => void;
}

// ── small shape helpers (local coords, ground at y = 0) ──────────
function box(w: number, h: number, d: number, color: number, x = 0, y = 0, z = 0, t = 0.05) {
  const m = part(new THREE.BoxGeometry(w, h, d), color, { outline: t });
  m.position.set(x, y, z);
  return m;
}
function cyl(rt: number, rb: number, h: number, seg: number, color: number, x = 0, y = 0, z = 0, opts: PartOptions = {}) {
  const m = part(new THREE.CylinderGeometry(rt, rb, h, seg), color, { outline: 0.05, ...opts });
  m.position.set(x, y, z);
  return m;
}
/** Triangular roof, ridge along x. w = length, h = height, d = span. */
function gable(w: number, h: number, d: number, color: number, x = 0, y = 0, z = 0) {
  const s = new THREE.Shape();
  s.moveTo(-d / 2, 0);
  s.lineTo(d / 2, 0);
  s.lineTo(0, h);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false });
  geo.translate(0, 0, -w / 2);
  geo.rotateY(Math.PI / 2);
  const m = part(geo, color, { outline: 0.06 });
  m.position.set(x, y, z);
  return m;
}
const win = (x: number, y: number, z: number, w = 0.7, h = 0.7) => box(w, h, 0.08, C.window, x, y, z, 0.03);

// ── building types ──────────────────────────────────────────────
const BUILDERS: Record<BuildingType, (accent: number) => BuildingSpec> = {
  house(accent) {
    const foundation = [box(6.6, 0.3, 5.6, C.stone, 0, 0.15, 0)];
    const parts: THREE.Object3D[] = [
      box(6, 2.2, 5, C.wall, 0, 1.4, 0),
      box(1.1, 1.6, 0.12, C.door, 0, 1.1, 2.53),
      win(-1.9, 1.5, 2.53),
      win(1.9, 1.5, 2.53),
      box(6.4, 0.2, 5.4, C.wood, 0, 2.6, 0),
      box(5.2, 1.8, 4.4, C.wall, 0, 3.6, 0),
      win(-1.2, 3.6, 2.23),
      win(1.2, 3.6, 2.23),
      gable(5.8, 2, 5, accent, 0, 4.5, 0),
      box(0.6, 1.4, 0.6, C.brick, 1.6, 5.6, -0.9),
    ];
    const panel = box(1.8, 0.08, 1.2, C.panel, -1.2, 4.5 + (1 - 1.2 / 2.5) * 2 + 0.1, 1.2, 0.03);
    panel.rotation.x = Math.atan2(2, 2.5); // lies on the roof slope
    parts.push(panel);
    return { foundation, parts, w: 6.6, d: 5.6, height: 6.6 };
  },

  workshop(accent) {
    const foundation = [box(8.2, 0.3, 5.8, C.stone, 0, 0.15, 0)];
    const parts: THREE.Object3D[] = [
      box(7.6, 2.6, 5, C.wall, 0, 1.6, 0),
      box(2.6, 2, 0.12, accent, 0, 1.3, 2.53),
      win(-2.6, 1.8, 2.53, 1.2, 0.8),
      win(2.6, 1.8, 2.53, 1.2, 0.8),
    ];
    for (const i of [-1, 0, 1]) {
      const roof = gable(5.4, 1.2, 2.6, i === 0 ? C.glass : accent, i * 2.55, 2.9, 0);
      roof.rotation.y = Math.PI / 2;
      parts.push(roof);
    }
    parts.push(cyl(0.3, 0.35, 2.2, 8, C.brick, 3.1, 4.0, -1.8));
    parts.push(box(0.8, 0.8, 0.8, C.wood, 3.4, 0.7, 3.4));
    parts.push(box(0.6, 0.6, 0.6, C.wood, 3.5, 1.4, 3.4));
    return { foundation, parts, w: 8.2, d: 5.8, height: 5 };
  },

  tower(accent) {
    const foundation = [box(5, 0.3, 5, C.stone, 0, 0.15, 0)];
    const parts: THREE.Object3D[] = [];
    let y = 0.3, s = 4.2;
    for (let i = 0; i < 4; i++) {
      s = 4.2 - i * 0.35;
      const h = 1.7;
      parts.push(box(s, h, s, i % 2 ? accent : C.wall, 0, y + h / 2, 0));
      parts.push(box(s * 0.7, 0.5, 0.08, C.glass, 0, y + h * 0.55, s / 2 + 0.04, 0.02));
      y += h;
      parts.push(box(s + 0.3, 0.15, s + 0.3, C.dark, 0, y + 0.075, 0, 0.02));
      y += 0.15;
    }
    const roof = part(new THREE.ConeGeometry(s * 0.85, 1.6, 4), accent, { outline: 0.06 });
    roof.rotation.y = Math.PI / 4;
    roof.position.y = y + 0.8;
    parts.push(roof);
    parts.push(cyl(0.05, 0.05, 1.4, 4, C.dark, 0, y + 2.2, 0, { outline: 0 }));
    parts.push(cyl(0.18, 0.18, 0.18, 8, 0xff5a4a, 0, y + 2.95, 0, { emissive: 0xff2a1a, outline: 0.03 }));
    return { foundation, parts, w: 5, d: 5, height: y + 3 };
  },

  lighthouse(accent) {
    const foundation = [cyl(2.8, 3, 0.3, 12, C.stone, 0, 0.15, 0)];
    const parts: THREE.Object3D[] = [];
    let y = 0.3;
    [1.9, 1.75, 1.6, 1.45].forEach((r, i) => {
      parts.push(cyl(r - 0.15, r, 1.6, 12, i % 2 ? accent : C.wall, 0, y + 0.8, 0));
      y += 1.6;
    });
    parts.push(cyl(1.8, 1.8, 0.2, 12, C.dark, 0, y + 0.1, 0, { outline: 0.03 }));
    y += 0.2;
    parts.push(cyl(0.9, 0.9, 1.1, 8, C.window, 0, y + 0.55, 0, { emissive: 0xffb000 }));
    y += 1.1;
    const cap = part(new THREE.ConeGeometry(1.3, 1.1, 8), accent, { outline: 0.05 });
    cap.position.y = y + 0.55;
    parts.push(cap);
    y += 1.1;
    parts.push(box(2.4, 1.6, 2.2, C.wall, 3, 1.1, 0.6));
    parts.push(gable(2.6, 1, 2.4, accent, 3, 1.9, 0.6));
    parts.push(box(0.6, 1, 0.08, C.door, 3, 0.8, 1.74, 0.03));
    return { foundation, parts, w: 6, d: 6, height: y + 0.4 };
  },

  turbine(accent) {
    const foundation = [box(5.4, 0.3, 4.2, C.stone, 0, 0.15, 0)];
    const parts: THREE.Object3D[] = [
      box(3, 2, 2.6, C.wall, -0.8, 1.3, 0.4),
      box(3.3, 0.25, 2.9, accent, -0.8, 2.42, 0.4),
      box(0.9, 1.4, 0.1, C.door, -0.8, 1.0, 1.72, 0.03),
      win(-1.8, 1.5, 1.72, 0.6, 0.5),
      box(0.9, 1.1, 0.9, accent, 1.7, 0.85, 1.3),
      cyl(0.25, 0.45, 9, 8, C.wall, 1.5, 4.8, -0.9),
      box(0.8, 0.8, 1.8, C.wall, 1.5, 9.6, -0.9),
    ];
    const rotor = new THREE.Group();
    rotor.position.set(1.5, 9.6, 0.15);
    const hub = cyl(0.3, 0.3, 0.4, 8, accent);
    hub.rotation.x = Math.PI / 2;
    rotor.add(hub);
    for (let i = 0; i < 3; i++) {
      const pivot = new THREE.Group();
      pivot.rotation.z = (i * Math.PI * 2) / 3;
      pivot.add(box(0.35, 3.6, 0.12, C.wall, 0, 1.9, 0.1, 0.03));
      rotor.add(pivot);
    }
    parts.push(rotor);
    return {
      foundation, parts, w: 5.4, d: 4.2, height: 12,
      tick(dt, done) { rotor.rotation.z -= dt * (done ? 2.4 : 0.15); },
    };
  },
};

// ── scaffolding + crane ─────────────────────────────────────────
function makeScaffold(w: number, d: number, h: number): THREE.Group {
  const g = new THREE.Group();
  const W = w / 2 + 0.5, D = d / 2 + 0.5;
  const mat = toon(C.steel);
  const add = (geo: THREE.BufferGeometry, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    g.add(m);
  };
  const pole = new THREE.BoxGeometry(0.12, h, 0.12);
  for (const x of [-W, 0, W]) for (const z of [-D, 0, D]) if (x || z) add(pole, x, h / 2, z);
  const railX = new THREE.BoxGeometry(2 * W, 0.1, 0.1);
  const railZ = new THREE.BoxGeometry(0.1, 0.1, 2 * D);
  const plank = new THREE.Mesh(new THREE.BoxGeometry(2 * W, 0.06, 0.6), toon(C.wood));
  for (let y = 1.4; y < h; y += 1.6) {
    add(railX, 0, y, D); add(railX, 0, y, -D);
    add(railZ, W, y, 0); add(railZ, -W, y, 0);
    const p = plank.clone();
    p.position.set(0, y - 0.05, D + 0.3);
    g.add(p);
  }
  return g;
}

interface Crane {
  group: THREE.Group;
  jib: THREE.Group;
  load: THREE.Mesh;
}

function makeCrane(h: number, w: number, d: number, accent: number): Crane {
  const group = new THREE.Group();
  const H = h + 2.5;
  group.position.set(-(w / 2 + 0.9), 0, -(d / 2 + 0.3));
  const mast = part(new THREE.BoxGeometry(0.5, H, 0.5), C.steel, { outline: 0.04 });
  mast.position.y = H / 2;
  group.add(mast);
  const jib = new THREE.Group();
  jib.position.y = H;
  group.add(jib);
  const arm = part(new THREE.BoxGeometry(7.5, 0.35, 0.35), C.steel, { outline: 0.04 });
  arm.position.x = 2.4;
  const weight = part(new THREE.BoxGeometry(1, 0.7, 0.7), C.dark, { outline: 0.04 });
  weight.position.x = -1.1;
  const cab = part(new THREE.BoxGeometry(0.7, 0.6, 0.7), C.wall, { outline: 0.04 });
  cab.position.set(0.2, -0.45, 0);
  const cable = new THREE.Mesh(new THREE.BoxGeometry(0.04, 3, 0.04), toon(C.dark));
  cable.position.set(5, -1.5, 0);
  const load = part(new THREE.BoxGeometry(0.9, 0.5, 0.9), accent, { outline: 0.04 });
  load.position.set(5, -3.2, 0);
  jib.add(arm, weight, cab, cable, load);
  return { group, jib, load };
}

export type ConstructionState = 'idle' | 'building' | 'done';

/** A construction site that builds itself when started. */
export class Construction {
  readonly group = new THREE.Group();
  readonly height: number;
  /** Radius around the centre that the site needs (building, scaffold, crane) */
  readonly footprint: number;
  progress = 0;
  state: ConstructionState = 'idle';

  private readonly spec: BuildingSpec;
  private readonly parts: THREE.Object3D[];
  private readonly scaffold: THREE.Group;
  private readonly crane: Crane;
  private cleanup = 0;

  constructor(type: BuildingType, accent: number) {
    this.spec = (BUILDERS[type] ?? BUILDERS.house)(accent);
    this.height = this.spec.height;
    const { w, d } = this.spec;
    this.footprint = Math.max(Math.hypot(w / 2 + 0.5, d / 2 + 0.5), Math.hypot(w / 2 + 0.9, d / 2 + 0.3)) + 0.4;
    this.spec.foundation.forEach((m) => this.group.add(m));
    this.parts = this.spec.parts;
    this.parts.forEach((p) => {
      p.userData.y = p.position.y;
      p.visible = false;
      this.group.add(p);
    });
    this.scaffold = makeScaffold(this.spec.w, this.spec.d, this.spec.height * 0.75);
    this.crane = makeCrane(this.spec.height, this.spec.w, this.spec.d, accent);
    this.group.add(this.scaffold, this.crane.group);
  }

  start(): void {
    if (this.state === 'idle') this.state = 'building';
  }

  finishInstantly(): void {
    this.progress = 1;
    this.cleanup = 1;
    this.state = 'done';
    this.apply();
    this.scaffold.visible = false;
    this.crane.group.visible = false;
  }

  /** Drop each part into place according to the overall progress. */
  private apply(): void {
    const n = this.parts.length;
    this.parts.forEach((p, i) => {
      const start = (i / n) * 0.82;
      const k = clamp((this.progress - start) / 0.2, 0, 1);
      p.visible = k > 0;
      p.position.y = (p.userData.y as number) + (1 - easeOutCubic(k)) * 5;
      p.scale.setScalar(0.4 + 0.6 * easeOutBack(k));
    });
  }

  update(dt: number, t: number): void {
    const { jib, load } = this.crane;
    if (this.state === 'building') {
      this.progress = Math.min(1, this.progress + dt / BUILD_TIME);
      this.apply();
      jib.rotation.y = Math.sin(t * 2.2) * 1.2;
      load.position.y = -3.2 + Math.sin(t * 4) * 0.6;
      if (this.progress >= 1) this.state = 'done';
    } else if (this.state === 'idle') {
      jib.rotation.y = Math.sin(t * 0.4) * 0.6;
    } else if (this.cleanup < 1) {
      // Finished: scaffolding and crane sink away.
      this.cleanup = Math.min(1, this.cleanup + dt * 1.2);
      const e = easeInCubic(this.cleanup);
      this.scaffold.scale.y = Math.max(0.001, 1 - e);
      this.crane.group.scale.setScalar(Math.max(0.001, 1 - e));
      if (this.cleanup >= 1) {
        this.scaffold.visible = false;
        this.crane.group.visible = false;
      }
    }
    this.spec.tick?.(dt, this.state === 'done');
  }
}
