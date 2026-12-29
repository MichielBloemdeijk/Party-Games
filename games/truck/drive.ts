import { TRAILER, type Box, type Country, type Ground } from "./country.ts";
import type { Command } from "./schema.ts";
import type { GearDef, LoadDef, Rules } from "./spec.ts";

/**
 * A truck and its trailer. x and y are where the trailer hangs, which is also the back axle. The cab is in front of that.
 * Angles only go on, also past a full circle, so that a browser can draw what is in between.
 */
export interface Rig {
  x: number; y: number; dir: number;
  /** Speed ahead, and sliding to the right. */
  v: number; u: number;
  yaw: number; steer: number;
  /** Which way the trailer points, and how fast that changes. */
  tail: number; tw: number;
  /** Where the trailer still is, compared to where it hangs. It is pulled in after hitching. */
  ox: number; oy: number;
  /** How far the load leans to the right, or forwards. Past 1 it goes wrong. */
  sway: number; swayV: number;
  tank: number; burn: boolean;
  /** Seconds without control, and on something slippery. */
  stun: number; slip: number;
  /** Riding behind somebody, 0 to 1. */
  draft: number;
  /** The kind of load, or "". */
  tow: string; gear: string; alive: boolean;
}
export interface DriveWorld {
  rules: Rules; country: Country; frozen: boolean;
  loads: Record<string, LoadDef>; gear: Record<string, GearDef>;
  /** Of the road: 1 is dry. */
  grip: number;
  /** Pushes trailers to the right, seen from the north. */
  wind: number;
  /** How much the dock helps whoever drives now more than others, 0 to 1. At 1 somebody pulls the trailer in with a rope. */
  rope: number;
  /** Server only. `part` is 0 for the cab and 1 for the trailer. */
  onHit?(hard: number, x: number, y: number, part: number): void;
}

