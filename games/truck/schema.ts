import { schema, t, type SchemaType } from "@colyseus/schema";
import { matchFields, playerFields } from "../../core/shared/schema.ts";
import type { Content } from "./spec.ts";

/** What is only counted for the silly titles at the end: hoots, giraffes of others you woke, your own that woke up, loads left in a yard without parking, and swims. */
export const Tale = schema({ hoots: t.uint16().default(0), woke: t.uint8().default(0), woken: t.uint8().default(0), dumps: t.uint8().default(0), dips: t.uint8().default(0) }, "TruckTale");
export type Tale = SchemaType<typeof Tale>;

// x and y are the ground, dir and tail are angles that go on past a full circle. See Rig in drive.ts.
export const Player = schema({
  ...playerFields(),
  // Predicted by the client (see drive.ts)
  x: t.float64().default(0), y: t.float64().default(0), dir: t.float64().default(0),
  v: t.float64().default(0), u: t.float64().default(0), yaw: t.float64().default(0), steer: t.float64().default(0),
  tail: t.float64().default(0), tw: t.float64().default(0), ox: t.float64().default(0), oy: t.float64().default(0),
  sway: t.float64().default(0), swayV: t.float64().default(0),
  tank: t.float64().default(1), burn: t.boolean().default(false),
  stun: t.float64().default(0), slip: t.float64().default(0), draft: t.float64().default(0),
  tow: t.string().default(""), // the kind of load, an id in content.loads
  gear: t.string().default(""), // an id in content.gear
  // Set by the server
  trailer: t.string().default(""), // which trailer, an id in state.trailers
  can: t.string().default(""), // what the hitch button does right now: hitch, steal, unhook, dump or drop
  what: t.string().default(""), // with whom or with which trailer
  tug: t.float32().default(0), // how far you are with stealing, 0 to 1
  thief: t.string().default(""), // who is stealing from you right now
  grade: t.uint8().default(0), // how good this parking is so far, 0 to 100. 0 when you are not in a bay
  dock: t.int8().default(-1), // which bay
  safe: t.float32().default(0), // seconds in which nobody can steal from you
  back: t.float32().default(0), // seconds since you were put back on the road, below 0
  honkCd: t.float32().default(0),
  picked: t.uint8().default(0), // which of the three things in the shop, from 1
  goose: t.float32().default(0), // seconds in which an angry goose sits in the cab and hoots
  guest: t.uint8().default(0), // a hitchhiker in the cab: which look, from 1. 0 is nobody
  // This match, for the tables and the podium. The money is in `kos`
  loads: t.uint8().default(0), perfects: t.uint8().default(0), stolen: t.uint8().default(0), lost: t.uint8().default(0), shaves: t.uint16().default(0), dents: t.uint16().default(0),
  best: t.uint16().default(0), // the most for one load
  earned: t.uint16().default(0), // this shift
  place: t.uint8().default(0),
  tale: t.ref(Tale), // a player has no room for more than 64 fields, so new things that are only counted go in here
  gearCd: t.float32().optional(), // seconds until a hoot can push trucks or spill soup again
}, "TruckPlayer");
export type Player = SchemaType<typeof Player>;
export const PREDICTED = ["x", "y", "dir", "v", "u", "yaw", "steer", "tail", "tw", "ox", "oy", "sway", "swayV", "tank", "burn", "stun", "slip", "draft", "tow", "gear", "alive"] as const;

/** A trailer with its load. While somebody pulls it, x, y and a are where that is, a few times a second. The page draws it behind that truck. */
export const Trailer = schema({
  kind: t.string(), // an id in content.loads
  x: t.float32().default(0), y: t.float32().default(0), a: t.float32().default(0),
  to: t.uint8().default(0), // which yard it has to go to
  pay: t.uint16().default(0), // when nothing goes wrong
  left: t.float32().default(1), // how much of the load is still good, 0 to 1
  mood: t.float32().default(0), // for a giraffe: 0 sleeps, 1 is wide awake
  awake: t.float32().default(0), // seconds of panic left
  by: t.string().default(""), // who pulls it
  home: t.uint8().default(0), // the yard where it waits
  stand: t.int8().default(-1), // where in that yard, or -1 when it is on the road
  woke: t.uint8().default(0), // how often a giraffe woke up
  steals: t.uint8().default(0), // how often it was stolen. Every time makes it worth more
  rush: t.uint8().default(0), // seconds in which it pays extra, because somebody wants it right now. 0 when nobody does
  rope: t.uint8().default(0), // how often parking it went wrong. The dock helps more every time, and from the second time on somebody pulls it in
}, "TruckTrailer");
export type Trailer = SchemaType<typeof Trailer>;

