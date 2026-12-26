import { schema, t, type SchemaType } from "@colyseus/schema";
import { Slot } from "../../core/shared/schema.ts";

export const Player = schema({
  name: t.string().default(""),
  cls: t.string().default(""),
  color: t.uint8().default(0),
  skin: t.string().default("rookie"),
  team: t.uint8().default(0),
  host: t.boolean().default(false),
  owner: t.boolean().default(false),
  ready: t.boolean().default(false),
  inGame: t.boolean().default(true),
  bot: t.boolean().default(false),
  alive: t.boolean().default(true),
  // Every player has these in all games. Not used here.
  aim: t.float32().default(0),
  a: t.ref(Slot),
  b: t.ref(Slot),
  dashCd: t.float32().default(0),
  barrierCd: t.float32().default(0),
  wins: t.uint8().default(0),
  kos: t.uint16().default(0), // percent of all systems
  falls: t.uint16().default(0),
  energy: t.int32().default(0), // when the round began
  /** Done with planning this round. */
  locked: t.boolean().default(false),
}, "FlarePlayer");
export type Player = SchemaType<typeof Player>;

export const FlareState = schema({
  players: t.map(Player),
  /** Player ids in the order of their turns. */
  seats: t.array("string"),
  land: t.array("uint8"),
  lanes: t.array("uint8"),
  owners: t.array("uint8"),
  ships: t.array("uint8"),
  builds: t.array("uint8"),
  wrecks: t.array("uint8"),
  /** The seat that is planning. Only used when people move one by one. */
  turn: t.uint8().default(0),
  /** Goes up whenever planning starts. */
  serial: t.uint32().default(0),
  round: t.uint16().default(1),
  clock: t.float32().default(0), // seconds left to plan, rounded
  flareIn: t.uint8().default(0), // rounds left including this one, 0 = no flares
  flareDir: t.uint8().default(0),
  lit: t.uint8().default(0),
  mode: t.string().default("conquest"),
  level: t.string().default("ember"),
  phase: t.string().default("lobby"),
  timer: t.float32().default(0),
  winner: t.string().default(""),
  teamWins: t.array("uint8"),
  joinUrl: t.string().default(""),
  botMode: t.string().default("fight"),
  botLevel: t.string().default("medium"),
  botCount: t.uint8().default(3),
  openAdmin: t.boolean().default(false),
  content: t.string().default("{}"),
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
  | { k: "fall"; id: string; by: string; at: number }
  | { k: "turn"; id: string }
  | { k: "undo" }
  | { k: "end" }
  | { k: "flare"; dir: number };

/** What you are planning. Only you get to see it, until the round is over. */
export interface Plan {
  serial: number; locked: boolean; canUndo: boolean; energy: number;
  owners: number[]; ships: number[]; done: number[]; builds: number[]; wrecks: number[];
}
