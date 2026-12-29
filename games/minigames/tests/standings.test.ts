import { expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import type { MatchResult } from "../../../core/shared/result.ts";
import { PartySim } from "../sim.ts";

const dt = 1 / 60;

function round(mode: string, count: number, countdown = 0) {
  const sim = new PartySim({ rng: rngFrom(7) }), s = sim.state, results: MatchResult[] = [];
  sim.toLobby(); sim.setMode(mode);
  Object.assign(sim.mode, { countdown, timeLimit: 1 });
  for (let i = 0; i < count; i++) sim.addPlayer(String(i), String(i));
  sim.onResult = (r) => results.push(r);
  sim.startMatch(); sim.tick(dt);
  const join = () => { const p = sim.addPlayer("late", "Late"); sim.enter("late"); return p; };
  const finish = () => { for (let i = 0; i < 1200 && s.phase === "playing"; i++) sim.tick(dt); };
  return { sim, s, join, finish, results };
}

it("gives each player one dog after somebody joins the countdown", () => {
  const { sim, s, join } = round("walkies", 3, 5);
  sim.setProfile("0", { ready: true });
  const before = s.timer;
  join();
  expect([...s.things.values()].filter((t) => t.kind === "dog").map((t) => t.owner).sort()).toEqual(["0", "1", "2", "late"]);
  expect(s.timer).toBe(before);
  expect(s.players.get("0")?.ready).toBe(true);
});

it("keeps the bridge traps fair for someone arriving during the countdown", () => {
  const { s, join } = round("tiles", 3, 5);
  const p = join(), size = [...s.things.values()].find((t) => t.kind === "size")!;
  expect(size.a).toBe(4);
  expect(p.tag).toBeLessThanOrEqual(size.a);
});

it("joining a solo round cannot restart it for the first player", () => {
  const { s, join } = round("rocket", 1);
  const p = s.players.get("0")!;
  p.lives = 1;
  expect(join().ghost).toBe(true);
  expect(p.lives).toBe(1);
});

it("keeps a late ghost behind the players even when nobody scores", () => {
  const { join, results, finish } = round("behind", 3);
  const p = join();
  finish();
  expect(p.place).toBe(4);
  expect(results[0].players.map((q) => q.place)).toEqual([1, 1, 1, 4]);
});

it("reports a win for everyone who shares first", () => {
  const { s, results, finish } = round("behind", 3);
  finish();
  expect([...s.players.values()].map((p) => p.wins)).toEqual([1, 1, 1]);
  expect(results[0].players.map((p) => p.wins)).toEqual([1, 1, 1]);
});

it("keeps lower places tied when the leaders play on with one heart each", () => {
  const { s, sim } = round("midnight", 4);
  const players = [...s.players.values()];
  players[2].lives = players[3].lives = 2;
  s.timer = 1; sim.tick(dt);
  expect(players.map((p) => p.lives)).toEqual([1, 1, 0, 0]);
  sim.out("1");
  for (let i = 0; i < 600 && s.phase === "playing"; i++) sim.tick(dt);
  expect(players.map((p) => p.place)).toEqual([1, 2, 3, 3]);
});

it("keeps a survivor ahead of someone knocked out as time ran out", () => {
  const { s, sim, finish } = round("midnight", 5);
  const players = [...s.players.values()];
  players[2].lives = 2; players[3].lives = players[4].lives = 1;
  s.timer = 1; sim.out("4"); sim.tick(dt);
  sim.out("1"); finish();
  expect(players.map((p) => p.place)).toEqual([1, 2, 3, 4, 5]);
});

it.each([0, 1])("returns an abandoned round to the lobby with a %i second countdown", (countdown) => {
  const { sim, s, join, results } = round("midnight", 2, countdown);
  sim.leaveMatch("0"); sim.removePlayer("1");
  for (let i = 0; i < 120; i++) sim.tick(dt);
  expect(s.phase).toBe("lobby");
  expect(results).toHaveLength(0);
  expect(join().alive).toBe(true);
});

it("counts a shared round once each, keeping any previous wins", () => {
  const { s, sim, results, finish } = round("behind", 3);
  sim.mode.winsNeeded = 2;
  s.players.get("0")!.wins = 1;
  finish();
  expect([...s.players.values()].map((p) => p.wins)).toEqual([2, 1, 1]);
  expect(results).toHaveLength(1);
  expect(results[0].players.map((p) => p.wins)).toEqual([2, 1, 1]);
  expect(s.winner).toBe("0 wins the match!");
});

it("reports an abandoned borrowed round once without awarding a late ghost the win", () => {
  const { sim, join, results } = round("behind", 2);
  sim.single = true;
  const ghost = join();
  sim.leaveMatch("0"); sim.removePlayer("1");
  sim.tick(dt); sim.tick(dt);
  expect(results.map((r) => r.players)).toEqual([[]]);
  expect(ghost.wins).toBe(0);
});

it("leaves team wins and the winner announcement to the team rules", () => {
  const { sim, s, results, finish } = round("behind", 4);
  sim.mode.teams = 2;
  sim.toLobby(); sim.startMatch(); finish();
  expect(results).toHaveLength(1);
  const won = results[0].players.filter((p) => p.place === 1);
  expect(won).toHaveLength(2);
  const team = won[0].team;
  expect(s.teamWins[team]).toBe(1);
  for (const p of results[0].players) expect(p.wins).toBe(p.team === team ? 1 : 0);
  expect(s.winner).toContain("team wins the match!");
});

it("does not grant shared wins in an endless mode", () => {
  const { sim, s, results } = round("behind", 3);
  sim.mode.winBy = "none";
  s.timer = 1; sim.tick(dt);
  expect(s.phase).toBe("playing");
  expect(results).toHaveLength(0);
  expect([...s.players.values()].map((p) => p.wins)).toEqual([0, 0, 0]);
});
