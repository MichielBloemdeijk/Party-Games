import { AROUND, LAND, PLANETS, SIZE, isOpen, wedgeOf } from "./map.ts";
import type { CardId, Content, Kind } from "./spec.ts";

/** The rules that the server, the bots and the screen all need. Nothing in here changes the board. */

/** What is in a system. These are bits, because a system can have several. */
export const BUILD = { CORE: 1, MINE: 2, FORT: 4, SHIELD: 8, GATE: 16 } as const;
/** What lies in an empty system. A wreck becomes a storm after a round. The two kinds of storms spread differently, see storms.ts. */
export const WRECK = { NONE: 0, WRECK: 1, STORM: 2, RIM: 3, /** What is left after a sun burst. It does not spread. */ EMBER: 4 } as const;
export const isStorm = (v: number) => v >= WRECK.STORM;
export const MAX_SHIP = 4;
export type Cells = { [i: number]: number };
export interface Board {
  land: Cells; lanes: Cells;
  /** 0 = nobody, otherwise the number of a seat plus 1. */
  owner: Cells;
  /** Strength of the fleet here, 0 = none. */
  ship: Cells;
  /** 1 = this fleet has moved. */
  done: Cells; build: Cells; wreck: Cells;
}
/** The advantages of an empire. */
export interface Perks { rangeBonus: number; industryDiscount: number; shieldBonus: number; raidEnergy: number; flareEnergy: number; upkeepDiscount: number; coreBonus: number }
/** What is different in a campaign, see campaign.ts. Capitals can't be taken, and improvements cost minerals. */
export interface Extra {
  /** Of whoever is planning. */
  readonly minerals: number;
  perks(owner: number): Perks;
  /** The systems of this owner are easier to take. 0 = nobody. */
  weak: number;
  /** This resource comes in double. */
  boom: Kind | "";
  /** The systems next to a Capital are safe too. */
  homes: boolean;
  /** Nebulas give science. */
  science: boolean;
  /** What a red dwarf, a nebula, a Capital and mining worlds there give. */
  dwarf: number; nebula: number; core: number; mineMinerals: number; mineScience: number;
}
export interface World {
  board: Board; content: Content;
  /** Who owned what when this round began. Everything you do starts from there. */
  start: Cells;
  /** Faction and team of an owner. Team 0 = alone. */
  cls(owner: number): string; team(owner: number): number;
  /** The direction that was swept last round plus 1, or 0. */
  lit: number;
  /** Only in a campaign. */
  extra?: Extra;
  /** Present in Burning Suns rules, even before the first burst. Only the centers have a countdown. */
  suns?: ArrayLike<number>;
  /** Systems that burn when a sun bursts, and in how many rounds. 1 = at the end of this one. */
  fire?: ReadonlyMap<number, number>;
  /** Suns that somebody cooled down. They never swell again. */
  calm?: ArrayLike<number>;
  /** Owners whose fleets fight one stronger, and whose systems are one stronger. */
  strong?: number; hard?: ReadonlySet<number>;
  /** Chances to win an otherwise equal Dreadnought clash here. From -1 means any approach to a shared target. */
  breakthroughs?: readonly { from: number; to: number; by: number; chance: number }[];
}
export type Improvement = "mine" | "shield" | "fort" | "gate";
export type Buildable = "ship1" | "ship2" | "ship3" | "ship4" | Improvement;
export const BUILDABLES: readonly Buildable[] = ["ship1", "ship2", "ship3", "ship4", "mine", "shield", "fort", "gate"];
const SUNS_SHOP: readonly Buildable[] = ["ship1", "mine", "shield"];
/** The same menu for the controls, the bots and checking orders. Larger fleets in Burning Suns come from joining. */
export const shopFor = (w: World): readonly Buildable[] => w.suns ? SUNS_SHOP : BUILDABLES;
export const BIT: Record<Improvement, number> = { mine: BUILD.MINE, shield: BUILD.SHIELD, fort: BUILD.FORT, gate: BUILD.GATE };
export const isShip = (b: Buildable) => b.startsWith("ship");
export type Order = { k: "move"; from: number; to: number } | { k: "build"; what: Buildable; at: number } | { k: "card"; id: CardId; at: number } | { k: "undo" } | { k: "end" } | { k: "open" } | { k: "sync" };

