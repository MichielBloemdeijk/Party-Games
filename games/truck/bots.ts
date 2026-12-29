import { TRAILER, YARD, type Depot, type Dock } from "./country.ts";
import { boxAt, tame } from "./drive.ts";
import type { Command, Player, Trailer } from "./schema.ts";
import type { TruckSim } from "./sim.ts";
import type { LoadDef } from "./spec.ts";

/** What a bot has in mind. */
export interface Brain {
  /** Seconds until the next idea. */
  next: number;
  goal: "look" | "fetch" | "bring" | "chase";
  /** A trailer to fetch, or somebody to steal from. */
  want: string;
  /** Everybody is a bit different, 0 to 1: which loads they like, and where on the road they drive. */
  taste: number; lane: number;
  /** What kind of driver this is. */
  who: Kind;
  /** Parking: which bay, and what it is doing there. */
  /** Seconds of holding the button to leave it in the yard. */ dump: number;
  bay: number; park: "come" | "pass" | "back" | "out"; way: number; turn: number; time: number; tries: number;
  tap: number; clock: number; /** Seconds without getting anywhere, and of trying it the other way. */ jam: number; flip: number; scared: number; bored: Map<string, number>;
}
/** Kinds of drivers: how much more they steal and hoot, how fast they dare to go, and how often they stop for somebody. */
const KINDS = {
  hauler: { steal: 0.8, hoot: 0.6, dare: 1, stop: 0.8 }, thief: { steal: 2.2, hoot: 0.8, dare: 1.02, stop: 0.1 }, racer: { steal: 0.8, hoot: 0.8, dare: 1.06, stop: 0.1 },
  joker: { steal: 1.2, hoot: 4, dare: 0.98, stop: 0.5 }, careful: { steal: 0.3, hoot: 0.3, dare: 0.95, stop: 1 },
} as const;
type Kind = keyof typeof KINDS;
export const newBrain = (): Brain => ({ next: 0, goal: "look", want: "", taste: -1, lane: 0, who: "hauler", dump: 0, bay: 0, park: "come", way: 1, turn: 1, time: 0, tries: 0, tap: 0, clock: 0, jam: 0, flip: 0, scared: 0, bored: new Map() });
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Plays for somebody: one input for this step. */
export function botThink(sim: TruckSim, id: string, p: Player, b: Brain, dt: number): Command {
  const s = sim.state, B = sim.content.bots[s.botLevel] ?? Object.values(sim.content.bots)[0], cmd: Command = { steer: 0, gas: 0, boost: false, hook: false, honk: false, pick: 0 };
  if (b.taste < 0) { b.taste = sim.rng(); b.lane = 0.3 + sim.rng() * 0.35; b.clock = sim.rng() * 50; b.who = (Object.keys(KINDS) as Kind[])[Math.floor(sim.rng() * 5)]; }
  const kind = KINDS[b.who], dare = B.speed * kind.dare;
  if (sim.stage === "rest") { if (s.clock < 6 * b.taste + 1 && !p.picked && s.shop.length) cmd.pick = 1 + Math.floor(b.taste * 97 + s.shift) % s.shop.length; return cmd; }
  if (sim.frozen) return cmd;
  b.clock += dt; b.tap = Math.max(0, b.tap - dt); b.time += dt;
  // Buttons are pressed for a moment, and not twice in a row.
  const press = (k: "hook" | "honk", every = 0.35) => { if (b.tap <= 0) { cmd[k] = true; b.tap = every; } };
  const own = sim.trailerOf(p);
  if (own && b.goal !== "bring") { b.goal = "bring"; b.park = "come"; b.tries = 0; b.time = 0; b.next = 0; }
  if (!own && b.goal === "bring") { b.goal = "look"; b.next = 0; }
  if ((b.next -= dt) <= 0) { b.next = B.think * (0.7 + sim.rng() * 0.6); decide(sim, id, p, b, B.mean * kind.steal, B.skill); }

  if (p.stun > 0) return cmd;
  if (!own) b.dump = 0;
  if (own && b.dump > 0) { cmd.hook = p.can === "dump"; if (cmd.hook || p.v > -0.4) b.dump -= dt; return cmd; }
  if (own) bring(sim, p, b, own, cmd, B.skill, dare);
  else if (b.goal === "fetch") {
    const t = s.trailers.get(b.want);
    if (t) {
      if (p.can === "hitch" && p.what === b.want && b.time > 0.9 - 0.7 * B.skill && p.v < 9 + 6 * B.skill) press("hook");
      const d = sim.country.depots[t.home], near = Math.hypot(t.x - p.x, t.y - p.y);
      // Past the nose of it, on the side where the road is.
      if (t.stand < 0 && near < 90) head(p, cmd, { x: t.x + Math.cos(t.a) * 5, y: t.y + Math.sin(t.a) * 5 }, near < 25 ? 11 : 22, dare);
      else if (near < 62) { const c = Math.cos(d.a), sn = Math.sin(d.a), v = (t.y - p.y) * c - (t.x - p.x) * sn, q = sim.country.out(d, 4, clamp(vOf(d, t) - Math.sign(v) * -2, -30, 30)); head(p, cmd, q, near < 26 ? 12 : 20, dare); }
      else road(sim, p, b, t.stand < 0 ? sim.nearestYard(t.x, t.y).n : t.home, cmd, B.skill, dare, 1);
    }
  } else if (b.goal === "chase") {
    const q = s.players.get(b.want);
    if (q) {
      const far = Math.hypot(q.x - p.x, q.y - p.y);
      if (p.can === "steal" && p.what === b.want && p.tug <= 0) press("hook", 0.5);
      const side = Math.sign((p.y - q.y) * Math.cos(q.dir) - (p.x - q.x) * Math.sin(q.dir)) || 1;
      if (far < 45) { // Next to the back of the cab, at the same speed.
        const c = Math.cos(q.dir), n = Math.sin(q.dir), ahead = (q.x - p.x) * c + (q.y - p.y) * n, with_ = Math.cos(p.dir - q.dir) > 0.3,
          // First to the side of the trailer, then along it.
          from = Math.min(0, -ahead) + 9 + p.v * 0.4, off = side * (ahead > 3 ? 4.6 : 3.6), to = with_ ? { x: q.x + c * from - n * off, y: q.y + n * from + c * off } : { x: q.x + c * 14 - n * off, y: q.y + n * 14 + c * off };
        head(p, cmd, to, with_ ? Math.max(6, q.v + clamp(ahead * 1.1, -8, 14)) : 14, 1); cmd.boost = with_ && p.tank > 0.15 && (p.tug > 0 ? q.burn && B.skill > 0.4 : ahead > 7 && Math.abs(cmd.steer) < 0.5 && p.tank > 0.5); }
      else road(sim, p, b, sim.nearestYard(q.x, q.y).n, cmd, B.skill, dare, 1);
    }
  }
  // Not getting anywhere: the other way for a moment, like everybody does.
  b.jam = Math.abs(cmd.gas) > 0.3 && Math.abs(p.v) < 0.8 ? b.jam + dt : 0;
  if (b.jam > 0.55) { b.jam = 0; b.flip = b.flip > 0 ? 0 : 0.9; b.turn = cmd.gas > 0 ? -1 : 1; }
  if (b.flip > 0) { b.flip -= dt; cmd.gas = b.turn; cmd.steer = -cmd.steer; cmd.boost = false; }
  // A goose at the wheel.
  if (p.goose > 0 && B.skill > 0.4 && b.clock % 5 < 1.6 && p.v > 4) cmd.steer = clamp(cmd.steer + Math.sin(b.clock * 14) * 0.9, -1, 1);
  // A hand that shakes.
  if (cmd.gas > 0) cmd.steer = clamp(cmd.steer + Math.sin(b.clock * 2.3 + b.taste * 9) * 0.22 * (1 - B.skill), -1, 1);
  onTheWay(sim, id, p, b, own, cmd, B.skill, kind.stop);
  // Fun with the horn: next to a giraffe.
  if (p.honkCd <= 0 && sim.rng() < dt * B.mean * kind.hoot * 0.9) for (const [k, q] of sim.people()) if (k !== id && Math.hypot(q.x - p.x, q.y - p.y) < 17 && sim.loadDef(q.tow).trick === "sleeps" && q.tow && own?.kind !== q.tow) { press("honk"); break; }
  // A thief: boost, push, or blow the horn.
  if (p.thief && (b.scared += dt) > 1.35 - 0.85 * B.skill) { cmd.boost = true; if (sim.content.gear[p.gear]?.horn) cmd.honk = true; const q = s.players.get(p.thief); if (q && B.skill > 0.5 && p.v > 8) cmd.steer = clamp(cmd.steer + Math.sign((q.y - p.y) * Math.cos(p.dir) - (q.x - p.x) * Math.sin(p.dir)) * 0.35, -1, 1); }
  if (!p.thief) b.scared = 0;
  return cmd;
}
/** Where along the front of a yard something is. */
const vOf = (d: Depot, t: { x: number; y: number }) => (t.y - d.y) * Math.cos(d.a) - (t.x - d.x) * Math.sin(d.a);

