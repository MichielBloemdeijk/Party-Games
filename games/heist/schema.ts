import { schema, t, type SchemaType } from "@colyseus/schema";
import { matchFields, playerFields } from "../../core/shared/schema.ts";

// x and y are the ground. `team` is the crew of this robbery, 1 to 4, and also the number of its car.
export const Player = schema({
  ...playerFields(),
  // Predicted by the client (see move.ts)
  x: t.float64().default(0), y: t.float64().default(0),
  vx: t.float64().default(0), vy: t.float64().default(0), // pushes, which fade out
  mx: t.float64().default(0), my: t.float64().default(0), // walking
  dashT: t.float64().default(0), dashX: t.float64().default(0), dashY: t.float64().default(0),
  stun: t.float64().default(0), // seconds without steering
  pace: t.float64().default(1), // walking speed with what you carry
  full: t.boolean().default(false), // hands full, so no dash
  fixed: t.boolean().default(false), // something else moves you: a piano, a car, handcuffs
  // Set by the server
  hold: t.string().default(""), // which loot
  grip: t.float32().default(0), // where around something big, 0 to 1
  can: t.string().default(""), // what the first button does right now
  busy: t.float32().default(0), // how far you are with a lock or a telephone, 0 to 1
  cuffs: t.float32().default(0), // seconds
  safe: t.float32().default(0), // seconds in which guards leave you alone
  seat: t.uint8().default(0), // in which car
  bumper: t.uint8().default(0), // behind which car
  back: t.float32().default(0), lean: t.float32().default(0), // how far behind it, and to which side of the road
  belt: t.float32().default(0), // how tight you sit: 1 is just sat down, 0 is loose
  guard: t.float32().default(0), // time left to absorb a hit on the road
  pulls: t.uint8().default(0), // at which car you pull somebody out
  row: t.uint8().default(0), // 0 has the arm of whoever is inside, 1 holds on to him, and so on
  left: t.boolean().default(false), // the cars left without you, so now you are a guard
  shortcut: t.boolean().default(false), // can cut ahead of a car once on foot
  whistleCd: t.float32().default(0),
  // This robbery, in thousands. The total is in `kos`.
  take: t.float32().default(0),
  cut: t.float32().default(0), bonus: t.float32().default(0), // car share and carrying bonus at payday
  end: t.string().default(""), // seat, bumper, left or none
}, "HeistPlayer");
export type Player = SchemaType<typeof Player>;
export const PREDICTED = ["x", "y", "vx", "vy", "mx", "my", "aim", "dashT", "dashX", "dashY", "dashCd", "stun", "pace", "full", "fixed", "alive"] as const;

export const LIE = 0, HELD = 1, FLY = 2;
export const Loot = schema({
  kind: t.string(),
  x: t.float32().default(0), y: t.float32().default(0), a: t.float32().default(0),
  state: t.uint8().default(LIE),
  value: t.float32().default(0),
  awake: t.boolean().default(false), // the goose is angry, or the guard on the sofa is gone
  prize: t.boolean().default(false), // the one that everybody wants
}, "HeistLoot");
export type Loot = SchemaType<typeof Loot>;

export const WALK = 0, LOOK = 1, CHASE = 2, DIZZY = 3;
export const Guard = schema({
  x: t.float32().default(0), y: t.float32().default(0), a: t.float32().default(0),
  mood: t.uint8().default(WALK),
  sure: t.float32().default(0), // how sure he is that he sees somebody, 0 to 1
}, "HeistGuard");
export type Guard = SchemaType<typeof Guard>;

export const Car = schema({
  seats: t.uint8().default(1),
  duo: t.boolean().default(false), driver: t.string().default(""),
  keyX: t.float32().default(-1), keyY: t.float32().default(-1), hasKey: t.boolean().default(false),
  total: t.float32().default(0), gateCash: t.float32().default(0),
  things: t.uint8().default(0),
  cargo: t.string().default(""), // JSON rows of [loot kind, count, value] in the trunk
  haul: t.float32().default(0), // value of the next item a thief can take
  s: t.float32().default(0), side: t.float32().default(0), // where on the road
  escaped: t.boolean().default(false), // through the roadblock
  gone: t.boolean().default(false), // driving
  depart: t.float32().default(0), // solo driver's countdown at the pickup bay
  out: t.float32().default(0), speed: t.float32().default(0), // distance at the exit, speed on the road
  gate: t.float32().default(0), lane: t.int8().default(0), open: t.boolean().default(false),
  passed: t.uint16().default(0), cleared: t.uint16().default(0),
  beep: t.float32().default(0), // seconds in which nobody can steal from it
  who: t.string().default(""), tug: t.float32().default(0), // who is being pulled out, and how far, 0 to 1
  gap: t.float32().default(0), // how far away the police is, in the chase
}, "HeistCar");
export type Car = SchemaType<typeof Car>;
/** A snapshot works for somebody who joins after the car was loaded, too. */
export const cargoOf = (car: Car): [kind: string, count: number, value: number][] => car.cargo ? JSON.parse(car.cargo) : [];