export const shipDef = (c: Content, strength: number) => { const all = Object.values(c.ships); return all[Math.min(all.length, strength) - 1]; };
const EQUAL: Omit<Perks, "upkeepDiscount" | "coreBonus"> = { rangeBonus: 0, industryDiscount: 0, shieldBonus: 0, raidEnergy: 0, flareEnergy: 0 };
/** The advantages of an owner. Without factions nobody has any. */
export const faction = (w: World, owner: number) => (w.extra && owner ? w.extra.perks(owner) : w.content.world.main.factions ? w.content.classes[w.cls(owner)] ?? Object.values(w.content.classes)[0] : EQUAL);
export const friends = (w: World, a: number, b: number) => a === b || (a > 0 && b > 0 && w.team(a) > 0 && w.team(a) === w.team(b));
/** The systems at the other end of the hyperspace lanes. */
export const linked = (b: Board, i: number): readonly number[] => LINKS[i * 64 + b.lanes[i]] ?? NONE;
const LINKS: (readonly number[])[] = Array.from({ length: SIZE * 64 }, (_, n) => AROUND[n >> 6].filter((_, k) => (n >> k) & 1)), NONE: readonly number[] = [];
/** How many improvements there are in a system, for every mix of bits. */
const USED = Array.from({ length: 32 }, (_, v) => Object.values(BIT).filter((bit) => v & bit).length);
/** Planets without an improvement. */
export function freePlanets(b: Board, i: number): number {
  return PLANETS[b.land[i]] - USED[b.build[i] & 31];
}

/** Every system connected to the Capital of its owner by lanes. Hypergates carry supplies to each other. */
export function powered(w: World, owner: number): Set<number> {
  for (let i = 0; i < SIZE; i++) if (w.board.build[i] & BUILD.CORE && w.board.owner[i] === owner) return region(w.board, i);
  return new Set();
}
/** Everything of the same owner that is connected to this system. */
export function region(b: Board, from: number): Set<number> {
  const owner = b.owner[from], on = new Set<number>(), queue: number[] = [];
  const add = (i: number) => { if (!on.has(i) && b.owner[i] === owner) { on.add(i); queue.push(i); } };
  add(from);
  let gates = false;
  for (const i of queue) {
    for (const j of linked(b, i)) add(j);
    if (b.build[i] & BUILD.GATE && !gates) { gates = true; for (let j = 0; j < SIZE; j++) if (b.build[j] & BUILD.GATE) add(j); }
  }
  return on;
}

/** Your systems that a shield or fortress here protects, and the other way around: where one can stand to protect this system. */
export function covered(w: World, i: number): readonly number[] {
  const b = w.board, reach = w.content.world.main.shieldReach, out = [i];
  for (let n = 0, from = 0; n < reach; n++) for (const end = out.length; from < end; from++) for (const j of linked(b, out[from])) if (b.owner[j] === b.owner[i] && !out.includes(j)) out.push(j);
  return out;
}
/** How well a system is protected. A fleet needs more strength than this. */
export function defence(w: World, i: number, power: Set<number>): number {
  const b = w.board, owner = b.owner[i], rules = w.content.world.main;
  if (!owner) return 0;
  let d = 0;
  for (const j of [i, ...linked(b, i)]) {
    if (b.owner[j] !== owner) continue;
    d = Math.max(d, b.ship[j]);
    if (b.build[j] & BUILD.CORE) d = Math.max(d, rules.coreDefence);
  }
  for (const j of covered(w, i)) if (b.build[j] & (BUILD.SHIELD | BUILD.FORT) && power.has(j)) d = Math.max(d, (b.build[j] & BUILD.FORT ? rules.fortDefence : rules.shieldDefence) + faction(w, owner).shieldBonus);
  if (d && w.extra?.weak === owner) d--;
  if (w.hard?.has(owner)) d++;
  return d + (d && b.land[i] === LAND.NEBULA ? rules.nebulaDefence : 0);
}
/** Why somebody is as strong as they are: the numbers behind `defence`, and what helps an attack. The screen shows them as symbols. */
export type Reason = "fleet" | "friend" | "crown" | "shield" | "fort" | "gas" | "weak" | "card" | "max";
export type Why = [what: Reason, n: number][];
export const total = (w: Why): number => w.reduce((n, [, v]) => n + v, 0);
/** The parts of `defence`. The first is the strongest thing that protects this system, and the others are added to it. */
export function reasons(w: World, i: number, power: Set<number>): Why {
  const b = w.board, owner = b.owner[i], rules = w.content.world.main;
  if (!owner) return [];
  let best: Why[number] = ["fleet", b.ship[i]];
  const more = (k: Reason, n: number) => { if (n > best[1]) best = [k, n]; };
  for (const j of [i, ...linked(b, i)]) { if (b.owner[j] !== owner) continue; if (j !== i) more("friend", b.ship[j]); if (b.build[j] & BUILD.CORE) more("crown", rules.coreDefence); }
  for (const j of covered(w, i)) if (b.build[j] & (BUILD.SHIELD | BUILD.FORT) && power.has(j)) more(b.build[j] & BUILD.FORT ? "fort" : "shield", (b.build[j] & BUILD.FORT ? rules.fortDefence : rules.shieldDefence) + faction(w, owner).shieldBonus);
  const out: Why = best[1] ? [best] : [];
  if (best[1] && w.extra?.weak === owner) out.push(["weak", -1]);
  if (w.hard?.has(owner)) out.push(["card", 1]);
  if (total(out) && b.land[i] === LAND.NEBULA && rules.nebulaDefence) out.push(["gas", rules.nebulaDefence]);
  return out;
}
/** The protection of a system without counting fleets. */
export function standing(w: World, i: number, power: ReadonlySet<number>): number {
  const b = w.board, rules = w.content.world.main;
  let d = 0;
  for (const j of [i, ...linked(b, i)]) if (b.owner[j] === b.owner[i] && b.build[j] & BUILD.CORE) d = Math.max(d, rules.coreDefence);
  for (const j of covered(w, i)) if (b.build[j] & (BUILD.SHIELD | BUILD.FORT) && power.has(j)) d = Math.max(d, b.build[j] & BUILD.FORT ? rules.fortDefence : rules.shieldDefence);
  return d;
}
/** In a campaign nobody can enter a Capital, or the systems of its owner next to it. So everybody always has a home to come back from. */
export const closed = (w: World, i: number) => !!w.extra && w.board.owner[i] > 0 && (!!(w.board.build[i] & BUILD.CORE) || (w.extra.homes && linked(w.board, i).some((j) => w.board.build[j] & BUILD.CORE && w.board.owner[j] === w.board.owner[i])));
/** The strongest fleet can break through anything. */
export const beats = (strength: number, def: number) => strength > def || strength >= MAX_SHIP;
export function shielded(w: World, i: number, power: Set<number>): boolean {
  const b = w.board;
  return covered(w, i).some((j) => b.build[j] & (BUILD.SHIELD | BUILD.FORT) && power.has(j));
}

