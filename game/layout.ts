import type { IsletSpec, Project } from '@/types/portfolio';
import type { Sponsor } from '@/config/sponsor';
import {
  WORLD_RADIUS, ISLAND_MIN_DISTANCE, SPONSOR_CLEAR_RADIUS, SPONSOR_SCALE, SPIRAL_PITCH, ISLET_COUNT,
} from '@/config/world';
import { rng } from './util';

/** The beach meets the water at this multiple of an island's radius (same as islands.ts SHORE) */
const SHORE = 1.2;
/** A normal project island's radius, the yardstick for the sponsor island */
export const BASE_ISLAND_RADIUS = 16;
const EDGE_MARGIN = 60;

export type PlacedProject = Project & { position: [x: number, z: number] };

export interface PlacedSponsor {
  sponsor: Sponsor;
  index: number;
  x: number;
  z: number;
  r: number;
}

export interface Layout {
  /** Projects with their positions, in journey order: round the ring, starting at the home island */
  projects: PlacedProject[];
  sponsors: PlacedSponsor[];
  islets: IsletSpec[];
  /** Index (in `projects`) of the player's own island */
  home: number;
}

/** FNV-1a: a stable 32-bit number from a string */
export function hashId(id: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

interface Disc { x: number; z: number; shore: number }

/**
 * Finds a spot for one island. It starts on the inner ring at an angle taken from
 * the id, then walks outward along a spiral until it has `gap` of open water to every
 * island already placed. The same id always starts at the same spot, so an island
 * only moves if an island placed before it moves.
 */
function spiralPlace(id: string, shore: number, placed: Disc[], gap: number, innerR: number): [number, number] {
  const rand = rng(hashId(id));
  let theta = rand() * Math.PI * 2;
  let R = innerR + shore;
  const outer = WORLD_RADIUS - EDGE_MARGIN - shore;
  const STEP = 4; // units along the spiral per try
  while (R <= outer) {
    const x = Math.cos(theta) * R, z = Math.sin(theta) * R;
    if (placed.every((p) => Math.hypot(x - p.x, z - p.z) - p.shore - shore >= gap)) return [x, z];
    theta += STEP / R;
    R += (SPIRAL_PITCH * STEP) / (2 * Math.PI * R);
  }
  console.warn(`layout: no room for "${id}" — lower ISLAND_MIN_DISTANCE or raise WORLD_RADIUS`);
  return [Math.cos(theta) * outer, Math.sin(theta) * outer];
}

/**
 * Places everything on the sea. Deterministic: the same ids and config give the same map.
 * Order: sponsors, then projects in the order of the data file, then islets.
 * (Add new projects at the end of the list and no existing island will move.)
 */
export function layoutWorld(projects: Project[], sponsors: Sponsor[], homeId?: string): Layout {
  const discs: Disc[] = [];

  const placedSponsors = sponsors.map((sponsor, index): PlacedSponsor => {
    const r = BASE_ISLAND_RADIUS * SPONSOR_SCALE;
    const [x, z] = sponsor.position
      ?? (index === 0 ? [0, 0] : spiralPlace(sponsor.id, r * SHORE, discs, ISLAND_MIN_DISTANCE, SPONSOR_CLEAR_RADIUS));
    discs.push({ x, z, shore: r * SHORE });
    return { sponsor, index, x, z, r };
  });

  const placed = projects.map((p): PlacedProject => {
    const r = p.radius || BASE_ISLAND_RADIUS;
    const position = p.position ?? spiralPlace(p.id, r * SHORE, discs, ISLAND_MIN_DISTANCE, SPONSOR_CLEAR_RADIUS);
    discs.push({ x: position[0], z: position[1], shore: r * SHORE });
    return { ...p, position };
  });

  // Journey order: round the ring (by angle around the centre), starting at the home island.
  const homeP = placed.find((p) => p.id === homeId) ?? placed[0];
  const start = homeP ? Math.atan2(homeP.position[1], homeP.position[0]) : 0;
  const angleOf = (p: PlacedProject) => {
    const a = Math.atan2(p.position[1], p.position[0]) - start;
    return ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  };
  const tour = [...placed].sort((a, b) => angleOf(a) - angleOf(b));

  // Islets: scattered over the open sea, clear of the piers' approach.
  const islets: IsletSpec[] = [];
  const centre = placedSponsors[0];
  const inner = centre ? centre.r * SHORE + 70 : 60;
  for (let i = 0; i < ISLET_COUNT; i++) {
    const rand = rng(hashId(`islet-${i}`));
    const r = 2.8 + rand() * 1.4;
    const startR = inner + rand() * (WORLD_RADIUS - EDGE_MARGIN - inner);
    const islandGap = 38, isletGap = 28;
    // islets keep a smaller gap to each other than to islands
    const blockers = discs.map((d) => ({ ...d, shore: d.shore + (d.shore > 10 ? islandGap - isletGap : 0) }));
    const [x, z] = spiralPlace(`islet-${i}`, r * SHORE, blockers, isletGap, Math.max(0, startR - r * SHORE));
    discs.push({ x, z, shore: r * SHORE });
    islets.push([x, z, r]);
  }

  return { projects: tour, sponsors: placedSponsors, islets, home: Math.max(0, tour.indexOf(homeP)) };
}
