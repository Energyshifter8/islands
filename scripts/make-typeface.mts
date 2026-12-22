// Converts a font file into the "typeface JSON" format that three.js's FontLoader
// reads, so the sponsor's name can be extruded as real 3D text.
//   node scripts/make-typeface.mts <font.woff|ttf|otf> <out.json> [characters]
// Default: Plus Jakarta Sans Bold (the sponsor's brand font, SIL Open Font License)
//   → public/fonts/plus-jakarta-sans-bold.typeface.json
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import opentype from 'opentype.js';

const src = process.argv[2] ?? 'node_modules/@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-700-normal.woff';
const out = process.argv[3] ?? 'public/fonts/plus-jakarta-sans-bold.typeface.json';
const chars = process.argv[4] ?? Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('') + 'ÀÁÂÄÇÈÉÊËÍÎÏÑÓÔÖÚÛÜàáâäçèéêëíîïñóôöúûüÖöÜü–—’“”…·•';

const buf = readFileSync(src);
const font = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
const scale = 1000 / font.unitsPerEm;
const r = (v: number) => Math.round(v * scale);

const glyphs: Record<string, { ha: number; x_min: number; x_max: number; o: string }> = {};
for (const ch of new Set(chars)) {
  const g = font.charToGlyph(ch);
  if (!g || (g.index === 0 && ch !== ' ')) continue;
  const parts: string[] = [];
  for (const c of g.getPath(0, 0, font.unitsPerEm).commands) {
    // getPath flips y (screen space); typeface JSON wants font space (y up), so flip back.
    switch (c.type) {
      case 'M': parts.push('m', String(r(c.x)), String(r(-c.y))); break;
      case 'L': parts.push('l', String(r(c.x)), String(r(-c.y))); break;
      // typeface order: end point first, then control point(s)
      case 'Q': parts.push('q', String(r(c.x)), String(r(-c.y)), String(r(c.x1)), String(r(-c.y1))); break;
      case 'C': parts.push('b', String(r(c.x)), String(r(-c.y)), String(r(c.x1)), String(r(-c.y1)), String(r(c.x2)), String(r(-c.y2))); break;
    }
  }
  const bb = g.getBoundingBox();
  glyphs[ch] = { ha: r(g.advanceWidth ?? 0), x_min: r(bb.x1), x_max: r(bb.x2), o: parts.join(' ') };
}

const head = font.tables.head as { xMin: number; xMax: number; yMin: number; yMax: number };
const post = font.tables.post as { underlinePosition: number; underlineThickness: number };
const json = {
  glyphs,
  familyName: font.names.fontFamily?.en ?? 'Font',
  ascender: r(font.ascender),
  descender: r(font.descender),
  underlinePosition: r(post.underlinePosition),
  underlineThickness: r(post.underlineThickness),
  boundingBox: { xMin: r(head.xMin), xMax: r(head.xMax), yMin: r(head.yMin), yMax: r(head.yMax) },
  resolution: 1000,
  original_font_information: { license: 'SIL Open Font License 1.1', source: src.split('/').pop() },
};
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(json));
console.log(`${Object.keys(glyphs).length} glyphs → ${out}`);
