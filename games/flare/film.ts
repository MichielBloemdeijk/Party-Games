import type { Claim, Fate } from "./resolve.ts";
import { BUILD, defence, powered, shielded, type World } from "./rules.ts";
import type { Played } from "./schema.ts";
import type { Content } from "./spec.ts";
import type { Burst } from "./suns.ts";

/** What happened in a round, so that every screen can play it back. The rules make it, and the pictures are in client/film.ts. */

/** The galaxy at one moment. One character per system, in base 36. */
export interface Snap { owners: string; ships: string; builds: string; wrecks: string }
export interface Flight { by: number; from: number; to: number; strength: number; /** Into a system of somebody else, or of nobody. */ claim: boolean; /** What is left of it. 0 = destroyed. */ left: number; won: boolean; /** Through a wormhole. */ jump?: boolean; /** New, and straight into another system. */ fresh?: boolean }
export interface Side { by: number; from: number; strength: number; left: number }
export interface Fight {
  at: number; sides: Side[];
  /** Who had this system, the fleet that was there and how well it was protected. */
  holder: number; guard: number; wall: number; shield: boolean;
  /** Who has it now. */
  winner: number; capital: boolean; score: number;
  /** Two fleets that met halfway. */
  between: number;
}
export interface Film {
  round: number; before: Snap; after: Snap; flights: Flight[]; fights: Fight[]; bursts: Burst[]; cards: Played[];
  /** Systems that settlers took: where and by whom. */
  settled: [number, number][];
  /** Capitals that fell: whose, by whom, where, and where the new one is. */
  falls: { of: number; by: number; at: number; to: number }[];
}

const pack = (a: ArrayLike<number>) => Array.from(a, (v) => v.toString(36)).join("");
export const snap = (s: { owners: ArrayLike<number>; ships: ArrayLike<number>; builds: ArrayLike<number>; wrecks: ArrayLike<number> }): Snap => ({ owners: pack(s.owners), ships: pack(s.ships), builds: pack(s.builds), wrecks: pack(s.wrecks) });
export const unpack = (s: string): number[] => Array.from(s, (c) => parseInt(c, 36));

/** Finds the battles in what everybody claimed. `w` is the galaxy just before it all happened, and `after` who has what now. */
export function battles(w: World, claims: readonly Claim[], fates: ReadonlyMap<Claim, Fate>, after: ArrayLike<number>): Fight[] {
  const b = w.board, by = new Map<number, Claim[]>(), out: Fight[] = [], met = new Set<Claim>();
  const side = (c: Claim): Side => ({ by: c.by, from: c.from, strength: c.strength, left: fates.get(c)?.left ?? 0 });
  for (const a of claims) for (const c of claims) {
    if (a.to !== c.from || a.from !== c.to || a.by >= c.by) continue;
    met.add(a).add(c);
    const won = fates.get(a)?.won ? a : fates.get(c)?.won ? c : null, at = won?.to ?? a.to;
    out.push({ at, sides: [side(a), side(c)], holder: 0, guard: 0, wall: 0, shield: false, winner: after[at], capital: !!(b.build[at] & BUILD.CORE), between: at === a.to ? a.from : a.to, score: (a.strength + c.strength) * 2 });
  }
  for (const c of claims) if (!met.has(c)) by.set(c.to, [...(by.get(c.to) ?? []), c]);
  for (const [at, list] of by) {
    const holder = b.owner[at], power = powered(w, holder), wall = holder ? defence(w, at, power) : 0, guard = holder ? b.ship[at] : 0;
    // Nobody was there to stop it.
    if (list.length < 2 && !wall && !guard && fates.get(list[0])?.won) continue;
    const capital = !!(b.build[at] & BUILD.CORE);
    out.push({ at, sides: list.map(side), holder, guard, wall, shield: !!holder && shielded(w, at, power), winner: after[at], capital, between: -1, score: list.reduce((n, c) => n + c.strength * 2, 0) + guard * 2 + wall + (capital ? 12 : 0) + (list.length - 1) * 2 });
  }
  return out.sort((x, y) => y.score - x.score || x.at - y.at);
}

/** The cards that change a sun. The film shows them just before suns burst. */
export const sunCards = (f: Pick<Film, "cards">): Played[] => f.cards.filter((c) => c.id === "cool" || c.id === "stoke");

/** Seconds of each part. Everybody gets the same length, also when their camera goes somewhere else. */
export function parts(f: Pick<Film, "fights" | "bursts" | "cards">, c: Content): { reveal: number; fly: number; fights: number; fight: number; card: number; burst: number; end: number; all: number } {
  const t = c.film.main, fights = Math.min(f.fights.length, Math.round(t.fights)), burst = f.bursts.length ? t.burst : 0, card = sunCards(f).length ? t.card : 0;
  return { reveal: t.reveal, fly: t.fly, fights, fight: t.fight, card, burst, end: t.end, all: t.reveal + t.fly + fights * t.fight + card + burst + t.end };
}
