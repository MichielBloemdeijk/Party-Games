import { existsSync, rmSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, onTestFinished, test, vi } from "vitest";
import { allGames, openGames } from "../core/server/games.ts";
import { History } from "../core/server/history.ts";
import { playerId } from "../core/server/player.ts";
import { Watcher } from "../core/server/watcher.ts";
import type { Achievements, Progress } from "../core/shared/achievements.ts";
import type { GameDef } from "../core/shared/game.ts";
import type { News } from "../core/shared/result.ts";
import { rngFrom } from "../core/shared/random.ts";
import crumble from "../games/crumble/game.ts";

/** The titles or ids in an answer of the front door. */
const earned = (n?: News) => (n?.k === "earned" ? n.list : []);
const ann = playerId("ann"), bob = playerId("bob"), cat = playerId("cat");
const games = await Promise.all(allGames.filter((id) => existsSync(`games/${id}/achievements.ts`)).map(async (id) => ({
  id, def: (await import(`../games/${id}/game.ts`)).default as GameDef<any, any>, list: (await import(`../games/${id}/achievements.ts`)).default as Achievements,
})));

test.each(games)("the achievements of $id are complete, and name settings that exist", ({ def, list }) => {
  expect(new Set(Object.values(list).map((a) => a.name)).size).toBe(Object.keys(list).length);
  for (const [id, a] of Object.entries(list)) {
    expect(id).toMatch(/^[a-z][a-zA-Z0-9]*$/);
    // Longer does not fit on a phone.
    expect([a.name.length > 2 && a.name.length <= 30, a.about.length > 5 && a.about.length <= 70, !!(a.on || a.result), a.goal === undefined || a.goal > 1], id).toEqual([true, true, true, true]);
    for (const s of a.spoiledBy ?? []) { const [group, key] = s.split("."); expect(def.store.fieldsOf(group)?.[key], `${id}: ${s}`).toBeDefined(); }
  }
});

test.each(games)("no achievement of $id breaks in a match between bots, and bots earn nothing", ({ def, list }) => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  onTestFinished(() => { warn.mockRestore(); });
  const watcher = new Watcher(list, def.store), given: Progress[] = [];
  let sim: any;
  const see = (f: any) => { if (sim) watcher.see(f, sim); };
  sim = def.create({ content: def.store.defaultContent(), rng: rngFrom(5), emit: see, note: see, tell: () => {} });
  let over = false;
  sim.onResult = (r: any) => { over = true; watcher.result(r, sim); };
  sim.onBell = (now: string) => { if (now === "start") watcher.start(sim); else given.push(...watcher.end()); };
  sim.setBots(6);
  sim.setMode(Object.entries(sim.content.modes).find(([, m]: any) => m.winBy !== "none")![0]);
  sim.toLobby(); sim.startMatch();
  for (let t = 0; t < 60 * 60 * 5 && !over; t++) sim.tick(1 / 60);
  expect([given, warn.mock.calls]).toEqual([[], []]);
}, 60_000);

/** A match of Crumble that only does what the test says: everybody stands still. */
function match(list: Achievements) {
  const { store } = crumble, watcher = new Watcher(list, store);
  let sim: any;
  sim = crumble.create({ content: store.defaultContent(), rng: rngFrom(1), emit: () => {}, tell: () => {} });
  const given: string[][] = [];
  sim.onResult = (r: any) => watcher.result(r, sim);
  const give = (list: Progress[]) => { given.push(list.map((p) => `${p.name} ${p.id} ${p.times}`).sort()); };
  sim.onBell = (now: string) => { if (now === "end") return give(watcher.end()); const left = watcher.start(sim); if (left.length) give(left); };
  sim.setBots(0);
  sim.addPlayer(ann, "Ann"); sim.addPlayer(bob, "Bob"); sim.addPlayer("bot1", "Pip", true);
  for (const m of Object.values(sim.content.modes) as any[]) m.countdown = 0;
  sim.content.modes.laststanding.winsNeeded = 2;
  sim.setMode("laststanding"); sim.toLobby(); sim.startMatch();
  /** Everybody else drops out, and the next round starts unless this was the match. */
  const win = (id: string) => { for (const [o, p] of sim.state.players) if (o !== id) p.alive = false; sim.tick(1 / 60); };
  const next = () => { while (sim.state.phase === "results") sim.tick(1 / 60); };
  return { sim, watcher, given, win, next, see: (f: object) => watcher.see(f as any, sim) };
}
const wave: Achievements = {
  wave: { name: "Wave", about: "Wave to somebody", on: { wave: (f: any) => f.id } },
  win: { name: "Win", about: "Win a match", result: (me) => me.place === 1 },
};