/** Supplied systems per owner, computed once per position. `walls` is for `against`. */
export type Power = ((owner: number) => Set<number>) & { walls: Float64Array };
export function powerCache(w: World): Power {
  const all = new Map<number, Set<number>>();
  return Object.assign((o: number) => { let p = all.get(o); if (!p) all.set(o, (p = powered(w, o))); return p; }, { walls: new Float64Array(SIZE).fill(-1) });
}
/**
 * The defence of a system that is not yours, computed once per position. Your own fleets can move in the meantime, because
 * they never protect somebody else. For your own systems, or when others change too, ask `defence`.
 */
export function against(w: World, i: number, power: Power): number {
  const old = power.walls[i];
  return old >= 0 ? old : (power.walls[i] = defence(w, i, power(w.board.owner[i])));
}

/** Everywhere a fleet can go, as a map from system to the one it comes from. Without `gates` it only follows lanes. */
export function reach(w: World, from: number, power: Power, gates = true): Map<number, number> {
  const b = w.board, me = b.owner[from], s = b.ship[from], out = new Map<number, number>();
  if (!me || !s) return out;
  const range = Math.max(1, shipDef(w.content, s).range + faction(w, me).rangeBonus), hit = s + (w.strong === me ? 1 : 0), steps = new Map([[from, 0]]), queue = [from];
  for (const i of queue) {
    const n = steps.get(i)! + 1;
    if (n > range) continue;
    const next = [...linked(b, i)];
    if (gates && b.build[i] & BUILD.GATE && w.start[i] === me) for (let j = 0; j < SIZE; j++) if (b.build[j] & BUILD.GATE && (w.start[j] === me || w.content.world.main.gatesShared)) next.push(j);
    for (const j of next) {
      if (steps.has(j) || !isOpen(b.land[j])) continue;
      const o = b.owner[j];
      if (friends(w, me, o)) {
        steps.set(j, n);
        // Only what you held when the round began is safe to fly through. You can pass allies, but not stop there.
        if (friends(w, me, w.start[j])) queue.push(j);
        if (o === me && (!b.ship[j] || b.ship[j] + s <= MAX_SHIP)) out.set(j, i);
      } else if (!closed(w, j) && beats(hit, against(w, j, power))) { steps.set(j, n); out.set(j, i); }
    }
  }
  return out;
}

