import { bank } from "./line.ts";
import type { Command, Player } from "./schema.ts";
import type { CarDef, Drive } from "./spec.ts";
import { KERB, ahead, along, groundAt, heightAt, lapOf, locate, nearest, sideways, spot, turn, type Path, type Spot, type Track } from "./track.ts";

// How a car drives. The server and the page of whoever drives it run exactly this, so that your own car answers at once.
//
// The nose turns, and the speed follows it a moment later: that is all the weight there is. With grip it follows almost at once. In a drift it
// follows late, so the car goes sideways through the corner, can turn much tighter, and sparks. Letting go of the drift pays those out.

export type Car = Pick<Player, "x" | "y" | "z" | "vx" | "vy" | "vz" | "aim" | "yaw" | "steer" | "path" | "s" | "lat" | "drift" | "loose" | "spark" | "power" | "boosting" | "kick" | "surge" | "spin" | "safe" | "ghost" | "back" | "lost" | "air" | "trick" | "held" | "bog" | "tow">;
/** What a car needs to know about everything around it. */
export interface Road {
  track: Track; rules: Drive; car: CarDef;
  /** Before the lights go out nobody moves. */
  frozen: boolean;
  /** From the server: slipstream 0..1, the wing, and the most that the Safety Car allows. */
  draft: number; wing: boolean; slow: number;
  /** Extra speed for whoever is behind, as a part of the top speed. */
  help: number;
  /** What a boost costs, times the normal cost. */
  use: number;
}
/** What happened in a step. The rules tell everybody, and the page of the driver does nothing with it. */
export type Happened = { k: "wall" | "land"; p: number } | { k: "drift" | "snap"; n: number } | { k: "pad" | "surge" | "trick" | "fall" | "back" };

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const place: { s: number; lat: number } = { s: 0, lat: 0 }, other: { s: number; lat: number } = { s: 0, lat: 0 }, mid: Spot = { x: 0, y: 0, a: 0 }, far: Spot = { x: 0, y: 0, a: 0 };
/** Seconds that you may drive the wrong way before you are put back, and after how many of them the screen says so. */
export const TURN = 2.2, WARN = 0.7;
/** How high a Tow Drone lifts a car. */
const LIFT = 0.55;
/** How far the steering help turns the wheel back for whoever keeps turning away from the road. */
const BACK = 0.35;
/** Half as wide as a car, and as far as its wheels are from the wall. */
export const WIDE = 0.95;
/** A drift key without a corner waits for one. This much steering starts it. */
const STEER_FROM = 0.22, AGAIN = 0.5;

export const speedOf = (p: { vx: number; vy: number }): number => Math.hypot(p.vx, p.vy);
export const stageOf = (R: Drive, spark: number): 0 | 1 | 2 | 3 => (spark >= R.stage3 ? 3 : spark >= R.stage2 ? 2 : spark >= R.stage1 ? 1 : 0);
/** Just after a drift `spark` counts back below zero: the whole part says which sparks it had, and the rest how much of that moment is left. */
export const stageAfter = (spark: number): 0 | 1 | 2 | 3 => (spark < 0 ? Math.ceil(-spark) - 1 : 0) as 0 | 1 | 2 | 3;
/** How strong a boost is with this much battery: a full one pushes hard, and the last bit hardly does. */
export const strengthOf = (R: Drive, power: number): number => R.boostWeak + (1 - R.boostWeak) * Math.min(1, power / R.boostFull);
/** Metres along the lap, also on a shortcut. */
export const lapAt = (t: Track, p: Pick<Car, "path" | "s">): number => lapOf(t, p.path, p.s);

/** Puts a car on the road, `lat` metres right of the middle. */
export function put(p: Car, t: Track, s: number, lat: number, speed = 0): void {
  const q = t.paths[0], w = spot(q, s, mid), a = w.a + turn(0);
  Object.assign(p, {
    x: w.x - Math.sin(a) * lat, y: w.y + Math.cos(a) * lat, z: heightAt(q, s, lat), vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, vz: 0,
    aim: p.aim + turn(a - p.aim), yaw: 0, steer: 0, path: 0, s: ((s % t.length) + t.length) % t.length, lat, drift: 0, loose: 0, spark: 0, boosting: false, kick: 0, spin: 0, back: 0, lost: 0, air: 0, trick: 0, tow: 0,
  });
}

