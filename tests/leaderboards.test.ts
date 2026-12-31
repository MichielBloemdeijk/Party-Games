import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, onTestFinished, test, vi } from "vitest";
import { allGames } from "../core/server/games.ts";
import { History } from "../core/server/history.ts";
import { playerId } from "../core/server/player.ts";
import { eveningOf, scoreOf, strengths, type Contest } from "../core/server/ranking.ts";
import { Tally } from "../core/server/tally.ts";
import { compare } from "../core/shared/fair.ts";
import type { GameDef } from "../core/shared/game.ts";
import { rngFrom } from "../core/shared/random.ts";
import type { MatchResult, PlayerResult, Report } from "../core/shared/result.ts";
import { COMMON, defineStats, killRatio, type BoardQuery, type GameStats, type StatInfo, type Tallied } from "../core/shared/stats.ts";
import crumble from "../games/crumble/game.ts";

afterEach(() => { vi.useRealTimers(); });
const games = await Promise.all(allGames.map(async (id) => ({
  id, def: (await import(`../games/${id}/game.ts`)).default as GameDef<any, any>, stats: existsSync(`games/${id}/stats.ts`) ? (await import(`../games/${id}/stats.ts`)).default as GameStats : undefined,
})));

// ---------------------------------------------------------------- strength

/** A match without teams, best first. */
const ffa = (ids: string, evening = "a"): Contest => ({ evening, sides: ids.split(" ").map((id, i) => ({ ids: [id], place: i + 1 })) });
const repeat = <T>(n: number, make: (i: number) => T) => Array.from({ length: n }, (_, i) => make(i));
const order = (list: Contest[], fading = false) => [...strengths(list, fading)].filter(([id]) => id).sort((a, b) => b[1].value - a[1].value).map(([id]) => id).join(" ");

test("whoever wins more is stronger, however often they play", () => {
  // Ann plays twice as much as Bob, but Bob does better.
  expect(order([...repeat(10, () => ffa("bob ann cat dan")), ...repeat(10, (i) => ffa(i % 2 ? "ann cat dan" : "cat ann dan"))])).toBe("bob ann cat dan");
  const s = strengths(repeat(6, () => ffa("ann bob")), false);
  expect(scoreOf(s.get("ann")!.value)).toBeGreaterThan(50);
  expect(s.get("ann")!.matches).toBe(6);
  expect(strengths([], true).size).toBe(0);
});
test("beating somebody weak all the time does not help much, and neither does a second tab", () => {
  // Bob is a bit better than Ann. Dan always loses.
  const real = repeat(30, (i) => ffa(i % 3 ? "bob ann cat dan" : "ann bob cat dan"));
  expect(order(real)).toBe("bob ann cat dan");
  expect(order([...real, ...repeat(40, () => ffa("ann dan"))])).toBe("bob ann cat dan");
  expect(order([...real, ...repeat(40, () => ffa("ann tab"))]).split(" ").slice(0, 2)).toEqual(["bob", "ann"]);
});
test("a draw is no win, and in teams your team mates matter", () => {
  const draw = strengths(repeat(9, () => ({ evening: "a", sides: [{ ids: ["ann"], place: 1 }, { ids: ["bob"], place: 1 }] })), false);
  expect(draw.get("ann")!.value).toBeCloseTo(draw.get("bob")!.value);
  // Ann wins with anybody, so she is why they win.
  const team = (a: string[], b: string[]) => ({ evening: "a", sides: [{ ids: a, place: 1 }, { ids: b, place: 2 }] });
  expect(order(repeat(5, () => [team(["ann", "bob"], ["cat", "dan"]), team(["ann", "cat"], ["bob", "dan"]), team(["ann", "dan"], ["bob", "cat"])]).flat()).split(" ")[0]).toBe("ann");
  // A bot in every team keeps the numbers usable.
  expect(order(repeat(5, () => team(["ann", ""], ["bob", "", ""])))).toBe("ann bob");
});
test("somebody who got better rises sooner when old results fade", () => {
  const list = [...repeat(8, (e) => repeat(4, () => ffa("bob ann", `2026-01-0${e + 1}`))).flat(), ...repeat(5, (e) => repeat(4, () => ffa("ann bob", `2026-02-0${e + 1}`))).flat()];
  expect([order(list), order(list, true)]).toEqual(["bob ann", "ann bob"]);
});
test("an evening goes on after midnight", () => {
  const at = (day: number, hour: number) => eveningOf(new Date(2026, 4, day, hour).getTime());
  expect([at(31, 23), at(32, 2), at(32, 5), at(32, 7)]).toEqual(["2026-05-31", "2026-05-31", "2026-05-31", "2026-06-01"]);
});

