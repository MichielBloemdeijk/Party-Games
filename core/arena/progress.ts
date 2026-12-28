import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { constants, setPriority, tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../..", import.meta.url)), KEPT = join(tmpdir(), "party-arena"), WEEK = 7 * 86_400_000;
const span = (ms: number): string => (ms < 90_000 ? `${Math.max(1, Math.round(ms / 1000))} seconds` : `${Math.round(ms / 60_000)} minutes`);

/** Every file that can change how a match goes. */
function sources(dir: string): string[] {
  return readdirSync(join(ROOT, dir), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))
    .flatMap((f) => (f.isDirectory() ? (["client", "tests"].includes(f.name) ? [] : sources(`${dir}/${f.name}`)) : f.name.endsWith(".ts") ? [`${dir}/${f.name}`] : []));
}

export interface LongRun<J, R> {
  /** Plays these and calls `each` for every one that is done, with its place in the list. */
  play(jobs: J[], each: (n: number, result: R) => void): Promise<R[]>;
  /** Everything besides the job that decides how a match goes, like changed settings. */
  settings?: unknown;
  /** The results so far, as text. Shown every two minutes. */
  show?(jobs: J[], results: R[]): string;
  log?(text: string): void;
}

/**
 * Plays many matches without keeping anybody guessing: it says how far it is, shows results on the way, and leaves the processor to other programs.
 * Every result is kept, so the same command goes on where it was stopped. After a change to the game or the settings it starts again.
 * The same job must always end the same.
 */
export async function longRun<J, R>(game: string, jobs: J[], { play, settings, show, log = console.log }: LongRun<J, R>): Promise<R[]> {
  try { setPriority(constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* Then it runs like any other program. */ }
  const hash = createHash("sha1").update(JSON.stringify(settings ?? null));
  for (const f of [...sources(`games/${game}`), ...sources("core/shared")]) hash.update(f).update(readFileSync(join(ROOT, f)));
  mkdirSync(KEPT, { recursive: true });
  for (const f of readdirSync(KEPT)) if (Date.now() - statSync(join(KEPT, f)).mtimeMs > WEEK) rmSync(join(KEPT, f), { force: true });
  const file = join(KEPT, `${game}-${hash.digest("hex").slice(0, 16)}.jsonl`), keys = jobs.map((j) => JSON.stringify(j)), known = new Map<string, R>();
  // The last line is only half there when the power went out.
  if (existsSync(file)) for (const line of readFileSync(file, "utf8").split("\n")) { try { const [k, r] = JSON.parse(line) as [string, R]; known.set(k, r); } catch { /* Play it again. */ } }
  const out: R[] = [], left: number[] = [];
  keys.forEach((k, n) => { const r = known.get(k); if (r === undefined) left.push(n); else out[n] = r; });
  const old = jobs.length - left.length, start = Date.now();
  if (old) log(`${old} of ${jobs.length} matches were already played before`);
  if (!left.length) return out;
  let done = 0, said = start, shown = start;
  if (existsSync(file)) appendFileSync(file, "\n");
  await play(left.map((n) => jobs[n]), (i, r) => {
    const n = left[i], now = Date.now();
    out[n] = r; done++;
    appendFileSync(file, `${JSON.stringify([keys[n], r])}\n`);
    if (done === left.length || now - said < 15_000) return;
    said = now;
    log(`${old + done} of ${jobs.length} matches (${Math.floor((100 * (old + done)) / jobs.length)}%), about ${span(((now - start) / done) * (left.length - done))} left`);
    if (!show || now - shown < 120_000) return;
    shown = now;
    const have = [...jobs.keys()].filter((k) => k in out);
    log(`\nSO FAR\n\n${show(have.map((k) => jobs[k]), have.map((k) => out[k]))}\n`);
  });
  return out;
}
