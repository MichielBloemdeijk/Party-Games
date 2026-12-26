import { AROUND, LAND, SIZE, isOpen, wedgeOf } from "./map.ts";
import type { Content } from "./spec.ts";

/** The rules that the server, the bots and the screen all need. Nothing in here changes the board. */
export const BUILD = { NONE: 0, CORE: 1, EXTRACTOR: 2, SHIELD: 3, GATE: 4 } as const;
export const MAX_SHIP = 4;
type Cells = { [i: number]: number };
export interface Board {
  land: Cells;
  /** 0 = nobody, otherwise the number of a seat plus 1. */
  owner: Cells;
  /** Strength of the ship here, 0 = none. */
  ship: Cells;
  /** 1 = this ship has moved. */
  done: Cells; build: Cells; wreck: Cells;
}
export interface World {
  board: Board; content: Content;
  /** Faction and team of an owner. Team 0 = alone. */
  cls(owner: number): string; team(owner: number): number;
  /** The direction that was swept last round plus 1, or 0. */
  lit: number;
}
export type Buildable = "ship1" | "ship2" | "ship3" | "ship4" | "extractor" | "shield" | "gate";
export const BUILDABLES: readonly Buildable[] = ["ship1", "ship2", "ship3", "ship4", "extractor", "shield", "gate"];
export type Order = { k: "move"; from: number; to: number } | { k: "build"; what: Buildable; at: number } | { k: "undo" } | { k: "end" };

export const shipDef = (c: Content, strength: number) => { const all = Object.values(c.ships); return all[Math.min(all.length, strength) - 1]; };
export const faction = (w: World, owner: number) => w.content.classes[w.cls(owner)] ?? Object.values(w.content.classes)[0];
export const friends = (w: World, a: number, b: number) => a === b || (a > 0 && b > 0 && w.team(a) > 0 && w.team(a) === w.team(b));

/** Every sector connected to the Core of its owner. Jumpgates carry power to each other. */
export function powered(w: World, owner: number): Set<number> {
  const b = w.board, on = new Set<number>(), queue: number[] = [];
  const add = (i: number) => { if (i >= 0 && !on.has(i) && b.owner[i] === owner) { on.add(i); queue.push(i); } };
  for (let i = 0; i < SIZE; i++) if (b.build[i] === BUILD.CORE) add(i);
  let gates = false;
  for (const i of queue) {
    for (const j of AROUND[i]) add(j);
    if (b.build[i] === BUILD.GATE && !gates) { gates = true; for (let j = 0; j < SIZE; j++) if (b.build[j] === BUILD.GATE) add(j); }
  }
  return on;
}

/** How well a sector is protected. A ship needs more strength than this. */
export function defence(w: World, i: number, power: Set<number>): number {
  const b = w.board, owner = b.owner[i], rules = w.content.world.main;
  if (!owner) return 0;
  let d = 0;
  for (const j of [i, ...AROUND[i]]) {
    if (j < 0 || b.owner[j] !== owner) continue;
    d = Math.max(d, b.ship[j]);
    if (b.build[j] === BUILD.CORE) d = Math.max(d, rules.coreDefence);
    if (b.build[j] === BUILD.SHIELD && power.has(j)) d = Math.max(d, rules.shieldDefence + faction(w, owner).shieldBonus);
  }
  return d + (d && b.land[i] === LAND.ASTEROIDS ? rules.asteroidDefence : 0);
}
/** The strongest ship can break through anything. */
export const beats = (strength: number, def: number) => strength > def || strength >= MAX_SHIP;
export function shielded(w: World, i: number, power: Set<number>): boolean {
  const b = w.board;
  return [i, ...AROUND[i]].some((j) => j >= 0 && b.owner[j] === b.owner[i] && b.build[j] === BUILD.SHIELD && power.has(j));
}

/** Powered sectors per owner, computed once per position. */
export type Power = (owner: number) => Set<number>;
export function powerCache(w: World): Power {
  const all = new Map<number, Set<number>>();
  return (o) => { let p = all.get(o); if (!p) all.set(o, (p = powered(w, o))); return p; };
}

/** Everywhere a ship can go, as a map from sector to the one it comes from. */
export function reach(w: World, from: number, power: Power): Map<number, number> {
  const b = w.board, me = b.owner[from], s = b.ship[from], out = new Map<number, number>();
  if (!me || !s) return out;
  const range = Math.max(1, shipDef(w.content, s).range + faction(w, me).rangeBonus), steps = new Map([[from, 0]]), queue = [from];
  for (const i of queue) {
    const n = steps.get(i)! + 1;
    if (n > range) continue;
    const next = [...AROUND[i]];
    if (b.build[i] === BUILD.GATE && b.owner[i] === me) for (let j = 0; j < SIZE; j++) if (b.build[j] === BUILD.GATE && b.owner[j] === me) next.push(j);
    for (const j of next) {
      if (j < 0 || steps.has(j) || !isOpen(b.land[j])) continue;
      const o = b.owner[j];
      if (friends(w, me, o)) {
        steps.set(j, n);
        queue.push(j);
        // You can fly through your allies, but not stop there.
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
  if (what !== "extractor") return Math.round(shipDef(w.content, Number(what[4])).cost);
  let n = 0;
  for (let i = 0; i < SIZE; i++) if (w.board.owner[i] === owner && w.board.build[i] === BUILD.EXTRACTOR) n++;
  return Math.max(1, Math.round((r.extractorCost + r.extractorRise * n) * (1 - faction(w, owner).extractorDiscount)));
}

/** Where something can be built, ignoring its price. New ships can also go straight into a sector next to yours. */
export function sites(w: World, owner: number, what: Buildable, power: Power): Set<number> {
  const b = w.board, out = new Set<number>(), mine = power(owner), s = what.startsWith("ship") ? Number(what[4]) : 0;
  for (const i of mine) {
    if (!s) { if (!b.build[i] && !b.wreck[i]) out.add(i); continue; }
    if (b.ship[i] + s <= MAX_SHIP) out.add(i);
    for (const j of AROUND[i]) if (j >= 0 && !out.has(j) && isOpen(b.land[j]) && !friends(w, owner, b.owner[j]) && beats(s, defence(w, j, power(b.owner[j])))) out.add(j);
  }
  return out;
}

export interface Budget { income: number; upkeep: number; net: number }
export function sectorYield(w: World, i: number): number {
  const b = w.board, r = w.content.world.main;
  if (b.wreck[i]) return 0;
  const lit = w.lit > 0 && wedgeOf(i) === w.lit - 1 ? 1 + faction(w, b.owner[i]).flareEnergy : 0;
  return (b.land[i] === LAND.NEBULA ? r.nebulaYield : b.land[i] === LAND.ASTEROIDS ? 0 : r.sectorYield) + lit
    + (b.build[i] === BUILD.CORE ? r.coreYield : b.build[i] === BUILD.EXTRACTOR ? r.extractorYield : 0);
}
export function budget(w: World, owner: number, power: Set<number>): Budget {
  const b = w.board, r = w.content.world.main;
  let income = 0, upkeep = 0;
  for (let i = 0; i < SIZE; i++) {
    if (b.owner[i] !== owner) continue;
    if (power.has(i)) income += sectorYield(w, i);
    if (b.ship[i]) upkeep += shipDef(w.content, b.ship[i]).upkeep;
    if (b.build[i] === BUILD.SHIELD) upkeep += r.shieldUpkeep;
    if (b.build[i] === BUILD.GATE) upkeep += r.gateUpkeep;
  }
  return { income: Math.round(income), upkeep: Math.round(upkeep), net: Math.round(income - upkeep) };
}
