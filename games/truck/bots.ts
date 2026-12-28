import { TRAILER, YARD, type Depot, type Dock } from "./country.ts";
import { boxAt, dockAt, tame } from "./drive.ts";
import type { Command, Player, Trailer } from "./schema.ts";
import type { TruckSim } from "./sim.ts";

/** What a bot has in mind. */
export interface Brain {
  /** Seconds until the next idea. */
  next: number;
  goal: "look" | "fetch" | "bring" | "chase";
  /** A trailer to fetch, or somebody to steal from. */
  want: string;
  /** Everybody is a bit different, 0 to 1: how mean, which loads they like, and where on the road they drive. */
  taste: number; lane: number;
  /** Parking: which bay, and what it is doing there. */
  bay: number; park: "come" | "pass" | "back" | "out"; way: number; turn: number; time: number; tries: number;
  tap: number; clock: number; /** Seconds without getting anywhere, and of trying it the other way. */ jam: number; flip: number; angry: string; rage: number; bored: Map<string, number>;
}
export const newBrain = (): Brain => ({ next: 0, goal: "look", want: "", taste: -1, lane: 0, bay: 0, park: "come", way: 1, turn: 1, time: 0, tries: 0, tap: 0, clock: 0, jam: 0, flip: 0, angry: "", rage: 0, bored: new Map() });
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Plays for somebody: one input for this step. */
export function botThink(sim: TruckSim, id: string, p: Player, b: Brain, dt: number): Command {
  const s = sim.state, B = sim.content.bots[s.botLevel] ?? Object.values(sim.content.bots)[0], cmd: Command = { steer: 0, gas: 0, boost: false, hook: false, honk: false, pick: 0 };
  if (b.taste < 0) { b.taste = sim.rng(); b.lane = 0.3 + sim.rng() * 0.35; b.clock = sim.rng() * 50; }
  if (sim.stage === "rest") { if (s.clock < 6 * b.taste + 1 && !p.picked && s.shop.length) cmd.pick = 1 + Math.floor(b.taste * 97) % s.shop.length; return cmd; }
  if (sim.frozen) return cmd;
  b.clock += dt; b.tap = Math.max(0, b.tap - dt); b.rage = Math.max(0, b.rage - dt); b.time += dt;
  // Buttons are pressed for a moment, and not twice in a row.
  const press = (k: "hook" | "honk", every = 0.35) => { if (b.tap <= 0) { cmd[k] = true; b.tap = every; } };
  const own = sim.trailerOf(p);
  if (own && b.goal !== "bring") { b.goal = "bring"; b.park = "come"; b.tries = 0; b.time = 0; b.next = 0; }
  if (!own && b.goal === "bring") { b.goal = "look"; b.next = 0; }
  if ((b.next -= dt) <= 0) { b.next = B.think * (0.7 + sim.rng() * 0.6); decide(sim, id, p, b, B.mean); }

  if (p.stun > 0) return cmd;
  if (own) bring(sim, p, b, own, cmd, B.skill, B.speed, dt);
  else if (b.goal === "fetch") {
    const t = s.trailers.get(b.want);
    if (t) {
      if (p.can === "hitch" && p.what === b.want && b.time > 0.9 - 0.7 * B.skill && p.v < 9 + 6 * B.skill) press("hook");
      const d = sim.country.depots[t.home], near = Math.hypot(t.x - p.x, t.y - p.y);
      // Past the nose of it, on the side where the road is.
      if (t.stand < 0 && near < 90) head(sim, p, cmd, { x: t.x + Math.cos(t.a) * 5, y: t.y + Math.sin(t.a) * 5 }, near < 25 ? 11 : 22, B.speed);
      else if (near < 62) { const c = Math.cos(d.a), sn = Math.sin(d.a), v = (t.y - p.y) * c - (t.x - p.x) * sn, q = sim.country.out(d, 4, clamp(vOf(d, t) - Math.sign(v) * -2, -30, 30)); head(sim, p, cmd, q, near < 26 ? 12 : 20, B.speed); }
      else road(sim, p, b, t.stand < 0 ? sim.nearestYard(t.x, t.y).n : t.home, cmd, B.skill, B.speed, 1);
    }
  } else if (b.goal === "chase") {
    const q = s.players.get(b.want);
    if (q) {
      const far = Math.hypot(q.x - p.x, q.y - p.y);
      if (p.can === "steal" && p.what === b.want && p.tug <= 0) press("hook", 0.5);
      const side = Math.sign((p.y - q.y) * Math.cos(q.dir) - (p.x - q.x) * Math.sin(q.dir)) || 1;
      if (far < 45) { // Next to the back of the cab, at the same speed.
        const ahead = (q.x - p.x) * Math.cos(q.dir) + (q.y - p.y) * Math.sin(q.dir), lead = q.v * 0.45 + 7, to = { x: q.x + Math.cos(q.dir) * lead - Math.sin(q.dir) * side * 3.7, y: q.y + Math.sin(q.dir) * lead + Math.cos(q.dir) * side * 3.7 };
        head(sim, p, cmd, to, far < 16 ? Math.max(5, q.v + ahead * 1.3) : 45, 1); cmd.boost = far > 14 && p.tank > 0.3; }
      else road(sim, p, b, sim.nearestYard(q.x, q.y).n, cmd, B.skill, B.speed, 1);
    }
  }
  // Not getting anywhere: the other way for a moment, like everybody does.
  b.jam = Math.abs(cmd.gas) > 0.3 && Math.abs(p.v) < 0.8 ? b.jam + dt : 0;
  if (b.jam > 0.55) { b.jam = 0; b.flip = b.flip > 0 ? 0 : 0.9; b.turn = cmd.gas > 0 ? -1 : 1; }
  if (b.flip > 0) { b.flip -= dt; cmd.gas = b.turn; cmd.steer = -cmd.steer; cmd.boost = false; }
  // A hand that shakes.
  if (cmd.gas > 0) cmd.steer = clamp(cmd.steer + Math.sin(b.clock * 2.3 + b.taste * 9) * 0.22 * (1 - B.skill), -1, 1);
  // Fun with the horn: next to a giraffe, or behind somebody slow.
  if (p.honkCd <= 0 && sim.rng() < dt * B.mean * 0.9) for (const [k, q] of sim.people()) if (k !== id && Math.hypot(q.x - p.x, q.y - p.y) < 17 && sim.loadDef(q.tow).trick === "sleeps" && q.tow && own?.kind !== q.tow) { press("honk"); break; }
  if (p.thief && sim.rng() < dt * 5 * B.skill) cmd.boost = true;
  return cmd;
}
/** Where along the front of a yard something is. */
const vOf = (d: Depot, t: { x: number; y: number }) => (t.y - d.y) * Math.cos(d.a) - (t.x - d.x) * Math.sin(d.a);

