import { GRENADE_R, eyeOf } from "./move.ts";
import type { Player } from "./schema.ts";
import type { Contact } from "./senses.ts";
import type { PaintSim } from "./sim.ts";
import { castRay, type Hit, type Solid } from "./solids.ts";
import type { WeaponDef } from "./spec.ts";

type Spot = { x: number; y: number; z: number };
type Speed = { vx: number; vy: number; vz: number };

// ---------------------------------------------------------------- how a grenade flies

export function launch(w: WeaponDef, yaw: number, pitch: number): Speed {
  const flat = Math.cos(pitch) * w.speed;
  return { vx: Math.cos(yaw) * flat, vy: Math.sin(yaw) * flat, vz: Math.sin(pitch) * w.speed + w.speed * 0.2 };
}
/** What is in the way of the next step. */
export const wallAhead = (near: Iterable<Solid>, b: Spot, v: Speed, dt: number) => castRay(near, b.x, b.y, b.z, v.vx * dt, v.vy * dt, v.vz * dt, GRENADE_R);
/** Moves it one step, with a bounce when there is something in the way. Gives back how hard it hit that. */
export function fly(b: Spot, v: Speed, w: WeaponDef, wall: Hit | null, field: { hx: number; hy: number }, dt: number): number {
  const dx = v.vx * dt, dy = v.vy * dt, dz = v.vz * dt;
  let hit = 0;
  v.vz -= w.drop * dt;
  if (wall) {
    const t = Math.max(0, wall.t - 0.02);
    hit = v.vx * wall.nx + v.vy * wall.ny + v.vz * wall.nz;
    b.x += dx * t; b.y += dy * t; b.z += dz * t;
    if (hit < 0) for (const [k, n] of [["vx", wall.nx], ["vy", wall.ny], ["vz", wall.nz]] as const) v[k] = (v[k] - hit * n) * 0.82 - hit * n * w.bounce;
  } else { b.x += dx; b.y += dy; b.z += dz; }
  const X = field.hx - GRENADE_R, Y = field.hy - GRENADE_R;
  if (Math.abs(b.x) > X) { b.x = Math.sign(b.x) * X; v.vx *= -w.bounce; }
  if (Math.abs(b.y) > Y) { b.y = Math.sign(b.y) * Y; v.vy *= -w.bounce; }
  b.z = Math.max(GRENADE_R, b.z);
  return Math.max(0, -hit);
}
/** The share of the damage at this distance from the burst. */
export const falloff = (d: number, w: WeaponDef): number => 1 - 0.7 * Math.max(0, Math.min(1, (d - 0.6) / Math.max(0.1, w.blastRadius)));

// ---------------------------------------------------------------- where bots throw them

/** Places where somebody can be when it bursts, the most likely one first. All of them are guesses, from what the bot saw. */
interface Guess { at(time: number): Spot[]; seen: boolean; tall: number }
const RING = Array.from({ length: 8 }, (_, i) => [Math.cos(i * 0.785) * (i % 2 ? 1 : 0.5), Math.sin(i * 0.785) * (i % 2 ? 1 : 0.5)] as const);
/** How fast somebody in sight gets away from where they seemed to go, in units per second: most people run from a grenade. */
const AWAY = 5;
/** Small mistakes in direction, height and place that every throw has to survive. */
const SLIPS = [[0.03, 0.03, 0.35, 0.2], [-0.03, 0.03, -0.2, 0.35], [0.03, -0.03, 0.2, -0.35], [-0.03, -0.03, -0.35, -0.2]] as const;

function guess(sim: PaintSim, eye: Spot, c: Contact): Guess {
  const since = sim.time - c.at, solids = sim.field.solids, known = new Map<number, Spot[]>();
  /** A step that stops at walls, because people do too. */
  const step = (from: Spot, dx: number, dy: number): Spot => {
    const d = Math.hypot(dx, dy);
    if (d < 0.05) return from;
    const t = Math.max(0, Math.min(1, (castRay(solids, from.x, from.y, from.z + 0.8, dx, dy, 0)?.t ?? 1) - 0.4 / d));
    return { x: from.x + dx * t, y: from.y + dy * t, z: from.z };
  };
  return {
    seen: c.seen, tall: c.tall,
    at(time) {
      const key = Math.ceil(time * 4), old = known.get(key);
      if (old) return old;
      // Whoever runs in sight can turn around. Whoever just went behind something mostly stays close to it.
      const t = key / 4, on = c.seen ? t * 0.6 * c.steady : Math.min(0.55, 0.2 + since * 0.5), wide = c.seen ? 0.2 + t * AWAY : Math.min(6, 1.5 + since * 1.1 + t * 0.8);
      const mid = step(c, c.vx * on, c.vy * on), all = [mid, mid, ...RING.map(([x, y]) => step(mid, x * wide, y * wide))];
      // Nobody stands where the bot would see them.
      const spots = c.seen ? all : all.filter((s) => !sim.clear(eye.x, eye.y, eye.z, s.x, s.y, s.z + 1.3));
      known.set(key, spots);
      return spots;
    },
  };
}

