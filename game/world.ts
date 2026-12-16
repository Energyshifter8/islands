import * as THREE from 'three';
import type { IsletSpec, Project } from '@/types/portfolio';
import { createScene } from './scene';
import { createOcean } from './ocean';
import { createIsland, createIslet, ISLAND_TOP, type Island } from './islands';
import { createBoat, type Boat } from './boat';
import { createBursts } from './effects';
import { createMinimap } from './minimap';
import { clamp, type Vec2 } from './util';

const NEAR = 7; // how close (beyond the shore) before an island reacts
const KEYS = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'];

export interface WorldOptions {
  canvas: HTMLCanvasElement;
  minimapCanvas: HTMLCanvasElement;
  /** One DOM element per project, moved over its island every frame */
  signEls: (HTMLElement | null)[];
  projects: Project[];
  islets: IsletSpec[];
  /** Direction written by the touch joystick */
  joy: Vec2;
  /** Ids of projects that were already built on an earlier visit */
  built: Iterable<string>;
  /** Index of the island the boat reached, or -1 when it leaves */
  onActive?: (index: number) => void;
  /** Build progress (0..1) of the active island */
  onProgress?: (progress: number) => void;
  /** A building finished */
  onBuilt?: (projectId: string) => void;
  /** The player steered for the first time */
  onFirstMove?: () => void;
  /** The minimap was clicked */
  onJumpRequest?: (index: number) => void;
  /** The first frame has been drawn */
  onReady?: () => void;
}

export interface World {
  jumpTo(index: number): void;
  setPaused(paused: boolean): void;
  destroy(): void;
}

declare global {
  interface Window {
    /** Local-development test hook */
    __islands?: { boat: Boat; islands: Island[]; jumpTo: (index: number) => void };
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
  joy,
  built: builtInit,
  onActive,
  onProgress,
  onBuilt,
  onFirstMove,
  onJumpRequest,
  onReady,
}: WorldOptions): World {
  const built = new Set<string>(builtInit);
  const { renderer, scene, camera, followSun, dispose: disposeScene } = createScene(canvas);

  const islands = projects.map((p, i) => createIsland(p, i));
  islands.forEach((isl) => {
    scene.add(isl.group);
    if (built.has(isl.project.id)) isl.site.finishInstantly();
  });
  const islets = isletData.map((d, i) => createIslet(d, i));
  islets.forEach((s) => scene.add(s.group));

  const everything = [...islands, ...islets];
  const colliders = everything.map((o) => ({ x: o.x, z: o.z, r: o.collideR }));
  const ocean = createOcean(everything.map((o) => ({ x: o.x, z: o.z, r: o.r })));
  scene.add(ocean.mesh);

  const boat = createBoat(scene);
  const bursts = createBursts(scene);
  const minimap = createMinimap(minimapCanvas, islands, (i) => onJumpRequest?.(i));

  // ── camera ──
  const camOffset = new THREE.Vector3(0, 33, 36);
  const camTarget = new THREE.Vector3();
  const camGoal = new THREE.Vector3();
  const focus = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  let zoom = window.innerWidth < 720 ? 1.25 : 1;

  function snapCamera() {
    camTarget.copy(boat.position);
    camera.position.copy(camOffset).multiplyScalar(zoom).add(boat.position);
    camera.lookAt(camTarget.x, camTarget.y + 1, camTarget.z);
  }

  // ── input ──
  const keys = new Set<string>();
  let paused = false;
  let moved = false;
  const onKeyDown = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    if (paused || !KEYS.includes(k)) return;
    keys.add(k);
    if (k.startsWith('arrow')) e.preventDefault();
  };
  const onKeyUp = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
  const onBlur = () => keys.clear();
  const onWheel = (e: WheelEvent) => { zoom = clamp(zoom + e.deltaY * 0.001, 0.55, 1.7); };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('wheel', onWheel, { passive: true });

  function getInput(): Vec2 {
    if (paused) return { x: 0, z: 0 };
    let x = 0, z = 0;
    if (keys.has('a') || keys.has('arrowleft')) x -= 1;
    if (keys.has('d') || keys.has('arrowright')) x += 1;
    if (keys.has('w') || keys.has('arrowup')) z -= 1;
    if (keys.has('s') || keys.has('arrowdown')) z += 1;
    x += joy.x; z += joy.z;
    const m = Math.hypot(x, z);
    if (m > 1) { x /= m; z /= m; }
    return { x, z };
  }

  // ── signs over the islands ──
  const v = new THREE.Vector3();
  function updateSigns() {
    const w = window.innerWidth, h = window.innerHeight;
    islands.forEach((isl, i) => {
      const el = signEls[i];
      if (!el) return;
      v.copy(isl.signPos).project(camera);
      if (v.z > 1 || Math.abs(v.x) > 1.2 || Math.abs(v.y) > 1.2) {
        el.style.visibility = 'hidden';
        return;
      }
      el.style.visibility = 'visible';
      el.style.transform = `translate(${(v.x * 0.5 + 0.5) * w}px, ${(-v.y * 0.5 + 0.5) * h}px) translate(-50%, -100%)`;
    });
  }

  // ── main loop ──
  snapCamera();
  let active = -1, lastPct = -1, raf = 0, last = performance.now(), t = 0, first = true;

  function frame(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    t += dt;

    const input = getInput();
    if (!moved && (input.x || input.z)) { moved = true; onFirstMove?.(); }
    boat.update(dt, t, input, colliders);

    let near = -1, best = Infinity;
    islands.forEach((isl, i) => {
      const d = Math.hypot(boat.position.x - isl.x, boat.position.z - isl.z) - isl.collideR;
      if (d < NEAR && d < best) { best = d; near = i; }
    });
    if (near !== active) {
      active = near;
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
        bursts.fire(new THREE.Vector3(isl.x, ISLAND_TOP + isl.site.height, isl.z));
      }
    }
    if (active >= 0) {
      const pct = Math.round(islands[active].site.progress * 100);
      if (pct !== lastPct) { lastPct = pct; onProgress?.(pct / 100); }
    }
    bursts.update(dt);

    // Look between the boat and a nearby island so the building stays in frame.
    // On phones the card covers the bottom, so centre on the island and lift it up the screen.
    const narrow = window.innerWidth < 720;
    focus.copy(boat.position);
    if (active >= 0) {
      focus.lerp(tmp.set(islands[active].x, 0, islands[active].z), narrow ? 0.85 : 0.45);
      if (narrow) focus.z += 9;
    }
    const k = 1 - Math.exp(-dt * 2.5);
    camGoal.copy(camOffset).multiplyScalar(zoom).add(focus);
    camera.position.lerp(camGoal, k);
    camTarget.lerp(focus, k);
    camera.lookAt(camTarget.x, camTarget.y + 1, camTarget.z);

    followSun(camTarget);
    ocean.update(t, camera.position, camTarget);
    updateSigns();
    minimap.draw(boat.position, boat.heading, built);

    renderer.render(scene, camera);
    if (first) {
      first = false;
      onReady?.();
    }
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  const api: World = {
    jumpTo(i: number) {
      const isl = islands[i];
      if (!isl) return;
      boat.teleport(isl.dockPoint, isl.dockHeading);
      snapCamera();
    },
    setPaused(p: boolean) {
      paused = p;
      keys.clear();
    },
    destroy() {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      canvas.removeEventListener('wheel', onWheel);
      minimap.destroy();
      disposeScene();
    },
  };

  // Test hook for local development only.
  if (process.env.NODE_ENV !== 'production') window.__islands = { boat, islands, jumpTo: api.jumpTo };

  return api;
}