/** Circles that together are about a truck and a trailer: metres in front of the hitch, and how big. */
export const CAB = [[0.2, 1.4], [3.1, 1.4]] as const, BOX = [[-1.6, 1.3], [-4.3, 1.3], [-7, 1.3], [-8.35, 1.25]] as const;
const G = 13, clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const tame = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Everything a truck can do in one step. The server and the client's prediction both run exactly this, so it must depend only on its arguments. */
export function stepRig(p: Rig, cmd: Command, w: DriveWorld, dt: number): void {
  const R = w.rules, K = p.tow ? w.loads[p.tow] : undefined, T = w.gear[p.gear];
  p.stun = Math.max(0, p.stun - dt); p.slip = Math.max(0, p.slip - dt);
  if (!p.alive || w.frozen) { p.v = p.u = p.yaw = 0; p.burn = false; return; }
  let gas = p.stun > 0 ? 0 : clamp(cmd.gas, -1, 1); const g = w.country.ground(p.x, p.y), cos = Math.cos(p.dir), sin = Math.sin(p.dir);
  const wet = w.grip * (p.slip > 0 ? 0.3 : 1) * (g.hard ? 1 : 0.62), before = p.v;

  // ---- how fast
  p.burn = cmd.boost && p.stun <= 0 && p.v > -0.5 && p.tank > (p.burn ? 0 : 0.12);
  if (p.burn) p.tank = Math.max(0, p.tank - dt / (R.boostTime * (T?.boost ?? 1))); else p.tank = Math.min(1, p.tank + dt / R.boostWait);
  const top = R.speed * (T?.speed ?? 1) * (K?.pace ?? 1) * (g.hard ? 1 : R.offRoad) * (g.ford ? 0.6 : 1) * (1 + (R.draft - 1) * p.draft) * (p.burn ? R.boost : 1), pull = R.power * (T?.power ?? 1) * (K?.pull ?? 1);
  const hill = clamp((w.country.height(p.x + cos * 4, p.y + sin * 4) - w.country.height(p.x - cos * 4, p.y - sin * 4)) / 8, -0.5, 0.5), drag = clamp(hill * R.slope * (K?.heavy ?? 0.7), -pull * 0.72, pull * 0.72);
  // Slowly on the last metres, so there is time to look.
  const bay = K && p.v < 0.5 && gas <= 0 ? near(p, w.country, w.rope) : null, back = bay ? R.back + (R.backBay - R.back) * bay.k * clamp((17 - bay.at.deep) / 6, 0, 1) : R.back;
  // On the rope you may let go of everything.
  if (bay && !gas && w.rope >= 1 && p.stun <= 0 && bay.at.deep < 15 && Math.abs(bay.at.side) < 7) gas = -0.6;
  if (gas > 0 || p.burn) {
    const f = clamp(p.v / top, 0, 1);
    // Not back to exactly 0, or a hill takes it below that again every step and nobody ever gets going.
    if (p.v < 0) p.v += R.brake * dt;
    else if (p.v < top) p.v += ((pull * Math.max(gas, p.burn ? 1 : 0) + (p.burn ? R.boostPower : 0)) * (1 - f * f)) * dt;
  } else if (gas < 0) {
    if (p.v > 0.3) p.v = Math.max(0, p.v + gas * R.brake * (K?.brakes ?? 1) * Math.min(1, wet + 0.25) * dt);
    else if (p.v > -back) p.v = Math.max(-back, p.v + gas * Math.max(7, pull * 0.9) * dt);
    else p.v += Math.min(9 * dt, -back - p.v);
  } else p.v -= clamp(p.v, -R.coast * dt, R.coast * dt);
  if (p.v > top) p.v -= (p.v - top) * (g.hard ? 0.7 : 2.2) * dt;
  if (Math.abs(p.v) > 0.4 || gas) p.v -= drag * dt;

  // ---- which way
  // Hands are quick, and let go even quicker.
  const want = p.stun > 0 ? 0 : clamp(cmd.steer, -1, 1), hands = (Math.abs(want) < Math.abs(p.steer) ? 9 : 5.5) * dt;
  p.steer += clamp(want - p.steer, -hands, hands);
  const speed = Math.abs(p.v), grip = R.grip * (T?.grip ?? 1) * wet, D = TRAILER.axle, fold = tame(p.dir - p.tail);
  let yaw: number;
  if (K && p.v < 0) {
    // Backwards, your hands steer the tail of the trailer. The cab does what is needed for that, so nobody has to think the other way around.
    let bend = p.steer * R.backTurn;
    if (bay) {
      // In front of a bay your hands say where the tail has to go, and it straightens by itself as soon as you let go. Without help they only bend it.
      // Less and less, because the last metre is about centimetres.
      const pull = R.pull + Math.max(0, R.save - R.pull) * clamp((8 - bay.at.deep) / 3, 0, 1) * clamp((80 - gradeOf(bay.at)) / 25, 0, 1) + 0.12 * w.rope, across = clamp(bay.at.side * pull, -0.3 - 0.15 * w.rope, 0.3 + 0.15 * w.rope) * (1 - Math.abs(p.steer) * (1 - w.rope)) - p.steer * (1 - 0.85 * w.rope) * R.across * clamp(bay.at.deep / 11, 0.35, 1), need = clamp((bay.at.turn - across) * 0.42, -R.backTurn * 1.6, R.backTurn * 1.6);
      bend += (need - bend) * bay.k * (R.help + (1 - R.help) * w.rope * Math.sign(R.help));
    }
    const turn = p.v * clamp(bend, -R.backTurn * 1.6, R.backTurn * 1.6), to = Math.asin(clamp((D * turn) / Math.min(-0.5, p.v), -0.86, 0.86));
    yaw = clamp(turn + (to - fold) * 3.6, -0.35 - speed / 3.4, 0.35 + speed / 3.4);
  } else yaw = p.v * p.steer * Math.min(1 / R.turn, grip / Math.max(1, speed * speed));
  p.yaw += (yaw - p.yaw) * Math.min(1, R.answer * Math.min(1, wet + 0.2) * dt);
  p.v -= Math.sign(p.v) * Math.min(speed, Math.abs(p.yaw * p.v) * 0.045 * dt * Math.min(1, speed / 6) * 3);
  p.dir += p.yaw * dt;
  p.u += (-p.yaw * p.v * R.slide * (wet < 0.6 ? 3 : 1) - p.u) * Math.min(1, 7 * dt);

  // ---- the trailer comes along
  if (K) {
    const now = tame(p.dir - p.tail), pullIn = (p.v / D) * Math.sin(now), tight = R.follow * K.follow * (p.v < 0 ? 3 : 1) * Math.min(1, wet + 0.15), long = K.moves === "long";
    const felt = long ? (p.v - before) / dt : -p.v * p.tw, bumpy = !rough(g, w.country) ? 0 : Math.min(1, speed / 14) * Math.sin(p.x * 1.9) * Math.cos(p.y * 1.7) * 9;
    p.tw += (pullIn - p.tw) * Math.min(1, tight * dt);
    if (w.wind) p.tw += Math.cos(p.tail) * w.wind * dt;
    if (K.moves !== "no") {
      const s = K.swing;
      p.swayV += (-s * s * (p.sway - (K.reach * clamp(felt, -26, 26)) / G * (long ? -1 : 1)) - 2 * K.calm * s * p.swayV + bumpy * K.reach) * dt;
      p.sway = clamp(p.sway + p.swayV * dt, -1.8, 1.8);
      if (Math.abs(p.sway) === 1.8) p.swayV = 0;
      // It feels that this goes wrong, and holds back a little.
      if (!long && p.v > 9 && Math.abs(p.sway) > 0.75) p.v -= R.steady * Math.min(1, (Math.abs(p.sway) - 0.75) * 4) * dt;
      if (K.push && speed > 1) { if (long) p.v += p.sway * K.push * dt; else p.tw -= p.sway * K.push * dt * Math.min(1, speed / 12); }
    } else p.sway = p.swayV = 0;
    p.tail += p.tw * dt;
    // It never folds all the way: the trailer takes the cab along, or the other way around.
    const far = tame(p.dir - p.tail);
    if (Math.abs(far) > R.fold) { p.tail = p.dir - Math.sign(far) * R.fold; p.tw = p.yaw; }
    const k = Math.exp(-6 * dt);
    p.ox *= k; p.oy *= k;
    if (Math.abs(p.ox) + Math.abs(p.oy) < 0.03) p.ox = p.oy = 0;
  } else { p.tail = p.dir; p.tw = p.yaw; p.ox = p.oy = p.sway = p.swayV = 0; }

  const c = Math.cos(p.dir), s = Math.sin(p.dir);
  p.x += (c * p.v - s * p.u) * dt;
  p.y += (s * p.v + c * p.u) * dt;
  walls(p, w);
}