/** Where on a shortcut you would be here, when it leaves or joins the lap near this place, and -1 anywhere else. Some run beside the lap for a while before they turn off. */
function alongside(t: Track, i: number, s: number): number {
  const c = t.cuts[i - 1], a = ahead(t, c.from, s), b = ahead(t, s, c.to);
  return a > -5 && a < 70 ? a : b > -5 && b < 70 ? t.paths[i].length - b : a > 0 && a < 130 && a < t.paths[i].length - 60 ? a : -1;
}
/** Finds out on which road the car is. A shortcut begins where its road leaves the lap. */
function find(p: Car, t: Track): Path {
  const main = t.paths[0];
  if (p.path && p.path < t.paths.length) {
    const q = t.paths[p.path];
    locate(q, p.x, p.y, p.s, place);
    // Back on the lap as soon as its road is below the wheels.
    if (place.s < 60 || place.s > q.length - 60) {
      locate(main, p.x, p.y, sideways(t, p.path, place.s), other);
      if (Math.abs(other.lat) <= along(main, main.half, other.s) - 0.2 && Math.abs(along(main, main.z, other.s) - p.z) < 4) { p.path = 0; place.s = other.s; place.lat = other.lat; return main; }
    }
    return q;
  }
  p.path = 0;
  locate(main, p.x, p.y, p.s, place);
  const half = along(main, main.half, place.s);
  if (Math.abs(place.lat) > half) for (let i = 1; i < t.paths.length; i++) {
    const c = t.cuts[i - 1], q = t.paths[i], near = alongside(t, i, place.s);
    if (near < 0) continue;
    locate(q, p.x, p.y, near, other);
    if (Math.abs(other.lat) < along(q, q.half, other.s) + 0.4 && Math.abs(along(q, q.z, other.s) - p.z) < 4) { p.path = i; place.s = other.s; place.lat = other.lat; return q; }
  }
  return main;
}
/** Is there road of another path at this place? Then there is no wall here. */
function through(p: Car, t: Track): boolean {
  const main = t.paths[0];
  if (p.path) {
    const q = t.paths[p.path];
    if (p.s > 60 && p.s < q.length - 60) return false;
    locate(main, p.x, p.y, sideways(t, p.path, p.s), other);
    const i = nearest(main, other.s);
    return Math.abs(other.lat) < main.half[i] + (other.lat > 0 ? main.right[i] : main.left[i]);
  }
  for (let i = 1; i < t.paths.length; i++) {
    const c = t.cuts[i - 1], q = t.paths[i], near = alongside(t, i, p.s);
    if (near < 0) continue;
    locate(q, p.x, p.y, near, other);
    if (Math.abs(other.lat) < along(q, q.half, other.s) + 0.4) return true;
  }
  return false;
}

/** Which way the steering help would steer, -1..1: along the road, and away from its edges. */
function helping(p: Car, q: Path, v: number): number {
  const look = 7 + v * 0.42, half = along(q, q.half, p.s) - 2.2, w = spot(q, p.s + look, far), lat = clamp(p.lat, -half * 0.8, half * 0.8);
  const x = w.x - Math.sin(w.a) * lat, y = w.y + Math.cos(w.a) * lat, go = Math.atan2(p.vy, p.vx), off = turn(Math.atan2(y - p.y, x - p.x) - (v > 6 ? go : p.aim));
  return clamp(off * 3.2, -1, 1);
}

/**
 * The steering help sees a wall coming: how hard to turn away from it, 0..1, below zero to the left. It looks where you are in a moment when you
 * go on like this. Next to a drop the edge of the road counts, and where another road begins there is nothing in the way.
 */
function cushion(p: Car, t: Track, q: Path, v: number, R: Drive): number {
  const T = R.wallSee, i = nearest(q, p.s), a = q.a[i], rel = turn(Math.atan2(p.vy, p.vx) - a); if (Math.abs(rel) > 1.5) return 0;
  const far = nearest(q, p.s + v * T * 0.6), bend = (q.bend[i] + q.bend[far]) / 2, to = p.lat + v * Math.sin(rel) * T + ((v * p.yaw - v * v * bend) * T * T) / 2, right = to > 0;
  const j = nearest(q, p.s + v * T), wide = (k: number) => q.half[k] + ((right ? q.rightOpen[k] : q.leftOpen[k]) ? -1.6 : (right ? q.right[k] : q.left[k]) - WIDE - 0.3), over = Math.abs(to) - Math.min(wide(i), wide(j));
  if (over <= 0 || q.hole[i] || q.hole[j] || through(p, t)) return 0;
  return clamp(over / R.wallSoft, 0, 1) * (right ? -1 : 1);
}

