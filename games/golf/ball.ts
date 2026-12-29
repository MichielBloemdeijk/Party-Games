import { type Boost, CELL, CUP, PIPE, SLOPES, THIN, cellAt, clear, cupNear, groundAt, gustAt, inWind, millAt, sliderAt, type Hole, type Point } from "./course.ts";
import { wallsNear } from "./round.ts";
import type { Command } from "./schema.ts";
import type { Rules } from "./spec.ts";

/** What moves over the grass. The server, your own browser and the bots all roll it with the same code. */
export interface Ball {
  x: number; y: number; vx: number; vy: number;
  /** The clock of the hole for this ball, so that a mill is in the same place for the server and for you. */
  t: number;
  shots: number;
  /** Above 0 in the water: seconds until it is back. */
  wet: number;
  /** In the cup. */
  sunk: boolean;
  /** Where it was hit last, not counting slopes, and comes back after the water. */
  bx: number; by: number;
  /** How often something threw it since it was hit. */
  kicks?: number;
  /** Power-ups, see powers.ts. `sticky`: 1 for the next shot, and 2 for this one. The others work until that moment of `t`. */
  item?: number; sticky?: number; heavy?: number; magnet?: number; egg?: number; frost?: number;
}
type Effects = Pick<Ball, "sticky" | "magnet" | "egg" | "frost">;
/** What makes this ball roll in its own way, for a ball that is only imagined. */
export const effectsOf = (b: Effects): Effects => ({ sticky: b.sticky, magnet: b.magnet, egg: b.egg, frost: b.frost });
/** What happened on the way, for the sound and the picture. */
export type Bump = (what: "wall" | "bumper" | "pipe" | "boost" | "splash" | "sunk", x: number, y: number, speed: number) => void;
const quiet: Bump = () => {};

/** Never further than this at once, so that a ball can't jump through a wall. */
const STEP = 0.2;

export const speedOf = (b: { vx: number; vy: number }): number => Math.hypot(b.vx, b.vy);
/** May it be hit now? */
export const lies = (b: Pick<Ball, "vx" | "vy" | "wet" | "sunk">, R: Rules): boolean => !b.sunk && b.wet <= 0 && speedOf(b) < R.restSpeed;
export const hitSpeed = (power: number, R: Rules): number => R.minShot + (R.maxShot - R.minShot) * Math.min(1, Math.max(0, power));

export function hit(b: Ball, aim: number, power: number, R: Rules): void {
  const v = hitSpeed(power, R);
  b.bx = b.x; b.by = b.y;
  b.vx = Math.cos(aim) * v; b.vy = Math.sin(aim) * v;
  b.shots++; b.kicks = 0; b.sticky = b.sticky === 1 ? 2 : 0;
}

/** Does a ball that lies here go somewhere by itself? */
const drifts = (h: Hole, x: number, y: number): boolean => !!SLOPES[groundAt(h, x, y)] || h.fans.some((f) => inWind(f, x, y) > 0);
const on = (s: Point, x: number, y: number): boolean => Math.abs(x - s.x) < CELL / 2 && Math.abs(y - s.y) < CELL / 2;
/** Closer than this in front of a boost a shot is not thrown by it. */
const ASLEEP = 3;
/** Was this ball hit from on top of this boost, or from right in front of it? Then it lets the ball pass, or it would push it into the same wall every time. */
const asleep = (b: Ball, s: Boost): boolean => { const x = b.bx - s.x, y = b.by - s.y; return on(s, b.bx, b.by) || (Math.hypot(x, y) < ASLEEP && x * s.dx + y * s.dy > 0); };
/** May it still be thrown before the next shot? */
const loose = (b: Ball, h: Hole): boolean => !h.throws || (b.kicks ?? 0) < h.throws;

/** Uses what somebody holds, when it only does something to their own ball. The server does the rest. */
function use(b: Ball, R: Rules): void {
  if (b.item === 1) b.heavy = b.t + R.powerTime; else if (b.item === 2) b.sticky = 1; else if (b.item === 3) b.magnet = b.t + R.powerTime; else return;
  b.item = 0;
}

/** One step for a player: their clock, their shot and their ball. */
export function stepBall(b: Ball, cmd: Command, h: Hole, R: Rules, frozen: boolean, dt: number, bump: Bump = quiet): void {
  b.t += dt;
  if (frozen || b.sunk) return;
  if (b.wet > 0) {
    b.wet -= dt;
    if (b.wet <= 0) { b.wet = 0; b.x = b.bx; b.y = b.by; b.vx = b.vy = 0; if (b.sticky === 2) b.sticky = 0; }
    return;
  }
  if (cmd.use) use(b, R);
  if (cmd.hit && lies(b, R)) {
    const { bx, by } = b;
    hit(b, cmd.aim, cmd.power, R);
    // Back on a slope or in the wind would mean straight into the same water again.
    if (drifts(h, b.x, b.y)) { b.bx = bx; b.by = by; }
  }
  roll(b, h, R, dt, bump);
}

