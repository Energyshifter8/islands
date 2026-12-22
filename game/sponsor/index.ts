import * as THREE from 'three';
import type { PlacedSponsor } from '../layout';
import { beach, tier, tree, bush, rock, lampPost, GRASS_TOPS, type Wobble } from '../islands';
import { part } from '../toon';
import { mergeStatic } from '../merge';
import { C } from '../palette';
import { rng, clamp } from '../util';
import { loadLogo } from './logo';
import { loadFont, nameText } from './text';
import { glowTexture } from './materials';
import { sparkles, glowBand, waterGlow, shoreWaves } from './effects';

// ─────────────────────────────────────────────────────────────
//  The sponsor island: a grand stepped plateau with a glowing ring, the sponsor's
//  logo as a floating 3D monument, and its name in big 3D letters in front.
//  Loaded on its own (dynamic import) after the rest of the world is up.
// ─────────────────────────────────────────────────────────────

/** Height of the logo monument: about 3x the tallest landmark on a project island (~16). */
export const MONUMENT_HEIGHT = 46;
/** Size of the 3D name's letters */
const NAME_SIZE = 7.5;

const STONE_TOP = 0xefe6d6, STONE_SIDE = 0xc9bca6, PAVING = 0xf6efe2;

export interface SponsorIsland {
  group: THREE.Group;
  /** True if the logo file was missing and the placeholder is shown */
  placeholder: boolean;
  update(dt: number, t: number, camPos: THREE.Vector3): void;
}

/** Wide stone stairs going down and outward along local +x from radius `edge`. */
function wideStairs(edge: number, yTop: number, yLow: number, width: number): THREE.Group {
  const g = new THREE.Group();
  const n = 4, rise = (yTop - yLow) / n, run = 0.75;
  for (let i = 0; i < n; i++) {
    const h = yTop - yLow - i * rise;
    const st = part(new THREE.BoxGeometry(run, h, width), C.stone, { outline: 0.04 });
    st.position.set(edge - 0.2 + i * run, yLow + h / 2, 0);
    g.add(st);
  }
  return g;
}

function banner(rand: () => number, color: number): THREE.Group {
  const g = new THREE.Group();
  const h = 9 + rand() * 2;
  const pole = part(new THREE.CylinderGeometry(0.12, 0.16, h, 6), C.dark, { outline: 0.03 });
  pole.position.y = h / 2;
  const cloth = part(new THREE.BoxGeometry(0.08, 3.2, 1.6), color, { outline: 0.04 });
  cloth.position.set(0, h - 1.9, 0.85);
  const tip = part(new THREE.SphereGeometry(0.28, 8, 6), C.steel, { outline: 0.03 });
  tip.position.y = h + 0.2;
  g.add(pole, cloth, tip);
  return g;
}