/** What to do next. */
function decide(sim: TruckSim, id: string, p: Player, b: Brain, mean: number): void {
  if (sim.trailerOf(p)) return;
  const s = sim.state;
  for (const [k, until] of b.bored) if (until < sim.now) b.bored.delete(k);
  // Somebody took it: that is personal.
  const m = sim.meta.get(id)!;
  if (b.rage <= 0) b.angry = "";
  let best = -1, goal: Brain["goal"] = "look", want = "";
  for (const [k, t] of s.trailers) {
    if (b.bored.has(k)) continue;
    const far = Math.hypot(t.x - p.x, t.y - p.y), worth = t.pay * t.left;
    if (t.by) {
      const q = s.players.get(t.by);
      if (!q || q === p || t.by === id) continue;
      const left = Math.hypot(sim.country.depots[t.to].x - q.x, sim.country.depots[t.to].y - q.y), gold = k === s.gold;
      if (q.safe > 3 || far > (gold ? 260 : 60 + mean * 70) || (left < 70 && !gold)) continue;
      const score = worth * (0.55 + mean * 1.5 + (b.angry === t.by ? 0.8 : 0)) / (9 + far / 7 + left / 20) * (0.6 + b.taste * 0.7);
      if (score > best) { best = score; goal = "chase"; want = t.by; }
    } else {
      const crowd = [...sim.people()].filter(([o, q]) => o !== id && !q.trailer && sim.meta.get(o)!.brain.want === k).length, way = sim.country.between(t.home, t.to), score = worth / (5 + far / 20 + way / 19 + 9 + crowd * 9) * (0.85 + 0.3 * ((b.taste * 31 + t.kind.length * 0.37) % 1)) * (b.want === k ? 1.15 : 1);
      if (score > best) { best = score; goal = "fetch"; want = k; }
    }
  }
  if (goal !== b.goal || want !== b.want) { b.time = 0; b.goal = goal; b.want = want; }
  // Enough of this one.
  if (b.time > (b.goal === "chase" ? 11 : 30)) { b.bored.set(b.goal === "chase" ? s.players.get(b.want)?.trailer ?? "" : b.want, sim.now + 14); b.time = 0; }
  void m;
}