/** The most that the road bends from here to a moment further on. */
function bendNear(q: Path, s: number, v: number): number { let most = 0; for (let d = 0; d <= 4 + v * 0.5; d += 5) most = Math.max(most, Math.abs(q.bend[nearest(q, s + d)])); return most; }

export function stepCar(p: Car, cmd: Command, w: Road, dt: number, happened?: (h: Happened) => void): void {
  const R = w.rules, C = w.car, t = w.track, less = (v: number) => (v > dt ? v - dt : 0);
  p.kick = less(p.kick); p.surge = less(p.surge); p.safe = less(p.safe); p.ghost = less(p.ghost); p.bog = less(p.bog);

  // On the hook of a Tow Drone: along the road, over every hole, and nothing is in the way.
  if (p.tow > 0) { towed(p, t, R, dt); return; }

  // Fallen off: wait, and then stand on the road again.
  if (p.back > 0) {
    p.back = less(p.back); sink(p, R, dt);
    p.vz -= R.gravity * dt; p.z += p.vz * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.back === 0) { rescue(p, t, R); happened?.({ k: "back" }); }
    return;
  }

  let q = find(p, t);
  p.s = place.s; p.lat = place.lat;
  const i = nearest(q, p.s), below = groundAt(q, p.s, p.lat), road = spot(q, p.s, mid), floor = below === "drop" ? -1e3 : heightAt(q, p.s, p.lat);
  const v = speedOf(p), flying = p.z > floor + 0.06;

  // ---- the wheel
  const spinning = p.spin > 0; p.spin = less(p.spin);
  let want = w.frozen || spinning ? 0 : clamp(cmd.steer, -1, 1), calm = Infinity;
  if (cmd.help && !w.frozen && !spinning && !flying && cmd.gas) {
    const h = helping(p, q, v) * R.help, own = Math.abs(want);
    // Nobody steers: it still brings you round the corner, but it takes no risk there.
    // Whoever steers may go faster, but not so fast that the road is not wide enough. Drifting or boosting is up to you.
    if (!p.drift && (own < STEER_FROM || (!cmd.boost && p.kick <= 0))) calm = Math.sqrt((own < STEER_FROM ? R.calm : R.calmHands) / Math.max(1e-4, bendNear(q, p.s, v)));
    // Hands off: it does most of it. Hands on: only a little, and in a drift almost nothing, because there you want to go sideways.
    // Whoever holds a key too long would swing from wall to wall, so the key does less when the nose points far enough away from the road.
    if (!p.drift && own) { const rel = turn(p.aim - spot(q, p.s + v * 0.35, far).a) * Math.sign(want), k = clamp((rel - R.helpFrom) / (R.helpMost - R.helpFrom), 0, 1); want *= 1 - k * (1 + BACK / Math.max(BACK, own)); }
    want = clamp(p.drift ? want + h * 0.12 : want + h * (0.62 - 0.4 * Math.min(1, own * 1.6)), -1, 1);
  }
  const rate = Math.abs(want) < Math.abs(p.steer) || want * p.steer < 0 ? R.steerOut : R.steerIn;
  p.steer += clamp(want - p.steer, -rate * dt, rate * dt);

  // ---- drifting
  if (p.spark < 0) { const n = stageAfter(p.spark), left = -p.spark - n - dt / R.exitTime; p.spark = left > 0 ? -n - left : 0; }
  const press = cmd.drift && !w.frozen && !spinning;
  if (!press) {
    if (p.drift) {
      const n = stageOf(R, p.spark);
      if (n) { p.kick = Math.max(p.kick, [0, R.kick1, R.kick2, R.kick3][n]); charge(p, R, [0, R.charge1, R.charge2, R.charge3][n] * C.charge); }
      happened?.({ k: "drift", n }); p.drift = 0; p.spark = -n - 1;
    }
    p.held = false;
  } else if (!p.held) {
    if (flying && p.air > 0.05) { if (!p.trick) { p.trick = p.steer < 0 ? -1 : 1; happened?.({ k: "trick" }); } p.held = true; }
    else if (!flying && v > R.driftFrom && Math.abs(cmd.steer) > STEER_FROM) { p.drift = Math.sign(cmd.steer); p.spark = 0; p.held = true; p.aim += p.drift * 0.07; }
  }
  // A wall, a hit or a trick ended it, and the key is still down: it begins again once the tyres hold and you really turn.
  else if (!p.drift && !flying && p.loose < 0.3 && v > R.driftFrom && Math.abs(cmd.steer) > AGAIN) { p.drift = Math.sign(cmd.steer); p.spark = 0; }
  if (p.drift && v < R.driftFrom * 0.7) { p.drift = 0; p.spark = 0; }
  p.loose += clamp((p.drift ? 1 : 0) - p.loose, -dt * 4, dt * 7);

  // ---- turning
  const inside = p.drift ? clamp((p.steer * p.drift + 1) / 2, 0, 1) : 0, holds = q.closed ? bank(q, i) : 1;
  let yaw: number;
  if (p.drift) {
    // Slowly it would turn on the spot, so then it goes no faster than the wheels do.
    yaw = p.drift * Math.min(R.turnMost, (R.driftGrip * C.grip * holds) / Math.max(12, v)) * (R.driftWide + (1 - R.driftWide) * inside);
    if (cmd.help) yaw *= clamp((R.driftFar - turn(p.aim - spot(q, p.s + v * 0.35, far).a) * p.drift) * 4, 0, 1);
  }
  else yaw = p.steer * Math.min(R.turnMost, (R.grip * C.grip * holds * (cmd.brake ? 1.12 : 1)) / Math.max(1, v)) * Math.min(1, v / 7);
  if (spinning) yaw = 0;
  if (flying) yaw *= R.airSteer;
  // Letting go of a drift: the car comes straight by itself, so that a drift never ends in the wall.
  const out = p.spark < 0 && !p.drift && !flying && !spinning ? -p.spark - stageAfter(p.spark) : 0;
  if (out && cmd.help) { const off = turn(spot(q, p.s + v * 0.4, far).a - p.aim); yaw += clamp(off * R.exitTurn, -2.6, 2.6) * out; }
  // And with the help on a wall pushes back before you are there. That costs speed, so whoever steers well is faster.
  const soft = cmd.help && !w.frozen && !flying && !spinning && v > 14 ? cushion(p, t, q, v, R) : 0; let bent = soft * R.wallAway; yaw += bent;
  p.yaw = yaw - bent;
  p.aim += yaw * dt; bent *= dt;

  // ---- faster and slower
  if (bent) { const c = Math.cos(bent), n = Math.sin(bent), x = p.vx; p.vx = x * c - p.vy * n; p.vy = x * n + p.vy * c; }
  const cos = Math.cos(p.aim), sin = Math.sin(p.aim);
  let f = p.vx * cos + p.vy * sin, l = p.vy * cos - p.vx * sin;
  const surged = p.surge > 0;
  const was2 = p.boosting; p.boosting = cmd.boost && !w.frozen && !spinning && p.power > (p.boosting ? 0 : R.boostFrom);
  // Boost right after a drift with sparks: a push for free. Holding the key all the time never gets it.
  if (p.boosting && !was2 && p.spark < -1) { const n = stageAfter(p.spark); p.kick += [0, R.snap1, R.snap2, R.snap3][n]; p.spark += n; happened?.({ k: "snap", n }); }
  if (p.boosting) p.power = Math.max(0, p.power - R.boostUse * (surged ? R.surgeUse : 1) * (w.draft > 0.3 ? R.draftUse : 1) * w.use * dt);
  else if (cmd.gas && !w.frozen) p.power = Math.max(0, p.power - R.drain * dt);
  if (!w.frozen && !flying) {
    const dirt = below === "grass" || below === "snow" ? R.grass : below === "sand" ? R.sand : below === "tarmac" && q.ground !== "tarmac" ? R.tarmac : 1, keeps = p.boosting || p.kick > 0 ? dirt + (1 - dirt) * R.offBoost : dirt;
    // They come on top of each other, so that letting go of a drift is always felt.
    const own = p.boosting ? (R.boost + (surged ? R.surgeBoost : 0)) * strengthOf(R, p.power) : 0, extra = p.kick > 0 ? R.kick : 0, push = Math.max(own, extra) + R.both * Math.min(own, extra);
    let top = R.top * C.top * (1 + w.help) * w.slow * (p.power <= 0 ? R.emptyTop : 1) * (p.drift ? R.driftTop : 1) + (push + w.draft * R.draft + (w.wing ? R.wing : 0)) * w.slow;
    top *= keeps;
    if (spinning) top = Math.min(top, R.top * R.spinSlow);
    // Down is faster than up.
    f -= R.slope * dt * slopeOf(q, p.s);
    if (cmd.brake && f > 0) {
      const was = f; f = Math.max(0, f - R.brake * dt);
      p.power = Math.min(100, p.power + ((was * was - f * f) / 100) * R.chargeBrake * C.charge);
    } else if (!cmd.gas) f = Math.max(0, f - 6 * dt);
    else if (f < top) f = Math.min(top, f + Math.min(R.accel * C.accel * (push ? 1.7 : 1) * (p.bog > 0 ? 0.25 : 1), (top - f) * R.pull + 1.5) * dt);
    else f = Math.max(top, f - (f - top) * (keeps < 0.9 ? 2.6 : spinning ? 3.4 : R.fade) * dt - 1.2 * dt);
    if (w.draft > 0) p.power = Math.min(100, p.power + R.chargeDraft * w.draft * C.charge * dt);
    if (f > calm) f = Math.max(calm, f - R.calmBrake * dt);
    if (soft && f > R.wallLeast) f = Math.max(R.wallLeast, f - Math.abs(soft) * R.wallCost * dt);
    // What the tyres pull straight again mostly becomes speed.
    const grip = spinning ? 2.5 : (R.hold + (R.driftHold - R.hold) * p.loose) * (1 + (R.exitGrip - 1) * out), keep = R.keep + (R.driftKeep - R.keep) * p.loose, was = Math.hypot(f, l);
    l *= Math.exp(-grip * dt);
    const now = Math.hypot(f, l);
    if (now > 0.1 && f > 0) { const k = (now + (was - now) * keep) / now; f *= k; l *= k; }
    if (p.drift) p.spark += dt * (0.6 + 0.6 * inside) * C.charge * Math.min(1, v / 30);
  }
  if (w.frozen) { f = l = 0; }
  p.vx = cos * f - sin * l; p.vy = sin * f + cos * l;
  p.x += p.vx * dt; p.y += p.vy * dt;

  // ---- where that is on the road
  q = find(p, t); p.s = place.s; p.lat = place.lat;
  edge(p, t, q, R, dt, happened);
  q = t.paths[p.path];

  // ---- up and down
  const now = groundAt(q, p.s, p.lat), height = now === "drop" ? -1e3 : heightAt(q, p.s, p.lat), fall = p.z + p.vz * dt - (R.gravity * dt * dt) / 2;
  if (height >= fall - (flying ? 0 : 0.045)) {
    // A car that came down softly ends a step just above the road, and is then no longer "flying" in the next one. After a
    // long time in the air, or after a trick, that is a landing all the same. A short hop over a bump stays nothing.
    if (p.air > 0.12 && (flying || p.trick || p.air > 0.4)) {
      happened?.({ k: "land", p: clamp(-p.vz / 14, 0, 1) });
      if (p.trick) { p.kick = Math.max(p.kick, R.kick2); charge(p, R, R.charge1 * C.charge); }
    }
    const most = 2 + speedOf(p) * steepest(q, p.s); p.vz = flying ? 0 : clamp((height - p.z) / dt, -most, most); p.z = height; p.air = 0; p.trick = 0;
  } else {
    p.vz -= R.gravity * dt; p.z = Math.max(fall, -400); p.air += dt;
    // Down the side of the ramp, or into a hole.
    const road = along(q, q.z, p.s);
    if (now === "drop" && p.z < road - 0.2) sink(p, R, dt);
    if (p.z < road - 3.5) { p.back = R.backTime; p.drift = 0; p.spark = 0; p.boosting = false; p.trick = 0; happened?.({ k: "fall" }); return; }
  }

  // ---- strips and the Surge lane
  if (p.air === 0 && !w.frozen) {
    for (const d of t.pads) if (d.path === p.path && Math.abs(q.closed ? ahead(t, d.s, p.s) : p.s - d.s) < 3.2 && Math.abs(p.lat - d.side) < 2.3) { if (p.kick < R.padKick - 0.25) happened?.({ k: "pad" }); p.kick = Math.max(p.kick, R.padKick); }
    if (p.path === 0) for (const z of t.surges) if (p.surge < R.surgeTime - 4 && onSurge(t, z, p.s, p.lat)) { p.surge = R.surgeTime; p.power = Math.min(100, p.power + R.surgeCharge); happened?.({ k: "surge" }); }
  }
  // Standing still, or the wrong way round. That is forgotten slowly, so a tap on the brake does not help.
  const wrong = !w.frozen && !spinning && Math.cos(p.aim - road.a) < -0.3;
  if (wrong || (!w.frozen && cmd.gas && !cmd.brake && !spinning && speedOf(p) < 3)) {
    p.lost += dt;
    // Whoever drives towards the others goes through them.
    if (wrong && p.lost > 0.4) p.ghost = Math.max(p.ghost, 0.25);
    if (p.lost > (wrong ? TURN : 1.2)) { rescue(p, t, R); happened?.({ k: "back" }); }
  } else p.lost = Math.max(0, p.lost - dt * 0.7);
}

