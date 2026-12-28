import type { Fight } from "../film.ts";

/**
 * Where every ship and the camera are during a battle in the film. No graphics here, so that a test can check that nothing ever flies through anything else.
 *
 * There are several kinds of battles, and each has its own flight paths and its own shots. Everything is on a stage of its own: x is
 * where the ships fly to, y is up, and z comes towards the camera. The stage flies along with the ships, and `drift` says how fast.
 * All kinds share one clock: the last blow falls at `KILL`, and a short battle simply begins later.
 */
export type V3 = [x: number, y: number, z: number];
/** Half of the size of a ship, by kind: to the side, down, up, back, front. */
export const HULL: Record<number, [side: number, down: number, up: number, back: number, front: number]> = { 0: [0.3, 0.3, 0.3, 0.3, 0.3], 1: [0.53, 0.09, 0.22, 0.45, 0.58], 2: [0.48, 0.13, 0.29, 0.67, 1.1], 3: [0.67, 0.16, 0.54, 0.93, 1.02], 4: [0.97, 0.21, 1.05, 1.35, 1.75] };
/** Balls that together cover a ship: where on its length, and how big. Two ships never come closer than these allow. */
const BALLS: Record<number, [along: number, r: number][]> = { 0: [[0, 0.52]], 1: [[0.06, 0.62]], 2: [[-0.32, 0.56], [0.5, 0.56]], 3: [[-0.5, 0.78], [0.5, 0.72]], 4: [[-0.8, 1.12], [0.35, 1.1], [1.3, 0.62]] };
/** The biggest ship of a fleet, by strength: which kind, and how large. 0 is a station that protects a system without a fleet. */
const LEAD: [kind: number, size: number][] = [[0, 3.2], [1, 0.95], [2, 1.05], [3, 1.3], [4, 1.6]];
/** The small ships around it. */
const ESCORTS: [kind: number, size: number][][] = [[], [[1, 0.7], [1, 0.7]], [[1, 0.64], [1, 0.64], [1, 0.64]], [[2, 0.62], [1, 0.6], [2, 0.62], [1, 0.6]], [[2, 0.72], [2, 0.72], [1, 0.62], [1, 0.62], [1, 0.62]]];
/** When the last blow falls, when the longest battle is over, and how long everything stands still and then goes on slowly. */
export const KILL = 3, OVER = 5.3, FREEZE = 0.12, SLOW = 0.5;
export type Kind = "chase" | "skim" | "siege" | "giant" | "broadside" | "melee" | "joust";

export interface Party { by: number; strength: number; /** What is left of it. */ left: number; /** It is not beaten, but it has to turn back. */ back: boolean; /** Planets and shields, without a fleet. */ station: boolean }

/** A head-on clash can leave both stars with their old owners. Neither fleet won in that case. */
export function cast(fight: Fight, me: number): Party[] {
  const parties = fight.sides.map((s) => ({
    by: s.by, strength: s.strength, left: s.left,
    back: s.left > 0 && (s.by !== fight.winner || s.from === fight.at), station: false,
  }));
  if (fight.holder) parties.push({
    by: fight.holder, strength: fight.guard || Math.max(1, fight.wall),
    left: fight.winner === fight.holder ? fight.guard || 1 : 0, back: false, station: !fight.guard,
  });
  // There are only three places on stage. Keep the winner, the viewer and the defender in shot.
  if (parties.length > 3) {
    const priority = (p: Party) => p.by === fight.winner ? 3 : p.by === me ? 2 : p.by === fight.holder ? 1 : 0;
    parties.sort((a, b) => priority(b) - priority(a) || b.strength - a.strength);
    parties.length = 3;
  }
  if (parties.length === 2 && parties[1].by === me) parties.reverse();
  return parties;
}

export interface Actor { side: number; lead: boolean; n: number; kind: number; size: number; /** When it breaks. */ dies: number }
export interface Pose { x: number; y: number; z: number; /** The way it looks. */ dx: number; dy: number; dz: number; bank: number; burn: number; stretch: number; on: boolean }
export interface Gun { t: number; /** The ship that shoots, and at which one. */ actor: number; to: number; look: "tracer" | "bolt" | "beam"; /** It goes past. */ miss: boolean; last: boolean }
/** One piece of film. `k` is how much further away the camera is than it would like, to get everything in. */
export interface Cut { from: number; to: number; eye: (t: number) => V3; at: (t: number) => V3; roll?: (t: number) => number; hold: number[]; k: number }
export interface Star { at: V3; r: number; /** How fast its surface goes by below the ships. */ spin: number }
export interface Stage { kind: Kind; parties: Party[]; actors: Actor[]; guns: Gun[]; cuts: Cut[]; star: Star; drift: V3; draw: boolean; /** Where the battle begins and ends on its clock. */ start: number; end: number; /** The ship that everybody looks at: the one that loses. */ prey: number; /** On an upright screen. */ tall: boolean; flown: Flown[] }
/** A flight, worked out before it starts: a place, a direction and how far it leans, 20 times a second. */
interface Flown { at: V3[]; way: V3[]; bank: number[] }

const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a: V3, b: V3): V3 => add(a, b, -1), len = (a: V3) => Math.hypot(a[0], a[1], a[2]), unit = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k], dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)), smooth = (v: number) => { const x = clamp(v); return x * x * (3 - 2 * x); }, mix = (a: number, b: number, k: number) => a + (b - a) * k, blend = (a: V3, b: V3, k: number): V3 => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
export const TAN = Math.tan((18 * Math.PI) / 180);
/** The least room between two ships. */
const ROOM = 0.3;
const STEP = 0.05, FROM = -0.2, COUNT = Math.round((OVER + 0.3 - FROM) / STEP) + 1;
const { sin, cos, PI } = Math;

