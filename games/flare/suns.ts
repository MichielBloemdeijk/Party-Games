import { AROUND, LAND, SIZE, distance, isOpen } from "./map.ts";
import { BUILD, MAX_SHIP, WRECK, friends, powerCache, shielded, type World } from "./rules.ts";
import { CARDS, type CardId, type Content } from "./spec.ts";

/** The modes with burning suns: which sun swells, what a burst does, and which cards you get. */

/** The settings of a mode. Burning Suns changes purchase prices and storms. Short matches use lighter fleet upkeep. */
export function tuned(c: Content, mode: string): Content {
  if (!c.modes[mode]?.suns) return c;
  const n = c.nova.main;
  const world = { ...c.world.main, startEnergy: n.startEnergy, systemYield: n.systemYield, giantYield: n.giantYield, mineCost: n.mineCost, mineRise: n.mineRise, mineYield: n.mineYield, shieldCost: n.shieldCost, coreLoot: n.coreLoot, stormReward: n.ember, stormShare: 0, stormGrow: 0, stormRim: 0, fleetRise: n.fleetRise, wither: false };
  return { ...c, world: { main: world }, ships: Object.fromEntries(Object.entries(c.ships).map(([id, d], i) => [id, { ...d, cost: n.fleetCost * (i + 1), upkeep: Math.ceil(d.upkeep * n.upkeepScale) }])),
    levels: Object.fromEntries(Object.entries(c.levels).map(([id, l]) => [id, { ...l, rings: Math.max(4, l.rings + n.rings), voids: l.voids * n.voids, storms: 0 }])) };
}

/** The last third of a match, in which suns are bigger. */
export const isLate = (round: number, last: number) => last > 0 && round > (last * 2) / 3;
/** How far a burst at the end of this round reaches. */
export const burnReach = (c: Content, round: number, last: number) => Math.round(isLate(round, last) ? c.nova.main.lastBurn : c.nova.main.burn);
/** Everything around a sun, without the sun. */
export function around(i: number, reach: number): number[] {
  const out: number[] = [];
  for (let j = 0; j < SIZE; j++) { const d = distance(i, j); if (d && d <= reach) out.push(j); }
  return out;
}

export interface Burst { at: number; reach: number; /** Systems that lose everything. */ burnt: number[]; /** Systems that a shield or a Capital saved. */ safe: number[] }
/** What a burst would do. The Capital keeps standing, and so does everything under a shield. The sun itself is gone for good. */
export function burstOf(w: World, at: number, reach: number): Burst {
  const b = w.board, power = powerCache(w), burnt: number[] = [], safe: number[] = [];
  for (const i of around(at, reach)) {
    if (!isOpen(b.land[i])) continue;
    (b.owner[i] && (b.build[i] & BUILD.CORE || shielded(w, i, power(b.owner[i]))) ? safe : burnt).push(i);
  }
  return { at, reach, burnt, safe };
}
/** Carries it out on the board of this world. The systems around the hole get lanes to each other, so that nobody is ever locked in. */
export function burst(w: World, x: Burst): void {
  const { land, lanes, owner, ship, build, wreck } = w.board;
  for (const i of [x.at, ...x.burnt]) { owner[i] = ship[i] = build[i] = 0; wreck[i] = i === x.at ? 0 : WRECK.EMBER; }
  land[x.at] = LAND.VOID; lanes[x.at] = 0;
  AROUND[x.at].forEach((j, k) => { if (j >= 0) lanes[j] &= ~(1 << ((k + 3) % 6)); });
  // From each neighbour to the next one, over a gap if there is one next to the hole already.
  AROUND[x.at].forEach((a, k) => {
    const n = AROUND[x.at][(k + 1) % 6], d = AROUND[a]?.indexOf(n) ?? -1;
    if (a < 0 || n < 0 || d < 0 || !isOpen(land[a]) || !isOpen(land[n])) return;
    lanes[a] |= 1 << d; lanes[n] |= 1 << ((d + 3) % 6);
  });
}
/** Which systems burn, and in how many rounds, by everything that swells now. */
export function fireOf(suns: ArrayLike<number>, reach: (left: number) => number): Map<number, number> {
  const out = new Map<number, number>();
  for (let i = 0; i < SIZE; i++) if (suns[i]) for (const j of [i, ...around(i, reach(suns[i]))]) out.set(j, Math.min(out.get(j) ?? 99, suns[i]));
  return out;
}

