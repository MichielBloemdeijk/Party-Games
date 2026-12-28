import { offer } from "./acts.ts";
import { BARRIER, BRIDGE, TITLE, ZONE, bumpsIn, holesIn, parts, rails, within } from "./road.ts";
import { CAR, CROW, FAN, type Player, type Thing } from "./schema.ts";
import type { WalkMeta, WalkSim } from "./sim.ts";

/** What the moments remember during one round. */
export interface Notes {
  last: boolean;
  /** Who pushes the piano in this tick, and which pianos are already there or lost. */
  pushing: Set<string>; piano: Set<string>;
  /** Seconds until the next gust, and how long this one still blows. */
  gust: number; blow: number; from: number;
  chosen: Set<number>; stopped: Set<number>;
  /** Which hole somebody fell over last. */
  holes: Map<string, number>;
  /** When somebody last took a good step. */
  steps: Map<string, number>;
  bitten: Map<string, number>;
  /** What somebody stumbled over last, how long they stand still at the kebab van, and who already had one. */
  bumps: Map<string, string>; queue: Map<string, number>; fed: Set<string>;
  /** Seconds until the next thing that a train does, by train, and how often it still comes. */
  train: Map<string, number>; trains: Map<string, number>;
  /** Seconds left on the back of a bicycle. */
  ride: Map<string, number>;
  /** Already hit by this train. */
  hit: Set<string>;
}
export const notes = (): Notes => ({ last: false, pushing: new Set(), piano: new Set(), gust: 3, blow: 0, from: 1, chosen: new Set(), stopped: new Set(), holes: new Map(), steps: new Map(), bitten: new Map(), bumps: new Map(), queue: new Map(), fed: new Set(), train: new Map(), trains: new Map(), ride: new Map(), hit: new Set() });

/** Puts everything on a part of the road, before anybody can see it. */
function prepare(sim: WalkSim, part: number): void {
  const L = sim.W.part, at = part * L, kind = parts(sim.state.route)[part], n = sim.up().length, rng = sim.rng, half = sim.W.half, any = (u: number) => (rng() * 2 - 1) * (half - 0.7);
  const food = (u: number, count: number, wide = 1) => { for (let i = 0; i < count; i++) sim.put(rng() < 0.6 ? "water" : "food", at + u * L + rng() * 3, any(0) * wide); };
  if (kind === "last") return;
  if (kind === "road") food(0.55, Math.max(1, Math.ceil(n * 0.4)));
  else if (kind === "stop") food(0.5, Math.max(1, Math.round(n * 0.6)));
  else if (kind !== "?") food(part % 2 ? 0.05 : 0.93, 1);
  if (kind === "tunnel") sim.put("lamp", at + (ZONE.tunnel[0] - 0.06) * L, 0.4);
  if (kind === "piano") sim.put("piano", at + ZONE.piano[0] * L + 4, 0);
  if (kind === "cows") for (let i = 0; i < 7; i++) sim.put("cow", at + (ZONE.cows[0] + (ZONE.cows[1] - ZONE.cows[0]) * (i + rng() * 0.6) / 7) * L, any(0), 0, rng() < 0.5 ? Math.PI / 2 : -Math.PI / 2);
  if (kind === "dog") sim.put("dog", at + 0.3 * L, -half - 2);
  if (kind === "rain") sim.put("umbrella", at + (ZONE.rain[0] + 0.05) * L, any(0) * 0.5);
  if (kind === "station") for (let i = 0; i < Math.max(1, Math.ceil(n / 3)); i++) sim.put("coffee", at + 0.5 * L - 4 + (i - (Math.ceil(n / 3) - 1) / 2) * 1.5, half + 1.5);
  if (kind === "kebab") sim.put("van", at + 0.52 * L, half + 1.25, n > 2 ? 2 : 1);
  if (kind === "bike") sim.put("bike", at + 0.24 * L, half - 0.5);
  if (kind === "crossing") sim.put("train", rails(part, sim.W), -110);
  if (kind === "gap") sim.put("gate", at + ZONE.gap[0] * L, 5.1, Math.max(1, Math.floor(n / 4)));
}

