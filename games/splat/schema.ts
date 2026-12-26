import { schema, t, type SchemaType } from "@colyseus/schema";
import { Slot } from "../../core/shared/schema.ts";

// As in Crumble, x and y are the ground. z is height.
export const Player = schema({
  name: t.string().default(""),
  cls: t.string().default(""),
  color: t.uint8().default(0),
  skin: t.string().default("rookie"),
  team: t.uint8().default(0),
  host: t.boolean().default(false),
  owner: t.boolean().default(false), // plays on the PC that runs the server
  ready: t.boolean().default(false),
  inGame: t.boolean().default(true),
  bot: t.boolean().default(false),
  // Predicted by the client (see move.ts)
  x: t.float64().default(0),
  y: t.float64().default(0),
  z: t.float64().default(0),
  vx: t.float64().default(0), // pushes from hits
  vy: t.float64().default(0),
  vz: t.float64().default(0), // jumping and falling
  mx: t.float64().default(0), // walking
  my: t.float64().default(0),
  aim: t.float64().default(0),
  pitch: t.float64().default(0),
  duck: t.float64().default(0), // 0 standing .. 1 crouched
  air: t.float64().default(0), // time since standing on something
  dashT: t.float64().default(0),
  dashX: t.float64().default(0),
  dashY: t.float64().default(0),
  dashCd: t.float64().default(0),
  alive: t.boolean().default(true),
  // Server only
  a: t.ref(Slot),
  b: t.ref(Slot),
  hp: t.float32().default(100),
  maxHp: t.float32().default(100),
  shield: t.float32().default(0),
  barrierCd: t.float32().default(0),
  wins: t.uint8().default(0),
  kos: t.uint16().default(0),
  falls: t.uint16().default(0), // times splatted
}, "PaintPlayer");
export type Player = SchemaType<typeof Player>;
export const PREDICTED = ["x", "y", "z", "vx", "vy", "vz", "mx", "my", "aim", "pitch", "duck", "air", "dashT", "dashX", "dashY", "dashCd", "alive"] as const;

/** Only the start is synced; both sides compute the same curve from it. */
export const Ball = schema({
  x: t.float32(), y: t.float32(), z: t.float32(), vx: t.float32(), vy: t.float32(), vz: t.float32(), weapon: t.string(), owner: t.string(),
}, "Ball");
export type Ball = SchemaType<typeof Ball>;

export const Grenade = schema({
  x: t.float32(), y: t.float32(), z: t.float32(), fuse: t.float32(), weapon: t.string(), owner: t.string(),
}, "Grenade");
export type Grenade = SchemaType<typeof Grenade>;

export const Bunker = schema({
  x: t.float64(), y: t.float64(), z: t.float64(), a: t.float64(), len: t.float64(), tall: t.float64(), hp: t.float32(), maxHp: t.float32(), life: t.float32(), owner: t.string(),
}, "Bunker");
export type Bunker = SchemaType<typeof Bunker>;

export const PaintState = schema({
  players: t.map(Player),
  bullets: t.map(Ball),
  bombs: t.map(Grenade),
  barriers: t.map(Bunker),
  mode: t.string().default("practice"),
  level: t.string().default("towers"),
  phase: t.string().default("playing"), // lobby | countdown | playing | results
  timer: t.float32().default(0),
  winner: t.string().default(""),
  teamWins: t.array("uint8"),
  joinUrl: t.string().default(""),
  botMode: t.string().default("wander"), // still | wander | fight
  botLevel: t.string().default("medium"), // an entry of the bots settings
  botCount: t.uint8().default(5),
  openAdmin: t.boolean().default(false),
  content: t.string().default("{}"),
}, "PaintState");
export type PaintState = SchemaType<typeof PaintState>;

export const Input = schema({
  mx: t.float32().default(0),
  my: t.float32().default(0),
  aim: t.float32().default(0),
  pitch: t.float32().default(0),
  a: t.boolean().default(false),
  b: t.boolean().default(false),
  barrier: t.boolean().default(false),
  dash: t.boolean().default(false),
  jump: t.boolean().default(false),
  duck: t.boolean().default(false),
  reload: t.boolean().default(false),
}, "PaintInput");
export interface Command { mx: number; my: number; aim: number; pitch: number; a: boolean; b: boolean; barrier: boolean; dash: boolean; jump: boolean; duck: boolean; reload: boolean }
export const IDLE: Command = { mx: 0, my: 0, aim: 0, pitch: 0, a: false, b: false, barrier: false, dash: false, jump: false, duck: false, reload: false };

/** One-shot effects sent alongside the state. */
export type Fx =
  | { k: "shot"; id: string; w: string }
  | { k: "splat"; x: number; y: number; z: number; nx: number; ny: number; nz: number; by: string; s: number }
  | { k: "hit"; x: number; y: number; z: number; a: number; id: string; by: string; damage: number; head: boolean }
  | { k: "out"; x: number; y: number; z: number; id: string; by: string; w: string }
  | { k: "boom"; x: number; y: number; z: number; r: number; by: string }
  | { k: "bounce"; x: number; y: number; z: number }
  | { k: "wall"; x: number; y: number; z: number }
  | { k: "break"; x: number; y: number; z: number }
  | { k: "dash"; id: string }
  | { k: "throw"; id: string };