/** Suns that may swell: not a Capital, not one that somebody cooled down, and not close to another one that swells already. */
export function lightable(w: World, suns: ArrayLike<number>, gap = 2): number[] {
  const out: number[] = [], hot: number[] = [], b = w.board;
  for (let i = 0; i < SIZE; i++) if (suns[i]) hot.push(i);
  for (let i = 0; i < SIZE; i++) if (isOpen(b.land[i]) && !w.calm?.[i] && !(b.build[i] & BUILD.CORE) && !hot.some((j) => distance(i, j) <= gap)) out.push(i);
  return out;
}
/** Picks a sun that starts to swell. Big empires heat them up, so it is usually theirs. */
export function kindle(w: World, suns: ArrayLike<number>, reach: number, greed: number, rng: () => number): number {
  const b = w.board, size = new Map<number, number>();
  for (let i = 0; i < SIZE; i++) if (b.owner[i]) size.set(b.owner[i], (size.get(b.owner[i]) ?? 0) + 1);
  const usual = [...size.values()].reduce((n, v) => n + v, 0) / Math.max(1, size.size);
  let best = -1, top = -1;
  for (const i of lightable(w, suns, reach + 2)) {
    let heat = 0;
    for (const j of [i, ...around(i, reach)]) if (b.owner[j]) heat += ((size.get(b.owner[j]) ?? 0) / usual) ** greed; else if (isOpen(b.land[j])) heat += 0.12;
    heat *= 0.6 + rng() * 0.8;
    if (heat > top) { top = heat; best = i; }
  }
  return best;
}

/** The first sun of a match: in free space, but close to as many empires as possible. Everybody sees what it does, and nobody is punished for a good first turn. */
export function firstSun(w: World, suns: ArrayLike<number>, reach: number, rng: () => number): number {
  const b = w.board; let best = -1, top = -Infinity;
  for (const i of lightable(w, suns, reach + 2)) {
    const near = new Set<number>(); let v = rng() * 2;
    for (let j = 0; j < SIZE; j++) if (isOpen(b.land[j])) { const d = distance(i, j); if (b.owner[j] && d <= reach + 2) near.add(b.owner[j]); if (d <= reach) v += b.owner[j] ? -4 : 0.5; }
    v += Math.min(3, near.size) * 3; if (v > top) { top = v; best = i; }
  }
  return best;
}
/** A sun that flickers in the final round: it may burst, or not. In `suns` it has this number instead of the rounds that are left. */
export const DOUBT = 99;

/** `behind` is 0 for the largest empire and 1 for the smallest. The smaller you are, the better your cards. Without `time` for a sun to burst nobody gets to light one. */
export function dealCards(n: number, behind: number, mercy: number, threatened: boolean, rng: () => number, time = true): CardId[] {
  const k = behind * mercy, odds: [CardId, number][] = [["chest", 1], ["volunteers", 0.8 + k * 0.4], ["overcharge", 1], ["bulwark", 0.9 - k * 0.5], ["stoke", time ? 0.5 + k * 0.6 : 0], ["cool", threatened ? 1.6 : 0], ["settlers", 0.35 + k], ["wormhole", 0.15 + k], ["pirates", behind > 0 ? 0.2 + k : 0]];
  const out: CardId[] = [];
  while (out.length < n) {
    let x = rng() * odds.reduce((s, [, v]) => s + Math.max(0, v), 0), i = 0;
    while (i < odds.length - 1 && (x -= Math.max(0, odds[i][1])) > 0) i++;
    out.push(odds[i][0]); odds.splice(i, 1);
  }
  return out;
}