/** Real seconds since the battle came into the picture become seconds on its clock: at the last blow everything stands still for a moment. */
export function clockOf(s: Stage, t: number): number {
  const kill = KILL - s.start, freeze = s.end - s.start > 2.5 ? FREEZE : 0.06, slow = s.end - s.start > 2.5 ? SLOW : 0.2;
  return s.start + (t < kill ? t : t < kill + freeze ? kill : t < kill + freeze + slow ? kill + (t - kill - freeze) * 0.4 : kill + slow * 0.4 + (t - kill - freeze - slow));
}
/** How many real seconds a battle takes that ends at this moment on its clock. */
const lasts = (start: number, end: number) => end - start + (end - start > 2.5 ? FREEZE + SLOW * 0.6 : 0.06 + 0.12);

/** Which kind of battle this is. The same battle looks the same on every screen. */
export function kindOf(p: readonly Party[], seed: number): Kind {
  if (p.length > 2) return "melee";
  if (p.some((x) => x.station)) return "siege";
  const [a, b] = [p[0].strength, p[1]?.strength ?? 1], none = p.every((x) => x.left <= 0 || x.back);
  if (Math.max(a, b) >= 3 && Math.abs(a - b) >= 1 && Math.min(a, b) <= 2) return "giant";
  if (Math.min(a, b) >= 3 || (Math.min(a, b) === 2 && seed % 3 === 0)) return "broadside";
  if (none || seed % 4 === 3) return "joust";
  return seed % 2 ? "chase" : "skim";
}

/** Builds a battle that takes `long` real seconds. */
export function stage(parties: Party[], aspect: number, long = 5, seed = 0): Stage { const g = staging(parties, aspect, long, seed); for (;;) { const r = g.next(); if (r.done) return r.value; } }
/** The same, but it can stop in between: working it out takes longer than one picture of a film. */
export function* staging(parties: Party[], aspect: number, long = 5, seed = 0): Generator<void, Stage> {
  const kind = kindOf(parties, seed), hand = seed % 2 ? 1 : -1, wins = (p: Party) => p.left > 0 && !p.back, draw = !parties.some(wins), W = Math.max(0, parties.findIndex(wins)), actors: Actor[] = [];
  parties.forEach((p, side) => {
    const s = p.station ? 0 : clamp(Math.round(p.strength), 1, 4), lost = p.left <= 0, early = kind === "melee" && lost && side === parties.findLastIndex((q) => q.left <= 0) && parties.filter((q) => q.left <= 0).length > 1 ? 0.95 : 0;
    actors.push({ side, lead: true, n: 0, kind: LEAD[s][0], size: LEAD[s][1], dies: lost ? KILL - early : 99 });
    // Whoever loses also loses its small ships, one after another. Whoever wins may lose one.
    ESCORTS[s].forEach(([k, size], n) => actors.push({ side, lead: false, n, kind: k, size, dies: lost ? [KILL - 1.35, KILL - 0.7, KILL + 0.3, KILL + 0.5, KILL + 0.7][n] - early : n === 1 && p.strength > 1 && !p.back ? KILL - 1.05 : 99 }));
  });
  const lead = (side: number) => actors.findIndex((a) => a.side === side && a.lead), half = (i: number) => ((HULL[actors[i].kind][3] + HULL[actors[i].kind][4]) / 2) * actors[i].size, wide = (i: number) => HULL[actors[i].kind][0] * actors[i].size;
  const L = parties.length > 1 ? parties.findIndex((p, n) => n !== W && (p.left <= 0 || p.back)) : 0, w = lead(W), prey = lead(Math.max(0, L)), out: Stage = { kind, parties, actors, guns: [], cuts: [], star: { at: [0, -6, -4], r: 4, spin: 0 }, drift: [0, 0, 0], draw, start: 0, end: OVER, prey, tall: false, flown: [] };
  // Shorter battles begin later. About a third of the time is for what happens afterwards.
  const after = clamp(long * 0.36, 0.55, draw || parties.some((p) => p.back) ? 1.5 : 1.8); out.end = KILL + after; out.start = KILL; while (lasts(out.start, out.end) < long && out.start > 0) out.start -= 0.01;

  const plan = PLANS[kind]({ s: out, w, prey, W, L: Math.max(0, L), hand, half, wide, lead, tall: aspect < 0.8 });
  out.flown = yield* apart(out, plan.path, plan.nose);
  out.guns = arm(out, seed);
  // Which pieces of film: all three in a long battle, two in a shorter one, and one when it is over in a moment.
  const [open, close, end] = plan.cuts, S = out.start, piece = (c: Omit<Cut, "from" | "to" | "k">, from: number, to: number): Cut => ({ ...c, from, to, k: 1 });
  out.cuts = long >= 4 ? [piece(open, S, S + (KILL - S) * 0.5), piece(close, S + (KILL - S) * 0.5, KILL + 0.32), piece(end, KILL + 0.32, 99)] : long >= 2.4 ? [piece(seed % 2 ? close : open, S, KILL - 0.62), piece(end, KILL - 0.62, 99)] : [piece(seed % 3 ? end : close, S, 99)];
  out.tall = aspect < 0.8;
  for (const c of out.cuts) { let best = 1, least = 99; for (let n = 0; n < 48; n++) { c.k = 1.035 ** n; const bad = misfit(out, c, aspect) + 0.004 * n; if (bad < least) { least = bad; best = c.k; } if (bad < 0.005 * (n + 1)) break; if (n % 4 === 3) yield; } c.k = best; }
  return out;
}

// ---------------------------------------------------------------- the kinds of battles

