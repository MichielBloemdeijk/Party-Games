import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, expect, onTestFinished, test, vi } from "vitest";
import { History } from "../core/server/history.ts";
import { playerId } from "../core/server/player.ts";
import type { MatchResult, PlayerResult } from "../core/shared/result.ts";
import type { StatInfo, Tallied } from "../core/shared/stats.ts";

afterEach(() => { vi.useRealTimers(); });
function history() {
  const h = new History(":memory:");
  onTestFinished(() => h.close());
  return h;
}
const a = playerId("blue"), b = playerId("gold"), c = playerId("red");
const person = (id: string, place: number, team = 0, name = "Robin"): PlayerResult => ({ id, name, place, team, bot: false, score: 0, wins: 0, falls: 0 });
const play = (h: History, game: string, players: PlayerResult[], tally?: Partial<Tallied>, left?: MatchResult["left"]) =>
  h.add({ k: "match", game, tuned: true, result: { players, left, mode: "", level: "", seconds: 180, teams: players.some((p) => p.team) },
    ...(tally && { tally: { fair: 0, stats: {}, beaten: [], ...tally } }) });
const info: Record<string, StatInfo> = {
  test: { modes: {}, ko: "Splats", list: [{ id: "slips", name: "Just fell off" }, { id: "fast", name: "Top speed", unit: " km/h", highest: true }] },
};

test("an evening crosses midnight, survives a restart and ends at 6 on the host's clock", () => {
  const dir = mkdtempSync(join(tmpdir(), "night-")), file = join(dir, "history.db");
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 31, 5, 59));
  const h = new History(file);
  play(h, "yesterday", [person(a, 1)]);
  vi.setSystemTime(new Date(2026, 11, 31, 6));
  play(h, "first", [person(a, 3)]);
  vi.setSystemTime(new Date(2027, 0, 1, 0, 12));
  play(h, "second", [person(a, 1)]);
  h.close();
  // Same database layout as an older server, before keeping track of broken promises.
  const old = new DatabaseSync(file);
  old.exec("DROP TABLE broken_pacts; DROP INDEX matches_ended;");
  old.close();
  const next = new History(file);
  try {
    expect(next.night({})).toMatchObject({ date: "2026-12-31", games: [{ game: "first" }, { game: "second" }],
      comeback: { player: 0, from: "first", place: 3, to: "second" } });
    vi.setSystemTime(new Date(2027, 0, 1, 6));
    expect(next.night({})).toEqual({ date: "2027-01-01", games: [], people: [] });
  } finally { next.close(); }
});

test("omit bots, identities without a code, profile details and old names, even with two matching names", () => {
  const h = history();
  const bot = { ...person(c, 1, 0, "Bot"), bot: true };
  play(h, "bots", [bot, person("visitor", 2, 0, "Unknown")]);
  expect(h.night(info).games).toEqual([]);
  h.add({ k: "player", id: a, game: "test", name: "Offline", color: 3, skin: "mix-aaaaaa-abcdef", cls: "secret" });
  play(h, "test", [person(a, 2, 0, "Earlier"), bot]);
  play(h, "test", [person(a, 1), person(b, 2)]);
  const recap = h.night(info);
  expect(recap.people).toEqual([
    { name: "Robin", color: 3, skin: "mix-aaaaaa-abcdef", matches: 2, wins: 1, best: { game: "test", place: 1 } },
    { name: "Robin", color: 0, skin: "rookie", matches: 1, wins: 0, best: { game: "test", place: 2 } },
  ]);
  expect(JSON.stringify(recap)).not.toMatch(/p-[0-9a-f]{16}|secret|Earlier|Offline|Unknown|Bot/);
});

test("only consecutive finishes can win the comeback, and a shared first still counts", () => {
  const h = history();
  for (const [x, y] of [[6, 4], [2, 3], [1, 1]]) play(h, "legacy", [person(a, x), person(b, y)]);
  expect(h.night({}).comeback).toEqual({ player: 1, from: "legacy", place: 3, to: "legacy" });
  expect(h.night({}).people.map((p) => p.wins)).toEqual([1, 1]);
});

test("the night counts each game in a collection, including its own knockouts and comeback", () => {
  const h = history();
  const playRound = (mode: string, place: number, aKo: number, bKo: number) => h.add({
    k: "match", game: "minigames", tuned: false,
    result: { mode, level: "", seconds: 60, teams: false, players: [person(a, place), person(b, 3 - place)] },
    tally: { fair: 2, stats: { [a]: { ko: aKo }, [b]: { ko: bKo } }, beaten: [] },
  });
  playRound("rocket", 2, 1, 0);
  playRound("rocket", 2, 2, 0);
  playRound("magnets", 1, 4, 1);
  const recap = h.night({ minigames: { modes: {}, ko: "Knockouts", list: [] } });
  const rocket = "minigames/rocket", magnets = "minigames/magnets";
  expect(recap.games).toEqual([{ game: rocket, matches: 2 }, { game: magnets, matches: 1 }]);
  expect(recap.comeback).toEqual({ player: 0, from: rocket, place: 2, to: magnets });
  expect(recap.people).toMatchObject([
    { best: { game: magnets, place: 1 }, stat: { game: rocket, label: "Knockouts", value: 3 } },
    { best: { game: rocket, place: 1 }, stat: { game: magnets, label: "Knockouts", value: 1 } },
  ]);
});

