import { existsSync } from "node:fs";
import { expect, test } from "vitest";
import { loadArena } from "../core/arena/pool.ts";
import { mixed } from "../core/arena/stats.ts";
import { allGames } from "../core/server/games.ts";

test.each(allGames.filter((id) => existsSync(`games/${id}/arena.ts`)))("%s plays simulated matches", async (id) => {
  const arena = await loadArena(id), { store } = (await import(`../games/${id}/game.ts`)).default, content = store.defaultContent(), untouched = JSON.stringify(content);
  const traits = arena.traits(content);
  for (const t of arena.balanced) expect(Object.keys(traits)).toContain(t);
  const jobs = mixed(traits, { matches: 12, players: arena.players, levels: Object.keys(content.levels), mode: arena.mode, seed: 5 });
  for (const job of jobs) {
    const r = arena.play(content, job);
    expect(r.place).toHaveLength(arena.players); expect(r.stats).toHaveLength(arena.players); expect(r.place).toContain(1);
  }
  expect(arena.play(content, jobs[0])).toEqual(arena.play(content, jobs[0]));
  expect(JSON.stringify(content)).toBe(untouched);
}, 60000);
