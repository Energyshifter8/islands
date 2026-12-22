// ─────────────────────────────────────────────────────────────
//  World size and spacing. Every distance is in world units
//  (the ship is about 9 units long, a project island has radius ~16).
//  Tune these and reload: island positions are recomputed from them.
// ─────────────────────────────────────────────────────────────

/** The ship can't sail further than this from the centre; sea mist thickens over the last stretch. */
export const WORLD_RADIUS = 720;

/** Least open water between the beaches of any two islands (sponsor included). */
export const ISLAND_MIN_DISTANCE = 115;

/** No project island's beach comes closer than this to the centre (the sponsor island's plaza of sea). */
export const SPONSOR_CLEAR_RADIUS = 250;

/** Sponsor island radius as a multiple of a normal project island (~16). */
export const SPONSOR_SCALE = 4;

/** How far apart one turn of the placement spiral is: islands that don't fit on the inner ring move out by this much. */
export const SPIRAL_PITCH = 140;

/** Small decorative islets scattered over the open sea. */
export const ISLET_COUNT = 22;

/** Beyond this distance from the camera, islands are drawn as simple one-piece shapes. */
export const DETAIL_DISTANCE = 190;

/** Beyond this distance (≈ where the fog is thick) islands are not drawn at all. */
export const DRAW_DISTANCE = 450;

/** Over this last stretch before WORLD_RADIUS the sea mist closes in. */
export const EDGE_FADE = 170;
