import { AROUND, LAND, PLANETS, SIZE, isOpen, wedgeOf } from "./map.ts";
import type { Content } from "./spec.ts";

/** The rules that the server, the bots and the screen all need. Nothing in here changes the board. */

/** What is in a system. These are bits, because a system can have several. */
export const BUILD = { CORE: 1, MINE: 2, TRADE: 4, SHIELD: 8, GATE: 16 } as const;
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
export interface World {
  board: Board; content: Content;
  /** Who owned what when this round began. Everything you do starts from there. */
  start: Cells;
  /** Faction and team of an owner. Team 0 = alone. */
  cls(owner: number): string; team(owner: number): number;
  /** The direction that was swept last round plus 1, or 0. */
  lit: number;
}
export type Improvement = "mine" | "trade" | "shield" | "gate";
export type Buildable = "ship1" | "ship2" | "ship3" | "ship4" | Improvement;
export const BUILDABLES: readonly Buildable[] = ["ship1", "ship2", "ship3", "ship4", "mine", "trade", "shield", "gate"];
export const BIT: Record<Improvement, number> = { mine: BUILD.MINE, trade: BUILD.TRADE, shield: BUILD.SHIELD, gate: BUILD.GATE };
export const isShip = (b: Buildable) => b.startsWith("ship");
export type Order = { k: "move"; from: number; to: number } | { k: "build"; what: Buildable; at: number } | { k: "undo" } | { k: "end" } | { k: "open" } | { k: "sync" };

export const shipDef = (c: Content, strength: number) => { const all = Object.values(c.ships); return all[Math.min(all.length, strength) - 1]; };
export const faction = (w: World, owner: number) => w.content.classes[w.cls(owner)] ?? Object.values(w.content.classes)[0];
export const friends = (w: World, a: number, b: number) => a === b || (a > 0 && b > 0 && w.team(a) > 0 && w.team(a) === w.team(b));
/** The systems at the other end of the hyperspace lanes. */
export const linked = (b: Board, i: number): number[] => AROUND[i].filter((_, k) => (b.lanes[i] >> k) & 1);
/** Planets without an improvement. */
export function freePlanets(b: Board, i: number): number {
  let used = 0;
  for (const bit of Object.values(BIT)) if (b.build[i] & bit) used++;
  return PLANETS[b.land[i]] - used;
}

/** Every system connected to the Capital of its owner by lanes. Hypergates carry supplies to each other. */
export function powered(w: World, owner: number): Set<number> {
  const b = w.board, on = new Set<number>(), queue: number[] = [];
  const add = (i: number) => { if (!on.has(i) && b.owner[i] === owner) { on.add(i); queue.push(i); } };
  for (let i = 0; i < SIZE; i++) if (b.build[i] & BUILD.CORE) add(i);
  let gates = false;
  for (const i of queue) {
    for (const j of linked(b, i)) add(j);
    if (b.build[i] & BUILD.GATE && !gates) { gates = true; for (let j = 0; j < SIZE; j++) if (b.build[j] & BUILD.GATE) add(j); }
  }
  return on;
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
    if (b.build[j] & BUILD.SHIELD && power.has(j)) d = Math.max(d, rules.shieldDefence + faction(w, owner).shieldBonus);
  }
  return d + (d && b.land[i] === LAND.NEBULA ? rules.nebulaDefence : 0);
}
/** The strongest fleet can break through anything. */
export const beats = (strength: number, def: number) => strength > def || strength >= MAX_SHIP;
export function shielded(w: World, i: number, power: Set<number>): boolean {
  const b = w.board;
  return [i, ...linked(b, i)].some((j) => b.owner[j] === b.owner[i] && b.build[j] & BUILD.SHIELD && power.has(j));
}

/** Supplied systems per owner, computed once per position. */
export type Power = (owner: number) => Set<number>;
export function powerCache(w: World): Power {
  const all = new Map<number, Set<number>>();
  return (o) => { let p = all.get(o); if (!p) all.set(o, (p = powered(w, o))); return p; };
}

