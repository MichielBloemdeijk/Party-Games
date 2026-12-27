import type { Progress } from "./achievements.ts";

/** How a finished match ended for one player. */
export interface PlayerResult {
  /** The player id, which stays the same for a person in all games. */
  id: string;
  name: string; bot: boolean; team: number;
  /** 1 is the winner. Teammates share a place, and so do people who did equally well. */
  place: number;
  /** Whatever this game counts: knockouts, splats, percent of the galaxy. */
  score: number;
  /** Rounds won. */
  wins: number;
  falls: number;
}
/** A match that was played until somebody won. Practice and matches that the host stopped have no result. */
export interface MatchResult { mode: string; level: string; seconds: number; teams: boolean; players: PlayerResult[] }

/** What the games tell the front door, which keeps it. */
export type Report =
  | { k: "player"; id: string; game: string; name: string; skin: string; cls: string; color: number }
  /** `tuned`: somebody changed the settings in the console, so it may not be fair to compare. */
  | { k: "match"; game: string; tuned: boolean; result: MatchResult }
  | { k: "progress"; game: string; list: Progress[] };
/** What the front door answers to progress: the part of it that made somebody earn an achievement they did not have yet. */
export interface News { k: "earned"; game: string; list: Progress[] }
/** What somebody chose, to bring along to another device. */
export interface SavedPlayer { name: string; skin: string; color: number; classes: Record<string, string> }
