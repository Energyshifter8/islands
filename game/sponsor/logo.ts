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
    return extrude(new SVGLoader().parse(svg).paths, parseGradients(svg), height, maxWidth, rim, fallbackColor);
  } catch (err) {
    console.warn(`Sponsor logo at ${path} could not be read — showing a placeholder.`, err);
    return placeholder(height, font);
  }
}

// ── gradients: the SVG's own <linearGradient>/<radialGradient>, painted onto the 3D shapes ──

interface Gradient {
  radial: boolean;
  /** true: coordinates are fractions of the shape's bounding box (objectBoundingBox) */
  bbox: boolean;
  /** user space → gradient space (inverse of gradientTransform) */
  inv: THREE.Matrix3;
  a: THREE.Vector2; // linear: start point · radial: centre
  b: THREE.Vector2; // linear: end point · radial: (r, unused)
  stops: { offset: number; color: THREE.Color }[];
}

/** "0.5", "50%" or "120.3" → number ("50%" → 0.5) */
const num = (v: string | null, fallback: number) => {
  if (v == null || v === '') return fallback;
  const n = parseFloat(v);
  return v.trim().endsWith('%') ? n / 100 : n;
};

function parseTransform(t: string | null): THREE.Matrix3 {
  const m = new THREE.Matrix3();
  if (!t) return m;
  for (const [, fn, args] of t.matchAll(/(\w+)\s*\(([^)]*)\)/g)) {
    const v = args.split(/[\s,]+/).filter(Boolean).map(Number);
    const k = new THREE.Matrix3();
    if (fn === 'matrix' && v.length === 6) k.set(v[0], v[2], v[4], v[1], v[3], v[5], 0, 0, 1);
    else if (fn === 'translate') k.makeTranslation(v[0] ?? 0, v[1] ?? 0);
    else if (fn === 'scale') k.makeScale(v[0] ?? 1, v[1] ?? v[0] ?? 1);
    else if (fn === 'rotate') {
      const a = ((v[0] ?? 0) * Math.PI) / 180, cx = v[1] ?? 0, cy = v[2] ?? 0;
      k.makeTranslation(cx, cy).multiply(new THREE.Matrix3().makeRotation(a)).multiply(new THREE.Matrix3().makeTranslation(-cx, -cy));
    }
    m.multiply(k);
  }
  return m;
}

function parseGradients(svgText: string): Map<string, Gradient> {
  const out = new Map<string, Gradient>();
  const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml');
  const els = [...doc.querySelectorAll('linearGradient, radialGradient')];
  const stopsOf = (el: Element, depth = 0): Gradient['stops'] => {
    const own = [...el.querySelectorAll('stop')].map((st) => {
      const style = st.getAttribute('style') ?? '';
      const color = st.getAttribute('stop-color') ?? style.match(/stop-color\s*:\s*([^;]+)/)?.[1] ?? '#000';
      const o = st.getAttribute('offset') ?? '0';
      return { offset: THREE.MathUtils.clamp(o.trim().endsWith('%') ? parseFloat(o) / 100 : parseFloat(o) || 0, 0, 1), color: new THREE.Color().setStyle(color.trim()) };
    });
    if (own.length || depth > 4) return own;
    const href = (el.getAttribute('href') ?? el.getAttribute('xlink:href'))?.replace('#', '');
    const ref = href ? doc.getElementById(href) : null;
    return ref ? stopsOf(ref, depth + 1) : [];
  };
  for (const el of els) {
    const id = el.getAttribute('id');
    if (!id) continue;
    const radial = el.tagName.toLowerCase().includes('radial');
    const bbox = el.getAttribute('gradientUnits') !== 'userSpaceOnUse';
    const g = (n: string, d: number) => num(el.getAttribute(n), d);
    const a = radial ? new THREE.Vector2(g('cx', 0.5), g('cy', 0.5)) : new THREE.Vector2(g('x1', 0), g('y1', 0));
    const b = radial ? new THREE.Vector2(g('r', 0.5), 0) : new THREE.Vector2(g('x2', 1), g('y2', 0));
    const stops = stopsOf(el).sort((p, q) => p.offset - q.offset);
    if (!stops.length) continue;
    out.set(id, { radial, bbox, inv: parseTransform(el.getAttribute('gradientTransform')).invert(), a, b, stops });
  }
  return out;
}

const tmpP = new THREE.Vector3();
function gradientColor(g: Gradient, x: number, y: number, box: THREE.Box2, out: THREE.Color): THREE.Color {
  if (g.bbox) {
    const w = box.max.x - box.min.x || 1, h = box.max.y - box.min.y || 1;
    x = (x - box.min.x) / w;
    y = (y - box.min.y) / h;
  }
  tmpP.set(x, y, 1).applyMatrix3(g.inv);
  let t: number;
  if (g.radial) t = Math.hypot(tmpP.x - g.a.x, tmpP.y - g.a.y) / (g.b.x || 1);
  else {
    const dx = g.b.x - g.a.x, dy = g.b.y - g.a.y;
    t = ((tmpP.x - g.a.x) * dx + (tmpP.y - g.a.y) * dy) / (dx * dx + dy * dy || 1);
  }
  t = THREE.MathUtils.clamp(t, 0, 1);
  const st = g.stops;
  if (t <= st[0].offset) return out.copy(st[0].color);
  for (let i = 1; i < st.length; i++) {
    if (t <= st[i].offset) {
      const k = (t - st[i - 1].offset) / (st[i].offset - st[i - 1].offset || 1);
      return out.copy(st[i - 1].color).lerp(st[i].color, k);
    }
  }
  return out.copy(st[st.length - 1].color);
}

