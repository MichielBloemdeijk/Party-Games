import { offer } from "./acts.ts";
import { offBeat } from "./move.ts";
import { BARRIER, LANE, ZONE, bumpsIn, dry, finish, holesIn, inSplit, sideOf, within } from "./road.ts";
import { CAR, CROW, FAN, type Player } from "./schema.ts";
import type { WalkSim } from "./sim.ts";

/** What a bot is doing, and what kind of person it is. */
export interface Brain {
  mx: number; my: number; a: boolean; b: boolean; c: boolean;
  /** Keeps the first button down, for the piano. */
  hold: boolean;
  wait: number;
  /** 0 only thinks of itself, 1 helps everybody. */
  kind: number;
  /** Likes to walk in front (1) or behind the others (0). */
  bold: number;
  /** Where on the road it likes to walk. */
  lane: number;
  /** Whom it does not trust any more. */
  grudge: string;
  chat: number;
  /** Chosen side of a fork, by part. */
  side: number; part: number;
  /** How long it already walks arm in arm. */
  arm: number;
}
export const newBrain = (rng: () => number = () => 0.5): Brain => ({ mx: 0, my: 0, a: false, b: false, c: false, hold: false, wait: rng() * 0.2, kind: rng(), bold: rng(), lane: rng() * 2 - 1, grudge: "", chat: 6 + rng() * 20, side: 0, part: -1, arm: 0 });

const TIRED = ["My legs!", "Are we there yet?", "Wait for me", "Just five minutes", "I had a bike", "Who chose this road?", "Carry me", "I can see lights. Oh, no"], FINE = ["Nice evening", "Almost there", "Keep up!", "I know a shortcut", "Left, right, left", "We never take the bus", "Smell that?"], SORRY = ["Oops", "Sorry!", "That was the wind", "You were in the way", "It's just a game"];
const clamp = (v: number, a = -1, b = 1) => (v < a ? a : v > b ? b : v);

