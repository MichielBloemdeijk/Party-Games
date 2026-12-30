import { CELL, isBuilt, openLine, teamOf, upright } from "./cave.ts";
import { along, type Rail } from "./rails.ts";
import type { Command } from "./schema.ts";
import type { Rules } from "./spec.ts";

export const RADIUS = 0.33;
/** Can these two hit each other past what stands around them? A corner that only just comes between them does not count, and it is the same for both. */
export function openSwing(a: { x: number; y: number }, b: { x: number; y: number }, cells: Uint8Array, w: number): boolean {
  const d = Math.hypot(b.x - a.x, b.y - a.y) || 1, sx = -(b.y - a.y) / d * RADIUS * 0.8, sy = (b.x - a.x) / d * RADIUS * 0.8;
  return [0, 1, -1].some((k) => openLine(cells, w, a.x + sx * k, a.y + sy * k, b.x + sx * k, b.y + sy * k));
}
/** First straight ahead, then either side, as wide as the dwarf. What your own clan built only counts straight ahead, so nobody breaks it by accident. The pick and the local preview use the same reach. */
export function swingBlock(p: { x: number; y: number; aim: number }, team: number, reach: number, cells: Uint8Array, w: number): number {
  const ax = Math.cos(p.aim), ay = Math.sin(p.aim);
  for (const side of [0, RADIUS * 0.9, -RADIUS * 0.9]) for (let d = 0.1; d <= reach; d += 0.1) {
    const x = Math.floor(p.x + ax * d - ay * side), y = Math.floor(p.y + ay * d + ax * side), i = y * w + x, c = cells[i];
    if (x < 0 || x >= w || i < 0 || i >= cells.length) return -1;
    if (teamOf(c) === team && upright(c)) { if (side) break; return i; }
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
  riding: boolean; rail: number; railV: number;
}
/** What somebody needs to know to ride. */
export interface Track {
  rails: readonly Rail[];
  /** Can the cart roll over this piece? */
  free(n: number): boolean;
  /** Where the cart stands on it, or null when there is none or somebody is in it. */
  cart(): number | null;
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
  /** The railway of the clan of the one who moves. */
  track?: () => Track | null;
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
  const ox = p.x, oy = p.y;
  if (p.riding && ride(p, cmd, ix, iy, world, dt)) return;
  if (cmd.dash && !world.frozen && p.dashCd <= 0 && p.dashT <= 0) {
    p.dashX = len > 0.1 ? cmd.mx / len : Math.cos(cmd.aim);
    p.dashY = len > 0.1 ? cmd.my / len : Math.sin(cmd.aim);
    p.dashT = R.dashTime;
    p.dashCd = R.dashCooldown;
  }
  // The dash that took you out of the cart is over, so the next one may take you in.
  if (p.dashT <= 0 && p.rail < 0) p.rail = 0;
  if (p.dashT > 0) {
    const step = Math.min(dt, p.dashT);
    p.x += p.dashX * R.dashSpeed * step;
    p.y += p.dashY * R.dashSpeed * step;
    p.dashT = p.dashT - dt < 1e-9 ? 0 : p.dashT - dt;
    p.mx = p.dashX * R.speed; p.my = p.dashY * R.speed;
    if (board(p, world)) return;
  } else {
    const speed = R.speed * (world.hazard(p.x, p.y) ? R.hazardSpeed : 1) * (p.drawT > 0 ? R.bowSpeed : 1), dx = ix * speed - p.mx, dy = iy * speed - p.my, d = Math.hypot(dx, dy), k = d > R.accel * dt ? R.accel * dt / d : 1;
    p.mx += dx * k; p.my += dy * k;
    p.x += (p.mx + p.vx) * dt; p.y += (p.my + p.vy) * dt;
  }
  const drag = Math.exp(-7 * dt);
  p.vx *= drag; p.vy *= drag;
  if (Math.abs(p.vx) + Math.abs(p.vy) < 0.01) p.vx = p.vy = 0;
  if (p.dashT <= 0) apart(p, world, dt);
  // A hard blow in a crowd can go further than the edge of a block in one step. Then only the part of it counts that ends in the open.
  const inside = (x: number, y: number) => world.solid(Math.floor(x), Math.floor(y));
  if (inside(p.x, p.y) && !inside(ox, oy)) { if (!inside(p.x, oy)) p.y = oy; else if (!inside(ox, p.y)) p.x = ox; else { p.x = ox; p.y = oy; } }
  collide(p, world);
}

const spot = { x: 0, y: 0, a: 0 };
/** Seconds after you jump in before a dash or a step takes you out again, so that one press is not both. The cart often waits at the end of the rails, and you still walk that way when you jump in. */
const SIT = 0.5;
/** How close to the cart a dash has to come to take you in. */
const SEAT = 0.6;
/**
 * Can a dash take them into the cart right now? Then this is where the cart is, and which way the dash has to go. The way is 0, 0 when any way will do.
 * `ix` and `iy` are the way they walk. Whoever walks somewhere else wants to go there, and not into the cart.
 */
export function seatFor(p: Mover, ix: number, iy: number, world: MoveWorld): { x: number; y: number; dx: number; dy: number } | null {
  if (!p.alive || p.riding || world.frozen || p.dashCd > 0 || p.dashT > 0) return null;
  const track = world.track?.(), s = track?.cart(), R = world.rules;
  if (!track || s === null || s === undefined) return null;
  along(track.rails, s, spot);
  if (world.solid(Math.floor(spot.x), Math.floor(spot.y))) return null;
  const { x, y } = spot, dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy), walk = Math.hypot(ix, iy);
  if (d < SEAT / 2) return { x, y, dx: 0, dy: 0 };
  if (d > R.dashSpeed * R.dashTime || (walk > 0.1 && (ix * dx + iy * dy) / (walk * d) < 0.5)) return null;
  for (let far = 0.1; far < d; far += 0.1) if (world.solid(Math.floor(p.x + dx / d * far), Math.floor(p.y + dy / d * far))) return null;
  return { x, y, dx: dx / d, dy: dy / d };
}
/** Whoever dashes into the cart of their clan is in it, and it goes on the way they went. */
function board(p: Mover, world: MoveWorld): boolean {
  const track = world.track?.(), s = track?.cart();
  if (!track || s === null || s === undefined || world.frozen) return false;
  along(track.rails, s, spot);
  // An empty cart may stand in a barricade of its clan, and there is no room for anybody else.
  if (p.rail < 0 || Math.hypot(spot.x - p.x, spot.y - p.y) > SEAT || world.solid(Math.floor(spot.x), Math.floor(spot.y))) return false;
  const way = p.dashX * Math.cos(spot.a) + p.dashY * Math.sin(spot.a);
  p.riding = true; p.rail = s; p.railV = Math.abs(way) > 0.35 ? Math.sign(way) * world.rules.cartSpeed : 0;
  p.x = spot.x; p.y = spot.y; p.vx = p.vy = p.mx = p.my = p.dashT = 0; p.dashCd = SIT;
  return true;
}
/** One step in the cart. A shot slows it down as much as somebody who walks, so nobody can roll away and shoot forever. Returns false when they are out of it and walk again. */
function ride(p: Mover, cmd: Command, ix: number, iy: number, world: MoveWorld, dt: number): boolean {
  const track = world.track?.(), R = world.rules, push = Math.hypot(ix, iy), out = (): false => { p.riding = false; p.railV = 0; return false; };
  // Out with a dash, which goes on as any other.
  if (!track || !track.rails.length) return out();
  if (cmd.dash && p.dashCd <= 0 && !world.frozen) { p.rail = -1; return out(); }
  along(track.rails, p.rail, spot);
  const way = ix * Math.cos(spot.a) + iy * Math.sin(spot.a), clear = Math.abs(way) > 0.35, still = Math.abs(p.railV) < 0.5, seated = p.dashCd > 0;
  // To the side: around a bend it just goes on, and when it stands still you step out.
  if (push > 0.5 && !clear && still && !seated) return out();
  const want = push <= 0.1 || world.frozen ? 0 : (clear ? Math.sign(way) : Math.sign(p.railV)) * R.cartSpeed * (p.drawT > 0 ? R.bowSpeed : 1), more = R.cartPull * dt;
  p.railV += Math.max(-more, Math.min(more, want - p.railV));
  const here = Math.floor(p.rail), low = track.free(here - 1) ? -Infinity : here + 0.5, high = track.free(here + 1) ? Infinity : here + 0.5, to = p.rail + p.railV * dt;
  // At the end, or at something that an enemy put on the rails, whoever still pushes on walks on.
  const end = (p.railV < 0 && to <= low) || (p.railV > 0 && to >= high);
  p.rail = Math.max(Math.min(low, p.rail), Math.min(Math.max(high, p.rail), to));
  along(track.rails, p.rail, spot);
  p.mx = (spot.x - p.x) / dt; p.my = (spot.y - p.y) / dt; p.x = spot.x; p.y = spot.y; p.vx = p.vy = 0;
  if (end) { p.railV = p.mx = p.my = 0; if (push > 0.5 && !seated) p.riding = false; }
  return true;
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
