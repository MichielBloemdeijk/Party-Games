// The time of the games. It stands still while whoever hosts is away, and it does not notice when the browser froze this page for a while.
// Everything that runs in the rooms uses it, because it takes the place of the normal timers.
const real = { now: performance.now.bind(performance), date: Date.now.bind(Date), set: setTimeout.bind(globalThis), clear: clearTimeout.bind(globalThis), every: setInterval.bind(globalThis) };
/** The real ones, for what has to go on while the games wait. */
export const outside = real;
/** Longer than this without a sign of life, and we were frozen. */
const FROZEN = 1000;
const zero = real.date() - real.now();
let lost = 0, held = false, last = real.now(), next: ReturnType<typeof setTimeout> | undefined, count = 0;
/** Milliseconds since the start in which the games could run. */
const time = (): number => { const now = real.now(), gone = now - last; last = now; if (held || gone > FROZEN) lost += gone; return now - lost; };
interface Timer { at: number; every: number | null; act: () => void }
const timers = new Map<number, Timer>();
const plan = (): void => {
  real.clear(next); next = undefined;
  if (held) return;
  let first = Infinity; for (const t of timers.values()) first = Math.min(first, t.at);
  if (first < Infinity) next = real.set(run, Math.max(0, first - time()));
};
const run = (): void => {
  const now = time();
  for (const [id, t] of [...timers].filter(([, t]) => t.at <= now).sort((a, b) => a[1].at - b[1].at)) {
    if (timers.get(id) !== t) continue;
    if (t.every === null) timers.delete(id); else t.at = Math.max(t.at + t.every, now - t.every);
    try { t.act(); } catch (e) { real.set(() => { throw e; }, 0); }
  }
  plan();
};
const add = (f: (...a: unknown[]) => void, ms: number | undefined, every: boolean, a: unknown[]): number => {
  const wait = Math.max(every ? 1 : 0, Number(ms) || 0), id = ++count;
  timers.set(id, { at: time() + wait, every: every ? wait : null, act: () => f(...a) });
  plan();
  return id;
};
const stop = (id: unknown): void => { if (timers.delete(Number(id))) plan(); };
Object.assign(globalThis, { setTimeout: (f: () => void, ms?: number, ...a: unknown[]) => add(f, ms, false, a), setInterval: (f: () => void, ms?: number, ...a: unknown[]) => add(f, ms, true, a), clearTimeout: stop, clearInterval: stop });
performance.now = time;
Date.now = () => Math.round(zero + time());
// So that a freeze is noticed, also when no game is running.
real.every(time, 250);
/** Lets the games wait, or go on. */
export const hold = (on: boolean): void => { time(); held = on; plan(); };
export const waits = (): boolean => held;