/** A traffic cone in the air, or water on the floor. */
export const Bit = schema({ kind: t.string(), x: t.float32().default(0), y: t.float32().default(0), a: t.float32().default(0), r: t.float32().default(0.7) }, "HeistBit");
export type Bit = SchemaType<typeof Bit>;

/** plan: look around. quiet: nobody knows. alarm: get a seat. door: the doors are shut, and somebody has no seat. chase: the cars leave. tally: who got what. */
export type Stage = "plan" | "quiet" | "alarm" | "door" | "chase" | "tally";
export const HeistState = schema({
  ...matchFields({ mode: "evening", level: "museum", bots: 5 }),
  players: t.map(Player),
  loot: t.map(Loot),
  guards: t.array(Guard),
  cars: t.array(Car),
  bits: t.map(Bit),
  stage: t.string().default("quiet"),
  clock: t.float32().default(0), // seconds left in this stage
  heist: t.uint8().default(1),
  building: t.string().default("museum"), // id in content.levels. Later robberies are somewhere else
  place: t.string().default(""), // see packPlace
  locks: t.array("uint8"), // per door: 0 is open, 100 is untouched
  broken: t.array("uint16"), // squares with a desk that is in pieces now
  slow: t.float32().default(1), // how fast time goes
  bins: t.array("uint8"), // per bin next to the road: 1 is knocked over
  got: t.uint8().default(0), // which car has the prize
  heat: t.float32().default(0), // how much noise the building heard, 0 to 1
  dark: t.float32().default(0), // seconds without power
  phone: t.float32().default(0), // seconds until it works again
  botLevel: t.string().default("medium"),
}, "HeistState");
export type HeistState = SchemaType<typeof HeistState>;

export const Input = schema({
  mx: t.float32().default(0), my: t.float32().default(0),
  a: t.boolean().default(false), b: t.boolean().default(false), c: t.boolean().default(false),
}, "HeistInput");
/** a: primary action. b: dash, throw or defend. c: whistle, exit, shortcut or open a gate. */
export interface Command { mx: number; my: number; a: boolean; b: boolean; c: boolean }
export const IDLE: Command = { mx: 0, my: 0, a: false, b: false, c: false };

/** One-shot effects. `id` is a player, a loot or a car, `n` a number that matters, `a` a direction. */
export type GateResult = "clear" | "closed" | "crash";
export type Fx =
  | { k: "master" | "guard" | "saved" | "gate" | "cover" | GateResult; id: string; x: number; y: number; n: number; a: number }
  | { k: "grab" | "drop" | "throw" | "catch" | "load" | "steal" | "bump" | "heave" | "honk" | "bite" | "wake" | "splash"
    | "open" | "ram" | "whistle" | "shove" | "spot" | "caught" | "free" | "wriggle" | "camera" | "phone" | "dark" | "alarm"
    | "sit" | "pull" | "kick" | "go" | "bin" | "cling" | "fall" | "cone" | "hit" | "tally" | "tick" | "smash" | "laser" | "full" | "shut" | "tug" | "prize" | "belt" | "spill" | "junk" | "ram2" | "block" | "shortcut"; id: string; x: number; y: number; n: number; a: number }
  /** A short text that floats up from a spot. */
  | { k: "say"; x: number; y: number; text: string; good: boolean; id: string };

/** Use the same tie breakers in the match and on the podium. */
const seat = (p: Player) => (p.end === "seat" ? 2 : p.end === "bumper" ? 1 : 0);
export const better = (a: Player, b: Player): number => b.kos - a.kos || b.take - a.take || seat(b) - seat(a) || a.falls - b.falls;