interface Making { s: Stage; w: number; prey: number; W: number; L: number; hand: number; tall: boolean; half(i: number): number; wide(i: number): number; lead(side: number): number }
interface Plan { path: (i: number, t: number) => V3; /** Which way it looks, when that is not simply where it flies to. The last number is how much. */ nose?: (i: number, t: number) => [V3, number]; cuts: [open: Omit<Cut, "from" | "to" | "k">, close: Omit<Cut, "from" | "to" | "k">, end: Omit<Cut, "from" | "to" | "k">] }
/** Where a small ship flies next to its big one: further back, and spread in height and to the side. */
const slot = (a: Actor, room: number, long: number): V3 => { const k = a.n % 2 ? -1 : 1, row = Math.floor(a.n / 2); return [-long * 0.45 - 0.75 - row * 1.05 - (a.n % 2) * 0.35, [0.5, -0.42, 0.95, -0.8, 1.35][a.n], k * (room + 0.75 + row * 0.55)]; };
/** A place on a flight, without the shaking of the ship itself. */
export const near = (s: Stage, i: number, t: number): V3 => { let v: V3 = [0, 0, 0]; for (let k = -3; k <= 3; k++) v = add(v, look(s, i, Math.min(t, s.actors[i].dies) + k * 0.09).at, 1 / 7); return v; };
const look = (s: Stage, i: number, t: number): { at: V3; way: V3; bank: number } => {
  const f = s.flown[i], u = clamp((t - FROM) / STEP, 0, COUNT - 1.001), n = Math.floor(u), k = u - n, p = f.at, a = p[Math.max(0, n - 1)], b = p[n], c = p[n + 1], d = p[Math.min(COUNT - 1, n + 2)];
  const h = (q: number) => 0.5 * (2 * b[q] + (c[q] - a[q]) * k + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * k * k + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * k * k * k);
  return { at: [h(0), h(1), h(2)], way: unit(blend(f.way[n], f.way[n + 1], k)), bank: mix(f.bank[n], f.bank[n + 1], k) };
};
/** After the last blow the winner flies on, past what is left of the other. */
const gone = (t: number) => Math.max(0, t - KILL);

