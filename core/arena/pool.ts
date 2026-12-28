import { availableParallelism } from "node:os";
import { Worker, isMainThread, parentPort } from "node:worker_threads";
import type { ArenaDef, Job, Outcome } from "./arena.ts";

export const loadArena = async (game: string) => (await import(`../../games/${game}/arena.ts`)).default as ArenaDef<any>;

/** Plays many matches at once on most processor cores. The outcomes are in the order of the jobs. */
export class Pool {
  private workers: Worker[];
  private game: string;
  constructor(game: string, size = Math.max(1, Math.floor(availableParallelism() * 0.75))) {
    this.game = game;
    this.workers = Array.from({ length: size }, () => new Worker(new URL(import.meta.url)));
  }
  run(content: unknown, jobs: Job[], each?: (n: number, outcome: Outcome) => void): Promise<Outcome[]> {
    const out: Outcome[] = [];
    let next = 0, done = 0;
    return new Promise((ok, fail) => {
      if (!jobs.length) return ok(out);
      for (const w of this.workers) {
        const give = () => { if (next < jobs.length) { const n = next++; w.postMessage([n, jobs[n]]); } };
        w.removeAllListeners();
        w.on("error", fail);
        w.on("message", ([n, r]: [number, Outcome]) => { out[n] = r; each?.(n, r); if (++done === jobs.length) ok(out); else give(); });
        w.postMessage([-1, { game: this.game, content }]);
        give();
      }
    });
  }
  close(): void { for (const w of this.workers) void w.terminate(); }
}

if (!isMainThread && parentPort) {
  const port = parentPort;
  let arena: Promise<ArenaDef<any>>, content: unknown;
  // Before any game is loaded. Nobody watches these matches, so nothing has to be kept in sync.
  const ready = import("./plain.ts");
  port.on("message", async ([n, data]: [number, any]) => {
    if (n < 0) { content = data.content; arena = ready.then(() => loadArena(data.game)); return; }
    const settings = content;
    port.postMessage([n, (await arena).play(settings, data)]);
  });
}
