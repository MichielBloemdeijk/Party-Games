import { lapAt, speedOf, stageOf } from "./drive.ts";
import type { Item } from "./items.ts";
import { lineAt, lineOf, speedAt } from "./line.ts";
import type { Command, Player } from "./schema.ts";
import type { RaceSim } from "./sim.ts";
import type { BotDef } from "./spec.ts";
import { ahead, along, nearest, spot, turn, type Path } from "./track.ts";

// Computer players. They have the same keys as everybody and no extra speed. What makes them better or worse is in the group "bots" of spec.ts.

export interface Brain {
  /** Metres next to the ideal line, now and where it goes to. */
  off: number; to: number;
  /** The corner that comes or that they are in, whether they chose to drift through it, and since when they do or do not drift. */
  corner: number; dares: boolean; since: number;
  /** A mistake: this long still, and which way. */
  slip: number; way: number;
  wander: number; at: number;
  /** The shortcut they want, 0 is none, and for which lap they thought about it. */
  cut: number; cutLap: number; surge: boolean; surgeLap: number;
  boost: boolean; /** Seconds until they boost out of a drift, below zero when they do not, and seconds that they keep doing that. */ snap: number; snapping: number; think: number; item: number; react: number;
  /** Some are faster than others, some push more, and everybody has a favourite side of the road. These stay for the whole match. */
  self: number; bold: number; side: number;
  /** The level that everybody chose, with this one's own strong and weak points. */
  k: BotDef | null;
  /** Whether they snake on this straight, and which way the drift of now goes: 0 is not at all. */
  snakes: boolean; zig: number;
  /** Seconds right behind somebody, and seconds left of an attack. */
  tail: number; attack: number;
}
export const newBrain = (rng: () => number, was?: Brain | null): Brain => ({ off: 0, to: 0, corner: -1, dares: true, since: 0, slip: 0, way: 1, wander: 0, at: rng() * 100, cut: 0, cutLap: -1, surge: false, surgeLap: -1, boost: false, snap: -1, snapping: 0, think: 0, item: 0, react: -1, self: was?.self ?? rng() * 2 - 1, bold: was?.bold ?? rng(), side: was?.side ?? rng() * 2 - 1, k: null, snakes: false, zig: 0, tail: 0, attack: 0 });

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const NOTHING: Command = { steer: 0, gas: true, brake: false, drift: false, boost: false, item: false, help: false };
/** Snaking: small drifts from side to side on a straight, for the push after each of them. `clear`: seconds to the next corner. `angle`: how far the nose goes from the road, in radians. `edge`: metres that stay free next to the road. `half`: only on a road at least this wide to each side. `kick`: only when at most so many seconds of the last push are left. */
export const SNAKE = { clear: 1.8, angle: 0.5, edge: 1.6, kick: 0.5, half: 7.5 };
/** Room that a car needs next to another one. */
const BESIDE = 2.7;

/** One driver of this level. The strong ones are a little better at everything, and brave ones brake later but slip more. */
function own(K: BotDef, b: Brain): BotDef {
  const u = b.self * K.spread, w = (b.bold - 0.5) * K.spread, part = (v: number, d: number) => clamp(v + d, 0, 1);
  return { ...K, pace: K.pace * (1 + u * 0.035), straight: Math.min(1, K.straight * (1 + u * 0.015)), late: part(K.late, u * 0.1 + w * 0.3), drift: part(K.drift, u * 0.15 + w * 0.2), precise: part(K.precise, u * 0.15 - w * 0.2), boost: part(K.boost, u * 0.25), items: part(K.items, u * 0.1), slips: Math.max(0, K.slips * (1 - u * 0.4 + w * 0.5)) };
}

/** How much of the top speed this one uses. The weaker ones would otherwise only lose time in corners, and be much better on a track with few of them. `here` evens out what is left between tracks. */
export const straightOf = (K: BotDef, b: Brain, here = 1): number => Math.min(1, (b.k ??= own(K, b)).straight * here);

/** Whoever has finished drives on calmly, without anybody at the wheel. */
export function cruise(sim: RaceSim, p: Player, top = 26): Command {
  const t = sim.track, q = t.paths[p.path] ?? t.paths[0], v = speedOf(p), look = 9 + v * 0.35, w = spot(q, p.s + look), lat = clamp(p.lat, -3, 3), x = w.x - Math.sin(w.a) * lat, y = w.y + Math.cos(w.a) * lat;
  const off = turn(Math.atan2(y - p.y, x - p.x) - p.aim), most = Math.min(top, Math.sqrt(26 / Math.max(1e-4, Math.abs(q.bend[nearest(q, p.s + look)]))));
  return { ...NOTHING, steer: clamp(off * 3, -1, 1), gas: v < most, brake: v > most + 9 };
}