// ---------------------------------------------------------------- settings

test.each(games)("the built-in settings of $id count for the leaderboards, in every mode", ({ def: { store } }) => {
  const c = store.defaultContent();
  for (const mode of Object.keys(c.modes)) expect(compare(store, store.defaultContent(), c, mode)).toEqual({ odd: [], exact: true });
});
test("settings may differ a little", () => {
  const { store } = crumble, normal = store.defaultContent();
  const change = (mode: string, ...ops: [group: string, id: string, key: string, value: number | boolean | string][]) => {
    const c = store.defaultContent();
    for (const [group, id, key, value] of ops) expect(store.applyOp(c, { op: "set", group, id, key, value })).toBeNull();
    const { odd, exact } = compare(store, normal, c, mode);
    return [odd.map((o) => o.key), exact];
  };
  expect(change("korace", ["world", "main", "speedScale", 2], ["weapons", "bomb", "damage", normal.weapons.bomb.damage / 2])).toEqual([[], false]);
  expect(change("korace", ["world", "main", "speedScale", 2.1])).toEqual([["speedScale"], false]);
  expect(change("korace", ["classes", "sniper", "primary", "rocket"])).toEqual([["primary"], false]);
  // More knockouts is fine, but one is a matter of luck. Another mode does not matter.
  expect(change("korace", ["modes", "korace", "koTarget", 100], ["modes", "korace", "timeLimit", 0])).toEqual([[], false]);
  expect(change("korace", ["modes", "korace", "koTarget", 1])).toEqual([["koTarget"], false]);
  expect(change("korace", ["modes", "laststanding", "winsNeeded", 1])).toEqual([[], true]);
  // Looks, bots, maps and waiting make nothing easier.
  expect(change("korace", ["view", "main", "volume", 0], ["bots", "main", "aimError", 1], ["levels", "disc", "rings", 5], ["modes", "korace", "countdown", 0], ["modes", "korace", "name", "Ours"])).toEqual([[], true]);
  // Something people made is compared with what it looks like most.
  const own = store.defaultContent();
  store.applyOp(own, { op: "clone", group: "modes", id: "korace", newId: "ours", name: "Ours" });
  expect(compare(store, normal, own, "ours")).toEqual({ odd: [], exact: false });
  store.applyOp(own, { op: "set", group: "modes", id: "ours", key: "koTarget", value: 2 });
  expect(compare(store, normal, own, "ours").odd.map((o) => [o.id, o.key, o.normal])).toEqual([["ours", "koTarget", normal.modes.korace.koTarget]]);
});

// ---------------------------------------------------------------- stats

test.each(games)("the stats of $id are complete", async ({ id: game, def, stats }) => {
  if (!stats) return;
  const names = [stats.ko.name, stats.ko.out, ...Object.values(stats.list).map((s) => s.name)];
  expect(new Set(names).size).toBe(names.length);
  for (const n of names) expect(n.length, n).toBeLessThanOrEqual(26);
  for (const [id, s] of Object.entries(stats.list)) {
    expect(id).toMatch(/^[a-z][a-zA-Z0-9]*$/);
    expect([...COMMON, "ratio", "wins", "lasts", "matches", "minutes"]).not.toContain(id);
    expect([!!(s.on || s.result), (s.about ?? "").length <= 70, /\.$/.test(s.about ?? "")], id).toEqual([true, true, false]);
  }
  // A whole match with the real rules, in which nothing goes wrong. Bots count for nothing.
  const warn = vi.spyOn(console, "warn"), tally = new Tally(stats, def.store);
  const sim = def.create({ content: def.store.defaultContent(), rng: rngFrom(4), emit: (f: any) => sim && tally.see(f, sim), note: (f) => sim && tally.see(f, sim), tell: () => {} });
  let r: Tallied | undefined;
  sim.onBell = (now) => { if (now === "start") tally.start(sim); };
  sim.onResult = (result) => { r = tally.result(result, sim); };
  sim.setBots(4); sim.setMode((await import(`../games/${game}/port.ts`)).default.reference.mode); sim.toLobby(); sim.startMatch();
  for (let i = 0; i < 60 * 60 * 20 && !r; i++) sim.tick(1 / 60);
  expect([r, warn.mock.calls.length]).toEqual([{ fair: 2, stats: {}, beaten: [] }, 0]);
  warn.mockRestore();
}, 60_000);

