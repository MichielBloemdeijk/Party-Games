import { CELL, holeFrom, measure, middle, type Hole, type Point } from "./course.ts";
import { sameShape } from "./round.ts";
import type { Fx, GolfState, Player } from "./schema.ts";
import type { ModeDef } from "./spec.ts";

// Jackpot: one large field with many cups. Each is worth something, and closes once a ball is in. Then another one of its kind opens.
// The text of a field is that of a hole, with 1, 2 and 3 instead of O: a cup that is easy, one that is hard, and one for the jackpot.

/** A place on a field where a cup can open. `kind` is 0 for easy, 1 for hard and 2 for the jackpot, and `far` is the way to it from every cell. */
export interface Spot extends Point { kind: number; far: number[] }
interface Field { bare: Hole; spots: Spot[]; views: Map<string, Hole> }

/** Seconds between a cup that closes and the next one of its kind. The jackpot takes longer, so that everybody sees where it goes. */
export const OPENS = [1.2, 1.6, 4];
/** A cup doesn't open under a ball, and not right next to one either. */
const ROOM = 2.2;
/** Where the cup is when nothing is open. */
const NOWHERE: Point = { x: -999, y: -999 };

const known = new Map<string, Field | null>();
/** The field that this text is, or null for the text of a hole. */
export function fieldOf(map: string): Field | null {
  let f = known.get(map); if (f !== undefined) return f;
  const grid = map.split(/^---.*$/m)[0], marks = [...grid.matchAll(/[123]/g)];
  if (!marks.length) f = null;
  else {
    // As a hole it has one cup, and that is all that course.ts has to know.
    let first = true; const bare = { ...holeFrom(grid.replace(/[123]/g, () => (first ? ((first = false), "O") : ".")) + map.slice(grid.length)) }, rows = grid.replace(/\r/g, "").split("\n").map((l) => l.trimEnd());
    while (rows.length && !rows[0]) rows.shift();
    const spots = rows.flatMap((row, r) => [...row].flatMap((k, c): Spot[] => { if (!"123".includes(k)) return []; const i = r * bare.cols + c, own = { ...bare, far: [] as number[] }; measure(own, i); return [{ ...middle(bare, i), kind: +k - 1, far: own.far }]; }));
    bare.spots = spots; bare.cups = []; f = { bare, spots, views: new Map() };
  }
  if (known.size > 60) known.clear(); known.set(map, f); return f;
}
/**
 * The field with these cups open, one bit for each of its spots. A ball drops into any of them. `goal` is the one that somebody plays for: then the way
 * to the cup is the way to that one. Without it, it is the way to the closest one.
 */
export function openField(f: Field, open: number, goal = -1): Hole {
  const key = `${open} ${goal}`; let h = f.views.get(key); if (h) return h;
  const on = f.spots.filter((_, i) => open & (1 << i)), to = f.spots[goal] ? [f.spots[goal]] : on, cup = [...to].sort((a, b) => a.kind - b.kind)[0] ?? NOWHERE;
  h = { ...f.bare, cups: on.map(({ x, y }) => ({ x, y })), cup: { x: cup.x, y: cup.y }, far: to.length === 1 ? to[0].far : f.bare.cells.map((_, i) => Math.min(...to.map((s) => s.far[i]))) };
  sameShape(f.bare, h); if (f.views.size > 400) f.views.clear(); f.views.set(key, h); return h;
}
/** What a cup pays now. */
export const worthOf = (s: Spot, mode: ModeDef, pot: number): number => (s.kind === 2 ? pot : s.kind === 1 ? mode.hardPays : mode.easyPays);
/** How many cups of each kind are open at once. There is always at least one of its kind closed, so that the next one is somewhere else. */
export function openAtOnce(spots: readonly Spot[], people: number): number[] {
  return [0, 1, 2].map((kind) => { const all = spots.filter((s) => s.kind === kind).length; return kind === 2 ? Math.min(1, all) : Math.min(all, Math.max(1, Math.min(all - 1, people > 6 ? 4 : people > 3 ? 3 : 2))); });
}

/** Everything that only the server knows: which cups open when. What is open and what the jackpot is worth is in the state. */
export class Jackpot {
  private waiting: { kind: number; left: number; not: number }[] = [];
  /** Seconds until whoever scored plays on. */
  private back = new Map<string, number>();
  private rng: () => number; private emit: (fx: Fx) => void;
  constructor(rng: () => number, emit: (fx: Fx) => void) { this.rng = rng; this.emit = emit; }

