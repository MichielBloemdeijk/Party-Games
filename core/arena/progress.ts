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

/** Tells when it is time to show results again: after half a minute, then less and less often, up to every two minutes. */
export function nowAndThen(): () => boolean {
  const start = Date.now();
  let next = start + 30_000;
  return () => {
    const now = Date.now();
    if (now < next) return false;
    next = now + Math.min(120_000, now - start);
    return true;
  };
}

export interface LongRun<J, R> {
  /** Plays these and calls `each` for every one that is done, with its place in the list. */
  play(jobs: J[], each: (n: number, result: R) => void): Promise<R[]>;
  /** Everything besides the job that decides how a match goes, like changed settings. */
  settings?: unknown;
  /** The results so far, as text. Shown after half a minute, then up to every two minutes, and when the run is stopped. */
  show?(jobs: J[], results: R[]): string;
  /** More folders with code that decides how a match goes, besides the game itself and core/shared. */
  code?: string[];
  /** Plays everything again and keeps nothing. For matches that do more than give a result, like writing a file. */
  fresh?: boolean;
  /** What a job is called. Normally "matches". */
  what?: string;
  log?(text: string): void;
}

/**
 * Plays many matches without keeping anybody guessing: it says how far it is, shows results on the way, and leaves the processor to other programs.
 * Every result is kept, so the same command goes on where it was stopped. After a change to the game or the settings it starts again.
 * The same job must always end the same.
 */
export async function longRun<J, R>(game: string, jobs: J[], { play, settings, show, code = [], fresh, what = "matches", log = console.log }: LongRun<J, R>): Promise<R[]> {
  try { setPriority(constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* Then it runs like any other program. */ }
  const hash = createHash("sha1").update(JSON.stringify(settings ?? null));
  for (const f of [`games/${game}`, "core/shared", ...code].flatMap(sources)) hash.update(f).update(readFileSync(join(ROOT, f)));
  mkdirSync(KEPT, { recursive: true });
  for (const f of readdirSync(KEPT)) if (Date.now() - statSync(join(KEPT, f)).mtimeMs > WEEK) rmSync(join(KEPT, f), { force: true });
  const file = join(KEPT, `${game}-${hash.digest("hex").slice(0, 16)}.jsonl`), keys = jobs.map((j) => JSON.stringify(j)), known = new Map<string, R>();
  // The last line is only half there when the power went out.
  if (!fresh && existsSync(file)) for (const line of readFileSync(file, "utf8").split("\n")) { try { const [k, r] = JSON.parse(line) as [string, R]; known.set(k, r); } catch { /* Play it again. */ } }
  const out: R[] = [], left: number[] = [];
  keys.forEach((k, n) => { const r = known.get(k); if (r === undefined) left.push(n); else out[n] = r; });
  const old = jobs.length - left.length, start = Date.now();
  if (old) log(`${old} of ${jobs.length} ${what} were already played before`);
  if (!left.length) return out;
  let done = 0, said = start, stopped = false;
  const due = nowAndThen(), count = () => `${old + done} of ${jobs.length} ${what} (${Math.floor((100 * (old + done)) / jobs.length)}%)`;
  const soFar = () => {
    const have = [...jobs.keys()].filter((k) => k in out);
    if (show && have.length) log(`\nSO FAR\n\n${show(have.map((k) => jobs[k]), have.map((k) => out[k]))}\n`);
  };
  const halfway = () => { stopped = true; log(`\nStopped after ${count()}${fresh ? "" : ". The same command goes on from here"}`); soFar(); };
  // Somebody presses Ctrl+C. Leave only when everything is on the screen.
  const quit = () => { halfway(); process.stdout.write("", () => process.exit(130)); }, signals = ["SIGINT", "SIGTERM", "SIGBREAK"] as const;
  for (const s of signals) process.once(s, quit);
  if (!fresh && existsSync(file)) appendFileSync(file, "\n");
  const each = (i: number, r: R) => {
    const n = left[i], now = Date.now();
    out[n] = r; done++;
    if (!fresh) appendFileSync(file, `${JSON.stringify([keys[n], r])}\n`);
    if (stopped || done === left.length || now - said < 15_000) return;
    said = now;
    log(`${count()}, about ${span(((now - start) / done) * (left.length - done))} left`);
    if (due()) soFar();
  };
  try { await play(left.map((n) => jobs[n]), each); }
  catch (e) { halfway(); throw e; }
  finally { for (const s of signals) process.off(s, quit); }
  return out;
}
