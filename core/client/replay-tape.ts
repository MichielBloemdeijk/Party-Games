/** How much leads up to the hit, and how long we keep watching afterwards, in ms. */
const BEFORE = 1850, AFTER = 550, GAP = 400;
interface Shot<T> { time: number; picture: T }
interface Moment { time: number; title: string; who: string; score: number; right?: boolean }
interface Clip<T> extends Moment { shots: Shot<T>[] }

/** Half speed by the actual time of each picture, even on an uneven or slow screen. */
export function playAt<T>(clip: Clip<T>, elapsed: number) {
  const { shots } = clip, start = shots[0].time, at = start + elapsed * 0.5;
  const i = shots.findIndex(s => s.time > at);
  if (i <= 0) return null;
  const a = shots[i - 1], b = shots[i];
  return { a: a.picture, b: b.picture, mix: (at - a.time) / (b.time - a.time), progress: (at - start) / (shots.at(-1)!.time - start) };
}

/** A rolling window plus one favourite. The two can share pictures, so saving a clip never copies them. */
export class Tape<T> {
  clip: Clip<T> | null = null;
  private moment: Moment | null = null;
  private readonly recent: Shot<T>[] = [];
  private readonly spare: T[] = [];
  private readonly limit: number;
  private readonly interval: number;
  private next = 0;
  constructor(fps: number) {
    this.interval = 1000 / fps;
    this.limit = Math.ceil((BEFORE + AFTER) / this.interval) + 1;
  }
  get finishing(): boolean { return !!this.moment; }

  mark(m: Moment, fresh = false): void {
    // Don't settle for half an incident on joining late, and don't keep postponing the end of a pile-up.
    if (!this.recent.length || m.time - this.recent[0].time < 500) return;
    if (this.moment ? this.moment.score >= m.score : !fresh && (this.clip?.score ?? 0) > m.score) return;
    this.moment = m;
  }

  /** Get rid of broken footage on suspending the tab or turning the phone. Keep a completed highlight. */
  interrupt(): void {
    this.moment = null;
    for (const s of this.recent) if (!this.clip?.shots.includes(s)) this.spare.push(s.picture);
    this.recent.length = this.next = 0;
  }
  /** Take at most one picture, returning true when a new clip is ready. */
  record(time: number, take: (reuse?: T) => T): boolean {
    const last = this.recent.at(-1);
    if (last && time - last.time > GAP) this.interrupt();
    if (time < this.next) return false;
    // Keep the cadence through a little jitter. After a hitch never try to make up every missed frame.
    this.next = this.recent.length ? Math.max(this.next + this.interval, time + this.interval / 2) : time + this.interval;
    if (this.recent.length === this.limit) {
      const oldest = this.recent.shift()!;
      if (!this.clip?.shots.includes(oldest)) this.spare.push(oldest.picture);
    }
    this.recent.push({ time, picture: take(this.spare.pop()) });
    if (!this.moment || time - this.moment.time < AFTER) return false;
    const shots = this.recent.filter(s => s.time >= this.moment!.time - BEFORE);
    if (this.clip) for (const s of this.clip.shots) if (!this.recent.includes(s)) this.spare.push(s.picture);
    this.clip = { ...this.moment, shots };
    this.moment = null;
    return true;
  }
  /** Only the winning clip is needed while the results are up. */
  finish(drop: (picture: T) => void): void {
    this.interrupt();
    for (const picture of this.spare) drop(picture);
    this.spare.length = 0;
  }
  clear(drop: (picture: T) => void): void {
    this.finish(drop);
    if (this.clip) for (const s of this.clip.shots) drop(s.picture);
    this.clip = null;
  }
}