/** Everything that happens on the road, once per tick. */
export function run(sim: WalkSim, dt: number): void {
  const s = sim.state, W = sim.W, L = W.part, N = sim.notes, up = sim.up();
  if (!up.length) return;
  const front = Math.max(...up.map(([, p]) => p.x)), kinds = parts(s.route);
  while (sim.made < kinds.length && front > sim.made * L - 75) {
    // A fork must choose first.
    if (kinds[sim.made] === "?") break;
    prepare(sim, sim.made++);
  }
  const now = Math.floor((front + 6) / L);
  if (now > sim.told && now < kinds.length - 1) { sim.told = now; const [a, b] = TITLE[kinds[now]]; if (a && now > 0) sim.news(a, b); }
  choose(sim, up, front);
  weather(sim, up, dt);
  things(sim, up, dt);
  for (const [id, p] of up) underfoot(sim, id, p);
  stop(sim, up);
  N.pushing.clear();
}

/** A fork: the side with the most people on it wins, and the others are sent along. */
function choose(sim: WalkSim, up: [string, Player][], front: number): void {
  const s = sim.state, L = sim.W.part, part = Math.floor(front / L), kinds = [...parts(s.route)], N = sim.notes;
  if (kinds[part] !== "fork" || N.chosen.has(part) || front < (part + ZONE.fork[1]) * L) return;
  N.chosen.add(part);
  const left = up.filter(([, p]) => p.y < 0).length, right = up.length - left, lead = up.find(([, p]) => p.x === front)![1], goes = left === right ? (lead.y < 0 ? 0 : 1) : left > right ? 0 : 1, next = sim.offered(part)[goes];
  kinds[part + 1] = next;
  s.route = kinds.join(",");
  sim.news(TITLE[next][0], `${Math.max(left, right)} against ${Math.min(left, right)}: that is where we go`);
  sim.do("gate", "", lead.x, 0, "", goes);
}

function weather(sim: WalkSim, up: [string, Player][], dt: number): void {
  const s = sim.state, N = sim.notes, wet = up.filter(([, p]) => within(sim.spotOf(p.x), "storm", sim.W));
  if (!wet.length) { s.wind = 0; s.gust = 0; N.blow = 0; N.gust = 3; return; }
  if (N.blow > 0) {
    N.blow -= dt;
    s.wind = N.from * Math.min(1, N.blow * 3, (1.7 - N.blow) * 3);
    // Arm in arm, or with somebody between you and the wind, it only gets half of you.
    for (const [id, p] of wet) if (p.arm || wet.some(([i, q]) => i !== id && (p.y - q.y) * N.from > 0.3 && Math.abs(q.x - p.x) < 1.3 && Math.abs(q.y - p.y) < 2.2)) { p.vy -= s.wind * 2.5 * dt; p.tilt -= s.wind * 0.85 * dt; }
    if (N.blow <= 0) { s.wind = 0; N.gust = 3.2 + sim.rng() * 2.6; }
    return;
  }
  if (N.gust > 2 && N.gust - dt <= 2) N.from = sim.rng() < 0.5 ? -1 : 1;
  N.gust -= dt;
  s.gust = N.gust < 2 ? Math.max(0.01, N.gust) * N.from : 0;
  if (N.gust <= 0) { N.blow = 1.7; s.gust = 0; }
}

