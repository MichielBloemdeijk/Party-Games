import type { SignedLaw } from "./laws.ts";
import type { PlayerResult } from "./result.ts";

/** Somebody who has to be in a round, the way they look in the game that asked for it. */
export interface RoundPlayer { id: string; name: string; color: number; skin: string }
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
}
/** What the game that asked hears back: first where to go, and in the end always an order. `failed`: the game is not running. */
export type RoundReport = { id: string; room: string } | { id: string; players: PlayerResult[] } | { id: string; failed: true };
/** How that travels between the games, which all run in their own process. */
export type RoundMessage = { k: "ask"; from: string; order: RoundOrder } | { k: "answer"; to: string; report: RoundReport };
/** What a page inside another page tells it when its round is over. */
export const ROUND_OVER = "party-round-over";

/** In game.json: the modes that another game can ask for, with the laws that do something there. */
export type RoundModes = Record<string, { name: string; laws: string[]; levels?: string[]; /** One colour, as the inside of an SVG of 24 by 24. */ icon?: string;
  /** Three looks that fit it best, of core/shared/looks.ts. For /looks. */
  looks?: string[];
  /** For a long game: how many seconds it takes at most. Whoever asks can keep it for special moments. */
  big?: number;
  /** Numbers of the mode that are different in a round, so that a long game fits in one. */
  set?: Record<string, number> }>;
