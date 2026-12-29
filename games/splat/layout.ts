import { flagSpot, zoneSpots } from "./goals.ts";
import { CELL, cellAt, covered, nodeAt, type Field, type Spot } from "./level.ts";
import { roomsOf } from "./rooms.ts";
import { pushOut } from "./solids.ts";
import { explore, newRoutes, routeTo, terrainOf, viewOf, type Terrain } from "./terrain.ts";

// What makes a field good to play on, in numbers. The reasons are in MAPS.md, and maps.ts shows it all.
// There is no score. A tight map and a wide one are good for different reasons, so every kind has its own questions.

/** A place that a mode is about: ways in, and the share of the field that sees it. */
export interface Goal extends Spot { z: number; ways: number; seen: number }
export interface Layout {
  /** Squares you can stand on, and how many players that is good for. */
  floor: number; players: number;
  /** Seconds from one home to the other for an ordinary class. */
  cross: number;
  /** Ways from home to home that are really different and not much longer than the best one. */
  routes: number;
  /** Buildings and walls that you can run around. */
  loops: number;
  /** Share of the floor with only one way out, and one of those places. */
  dead: number; deadAt: string;
  /** The longest view from an ordinary place and from the best tenth, in metres. */
  view: number; longest: number;
  /** Share of the field that an ordinary place sees, and the best place. */
  sees: number; nest: number;
  /** Ways out of that best place, and where it is. */
  nestWays: number; nestAt: string;
  /** Share of the floor with nothing to hide behind within 4 metres, and the middle of the emptiest part. */
  bare: number; bareAt: string;
  /** Share of the floor above the ground, and the fewest ways up to a roof or platform. */
  high: number; waysUp: number; upAt: string;
  /** Share of the other half that looks right at somebody's home. */
  watched: number;
  /** Where teams can come back: how many places, the squares in the smallest, the metres between the closest two, and which ones see each other. */
  homes: number; smallest: number; apart: number; facing: string[];
  /** The three checkpoints, the five of Hot Spot, and the flags. */
  zones: Goal[]; hills: Goal[]; flags: Goal[];
  /** What it is made of: long or square, and the shares that are under a roof and full of plants. The highest place, in metres. */
  slim: number; inside: number; green: number; top: number;
  /** Seconds between neighbouring checkpoints (the shortest), and to the next hot spot (the longest). */
  zoneStep: number; hillStep: number;
  /** Seconds from the first checkpoint to the last. */
  sites: number;
  /** Seconds until people of both teams can first see each other, when everybody runs. */
  contact: number; contactAt: string;
  /** How far away an ordinary place that you can see is. That is about how far away fights are. */
  fight: number;
  /** Walking from one side to the other: the passages next to each other, from home to home. Things to hide behind do not divide a passage. */
  cuts: { at: number; wide: number[] }[];
  /** Rooms: places behind doors, with their squares and their doors. And how far you can look inside. */
  rooms: { at: string; size: number; doors: number }[]; roomView: number;
  /** Share of the open floor above the ground that has nothing to hide behind. */
  bareUp: number;
  /** Share of the very edge where you can walk in the open, and can you go all the way around without leaving the outer 6 metres? */
  rim: number; ring: boolean;
  /** What is in the middle: a block or wall to run around, a room, or open floor. */
  heart: "block" | "room" | "open";
}

const WALK = 6.5, COVER = 4, ROUND = 5;
/** The squares are walked in straight lines, and people cut corners. */
const SECONDS = (CELL * 0.85) / WALK;
const middle = (l: number[], share = 0.5) => [...l].sort((a, b) => a - b)[Math.min(l.length - 1, Math.floor(l.length * share))] ?? 0;

