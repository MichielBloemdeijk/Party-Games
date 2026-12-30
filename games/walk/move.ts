import { HANDLE, LIT, STOP, type BusState, type Command } from "./schema.ts";
import type { Rules } from "./spec.ts";

/** The part of a player that movement touches. */
export interface Mover {
  t: number; x: number; y: number; vx: number; vy: number; grip: number; stun: number; tough: number; dash: number; wall: number; slide: boolean;
  held: number; air: number; aim: number; dashCd: number; seat: number; up: number; bag: number;
}
export type Spot = readonly [x: number, y: number];
/** What a step needs to know about the bus. The rules and the browser both make one from what is synced. */
export interface Ground extends Rules {
  long: number; wide: number; poles: readonly Spot[]; seats: readonly Spot[];
  wheels: ArrayLike<{ driver: string; at: number; way: number; power: number }>;
  /** When somebody pressed STOP, or Infinity. */
  stopAt: number;
  /** The buttons that are lit: where, and which. The one that was pressed, or -1. */
  lit: readonly Spot[]; buttons: readonly number[]; pressed: number;
  /** The sides are gone. */
  open: boolean; frozen: boolean;
  /** Does somebody else hold this pole, or have a hand on this button? */
  taken: (pole: number) => boolean;
}
const parsed = new Map<string, Spot[]>();
/** A held pole is numbered by its position in this shared list. */
export function polesOf(text: string): readonly Spot[] {
  let p = parsed.get(text);
  if (!p) { if (parsed.size > 60) parsed.clear(); parsed.set(text, (p = text ? text.split(",").map((s) => s.split(" ").map(Number) as [number, number]) : [])); }
  return p;
}
/** One wheel is at the front. The second one is at the back, and looks the other way. */
export const seatAt = (i: number, long: number): Spot => [i ? -long / 2 + 0.85 : long / 2 - 0.85, 0];
/** Where a button is. 0 is at the back, 1 and 2 are left and right. With two wheels there are six, all at the sides. */
export function buttonAt(i: number, long: number, wide: number, wheels: number): Spot {
  const side = wide / 2 - 0.4;
  if (wheels > 1) return [((i >> 1) - 1) * long * 0.23, i % 2 ? side : -side];
  return i === 0 ? [-long / 2 + 0.55, 0] : [-long * 0.2, i === 1 ? -side : side];
}
/** How many places there are for a button. */
export const buttonsFor = (wheels: number): number => (wheels > 1 ? 6 : 3);
/** Which wheel throws somebody who stands here. */
export const halfOf = (x: number, wheels: number): number => (wheels > 1 && x < 0 ? 1 : 0);
/** Seconds that the brakes take to empty the whole bus. */
export const brakeTime = (long: number, B: Rules["B"]): number => 0.4 + long / B.fastest;
/** Do the brakes throw at this moment? */
export const braking = (G: Ground, t: number): boolean => t >= G.stopAt + G.B.warn && t < G.stopAt + G.B.warn + brakeTime(G.long, G.B);
/** How hard, and to which side, the bus swings here. */
export function swingAt(G: Ground, t: number, x: number): number {
  const w = G.wheels[halfOf(x, G.wheels.length)], s = w ? t - w.at - G.D.warn : -1;
  return w && s >= 0 && s < G.D.swingTime ? G.D.swing * w.power * w.way : 0;
}
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const toward = (v: number, to: number, by: number) => (v < to ? Math.min(to, v + by) : Math.max(to, v - by));

/** A lit button takes priority over both a pole and a suitcase. */
export function byButton(p: { x: number; y: number }, G: Ground): boolean {
  return G.lit.some(([x, y]) => Math.hypot(p.x - x, p.y - y) < G.W.reach + 0.1);
}

/** The nearest pole that is free, from 1. 0 is none, also next to a red button: there the same key presses STOP. */
export function poleNear(p: { x: number; y: number }, G: Ground): number {
  if (byButton(p, G)) return 0;
  let best = 0, near = G.W.reach;
  G.poles.forEach(([x, y], i) => { const d = Math.hypot(p.x - x, p.y - y); if (d < near && !G.taken(i + 1)) { near = d; best = i + 1; } });
  return best;
}

