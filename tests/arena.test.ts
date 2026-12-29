import { existsSync } from "node:fs";
import { expect, test } from "vitest";
import { longRun } from "../core/arena/progress.ts";
import { Pool, loadArena } from "../core/arena/pool.ts";
import { report } from "../core/arena/report.ts";
import { mixed } from "../core/arena/stats.ts";
import { allGames } from "../core/server/games.ts";

test.each(allGames.filter((id) => existsSync(`games/${id}/arena.ts`)))("%s plays simulated matches", async (id) => {
  const arena = await loadArena(id), { store } = (await import(`../games/${id}/game.ts`)).default, content = store.defaultContent(), untouched = JSON.stringify(content);
  const traits = arena.traits(content);
  for (const t of arena.balanced) expect(Object.keys(traits)).toContain(t);
  const jobs = mixed(traits, { matches: 12, players: arena.players, levels: Object.keys(content.levels), mode: arena.mode, seed: 5 });
  const outcomes = jobs.map((job) => arena.play(content, job));
  for (const r of outcomes) { expect(r.place).toHaveLength(arena.players); expect(r.stats).toHaveLength(arena.players); expect(r.place).toContain(1); }
  expect(arena.play(content, jobs[0])).toEqual(outcomes[0]);
  // The workers leave out everything that sends the state to players. That may not change how a match goes.
  const pool = new Pool(id, 2);
  try { expect(await pool.run(content, jobs.slice(0, 4))).toEqual(outcomes.slice(0, 4)); } finally { pool.close(); }
  expect(JSON.stringify(content)).toBe(untouched);
}, 120000);

test("a long run that is stopped shows what it has, goes on where it was, and starts again with other settings", async () => {
  const jobs = [1, 2, 3, 4], settings = Math.random(), played: number[] = [], log: string[] = [];
  const run = (upTo: number, more: object = {}) => longRun<number, number>("flare", jobs, {
    settings: { settings, ...more }, log: (t) => log.push(t.trim()), show: (list, all) => list.map((j, n) => `${j} gave ${all[n]}`).join(", "),
    play: async (list, each) => list.map((j, n) => { if (j > upTo) throw new Error("stopped"); played.push(j); each(n, j * 10); return j * 10; }),
  });
  await expect(run(2)).rejects.toThrow("stopped");
  expect([await run(9), played, log]).toEqual([[10, 20, 30, 40], [1, 2, 3, 4], ["Stopped after 2 of 4 matches (50%). The same command goes on from here", "SO FAR\n\n1 gave 10, 2 gave 20", "2 of 4 matches were already played before"]]);
  expect(await run(9, { other: true })).toEqual([10, 20, 30, 40]);
  expect(played).toHaveLength(8);
  expect(await run(9, { other: true })).toEqual([10, 20, 30, 40]);
  expect(played).toHaveLength(8);
});

test("results can be shown after a single match, when most traits have not played yet", () => {
  const traits = { class: ["a", "b", "c"], skill: ["low", "high"] }, job = { fighters: [{ class: "b", skill: "low" }, { class: "b", skill: "low" }], level: "one", mode: "m", seed: 1 };
  const text = report([{ job, outcome: { place: [0, 0], seconds: 1, stats: [{ kos: 2 }, { kos: 4 }] } }], { traits, balanced: ["class"], levels: ["one", "two"], players: 2, slack: 0.15 });
  expect(text).toMatch(/b .*3\.00/); expect(text).toMatch(/c .* -/);
});
