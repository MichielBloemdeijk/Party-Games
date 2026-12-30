import type { Command } from "./schema.ts";
import type { Entry } from "./spec.ts";

/** The part of a player that movement touches. */
export interface Mover {
  x: number; y: number; z: number; vx: number; vy: number; vz: number; mx: number; my: number; aim: number;
  stun: number; pace: number; tag: number; meter: number; tray: number; dashCd: number; alive: boolean; ghost: boolean;
}
export interface Round { x: number; y: number; r: number }
/** Where somebody walks. The rules and the browser both make one from what is synced. */
export interface Ground {
  world: Entry<"world">;
  frozen: boolean;
  /** A round floor has only `r`. A rectangular one goes from -hx to hx and -hy to hy. */
  r: number; hx?: number; hy?: number;
  /** wall = you cannot leave, open = you can, and the rules decide what happens. */
  edge: "wall" | "open";
  /** Which button makes you dash, if any. */
  dash?: "a" | "b";
  solids?: readonly Round[];
  /** What pushes everybody, like wind. */
  windX?: number; windY?: number;
  /** Everybody has to stand still for a moment. */
  still?: boolean;
  /** Everybody, for the games in which you can stand on each other. */
  people?: readonly { x: number; z: number; mx: number; vx: number; tag: number; alive: boolean }[];
}
/** One step of movement. The server and the browser run exactly the same, so it only depends on its arguments. */
export type Step = (p: Mover, cmd: Command, G: Ground, dt: number) => void;

export const sizeOf = (W: Entry<"world">) => W.radius * W.size;

/** The stick, never longer than 1. */
export function stick(cmd: Command): { x: number; y: number; far: number } {
  const d = Math.hypot(cmd.mx, cmd.my), k = d > 1 ? 1 / d : 1;
  return { x: cmd.mx * k, y: cmd.my * k, far: Math.min(1, d) };
}

/** Moves by the pushes, which fade out. An impulse v always travels v / decay. */
export function glide(p: Mover, decay: number, dt: number): void {
  const left = Math.exp(-decay * dt), far = (1 - left) / decay;
  p.x += p.vx * far; p.y += p.vy * far;
  p.vx *= left; p.vy *= left;
}

/** Keeps somebody outside of round things and inside of the walls. Returns true after hitting something. */
export function collide(p: Mover, G: Ground, bounce = 0): boolean {
  const r = sizeOf(G.world);
  let hit = false;
  const off = (nx: number, ny: number, depth: number) => {
    p.x += nx * depth; p.y += ny * depth;
    const v = p.vx * nx + p.vy * ny, m = p.mx * nx + p.my * ny;
    if (v < 0) { p.vx -= v * nx * (1 + bounce); p.vy -= v * ny * (1 + bounce); }
    if (m < 0) { p.mx -= m * nx * (1 + bounce); p.my -= m * ny * (1 + bounce); }
    hit = true;
  };
  for (const s of G.solids ?? []) {
    const dx = p.x - s.x, dy = p.y - s.y, d = Math.hypot(dx, dy), gap = s.r + r - d;
    if (gap > 0) off(d > 1e-6 ? dx / d : 1, d > 1e-6 ? dy / d : 0, gap);
  }
  if (G.edge === "wall") {
    if (G.hx !== undefined && G.hy !== undefined) {
      if (p.x > G.hx - r) off(-1, 0, p.x - G.hx + r);
      if (p.x < r - G.hx) off(1, 0, r - G.hx - p.x);
      if (p.y > G.hy - r) off(0, -1, p.y - G.hy + r);
      if (p.y < r - G.hy) off(0, 1, r - G.hy - p.y);
    } else {
      const d = Math.hypot(p.x, p.y);
      if (d > G.r - r) off(-p.x / d, -p.y / d, d - G.r + r);
    }
  }
  return hit;
}

export function float(p: Mover, cmd: Command, G: Ground, dt: number): void {
  const s = stick(cmd), k = 1 - Math.exp(-6 * dt);
  if (s.far > 0.1) p.aim = Math.atan2(s.y, s.x);
  p.mx += (s.x * G.world.ghostSpeed - p.mx) * k;
  p.my += (s.y * G.world.ghostSpeed - p.my) * k;
  p.x += p.mx * dt; p.y += p.my * dt;
  const X = (G.hx ?? G.r) + 1, Y = (G.hy ?? G.r) + 1;
  p.x = Math.max(-X, Math.min(X, p.x)); p.y = Math.max(-Y, Math.min(Y, p.y));
}

/** Normal walking, with a dash in the games that have one. */
export const walk: Step = (p, cmd, G, dt) => {
  if (!p.alive) { if (p.ghost) float(p, cmd, G, dt); return; }
  const W = G.world;
  p.stun = Math.max(0, p.stun - dt);
  p.dashCd = Math.max(0, p.dashCd - dt);
  if (G.frozen) return;
  const s = stick(cmd), free = p.stun <= 0, speed = W.speed * p.pace;
  if (free && s.far > 0.1) p.aim = Math.atan2(s.y, s.x);
  if (G.dash && cmd[G.dash] && free && p.dashCd <= 0) {
    p.vx += Math.cos(p.aim) * W.dash; p.vy += Math.sin(p.aim) * W.dash;
    p.dashCd = W.dashCooldown;
  }
  const dx = (free ? s.x * speed : 0) - p.mx, dy = (free ? s.y * speed : 0) - p.my, d = Math.hypot(dx, dy), most = W.accel * W.grip * dt, k = d > most ? most / d : 1;
  p.mx += dx * k; p.my += dy * k;
  p.x += (p.mx + (G.windX ?? 0)) * dt; p.y += (p.my + (G.windY ?? 0)) * dt;
  glide(p, W.decay * Math.max(0.15, W.grip), dt);
  collide(p, G);
};
