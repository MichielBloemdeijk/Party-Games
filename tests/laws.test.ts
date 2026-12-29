import { expect, test } from "vitest";
import { allGames, rounds } from "../core/server/games.ts";
import { setUpRound } from "../core/server/rounds.ts";
import type { GameDef } from "../core/shared/game.ts";
import { LIVE, RULES, type LawBook, type LawEvent, type LawNews } from "../core/shared/lawbook.ts";
import { LAWS, type Law } from "../core/shared/laws.ts";
import { rngFrom } from "../core/shared/random.ts";
import type { MatchResult } from "../core/shared/result.ts";
import { LIT, TAPED } from "../games/minigames/rules/rocket.ts";

// Every law in every game of the war: it does what it says, and there is always a complete order in the end.
const defs = Object.fromEntries(await Promise.all(allGames.filter((id) => Object.keys(rounds[id]).length).map(async (id) => [id, (await import(`../games/${id}/game.ts`)).default as GameDef<any, any>])));
const modes = Object.keys(defs).flatMap((id) => Object.entries(rounds[id]).filter(([, m]) => m.laws.length).map(([mode, m]) => ({ id, mode, laws: m.laws as Law[], big: m.big, level: m.levels?.[0] })));
const DT = 1 / 60;

interface Set { laws: string[]; n?: number; people?: number; seed?: number; seconds?: number; mode?: string; id?: string; by?: string }
/** A round as the war asks for it. `people` of the players have somebody behind them, who does nothing unless the test does. */
function begin({ id = "minigames", mode = "sheep", laws, n = 6, people = 0, seed = 5, seconds = 60, by = "p0" }: Set) {
  const def = defs[id], sim = def.create({ content: def.store.defaultContent(), rng: rngFrom(seed), emit: () => {}, tell: () => {} }) as any, m = rounds[id][mode];
  const one = (i: number) => ({ id: `p${i}`, name: `P${i}`, color: i, skin: "viking" }), all = Array.from({ length: n }, (_, i) => one(i));
  const book: LawBook = setUpRound(id, def, sim, { id: "r", game: id, mode, level: m.levels?.[0], seconds: m.big ?? seconds, laws, people: all.slice(0, people), bots: all.slice(people), written: laws.map((law) => ({ law: law as Law, title: "So There", by, name: by.toUpperCase() })) });
  for (const p of all.slice(0, people)) { sim.addPlayer(p.id, p.name); sim.enter(p.id); }
  const events: LawEvent[] = [], news: LawNews[] = [];
  book.send = (x) => { if (x.event) events.push(x.event); if (x.news) news.push(structuredClone(x.news)); };
  let result: MatchResult | undefined;
  sim.onResult = (r: MatchResult) => { result = r; };
  sim.startMatch();
  /** Like the room does it: whoever sends nothing still moves when pushed. */
  const drive: Record<string, object> = {};
  const run = (t: number, each?: () => void) => { for (let i = 0; i < t / DT && !result; i++) { each?.(); for (const q of all.slice(0, people)) if (sim.state.players.has(q.id)) sim.apply(q.id, { ...def.idle, ...drive[q.id] }, DT); sim.tick(DT); } };
  const live = () => { while (sim.state.phase === "countdown") sim.tick(DT); };
  return { sim, book, drive, events, news, run, live, p: (i: number) => sim.state.players.get(`p${i}`), get result() { return result; } };
}
/** Plays until the end, and checks what the war needs. */
function whole(set: Set): ReturnType<typeof begin> {
  const g = begin(set), what = `${set.id} ${set.mode} ${set.laws.join(" + ")} with ${set.n ?? 6}`;
  let odd = "";
  const most = (rounds[set.id!][set.mode!].big ?? set.seconds ?? 60) + 45;
  g.run(most, () => { if (!odd) for (const [id, p] of g.sim.state.players) if (!Number.isFinite(p.x + p.y + (p.vx ?? 0) + (p.vy ?? 0)) || Math.hypot(p.x, p.y) > 900) odd = `${what}: ${id} is at ${p.x}, ${p.y}`; });
  expect(odd).toBe("");
  expect(g.result, `${what} never ends`).toBeDefined();
  const places = g.result!.players.map((p) => p.place);
  expect(places, what).toHaveLength(set.n ?? 6);
  // In the minigames people may share a place, also the first one: 1 1 3 4.
  if (set.id === "minigames") { const all = [...places].sort((a, b) => a - b); expect(all.every((p, i) => p === i + 1 || (i > 0 && p === all[i - 1])), `${what}: ${all.join(" ")}`).toBe(true); }
  else expect(places.every((p) => p >= 1 && p <= places.length), what).toBe(true);
  return g;
}