const hunt = (low: boolean) => (m: Making): Plan => {
  const { s, w, prey, W, hand, half, wide } = m, { actors, parties } = s;
  s.drift = [low ? 11 : 8, 0, 0];
  s.star = low ? { at: [2, -16.4, 0], r: 15, spin: 0.62 } : { at: [9, -6.5 - (hand > 0 ? 1.5 : 0), -13 * hand], r: 7, spin: 0.12 };
  const gap = 2.3 + half(w) + half(prey), weave = (t: number): V3 => [0, (low ? 0.3 : 0.6) * sin(1.7 * t + hand) + 0.18 * sin(3.1 * t), (low ? 1.15 : 0.95) * sin(1.45 * t + 0.6 * hand)];
  const head = (i: number, t: number): V3 => {
    const a = actors[i], u = gone(t);
    if (a.side === W) return add(weave(t - 0.42), [mix(-gap * 0.62, -gap * 0.38, smooth(t / 3)) + (gap + 1.3) * smooth(u / 1.7), 0.34 + 1.35 * smooth(u / 1.1), 0.9 * hand * smooth(u / 0.7)]);
    const away = parties[a.side].back ? u : 0; return add(weave(t), [gap * 0.45 + 0.3 * sin(t * 0.9) + away * away * 5 + away * 2, away * away * 0.8, -away * away * 1.6 * hand]);
  };
  return {
    path: (i, t) => { const a = actors[i], l = m.lead(a.side); if (i === l) return head(i, t); const o = slot(a, wide(l), half(l) * 2), v = head(l, t - 0.12 - a.n * 0.05), far = a.side === W ? 1 : 1 + 0.35 * smooth((t - KILL + 1.6) / 1.2); return add(v, [o[0] * (a.side === W ? 1 : 0.62), o[1] * far + 0.16 * sin(t * 2.3 + a.n * 2), o[2] * far + 0.2 * sin(t * 1.9 + a.n)]); },
    cuts: [
      // From behind the hunter, close enough to see its engines.
      { eye: (t) => add(near(s, w, t), [-half(w) - 2.5, low ? 0.75 : 1.0, 0.95 * hand + 0.25 * sin(t)]), at: (t) => blend(near(s, w, t), near(s, prey, t), 0.62), roll: (t) => 0.12 * sin(1.45 * t + 0.6 * hand), hold: [w, prey] },
      // In front of the one that flees, looking back.
      { eye: (t) => add(near(s, prey, t), [half(prey) + 2.1, low ? 0.3 : -0.35, 1.25 * hand]), at: (t) => blend(near(s, prey, t), near(s, w, t), 0.3), roll: () => -0.1 * hand, hold: [prey] },
      // From the side, further ahead: the winner comes out of the fire and flies past.
      { eye: (t) => [gap * 0.5 + 4.6, (low ? 0.9 : 1.7) + 0.25 * gone(t), 3.7 * hand], at: (t) => blend(near(s, prey, Math.min(t, KILL)), near(s, w, t), 0.88 * smooth(gone(t) / 0.9)), hold: [prey, w] },
    ],
  };
};
const PLANS: Record<Kind, (m: Making) => Plan> = {
  chase: hunt(false), skim: hunt(true),

  // A big ship that small ones fly around. It does not turn away for them.
  giant: (m) => {
    const { s, W, L, hand, half, wide, lead } = m, { actors, parties } = s, B = parties[W].strength >= parties[L].strength ? W : L, b = lead(B), S = B === W ? L : W, sm = lead(S), H = HULL[actors[b].kind], g = actors[b].size;
    s.drift = [3.4, 0, 0]; s.star = { at: [-4, -9, -11 * hand], r: 7.5, spin: 0.08 };
    const hull = half(b), body = (t: number): V3 => { const u = gone(t), back = parties[B].back ? u * u * 1.2 : 0; return [-0.5 + 0.5 * smooth(t / 3) + (B === W ? 1.2 * smooth(u / 2) : 0) - back, 0.12 * sin(t * 0.8), back * 0.5]; };
    // Everybody small flies around the big ship, in rings that are each tilted in their own way, and hunts whoever is in front.
    const small = actors.map((_, i) => i).filter((i) => i !== b), order = [...small.filter((i) => actors[i].side === S), ...small.filter((i) => actors[i].side !== S)], own = small.filter((i) => actors[i].side === S).length, seatOf = (i: number) => { const n = order.indexOf(i); return n < own ? n * 2 : (n - own) * 2 + 1; }, seats = Math.max(...order.map(seatOf)) + 1;
    const ring = (i: number, t: number): V3 => {
      const a = actors[i], n = seatOf(i), f = 1.95 * (t - KILL) - 0.55 - (n * 2 * PI) / Math.max(5, seats), tilt = [0.4, -0.6, 0.9, -0.15, -1][Math.floor(n / 2)] * hand, x = (hull + 1.7) * cos(f), r = (Math.max(wide(b), H[2] * g) + 1.55) * sin(f), u = gone(t), free = S === W && a.side === S ? smooth(u / 1.2) : 0, any = parties[S].back || parties[B].back ? 1 + u * u * (a.side === S ? 0.9 : 0.35) : 1, c = body(t);
      return [c[0] + x * any + 0.6 + free * 2.4, 0.3 * g + r * any * sin(tilt) + free * 0.9, c[2] + r * any * cos(tilt)];
    };
    return {
      path: (i, t) => (i === b ? body(t) : ring(i, t)),
      cuts: [
        // From below and in front: the hull fills the sky.
        { eye: (t) => [hull + 2.6 - 0.35 * t, -0.95, 2.5 * hand], at: (t) => add(near(s, b, t), [hull * 0.12, 0.28 * g, 0]), roll: (t) => 0.1 * hand - 0.02 * t, hold: [b] },
        // Over the shoulder of a small one, along the hull.
        { eye: (t) => { const p = near(s, sm, t), d = unit(sub(p, near(s, sm, t - 0.4))), c = near(s, b, t); return add(add(p, d, -2.0), unit(sub(p, add(c, [0, 0.4, 0]))), 0.85); }, at: (t) => blend(near(s, sm, t), near(s, b, t), 0.42), roll: (t) => 0.22 * sin(t * 1.4), hold: [sm] },
        { eye: (t) => [hull * 0.5 + 2.4 + 0.3 * gone(t), 2.1 + 0.2 * gone(t), 5.2 * hand], at: (t) => blend(near(s, b, t), near(s, sm, t), B === W ? 0.3 * (1 - smooth(gone(t))) : 0.15), hold: [b, sm] },
      ],
    };
  },

  // Two big ships that pass each other with all guns, while the small ones fight above them.
  broadside: (m) => {
    const { s, w, prey, W, hand, half, wide } = m, { actors, parties } = s, span = wide(w) + wide(prey) + 1.7, long = Math.max(half(w), half(prey));
    s.star = { at: [-3, -8, -9 * hand], r: 6.2, spin: 0.05 };
    const place = (i: number, t: number): V3 => { const a = actors[i], d = a.side === W ? 1 : -1, u = gone(t), back = parties[a.side].back ? u * u : 0; return [d * mix(-long * 1.25 - 0.9, long * 0.3, smooth(t / 3.4)) + d * 0.85 * u * Number(a.side === W) + d * back * 2.4, d * 0.28 + back * 0.7, d * hand * (span / 2) + d * hand * back * 1.3]; };
    return {
      path: (i, t) => {
        const a = actors[i], l = m.lead(a.side); if (i === l) return place(i, t);
        const d = a.side === W ? 1 : -1, f = 1.85 * (t - KILL) + a.n * 1.26 + (d > 0 ? 0 : 0.63), high = Math.max(HULL[actors[w].kind][2] * actors[w].size, HULL[actors[prey].kind][2] * actors[prey].size) + 1.35, u = parties[a.side].back ? gone(t) ** 2 * 2 : 0;
        return [2.6 * cos(f) + d * u, high + 0.45 * sin(f * 2) + u * 0.3, 1.9 * sin(f)];
      },
      nose: (i, t) => { const a = actors[i], d = a.side === W ? 1 : -1, u = parties[a.side].back ? smooth(gone(t) * 1.5) : 0; return a.lead ? [[d, 0.05 * d + 0.2 * u, d * hand * (-0.22 + 0.9 * u)], 1] : [[0, 0, 0], 0]; },
      cuts: [
        { eye: (t) => [-long * 0.9 - 2.6 + 0.35 * t, 2.7 - 0.25 * t, hand * (span * 0.5 + 4.6)], at: () => [0.2, 0.25, 0], hold: [w, prey] },
        // Low along the side of the one that loses. The other one shoots at us from behind it.
        { eye: (t) => add(near(s, prey, t), [-half(prey) * 0.75 - 1.5 + 0.2 * t, 0.85, -hand * (wide(prey) + 1.9)]), at: (t) => add(blend(near(s, prey, t), near(s, w, t), 0.3), [0, 0.15, 0]), roll: () => 0.09 * hand, hold: [prey] },
        { eye: (t) => add(near(s, w, KILL + 0.5), [half(w) + 3.2, 0.7 + 0.35 * gone(t), hand * 1.9]), at: (t) => blend(near(s, prey, KILL), near(s, w, t), 0.45 + 0.3 * smooth(gone(t))), hold: [w, prey] },
      ],
    };
  },

  // A station above its star, and everybody who wants to get past its shield.
  siege: (m) => {
    const { s, W, half, wide, hand, lead } = m, { actors, parties } = s, D = parties.findIndex((p) => p.station), d = lead(D), A = D === 0 ? 1 : 0, a0 = lead(A), hold = D === W;
    s.star = { at: [-3.4, -6.6, -4.4 * hand], r: 4.6, spin: 0.04 };
    const come = unit([0.9, 0.2, 0.42 * hand]), dome = 2.05, front = (t: number): V3 => { const u = gone(t), away = parties[A].back ? u * u * 1.6 + u * 0.4 : 0, on = hold ? 0 : 2.2 * smooth(u / 1.8); return add(mul(come, dome + half(a0) + mix(4.4, 1.7, smooth(t / 3)) + away - on * 0.4), [0, 0.15 + on * 1.25 + away * 0.3, on * 0.9 * hand + away * 0.5]); };
    const side = unit(cross(come, [0, 1, 0]));
    return {
      path: (i, t) => {
        const a = actors[i]; if (i === d) return [0, 0, 0]; if (i === a0) return front(t);
        // They dive one after another: over the dome, around behind it, and back.
        const f = 1.9 * (t - KILL) + 0.4 + a.n * 1.25, k = a.n % 2 ? -1 : 1, u = gone(t), away = parties[A].back ? u * u * 3 : 0; return add(add(add(mul(come, 0.1 + 2.7 * cos(f) + away), side, k * (dome + 0.75 + 0.3 * a.n) * sin(f)), [0, 1, 0], 1.25 + 0.3 * a.n + 0.75 * (1 - cos(f)) * 0.5), side, k * 0.2);
      },
      nose: (i, t) => { const a = actors[i], u = smooth(gone(t) * 1.6); return i === a0 ? [parties[A].back ? unit(blend(mul(come, -1), add(come, side, 0.9), u)) : add(mul(come, -1), [0, 0.35 * u * Number(!hold), 0]), 1] : a.side === D ? [[1, 0, 0], 1] : [[0, 0, 0], 0]; },
      cuts: [
        // Over the shoulder of the attacker.
        { eye: (t) => add(add(front(t), come, half(a0) + 2.7), [0, wide(a0) * 0.45 + 0.95, -1.35 * hand]), at: (t) => blend([0, 0.25, 0], front(t), 0.3), roll: (t) => 0.05 * sin(t), hold: [a0, d] },
        // At the foot of the dome, looking up at what comes down on it.
        { eye: (t) => [2.7 + 0.12 * t, -0.35, -3.1 * hand], at: (t) => blend([0, 0.4, 0], near(s, a0, t), 0.32), roll: () => -0.12 * hand, hold: [d] },
        { eye: (t) => add([1.6, 2.1 + 0.3 * gone(t), 6.4 * hand], come, 1.2), at: (t) => blend([0, 0.2, 0], near(s, a0, hold ? Math.min(t, KILL + 0.4) : t), hold ? 0.4 : 0.35), hold: [d, a0] },
      ],
    };
  },

  // Three at once, around each other.
  melee: (m) => {
    const { s, w, W, hand, half, wide, lead } = m, { actors, parties } = s, big = Math.max(...parties.map((_, n) => half(lead(n)))), R = Math.max(2.3, big * 1.05 + Math.max(...parties.map((_, n) => wide(lead(n)))) * 0.9), tallest = Math.max(...parties.map((_, n) => HULL[actors[lead(n)].kind][2] * actors[lead(n)].size)), first = actors.findIndex((a) => a.lead && a.dies < KILL), one = first < 0 ? m.prey : first;
    s.star = { at: [2, -8.5, -5 * hand], r: 6, spin: 0.05 };
    const spot = (n: number, t: number): [V3, number] => { const f = hand * (0.62 * (t - KILL)) + (n * 2 * PI) / parties.length + 0.5, u = gone(t), away = parties[n].back ? u * u * 2 : 0, r = R + away + (n === W ? -0.45 * smooth(u) : 0); return [[r * cos(f), 0.45 * sin(f * 1.4 + n) + (n - 1) * 0.35 + 0.8 * smooth(u) * Number(n === W) + away * 0.3, r * sin(f)], f]; };
    return {
      path: (i, t) => { const a = actors[i]; if (a.lead) return spot(a.side, t)[0]; const f = -hand * (1.35 * (t - KILL) + a.n * 1.15) + a.side * 2.1, up = (a.side - 1) * 0.55 + (a.n % 2 ? -1 : 1) * (tallest + 0.95 + 0.22 * a.n), r = R + 1.1 + 0.35 * a.n, u = parties[a.side].back ? gone(t) ** 2 * 2.4 : 0; return [(r + u) * cos(f), up + 0.2 * sin(t * 2 + a.n) + 0.8 * smooth(gone(t)) * Number(a.side === W), (r + u) * sin(f)]; },
      nose: (i, t) => { const a = actors[i]; if (!a.lead) return [[0, 0, 0], 0]; const [, f] = spot(a.side, t), away = parties[a.side].back ? smooth(gone(t) * 1.6) : 0; return [unit([-cos(f) * (1 - 2 * away) - hand * sin(f) * 0.75, 0.05, -sin(f) * (1 - 2 * away) + hand * cos(f) * 0.75]), 1]; },
      cuts: [
        { eye: (t) => { const f = 1.1 * hand + 0.16 * t * hand; return [cos(f) * (R + 5.4), 3.9 - 0.3 * t, sin(f) * (R + 5.4)]; }, at: () => [0, 0, 0], roll: (t) => 0.08 * sin(t), hold: parties.map((_, n) => lead(n)) },
        { eye: (t) => { const p = near(s, one, t), o = unit([p[0], 0, p[2]]); return add(add(p, o, half(one) + 1.7), add(mul([-o[2], 0, o[0]], 1.5 * hand), [0, 0.55, 0])); }, at: (t) => blend(near(s, one, t), [0, 0, 0], 0.3), hold: [one] },
        { eye: (t) => { const p = near(s, w, KILL), o = unit([p[0], 0, p[2]]); return add(mul(o, R + half(w) + 3.9), add(mul([-o[2], 0, o[0]], -2.2 * hand), [0, 1.1 + 0.3 * gone(t), 0])); }, at: (t) => blend(near(s, w, t), [0, 0.1, 0], 0.4), hold: [w] },
      ],
    };
  },

  // Straight at each other. Whoever blinks first loses, and sometimes nobody does.
  joust: (m) => {
    const { s, w, prey, W, hand, half, wide } = m, { actors, parties } = s, stop = (half(w) + half(prey) + 1.5) / 2;
    s.star = { at: [0, -7.4, -9 * hand], r: 6.8, spin: 0.05 };
    const run = (i: number, t: number): V3 => { const a = actors[i], d = a.side === W ? 1 : -1, u = gone(t), p = parties[a.side], k = 1 - smooth(Math.min(1, t / KILL) * 0.72) / smooth(0.72), off = p.back || (a.side === W && !s.draw) ? u : 0, past = off * off * 1.1 + off * 1.2; return [d * (-stop - 5.6 * k) + d * (a.side === W && !s.draw ? past * 0.9 : -past * 0.55 * Number(p.back)), 0.1 * d + 0.12 * sin(t * 2 + d) + past * (p.back ? 0.42 : 0.4), d * hand * (0.2 + past * (p.back ? 0.75 : 0.3))]; };
    return {
      path: (i, t) => { const a = actors[i], l = m.lead(a.side); if (i === l) return run(i, t); const d = a.side === W ? 1 : -1, k = a.n % 2 ? -1 : 1, o = slot(a, wide(l), half(l) * 2), v = run(l, t - 0.05), f = smooth((t - 1.4 - a.n * 0.15) / 1.5) * PI * 2; return [v[0] + d * (o[0] + (1 - cos(f)) * (1.7 + 0.2 * a.n)), v[1] + o[1] * 1.15 + 0.5 * k * sin(f) + d * 0.12, v[2] + o[2] * 1.2 + k * 0.7 * sin(f / 2)]; },
      nose: (i, t) => { const a = actors[i], d = a.side === W ? 1 : -1, u = gone(t), p = parties[a.side]; return a.lead ? [p.back ? unit(blend([d, 0, 0], [-d * 0.6, 0.35, d * hand], smooth(u * 1.7))) : a.side === W && !s.draw ? [d, 0.4 * smooth(u), 0.25 * d * hand * smooth(u)] : [d, 0, 0], 1] : [[0, 0, 0], 0]; },
      cuts: [
        { eye: (t) => add(near(s, w, t), [-half(w) - 2.3, 0.85, 1.05 * hand]), at: (t) => blend(near(s, w, t), near(s, prey, t), 0.55), hold: [w, prey] },
        { eye: (t) => add(near(s, prey, t), [-half(prey) * 0.4 - 1.1, -0.45, 2.3 * hand + wide(prey)]), at: (t) => add(near(s, prey, t), [-0.35, 0.1, 0]), roll: () => 0.13 * hand, hold: [prey] },
        { eye: (t) => [0.9 * hand, 1.25 + 0.3 * gone(t), 5.4 * hand], at: (t) => s.draw ? [0, 0.2 * gone(t), 0] : blend([0, 0, 0], near(s, w, t), 0.4), hold: [w, prey] },
      ],
    };
  },
};