/** Steers for a point. */
function head(sim: TruckSim, p: Player, cmd: Command, to: { x: number; y: number }, fast: number, dare: number): number {
  const a = tame(Math.atan2(to.y - p.y, to.x - p.x) - p.dir), sharp = Math.abs(a);
  if (sharp > 2.2 && Math.hypot(to.x - p.x, to.y - p.y) < 14 && !p.tow) { cmd.gas = -1; cmd.steer = -Math.sign(a); return a; }
  cmd.steer = clamp(a * 2.1, -1, 1);
  const want = Math.min(fast * dare, sharp > 0.9 ? 8 : sharp > 0.45 ? 13 : 99);
  cmd.gas = p.v > want + 2.5 ? -0.8 : p.v > want ? 0 : 1;
  void sim;
  return a;
}
/** Follows the road to a yard, and brakes for bends. Returns how far it still is. */
function road(sim: TruckSim, p: Player, b: Brain, depot: number, cmd: Command, skill: number, dare: number, care: number): number {
  const C = sim.country, g = C.nearest(p.x, p.y), lane = C.roads[g.road].half * b.lane, look = 9 + Math.max(0, p.v) * 0.55, to = C.guide(p.x, p.y, p.dir, depot, look, lane);
  let limit = 60;
  let last = Math.atan2(to.dy, to.dx);
  for (const ahead of [16, 30, 46, 64]) {
    const q = C.guide(p.x, p.y, p.dir, depot, look + ahead, lane), a = Math.atan2(q.dy, q.dx), bend = Math.abs(tame(a - last)) / 16;
    last = a;
    const safe = Math.sqrt((sim.rules.grip * 0.72 * care * (sim.state.weather === "storm" ? 0.75 : 1)) / Math.max(0.004, bend));
    // Brakes work over a distance.
    limit = Math.min(limit, Math.sqrt(safe * safe + 2 * 7 * Math.max(0, ahead - 10) * (0.5 + skill * 0.4)));
  }
  head(sim, p, cmd, to, limit, dare);
  if (cmd.gas > 0 && p.v < limit - 7 && Math.abs(cmd.steer) < 0.3 && p.tank > 0.55 - skill * 0.25) cmd.boost = p.v > 8 && care > 0.8;
  return to.left;
}

