import * as THREE from 'three';
import type { IsletSpec } from '@/types/portfolio';
import type { PlacedProject, PlacedSponsor } from './layout';
import type { SponsorIsland } from './sponsor';
import { WORLD_RADIUS, DETAIL_DISTANCE, DRAW_DISTANCE, EDGE_FADE } from '@/config/world';
import { createScene } from './scene';
import { createOcean } from './ocean';
import { createIsland, createIslet, SITE_Y, type Island } from './islands';
import { createShip, KNOTS, TOP_SPEED, type Ship, type Controls } from './ship';
import { createBursts } from './effects';
import { createMinimap, type MapTarget } from './minimap';
import { createSky } from './sky';
import { createScenery } from './scenery';
import { createCrew, type Crew } from './crew';
import { clamp, angleDiff, type TouchInput } from './util';
import { C } from './palette';
import { SAKURA } from './sakura';

const NEAR = 22; // how close (beyond the shore) before an island reacts
const ASHORE_SPEED = 4; // the "Go ashore" button only shows below this speed (units/s)
const SPONSOR_NEAR = 55; // how close to a sponsor island's beach before its card shows
const SHORE = 1.2;

/** sailing → mooring → disembarking → ashore → boarding → castingOff → sailing */
export type ShoreState = 'sailing' | 'mooring' | 'disembarking' | 'ashore' | 'boarding' | 'castingOff';

export interface ShoreInfo {
  state: ShoreState;
  /** Near an island and slow enough to tie up */
  canGoAshore: boolean;
}
const KEYS = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'shift'];

export interface Telemetry {
  /** speed in knots */
  knots: number;
  /** compass bearing in degrees, 0 = north, 90 = east */
  bearing: number;
  /** boost tank 0..1 */
  boost: number;
}

export interface WorldOptions {
  canvas: HTMLCanvasElement;
  minimapCanvas: HTMLCanvasElement;
  /** One DOM element per project, moved over its island every frame */
  signEls: (HTMLElement | null)[];
  /** Projects with positions, in journey order (see layout.ts) */
  projects: PlacedProject[];
  islets: IsletSpec[];
  sponsors: PlacedSponsor[];
  /** Index of the player's own island: the ship starts between it and the sponsor island */
  home: number;
  /** Written by the touch joystick and boost button */
  touch: TouchInput;
  /** Ids of projects that were already built on an earlier visit */
  built: Iterable<string>;
  /** Index of the island the ship reached, or -1 when it leaves */
  onActive?: (index: number) => void;
  /** Build progress (0..1) of the active island */
  onProgress?: (progress: number) => void;
  /** A building finished */
  onBuilt?: (projectId: string) => void;
  /** The player steered for the first time */
  onFirstMove?: () => void;
  /** The minimap (or the N key) asked to sail to an island */
  onJumpRequest?: (index: number) => void;
  /** The minimap asked to sail to a sponsor island */
  onSponsorJumpRequest?: (index: number) => void;
  /** Index of the sponsor island the ship is near, or -1 */
  onSponsor?: (index: number) => void;
  /** Speed, compass and boost, about 10 times a second */
  onTelemetry?: (t: Telemetry) => void;
  /** The first frame has been drawn */
  onReady?: () => void;
  /** Crew / mooring state changed */
  onShore?: (info: ShoreInfo) => void;
}

export interface World {
  jumpTo(index: number): void;
  /** Sail (teleport) to just off a sponsor island, facing it */
  jumpToSponsor(index: number): void;
  /** Index of the island after the current (or last visited) one */
  nextIndex(): number;
  goAshore(): void;
  board(): void;
  setPaused(paused: boolean): void;
  destroy(): void;
}

declare global {
  interface Window {
    /** Stops the world that is currently running, if any (guards against duplicates after hot reload) */
    __stopIslandsWorld?: () => void;
    /** Local-development test hook */
    __islands?: {
      ship: Ship; islands: Island[]; crew: Crew; sponsors: () => SponsorIsland[]; shore: () => ShoreState; jumpTo: (index: number) => void; press: (key: string, down: boolean) => void;
      scene: THREE.Scene; renderer: THREE.WebGLRenderer; camera: THREE.PerspectiveCamera; ocean: THREE.Mesh;
      debug: () => unknown;
    };
  }
}

/**
 * Starts the 3D world on a canvas. The React UI talks to it through
 * callbacks (out) and the returned methods (in).
 */
