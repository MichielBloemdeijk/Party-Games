import { schema, t, type SchemaType } from "@colyseus/schema";

export const TILE = { SOLID: 0, CRACKED: 1, FALLING: 2, GONE: 3 } as const;

/** Live state of one weapon slot. */
export const Slot = schema({
  weapon: t.string().default(""),
  ammo: t.uint8().default(0),
  reload: t.float32().default(0),
  cd: t.float32().default(0),
}, "Slot");
export type Slot = SchemaType<typeof Slot>;

export const Player = schema({
  name: t.string().default(""),
  cls: t.string().default(""),
  color: t.uint8().default(0), // unique per player
  skin: t.string().default("rookie"),
  team: t.uint8().default(0), // 1-4, only used when the mode has teams
  host: t.boolean().default(false),
  owner: t.boolean().default(false), // plays on the PC that runs the server
  ready: t.boolean().default(false),
  inGame: t.boolean().default(true), // false = still in the menu while a match runs
  bot: t.boolean().default(false),
  // Predicted by the client (see shared/move.ts)
  x: t.float64().default(0),
  y: t.float64().default(0),
  vx: t.float64().default(0), // knockback velocity
  vy: t.float64().default(0),
  mx: t.float64().default(0), // walking velocity
  my: t.float64().default(0),
  aim: t.float64().default(0),
  dashT: t.float64().default(0),
  dashX: t.float64().default(0),
  dashY: t.float64().default(0),
  dashCd: t.float64().default(0),
  air: t.float64().default(0), // time spent over a hole
  fall: t.float64().default(0), // > 0 once falling
  alive: t.boolean().default(true),
  ghost: t.boolean().default(false), // knocked out, but floating around until the next round
  // Server only
  a: t.ref(Slot),
  b: t.ref(Slot),
  barrierCd: t.float32().default(0),
  dmg: t.float32().default(0),
  wins: t.uint8().default(0),
  kos: t.uint16().default(0),
  falls: t.uint16().default(0),
}, "Player");
export type Player = SchemaType<typeof Player>;

/** The fields the shared movement step reads or writes. */
export const PREDICTED = ["x", "y", "vx", "vy", "mx", "my", "aim", "dashT", "dashX", "dashY", "dashCd", "air", "fall", "alive", "ghost"] as const;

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
}, "Obstacle");
export type Obstacle = SchemaType<typeof Obstacle>;

export const GameState = schema({
  players: t.map(Player),
  bullets: t.map(Bullet),
  bombs: t.map(Bomb),
  barriers: t.map(Barrier),
  obstacles: t.map(Obstacle),
  tiles: t.array("uint8"),
  mode: t.string().default("practice"), // id in content.modes
  level: t.string().default("disc"), // id in content.levels
  phase: t.string().default("playing"), // lobby | countdown | playing | results
  timer: t.float32().default(0),
  winner: t.string().default(""),
  teamWins: t.array("uint8"), // by team number
  joinUrl: t.string().default(""),
  botMode: t.string().default("wander"), // still | wander | fight
  botCount: t.uint8().default(3),
  openAdmin: t.boolean().default(false), // everyone may use the admin console, not just the host
  content: t.string().default("{}"), // the whole live content library as JSON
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

/** One-shot effects sent alongside the state. */
export type Fx =
  | { k: "shot"; x: number; y: number; a: number; id: string; w: string }
  | { k: "hit"; x: number; y: number; a: number; id: string; by: string; power: number; src: "gun" | "dash" | "blast" }
  | { k: "chip"; x: number; y: number; a: number }
  | { k: "boom"; x: number; y: number; r: number }
  | { k: "wall"; x: number; y: number; a: number }
  | { k: "break"; x: number; y: number; a: number }
  | { k: "smash"; x: number; y: number; kind: string }
  | { k: "fizzle"; x: number; y: number }
  | { k: "dash"; id: string; a: number }
  | { k: "throw"; id: string }
  | { k: "boo"; x: number; y: number; r: number; id: string; to: string[] }
  | { k: "fall"; id: string; by: string };