/** Geese on the road, somebody with a thumb up, and a camera that wants to see something. */
function onTheWay(sim: TruckSim, id: string, p: Player, b: Brain, own: Trailer | undefined, cmd: Command, skill: number, stop: number): void {
  const s = sim.state, c = Math.cos(p.dir), n = Math.sin(p.dir), K = own && sim.loadDef(own.kind), seen = (o: { x: number; y: number }, far: number, wide: number) => { const dx = o.x - p.x, dy = o.y - p.y, a = dx * c + dy * n; return a > 0 && a < far && Math.abs(dy * c - dx * n) < wide ? a : 0; };
  if (p.v < 6 || p.dock >= 0) return;
  for (const g of s.geese.values()) {
    const far = g.fly > 0 ? 0 : seen(g, 22 + 22 * skill, 11);
    if (!far) continue;
    // Whoever has a giraffe waits, and the others hoot. Some are too late for both.
    if (K?.trick === "sleeps") { if (p.v > Math.max(3.5, far * 0.55)) { cmd.gas = -0.8; cmd.boost = false; } }
    else if (far < 34 && p.honkCd <= 0 && (b.taste * 13 + far * 0.1) % 1 < 0.35 + 0.6 * skill) cmd.honk = true;
  }
  if (!p.guest && b.goal !== "chase" && !(K && K.brakes < 0.5)) for (const [k, h] of s.hikers) {
    const far = seen(h, 48, 13);
    if (far && (b.taste * 7 + k.length * 0.31 + h.look * 0.17) % 1 < stop && p.v > 7.5 && far < (p.v * p.v - 56) / 18 + 9) { cmd.gas = -1; cmd.boost = false; }
  }
  if (!K || K.moves === "no") for (const q of s.cams) if (q.by !== id && q.best < 130 && p.tank > 0.25 && p.v > 14 && Math.abs(cmd.steer) < 0.25 && seen(q, 60, 16)) cmd.boost = true;
}

