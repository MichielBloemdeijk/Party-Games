import { rngFrom } from "../../core/shared/random.ts";
import type { Entry, World } from "./spec.ts";

/** Everything that can happen in a part of the road. The settings of a level say which ones it has. */
export const MOMENTS = ["hill", "bridge", "tunnel", "dog", "storm", "fork", "gap", "piano", "cows", "mud", "rain", "crossing", "station", "kebab", "bike"] as const;
export type Moment = (typeof MOMENTS)[number];
export type Kind = Moment | "road" | "stop" | "last" | "?";
export const TITLE: Record<Kind, [name: string, what: string]> = {
  road: ["Open Road", "Something to drink further on"],
  hill: ["The Hill", "Up costs legs. Down goes by itself, a bit too fast"],
  bridge: ["The Rope Bridge", "The more people on it, the more it swings"],
  tunnel: ["The Tunnel", "One lamp for everybody, and there are holes in the road"],
  dog: ["The Farm Dog", "It loves sandwiches. Otherwise it takes the last one"],
  storm: ["The Storm", "Walk arm in arm, or behind somebody"],
  fork: ["Left or Right?", "The driver follows whoever is last"],
  gap: ["The Shortcut", "On the right, but only for the first few"],
  piano: ["The Piano", "It has to come along. Push it with at least two"],
  cows: ["Cows", "They have all the time in the world"],
  mud: ["The Mud", "There is a dry path, for about one person"],
  rain: ["Rain", "There is one umbrella. Stay close to it"],
  crossing: ["The Train", "Over the rails you are safe. In front of them the bus is coming"],
  station: ["Petrol Station", "Hot coffee, if you dare to leave the road for it"],
  kebab: ["The Kebab Van", "There are only two left. Grab one, or grab it from a friend"],
  bike: ["A Friend on a Bike", "There is room for one on the back"],
  stop: ["Bus Stop", "Stand still to rest your legs, for as long as you dare"],
  last: ["The Last Stretch", "No more warnings. First at the snack bar wins"],
  "?": ["", ""],
};

/** Makes a road: a moment for every part, bus stops in between, and the last stretch. */
export function makeRoute(level: Entry<"levels">, mode: Entry<"modes">, rng: () => number): Kind[] {
  const known = level.moments.split(",").map((m) => m.trim()).filter((m): m is Moment => (MOMENTS as readonly string[]).includes(m)), route: Kind[] = ["road"], parts = Math.floor(mode.parts), stops = Math.floor(mode.stops);
  let deck: Moment[] = [];
  while (route.length < parts) {
    if (stops && route.length % stops === 0) { route.push("stop"); continue; }
    if (!known.length) { route.push("road"); continue; }
    if (!deck.length) deck = [...known];
    // A fork needs a part to choose, and nothing happens twice in a row.
    const at = route.length, room = parts - at > 1 && !(stops && (at + 1) % stops === 0), fits = deck.filter((m) => m !== route[at - 1] && (m !== "fork" || room)), from = fits.length ? fits : known.filter((m) => m !== "fork"), next = from[Math.floor(rng() * from.length)] ?? "road";
    const i = deck.indexOf(next as Moment);
    if (i >= 0) deck.splice(i, 1);
    route.push(next);
    if (next === "fork") route.push("?");
  }
  route.push("last");
  return route;
}
/** What a fork offers, the same for everybody who looks. */
export function choices(level: Entry<"levels">, seed: number, part: number): [Kind, Kind] {
  // A hill changes the road that you already see.
  const known = [...new Set(level.moments.split(",").map((m) => m.trim()))].filter((m) => (MOMENTS as readonly string[]).includes(m) && m !== "fork" && m !== "hill") as Kind[], rng = rngFrom(seed + part * 77);
  const a = known.splice(Math.floor(rng() * known.length), 1)[0] ?? "road", b = known[Math.floor(rng() * known.length)] ?? "road";
  return [a, b];
}

const split = new Map<string, Kind[]>();
export function parts(route: string): Kind[] {
  let r = split.get(route);
  if (!r) { if (split.size > 50) split.clear(); split.set(route, (r = route.split(",") as Kind[])); }
  return r;
}
export interface Spot { kind: Kind; part: number; /** Metres into this part. */ u: number }
export function spot(route: string, W: World, x: number): Spot {
  const r = parts(route), part = Math.max(0, Math.min(r.length - 1, Math.floor(x / W.part)));
  return { kind: r[part], part, u: x - part * W.part };
}
/** Where the snack bar is. */
export const finish = (route: string, W: World, mode: Entry<"modes">): number => (parts(route).length - 1) * W.part + mode.stretch;

