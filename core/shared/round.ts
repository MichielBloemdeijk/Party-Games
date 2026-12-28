import type { SignedLaw } from "./laws.ts";
import type { PlayerResult } from "./result.ts";

/** Somebody who has to be in a round, the way they look in the game that asked for it. */
export interface RoundPlayer { id: string; name: string; color: number; skin: string }
/**
 * What a round is about, for everybody who plays it. Whoever asks for the round fills it in, and the game that is played only shows it:
 * before the start, small during the round, and big at the end.
 */
export interface Stake {
  /** Two to four big words, like "Battle for Grumble". */
  title: string;
  /** What follows the name of whoever wins it, like "takes Grumble": a verb with an s, because the winner reads "You take Grumble". Empty when only the game that asked can tell who that is. */
  prize: string;
  /** A short line below the title. */
  about?: string;
  /** By id: what it is about for one person, instead of `about`. */
  own?: Record<string, string>;
  /** The colour of what it is about. */
  color?: string;
  /** The ids of those who can win it. Left out: everybody. */
  wants?: string[];
  /** Who has it already, and keeps it when nobody who wants it comes before them: `keeps` follows their name, like "keeps Grumble". */
  holder?: string; keeps?: string;
  /** Only the first so many can take it. */
  top?: number;
  /** By id: how many places better somebody counts, for example because of a fleet. */
  ahead?: Record<string, number>;
}
/** Who gets what a round was about, once the order is known: the first of those who can win it. Null when nobody does, or when two of them came equally far. */
export function takerOf(s: Stake, order: { id: string; place: number }[]): { id: string; kept: boolean } | null {
  const at = (o: { id: string; place: number }) => o.place - (s.ahead?.[o.id] ?? 0), held = order.find((o) => o.id === s.holder);
  const [best, next] = order.filter((o) => o.place > 0 && o.id !== s.holder && (!s.wants || s.wants.includes(o.id)) && at(o) <= (s.top ?? Infinity)).sort((a, b) => at(a) - at(b));
  if (best && (!held || at(best) < at(held))) return next && at(next) === at(best) && s.wants ? null : { id: best.id, kept: false };
  return s.holder ? { id: s.holder, kept: true } : null;
}
/** One round of another game. It runs in a room of its own, so whoever plays that game already does not notice. */
export interface RoundOrder {
  id: string;
  /** The folder of the game, and one of its modes. */
  game: string; mode: string;
  /** Left out, the mode picks one. */
  level?: string;
  seconds: number;
  people: RoundPlayer[]; bots: RoundPlayer[];
  /** What is different this time. See `laws` in GameDef. */
  laws: string[];
  /** Who wrote those, and what they called them. Shown before the start. */
  written?: SignedLaw[];
  /** What it is about. A round without one is just a round. */
  stake?: Stake;
}
/** What the game that asked hears back: first where to go, and in the end always an order. `failed`: the game is not running. */
export type RoundReport = { id: string; room: string } | { id: string; players: PlayerResult[] } | { id: string; failed: true };
/** How that travels between the games, which all run in their own process. */
export type RoundMessage = { k: "ask"; from: string; order: RoundOrder } | { k: "answer"; to: string; report: RoundReport };
/** What a page inside another page tells it when its round is over. */
export const ROUND_OVER = "party-round-over";

/** In game.json: the modes that another game can ask for, with the laws that do something there. */
export type RoundModes = Record<string, { name: string; laws: string[]; levels?: string[]; /** One colour, as the inside of an SVG of 24 by 24. */ icon?: string;
  /** For a long game: how many seconds it takes at most. Whoever asks can keep it for special moments. */
  big?: number;
  /** Numbers of the mode that are different in a round, so that a long game fits in one. */
  set?: Record<string, number> }>;