/** Bridges, holes and whatever lies on the road. */
function underfoot(sim: WalkSim, id: string, p: Player): void {
  const s = sim.state, W = sim.W, at = sim.spotOf(p.x), N = sim.notes;
  if (p.by) return;
  if (within(at, "bridge", W) && Math.abs(p.y) > BRIDGE + 0.25 && p.z < 0.4) {
    sim.do("splash", id, p.x, p.y);
    if (p.arm && sim.rng() < 0.5) { const q = s.players.get(p.arm)!; q.vy += Math.sign(p.y) * 3; q.tilt += Math.sign(p.y) * 0.4; }
    sim.fall(id, 0, -2.5, W.down * 1.25);
    // Climbing out on the same side of the river, a bit further back.
    p.y = Math.sign(p.y) * 0.4; p.x -= 3; p.vy = 0; p.vx = Math.min(0, p.vx); p.tilt = 0; p.legs = Math.max(0, p.legs - 6);
    return;
  }
  if (within(at, "tunnel", W) && p.down <= 0) {
    const list = holesIn(s.seed, at.part, W), i = list.findIndex((h) => Math.abs(h.x - p.x) < h.r && Math.abs(h.y - p.y) < h.r), key = at.part * 100 + i;
    if (i >= 0 && N.holes.get(id) !== key && p.z < 0.3) {
      N.holes.set(id, key);
      p.tilt += (p.y >= list[i].y ? 1 : -1) * (0.6 + sim.rng() * 0.4); p.v *= 0.5; p.legs = Math.max(0, p.legs - 3);
      sim.do("hole", id, p.x, p.y);
    }
  }
  if (p.down <= 0 && p.z < 0.3 && at.part >= 0) for (const b of bumpsIn(s.seed, at.part, W, at.kind)) {
    if (Math.abs(b.x - p.x) > 0.5 || Math.abs(b.y - p.y) > 0.62) continue;
    const key = b.x.toFixed(1);
    if (N.bumps.get(id) === key || p.v < W.pace * 0.4) continue;
    N.bumps.set(id, key);
    p.tilt += (p.y >= b.y ? 1 : -1) * W.stumble * (0.75 + sim.rng() * 0.5); p.v *= 0.6; p.legs = Math.max(0, p.legs - 1.5);
    sim.do("stumble", id, p.x, p.y);
  }
  for (const [i, t] of s.things) {
    if (t.kind === "coffee") {
      if (Math.abs(t.x - p.x) > 0.85 || Math.abs(t.y - p.y) > 0.9 || p.down > 0) continue;
      s.things.delete(i);
      p.legs = Math.min(100, p.legs + W.coffee); p.groove = 5; p.missed = -W.beat * 4;
      sim.do("coffee", id, p.x, p.y);
      continue;
    }
    if (t.kind !== "water" && t.kind !== "food" && t.kind !== "peel") continue;
    if (Math.abs(t.x - p.x) > 0.8 || Math.abs(t.y - p.y) > 0.75 || p.z > 0.8) continue;
    if (t.kind === "peel") {
      if (p.down > 0 || p.safe > 0) continue;
      s.things.delete(i);
      sim.do("slip", id, p.x, p.y);
      const by = s.players.get(t.owner);
      if (by && !by.alive) by.tickets++;
      sim.fall(id, sim.rng() < 0.5 ? -1 : 1, 2.5);
    } else if (p.down <= 0 && p.bag.length < W.bag) {
      s.things.delete(i);
      p.bag += t.kind[0];
      const by = s.players.get(t.owner);
      if (by && !by.alive) sim.helped(t.owner);
      sim.do("take", id, p.x, p.y, "", t.kind === "water" ? 0 : 1);
    }
  }
}

function things(sim: WalkSim, up: [string, Player][], dt: number): void {
  const s = sim.state, W = sim.W, N = sim.notes;
  for (const p of s.players.values()) p.slow = 1;
  rain(sim, up, dt);
  for (const [id, t] of [...s.things]) {
    if (t.kind === "piano") { piano(sim, id, t, dt); continue; }
    if (t.kind === "dog") { dog(sim, id, t, up, dt); continue; }
    if (t.kind === "cow") {
      // From one side to the other, and back.
      const way = Math.sin(t.a) > 0 ? 1 : -1, slow = 0.5 + 0.35 * Math.sin(sim.clock * 0.6 + t.x);
      t.y += way * Math.max(0, slow) * dt;
      if (t.y * way > W.half - 0.3) t.a = -t.a;
      if (up.some(([, p]) => Math.hypot(p.x - t.x, p.y - t.y) < 1.5) && sim.rng() < dt * 0.5) sim.do("moo", "", t.x, t.y);
    }
    if (t.kind === "train") { train(sim, id, t, up, dt); continue; }
    if (t.kind === "van") van(sim, id, t, up, dt);
    if (t.kind === "bike") bike(sim, id, t, dt);
    if (t.kind === "umbrella") {
      const o = s.players.get(t.owner);
      if (o && o.hold !== id) t.owner = "";
      if (o && sim.spotOf(o.x).kind !== "rain" && o.x > t.x - 2) { const by = t.owner; o.hold = ""; o.load = 0; s.things.delete(id); sim.thank(by, "umbrella", 5); continue; }
    }
    if (t.kind === "lamp") {
      const o = s.players.get(t.owner);
      if (o && o.hold !== id) t.owner = "";
      // Out of the tunnel nobody needs it any more.
      if (o && sim.spotOf(o.x).kind !== "tunnel" && sim.spotOf(t.x).kind !== "tunnel") { const by = t.owner; o.hold = ""; o.load = 0; s.things.delete(id); sim.thank(by, "lamp", 5); continue; }
    }
    if (t.x < s.bus - 6) { const o = s.players.get(t.owner); if (o?.hold === id) { o.hold = ""; o.load = 0; } s.things.delete(id); }
  }
}

