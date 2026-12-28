import type { Claim, Fate } from "./resolve.ts";
import { BUILD, MAX_SHIP, powered, reasons, shielded, total, type Why, type World } from "./rules.ts";
import type { Played } from "./schema.ts";
import type { Content } from "./spec.ts";
import type { Burst } from "./suns.ts";

/** What happened in a round, so that every screen can play it back. The rules make it, and the pictures are in client/film.ts. */

/** The galaxy at one moment. One character per system, in base 36. */
export interface Snap { owners: string; ships: string; builds: string; wrecks: string }
export interface Flight { by: number; from: number; to: number; strength: number; /** Into a system of somebody else, or of nobody. */ claim: boolean; /** What is left of it. 0 = destroyed. */ left: number; won: boolean; /** Through a wormhole. */ jump?: boolean; /** New, and straight into another system. */ fresh?: boolean }
export interface Side { by: number; from: number; strength: number; left: number; /** Where its strength comes from. */ why: Why }
export interface Fight {
  at: number; sides: Side[];
  /** Who had this system, the fleet that was there and how well it was protected. */
  holder: number; guard: number; wall: number; why: Why; shield: boolean;
  /** Who has it now. */
  winner: number; capital: boolean; score: number;
  /** Two fleets that met halfway. */
  between: number;
  /** Owner who won an equal Dreadnought fight with a marked attack. */
  breakthrough?: number;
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
export function battles(w: World, claims: readonly Claim[], fates: ReadonlyMap<Claim, Fate>, after: ArrayLike<number>, /** Whose attacks are one stronger. */ sharp: (owner: number) => boolean = () => false): Fight[] {
  const b = w.board, by = new Map<number, Claim[]>(), out: Fight[] = [], met = new Set<Claim>();
  const side = (c: Claim): Side => ({ by: c.by, from: c.from, strength: c.strength, left: fates.get(c)?.left ?? 0, why: [["fleet", c.strength], ...(sharp(c.by) ? [["card", 1]] : [])] as Why });
  const breakthrough = (c: Claim | null | undefined) => c && fates.get(c)?.breakthrough ? { breakthrough: c.by } : {};
  for (const a of claims) for (const c of claims) {
    if (a.to !== c.from || a.from !== c.to || a.by >= c.by) continue;
    met.add(a).add(c);
    const won = fates.get(a)?.won ? a : fates.get(c)?.won ? c : null, at = won?.to ?? a.to;
    out.push({ at, ...breakthrough(won), sides: [side(a), side(c)], holder: 0, guard: 0, wall: 0, why: [], shield: false, winner: after[at], capital: !!(b.build[at] & BUILD.CORE), between: at === a.to ? a.from : a.to, score: (a.strength + c.strength) * 2 });
  }
  for (const c of claims) if (!met.has(c)) by.set(c.to, [...(by.get(c.to) ?? []), c]);
  for (const [at, list] of by) {
    const holder = b.owner[at], power = powered(w, holder), won = list.find((c) => fates.get(c)?.won), why = holder ? fates.get(won ?? list.find((c) => fates.get(c)?.wall) ?? list[0])?.wall ?? reasons(w, at, power) : [], wall = total(why), guard = holder ? b.ship[at] : 0;
    // Nobody was there to stop it.
    if (list.length < 2 && !wall && !guard && won) continue;
    const capital = !!(b.build[at] & BUILD.CORE), sides = list.map(side), best = won && sides.find((x) => x.by === won.by);
    // The strongest fleet of all breaks through everything.
    if (best && holder && won.strength >= MAX_SHIP && total(best.why) <= wall) best.why.push(["max", wall + 1 - total(best.why)]);
    out.push({ at, ...breakthrough(won), sides, holder, guard, wall, why, shield: !!holder && shielded(w, at, power), winner: after[at], capital, between: -1, score: list.reduce((n, c) => n + c.strength * 2, 0) + guard * 2 + wall + (capital ? 12 : 0) + (list.length - 1) * 2 });
  }
  return out.sort((x, y) => y.score - x.score || x.at - y.at);
}

/** The cards that change a sun. The film shows them just before suns burst. */
export const sunCards = (f: Pick<Film, "cards">): Played[] => f.cards.filter((c) => c.id === "cool" || c.id === "stoke");

/** How many seconds a battle deserves. Your own ones and the ones for a Capital are long, and small ones between others are over in a moment. */
export const worth = (f: Fight, me: number, c: Content): number => { const t = c.film.main, strong = Math.max(f.guard, ...f.sides.map((s) => s.strength)); return f.capital || f.holder === me || f.sides.some((s) => s.by === me) ? t.fight : strong > 1 || f.sides.length + Number(f.holder > 0) > 2 ? t.fight * 0.62 : t.fight * 0.34; };
/** The battles that somebody sees, in this order: their own first in line, and the best one at the end. */
export function program(f: Pick<Film, "fights">, c: Content, me = 0): { fight: Fight; long: number }[] {
  const t = c.film.main, mine = (x: Fight) => x.holder === me || x.sides.some((s) => s.by === me), out: { fight: Fight; long: number }[] = []; let left = t.battles;
  for (const fight of [...f.fights].sort((x, y) => (me ? Number(mine(y)) - Number(mine(x)) : 0) || y.score - x.score)) { const long = worth(fight, me, c); if (long > left + 0.01 || out.length > 2) continue; left -= long; out.push({ fight, long }); }
  return out.reverse();
}

/** Seconds of each part, for whoever has this number. People who watch another battle may be done a bit earlier. */
export function parts(f: Pick<Film, "fights" | "bursts" | "cards">, c: Content, me = 0): { reveal: number; fly: number; fights: { fight: Fight; long: number }[]; card: number; burst: number; end: number; all: number } {
  const t = c.film.main, fights = program(f, c, me), burst = f.bursts.length ? t.burst : 0, card = sunCards(f).length ? t.card : 0;
  return { reveal: t.reveal, fly: t.fly, fights, card, burst, end: t.end, all: t.reveal + t.fly + fights.reduce((n, x) => n + x.long, 0) + card + burst + t.end };
}

/** Share a place within each team. A server win breaks a tie in stars, including a win on energy. */
export function places(stars: readonly number[], sides: readonly number[], wins: readonly number[]): number[] {
  const sums = new Map<number, { stars: number; wins: number }>();
  sides.forEach((side, i) => {
    const score = sums.get(side) ?? { stars: 0, wins: 0 };
    score.stars += stars[i]; score.wins = Math.max(score.wins, wins[i]); sums.set(side, score);
  });
  return sides.map((side) => {
    const score = sums.get(side)!;
    return 1 + [...sums.values()].filter((other) => other.stars > score.stars || other.stars === score.stars && other.wins > score.wins).length;
  });
}