// ---------------------------------------------------------------- nobody flies through anybody

/** Works out all flights, and then pushes ships apart, a little at a time and smoothly, until no two of them are ever too close. */
function* apart(s: Stage, path: Plan["path"], nose?: Plan["nose"]): Generator<void, Flown[]> {
  const { actors } = s, all = actors.map((_, i) => Array.from({ length: COUNT }, (_, n) => path(i, FROM + n * STEP))), ways: V3[][] = actors.map(() => []);
  const turn = () => actors.forEach((_, i) => {
    const p = all[i], raw: V3[] = p.map((_, n) => { const v = add(mul(sub(p[Math.min(COUNT - 1, n + 1)], p[Math.max(0, n - 1)]), 1 / (STEP * (n && n < COUNT - 1 ? 2 : 1))), s.drift), [q, k] = nose?.(i, FROM + n * STEP) ?? [[0, 0, 0] as V3, 0]; return k ? unit(q) : len(v) < 0.02 ? [1, 0, 0] : unit(v); });
    ways[i] = raw.map((_, n) => { let v: V3 = [0, 0, 0]; for (let k = -2; k <= 2; k++) v = add(v, raw[Math.max(0, Math.min(COUNT - 1, n + k))]); v = unit(v); return unit([v[0], clamp(v[1], -0.8, 0.8), v[2]]); });
  });
  const balls = actors.map((a) => BALLS[a.kind].map(() => new Float64Array(COUNT * 3))), mass = (x: Actor) => (x.kind ? x.size ** 2 * x.kind : 1e6), push = actors.map(() => Array.from({ length: COUNT }, (): V3 => [0, 0, 0])), last = (i: number) => Math.min(COUNT - 1, Math.ceil((actors[i].dies + 0.1 - FROM) / STEP));
  for (let round = 0; round < 90; round++) {
    yield; turn(); let worst = 0;
    for (const p of push) for (const v of p) v[0] = v[1] = v[2] = 0;
    actors.forEach((a, i) => BALLS[a.kind].forEach(([x], k) => { const o = balls[i][k], p = all[i], w = ways[i], d = x * a.size; for (let n = 0; n < COUNT; n++) { o[n * 3] = p[n][0] + w[n][0] * d; o[n * 3 + 1] = p[n][1] + w[n][1] * d; o[n * 3 + 2] = p[n][2] + w[n][2] * d; } }));
    for (let i = 0; i < actors.length; i++) for (let j = i + 1; j < actors.length; j++) {
      const a = actors[i], b = actors[j], A = BALLS[a.kind], B = BALLS[b.kind], share = mass(b) / (mass(a) + mass(b)), end = Math.min(last(i), last(j));
      for (let n = 0; n <= end; n++) {
        let deep = 0, wx = 0, wy = 1, wz = 0; const m = n * 3;
        for (let x = 0; x < A.length; x++) for (let y = 0; y < B.length; y++) {
          const u = balls[i][x], v = balls[j][y], dx = u[m] - v[m], dy = u[m + 1] - v[m + 1], dz = u[m + 2] - v[m + 2], r = A[x][1] * a.size + B[y][1] * b.size + ROOM, q = dx * dx + dy * dy + dz * dz; if (q >= r * r) continue;
          const l = Math.sqrt(q); if (r - l > deep) { deep = r - l; if (l > 0.01) { wx = dx / l; wy = dy / l; wz = dz / l; } }
        }
        if (!deep) continue;
        // Rather over it or under it than back and forth.
        if (deep > 0.3) { wx *= 0.6; wz *= 0.6; wy += wy < 0 ? -0.35 : 0.35; const l = Math.hypot(wx, wy, wz) || 1; wx /= l; wy /= l; wz /= l; }
        worst = Math.max(worst, deep); const P = push[i][n], Q = push[j][n], g = deep * share, h = deep - g; P[0] += wx * g; P[1] += wy * g; P[2] += wz * g; Q[0] -= wx * h; Q[1] -= wy * h; Q[2] -= wz * h;
      }
    }
    if (worst < 0.012) break;
    // They see each other coming: the evasion begins early, is complete where it has to be, and ends slowly.
    const wide = round < 50 ? 9 : round < 70 ? 5 : 2;
    actors.forEach((_, i) => { const p = push[i], size = p.map(len); if (!size.some(Boolean)) return; all[i].forEach((v, n) => { let most = 0, from = n; for (let k = -wide; k <= wide; k++) { const m = n + k; if (m < 0 || m >= COUNT || !size[m]) continue; const h = size[m] * (0.5 + 0.5 * cos((k / (wide + 1)) * PI)); if (h > most) { most = h; from = m; } } if (most) { const g = (most / size[from]) * 0.8; for (let c = 0; c < 3; c++) v[c] += p[from][c] * g; } }); });
    // And without corners in it.
    if (round % 3 === 0 && round < 60) actors.forEach((a, i) => { if (!a.kind) return; const v = all[i]; for (let c = 0; c < 3; c++) { let last = v[0][c]; for (let n = 1; n < COUNT - 1; n++) { const old = v[n][c]; v[n][c] = last * 0.25 + old * 0.5 + v[n + 1][c] * 0.25; last = old; } } });
  }
  turn();
  return actors.map((_, i) => {
    const p = all[i], bank = p.map((_, n) => { const a = p[Math.max(0, n - 3)], b = p[n], c = p[Math.min(COUNT - 1, n + 3)], pull = mul(add(add(a, c), b, -2), 1 / (9 * STEP * STEP)), right = unit(cross([0, 1, 0], ways[i][n])); return clamp(-dot(pull, right) * (actors[i].kind > 2 ? 0.05 : 0.13), actors[i].kind > 2 ? -0.22 : -1.3, actors[i].kind > 2 ? 0.22 : 1.3); });
    return { at: p, way: ways[i], bank: bank.map((_, n) => { let v = 0; for (let k = -3; k <= 3; k++) v += bank[Math.max(0, Math.min(COUNT - 1, n + k))] / 7; return v; }) };
  });
}

