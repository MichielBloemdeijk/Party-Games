import { HEX_FLOOR, TILE } from "../../core/shared/floor.ts";
import { HEX_SIZE } from "../../core/shared/hex.ts";
import type { ModeDef } from "./spec.ts";

const { tiles: TILES } = HEX_FLOOR;
/** Tiles in a disc that is this many rings wide, counting the middle one. Also works for sizes in between. */
const inDisc = (rings: number): number => 3 * rings * (rings - 1) + 1;

/** How many steps every tile is from this one, over the floor only. -1 = you can't walk there. */
function steps(from: number, there: (i: number) => boolean, most = Infinity): Int16Array {
  const far = new Int16Array(TILES.length).fill(-1), queue = [from];
  far[from] = 0;
  for (const i of queue) if (far[i] < most) for (const n of TILES[i].neighbors) if (far[n] < 0 && there(n)) { far[n] = far[i] + 1; queue.push(n); }
  return far;
}

/** This many whole rings around a hole always stay. Two is hard, because you can fall off both sides, and that is on purpose. */
const KEEP = 2;

/** The hole in the middle of a level, when it is a real one with floor all around it. Nothing otherwise. */
function middleHole(there: (i: number) => boolean): number[] {
  const middle = TILES.findIndex((t) => t.ring === 0), gone = (i: number) => !there(i);
  if (![middle, ...TILES[middle].neighbors].every(gone)) return [];
  const far = steps(middle, gone), hole = TILES.map((_, i) => i).filter((i) => far[i] >= 0), edge = Math.max(...TILES.map((t) => t.ring));
  return hole.some((i) => TILES[i].ring === edge) ? [] : hole;
}

/**
 * The order in which a floor breaks, for any shape of level. Every level has a heart: the place with the most floor around it.
 * What is the longest walk from there goes first, so what is left always hangs together. On a disc that is ring by ring to
 * the middle. A level with a hole in the middle keeps it: whole rings break from the outside, so what is left is as wide on every side.
 */
export class Crumble {
  /** Tiles that stay longest first. */
  readonly order: number[];
  private rank = new Int16Array(TILES.length).fill(-1);
  /** Only with a hole in the middle: how many tiles there are in the first ring around it, in the first two, and so on. */
  private rings: number[] = [];
  /** How far the hole in the middle reaches from the middle of the map. 0 without one. */
  readonly hole: number = 0;

  constructor(states: readonly number[], rng: () => number) {
    const there = (i: number) => states[i] !== TILE.GONE, floor = TILES.map((_, i) => i).filter(there), hole = middleHole(there);
    if (hole.length) {
      const inside = new Set(hole), far = new Int16Array(TILES.length).fill(-1), queue = floor.filter((i) => TILES[i].neighbors.some((n) => inside.has(n)));
      this.hole = Math.max(...hole.map((i) => Math.hypot(TILES[i].x, TILES[i].y))) + HEX_SIZE * 0.87;
      for (const i of queue) far[i] = 0;
      for (const i of queue) for (const n of TILES[i].neighbors) if (far[n] < 0 && there(n)) { far[n] = far[i] + 1; queue.push(n); }
      const away = (i: number) => (far[i] < 0 ? Infinity : far[i]);
      this.order = floor.sort((a, b) => (away(a) === away(b) ? a - b : away(a) - away(b)));
      this.order.forEach((i, k) => { if (far[i] >= 0) this.rings[far[i]] = k + 1; });
      this.order.forEach((i, k) => { this.rank[i] = k; });
      return;
    }
    const room = floor.map((i) => steps(i, there, 2).reduce((n, d) => n + +(d >= 0), 0)), most = Math.max(...room);
    // The closest to the middle of the map. Several places can be just as good, and then it is a surprise.
    const out = (i: number) => Math.hypot(TILES[i].x, TILES[i].y), wide = floor.filter((_, k) => room[k] === most), nearest = Math.min(...wide.map(out)), hearts = wide.filter((i) => out(i) < nearest + 0.01);
    const heart = hearts.length > 1 ? hearts[Math.floor(rng() * hearts.length)] : hearts[0], far = steps(heart, there);
    const walk = (i: number) => (far[i] < 0 ? Infinity : far[i]), line = (i: number) => Math.hypot(TILES[i].x - TILES[heart].x, TILES[i].y - TILES[heart].y);
    this.order = floor.sort((a, b) => (walk(a) === walk(b) ? line(a) - line(b) || a - b : walk(a) - walk(b)));
    this.order.forEach((i, k) => { this.rank[i] = k; });
  }

  /** How many tiles are left this many seconds into the round. Every step takes about as much as one ring of a disc of the same size, and more stays for more players. */
  left(time: number, mode: ModeDef, players: number): number {
    const all = this.order.length;
    if (mode.crumbleAfter <= 0 || time < mode.crumbleAfter) return all;
    const taken = 1 + Math.floor((time - mode.crumbleAfter) / mode.crumbleEvery), rings = 0.5 + Math.sqrt(0.25 + (all - 1) / 3);
    const disc = (least: number) => Math.min(all, Math.max(least, Math.round(inDisc(Math.max(1, rings - taken)))));
    const enough = Math.round(mode.floorLeft * Math.max(1, players / 8));
    if (!this.rings.length) return disc(enough);
    // The same steps, but to a ring instead of a disc, and always the nearest number of whole rings.
    const stay = this.rings.filter((n, k) => n >= enough && k >= KEEP - 1), least = mode.floorLeft;
    if (!stay.length || all <= least) return all;
    const goal = stay[0] + ((all - stay[0]) * (disc(least) - least)) / (all - least);
    return stay.reduce((a, b) => (Math.abs(b - goal) <= Math.abs(a - goal) ? b : a));
  }
  /** Is this tile still there by then, as far as the breaking floor goes? */
  stays(i: number, time: number, mode: ModeDef, players: number): boolean { return this.rank[i] >= 0 && this.rank[i] < this.left(time, mode, players); }
  /** Lower is closer to the heart. */
  rankOf(i: number): number { return this.rank[i]; }
}