/** Which of these places touch each other, also at a corner. */
function groups(t: Terrain, nodes: number[], flat = false): number[][] {
  const left = new Set(nodes), out: number[][] = [];
  for (const first of nodes) {
    if (!left.delete(first)) continue;
    const group = [first];
    for (let i = 0; i < group.length; i++) for (const n of left) {
      const a = group[i];
      if (Math.abs(t.x[a] - t.x[n]) < CELL * 1.5 && Math.abs(t.y[a] - t.y[n]) < CELL * 1.5 && (flat || Math.abs(t.z[a] - t.z[n]) < 1.5)) { left.delete(n); group.push(n); }
    }
    out.push(group);
  }
  return out;
}
/** In how many directions can you get away from here? Looks at the places a few steps away, and in how many separate groups they are. */
function waysOut(t: Terrain, from: number): number {
  const seen = new Map([[from, 0]]), queue = [from], edge: number[] = [];
  for (let i = 0; i < queue.length; i++) {
    const far = seen.get(queue[i])!;
    if (far >= ROUND) { edge.push(queue[i]); if (far > ROUND) continue; }
    for (const l of t.field.links[queue[i]]) if (!seen.has(l.to)) { seen.set(l.to, far + 1); queue.push(l.to); }
  }
  // A wide opening counts as more than one.
  return groups(t, edge).reduce((n, g) => n + Math.max(1, Math.floor(g.length / 5)), 0);
}

