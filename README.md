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

Everything the site says lives in `data/portfolio.ts`: your name, tagline, GitHub link, and the projects
(title, text, tech, link, building type, colour, position on the sea).

## Where things are

- `app/` pages, layout, SEO metadata, Tailwind theme (`globals.css`)
- `components/` the UI in React + Tailwind (top bar, intro, project card, list view, joystick, loader)
- `game/` the three.js world (sea, islands, buildings, boat, minimap); `world.ts` is the entry point
- `types/` shared TypeScript types (`Profile`, `Project`)