/** Decides what a bot does until it thinks again. */
export function think(sim: WalkSim, id: string, p: Player, b: Brain, skill: number): void {
  const rng = sim.rng, s = sim.state, W = sim.W;
  b.mx = b.my = 0; b.a = b.b = b.c = b.hold = false;
  const up = sim.up();
  if (!up.length) return;
  if (!p.alive) return passenger(sim, p, b, up);
  const say = (list: string[]) => { if (!p.bot) return; sim.emit({ k: "say", id, text: list[Math.floor(rng() * list.length)] }); b.chat = 18 + rng() * 40; };
  if ((b.chat -= sim.content.bots[s.botLevel]?.reaction ?? 0.2) < 0) say(p.legs < 35 ? TIRED : FINE);
  const o = offer(s, id, p, W), at = sim.spotOf(p.x), gap = p.x - s.bus, others = up.filter(([i]) => i !== id), xs = up.map(([, q]) => q.x).sort((x, y) => y - x), mean = xs.reduce((x, y) => x + y, 0) / xs.length;
  if (s.things.has(p.by)) return;
  if (p.by) { b.a = p.legs > 80 || (rng() < 0.03 && gap < 9); return; }
  if (p.down > 0) return;

  // ---- where to walk
  let to = b.lane * 2, urgent = 0.5;
  // Close to the others is easier, and next to somebody is nicest.
  const pals = others.filter(([i, q]) => Math.abs(q.x - p.x) < 7 && i !== b.grudge);
  if (pals.length && !p.arm) { const [, q] = pals.reduce((x, y) => (Math.abs(y[1].y - p.y) < Math.abs(x[1].y - p.y) ? y : x)); to = to * 0.45 + (q.y + (p.y > q.y ? 1.15 : -1.15)) * 0.55; }
  const foe = others.find(([i, q]) => i === b.grudge && Math.hypot(q.x - p.x, q.y - p.y) < 2.6);
  if (foe && !p.arm) to = p.y + (p.y > foe[1].y ? 2 : -2);
  for (const t of s.things.values()) {
    const dx = t.x - p.x, dy = t.y - p.y;
    if ((t.kind === "water" || t.kind === "food") && p.bag.length < W.bag && dx > -0.3 && dx < 9 && Math.abs(dy) < Math.max(1.2, dx * 0.7)) { to = t.y; urgent = 1; }
    if (t.kind === "peel" && dx > 0 && dx < 3 + skill * 3 && Math.abs(dy) < 1 && rng() < 0.4 + skill * 0.5) { to = p.y + (dy > 0 ? -1.4 : 1.4); urgent = 1; }
    if (t.kind === "cow" && dx > -1 && dx < 6 && Math.abs(dy) < 1.7) { const way = Math.sin(t.a) > 0 ? 1 : -1; to = t.y - way * 2.2; if (Math.abs(to) > W.half) to = t.y + way * 2.2; urgent = 1; }
    if (t.kind === "lamp" && !t.owner && dx > -0.5 && dx < 6 && b.kind > 0.35) { to = t.y; urgent = 1; }
    if (t.kind === "umbrella" && !t.owner && dx > -0.5 && dx < 6 && b.kind > 0.25) { to = t.y; urgent = 1; }
    // Under the umbrella it is dry.
    if (t.kind === "umbrella" && t.owner && t.owner !== id && Math.abs(dx) < 5) { to = t.y + (dy > 0 ? -1.2 : 1.2); urgent = 1; }
    if (t.kind === "coffee" && dx > 0 && dx < 11 && gap > 8 && b.bold > 0.3) { to = t.y; urgent = 1.3; }
    if (t.kind === "bike" && t.n === 0 && dx > -0.5 && dx < 9) { to = t.y; urgent = 1; }
    if (t.kind === "van" && t.n > 0 && dx > -1.2 && dx < 11 && p.legs < 88 && gap > 6 && !p.eat) { to = W.half - 0.9; urgent = 1.2; }
    if (t.kind === "gate" && t.n > 0 && dx > 0 && dx < 16 && b.kind < 0.8) { to = LANE + 1; urgent = 1; }
  }
  // Whoever drives behind you with a car
  for (const q of s.players.values()) if (q.form === CAR && !q.alive && q.inGame && q.x < p.x && p.x - q.x < 5 + skill * 7 && Math.abs(q.y - p.y) < 1.5) { to = q.y + (p.y > q.y ? 2.3 : -2.3); if (Math.abs(to) > W.half + 1) to = q.y - Math.sign(to) * 2.3; urgent = 1; }
  if (within({ ...at, u: at.u + 7 }, "bridge", W) || within(at, "bridge", W)) { to = clamp(to, -0.5, 0.5) * (1.1 - skill * 0.6); urgent = 1.3; }
  if (within({ ...at, u: at.u + 3 }, "mud", W)) { to = dry(s.seed, W, at.u + 2) + clamp(b.lane, -1, 1) * (1 - skill) * 1.2; urgent = 1.3; }
  if (Math.abs(p.tilt) < 0.5) for (const h of bumpsIn(s.seed, at.part, W, at.kind)) if (h.x > p.x - 0.2 && h.x < p.x + 3.2 && Math.abs(h.y - p.y) < 0.95 && (h.x * 7 + b.lane * 3 + 9) % 1 < 0.55 + skill * 0.4) { to = h.y + (p.y > h.y ? 1.15 : -1.15); if (Math.abs(to) > W.half) to = h.y - Math.sign(to) * 1.15; urgent = 1.1; }
  if (at.kind === "gap") { if (p.y > LANE - 0.3) { to = LANE + 1.1; urgent = 1; } else if (at.u > ZONE.gap[0] * W.part - 1 && to > W.half) to = W.half - 0.6; }
  if (at.kind === "tunnel") {
    const lamp = [...s.things.values()].find((t) => t.kind === "lamp"), lit = lamp && Math.abs(lamp.x - p.x) < 9 ? 0.85 : 0.18;
    for (const h of holesIn(s.seed, at.part, W)) if (h.x > p.x - 0.4 && h.x < p.x + 3.4 && Math.abs(h.y - p.y) < 1 && (h.x * 7 % 1) < lit * (0.6 + skill * 0.4)) { to = h.y + (p.y > h.y ? 1.25 : -1.25); if (Math.abs(to) > W.half - 0.5) to = h.y - Math.sign(to) * 1.25; urgent = 1.2; }
  }
  if (at.kind === "fork") {
    if (b.part !== at.part) { b.part = at.part; b.side = rng() < 0.5 ? -1 : 1; }
    // People follow the others, except a few.
    const left = up.filter(([, q]) => q.y < 0).length; if (rng() < 0.02 * (1 + b.kind)) b.side = left * 2 > up.length ? -1 : 1;
    if (inSplit(at, W)) b.side = sideOf(p.y); to = b.side * (1.2 + Math.abs(b.lane) * 1.4);
  }
  const heavy = [...s.things].find(([i, t]) => t.kind === "piano" && !sim.notes.piano.has(i));
  let behind = 99;
  if (heavy && within(at, "piano", W)) {
    const t = heavy[1], busy = t.n, wants = b.kind > 0.3 && p.legs > 22 && busy < 4 && (b.kind > 0.55 || t.x - s.bus < 16);
    if (wants && t.x - p.x > -2.5 && t.x - p.x < 12) { to = t.y + clamp(b.lane, -1, 1) * 1.1; urgent = 1; behind = t.x - p.x; if (o.a === "push") b.a = b.hold = true; }
    else if (!wants && Math.abs(t.x - p.x) < 2.5) { to = p.y > 0 ? 2.6 : -2.6; urgent = 1; }
  }
  if (s.wind) urgent = 1.2;
  const err = to - p.y;
  // A body that leans over is caught by stepping towards it. That comes first.
  b.mx = clamp(clamp(err * 0.9, -0.75, 0.75) * Math.min(1, urgent) * (1 - Math.min(0.9, Math.abs(p.tilt) * 1.2)) + p.tilt * (0.9 + skill * 0.8) + (rng() - 0.5) * (1 - skill) * 0.4);

  // ---- how fast. Stay away from the bus, but keep something for later.
  const want = Math.max(6 + b.bold * 5 + (1 - skill) * 2, Math.min(13 + b.bold * 9, mean + (b.bold - 0.45) * 7 - s.bus)), end = finish(s.route, W, sim.mode) - p.x;
  b.my = -clamp((want - gap) * 0.16 + (s.busV / W.pace - W.stroll) * 1.35, 0, 1);
  if (p.legs < 25 && gap > 6) b.my *= 0.45;
  // Never be the last one when the driver comes. Ahead of a few others you can save your legs.
  const slower = others.filter(([, q]) => q.x < p.x - 0.4).length;
  if (s.hunt > 0) b.my = slower === 0 || gap < 4 ? -1 : slower === 1 ? -0.75 : -clamp(0.3 + (7 - gap) * 0.1, 0.12, 0.7);
  else if (slower === 0 && others.length && p.legs > 18) b.my = Math.min(b.my, -0.3 - 0.35 * skill);
  if (gap < 5) b.my = -1;
  if (sim.last) b.my = end < 60 || p.legs > 30 + end * 0.35 || gap < 5 ? -1 : -clamp((s.busV / W.pace) - W.stroll + 0.25, 0, 1);
  if (at.kind === "stop" && within(at, "stop", W) && p.legs < 92 && gap > 7 + (1 - skill) * 3) b.my = 1;
  for (const t of s.things.values()) {
    if (t.kind === "train" && t.n && Math.abs(t.x - p.x) < 20) { const far = t.x - p.x; if (far > -3 && far < BARRIER) b.my = -1; else if (t.n === 1 && far >= BARRIER) b.my = far < 12 && p.legs > 12 && b.bold > 0.12 ? -1 : -0.35; else if (t.n === 2 && far > 0) b.my = gap > 9 ? 1 : 0; }
    if (t.kind === "van" && t.n > 0 && Math.abs(t.x - p.x) < 1.5 && p.y > W.half - 2.3 && p.legs < 90 && !p.eat && gap > 4.5 && !sim.notes.fed.has([...s.things].find(([, v]) => v === t)![0] + id)) b.my = 1;
  }
  // Behind the piano, and waiting for it when you are already too far.
  if (behind < 99 && gap > 5) b.my = behind < 0.6 ? 1 : behind < 2 ? -0.75 : Math.min(b.my, -0.5);
  if (p.hold && s.players.has(p.hold)) b.my = -1;
  if (at.kind === "bridge" && p.legs < 60) b.my *= 0.8;

  // ---- the buttons
  if (o.a === "step") { if (Math.abs(offBeat(p.stride + p.v * 0.03, W)) < 0.05 + 0.08 * (1.2 - skill) && p.missed > W.beat * 0.6 && rng() < 0.12 + skill * 0.55) b.a = true; }
  else if (o.a === "help") { if (rng() < (b.kind * 0.75 + (p.hearts < sim.B.hearts ? 0.12 : 0)) * (gap > 5 ? 1 : 0.35) * (o.aTo === b.grudge ? 0 : 1)) b.a = true; }
  else if (o.a === "bike") b.a = rng() < 0.6;
  else if (o.a === "shake" || o.a === "lamp" || o.a === "umbrella") b.a = rng() < 0.7;
  else if (o.a === "shoo") b.a = rng() < 0.15 + b.kind * 0.6;
  else if (o.a === "carry") b.a = b.kind > 0.75 && p.legs > 60 && gap > 8 && rng() < 0.06;
  else if (o.a === "putdown") b.a = p.legs < 32 || gap < 4;
  const arm = p.arm ? s.players.get(p.arm) : undefined, near = o.c === "arm" ? s.players.get(o.cTo) : undefined, enemy = s.players.get(o.bTo);
  if (arm) {
    b.arm++;
    // Being pulled along is fine, pulling along only for friends.
    const costs = p.legs - arm.legs;
    if (costs > 15 + b.kind * 70 && rng() < 0.05) b.c = true;
    const chance = (1 - b.kind) * (sim.last ? 0.2 : gap < 8 ? 0.09 : 0.006) * (arm.hearts || arm.cards < 1 ? 0.6 : 1);
    if (rng() < chance && b.kind < 0.6) { b.b = true; if (rng() < 0.6) say(SORRY); }
  } else {
    b.arm = 0;
    if (near && o.cTo !== b.grudge && !sim.last && at.kind !== "bridge") {
      const help = near.legs < 35 && b.kind > 0.4, need = p.legs < 50 && near.legs > p.legs, storm = at.kind === "storm";
      if (rng() < (need ? 0.35 : 0) + (help ? b.kind * 0.12 : 0) + (storm ? 0.2 : 0)) b.c = true;
    }
    if (enemy && p.dashCd <= 0 && o.b === "push") {
      const weak = enemy.legs < 35 || Math.abs(enemy.tilt) > 0.4, close = enemy.x - s.bus < 7 && gap > 5, rich = (enemy.bag && !p.bag) || (enemy.eat > 1 && !p.eat && p.legs < 85), revenge = o.bTo === b.grudge;
      const chance = (sim.last ? 0.25 : 0) + (1 - b.kind) * ((close ? 0.12 : 0) + (weak ? 0.05 : 0) + (enemy.eat > 1 && rich ? 0.14 : rich ? 0.03 : 0) + 0.002) + (revenge ? 0.25 : 0);
      if (enemy.safe <= 0 && rng() < chance) { b.b = true; if (rng() < 0.35 && !revenge) say(SORRY); if (revenge) b.grudge = ""; }
    }
    if (p.hold && s.players.has(p.hold)) { if (b.kind < 0.4 && gap < 9 && rng() < 0.06) b.b = true; }
  }
  // Somebody who made you fall is not a friend.
  const m = sim.meta.get(id)!;
  if (m.pushedBy && sim.time - m.pushedAt < 1 && rng() < 0.5) b.grudge = m.pushedBy;
}