/** Is this a bad road, or no road at all? */
export const rough = (g: Ground, country: Country): boolean => !g.hard || (g.depot < 0 && g.road >= 0 && country.roads[g.road].kind === "dirt");

/** What `DriveWorld.rope` is for this trailer. */
export const ropeOf = (t: { rope: number } | undefined): number => Math.min(1, (t?.rope ?? 0) / 2);
/** The parking bay that you are backing into, and how much it has to say about that, 0 to 1. */
function near(p: Rig, country: Country, rope: number): { at: Parking; k: number } | null {
  const at = dockAt(p, country);
  if (!at) return null;
  const k = clamp((26 - at.deep) / 8, 0, 1) * clamp((9 + 2 * rope - Math.abs(at.side)) / 3, 0, 1) * clamp((1.35 - Math.abs(at.turn)) / 0.35, 0, 1);
  return k > 0 ? { at, k } : null;
}

export interface Parking { depot: number; n: number; /** Metres between the tail and the back of the bay. */ deep: number; /** Metres next to the middle, to the right for whoever looks out of the bay. */ side: number; /** How crooked, in radians. */ turn: number }
/** The parking bay that the tail of this trailer is closest to, when there is one in front of it. */
export function dockAt(p: Pick<Rig, "x" | "y" | "tail" | "ox" | "oy">, country: Country): Parking | null {
  const x = p.x + p.ox - Math.cos(p.tail) * TRAILER.back, y = p.y + p.oy - Math.sin(p.tail) * TRAILER.back;
  let best: Parking | null = null, least = 1e9;
  for (const d of country.depots) {
    if (Math.abs(d.x - x) + Math.abs(d.y - y) > 80) continue;
    for (const k of d.docks) {
      const c = Math.cos(k.a), s = Math.sin(k.a), dx = x - k.x, dy = y - k.y, deep = dx * c + dy * s, side = dy * c - dx * s, far = Math.max(0, deep) * 0.35 + Math.abs(side);
      if (deep > 34 || deep < -4 || far > least || Math.abs(side) > 16) continue;
      least = far; best = { depot: d.n, n: k.n, deep, side, turn: tame(p.tail - k.a) };
    }
  }
  return best;
}
/** How good a parking is, 0 to 100. */
export function gradeOf(at: Parking): number {
  const off = clamp((Math.abs(at.side) - 0.12) / 2.3, 0, 1), crooked = clamp((Math.abs(at.turn) - 0.02) / 0.42, 0, 1);
  return Math.round(100 * (1 - off) ** 1.15 * (1 - crooked));
}

// ---------------------------------------------------------------- bumping into things

