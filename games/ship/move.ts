import { ceiling, keep, roomAt, windAt, type Deck } from "./deck.ts";
import { PLACES, heightOf, type PlaceDef } from "./places.ts";
import { PERKS, type Command } from "./schema.ts";
import type { Rules } from "./spec.ts";
import { puff } from "./toys.ts";

/** Half the width of somebody, how tall they are and how high they look from. */
export const R = 0.3, TALL = 1.58, EYE = 1.42;
/** You step on things that are at most this much higher. */
const CLIMB = 0.36, BOUNCE = 0.62;

/** The part of a player that walking changes. The server and the browser run the same steps. */
export interface Mover { x: number; y: number; z: number; vx: number; vy: number; vz: number; aim: number; pitch: number; ground: boolean; on: number; seat: number; tumble: boolean; fx: number; fy: number; fz: number }
export interface MoveWorld { rules: Rules; frozen: boolean; /** The ship that somebody is on. */ deck: Deck | null; perks: number; /** In the glove of somebody. */ held: boolean; /** The home planet that somebody is on. */ home?: PlaceDef }

export function stepPlayer(p: Mover, cmd: Command, w: MoveWorld, dt: number): void {
  p.aim = cmd.aim;
  p.pitch = Math.max(-1.5, Math.min(1.5, cmd.pitch));
  if (w.frozen || p.seat || w.held) return;
  const l = Math.hypot(cmd.mx, cmd.my), k = l > 1 ? 1 / l : 1;
  const place = w.home ?? PLACES[p.on - 1];
  if (p.on) { if (place) roam(p, cmd.mx * k, cmd.my * k, cmd.jump, place, w.rules, dt); }
  else if (w.deck) walk(p, cmd.mx * k, cmd.my * k, cmd.jump, w.deck, w, dt);
  // The state is sent with this precision, so both sides have to calculate with it.
  for (const f of ["x", "y", "z", "vx", "vy", "vz", "fx", "fy", "fz"] as const) p[f] = Math.fround(p[f]);
}

function walk(p: Mover, mx: number, my: number, jump: boolean, d: Deck, w: MoveWorld, dt: number): void {
  const S = w.rules, room = roomAt(d, p.x - d.ox, p.y)?.[1], wet = room?.part === "fishtank", castle = room?.part === "castle", light = room?.part === "balloon" ? S.balloonGravity : wet ? S.waterGravity : 1;
  const speed = wet ? S.waterSpeed : S.speed, grip = 1 - Math.exp(-dt * (p.ground ? S.accel : S.airAccel));
  if (!p.tumble) { p.vx += (mx * speed - p.vx) * grip; p.vy += (my * speed - p.vy) * grip; }
  const [wx, wy] = windAt(d, p.x - d.ox, p.y, p.z + 1);
  p.vx += wx * S.wind * dt;
  p.vy += wy * S.wind * dt;
  const tx = p.x - d.ox + p.vx * dt, ty = p.y + p.vy * dt;
  let [x, y] = keep(d, tx, ty, R), floor = 0, springy = false;
  for (const b of d.blocks) {
    const top = b.soft ? b.low + (b.h - b.low) * puff(b.soft.air) : b.h, dx = x - b.x, dy = y - b.y, l = Math.hypot(dx, dy);
    if (l >= b.r + R || b.low >= p.z + TALL) continue;
    if (p.z >= top - CLIMB) { if (l < b.r + 0.12 && top > floor) { floor = top; springy = b.springy; } }
    else if (l > 0) { x = b.x + (dx / l) * (b.r + R); y = b.y + (dy / l) * (b.r + R); }
  }
  [x, y] = keep(d, x, y, R);
  if (roomAt(d, x, y)) { p.x = x + d.ox; p.y = y; }
  // Whoever was thrown bounces off what is in the way.
  if (p.tumble) { if (Math.abs(x - tx) > 0.004) p.vx *= -BOUNCE; if (Math.abs(y - ty) > 0.004) p.vy *= -BOUNCE; }
  if (castle) { springy ||= !floor; recoil(p, x - tx, y - ty); }
  p.vz -= S.gravity * light * dt;
  if (p.ground && jump && !p.tumble) p.vz = (springy ? S.bounce : S.jump) * (w.perks & PERKS.springs ? S.springs : 1);
  p.z += p.vz * dt;
  const roof = ceiling(d, x, y) - TALL;
  if (p.z > roof) { p.z = roof; p.vz = Math.min(0, p.vz); }
  if (p.z > floor) { p.ground = p.z - floor < 0.03; return; }
  // Stepping on something goes smoothly.
  if (floor - p.z > 0.02 && p.vz > -1) p.z += Math.min(floor - p.z, dt * 5); else p.z = floor;
  const fell = p.vz;
  p.vz = 0;
  p.ground = true;
  if (p.tumble) { roll(p, fell, castle ? 0.72 : 0.45); return; }
  if (springy && fell < -2.2) { p.vz = Math.min(9, -fell * (jump ? 1.12 : 0.86)); p.ground = false; }
}

