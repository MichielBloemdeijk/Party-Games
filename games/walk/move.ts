import { BARRIER, BRIDGE, DITCH, LANE, LANES, YARD, dry, holesIn, inSplit, sideOf, slope, spot, within, type Hole } from "./road.ts";
import { CAR, FAN, type Command, type WalkState } from "./schema.ts";
import { CROW_CLEARANCE, type World } from "./spec.ts";

/** The part of a player that movement touches, and what it needs to know from the server. */
export interface Mover {
  x: number; y: number; z: number; vx: number; vy: number; vz: number; v: number; s: number; aim: number;
  tilt: number; legs: number; stride: number; groove: number; missed: number; tapped: boolean; down: number; alive: boolean;
  readonly form: number; readonly near: number; readonly lead: number; readonly load: number; readonly slow: number; readonly by: string; readonly arm: string;
}
/** The world around a walker. The rules and the browser both make one from what is synced. */
export interface Ground {
  world: World; route: string; seed: number; bus: number; busV: number; wind: number;
  /** The side of a split road that the bus is on, or 0. */
  side: number;
  frozen: boolean;
  /** People on the bridge. */
  swing: number; time: number;
  cows: readonly { x: number; y: number }[];
  /** Where the barriers of a railway are down, or Infinity. */
  shut: number;
  /** The gate of the shortcut still lets somebody through. */
  open: boolean;
  /** Which way "Step" is not the first button: something else is near. */
  steps: boolean;
  /** Where the walkers are, for whoever is on the bus. */
  front: number; rear: number;
}
export const GRAVITY = 16, DECAY = 2.6;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const tired = (legs: number): number => clamp(1 - legs / 55, 0, 1);

/** How far from the beat somebody is, from -0.5 to 0.5. 0 is right on it. */
export function offBeat(stride: number, W: World): number { const b = stride / W.beat; return b - Math.round(b); }
export const BEAT = 0.17;