/** Vertex colours from a gradient, using the geometry's positions (still in SVG coordinates). */
function paintGradient(geo: THREE.BufferGeometry, g: Gradient, box: THREE.Box2) {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    gradientColor(g, pos.getX(i), pos.getY(i), box, c);
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

function extrude(paths: SVGResult['paths'], gradients: Map<string, Gradient>, height: number, maxWidth: number, rim: THREE.ColorRepresentation, fallbackColor: THREE.ColorRepresentation): Logo {
  type Paint = { color: THREE.Color; gradient?: Gradient };
  type Item = { kind: 'fill'; shapes: THREE.Shape[]; paint: Paint; order: number }
    | { kind: 'stroke'; geo: THREE.BufferGeometry; paint: Paint; order: number };
  /** A fill or stroke value → solid colour, or the gradient it points to */
  const paintOf = (value: string, solid: () => THREE.Color): Paint => {
    const id = value.match(/url\(\s*['"]?#([^'")\s]+)/)?.[1];
    if (!id) return { color: solid() };
    const gradient = gradients.get(id);
    return gradient ? { color: new THREE.Color(0xffffff), gradient } : { color: new THREE.Color(fallbackColor) };
  };
  const items: Item[] = [];
  const box = new THREE.Box2();
  let order = 0;
  for (const path of paths) {
    // SVGLoader puts the parsed CSS style of each path here
    const style = (path.userData?.style ?? {}) as SvgStyle;
    const fill: string | undefined = style.fill;
    if (fill && fill !== 'none' && style.fillOpacity !== 0 && style.opacity !== 0) {
      const shapes = SVGLoader.createShapes(path);
      const paint = paintOf(fill, () => path.color.clone());
      for (const s of shapes) for (const p of s.getPoints()) box.expandByPoint(p);
      if (shapes.length) items.push({ kind: 'fill', shapes, paint, order: order++ });
    }
    const stroke: string | undefined = style.stroke;
    if (stroke && stroke !== 'none' && (style.strokeWidth ?? 1) > 0 && style.strokeOpacity !== 0) {
      const paint = paintOf(stroke, () => new THREE.Color().setStyle(stroke));
      for (const sub of path.subPaths) {
        const pts = sub.getPoints();
        const geo = SVGLoader.pointsToStroke(pts, style);
        if (!geo) continue;
        for (const p of pts) box.expandByPoint(p);
        items.push({ kind: 'stroke', geo, paint, order: order++ });
      }
    }
  }
  if (!items.length || box.isEmpty()) throw new Error('no visible shapes in the SVG');

  const size = box.getSize(new THREE.Vector2());
  const center = box.getCenter(new THREE.Vector2());
  const big = Math.max(size.x, size.y);
  const depth = big * 0.07, bevel = big * 0.006, step = big * 0.004;
  const scale = Math.min(height / size.y, maxWidth / size.x);

  // Group geometry by colour: one mesh (one draw call) per colour, plus one for all gradient-painted parts.
  const byColor = new Map<string, { color: THREE.Color; vertexColors: boolean; geos: THREE.BufferGeometry[] }>();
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
    if (it.paint.gradient) {
      // the gradient's box is this shape's own (for objectBoundingBox gradients)
      geo.computeBoundingBox();
      const bb = geo.boundingBox!;
      paintGradient(geo, it.paint.gradient, new THREE.Box2(new THREE.Vector2(bb.min.x, bb.min.y), new THREE.Vector2(bb.max.x, bb.max.y)));
    }
    // SVG y points down: flip y, and flip z too so the triangles keep their winding.
    // (Later shapes get a smaller z first, so after the flip they stand in front.)
    geo.translate(-center.x, -center.y, -depth / 2 - it.order * step);
    geo.scale(scale, -scale, -scale);
    geo.computeVertexNormals();
    const key = it.paint.gradient ? 'gradient' : it.paint.color.getHexString();
    let b = byColor.get(key);
    if (!b) byColor.set(key, (b = { color: it.paint.color, vertexColors: !!it.paint.gradient, geos: [] }));
    b.geos.push(geo);
  }

  const group = new THREE.Group();
  for (const { color, vertexColors, geos } of byColor.values()) {
    const merged = mergeGeometries(geos);
    geos.forEach((g) => g.dispose());
    if (!merged) continue;
    const mat = rimToon(color, rim);
    mat.vertexColors = vertexColors;
    const mesh = new THREE.Mesh(merged, mat);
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
