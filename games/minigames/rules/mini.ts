import { go, type Brain } from "../bots.ts";
import { walk, type Ground, type Round, type Step } from "../move.ts";
import type { Command, PartyState, Player, Thing } from "../schema.ts";
import type { PartySim } from "../sim.ts";
import type { Content } from "../spec.ts";

/** The synced state as both sides see it. */
export type Seen = Pick<PartyState, "r" | "beat" | "clock" | "phase" | "timer" | "things" | "players">;
/** The part of a minigame that the browser runs too, to predict your own movement. */
export interface Moves { step: Step; ground(s: Seen, c: Content): Omit<Ground, "world" | "frozen"> }
export const WALK: Moves = { step: walk, ground: (s) => ({ r: s.r, edge: "wall" }) };

/** The same reach for the ghost's aiming circle and the actual push. */
export function inReach(from: Pick<Player, "x" | "y">, q: Player, range: number): boolean {
  return q.inGame && q.alive && q.shield <= 0 && Math.hypot(q.x - from.x, q.y - from.y) < range;
}

/** Give every ordering the same chance without changing the order in the room. */
export function shuffled<T>(items: Iterable<T>, rng: () => number): T[] {
  const list = [...items];
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/** The rules of one minigame. A new one is made for every round. */
export abstract class Mini {
  readonly sim: PartySim;
  constructor(sim: PartySim) { this.sim = sim; }
  get s(): PartyState { return this.sim.state; }
  get rng(): () => number { return this.sim.rng; }
  /** Seconds after which it is over, whatever happens. */
  abstract readonly limit: number;

  /** Before anybody is placed: how big it is, and what stands where. */
  abstract begin(): void;
  /** Where the n-th of `of` players starts. */
  spot(n: number, of: number): { x: number; y: number; aim?: number } {
    const a = (n / Math.max(1, of)) * Math.PI * 2 + 0.4, r = Math.max(2, this.s.r * 0.62);
    return { x: Math.cos(a) * r, y: Math.sin(a) * r };
  }
  /** After everybody is placed. */
  ready(): void {}
  /** Where somebody comes back after losing a life: far from the others, but not at the edge. */
  comeback(): { x: number; y: number } {
    let best = { x: 0, y: 0 }, most = -1;
    for (let i = 0; i < 8; i++) {
      const a = this.rng() * Math.PI * 2, r = Math.sqrt(this.rng()) * this.s.r * 0.6, at = { x: Math.cos(a) * r, y: Math.sin(a) * r };
      const free = Math.min(9, ...this.sim.up().map(([, p]) => Math.hypot(p.x - at.x, p.y - at.y)), ...this.blocks().map((s) => Math.hypot(s.x - at.x, s.y - at.y) - s.r));
      if (free > most) { most = free; best = at; }
    }
    return best;
  }
  blocks(): readonly Round[] { return []; }
  /** What one player does with the buttons. `a` and `b` are only true at the moment of pressing. */
  act(_id: string, _p: Player, _cmd: Command, _pressed: { a: boolean; b: boolean }, _dt: number): void {}
  /** Two players touch each other. */
  touch(_ida: string, _a: Player, _idb: string, _b: Player): void {}
  /** Two players who are on top of each other on screen, but not at the same height. */
  apart(a: Player, b: Player): boolean { return Math.abs(a.z - b.z) > 1.4; }
  /** What a ghost does with its button. Whoever is out should still have something to laugh about. */
  haunt(id: string, p: Player): void { this.sim.boo(id, p); }
  /** What the ghost of a computer player does. */
  haunting(_id: string, p: Player, b: Brain): void {
    const near = this.sim.up().map(([, q]) => q).sort((x, y) => Math.hypot(x.x - p.x, x.y - p.y) - Math.hypot(y.x - p.x, y.y - p.y))[0];
    if (near) { const d = Math.hypot(near.x - p.x, near.y - p.y); go(b, p, near.x, near.y, 0.6); b.a = d < this.sim.W.ghostRange * 0.7 && this.rng() < 0.15; }
  }
  /** Everything else, 60 times per second while the round is on. */
  abstract step(dt: number): void;
  /** Decides what a computer player does: change `b`. */
  abstract bot(id: string, p: Player, b: Brain, skill: number): void;
  /** Is there nothing left to play for? By default when one player is left. */
  over(): boolean { return this.sim.lastOnes(); }
  /** It ended with several people first on points: one more turn for only them? By default yes when just the clock ended it. Say no, and they share the win. */
  again(): boolean { return !this.over(); }
  /** Higher is better, and the first number counts most. By default: who stayed in longest, then lives, then score. */
  rank(id: string, p: Player): number[] { return [this.sim.outAt(id), p.lives, p.score]; }

  // ---- for the laws of core/shared/lawbook.ts
  /** How fast somebody has to be pushed to end up one unit further. 0 = laws can't push anybody here. */
  get push(): number { const W = this.sim.W; return W.decay * Math.max(0.15, W.grip) * W.push; }
  /** Is this a fair moment to move everybody around? */
  fair(): boolean { return true; }
  /** Can this player be moved now? */
  movable(_p: Player): boolean { return true; }
  /** A law put somebody somewhere else. */
  moved(_id: string, _dx: number, _dy: number): void {}

  // ---- small helpers
  *kind(kind: string): Iterable<[string, Thing]> { for (const e of this.s.things) if (e[1].kind === kind) yield e; }
}
