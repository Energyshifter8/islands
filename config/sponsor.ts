// ─────────────────────────────────────────────────────────────
//  Sponsor islands. The first sponsor stands on the big island at the centre of the map.
//  To change the sponsor, edit the entry below. To add another, add a second entry:
//  it gets its own big island, placed automatically among the others (or at `position`).
//
//  logoSvgPath: the sponsor's official logo as an SVG file under /public. It is
//  extruded into 3D exactly as drawn, in its own colours and gradients. If the file
//  is missing, a clearly marked placeholder stands in its place.
//  fontPath: the 3D name's font, a three.js typeface JSON (make one with `pnpm typeface <font.woff> <out.json>`).
// ─────────────────────────────────────────────────────────────

export interface Sponsor {
  /** Stable id: the island's position on the map is derived from it */
  id: string;
  name: string;
  tagline: string;
  url: string;
  /** Public path of the logo SVG, e.g. /sponsor/logo.svg */
  logoSvgPath: string;
  /** The name as written in 3D on the island (default: `name`) */
  monumentName?: string;
  /** Typeface JSON for the 3D name (default: /fonts/plus-jakarta-sans-bold.typeface.json) */
  fontPath?: string;
  colors: {
    /** Main brand colour: the glowing ring, the name's rim, the sparkles */
    primary: string;
    /** Second brand colour: rim light on the logo, water glow */
    secondary: string;
    /** Third brand colour (optional): sparkle mix */
    accent?: string;
    /** Dark brand colour: text outline, card heading */
    dark: string;
  };
  /** Optional fixed spot [x, z]. Default: the first sponsor at the centre, others placed automatically. */
  position?: [x: number, z: number];
}

export const sponsors: Sponsor[] = [
  {
    id: 'nasha-tech',
    name: 'Nasha Tech',
    tagline: 'Empowering businesses with innovative solutions',
    url: 'https://nashatech.com',
    // the "N" mark from nashatech.com's own SVG (the wordmark is the 3D name below it)
    logoSvgPath: '/sponsor/logo.svg',
    // uppercase like their wordmark, in their site's font (Plus Jakarta Sans, SIL OFL)
    monumentName: 'NASHA TECH',
    fontPath: '/fonts/plus-jakarta-sans-bold.typeface.json',
    // from nashatech.com's own stylesheet
    colors: { primary: '#f09300', secondary: '#0073ff', accent: '#00b5f8', dark: '#121212' },
  },
];
