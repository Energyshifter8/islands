import * as THREE from 'three';
import { FontLoader, type Font } from 'three/examples/jsm/loaders/FontLoader.js';
import { TextGeometry } from 'three/examples/jsm/geometries/TextGeometry.js';
import { toon } from '../toon';
import { rimToon } from './materials';

/** Plus Jakarta Sans Bold (Nasha Tech's site font, SIL OFL), converted by scripts/make-typeface.mts */
export const DEFAULT_FONT = '/fonts/plus-jakarta-sans-bold.typeface.json';

export async function loadFont(path = DEFAULT_FONT): Promise<Font | null> {
  try {
    const res = await fetch(path);
    if (!res.ok) return null;
    const data = await res.json();
    // Wider word gap: the thick outline round each letter would otherwise close it up.
    const space = data.glyphs?.[' '];
    if (space) space.ha = Math.max(space.ha, Math.round((data.resolution ?? 1000) * 0.45));
    return new FontLoader().parse(data);
  } catch {
    return null;
  }
}

export interface NameText {
  group: THREE.Group;
  width: number;
  height: number;
}

/**
 * The sponsor's name as solid 3D letters: cream faces, brand-coloured sides, and a
 * thick dark outline behind (a second, fatter copy of the text), so it stays readable
 * against sea, sky and sand from far away. Faces +z, centred, baseline at y = 0.
 */
export function nameText(font: Font, text: string, size: number, maxWidth: number, side: THREE.ColorRepresentation, outline: THREE.ColorRepresentation): NameText {
  const depth = size * 0.22;
  const make = (bevelSize: number, bevelThickness: number, d: number) => {
    const g = new TextGeometry(text, {
      font, size, depth: d, curveSegments: 6,
      bevelEnabled: true, bevelThickness, bevelSize, bevelSegments: 2,
    });
    g.computeBoundingBox();
    return g;
  };
  const front = make(size * 0.025, size * 0.03, depth);
  const back = make(size * 0.11, size * 0.02, depth * 0.6);
  const bb = front.boundingBox!.clone(); // (translate() recomputes the live box)
  const w = bb.max.x - bb.min.x, h = bb.max.y - bb.min.y;
  const k = Math.min(1, maxWidth / w);
  const cx = (bb.max.x + bb.min.x) / 2;
  for (const g of [front, back]) {
    g.translate(-cx, -bb.min.y, 0);
    g.scale(k, k, 1);
  }
  back.translate(0, 0, -depth * 0.55);

  const group = new THREE.Group();
  // TextGeometry groups: 0 = front and back faces, 1 = sides
  const letters = new THREE.Mesh(front, [rimToon(0xfffaf0, side, 0.35), toon(new THREE.Color(side).getHex())]);
  letters.castShadow = true;
  const shadowText = new THREE.Mesh(back, new THREE.MeshBasicMaterial({ color: outline }));
  group.add(shadowText, letters);
  return { group, width: w * k, height: h * k };
}
