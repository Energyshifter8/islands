import type { Profile, Project } from '@/types/portfolio';

// ─────────────────────────────────────────────────────────────
//  Edit this file to change everything the site says.
//  Each project is one island: its name, landmark, card text and place on the sea.
//  Islands are placed automatically on a ring around the sponsor island, from each
//  project's id (sizes and spacing: config/world.ts). Keep ids stable and add new
//  projects at the end of the list, and no island will ever move.
//  The journey ("Next island", the numbers) goes round the ring from your home island.
// ─────────────────────────────────────────────────────────────

export const profile: Profile = {
  name: 'Energyshifter',
  tagline: 'Developer · I build things, one island at a time',
  github: 'https://github.com/Energyshifter',
  home: 'project-1', // "My island"
};

// island:   the island's name (floating sign + card)
// building: 'house' | 'workshop' | 'tower' | 'lighthouse' | 'turbine'
//           | 'observatory' | 'teahouse' | 'windmill' | 'greenhouse' | 'market'
// accent:   the landmark's colour
// radius:   island size (about 15–17)
// position: optional [x, z] to pin an island somewhere by hand (normally left out)
export const projects: Project[] = [
  {
    id: 'project-1',
    island: 'Homestead Key',
    title: 'Project One',
    text: 'Placeholder. Write one or two sentences about what this project does and why you made it.',
    tech: ['JavaScript', 'Node.js'],
    link: 'https://github.com/Energyshifter',
    building: 'house',
    accent: 0xe2613f,
    radius: 15,
  },
  {
    id: 'project-2',
    island: "Tinker's Rock",
    title: 'Project Two',
    text: 'Placeholder. Replace this text in data/portfolio.ts with a short description of your second project.',
    tech: ['React', 'CSS'],
    link: 'https://github.com/Energyshifter',
    building: 'workshop',
    accent: 0x3d8fd1,
    radius: 16,
  },
  {
    id: 'project-3',
    island: 'Signal Spire',
    title: 'Project Three',
    text: 'Placeholder. A sentence about the problem, a sentence about the result.',
    tech: ['Python', 'API'],
    link: 'https://github.com/Energyshifter',
    building: 'tower',
    accent: 0x8a5cc7,
    radius: 15,
  },
  {
    id: 'project-4',
    island: 'Beacon Point',
    title: 'Project Four',
    text: 'Placeholder. What did you learn building this one?',
    tech: ['Three.js', 'WebGL'],
    link: 'https://github.com/Energyshifter',
    building: 'lighthouse',
    accent: 0xd94a4a,
    radius: 15,
  },
  {
    id: 'project-5',
    island: 'Windward Isle',
    title: 'Project Five',
    text: 'Placeholder. Your newest or favourite project goes here.',
    tech: ['TypeScript', 'Vite'],
    link: 'https://github.com/Energyshifter',
    building: 'turbine',
    accent: 0x2fae7a,
    radius: 15,
  },
  {
    id: 'project-6',
    island: 'Stargazer Atoll',
    title: 'Project Six',
    text: 'Placeholder. Something you built to explore an idea, and what you found out.',
    tech: ['Rust', 'WASM'],
    link: 'https://github.com/Energyshifter',
    building: 'observatory',
    accent: 0x3b5bb5,
    radius: 15.5,
  },
  {
    id: 'project-7',
    island: 'Sakura Cove',
    title: 'Project Seven',
    text: 'Placeholder. A calm, careful project: what made it feel finished?',
    tech: ['Design', 'Figma'],
    link: 'https://github.com/Energyshifter',
    building: 'teahouse',
    accent: 0xe87ea1,
    radius: 17,
    theme: 'sakura',
  },
  {
    id: 'project-8',
    island: 'Millstone Isle',
    title: 'Project Eight',
    text: 'Placeholder. A tool that grinds through work so people do not have to.',
    tech: ['Go', 'CLI'],
    link: 'https://github.com/Energyshifter',
    building: 'windmill',
    accent: 0xc9822b,
    radius: 15,
  },
  {
    id: 'project-9',
    island: 'Glasshouse Key',
    title: 'Project Nine',
    text: 'Placeholder. Something that grew over time: where it started and where it is now.',
    tech: ['Data', 'SQL'],
    link: 'https://github.com/Energyshifter',
    building: 'greenhouse',
    accent: 0x1f9e9a,
    radius: 15.5,
  },
  {
    id: 'project-10',
    island: 'Bazaar Bay',
    title: 'Project Ten',
    text: 'Placeholder. A project with lots of moving parts, or lots of people using it.',
    tech: ['Next.js', 'Stripe'],
    link: 'https://github.com/Energyshifter',
    building: 'market',
    accent: 0xf0a020,
    radius: 16,
  },
];