/** What to do next. Good drivers see what a load really pays per second, and the others only look at the closest signs. */
function decide(sim: TruckSim, id: string, p: Player, b: Brain, mean: number, skill: number): void {
  if (sim.trailerOf(p)) return;
  const s = sim.state, C = sim.country, reach: number[] = [], drive = (d: number) => (reach[d] ??= Math.hypot(C.depots[d].x - p.x, C.depots[d].y - p.y) < 50 ? 0 : C.guide(p.x, p.y, p.dir, d, 1).left);
  for (const [k, until] of b.bored) if (until < sim.now) b.bored.delete(k);
  let best = -1, goal: Brain["goal"] = "look", want = "";
  // Nobody robs whoever is last when somebody in front has something too.
  const list = sim.ranking(), rich = (k: string) => 1.3 - 0.8 * (list.findIndex(([o]) => o === k) / Math.max(1, list.length - 1));
  for (const [k, t] of s.trailers) {
    if (b.bored.has(k)) continue;
    const far = Math.hypot(t.x - p.x, t.y - p.y), gold = k === s.gold, K = sim.loadDef(t.kind), wild = (K.trick === "sleeps" ? 0.35 : K.spill * 2 + K.fragile) * (s.weather === "storm" ? 1.3 : 1), good = Math.max(0, skill - 0.5) * 2,
      // Good drivers know what is usually left of it, and what a parking brings.
      worth = t.pay * t.left * (t.rush > 12 ? 1 + (sim.rules.orderPay - 1) * (0.4 + 0.6 * skill) : 1) * (1 - good * wild * 0.6) * (K.trick === "sleeps" && !t.woke ? 1 + 0.4 * good : 1);
    if (t.by) {
      const q = s.players.get(t.by);
      if (!q || q === p) continue;
      const left = Math.hypot(C.depots[t.to].x - q.x, C.depots[t.to].y - q.y), back = sim.meta.get(id)!.grudge === t.by && sim.now < sim.meta.get(id)!.grudgeTill;
      if ((q.safe > 3 && !back) || far > (gold ? 400 : back ? 140 : 90 + mean * 90) || (left < 90 && !gold)) continue;
      // Once it is yours it is worth more, and the nearest yard takes it.
      const after = sim.rules.fence && !gold ? Math.min(...sim.jobs.open.map((d) => Math.hypot(C.depots[d].x - q.x, C.depots[d].y - q.y))) * 1.3 : left;
      const score = worth * (1 + sim.rules.stealPay + sim.rules.stealCash) * (1.25 + mean * 0.9 + (back || gold ? 0.35 : 0)) * (back || gold ? 1 : rich(t.by)) / (10 + far / 5 + after / 19 + 13);
      if (score > best) { best = score; goal = "chase"; want = t.by; }
    } else {
      const crowd = sim.people().filter(([o, q]) => o !== id && !q.trailer && sim.meta.get(o)!.brain.want === k).length, luck = Math.sin(b.taste * 97 + t.x * 1.3 + t.to * 2.1),
        time = (t.stand < 0 ? far * 1.2 : drive(t.home) + Math.min(far, 40)) / 21 + (t.stand < 0 ? 40 : C.between(t.home, t.to) / 19) + 13 + crowd * 8, score = worth / time * (time > s.clock - 3 ? 1 - 0.85 * skill : 1) * (1 + luck * 0.5 * (1 - skill)) * (b.want === k ? 1.15 : 1);
      if (score > best) { best = score; goal = "fetch"; want = k; }
    }
  }
  if (goal !== b.goal || want !== b.want) { b.time = 0; b.goal = goal; b.want = want; }
  // Enough of this one.
  if (b.time > (b.goal === "chase" ? 11 : 45)) { b.bored.set(b.goal === "chase" ? s.players.get(b.want)?.trailer ?? "" : b.want, sim.now + 14); b.time = 0; }
}

