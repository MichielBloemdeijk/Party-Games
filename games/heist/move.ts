import type { Command } from "./schema.ts";
import type { Rules } from "./spec.ts";

export const RADIUS = 0.33;
/** The part of a player that movement touches. */
export interface Mover {
  x: number; y: number; vx: number; vy: number; mx: number; my: number; aim: number; dashT: number; dashX: number; dashY: number; dashCd: number;
  stun: number; pace: number; full: boolean; fixed: boolean; alive: boolean;
}
/** Something large on the floor. `long` and `wide` are half of its size. */
export interface Lump { x: number; y: number; a: number; long: number; wide: number }
export interface MoveWorld {
  rules: Rules;
  frozen: boolean;
  solid(x: number, y: number): boolean;
  lumps: Lump[];
  /** Water on the floor. */
  wet: { x: number; y: number; r: number }[];
}

/** One fixed step. The server and the client's prediction both run exactly this, so it must depend only on its arguments. */
export function stepPlayer(p: Mover, cmd: Command, world: MoveWorld, dt: number): void {
  if (!p.alive) return;
  const R = world.rules, len = Math.hypot(cmd.mx, cmd.my), k = len > 1 ? 1 / len : 1, ix = cmd.mx * k, iy = cmd.my * k;
  p.dashCd = Math.max(0, p.dashCd - dt);
  p.stun = Math.max(0, p.stun - dt);
  if (world.frozen) return;
  if (len > 0.15 && p.stun <= 0) p.aim = Math.atan2(iy, ix);
  if (p.fixed) { p.mx = p.my = p.vx = p.vy = p.dashT = 0; return; }
  if (cmd.b && !p.full && p.dashCd <= 0 && p.stun <= 0 && p.dashT <= 0) { p.dashX = Math.cos(p.aim); p.dashY = Math.sin(p.aim); p.dashT = R.dashTime; p.dashCd = R.dashCooldown; }
  if (p.dashT > 0) {
    const step = Math.min(dt, p.dashT);
    p.x += p.dashX * R.dashSpeed * step; p.y += p.dashY * R.dashSpeed * step;
    p.dashT = p.dashT - dt < 1e-9 ? 0 : p.dashT - dt;
    p.mx = p.dashX * R.speed; p.my = p.dashY * R.speed;
  } else {
    const speed = p.stun > 0 ? 0 : R.speed * p.pace, slide = world.wet.some((w) => Math.hypot(w.x - p.x, w.y - p.y) < w.r) ? 0.13 : 1;
    const dx = ix * speed - p.mx, dy = iy * speed - p.my, d = Math.hypot(dx, dy), most = R.accel * slide * dt, f = d > most ? most / d : 1;
    p.mx += dx * f; p.my += dy * f;
    p.x += (p.mx + p.vx) * dt; p.y += (p.my + p.vy) * dt;
  }
  const drag = Math.exp(-7 * dt);
  p.vx *= drag; p.vy *= drag;
  if (Math.abs(p.vx) + Math.abs(p.vy) < 0.01) p.vx = p.vy = 0;
  // Large things push back, but not as hard as you can walk. So you can squeeze past a piano in a doorway.
  for (const l of world.lumps) {
    const dx = p.x - l.x, dy = p.y - l.y;
    if (Math.abs(dx) + Math.abs(dy) > 5) continue;
    const c = Math.cos(l.a), s = Math.sin(l.a), u = dx * c + dy * s, v = dy * c - dx * s, ou = l.long + RADIUS * 0.8 - Math.abs(u), ov = l.wide + RADIUS * 0.8 - Math.abs(v);
    if (ou <= 0 || ov <= 0) continue;
    const by = Math.min(R.speed * 0.6 * dt, ou, ov), pu = ou < ov ? Math.sign(u || 1) * by : 0, pv = ou < ov ? 0 : Math.sign(v || 1) * by;
    p.x += pu * c - pv * s; p.y += pu * s + pv * c;
  }
  collide(p, world.solid, RADIUS);
}

/** Pushes a circle out of the walls around it. Sides go before corners, so that nobody gets stuck on the seams. */
export function collide(p: { x: number; y: number }, solid: (x: number, y: number) => boolean, r: number): void {
  const cx = Math.floor(p.x), cy = Math.floor(p.y);
  if (solid(cx - 1, cy)) p.x = Math.max(p.x, cx + r);
  if (solid(cx + 1, cy)) p.x = Math.min(p.x, cx + 1 - r);
  if (solid(cx, cy - 1)) p.y = Math.max(p.y, cy + r);
  if (solid(cx, cy + 1)) p.y = Math.min(p.y, cy + 1 - r);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    if (!solid(cx + sx, cy + sy)) continue;
    const dx = p.x - (sx > 0 ? cx + 1 : cx), dy = p.y - (sy > 0 ? cy + 1 : cy), d = Math.hypot(dx, dy);
    if (d < r && d > 1e-6) { p.x += dx / d * (r - d); p.y += dy / d * (r - d); }
  }
}