/** The best throw at `foe`, and how much damage to expect from it. Others that the bot knows about count too. */
export function planThrow(sim: PaintSim, p: Player, w: WeaponDef, foe: Contact, known: Contact[]): { a: number; up: number; worth: number } | null {
  const one = sim.mode.oneHit, full = one ? sim.rules.health : w.damage, r = w.blastRadius + sim.rules.playerRadius, touch = sim.rules.playerRadius + GRENADE_R;
  // By the time the arm is ready, it is a step further.
  const now = eyeOf(p), eye = { x: now.x + p.mx * 0.12, y: now.y + p.my * 0.12, z: now.z }, main = guess(sim, eye, foe), end = main.at(w.fuse);
  if (!end.length) return null;
  const others = known.filter((c) => c !== foe && !c.gone && !c.shield && sim.time - c.at < 2 && Math.hypot(c.x - foe.x, c.y - foe.y) < r * 2).map((c) => guess(sim, eye, c)).filter((g) => g.at(w.fuse).length);
  const hurts = (b: Spot, s: Spot, tall: number) => {
    const d = Math.hypot(s.x - b.x, s.y - b.y, Math.max(s.z - b.z, b.z - s.z - tall, 0));
    return d > r || !sim.clear(b.x, b.y, b.z, s.x, s.y, s.z + tall * 0.55) ? 0 : one ? 1 : falloff(d, w);
  };
  const mates = sim.mode.friendlyFire ? [...sim.state.players.values()].filter((q) => q !== p && q.alive && sim.sameTeam(p, q)) : [];
  /** What to expect from a throw, followed along every bounce. Big steps are good enough to compare many. */
  const worth = (a: number, up: number, dt = 1 / 60, dx = 0, dy = 0): number => {
    const b = { x: eye.x + dx, y: eye.y + dy, z: eye.z }, v = launch(w, a, up);
    let direct = 0, sum = 0;
    for (let t = dt; t < w.fuse; t += dt) {
      fly(b, v, w, wallAhead(sim.near(b.x, b.y), b, v, dt), sim.field, dt);
      if (!main.seen || direct) continue;
      // It bursts right away when it touches somebody, if they are still there.
      const spots = main.at(t), hits = (s: Spot) => Math.hypot(b.x - s.x, b.y - s.y) < touch && b.z > s.z && b.z < s.z + main.tall;
      if (hits(spots[0])) direct = spots.filter(hits).length / spots.length;
    }
    for (const g of [main, ...others]) { const spots = g.at(w.fuse); sum += spots.reduce((n, s) => n + hurts(b, s, g.tall), 0) / spots.length; }
    return (direct + (1 - direct) * (sum - [p, ...mates].reduce((n, q) => n + hurts(b, q, 1.6) * 1.3, 0))) * full;
  };
  const tries: { a: number; up: number; worth: number }[] = [], attempt = (a: number, up: number) => { const v = worth(a, up, 1 / 30); if (v > 0) tries.push({ a, up, worth: v }); };
  const ways = (main.seen ? [main.at(0.5)[0], end[0]] : [{ x: end.reduce((n, s) => n + s.x, 0) / end.length, y: end.reduce((n, s) => n + s.y, 0) / end.length }]).map((to) => Math.atan2(to.y - eye.y, to.x - eye.x));
  if (ways.length > 1 && Math.abs(Math.sin(ways[1] - ways[0])) < 0.06) ways.pop();
  for (const a of ways) for (let up = -0.3; up < 0.95; up += 0.1) attempt(a, up);
  // Past the corner, or off a wall next to it.
  if (!main.seen && !tries.some((o) => o.worth > full * 0.55)) for (const off of [0.12, -0.12, 0.28, -0.28, 0.5, -0.5]) for (let up = -0.2; up < 1; up += 0.2) attempt(ways[0] + off, up);
  // A throw that only works when everything is exactly right is a bad one, because the hand shakes and the feet move.
  const shaky = tries.sort((a, b) => b.worth - a.worth).slice(0, 4).map((o) => ({ ...o, worth: SLIPS.reduce((n, [a, up, x, y]) => n + worth(o.a + a, o.up + up, 1 / 60, x, y), 0) / SLIPS.length }));
  return shaky.length ? shaky.reduce((a, b) => (b.worth > a.worth ? b : a)) : null;
}
