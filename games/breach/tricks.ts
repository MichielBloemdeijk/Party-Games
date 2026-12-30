import type { Brain } from "./bots.ts";
import { CELL, isBuilt, isSafe, openLine, passable, stopsTurret, teamOf } from "./cave.ts";
import type { Player } from "./schema.ts";
import type { BreachSim } from "./sim.ts";
import { goodOf } from "./spec.ts";

/**
 * What a good player does besides digging, forging and fighting:
 * - treasure: fetch what lies where the wall was, and stand ready for it.
 * - wait: with several other clans left in the last stand, let those fight first.
 * - cover: put up a barricade against turrets and arrows while they break a core.
 * - block: put one up between them and somebody else when they are losing, and get away to heal.
 * - save: keep enough in the pile for the last stand, and build with it there. It is worth nothing after the round.
 * - finish: hit whoever is almost down, and not somebody who can't be hurt yet.
 * - retreat: step back and heal when they are almost down and others of their clan are close.
 * - sneak: with a fort, send one of them to a core that nobody guards.
 * - hunt: pick the core that is easy to break, finish one that is almost gone, and all go for one later in the fight.
 * - bomb: throw where it does most, and not more than it takes. Turrets first, and what is left over at people.
 */
export const TRICKS = ["treasure", "wait", "cover", "block", "save", "finish", "retreat", "sneak", "hunt", "bomb"] as const;
export type Trick = (typeof TRICKS)[number];
/** Does this bot know this trick? Every bot knows other ones, and how many is up to the difficulty. */
export const can = (sim: BreachSim, b: Brain, trick: Trick): boolean => (b.nature * 97 + TRICKS.indexOf(trick) * 0.618) % 1 < sim.bot.tricks;

interface Way { cost: Float64Array }
/** The core of another clan that takes the least to break: close by, with few turrets and people around it, or almost gone. Returns the block to hit, or -1. */
export function easyCore(sim: BreachSim, p: Player, b: Brain, known: Uint8Array, { cost }: Way, foes: Player[], ok: (team: number) => boolean): number {
  const { teams, cores } = sim.cave, at = [-1, -1, -1, -1, -1], guns = [0, 0, 0, 0, 0];
  known.forEach((c, i) => { const t = teamOf(c); if (!t || t === p.team) return; if (isBuilt(c, "core") && (at[t] < 0 || cost[i] < cost[at[t]])) at[t] = i; else if (isBuilt(c, "turret")) guns[t]++; });
  let low = Infinity, pick = 0;
  for (let t = 1; t <= teams; t++) {
    if (at[t] < 0 || !(sim.state.cores[t] > 0) || !ok(t)) continue;
    const guards = foes.filter((o) => o.team === t && Math.hypot(o.x - cores[t].x, o.y - cores[t].y) < 9).length;
    const much = cost[at[t]] + guns[t] * 4 + guards * 3 + sim.state.cores[t] / sim.rules.coreHealth * 20 - (t === b.prey ? 5 : 0);
    if (much < low) { low = much; pick = t; }
  }
  b.prey = pick;
  return pick ? at[pick] : -1;
}
/** The best place to stay out of a fight between others: far from everybody and from their turrets, and where the cave still stands. */
export function outOfTheWay(sim: BreachSim, p: Player, known: Uint8Array, { cost }: Way, closest: (x: number, y: number) => number): number {
  const { w, h } = sim.cave, guns: [number, number][] = [];
  known.forEach((c, i) => { if (isBuilt(c, "turret") && teamOf(c) !== p.team) guns.push([i % w + 0.5, Math.floor(i / w) + 0.5]); });
  let top = -Infinity, at = -1;
  for (let i = 0; i < known.length; i++) {
    const x = i % w + 0.5, y = Math.floor(i / w) + 0.5;
    if (!(cost[i] < 22) || !isSafe(x, y, w, h, sim.state.safe - 0.1)) continue;
    const like = Math.min(9, closest(x, y)) - (guns.some(([a, c]) => Math.hypot(a - x, c - y) < sim.rules.turretRange + 0.5) ? 5 : 0) - cost[i] * 0.15;
    if (like > top) { top = like; at = i; }
  }
  return at;
}