/** Everywhere a fleet can go, as a map from system to the one it comes from. */
export function reach(w: World, from: number, power: Power): Map<number, number> {
  const b = w.board, me = b.owner[from], s = b.ship[from], out = new Map<number, number>();
  if (!me || !s) return out;
  const range = Math.max(1, shipDef(w.content, s).range + faction(w, me).rangeBonus), steps = new Map([[from, 0]]), queue = [from];
  for (const i of queue) {
    const n = steps.get(i)! + 1;
    if (n > range) continue;
    const next = linked(b, i);
    if (b.build[i] & BUILD.GATE && w.start[i] === me) for (let j = 0; j < SIZE; j++) if (b.build[j] & BUILD.GATE && w.start[j] === me) next.push(j);
    for (const j of next) {
      if (steps.has(j) || !isOpen(b.land[j])) continue;
      const o = b.owner[j];
      if (friends(w, me, o)) {
        steps.set(j, n);
        // Only what you held when the round began is safe to fly through. You can pass allies, but not stop there.
        if (friends(w, me, w.start[j])) queue.push(j);
        if (o === me && (!b.ship[j] || b.ship[j] + s <= MAX_SHIP)) out.set(j, i);
      } else if (beats(s, defence(w, j, power(o)))) { steps.set(j, n); out.set(j, i); }
    }
  }
  return out;
}

export function costOf(w: World, owner: number, what: Buildable): number {
  const r = w.content.world.main;
  if (what === "shield") return Math.round(r.shieldCost);
  if (what === "gate") return Math.round(r.gateCost);
  if (what !== "mine" && what !== "trade") return Math.round(shipDef(w.content, Number(what[4])).cost);
  let n = 0;
  for (let i = 0; i < SIZE; i++) if (w.board.owner[i] === owner && w.board.build[i] & BIT[what]) n++;
  return Math.max(1, Math.round((what === "mine" ? r.mineCost + r.mineRise * n : r.tradeCost + r.tradeRise * n) * (1 - faction(w, owner).industryDiscount)));
}

/** Where something can be built, ignoring its price, and for new fleets the system they are launched from. */
export function sites(w: World, owner: number, what: Buildable, power: Power): Map<number, number> {
  const b = w.board, out = new Map<number, number>(), mine = power(owner), s = isShip(what) ? Number(what[4]) : 0;
  for (const i of mine) {
    if (!s) { if (w.start[i] === owner && !b.wreck[i] && !(b.build[i] & BIT[what as Improvement]) && freePlanets(b, i) > 0) out.set(i, i); continue; }
    if (b.ship[i] + s <= MAX_SHIP) out.set(i, i);
    if (w.start[i] !== owner) continue;
    for (const j of linked(b, i)) if (!out.has(j) && !friends(w, owner, b.owner[j]) && beats(s, defence(w, j, power(b.owner[j])))) out.set(j, i);
  }
  return out;
}

export interface Budget { income: number; upkeep: number; net: number }
export function systemYield(w: World, i: number, power: Set<number>): number {
  const b = w.board, r = w.content.world.main, kind = b.land[i];
  if (b.wreck[i]) return 0;
  let v = kind === LAND.GIANT ? r.giantYield : kind === LAND.NEBULA ? 0 : r.systemYield;
  if (w.lit > 0 && wedgeOf(i) === w.lit - 1) v += 1 + faction(w, b.owner[i]).flareEnergy;
  if (b.build[i] & BUILD.CORE) v += r.coreYield;
  if (b.build[i] & BUILD.MINE) v += r.mineYield;
  if (b.build[i] & BUILD.TRADE) v += r.tradeYield * linked(b, i).filter((j) => b.owner[j] === b.owner[i] && power.has(j)).length;
  return v;
}
export function budget(w: World, owner: number, power: Set<number>): Budget {
  const b = w.board, r = w.content.world.main;
  let income = 0, upkeep = 0;
  for (let i = 0; i < SIZE; i++) {
    if (b.owner[i] !== owner) continue;
    if (power.has(i)) income += systemYield(w, i, power);
    if (b.ship[i]) upkeep += shipDef(w.content, b.ship[i]).upkeep;
    if (b.build[i] & BUILD.SHIELD) upkeep += r.shieldUpkeep;
    if (b.build[i] & BUILD.GATE) upkeep += r.gateUpkeep;
  }
  return { income: Math.round(income), upkeep: Math.round(upkeep), net: Math.round(income - upkeep) };
}
