import { schema, t, type SchemaType } from "@colyseus/schema";
import { matchFields, playerFields } from "../../core/shared/schema.ts";

// A player can have 63 fields, and that is how many there are.
// x and y are the ground and z is up. `aim` is where the nose points: it keeps counting and never jumps from pi to -pi.
export const Player = schema({
  ...playerFields(), // place in `place`, points of the Grand Prix in `kos`, falls off the road in `falls`
  // ---- the car itself, also moved by the page of whoever drives it (drive.ts)
  x: t.float64().default(0), y: t.float64().default(0), z: t.float64().default(0),
  vx: t.float64().default(0), vy: t.float64().default(0), vz: t.float64().default(0),
  yaw: t.float64().default(0), // how fast it turns
  steer: t.float64().default(0), // the wheel, -1 left .. 1 right
  path: t.uint8().default(0), // 0 is the lap, and then the shortcuts
  s: t.float64().default(0), // metres along that
  lat: t.float64().default(0), // metres to the right of the middle
  drift: t.int8().default(0), // -1 left, 1 right
  loose: t.float64().default(0), // 0 grips .. 1 slides
  spark: t.float64().default(0), // seconds of drifting, for the stages. Below zero just after a drift: see stageAfter in drive.ts
  power: t.float64().default(50), // the battery, 0 to 100
  boosting: t.boolean().default(false),
  kick: t.float64().default(0), // seconds of push left, after a drift or a pad
  surge: t.float64().default(0), // seconds of Surge left
  spin: t.float64().default(0), // seconds of spinning left
  safe: t.float64().default(0), // seconds in which nothing can hit you
  ghost: t.float64().default(0), // seconds in which others drive through you
  back: t.float64().default(0), // fallen: seconds until you are back
  lost: t.float64().default(0), // seconds without road below, or standing still
  air: t.float64().default(0), // seconds since the wheels left the ground
  trick: t.float64().default(0), // -1 or 1 for a trick in the air that pays when you land
  held: t.boolean().default(false), // the drift key was down already
  bog: t.float64().default(0), // seconds of slow start after jumping the lights
  tow: t.float64().default(0), // seconds that a Tow Drone still pulls you
  // ---- what the server knows
  draft: t.float32().default(0), // 0..1 right behind somebody
  wing: t.boolean().default(false),
  slow: t.float32().default(1), // top speed behind the Safety Car
  help: t.float32().default(0), // 0..1 what whoever is behind gets
  lap: t.uint8().default(0), // 1 is the first one
  far: t.float32().default(0), // metres since the start line, all laps together
  place: t.uint8().default(0), // in this race now, and in the results of the match
  gap: t.float32().default(0), // seconds behind the first one
  ahead: t.float32().default(0), // seconds behind whoever is in front of you
  lapTime: t.float32().default(0), // of the lap you are in
  best: t.float32().default(0), // fastest lap of this race
  time: t.float32().default(0), // of the whole race, once you are there. 0 = still driving
  came: t.int8().default(0), // place in this race once it is over, because in the results `place` is about the whole match. Below 0: still driving then, so `time` is what it was going to be
  item: t.string().default(""), // what you hold
  roll: t.float32().default(0), // seconds until you know what it is
  bag: t.float32().default(0), // seconds of Airbag left
}, "RacePlayer");
export type Player = SchemaType<typeof Player>;
/** Everything of a car that its own page works out in advance. */
export const PREDICTED = ["x", "y", "z", "vx", "vy", "vz", "aim", "yaw", "steer", "path", "s", "lat", "drift", "loose", "spark", "power", "boosting", "kick", "surge", "spin", "safe", "ghost", "back", "lost", "air", "trick", "held", "bog", "tow"] as const;

/** A cone on the road, or a Toy Car on its way. */
export const Thing = schema({
  kind: t.string(), // cone | toy | gold, a battery for whoever is alone
  x: t.float32().default(0), y: t.float32().default(0), z: t.float32().default(0), a: t.float32().default(0),
  owner: t.string().default(""), target: t.string().default(""),
}, "RaceThing");
export type Thing = SchemaType<typeof Thing>;