/** A small car of somebody who only wants to go home. */
export const Car = schema({ x: t.float32().default(0), y: t.float32().default(0), dir: t.float32().default(0), dizzy: t.float32().default(0) }, "TruckCar");
export type Car = SchemaType<typeof Car>;
/** Soup on the road. */
export const Spill = schema({ x: t.float32(), y: t.float32(), r: t.float32(), life: t.float32() }, "TruckSpill");
export type Spill = SchemaType<typeof Spill>;

/** Geese that cross the road in a row. The first one is here, and the others walk `GOOSE` metres behind each other. */
export const Geese = schema({ x: t.float32(), y: t.float32(), dir: t.float32(), n: t.uint8(), fly: t.float32().default(0) /* seconds since something scared them, 0 while they walk */ }, "TruckGeese");
export type Geese = SchemaType<typeof Geese>;
export const GOOSE = 1.3;
/** Somebody with a thumb up beside the road, who looks at it. */
export const Hiker = schema({ x: t.float32(), y: t.float32(), dir: t.float32(), look: t.uint8() }, "TruckHiker");
export type Hiker = SchemaType<typeof Hiker>;
/** A speed camera beside the road, which looks across it. It remembers who was the fastest in this shift, in km/h. */
export const Cam = schema({ x: t.float32(), y: t.float32(), dir: t.float32(), best: t.uint16().default(0), by: t.string().default("") }, "TruckCam");
export type Cam = SchemaType<typeof Cam>;

/** Five coins in a row on a road. `coinAt` in coins.ts says where each of them lies. */
export const Coins = schema({
  road: t.uint8(), s: t.float32(), off: t.float32(), // which road, how far along it, and how far to the right of its middle
  left: t.uint8().default(31), // one bit for every coin that is still there
  n: t.uint8().default(3), // dollars for each
  lost: t.boolean().default(false), // knocked out of somebody, and soon gone
}, "TruckCoins");
export type Coins = SchemaType<typeof Coins>;

/** shift: drive. rest: who has what, and choose something for the truck. */
export type Stage = "shift" | "rest" | "end";
export type Weather = "dusk" | "night" | "storm" | "rush";
export const TruckState = schema({
  ...matchFields({ mode: "evening", level: "pudding", bots: 5 }),
  players: t.map(Player),
  trailers: t.map(Trailer),
  cars: t.array(Car),
  spills: t.map(Spill),
  geese: t.map(Geese), hikers: t.map(Hiker), cams: t.array(Cam), coins: t.map(Coins),
  want: t.array("float32"), // per yard: how badly they want something there. It multiplies the pay on the signs of loads that go there. 0 means that this yard is closed in this shift
  stage: t.string().default("shift"),
  shift: t.uint8().default(1),
  weather: t.string().default("dusk"), next: t.string().default("night"),
  clock: t.float32().default(0), // seconds left in this stage
  wind: t.float32().default(0),
  gold: t.string().default(""), // the trailer that everybody wants
  goldIn: t.float32().default(0), // seconds until it comes, 0 when it is there or does not come
  shop: t.array("string"), // three ids in content.gear, in the rest
  botLevel: t.string().default("medium"),
}, "TruckState");
export type TruckState = SchemaType<typeof TruckState>;

export const Input = schema({
  steer: t.float32().default(0), gas: t.float32().default(0),
  boost: t.boolean().default(false), hook: t.boolean().default(false), honk: t.boolean().default(false),
  pick: t.uint8().default(0),
}, "TruckInput");
/** steer: -1 is left. gas: below 0 brakes, and then goes backwards. hook: hitch, steal or leave it. pick: something in the shop, from 1. */
export interface Command { steer: number; gas: number; boost: boolean; hook: boolean; honk: boolean; pick: number }
export const IDLE: Command = { steer: 0, gas: 0, boost: false, hook: false, honk: false, pick: 0 };