export function layoutOf(f: Field): Layout {
  const t = terrainOf(f), cells = t.n / 2, near = (p: number, q: number) => Math.hypot(t.x[p] - t.x[q], t.y[p] - t.y[q]), from = (n: number, price: (n: number) => number = () => 1) => { const r = newRoutes(t.n); explore(t, r, n, price); return r; };
  /** The place on the map, so that you can find it: column and row, from 0. */
  const say = (n: number) => `column ${(n % cells) % f.cols}, row ${Math.floor((n % cells) / f.cols)}`, nodes = (g: Spot[]) => g.map((s) => nodeAt(f, s.x, s.y, 0));
  const heart = (g: number[]) => { const x = g.reduce((n, p) => n + t.x[p], 0) / g.length, y = g.reduce((n, p) => n + t.y[p], 0) / g.length; return g.reduce((a, b) => (Math.hypot(t.x[b] - x, t.y[b] - y) < Math.hypot(t.x[a] - x, t.y[a] - y) ? b : a)); };
  const homes = [f.starts[1], f.starts[2], ...f.havens].map(nodes), [A, B] = homes.map(heart), a = from(A).price, b = from(B).price;
  const floor = [...a.keys()].filter((n) => t.ok[n] && Number.isFinite(a[n])), N = floor.length, sees = (n: number) => viewOf(t, n);
  const seenBy = (n: number) => { const v = sees(n); return floor.reduce((k, m) => k + v[m], 0) / N; }, share = floor.map(seenBy), best = share.indexOf(Math.max(...share)), ways = floor.map((n) => waysOut(t, n));

  // Walk, make everything close to that way expensive, and walk again, until there is nothing new.
  let routes = 0;
  const walked = new Set<number>(), used = new Set<number>();
  for (let k = 0; k < 8; k++) {
    const way = routeTo(from(A, (n) => (used.has(n) ? 6 : 1)), B), mid = way.filter((n) => near(n, A) > 9 && near(n, B) > 9);
    if (way.length <= b[A] * 1.6 && mid.filter((n) => used.has(n)).length < mid.length * 0.4) routes++;
    for (const n of mid) { walked.add(n); for (const m of floor) if (near(n, m) < 5) used.add(m); }
  }

  // Walls that are high enough to hide somebody, and stand free.
  const free = groups(t, [...Array(cells).keys()].filter((n) => /[wW#H2-9]/.test(cellAt(f, n))), true).filter((g) => g.length > 1 && !g.some((n) => { const c = n % f.cols, r = Math.floor(n / f.cols); return !c || !r || c === f.cols - 1 || r === f.rows - 1; }));
  const cover = f.solids.filter((s) => s.z1 - s.lo > 1 && s.kind !== "ramp"), bare = floor.filter((n) => !cover.some((s) => s.z1 > t.z[n] + 1 && s.z0 < t.z[n] + 0.5 && pushOut(s, t.x[n], t.y[n], COVER))), empty = groups(t, bare).sort((p, q) => q.length - p.length)[0];
  const up = groups(t, floor.filter((n) => t.z[n] > 2)).filter((g) => g.length > 2).map((g) => { const on = new Set(g); return { at: say(heart(g)), ways: groups(t, floor.filter((n) => !on.has(n) && f.links[n].some((l) => on.has(l.to)))).length }; }).sort((p, q) => p.ways - q.ways);
  const theirs = floor.filter((n) => b[n] < a[n]), pairs = homes.flatMap((g, i) => homes.slice(i + 1).map((h) => [g, h] as const));

  // The first moment that somebody of one team sees somebody of the other.
  const early = (d: ArrayLike<number>) => floor.filter((n) => d[n] <= b[A] * 0.75).sort((p, q) => d[p] - d[q]), ours = early(a), others = early(b);
  let contact = Infinity, contactAt = "";
  for (const n of ours) { if (a[n] >= contact) break; const v = sees(n); for (const m of others) { if (Math.max(a[n], b[m]) >= contact) break; if (v[m]) { contact = Math.max(a[n], b[m]); contactAt = `${say(n)} and ${say(m)}`; } } }
  const fight = middle(floor.filter((_, i) => i % 3 === 0).map((n) => { const v = sees(n); return middle(floor.filter((m) => v[m] && m !== n).map((m) => near(n, m))); }));

  const ground = (c: number, r: number) => { const ch = f.grid[r]?.[c] ?? "#"; return !/[wW#H2-9=]/.test(ch) || (ch === "=" && a[r * f.cols + c] < Infinity); }, cuts: Layout["cuts"] = [];
  const first = Math.max(...f.starts[1].map((h) => Math.floor((h.x + f.hx) / CELL))) + 2;
  for (let c = first; c < f.cols - first; c++) {
    const wide: number[] = [];
    for (let r = 0, n = 0; r <= f.rows; r++) { if (r < f.rows && ground(c, r)) n++; else { if (n) wide.push(n * CELL); n = 0; } }
    cuts.push({ at: c, wide });
  }
  const rooms = roomsOf(f).list.map((r) => ({ at: say(heart(r.cells)), size: r.cells.length, doors: r.doors })), inRoom = new Set(roomsOf(f).list.flatMap((r) => r.cells));

  // Walk around in the outer three squares, from one side of a line at the top to the other side of it.
  const edge = (n: number) => { const c = n % f.cols, r = Math.floor(n / f.cols); return Math.min(c, r, f.cols - 1 - c, f.rows - 1 - r); }, outside = (n: number) => n < cells && !!t.ok[n] && a[n] < Infinity && !covered(f, n), half = f.cols >> 1;
  const rims = [...Array(cells).keys()].filter((n) => edge(n) === 0), round = [0, 1, 2].map((r) => r * f.cols + half).filter(outside), went = new Set(round);
  for (let i = 0; i < round.length; i++) for (const l of f.links[round[i]]) {
    const c = round[i] % f.cols, to = l.to % f.cols, top = l.to < f.cols * 3;
    if (went.has(l.to) || !outside(l.to) || edge(l.to) > 2 || (top && c === half && to === half - 1)) continue;
    went.add(l.to); round.push(l.to);
  }
  const ring = round.some((n) => n < f.cols * 3 && n % f.cols === half - 1), rim = rims.filter(outside).length / rims.length;

  const above = floor.filter((n) => t.z[n] > 2), core = [Math.floor((cells - 1) / 2), Math.ceil((cells - 1) / 2)].concat(f.rows % 2 ? [] : [cells / 2 - f.cols / 2, cells / 2 + f.cols / 2].map(Math.floor)).map((n) => cellAt(f, n));

  const goal = (s: Spot & { z: number }): Goal => { const n = nodeAt(f, s.x, s.y, s.z + 0.1); return { x: s.x, y: s.y, z: s.z, ways: waysOut(t, n), seen: seenBy(n) }; };
  const zones = zoneSpots(f, 3).map(goal), hills = zoneSpots(f, 5).map(goal), flags = [1, 2].map((team) => goal(flagSpot(f, team)));
  const time = (p: Goal, q: Goal) => from(nodeAt(f, p.x, p.y, p.z + 0.1)).price[nodeAt(f, q.x, q.y, q.z + 0.1)] * SECONDS, order = [2, 1, 3, 4, 0], turn = [2, 3, 1, 0, 4];
  return {
    floor: N, players: Math.round(N / 60), cross: b[A] * SECONDS, routes, loops: free.length,
    dead: ways.filter((n) => n < 2).length / N, deadAt: say(floor[Math.max(0, ways.findIndex((n) => n < 2))]), view: middle(floor.map((n) => t.far[n])), longest: middle(floor.map((n) => t.far[n]), 0.9),
    sees: middle(share), nest: share[best], nestWays: ways[best], nestAt: say(floor[best]),
    bare: bare.length / N, bareAt: empty ? say(heart(empty)) : "", high: floor.filter((n) => t.z[n] > 1).length / N, waysUp: up[0]?.ways ?? 0, upAt: up[0]?.at ?? "",
    watched: theirs.filter((n) => homes[0].some((h) => sees(n)[h])).length / Math.max(1, theirs.length),
    homes: homes.length, smallest: Math.min(...homes.map((g) => g.length)), apart: Math.min(...pairs.map(([g, h]) => Math.min(...g.flatMap((p) => h.map((q) => near(p, q)))))), facing: pairs.flatMap(([g, h]) => { const p = g.find((n) => h.some((q) => sees(n)[q])); return p === undefined ? [] : [`${say(p)} and ${say(h.find((q) => sees(p)[q])!)}`]; }),
    contact: contact * SECONDS, contactAt, sites: time(zones[0], zones[2]), fight, cuts, rooms, roomView: middle(floor.filter((n) => inRoom.has(n)).map((n) => t.far[n]), 0.9), bareUp: above.filter((n) => bare.includes(n)).length / Math.max(1, above.length), rim, ring,
    heart: core.some((c) => /[wW#H2-9oOTx]/.test(c)) ? "block" : core.some((c) => c === "," || c === "d") ? "room" : "open",
    slim: Math.max(f.hx, f.hy) / Math.min(f.hx, f.hy), inside: floor.filter((n) => n < cells && covered(f, n)).length / Math.max(1, floor.filter((n) => n < cells).length), green: [...f.grid.join("")].filter((c) => "TH".includes(c)).length / cells, top: Math.max(...floor.map((n) => t.z[n])),
    zones, hills, flags, zoneStep: Math.min(...zones.slice(1).map((z, i) => time(zones[i], z))), hillStep: Math.max(...[order, turn].flatMap((o) => o.map((i, k) => time(hills[i], hills[o[(k + 1) % 5]])))),
  };
}

export const KINDS = {
  basic: "Basic: small, open and quick to learn",
  close: "Close quarters: doors, corners and short fights",
  house: "House: rooms with many doors, and a roof",
  lanes: "Three lanes: a long one, a middle that decides, and a tight one",
  street: "Street: open in the middle, with houses to go through",
  line: "Line: the fight moves up and down one long way",
  wild: "Open country: no walls, only things to hide behind",
  yard: "Maze: rows that you look along, and never far",
  fort: "Fort: a place worth holding, with ways in on all sides",
  large: "Large: for many players, with a front that moves",
} as const;
export type Kind = keyof typeof KINDS;
/** What the built-in fields want to be. */
export const kindOf = (id: string): Kind => (({ speedball: "basic", dock: "basic", killhouse: "close", lodge: "house", crossing: "lanes", street: "street", terminal: "line", woods: "wild", yard: "yard", castle: "fort", paintburg: "large" }) as Record<string, Kind>)[id] ?? "basic";
/** One question about a field: what was measured, what it should be, and what to do when it is not. */
export interface Answer { ask: string; got: string; want: string; good: boolean; todo: string }

/** The questions for one kind of field. Good answers do not make a good map: go and look at it. */
export function judge(l: Layout, kind: Kind): Answer[] {
  const out: Answer[] = [], pct = (n: number) => `${Math.round(n * 100)}%`, sec = (n: number) => `${n.toFixed(1)} s`, m = (n: number) => `${n.toFixed(0)} m`;
  const between = (ask: string, n: number, lo: number, hi: number, show: (n: number) => string, todo: string) => out.push({ ask, got: show(n), want: lo <= 0 ? `up to ${show(hi)}` : hi === Infinity ? `${show(lo)} or more` : `${show(lo)} to ${show(hi)}`, good: n >= lo - 1e-9 && n <= hi + 1e-9, todo });
  const count = (n: number) => String(Math.round(n * 10) / 10), few = [...l.rooms].sort((p, q) => p.doors - q.doors)[0], doors = l.rooms.reduce((n, r) => n + r.doors, 0) / Math.max(1, l.rooms.length);
  const mid = l.cuts.slice(Math.floor(l.cuts.length * 0.3), Math.ceil(l.cuts.length * 0.7)), lanes = middle(mid.map((c) => c.wide.length)), widest = middle(mid.map((c) => Math.max(...c.wide))), thin = [...l.cuts].sort((p, q) => p.wide.reduce((a, b) => a + b, 0) - q.wide.reduce((a, b) => a + b, 0))[0];
  // These hold everywhere: nobody wants to be trapped, or shot while coming back.
  between("Floor with only one way out", l.dead, 0, 0.03, pct, `Give it another door, like at ${l.deadAt}.`);
  between("Other half that looks at a home", l.watched, 0, kind === "basic" || kind === "wild" ? 0.35 : 0.22, pct, "Put a wall in front of home.");
  if (l.homes > 2) between("Places to come back that see each other", l.facing.length, 0, kind === "large" ? 9 : 0, count, `Put something in between: ${l.facing[0]}.`);
  // A way around everything makes every field feel like a box with things in it. In a garden, a forest or something tiny it is fine.
  if (!["basic", "house", "wild"].includes(kind)) out.push({ ask: "A free way all around the edge", got: `${l.ring ? "yes" : "no"}, ${pct(l.rim)} of the edge is open`, want: "no, and up to 80%", good: !l.ring && (l.rim <= 0.8 || kind === "close"), todo: "Let buildings stand against the edge, 6 metres deep or more." });
  const contact = (lo: number, hi: number) => between("First sight of the other team", l.contact, lo, hi, sec, l.contact < lo ? `Block the view between ${l.contactAt}.` : "Make it smaller, or open the middle.");
  const fights = (lo: number, hi: number) => between("Usual distance of a fight", l.fight, lo, hi, m, l.fight > hi ? "Break up the views." : "Open it up a little.");
  const roomy = (rooms: number, avg: number) => {
    between("Rooms", l.rooms.length, rooms, Infinity, count, "Divide it with walls and doors.");
    between("Doors of a room", doors, avg, 6, count, "Add doors, so that you can come from behind.");
    between("Doors of the worst room", few?.doors ?? 0, 2, Infinity, count, `Give the room at ${few?.at} another door.`);
  };
  const roofs = () => { if (l.high > 0.03) { between("Ways up to a roof", l.waysUp, 2, Infinity, count, `Add stairs at ${l.upAt}.`); between("Roof without anything to hide behind", l.bareUp, 0, 0.45, pct, "Let a chimney stick out (a 3), or make the roof smaller."); } };
  const goals = (ways: number) => { for (const [name, list] of [["checkpoint", l.zones], ["flag", l.flags]] as const) { const worst = [...list].sort((p, q) => p.ways - q.ways)[0]; between(`Ways to the hardest ${name}`, worst.ways, ways, Infinity, count, `Open up ${worst.x.toFixed(0)}, ${worst.y.toFixed(0)}.`); } };
  if (kind === "basic") { contact(0.5, 4); fights(8, 22); between("Longest views", l.longest, 0, 48, m, "Break up the longest one."); goals(3); }
  if (kind === "close") { contact(1, 4.5); fights(5, 13); roomy(4, 2.5); between("Longest views", l.longest, 0, 34, m, "Shift a door, so that they are not in line."); between("Seen from the best place", l.nest, 0, 0.5, pct, `Close a wall near ${l.nestAt}.`); }
  if (kind === "house") { contact(2, 7); fights(5, 16); roomy(8, 3); between("Looking through the rooms", l.roomView, 0, 32, m, "Shift doors, so that they are not in line."); between("Floor that is inside", l.inside, 0.3, 0.7, pct, "Change the size of the house."); roofs(); goals(3); }
  if (kind === "lanes") {
    contact(3.5, 8); between("Passages next to each other in the middle", lanes, 3, 5, count, "It should be three lanes, and a way between them."); between("Widest passage", widest, 8, 20, m, "Lanes wider than this are fields.");
    between("Longest views, in the long lane", l.longest, 36, 58, m, "A sniper needs one lane, and not more than one."); between("Usual view", l.view, 12, 36, m, "The other lanes should be shorter."); between("From one site to the other", l.sites, 4, 10, sec, "Move the sites, or the way between them."); goals(3);
  }
  if (kind === "street") { contact(1.5, 6); between("Passages next to each other", lanes, 3, 9, count, "Ways through the houses and around the back."); between("Width of the street", widest, 8, 20, m, "Narrow enough to cross, wide enough to be risky."); roomy(6, 3); between("Longest views, along the street", l.longest, 34, 60, m, "Park a bus in it."); roofs(); goals(3); }
  if (kind === "line") { contact(3, 9); between("Passages at the narrowest point", thin.wide.length, 2, 5, count, `Add a door at column ${thin.at}.`); between("Long and narrow", l.slim, 2.2, 5, count, "Make it longer."); fights(6, 20); between("From one checkpoint to the next", l.zoneStep, 2.5, 9, sec, "Move the P."); roomy(4, 2.5); }
  if (kind === "wild") { contact(1.5, 7); fights(9, 26); between("Floor with nothing to hide behind", l.bare, 0, 0.3, pct, `Plant something at ${l.bareAt}.`); between("Usual view", l.view, 0, 40, m, "More trees."); }
  if (kind === "yard") { contact(2, 7); fights(7, 20); between("Buildings to run around", l.loops, 8, Infinity, count, "Break up a row."); between("Longest views", l.longest, 0, 52, m, "Shift a row."); roofs(); }
  if (kind === "fort") { contact(2, 7); between("Ways to the middle", l.zones[1].ways, 3, Infinity, count, "Another gate."); between("Field that the best place sees", l.nest, 0.2, 0.62, pct, "It should be worth holding, and not more than that."); roofs(); }
  if (kind === "large") { between("Buildings to run around", l.loops, 12, Infinity, count, "More of them."); between("Floor with nothing to hide behind", l.bare, 0, 0.45, pct, `Something at ${l.bareAt}.`); between("From one checkpoint to the next", l.zoneStep, 3, 14, sec, "Move the P."); }
  return out;
}

/** What the skeleton of a field is, in numbers from about 0 to 1: how many ways there are at every step from home to home, how wide they are, what is in the middle, and how far you see. */
function bones(l: Layout): number[] {
  const part = (k: number) => l.cuts.slice(Math.floor((l.cuts.length * k) / 6), Math.floor((l.cuts.length * (k + 1)) / 6)), mean = (n: number[]) => n.reduce((a, b) => a + b, 0) / Math.max(1, n.length);
  const ways = [0, 1, 2].map((k) => mean(part(k).map((c) => c.wide.length)) / 6), wide = [0, 1, 2].map((k) => mean(part(k).map((c) => Math.max(0, ...c.wide))) / 40);
  return [...ways, ...wide, l.heart === "open" ? 0 : l.heart === "room" ? 0.4 : 0.8, l.rooms.length / 12, l.inside * 2, l.fight / 25, l.contact / 10, Math.log2(l.floor / 200) / 3, l.high * 2, l.slim / 2 - 0.5];
}
/** How different two skeletons are. Below 0.4 they play the same, whatever they look like. */
export const apartness = (a: Layout, b: Layout): number => Math.hypot(...bones(a).map((n, i) => n - bones(b)[i]));