export const RaceState = schema({
  ...matchFields({ mode: "grandprix", level: "harbour", bots: 7 }),
  players: t.map(Player),
  botLevel: t.string().default("medium"),
  /** While phase is "playing": intro (the next track) | lights | race | flag (the first one is there) | table (points). */
  stage: t.string().default("intro"),
  /** Seconds since the stage began. */
  clock: t.float32().default(0),
  /** Seconds left for whoever is still driving, in the stage "flag". */
  left: t.float32().default(0),
  /** The level of this race: in a Grand Prix that changes, and `level` is only the first one. */
  track: t.string().default("harbour"),
  race: t.uint8().default(0), // 0 is the first one
  races: t.uint8().default(1),
  laps: t.uint8().default(3),
  lights: t.uint8().default(0), // how many are on
  things: t.map(Thing),
  taken: t.string().default(""), // per item box a 1 when it is empty
  cells: t.string().default(""), // the same for the small batteries
  final: t.boolean().default(false), // the last lap, for everybody at once
  // The Safety Car, when there is one
  safety: t.float32().default(0), // seconds left
  safetyS: t.float32().default(0), safetyFor: t.string().default(""),
  record: t.float32().default(0), recordBy: t.string().default(""), // fastest lap of this race
}, "RaceState");
export type RaceState = SchemaType<typeof RaceState>;

export const Input = schema({
  steer: t.float32().default(0), // -1 left .. 1 right
  gas: t.boolean().default(false), // the page always says yes. Nobody there means no gas
  brake: t.boolean().default(false),
  drift: t.boolean().default(false),
  boost: t.boolean().default(false),
  item: t.boolean().default(false),
  help: t.boolean().default(true), // the steering help
}, "RaceInput");
export interface Command { steer: number; gas: boolean; brake: boolean; drift: boolean; boost: boolean; item: boolean; help: boolean }
export const IDLE: Command = { steer: 0, gas: false, brake: false, drift: false, boost: false, item: false, help: true };

/** Things that happened, for sounds, effects and words on the screen. Where and how fast is in the state. */
export type Fx =
  | { k: "light"; n: number } | { k: "go" }
  | { k: "start"; id: string; t: number } // how fast somebody reacted. Below 0: too early
  | { k: "wall"; id: string; p: number } // p = how hard, 0..1
  | { k: "bump"; id: string; by: string; p: number }
  | { k: "drift"; id: string; n: number } // let go at stage n
  | { k: "snap"; id: string; n: number } // boosted right after a drift that had stage n
  | { k: "pad"; id: string } | { k: "surge"; id: string } | { k: "wing"; id: string }
  | { k: "trick"; id: string } | { k: "land"; id: string; p: number }
  | { k: "fall"; id: string } | { k: "back"; id: string }
  | { k: "pass"; id: string; of: string; n: number } // somebody went past somebody else, and is now nth
  | { k: "sector"; id: string; n: number; t: number; best: 0 | 1 | 2 } // 1 = your best, 2 = the best of all
  | { k: "lap"; id: string; n: number; t: number; best: 0 | 1 | 2 }
  | { k: "last"; id: string } // somebody begins the last lap first
  | { k: "finish"; id: string; n: number; t: number }
  | { k: "points"; race: number } // the race is over, and everybody has points
  | { k: "box"; id: string; i: number } | { k: "item"; id: string; item: string } | { k: "use"; id: string; item: string }
  | { k: "alone"; id: string } // golden batteries drop in front of somebody who is alone
  | { k: "gold"; id: string } // and drove over one of them
  | { k: "cell"; id: string; i: number } // drove over a small battery
  | { k: "shove"; id: string; by: string } // boosted into the side of somebody
  | { k: "hit"; id: string; by: string; item: string } | { k: "saved"; id: string; by: string; item: string }
  | { k: "stopped"; id: string; x: number; y: number; z: number } // a Toy Car that was after this one hit a cone
  | { k: "safety"; id: string; by: string };
