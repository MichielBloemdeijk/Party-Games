import type { PartyState, Player } from "../../schema.ts";
import type { HeroPose } from "../hero.ts";
import type { Actor } from "../stage.ts";

/** Seconds before they come, and how long the hop takes. */
const WAIT = 0.12, HOP = 0.42;
const ease = (k: number) => k * k * (3 - 2 * k);
/** Where somebody stands at the end: the first in front, the others in a bow behind. `wide` is how many fit in a row. */
export function spot(place: number, wide: number): [number, number] {
  if (place <= 1) return [0, 0];
  const i = place - 2, row = Math.floor(i / wide), k = i % wide, side = k % 2 ? 1 : -1, step = 1 + (k >> 1);
  // The next row looks between the heads of this one.
  const x = side * (0.75 + step * 0.95 - (row % 2) * 0.5); return [x, -1 - row * 1.25 - step * 0.22];
}
/** The end of a round, with a fixed place in the picture. Everybody hops there, also who was out, and looks at us. The winner jumps. */
export class Curtain {
  private t = 0; private from = new Map<string, [number, number, number]>(); private pose: HeroPose = { dt: 0, speed: 0, aim: 0, size: 1, flash: 0, body: "stand" };
  private phase = ""; private beat = 0; private last = 0;
  /** How long the last picture took, also while everything goes slow. */
  real = 0;
  /** The middle of the picture, how high it is there, and how many stand in a row. */
  constructor(public at: [number, number, number], public wide = 9, private land?: (x: number, z: number) => void) {}
  /** True in the frame in which it begins. */
  step(phase: string): boolean { const start = phase === "results" && this.phase !== "results"; if (phase !== this.phase) { this.t = 0; this.beat = 0; this.from.clear(); } this.phase = phase; const now = performance.now() / 1000; this.real = Math.min(0.1, now - this.last); this.last = now; this.t += this.real; return start; }
  get time(): number { return this.t; }
  /** Puts somebody there. Call it from `player`. */
  stand(a: Actor, p: Player, many: number, pose: HeroPose): void {
    let f = this.from.get(a.id); if (!f) this.from.set(a.id, (f = [a.x, a.z, a.y]));
    const place = p.place || many, [sx, sz] = spot(place, this.wide), x = this.at[0] + sx, z = this.at[2] + sz, k = Math.max(0, Math.min(1, (this.t - WAIT - place * 0.03) / HOP)), e = ease(k), first = p.place === 1, t = Math.max(0, this.t - WAIT - HOP - place * 0.03), o = a.hero.obj;
    // Who was out comes out of the air.
    const [fx, fy, fz] = p.alive ? f : [x, this.at[1] + 7, z];
    pose.aim = Math.PI / 2 - Math.atan2(sx, 9) * 0.6 + Math.sin(t * 2.2 + place) * (first ? 0.3 : 0.1); pose.speed = 0; pose.flash = 0; pose.lean = 0; pose.spin = 0; pose.arms = undefined;
    const beat = first ? 0.66 : 0.46 + (place % 4) * 0.05, q = (t / beat) % 1, n = Math.floor(t / beat);
    pose.body = k < 1 ? "fall" : first ? "cheer" : "stand"; if (!first && k >= 1) pose.arms = "up"; if (first && k >= 1 && n % 4 === 3) pose.spin = q * Math.PI * 2;
    if (first && n > this.beat && k >= 1) { this.beat = n; this.land?.(x, z); }
    o.visible = p.alive || k > 0; o.rotation.set(0, 0, 0); o.position.set(fx + (x - fx) * e, fy + (this.at[1] - fy) * e + Math.sin(k * Math.PI) * (p.alive ? 1.6 : 0) + (k < 1 ? 0 : 4 * q * (1 - q) * (first ? 0.62 : 0.14)), fz + (z - fz) * e);
    a.x = o.position.x; a.y = o.position.z; a.z = o.position.y;
  }
  /** And the ones who were out. Call it from `update`, after everybody else was drawn. */
  others(state: PartyState, actor: (id: string) => Actor | undefined, dt: number, size: number): void {
    if (state.phase !== "results") return;
    const many = this.many(state), pose = this.pose; for (const [id, p] of state.players) { const a = actor(id); if (!a || p.alive || !p.inGame || a.gone) continue; pose.dt = dt; pose.size = size; this.stand(a, p, many, pose); a.hero.pose(pose); }
  }
  many(state: PartyState): number { let n = 0; for (const p of state.players.values()) if (p.inGame) n++; return n; }
}
