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

/** How many tiles there are from one to the other in a straight line. */
function apart(a: number, b: number): number {
  const q = TILES[a].q - TILES[b].q, r = TILES[a].r - TILES[b].r;
  return Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
}
/** In which ring around this tile every other tile is. When you can only walk there through a wider ring it counts as that one, so whole rings always hang together. -1 = you can't walk there. */
function ringsAround(heart: number, there: (i: number) => boolean): Int16Array {
  const ring = new Int16Array(TILES.length).fill(-1), next: number[][] = [[heart]];
  ring[heart] = 0;
  for (let k = 0; k < next.length; k++) for (const i of next[k] ?? []) for (const n of TILES[i].neighbors) if (ring[n] < 0 && there(n)) { ring[n] = Math.max(k, apart(n, heart)); (next[ring[n]] ??= []).push(n); }
  return ring;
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
 * Whole rings around it break, from the outside, and what is left always hangs together. Every level stays itself until the end:
 * a disc stays round, a level with a hole in the middle stays a ring, and one with gaps keeps some of them.
 */
export class Crumble {
  /** Tiles that stay longest first. */
  readonly order: number[];
  private rank = new Int16Array(TILES.length).fill(-1);
  /** How many tiles there are in the first ring around the heart or the hole, in the first two, and so on. */
  private rings: number[] = [];
  /** This many rings stay at least, so that you can still see which level it is. */
  private keep = KEEP;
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
    const heart = hearts.length > 1 ? hearts[Math.floor(rng() * hearts.length)] : hearts[0], ring = ringsAround(heart, there);
    const away = (i: number) => (ring[i] < 0 ? Infinity : ring[i]), line = (i: number) => Math.hypot(TILES[i].x - TILES[heart].x, TILES[i].y - TILES[heart].y);
    this.order = floor.sort((a, b) => (away(a) === away(b) ? line(a) - line(b) || a - b : away(a) - away(b)));
    this.order.forEach((i, k) => { this.rank[i] = k; if (ring[i] >= 0) this.rings[ring[i]] = k + 1; });
    for (let k = 0; k < this.rings.length; k++) this.rings[k] ??= this.rings[k - 1];
    // A level with gaps stops one ring after the first gap, so that petals stay petals and ruins stay ruins.
    const gap = this.rings.findIndex((n, k) => n < inDisc(k + 1));
    this.keep = gap < 0 ? 1 : Math.min(gap + 2, this.rings.length);
  }

  /** How many tiles are left this many seconds into the round. Always whole rings, and every step takes about one ring of a disc of the same size. More stays for more players. */
  left(time: number, mode: ModeDef, players: number): number {
    const all = this.order.length, least = mode.floorLeft;
    if (mode.crumbleAfter <= 0 || time < mode.crumbleAfter) return all;
    const enough = least * Math.max(1, players / 8), stay = this.rings.filter((n, k) => n >= Math.round(enough) && k >= this.keep - 1);
    if (!stay.length || all <= least) return all;
    const taken = 1 + Math.floor((time - mode.crumbleAfter) / mode.crumbleEvery), rings = 0.5 + Math.sqrt(0.25 + (all - 1) / 3);
    const disc = Math.min(all, Math.max(least, Math.round(inDisc(Math.max(1, rings - taken)))));
    const goal = stay[0] + ((all - stay[0]) * (disc - least)) / (all - least);
    return stay.reduce((a, b) => (Math.abs(b - goal) <= Math.abs(a - goal) ? b : a));
  }
  /** Is this tile still there by then, as far as the breaking floor goes? */
  stays(i: number, time: number, mode: ModeDef, players: number): boolean { return this.rank[i] >= 0 && this.rank[i] < this.left(time, mode, players); }
  /** Lower is closer to the heart. */
  rankOf(i: number): number { return this.rank[i]; }
}
