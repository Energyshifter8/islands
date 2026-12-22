# Energyshifter · Island portfolio

A 3D portfolio: sail a boat between islands, and each project's building gets built as you arrive.
Next.js 16 (App Router) + TypeScript + Tailwind CSS 4 + three.js, managed with pnpm.

## Run

```bash
pnpm install
pnpm dev         # development: http://localhost:3000
pnpm typecheck   # TypeScript check
pnpm build       # production build
pnpm start       # serve the production build
```

## Edit your info

Everything the site says lives in `data/portfolio.ts`: your name, tagline, GitHub link, your home island,
and the projects (title, text, tech, link, building type, colour, size). Islands are placed automatically
on a ring around the sponsor island, from each project's id, so they never move (add new projects at the end).

- `config/world.ts`: world size and spacing (`WORLD_RADIUS`, `ISLAND_MIN_DISTANCE`, `SPONSOR_CLEAR_RADIUS`, …)
- `config/sponsor.ts`: the sponsor(s): name, tagline, website, brand colours, logo path.
  Put the official logo at `public/sponsor/logo.svg`; it is extruded into the 3D monument as drawn.
  Until it is there, a marked placeholder stands in.
- `pnpm typeface`: rebuilds `public/fonts/plus-jakarta-sans-bold.typeface.json` (the 3D sponsor name's font, Nasha Tech's site font)

## Where things are

- `app/` pages, layout, SEO metadata, Tailwind theme (`globals.css`)
- `components/` the UI in React + Tailwind (top bar, intro, project card, list view, joystick, loader)
- `game/` the three.js world (sea, islands, buildings, boat, minimap); `world.ts` is the entry point,
  `layout.ts` places the islands, `sponsor/` is the sponsor island (loaded separately)
- `types/` shared TypeScript types (`Profile`, `Project`)