/** One step. The server and the browser run exactly the same, so it only depends on its arguments. */
export function step(p: Mover, cmd: Command, G: Ground, dt: number): void {
  if (!p.alive) { if (p.form) ride(p, cmd, G, dt); return; }
  // Whoever carries you decides.
  if (p.by) { p.v = p.s = p.tilt = 0; p.tapped = cmd.a; p.legs = Math.min(100, p.legs + 4 * dt); return; }
  const W = G.world, far = Math.hypot(cmd.mx, cmd.my), k = far > 1 ? 1 / far : 1, mx = cmd.mx * k, ahead = Math.max(0, -cmd.my * k), back = Math.max(0, cmd.my * k);
  const up = G.frozen || p.down > 0 || p.z > 0.02, s = spot(G.route, W, p.x), w = tired(p.legs);
  const from = p.x, was = sideOf(p.y);
  // Pushes, which fade out. In the air they don't.
  const left = G.frozen ? Math.exp(-14 * dt) : p.z > 0.02 ? 1 : Math.exp(-DECAY * dt);
  p.x += p.vx * dt; p.y += p.vy * dt;
  p.vx *= left; p.vy *= left;
  if (p.z > 0 || p.vz > 0) {
    p.vz -= GRAVITY * dt; p.z += p.vz * dt;
    if (p.z <= 0) { p.z = 0; p.vz = p.vz < -5 ? -p.vz * 0.3 : 0; if (p.down > 0) { p.vx *= 0.6; p.vy *= 0.6; } }
  }
  if (p.down > 0) { if (p.z <= 0.02) p.down = Math.max(0, p.down - dt); p.tilt = 0; p.groove = 0; }

  // ---- speed
  const steep = slope(G.route, W, p.x), strength = 0.62 + 0.38 * Math.min(1, p.legs / 60), wet = within(s, "mud", W) && Math.abs(p.y - dry(G.seed, W, s.u)) > 1.05;
  const lane = p.y > LANE - 0.2 && within(s, "gap", W), edge = Math.abs(p.y) > W.half && !lane && !(p.y > 0 && within(s, "station", W));
  const most = W.pace * W.top * strength * (1 - 0.32 * p.load) * (1 + 0.012 * p.groove), stroll = W.pace * W.stroll * Math.min(1, strength + 0.08);
  let want = up ? 0 : (stroll + ahead * Math.max(0, most - stroll)) * (1 - back);
  want *= p.slow * (wet ? 0.66 : 1) * (edge ? 0.72 : 1) * (lane ? 1.42 : 1) * clamp(1 - steep * 1.5, 0.7, 1.22);
  p.v += clamp(want - p.v, -W.accel * W.grip * 1.6 * dt, W.accel * W.grip * dt);
  p.x += p.v * dt;

  // ---- balance: a body that leans over walks that way by itself, and stepping towards it brings it back up.
  const reflex = up ? 0 : clamp(p.tilt * 0.62, -0.62, 0.62), sideways = up ? 0 : clamp(mx + reflex * (1 - Math.abs(mx)), -1, 1) * W.side * (0.75 + 0.25 * p.slow);
  p.s += clamp(sideways - p.s, -26 * W.grip * dt, 26 * W.grip * dt);
  p.y += p.s * dt;
  if (!up) {
    const fast = p.v / W.pace, shaky = w + (steep < -0.05 ? 0.25 : 0) + (1 - W.grip) * 0.4 + p.load * 0.25 + (within(s, "bridge", W) ? 0.12 * Math.min(6, G.swing) : 0), held = p.arm ? 0.55 : 1;
    const sway = Math.sin(p.stride * 0.93) * 0.6 + Math.sin(p.stride * 0.37 + 1.3) * 0.7 + Math.sin(p.stride * 0.213 + 0.4) * 0.5, grow = -2.4 + 3.3 * Math.min(1.25, shaky) * W.wobble;
    p.tilt += ((held < 1 ? Math.min(grow, -0.7) : grow) * p.tilt - (mx + reflex * (1 - Math.abs(mx))) * 1.25 + sway * (0.12 + shaky * 0.85) * W.wobble * held * Math.min(1, fast)) * dt;
    if (within(s, "bridge", W)) { const swing = Math.sin(G.time * 1.7) * (0.35 + 0.14 * Math.min(8, G.swing)); p.y += swing * dt; }
    if (within(s, "storm", W)) { p.vy += G.wind * 3.4 * dt; p.tilt += G.wind * 1.15 * dt; }
    p.aim = Math.atan2(p.s * 0.8, Math.max(1, p.v));
  }

  // ---- legs
  if (!G.frozen) {
    const f = p.v / W.pace, lonely = 1 - (1 - W.company) * Math.min(1, p.near / 3), first = 1 + Math.max(0, p.lead - 5) / W.wind, resting = within(s, "stop", W) ? 2.6 : 1;
    if (f > 0.55 && !up) p.legs -= W.drain * f ** 2.3 * lonely * first * (1 + clamp(steep, -0.12, 0.3) * 6) * (wet ? 1.45 : 1) * (1 + p.load * 0.9) * (1 - W.groove * p.groove) * dt;
    else p.legs += W.rest * (1 - f) * resting * (p.down > 0 ? 0.5 : 1) * dt;
    p.legs = clamp(p.legs, 0, 100);
  }

  // ---- the beat
  const tap = cmd.a && !p.tapped;
  p.tapped = cmd.a;
  if (!up) {
    p.stride += p.v * dt; p.missed += p.v * dt;
    if (tap && G.steps) {
      const good = Math.abs(offBeat(p.stride, W)) < BEAT;
      // Twice on the same beat is once.
      if (good && p.missed > W.beat * 0.6) {
        // On the last street, link two beats to kick off. Pushes do not advance the beat.
        if (s.kind === "last" && ahead >= 0.8 && p.groove > 0 && p.missed < W.beat * 1.5) p.vx += W.surge * ahead;
        p.groove = Math.min(5, p.groove + 1); p.missed = 0;
      } else if (!good) p.groove = Math.max(0, p.groove - 2);
    }
    if (p.missed > W.beat * 4 && p.groove > 0) { p.groove--; p.missed = W.beat * 2.4; }
  }

  // ---- what is in the way
  const r = 0.38 * W.size, S = spot(G.route, W, p.x);
  for (const c of G.cows) {
    const dx = p.x - c.x, dy = p.y - c.y, ex = dx / 1.35, ey = dy / 0.75, d = Math.hypot(ex, ey), lim = 1 + r;
    if (d < lim && p.z < 1.3) { const n = d > 1e-4 ? lim / d - 1 : 1; p.x += dx * n || -0.02; p.y += dy * n; if (Math.abs(ex) > Math.abs(ey)) p.v = Math.min(p.v, 0.6); }
  }
  // Nobody walks through the barriers. Whoever is already behind them had better run.
  if (from <= G.shut + 0.01 && p.x > G.shut) { p.x = G.shut; p.v = Math.min(p.v, 0.3); p.vx = Math.min(0, p.vx); }
  let most_ = W.half + W.verge;
  if (within(S, "station", W) && p.y > 0) most_ = YARD - 0.9;
  if (within(S, "tunnel", W)) most_ = W.half - 0.3;
  if (within(S, "bridge", W)) most_ = 99;
  if (within(S, "gap", W)) {
    // A hedge between the road and the shortcut. It ends when the shortcut does.
    if (p.y > LANE - 0.2) { if (lane || G.open) { p.y = clamp(p.y, LANE + 0.2, LANES); most_ = 99; } else { p.y = W.half - 0.1; p.s = Math.min(0, p.s); } } else if (p.y > W.half) p.y = W.half;
  }
  if (Math.abs(p.y) > most_) { p.y = clamp(p.y, -most_, most_); p.s = 0; if (p.vy * p.y > 0) p.vy *= -0.4; }
  // Two roads with a ditch in between. The bus is only on one of them.
  const split = inSplit(S, W);
  if (split && p.y * was < DITCH) { p.y = was * DITCH; if (p.s * was < 0) p.s = 0; if (p.vy * was < 0) p.vy *= -0.3; }
  if (p.x < G.bus - 0.5 && !G.frozen && !(split && G.side && G.side !== was)) p.x = G.bus - 0.5;
}