test("achievements come when the round is over, only for people, and once is not enough in a round that was stopped", () => {
  const { sim, given, win, next, see } = match(wave);
  see({ k: "wave", id: ann }); see({ k: "wave", id: ann }); see({ k: "wave", id: "bot1" }); see({ k: "wave", id: "x7Gh2" }); see({ k: "other", id: bob });
  expect(given).toEqual([]);
  win(ann);
  expect(given).toEqual([["Ann wave 2"]]);
  // After the round nothing counts.
  see({ k: "wave", id: bob });
  next();
  see({ k: "wave", id: bob });
  sim.toLobby(); sim.startMatch();
  win(ann); next(); win(ann);
  expect(given).toEqual([["Ann wave 2"], [], ["Ann win 1"]]);
});

const five: Achievements = { five: { name: "Five", about: "Wave five times", goal: 5, spoiledBy: ["world.ghostPush"], on: { wave: (f: any) => f.id } } };

test("what has to be done many times also counts in a round that is stopped, and never twice", () => {
  const { sim, watcher, given, win, see } = match({ ...wave, ...five }), waves = (n: number) => { for (let i = 0; i < n; i++) see({ k: "wave", id: ann }); };
  // A new match in the middle of a round, and then by way of the lobby.
  waves(2); sim.startMatch();
  waves(1); sim.toLobby(); waves(1); sim.startMatch();
  expect(given).toEqual([["Ann five 2"], ["Ann five 1"]]);
  // Saved on the way as soon as it is known how far she is, and the end only gives the rest.
  waves(1);
  expect(watcher.soFar()).toEqual([]);
  watcher.know(ann, {});
  expect([watcher.soFar(), watcher.soFar()]).toMatchObject([[{ id: "five", times: 1 }], []]);
  waves(3); win(ann);
  expect(given[2]).toEqual(["Ann five 3", "Ann wave 4"]);
  // Not with a setting that spoils it, also when the next match has the normal one.
  sim.startMatch();
  sim.content.world.main.ghostPush = 9; watcher.check(sim); waves(2);
  sim.content.world.main.ghostPush = 1; sim.startMatch();
  expect(given).toHaveLength(3);
});

test("whoever joins late does not get the match, whoever leaves keeps what they did", () => {
  const { sim, given, win, next, see } = match(wave);
  see({ k: "wave", id: bob }); sim.removePlayer(bob);
  sim.addPlayer(cat, "Cat");
  win(ann); sim.enter(cat); next();
  sim.state.players.get(cat).wins = 1; see({ k: "wave", id: cat });
  win(cat);
  expect(given).toEqual([["Bob wave 1"], ["Cat wave 1"]]);
});

test("somebody who comes back during the match can still get it", () => {
  const { sim, given, win, next } = match(wave);
  sim.removePlayer(ann); win(bob);
  sim.addPlayer(ann, "Ann"); sim.enter(ann); next(); sim.state.players.get(ann).wins = 1;
  win(ann);
  expect(given).toEqual([[], ["Ann win 1"]]);
});

