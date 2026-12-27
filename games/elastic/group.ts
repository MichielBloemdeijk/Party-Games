import type { ModeDef } from "./spec.ts";

// Who is tied to whom, and where the bands between them are. The rules, the bots and the screen all use this.

/** How many people one band ties together. The rules and the drawing can handle 2 and 3. */
export const GROUP = 2;

export interface Point { x: number; y: number }
interface Member { team: number; inGame: boolean }
interface Members<P> { get(id: string): P | undefined; [Symbol.iterator](): Iterator<[string, P]> }
interface Body { alive: boolean; fall: number; hang: number }

/** The others in somebody's group. Teammates group up in the order they joined, so whoever is left over stays loose. */
export function matesOf<P extends Member>(players: Members<P>, id: string, size = GROUP): [string, P][] {
  const p = players.get(id);
  if (!p?.inGame || !p.team) return [];
  const team = [...players].filter(([, q]) => q.inGame && q.team === p.team), at = team.findIndex(([q]) => q === id), from = at - (at % size);
  return team.slice(from, from + size).filter(([q]) => q !== id);
}

/** Is somebody on the band? It lets go of whoever really falls. */
export const tied = (p: Body): boolean => p.alive && p.fall === 0;
/** Over the edge, but still on the band. */
export const hanging = (p: Body): boolean => tied(p) && p.hang > 0;
/** Can this one keep somebody from falling? */
export const holds = (p: Body): boolean => tied(p) && p.hang === 0;

/** The point where the bands of a group come together. */
export function knotOf(all: readonly Point[]): Point {
  let x = 0, y = 0;
  for (const p of all) { x += p.x; y += p.y; }
  return { x: x / all.length, y: y / all.length };
}

/** A straight piece of band between two points. `part` is its share of the length in the settings. */
export interface Strand<P> { from: P; to: P | null; a: Point; b: Point; part: number }
/** Two people have one band between them. Three each have half a band to the knot in the middle, which is where `to` is null. */
export function strandsOf<P>(all: readonly P[], at: (p: P) => Point): Strand<P>[] {
  if (all.length < 2) return [];
  if (all.length === 2) return [{ from: all[0], to: all[1], a: at(all[0]), b: at(all[1]), part: 1 }];
  const knot = knotOf(all.map(at));
  return all.map((p) => ({ from: p, to: null, a: at(p), b: knot, part: 0.5 }));
}
/** How far a strand is stretched: 0 or less is loose, 1 is as far as it easily goes. */
export const tension = (s: Pick<Strand<unknown>, "a" | "b" | "part">, mode: ModeDef): number => (Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y) - mode.bandLength * s.part) / (mode.bandStretch * s.part);