/** Cost of the next fleet, including strength still to buy when planning several purchases. */
export function fleetCost(w: World, owner: number, strength: number, queued = 0): number {
  const rise = w.content.world.main.fleetRise;
  let all = queued;
  if (rise) for (let i = 0; i < SIZE; i++) if (w.board.owner[i] === owner) all += w.board.ship[i];
  return Math.round(shipDef(w.content, strength).cost + rise * all);
}
export function costOf(w: World, owner: number, what: Buildable): number {
  const r = w.content.world.main;
  if (what === "shield") return Math.round(r.shieldCost);
  if (what === "fort") return Math.round(r.fortCost);
  if (isShip(what)) return fleetCost(w, owner, Number(what[4]));
  let n = 0;
  for (let i = 0; i < SIZE; i++) if (w.board.owner[i] === owner && w.board.build[i] & BIT[what as Improvement]) n++;
  if (what === "gate") return Math.round(r.gateCost + r.gateRise * n);
  return Math.max(1, Math.round((r.mineCost + r.mineRise * n) * (1 - faction(w, owner).industryDiscount)));
}

/** Mining worlds need a lane to your Capital or to another mining world, so they grow outwards from home. */
const canMine = (b: Board, i: number) => [i, ...linked(b, i)].some((j) => b.owner[j] === b.owner[i] && b.build[j] & (BUILD.CORE | BUILD.MINE));
/** A strong shield can take the planet of a normal one, and nobody needs both. */
const fits = (b: Board, i: number, what: Improvement) => !(b.build[i] & BIT[what]) && (what === "fort" && b.build[i] & BUILD.SHIELD ? true : freePlanets(b, i) > 0 && !(what === "shield" && b.build[i] & BUILD.FORT));
/** Where something can be built, ignoring its price, and for new fleets the system they are launched from. */
export function sites(w: World, owner: number, what: Buildable, power: Power): Map<number, number> {
  if (!shopFor(w).includes(what)) return new Map();
  const b = w.board, out = new Map<number, number>(), mine = power(owner), s = isShip(what) ? Number(what[4]) : 0;
  for (const i of mine) {
    if (!s) { if (w.start[i] === owner && !b.wreck[i] && fits(b, i, what as Improvement) && (what !== "mine" || canMine(b, i))) out.set(i, i); continue; }
    if (b.ship[i] + s <= MAX_SHIP) out.set(i, i);
    if (w.start[i] !== owner) continue;
    for (const j of linked(b, i)) if (!out.has(j) && !friends(w, owner, b.owner[j]) && !closed(w, j) && beats(s + (w.strong === owner ? 1 : 0), against(w, j, power))) out.set(j, i);
  }
  return out;
}

/** Joining replaces the two separate bills. Apply the same campaign discount as the treasury. */
export function fleetUpkeep(w: World, owner: number, strength: number): number {
  return strength ? shipDef(w.content, strength).upkeep * (1 - (w.extra?.perks(owner).upkeepDiscount ?? 0)) : 0;
}

export interface Budget { income: number; upkeep: number; net: number }
export function systemYield(w: World, i: number): number {
  const b = w.board, r = w.content.world.main, kind = b.land[i];
  if (b.wreck[i]) return 0;
  // In a campaign red dwarfs give minerals, and nebulas science.
  const other = w.extra && (kind === LAND.DWARF || kind === LAND.NEBULA);
  let v = other ? 0 : kind === LAND.GIANT ? r.giantYield : kind === LAND.NEBULA ? 0 : r.systemYield;
  if (w.lit > 0 && wedgeOf(i) === w.lit - 1) v += 1 + faction(w, b.owner[i]).flareEnergy;
  if (b.build[i] & BUILD.CORE) v += r.coreYield + (w.extra ? w.extra.core + w.extra.perks(b.owner[i]).coreBonus : 0);
  if (b.build[i] & BUILD.MINE && !other) v += r.mineYield;
  return w.extra?.boom === "energy" && !other ? v * 2 : v;
}
export function budget(w: World, owner: number, power: Set<number>): Budget {
  const b = w.board, r = w.content.world.main;
  let income = 0, upkeep = 0;
  for (let i = 0; i < SIZE; i++) {
    if (b.owner[i] !== owner) continue;
    if (power.has(i)) income += systemYield(w, i);
    if (b.ship[i]) upkeep += fleetUpkeep(w, owner, b.ship[i]);
    if (b.build[i] & BUILD.MINE) upkeep += r.mineUpkeep;
    if (b.build[i] & BUILD.SHIELD) upkeep += r.shieldUpkeep;
    if (b.build[i] & BUILD.FORT) upkeep += r.fortUpkeep;
    if (b.build[i] & BUILD.GATE) upkeep += r.gateUpkeep;
  }
  return { income: Math.round(income), upkeep: Math.round(upkeep), net: Math.round(income - upkeep) };
}
