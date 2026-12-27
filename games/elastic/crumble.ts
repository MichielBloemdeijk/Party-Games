import { HEX_FLOOR, TILE } from "../../core/shared/floor.ts";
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

/**
 * The order in which a floor breaks, for any shape of level. Every level has a heart: the place with the most floor around it.
 * What is the longest walk from there goes first, so what is left always hangs together. On a disc that is ring by ring to
 * the middle, and a ring shrinks to a piece of itself.
 */
export class Crumble {
  /** Tiles that stay longest first. */
  readonly order: number[];
  private rank = new Int16Array(TILES.length).fill(-1);

  constructor(states: readonly number[], rng: () => number) {
    const there = (i: number) => states[i] !== TILE.GONE, floor = TILES.map((_, i) => i).filter(there);
    const room = floor.map((i) => steps(i, there, 2).reduce((n, d) => n + +(d >= 0), 0)), most = Math.max(...room);
    // The closest to the middle of the map. Several places can be just as good, and then it is a surprise.
    const out = (i: number) => Math.hypot(TILES[i].x, TILES[i].y), wide = floor.filter((_, k) => room[k] === most), nearest = Math.min(...wide.map(out)), hearts = wide.filter((i) => out(i) < nearest + 0.01);
    const heart = hearts.length > 1 ? hearts[Math.floor(rng() * hearts.length)] : hearts[0], far = steps(heart, there);
    const walk = (i: number) => (far[i] < 0 ? Infinity : far[i]), line = (i: number) => Math.hypot(TILES[i].x - TILES[heart].x, TILES[i].y - TILES[heart].y);
    this.order = floor.sort((a, b) => (walk(a) === walk(b) ? line(a) - line(b) || a - b : walk(a) - walk(b)));
    this.order.forEach((i, k) => { this.rank[i] = k; });
  }

  /** How many tiles are left this many seconds into the round. Every step takes as much as one ring of a disc of the same size, and more stays for more players. */
  left(time: number, mode: ModeDef, players: number): number {
    const all = this.order.length;
    if (mode.crumbleAfter <= 0 || time < mode.crumbleAfter) return all;
    const taken = 1 + Math.floor((time - mode.crumbleAfter) / mode.crumbleEvery), rings = 0.5 + Math.sqrt(0.25 + (all - 1) / 3);
    return Math.min(all, Math.max(Math.round(mode.floorLeft * Math.max(1, players / 8)), Math.round(inDisc(Math.max(1, rings - taken)))));
  }
  /** Is this tile still there by then, as far as the breaking floor goes? */
  stays(i: number, time: number, mode: ModeDef, players: number): boolean { return this.rank[i] >= 0 && this.rank[i] < this.left(time, mode, players); }
  /** Lower is closer to the heart. */
  rankOf(i: number): number { return this.rank[i]; }
}
