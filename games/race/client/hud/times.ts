import type { RaceState } from "../../schema.ts";
import type { Content } from "../../spec.ts";

/** Zero means there is no final lap. The track still has its usual lap count in Free Driving. */
export const lapsOf = (s: RaceState, content: Content): number => content.modes[s.mode]?.winBy === "none" ? 0 : s.laps;

/** Only a finish replaces the usual lap notice. */
export function showLap(s: RaceState, content: Content, lap: number): boolean {
  const laps = lapsOf(s, content);
  return !laps || lap < laps;
}

/** The live clock shows tenths. Round the whole time first so 59.999 becomes 1:00.00. */
export function clockOf(t: number, live = false): string {
  const scale = live ? 10 : 100, ticks = Math.round(t * scale), minutes = Math.floor(ticks / (60 * scale));
  const seconds = ((ticks % (60 * scale)) / scale).toFixed(live ? 1 : 2);
  return live || minutes ? `${minutes}:${seconds.padStart(live ? 4 : 5, "0")}` : seconds;
}
/** 0.4, and 12 from ten seconds on. */
export const secondsOf = (t: number): string => t.toFixed(t < 9.95 ? 1 : 0);
export const gapOf = (t: number): string => `+${secondsOf(t)}`;
/** After the finish every hundredth counts. */
export const exactGap = (t: number): string => `+${t.toFixed(t < 10 ? 2 : 1)}`;
