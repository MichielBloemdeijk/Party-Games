import { availableParallelism } from "node:os";
import { Worker, isMainThread, parentPort } from "node:worker_threads";
import type { Job, Result } from "./match.ts";

/** Plays many matches at once, one per processor core. The results are in the order of the jobs. */
export class Pool {
  private workers: Worker[];
  constructor(size = Math.max(1, availableParallelism() - 2)) { this.workers = Array.from({ length: size }, () => new Worker(new URL(import.meta.url))); }
  run(jobs: Job[], each?: (n: number, result: Result) => void): Promise<Result[]> {
    const out: Result[] = [];
    let next = 0, done = 0;
    return new Promise((ok, fail) => {
      if (!jobs.length) return ok(out);
      for (const w of this.workers) {
        const give = () => { if (next < jobs.length) { const n = next++; w.postMessage([n, jobs[n]]); } };
        w.removeAllListeners();
        w.on("error", fail);
        w.on("message", ([n, r]: [number, Result]) => { out[n] = r; each?.(n, r); if (++done === jobs.length) ok(out); else give(); });
        give();
      }
    });
  }
  close(): void { for (const w of this.workers) void w.terminate(); }
}
if (!isMainThread) {
  // Without keeping the state in sync, because nobody watches. That has to be loaded before the game.
  const match = import("../../../core/arena/plain.ts").then(() => import("./match.ts"));
  parentPort!.on("message", async ([n, job]: [number, Job]) => parentPort!.postMessage([n, (await match).play(job)]));
}