/** Which shortcut a bot takes this lap: its number, or 0 for none. */
export function cutFor(cuts: readonly { often?: number }[], precise: number, rng: () => number): number {
  if (!cuts.length) return 0;
  const luck = 0.12 + 0.3 * precise;
  if (cuts.every((c) => c.often === undefined)) return rng() < luck ? 1 + Math.floor(rng() * cuts.length) : 0;
  // Every way has its own part of the laps, and the ones without a number share what they always had.
  let at = rng(); for (let i = 0; i < cuts.length; i++) if ((at -= cuts[i].often ?? luck / cuts.length) < 0) return i + 1;
  return 0;
}

export function botThink(sim: RaceSim, id: string, p: Player, b: Brain, dt: number): Command {
  const s = sim.state, R = sim.content.drive.main, C = sim.classOf(p), K = (b.k ??= own(sim.skillOf(p), b)), t = sim.track, main = t.paths[0], cmd: Command = { ...NOTHING }, v = speedOf(p), line = lineOf(t, R);
  if (sim.frozen) {
    if (b.react < 0) b.react = K.react * (0.5 + sim.rng());
    return cmd;
  }
  const now = lapAt(t, p), run = sim.ranks.runs.get(id), lap = run ? Math.floor(run.far / t.length) : 0;
  b.at += dt; b.since += dt;

  // ---- what to do, a few times per second
  if ((b.think -= dt) <= 0) {
    b.think = 0.12 + 0.25 * K.react; b.k = null;
    if (sim.rng() < (K.slips / 60) * b.think) { b.slip = 0.25 + sim.rng() * 0.45; b.way = sim.rng() < 0.5 ? -1 : 1; }
    if (b.cutLap !== lap) { b.cutLap = lap; b.cut = cutFor(t.cuts, K.precise, sim.rng); }
    if (b.surgeLap !== lap) { b.surgeLap = lap; b.surge = p.surge <= 0 && sim.rng() < 0.15 + 0.4 * K.boost; }
    b.to = place(sim, id, p, b, now, v, K.items);
  }
  b.off += clamp(b.to - b.off, -5.5 * dt, 5.5 * dt);
  b.slip = Math.max(0, b.slip - dt); b.attack = Math.max(0, b.attack - dt);

  // ---- where to go
  const look = 5.5 + v * 0.3, half = along(main, main.half, now + look) - 1.5, drunk = (1 - K.precise) * 2.2 * Math.sin(b.at * 0.9) + (1 - K.precise) * 1.1 * Math.sin(b.at * 2.3);
  let lat = clamp(lineAt(t, line, now + look) + b.off + drunk, -half, half), q = main, at = now + look, limit: number, bend: number;
  const cut = b.cut ? t.cuts[b.cut - 1] : undefined, into = cut ? ahead(t, cut.from, now) : -1e9;
  if (p.path) { q = t.paths[p.path]; at = p.s + look; lat = 0; if (at > q.length) { const c = t.cuts[p.path - 1]; at = c.to + (at - q.length); q = main; lat = clamp(p.lat, -3, 3); } }
  else if (cut && into > -look && into < Math.max(45, line.leaves[b.cut - 1] + 20)) { q = t.paths[b.cut]; at = Math.max(0, into + look); lat = 0; }
  else for (const z of t.surges) if (b.surge && p.surge <= 0) { const d = ahead(t, now + look, z.s); if (d < 26 && d > -z.long / 2 - 4) lat = z.lat * along(main, main.half, z.s); }
  const w = spot(q, at), x = w.x - Math.sin(w.a) * lat, y = w.y + Math.cos(w.a) * lat;

  // ---- how fast
  const early = now + v * (0.06 + 0.24 * (1 - K.late)), pace = K.pace;
  if (q === main && !p.path) {
    const grips = speedAt(t, line.fast, early) * Math.sqrt(C.grip) * pace, slides = speedAt(t, line.slide, early) * Math.sqrt(C.grip) * pace;
    bend = line.bend[nearest(main, now + v * 0.22)];
    // One decision for every corner that is worth it.
    let next = -1, least = Infinity;
    for (let i = 0; i < line.corners.length; i++) { const d = ahead(t, now, line.corners[i].s), end = d + line.corners[i].long; if (end > 0 && d < least) { least = d; next = i; } }
    if (next !== b.corner) { b.corner = next; b.snakes = sim.rng() < K.snake; const c = line.corners[next]; b.dares = !!c && c.angle > 0.55 && c.tight > 0.013 && sim.rng() < K.drift; }
    limit = b.dares || p.drift ? Math.max(grips, slides) : grips;
  } else {
    const n = p.path || b.cut, i = nearest(t.paths[n], p.path ? p.s + v * 0.1 : Math.max(0, into));
    bend = t.paths[n].bend[i]; limit = line.cuts[n - 1][i] * pace;
  }
  if (b.slip > 0) limit *= 1.3;

  // ---- the wheel: towards a point ahead, along an arc
  const go = v > 3 ? Math.atan2(p.vy, p.vx) : p.aim, slide = turn(p.aim - go), off = turn(Math.atan2(y - p.y, x - p.x) - go - slide * (p.drift ? 0.75 : 0.35)), want = (2 * v * Math.sin(clamp(off, -1.3, 1.3))) / Math.max(4, Math.hypot(x - p.x, y - p.y));
  const most = Math.max(0.15, Math.min(R.turnMost, (R.grip * C.grip) / Math.max(1, v)) * Math.min(1, v / 7));
  const c = q === main && !p.path ? line.corners[b.corner] : undefined, to = c ? ahead(t, now, c.s) : 1e9;
  if (p.drift) {
    const full = (R.driftGrip * C.grip) / Math.max(12, v), inside = ((want * p.drift) / full - R.driftWide) / (1 - R.driftWide);
    cmd.steer = p.drift * clamp(inside * 2 - 1, -1, 1);
    // Done when the car goes where the road goes after the corner. The good ones hold it a moment longer when the next colour is close.
    const ends = c && c.dir === p.drift && to < v * 0.3 ? to + c.long : 0, left = turn(spot(main, now + Math.max(8, ends)).a - go) * p.drift, stage = [R.stage1, R.stage2, R.stage3].find((n) => n > p.spark) ?? 0, close = stage - p.spark < 0.22 * K.drift && stage > 0;
    cmd.drift = b.since < 0.2 || (left > (close ? -0.12 : 0.05) && inside > (close ? -1.4 : -0.7));
    if (!cmd.drift) { b.since = 0; if (stageOf(R, p.spark) && p.power > R.boostFrom + 4 && sim.rng() < K.boost * 0.9) b.snap = 0.03 + K.react * 0.5 * sim.rng(); }
  } else {
    cmd.steer = clamp(want / most, -1, 1);
    if (b.dares && c && b.since > 0.35 && v > R.driftFrom + 4 && to < v * 0.2 && to + c.long > v * 0.45) { cmd.drift = true; cmd.steer = c.dir * Math.max(0.5, cmd.steer * c.dir); b.since = 0; }
  }
  if (b.slip > 0) cmd.steer = clamp(cmd.steer + b.way * 0.55, -1, 1);
  if (v > limit * 1.03 + 0.5) { cmd.brake = true; }

  // ---- snaking, but not just before the shortcut they want: with a push they come in too fast
  if (b.zig && !p.drift) b.zig = 0;
  if (b.snakes && !(cut && into > -v * 3.5 && into < 130) && q === main && !p.path && b.slip <= 0 && !p.spin) {
    // By where the nose points: right after a drift the car itself still slides the old way.
    const rel = turn(p.aim - spot(main, now).a);
    if (b.zig) {
      const over = rel * b.zig, done = p.spark >= R.stage1 || over > SNAKE.angle || p.lat * b.zig + v * Math.sin(rel) * b.zig * 0.35 > half + 1.5 - SNAKE.edge || to < v * SNAKE.clear * 0.6;
      // As wide as it goes, and only tighter while the nose still points the other way.
      cmd.steer = b.zig * (over < 0 ? clamp(-over * 4 - 0.6, -1, 1) : -1); cmd.drift = !done; cmd.brake = false;
      if (done) { b.since = 0; if (stageOf(R, p.spark) && p.power > R.boostFrom + 4) b.snap = 0.03 + K.react * 0.1; }
    } else if (!p.drift && !cmd.drift && b.since > 0.12 && p.kick < SNAKE.kick && v > R.driftFrom + 20 && !cmd.brake && to > v * SNAKE.clear && calm(sim, id, p, main, now, v)) {
      b.zig = Math.abs(rel) > 0.05 ? -Math.sign(rel) : p.lat > 0 ? -1 : 1; cmd.drift = true; cmd.steer = b.zig; b.since = 0;
    }
  }

  // ---- the battery
  // On a shortcut that is the room on the shortcut itself.
  let open = Infinity; for (let d = 10; d < v * 1.1; d += 8) open = Math.min(open, p.path ? line.cuts[p.path - 1][nearest(q, p.s + d)] ?? Infinity : speedAt(t, b.dares ? line.slide : line.fast, now + d));
  // Nobody boosts past the shortcut they want.
  if (cut && !p.path && into > -v * 1.8 && into < Math.max(45, line.leaves[b.cut - 1] + 20)) { open = 0; b.snap = -1; b.snapping = 0; }
  const last = lap >= s.laps - 1, rich = p.power > 78, spill = p.power > 97 - 12 * K.boost, room = !cmd.brake && open > v + (spill ? -10 : rich ? -6 : p.power > 50 ? -3 : 1) && (spill || Math.abs(cmd.steer) < (rich ? 0.95 : 0.75)), keep = last ? 0 : 34 * K.boost;
  if (b.react >= 0) { cmd.boost = sim.ranks.time >= b.react && sim.ranks.time < b.react + 0.35 && K.boost > 0.4; if (sim.ranks.time > b.react + 0.35) b.react = -1; }
  else {
    // Good ones boost when they are slow and the road is free. Others when they think of it.
    const good = (b.attack > 0 && p.power > R.boostFrom + 4 && room) || p.power > keep + 12 && room && (v < R.top * 1.12 || p.surge > 0 || p.power > 55), stop = p.power < keep * 0.5 || !room;
    if (!b.boost && good && sim.rng() < dt * (0.6 + 6 * K.boost) * (b.attack > 0 ? 3 : 1)) b.boost = true; else if (b.boost && stop) b.boost = false;
    // Who knows how lets go of the key in a drift, and boosts out of it for a push that costs nothing.
    if (b.snap >= 0 && !p.drift && (b.snap -= dt) < 0 && !cmd.brake) b.snapping = 0.45;
    b.snapping = Math.max(0, b.snapping - dt); cmd.boost = b.snapping > 0 || (b.boost && !(p.drift && K.boost > 0.4));
  }

  // ---- what they hold
  if (p.item && p.roll <= 0) { b.item += dt; if (b.item > 0.4 + K.react && useful(sim, id, p, now, K.items, b.item)) { cmd.item = true; b.item = 0; } } else b.item = 0;
  return cmd;
}

