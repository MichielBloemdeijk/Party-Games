import { CELL, isBuilt, teamOf } from "./cave.ts";
import type { Command } from "./schema.ts";
import type { Rules } from "./spec.ts";

export const RADIUS = 0.33;
/** First straight ahead, then either side, as wide as the dwarf. The pick and the local preview use the same reach. */
export function swingBlock(p: { x: number; y: number; aim: number }, team: number, reach: number, cells: Uint8Array, w: number): number {
  const ax = Math.cos(p.aim), ay = Math.sin(p.aim);
  for (const side of [0, RADIUS * 0.9, -RADIUS * 0.9]) for (let d = 0.1; d <= reach; d += 0.1) {
    const x = Math.floor(p.x + ax * d - ay * side), y = Math.floor(p.y + ay * d + ax * side), i = y * w + x, c = cells[i];
    if (x < 0 || x >= w || i < 0 || i >= cells.length) return -1;
    // Only bombs can break a bridge.
    if (c !== CELL.FLOOR && c !== CELL.HAZARD && !isBuilt(c, "bridge") && teamOf(c) !== team) return i;
  }
  return -1;
}

/** The part of a player that movement touches. */
export interface Mover {
  x: number; y: number; vx: number; vy: number; mx: number; my: number; aim: number;
  dashT: number; dashX: number; dashY: number; dashCd: number; alive: boolean;
  /** Seconds that they still walk slowly because of a shot. */
  drawT: number;
}
export interface MoveWorld {
  rules: Rules;
  frozen: boolean;
  /** Can this player not walk through this block? */
  solid(x: number, y: number): boolean;
  /** Is this a hazard, that you can only wade through? */
  hazard(x: number, y: number): boolean;
  /** Do they have a bow? */
  bow?: () => boolean;
  /** Everybody else who stands here. Nobody can stand in an enemy. */
  others?: () => Iterable<{ x: number; y: number; alive: boolean; inGame: boolean; team: number }>;
  /** The one who moves, and their clan. */
  self?: unknown; team?: number;
}

/** One fixed step. The server and the client's prediction both run exactly this, so it must depend only on its arguments. */
export function stepPlayer(p: Mover, cmd: Command, world: MoveWorld, dt: number): void {
  if (!p.alive) return;
  const R = world.rules;
  p.aim = cmd.aim;
  p.dashCd = Math.max(0, p.dashCd - dt);
  // A tap counts as much as holding the button, so clicking fast doesn't help.
  p.drawT = cmd.shoot && !world.frozen && world.bow?.() ? R.bowSlowTime : Math.max(0, p.drawT - dt);
  let ix = world.frozen ? 0 : cmd.mx, iy = world.frozen ? 0 : cmd.my;
  const len = Math.hypot(ix, iy);
  if (len > 1) { ix /= len; iy /= len; }
  if (cmd.dash && !world.frozen && p.dashCd <= 0 && p.dashT <= 0) {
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
    const speed = R.speed * (world.hazard(p.x, p.y) ? R.hazardSpeed : 1) * (p.drawT > 0 ? R.bowSpeed : 1), dx = ix * speed - p.mx, dy = iy * speed - p.my, d = Math.hypot(dx, dy), k = d > R.accel * dt ? R.accel * dt / d : 1;
    p.mx += dx * k; p.my += dy * k;
    p.x += (p.mx + p.vx) * dt; p.y += (p.my + p.vy) * dt;
  }
  const drag = Math.exp(-7 * dt);
  p.vx *= drag; p.vy *= drag;
  if (Math.abs(p.vx) + Math.abs(p.vy) < 0.01) p.vx = p.vy = 0;
  if (p.dashT <= 0) apart(p, world, dt);
  collide(p, world);
}

/** Pushes them out of whoever they stand in. A dash goes through everybody. */
function apart(p: Mover, world: MoveWorld, dt: number): void {
  if (!world.others) return;
  const R = world.rules, wide = R.bodyWidth;
  let x = 0, y = 0;
  for (const o of world.others()) {
    if (o === world.self || !o.alive || !o.inGame) continue;
    const dx = p.x - o.x, dy = p.y - o.y, d = Math.hypot(dx, dy);
    if (d >= wide || d < 1e-6) continue;
    const much = Math.min(wide - d, (o.team === world.team ? R.pushFriend : R.pushFoe) * dt);
    x += dx / d * much; y += dy / d * much;
  }
  p.x += x; p.y += y;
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
