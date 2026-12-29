import { castRay, makeSolid, pushOut, topAt, type Solid } from "./solids.ts";
import { IDLE, type Command, type PaintState } from "./schema.ts";
import type { ClassDef, Entry } from "./spec.ts";

/** How big a paintball and a grenade are. */
export const BALL_R = 0.09, GRENADE_R = 0.18;

export const TALL = 1.6, SMALL = 1.05;
/** What somebody does instead of walking: they steer a missile while their body stands there, or they are a helicopter. */
export const RIDE = { none: 0, missile: 1, heli: 2 } as const;
/** How high and wide a helicopter is. Its place is where its skids are. */
export const HELI_TALL = 2, HELI_R = 1.35;
type Tall = { duck: number; ride?: number };
export const flying = (p: { ride?: number }): boolean => p.ride === RIDE.heli;
export const tallness = (p: Tall) => (flying(p) ? HELI_TALL : TALL + (SMALL - TALL) * p.duck);
/** The gun of a helicopter hangs below it, so nothing of it is in your view. */
export const eyeHeight = (p: Tall) => (flying(p) ? -0.1 : tallness(p) - 0.2);
/** How far from its middle somebody can be touched. */
export const widthOf = (p: { ride?: number }, radius: number): number => (flying(p) ? HELI_R : radius);

type Leaning = { x: number; y: number; z: number; aim: number; duck: number; lean: number; ride?: number };
/** Where your eyes are, and where your paint leaves from. */
export const eyeOf = (p: Leaning): { x: number; y: number; z: number } =>
  ({ x: p.x - Math.sin(p.aim) * p.lean, y: p.y + Math.cos(p.aim) * p.lean, z: p.z + eyeHeight(p) - Math.abs(p.lean) * 0.15 });
/** The parts of a player that can be hit. When you lean, your head sticks out further than your feet. */
export function bodyOf(p: Leaning, radius: number): Solid[] {
  if (flying(p)) return [makeSolid({ kind: "can", x: p.x, y: p.y, z0: p.z, z1: p.z + HELI_TALL, w: widthOf(p, radius) * 2 })];
  const tall = tallness(p), part = (from: number, to: number, share: number) =>
    makeSolid({ kind: "can", x: p.x - Math.sin(p.aim) * p.lean * share, y: p.y + Math.cos(p.aim) * p.lean * share, z0: p.z + tall * from, z1: p.z + tall * to, w: radius * 2 });
  return Math.abs(p.lean) < 0.05 ? [part(0, 1, 0)] : [part(0, 0.35, 0.1), part(0.35, 0.65, 0.5), part(0.65, 1, 1)];
}

export interface Mover {
  x: number; y: number; z: number; vx: number; vy: number; vz: number; mx: number; my: number; aim: number; pitch: number; duck: number; zoom: number; lean: number; air: number; slide: number;
  dashT: number; dashX: number; dashY: number; dashCd: number; alive: boolean; ride: number;
}
/** A placed bunker as a shape. `id` tells the server which one was hit. */
export type BunkerSolid = Solid & { id?: string };
export const bunkerSolid = (b: { x: number; y: number; z: number; a: number; len: number; tall: number }, id?: string): BunkerSolid =>
  ({ ...makeSolid({ x: b.x, y: b.y, z0: b.z, z1: b.z + b.tall, w: 0.5, d: b.len, a: b.a }), id });

export const turretSolid = (t: { x: number; y: number; z: number }, id?: string): BunkerSolid =>
  ({ ...makeSolid({ kind: "can", x: t.x, y: t.y, z0: t.z, z1: t.z + 1.1, w: 0.7, d: 0.7 }), id });
/** Everything that players put on the field. */
export const placedSolids = (s: Pick<PaintState, "barriers" | "turrets">): BunkerSolid[] =>
  [...[...s.barriers].map(([id, b]) => bunkerSolid(b, id)), ...[...s.turrets].map(([id, t]) => turretSolid(t, id))];

export interface MoveWorld {
  rules: Entry<"world">;
  streaks: Entry<"streaks">;
  frozen: boolean;
  hx: number; hy: number;
  solids(): readonly BunkerSolid[];
  /** Only those that somebody at this place can touch, in the same order. Saves the server a lot of work. */
  near?(x: number, y: number): readonly BunkerSolid[];
  /** Server only: a dash just smashed into this. */
  onDashWall?(id: string): void;
}

/** The highest thing a player at height `z` can stand on. */
export function floorAt(solids: readonly Solid[], x: number, y: number, z: number, r: number, step: number): number {
  let floor = 0;
  for (const s of solids) {
    if (s.z1 <= floor && s.kind !== "ramp") continue;
    const top = topAt(s, x, y);
    if (top > floor && top <= z + step && pushOut(s, x, y, r)) floor = top;
  }
  return floor;
}