export function roll(b: Ball, h: Hole, R: Rules, dt: number, bump: Bump = quiet): void {
  const n = Math.max(1, Math.ceil((speedOf(b) * dt) / STEP)), part = dt / n;
  for (let i = 0; i < n && !b.sunk && b.wet <= 0; i++) move(b, h, R, part, b.t - dt + part * (i + 1), bump);
}

function move(b: Ball, h: Hole, R: Rules, dt: number, t: number, bump: Bump): void {
  const ground = groundAt(h, b.x, b.y), glued = b.sticky === 2, slope = glued ? undefined : SLOPES[ground];
  if (slope) { b.vx += slope.x * R.slope * dt; b.vy += slope.y * R.slope * dt; }
  if (h.fans.length && !glued) { const gust = gustAt(t) * R.wind * dt; if (gust) for (const f of h.fans) { const k = inWind(f, b.x, b.y) * gust; b.vx += f.dx * k; b.vy += f.dy * k; } }
  const v = speedOf(b);
  if (v > 0) {
    const grip = ground === "," ? R.sand : ground === "i" && !glued ? R.ice : (b.frost ?? 0) > t ? R.frost : 1, left = Math.max(0, v - (R.friction + R.drag * v) * grip * dt);
    b.vx *= left / v; b.vy *= left / v;
    // An egg rolls in a bend, the other way with every shot. The dotted line shows it.
    if ((b.egg ?? 0) > t) { const a = R.crooked * dt * (b.shots % 2 ? 1 : -1), c = Math.cos(a), s = Math.sin(a), { vx, vy } = b; b.vx = vx * c - vy * s; b.vy = vx * s + vy * c; }
    // Only a ball that rolls, so that everybody still has to hit it.
    if ((b.magnet ?? 0) > t && left > R.restSpeed) { const cup = cupNear(h, b.x, b.y), x = cup.x - b.x, y = cup.y - b.y, d = Math.hypot(x, y); if (d < R.reach && d > 0.01 && clear(h, b, cup)) { b.vx += (x / d) * R.magnet * dt; b.vy += (y / d) * R.magnet * dt; } }
  }
  const fromX = b.x, fromY = b.y;
  b.x += b.vx * dt; b.y += b.vy * dt;

  for (const s of h.boosts) if (on(s, b.x, b.y) && b.vx * s.dx + b.vy * s.dy < R.boost - 0.5 && loose(b, h) && !asleep(b, s)) {
    b.vx = s.dx * R.boost; b.vy = s.dy * R.boost;
    if (h.throws) b.kicks = (b.kicks ?? 0) + 1;
    bump("boost", b.x, b.y, R.boost);
  }
  for (const p of h.pipes) if (Math.hypot(b.x - p.x, b.y - p.y) < PIPE) {
    const out = Math.max(R.pipeOut, speedOf(b));
    b.x = p.tx; b.y = p.ty; b.vx = p.dx * out; b.vy = p.dy * out;
    bump("pipe", p.x, p.y, out);
    return;
  }

  solid(b, h, R, t, bump);
  // A slider that closes against a wall can squeeze a ball through it. Then it stays where it was, or goes back to where it was hit.
  if (outside(h, b.x, b.y)) {
    b.vx = b.vy = 0;
    if (outside(h, fromX, fromY)) { b.x = b.bx; b.y = b.by; } else { b.x = fromX; b.y = fromY; }
  }

  const cup = h.cups ? cupNear(h, b.x, b.y) : h.cup, dx = cup.x - b.x, dy = cup.y - b.y, d = Math.hypot(dx, dy);
  if (d < CUP) {
    if (speedOf(b) < (glued ? R.sticks : R.cupSpeed)) { b.sunk = true; b.vx = b.vy = 0; b.x = cup.x; b.y = cup.y; bump("sunk", b.x, b.y, 0); return; }
    // Too fast, but the edge still pulls it aside.
    b.vx += (dx / (d || 1)) * R.lip * dt; b.vy += (dy / (d || 1)) * R.lip * dt;
  }
  if (groundAt(h, b.x, b.y) === "~") { b.wet = R.wetTime; bump("splash", b.x, b.y, speedOf(b)); b.vx = b.vy = 0; }
}

const outside = (h: Hole, x: number, y: number): boolean => { const k = groundAt(h, x, y); return k === "" || k === "#"; };

