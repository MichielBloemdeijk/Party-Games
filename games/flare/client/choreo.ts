/**
 * Where every ship is during a battle in the film. No graphics here, so that a test can check that nothing ever flies through anything else.
 * Everything is on a stage of its own: x to the right of the camera, y up, and z towards the camera. Time is in seconds.
 */
export type V3 = [x: number, y: number, z: number];
/** Half of the size of a ship, by kind: to the side, down, up, back, front. */
export const HULL: Record<number, [side: number, down: number, up: number, back: number, front: number]> = { 0: [0.25, 0.25, 0.27, 0.25, 0.25], 1: [0.53, 0.09, 0.22, 0.45, 0.58], 2: [0.48, 0.13, 0.29, 0.67, 1.1], 3: [0.67, 0.16, 0.54, 0.93, 1.02], 4: [0.97, 0.21, 1.05, 1.35, 1.75] };
/** The biggest ship of a fleet, by strength: which kind, and how large it is on the stage. 0 is a station that protects a system without a fleet. */
const LEAD: [kind: number, size: number][] = [[0, 3.6], [1, 1.15], [2, 0.92], [3, 1], [4, 0.84]];
/** The small ships around it. */
const ESCORTS: [kind: number, size: number][][] = [[], [[1, 0.52], [1, 0.52]], [[1, 0.5], [1, 0.5], [1, 0.5]], [[1, 0.5], [1, 0.5], [1, 0.5], [1, 0.5]], [[2, 0.5], [2, 0.5], [1, 0.5], [1, 0.5], [1, 0.5]]];
export const BEATS = { arrive: 0.4, pass: 0.42, turn: 1.25, guns: 1.45, kill: 2.25, freeze: 0.13, slow: 0.45 };

export interface Party { by: number; strength: number; /** What is left of it. */ left: number; /** Planets and shields, without a fleet. */ station: boolean }
export interface Actor { side: number; lead: boolean; n: number; kind: number; size: number; home: V3; from: number }
export interface Pose { x: number; y: number; z: number; /** The way it looks. */ dx: number; dy: number; dz: number; bank: number; burn: number; stretch: number; on: boolean }
export interface Gun { t: number; side: number; to: number; /** The ship that shoots, and what: small shots, heavy ones, or a beam. */ actor: number; look: "tracer" | "bolt" | "beam"; last: boolean }
export interface Stage { parties: Party[]; actors: Actor[]; at: V3[]; long: number[]; /** From the first side to the second. */ axis: V3; guns: Gun[]; /** How far the camera is. */ far: number; draw: boolean; tall: boolean }

const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a: V3, b: V3): V3 => add(a, b, -1), len = (a: V3) => Math.hypot(...a), unit = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)), smooth = (v: number) => { const x = clamp(v); return x * x * (3 - 2 * x); }, out = (v: number) => 1 - (1 - clamp(v)) ** 3;
export const TAN = Math.tan((18 * Math.PI) / 180);