/** Where a card can point, or [-1] when it does not point at anything. */
export function targets(w: World, me: number, id: CardId, suns: ArrayLike<number>): number[] {
  const at = (CARDS[id] as { at?: string }).at, b = w.board, out: number[] = [];
  if (!at) return [-1];
  if (at === "sun") return lightable(w, suns);
  for (let i = 0; i < SIZE; i++) {
    if (!isOpen(b.land[i])) continue;
    if (at === "hot" ? suns[i] > 0 : at === "own" ? b.owner[i] === me && w.start[i] === me && b.ship[i] + Math.round(w.content.nova.main.volunteers) <= MAX_SHIP : !b.owner[i] && !w.start[i]) out.push(i);
  }
  return out;
}
/** Free systems that join an empire: next to it, and not where a sun is about to burst. */
export function settle(w: World, me: number, n: number, rng: () => number): number[] {
  const b = w.board, out: number[] = [];
  for (let k = 0; k < n; k++) {
    const free: number[] = [];
    for (let i = 0; i < SIZE; i++) if (b.owner[i] === me) AROUND[i].forEach((j, d) => { if ((b.lanes[i] >> d) & 1 && !b.owner[j] && !(w.fire?.get(j)! <= 1)) free.push(j); });
    if (!free.length) break;
    // Systems that touch the empire on more sides are in the list more often.
    const at = free[Math.floor(rng() * free.length)];
    b.owner[at] = me; b.wreck[at] = 0; b.ship[at] = 0;
    out.push(at);
  }
  return out;
}
/** What the computer plays. */
export function chooseCard(w: World, me: number, hand: readonly CardId[], suns: ArrayLike<number>, reach: number, rng: () => number): { id: CardId; at: number } | null {
  const b = w.board, n = w.content.nova.main, count = (at: number, r: number, good: (o: number, i: number) => number) => [at, ...around(at, r)].reduce((v, i) => v + (isOpen(b.land[i]) ? good(b.owner[i], i) : 0), 0);
  let free = 0, border = 0, best: { id: CardId; at: number } | null = null, top = -1;
  for (let i = 0; i < SIZE; i++) if (b.owner[i] === me) AROUND[i].forEach((j, k) => { if (!((b.lanes[i] >> k) & 1)) return; if (!b.owner[j]) free++; else if (!friends(w, me, b.owner[j])) border++; });
  const size = new Map<number, number>();
  for (let i = 0; i < SIZE; i++) if (b.owner[i]) size.set(b.owner[i], (size.get(b.owner[i]) ?? 0) + 1);
  const big = Math.max(1, ...[...size].filter(([o]) => !friends(w, me, o)).map(([, v]) => v));
  const value = (id: CardId, at: number): number => {
    if (id === "chest") return n.chest;
    if (id === "pirates") return n.pirates * 1.3;
    if (id === "volunteers") return AROUND[at].reduce((v, j) => v + (j >= 0 && b.owner[j] !== me && isOpen(b.land[j]) ? (b.owner[j] ? 2.5 : 2) : 0), 12) - (w.fire?.has(at) ? 12 : 0);
    if (id === "overcharge") return Math.min(24, border * 1.6);
    if (id === "bulwark") return Math.min(15, border * 0.8);
    if (id === "settlers") return Math.min(free, n.settlers) * 8;
    if (id === "wormhole") return 8 + count(at, 1, (o, i) => (w.fire?.has(i) ? -4 : !o ? 2.5 : o === me ? -3 : 0));
    const hit = count(at, reach, (o) => (!o ? 0 : friends(w, me, o) ? -6 : 3 * ((size.get(o) ?? 0) / big) + 1));
    return id === "stoke" ? hit : -hit;
  };
  for (const id of hand) for (const at of targets(w, me, id, suns)) { const v = value(id, at) + rng() * 4; if (v > top) { top = v; best = { id, at }; } }
  return best;
}
/** A new start for an empire that lost everything, or -1 when there is no room at all. */
export function reborn(w: World, me: number, rng: () => number): number {
  const b = w.board;
  let at = -1, top = -Infinity;
  for (let i = 0; i < SIZE; i++) {
    if (!isOpen(b.land[i]) || b.build[i] & BUILD.CORE || w.fire?.has(i)) continue;
    const v = (b.owner[i] ? -20 : 0) + AROUND[i].reduce((n, j) => n + (j >= 0 && isOpen(b.land[j]) && !b.owner[j] ? 2 : 0), 0) + rng() * 3;
    if (v > top) { top = v; at = i; }
  }
  if (at < 0) return at;
  let more = 3;
  for (const i of [at, ...AROUND[at]]) if (i === at || (i >= 0 && isOpen(b.land[i]) && !b.owner[i] && more-- > 0)) { b.owner[i] = me; b.ship[i] = b.build[i] = b.wreck[i] = 0; }
  b.build[at] = BUILD.CORE; b.ship[at] = Math.round(w.content.nova.main.rebirth);
  return at;
}