const [ann, bob, cat, dan] = ["ann", "bob", "cat", "dan"].map(playerId);
type Ev = { k: "out"; by: string; id: string } | { k: "far"; id: string; n: number };
const some = defineStats<any, Ev>({ ko: { name: "Outs", out: "Been out", on: { out: (f) => f } }, list: { far: { name: "Longest", highest: true, on: { far: (f) => ({ [f.id]: f.n }) } }, bad: { name: "Broken", on: { far: () => { throw new Error("oops"); } } } } });

test("only people count as opponents, and only while a match is played", () => {
  const sim = crumble.create({ content: crumble.store.defaultContent(), rng: rngFrom(1), emit: () => {}, tell: () => {} }) as any, tally = new Tally(some, crumble.store), warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  sim.setBots(1); sim.toLobby(); sim.addPlayer(ann, "Ann"); sim.addPlayer(bob, "Bob"); sim.addPlayer("guest", "Guest"); sim.setMode("korace"); sim.startMatch();
  const bot = [...sim.state.players].find(([, p]: any) => p.bot)![0], out = (by: string, id: string) => tally.see({ k: "out", by, id } as never, sim);
  const hits: string[][] = [];
  tally.onRival = (by, id) => hits.push([by, id]);
  sim.setMode("practice"); tally.start(sim); out(ann, bob);
  sim.setMode("korace"); tally.start(sim); out(ann, bob);
  sim.state.phase = "playing";
  out(ann, bob); out(ann, bob); out(ann, bot); out(bot, ann); out(ann, bob); out("", ann); out(ann, ann); out(bob, "guest"); out("guest", bob);
  for (const n of [3, 9, 5]) tally.see({ k: "far", id: ann, n } as never, sim);
  const r = { players: [] } as unknown as MatchResult;
  // Being taken out by a bot ends a streak, but is not held against you.
  expect(tally.result(r, sim)).toEqual({ fair: 2, stats: { [ann]: { ko: 3, streak: 2, out: 2, far: 9 }, [bob]: { out: 4 } }, beaten: [[ann, bob, 3]] });
  expect(hits).toEqual([[ann, bob], [ann, bob], [ann, bob]]);
  expect(warn).toHaveBeenCalledTimes(1);
  // In a team it is an accident. A setting counts for the whole match, also when it is put back.
  sim.setMode("teamkorace"); tally.start(sim); sim.state.phase = "playing";
  for (const id of [ann, bob]) sim.state.players.get(id).team = 1;
  out(ann, bob);
  expect(hits).toHaveLength(3);
  sim.content.world.main.speedScale = 4; tally.check(sim);
  sim.content.world.main.speedScale = 1; tally.check(sim);
  expect(tally.result(r, sim)).toEqual({ fair: 0, stats: { [bob]: { out: 1 } }, beaten: [] });
  warn.mockRestore();
});

test("the end table keeps official places and counts combat across rounds, including bots", () => {
  const sim = crumble.create({ content: crumble.store.defaultContent(), rng: rngFrom(1), emit: () => {}, tell: () => {} }) as any;
  const tally = new Tally({ ...some, matchTable: true }, crumble.store);
  sim.setBots(1); sim.toLobby(); sim.addPlayer(ann, "Ann"); sim.addPlayer(bob, "Bob"); sim.setMode("teamkorace"); sim.startMatch();
  const bot = [...sim.state.players].find(([, p]: any) => p.bot)![0];
  for (const id of [ann, bob, bot]) sim.state.players.get(id).team = id === bot ? 2 : 1;
  const out = (by: string, id: string) => { const event = { k: "out", by, id }; tally.see(event, sim); };
  tally.start(sim);
  sim.state.phase = "playing";
  out(ann, bot); out(ann, bot); out(bot, bob);
  tally.start(sim);
  expect(tally.table).toBeUndefined();
  out(ann, bot); out(ann, bob); out(bob, bob); out("", bob);
  const r = { mode: "teamkorace", level: "", teams: true, seconds: 30, players: [
    place(bob, 1, { team: 1, score: 20 }), place(ann, 1, { team: 1 }), place(bot, 2, { team: 2, bot: true }),
  ] };
  expect(tally.result(r, sim).stats).toEqual({ [bob]: { out: 3 } });
  expect(tally.table?.map(p => [p.id, p.place, p.score, p.kills, p.deaths, killRatio(p)])).toEqual([
    [bob, 1, 20, 0, 4, "0.00"], [ann, 1, 9, 3, 0, "3.00"], [bot, 2, 8, 1, 3, "0.33"],
  ]);
  sim.startMatch(); tally.start(sim);
  expect(tally.table).toBeUndefined();
  tally.result(r, sim);
  expect(tally.table?.map(killRatio)).toEqual(["0.00", "0.00", "0.00"]);
});