test("every law works in at least one game, and the ones that need watching have rules", () => {
  for (const law of Object.keys(LAWS)) expect(modes.some((m) => m.laws.includes(law as Law)), law).toBe(true);
  for (const law of LIVE) expect(LAWS[law]).toBeDefined();
});

// All pairs in all games take two minutes: LAWS=all. Normally every pair is played in a few games.
const short = modes.filter((m) => !m.big);
test.each(short)("$id $mode: every law alone, and two laws together", ({ id, mode, laws }) => {
  for (const law of laws) whole({ id, mode, laws: [law], people: 0, seed: 11 });
  const turn = short.findIndex((m) => m.id === id && m.mode === mode);
  let seed = 100;
  for (let i = 0; i < laws.length; i++) for (let j = i + 1; j < laws.length; j++) {
    // Two settings together were always fine, and what only the page does can't break anything.
    if (![laws[i], laws[j]].some((l) => LIVE.includes(l))) continue;
    if (process.env.LAWS !== "all" && (i * 7 + j) % 6 !== turn % 6) continue;
    whole({ id, mode, laws: [laws[i], laws[j]], n: 3 + (seed % 5), seed: seed++, seconds: 45 });
  }
}, 120_000);

test.each(short)("$id $mode: twelve players with all laws at once", ({ id, mode, laws }) => { whole({ id, mode, laws, n: 12, seed: 3 }); }, 60_000);
test.each(modes.filter((m) => m.big))("$id $mode: ten players with every law that needs watching", ({ id, mode, laws }) => { whole({ id, mode, laws: laws.filter((l) => LIVE.includes(l)), n: 10, seed: 3 }); }, 60_000);

test("without these laws nothing is different", () => {
  const plain = begin({ laws: [] }), page = begin({ laws: ["dark"] });
  for (const g of [plain, page]) { expect(Object.hasOwn(g.sim, "tick")).toBe(false); }
});

test("what the page shows: the title, the writer, and only the laws of this round", () => {
  const { book } = begin({ laws: ["huge", "loud"], by: "p2" });
  expect(book.news.written).toEqual([{ law: "huge", title: "So There", by: "p2", name: "P2" }, { law: "loud", title: "So There", by: "p2", name: "P2" }]);
});

test("Loud Leader: only somebody who really is ahead", () => {
  const { sim, book, live, run, p } = begin({ id: "crumble", mode: "korace", laws: ["loud"] });
  sim.state.botMode = "still";
  live(); run(2);
  expect(book.news.leader).toBe("");
  p(3).kos = 2; run(1);
  expect(book.news.leader).toBe("p3");
  // As good is not better.
  p(1).kos = 2; run(1);
  expect(book.news.leader).toBe("p3");
  p(1).kos = 3; run(1);
  expect(book.news.leader).toBe("p1");
});

test.each([2, 3, 4, 7, 12])("Handcuffs: %i players are all chained, and nobody gets far away", (n) => {
  const { sim, book, drive, live, run } = begin({ id: "minigames", mode: "sheep", laws: ["cuffs"], n, people: n });
  live();
  const check = () => {
    const { chains } = book.news;
    expect(chains.flat().sort()).toEqual(Array.from({ length: n }, (_, i) => `p${i}`).sort());
    expect(chains.filter((c) => c.length === 3)).toHaveLength(n % 2);
    expect(chains.every((c) => c.length === 2 || c.length === 3)).toBe(true);
  };
  check();
  sim.mini.step = () => {};
  // Everybody runs away from the middle of the arena, in their own direction.
  [...sim.state.players.keys()].forEach((id, i) => { const a = (i / n) * 7; drive[id] = { mx: Math.cos(a), my: Math.sin(a) }; });
  run(4);
  check();
  for (const c of book.news.chains) for (const a of c) for (const b of c) { const p = sim.state.players.get(a), q = sim.state.players.get(b); expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeLessThan(RULES.cuffs.long + 1.6); }
});

