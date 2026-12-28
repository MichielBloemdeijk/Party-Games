import { hanging, holds, knotOf, tied } from "./group.ts";
import type { Command } from "./schema.ts";
import type { ModeDef, Rules } from "./spec.ts";

/** The part of a player that movement touches. */
export interface Mover {
  x: number; y: number; vx: number; vy: number; mx: number; my: number; aim: number;
  yankT: number; yankX: number; yankY: number; dashCd: number;
  air: number; hang: number; fall: number; alive: boolean;
}
export interface MoveWorld {
  rules: Rules;
  mode: ModeDef;
  frozen: boolean;
  solid(x: number, y: number): boolean;
}

/** Whoever dangles hangs at most this far from the knot, times two. */
const SHORT = 2.5;

/**
 * One fixed step of player movement. The server and the client's prediction both run exactly this,
 * so it must depend only on its arguments. `mates` are the others in the group, and are only read.
 * What only the server decides (yanks, sweeps, points) is in bands.ts.
 */
export function stepPlayer(p: Mover, cmd: Command, world: MoveWorld, mates: readonly Mover[], dt: number): void {
  if (hanging(p)) return dangle(p, cmd, world, mates, dt);
  const stood = tied(p);
  walk(p, cmd, world, dt);
  if (!stood || world.frozen) return;
  if (p.fall > 0) {
    // Over the edge, but somebody in the group still has floor below their feet.
    if (mates.some((q) => holds(q) && (q.yankT > 0 || world.solid(q.x, q.y)))) { p.fall = p.air = 0; p.hang = world.mode.hangTime; p.mx = p.my = 0; }
  } else if (p.yankT <= 0) pull(p, mates, world.mode, world.mode.bandLength, mates.some(hanging) ? 0.4 : 1, dt);
}

/** The band only changes your speed, never your place, so nothing ever jumps. */
function pull(p: Mover, mates: readonly Mover[], mode: ModeDef, length: number, share: number, dt: number): void {
  const on = mates.filter(tied);
  if (!on.length) return;
  // Twice the way to the knot is, for two people, exactly the way to the other one.
  const knot = knotOf([p, ...on]), dx = (knot.x - p.x) * 2, dy = (knot.y - p.y) * 2, d = Math.hypot(dx, dy), over = d - length;
  if (over <= 0) return;
  const force = Math.min(300, mode.bandPull * over * (1 + (over / mode.bandStretch) ** 2)) * share;
  p.vx += (dx / d) * force * dt;
  p.vy += (dy / d) * force * dt;
}

/** Swings below the edge until somebody yanks, or the time is up. */
function dangle(p: Mover, cmd: Command, world: MoveWorld, mates: readonly Mover[], dt: number): void {
  p.hang = Math.max(1e-3, p.hang - dt);
  const drag = Math.exp(-3 * dt);
  p.vx = (p.vx + cmd.mx * 6 * dt) * drag;
  p.vy = (p.vy + cmd.my * 6 * dt) * drag;
  pull(p, mates, world.mode, Math.min(SHORT, world.mode.bandLength), 0.5, dt);
  const x = p.x + p.vx * dt, y = p.y + p.vy * dt;
  // Never under the floor, or nobody would see them.
  if (world.solid(x, y)) { p.vx = p.vy = 0; return; }
  p.x = x; p.y = y;
}

function walk(p: Mover, cmd: Command, world: MoveWorld, dt: number): void {
  if (!p.alive) return;
  const R = world.rules, speed = world.mode.moveSpeed;
  if (p.fall > 0) {
    p.fall += dt;
    const drag = Math.exp(-3 * dt);
    p.mx *= drag; p.my *= drag; p.vx *= drag; p.vy *= drag;
    p.x += (p.mx + p.vx) * dt;
    p.y += (p.my + p.vy) * dt;
    return;
  }
  p.aim = cmd.aim;
  p.dashCd = Math.max(0, p.dashCd - dt);
  if (world.frozen) return;

  const yanked = p.yankT > 0;
  if (yanked) {
    // The last step may be partial, so that the distance is always speed * time.
    const step = Math.min(dt, p.yankT);
    p.x += p.yankX * world.mode.yankSpeed * step;
    p.y += p.yankY * world.mode.yankSpeed * step;
    p.yankT -= dt;
    if (p.yankT <= 1e-9) { p.yankT = 0; p.mx = p.yankX * speed; p.my = p.yankY * speed; }
  } else {
    const len = Math.max(1, Math.hypot(cmd.mx, cmd.my));
    // Strong knockback takes away most of your steering.
    const control = 1 - R.knockControlLoss * Math.min(1, Math.hypot(p.vx, p.vy) / 12);
    const dx = (cmd.mx / len) * speed - p.mx, dy = (cmd.my / len) * speed - p.my, d = Math.hypot(dx, dy), max = R.moveAccel * control * dt, k = d > max ? max / d : 1;
    p.mx += dx * k;
    p.my += dy * k;
  }

  // Exact integral of exponential decay: an impulse v always travels v / knockDecay.
  const decay = Math.exp(-R.knockDecay * dt), glide = (1 - decay) / R.knockDecay;
  p.x += p.vx * glide + (yanked ? 0 : p.mx * dt);
  p.y += p.vy * glide + (yanked ? 0 : p.my * dt);
  p.vx *= decay;
  p.vy *= decay;

  if (p.yankT > 0 || world.solid(p.x, p.y)) p.air = 0;
  else {
    p.air += dt;
    if (p.air >= R.coyoteTime) p.fall = dt;
  }
}