/**
 * One fixed step of player movement. The server and the client's prediction both run exactly this,
 * so it must depend only on its arguments.
 */
export function stepPlayer(p: Mover, cmd: Command, C: ClassDef, world: MoveWorld, dt: number): void {
  if (!p.alive) return;
  if (p.ride === RIDE.heli) return hover(p, cmd, world, dt);
  // Your body stays where it is and as it is, also when it was behind something low.
  if (p.ride === RIDE.missile) cmd = { ...IDLE, aim: p.aim, pitch: p.pitch, duck: p.duck > 0.5 };
  walk(p, cmd, C, world, dt);
  if (!world.frozen) lean(p, cmd, world, dt);
}

/** A helicopter goes where you push it, slowly at first, and stays at one height. */
function hover(p: Mover, cmd: Command, world: MoveWorld, dt: number): void {
  const S = world.streaks;
  p.aim = cmd.aim;
  p.pitch = Math.max(-1.55, Math.min(1.55, cmd.pitch));
  p.dashCd = Math.max(0, p.dashCd - dt);
  if (world.frozen) return;
  p.zoom = cmd.zoom ? Math.min(1, p.zoom + dt / 0.15) : Math.max(0, p.zoom - dt / 0.15);
  const len = Math.max(1, Math.hypot(cmd.mx, cmd.my)), dx = (cmd.mx / len) * S.heliSpeed - p.mx, dy = (cmd.my / len) * S.heliSpeed - p.my, d = Math.hypot(dx, dy), k = d > S.heliAccel * dt ? (S.heliAccel * dt) / d : 1;
  p.mx += dx * k; p.my += dy * k;
  const x = p.x + p.mx * dt, y = p.y + p.my * dt;
  p.x = Math.max(HELI_R - world.hx, Math.min(world.hx - HELI_R, x));
  p.y = Math.max(HELI_R - world.hy, Math.min(world.hy - HELI_R, y));
  if (p.x !== x) p.mx = 0;
  if (p.y !== y) p.my = 0;
  p.z += Math.max(-9 * dt, Math.min(9 * dt, S.heliHeight - p.z));
}

/** Leaning needs both feet on the ground, and stops at a wall. */
function lean(p: Mover, cmd: Command, world: MoveWorld, dt: number): void {
  const far = world.rules.leanDistance, want = p.air === 0 && p.dashT <= 0 ? Math.max(-1, Math.min(1, cmd.lean)) * far : 0, step = (far * dt) / 0.16;
  let to = p.lean + Math.max(-step, Math.min(step, want - p.lean));
  if (to) {
    const reach = Math.sign(to) * (Math.abs(to) + 0.2), hit = castRay(world.near?.(p.x, p.y) ?? world.solids(), p.x, p.y, p.z + eyeHeight(p), -Math.sin(p.aim) * reach, Math.cos(p.aim) * reach, 0);
    if (hit) to = Math.sign(to) * Math.max(0, Math.abs(reach) * hit.t - 0.2);
  }
  p.lean = to;
}

