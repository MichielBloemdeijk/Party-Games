import type { Ship } from "./schema.ts";
import type { Trim } from "./build.ts";
import { PLACES, berth, type PlaceDef } from "./places.ts";
import type { Entry } from "./spec.ts";

export interface Motion { vx: number; vy: number; w: number; boost: number; /** The last ship it flew into, and how fast. */ into?: Ship; hard?: number }
export const STILL = (): Motion => ({ vx: 0, vy: 0, w: 0, boost: 0 });
/** Two ships keep this far apart. */
const ROOM = 17;
const turnTo = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** The home planets, by the number that `Ship.at` and `Ship.goes` use for them. */
export type Homes = ReadonlyMap<number, PlaceDef>;
const NONE: Homes = new Map();
/** The closest planet where this ship can land, by its number plus one, or 0. */
export function nearest(s: { x: number; y: number }, near: number, homes: Homes = NONE): number {
  let best = 0, d = near;
  const test = (p: PlaceDef, n: number) => { const l = Math.hypot(p.x - s.x, p.y - s.y) - p.r; if (l < d) { d = l; best = n; } };
  PLACES.forEach((p, i) => test(p, i + 1));
  homes.forEach(test);
  return best;
}
/**
 * Flies one step. Ships turn slowly and only pull a little to one side, however they are built, because a cockpit that spins makes people sick.
 * Returns what happened, for the sounds.
 */
export function fly(s: Ship, m: Motion, go: boolean, lean: number, trim: Trim, F: Entry<"flight">, ships: Iterable<Ship>, dt: number, homes: Homes = NONE): "bump" | "landed" | "left" | "" {
  const others = [...ships].filter((o) => o !== s);
  const { engines } = trim;
  let push = go ? 1 : 0, news: "bump" | "landed" | "left" | "" = "";
  m.boost = Math.max(0, m.boost - dt);
  if (m.boost > 0) push = 1;
  if (s.at && push) { s.at = 0; news = "left"; }
  if (s.goes && go) s.goes = 0;
  const to = PLACES[s.goes - 1] ?? homes.get(s.goes);
  let led = false;
  if (to) {
    // By itself: points there, and brakes in time.
    const dx = to.x - s.x, dy = to.y - s.y, far = Math.hypot(dx, dy) - berth(to), off = turnTo(Math.atan2(dx, dy) - s.a), parked = others.filter((o) => o.at === s.goes);
    lean = Math.max(-1, Math.min(1, off * 2.5 - m.w * 0.8));
    push = Math.cos(off) > 0.8 && far > 5 + Math.hypot(m.vx, m.vy) * 0.45 ? 1 : 0;
    // Somebody stands there already: go around the place, a little further out, until there is room, and then in. With many ships they stand closer together.
    const way = Math.atan2(-dy, -dx), b = berth(to), wide = Math.min(ROOM, (Math.PI * b * 0.95) / (parked.length || 1)), k = Math.min(1, dt * 1.5);
    led = parked.length > 0 && far < ROOM + 5;
    const full = led && parked.some((o) => Math.abs(turnTo(Math.atan2(o.y - to.y, o.x - to.x) - way)) * b < wide);
    if (led) { const l = b + far + (full ? (ROOM - far) * k : Math.max(-9 * dt, -far * k)), a = way + (full ? (9 / l) * dt : 0), slow = Math.exp(-4 * dt); push = 0; m.vx *= slow; m.vy *= slow; s.x = to.x + Math.cos(a) * l; s.y = to.y + Math.sin(a) * l; }
    else if (far <= 5 + Math.hypot(m.vx, m.vy) * 0.45) { const l = Math.hypot(dx, dy); s.x += (dx / l) * far * k; s.y += (dy / l) * far * k; }
    if (!full && far < 0.6 && Math.hypot(m.vx, m.vy) < 2) { s.at = s.goes; s.goes = 0; m.vx = m.vy = m.w = 0; news = "landed"; }
  }
  s.burn = push > 0 && engines > 0;
  if (s.at) { m.vx = m.vy = m.w = 0; return news; }
  if (engines && push) { const f = (F.thrust + F.more * (engines - 1)) * trim.push; m.vx += Math.sin(s.a) * f * dt; m.vy += Math.cos(s.a) * f * dt; }
  // By itself it corrects for that.
  if (push && !s.goes) lean += trim.lean;
  m.w += lean * F.turn * dt;
  const drag = Math.exp(-F.drag * dt);
  m.vx *= drag; m.vy *= drag; m.w *= Math.exp(-F.turnDrag * dt);
  let x = s.x + m.vx * dt, y = s.y + m.vy * dt;
  s.a = turnTo(s.a + m.w * dt);
  /** Keeps away from something round. */
  const off = (ox: number, oy: number, r: number, ship?: Ship) => {
    const dx = x - ox, dy = y - oy, d = Math.hypot(dx, dy);
    if (d >= r || d === 0) return;
    const nx = dx / d, ny = dy / d, v = m.vx * nx + m.vy * ny;
    x = ox + nx * r; y = oy + ny * r;
    if (v < 0) { m.vx -= 1.4 * v * nx; m.vy -= 1.4 * v * ny; if (v < -5) { news = "bump"; m.into = ship; m.hard = -v; } }
  };
  // On the last metres past other ships nothing else is in the way.
  for (const p of PLACES) if (!led || p === to) off(p.x, p.y, berth(p));
  for (const p of homes.values()) if (!led || p === to) off(p.x, p.y, berth(p));
  // Whoever lands by itself flies around who stands there.
  for (const o of others) if (!(s.goes && o.at === s.goes) && Math.hypot(m.vx, m.vy) > 0.5) off(o.x, o.y, ROOM, o);
  // Space has an end: a soft push back.
  const ex = x, ey = y - 75, e = Math.hypot(ex, ey);
  if (e > F.edge) { m.vx -= (ex / e) * (e - F.edge) * 4 * dt; m.vy -= (ey / e) * (e - F.edge) * 4 * dt; }
  if (Math.hypot(m.vx, m.vy) < 0.01) m.vx = m.vy = 0;
  if (Math.abs(m.w) < 0.0005) m.w = 0;
  s.x = x; s.y = y;
  return news;
}