const smooth = (t: number) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };
export const HILL = 7.6;
/** Where each moment is, as a part of the length. */
export const ZONE: Record<Moment | "stop", [from: number, to: number]> = {
  hill: [0.08, 0.95], bridge: [0.28, 0.72], tunnel: [0.2, 0.86], dog: [0.1, 0.95], storm: [0.08, 0.92], fork: [0.1, 0.84], gap: [0.24, 0.82], piano: [0.12, 0.86], cows: [0.2, 0.86], mud: [0.18, 0.84], stop: [0.36, 0.66],
  rain: [0.06, 0.94], crossing: [0.5, 0.56], station: [0.34, 0.66], kebab: [0.46, 0.58], bike: [0.06, 0.94],
};
export const within = (s: Spot, kind: Moment | "stop", W: World): boolean => s.kind === kind && s.u >= ZONE[kind][0] * W.part && s.u <= ZONE[kind][1] * W.part;

/** Where a fork really goes two ways: from here to there is a ditch in the middle, and nobody crosses it. */
export const SPLIT: readonly [number, number] = [0.33, 0.86], DITCH = 0.75;
export const inSplit = (s: Spot, W: World): boolean => s.kind === "fork" && s.u >= SPLIT[0] * W.part && s.u <= SPLIT[1] * W.part;
export const sideOf = (y: number): -1 | 1 => (y < 0 ? -1 : 1);
/** Is there a ditch between these two? */
export const apart = (route: string, W: World, a: { x: number; y: number }, b: { x: number; y: number }): boolean => sideOf(a.y) !== sideOf(b.y) && (inSplit(spot(route, W, a.x), W) || inSplit(spot(route, W, b.x), W));

/** How high the road is. */
export function height(route: string, W: World, x: number): number {
  const s = spot(route, W, x), f = s.u / W.part, roll = Math.sin(x * 0.021) * 0.7 + Math.sin(x * 0.0083 + 2) * 1.4;
  return s.kind === "hill" ? roll + HILL * (smooth((f - 0.08) / 0.5) - smooth((f - 0.62) / 0.33)) : roll;
}
export const slope = (route: string, W: World, x: number): number => height(route, W, x + 0.5) - height(route, W, x - 0.5);

export const BRIDGE = 1.55, DRY = 1.05, LANE = 4.1, LANES = 6.2;
/** The middle of the dry path through the mud. */
export const dry = (seed: number, W: World, u: number): number => {
  const f = u / W.part, open = Math.min(1, (f - ZONE.mud[0]) * 12, (ZONE.mud[1] - f) * 12);
  return Math.sin(u * 0.105 + (seed % 7)) * 1.9 * Math.max(0, open);
};
export interface Hole { x: number; y: number; r: number }
const holes = new Map<string, Hole[]>();
/** The holes in a tunnel. */
export function holesIn(seed: number, part: number, W: World): Hole[] {
  const key = `${seed} ${part} ${W.part}`;
  let list = holes.get(key);
  if (!list) {
    const rng = rngFrom(seed + part * 131), [a, b] = ZONE.tunnel;
    list = [];
    for (let x = (a + 0.05) * W.part; x < (b - 0.03) * W.part; x += 4.6 + rng() * 2.4) list.push({ x: part * W.part + x, y: (rng() * 2 - 1) * 2.3, r: 0.6 });
    if (holes.size > 40) holes.clear();
    holes.set(key, list);
  }
  return list;
}

/** Where the rails cross the road, in metres into the part, and how far the barriers are from the middle. */
export const rails = (part: number, W: World): number => (part + 0.53) * W.part;
export const BARRIER = 3.2;
/** Next to the petrol station the ground is tarmac, up to here. */
export const YARD = 9.4;

export interface Bump { x: number; y: number; kind: "branch" | "brick" | "pothole" | "bag" }
const bumps = new Map<string, Bump[]>(), QUIET: readonly Kind[] = ["road", "hill", "rain", "station", "kebab", "bike", "crossing", "fork", "gap", "last"];
/** What lies on the road to stumble over: always the same for everybody on this road. */
export function bumpsIn(seed: number, part: number, W: World, kind: Kind): Bump[] {
  if (!QUIET.includes(kind)) return NONE;
  const key = `${seed} ${part} ${W.part} ${kind}`;
  let list = bumps.get(key);
  if (!list) {
    const rng = rngFrom(seed + part * 197 + 5);
    list = [];
    for (let u = (part ? 0.06 : 0.3) * W.part; u < 0.95 * W.part; u += 9 + rng() * 17) list.push({ x: part * W.part + u, y: (rng() * 2 - 1) * (W.half - 0.6), kind: (["branch", "brick", "pothole", "bag"] as const)[Math.floor(rng() * 4)] });
    if (bumps.size > 60) bumps.clear();
    bumps.set(key, list);
  }
  return list;
}
const NONE: Bump[] = [];