/** The lit button within reach that nobody has a hand on, or -1. */
export function handNear(p: { x: number; y: number }, G: Ground): number {
  let best = -1, near = G.W.reach + 0.1;
  G.lit.forEach(([x, y], n) => { const d = Math.hypot(p.x - x, p.y - y); if (d < near && !G.taken(HANDLE + G.buttons[n] + 1)) { near = d; best = G.buttons[n]; } });
  return best;
}

/** One step of one person. The server and the browser run exactly the same, so it only depends on its arguments. */
export function step(p: Mover, cmd: Command, G: Ground, dt: number): void {
  const { W, B, D } = G, hx = G.long / 2, hy = G.wide / 2, r = W.body * 0.8;
  let mx = G.frozen ? 0 : cmd.mx, my = G.frozen ? 0 : cmd.my;
  const m = Math.hypot(mx, my);
  if (m > 1) { mx /= m; my /= m; }
  p.t += dt;
  p.dashCd = Math.max(0, p.dashCd - dt); p.tough = Math.max(0, p.tough - dt);
  if (p.up > 0) {
    // Above the bus: you choose where you come down, but not right on a wheel.
    if (p.up > 0.25 && p.up <= W.hang + 0.1) {
      const back = G.seats.length > 1 ? seatAt(1, G.long)[0] + W.away : -hx + 0.6, front = seatAt(0, G.long)[0] - W.away;
      p.x = clamp(p.x + mx * W.glide * dt, back, front); p.y = clamp(p.y + my * W.glide * dt, -hy + 0.5, hy - 0.5);
      if (m > 0.1) p.aim = Math.atan2(my, mx);
    }
    return;
  }
  if (p.seat) {
    const [x, y] = seatAt(p.seat - 1, G.long);
    p.x = x; p.y = y; p.vx = p.vy = p.dash = p.stun = p.held = p.wall = p.air = 0; p.slide = false; p.aim = p.seat > 1 ? Math.PI : 0; p.grip = Math.min(1, p.grip + dt / W.dry);
    return;
  }
  if (p.air > 0) {
    p.air = Math.max(0, p.air - dt); p.x = clamp(p.x + p.vx * dt, -hx + r, hx - r); p.y = clamp(p.y + p.vy * dt, -hy + r, hy - r);
    if (!p.air) { p.vx *= 0.3; p.vy *= 0.3; p.stun = Math.max(p.stun, 0.12); }
    return;
  }
  const brake = braking(G, p.t), swing = brake ? 0 : swingAt(G, p.t, p.x), late = p.t > G.stopAt + B.warn + B.grace;
  // ---- holding on
  if (p.held) {
    const at = p.held > HANDLE ? buttonAt(p.held - HANDLE - 1, G.long, G.wide, G.wheels.length) : G.poles[p.held - 1];
    p.vx = p.vy = p.dash = p.stun = p.wall = 0; p.slide = false;
    // A hand on a button stays there until somebody presses another one, or a hard swing takes you away.
    if (p.held > HANDLE ? G.stopAt < Infinity ? G.pressed !== p.held - HANDLE - 1 : !G.buttons.includes(p.held - HANDLE - 1) || swing !== 0 && G.wheels[halfOf(p.x, G.wheels.length)].power > B.brave : !cmd.a || !at) p.held = 0;
    else {
      if (at) {
        // An arm's length away from it, on the side where you came from.
        const dx = p.x - at[0], dy = p.y - at[1], d = Math.hypot(dx, dy) || 1, k = 1 - Math.exp(-22 * dt);
        p.x += (at[0] + (dx / d) * 0.5 - p.x) * k; p.y += (at[1] + (dy / d) * 0.5 - p.y) * k;
        if (m > 0.2) p.aim = Math.atan2(my, mx);
      }
      p.x = clamp(p.x, -hx + 0.3, hx - 0.3); p.y = clamp(p.y, -hy + 0.3, hy - 0.3);
      if (p.held <= HANDLE && !brake) { p.grip = Math.max(0, p.grip - dt / W.grip); if (p.grip <= 0) { p.held = 0; p.stun = W.slip; } }
      return;
    }
  }
  p.grip = Math.min(1, p.grip + dt / W.dry);
  p.stun = Math.max(0, p.stun - dt);
  if (!p.stun) p.wall = 0;
  // Your hand on a red button: it rings when you let go.
  if (cmd.a && !G.frozen && p.stun <= 0 && p.dash <= 0 && !swing) { const i = handNear(p, G); if (i >= 0) { p.held = HANDLE + i + 1; p.vx = p.vy = 0; p.slide = false; return; } }
  // Grab it as soon as you can reach it, also in the first moment of being thrown. With a suitcase in your hands the button throws that, until the bell rings.
  if (cmd.a && !G.frozen && p.stun <= 0 && p.dash <= 0 && p.grip >= W.again && !(brake && late) && (!p.bag || G.stopAt < Infinity)) {
    const pole = poleNear(p, G);
    if (pole) { p.held = pole; p.vx = p.vy = 0; p.slide = false; return; }
  }
  if (brake) {
    // To the front, and out. All you can do is steer a little.
    p.vx = Math.min(B.fastest, p.vx + B.pull * dt); p.vy = toward(p.vy, my * 3, 40 * dt); p.slide = true; p.dash = 0; p.wall = 0; p.aim = 0;
  } else if (p.dash > 0) {
    p.dash = Math.max(0, p.dash - dt); p.vx = Math.cos(p.aim) * W.dash; p.vy = Math.sin(p.aim) * W.dash;
    if (p.dash <= 0) { p.vx *= 0.3; p.vy *= 0.3; }
  } else {
    p.slide = false;
    const free = p.stun <= 0, k = (free ? (m > 0.05 ? W.accel : W.brake) : W.brake * 0.45) * (swing ? 0.1 : 1) * dt, fast = W.run * (p.bag ? W.carry : 1), tx = free ? mx * fast : 0, ty = free ? my * fast : 0, d = Math.hypot(tx - p.vx, ty - p.vy);
    if (d <= k) { p.vx = tx; p.vy = ty; } else { p.vx += ((tx - p.vx) / d) * k; p.vy += ((ty - p.vy) / d) * k; }
    if (free && m > 0.1) p.aim = Math.atan2(my, mx);
    if (free && cmd.b && p.dashCd <= 0 && !G.frozen) { p.dash = W.dashTime; p.dashCd = W.dashCooldown; }
  }
  p.vy += swing * dt;
  p.x += p.vx * dt; p.y += p.vy * dt;
  // Nobody walks off by accident. Only the bus or a shove takes you over the edge.
  if (!brake || p.x < 0) { const e = hx - r; if (Math.abs(p.x) > e) { p.x = clamp(p.x, -e, e); p.vx = 0; } }
  const wide = hy - r, side = Math.sign(p.y), v = p.vy * side;
  const thrown = v > D.splat && (v > W.run || swing * side > 0 || p.dash > 0);
  if (Math.abs(p.y) > wide && !(G.open && (thrown || p.stun > 0 || Math.abs(p.y) > hy))) {
    p.y = side * wide;
    if (!G.open && v > D.splat && !brake) { p.wall = side; p.stun = Math.max(p.stun, D.stuck); p.vx = 0; p.dash = 0; }
    if (v > 0) p.vy = 0;
  }
}

/** Everything about the state that a step needs, for this person. */
export function groundOf(s: BusState, R: Rules, id: string): Ground {
  const buttons = s.what === LIT ? [s.lit, s.lit2].filter((b) => b >= 0) : [];
  return {
    ...R, long: s.long, wide: s.wide, poles: polesOf(s.poles), seats: [...s.wheels].map((_, i) => seatAt(i, s.long)), wheels: s.wheels as never,
    stopAt: s.what === STOP ? s.since : Infinity, open: s.stage > 0, buttons, pressed: s.pressed, lit: buttons.map((b) => buttonAt(b, s.long, s.wide, s.wheels.length)), frozen: s.phase !== "playing" || s.pause > 0,
    taken: (n) => { for (const [k, q] of s.players) if (k !== id && q.held === n && q.inGame) return true; return false; },
  };
}
