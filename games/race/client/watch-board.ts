import type { Player, RaceState } from "../schema.ts";
import type { Content } from "../spec.ts";
import { clockOf, gapOf, lapsOf } from "./hud/times.ts";

export const standings = (s: RaceState) => s.stage === "table" || s.phase === "results";

/** Distance covers all laps. Finished cars keep driving, so switch to official places at the flag. */
export function raceRank(p: Player, s: RaceState): number {
  if (standings(s) || s.stage === "flag") return p.place ? 1 / p.place : 0;
  return p.far;
}

export function raceLabel(p: Player, s: RaceState, content: Content): string {
  if (standings(s) && !p.place) return "Waiting";
  if (standings(s) && s.races > 1) return `${p.kos} pts`;
  if (p.came < 0) return "DNF";
  if (p.time) return clockOf(p.time);
  if (p.place > 1 && p.gap >= 0.05) return `${gapOf(p.gap)}s`;
  const laps = lapsOf(s, content);
  return laps ? `Lap ${p.lap}/${laps}` : `Lap ${p.lap}`;
}
