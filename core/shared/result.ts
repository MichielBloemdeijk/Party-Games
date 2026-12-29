import type { Progress, Standing } from "./achievements.ts";
import type { RivalHit, RivalNews } from "./rivals.ts";
import type { Tallied } from "./stats.ts";

/** How a finished match ended for one player. */
export interface PlayerResult {
  /** The player id, which stays the same for a person in all games. */
  id: string;
  name: string; bot: boolean; team: number;
  /** 1 is the winner. Teammates share a place, and so do people who did equally well. */
  place: number;
  /** In a game about points: they did not get a single one. */
  none?: boolean;
  /** Whatever this game counts: knockouts, splats, percent of the galaxy. */
  score: number;
  /** Rounds won. */
  wins: number;
  falls: number;
  /** When a person came in: 0 is the start of the match and 1 is the end. */
  came?: number;
}
/** Somebody who took part, but was gone when the match ended. */
export interface Gone {
  id: string; name: string; team: number; came: number;
  /** The part of the match that they were there. */
  stayed: number;
  /** They could not come back into this match anyway. */
  out: boolean;
}
/** A side broke its promise to another side. Keep the people who were there at the time. */
export interface BrokenPact { by: string[]; against: string[]; cost: number }
/** A match that was played until somebody won. Practice and matches that the host stopped have no result. */
export interface MatchResult { mode: string; level: string; seconds: number; teams: boolean; players: PlayerResult[]; left?: Gone[]; betrayals?: BrokenPact[]; /** Groups on the same side outside this match. */ allies?: string[][] }

/** What the games tell the front door, which keeps it. */
export type Report =
  | { k: "player"; id: string; game: string; name: string; skin: string; cls: string; color: number; collection?: boolean }
  /** `tuned`: somebody changed the settings in the console, so it may not be fair to compare. */
  /** `round`: it was one round of a longer game. */
  | { k: "match"; game: string; tuned: boolean; round?: boolean; result: MatchResult; tally?: Tallied }
  | ({ k: "rival"; room: string } & RivalHit)
  /** Somebody ended a match before it was decided. */
  | { k: "stopped"; game: string; mode: string; player: string }
  | { k: "progress"; game: string; list: Progress[] }
  /** Somebody practised this kind of game, so they know it from now on. */
  | { k: "learned"; game: string; player: string; name: string; kind: string };
/**
 * What the front door answers. To progress and results: what somebody has now and did not have before.
 * To results also who moved up on the leaderboard. To who somebody is: how far they are in this game.
 */
export type News = { k: "earned"; game: string; list: Progress[] } | { k: "standing"; game: string; player: string; list: Standing }
  | RivalNews
  /** Who moved up on the leaderboard of this game. `before` is 0 for somebody who was not on it yet. */
  | { k: "ranked"; game: string; list: { player: string; place: number; before: number }[] }
  /** Which kinds of this game somebody practised, also under the same name on another device. `all`: they know no others, because they want to practise again. */
  | { k: "knows"; game: string; player: string; kinds: string[]; all?: boolean }
  /** Only for a game that asks for completed achievements. The empty game means across all games. */
  | { k: "collection"; game: string; player: string; list: Badge[] }
  /** The choice of when to practise was changed outside of a game. */
  | { k: "when"; when: string };
export interface Badge { game: string; id: string }
/** What can be practised in each game, and what somebody did already, for the window that shows it. */
export interface Practised { when: string; /** You may change that here. */ yours: boolean; games: Record<string, { id: string; name: string; done: boolean }[]> }
/** What somebody chose, to bring along to another device. */
export interface SavedPlayer { name: string; skin: string; color: number; classes: Record<string, string>; /** The name to log in with, for whoever has a PIN. */ login?: string }
