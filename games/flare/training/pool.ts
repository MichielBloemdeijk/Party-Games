import { availableParallelism } from "node:os";
import { Worker, isMainThread, parentPort } from "node:worker_threads";
import { play, type Job, type Result } from "./match.ts";

/** Plays many matches at once, one per processor core. The results are in the order of the jobs. */
export class Pool {
  private workers = Array.from({ length: Math.max(1, availableParallelism() - 2) }, () => new Worker(new URL(import.meta.url)));
  run(jobs: Job[]): Promise<Result[]> {
    const out: Result[] = [];
    let next = 0, done = 0;
    return new Promise((ok, fail) => {
      if (!jobs.length) return ok(out);
      for (const w of this.workers) {
        const give = () => { if (next < jobs.length) { const n = next++; w.postMessage([n, jobs[n]]); } };
        w.removeAllListeners();
        w.on("error", fail);
        w.on("message", ([n, r]: [number, Result]) => { out[n] = r; if (++done === jobs.length) ok(out); else give(); });
        give();
      }
    });
  }
  close(): void { for (const w of this.workers) void w.terminate(); }
}
if (!isMainThread) parentPort!.on("message", ([n, job]: [number, Job]) => parentPort!.postMessage([n, play(job)]));
