import { SIZE } from "./map.ts";
import type { Claim } from "./resolve.ts";
import type { Played } from "./schema.ts";
import type { CardId } from "./spec.ts";
import { targets } from "./suns.ts";
import { BIT, BUILD, BUILDABLES, costOf, isShip, isStorm, powerCache, reach, sites, type Improvement, type Order, type World } from "./rules.ts";

/** What an empire is planning: its own version of the galaxy. Fleets that enter another system remember where they came from. */
export interface Layers { owners: number[]; ships: number[]; builds: number[]; wrecks: number[]; done: number[] }
export interface Draft extends Layers { energy: number; from: Map<number, number>; /** Only in a campaign, where improvements cost these. */ minerals?: number; /** The card that you play. */ card?: Played | null }
/** Where a fleet flew. `fresh` is new, and went straight into a system of somebody else. `jump` came through a wormhole. */
export interface Hop { from: number; to: number; /** Its strength. */ n: number; fresh?: boolean; jump?: boolean }

export const copyDraft = (d: Draft): Draft => ({ owners: d.owners.slice(), ships: d.ships.slice(), builds: d.builds.slice(), wrecks: d.wrecks.slice(), done: d.done.slice(), energy: d.energy, from: new Map(d.from), ...(d.minerals === undefined ? {} : { minerals: d.minerals }), ...(d.card ? { card: d.card } : {}) });
const valid = (i: unknown): i is number => Number.isInteger(i) && (i as number) >= 0 && (i as number) < SIZE;

/** Adds a move or a building to a plan. `w` has to show the galaxy of this draft. Returns false, and changes nothing, when it is not allowed. */
export function addOrder(w: World, d: Draft, me: number, o: Order, before?: () => void, log?: Hop[], hand?: { cards: CardId[]; suns: ArrayLike<number> }): boolean {
  /** A fleet from `from` arrives. */
  const arrive = (from: number, to: number, strength: number, tired: boolean) => {
    if (d.owners[to] !== me) { d.owners[to] = me; d.ships[to] = d.wrecks[to] = 0; d.builds[to] &= ~BUILD.CORE; d.from.set(to, from); tired = true; }
    // Joining a fleet that has not moved yet leaves that fleet its move.
    else if (d.ships[to]) tired = false;
    // Clearing a storm in your own space pays at once, and takes the rest of the round.
    if (isStorm(d.wrecks[to])) { d.energy += Math.round(w.content.world.main.stormReward); tired = true; }
    d.wrecks[to] = 0;
    d.ships[to] += strength;
    if (tired) d.done[to] = 1;
  };
  if (o.k === "move") {
    if (!valid(o.from) || !valid(o.to) || d.owners[o.from] !== me || !d.ships[o.from] || d.done[o.from] || !reach(w, o.from, powerCache(w)).has(o.to)) return false;
    before?.();
    const strength = d.ships[o.from];
    d.ships[o.from] = 0;
    arrive(o.from, o.to, strength, true);
    log?.push({ from: o.from, to: o.to, n: strength });
    return true;
  }
  if (o.k === "card") {
    const n = w.content.nova.main;
    if (d.card || !hand?.cards.includes(o.id) || !targets(w, me, o.id, hand.suns).includes(o.at)) return false;
    before?.();
    if (o.id === "chest") d.energy += Math.round(n.chest);
    if (o.id === "volunteers") arrive(o.at, o.at, Math.round(n.volunteers), false);
    if (o.id === "wormhole") {
      let home = -1;
      for (let i = 0; i < SIZE; i++) if (d.builds[i] & BUILD.CORE && d.owners[i] === me) home = i;
      arrive(home, o.at, Math.round(n.wormhole), true);
      log?.push({ from: home, to: o.at, n: Math.round(n.wormhole), jump: true });
    }
    d.card = { id: o.id, at: o.at, by: me };
    return true;
  }
  if (o.k !== "build" || !BUILDABLES.includes(o.what) || !valid(o.at)) return false;
  const cost = costOf(w, me, o.what), rock = d.minerals !== undefined && !isShip(o.what), from = (rock ? d.minerals! : d.energy) < cost ? undefined : sites(w, me, o.what, powerCache(w)).get(o.at);
  if (from === undefined) return false;
  before?.();
  if (rock) d.minerals! -= cost; else d.energy -= cost;
  if (isShip(o.what)) { if (from !== o.at) log?.push({ from, to: o.at, n: Number(o.what[4]), fresh: true }); arrive(from, o.at, Number(o.what[4]), false); }
  else {
    d.builds[o.at] |= BIT[o.what as Improvement];
    if (o.what === "fort") d.builds[o.at] &= ~BUILD.SHIELD;
  }
  return true;
}

/** Puts everything that somebody did in their own space on the board, and returns what they claim outside it. */
export function merge(start: ArrayLike<number>, now: Layers, d: Draft, me: number): Claim[] {
  const claims: Claim[] = [];
  for (let i = 0; i < SIZE; i++) {
    if (d.owners[i] !== me) continue;
    if (start[i] !== me) { claims.push({ by: me, to: i, from: d.from.get(i)!, strength: d.ships[i] }); continue; }
    now.ships[i] = d.ships[i]; now.builds[i] = d.builds[i]; now.wrecks[i] = d.wrecks[i];
  }
  return claims;
}