/** Builds the stage. On an upright screen one side is below and close to you, and the other is above and further away. */
export function stage(parties: Party[], aspect: number): Stage {
  const tall = aspect < 0.8, kinds = parties.map((p) => LEAD[p.station ? 0 : Math.min(4, Math.max(1, p.strength))]), long = kinds.map(([k, s]) => (HULL[k][3] + HULL[k][4]) * s), axis: V3 = tall ? unit([0.4, 0.62, -0.68]) : unit([1, 0.05, -0.16]);
  const gap = Math.max(1.35, ...long), sep = gap + (long[0] + (long[1] ?? long[0])) / 2, mid = (long[0] - (long[1] ?? long[0])) / 4;
  const at: V3[] = parties.map((_, n) => n === 0 ? add([0, 0, 0], axis, -sep / 2 + mid) : n === 1 ? add([0, 0, 0], axis, sep / 2 + mid) : tall ? [-0.9 - long[2] * 0.3, 0.05, -gap * 1.7 - long[2]] : [0.1, 1.15, -gap - long[2] * 0.7]);
  const actors: Actor[] = [];
  parties.forEach((p, side) => {
    const foe = at[side === 0 ? 1 : 0] ?? add(at[side], axis, 3), go = unit(sub(foe, at[side])), w = unit(cross(go, [0, 1, 0])), up = cross(w, go), [kind, size] = kinds[side], L = long[side], wide = HULL[kind][0] * size;
    actors.push({ side, lead: true, n: 0, kind, size, home: at[side], from: 0.02 * side });
    if (p.station) return;
    ESCORTS[Math.min(4, p.strength)].forEach(([k, s], n) => {
      const row = Math.floor(n / 2), hand = n % 2 ? -1 : 1;
      actors.push({ side, lead: false, n, kind: k, size: s, home: add(add(add(at[side], w, hand * (wide + HULL[k][0] * s + 0.12 + row * 0.12)), go, -L * 0.1 - row * 0.62), up, 0.04 + row * 0.16), from: 0.05 + 0.05 * n });
    });
  });
  const draw = parties.every((p) => p.left <= 0) || (parties.length > 1 && parties.filter((p) => !p.station).every((p) => p.left < p.strength) && parties.filter((p) => p.left > 0).length !== 1), guns: Gun[] = [], B = BEATS;
  actors.forEach((x, i) => {
    const to = x.side === 0 ? 1 : 0; if (!parties[to]) return;
    if (!x.lead) for (let k = 0; k < 6; k++) guns.push({ t: passAt(x) + B.turn * (0.16 + k * 0.05), side: x.side, to, actor: i, look: "tracer", last: false });
    else {
      const p = parties[x.side], look = p.station ? "bolt" : p.strength >= 4 ? "beam" : p.strength >= 2 ? "bolt" : "tracer", all = look === "tracer" ? 9 : 3, first = B.guns - 0.55 + x.side * 0.14;
      for (let k = 0; k < all; k++) guns.push({ t: first + (k * (B.kill - 0.26 - first)) / all, side: x.side, to, actor: i, look, last: false });
      // The last one is for whoever wins, and in a draw for both.
      if (p.left > 0 || draw) guns.push({ t: B.kill - (look === "beam" ? 0.12 : 0.2), side: x.side, to: draw ? to : parties.findIndex((q, n) => n !== x.side && q.left <= 0) < 0 ? to : parties.findIndex((q, n) => n !== x.side && q.left <= 0), actor: i, look: look === "tracer" ? "bolt" : look, last: true });
    }
  });
  guns.sort((x, y) => x.t - y.t);
  const out: Stage = { parties, actors, at, long, axis, guns, far: 4.6, draw, tall };
  // Far enough for all the big ships to be inside the picture, with room at the edges.
  for (let k = 0; k < 40 && actors.some((x) => x.lead && !fits(out, x, aspect)); k++) out.far *= 1.04;
  return out;
}
const passAt = (x: Actor) => BEATS.pass + x.n * 0.1 + x.side * 0.06;
/** Real seconds become seconds of the battle: at the last blow everything stands still for a moment, and then goes on slowly. */
export function clockOf(t: number): number {
  const { kill, freeze, slow } = BEATS;
  return t < kill ? t : t < kill + freeze ? kill : t < kill + freeze + slow ? kill + (t - kill - freeze) * 0.45 : kill + slow * 0.45 + (t - kill - freeze - slow);
}

