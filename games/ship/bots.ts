import { C } from "./parts.ts";
import { pieceOf, placed } from "./pieces.ts";
import { isFree, type Deck } from "./deck.ts";
import { HOME } from "./home.ts";
import { botStroll, botVisit, newStroll, type Stroll } from "./homebot.ts";
import { IDLE, type Command, type Player } from "./schema.ts";
import { stroll } from "./outings.ts";
import type { ShipSim } from "./sim.ts";

export interface Brain { cmd: Command; way: [number, number][]; wait: number; goal: number; visit: number; stuck: number; x: number; y: number; stroll: Stroll }
export const newBrain = (): Brain => ({ cmd: { ...IDLE }, way: [], wait: 1, goal: -1, visit: 0, stuck: 0, x: 0, y: 0, stroll: newStroll() });

interface Paths { at: [number, number][]; next: number[][] }
const cache = new WeakMap<Deck, Paths>(), STEP = 0.2, WIDE = 1000;
/** All places to walk on a ship, and which ones are next to each other. */
function pathsOf(d: Deck): Paths {
  let p = cache.get(d);
  if (p) return p;
  const at: [number, number][] = [], keys: number[] = [], index = new Map<number, number>(), half = Math.floor(C / 2 / STEP);
  for (const [, r] of d.rooms.values()) for (let i = -half; i <= half; i++) for (let j = -half; j <= half; j++) {
    const a = r.x * (C / STEP) + i, b = r.y * (C / STEP) + j;
    if (!isFree(d, a * STEP, b * STEP, 0.33)) continue;
    index.set(a * WIDE + b, at.length);
    keys.push(a * WIDE + b);
    at.push([a * STEP, b * STEP]);
  }
  const next = keys.map((k) => [1, -1, WIDE, -WIDE, WIDE + 1, WIDE - 1, 1 - WIDE, -WIDE - 1].flatMap((o) => index.get(k + o) ?? []));
  cache.set(d, (p = { at, next }));
  return p;
}
const closest = (p: Paths, x: number, y: number) => p.at.reduce((best, [a, b], i) => (Math.hypot(a - x, b - y) < Math.hypot(p.at[best][0] - x, p.at[best][1] - y) ? i : best), 0);
/** A way to some place in another room. */
function wayOf(d: Deck, x: number, y: number, rng: () => number): [number, number][] {
  const p = pathsOf(d);
  if (!p.at.length) return [];
  const from = closest(p, x, y), back = new Map([[from, -1]]), queue = [from];
  for (const i of queue) for (const j of p.next[i]) if (!back.has(j)) { back.set(j, i); queue.push(j); }
  const room = ([a, b]: [number, number]) => `${Math.round(a / C)},${Math.round(b / C)}`, here = room([x, y]), rooms = [...new Set(queue.map((i) => room(p.at[i])))].filter((r) => r !== here);
  const to = rooms[Math.floor(rng() * rooms.length)] ?? here, ends = queue.filter((i) => room(p.at[i]) === to), way: [number, number][] = [];
  for (let i = ends[Math.floor(rng() * ends.length)] ?? from; i >= 0; i = back.get(i)!) way.unshift(p.at[i]);
  return way;
}

/** Bots walk through the ships, visit each other, and use things when they are told to be busy. */
export function botThink(sim: ShipSim, id: string, p: Player, b: Brain, dt: number): Command {
  const c = b.cmd, tour = sim.mode.winBy !== "none", d = sim.deck(p.ship);
  Object.assign(c, IDLE, { aim: p.aim });
  if (!p.alive || sim.frozen || !d || (sim.state.botMode === "still" && !tour)) return c;
  if (p.on >= HOME && !tour) { botStroll(sim, id, p, b.stroll, c, dt); return c; }
  if (p.on) { if (!stroll(sim.state, p, b, dt, sim.rng, (n) => sim.order(id, { k: "touch", n }))) sim.order(id, { k: "in" }); return c; }
  // When somebody steps out, they come along to have a look.
  const at = sim.state.ships.get(p.ship)?.at ?? 0;
  if (at && !p.held && sim.rng() < dt * 0.3 && [...sim.state.players.values()].some((q) => q.on === at && !q.bot && q.alive)) { sim.order(id, { k: "out" }); b.way = []; b.goal = -1; b.wait = 1; return c; }
  if ((b.visit -= dt) < 0) {
    if (b.visit > -1 && !(!tour && sim.rng() < 0.4 && botVisit(sim, id))) {
      const all = [...sim.state.ships.keys()].filter((k) => k !== p.ship);
      if (all.length) sim.order(id, { k: "visit", id: all[Math.floor(sim.rng() * all.length)] });
      b.way = [];
    }
    b.visit = tour ? 14 + sim.rng() * 10 : 45 + sim.rng() * 60;
    return c;
  }
  const x = p.x - d.ox;
  if ((b.wait -= dt) > 0) return c;
  if (!b.way.length) {
    if (sim.state.botMode === "fight" && sim.rng() < 0.6) busy(sim, id, p, d);
    b.way = wayOf(d, x, p.y, sim.rng);
    b.wait = tour ? 0.2 : 0.5 + sim.rng() * 3;
    b.stuck = 0;
    return c;
  }
  const [gx, gy] = b.way[0], dx = gx - x, dy = gy - p.y, l = Math.hypot(dx, dy);
  if (l < 0.2) { b.way.shift(); return c; }
  b.stuck = Math.hypot(x - b.x, p.y - b.y) < 0.3 * dt ? b.stuck + dt : 0;
  b.x = x; b.y = p.y;
  if (b.stuck > 0.8) b.way = [];
  const to = Math.atan2(dy, dx), off = Math.atan2(Math.sin(to - p.aim), Math.cos(to - p.aim));
  c.aim = p.aim + Math.max(-6 * dt, Math.min(6 * dt, off));
  c.mx = (dx / l) * 0.6; c.my = (dy / l) * 0.6;
  return c;
}
function busy(sim: ShipSim, id: string, p: Player, d: Deck): void {
  if (p.holds) { sim.order(id, { k: "throw" }); return; }
  const near = [...sim.state.ships.get(p.ship)!.things].find(([, t]) => !t.by && Math.hypot(t.x - (p.x - d.ox), t.y - p.y) < 1.5);
  if (near && sim.rng() < 0.6) { sim.order(id, { k: "grab", id: near[0] }); return; }
  for (const [uid, piece] of sim.state.ships.get(p.ship)!.pieces) if (!piece.out) pieceOf(piece.what).uses?.forEach((u, n) => {
    const [x, y] = placed(piece, [u.x, u.y, u.z]);
    if (u.does !== "sit" && u.does !== "helm" && u.does !== "boost" && Math.hypot(x - (p.x - d.ox), y - p.y) < 1.6) sim.order(id, { k: "use", id: Number(uid), n });
  });
}
