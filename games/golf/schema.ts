import { schema, t, type SchemaType } from "@colyseus/schema";
import { matchFields, playerFields } from "../../core/shared/schema.ts";

export const Player = schema({
  ...playerFields(), // `kos` are points, and `falls` how often they were in the water
  // Predicted by the client (see ball.ts)
  x: t.float64().default(0),
  y: t.float64().default(0),
  vx: t.float64().default(0),
  vy: t.float64().default(0),
  t: t.float64().default(0), // the clock of the hole, for this player
  shots: t.uint16().default(0), // on this hole
  wet: t.float64().default(0), // > 0 in the water: seconds until they are back
  sunk: t.boolean().default(false),
  bx: t.float64().default(0), // where they were hit from
  by: t.float64().default(0),
  kicks: t.uint8().default(0), // how often something threw them since their shot
  item: t.uint8().default(0), // the power-up they hold, see powers.ts. 0 = nothing
  sticky: t.uint8().default(0), // 1 = the next shot sticks, 2 = this one does
  heavy: t.float64().default(0), // until this moment of `t`, and so are the next three
  magnet: t.float64().default(0),
  egg: t.float64().default(0),
  frost: t.float64().default(0),
  // Only from the server
  set: t.boolean().default(false), // done with placing something. What it is stays secret
  ghost: t.boolean().default(false), // nobody can bump them yet: their first shot is not over
  safe: t.float64().default(0), // until this moment of `t` nobody can use a power-up on them
  came: t.uint8().default(0), // in which place they got in on this hole. 0 = not yet
  got: t.uint8().default(0), // points for this hole
  firsts: t.uint8().default(0), // how many holes they won
  place: t.uint8().default(0), // of the match, once it is over
  // Two people on one ball, see oneball.ts. `aim` is where the one who aims points, and `set` that they let go
  part: t.uint8().default(0), // 1 = aims, 2 = sets the power, 0 = does both
  pull: t.float32().default(0), // how far the one with the power pulls now
  until: t.float64().default(0), // when the ball goes by itself, by the clock of the hole. 0 = not yet
}, "GolfPlayer");
export type Player = SchemaType<typeof Player>;

/** The fields the shared step reads or writes. */
export const PREDICTED = ["x", "y", "vx", "vy", "t", "shots", "wet", "sunk", "bx", "by", "kicks", "item", "sticky", "heavy", "magnet", "egg", "frost"] as const;

/** What a hole is doing, in `state.stage`. */
export const STAGE = { look: 0, play: 1, over: 2, /** Everybody puts something on the hole. */ place: 3, /** Now everybody sees what. */ show: 4 } as const;

export const GolfState = schema({
  ...matchFields({ mode: "rush", level: "garden", bots: 8 }),
  players: t.map(Player),
  botLevel: t.string().default("medium"), // how good the bots are: an entry of the bots settings
  course: t.string().default(""), // the ids of the holes of this match, with commas
  hole: t.uint8().default(0), // which of those
  things: t.string().default(""), // what people put on this hole, once everybody may see it (see things.ts)
  stage: t.uint8().default(0),
  taken: t.uint16().default(0), // which presents are gone for a moment, one bit for each of padsOf(hole)
  left: t.float32().default(0), // seconds left of this stage
  clock: t.float64().default(0), // for everything that moves by itself
  open: t.uint16().default(0), // Jackpot: which cups of the field are open, one bit for each of its spots
  pot: t.uint16().default(0), // Jackpot: what the jackpot is worth now
}, "GolfState");
export type GolfState = SchemaType<typeof GolfState>;

export const Input = schema({
  aim: t.float32().default(0),
  power: t.float32().default(0),
  hit: t.boolean().default(false),
  use: t.boolean().default(false), // the power-up you hold
  // While placing: which of your three things, where, and whether you are done. Only the server gets this.
  pick: t.uint8().default(0), // 0 = nothing to say
  x: t.float32().default(0),
  y: t.float32().default(0),
  turn: t.uint8().default(0),
  done: t.boolean().default(false),
}, "GolfInput");
export interface Shot { aim: number; power: number; hit: boolean }
export interface Command extends Shot { use?: boolean; pick?: number; x?: number; y?: number; turn?: number; done?: boolean }
export const IDLE: Required<Command> = { aim: 0, power: 0, hit: false, use: false, pick: 0, x: 0, y: 0, turn: 0, done: false };

/** One-shot effects sent alongside the state. */
export type Fx =
  | { k: "hit"; id: string; x: number; y: number; a: number; power: number }
  /** The ball of `id` ran into something. */
  | { k: "wall" | "pipe" | "boost"; id: string; x: number; y: number; power: number }
  | { k: "bumper"; id: string; x: number; y: number; power: number }
  /** Two balls. `by` was the faster one. */
  | { k: "knock"; id: string; by: string; x: number; y: number; power: number }
  /** `by` knocked them in, or is "". */
  | { k: "splash"; id: string; by: string; x: number; y: number }
  | { k: "sunk"; id: string; by: string; place: number; shots: number; points: number }
  /** Jackpot: a ball in a cup of this kind (see jackpot.ts), and another cup that opens. */
  | { k: "scored"; id: string; by: string; x: number; y: number; kind: number; points: number }
  | { k: "open"; id: string; x: number; y: number; kind: number; points: number }
  /** Somebody took a present. */
  | { k: "pick"; id: string; power: number; x: number; y: number }
  /** Somebody used what was in it, on `to` or on themselves. */
  | { k: "power"; id: string; to: string; power: number; x: number; y: number }
  /** One of a pair did nothing until the time was up. */
  | { k: "slept"; id: string }
  | { k: "hole"; n: number };