// ---------------------------------------------------------------- guns

/** Who shoots at whom, and when. Every ship that breaks is hit just before. */
function arm(s: Stage, seed: number): Gun[] {
  const { actors, parties } = s, guns: Gun[] = []; let n = seed * 7 + 3;
  const rnd = () => ((n = (n * 9301 + 49297) % 233280) / 233280), foes = (i: number, t: number) => actors.map((_, k) => k).filter((k) => actors[k].side !== actors[i].side && actors[k].dies > t && t < actors[k].dies);
  actors.forEach((a, i) => {
    const p = parties[a.side], small = a.kind === 1 && !a.lead, pace = a.kind === 0 ? 0.3 : a.kind === 4 ? 0.2 : a.kind === 3 ? 0.26 : small ? 0.5 : 0.36;
    for (let t = 0.12 + rnd() * 0.3; t < Math.min(a.dies, s.draw ? KILL : KILL + 0.15) - 0.05; t += pace * (0.75 + rnd() * 0.5)) {
      const at = look(s, i, t), all = foes(i, t).map((k) => { const d = sub(look(s, k, t).at, at.at), l = len(d); return { k, l, front: dot(d, at.way) / (l || 1) }; }).filter((x) => a.kind !== 1 || x.front > 0.55);
      if (!all.length) continue;
      all.sort((x, y) => x.l - (actors[x.k].lead ? 1.5 : 0) - y.l + (actors[y.k].lead ? 1.5 : 0));
      const to = all[a.kind === 4 || a.kind === 3 || a.kind === 0 ? Math.floor(rnd() * Math.min(3, all.length)) : 0].k;
      if (a.kind === 1) for (let k = 0; k < 4; k++) guns.push({ t: t + k * 0.055, actor: i, to, look: "tracer", miss: actors[to].kind === 1 && rnd() < 0.6, last: false });
      else guns.push({ t, actor: i, to, look: a.kind === 4 && rnd() < 0.16 ? "beam" : actors[to].kind === 1 && rnd() < 0.6 ? "tracer" : "bolt", miss: actors[to].kind === 1 && rnd() < 0.5, last: false });
    }
    if (a.dies > 90 || (s.draw && !a.lead)) return;
    // The shot that ends it comes from the biggest ship that is still there.
    const by = actors.map((_, k) => k).filter((k) => actors[k].side !== a.side && actors[k].dies >= a.dies && (parties[actors[k].side].left > 0 || s.draw || actors[k].dies >= a.dies)).sort((x, y) => Number(actors[y].lead) - Number(actors[x].lead) || actors[y].kind - actors[x].kind)[0];
    if (by !== undefined && p) guns.push({ t: a.dies - (actors[by].kind === 4 && a.lead ? 0.1 : 0.16), actor: by, to: i, look: actors[by].kind === 4 && a.lead ? "beam" : "bolt", miss: false, last: a.lead });
  });
  // Whoever has to turn back is hit too.
  parties.forEach((p, side) => { if (!p.back) return; const to = actors.findIndex((a) => a.side === side && a.lead), by = actors.map((_, k) => k).find((k) => actors[k].side !== side && actors[k].lead && actors[k].dies > KILL - 0.2); if (by !== undefined) guns.push({ t: KILL - 0.16, actor: by, to, look: "bolt", miss: false, last: true }); });
  return guns.sort((x, y) => x.t - y.t);
}

