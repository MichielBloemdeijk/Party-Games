import { IDLE, type Command } from "./schema.ts";

/** What a computer player remembers. A minigame may use `mood`, `wait` and `goal` as it likes. */
export interface Brain { next: number; mx: number; my: number; a: boolean; b: boolean; mood: number; wait: number; goal: string; gx: number; gy: number }
export const newBrain = (): Brain => ({ next: 0, mx: 0, my: 0, a: false, b: false, mood: 0, wait: 0, goal: "", gx: 0, gy: 0 });
/** How somebody plays: what a computer player knows and how fast it is, but also how often it is wrong. */
export interface Mind { skill: number; reaction: number; delay: number; slip: number; wobble: number }
/** What goes on between looking and pressing. */
export interface Hands { time: number; away: number; now: Command; later: { at: number; cmd: Command }[] }
export const newHands = (): Hands => ({ time: 0, away: 0, now: IDLE, later: [] });

/**
 * What a computer player presses right now. `decide` changes the brain a few times per second, as if it could react at once.
 * Here that becomes human: it takes a moment to get to the fingers, the aim is a bit off, and now and then somebody looks at their beer.
 */
export function human(h: Hands, b: Brain, mind: Mind, dt: number, rng: () => number, decide: () => void): Command {
  h.time += dt; h.away -= dt;
  if ((b.next -= dt) <= 0) {
    b.next = mind.reaction * (0.7 + rng() * 0.6);
    if (h.away <= 0 && rng() < mind.slip * mind.reaction) h.away = 0.5 + rng();
    b.mx = b.my = 0; b.a = b.b = false;
    // Whoever looks away keeps walking, and presses nothing new.
    if (h.away <= 0) decide(); else { const last = h.later.at(-1)?.cmd ?? h.now; b.mx = last.mx; b.my = last.my; }
    const off = (rng() + rng() + rng() - 1.5) * 1.6 * mind.wobble, c = Math.cos(off), s = Math.sin(off);
    h.later.push({ at: h.time + mind.delay, cmd: { mx: b.mx * c - b.my * s, my: b.mx * s + b.my * c, a: b.a, b: b.b } });
  }
  while (h.later.length && h.later[0].at <= h.time) h.now = h.later.shift()!.cmd;
  return h.now;
}
export const cmdOf = (b: Brain): Command => ({ mx: b.mx, my: b.my, a: b.a, b: b.b });

/** Walk towards a spot, or away from it with a negative speed. */
export function go(b: Brain, p: { x: number; y: number }, x: number, y: number, speed = 1): void {
  const dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy) || 1;
  b.mx = (dx / d) * speed; b.my = (dy / d) * speed;
}
/** Bends a walk back to the middle close to the edge, so that nobody runs into a corner or off the floor. */
export function stayIn(b: Brain, p: { x: number; y: number }, r: number, margin = 2): void {
  const d = Math.hypot(p.x, p.y), k = (d - (r - margin)) / margin;
  if (k <= 0 || d < 0.1) return;
  const nx = p.x / d, ny = p.y / d, out = b.mx * nx + b.my * ny;
  if (out > 0) {
    // Along the edge, in the direction it was already going.
    b.mx -= nx * out; b.my -= ny * out;
    const side = Math.sign(b.mx * -ny + b.my * nx) || 1, speed = out * 0.9;
    b.mx += -ny * side * speed; b.my += nx * side * speed;
  }
  const back = Math.min(1, k) * 0.6;
  b.mx -= nx * back; b.my -= ny * back;
}
