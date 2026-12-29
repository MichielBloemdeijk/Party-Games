import type { PartyState, Player } from "../../schema.ts";
import type { HeroPose } from "../hero.ts";
import type { Actor, Shot } from "../stage.ts";
import type { Framing } from "./frame.ts";
import { Wipe, type WipeStyle } from "./wipe.ts";

/** Seconds that the last moment stays, with the camera on whoever won it, then how long the wipe needs to close, and to open. */
const LOOK = 0.62, CLOSE = 0.24, OPEN = 0.42, SET = LOOK + CLOSE;
/** Where somebody stands at the end: the first in front, the others in a bow behind. `wide` is how many fit in a row. */
export function spot(place: number, wide: number): [number, number] {
  if (place <= 1) return [0, 0];
  const i = place - 2, row = Math.floor(i / wide), k = i % wide, side = k % 2 ? 1 : -1, step = 1 + (k >> 1);
  // The next row looks between the heads of this one.
  const x = side * (0.75 + step * 0.95 - (row % 2) * 0.5); return [x, -1 - row * 1.25 - step * 0.22];
}
/**
 * The end of a round. First the last moment, slowly and from close by. Then something of this minigame wipes over the picture, and
 * behind it everybody is in their place already, also who was out. They look at us, and the winner jumps.
 */
export class Curtain {
  private t = 0; private pose: HeroPose = { dt: 0, speed: 0, aim: 0, size: 1, flash: 0, body: "stand" };
  private phase = ""; private beat = 0; private last = 0;
  /** How long the last picture took, also while everything goes slow. */
  real = 0;
  readonly wipe: Wipe; private cut = true;
  /** The middle of the picture, how high it is there, and how many stand in a row. Put `wipe.obj` in the root. */
  constructor(style: WipeStyle, public at: [number, number, number], public wide = 9, private land?: (x: number, z: number) => void) { this.wipe = new Wipe(style); }
  /** Call it first in `update`. True in the frame in which everybody is in their place, and nobody sees it yet. */
  step(phase: string): boolean {
    const was = this.set; if (phase !== this.phase) { this.t = 0; this.beat = 0; this.cut = true;
      // Nothing that floated up in the round hangs over its end.
      if (phase === "results") for (const e of document.querySelectorAll<HTMLElement>("#plates .say")) e.style.display = "none";
      // And no arrows to people outside the picture: this is about the winner.
      for (const e of document.querySelectorAll<HTMLElement>(".gh-far")) e.style.visibility = phase === "results" ? "hidden" : ""; } this.phase = phase; const now = performance.now() / 1000; this.real = Math.min(0.1, now - this.last); this.last = now; // The camera that moves in is enough, a white picture on top of that only hides what happened.
    if (phase === "results") { this.t += this.real; if (this.t < 0.3) document.getElementById("gh")?.classList.remove("flash"); }
    this.wipe.set(this.phase !== "results" ? 0 : this.t < SET ? Math.max(0, (this.t - LOOK) / CLOSE) : 1 + Math.max(0, (this.t - SET - 0.06) / OPEN)); return this.set && !was;
  }
  /** Is everybody in their place? Until then the round is still in the picture. */
  get set(): boolean { return this.phase === "results" && this.t >= SET; }
  /** Seconds that they stand there. */
  get time(): number { return Math.max(0, this.t - SET); }
  /** The page moves the camera in by almost a third at the end, whatever a stage says. Here that is taken off again, so that the picture is what it should be. */
  private exact(s: Shot): Shot { if (!("from" in s)) return s; const k = 0.3 * Math.min(1, this.t * 6), { from: f, to } = s, back = (i: number) => (f[i] - k * to[i]) / (1 - k); return { from: [back(0), back(1), back(2)], to }; }
  /** The camera at the end: from where it was it goes to `who`, and behind the wipe to `last`. */
  shot(...a: Parameters<Curtain["path"]>): Shot { return this.exact(this.path(...a)); }
  private path(frame: Framing, was: Shot | null, who: [number, number, number] | null, last: [[number, number, number], [number, number, number]]): Shot {
    if (!this.set) {
      if (!was || !("from" in was)) return frame.go(...last, 7);
      const { from: f, to } = was, t = to.map((v, i) => (who ? v + (who[i] - v) * (i === 1 ? 0.85 : 1) : v)), d = Math.min(0.5, 8 / Math.hypot(...f.map((v, i) => v - to[i])));
      return who ? frame.go([t[0] + (f[0] - to[0]) * d, t[1] + (f[1] - to[1]) * d, t[2] + (f[2] - to[2]) * d], [t[0], t[1], t[2]], 7) : was;
    }
    if (this.cut) { this.cut = false; frame.cut(); }
    // It keeps moving a little: closer, slowly.
    const [f, to] = last, k = 1 - Math.min(1, this.time / 5) * 0.06; return frame.go([to[0] + (f[0] - to[0]) * k, to[1] + (f[1] - to[1]) * k, to[2] + (f[2] - to[2]) * k], to, 7);
  }
  /** Puts somebody there. Call it from `player`, and go on with your own pose when it says no. */
  stand(a: Actor, p: Player, many: number, pose: HeroPose): boolean {
    if (!this.set) return false;
    const place = p.place || many, [sx, sz] = spot(place, this.wide), x = this.at[0] + sx, z = this.at[2] + sz, first = p.place === 1, t = this.time + place * 0.05, o = a.hero.obj;
    pose.aim = Math.PI / 2 - Math.atan2(sx, 9) * 0.6 + Math.sin(t * 2.2 + place) * (first ? 0.3 : 0.1); pose.speed = 0; pose.flash = 0; pose.lean = 0; pose.spin = 0;
    const beat = first ? 0.66 : 0.46 + (place % 4) * 0.05, q = (t / beat) % 1, n = Math.floor(t / beat);
    pose.body = first ? "cheer" : "stand"; pose.arms = first ? undefined : "up"; if (first && n % 4 === 3) pose.spin = q * Math.PI * 2;
    pose.expression = first ? (n % 4 < 2 ? "victory" : "joy") : this.time < 1 && place > 2 ? "sad" : "joy";
    if (first && n > this.beat) { this.beat = n; this.land?.(x, z); }
    o.visible = true; o.rotation.set(0, 0, 0); o.position.set(x, this.at[1] + 4 * q * (1 - q) * (first ? 0.62 : 0.14), z); a.x = x; a.y = z; a.z = o.position.y; return true;
  }
  /** And the ones who were out. Call it from `update`, after everybody else was drawn. */
  others(state: PartyState, actor: (id: string) => Actor | undefined, dt: number, size: number): void {
    if (!this.set) return;
    const many = this.many(state), pose = this.pose; for (const [id, p] of state.players) { const a = actor(id); if (!a || p.alive || !p.inGame || a.gone) continue; pose.dt = dt; pose.size = size; this.stand(a, p, many, pose); a.hero.pose(pose); }
  }
  many(state: PartyState): number { let n = 0; for (const p of state.players.values()) if (p.inGame) n++; return n; }
}
