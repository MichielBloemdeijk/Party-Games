import { schema, t, type SchemaType } from "@colyseus/schema";
import type { Law } from "../../core/shared/laws.ts";
import { matchFields, playerFields } from "../../core/shared/schema.ts";
import type { Trip } from "../../core/shared/trip.ts";
import type { Settings } from "./playlist.ts";
import type { Edit, Tournament } from "./tournament.ts";

export const Player = schema({ ...playerFields() }, "GuestPlayer");
export type Player = SchemaType<typeof Player>;

export const PartyState = schema({
  ...matchFields({ mode: "evening", level: "every", bots: 3 }),
  players: t.map(Player),
  /** The whole party as JSON. See Seen. */
  party: t.string().default(""),
  /** The shared tournament editor, only while the host has it open in the lobby. */
  setup: t.string(),
  /** Seconds left of what is going on, or -1. */
  clock: t.int16().default(-1),
}, "PartyRoomState");
export type PartyState = SchemaType<typeof PartyState>;

/** Orders are sent as messages. This only exists because every room has an input. */
export const Input = schema({ aim: t.float32().default(0) }, "PartyInput");

/** vote: which game? draw: the wheel decides. adjust: the host can change what won. play: the round. points: what it was worth. over: the winners. */
export type Stage = "vote" | "draw" | "adjust" | "play" | "points" | "over";
export interface Guest {
  name: string; color: number; skin: string; bot: boolean;
  points: number;
  /** Games won, and the place in the last one. 0 is not there. */
  won: number; place: number;
  /** What the last round brought. */
  gain: number;
}
export interface Seen {
  stage: Stage;
  tournament?: Tournament;
  round: number; rounds: number;
  /** How many times this round counts. */
  times: number;
  /** Whoever is last, and how many times this round counts for them on top of that. */
  boost: { id: string; times: number } | null;
  guests: Record<string, Guest>; here: string[];
  /** Everybody, the best first. */
  order: string[];
  options: string[];
  /** Who wants which one. Every vote is a ticket for the wheel. */
  votes: Record<string, number>;
  /** Which one it became, once the wheel turns. */
  won: number;
  /** Who chooses a law for this round, and out of which. */
  writer: string; cards: Law[]; law: Law | ""; title: string;
  trip: Trip<Law> | null; invited: string[];
  /** Luck decided the last round, because that game did not answer. */
  dice: boolean;
  go: string[];
  /** While the host can still change the round: who is doing that now, or "". */
  adjusting?: string;
}
export type Order = ({ k: "tournament" } & Edit) | { k: "vote"; n: number } | { k: "law"; law: Law } | { k: "go" }
  /** The host looks at the settings of the round, leaves them alone, starts it, or starts it with others. */
  | { k: "adjust"; op: "open" | "back" | "play" } | { k: "adjust"; op: "set"; settings: Settings };
export type Fx = { k: "stage"; stage: Stage } | { k: "vote"; id: string; n: number } | { k: "law"; id: string; law: Law };
