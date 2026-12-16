export interface Vec2 {
  x: number;
  z: number;
}

/** Small seeded random generator (mulberry32), so islands look the same every visit. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));

export const easeOutBack = (t: number): number => {
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
export const easeOutCubic = (t: number): number => 1 - Math.pow(1 - t, 3);
export const easeInCubic = (t: number): number => t * t * t;

/** Shortest signed difference from angle a to angle b. */
export function angleDiff(a: number, b: number): number {
  const TAU = Math.PI * 2;
  return ((((b - a + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
}

export const hex = (n: number): string => '#' + n.toString(16).padStart(6, '0');

/** Written by the touch joystick (x = right, z = down) and the boost button. */
export interface TouchInput extends Vec2 {
  boost: boolean;
}