// ---------------------------------------------------------------- what the picture needs

const EMPTY = (): Pose => ({ x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 1, bank: 0, burn: 0.5, stretch: 0, on: true });
/** Where a ship is at this moment on the clock of the battle. */
export function pose(s: Stage, i: number, t: number, o: Pose = EMPTY()): Pose {
  const a = s.actors[i], q = look(s, i, t), before = look(s, i, t - 0.06).at, speed = len(add(mul(sub(q.at, before), 1 / 0.06), s.drift)), f = s.kind === "chase" || s.kind === "skim";
  [o.x, o.y, o.z] = q.at; [o.dx, o.dy, o.dz] = q.way; o.bank = a.kind ? q.bank : 0; o.burn = a.kind ? 0.5 + clamp(speed * 0.09, 0, 1.3) : 0; o.stretch = 0;
  // They come out of a jump when there is time to see it.
  if (s.start < 0.4 && a.kind && !f) { const u = (t - s.start) / 0.3; if (u < 1) { const k = (1 - clamp(u)) ** 2; o.x -= q.way[0] * k * 7; o.y -= q.way[1] * k * 7; o.z -= q.way[2] * k * 7; o.stretch = 1.4 * k; o.burn = 1.8; } }
  o.on = t < a.dies;
  return o;
}
/** Where a ship was `ago` seconds ago, seen from the stage that flies along: that is where its trail is now. */
export const trail = (s: Stage, i: number, t: number, ago: number): V3 => add(look(s, i, t - ago).at, s.drift, -ago);
/** The piece of film for this moment. */
export const cutAt = (s: Stage, t: number): number => Math.max(0, s.cuts.findLastIndex((c) => t >= c.from));
/** Where the camera is, and what it looks at. */
export function lens(s: Stage, t: number, n = cutAt(s, t)): { eye: V3; at: V3; roll: number } {
  const c = s.cuts[n]; let at = c.at(t); const eye0 = c.eye(t);
  // An upright screen is narrow, so what matters is in the middle.
  if (s.tall) { let v: V3 = [0, 0, 0]; for (const i of c.hold) v = add(v, near(s, i, t), 1 / c.hold.length); at = blend(at, v, 0.75); }
  let eye = add(at, sub(eye0, at), c.k);
  // Never inside the star.
  const o = sub(eye, s.star.at), d = len(o), least = s.star.r + 0.5; if (d < least) eye = add(s.star.at, o, least / d);
  // Never inside a ship that comes by.
  for (let i = 0; i < s.actors.length; i++) { const a = s.actors[i]; if (!a.kind || t >= a.dies) continue; const q = look(s, i, t); for (const [x, r] of BALLS[a.kind]) { const v = sub(eye, add(q.at, q.way, x * a.size)), l = len(v), want = r * a.size + 0.45; if (l < want) eye = add(eye, l > 0.01 ? v : [0, 1, 0], (want - l) / Math.max(l, 0.01)); } }
  return { eye, at, roll: c.roll?.(t) ?? 0 };
}
/** Where something is in the picture: -1..1 to the side and up, and how far away. */
export function onScreen(l: { eye: V3; at: V3 }, v: V3, aspect: number): { x: number; y: number; far: number } {
  const f = unit(sub(l.at, l.eye)), r = unit(cross(f, [0, 1, 0])), u = cross(r, f), d = sub(v, l.eye), far = dot(d, f);
  return { x: dot(d, r) / (Math.max(0.01, far) * TAN * aspect), y: dot(d, u) / (Math.max(0.01, far) * TAN), far };
}
/** How much of what matters falls outside of the picture, or is too close to the camera. 0 is good. */
function misfit(s: Stage, c: Cut, aspect: number): number {
  const n = s.cuts.indexOf(c), to = Math.min(c.to, s.end); let bad = 0;
  for (let k = 0; k <= 10; k++) {
    const t = mix(c.from, to, k / 10), l = lens(s, t, n);
    for (const i of c.hold) { const a = s.actors[i], leaves = a.dies > 90 && t > KILL + 0.6; if (t > a.dies || leaves || (s.parties[a.side].back && t > KILL + 0.3)) continue; const p = onScreen(l, look(s, i, t).at, aspect), r = ((HULL[a.kind][3] + HULL[a.kind][4]) * a.size * 0.34) / Math.max(0.3, p.far * TAN); if (p.far < 0.6) bad += 3; bad += Math.max(0, Math.abs(p.x) + r / aspect - 1.04, (p.y + r * 0.6 - 0.84) * 0.8, (-0.72 - p.y + r * 0.6) * 0.8) / 7; }
    // Room around the camera itself.
    for (let i = 0; i < s.actors.length; i++) if (t < s.actors[i].dies) { const a = s.actors[i], q = look(s, i, t); for (const [x, r] of BALLS[a.kind]) bad += Math.max(0, r * a.size + 0.45 - len(sub(l.eye, add(q.at, q.way, x * a.size)))) * 2; }
  }
  return bad;
}

