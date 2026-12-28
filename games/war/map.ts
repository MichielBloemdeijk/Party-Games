import type { Guest, Wonder } from "./deck.ts";
import type { Law } from "./spec.ts";

export const KINDS = ["energy", "minerals", "science"] as const;
export type Kind = typeof KINDS[number];
export type Building = "" | "mine" | "fort" | "yard" | "monument";
/** Found on some planets. Whoever holds one gets something that nobody else has. */
export const FINDS = ["fuel", "steel", "spice", "coral", "relic"] as const;
export type Find = typeof FINDS[number];
export interface Planet { x: number; y: number; next: number[]; region: number; kind: Kind; owner: number; dark: boolean; shield: boolean; building: Building;
  /** Wars from before there were any have none. */
  find?: Find | "";
  /** Nobody has been there yet, so nobody knows what is on it. */
  hidden?: boolean;
  /** Who lives there while nobody owns it, and whether they joined its owner by themselves. */
  guest?: Guest | ""; friend?: boolean;
  /** Whose it has been since the chapter began, or -1. */
  since?: number;
  /** The side that began here. */
  cradle?: number;
  /** How far the building is, up to three. */
  level: number;
  /** Finished parts of a wonder, and which one. Whoever takes the planet takes the wonder. */
  wonder: number; great?: Wonder | "";
  /** The game you play when this planet is the busiest, and the laws that then count. */
  game: string; laws: { law: Law; title: string; by: string }[];
}

/** How far the rings are from the black hole in the middle. A big group gets a wider map, and a small one gets a ring more. */
const rings = (sides: number): number[] => (sides < 6 ? [2.1, 1.5, 0.88] : sides < 9 ? [2, 1.15] : [2 + (sides - 8) * 0.13, 1.25 + (sides - 8) * 0.1]);

/** Rings around the black hole. Every second ring is turned a little, so that a planet has neighbours on all sides. */
export function buildMap(sides: number, rng: () => number): Planet[] {
  const planets: Planet[] = [], turn = Math.PI * 2 / sides, start = Math.floor(rng() * 3), all = rings(sides);
  const link = (a: number, b: number) => { if (a !== b && !planets[a].next.includes(b)) { planets[a].next.push(b); planets[b].next.push(a); } };
  all.forEach((r, ring) => { for (let i = 0; i < sides; i++) { const a = (i + (ring % 2) / 2) * turn; planets.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, next: [], region: i, kind: KINDS[(planets.length + ring + start) % 3], owner: -1, dark: false, shield: false, building: "", find: "", level: 0, wonder: 0, game: "", laws: [] }); } });
  all.forEach((_, ring) => {
    for (let i = 0; i < sides; i++) {
      const me = ring * sides + i;
      link(me, ring * sides + (i + 1) % sides);
      if (ring) { link(me, me - sides); link(me, (ring - 1) * sides + (i + (ring % 2 ? 1 : sides - 1)) % sides); }
    }
  });
  // The best things are close to the black hole, where everybody can get to. Everybody has something near their home too.
  const left: Find[] = [], draw = (): Find => { if (!left.length) left.push(...FINDS); return left.splice(Math.floor(rng() * left.length), 1)[0]; };
  for (let i = planets.length - 1; i >= 0; i--) if (i >= planets.length - sides ? i % 2 === 0 || sides < 4 : i < sides && i % 2 === 1) planets[i].find = draw();
  return planets;
}
/** The planets next to a home, and where the home is. */
export const homeAt = (seat: number, sides: number) => { const r = rings(sides)[0] + 1; return { next: [...new Set([seat, (seat + sides - 1) % sides])], x: Math.cos((seat - 0.5) * Math.PI * 2 / sides) * r, y: Math.sin((seat - 0.5) * Math.PI * 2 / sides) * r }; };
