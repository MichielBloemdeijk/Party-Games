import { createHash } from "node:crypto";
import { parentPort, workerData } from "node:worker_threads";
import type { GameDef } from "../core/shared/game.ts";
import { rngFrom } from "../core/shared/random.ts";

// Plays a bit of every mode of one game, for plain.test.ts, with or without the bookkeeping for players on other computers.
const { id, plain } = workerData as { id: string; plain: boolean };
// Before the game is loaded.
if (plain) await import("../core/arena/plain.ts");
const def = (await import(`../games/${id}/game.ts`)).default as GameDef<any, any>, names = def.store.defaultContent() as { modes: Record<string, { level?: string }>; levels: object };
for (const [i, mode] of Object.keys(names.modes).entries()) {
  const levels = Object.keys(names.levels), content = def.store.defaultContent() as any, effects: unknown[] = [];
  if ("countdown" in content.modes[mode]) content.modes[mode].countdown = Math.min(content.modes[mode].countdown, 1);
  const sim = def.create({ content, rng: rngFrom(40 + i), emit: (f: unknown) => effects.push(structuredClone(f)), tell: () => {} }) as any;
  sim.setBots(6); sim.setLevel(levels[i % levels.length]); sim.setMode(mode); sim.toLobby(); sim.startMatch();
  const seen: string[] = [];
  for (let t = 0; t < 15; t++) {
    for (let n = 0; n < 60; n++) sim.tick(1 / 60);
    seen.push(createHash("sha1").update(JSON.stringify([sim.state.toJSON(), effects.splice(0)])).digest("hex").slice(0, 10));
  }
  parentPort!.postMessage([mode, seen]);
}
