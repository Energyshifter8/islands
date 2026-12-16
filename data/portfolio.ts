import type { IsletSpec, Profile, Project } from '@/types/portfolio';

// ─────────────────────────────────────────────────────────────
//  Edit this file to change everything the site says.
//  Each project becomes one island with its own building.
// ─────────────────────────────────────────────────────────────

export const profile: Profile = {
  name: 'Energyshifter',
  tagline: 'Developer · I build things, one island at a time',
  github: 'https://github.com/Energyshifter',
};

// building: 'house' | 'workshop' | 'tower' | 'lighthouse' | 'turbine'
// position: [x, z] on the sea (north is negative z). radius: island size.
export const projects: Project[] = [
  {
    id: 'project-1',
    title: 'Project One',
    text: 'Placeholder. Write one or two sentences about what this project does and why you made it.',
    tech: ['JavaScript', 'Node.js'],
    link: 'https://github.com/Energyshifter',
    building: 'house',
    accent: 0xe2613f,
    position: [-28, -22],
    radius: 9,
  },
  {
    id: 'project-2',
    title: 'Project Two',
    text: 'Placeholder. Replace this text in src/data.js with a short description of your second project.',
    tech: ['React', 'CSS'],
    link: 'https://github.com/Energyshifter',
    building: 'workshop',
    accent: 0x3d8fd1,
    position: [25, -31],
    radius: 10,
  },
  {
    id: 'project-3',
    title: 'Project Three',
    text: 'Placeholder. A sentence about the problem, a sentence about the result.',
    tech: ['Python', 'API'],
    link: 'https://github.com/Energyshifter',
    building: 'tower',
    accent: 0x8a5cc7,
    position: [42, 8],
    radius: 8.5,
  },
  {
    id: 'project-4',
    title: 'Project Four',
    text: 'Placeholder. What did you learn building this one?',
    tech: ['Three.js', 'WebGL'],
    link: 'https://github.com/Energyshifter',
    building: 'lighthouse',
    accent: 0xd94a4a,
    position: [11, 36],
    radius: 8,
  },
  {
    id: 'project-5',
    title: 'Project Five',
    text: 'Placeholder. Your newest or favourite project goes here.',
    tech: ['TypeScript', 'Vite'],
    link: 'https://github.com/Energyshifter',
    building: 'turbine',
    accent: 0x2fae7a,
    position: [-32, 21],
    radius: 9,
  },
];

// Small decorative islets: [x, z, radius]
export const islets: IsletSpec[] = [
  [-4, -48, 2.6],
  [54, -24, 2.2],
  [-54, -2, 2.4],
  [36, 36, 2.0],
  [-14, 50, 2.4],
];