test("a match knows who came late and who left", () => {
  const sim = crumble.create({ content: crumble.store.defaultContent(), rng: rngFrom(1), emit: () => {}, tell: () => {} }) as any, results: MatchResult[] = [];
  Object.assign(sim.content.modes.korace, { countdown: 0, timeLimit: 0 }); Object.assign(sim.content.modes.laststanding, { countdown: 0, winsNeeded: 1 });
  sim.onResult = (r: MatchResult) => results.push(r);
  sim.setBots(0); sim.toLobby();
  for (const id of [ann, bob, cat]) sim.addPlayer(id, id === ann ? "Ann" : "Other");
  sim.setMode("korace"); sim.startMatch();
  const run = (s: number) => { for (let i = 0; i < s * 60; i++) sim.tick(1 / 60); };
  run(3); sim.removePlayer(bob); run(3); sim.addPlayer(dan, "Dan"); sim.enter(dan); run(2); sim.leaveMatch(cat); run(2);
  sim.state.players.get(ann).kos = sim.mode.koTarget; run(0.1);
  const [r] = results, near = (n: number) => expect.closeTo(n, 1);
  expect(r.players.map((p) => [p.id, p.came])).toEqual([[ann, 0], [dan, near(0.6)]]);
  expect(r.left).toEqual([{ id: bob, name: "Other", team: 0, came: 0, stayed: near(0.3), out: false }, { id: cat, name: "Other", team: 0, came: 0, stayed: near(0.8), out: false }]);
  // Whoever can't come back into the match may leave.
  sim.removePlayer(dan); sim.addPlayer(bob, "Bob"); sim.toLobby(); sim.setMode("laststanding"); sim.startMatch(); run(1);
  sim.state.players.get(bob).alive = false; run(0.1); sim.removePlayer(bob); run(1); sim.state.players.get(cat).alive = false; run(0.1);
  expect(results[1].left).toMatchObject([{ id: bob, out: true }]);
});

// ---------------------------------------------------------------- the boards

interface Extra { game?: string; mode?: string; teams?: boolean; left?: MatchResult["left"]; tally?: Partial<Tallied> | null; tuned?: boolean }
const place = (id: string, n: number, more: Partial<PlayerResult> = {}): PlayerResult => ({ id, name: id, bot: false, team: 0, place: n, score: 10 - n, wins: 0, falls: 0, came: 0, ...more });
const match = (players: PlayerResult[], { game = "crumble", mode = "korace", teams = false, left = [], tally = {}, tuned = false }: Extra = {}): Report =>
  ({ k: "match", game, tuned, result: { mode, level: "disc", seconds: 120, teams, players, left }, ...(tally ? { tally: { fair: 2, stats: {}, beaten: [], ...tally } } : {}) });
const gone = (id: string, stayed: number, out = false) => ({ id, name: id, team: 0, came: 0, stayed, out });
const all: BoardQuery = { game: "crumble", mode: "", period: "all" }, info: Record<string, StatInfo> = { crumble: { ko: "Knockouts", out: "Knocked out", list: [{ id: "far", name: "Longest", highest: true }], modes: { korace: "KO Race" } } };
function open(file = ":memory:") {
  const h = new History(file);
  for (const [id, name] of [[ann, "Ann"], [bob, "Bob"], [cat, "Cat"], [dan, "Dan"]]) h.add({ k: "player", id, game: "crumble", name, skin: "", cls: "", color: 1 });
  const show = (q: Partial<BoardQuery> = {}, me = "") => h.boards({ ...all, ...q }, me, info);
  /** Who is where, and what the others still need. */
  const ranking = (q: Partial<BoardQuery> = {}) => show(q).ranking.map((p) => (p.place ? `${p.place} ${p.name}` : `${p.name} ${p.need}`));
  return { h, show, ranking, stat: (id: string, q: Partial<BoardQuery> = {}) => Object.fromEntries(show(q).stats.find((s) => s.id === id)?.rows.map((r) => [r.name, r.values]) ?? []) };
}
const duel = (a: string, b: string, more: Extra = {}) => match([place(a, 1), place(b, 2)], more);