/** Is there room to snake: nobody next to you or just in front, and no leap that comes? */
function calm(sim: RaceSim, id: string, p: Player, main: Path, now: number, v: number): boolean {
  if (p.z - along(main, main.z, now) > 0.4) return false;
  for (let d = 0; d < v * 1.6; d += 4) { const i = nearest(main, now + d); if (main.hole[i] || main.half[i] < SNAKE.half) return false; }
  for (const other of sim.ranks.list) { const o = other === id ? undefined : sim.state.players.get(other); if (!o || o.path) continue; const d = ahead(sim.track, now, lapAt(sim.track, o)); if (d > -8 && d < 14 && Math.abs(o.lat - p.lat) < 9) return false; }
  return true;
}

/** How far next to the ideal line: around others, towards boxes, and away from cones. */
function place(sim: RaceSim, id: string, p: Player, b: Brain, now: number, v: number, care: number): number {
  const s = sim.state, t = sim.track, main = t.paths[0], line = lineOf(t, sim.content.drive.main);
  if (p.path) return 0;
  // Everybody has a line of their own, or they would all drive in one row.
  let to = b.side * 1.3, near = 26, tail = false;
  for (const o of sim.ranks.list) {
    if (o === id) continue;
    const q = s.players.get(o);
    if (!q || q.path || q.back > 0 || q.ghost > 0) continue;
    const d = ahead(t, now, lapAt(t, q)), slower = v - speedOf(q);
    if (d < -4 || d > near) continue;
    const side = q.lat - p.lat;
    if (d < 5) { if (Math.abs(side) < BESIDE + 0.6) { to = p.lat - lineAt(t, line, now) + (side > 0 ? -0.9 : 0.9); near = d + 4; } continue; }
    // Behind somebody as fast as you is a good place for a while. Then it is time to go past, and brave ones do that sooner.
    if (d < 16 && Math.abs(side) < 2) { tail = true; if (b.tail > 2.6 - 2 * b.bold && p.power > 26 + 20 * (1 - b.bold)) { b.attack = 1.6; b.tail = 0; } }
    if (slower < 1.5 && d > 7 && b.attack <= 0) continue;
    const mid = lineAt(t, line, now + d), half = along(main, main.half, now + d) - 1.6, left = q.lat - BESIDE, right = q.lat + BESIDE;
    if (Math.abs(q.lat - (mid + to)) > BESIDE - 0.3) continue;
    const bestLeft = left > -half, bestRight = right < half;
    to = (bestLeft && (!bestRight || Math.abs(left - p.lat) < Math.abs(right - p.lat)) ? left : bestRight ? right : p.lat) - mid; near = d;
  }
  b.tail = tail ? b.tail + b.think : 0;
  if (near === 26 && !p.item && sim.items.on) {
    let least = Infinity;
    for (const [i, x] of t.boxes.entries()) {
      if (x.path || s.taken[i] === "1") continue;
      const d = ahead(t, now, x.s);
      if (d < 4 || d > 55) continue;
      const w = spot(main, x.s), lat = (x.y - w.y) * Math.cos(w.a) - (x.x - w.x) * Math.sin(w.a), far = Math.abs(lat - lineAt(t, line, x.s) - b.side * 3) + d * 0.02;
      if (far < least) { least = far; to = lat - lineAt(t, line, x.s); }
    }
  }
  // Nothing else to do: a small battery is worth a little steering. And whoever is brave and has some boost leans on the one next to them.
  if (near === 26 && to === b.side * 1.3) for (const [i, c] of t.cells.entries()) { const d = ahead(t, now, c.s); if (d > 6 && d < 42 && s.cells[i] !== "1" && p.power < 92) { to = c.lat - lineAt(t, line, c.s); break; } }
  if (b.bold > 0.55 && p.power > 34 && v > 30) for (const o of sim.ranks.list) {
    const q = o === id ? undefined : s.players.get(o); if (!q || q.path || q.back > 0 || q.ghost > 0 || q.safe > 0) continue;
    const d = ahead(t, now, lapAt(t, q)), gap = q.lat - p.lat; if (d > -1.5 && d < 3.5 && Math.abs(gap) > 2 && Math.abs(gap) < 5.5 && sim.rng() < 0.3) { to = q.lat - lineAt(t, line, now); b.attack = Math.max(b.attack, 0.7); break; }
  }
  for (const o of s.things.values()) {
    if (o.kind !== "cone") continue;
    const d = Math.hypot(o.x - p.x, o.y - p.y);
    if (d > 14 + 26 * care || (o.x - p.x) * p.vx + (o.y - p.y) * p.vy < 0) continue;
    const at = now + d, w = spot(main, at), lat = (o.y - w.y) * Math.cos(w.a) - (o.x - w.x) * Math.sin(w.a), mine = lineAt(t, line, at) + to;
    if (Math.abs(lat - mine) < 2.6) to += lat > mine ? lat - 2.7 - mine : lat + 2.7 - mine;
  }
  return to;
}

/** Is this a good moment for what they hold? */
function useful(sim: RaceSim, id: string, p: Player, now: number, care: number, held: number): boolean {
  const item = p.item as Item, n = sim.ranks.list.indexOf(id), s = sim.state, t = sim.track;
  if (held > 14 - 6 * care || sim.rng() > care + 0.3) return held > 3;
  const behind = sim.ranks.list[n + 1], front = sim.ranks.list[n - 1], gap = (o?: string) => { const q = o && s.players.get(o); return q ? Math.abs(ahead(t, now, lapAt(t, q))) : 1e9; };
  if (item === "juice") return p.power < 55 && p.drift === 0;
  if (item === "cone") return gap(behind) < 25 && gap(behind) > 6;
  if (item === "tow") return !!front && gap(front) > 22;
  if (item === "toy") return !!front && gap(front) < 90;
  if (item === "bag") return p.bag <= 0 && n < sim.ranks.list.length - 1;
  return n > 0;
}
