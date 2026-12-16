export type BuildingType = 'house' | 'workshop' | 'tower' | 'lighthouse' | 'turbine';

export interface Profile {
  name: string;
  tagline: string;
  github: string;
}

export interface Project {
  id: string;
  title: string;
  text: string;
  tech: string[];
  link: string;
  building: BuildingType;
  /** Building colour as a hex number, e.g. 0xe2613f */
  accent: number;
  /** [x, z] on the sea; north is negative z */
  position: [x: number, z: number];
  radius: number;
}

/** Small decorative islet: [x, z, radius] */
export type IsletSpec = [x: number, z: number, radius: number];
