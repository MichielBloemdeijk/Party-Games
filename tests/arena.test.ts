import { existsSync } from "node:fs";
import { expect, test } from "vitest";
import { Pool, loadArena } from "../core/arena/pool.ts";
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