/** Steers for a point. */
function head(p: Player, cmd: Command, to: { x: number; y: number }, fast: number, dare: number): number {
  const a = tame(Math.atan2(to.y - p.y, to.x - p.x) - p.dir), sharp = Math.abs(a);
  if (sharp > 2.2 && Math.hypot(to.x - p.x, to.y - p.y) < 14 && !p.tow) { cmd.gas = -1; cmd.steer = -Math.sign(a); return a; }
  cmd.steer = clamp(a * 2.1, -1, 1);
  const want = Math.min(fast * dare, sharp > 0.9 ? 8 : sharp > 0.45 ? 13 : 99);
  cmd.gas = p.v > want + 2.5 ? -0.8 : p.v > want ? 0 : 1;
  return a;
}
/** How hard to brake with this load, 0 to 1. Soup goes over the edge, and a giraffe wakes up. */
const gentle = (K: LoadDef | undefined, skill: number): number => (K?.moves === "long" ? 1 - 0.55 * skill : K?.trick === "sleeps" ? 1 - 0.25 * skill : 1);
/** On which side of the road the next coins are, for whoever sees them and has a load that allows it. */
function coins(sim: TruckSim, p: Player, g: { road: number; s: number }, skill: number): number | null {
  if (skill < 0.4 || Math.abs(p.sway) > 0.5 || p.v < 5) return null;
  const q = sim.country.at(sim.country.roads[g.road], g.s), way = q.dx * Math.cos(p.dir) + q.dy * Math.sin(p.dir) >= 0 ? 1 : -1;
  // Not when somebody comes the other way.
  const x = Math.cos(p.dir), y = Math.sin(p.dir);
  for (const [, o] of sim.people()) if (o !== p) { const dx = o.x - p.x, dy = o.y - p.y, far = dx * x + dy * y; if (far > -10 && far < 70 && Math.abs(dy * x - dx * y) < 12) return null; }
  for (const c of sim.state.coins.values()) { const far = (c.s - g.s) * way; if (c.road === g.road && c.left && far > -8 && far < 34) return c.off * way; }
  return null;
}
/** Follows the road to a yard, and brakes for bends. Returns how far it still is. */
function road(sim: TruckSim, p: Player, b: Brain, depot: number, cmd: Command, skill: number, dare: number, care: number): number {
  const C = sim.country, g = C.nearest(p.x, p.y), lane = coins(sim, p, g, skill) ?? C.roads[g.road].half * b.lane, look = 9 + Math.max(0, p.v) * 0.55, to = C.guide(p.x, p.y, p.dir, depot, look, lane);
  const K = p.tow ? sim.loadDef(p.tow) : undefined, soft = sim.rules.brake * (K?.brakes ?? 1) * gentle(K, skill) * 0.75;
  let limit = 60;
  let last = Math.atan2(to.dy, to.dx);
  for (const ahead of [16, 30, 46, 64]) {
    const q = C.guide(p.x, p.y, p.dir, depot, look + ahead, lane), a = Math.atan2(q.dy, q.dx), bend = Math.abs(tame(a - last)) / 16;
    last = a;
    const safe = Math.sqrt((sim.rules.grip * 0.72 * care * (sim.state.weather === "storm" ? 0.75 : 1)) / Math.max(0.004, bend));
    // Brakes work over a distance, and what is in the back does not like all of them.
    limit = Math.min(limit, Math.sqrt(safe * safe + 2 * soft * Math.max(0, ahead - 10) * (0.5 + skill * 0.4)));
  }
  head(p, cmd, to, limit, dare);
  if (cmd.gas > 0 && p.v < limit - 7 && Math.abs(cmd.steer) < 0.3 && p.tank > 0.55 - skill * 0.25) cmd.boost = p.v > 8 && care > 0.8;
  return to.left;
}