/** The walls of a bouncy castle throw you back, and its floor never lets you stand still while you walk. */
function recoil(p: Mover, dx: number, dy: number): void {
  if (p.tumble) return;
  if (Math.abs(dx) > 0.004) p.vx = Math.sign(dx) * 6.4;
  if (Math.abs(dy) > 0.004) p.vy = Math.sign(dy) * 6.4;
  const wall = Math.abs(dx) > 0.004 || Math.abs(dy) > 0.004;
  if (p.ground && (wall || Math.hypot(p.vx, p.vy) > 1.2)) { p.vz = wall ? 3.4 : 2.6; p.ground = false; }
}

/** Whoever was thrown touches the ground: up again, or done. */
function roll(p: Mover, fell: number, bounce = 0.45): void {
  p.vx *= 0.7; p.vy *= 0.7;
  if (fell < -2.4) { p.vz = -fell * bounce; p.ground = false; } else p.tumble = false;
}

export type Vec = [number, number, number];
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** a + b * k */
export const plus = (a: Vec, b: Vec, k: number): Vec => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const unit = (a: Vec): Vec => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Walks round a planet. (mx, my) goes along where aim 0 points to, and to the right of it. */
function roam(p: Mover, mx: number, my: number, jump: boolean, place: PlaceDef, S: Rules, dt: number): void {
  let u = unit([p.x, p.y, p.z]), f: Vec = [p.fx, p.fy, p.fz];
  let high = Math.max(0, Math.hypot(p.x, p.y, p.z) - heightOf(place, ...u));
  // Turns the ground under your feet, and takes along where you look.
  const turn = (v: Vec, a: number) => {
    const c = Math.cos(a), s = Math.sin(a), up = u, along = dot(f, v);
    f = plus(plus(f, v, along * (c - 1)), up, -along * s);
    u = plus([up[0] * c, up[1] * c, up[2] * c], v, s);
  };
  const grip = 1 - Math.exp(-dt * (p.ground ? S.accel : S.airAccel));
  if (!p.tumble) { p.vx += (mx * S.moonSpeed - p.vx) * grip; p.vy += (my * S.moonSpeed - p.vy) * grip; }
  const speed = Math.hypot(p.vx, p.vy);
  if (speed > 0.001) { const right = cross(u, f); turn(plus([f[0] * (p.vx / speed), f[1] * (p.vx / speed), f[2] * (p.vx / speed)], right, p.vy / speed), (speed * dt) / place.r); }
  let burnt: Vec | null = null;
  for (const s of place.solids) {
    const near = (s.r + R) / place.r, a = Math.acos(Math.max(-1, Math.min(1, dot(u, s.at))));
    if (a >= near || a < 1e-5 || high >= s.h) continue;
    const off = unit(plus(plus(u, s.at, -1), u, -dot(u, plus(u, s.at, -1))));
    turn(off, near - a);
    if (s.hot && !p.tumble) burnt = off;
  }
  u = unit(u);
  f = unit(plus(f, u, -dot(f, u)));
  p.vz -= S.moonGravity * dt;
  if (p.ground && jump && !p.tumble) p.vz = S.moonJump;
  // Whoever touches a fire hops away from it.
  if (burnt) { p.vx = dot(burnt, f) * S.ouch; p.vy = dot(burnt, cross(u, f)) * S.ouch; p.vz = S.ouch * 0.28; }
  if (high < 0.15 && p.vz <= 0 && !p.tumble && place.pads?.some((at) => dot(u, at) > Math.cos(0.9 / place.r))) p.vz = 8.5;
  high += p.vz * dt;
  p.ground = high <= 0.02;
  if (high <= 0) { const fell = p.vz; high = 0; p.vz = 0; if (p.tumble) roll(p, fell); }
  const l = heightOf(place, ...u) + high;
  p.x = u[0] * l; p.y = u[1] * l; p.z = u[2] * l;
  [p.fx, p.fy, p.fz] = f;
}

/** Puts somebody on a planet, a few steps from what there is to see. */
export function land(p: Mover, place: PlaceDef, away: number): void {
  const to = place.look, side = unit(cross(to, Math.abs(to[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1])), other = cross(to, side), v = plus([side[0] * Math.cos(away), side[1] * Math.cos(away), side[2] * Math.cos(away)], other, Math.sin(away));
  const a = 6 / place.r, u = plus([to[0] * Math.cos(a), to[1] * Math.cos(a), to[2] * Math.cos(a)], v, Math.sin(a)), l = heightOf(place, ...u) + 3;
  const f = unit(plus(to, u, -dot(to, u)));
  Object.assign(p, { x: u[0] * l, y: u[1] * l, z: u[2] * l, vx: 0, vy: 0, vz: 0, fx: f[0], fy: f[1], fz: f[2], aim: 0, pitch: -0.3, ground: false, seat: 0 });
}