function walk(p: Mover, cmd: Command, C: ClassDef, world: MoveWorld, dt: number): void {
  const R = world.rules, r = R.playerRadius;
  p.aim = cmd.aim;
  p.pitch = Math.max(-1.55, Math.min(1.55, cmd.pitch));
  p.dashCd = Math.max(0, p.dashCd - dt);
  if (world.frozen) return;
  const solids = world.near?.(p.x, p.y) ?? world.solids();

  // Crouching. You stay down while there is no room to stand up.
  let duck = cmd.duck;
  if (!duck && p.duck > 0) duck = solids.some((s) => s.z0 < p.z + TALL && s.z0 >= p.z + SMALL - 0.05 && pushOut(s, p.x, p.y, r * 0.95));
  // Crouching at full speed makes you slide: fast at first, then slower. Jumping out of it keeps the speed.
  const pace = Math.hypot(p.mx, p.my), full = C.moveSpeed * R.speedScale;
  if (p.slide < 0) p.slide = Math.min(0, p.slide + dt);
  if (p.slide > 0) { p.slide -= dt; if (p.slide <= 1e-9 || !duck || p.air > 0.1 || p.dashT > 0) p.slide = -R.slideWait; }
  else if (duck && cmd.duck && p.duck === 0 && p.slide === 0 && p.air === 0 && p.dashT <= 0 && R.slideTime > 0 && pace > full * R.slideFrom) { p.slide = R.slideTime; const k = Math.max(1, (full * R.slideSpeed) / pace); p.mx *= k; p.my *= k; }
  p.duck = duck ? Math.min(1, p.duck + dt / 0.12) : Math.max(0, p.duck - dt / 0.12);
  const tall = tallness(p), grounded = p.air === 0;

  p.zoom = cmd.zoom ? Math.min(1, p.zoom + dt / 0.15) : Math.max(0, p.zoom - dt / 0.15);

  let ix = cmd.mx, iy = cmd.my;
  const len = Math.hypot(ix, iy);
  if (len > 1) { ix /= len; iy /= len; }
  if (cmd.dash && p.dashCd <= 0 && p.dashT <= 0) {
    p.dashX = len > 0.1 ? ix / Math.min(len, 1) : Math.cos(cmd.aim);
    p.dashY = len > 0.1 ? iy / Math.min(len, 1) : Math.sin(cmd.aim);
    p.dashT = C.dashTime;
    p.dashCd = C.dashCooldown * R.cooldownScale;
  }

  const speed = C.moveSpeed * R.speedScale * (grounded ? 1 - 0.5 * p.duck : 1) * (1 - (1 - R.zoomSpeed) * p.zoom), decay = Math.exp(-R.knockDecay * dt), glide = (1 - decay) / R.knockDecay;
  if (p.dashT > 0) {
    const part = Math.min(dt, p.dashT);
    p.x += p.dashX * C.dashSpeed * part;
    p.y += p.dashY * C.dashSpeed * part;
    p.dashT = p.dashT - dt <= 1e-9 ? 0 : p.dashT - dt;
    p.mx = p.dashX * speed;
    p.my = p.dashY * speed;
  } else if (p.slide > 0) {
    // You can only steer a little.
    const now = Math.hypot(p.mx, p.my) || 1, want = Math.max(full * 0.5, now - ((full * (R.slideSpeed - 0.5)) / R.slideTime) * dt), x = p.mx / now + ix * R.slideSteer * dt, y = p.my / now + iy * R.slideSteer * dt, l = Math.hypot(x, y) || 1;
    p.mx = (x / l) * want;
    p.my = (y / l) * want;
    p.x += p.mx * dt;
    p.y += p.my * dt;
  } else {
    const dx = ix * speed - p.mx, dy = iy * speed - p.my, d = Math.hypot(dx, dy), max = C.moveAccel * (grounded ? 1 : R.airControl) * dt, k = d > max ? max / d : 1;
    p.mx += dx * k;
    p.my += dy * k;
    p.x += p.mx * dt;
    p.y += p.my * dt;
  }
  p.x += p.vx * glide;
  p.y += p.vy * glide;
  p.vx *= decay;
  p.vy *= decay;

  if (cmd.jump && p.air < 0.1 && p.vz <= 0) { p.vz = C.jumpSpeed; p.air = 0.1; }

  // Walls: everything too high to step onto and too low to walk under.
  for (let pass = 0; pass < 2; pass++) {
    for (const s of solids) {
      if (s.z1 <= p.z + R.stepHeight || s.z0 >= p.z + tall) continue;
      const hit = pushOut(s, p.x, p.y, r);
      if (!hit || topAt(s, p.x, p.y) <= p.z + R.stepHeight) continue;
      p.x += hit.nx * hit.depth;
      p.y += hit.ny * hit.depth;
      const walk = p.mx * hit.nx + p.my * hit.ny, push = p.vx * hit.nx + p.vy * hit.ny;
      if (walk < 0) { p.mx -= walk * hit.nx; p.my -= walk * hit.ny; }
      if (push < 0) { p.vx -= push * hit.nx; p.vy -= push * hit.ny; }
      if (p.dashT > 0 && p.dashX * hit.nx + p.dashY * hit.ny < -0.5) {
        p.dashT = 0;
        p.mx = p.my = 0;
        if (C.dashBreaksWalls && s.id) world.onDashWall?.(s.id);
      }
    }
  }
  p.x = Math.max(r - world.hx, Math.min(world.hx - r, p.x));
  p.y = Math.max(r - world.hy, Math.min(world.hy - r, p.y));

  // Up and down. A dash floats, so that it can cross gaps.
  const from = p.z;
  p.vz = p.dashT > 0 && p.vz <= 0 ? 0 : Math.max(-30, p.vz - R.gravity * dt);
  p.z += p.vz * dt;
  if (p.vz > 0) {
    for (const s of solids) {
      if (s.z0 < from + tall - 0.01 || s.z0 >= p.z + tall || !pushOut(s, p.x, p.y, r * 0.9)) continue;
      p.z = s.z0 - tall;
      p.vz = 0;
    }
    p.air += dt;
    return;
  }
  const floor = floorAt(solids, p.x, p.y, from, r * 0.6, R.stepHeight);
  // Walking down a slope or a small step keeps your feet on the ground.
  if (p.z <= floor || (grounded && p.z - floor < R.stepHeight)) { p.z = floor; p.vz = 0; p.air = 0; }
  else p.air += dt;
}
