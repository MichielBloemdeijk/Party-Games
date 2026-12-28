import type { GameState, Player } from "./schema.ts";
import type { ModeDef } from "./spec.ts";

/** Seconds that everybody sees the giant star coming. */
export const STAR_FALL = 2.5;
/** Who wears the crown: whoever is alone in front, with at least two knockouts. Empty when nobody does. */
export function leaderOf(state: Pick<GameState, "players" | "phase">, mode: ModeDef | undefined): string {
  if (!mode || mode.crown <= 0 || mode.teams >= 2 || mode.winBy !== "kos" || state.phase !== "playing") return "";
  let best = 1, id = "";
  for (const [i, p] of state.players as unknown as Iterable<[string, Player]>) { if (!p.inGame) continue; if (p.kos > best) { best = p.kos; id = i; } else if (p.kos === best) id = ""; }
  return id;
}
/** Are these the last seconds, in which everybody flies further and a knockout counts twice? */
export const isFinale = (mode: ModeDef | undefined, timer: number): boolean => !!mode && mode.finale > 0 && mode.timeLimit > 0 && timer >= mode.timeLimit - mode.finale;
/** The rings from this one on are gone, or on their way down. `inner` is the first ring that has any floor. When nobody has won in time, even more goes. */
export function edgeAt(mode: ModeDef, inner: number, outer: number, timer: number): number {
  if (mode.crumbleAfter <= 0 || timer < mode.crumbleAfter) return 99;
  const keep = mode.crumbleKeep <= 0 ? 0 : mode.timeLimit > 0 && timer > mode.timeLimit + 3 ? inner + 1 : Math.max(mode.crumbleKeep, inner + 2);
  return Math.max(keep, outer - Math.floor((timer - mode.crumbleAfter) / mode.crumbleEvery));
}