/** From the bus: friends get a bottle, and whoever is winning gets a peel. */
function passenger(sim: WalkSim, p: Player, b: Brain, up: [string, Player][]): void {
  const rng = sim.rng, nice = b.kind > 0.5, list = [...up].sort((x, y) => (nice ? x[1].legs - y[1].legs : y[1].hearts * 9 - y[1].cards * 9 + y[1].x - (x[1].hearts * 9 - x[1].cards * 9 + x[1].x))), q = list[0][1];
  if (p.form === CROW) {
    const lead = q.v * 0.6 + (nice ? 4 : 5);
    b.my = -clamp((q.x + lead - p.x) * 0.35); b.mx = clamp((q.y - p.y) * 0.6);
    if (Math.abs(q.x + lead - p.x) < 1.5 && Math.abs(q.y - p.y) < 0.8) { if (nice || rng() < 0.2) b.a = p.dashCd <= 0 && rng() < 0.3; if (!nice || rng() < 0.15) b.b = p.barrierCd <= 0 && rng() < 0.3; }
    // In front of his eyes, for whoever walks last.
    if (nice && sim.state.hunt > 0 && p.dashCd <= 0 && Math.abs(p.x - sim.state.bus) < 4.5 && rng() < 0.06) b.a = true;
    if (p.cd2 <= 0 && rng() < 0.008) b.c = true;
  } else if (p.form === CAR) {
    const next = up.filter(([, v]) => v.x > p.x).sort((x, y) => x[1].x - y[1].x)[0]?.[1];
    if (next) { b.mx = clamp((next.y + (nice ? (next.y > 0 ? -3 : 3) : 0) - p.y) * 0.7); b.a = p.dashCd <= 0 && next.x - p.x < 7 && rng() < 0.3; }
  } else if (p.form === FAN) {
    const by = up.some(([, v]) => Math.abs(v.x - p.x) < 1.6);
    if (by && nice) b.a = rng() < 0.5; else if (by) b.b = p.barrierCd <= 0 && rng() < 0.4;
    if (p.cd2 <= 0 && rng() < 0.01) b.c = true;
  }
}
