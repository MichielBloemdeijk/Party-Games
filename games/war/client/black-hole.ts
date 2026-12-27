import { FINALE, canSplit, sizeOf } from "../finale.ts";
import { HOLE_ALERT } from "../spec.ts";
import type { Front } from "../schema.ts";

export interface Risk { at: number; ships: number; canSplit: boolean; exits: number[] }
export interface Warning { planets: number; fleets: Risk[] }

/** Ships already on their way can't be redirected. A fleet on an enemy planet can still leave. */
export function warning(front: Front | null, seconds: number, side: number): Warning | null {
  if (!front || front.phase !== "map" || front.pause > 0 || front.act >= front.acts || seconds < 0 || seconds > FINALE.warning) return null;
  let planets = 0;
  const fleets: Risk[] = [];
  front.nodes.forEach((v, at) => {
    if (!v.doomed || v.gone || v.home) return;
    planets++;
    const army = v.armies[side], strength = sizeOf(army);
    if (strength < 1) return;
    const exits = v.next.filter((i) => {
      const to = front.nodes[i];
      return !to.gone && !to.doomed && (!to.home || to.owner === side);
    });
    fleets.push({ at, ships: Math.round(strength), canSplit: canSplit(army), exits });
  });
  // Find the biggest fleet with a direct way out first.
  fleets.sort((a, b) => Number(!!b.exits.length) - Number(!!a.exits.length) || b.ships - a.ships);
  return planets ? { planets, fleets } : null;
}

/** One cue for the current time, even on a late join or after a skipped second. */
export class BlackHoleSound {
  private act = 0;
  private gone = 0;
  private last = Infinity;

  update(front: Front | null, seconds: number, danger: Warning | null): "alarm" | "tick" | "hole" | undefined {
    if (!front) { this.act = this.gone = 0; this.last = Infinity; return; }
    const gone = front.nodes.filter((v) => v.gone).length;
    const swallowed = this.act > 0 && gone > this.gone;
    if (front.act !== this.act) this.last = Infinity;
    this.act = front.act; this.gone = gone;
    if (swallowed) return "hole";
    if (!danger?.fleets.length || seconds <= 0) return;
    const { repeat, urgent, ticks } = HOLE_ALERT;
    const beat = seconds > repeat ? FINALE.warning : seconds > urgent ? repeat : seconds > ticks ? urgent : seconds;
    if (beat >= this.last) return;
    const first = this.last === Infinity;
    this.last = beat;
    return first || beat > ticks ? "alarm" : "tick";
  }
}
