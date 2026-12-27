import type { Command } from "./schema.ts";
import type { Rules } from "./spec.ts";

export const RADIUS = 0.33;
/** The part of a player that movement touches. */
export interface Mover {
  x: number; y: number; vx: number; vy: number; mx: number; my: number; aim: number;
  dashT: number; dashX: number; dashY: number; dashCd: number; alive: boolean;
}
export interface MoveWorld {
  rules: Rules;
  frozen: boolean;
  /** Can this player not walk through this block? */
  solid(x: number, y: number): boolean;
  /** Is this a hazard, that you can only wade through? */
  hazard(x: number, y: number): boolean;
}

/** One fixed step. The server and the client's prediction both run exactly this, so it must depend only on its arguments. */
export function stepPlayer(p: Mover, cmd: Command, world: MoveWorld, dt: number): void {
  if (!p.alive) return;
  const R = world.rules;
  p.aim = cmd.aim;
  p.dashCd = Math.max(0, p.dashCd - dt);
  if (world.frozen) return;
  let ix = cmd.mx, iy = cmd.my;
  const len = Math.hypot(ix, iy);
  if (len > 1) { ix /= len; iy /= len; }
  if (cmd.dash && p.dashCd <= 0 && p.dashT <= 0) {
    p.dashX = len > 0.1 ? cmd.mx / len : Math.cos(cmd.aim);
    p.dashY = len > 0.1 ? cmd.my / len : Math.sin(cmd.aim);
    p.dashT = R.dashTime;
    p.dashCd = R.dashCooldown;
  }
  if (p.dashT > 0) {
    const step = Math.min(dt, p.dashT);
    p.x += p.dashX * R.dashSpeed * step;
    p.y += p.dashY * R.dashSpeed * step;
    p.dashT = p.dashT - dt < 1e-9 ? 0 : p.dashT - dt;
    p.mx = p.dashX * R.speed; p.my = p.dashY * R.speed;
  } else {
    const speed = R.speed * (world.hazard(p.x, p.y) ? R.hazardSpeed : 1), dx = ix * speed - p.mx, dy = iy * speed - p.my, d = Math.hypot(dx, dy), k = d > R.accel * dt ? R.accel * dt / d : 1;
    p.mx += dx * k; p.my += dy * k;
    p.x += (p.mx + p.vx) * dt; p.y += (p.my + p.vy) * dt;
  }
  const drag = Math.exp(-7 * dt);
  p.vx *= drag; p.vy *= drag;
  if (Math.abs(p.vx) + Math.abs(p.vy) < 0.01) p.vx = p.vy = 0;
  collide(p, world);
}

/** Pushes a circle out of the blocks around it. Sides go before corners, so that nobody gets stuck on the seams. */
function collide(p: Mover, world: MoveWorld): void {
  const cx = Math.floor(p.x), cy = Math.floor(p.y);
  if (world.solid(cx - 1, cy)) p.x = Math.max(p.x, cx + RADIUS);
  if (world.solid(cx + 1, cy)) p.x = Math.min(p.x, cx + 1 - RADIUS);
  if (world.solid(cx, cy - 1)) p.y = Math.max(p.y, cy + RADIUS);
  if (world.solid(cx, cy + 1)) p.y = Math.min(p.y, cy + 1 - RADIUS);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    if (!world.solid(cx + sx, cy + sy)) continue;
    const dx = p.x - (sx > 0 ? cx + 1 : cx), dy = p.y - (sy > 0 ? cy + 1 : cy), d = Math.hypot(dx, dy);
    if (d < RADIUS && d > 1e-6) { p.x += dx / d * (RADIUS - d); p.y += dy / d * (RADIUS - d); }
  }
}
