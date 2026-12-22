import * as THREE from 'three';
import { SVGLoader, type SVGResult, type StrokeStyle } from 'three/examples/jsm/loaders/SVGLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Font } from 'three/examples/jsm/loaders/FontLoader.js';
import { TextGeometry } from 'three/examples/jsm/geometries/TextGeometry.js';
import { rimToon } from './materials';
import { OUTLINE } from '../toon';

type SvgStyle = StrokeStyle & {
  fill?: string; fillOpacity?: number; opacity?: number; stroke?: string; strokeOpacity?: number;
};

export interface Logo {
  group: THREE.Group;
  /** True when the SVG file was missing or unreadable and a marked placeholder is shown instead */
  placeholder: boolean;
  width: number;
  height: number;
}

/** Fetches the sponsor's SVG; null if the file is missing or isn't an SVG. */
async function fetchSvg(path: string): Promise<string | null> {
  try {
    const res = await fetch(path, { cache: 'no-cache' });
    if (!res.ok) return null;
    const text = await res.text();
    return /<svg[\s>]/i.test(text) ? text : null;
  } catch {
    return null;
  }
}

/**
 * The sponsor's logo as a 3D monument: every filled shape of the official SVG is
 * extruded (with a small bevel) in its own colour, exactly as drawn. Later shapes in
 * the file stand slightly in front of earlier ones, so layered logos keep their order.
 * Faces +z, centred on the origin, `height` tall (narrower if the logo is very wide).
 */
export async function loadLogo(path: string, height: number, maxWidth: number, rim: THREE.ColorRepresentation, fallbackColor: THREE.ColorRepresentation, font: Font | null): Promise<Logo> {
  const svg = await fetchSvg(path);
  if (!svg) {
    console.warn(`Sponsor logo not found at ${path} — showing a placeholder. Put the official SVG file there.`);
    return placeholder(height, font);
  }
  try {
    return extrude(new SVGLoader().parse(svg).paths, height, maxWidth, rim, fallbackColor);
  } catch (err) {
    console.warn(`Sponsor logo at ${path} could not be read — showing a placeholder.`, err);
    return placeholder(height, font);
  }
}

function extrude(paths: SVGResult['paths'], height: number, maxWidth: number, rim: THREE.ColorRepresentation, fallbackColor: THREE.ColorRepresentation): Logo {
  type Item = { kind: 'fill'; shapes: THREE.Shape[]; color: THREE.Color; order: number }
    | { kind: 'stroke'; geo: THREE.BufferGeometry; color: THREE.Color; order: number };
  const items: Item[] = [];
  const box = new THREE.Box2();
  let order = 0;
  for (const path of paths) {
    // SVGLoader puts the parsed CSS style of each path here
    const style = (path.userData?.style ?? {}) as SvgStyle;
    const fill: string | undefined = style.fill;
    if (fill && fill !== 'none' && style.fillOpacity !== 0 && style.opacity !== 0) {
      const shapes = SVGLoader.createShapes(path);
      // gradients ("url(#…)") can't be extruded as such: use a brand colour for them
      const color = fill.startsWith('url') ? new THREE.Color(fallbackColor) : path.color.clone();
      for (const s of shapes) for (const p of s.getPoints()) box.expandByPoint(p);
      if (shapes.length) items.push({ kind: 'fill', shapes, color, order: order++ });
    }
    const stroke: string | undefined = style.stroke;
    if (stroke && stroke !== 'none' && (style.strokeWidth ?? 1) > 0 && style.strokeOpacity !== 0) {
      const color = stroke.startsWith('url') ? new THREE.Color(fallbackColor) : new THREE.Color().setStyle(stroke);
      for (const sub of path.subPaths) {
        const pts = sub.getPoints();
        const geo = SVGLoader.pointsToStroke(pts, style);
        if (!geo) continue;
        for (const p of pts) box.expandByPoint(p);
        items.push({ kind: 'stroke', geo, color, order: order++ });
      }
    }
  }
  if (!items.length || box.isEmpty()) throw new Error('no visible shapes in the SVG');

  const size = box.getSize(new THREE.Vector2());
  const center = box.getCenter(new THREE.Vector2());
  const big = Math.max(size.x, size.y);
  const depth = big * 0.07, bevel = big * 0.006, step = big * 0.004;
  const scale = Math.min(height / size.y, maxWidth / size.x);

  // Group geometry by colour: one mesh (one draw call) per colour.
  const byColor = new Map<string, { color: THREE.Color; geos: THREE.BufferGeometry[] }>();
  for (const it of items) {
    let geo: THREE.BufferGeometry;
    if (it.kind === 'fill') {
      geo = new THREE.ExtrudeGeometry(it.shapes, {
        depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.7, bevelSegments: 2, curveSegments: 14,
      });
    } else {
      // flat stroke ribbon: one copy on the front, one on the back
      const front = it.geo.clone().translate(0, 0, depth + bevel * 1.5);
      const back = it.geo.clone().translate(0, 0, -bevel * 1.5);
      geo = mergeGeometries([front.toNonIndexed(), back.toNonIndexed()])!;
    }
    if (geo.index) geo = geo.toNonIndexed();
    for (const name of Object.keys(geo.attributes)) if (name !== 'position' && name !== 'normal') geo.deleteAttribute(name);
    // SVG y points down: flip y, and flip z too so the triangles keep their winding.
    // (Later shapes get a smaller z first, so after the flip they stand in front.)
    geo.translate(-center.x, -center.y, -depth / 2 - it.order * step);
    geo.scale(scale, -scale, -scale);
    geo.computeVertexNormals();
    const key = it.color.getHexString();
    let b = byColor.get(key);
    if (!b) byColor.set(key, (b = { color: it.color, geos: [] }));
    b.geos.push(geo);
  }

  const group = new THREE.Group();
  for (const { color, geos } of byColor.values()) {
    const merged = mergeGeometries(geos);
    geos.forEach((g) => g.dispose());
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, rimToon(color, rim));
    mesh.castShadow = true;
    group.add(mesh);
  }
  return { group, placeholder: false, width: size.x * scale, height: size.y * scale };
}

