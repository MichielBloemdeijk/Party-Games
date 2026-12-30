import type { ModeDef } from "./spec.ts";

// Who is tied to whom, and where the bands between them are. The rules, the bots and the screen all use this.

export interface Point { x: number; y: number }
interface Member { team: number; inGame: boolean }
interface Members<P> { get(id: string): P | undefined; [Symbol.iterator](): Iterator<[string, P]> }
interface Body { alive: boolean; fall: number; hang: number }

/** The others in somebody's group of `size` people. Teammates group up in the order they joined, so whoever is left over stays loose. */
export function matesOf<P extends Member>(players: Members<P>, id: string, size: number): [string, P][] {
  const p = players.get(id);
  if (!p?.inGame || !p.team) return [];
  const team: [string, P][] = [];
  let from = -1;
  for (const entry of players) {
    const [other, q] = entry;
    if (!q.inGame || q.team !== p.team) continue;
    if (other === id) from = team.length - (team.length % size);
    team.push(entry);
    if (from >= 0 && team.length >= from + size) break;
  }
  return team.slice(from, from + size).filter(([q]) => q !== id);
}

/** Is somebody on the band? It lets go of whoever really falls. */
export const tied = (p: Body): boolean => p.alive && p.fall === 0;
/** Over the edge, but still on the band. */
export const hanging = (p: Body): boolean => tied(p) && p.hang > 0;
/** Can this one keep somebody from falling? */
export const holds = (p: Body): boolean => tied(p) && p.hang === 0;

/** How far short of the rescuer a yank ends, on the side the partner came from. */
export const YANK_GAP = 1;
/** Leave a little room beyond the landing spot, including at the edges of holes. */
export function roomToYank(p: Point, mate: Point, safe: (x: number, y: number) => boolean): boolean {
  const d = Math.hypot(mate.x - p.x, mate.y - p.y) || 1;
  return safe(p.x + ((mate.x - p.x) / d) * (YANK_GAP + 0.1), p.y + ((mate.y - p.y) / d) * (YANK_GAP + 0.1));
}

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