/** Whoever is on the bus: a crow over the road, a small car on it, or a fan next to it. */
function ride(p: Mover, cmd: Command, G: Ground, dt: number): void {
  const far = Math.hypot(cmd.mx, cmd.my), n = far > 1 ? 1 / far : 1, mx = cmd.mx * n, my = -cmd.my * n, k = 1 - Math.exp(-5 * dt), W = G.world, wide = W.half + W.verge;
  if (p.form === CAR) {
    p.v += ((G.frozen ? 0 : 10 + my * 3.5) - p.v) * k; p.s += (mx * 5 - p.s) * k;
    p.z = 0;
    const was = sideOf(p.y); p.x += p.v * dt; p.y = clamp(p.y + p.s * dt, -W.half + 0.7, W.half - 0.7);
    if (p.y * was < 1.2 && inSplit(spot(G.route, W, p.x), W)) p.y = was * 1.2;
    p.aim = Math.atan2(p.s, p.v);
    return;
  }
  if (p.form === FAN) {
    // Stands still next to the road. The server puts it further on when everybody is past.
    p.s = mx; p.v = 0; p.z = 0;
    if (mx > 0.4) p.y = wide - 1; else if (mx < -0.4) p.y = -wide + 1;
    p.aim = p.y > 0 ? -Math.PI / 2 : Math.PI / 2;
    return;
  }
  // The crow flies along with the walkers by itself, and back to them when you let go.
  const rest = Math.abs(my) < 0.1 ? clamp(((G.front + G.rear) / 2 - 1.5 - p.x) * 0.9, -4, 5) : 0;
  p.v += ((G.frozen ? 0 : W.pace + my * 7.5 + rest) - p.v) * k; p.s += (mx * 6.5 - p.s) * k;
  p.x = clamp(p.x + p.v * dt, Math.max(G.rear - 6, G.bus + CROW_CLEARANCE), G.front + 26); p.y = clamp(p.y + p.s * dt, -wide - 3, wide + 3);
  p.z += (3.1 - p.z) * k;
  p.aim = Math.atan2(p.s, Math.max(2, p.v));
}

/** Everything about the state that walking needs. */
export function groundOf(state: WalkState, world: World, steps: (id: string) => boolean, id: string, time: number): Ground {
  let swing = 0, front = -1e9, rear = 1e9, open = false, shut = Infinity;
  for (const p of state.players.values()) if (p.inGame && p.alive) {
    front = Math.max(front, p.x); rear = Math.min(rear, p.x);
    if (within(spot(state.route, world, p.x), "bridge", world)) swing++;
  }
  if (front < rear) front = rear = state.bus + 12;
  const cows: { x: number; y: number }[] = [];
  for (const t of state.things.values()) if (t.kind === "cow") cows.push(t); else if (t.kind === "gate" && t.n > 0) open = true; else if (t.kind === "train" && t.n === 2) shut = t.x - BARRIER;
  return { world, route: state.route, seed: state.seed, bus: state.bus, busV: state.busV, side: state.side, wind: state.wind, frozen: state.phase !== "playing", swing, time, cows, open, shut, steps: steps(id), front, rear };
}
export const holesNear = (G: { route: string; seed: number; world: World }, x: number): Hole[] => { const s = spot(G.route, G.world, x); return s.kind === "tunnel" ? holesIn(G.seed, s.part, G.world) : []; };
export const onBridge = (y: number) => Math.abs(y) <= BRIDGE;