/** The box around a ship: its middle, half of its size, and the way each side points. */
export interface Box { mid: V3; half: V3; ways: [V3, V3, V3] }
export function box(x: Actor, q: Pose, size = HULL[x.kind]): Box {
  const [side, down, up, back, front] = size, f = unit([q.dx, q.dy, q.dz]), r0 = unit(cross([0, 1, 0], f)), u0 = cross(f, r0), c = cos(q.bank), n = sin(q.bank), r = add(mul(r0, c), u0, n), u = add(mul(u0, c), r0, -n);
  return { mid: add(add([q.x, q.y, q.z], u, ((up - down) / 2) * x.size), f, ((front - back) / 2) * x.size), half: [side * x.size, ((up + down) / 2) * x.size, ((front + back) / 2) * x.size], ways: [r, u, f] };
}
/** The big ones have a low hull with a tower on it. */
const SHAPE: Record<number, (typeof HULL)[number][]> = { 3: [[0.67, 0.16, 0.36, 0.93, 1.02], [0.2, 0, 0.54, 0.6, 0]], 4: [[0.97, 0.21, 0.55, 1.35, 1.75], [0.25, 0, 1.05, 0.8, -0.3]] };
export const boxes = (x: Actor, q: Pose): Box[] => (SHAPE[x.kind] ?? [HULL[x.kind]]).map((h) => box(x, q, h));