function bring(sim: TruckSim, p: Player, b: Brain, t: Trailer, cmd: Command, skill: number, dare: number): void {
  const K = sim.loadDef(t.kind), nerve = 1 + (1 - skill) * 0.55 * Math.sin(b.clock * 0.3 + b.taste * 9),
    // How fast through a bend with this. Who is not so good is too careful one time, and forgets what is in the back the next time.
    care = nerve * (K.moves === "side" || K.trick === "sleeps" ? 0.6 + 0.1 * skill : K.brakes < 0.5 ? 0.62 + 0.1 * skill : 0.75 + 0.3 * skill);
  drivesHome(sim, p, b, t, cmd, skill, dare, care);
  if (cmd.gas < 0 && p.v > 3) cmd.gas = Math.max(cmd.gas, -gentle(K, skill));
  // What leans over does not like bends, and good hands feel that coming.
  if (p.v > 4 && (K.moves === "side" || K.trick === "sleeps")) {
    const most = 13 / Math.max(0.3, K.reach) * 0.55, lean = Math.min(p.v * p.v * Math.abs(cmd.steer) / sim.rules.turn, sim.rules.grip);
    if (lean > most || Math.abs(p.sway) > 0.7) { cmd.steer *= 1 - skill * 0.55 * (1 - Math.min(1, most / lean)); if (cmd.gas > -0.5 && b.taste * 0.4 < skill) { cmd.gas = lean > most * 1.25 ? -0.5 * skill : 0; cmd.boost = false; } }
  }
}
function drivesHome(sim: TruckSim, p: Player, b: Brain, t: Trailer, cmd: Command, skill: number, dare: number, care: number): void {
  const C = sim.country, d = C.depots[t.to], K = sim.loadDef(t.kind), at = { u: (p.x - d.x) * Math.cos(d.a) + (p.y - d.y) * Math.sin(d.a), v: vOf(d, p) }, close = Math.abs(at.u) < YARD.deep / 2 + 14 && Math.abs(at.v) < YARD.wide / 2 + 16;
  if (b.park === "come") {
    const left = road(sim, p, b, t.to, cmd, skill, dare, care);
    if (left < 70 || close) { const most = left > 40 && !close ? Math.sqrt(144 + 2 * sim.rules.brake * K.brakes * gentle(K, skill) * 0.6 * (left - 40)) : K.brakes < 0.5 ? 9 : 13; if (p.v > most) { cmd.gas = -1; cmd.boost = false; } }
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
    head(p, cmd, to, along < 14 ? 7 : 11, 1);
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
    if (b.tries >= 3 && (bad || b.time > 7)) b.dump = 0.8;
    // Some just can't be bothered.
    if (skill < 0.4 && b.tries >= 1 && b.taste < 0.35) b.dump = 0.8;
    return;
  }
  // Out again, straight in front of the bay.
  const to = C.out(d, 26, v0);
  head(p, cmd, to, 9, 1);
  if (at.u > 8 || b.time > 3) { b.park = "back"; b.time = 0; }
}
export type { Dock };
