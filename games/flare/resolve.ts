import { SIZE } from "./map.ts";
import { BUILD, MAX_SHIP, beats, closed, defence, faction, isStorm, powerCache, reasons, region, type Why, type World } from "./rules.ts";
import type { Fx } from "./schema.ts";

/** A fleet that wants to enter a system that is not yours. */
export interface Claim { by: number; to: number; from: number; strength: number }
/** What became of a fleet: what is left of it, and whether it got what it wanted. */
export interface Fate { left: number; won: boolean; breakthrough?: boolean; /** What protected the system at the moment that decided it. */ wall?: Why }
export interface Outcome {
  fates: Map<Claim, Fate>;
  /** Energy won, by owner. */
  gains: Map<number, number>;
  /** Empires that lost their Capital, and who took it. See relocate(). */
  fallen: Map<number, number>;
  fx: Fx[];
  /** Unresolved Dreadnought clashes, to mark for the next round. */
  ties: Claim[][];
  /** Dreadnought clashes that luck decided. */
  broken: { won: Claim; tied: Claim[] }[];
}

/** What a game decided, by owner: who fights one stronger, and in which order everybody came (0 = best), which breaks ties. */
export interface Edge { strong(owner: number): boolean; rank(owner: number): number; /** Strength only counts for whoever attacks. */ attack?: boolean }

/** The lane or the system where fleets meet. */
export const placeOf = (c: { from: number; to: number }, lane: boolean): string => (lane ? `${Math.min(c.from, c.to)}/${Math.max(c.from, c.to)}` : String(c.to));

/**
 * Carries out everybody's claims at once. `w.board` already holds what everybody did inside their own space.
 * Nothing here depends on the order of the claims, so it never matters who was faster:
 * - Several fleets want the same system: the strongest gets it. Equally strong ones block and damage each other.
 * - Two fleets swap places head-on: only the stronger one gets through.
 * - A second tie between the same Dreadnoughts at the same lane or system is decided by `luck`, a number from 0 to 1 for that place.
 *   Without it, or at a first tie, nobody wins.
 * - The protection counts as it is after everybody has moved. If it holds, the fleet goes back.
 * - A fleet that has to go back is lost when its own system was taken meanwhile.
 */