/** The best place to throw a bomb now, or nothing when it is a waste. */
export function bombSpot(sim: BreachSim, p: Player, known: Uint8Array): { x: number; y: number } | undefined {
  const { w, h } = sim.cave, R = sim.rules, r = R.bombRadius, far = Math.floor(R.bombThrow), px = Math.floor(p.x), py = Math.floor(p.y), stand = sim.state.safe < 1;
  const falling = [...sim.state.bombs.values()].filter((q) => q.team === p.team), sent = (x: number, y: number) => falling.filter((q) => Math.hypot(q.tx - x, q.ty - y) < r).length;
  // Everything in reach that is worth something: where, and how much.
  const prizes: { x: number; y: number; much: number }[] = [], wide = Math.ceil(far + r);
  const wallHealth = goodOf(sim.content, "barricade")?.power ?? 0;
  let guns = 0;
  for (let y = Math.max(0, py - wide); y <= Math.min(h - 1, py + wide); y++) for (let x = Math.max(0, px - wide); x <= Math.min(w - 1, px + wide); x++) {
    const c = known[y * w + x], gun = isBuilt(c, "turret"), wall = isBuilt(c, "barricade");
    if (!teamOf(c) || teamOf(c) === p.team || !(gun || wall || isBuilt(c, "spikes"))) continue;
    if (gun) guns++;
    // Not more bombs than it takes to break it.
    if (sent(x + 0.5, y + 0.5) < Math.ceil((gun ? R.turretHealth : wall ? wallHealth : 1) / Math.max(0.1, R.bombDig))) prizes.push({ x: x + 0.5, y: y + 0.5, much: gun ? 5 : wall ? 0.8 : 0.3 });
  }
  // The last two are for a turret, which does far more than a bomb that people can walk away from.
  const spare = stand ? !guns : p.bombs > 2;
  const people: typeof prizes = [];
  if (spare) for (const o of sim.state.players.values()) {
    if (!o.alive || !o.inGame || o.team === p.team || o.guard > 0.8 || Math.hypot(o.x - p.x, o.y - p.y) > far + r) continue;
    const c = known[Math.floor(o.y) * w + Math.floor(o.x)], still = Math.hypot(o.mx, o.my) < 1;
    if (c === CELL.UNKNOWN || sent(o.x, o.y)) continue;
    people.push({ x: o.x + (still ? 0 : o.mx * 0.4), y: o.y + (still ? 0 : o.my * 0.4), much: (!sim.clear(p.x, p.y, o.x, o.y, known) ? 3.5 : still ? 3 : 1.8) * (o.hp < R.health / 2 ? 1.5 : 1) });
  }
  const cores = sim.cave.cores.filter((q, t) => q && t && t !== p.team && sim.state.cores[t] > 0);
  // What is left of the pile and the bag is worth nothing after the last stand.
  let top = stand ? 1.7 : 3.4, at: { x: number; y: number } | undefined;
  for (let dy = -far; dy <= far; dy++) for (let dx = -far; dx <= far; dx++) {
    const d = Math.hypot(dx, dy), x = px + dx + 0.5, y = py + dy + 0.5;
    if (d < r + 0.5 || d > far || x < 1 || y < 1 || x > w - 1 || y > h - 1) continue;
    let much = 0;
    for (const q of prizes) if (Math.hypot(q.x - x, q.y - y) <= r) much += q.much;
    for (const q of people) { const off = Math.hypot(q.x - x, q.y - y); if (off <= r) much += q.much * (1 - 0.5 * off / r); }
    if (!guns || p.bombs > 2) for (const q of cores) if (Math.hypot(q.x - x, q.y - y) <= r) much += 3.5;
    if (much > top) { top = much; at = { x, y }; }
  }
  return at;
}