test("a changed setting only spoils the achievements that name it, for the whole match", () => {
  const { sim, watcher, given, win, next, see } = match({
    any: { name: "Any", about: "Always counts", on: { wave: (f: any) => f.id } },
    ghost: { name: "Ghost", about: "Named", spoiledBy: ["world.ghostPush"], on: { wave: (f: any) => f.id } },
    mode: { name: "Mode", about: "Named", spoiledBy: ["modes.koTarget"], on: { wave: (f: any) => f.id } },
  });
  see({ k: "wave", id: ann });
  sim.content.world.main.ghostPush = 9; watcher.check(sim);
  sim.content.world.main.ghostPush = 1; watcher.check(sim);
  // Another mode than the one that is played.
  sim.content.modes.korace.koTarget = 1; watcher.check(sim);
  win(ann); next();
  see({ k: "wave", id: ann }); win(ann);
  expect(given).toEqual([["Ann any 1", "Ann mode 1"], ["Ann any 1", "Ann mode 1"]]);
  next(); sim.startMatch();
  see({ k: "wave", id: ann }); win(ann);
  expect(given[2]).toEqual(["Ann any 1", "Ann ghost 1", "Ann mode 1"]);
  // A mode that somebody made has nothing to compare it with.
  sim.content.modes.mine = { ...sim.content.modes.laststanding, koTarget: 3 };
  sim.setMode("mine"); see({ k: "wave", id: ann }); win(ann);
  expect(given[3]).toEqual(["Ann any 1", "Ann ghost 1", "Ann mode 1"]);
});

test("something new shows at once, and only that", () => {
  const { sim, watcher, given, win, next, see } = match({
    ...wave,
    five: { name: "Five", about: "Wave five times", goal: 5, on: { wave: (f: any) => f.id } },
    late: { name: "Late", about: "Has a secret", late: true, on: { wave: (f: any) => f.id } },
  });
  const popups: string[] = [], waves = (n: number, id = ann) => { for (let i = 0; i < n; i++) see({ k: "wave", id }); };
  watcher.onEarned = (p) => { popups.push(`${p.name} ${p.id} ${p.times}`); };
  watcher.know(ann, { five: { times: 2, earned: false } });
  // Nobody knows yet how far Bob is, so everything of Bob waits.
  waves(2); waves(1, bob);
  expect(popups).toEqual(["Ann wave 1"]);
  waves(2);
  expect(popups).toEqual(["Ann wave 1", "Ann five 3"]);
  win(ann);
  // What was handed over already does not count again.
  expect(given).toEqual([["Ann five 1", "Ann late 4", "Ann wave 3", "Bob five 1", "Bob late 1", "Bob wave 1"]]);
  next(); waves(1);
  expect(popups).toHaveLength(2);
  // Reaching the goal in the results is not news in the next round either.
  watcher.know(bob, { wave: { times: 3, earned: true } });
  waves(1, bob); sim.toLobby(); sim.startMatch(); waves(1, bob);
  expect(popups).toHaveLength(2);
});

test("a broken achievement is switched off, and the others go on", () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  onTestFinished(() => { warn.mockRestore(); });
  const { given, win, see } = match({ bad: { name: "Bad", about: "Always breaks", on: { wave: () => { throw new Error("Oops"); } } }, ...wave });
  see({ k: "wave", id: ann }); see({ k: "wave", id: ann }); win(ann);
  expect([given, warn.mock.calls.length]).toEqual([[["Ann wave 2"]], 1]);
});

