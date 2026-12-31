import type { Memo } from "./achievements.ts";
import type { MatchResult, PlayerResult } from "./result.ts";

/** Who gets one more: player ids. Or how much everybody gets, by player id. Bots may be in there too, they are left out later. */
type Points = string | readonly string[] | Record<string, number> | false | undefined | void;
/** Also works for events that share one type, such as "earned" and "called" in Splat. */
type Named<F, K> = F extends { k: infer A } ? (K extends A ? F : never) : never;
type Handlers<S, F extends { k: string }, R> = { [K in F["k"]]?: (f: Named<F, K>, sim: S, memo: Memo) => R };

/** Something that is counted in every match. `S` is the simulation of the game, `F` are the things that happen in it. */
export interface Stat<S = any, F extends { k: string } = any> {
  name: string;
  /** Only when the name does not say it all. */
  about?: string;
  /** What comes after the number, such as " m". */
  unit?: string;
  /** Keep the highest instead of adding up, for example for the longest shot. */
  highest?: boolean;
  on?: Handlers<S, F, Points>;
  /** Somebody won the match: how much does `me` get? */
  result?: (me: PlayerResult, all: MatchResult, sim: S, memo: Memo) => number;
}
export interface GameStats<S = any, F extends { k: string } = any> {
  /** Show a one-match scoreboard including bots, separate from saved leaderboards. */
  matchTable?: boolean;
  /** Taking somebody out: what it is called, what it is called when it happens to you, and when it happens. `by` can be nobody or yourself. */
  ko: { name: string; out: string; on: Handlers<S, F, { by: string; id: string } | false | undefined | void> };
  /** The keys are what is saved, so never change those. */
  list: Record<string, Stat<S, F>>;
}
/** Checks the types of the stats of a game. */
export const defineStats = <S, F extends { k: string }>(stats: GameStats<S, F>): GameStats<S, F> => stats;
/** The core counts these itself, in every game with stats. */
export const COMMON = ["ko", "out", "streak"] as const;

/** Public finishing order and match totals, including bots. */
export interface MatchRow extends Pick<PlayerResult, "id" | "name" | "bot" | "team" | "place" | "score" | "wins"> {
  kills: number;
  deaths: number;
}
export const killRatio = (row: MatchRow) => (row.kills / Math.max(1, row.deaths)).toFixed(2);

/** What was counted in one match, for people only. */
export interface Tallied {
  /** 2: all settings were normal. 1: they were close enough to compare. 0: they were not. */
  fair: 0 | 1 | 2;
  stats: Record<string, Record<string, number>>;
  /** Who took out whom, and how often. */
  beaten: [by: string, id: string, times: number][];
}

/** What the front door needs to know about a game, to show its leaderboards. */
export interface StatInfo { ko?: string; out?: string; list: { id: string; name: string; about?: string; unit?: string; highest?: boolean }[]; modes: Record<string, string> }

export const PERIODS = ["all", "month", "tonight"] as const;
export type Period = (typeof PERIODS)[number];
/** Which leaderboard. Without a game it is about all games, and without a mode about all modes. */
export interface BoardQuery { game: string; mode: string; period: Period }
interface Person { name: string; color: number; me: boolean }
/** `place` is 0 for somebody without enough matches, and then `need` says what is missing. `score` goes from 0 to 100. */
export interface Ranked extends Person { place: number; score: number; matches: number; need: string }
/** `few`: too few matches to compare averages. */
export interface StatRow extends Person { values: number[]; few: boolean }
/** One stat of everybody. A share is a part of all matches, from 0 to 1. */
export interface StatBoard { id: string; name: string; about: string; unit: string; columns: ("total" | "each" | "share" | "ratio" | "best")[]; rows: StatRow[] }
export interface Award { title: string; about: string; who: string; detail: string }
export interface Boards {
  modes: { id: string; name: string }[];
  ranking: Ranked[];
  stats: StatBoard[];
  awards: Award[];
  /** Only about whoever asks. */
  you: { nemesis?: string; victim?: string };
}