/** Rain takes a bit of everybody who is not under the umbrella. */
function rain(sim: WalkSim, up: [string, Player][], dt: number): void {
  const wet = up.filter(([, p]) => within(sim.spotOf(p.x), "rain", sim.W));
  if (!wet.length) return;
  const over = [...sim.state.things.values()].filter((t) => t.kind === "umbrella" && t.owner);
  for (const [, p] of wet) if (!over.some((t) => Math.hypot(t.x - p.x, t.y - p.y) < sim.W.dry)) p.legs = Math.max(0, p.legs - sim.W.wet * dt);
}

/** Bells, then barriers, then a train. The bus waits as well, so whoever is in time wins twenty metres, and whoever is not gets a rest. */
function train(sim: WalkSim, id: string, t: Thing, up: [string, Player][], dt: number): void {
  const s = sim.state, W = sim.W, N = sim.notes, front = Math.max(...up.map(([, p]) => p.x)), rear = Math.min(...up.map(([, p]) => p.x));
  const left = (N.train.get(id) ?? 0) - dt; N.train.set(id, left);
  if (t.n === 0) {
    const times = N.trains.get(id) ?? 0, before = up.filter(([, p]) => p.x < t.x - BARRIER);
    // Just when somebody thinks that they will make it.
    if (times < 2 && left <= 0 && front > t.x - 15 && before.length && (times === 0 || rear > t.x - 16)) { t.n = 1; N.train.set(id, W.bells); N.trains.set(id, times + 1); N.hit.clear(); t.a = times ? 1 : 0; t.y = -110; sim.do("bells", "", t.x, 0); }
    else if (t.x < s.bus - 6) s.things.delete(id);
    return;
  }
  if (t.n === 1) { if (left <= 0) { t.n = 2; N.train.set(id, W.train); sim.do("train", "", t.x, 0); } return; }
  // From far on one side to far on the other.
  t.y = -110 + (1 - left / W.train) * 250;
  for (const [i, p] of up) if (!N.hit.has(i) && Math.abs(p.x - t.x) < 1.8 && t.y > p.y && t.y - 62 < p.y && !p.by) {
    N.hit.add(i); p.legs = Math.max(0, p.legs - 12);
    const ahead = p.x > t.x - 0.6; if (!ahead) p.x = t.x - BARRIER; else p.x = t.x + 2;
    sim.do("crash", i, p.x, p.y, i); sim.fall(i, 1, ahead ? 5 : -2, W.down * 1.3); p.vz = 6;
  }
  if (left <= 0) { t.n = 0; N.train.set(id, 6); sim.do("open", "", t.x, 0); }
}

/** Stand still at the window for a moment. It takes one at a time. */
function van(sim: WalkSim, id: string, t: Thing, up: [string, Player][], dt: number): void {
  const W = sim.W, N = sim.notes;
  if (!t.n) return;
  let best = "", most = -1;
  for (const [i, p] of up) {
    const key = id + i, close = Math.abs(p.x - t.x) < 1.7 && p.y > W.half - 2.3 && p.v < W.pace * 0.55 && p.down <= 0 && !p.by && !p.eat && !N.fed.has(key);
    if (!close) { N.queue.delete(key); continue; }
    if ((N.queue.get(key) ?? 0) > most) { best = i; most = N.queue.get(key) ?? 0; }
    if (!N.queue.has(key)) N.queue.set(key, 0);
  }
  if (!best) return;
  N.queue.set(id + best, most + dt);
  if (most + dt < W.queue) return;
  const p = sim.state.players.get(best)!;
  N.queue.delete(id + best); N.fed.add(id + best); t.n--;
  p.eat = W.eating; p.groove = 5; p.missed = -W.beat * 4; sim.do("kebab", best, p.x, p.y, "", t.n);
}