/** Pushes the ball out of everything hard, the deepest first, because in a corner the other one is often solved with it. */
function solid(b: Ball, h: Hole, R: Rules, t: number, bump: Bump): void {
  const r = R.radius;
  for (let turn = 0; turn < 4; turn++) {
    let deep = 1e-6, nx = 0, ny = 0, wx = 0, wy = 0, bouncy = false;
    const touch = (px: number, py: number, reach: number, vx = 0, vy = 0, kicks = false) => {
      const dx = b.x - px, dy = b.y - py, d = Math.hypot(dx, dy), into = reach + r - d;
      if (into <= deep || d < 1e-9) return;
      deep = into; nx = dx / d; ny = dy / d; wx = vx; wy = vy; bouncy = kicks;
    };
    for (const w of wallsNear(h, b.x, b.y)) { const p = nearest(b, w.ax, w.ay, w.bx, w.by); touch(p.x, p.y, w.r); }
    for (const p of h.posts) touch(p.x, p.y, p.r, 0, 0, p.bouncy);
    for (const m of h.mills) {
      if (Math.hypot(b.x - m.x, b.y - m.y) > m.long + r + THIN) continue;
      for (let k = 0; k < m.arms; k++) {
        const a = millAt(m, t) + (k * Math.PI * 2) / m.arms, p = nearest(b, m.x, m.y, m.x + Math.cos(a) * m.long, m.y + Math.sin(a) * m.long);
        touch(p.x, p.y, THIN, -(p.y - m.y) * m.turn, (p.x - m.x) * m.turn);
      }
    }
    for (const s of h.sliders) {
      const at = sliderAt(s, t), px = Math.min(at.x + s.w / 2, Math.max(at.x - s.w / 2, b.x)), py = Math.min(at.y + s.h / 2, Math.max(at.y - s.h / 2, b.y));
      if (px !== b.x || py !== b.y) { touch(px, py, 0, at.vx, at.vy); continue; }
      // It rolled over the ball, so out through the closest side.
      const sx = b.x < at.x ? -1 : 1, sy = b.y < at.y ? -1 : 1, ox = s.w / 2 - Math.abs(b.x - at.x), oy = s.h / 2 - Math.abs(b.y - at.y);
      if (Math.min(ox, oy) + r > deep) { deep = Math.min(ox, oy) + r; nx = ox < oy ? sx : 0; ny = ox < oy ? 0 : sy; wx = at.vx; wy = at.vy; bouncy = false; }
    }
    if (!nx && !ny) return;
    b.x += nx * deep; b.y += ny * deep;
    const into = (b.vx - wx) * nx + (b.vy - wy) * ny;
    if (into >= 0) continue;
    if (b.sticky === 2) { if (into < -1) bump("wall", b.x - nx * r, b.y - ny * r, -into); b.vx = b.vy = 0; continue; }
    b.vx -= (1 + R.bounce) * into * nx; b.vy -= (1 + R.bounce) * into * ny;
    if (bouncy && loose(b, h)) {
      if (h.throws) b.kicks = (b.kicks ?? 0) + 1;
      const out = b.vx * nx + b.vy * ny;
      if (out < R.bumper) { b.vx += (R.bumper - out) * nx; b.vy += (R.bumper - out) * ny; }
      bump("bumper", b.x, b.y, R.bumper);
    } else if (into < -1) bump("wall", b.x - nx * r, b.y - ny * r, -into);
  }
}

function nearest(p: Point, ax: number, ay: number, bx: number, by: number): Point {
  const dx = bx - ax, dy = by - ay, k = Math.min(1, Math.max(0, ((p.x - ax) * dx + (p.y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return { x: ax + dx * k, y: ay + dy * k };
}

/** The dotted line: where a shot from here goes, until a little after its first bounce. */
export function trace(from: Ball, aim: number, power: number, h: Hole, R: Rules): { points: Point[]; bounce: Point | null } {
  const b: Ball = { x: from.x, y: from.y, vx: 0, vy: 0, t: from.t, shots: from.shots, wet: 0, sunk: false, bx: 0, by: 0, ...effectsOf(from) }, points: Point[] = [{ x: b.x, y: b.y }];
  // Whoever aims while the last one still sticks makes a normal shot.
  let bounce: Point | null = null, after = R.afterBounce, last: Point = b;
  hit(b, aim, power, R);
  for (let i = 0; i < 150 && after > 0; i++) {
    last = { x: b.x, y: b.y }; b.t += 1 / 60;
    roll(b, h, R, 1 / 60, (what) => { if (what === "wall" || what === "bumper") bounce ??= { x: b.x, y: b.y }; });
    const far = Math.hypot(b.x - last.x, b.y - last.y);
    // Through a pipe is a surprise.
    if (far > 3) break;
    points.push({ x: b.x, y: b.y });
    if (bounce) after -= far;
    if (b.sunk || b.wet > 0 || speedOf(b) < R.restSpeed || cellAt(h, b.x, b.y) < 0) break;
  }
  return { points, bounce };
}