function place(s: Stage, x: Actor, t: number): V3 {
  const B = BEATS, me = s.at[x.side], foe = s.at[x.side === 0 ? 1 : 0] ?? add(me, s.axis, 3), go = unit(sub(foe, me)), w = unit(cross(go, [0, 1, 0])), up = cross(w, go), p = s.parties[x.side];
  let v = add(x.home, up, Math.sin(t * 1.9 + x.n * 1.7 + x.side * 2) * (x.kind ? 0.035 : 0.015));
  if (x.kind) v = add(v, go, -9 * (1 - out((t - x.from) / B.arrive)));
  if (!x.lead) {
    const u = (t - passAt(x)) / B.turn;
    if (u > 0 && u < 1) {
      // Over the other fleet for one side and below it for the other, round it, and back.
      const f = smooth(u * 0.5 + u * u * (3 - 2 * u) * 0.5) * Math.PI * 2, k = (1 - Math.cos(f)) / 2, hull = LEAD[s.parties[x.side === 0 ? 1 : 0]?.station ? 0 : Math.min(4, Math.max(1, s.parties[x.side === 0 ? 1 : 0]?.strength ?? 1))], over = x.side === 0 ? HULL[hull[0]][2] * hull[1] + 0.38 : x.side === 1 ? -(HULL[hull[0]][1] * hull[1] + 0.42) : HULL[hull[0]][2] * hull[1] + 0.95, hand = x.n % 2 ? -1 : 1, deep = len(sub(foe, x.home)) * (0.93 - 0.09 * x.n) * (x.side > 1 ? 0.5 : 1);
      v = add(add(add(v, go, k * deep), up, (over + 0.1 * x.n * Math.sign(over)) * Math.sin(Math.min(1, k * 2.2) * Math.PI / 2)), w, hand * Math.sin(f) * (0.5 + 0.1 * x.n) - hand * k * HULL[1][0]);
    }
  } else if (x.kind) v = add(v, go, 0.12 * smooth((t - 0.4) / 1.4));
  // The recoil of its own guns.
  if (x.lead) for (const g of s.guns) if (g.side === x.side && s.actors[g.actor] === x && g.look !== "tracer" && t > g.t) v = add(v, go, -0.14 * (g.last ? 1.5 : 1) * Math.exp(-(t - g.t) * 5) * (1 - Math.exp(-(t - g.t) * 40)));
  const after = t - B.kill;
  if (after > 0 && x.kind) {
    if (s.draw && p.left > 0) { const k = after * after * 1.5 + after * 0.25; v = add(add(add(v, go, -k * 1.2), w, (x.side ? 1 : -1) * k * 0.7), up, k * 0.35); }
    else if (p.left > 0) v = add(v, go, 0.3 * smooth(after / 1.1));
  }
  return v;
}
const EMPTY = (): Pose => ({ x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 1, bank: 0, burn: 0.5, stretch: 0, on: true });
/** Where a ship is at this moment. Ships that lose are gone after the last blow, the small ones a bit later. */
export function pose(s: Stage, x: Actor, t: number, o: Pose = EMPTY()): Pose {
  const B = BEATS, p = s.parties[x.side], v = place(s, x, t), a = place(s, x, t - 0.02), b = place(s, x, t + 0.02), foe = s.at[x.side === 0 ? 1 : 0] ?? add(s.at[x.side], s.axis, 3), go = unit(sub(foe, s.at[x.side])), way = sub(b, a), speed = len(way) / 0.04, u = (t - passAt(x)) / B.turn, busy = !x.lead && u > 0 && u < 1, after = t - B.kill;
  o.x = v[0]; o.y = v[1]; o.z = v[2]; o.stretch = 0;
  let d = go;
  if (busy) { const k = clamp(speed / 1.5) * smooth(u * 9) * smooth((1 - u) * 5); d = unit(add([go[0] * (1 - k), go[1] * (1 - k), go[2] * (1 - k)], unit(way), k)); }
  if (after > 0 && s.draw && p.left > 0 && x.kind) d = unit(add([go[0] * (1 - smooth(after * 2.2)), go[1], go[2] * (1 - smooth(after * 2.2))], unit(way), smooth(after * 2.2)));
  o.dx = d[0]; o.dy = clamp(d[1], -0.75, 0.75); o.dz = d[2];
  // It leans into its turn.
  const next = sub(place(s, x, t + 0.1), b), turn = way[0] * next[2] - way[2] * next[0], flat = Math.hypot(way[0], way[2]) * Math.hypot(next[0], next[2]) || 1;
  o.bank = busy ? clamp((turn / flat) * 3.2, -1.25, 1.25) : after > 0 && s.draw ? (x.side ? -0.7 : 0.7) * smooth(after * 2) : 0.06 * Math.sin(t * 1.3 + x.n + x.side);
  o.burn = 0.45 + clamp(speed * 0.14, 0, 1.5); if (t < x.from + B.arrive) { o.stretch = clamp((x.from + B.arrive - t) * 3, 0, 1.4); o.burn = 1.8; }
  o.on = t >= x.from && !(p.left <= 0 && after > (x.lead ? 0 : 0.12 + 0.11 * x.n));
  return o;
}
/** The box around a ship: its middle, half of its size, and the way each side points. */
export interface Box { mid: V3; half: V3; ways: [V3, V3, V3] }
export function box(x: Actor, q: Pose): Box {
  const [side, down, up, back, front] = HULL[x.kind], f = unit([q.dx, q.dy, q.dz]), r0 = unit(cross([0, 1, 0], f)), u0 = cross(f, r0), c = Math.cos(q.bank), n = Math.sin(q.bank), r = add([r0[0] * c, r0[1] * c, r0[2] * c], u0, n), u = add([u0[0] * c, u0[1] * c, u0[2] * c], r0, -n);
  return { mid: add(add([q.x, q.y, q.z], u, ((up - down) / 2) * x.size), f, ((front - back) / 2) * x.size), half: [side * x.size, ((up + down) / 2) * x.size, ((front + back) / 2) * x.size], ways: [r, u, f] };
}
export const corners = (b: Box): V3[] => [-1, 1].flatMap((i) => [-1, 1].flatMap((j) => [-1, 1].map((k) => add(add(add(b.mid, b.ways[0], i * b.half[0]), b.ways[1], j * b.half[1]), b.ways[2], k * b.half[2]))));
const AT = [0.5, 1.4, 2.2];
const fits = (s: Stage, x: Actor, aspect: number): boolean => AT.every((t) => { const c = lens(s, t, 3.4, 1); return corners(box(x, pose(s, x, t))).every((v) => { const w = c.far - v[2]; return Math.abs(v[0]) < w * TAN * aspect * 0.86 && Math.abs(v[1]) < w * TAN * 0.68; }); });
/** What the camera does: a slow orbit with the breath of a hand, and a push towards the wreck. */
export function lens(s: Stage, t: number, long: number, spin: number): { turn: number; far: number; x: number; y: number } {
  const u = clamp(t / long), push = smooth((t - BEATS.kill) / 0.7), lost = s.draw ? -1 : s.parties.findIndex((p) => p.left <= 0), to = lost >= 0 ? s.at[lost] : ([0, 0, 0] as V3);
  return { turn: spin * (0.17 * u - 0.085) + 0.008 * Math.sin(t * 1.7), far: s.far * (1.04 - 0.05 * u - 0.2 * push * Number(lost >= 0)), x: to[0] * 0.42 * push + 0.02 * Math.sin(t * 2.3), y: to[1] * 0.42 * push + 0.016 * Math.sin(t * 3.1) };
}