/** A friend who waits for one of you, brings them a bit further and has to go home. */
function bike(sim: WalkSim, id: string, t: Thing, dt: number): void {
  const s = sim.state, W = sim.W, N = sim.notes;
  if (t.n === 0) return;
  if (t.n === 1) { t.a = Math.min(Math.PI / 2, t.a + dt * 2); t.x += 3 * dt; t.y += 3.4 * dt; if (t.y > W.half + 16) s.things.delete(id); return; }
  const p = s.players.get(t.owner), left = (N.ride.get(id) ?? 0) - dt;
  N.ride.set(id, left);
  if (!p?.alive || p.by !== id) { t.owner = ""; t.n = 1; return; }
  // Around whoever is in the way.
  let to = 0.8; for (const [i, q] of sim.up()) if (i !== t.owner && q.x > t.x && q.x < t.x + 7 && Math.abs(q.y - t.y) < 1.3) to = q.y > 0 ? q.y - 1.8 : q.y + 1.8;
  t.y += Math.max(-2.2 * dt, Math.min(2.2 * dt, to - t.y));
  t.x += W.pace * 1.75 * Math.min(1, (W.ride - left) * 1.2 + 0.3) * dt;
  const next = sim.spotOf(t.x + 9).kind;
  p.x = t.x - 0.55; p.y = t.y; p.z = 0.62; p.aim = 0;
  if (left <= 0 || next === "crossing" || next === "bridge" || next === "last") { sim.putDown(id); p.vx = 1; sim.do("ring", t.owner, p.x, p.y); }
}

/** Something heavy that has to come along. Whoever helped gets a heart, and otherwise the driver is furious. */
function piano(sim: WalkSim, id: string, t: Thing, dt: number): void {
  const s = sim.state, W = sim.W, N = sim.notes, end = (Math.floor(t.x / W.part) + ZONE.piano[1]) * W.part;
  if (N.piano.has(id)) { if (t.x < s.bus - 6) s.things.delete(id); return; }
  t.n = N.pushing.size;
  const speed = W.pace * [0, 0.62, 1.08, 1.28, 1.4][Math.min(4, t.n)];
  t.x += speed * dt;
  for (const i of N.pushing) { const p = s.players.get(i)!; p.legs = Math.max(0, p.legs - 1.5 * dt / Math.max(1, t.n * 0.6)); p.v = Math.min(p.v, speed + 0.4); p.x = Math.min(p.x, t.x - 0.7); }
  if (t.x >= end) {
    N.piano.add(id); t.n = 0; t.y = -W.half - 1.4;
    const helpers = sim.up().filter(([i]) => sim.meta.get(i)!.piano > 3);
    for (const [i] of helpers) { sim.meta.get(i)!.piano = 0; sim.thank(i, id, 5); }
    sim.news("The piano is there!", helpers.length ? `Thanks to ${helpers.slice(0, 4).map(([, p]) => p.name).join(", ")}${helpers.length > 4 ? " and more" : ""}` : "");
  } else if (s.bus + 0.5 > t.x) {
    N.piano.add(id); t.y = W.half + 1.8;
    s.angry = 28;
    sim.do("crash", "", t.x, 0);
    sim.news("The bus hit the piano", "The driver is furious, and faster for a while", false);
  }
}

