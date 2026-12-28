import type { Fx, PartyState, Player } from "../schema.ts";
import { sound } from "./sounds.ts";

/** Seconds that everything stands still, then of slow motion, and until the page may show who won. */
const STOP = 0.25, SLOW = 0.7, HOLD = 1.5;
/** The last moment of a round: everything goes slow and the camera moves in on whoever decided it. Only for the eyes, the rules don't know about it. */
export class Finale {
  private t = 99;
  private phase = "";
  private last = { x: 0, y: 0, at: -9 };
  private time = 0;
  spot = { x: 0, y: 0 };

  /** Keeps where somebody went out, because that may turn out to be the last moment. */
  event(f: Fx): void { if (f.k === "out") this.last = { x: f.x, y: f.y, at: this.time }; }

  /** Returns how much time passes on screen in this frame. */
  step(state: PartyState, at: (id: string, p: Player) => { x: number; y: number }, dt: number): number {
    this.time += dt; this.t += dt;
    if (state.phase !== this.phase) {
      if (state.phase === "results" && this.phase === "playing") {
        this.t = 0; sound("whoom", 0.9);
        const first = [...state.players].find(([, p]) => p.place === 1);
        this.spot = this.time - this.last.at < 0.8 ? this.last : first?.[1].alive ? at(...first) : this.last.at > 0 ? this.last : { x: 0, y: 0 };
      } else this.t = 99;
      if (state.phase === "countdown") this.last.at = -9;
      this.phase = state.phase;
    }
    return this.t < STOP ? dt * 0.02 : this.t < SLOW ? dt * (0.22 + 0.78 * Math.max(0, this.t / SLOW - 0.6) * 2.5) : dt;
  }
  /** The order of the round has to wait for this. */
  get busy(): boolean { return this.t < HOLD; }
  /** How far the camera moves in, 0..1. It stays there until the ending is in front of it. */
  get near(): number { return this.phase === "results" && this.t < 90 ? Math.min(1, this.t * 6) : 0; }
}