function bring(sim: TruckSim, p: Player, b: Brain, t: Trailer, cmd: Command, skill: number, dare: number, dt: number): void {
  const C = sim.country, d = C.depots[t.to], K = sim.loadDef(t.kind), nerve = 1 + (1 - skill) * 0.55 * Math.sin(b.clock * 0.3 + b.taste * 9),
    // How fast through a bend with this. Who is not so good is too careful one time, and forgets what is in the back the next time.
    care = nerve * (K.moves === "side" || K.trick === "sleeps" ? 0.64 + 0.08 * skill : K.brakes < 0.5 ? 0.62 : 0.8 + 0.12 * skill);
  const at = { u: (p.x - d.x) * Math.cos(d.a) + (p.y - d.y) * Math.sin(d.a), v: vOf(d, p) }, close = Math.abs(at.u) < YARD.deep / 2 + 14 && Math.abs(at.v) < YARD.wide / 2 + 16;
  if (b.park === "come") {
    const left = road(sim, p, b, t.to, cmd, skill, dare, care);
    if (left < 70 || close) { const most = K.brakes < 0.5 ? 9 : 13; if (p.v > most) { cmd.gas = -1; cmd.boost = false; } }
    if (close && (at.u < YARD.deep / 2 + 9)) {
      b.park = "pass"; b.time = 0;
      b.way = -Math.sin(p.dir - d.a) < 0 ? 1 : -1;
      // The bay that is easiest from this side, unless somebody is there already.
      const list = b.way > 0 ? [0, 1, 2] : [2, 1, 0], free = list.filter((n) => !sim.people().some(([, q]) => q !== p && q.dock === n && sim.trailerOf(q)?.to === t.to));
      b.bay = free[Math.floor(b.taste * 1.99) % Math.max(1, free.length)] ?? list[0];
    }
    return;
  }
  const dock = d.docks[b.bay], v0 = vOf(d, dock), rear = boxAt(p, -TRAILER.axle), fold = tame(p.dir - p.tail);
  if (b.park === "pass") {
    // Past the bay, along the front of the building, and a bit away from it.
    const stop = v0 + b.way * 13, to = C.out(d, 7, stop + b.way * 6), along = (stop - at.v) * b.way;
    head(sim, p, cmd, to, along < 14 ? 7 : 11, 1);
    if (along < 1 || b.time > 9) { b.park = "back"; b.time = 0; }
    return;
  }
  if (b.park === "back") {
    const x = rear.x - dock.x, y = rear.y - dock.y, c = Math.cos(dock.a), s = Math.sin(dock.a), deep = x * c + y * s, side = y * c - x * s, turn = tame(p.tail - dock.a);
    // Steers the tail towards the middle line of the bay.
    const look = 5 + Math.min(5, deep * 0.25), tx = dock.x + c * Math.max(-3, deep - look), ty = dock.y + s * Math.max(-3, deep - look), want = tame(Math.atan2(ty - rear.y, tx - rear.x) - p.tail - Math.PI);
    cmd.steer = clamp(-want * 2.6 + Math.sin(b.clock * 1.7 + b.taste * 20) * 0.9 * (1 - skill), -1, 1);
    const slow = 4 + 4.5 * skill;
    cmd.gas = -p.v > slow ? 0 : -1;
    // This will not fit.
    const bad = deep < 8 && (Math.abs(side) > 2.6 - deep * 0.05 || Math.abs(turn) > 0.55);
    if ((bad && b.tries < 3) || Math.abs(fold) > 1.2 && b.time > 2.5 || b.time > 11) { b.park = "out"; b.time = 0; b.tries++; }
    if (b.tries >= 3 && p.can === "dump" && (bad || b.time > 7)) { cmd.hook = b.tap <= 0; b.tap = 0.4; }
    // Some just can't be bothered.
    if (skill < 0.4 && b.tries >= 1 && b.taste < 0.35 && p.can === "dump") { cmd.hook = b.tap <= 0; b.tap = 0.4; }
    return;
  }
  // Out again, straight in front of the bay.
  const to = C.out(d, 26, v0);
  head(sim, p, cmd, to, 9, 1);
  if (at.u > 8 || b.time > 3) { b.park = "back"; b.time = 0; }
  void dt; void dockAt;
}
export type { Dock };