/** Bites whoever has a sandwich, or else the last one, and holds on. */
function dog(sim: WalkSim, id: string, t: Thing, up: [string, Player][], dt: number): void {
  const s = sim.state, W = sim.W, N = sim.notes, at = sim.spotOf(t.x), end = (at.part + ZONE.dog[1]) * W.part;
  if (t.owner) {
    const p = s.players.get(t.owner);
    if (!p?.alive || p.by) { t.owner = ""; t.n = 20; return; }
    p.slow = 0.6;
    t.x = p.x - 0.9; t.y = p.y; t.a = 0;
    if (p.bag.includes("f")) { p.bag = p.bag.replace("f", ""); sim.do("bite", t.owner, p.x, p.y, "", 1); shoo(sim, "", t, true); return; }
    if (t.x > end) shoo(sim, "", t, true);
    return;
  }
  if (t.n === 99 || at.kind !== "dog" || up.every(([, p]) => p.x > end)) {
    // Enough for today.
    t.n = 99; t.y -= 4 * dt; t.a = -Math.PI / 2;
    if (t.y < -W.half - 14) s.things.delete(id);
    return;
  }
  const near = up.filter(([, p]) => sim.spotOf(p.x).kind === "dog" && p.down <= 0 && !p.by);
  if (!near.length || !near.some(([, p]) => p.x > t.x - 14)) return;
  if (t.n > 0 && t.n < 90) { t.n = Math.max(0, t.n - (sim.rng() < dt * 12 ? 1 : 0)); t.a += dt * 3; return; }
  const cost = ([i, p]: [string, Player]) => Math.hypot(p.x - t.x, p.y - t.y) + (N.bitten.get(i) ?? 0) * 14 - (p.bag.includes("f") ? 30 : 0);
  const [i, p] = near.reduce((a, b) => (cost(b) < cost(a) ? b : a)), dx = p.x + 0.2 - t.x, dy = p.y - t.y, d = Math.hypot(dx, dy), v = 7;
  t.a = Math.atan2(dy, dx);
  t.x += dx / d * Math.min(d, v * dt); t.y += dy / d * Math.min(d, v * dt);
  if (sim.rng() < dt * 1.3) sim.do("bark", "", t.x, t.y);
  if (d < 0.9 && p.z < 0.6) { t.owner = i; t.n = 7; N.bitten.set(i, (N.bitten.get(i) ?? 0) + 1); p.tilt += (sim.rng() < 0.5 ? -1 : 1) * 0.35; sim.do("bite", i, p.x, p.y); }
}
/** Shaking takes a few times. Somebody else scares it away at once. */
export function shoo(sim: WalkSim, by: string, t: Thing, away: boolean): void {
  const bitten = t.owner;
  if (!away && --t.n > 0) { const p = sim.state.players.get(by)!; p.tilt += (t.n % 2 ? 1 : -1) * 0.1; sim.do("shoo", by, t.x, t.y, "", 1); return; }
  t.owner = ""; t.n = away ? 45 : 30; t.y -= 1.5;
  sim.do("shoo", by, t.x, t.y, bitten, 0);
  if (by && away && bitten) sim.thank(by, bitten);
}

/** The bus stands still at a stop, and one or two people get off. */
function stop(sim: WalkSim, up: [string, Player][]): void {
  const s = sim.state, W = sim.W, at = sim.spotOf(s.bus), N = sim.notes;
  if (at.kind !== "stop" || N.stopped.has(at.part) || at.u < 0.3 * W.part || !sim.mode.back) return;
  N.stopped.add(at.part);
  // Whoever did the most from the bus, and of those whoever was there longest.
  const out = [...s.players].filter(([, p]) => p.inGame && !p.alive).sort((a, b) => b[1].tickets - a[1].tickets || (sim.meta.get(a[0])!.outAt - sim.meta.get(b[0])!.outAt));
  const lucky = out.slice(0, Math.ceil(out.length / 3));
  if (!lucky.length) return;
  sim.busStop = Math.max(sim.busStop, 3);
  for (const [id] of lucky) sim.comeBack(id);
  sim.news(`${lucky.map(([, p]) => p.name).join(" and ")} ${lucky.length > 1 ? "are" : "is"} back`, "One more warning, and it is over again");
}

/** Everybody who steps on the same beat gets a bit of strength from it. */
export function together(sim: WalkSim, id: string, p: Player): void {
  const N = sim.notes;
  N.steps.set(id, sim.time);
  let n = 0;
  for (const [i, q] of sim.up()) if (i !== id && Math.hypot(q.x - p.x, q.y - p.y) < 4 && sim.time - (N.steps.get(i) ?? -9) < 0.35) { n++; q.legs = Math.min(100, q.legs + 0.6); }
  if (n) { p.legs = Math.min(100, p.legs + 0.6 * Math.min(3, n)); sim.do("together", id, p.x, p.y, "", n); }
}

// ---------------------------------------------------------------- on the bus