test("the front door adds up over matches, and says it once", () => {
  const h = new History(":memory:"), p = { player: ann, name: "Ann", color: 1, id: "gravity", title: "Gravity", about: "Fall", goal: 5 };
  const add = (times: number, more = {}) => earned(h.add({ k: "progress", game: "crumble", list: [{ ...p, times, ...more }] })).map((e) => e.id);
  expect([add(3), add(1, { player: bob }), add(3), add(3)]).toEqual([[], [], ["gravity"], []]);
  // The same key in another game is something else. Unusable progress changes nothing.
  expect(h.add({ k: "progress", game: "splat", list: [{ ...p, times: 4 }] })).toBeUndefined();
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  expect(h.add({ k: "progress", game: "splat", list: [{ ...p, times: 1 }, { ...p, times: null as never }] })).toBeUndefined();
  warn.mockRestore();
  expect(h.add({ k: "progress", game: "splat", list: [{ ...p, times: 1 }] })).toMatchObject({ game: "splat" });
});

/** Plays matches and tells what people earned across all games. A name is a person, a number that many bots. Everybody comes in the order that they finished. */
function evening() {
  const h = new History(":memory:");
  const play = (game: string, finish: (string | number)[], team?: (name: string) => number) => {
    const players = finish.flatMap((w, i) => (typeof w === "number" ? Array.from({ length: w }, (_, n) => ({ id: `bot${i}${n}`, name: "Pip", bot: true })) : [{ id: playerId(w), name: w, bot: false }])
      .map((p) => ({ ...p, place: i + 1, team: team?.(p.name) ?? 0, score: 1, wins: 0, falls: 0 })));
    return earned(h.add({ k: "match", game, tuned: false, result: { mode: "m", level: "l", seconds: 60, teams: !!team, players } })).map((e) => `${e.name}: ${e.title}`);
  };
  return { h, play };
}

test("achievements across all games come from the results", () => {
  vi.useFakeTimers({ now: new Date("2026-12-27T20:00:00") });
  onTestFinished(() => { vi.useRealTimers(); });
  const { h, play } = evening();
  // Every game that people can find once, each on another day, because ten matches in one evening are an achievement too. One that is gone does not help.
  expect(play("gone", ["ann", "bob"])).toEqual([]);
  expect(openGames.map((g) => { vi.advanceTimersByTime(864e5); return play(g, ["ann", "bob"]); }).flat()).toEqual(["ann: World tour", "bob: World tour"]);
  expect(play(allGames[0], ["ann", "bob"])).toEqual([]);
  // Below all of at least three bots.
  expect([play("crumble", [2, "cat"]), play("crumble", [2, "cat", 1]), play("crumble", [3, "cat"])]).toEqual([[], [], ["cat: Humbled by toasters"]]);
  // Ten people, and bots don't count as people.
  const crowd = Array.from({ length: 9 }, (_, i) => `p${i}`);
  expect(play("crumble", [...crowd, 2])).toEqual([]);
  expect(play("crumble", ["eve", ...crowd])).toHaveLength(10);
  // Eight different teammates, over several matches. The other team does not count.
  const team = (n: string) => (n === "p8" ? 2 : 1);
  expect(play("crumble", ["dan", "p0", "p1", "p2", "p3", "p8"], team)).toEqual([]);
  expect(play("crumble", ["dan", "p3", "p4", "p5", "p6"], team)).toEqual([]);
  expect(play("crumble", ["dan", "p7"], team)).toEqual(["dan: Social butterfly"]);
  // How far somebody is, and who has it already.
  const list = h.listing(playerId("p0"), { crumble: [{ id: "gravity", title: "Gravity", about: "Fall", goal: 100 }] });
  expect(list.crumble).toEqual([{ title: "Gravity", about: "Fall", goal: 100, times: 0, earned: false, who: [] }]);
  expect(list[""].find((a) => a.title === "Social butterfly")).toMatchObject({ times: 4, goal: 8, earned: false });
});

