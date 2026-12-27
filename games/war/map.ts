import type { Law } from "./spec.ts";

export const KINDS = ["energy", "minerals", "science"] as const;
export type Kind = typeof KINDS[number];
export type Building = "" | "mine" | "fort" | "yard" | "monument";
export interface Planet { x: number; y: number; next: number[]; region: number; kind: Kind; owner: number; dark: boolean; shield: boolean; building: Building;
  /** How far the building is, up to three. */
  level: number;
  /** Finished parts of a wonder. Whoever takes the planet takes the wonder. */
  wonder: number;
  /** The game you play when this planet is the busiest, and the laws that then count. */
  game: string; laws: { law: Law; title: string; by: string }[];
}

/** An outer ring with a planet between every two homes, and an inner ring where the regions meet. */
export function buildMap(sides: number, rng: () => number): Planet[] {
  const inner = Math.ceil(sides / 2), planets: Planet[] = [], turn = Math.PI * 2 / sides, start = Math.floor(rng() * 3);
  const add = (region: number, a: number, r: number) => planets.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, next: [], region, kind: KINDS[(planets.length + start) % 3], owner: -1, dark: false, shield: false, building: "", level: 0, wonder: 0, game: "", laws: [] });
  const link = (a: number, b: number) => { if (a !== b && !planets[a].next.includes(b)) { planets[a].next.push(b); planets[b].next.push(a); } };
  for (let i = 0; i < sides; i++) add(i >> 1, i * turn, 2);
  for (let i = 0; i < inner; i++) add(i, (i * 2 + (i * 2 + 1 < sides ? 0.5 : 0)) * turn, 1);
  for (let i = 0; i < sides; i++) { link(i, (i + 1) % sides); link(i, sides + (i >> 1)); }
  for (let i = 0; i < inner; i++) link(sides + i, sides + (i + 1) % inner);
  return planets;
}
/** The planets next to a home, and where the home is. */
export const homeAt = (seat: number, sides: number) => ({ next: [...new Set([seat, (seat + sides - 1) % sides])], x: Math.cos((seat - 0.5) * Math.PI * 2 / sides) * 3, y: Math.sin((seat - 0.5) * Math.PI * 2 / sides) * 3 });