const LAPS = { drop: 9, peel: 8, fly: 7, horn: 1.5, five: 5, hose: 7, form: 1.5 };
/** What somebody on the bus does. `dashCd` counts for the first button, `barrierCd` for the second, `cd2` for changing. */
export function passenger(sim: WalkSim, id: string, p: Player, m: WalkMeta, a: boolean, b: boolean, c: boolean): void {
  const s = sim.state, W = sim.W, up = sim.up();
  if (!p.form || !up.length) return;
  const front = Math.max(...up.map(([, q]) => q.x));
  if (c && p.cd2 <= 0 && p.form !== CAR) { change(sim, id, p, m, p.form === CROW ? CAR : CROW, front); return; }
  if (p.form === CROW) {
    const o = offer(s, id, p, W), q = s.players.get(o.bTo);
    if (a && p.dashCd <= 0) {
      p.dashCd = LAPS.drop;
      if (o.a === "blind") { sim.do("blind", id, s.bus + 0.3, p.y); p.x = s.bus + 0.4; p.y *= 0.4; p.z = 2.4; sim.blind(); sim.helped(id); }
      else { const t = s.things.get(sim.put(sim.rng() < 0.6 ? "water" : "food", p.x + 1, inside(sim, p.y)))!; t.owner = id; sim.do("drop", id, p.x, p.y); }
    } else if (b && p.barrierCd <= 0) {
      if (o.b === "fly" && q) {
        // By the collar, over whatever is in the way.
        p.barrierCd = LAPS.fly; sim.loose(o.bTo); q.down = 0; q.tilt = 0; q.vz = 5.2; q.z = 0.1; q.vx = Math.max(q.vx, 4.4 * W.push); q.safe = Math.max(q.safe, 0.9); q.legs = Math.min(100, q.legs + 5); p.v += 5;
        sim.do("fly", id, q.x, q.y, o.bTo); sim.helped(id);
      } else if (!sim.last) { p.barrierCd = LAPS.peel; const t = s.things.get(sim.put("peel", p.x + 1, inside(sim, p.y)))!; t.owner = id; sim.do("peel", id, p.x, p.y); }
    }
  } else if (p.form === CAR) {
    if (a && p.dashCd <= 0) { p.dashCd = LAPS.horn; sim.do("horn", id, p.x, p.y, "", 1); for (const [, q] of up) if (q.x > p.x - 1 && q.x - p.x < 9 && Math.abs(q.y - p.y) < 2.5) q.tilt += (q.y >= p.y ? 1 : -1) * 0.3; }
    for (const [i, q] of up) {
      if (m.done.has(i) || q.by || q.safe > 0 || Math.abs(q.x - p.x - 0.4) > 1.3 || Math.abs(q.y - p.y) > 1.05) continue;
      m.done.add(i); p.tickets++;
      // It throws you forward, so now and then somebody is happy with it.
      sim.do("crash", id, q.x, q.y, i);
      sim.fall(i, Math.sign(q.y - p.y) || 1, 5);
      q.vz = 5;
    }
    if (p.x > front + 30 || p.cd2 <= 0) change(sim, id, p, m, FAN, front);
  } else {
    if (p.x < Math.min(...up.map(([, q]) => q.x)) - 7) { p.x = front + 17; m.done.clear(); }
    const by = up.filter(([, q]) => Math.abs(q.x - p.x) < 2 && Math.abs(q.y - p.y) < 3.4);
    if (a && p.dashCd <= 0 && by.length) {
      p.dashCd = LAPS.five;
      for (const [i, q] of by) if (!m.done.has(i)) { m.done.add(i); q.legs = Math.min(100, q.legs + 9); sim.do("five", id, q.x, q.y, i); sim.helped(id); if (p.alive) return; }
    }
    if (b && p.barrierCd <= 0) {
      p.barrierCd = LAPS.hose; sim.do("hose", id, p.x, p.y);
      const way = p.y > 0 ? -1 : 1;
      for (const [i, q] of up) if (Math.abs(q.x - p.x) < 2 && !q.by) { q.vy += way * 3 * W.push; q.tilt += way * 0.5; p.tickets++; const h = sim.meta.get(i)!; h.pushedBy = ""; }
    }
  }
}
const inside = (sim: WalkSim, y: number) => Math.max(-sim.W.half + 0.5, Math.min(sim.W.half - 0.5, y));
function change(sim: WalkSim, id: string, p: Player, m: WalkMeta, form: number, front: number): void {
  p.form = form; p.cd2 = form === CAR ? 14 : LAPS.form; m.done.clear();
  p.dashCd = Math.min(p.dashCd, 2);
  if (form === CAR) { p.x = sim.state.bus - 6; p.y = -1.5; p.z = 0; p.v = 9; p.s = 0; }
  else if (form === FAN) { p.x = front + 17; p.y = (sim.rng() < 0.5 ? -1 : 1) * (sim.W.half + sim.W.verge - 1); p.z = 0; p.cd2 = 6; }
  else { p.x = Math.min(front + 4, Math.max(p.x, sim.state.bus)); p.z = 2; p.v = sim.W.pace; }
  sim.do("form", id, p.x, p.y, "", form);
}