interface Spot { x: number; y: number }
/** Where a barricade helps against somebody who comes for them: in a tunnel, where it stops them, or in the open when it stops their arrows. */
export function plug(sim: BreachSim, p: Player, foe: Player, known: Uint8Array): Spot | undefined {
  const { w } = sim.cave, dx = foe.x - p.x, dy = foe.y - p.y, d = Math.hypot(dx, dy), shut = (x: number, y: number) => !passable(known[Math.floor(y) * w + Math.floor(x)]);
  for (let far = 0.9; far < Math.min(d - 0.8, 2.4); far += 0.2) {
    const x = Math.floor(p.x + dx / d * far) + 0.5, y = Math.floor(p.y + dy / d * far) + 0.5, along = Math.abs(dx) > Math.abs(dy);
    const narrow = along ? shut(x, y - 1) && shut(x, y + 1) : shut(x - 1, y) && shut(x + 1, y);
    if ((narrow || (foe.bow && d > 3.2)) && !sim.whyNot(p, "barricade", x, y)) return { x, y };
  }
  return undefined;
}
/** Where a barricade stops the closest turret or bow that has them in sight, right next to them. */
export function shield(sim: BreachSim, p: Player, known: Uint8Array, foes: Player[]): Spot | undefined {
  const { w } = sim.cave, R = sim.rules, dangers: (Spot & { d: number })[] = [];
  known.forEach((c, i) => {
    if (!isBuilt(c, "turret") || teamOf(c) === p.team) return;
    const x = i % w + 0.5, y = Math.floor(i / w) + 0.5, d = Math.hypot(x - p.x, y - p.y);
    if (d < R.turretRange && openLine(known, w, x, y, p.x, p.y, (k) => stopsTurret(k, teamOf(c)))) dangers.push({ x, y, d });
  });
  for (const o of foes) { const d = Math.hypot(o.x - p.x, o.y - p.y); if (o.bow && d > 2.5 && d < R.arrowRange && sim.clear(p.x, p.y, o.x, o.y, known)) dangers.push({ x: o.x, y: o.y, d }); }
  // One of them is not worth the time, unless they are hurt already.
  if (dangers.length < 2 && p.hp > R.health * 0.6) return undefined;
  for (const q of dangers.sort((a, b) => a.d - b.d)) for (const far of [0.9, 1.2, 1.5]) {
    if (far > q.d - 0.6) break;
    const x = Math.floor(p.x + (q.x - p.x) / q.d * far) + 0.5, y = Math.floor(p.y + (q.y - p.y) / q.d * far) + 0.5;
    if (!sim.whyNot(p, "barricade", x, y)) return { x, y };
  }
  return undefined;
}
/** A place around here to hold out: next to the turrets of the clan, out of sight of whoever is after them, and not next to them. Returns the block, or -1. */
export function shelter(sim: BreachSim, p: Player, known: Uint8Array, { cost }: Way, foes: Player[], around: Spot, reach: number): number {
  const { w, h } = sim.cave, guns: Spot[] = [], close = foes.filter((o) => Math.hypot(o.x - around.x, o.y - around.y) < reach + 6);
  known.forEach((c, i) => { if (isBuilt(c, "turret") && teamOf(c) === p.team) guns.push({ x: i % w + 0.5, y: Math.floor(i / w) + 0.5 }); });
  const mates = [...sim.state.players.values()].filter((o) => o !== p && o.alive && o.inGame && o.team === p.team);
  let top = -Infinity, at = -1;
  for (let y = Math.max(0, Math.floor(around.y - reach)); y <= Math.min(h - 1, around.y + reach); y++) for (let x = Math.max(0, Math.floor(around.x - reach)); x <= Math.min(w - 1, around.x + reach); x++) {
    const i = y * w + x, c = known[i], X = x + 0.5, Y = y + 0.5;
    if (!(cost[i] < 16) || !passable(c) || c === CELL.HAZARD || (isBuilt(c, "spikes") && teamOf(c) !== p.team) || !isSafe(X, Y, w, h, sim.state.safe - 0.06)) continue;
    let like = -cost[i] * 0.25 + Math.min(2, guns.filter((q) => Math.hypot(q.x - X, q.y - Y) < 3).length) * 1.5;
    for (const o of close) { const d = Math.hypot(o.x - X, o.y - Y); like += Math.min(4, d) * 0.4 + (sim.clear(X, Y, o.x, o.y, known) ? 0 : o.bow ? 1.6 : 0.8); }
    if (mates.some((o) => Math.hypot(o.x - X, o.y - Y) < 0.6)) like -= 1;
    if (like > top) { top = like; at = i; }
  }
  return at;
}