test("five matches give a place, and going up is news", () => {
  const { h, ranking, show } = open();
  for (let i = 0; i < 4; i++) expect(h.report(duel(ann, bob)).some((n) => n.k === "ranked")).toBe(false);
  expect(ranking()).toEqual(["Ann 4 of 5 matches", "Bob 4 of 5 matches"].sort((a, b) => ranking().indexOf(a) - ranking().indexOf(b)));
  expect(h.report(duel(ann, bob)).filter((n) => n.k === "ranked")).toEqual([{ k: "ranked", game: "crumble", list: [{ player: ann, place: 1, before: 0 }, { player: bob, place: 2, before: 0 }] }]);
  expect(ranking()).toEqual(["1 Ann", "2 Bob"]);
  // Nothing changes, so nobody hears anything.
  expect(h.report(duel(ann, bob)).some((n) => n.k === "ranked")).toBe(false);
  let news: any;
  for (let i = 0; i < 20 && !news; i++) news = h.report(duel(bob, ann)).find((n) => n.k === "ranked");
  expect(news.list).toEqual([{ player: bob, place: 1, before: 2 }]);
  expect(show({}, bob).ranking.map((p) => [p.name, p.me])).toEqual([["Bob", true], ["Ann", false]]);
  // Only the modes that were played can be chosen.
  expect(show().modes).toEqual([{ id: "korace", name: "KO Race" }]);
  expect(show({ mode: "other" }).ranking).toEqual([]);
});
test("which matches count", () => {
  const { h, stat } = open(), bot = { bot: true };
  const count = () => stat("matches").Ann?.[0] ?? 0;
  h.add(match([place(ann, 1), place("bot1", 2, bot)])); // alone
  h.add(match([place(ann, 1, { team: 1 }), place(bob, 1, { team: 1 }), place("bot1", 2, { ...bot, team: 2 })], { teams: true })); // together against bots
  h.add(duel(ann, bob, { tally: { fair: 0 }, tuned: true })); // strange settings
  h.add(match([place(ann, 1), place(bob, 2, { came: 0.7 })])); // Bob came late
  h.add(match([place(ann, 1), place("guest", 2)])); // nobody knows who that is
  h.add(duel(ann, bob, { tally: null, tuned: true })); // from an older version, with other settings
  expect(count()).toBe(0);
  h.add(duel(ann, bob, { tally: null }));
  h.add(duel(ann, bob, { tally: { fair: 1 }, tuned: true }));
  h.add(match([place(ann, 1), place(bob, 2, { came: 0.4 })]));
  expect(count()).toBe(3);
});
test("a stand-in bot keeps the seat in War without earning prizes or a ranking for its owner", () => {
  vi.useFakeTimers({ now: new Date(2026, 11, 28, 2), toFake: ["Date"] });
  const { h, ranking } = open(), badges: string[] = [];
  onTestFinished(() => h.close());
  h.onCollection = (n) => { if (n.player === ann) badges.push(...n.list.map((b) => b.id)); };
  h.report({ k: "player", game: "ship", collection: true, id: ann, name: "Ann", skin: "", color: 1, cls: "" });
  const seat = place(ann, 1, { bot: true });
  for (let i = 0; i < 10; i++) h.report(match([seat, place(bob, 2)]));
  expect(badges).toEqual([]);
  expect(ranking()).toEqual([]);
  expect(h.matches(1)[0].players[0]).toMatchObject({ bot: true, id: "" });
  expect(seat.id).toBe(ann);
  expect(h.listing(bob, {})[""].find((a) => a.title === "One more, then bed")?.earned).toBe(true);
});