  begin(s: GolfState, f: Field, mode: ModeDef, people: number): void {
    this.waiting = []; this.back.clear(); s.open = 0; s.pot = mode.potPays;
    openAtOnce(f.spots, people).forEach((n, kind) => { for (; n > 0; n--) this.open(s, f, mode, kind, -1, []); });
  }
  private open(s: GolfState, f: Field, mode: ModeDef, kind: number, not: number, balls: readonly Point[]): boolean {
    const free = f.spots.flatMap((q, i) => (q.kind === kind && !(s.open & (1 << i)) && balls.every((b) => Math.hypot(b.x - q.x, b.y - q.y) > ROOM) ? [i] : [])), other = free.filter((i) => i !== not), from = other.length ? other : free;
    if (!from.length) return false;
    const i = from[Math.floor(this.rng() * from.length)]; s.open |= 1 << i;
    if (balls.length) this.emit({ k: "open", id: "", x: f.spots[i].x, y: f.spots[i].y, kind, points: worthOf(f.spots[i], mode, s.pot) });
    return true;
  }
  /** One step, after everybody moved. `after` hears who plays on, and `by` says who knocked somebody. */
  step(s: GolfState, f: Field, mode: ModeDef, dt: number, by: (id: string) => string, after: (id: string) => void): void {
    const shut = new Set<number>();
    for (const [id, p] of s.players) {
      if (!p.sunk) { this.back.delete(id); p.came = 0; continue; }
      if (p.came) {
        const left = (this.back.get(id) ?? 0) - dt; this.back.set(id, left);
        // The lid lifts them out, and they play on from there.
        if (left <= 0) { p.sunk = false; p.came = 0; p.got = 0; p.bx = p.x; p.by = p.y; p.vx = p.vy = 0; this.back.delete(id); after(id); }
        continue;
      }
      if (!p.inGame) continue;
      let i = 0; f.spots.forEach((q, k) => { if (Math.hypot(q.x - p.x, q.y - p.y) < Math.hypot(f.spots[i].x - p.x, f.spots[i].y - p.y)) i = k; });
      const spot = f.spots[i], points = worthOf(spot, mode, s.pot);
      p.came = 1; p.got = Math.min(255, points); p.kos += points; p.firsts++; this.back.set(id, mode.popTime); shut.add(i);
      this.emit({ k: "scored", id, by: by(id), x: spot.x, y: spot.y, kind: spot.kind, points });
    }
    // Two balls in at the very same moment both get everything.
    for (const i of shut) if (s.open & (1 << i)) {
      const { kind } = f.spots[i]; s.open &= ~(1 << i); this.waiting.push({ kind, left: OPENS[kind], not: i });
      s.pot = kind === 2 ? mode.potPays : Math.min(mode.potMost, s.pot + mode.potGrows);
    }
    const balls = [...s.players.values()].filter((p) => p.inGame && p.alive);
    this.waiting = this.waiting.filter((w) => (w.left -= dt) > 0 || !this.open(s, f, mode, w.kind, w.not, balls));
  }
}

/** How a bot (or a simulated person) chooses: points for the time that it takes. It keeps its goal until that closes, or until it takes too long. */
export class Goal {
  private at = -1; private shots = 0; private map = "";
  private dares: number; private rng: () => number; private only: readonly number[];
  /** `dares` is how much somebody likes the hard ones: 1 is what they are really worth to somebody normal. `only` leaves other kinds alone. */
  constructor(dares: number, rng: () => number, only: readonly number[] = [0, 1, 2]) { this.dares = dares; this.rng = rng; this.only = only; }
  pick(map: string, f: Field, s: GolfState, mode: ModeDef, me: Player): number {
    if (this.map !== map || me.shots < this.shots) { this.map = map; this.at = -1; }
    if (this.at >= 0 && s.open & (1 << this.at) && me.shots - this.shots < 4) return this.at;
    let best = -1, most = -1; const cell = Math.floor(me.y / CELL) * f.bare.cols + Math.floor(me.x / CELL);
    for (const own of [true, false]) {
      f.spots.forEach((q, i) => {
        if (!(s.open & (1 << i)) || (own && !this.only.includes(q.kind))) return;
        // Who is much closer is probably there first.
        const way = Number.isFinite(q.far[cell]) ? q.far[cell] : 40, ahead = [...s.players.values()].filter((o) => o !== me && o.inGame && !o.sunk && Math.hypot(o.x - q.x, o.y - q.y) < way * 0.6).length;
        const value = (worthOf(q, mode, s.pot) * (q.kind ? this.dares : 1) * (0.6 + this.rng() * 0.8)) / ((1 + way / 11 + HARD[q.kind]) * (1 + ahead * 0.35));
        if (value > most) { most = value; best = i; }
      });
      if (best >= 0) break;
    }
    this.at = best; this.shots = me.shots; return best;
  }
}
/** How many more shots a cup of each kind takes than its way says. */
const HARD = [0, 3, 6.5];