/**
 * Pushes one circle of a truck or its trailer: `depth` metres in the direction nx, ny. A trailer turns around its hitch, a cab around its axle.
 * `keep` is how much of the speed into it comes back.
 */
export function shove(p: Rig, part: 0 | 1, at: number, nx: number, ny: number, depth: number, keep = 0.25, vx = 0, vy = 0): number {
  const a = part ? p.tail : p.dir, c = Math.cos(a), s = Math.sin(a), along = nx * c + ny * s, across = ny * c - nx * s;
  if (part) {
    const far = Math.max(2.5, -at);
    p.tail -= (across * depth) / far;
    const share = 0.35 + 0.65 * Math.abs(along);
    p.x += nx * depth * share * 0.6; p.y += ny * depth * share * 0.6;
  } else {
    p.x += nx * depth; p.y += ny * depth;
    p.dir += clamp((across * depth * at) / 14, -0.09, 0.09);
  }
  const dc = Math.cos(p.dir), ds = Math.sin(p.dir), wx = dc * p.v - ds * p.u - vx, wy = ds * p.v + dc * p.u - vy;
  // What moves here is the cab, and for a trailer also how it turns.
  const turn = part ? p.tw : 0, into = wx * nx + wy * ny + turn * across * at;
  if (into >= 0) return 0;
  const share = part ? 0.3 + 0.55 * Math.abs(along) : 1, j = -into * (1 + keep) * share, ax = nx * j, ay = ny * j;
  p.v += dc * ax + ds * ay; p.u = clamp(p.u + (dc * ay - ds * ax), -9, 9);
  if (part) p.tw = clamp(p.tw - (across * -into * (1 + keep)) / Math.max(4, -at) * 0.7, -3, 3);
  else p.yaw = clamp(p.yaw + (across * j * at) / 30, -2.4, 2.4);
  return -into;
}

/** How much a road holds you in this weather. */
export const gripOf = (weather: string): number => (weather === "storm" ? 0.74 : 1);
export const cabAt = (p: Rig, at: number) => ({ x: p.x + Math.cos(p.dir) * at, y: p.y + Math.sin(p.dir) * at });
export const boxAt = (p: Pick<Rig, "x" | "y" | "ox" | "oy" | "tail">, at: number) => ({ x: p.x + p.ox + Math.cos(p.tail) * at, y: p.y + p.oy + Math.sin(p.tail) * at });

function walls(p: Rig, w: DriveWorld): void {
  const C = w.country;
  const against = (part: 0 | 1, at: number, r: number) => {
    const q = part ? boxAt(p, at) : cabAt(p, at);
    for (const b of C.boxesAt(q.x, q.y)) {
      const hit = outOf(b, q.x, q.y, r);
      if (!hit) continue;
      const hard = shove(p, part, at, hit.nx, hit.ny, hit.depth, 0.2);
      if (hard > 2) w.onHit?.(hard, q.x - hit.nx * r, q.y - hit.ny * r, part);
    }
    const m = 7;
    for (const [d, nx, ny] of [[q.x - m, 1, 0], [C.w - m - q.x, -1, 0], [q.y - m, 0, 1], [C.d - m - q.y, 0, -1]] as const) if (d < r) shove(p, part, at, nx, ny, r - d, 0.4);
  };
  for (const [at, r] of CAB) against(0, at, r);
  if (p.tow && !p.ox && !p.oy) for (const [at, r] of BOX) against(1, at, r);
}
/** The way out of a box for a circle, if it is in there. */
export function outOf(b: Box, x: number, y: number, r: number): { nx: number; ny: number; depth: number } | null {
  const c = Math.cos(b.a), s = Math.sin(b.a), dx = x - b.x, dy = y - b.y, u = dx * c + dy * s, v = dy * c - dx * s, cu = clamp(u, -b.hx, b.hx), cv = clamp(v, -b.hy, b.hy), eu = u - cu, ev = v - cv, d = Math.hypot(eu, ev);
  if (d >= r) return null;
  if (d > 1e-6) { const nu = eu / d, nv = ev / d; return { nx: nu * c - nv * s, ny: nu * s + nv * c, depth: r - d }; }
  const pu = b.hx - Math.abs(u), pv = b.hy - Math.abs(v), nu = pu < pv ? Math.sign(u || 1) : 0, nv = pu < pv ? 0 : Math.sign(v || 1);
  return { nx: nu * c - nv * s, ny: nu * s + nv * c, depth: Math.min(pu, pv) + r };
}