export async function createSponsorIsland(placed: PlacedSponsor): Promise<SponsorIsland> {
  const { sponsor, x, z, r } = placed;
  const primary = new THREE.Color(sponsor.colors.primary);
  const secondary = new THREE.Color(sponsor.colors.secondary);
  const accent = new THREE.Color(sponsor.colors.accent ?? sponsor.colors.secondary);
  const dark = new THREE.Color(sponsor.colors.dark);
  const rand = rng(90210 + placed.index * 17);

  // Start the downloads first; build the island while they come in.
  const fontP = loadFont(sponsor.fontPath);

  const group = new THREE.Group();
  group.position.set(x, 0, z);

  // ── the stepped plateau ──
  const w: Wobble = [0.04, rand() * 6.28, rand() * 6.28];
  const flat: Wobble = [0.008, w[1], w[2]];
  const R1 = r * 0.8, R2 = r * 0.58, R3 = r * 0.36;
  const y0 = 1.6, y1 = 3.0, y2 = 4.6, y3 = 5.8;
  group.add(beach(r, w));
  group.add(tier(r, 0.2, y0, GRASS_TOPS[0], w));
  group.add(tier(R1, y0 - 0.1, y1, GRASS_TOPS[2], w));
  group.add(tier(R2, y1 - 0.1, y2, STONE_TOP, flat, STONE_SIDE));
  group.add(tier(R3, y2 - 0.1, y3, PAVING, flat, STONE_SIDE));

  // stairs on four sides, between every level
  const stairAngles = [0, 1, 2, 3].map((i) => Math.PI / 4 + (i * Math.PI) / 2);
  for (const a of stairAngles) {
    const s = new THREE.Group();
    s.add(wideStairs(R3 + 0.2, y3, y2, 6), wideStairs(R2 + 0.2, y2, y1, 7), wideStairs(R1 + 0.2, y1, y0, 8));
    // sandy paths from stair to stair
    for (const [a0, a1, y] of [[R3 + 3.2, R2, y2], [R2 + 3.2, R1, y1], [R1 + 3.2, r * 1.02, y0]] as const) {
      const path = part(new THREE.BoxGeometry(a1 - a0, 0.06, 5), C.sand, { outline: 0 });
      path.position.set((a0 + a1) / 2, y + 0.03, 0);
      s.add(path);
    }
    s.rotation.y = -a;
    group.add(s);
  }
  const awayFromStairs = (a: number, spread: number) =>
    stairAngles.every((s) => Math.abs(Math.atan2(Math.sin(a - s), Math.cos(a - s))) > spread);

  // trees and bushes on the green levels, lamps by the plateau, rocks on the beach
  for (let i = 0, tries = 0; i < 30 && tries < 300; tries++) {
    const a = rand() * Math.PI * 2;
    const onTop = rand() < 0.45;
    const d = onTop ? R2 + 2.5 + rand() * (R1 - R2 - 4) : R1 + 2.5 + rand() * (r * 0.95 - R1 - 3.5);
    if (!awayFromStairs(a, 0.22)) continue;
    const t = tree(rand);
    t.scale.multiplyScalar(1.5);
    t.position.set(Math.cos(a) * d, onTop ? y1 : y0, Math.sin(a) * d);
    group.add(t);
    i++;
  }
  for (let i = 0; i < 26; i++) {
    const a = rand() * Math.PI * 2;
    if (!awayFromStairs(a, 0.18)) continue;
    const d = R1 + 1.5 + rand() * (r * 0.95 - R1 - 2);
    const b = bush(rand);
    b.scale.setScalar(1.4);
    b.position.set(Math.cos(a) * d, y0, Math.sin(a) * d);
    group.add(b);
  }
  for (const a of stairAngles) {
    for (const s of [-1, 1]) {
      const lamp = lampPost(2.4);
      const aa = a + (s * 4.6) / R2;
      lamp.position.set(Math.cos(aa) * (R2 - 1.2), y2, Math.sin(aa) * (R2 - 1.2));
      group.add(lamp);
    }
  }
  for (let i = 0; i < 16; i++) {
    const a = rand() * Math.PI * 2;
    if (!awayFromStairs(a, 0.15)) continue;
    const m = rock(rand);
    m.scale.multiplyScalar(1.6);
    m.position.set(Math.cos(a) * r * 1.13, 0.3, Math.sin(a) * r * 1.13);
    group.add(m);
  }
  // brand-coloured banners round the plateau, between the stairs
  for (let i = 0; i < 8; i++) {
    const a = stairAngles[i >> 1] + (i % 2 ? 1 : -1) * 0.45;
    const b = banner(rand, (i % 2 ? secondary : primary).getHex());
    b.position.set(Math.cos(a) * (R2 - 2), y2, Math.sin(a) * (R2 - 2));
    b.rotation.y = -a;
    group.add(b);
  }

  // ── the glowing ring on the plateau ──
  const time = { value: 0 }, fade = { value: 1 };
  const ringR = (R2 + R3) / 2 + 1.5;
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(ringR, 0.6, 10, 160).rotateX(Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: primary.clone().lerp(new THREE.Color(0xffffff), 0.25) }),
  );
  ring.position.y = y2 + 1.6; // floats a little above the plateau, so it shows from the sea
  const band = glowBand(ringR - 4, ringR + 4, primary, time, fade);
  band.position.y = y2 + 0.05;
  group.add(ring, band);

  // ── the stage: turns slowly to face the viewer, carrying the logo and the name ──
  const stage = new THREE.Group();
  stage.position.y = y3;
  group.add(stage);
  const pedestal = part(new THREE.CylinderGeometry(6.5, 7.5, 2.6, 24), STONE_TOP, { outline: 0.08 });
  pedestal.position.set(0, 1.3, -3);
  const trim = part(new THREE.CylinderGeometry(7.55, 7.55, 0.5, 24), primary.getHex(), { outline: 0 });
  trim.position.set(0, 0.6, -3);
  stage.add(pedestal, trim);

  const logoBase = 2.6 + 3 + MONUMENT_HEIGHT / 2;
  const logoHolder = new THREE.Group();
  logoHolder.position.set(0, logoBase, -3);
  stage.add(logoHolder);

  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(), color: secondary.clone().lerp(primary, 0.35), transparent: true,
    opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  halo.scale.setScalar(MONUMENT_HEIGHT * 1.9);
  halo.position.set(0, logoBase, -7);
  stage.add(halo);

  const motes = sparkles(180, [MONUMENT_HEIGHT * 0.35, MONUMENT_HEIGHT * 0.8], MONUMENT_HEIGHT + 14,
    [primary, accent, secondary, new THREE.Color(0xffffff)], time, fade);
  motes.position.set(0, 2.6, -3);
  stage.add(motes);

  // ── light on the water and waves round the shore ──
  const shore = r * 1.2;
  const glowPivot = new THREE.Group();
  const water = waterGlow(MONUMENT_HEIGHT * 0.9, 110, primary, secondary, time, fade);
  water.position.set(0, 0.07, shore - 6);
  glowPivot.add(water);
  const waves = shoreWaves(shore, 26, time, fade);
  group.add(glowPivot, waves);

  mergeStatic(group, [stage, logoHolder, ring, band, glowPivot, waves]); // everything else is static

  // ── the logo and the name (downloads) ──
  const font = await fontP;
  const logo = await loadLogo(sponsor.logoSvgPath, MONUMENT_HEIGHT, MONUMENT_HEIGHT * 1.6, secondary, primary, font);
  logoHolder.add(logo.group);

  if (font) {
    const name = nameText(font, sponsor.monumentName ?? sponsor.name, NAME_SIZE, R3 * 2 - 3, primary, dark);
    const plinthW = name.width + 4;
    const plinth = part(new THREE.BoxGeometry(plinthW, 2.2, 4), dark.getHex(), { outline: 0.1 });
    const front = R3 - 5;
    plinth.position.set(0, 1.1, front);
    const stripe = part(new THREE.BoxGeometry(plinthW + 0.1, 0.45, 4.1), primary.getHex(), { outline: 0 });
    stripe.position.set(0, 1.75, front);
    name.group.position.set(0, 2.2, front - 0.6);
    stage.add(plinth, stripe, name.group);
  } else {
    console.warn('Sponsor name: font could not be loaded');
  }

  // ── animation ──
  let stageYaw = NaN; // set on the first update: facing the viewer
  const toCam = new THREE.Vector3();
  const white = new THREE.Color(0xffffff);
  const ringMat = ring.material as THREE.MeshBasicMaterial;
  function update(dt: number, t: number, camPos: THREE.Vector3) {
    time.value = t;
    toCam.set(camPos.x - x, 0, camPos.z - z);
    const dist = toCam.length();
    fade.value = 1 - clamp((dist - 380) / 180, 0, 1);
    const want = Math.atan2(toCam.x, toCam.z);
    // turn to face the viewer, slowly (a big heavy turntable)
    if (Number.isNaN(stageYaw)) stageYaw = want;
    const diff = Math.atan2(Math.sin(want - stageYaw), Math.cos(want - stageYaw));
    stageYaw += diff * (1 - Math.exp(-dt * 0.9));
    stage.rotation.y = stageYaw;
    // the logo turns a little either way and floats
    logoHolder.rotation.y = Math.sin(t * 0.3) * 0.28;
    logoHolder.position.y = logoBase + Math.sin(t * 0.6) * 1.1;
    halo.material.opacity = (0.28 + Math.sin(t * 0.9) * 0.06) * fade.value;
    halo.position.y = logoHolder.position.y;
    // the reflection always lies between the island and the viewer
    glowPivot.rotation.y = want;
    glowPivot.visible = motes.visible = fade.value > 0.01;
    ringMat.color.copy(primary).lerp(white, 0.2 + Math.sin(t * 1.3) * 0.08);
  }

  return { group, placeholder: logo.placeholder, update };
}
