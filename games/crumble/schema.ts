import { schema, t, type SchemaType } from "@colyseus/schema";
import { TILE as FLOOR } from "../../core/shared/floor.ts";
import { matchFields, playerFields } from "../../core/shared/schema.ts";

export const TILE = { ...FLOOR, WALL: 4 } as const;

export const Player = schema({
  ...playerFields(),
  // Predicted by the client (see move.ts)
  x: t.float64().default(0),
  y: t.float64().default(0),
  vx: t.float64().default(0), // knockback velocity
  vy: t.float64().default(0),
  mx: t.float64().default(0), // walking velocity
  my: t.float64().default(0),
  dashT: t.float64().default(0),
  dashX: t.float64().default(0),
  dashY: t.float64().default(0),
  air: t.float64().default(0), // time spent over a hole
  fall: t.float64().default(0), // > 0 once falling
  ghost: t.boolean().default(false), // knocked out, but floating around until the next round
  dmg: t.float32().default(0),
  hp: t.float32().default(0),
  maxHp: t.float32().default(0), // 0 = this mode has no health
  shield: t.float32().default(0), // seconds of protection left after coming back
  giant: t.float32().default(0), // seconds left as a giant
  slam: t.float32().default(0), // seconds until the raised fists of a giant come down
  finalPlace: t.uint8().optional(), // the result of a single elimination round, including survival time
}, "Player");
export type Player = SchemaType<typeof Player>;

/** The fields the shared movement step reads or writes. */
export const PREDICTED = ["x", "y", "vx", "vy", "mx", "my", "aim", "dashT", "dashX", "dashY", "dashCd", "air", "fall", "alive", "ghost", "giant"] as const;

/** Only the spawn values are synced; both sides fly bullets in a straight line. */
export const Bullet = schema({
  x: t.float32(), y: t.float32(), vx: t.float32(), vy: t.float32(), weapon: t.string(), owner: t.string(),
}, "Bullet");
export type Bullet = SchemaType<typeof Bullet>;

export const Bomb = schema({
  x: t.float32(), y: t.float32(), z: t.float32().default(0), fuse: t.float32(), weapon: t.string(), owner: t.string(),
}, "Bomb");
export type Bomb = SchemaType<typeof Bomb>;

export const Barrier = schema({
  x: t.float64(), y: t.float64(), a: t.float64(), len: t.float64(), hp: t.float32(), maxHp: t.float32(), life: t.float32(), owner: t.string(),
}, "Barrier");
export type Barrier = SchemaType<typeof Barrier>;

/** A crate, rock and so on. Everything else about it is in content.obstacles[kind]. */
export const Obstacle = schema({
  x: t.float64(), y: t.float64(), r: t.float64(), kind: t.string(), hp: t.float32().default(1), // 1 = whole, 0 = broken
  chipped: t.uint8().default(0), // missing fittings, bit 1 on the left and bit 2 on the right
}, "Obstacle");
export type Obstacle = SchemaType<typeof Obstacle>;

export const GameState = schema({
  ...matchFields({ mode: "korace", level: "disc", bots: 3 }),
  players: t.map(Player),
  bullets: t.map(Bullet),
  bombs: t.map(Bomb),
  barriers: t.map(Barrier),
  obstacles: t.map(Obstacle),
  tiles: t.array("uint8"),
  few: t.boolean().default(false), // so few people that the level uses its small map
  star: t.float32().default(0), // the giant star: below 0 = seconds until it lands, 1 = there
  keep: t.uint8().default(0), // tiles that never crumble in this round
  edge: t.float32().default(0), // seconds until the edge starts to crumble in this round
  starX: t.float32().default(0),
  starY: t.float32().default(0),
}, "GameState");
export type GameState = SchemaType<typeof GameState>;

export const Input = schema({
  mx: t.float32().default(0),
  my: t.float32().default(0),
  aim: t.float32().default(0),
  dist: t.float32().default(0),
  a: t.boolean().default(false),
  b: t.boolean().default(false),
  barrier: t.boolean().default(false),
  dash: t.boolean().default(false),
  reload: t.boolean().default(false),
}, "Input");
export type Input = SchemaType<typeof Input>;
export interface Command { mx: number; my: number; aim: number; dist: number; a: boolean; b: boolean; barrier: boolean; dash: boolean; reload: boolean }

/** Somebody who does nothing. */
export const IDLE: Command = { mx: 0, my: 0, aim: 0, dist: 1, a: false, b: false, barrier: false, dash: false, reload: false };

/** One-shot effects sent alongside the state. */
export type Fx =
  | { k: "shot"; x: number; y: number; a: number; id: string; w: string }
  | { k: "hit"; x: number; y: number; a: number; id: string; by: string; power: number; src: "gun" | "dash" | "blast"; /** Nothing but air where they are going. */ off?: boolean }
  | { k: "chip"; x: number; y: number; a: number }
  | { k: "boom"; x: number; y: number; r: number }
  | { k: "wall"; x: number; y: number; a: number }
  | { k: "break"; x: number; y: number; a: number }
  | { k: "smash"; x: number; y: number; kind: string; chipped: number }
  | { k: "fizzle"; x: number; y: number }
  | { k: "dash"; id: string; a: number }
  | { k: "throw"; id: string }
  | { k: "boo"; x: number; y: number; r: number; id: string; to: string[] }
  | { k: "down"; id: string; by: string; a: number }
  | { k: "fall"; id: string; by: string }
  | { k: "star"; x: number; y: number } // on its way down
  | { k: "giant"; id: string }
  | { k: "stomp"; x: number; y: number; id: string; r: number }
  | { k: "shrug"; id: string; x: number; y: number; a: number } // a giant does not even notice
  | { k: "bonus"; id: string; of: string; n: number; crown: boolean };