test("old stand-ins are excluded from finishes and teammate counts while earlier badges stay unlocked", () => {
  vi.useFakeTimers({ now: new Date(2026, 11, 28, 20), toFake: ["Date"] });
  const dir = mkdtempSync(join(tmpdir(), "bot-seats-")), file = join(dir, "history.db");
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  const first = open(file);
  for (let i = 0; i < 9; i++) first.h.add(match([place("bot1", 1, { bot: true, team: 1 }), place(bob, 1, { team: 1 }), place(cat, 2, { team: 2 })], { teams: true }));
  first.h.close();
  // Older saves recorded the absent player's id on the bot's results.
  const old = new DatabaseSync(file);
  old.prepare("UPDATE results SET player = ? WHERE bot").run(ann);
  old.prepare("INSERT INTO achievements VALUES (?, '', 'night', 1, ?)").run(ann, new Date().toISOString());
  old.close();
  const { h, stat } = open(file);
  onTestFinished(() => h.close());
  expect(stat("matches").Ann).toBeUndefined();
  expect(h.matches(1)[0].players.find((p) => p.bot)?.id).toBe("");
  h.add(duel(ann, bob, { game: "splat" }));
  const badge = (player: string, title: string) => h.listing(player, {})[""].find((a) => a.title === title)!;
  expect(badge(ann, "World tour").times).toBe(1);
  expect(badge(ann, "Social butterfly").times).toBe(0);
  expect(badge(bob, "Social butterfly").times).toBe(0);
  expect(badge(ann, "One more, then bed").earned).toBe(false);
  expect(badge(bob, "One more, then bed").earned).toBe(true);
  expect(badge(ann, "Night shift").earned).toBe(true);
});