test("Handcuffs: whoever is out lets go, and whoever is alone gets a new chain", () => {
  const { sim, book, live, run } = begin({ mode: "sheep", laws: ["cuffs"], n: 4, people: 4 });
  live(); sim.mini.step = () => {};
  const [a, b] = book.news.chains[0];
  for (const x of [a, b]) sim.state.players.get(x).lives = 1;
  sim.out(a); run(0.1);
  expect(book.news.chains).toHaveLength(1);
  run(2);
  expect(book.news.chains.map((c) => c.length)).toEqual([3]);
  // Only three are left, and then two.
  sim.out(b); run(2);
  expect(book.news.chains.map((c) => c.length)).toEqual([2]);
  expect(book.news.chains.flat()).not.toContain(b);
});

test("Trading Places: a warning, then everybody stands where somebody else was, but not right before the end", () => {
  const { sim, events, live, run } = begin({ mode: "sheep", laws: ["swap"], n: 5, people: 5, seconds: 60 });
  live(); sim.mini.step = () => {};
  const where = () => [...sim.state.players.values()].map((p: any) => [p.x, p.y]);
  run(17.2);
  expect(events).toEqual([{ k: "soon", in: 3 }]);
  const before = where();
  run(3);
  expect(events[1].k).toBe("swap");
  const after = where();
  after.forEach((at, i) => { expect(before.some((b) => Math.hypot(b[0] - at[0], b[1] - at[1]) < 0.3)).toBe(true); expect(Math.hypot(before[i][0] - at[0], before[i][1] - at[1])).toBeGreaterThan(0.5); });
  let last = 0, seen = 0;
  run(60, () => { const n = events.filter((e) => e.k === "swap").length; if (n > seen) { seen = n; last = sim.state.timer; } });
  expect(sim.limit - last).toBeGreaterThan(8);
});

test("Trading Places: clans only swap among themselves", () => {
  const { sim, live, run, events } = begin({ id: "breach", mode: "quick", laws: ["swap"], n: 8 });
  live();
  run(21);
  expect(events.some((e) => e.k === "swap")).toBe(true);
  for (const p of sim.state.players.values()) expect(sim.cave.land[Math.floor(p.y) * sim.cave.w + Math.floor(p.x)]).toBe(p.team);
});

test("Musical Statues: whoever moves is launched backwards until they stop, and bots mostly stand still", () => {
  const { sim, drive, events, live, run, p } = begin({ mode: "cheers", laws: ["statues"], n: 6, people: 2 });
  live(); sim.mini.step = () => {};
  const until = (k: string) => { for (let i = 0; i < 1200 && events.at(-1)?.k !== k; i++) run(DT / 2); expect(events.at(-1)!.k).toBe(k); };
  drive.p0 = { mx: 1 };
  until("stop");
  // Letting go in time is fine.
  drive.p0 = {}; until("go");
  const caught = () => events.filter((e) => e.k === "caught").map((e) => (e as { id: string }).id);
  expect(caught()).not.toContain("p0");
  events.length = 0;
  until("stop");
  for (const q of sim.state.players.values()) Object.assign(q, { y: 3, vx: 0 });
  Object.assign(p(0), { x: 0, y: 0 });
  drive.p0 = { mx: 1 }; run(2.8);
  expect(p(0).x).toBeLessThan(-0.5);
  for (let i = 0; i < 300 && !events.some((e) => e.k === "go"); i++) run(DT / 2);
  expect(caught().filter((id) => id === "p0").length).toBeGreaterThan(1);
  expect(caught()).not.toContain("p1");
});

test("Musical Statues: launch, steer, land and get time to let go, even when joining the signal halfway", () => {
  const { book, sim, live, run, drive, p, events, news } = begin({ mode: "rocket", laws: ["statues"], n: 3, people: 2 });
  live();
  // Keep the rockets in our hands until we choose to land.
  sim.mini.step = () => {};
  sim.think = () => ({ mx: 0, my: 1 });
  for (let i = 0; i < 900 && !book.news.freeze; i++) run(DT);
  const until = book.news.freeze!.until;
  expect(until - sim.state.timer).toBeCloseTo(RULES.statues.stop);
  expect(book.news.freeze!.who).toContain("p0");
  run(0.8);
  Object.assign(p(0), { tag: TAPED, aim: 0 });
  Object.assign(p(2), { tag: LIT, aim: 0 });
  drive.p0 = { b: true, my: 1 };
  run(0.2);
  expect(p(0).aim).toBeGreaterThan(0.5);
  expect(p(2).aim).toBeGreaterThan(0.5);
  expect(book.news.freeze).toEqual({ until, who: ["p1"] });
  const count = news.length;
  run(0.2);
  expect(news).toHaveLength(count);
  p(0).tag = 0;
  run(RULES.statues.grace - DT);
  expect(book.news.freeze!.who).toContain("p0");
  const caught = () => events.some((e) => e.k === "caught" && e.id === "p0");
  expect(caught()).toBe(false);
  run(0.1);
  expect(caught()).toBe(true);
  run(2);
  expect(book.news.freeze).toBeUndefined();
  expect(news.at(-1)!.freeze).toBeUndefined();
});

