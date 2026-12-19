import type * as THREE from 'three';
import type { Island } from './islands';
import { hex } from './util';

const SIZE = 160;

export interface Minimap {
  draw(shipPos: THREE.Vector3, heading: number, built: ReadonlySet<string>): void;
  destroy(): void;
}

/** Small 2D map drawn on a canvas. Click an island to jump to it. */
export function createMinimap(canvas: HTMLCanvasElement, islands: Island[], onJump: (index: number) => void): Minimap {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Minimap: 2D canvas not supported');
  const dpr = Math.min(window.devicePixelRatio, 2);
  canvas.width = canvas.height = SIZE * dpr;

  const xs = islands.map((i) => i.x), zs = islands.map((i) => i.z);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cz = (Math.min(...zs) + Math.max(...zs)) / 2;
  const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) + 50;
  const scale = SIZE / span;
  const toMap = (x: number, z: number): [number, number] => [(x - cx) * scale + SIZE / 2, (z - cz) * scale + SIZE / 2];

  function draw(shipPos: THREE.Vector3, heading: number, built: ReadonlySet<string>) {
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx!.clearRect(0, 0, SIZE, SIZE);

    // The journey: a dashed line from the start through the islands in order.
    const route = ctx!;
    route.beginPath();
    route.moveTo(...toMap(0, 0));
    for (const isl of islands) route.lineTo(...toMap(isl.x, isl.z));
    route.setLineDash([2, 3]);
    route.lineWidth = 1.2;
    route.strokeStyle = 'rgba(35, 38, 58, 0.45)';
    route.stroke();
    route.setLineDash([]);
    const [sx, sy] = toMap(0, 0);
    route.beginPath();
    route.arc(sx, sy, 2.2, 0, Math.PI * 2);
    route.fillStyle = 'rgba(35, 38, 58, 0.6)';
    route.fill();
    islands.forEach((isl, i) => {
      const c = ctx!;
      const [x, y] = toMap(isl.x, isl.z);
      const done = built.has(isl.project.id);
      c.beginPath();
      c.arc(x, y, Math.max(6.5, isl.r * scale * 1.3), 0, Math.PI * 2);
      c.fillStyle = done ? hex(isl.project.accent) : '#f1d39a';
      c.fill();
      c.lineWidth = 2;
      c.strokeStyle = '#23263a';
      c.setLineDash(done ? [] : [3, 3]);
      c.stroke();
      c.setLineDash([]);
      c.fillStyle = '#23263a';
      c.font = `600 ${i >= 9 ? 8.5 : 10}px "Fredoka Variable", system-ui`;
      c.textAlign = 'center';
      c.fillText(String(i + 1), x, y + 3.5);
    });

    // Ship arrow
    const c = ctx!;
    const [bx, by] = toMap(shipPos.x, shipPos.z);
    c.save();
    c.translate(bx, by);
    c.rotate(-heading + Math.PI);
    c.beginPath();
    c.moveTo(0, -7);
    c.lineTo(5, 5);
    c.lineTo(-5, 5);
    c.closePath();
    c.fillStyle = '#f08a3c';
    c.fill();
    c.strokeStyle = '#23263a';
    c.lineWidth = 1.5;
    c.stroke();
    c.restore();
  }

  function hit(e: MouseEvent): number {
    const r = canvas.getBoundingClientRect();
    const mx = ((e.clientX - r.left) / r.width) * SIZE;
    const my = ((e.clientY - r.top) / r.height) * SIZE;
    let best = -1, bestD = 16;
    islands.forEach((isl, i) => {
      const [x, y] = toMap(isl.x, isl.z);
      const d = Math.hypot(mx - x, my - y);
      if (d < bestD) { bestD = d; best = i; }
    });
    return best;
  }

  const onClick = (e: MouseEvent) => {
    const i = hit(e);
    if (i >= 0) onJump(i);
  };
  const onMove = (e: PointerEvent) => {
    canvas.style.cursor = hit(e) >= 0 ? 'pointer' : 'default';
  };
  canvas.addEventListener('click', onClick);
  canvas.addEventListener('pointermove', onMove);

  return {
    draw,
    destroy() {
      canvas.removeEventListener('click', onClick);
      canvas.removeEventListener('pointermove', onMove);
    },
  };
}