test("leaving is losing, except the first time of an evening and for whoever was out for good", () => {
  vi.useFakeTimers({ now: new Date(2026, 4, 1, 21), toFake: ["Date"] });
  const { h, stat, show } = open(), leave = (p: ReturnType<typeof gone>) => h.add(match([place(ann, 1), place(cat, 2)], { left: [p] })), lasts = () => stat("lasts").Bob ?? [0, 0];
  leave(gone(bob, 0.1)); leave(gone(bob, 0.6));
  expect(lasts()).toEqual([0, 0]);
  leave(gone(bob, 0.6));
  expect(lasts()).toEqual([1, 1]);
  // Cat stayed until the end, so she was not last then.
  expect(stat("lasts").Cat).toEqual([2, 2 / 3]);
  leave(gone(bob, 0.1, true));
  expect(lasts()).toEqual([2, 1]);
  vi.setSystemTime(new Date(2026, 4, 2, 21));
  leave(gone(bob, 0.9));
  expect(lasts()).toEqual([2, 1]);
  leave(gone(bob, 0.9));
  expect(show().awards.find((a) => a.title === "Rage quit")).toMatchObject({ who: "Bob", detail: "twice" });
});
test("stats add up, and records need normal settings", () => {
  const { h, stat, show } = open(), counted = (fair: 0 | 1 | 2, ko: number, far: number) => h.add(duel(ann, bob, { tally: { fair, stats: { [ann]: { ko, far }, [bob]: { out: ko } } } }));
  counted(2, 4, 12); counted(2, 1, 7); counted(1, 10, 50);
  expect([stat("ko").Ann, stat("far").Ann, stat("ratio").Ann, stat("out").Bob]).toEqual([[15, 5, 4], [12], [15], [15, 5, 4]]);
  expect(stat("wins")).toEqual({ Ann: [3, 1], Bob: [0, 0] });
  // What nobody did is no leaderboard.
  expect(show().stats.map((s) => s.id)).toEqual(["ko", "out", "ratio", "far", "wins", "lasts", "matches", "minutes"]);
});
test("tonight, this month and all time", () => {
  vi.useFakeTimers({ now: new Date(2026, 4, 1, 21), toFake: ["Date"] });
  const { h, stat } = open(), n = () => (["all", "month", "tonight"] as const).map((period) => stat("matches", { period }).Ann?.[0] ?? 0);
  h.add(duel(ann, bob));
  vi.setSystemTime(new Date(2026, 5, 3, 21)); h.add(duel(ann, bob));
  vi.setSystemTime(new Date(2026, 5, 9, 23)); h.add(duel(ann, bob));
  vi.setSystemTime(new Date(2026, 5, 10, 3)); h.add(duel(ann, bob));
  expect(n()).toEqual([4, 3, 2]);
  // Nothing new was played, but it is another day.
  vi.setSystemTime(new Date(2026, 5, 10, 12));
  expect(n()).toEqual([4, 3, 0]);
});
test("the leaderboard of all games is for who is good at everything", () => {
  const { h, ranking } = open(), play = (game: string, n: number, ...ids: string[]) => { for (let i = 0; i < n; i++) h.add(match(ids.map((id, p) => place(id, p + 1)), { game })); };
  play("crumble", 12, ann, bob, cat, dan);
  expect(ranking({ game: "" })[0]).toMatch(/2 of|1 of 3 games/);
  play("splat", 6, bob, cat, dan); play("flare", 6, bob, cat, dan); play("breach", 6, bob, dan, cat);
  expect(ranking({ game: "" })).toEqual(["1 Bob", expect.any(String), expect.any(String), "Ann 1 of 3 games"]);
  expect(ranking()[0]).toBe("1 Ann");
});
test("awards", () => {
  const { h, show } = open(), award = (title: string) => { const a = show().awards.find((x) => x.title === title); return a && `${a.who}: ${a.detail}`; };
  const bots = [1, 2, 3].map((i) => place(`bot${i}`, i, { bot: true }));
  for (let i = 0; i < 2; i++) h.add(match([place(ann, 1), place(bob, 2, { score: 50 }), place(cat, 3)], { tally: { beaten: [[ann, bob, 4], [bob, ann, 1]] } }));
  for (let i = 0; i < 3; i++) h.add(match([...bots, place(bob, 4), place(dan, 5)]));
  // Dan wins with a team that does all the work.
  for (let i = 0; i < 2; i++) h.add(match([place(dan, 1, { team: 1, score: 0 }), place(ann, 1, { team: 1 }), place(bob, 2, { team: 2 })], { teams: true }));
  expect([award("Nemesis"), award("Always almost"), award("Moral victory"), award("Carried")]).toEqual(["Ann: of Bob, 8 times", "Bob: twice", "Bob: twice", "Dan: twice"]);
  expect([award("Humbled by toasters"), award("Taking part is what counts"), award("Pulled the plug")]).toEqual(["Bob and Dan: 3 times", "Bob: 7 matches", undefined]);
  for (let i = 0; i < 2; i++) h.report({ k: "stopped", game: "crumble", mode: "korace", player: cat });
  expect(award("Pulled the plug")).toBe("Cat: twice");
  expect([show({}, bob).you, show().you]).toEqual([{ nemesis: "Ann, 8 times", victim: "Ann, twice" }, {}]);
});
test("somebody with whom others win more often is a lucky charm", () => {
  const { h, show } = open(), team = (win: string[], lose: string[]) => h.add(match([...win.map((id) => place(id, 1, { team: 1 })), ...lose.map((id) => place(id, 2, { team: 2 }))], { teams: true }));
  for (let i = 0; i < 5; i++) { team([ann, bob], [cat, dan]); team([ann, cat], [bob, dan]); team([ann, dan], [bob, cat]); }
  expect(show().awards.find((a) => a.title === "Lucky charm")).toMatchObject({ who: "Ann", detail: "+100% wins" });
});
test("a file from before the leaderboards keeps its matches, and another copy of the games may use it too", () => {
  const file = join(tmpdir(), `party-boards-${process.pid}.db`), clean = () => { for (const f of [file, `${file}-wal`, `${file}-shm`]) rmSync(f, { force: true }); };
  clean();
  const old = new DatabaseSync(file);
  old.exec(`CREATE TABLE matches (id INTEGER PRIMARY KEY, game TEXT NOT NULL, mode TEXT NOT NULL, level TEXT NOT NULL, ended TEXT NOT NULL, seconds REAL NOT NULL, teams INTEGER NOT NULL, tuned INTEGER NOT NULL) STRICT;
    CREATE TABLE results (match INTEGER NOT NULL REFERENCES matches, player TEXT, name TEXT NOT NULL, bot INTEGER NOT NULL, team INTEGER NOT NULL, place INTEGER NOT NULL, score REAL NOT NULL, wins INTEGER NOT NULL, falls INTEGER NOT NULL) STRICT;
    INSERT INTO matches VALUES (1, 'crumble', 'korace', 'disc', '2026-05-01T20:00:00.000Z', 60, 0, 0), (2, 'crumble', 'korace', 'disc', '2026-05-01T20:05:00.000Z', 60, 0, 1);`);
  for (const m of [1, 2]) for (const [id, p] of [[ann, 1], [bob, 2]] as const) old.prepare("INSERT INTO results VALUES (?, ?, 'x', 0, 0, ?, 0, 0, 0)").run(m, id, p);
  old.close();
  const a = open(file), b = open(file);
  onTestFinished(() => { a.h.close(); b.h.close(); clean(); });
  expect(a.stat("wins").Ann).toEqual([1, 1]);
  b.h.add(duel(ann, bob));
  expect([a.stat("wins").Ann, b.stat("wins").Ann]).toEqual([[2, 1], [2, 1]]);
});
test("years of matches are no problem", () => {
  const { h, show } = open(), rng = rngFrom(5), ids = Array.from({ length: 10 }, (_, i) => playerId(`p${i}`));
  vi.useFakeTimers({ now: new Date(2025, 0, 1, 21), toFake: ["Date"] });
  for (let e = 0; e < 60; e++) { vi.setSystemTime(new Date(2025, 0, 1 + e * 7, 21)); for (let i = 0; i < 20; i++) h.add(match([...ids].sort(() => rng() - 0.5).slice(0, 8).map((id, n) => place(id, n + 1)))); }
  const start = performance.now();
  h.report(duel(ann, bob)); show();
  // The same process passes on everything that people do in the games.
  const ms = performance.now() - start;
  console.log(ms);
  expect(ms).toBeLessThan(400);
}, 60_000);

