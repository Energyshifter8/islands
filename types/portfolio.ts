export type BuildingType =
  | 'house'
  | 'workshop'
  | 'tower'
  | 'lighthouse'
  | 'turbine'
  | 'observatory'
  | 'teahouse'
  | 'windmill'
  | 'greenhouse'
  | 'market';

export interface Profile {
  name: string;
  tagline: string;
  github: string;
  /** Id of the project whose island is "my island" (the "My island" button and the start). Default: the first project. */
  home?: string;
}

export interface Project {
  id: string;
  /** Name of the island, shown on its floating sign and on the card */
  island: string;
  title: string;
  text: string;
  tech: string[];
  link: string;
  /** The island's landmark: built when you sail up */
  building: BuildingType;
  /** Building colour as a hex number, e.g. 0xe2613f */
  accent: number;
  /**
   * Optional fixed spot [x, z] on the sea (north is negative z). Leave it out:
   * the island is then placed automatically, from its id, on the ring around the sponsor island.
   */
  position?: [x: number, z: number];
  radius: number;
  /** Optional look for the whole island: 'sakura' = pink grass, blossom trees, petals, pond and gate */
  theme?: 'sakura';
}

/** Small decorative islet: [x, z, radius] */
export type IsletSpec = [x: number, z: number, radius: number];