/** Battery that does not fit is not lost: you get a longer push. */
function charge(p: Car, R: Drive, much: number): void { const all = p.power + much; if (all > 100) p.kick = Math.min(R.kick3 + 0.5, p.kick + (all - 100) * R.spill); p.power = Math.min(100, all); }

/** Whoever falls drops down next to the road, and does not fly on into the distance. */
function sink(p: Car, R: Drive, dt: number): void { const k = Math.exp(-R.fallDrag * dt); p.vx *= k; p.vy *= k; p.vz -= R.fallMore * dt; }

/** Nobody steers now: the car hangs on its hook and follows the middle of the road. */
function towed(p: Car, t: Track, R: Drive, dt: number): void {
  p.tow = p.tow > dt ? p.tow - dt : 0; p.ghost = Math.max(p.ghost, 0.5); p.safe = Math.max(p.safe, 0.5); p.back = p.spin = p.lost = p.air = p.vz = p.trick = p.spark = p.drift = 0; p.boosting = false; p.held = true;
  let q = t.paths[p.path] ?? t.paths[0]; const v = Math.min(R.towSpeed, speedOf(p) + R.towSpeed * 1.6 * dt);
  p.s += v * dt;
  if (q.closed) p.s %= q.length; else if (p.s >= q.length) { p.s = (t.cuts[p.path - 1].to + p.s - q.length) % t.length; p.path = 0; q = t.paths[0]; }
  p.lat -= clamp(p.lat, -7 * dt, 7 * dt);
  const w = spot(q, p.s, mid), x = w.x - Math.sin(w.a) * p.lat, y = w.y + Math.cos(w.a) * p.lat, off = turn(w.a - p.aim), high = heightAt(q, p.s, p.lat) + LIFT;
  p.yaw = clamp(off * 9, -3, 3); p.aim += p.yaw * dt; p.steer = clamp(off * 3, -1, 1); p.loose = 0;
  // Onto the middle of the road from wherever it was, and not with a jump.
  const near = 1 - Math.exp(-dt * 14); p.x += Math.cos(w.a) * v * dt; p.y += Math.sin(w.a) * v * dt; p.x += (x - p.x) * near; p.y += (y - p.y) * near;
  p.z = p.z < high ? Math.min(high, p.z + 9 * dt) : Math.max(high, p.z - 14 * dt); if (p.z < high - LIFT) p.z = high - LIFT;
  p.vx = Math.cos(w.a) * v; p.vy = Math.sin(w.a) * v;
}