export function createWorld({
  canvas,
  minimapCanvas,
  signEls,
  projects,
  islets: isletData,
  sponsors,
  home,
  touch,
  built: builtInit,
  onActive,
  onProgress,
  onBuilt,
  onFirstMove,
  onJumpRequest,
  onSponsorJumpRequest,
  onSponsor,
  onTelemetry,
  onReady,
  onShore,
}: WorldOptions): World {
  // Only one world may run at a time: stop a leftover one (e.g. after a hot reload).
  window.__stopIslandsWorld?.();
  const built = new Set<string>(builtInit);
  const { renderer, scene, camera, followSun, lowerQuality, dispose: disposeScene } = createScene(canvas);

  const islands = projects.map((p, i) => createIsland(p, i));
  islands.forEach((isl) => {
    scene.add(isl.group, isl.proxy);
    if (built.has(isl.project.id)) isl.site.finishInstantly();
  });
  const islets = isletData.map((d, i) => createIslet(d, i));
  islets.forEach((s) => scene.add(s.group));

  const everything = [...islands, ...islets];
  // Sponsor islands collide and shape the sea from the start; their 3D model loads afterwards.
  const colliders = [
    ...everything.map((o) => ({ x: o.x, z: o.z, r: o.collideR })),
    ...sponsors.map((sp) => ({ x: sp.x, z: sp.z, r: sp.r * SHORE + 0.4 })),
  ];
  const ocean = createOcean([
    ...sponsors.map((sp) => ({ x: sp.x, z: sp.z, r: sp.r })),
    ...everything.map((o) => ({ x: o.x, z: o.z, r: o.r })),
  ]);
  scene.add(ocean.mesh);

  const sky = createSky(scene);
  const scenery = createScenery(scene, islands);
  const ship = createShip(scene);
  const crew = createCrew(scene, ship);
  const bursts = createBursts(scene);
  const minimap = createMinimap(minimapCanvas, islands, sponsors, (target: MapTarget) =>
    target.kind === 'island' ? onJumpRequest?.(target.index) : onSponsorJumpRequest?.(target.index));

  // ── sponsor islands: loaded on their own, after the first frame, so they don't hold up the start ──
  const sponsorIslands: SponsorIsland[] = [];
  let destroyed = false;
  function loadSponsors() {
    if (!sponsors.length) return;
    import('./sponsor')
      .then(({ createSponsorIsland }) => Promise.all(sponsors.map((sp) => createSponsorIsland(sp))))
      .then((list) => {
        if (destroyed) return;
        for (const s of list) { scene.add(s.group); sponsorIslands.push(s); }
      })
      .catch((err) => console.error('Sponsor island failed to load', err));
  }
  let nearSponsor = -1;

  // Start between the home island and the (first) sponsor island, facing the sponsor.
  {
    const sp = sponsors[0], h = islands[home] ?? islands[0];
    if (sp && h) {
      let dx = h.x - sp.x, dz = h.z - sp.z;
      const len = Math.hypot(dx, dz) || 1;
      dx /= len; dz /= len;
      const d = sp.r * SHORE + 95;
      ship.teleport(new THREE.Vector3(sp.x + dx * d, 0, sp.z + dz * d), Math.atan2(-dx, -dz));
    } else if (h) {
      ship.teleport(h.dockPoint, h.dockHeading);
    }
  }

  // ── chase camera: low, behind the ship, swinging round with it ──
  const camPos = new THREE.Vector3();
  const lookAt = new THREE.Vector3();
  const goal = new THREE.Vector3();
  let camYaw = ship.heading;
  let zoom = 1;
  let lookAhead = 10;
  let pullBack = 1; // >1 on phones while a project card is open, so tall buildings fit
  let speedZoom = 0; // 0…1: the camera pulls back and up when sailing fast
  let grand = 0; // 0…1: near a sponsor island the camera rises and looks up, so the monument fits

  /** 0…1: how close the ship is to a sakura island (see updateMood) */
  let mood = 0;
  function cameraGoal(out: THREE.Vector3, yaw: number) {
    const narrow = window.innerWidth < 720;
    const sp = Math.min(ship.speed, TOP_SPEED * 1.5);
    const calm = 1 + mood * 0.12; // near the sakura island: a little further back and higher
    const dist = (27 + sp * 0.25 + speedZoom * 14 + grand * 16) * zoom * (narrow ? 1.3 : 1) * pullBack * calm;
    const height = (10.5 + sp * 0.08 + speedZoom * 6 + grand * 7) * zoom * (narrow ? 1.2 : 1) * pullBack * pullBack * calm;
    return out.set(ship.position.x - Math.sin(yaw) * dist, height, ship.position.z - Math.cos(yaw) * dist);
  }
  function lookGoal(out: THREE.Vector3) {
    return out.set(
      ship.position.x + Math.sin(camYaw) * lookAhead,
      3.4 + grand * 17,
      ship.position.z + Math.cos(camYaw) * lookAhead,
    );
  }
  function snapCamera() {
    camYaw = ship.heading;
    cameraGoal(camPos, camYaw);
    lookGoal(lookAt);
    camera.position.copy(camPos);
    camera.lookAt(lookAt);
  }

  // ── input: keyboard (tank controls) + touch joystick ──
  const keys = new Set<string>();
  let paused = false;
  let moved = false;
  const keyName = (e: KeyboardEvent) => e.key.toLowerCase();
  const onKeyDown = (e: KeyboardEvent) => {
    const k = keyName(e);
    if (paused) return;
    if (!e.repeat && k === 'e') {
      if (canGoAshore) api.goAshore();
      else if (shore === 'ashore') api.board();
      return;
    }
    if (!e.repeat && k === 'n') {
      onJumpRequest?.(api.nextIndex());
      return;
    }
    if (!KEYS.includes(k)) return;
    keys.add(k);
    if (k.startsWith('arrow') || k === ' ') e.preventDefault();
  };
  const onKeyUp = (e: KeyboardEvent) => {
    const k = keyName(e);
    keys.delete(k);
    // stop Space from "clicking" whatever button has focus while sailing
    if (k === ' ' && !paused) e.preventDefault();
  };
  const onBlur = () => keys.clear();
  const onWheel = (e: WheelEvent) => { zoom = clamp(zoom + e.deltaY * 0.0008, 0.6, 1.8); };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('wheel', onWheel, { passive: true });

  const controls: Controls = { throttle: 0, steer: 0, boost: false };
  function readControls(): Controls {
    if (paused || shore !== 'sailing') {
      controls.throttle = controls.steer = 0;
      controls.boost = false;
      return controls;
    }
    let throttle = 0, steer = 0;
    if (keys.has('w') || keys.has('arrowup')) throttle += 1;
    if (keys.has('s') || keys.has('arrowdown')) throttle -= 1;
    if (keys.has('a') || keys.has('arrowleft')) steer -= 1;
    if (keys.has('d') || keys.has('arrowright')) steer += 1;
    // joystick: up = ahead, sideways = steer
    throttle += -touch.z;
    steer += touch.x;
    controls.throttle = clamp(throttle, -1, 1);
    controls.steer = clamp(steer, -1, 1);
    controls.boost = keys.has(' ') || keys.has('shift') || touch.boost;
    return controls;
  }

  // ── signs over the islands (fade with distance) ──
  const v = new THREE.Vector3();
  const signHalfW: number[] = [];
  function updateSigns() {
    const w = window.innerWidth, h = window.innerHeight;
    const map = minimapCanvas.getBoundingClientRect();
    islands.forEach((isl, i) => {
      const el = signEls[i];
      if (!el) return;
      v.copy(isl.signPos).project(camera);
      const dist = camera.position.distanceTo(isl.signPos);
      const opacity = clamp((230 - dist) / 60, 0, 1);
      if (v.z > 1 || Math.abs(v.x) > 1.15 || Math.abs(v.y) > 1.15 || opacity <= 0) {
        el.style.visibility = 'hidden';
        return;
      }
      const sy = (-v.y * 0.5 + 0.5) * h;
      // fade out under the top bar instead of overlapping it
      let sx = (v.x * 0.5 + 0.5) * w;
      // …and slide out from under the minimap (signs are anchored bottom-centre, ~53 px tall)
      const half = (signHalfW[i] ||= el.offsetWidth / 2);
      let blocked = false;
      if (sy > map.top && sy - 53 < map.bottom && sx + half > map.left - 6 && sx - half < map.right) {
        sx = map.left - 6 - half;
        blocked = sx - half < 6; // no room beside it on a narrow screen
      }
      const fade = blocked ? 0 : opacity * clamp((sy - 80) / 50, 0, 1);
      if (fade <= 0) {
        el.style.visibility = 'hidden';
        return;
      }
      el.style.visibility = 'visible';
      el.style.opacity = String(fade);
      el.style.transform = `translate(${sx}px, ${sy}px) translate(-50%, -100%)`;
    });
  }

  // ── sakura mood: pink fog, sky and sea edge as the ship nears a sakura island ──
  const moodIslands = islands.filter((isl) => isl.theme === 'sakura');
  const fogBase = new THREE.Color(C.sky), fogPink = new THREE.Color(SAKURA.fog);
  const skyPink = new THREE.Color(SAKURA.skyTop), horizonPink = new THREE.Color(SAKURA.fog);
  const fog = scene.fog as THREE.Fog;
  const oceanFog = (ocean.mesh.material as THREE.ShaderMaterial).uniforms.uFog.value as THREE.Color;
  const mist = new THREE.Color(0xe4f1f2);
  /** 0…1: how close the ship is to the edge of the world (sea mist closes in) */
  let edge = 0;
  function updateMood(dt: number) {
    let target = 0;
    for (const isl of moodIslands) {
      const d = Math.hypot(ship.position.x - isl.x, ship.position.z - isl.z) - isl.r;
      target = Math.max(target, clamp((110 - d) / 80, 0, 1));
    }
    target = target * target * (3 - 2 * target);
    mood += (target - mood) * (1 - Math.exp(-dt * 1.2));
    const fromCentre = Math.hypot(ship.position.x, ship.position.z);
    const e = clamp((fromCentre - (WORLD_RADIUS - EDGE_FADE)) / EDGE_FADE, 0, 1);
    edge = e * e * (3 - 2 * e);
    fog.color.copy(fogBase).lerp(fogPink, mood * 0.85).lerp(mist, edge * 0.8);
    fog.near = (200 - mood * 70) * (1 - edge * 0.8);
    fog.far = (430 - mood * 60) * (1 - edge * 0.55);
    (scene.background as THREE.Color).copy(fog.color);
    oceanFog.copy(fog.color);
    sky.setTint(skyPink, horizonPink, mood * 0.75);
  }

  /**
   * Level of detail: near islands are drawn in full, far ones as a single simple shape,
   * and those lost in the fog not at all. A little hysteresis stops them flickering at the edge.
   */
  function cullIslands() {
    const cx = camera.position.x, cz = camera.position.z;
    const drawFar = Math.min(DRAW_DISTANCE, fog.far + 20);
    for (const isl of islands) {
      const d = Math.hypot(cx - isl.x, cz - isl.z) - isl.r * 1.5;
      const detail = isl.group.visible ? d < DETAIL_DISTANCE + 15 : d < DETAIL_DISTANCE;
      isl.group.visible = detail;
      isl.proxy.visible = !detail && d < drawFar;
    }
    for (const o of islets) o.group.visible = Math.hypot(cx - o.x, cz - o.z) < drawFar * 0.8;
    for (const s of sponsorIslands) {
      s.group.visible = Math.hypot(cx - s.group.position.x, cz - s.group.position.z) - 80 < drawFar + 120;
    }
  }

  /** Index of the sponsor island the ship is close to, or -1 */
  function nearestSponsor(): number {
    for (let i = 0; i < sponsors.length; i++) {
      const sp = sponsors[i];
      if (Math.hypot(ship.position.x - sp.x, ship.position.z - sp.z) - sp.r * SHORE < SPONSOR_NEAR) return i;
    }
    return -1;
  }

  /** Index of the island within reach of the ship, or -1 */
  function nearestIsland(): number {
    let near = -1, best = Infinity;
    islands.forEach((isl, i) => {
      const d = Math.hypot(ship.position.x - isl.x, ship.position.z - isl.z) - isl.collideR;
      if (d < NEAR && d < best) { best = d; near = i; }
    });
    return near;
  }

  const look2 = new THREE.Vector3();
  function shoreCamera(isl: Island, narrow: boolean) {
    // direction from the island out to the ship, turned toward the pier side
    let dx = ship.position.x - isl.x, dz = ship.position.z - isl.z;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len; dz /= len;
    const a = Math.atan2(dz, dx) - 0.6;
    const far = (isl.r + 30) * zoom * (narrow ? 1.55 : 1);
    goal.set(isl.x + Math.cos(a) * far, (19 + isl.r * 0.3) * zoom * (narrow ? 1.3 : 1), isl.z + Math.sin(a) * far);
    // look between the island and the ship (more toward the ship on a narrow screen)
    const k = isl.r * (narrow ? 1.05 : 0.75);
    look2.set(isl.x + dx * k, 1.5, isl.z + dz * k);
    if (narrow) look2.y -= 5; // phone: the card covers the bottom, so aim lower
  }

  // ── main loop ──
  snapCamera();
  let active = -1, lastPct = -1, raf = 0, last = performance.now(), t = 0, first = true, teleT = 0;
  let lastVisited = -1;

  // ── going ashore ──
  let shore: ShoreState = 'sailing';
  let shoreIsland = -1, plankAsked = false, canGoAshore = false;
  let shoreKey = '';
  function setShore(s: ShoreState) {
    shore = s;
    emitShore();
  }
  function emitShore() {
    const key = `${shore}|${canGoAshore}`;
    if (key === shoreKey) return;
    shoreKey = key;
    onShore?.({ state: shore, canGoAshore });
  }
  function updateShore() {
    const isl = islands[shoreIsland];
    if (shore === 'mooring' && ship.settled) {
      if (!plankAsked) { ship.setPlank(isl.plankLanding); plankAsked = true; }
      if (ship.plank >= 1) { crew.goAshore(isl); setShore('disembarking'); }
    } else if (shore === 'disembarking' && crew.allAshore) {
      setShore('ashore');
    } else if (shore === 'boarding' && crew.allAboard) {
      ship.setPlank(null);
      setShore('castingOff');
    } else if (shore === 'castingOff' && ship.plank <= 0) {
      ship.unmoor();
      shoreIsland = -1;
      setShore('sailing');
    }
    canGoAshore = shore === 'sailing' && active >= 0 && ship.speed < ASHORE_SPEED;
    emitShore();
  }

  // If the device can't keep up (under ~25 FPS for a few seconds), render fewer pixels.
  let slowFor = 0, qualityDropped = false;
  function watchSpeed(rawMs: number) {
    if (qualityDropped || rawMs > 250) return; // > 250 ms: tab was hidden, not slow
    slowFor = rawMs > 40 ? slowFor + rawMs / 1000 : Math.max(0, slowFor - rawMs / 1000);
    if (slowFor > 3) {
      lowerQuality();
      qualityDropped = true;
    }
  }

  function frame(now: number) {
    watchSpeed(now - last);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    t += dt;

    const c = readControls();
    if (!moved && (c.throttle || c.steer)) {
      moved = true;
      (document.activeElement as HTMLElement | null)?.blur?.();
      onFirstMove?.();
    }
    ship.update(dt, t, c, colliders);
    crew.update(dt, t);

    const near = nearestIsland();
    if (near !== active) {
      active = near;
      if (near >= 0) lastVisited = near;
      lastPct = -1;
      if (near >= 0) islands[near].site.start();
      onActive?.(near);
    }

    for (const isl of islands) {
      const wasDone = isl.site.state === 'done';
      isl.site.update(dt, t);
      if (!wasDone && isl.site.state === 'done' && !built.has(isl.project.id)) {
        built.add(isl.project.id);
        onBuilt?.(isl.project.id);
        bursts.fire(new THREE.Vector3(isl.x, SITE_Y + isl.site.height, isl.z));
      }
    }
    if (active >= 0) {
      const pct = Math.round(islands[active].site.progress * 100);
      if (pct !== lastPct) { lastPct = pct; onProgress?.(pct / 100); }
    }
    updateShore();
    const ns = nearestSponsor();
    if (ns !== nearSponsor) { nearSponsor = ns; onSponsor?.(ns); }
    for (const s of sponsorIslands) if (s.group.visible) s.update(dt, t, camera.position);
    bursts.update(dt);
    scenery.update(dt, t, ship.position, ship.heading);

    // Camera swings round behind the ship. On phones, when the card covers
    // the bottom of the screen, look a little behind the ship so it sits higher.
    const narrow = window.innerWidth < 720;
    lookAhead += ((narrow && active >= 0 ? -8 : 10) - lookAhead) * (1 - Math.exp(-dt * 2));
    pullBack += ((narrow && active >= 0 ? 1.3 : 1) - pullBack) * (1 - Math.exp(-dt * 2));
    updateMood(dt);
    const fast = clamp((ship.speed - TOP_SPEED * 0.75) / TOP_SPEED, 0, 1);
    speedZoom += (fast - speedZoom) * (1 - Math.exp(-dt * 1.5));
    let g = 0;
    for (const sp of sponsors) {
      const d = Math.hypot(ship.position.x - sp.x, ship.position.z - sp.z) - sp.r * SHORE;
      g = Math.max(g, clamp((140 - d) / 100, 0, 1));
    }
    grand += (g * g * (3 - 2 * g) - grand) * (1 - Math.exp(-dt * 1.2));
    const ease = 1 - mood * 0.5; // a calmer, floatier camera near the sakura island
    camYaw += angleDiff(camYaw, ship.heading) * (1 - Math.exp(-dt * 2.2 * ease));
    if (shore === 'sailing') {
      cameraGoal(goal, camYaw);
      camPos.lerp(goal, 1 - Math.exp(-dt * 5 * ease));
      lookGoal(goal);
      lookAt.lerp(goal, 1 - Math.exp(-dt * 8 * ease));
    } else {
      // Tied up: a higher three-quarter view of the island from the pier side,
      // so the gangplank and the crew on the terrace are in sight.
      shoreCamera(islands[shoreIsland], narrow);
      camPos.lerp(goal, 1 - Math.exp(-dt * 1.8));
      lookAt.lerp(look2, 1 - Math.exp(-dt * 2.5));
    }
    camera.position.copy(camPos);
    camera.lookAt(lookAt);
    // a touch more field of view at speed
    const fov = 50 + Math.min(ship.speed / TOP_SPEED, 1.5) * 7 * (1 - mood * 0.6);
    if (Math.abs(camera.fov - fov) > 0.05) {
      camera.fov += (fov - camera.fov) * (1 - Math.exp(-dt * 3));
      camera.updateProjectionMatrix();
    }

    followSun(ship.position);
    ocean.update(t, camera.position, ship.position, fog);
    sky.update(dt, camera.position);
    cullIslands();
    for (const isl of islands) if (isl.group.visible) isl.animate?.(dt, t);
    updateSigns();
    minimap.draw(ship.position, ship.heading, built);

    teleT -= dt;
    if (teleT <= 0 && onTelemetry) {
      teleT = 0.1;
      const bearing = ((((Math.PI - ship.heading) * 180) / Math.PI) % 360 + 360) % 360;
      onTelemetry({ knots: ship.speed * KNOTS, bearing, boost: ship.boost });
    }

    renderer.render(scene, camera);
    if (first) {
      first = false;
      onReady?.();
      loadSponsors();
    }
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  const api: World = {
    jumpTo(i: number) {
      const isl = islands[i];
      if (!isl) return;
      if (shore !== 'sailing') {
        crew.recall();
        shoreIsland = -1;
        setShore('sailing');
      }
      ship.teleport(isl.dockPoint, isl.dockHeading);
      snapCamera();
    },
    jumpToSponsor(i: number) {
      const sp = sponsors[i];
      if (!sp) return;
      if (shore !== 'sailing') {
        crew.recall();
        shoreIsland = -1;
        setShore('sailing');
      }
      // just off the beach on the side the ship is on, bow toward the island
      let dx = ship.position.x - sp.x, dz = ship.position.z - sp.z;
      const len = Math.hypot(dx, dz);
      if (len < 1) { dx = 0; dz = 1; } else { dx /= len; dz /= len; }
      const d = sp.r * SHORE + 42;
      ship.teleport(new THREE.Vector3(sp.x + dx * d, 0, sp.z + dz * d), Math.atan2(-dx, -dz));
      snapCamera();
    },
    nextIndex() {
      const cur = active >= 0 ? active : lastVisited;
      return (cur + 1) % islands.length;
    },
    goAshore() {
      const near = nearestIsland(); // not `active`: that is only updated once a frame
      if (shore !== 'sailing' || near < 0) return;
      shoreIsland = near;
      plankAsked = false;
      const isl = islands[near];
      ship.moor(isl.moorPoint, isl.moorHeading);
      setShore('mooring');
    },
    board() {
      if (shore !== 'ashore' && shore !== 'disembarking') return;
      crew.board(islands[shoreIsland]);
      setShore('boarding');
    },
    setPaused(p: boolean) {
      paused = p;
      keys.clear();
    },
    destroy() {
      if (window.__stopIslandsWorld === api.destroy) window.__stopIslandsWorld = undefined;
      destroyed = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      canvas.removeEventListener('wheel', onWheel);
      minimap.destroy();
      disposeScene();
    },
  };

  window.__stopIslandsWorld = api.destroy;

  // Test hook for local development only.
  if (process.env.NODE_ENV !== 'production') {
    window.__islands = {
      ship, islands, crew, sponsors: () => sponsorIslands, shore: () => shore, jumpTo: api.jumpTo, scene, renderer, camera, ocean: ocean.mesh,
      debug: () => ({ keys: [...keys], controls: { ...controls }, touch: { ...touch }, paused }),
      press: (key, down) => (down ? keys.add(key) : keys.delete(key)),
    };
  }

  return api;
}
