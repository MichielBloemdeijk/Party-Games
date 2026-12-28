import { HOME, apart, homeAt } from "./home.ts";
import { cross, dot, unit, type Vec } from "./move.ts";
import type { Command, Player } from "./schema.ts";
import type { ShipSim } from "./sim.ts";

/** What a bot is up to on somebody's planet. */
export interface Stroll { on: number; left: number; to: Vec | null; /** Seconds on the way there. */ took: number; rest: number; use: [piece: number, n: number] | null }
export const newStroll = (): Stroll => ({ on: 0, left: 0, to: null, took: 0, rest: 0, use: null });
/** Bots leave flags and mail to people, because those stay. */
const SHY = new Set(["raise", "mail", "read", "show"]);

/** To the planet of somebody who is on it now, or of anybody. False when there is none. */
export function botVisit(sim: ShipSim, id: string): boolean {
  const { homes, players } = sim.state, busy = new Set([...players.values()].filter((q) => !q.bot && q.alive && q.on >= HOME).map((q) => q.on));
  const all = [...homes].filter(([, h]) => !busy.size || busy.has(HOME + h.slot)).map(([k]) => k);
  return !!all.length && sim.order(id, { k: "planet", id: all[Math.floor(sim.rng() * all.length)] }) === true;
}

/** A walk over a planet: from one thing to the next, using them, and sitting by the fire with the others. Then back to the ship. */
export function botStroll(sim: ShipSim, id: string, p: Player, s: Stroll, c: Command, dt: number): void {
  const { rng } = sim, place = homeAt(sim.state, p.on);
  if (s.on !== p.on) Object.assign(s, { on: p.on, left: 30 + rng() * 40, to: null, took: 0, rest: 0.5 + rng(), use: null });
  if ((s.left -= dt) < 0 || !place) { if (p.seat) sim.order(id, { k: "stand" }); sim.order(id, { k: "in" }); s.on = 0; return; }
  if ((s.rest -= dt) > 0 || p.tumble) return;
  const u = unit([p.x, p.y, p.z]);
  if (p.seat) {
    // By the fire: a song now and then, longest when somebody else sits there too.
    const song = place.can.find((q) => q.piece === p.seat && q.does === "sing"), company = [...sim.state.players.values()].some((q) => q !== p && q.on === p.on && q.seat === p.seat);
    if (song && rng() < 0.7) sim.order(id, { k: "use", id: song.piece, n: song.n });
    s.rest = 3 + rng() * 4;
    if (rng() < (company ? 0.12 : 0.35)) { sim.order(id, { k: "stand" }); s.to = null; }
    return;
  }
  if (!s.to) {
    // Where people sit together is the nicest place.
    const can = place.can.filter((q) => !SHY.has(q.does) && (q.does !== "tickle" || rng() < 0.3)), warm = can.filter((q) => q.does === "warm"), list = warm.length && rng() < 0.4 ? warm : can, it = rng() < 0.75 ? list[Math.floor(rng() * list.length)] : undefined;
    s.to = it ? it.at : unit([rng() - 0.5, rng() - 0.5, rng() - 0.5]); s.use = it ? [it.piece, it.n] : null;
    s.took = 0;
    return;
  }
  const near = apart(u, s.to);
  // Close enough, or something is in the way.
  if (near < (s.use ? 1.7 : 1) || (s.took += dt) > 14) {
    if (s.use && near < 3) sim.order(id, { k: "use", id: s.use[0], n: s.use[1] });
    s.to = null; s.rest = 1 + rng() * 3;
    return;
  }
  const f: Vec = [p.fx, p.fy, p.fz], r = cross(u, f), x = dot(s.to, f), y = dot(s.to, r), l = Math.hypot(x, y) || 1, off = Math.atan2(y, x) - p.aim, side = s.took % 5 > 3.6 ? 0.8 : 0;
  c.aim = p.aim + Math.max(-5 * dt, Math.min(5 * dt, Math.atan2(Math.sin(off), Math.cos(off))));
  // A little to the side every few seconds, to get around a tree.
  c.mx = ((x - y * side) / l) * 0.6; c.my = ((y + x * side) / l) * 0.6;
}