test("unknown collection rounds and ordinary modes stay under their game", () => {
  const h = history();
  for (const [game, mode] of [["minigames", ""], ["minigames", "retired"], ["minigames", "constructor"], ["crumble", "korace"], ["crumble", "shootout"]]) {
    h.add({ k: "match", game, tuned: false, result: { mode, level: "", seconds: 60, teams: false, players: [person(a, 1)] } });
  }
  expect(h.night({}).games).toEqual([{ game: "minigames", matches: 3 }, { game: "crumble", matches: 2 }]);
});

test("a betrayal needs both a former teammate and a later direct hit, on opposite sides", () => {
  const h = history(), duo = [person(a, 1), person(b, 2)];
  play(h, "test", duo, { beaten: [[a, b, 5]] });
  play(h, "team", [person(a, 1, 2), person(b, 1, 2), person(c, 2, 1)]);
  play(h, "test", duo);
  expect(h.night(info).betrayal).toBeUndefined();
  play(h, "test", [person(a, 1, 2), person(b, 1, 2)], { beaten: [[a, b, 5]] });
  for (const n of [1, 2]) play(h, "test", duo, { beaten: [[a, b, n], [b, a, 1]] });
  expect(h.night(info).betrayal).toEqual({ player: 0, victim: 1, together: "test", game: "test", kind: "Splats", times: 3 });
});

test("a War pair can become rivals later, but hits while they are still allies never count", () => {
  const h = history(), games = { splat: info.test };
  const war: MatchResult = { mode: "short", level: "pairs", seconds: 180, teams: false, allies: [[b, a]], players: [person(a, 1), person(b, 1)] };
  h.add({ k: "match", game: "war", tuned: false, result: war });
  const players = [person(a, 1), person(b, 2)];
  play(h, "splat", players, { beaten: [[a, b, 3]] });
  const betrayal = { player: 0, victim: 1, together: "war", game: "splat", kind: "Splats", times: 3 };
  expect(h.night(games).betrayal).toEqual(betrayal);
  h.add({ k: "match", game: "splat", tuned: false, result: { ...war, players }, tally: { fair: 2, stats: {}, beaten: [[a, b, 5], [b, a, 6]] } });
  expect(h.night(games).betrayal).toEqual(betrayal);
});

test("rare stats add up or keep their best, even for a player who left", () => {
  const h = history();
  for (const n of [2, 1]) play(h, "test", [person(a, 1), person(b, 2)], {
    stats: { [a]: { ko: 9, slips: n }, [b]: { ko: 1, fast: 42 * n }, [c]: { ko: 2 } },
  }, [{ id: c, name: "Pat", team: 0, stayed: .4, came: .2, out: true }]);
  const { people, games } = h.night(info);
  expect(games).toEqual([{ game: "test", matches: 2 }]);
  expect(people.map((p) => p.stat)).toEqual([
    { game: "test", label: "Just fell off", value: 3, unit: "" },
    { game: "test", label: "Top speed", value: 84, unit: " km/h" },
    { game: "test", label: "Splats", value: 4, unit: "" },
  ]);
  expect(people[2].best).toBeUndefined();
});

test("a broken pact names entire crews, adds up the actual cost and keeps identities private", () => {
  const h = history();
  for (const by of [[a, b], [b, a]]) h.add({ k: "match", game: "war", tuned: false, result: {
    mode: "", level: "", seconds: 100, teams: false, players: [person(a, 1), person(b, 1), person(c, 2)],
    betrayals: [{ by, against: [c], cost: 3 }, { by: ["bot"], against: [c], cost: 9 }, { by: [c], against: [a], cost: 2 }],
  } });
  const result = h.night({});
  expect(result.pact?.by.toSorted()).toEqual([0, 1]);
  expect(result.pact).toMatchObject({ against: [2], cost: 6, times: 2, game: "war" });
  expect(JSON.stringify(result)).not.toMatch(/p-[0-9a-f]{16}/);
});

test("never pin a whole side’s broken promise on the one teammate still in the results", () => {
  const h = history();
  h.add({ k: "match", game: "war", tuned: false, result: {
    mode: "", level: "", seconds: 100, teams: false, players: [person(a, 1), { ...person(b, 1), bot: true }, person(c, 2)],
    betrayals: [{ by: [a, b], against: [c], cost: 5 }, { by: [a, "guest"], against: [c], cost: 3 }],
  } });
  expect(h.night({}).pact).toBeUndefined();
});

test("a game with only one person still has something funny to show, without picturing the bots", () => {
  const h = history();
  const bots = [1, 2, 3].map((place) => ({ ...person("bot", place), bot: true }));
  play(h, "party", [person(a, 4), ...bots]);
  expect(h.night({}).people).toMatchObject([{ stat: { game: "party", label: "Beaten by every bot", value: 1 } }]);
  play(h, "party", [person(b, 1), ...bots]);
  expect(h.night({}).people[1].stat).toMatchObject({ label: "Bots left in the dust", value: 2 });
});

test("the first guests of a long evening stay in the picture beyond the recent-results limit", () => {
  const h = history();
  play(h, "first", [person(a, 1)]);
  for (let i = 0; i < 101; i++) play(h, "short", [person(b, 1)]);
  const recap = h.night({});
  expect(recap.games).toEqual([{ game: "first", matches: 1 }, { game: "short", matches: 101 }]);
  expect(recap.people.map((p) => p.matches)).toEqual([1, 101]);
});
