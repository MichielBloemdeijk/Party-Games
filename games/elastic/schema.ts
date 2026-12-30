import { schema, t, type SchemaType } from "@colyseus/schema";
import { matchFields, playerFields } from "../../core/shared/schema.ts";

export const Player = schema({
  ...playerFields(), // `dashCd` is the time until the next yank
  // Predicted by the client (see move.ts)
  x: t.float64().default(0),
  y: t.float64().default(0),
  vx: t.float64().default(0), // knockback, and the pull of the band
  vy: t.float64().default(0),
  mx: t.float64().default(0), // walking velocity
  my: t.float64().default(0),
  yankT: t.float64().default(0), // > 0 while being yanked: the seconds that are left
  yankX: t.float64().default(0),
  yankY: t.float64().default(0),
  air: t.float64().default(0), // time spent over a hole
  hang: t.float64().default(0), // > 0 while dangling from the band: the seconds until it lets go
  fall: t.float64().default(0), // > 0 once falling
  shield: t.float32().default(0), // seconds of protection left after coming back
}, "ElasticPlayer");
export type Player = SchemaType<typeof Player>;

/** The fields the shared movement step reads or writes. */
export const PREDICTED = ["x", "y", "vx", "vy", "mx", "my", "aim", "yankT", "yankX", "yankY", "dashCd", "air", "hang", "fall", "alive"] as const;

export const ElasticState = schema({
  ...matchFields({ mode: "pairs", level: "disc", bots: 8 }),
  players: t.map(Player),
  tiles: t.array("uint8"),
}, "ElasticState");
export type ElasticState = SchemaType<typeof ElasticState>;

export const Input = schema({
  mx: t.float32().default(0),
  my: t.float32().default(0),
  aim: t.float32().default(0),
  yank: t.boolean().default(false),
}, "ElasticInput");
export interface Command { mx: number; my: number; aim: number; yank: boolean }
export const IDLE: Command = { mx: 0, my: 0, aim: 0, yank: false };

/** One-shot effects sent alongside the state. */
export type Fx =
  | { k: "hit"; id: string; x: number; y: number; a: number; by: string; power: number }
  /** `id` pulls these partners. */
  | { k: "yank"; id: string; to: string[] }
  /** These dangling partners reached the floor after the yank. */
  | { k: "save"; id: string; who: string[] }
  | { k: "fall"; id: string }
  /** The whole group of `id` is gone, thanks to the group of `by`. "" = by themselves. */
  | { k: "out"; id: string; by: string };

/** Only for the achievements. */
export type Note =
  /** These partners were already over the edge before the yank. */
  | { k: "attempt"; id: string; who: string[] }
  /** Somebody who is being yanked by `id` bowled over `to`. */
  | { k: "bowl"; id: string; to: string }
  /** `id` left the match halfway, or took the place of a bot. */
  | { k: "swap"; id: string };