/** The strip that gives Surge: all of the second half of its length counts, so you have to stay on it. */
export function onSurge(t: Track, z: Track["surges"][number], s: number, lat: number): boolean {
  const d = ahead(t, z.s, s), at = z.lat * along(t.paths[0], t.paths[0].half, z.s);
  return d > 0 && d < z.long / 2 && Math.abs(lat - at) < 2.4;
}

const slopeOf = (q: Path, s: number): number => { const a = nearest(q, s), b = q.closed ? (a + 1) % q.n : Math.min(q.n - 1, a + 1); return q.hole[a] || q.hole[b] ? 0 : (q.z[b] - q.z[a]) / q.step; };

/** The steepest that the road is just here. A small step between two roads is not a ramp. */
function steepest(q: Path, s: number): number {
  const a = nearest(q, s); let most = Math.abs(q.tilt[a]);
  for (let k = -2; k < 2; k++) { const i = q.closed ? (a + k + q.n) % q.n : clamp(a + k, 0, q.n - 2), j = q.closed ? (i + 1) % q.n : i + 1; if (!q.hole[i] && !q.hole[j]) most = Math.max(most, Math.abs(q.z[j] - q.z[i]) / q.step + Math.abs(q.tilt[a])); }
  return most;
}

/** Walls turn you along instead of stopping you. */
function edge(p: Car, t: Track, q: Path, R: Drive, dt: number, happened?: (h: Happened) => void): void {
  const i = nearest(q, p.s), right = p.lat > 0, half = q.half[i], wide = right ? q.right[i] : q.left[i], most = half + wide - WIDE;
  if (Math.abs(p.lat) <= most || (right ? q.rightOpen[i] : q.leftOpen[i]) || q.hole[i] || p.z > along(q, q.z, p.s) + 5) return;
  if (through(p, t)) return;
  const w = spot(q, p.s, mid), sign = right ? 1 : -1, nx = -Math.sin(w.a) * sign, ny = Math.cos(w.a) * sign, into = p.vx * nx + p.vy * ny, over = Math.abs(p.lat) - most;
  p.x -= nx * over; p.y -= ny * over; p.lat = sign * most;
  if (into <= 0) return;
  // Leaning on a wall is never the fast way round.
  const v = speedOf(p), least = Math.min(v, R.wallLeast), rub = v > least ? Math.max(0, 1 - (R.wallRub * dt) / v) : 1; p.vx *= rub; p.vy *= rub;
  const hard = into / Math.max(1, v), tx = Math.cos(w.a), ty = Math.sin(w.a);
  let go = p.vx * tx + p.vy * ty;
  // Almost straight into it: go on along the road and not back.
  if (Math.abs(go) < 0.25 * v) go = 0.25 * v;
  go = Math.sign(go) * Math.max(Math.abs(go) * (1 - R.wallSlow * hard ** 1.25), hard < R.wallSkim ? Math.min(Math.abs(go), v * R.wallSlip) : 0, v * R.wallKeep, Math.min(least, 0.96 * v));
  p.vx = tx * go - nx * into * 0.12; p.vy = ty * go - ny * into * 0.12;
  const to = go >= 0 ? w.a : w.a + Math.PI, off = turn(to - sign * 0.03 - p.aim);
  // A little away from it again, or a car would stick to it.
  if (hard > 0.03) { p.vx -= nx * R.wallOff; p.vy -= ny * R.wallOff; }
  // Only when the nose points into the wall, and not when the tail touches it.
  if (off * sign < 0) p.aim += off * (hard > R.wallSkim ? R.wallTurn : hard > 0.12 ? Math.min(1, R.wallTurn * 1.5) : 0.12);
  if (hard > 0.3 && v > 14) { p.drift = 0; p.spark = 0; }
  if (hard > 0.07 && v > 8) happened?.({ k: "wall", p: clamp(hard * 1.4 * Math.min(1, v / 40), 0, 1) });
}

/** Back on the road, already driving. Past the hole, when that is what went wrong. */
export function rescue(p: Car, t: Track, R: Drive): void {
  const main = t.paths[0]; let s = lapOf(t, p.path, p.s);
  if (p.path) { const c = t.cuts[p.path - 1]; s = p.s < t.paths[p.path].length / 2 ? c.from : lapOf(t, p.path, p.s); }
  for (let k = 0; k < 40 && (main.hole[nearest(main, s)] || main.hole[nearest(main, s + 4)]); k++) s += 4;
  const { power, surge, aim } = p;
  put(p, t, s, clamp(p.path ? 0 : p.lat, -2.5, 2.5), R.backSpeed);
  p.aim = aim + turn(p.aim - aim); p.power = power; p.surge = surge; p.ghost = R.ghostTime; p.safe = R.ghostTime; p.held = true;
}

/** Something hit this car: it spins, and that costs about a second. */
export function hitCar(p: Car, R: Drive): void {
  p.spin = R.spinTime; p.safe = R.spinTime + R.safeTime; p.drift = 0; p.spark = 0; p.kick = 0; p.boosting = false;
}
