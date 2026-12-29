import { Worker } from "node:worker_threads";
import { expect, test } from "vitest";
import { allGames } from "../core/server/games.ts";

// The arena and most tests of the rules leave out the bookkeeping that sends changes to players, see core/arena/plain.ts.
// That is only allowed as long as every game goes exactly the same without it: in every mode, second by second.
const play = (id: string, plain: boolean) => new Promise<Record<string, string[]>>((done, fail) => {
  const out: Record<string, string[]> = {}, worker = new Worker(new URL("./plain-worker.ts", import.meta.url), { workerData: { id, plain } });
  worker.on("message", ([mode, seen]) => { out[mode] = seen; }); worker.once("error", fail); worker.once("exit", () => done(out));
});
test.each(allGames)("%s goes the same with and without the bookkeeping for players", async (id) => {
  const real = await play(id, false);
  expect(Object.keys(real).length).toBeGreaterThan(0);
  // It really played: the state is another one every second.
  for (const [mode, seen] of Object.entries(real)) expect(new Set(seen).size, mode).toBeGreaterThan(5);
  expect(await play(id, true)).toEqual(real);
}, 60_000);
