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
  /** What follows the name of whoever wins it, like "takes Grumble". */
  prize: string;
  /** A short line below the title. */
  about?: string;
  /** The colour of what it is about. */
  color?: string;
  /** The ids of those who can win it. Left out: everybody. */
  wants?: string[];
  /** Who has it already, and keeps it when nobody who wants it comes before them: `keeps` follows their name, like "keeps Grumble". */
  holder?: string; keeps?: string;
  /** Only the first so many can take it. */
  top?: number;
}
/** Who gets what a round was about, once the order is known: the first of those who can win it. Null when nobody does. */
export function takerOf(s: Stake, order: { id: string; place: number }[]): { id: string; kept: boolean } | null {
  const held = order.find((o) => o.id === s.holder), best = order.filter((o) => o.place > 0 && o.id !== s.holder && (!s.wants || s.wants.includes(o.id)) && o.place <= (s.top ?? Infinity)).sort((a, b) => a.place - b.place)[0];
  if (best && (!held || best.place < held.place)) return { id: best.id, kept: false };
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