/**
 * Clearly marked stand-in: a black-and-yellow striped frame with "LOGO" and the
 * path the real file should go to. Not a logo, and not meant to look like one.
 */
function placeholder(height: number, font: Font | null): Logo {
  const group = new THREE.Group();
  const w = height * 1.1, h = height, border = height * 0.1;
  // frame: alternating yellow and dark blocks all the way round, like hazard tape
  const seg = height * 0.11;
  const yellow: THREE.BufferGeometry[] = [], dark: THREE.BufferGeometry[] = [];
  const edge = (x0: number, y0: number, dx: number, dy: number, len: number, startIdx: number) => {
    const n = Math.max(1, Math.round(len / seg));
    for (let i = 0; i < n; i++) {
      const cx = x0 + dx * (len * (i + 0.5)) / n, cy = y0 + dy * (len * (i + 0.5)) / n;
      const g = new THREE.BoxGeometry(dx ? len / n : border, dy ? len / n : border, 2.2);
      g.translate(cx, cy, 0);
      ((i + startIdx) % 2 ? dark : yellow).push(g);
    }
    return n;
  };
  let k = edge(-w / 2, h / 2 - border / 2, 1, 0, w, 0);
  k += edge(w / 2 - border / 2, h / 2 - border, 0, -1, h - border * 2, k);
  k += edge(w / 2, -h / 2 + border / 2, -1, 0, w, k);
  edge(-w / 2 + border / 2, -h / 2 + border, 0, 1, h - border * 2, k);
  for (const [geos, color] of [[yellow, 0xffc83d], [dark, OUTLINE]] as const) {
    const m = new THREE.Mesh(mergeGeometries(geos)!, new THREE.MeshToonMaterial({ color }));
    m.castShadow = true;
    group.add(m);
  }

  const panel = new THREE.Mesh(new THREE.BoxGeometry(w - border * 2 + 0.2, h - border * 2 + 0.2, 0.8), new THREE.MeshToonMaterial({ color: 0x2c2f45 }));
  group.add(panel);

  if (font) {
    const label = (text: string, size: number, y: number, color: number) => {
      const g = new TextGeometry(text, { font, size, depth: size * 0.18, curveSegments: 5, bevelEnabled: false });
      g.computeBoundingBox();
      const bb = g.boundingBox!;
      g.translate(-(bb.max.x + bb.min.x) / 2, y, 0.4);
      const fit = Math.min(1, (w - border * 2.6) / (bb.max.x - bb.min.x));
      g.scale(fit, fit, 1);
      group.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color })));
    };
    label('LOGO', h * 0.22, h * 0.02, 0xffc83d);
    label('placeholder', h * 0.075, -h * 0.17, 0xfffaf0);
    label('public/sponsor/logo.svg', h * 0.05, -h * 0.29, 0xfffaf0);
  }
  return { group, placeholder: true, width: w, height: h };
}