/** One-shot effects. `id` is who it is about, `by` who did it, `n` a number that matters. */
export type Fx =
  | { k: "hitch" | "drop" | "steal" | "unhook" | "honk" | "wake" | "bang" | "tumble" | "splash" | "lost" | "back" | "shave" | "bump" | "crash" | "boink" | "tug" | "gold" | "goldgone" | "stage" | "buy" | "slip" | "gone"
    /** Drove through geese. One of them got into the cab. A hoot scared them. */ | "geese" | "goose" | "shoo"
    /** Threw the goose out, into the cab of `by` when somebody was close. */ | "out"
    /** A hitchhiker got in, and paid `n`. */ | "guest" | "tip"
    /** Past a speed camera with `n` km/h. `record` is the money for being the fastest so far, and `by` had it before. */ | "flash" | "record"
    /** This yard (`n`) pays double now. */ | "hungry"
    /** A yard wants this one load right now, within `n` seconds. `id` is the trailer. Then somebody brought it (`by`), or it was too late. */ | "order" | "ordered" | "late"
    /** Whoever pulls the golden load gets `n` dollars every second. */ | "shine"
    /** Picked up a coin of `n` dollars. A thief got `n` at once, or somebody ran into your road block. */ | "coin" | "cash" | "block"
    /** A load is ruined and flies apart. `n` is what you still get. It nearly did. Two times it did not fit, so the dock throws a rope. The victim shook off the thief `by`. */ | "burst" | "fright" | "rope" | "shake"; id: string; by: string; x: number; y: number; n: number }
  /** A load is delivered. `grade` is 0 to 100, -1 when it was only left there, or `NOSE` when it was driven in the wrong way around. The pay is base, times what is left, times the parking, times the weather, times `calm` for a giraffe that slept all the way. */
  | { k: "paid"; id: string; x: number; y: number; n: number; grade: number; load: string; depot: number; base: number; left: number; park: number; extra: number; calm: number };

/** The grade of whoever drives into a bay with the nose first. */
export const NOSE = -2;

/** The most money, then the most perfect parkings, the most loads, and the fewest dents. */
export const better = (a: Player, b: Player): number => b.kos - a.kos || b.perfects - a.perfects || b.loads - a.loads || a.dents - b.dents;

/** Weather bonus for ordinary loads. */
export const bonusOf = (weather: string, mode: { rushPay: number; stormPay: number }): number => (weather === "rush" ? mode.rushPay : weather === "storm" ? mode.stormPay : 1);

/** What this load pays in its current condition. Leave out the grade for its value before parking. */
export function deliveryPay(t: Trailer, state: TruckState, content: Content, grade?: number) {
  const R = content.world.main, K = content.loads[t.kind] ?? Object.values(content.loads)[0];
  const mode = content.modes[state.mode] ?? Object.values(content.modes)[0];
  const park = grade === undefined ? 1 : grade === NOSE ? R.nose : grade < 0 ? R.dump : grade >= 99 ? R.flawless : grade >= R.perfectAt ? R.perfect : grade >= R.goodAt ? R.good : R.sloppy;
  const calm = K.trick === "sleeps" && !t.woke ? R.asleep : 1, extra = (K.trick === "gold" ? 1 : bonusOf(state.weather, mode)) * (t.rush ? R.orderPay : 1);
  return { pay: Math.round(t.pay * t.left * park * extra * calm), park, extra, calm };
}

/** What a thing in the shop costs somebody: a part of what they have, and never more than that. The last third gets it for nothing. */
export function priceFor(base: number, p: Player, all: Iterable<Player>, gear?: string): number {
  if (gear && gear === p.gear) return 0;
  const here = [...all].filter((q) => q.inGame), ahead = here.filter((q) => q.kos > p.kos).length;
  if (here.length > 2 && ahead >= Math.ceil((here.length * 2) / 3)) return 0;
  return Math.min(p.kos, Math.max(base, Math.round((p.kos * 0.15) / 10) * 10));
}