test("duels continue across games and a restart until the next evening", () => {
  vi.useFakeTimers({ now: new Date(2026, 11, 28, 23), toFake: ["Date"] });
  const file = join(tmpdir(), `party-rivals-${process.pid}.db`);
  let { h } = open(file);
  onTestFinished(() => { h.close(); for (const f of [file, `${file}-wal`, `${file}-shm`]) rmSync(f, { force: true }); });
  const hit = (by: string, id: string, game = "crumble") => h.report({ k: "rival", room: "r", game, mode: "one", what: "Knockouts", by, id });
  hit(ann, ann); hit("bot", ann); hit(ann, "");
  expect(h.rivals(ann).list).toEqual([]);
  expect(hit(ann, bob)).toEqual([]);
  hit(cat, ann);
  expect(hit(ann, bob)).toMatchObject([{ run: 2, score: 2, against: 0, nemesis: true }]);
  h.close();
  vi.setSystemTime(new Date(2026, 11, 29, 1));
  h = new History(file);
  expect(hit(ann, bob, "breach")).toMatchObject([{ run: 3, previous: { game: "crumble" } }]);
  expect(hit(bob, ann, "breach")).toMatchObject([{ run: 1, score: 1, against: 3, nemesis: false }]);
  // The totals from the match must not count the same knockouts a second time.
  h.report(duel(bob, ann, { tally: { beaten: [[ann, bob, 3], [bob, ann, 1]] } }));
  expect(h.rivals(bob).list).toMatchObject([{
    who: { name: "Ann" }, nemesis: true, last: { game: "breach" }, wins: [1, 0], hits: [1, 3], best: [1, 3], run: [1, 0], revenge: [1, 0],
    games: [{ game: "crumble", hits: [0, 2] }, { game: "breach", hits: [1, 1] }, { game: "crumble", wins: [1, 0] }],
  }]);
  hit(cat, ann); hit(bob, ann);
  expect(h.rivals(ann).list.map((p) => [p.who.name, p.nemesis])).toEqual([["Bob", true], ["Cat", false]]);
  vi.setSystemTime(new Date(2026, 11, 29, 6));
  expect(h.rivals(ann).list).toEqual([]);
  expect(hit(ann, bob)).toEqual([]);
});

test("places compare two finishers even in a game without knockouts, excluding teammates, bots and late arrivals", () => {
  const { h } = open();
  h.add(match([place(ann, 1), place(bob, 1), place(cat, 2, { bot: true }), place(dan, 3, { came: 0.6 })]));
  h.add(match([place(ann, 2, { team: 1 }), place(bob, 1, { team: 2 }), place(cat, 2, { team: 1 })], { game: "heist", teams: true }));
  h.add(duel(ann, bob, { game: "heist" }));
  const r = duel(ann, dan);
  if (r.k === "match") r.result.allies = [[dan, ann]];
  h.add(r);
  expect(h.rivals(ann).list).toMatchObject([{ who: { name: "Bob" }, nemesis: false, wins: [1, 1], ties: 1, hits: [0, 0] }]);
  h.close();
});