test("A Cold Going Around: the closest one catches it, and everybody near is blown away", () => {
  const { sim, book, events, live, run } = begin({ mode: "cheers", laws: ["cold"], n: 3, people: 3 });
  live(); sim.mini.step = () => {};
  run(3.2);
  const ill = book.news.ill, others = ["p0", "p1", "p2"].filter((x) => x !== ill), [close, far] = others.map((x) => sim.state.players.get(x));
  // Stand in the open aisle. A table would stop the sneeze halfway.
  Object.assign(sim.state.players.get(ill), { x: 0, y: 2 }); Object.assign(close, { x: 1.5, y: 2 }); Object.assign(far, { x: -3, y: 2 });
  run(5);
  expect(events.map((e) => e.k).slice(0, 2)).toEqual(["ah", "sneeze"]);
  expect(book.news.ill).toBe(others[0]);
  expect(close.x).toBeGreaterThan(2.5);
  expect(far.x).toBeLessThan(-3.5);
});

test("Pass It On: the whole round stands still for a moment, only when there are people", () => {
  const bots = begin({ mode: "sheep", laws: ["pass"], n: 4 });
  bots.live(); bots.run(30);
  expect(bots.events).toEqual([]);
  const { sim, book, drive, events, live, run, p } = begin({ mode: "cheers", laws: ["pass"], n: 4, people: 3 });
  live(); run(RULES.pass.first + 0.1);
  expect(events).toEqual([{ k: "pass", for: 6 }]);
  const t = sim.state.timer, x = p(0).x;
  drive.p0 = { mx: 1 }; run(5);
  expect([sim.state.timer, p(0).x]).toEqual([t, x]);
  run(2);
  expect([events.at(-1)!.k, book.held]).toEqual(["on", 0]);
  expect(sim.state.timer).toBeGreaterThan(t);
});

test("Silent Movie: the writer points, with limits", () => {
  const { sim, book, events, live, run } = begin({ mode: "cheers", laws: ["silent"], n: 5, people: 4, by: "p1" });
  book.point("p1", "p0");
  expect(events).toEqual([]);
  live(); run(0.1);
  expect(book.news.judge).toBe("p1");
  const count = () => events.filter((e) => e.k === "judged").length;
  book.point("p1", "p1"); book.point("p1", "p4"); book.point("p1", "nobody"); book.point("p0", "p2"); book.point("eve", "p1");
  expect(events).toEqual([]);
  book.point("p1", "p0"); expect(events).toEqual([{ k: "judged", id: "p0", by: "p1", how: "pie" }]);
  // Not again right away, not even somebody else.
  book.point("p1", "p2"); expect(count()).toBe(1);
  run(RULES.silent.judge + 0.1);
  book.point("p1", "p0"); expect(count()).toBe(1);
  book.point("p1", "p2"); expect(events.at(-1)).toEqual({ k: "judged", id: "p2", by: "p1", how: "peel" });
  run(RULES.silent.judge + 0.1);
  // Two of the others can catch the judge.
  book.point("p0", "p1"); book.point("p0", "p1"); expect(count()).toBe(2);
  book.point("p3", "p1"); expect(count()).toBe(3);
  sim.removePlayer("p1"); run(0.1);
  expect(book.news.judge).toBe("");
});

test("Silent Movie: when a bot wrote it, everybody judges together", () => {
  const { book, events, live, run } = begin({ mode: "cheers", laws: ["silent"], n: 5, people: 3, by: "p4" });
  live(); run(0.1);
  expect(book.news.judge).toBe("");
  book.point("p0", "p2"); expect(events.at(-1)!.k).toBe("vote");
  book.point("p1", "p2"); expect(events.at(-1)!.k).toBe("judged");
});
