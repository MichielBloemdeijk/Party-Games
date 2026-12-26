import type { ClassDef, Entry } from "./content/spec.ts";
import { circleHitsWall, type Solid } from "./geometry.ts";
import type { Command } from "./schema.ts";

/** The part of a player that movement touches. */
export interface Mover {
  x: number; y: number; vx: number; vy: number; mx: number; my: number; aim: number;
  dashT: number; dashX: number; dashY: number; dashCd: number;
  air: number; fall: number; alive: boolean; ghost: boolean;
}

export interface MoveWorld<W extends Solid = Solid> {
  rules: Entry<"world">;
  frozen: boolean;
  solid(x: number, y: number): boolean;
  walls(): Iterable<W>;
  /** Server only: a dash just smashed into this wall or obstacle. */
  onDashWall?(w: W): void;
}

/** Everything a player can walk into. */
export function* solids<B, O>(s: { barriers: { values(): Iterable<B> }; obstacles: { values(): Iterable<O> } }): Iterable<B | O> {
  yield* s.barriers.values();
  yield* s.obstacles.values();
}

/**
 * One fixed step of player movement. The server and the client's prediction both run exactly this,
 * so it must depend only on its arguments.
 */
export function stepPlayer<W extends Solid>(p: Mover, cmd: Command, C: ClassDef, world: MoveWorld<W>, dt: number): void {
  if (!p.alive) { if (p.ghost) stepGhost(p, cmd, world.rules, dt); return; }
  const R = world.rules;
  const speed = C.moveSpeed * R.speedScale;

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

  let ix = cmd.mx, iy = cmd.my;
  const len = Math.hypot(ix, iy);
  if (len > 1) { ix /= len; iy /= len; }

  if (cmd.dash && p.dashCd <= 0 && p.dashT <= 0) {
    p.dashX = len > 0.1 ? ix / Math.min(len, 1) : Math.cos(cmd.aim);
    p.dashY = len > 0.1 ? iy / Math.min(len, 1) : Math.sin(cmd.aim);
    p.dashT = C.dashTime;
    p.dashCd = C.dashCooldown * R.cooldownScale;
    // Dashing cancels most knockback, so it doubles as a recovery.
    p.vx *= 0.25; p.vy *= 0.25;
  }

  const dashing = p.dashT > 0;
  if (dashing) {
    // The last step may be partial, so distance is always dashSpeed * dashTime.
    const step = Math.min(dt, p.dashT);
    p.x += p.dashX * C.dashSpeed * step;
    p.y += p.dashY * C.dashSpeed * step;
    p.dashT -= dt;
    if (p.dashT <= 1e-9) {
      p.dashT = 0;
      p.mx = p.dashX * speed;
      p.my = p.dashY * speed;
    }
  } else {
    // Strong knockback takes away most of your steering.
    const control = 1 - R.knockControlLoss * Math.min(1, Math.hypot(p.vx, p.vy) / 12);
    const dx = ix * speed - p.mx, dy = iy * speed - p.my;
    const d = Math.hypot(dx, dy), max = C.moveAccel * control * dt;
    const k = d > max ? max / d : 1;
    p.mx += dx * k;
    p.my += dy * k;
  }

  // Exact integral of exponential decay: an impulse v always travels v / knockDecay.
  const decay = Math.exp(-R.knockDecay * dt);
  const glide = (1 - decay) / R.knockDecay;
  p.x += p.vx * glide + (dashing ? 0 : p.mx * dt);
  p.y += p.vy * glide + (dashing ? 0 : p.my * dt);
  p.vx *= decay;
  p.vy *= decay;

  for (const w of world.walls()) {
    const hit = circleHitsWall(p.x, p.y, R.playerRadius, w);
    if (!hit) continue;
    p.x += hit.nx * hit.depth;
    p.y += hit.ny * hit.depth;
    const vn = p.vx * hit.nx + p.vy * hit.ny;
    if (vn < 0) { p.vx -= vn * hit.nx; p.vy -= vn * hit.ny; }
    if (p.dashT > 0 && p.dashX * hit.nx + p.dashY * hit.ny < -0.3) {
      p.dashT = 0;
      p.mx = p.my = 0;
      if (w.r !== undefined || C.dashBreaksWalls) world.onDashWall?.(w);
    }
  }

  if (p.dashT > 0 || world.solid(p.x, p.y)) p.air = 0;
  else {
    p.air += dt;
    if (p.air >= R.coyoteTime) p.fall = dt;
  }
}

/** Ghosts can wander off this far from the middle of the arena. */
const GHOST_LIMIT = 24;

/** Ghosts float over holes and through walls. Their boo uses the dash cooldown. */
function stepGhost(p: Mover, cmd: Command, R: Entry<"world">, dt: number): void {
  p.aim = cmd.aim;
  p.dashCd = Math.max(0, p.dashCd - dt);
  const len = Math.max(1, Math.hypot(cmd.mx, cmd.my)), k = 1 - Math.exp(-6 * dt), speed = R.ghostSpeed * R.speedScale;
  p.mx += ((cmd.mx / len) * speed - p.mx) * k;
  p.my += ((cmd.my / len) * speed - p.my) * k;
  p.x += p.mx * dt;
  p.y += p.my * dt;
  const far = Math.hypot(p.x, p.y) / GHOST_LIMIT;
  if (far > 1) { p.x /= far; p.y /= far; }
}
