import type * as THREE from 'three';
import type { Island } from './islands';
import type { PlacedSponsor } from './layout';
import { WORLD_RADIUS } from '@/config/world';
import { hex } from './util';

const SIZE = 160;
const INK = '#23263a';

export type MapTarget = { kind: 'island'; index: number } | { kind: 'sponsor'; index: number };

export interface Minimap {
  draw(shipPos: THREE.Vector3, heading: number, built: ReadonlySet<string>): void;
  destroy(): void;
}

/**
 * Small 2D map of the whole world: the sponsor island marked with a star in the middle,
 * the project islands round it (numbered in journey order), the edge of the world and the ship.
 * Click an island to sail there.
 */
export function createMinimap(canvas: HTMLCanvasElement, islands: Island[], sponsors: PlacedSponsor[], onJump: (target: MapTarget) => void): Minimap {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Minimap: 2D canvas not supported');
  const c = ctx;
  const dpr = Math.min(window.devicePixelRatio, 2);
  canvas.width = canvas.height = SIZE * dpr;

  // Fit every island (not the empty sea out to the edge), centred on the world's centre.
  const reach = Math.max(
    ...islands.map((i) => Math.hypot(i.x, i.z) + i.r * 1.2),
    ...sponsors.map((s) => Math.hypot(s.x, s.z) + s.r * 1.2),
    100,
  ) + 30;
  const scale = SIZE / 2 / reach;
  const toMap = (x: number, z: number): [number, number] => [x * scale + SIZE / 2, z * scale + SIZE / 2];
  const dot = (isl: Island) => Math.max(5.5, isl.r * scale * 1.3);

  function star(x: number, y: number, rOut: number, rIn: number) {
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? rIn : rOut;
      c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    c.closePath();
  }

  function draw(shipPos: THREE.Vector3, heading: number, built: ReadonlySet<string>) {
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, SIZE, SIZE);

    // edge of the world (if it is inside the map) and the misty band before it
    const [ox, oy] = toMap(0, 0);
    c.beginPath();
    c.arc(ox, oy, WORLD_RADIUS * scale, 0, Math.PI * 2);
    c.setLineDash([4, 4]);
    c.lineWidth = 1.5;
    c.strokeStyle = 'rgba(35, 38, 58, 0.35)';
    c.stroke();
    c.setLineDash([]);

    // the journey: a dashed loop through the islands in order
    if (islands.length > 1) {
      c.beginPath();
      islands.forEach((isl, i) => (i ? c.lineTo(...toMap(isl.x, isl.z)) : c.moveTo(...toMap(isl.x, isl.z))));
      c.closePath();
      c.setLineDash([2, 3]);
      c.lineWidth = 1.2;
      c.strokeStyle = 'rgba(35, 38, 58, 0.4)';
      c.stroke();
      c.setLineDash([]);
    }

    // sponsor islands: brand-coloured disc with a star
    for (const sp of sponsors) {
      const [x, y] = toMap(sp.x, sp.z);
      const r = Math.max(9, sp.r * 1.2 * scale);
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fillStyle = '#f1d39a';
      c.fill();
      c.lineWidth = 2;
      c.strokeStyle = INK;
      c.stroke();
      c.beginPath();
      c.arc(x, y, r * 0.62, 0, Math.PI * 2);
      c.fillStyle = sp.sponsor.colors.primary;
      c.fill();
      star(x, y, r * 0.5, r * 0.22);
      c.fillStyle = '#fffaf0';
      c.fill();
    }

    islands.forEach((isl, i) => {
      const [x, y] = toMap(isl.x, isl.z);
      const done = built.has(isl.project.id);
      c.beginPath();
      c.arc(x, y, dot(isl), 0, Math.PI * 2);
      c.fillStyle = done ? hex(isl.project.accent) : '#f1d39a';
      c.fill();
      c.lineWidth = 2;
      c.strokeStyle = INK;
      c.setLineDash(done ? [] : [3, 3]);
      c.stroke();
      c.setLineDash([]);
      c.fillStyle = INK;
      c.font = `600 ${i >= 9 ? 8.5 : 10}px "Fredoka Variable", system-ui`;
      c.textAlign = 'center';
      c.fillText(String(i + 1), x, y + 3.5);
    });

    // the ship: an arrow, kept on the map's edge if it sails off it
    let [bx, by] = toMap(shipPos.x, shipPos.z);
    const off = Math.hypot(bx - SIZE / 2, by - SIZE / 2), maxOff = SIZE / 2 - 8;
    if (off > maxOff) {
      bx = SIZE / 2 + ((bx - SIZE / 2) * maxOff) / off;
      by = SIZE / 2 + ((by - SIZE / 2) * maxOff) / off;
    }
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
    c.strokeStyle = INK;
    c.lineWidth = 1.5;
    c.stroke();
    c.restore();
  }

  function hit(e: MouseEvent): MapTarget | null {
    const r = canvas.getBoundingClientRect();
    const mx = ((e.clientX - r.left) / r.width) * SIZE;
    const my = ((e.clientY - r.top) / r.height) * SIZE;
    let best: MapTarget | null = null, bestD = 14;
    islands.forEach((isl, i) => {
      const [x, y] = toMap(isl.x, isl.z);
      const d = Math.hypot(mx - x, my - y) - dot(isl) * 0.5;
      if (d < bestD) { bestD = d; best = { kind: 'island', index: i }; }
    });
    sponsors.forEach((sp, i) => {
      const [x, y] = toMap(sp.x, sp.z);
      const d = Math.hypot(mx - x, my - y) - Math.max(9, sp.r * 1.2 * scale);
      if (d < 0 && d - 10 < bestD) { bestD = d - 10; best = { kind: 'sponsor', index: i }; }
    });
    return best;
  }

  const onClick = (e: MouseEvent) => {
    const t = hit(e);
    if (t) onJump(t);
  };
  const onMove = (e: PointerEvent) => {
    canvas.style.cursor = hit(e) ? 'pointer' : 'default';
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