test("ten matches in one evening, and playing at night", () => {
  vi.useFakeTimers();
  onTestFinished(() => { vi.useRealTimers(); });
  const { play } = evening(), at = (time: string) => { vi.setSystemTime(new Date(`2026-12-${time}:00`)); return play("crumble", ["ann"]); };
  for (let i = 0; i < 9; i++) expect(at(`20T20:0${i}`)).toEqual([]);
  // The next day it starts again.
  for (let i = 0; i < 9; i++) expect(at(`21T20:0${i}`)).toEqual([]);
  expect([at("21T23:30"), at("22T01:59"), at("22T02:10"), at("22T05:01")]).toEqual([["ann: One more, then bed"], [], ["ann: Night shift"], []]);
});

test("a history from before achievements keeps everything", () => {
  const file = join(tmpdir(), `party-games-old-${process.pid}.db`), old = new DatabaseSync(file);
  onTestFinished(() => { for (const end of ["", "-wal", "-shm"]) rmSync(file + end, { force: true }); });
  old.exec(`PRAGMA journal_mode = WAL;
    CREATE TABLE players (id TEXT PRIMARY KEY, name TEXT NOT NULL, skin TEXT NOT NULL, color INTEGER NOT NULL, classes TEXT NOT NULL DEFAULT '{}', seen TEXT NOT NULL) STRICT;
    CREATE TABLE matches (id INTEGER PRIMARY KEY, game TEXT NOT NULL, mode TEXT NOT NULL, level TEXT NOT NULL, ended TEXT NOT NULL, seconds REAL NOT NULL, teams INTEGER NOT NULL, tuned INTEGER NOT NULL) STRICT;
    CREATE TABLE results (match INTEGER NOT NULL REFERENCES matches, player TEXT, name TEXT NOT NULL, bot INTEGER NOT NULL, team INTEGER NOT NULL, place INTEGER NOT NULL, score REAL NOT NULL, wins INTEGER NOT NULL, falls INTEGER NOT NULL) STRICT;
    INSERT INTO players VALUES ('${ann}', 'Ann', 'viking', 3, '{}', '2026-12-01');
    INSERT INTO matches VALUES (7, 'crumble', 'korace', 'disc', '2026-12-01', 60, 0, 1);
    INSERT INTO results VALUES (7, '${ann}', 'Ann', 0, 0, 1, 10, 1, 2);`);
  old.close();
  const h = new History(file);
  expect([h.find(ann)?.name, h.matches().map((m) => [m.id, m.players.length]), earned(h.add({ k: "progress", game: "crumble", list: [{ player: ann, name: "Ann", color: 1, id: "leap", title: "Leap", about: "Dash", times: 1, goal: 1 }] })).length]).toEqual(["Ann", [[7, 1]], 1]);
  h.close();
});

test("rooms can follow completed badges across games without seeing partial progress", () => {
  const h = new History(":memory:"), updates: News[] = [];
  onTestFinished(() => h.close());
  h.onCollection = (n) => updates.push(n);
  const player = { k: "player", id: ann, game: "gallery", name: "Ann", skin: "viking", color: 2, cls: "" } as const;
  const badge = { player: ann, name: "Ann", color: 2, id: "gravity", title: "Gravity", about: "Fall", goal: 5, times: 5 };
  h.report(player);
  h.report({ k: "progress", game: "crumble", list: [badge, { ...badge, player: bob, id: "other" }] });
  h.report({ k: "progress", game: "splat", list: [{ ...badge, times: 4 }] });
  expect(updates).toEqual([]);
  h.report({ ...player, collection: true });
  const first = { k: "collection", game: "gallery", player: ann, list: [{ game: "crumble", id: "gravity" }] };
  expect(updates).toEqual([first]);
  h.report({ k: "progress", game: "splat", list: [badge, { ...badge, id: "jump" }] });
  h.report({ k: "progress", game: "splat", list: [badge] });
  expect(updates).toEqual([first, { ...first, list: [...first.list, { game: "splat", id: "gravity" }, { game: "splat", id: "jump" }] }]);
  h.report({ ...player, id: cat, collection: true });
  expect(updates.at(-1)).toEqual({ ...first, player: cat, list: [] });
});
