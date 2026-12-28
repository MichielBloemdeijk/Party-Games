import { schema, t, type SchemaType } from "@colyseus/schema";
import type { Film } from "./film.ts";
import type { Hop } from "./drafts.ts";
import type { CardId } from "./spec.ts";
import { matchFields, playerFields } from "../../core/shared/schema.ts";

export const Player = schema({
  ...playerFields(),
  energy: t.int32().default(0), // when the round began
  /** Done with planning this round. */
  locked: t.boolean().default(false),
}, "FlarePlayer");
export type Player = SchemaType<typeof Player>;

/** Dreadnoughts tied here, so the next tie can be won. Everybody who was in it has one of these. `chance` is from 0 to 1, and what is left is a draw. A shared target has no fixed origin. */
export const Breakthrough = schema({ from: t.int16(), to: t.uint16(), by: t.uint8(), chance: t.float32() }, "FlareBreakthrough");
export type Breakthrough = SchemaType<typeof Breakthrough>;

export const FlareState = schema({
  ...matchFields({ mode: "suns", level: "ember", bots: 3 }),
  botMode: t.string().default("fight"),
  players: t.map(Player),
  /** Player ids in the order of their turns. */
  seats: t.array("string"),
  land: t.array("uint8"),
  lanes: t.array("uint8"),
  breakthroughs: t.array(Breakthrough),
  owners: t.array("uint8"),
  ships: t.array("uint8"),
  builds: t.array("uint8"),
  /** See WRECK in rules.ts. */
  wrecks: t.array("uint8"),
  /** Rounds until this sun bursts, including this one. 0 = calm. */
  suns: t.array("uint8"),
  /** 1 for a sun that somebody cooled down. It never swells again. */
  calm: t.array("uint8"),
  /** The seat that is planning. Only used when people move one by one. */
  turn: t.uint8().default(0),
  /** Goes up whenever planning starts. */
  serial: t.uint32().default(0),
  round: t.uint16().default(1),
  clock: t.float32().default(0), // seconds left to plan, rounded
  flareIn: t.uint8().default(0), // rounds left including this one, 0 = no flares
  flareDir: t.uint8().default(0),
  lit: t.uint8().default(0),
  botLevel: t.string().default("medium"),
  /** Only in a campaign, as JSON. See campaign-sim.ts. */
  campaign: t.string().optional(),
  front: t.string().optional(),
  /** Where the campaign before this one stopped, if you can still go on with it. */
  old: t.string().optional(),
}, "FlareState");
export type FlareState = SchemaType<typeof FlareState>;

/** Orders are sent as messages. This only exists because every room has an input. */
export const Input = schema({ aim: t.float32().default(0) }, "FlareInput");

export type Fx =
  | { k: "move"; from: number; to: number; by: number }
  | { k: "take"; at: number; by: number; lost: number }
  | { k: "place"; at: number; by: number }
  | { k: "wreck"; at: number }
  | { k: "salvage"; at: number }
  | { k: "clash"; at: number }
  | { k: "bounce"; from: number; to: number; by: number }
  | { k: "fall"; id: string; by: string; at: number; out: boolean }
  | { k: "broke"; id: string }
  | { k: "turn"; id: string }
  | { k: "undo" }
  | { k: "end" }
  /** Somebody holds so much of the galaxy that the match is over. */
  | { k: "reign"; by: number }
  | { k: "flare"; dir: number }
  /** Everything that happened in a round, to play it back. */
  | ({ k: "film" } & Film)
  // Only in a campaign. Seats here, not owners.
  | { k: "stage"; stage: string } | { k: "law"; sector: number } | { k: "length"; chapters: number } | { k: "wonder"; at: number; by: number; n: number }
  | { k: "deal"; from: number; to: number; pact?: boolean } | { k: "betray"; from: number; to: number };

/** Only for the achievements. `gate`: a fleet took a system of somebody else that it could not reach without a hypergate. */
export type Note = { k: "gate"; at: number; by: number };

/** What you are planning. Only you get to see it, until the round is over. */
export interface Plan {
  serial: number; locked: boolean; canUndo: boolean; energy: number; /** Only in a campaign. */ minerals?: number;
  owners: number[]; ships: number[]; done: number[]; builds: number[]; wrecks: number[];
  /** Everything that flew, in order. New fleets that go straight into another system count too. */
  moves: Hop[];
  /** The cards to choose from, and the one that you play. */
  hand: CardId[]; card: Played | null;
}
/** A card on the table. `at` is what it points at, or -1. */
export interface Played { id: CardId; at: number; by: number }