export function resolve(w: World, claims: readonly Claim[], edge?: Edge, luck?: (place: string) => number): Outcome {
  const b = w.board, gains = new Map<number, number>(), fallen = new Map<number, number>(), fx: Fx[] = [], fates = new Map<Claim, Fate>(), back = new Set<Claim>(), hurt = new Set<Claim>();
  const gain = (o: number, n: number) => gains.set(o, (gains.get(o) ?? 0) + Math.round(n));

  /** How strong a fleet fights. What is left of it afterwards goes by its real strength. */
  const force = (c: Claim) => (edge ? c.strength + (edge.strong(c.by) ? 1 : 0) - edge.rank(c.by) / 1000 : c.strength), plus = (o: number) => (edge && o && edge.strong(o) ? 1 : 0), wall = (o: number) => (edge?.attack ? 0 : plus(o));

  const ties: Claim[][] = [], broken: Outcome["broken"] = [], through = new Set<Claim>();
  const draw = (tied: Claim[], lane: boolean, luck: (place: string) => number): Claim | undefined => {
    const list = [...tied].sort((a, b) => a.by - b.by), marks = list.map((c) => w.breakthroughs?.find((p) => p.by === c.by && p.to === c.to && p.from === (lane ? c.from : -1))?.chance ?? 0);
    const all = marks.reduce((n, x) => n + x, 0), none = w.content.world.main.tieDraw;
    if (!all) return;
    // When one of three stays away, the others share that chance. The draw is in the middle: evenly spread numbers then give a loss, a draw and a win.
    let u = luck(placeOf(tied[0], lane));
    const share = marks.map((x) => (x / all) * (1 - none));
    if (u < share[0]) return list[0];
    if ((u -= share[0]) < none) return;
    u -= none;
    for (let i = 1; i < list.length; i++) { if (u < share[i]) return list[i]; u -= share[i]; }
  };
  // Rank and Overcharge have already counted. A shared target and a head-on clash are separate decisions.
  const breakTie = (tied: Claim[], lane: boolean) => {
    if (!tied.every((c) => c.strength === MAX_SHIP)) return;
    const winner = luck && draw(tied, lane, luck);
    if (winner) { through.add(winner); broken.push({ won: winner, tied }); }
    else ties.push(tied);
    return winner;
  };
  for (const a of claims) for (const c of claims) {
    if (a.to !== c.from || a.from !== c.to || a.by >= c.by) continue;
    const winner = force(a) > force(c) ? a : force(c) > force(a) ? c : breakTie([a, c], true);
    for (const fleet of [a, c]) if (fleet !== winner) {
      back.add(fleet);
      if (!winner) hurt.add(fleet);
      fx.push({ k: "clash", at: fleet.to });
    }
  }
  const wanted = new Map<number, Claim[]>();
  for (const c of claims) if (!back.has(c)) wanted.set(c.to, [...(wanted.get(c.to) ?? []), c]);
  let open: Claim[] = [];
  for (const [at, list] of wanted) {
    const top = Math.max(...list.map(force)), best = list.filter((c) => force(c) === top);
    const winner = best.length === 1 ? best[0] : breakTie(best, false);
    for (const c of list) if (c !== winner) back.add(c);
    if (!winner) for (const c of best) hurt.add(c);
    if (list.length > 1) fx.push({ k: "clash", at });
    if (winner) open.push(winner);
  }

  // Taking a system can weaken the ones around it, so look again until nothing changes. Shields keep their power until the round is over.
  const power = powerCache(w);
  for (const c of claims) power(b.owner[c.to]);
  for (;;) {
    const won = open.filter((c) => {
      const o = b.owner[c.to], d = defence(w, c.to, power(o));
      if (closed(w, c.to)) return false;
      // Against somebody who fights stronger, even the strongest fleet needs to be stronger too.
      return wall(o) > plus(c.by) ? c.strength > d + 1 : beats(c.strength + plus(c.by) - wall(o), d);
    });
    if (!won.length) break;
    const walls = new Map(won.map((c) => [c, reasons(w, c.to, power(b.owner[c.to]))]));
    open = open.filter((c) => !won.includes(c));
    for (const c of won) {
      fates.set(c, { left: c.strength, won: true, wall: walls.get(c), breakthrough: through.has(c) });
      const old = b.owner[c.to];
      if (old) { gain(c.by, faction(w, c.by).raidEnergy); fx.push({ k: "take", at: c.to, by: c.by, lost: b.ship[c.to] }); }
      if (old && b.build[c.to] & BUILD.CORE) fallen.set(old, c.by);
      if (isStorm(b.wreck[c.to])) { gain(c.by, w.content.world.main.stormReward); fx.push({ k: "salvage", at: c.to }); }
      b.wreck[c.to] = 0;
      b.owner[c.to] = c.by;
      b.ship[c.to] = c.strength;
      // Improvements stay on their planets and work for the new owner.
      b.build[c.to] &= ~(BUILD.CORE | (old && w.content.world.main.shieldsFall ? BUILD.SHIELD | BUILD.FORT : 0));
    }
  }
  const held = new Map(open.map((c) => [c, reasons(w, c.to, power(b.owner[c.to]))]));
  for (const c of open) { back.add(c); fx.push({ k: "clash", at: c.to }); }

  // Strongest first, and then in a fixed order, so that this does not depend on the list either.
  for (const c of [...back].sort((x, y) => y.strength - x.strength || x.to - y.to)) {
    // The smallest fleets get away unharmed.
    const left = Math.max(1, c.strength - (hurt.has(c) ? 1 : 0)), home = b.owner[c.from] === c.by && b.ship[c.from] + left <= MAX_SHIP;
    if (home) b.ship[c.from] += left;
    fates.set(c, { left: home ? left : 0, won: false, wall: held.get(c) });
    fx.push(home ? { k: "bounce", from: c.to, to: c.from, by: c.by } : { k: "wreck", at: c.from });
  }
  return { gains, fallen, fx, fates, ties, broken };
}

/**
 * Gives an empire that lost its Capital a new one, in a random empty system of the largest part that is still connected.
 * Without two connected systems the empire is over, and everything it had left is abandoned. Returns the new place, or -1.
 */
export function relocate(w: World, owner: number, rng: () => number): number {
  const b = w.board, seen = new Set<number>();
  let best: number[] = [];
  for (let i = 0; i < SIZE; i++) {
    if (b.owner[i] !== owner || seen.has(i)) continue;
    const part = [...region(b, i)];
    for (const j of part) seen.add(j);
    if (part.length > best.length) best = part;
  }
  if (best.length < 2) {
    for (const i of seen) { b.wreck[i] = b.ship[i] ? 1 : b.wreck[i]; b.owner[i] = b.ship[i] = b.build[i] = 0; }
    return -1;
  }
  const free = best.filter((i) => !b.ship[i] && !b.build[i] && !b.wreck[i]), cool = free.filter((i) => !w.fire?.has(i)), from = (cool.length ? cool : free.length ? free : best).sort((x, y) => x - y), at = from[Math.floor(rng() * from.length)];
  b.wreck[at] = 0;
  b.build[at] |= BUILD.CORE;
  return at;
}
