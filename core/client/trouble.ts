import type { Room } from "@colyseus/sdk";
import { SLOW, TROUBLE, type Slow, type Trouble } from "../shared/trouble.ts";

/** Longer than this between two signs of life, and the page itself stood still. In seconds. */
const STILL = 2;
/** After this many seconds a report from before a reload is no longer interesting. */
const OLD = 300;
/** When the connection ends within this many seconds after a report, it is sent again. */
const AGAIN = 30;

/** Keeps track of when there was news and whether the page kept running. Times are in seconds on the clock of the computer, which goes on while it sleeps. */
export class Diary {
  private news: number; private life: number;
  private frozen = 0; private offline = false; private hidden = false;
  fps = 0;
  constructor(now: number) { this.news = this.life = now; }
  /** The page runs. */
  alive(now: number, hidden = false): void {
    if (now - this.life > STILL) this.frozen += now - this.life;
    this.life = now;
    this.hidden ||= hidden;
  }
  noNetwork(): void { this.offline = true; }
  /** What went wrong up to now, if anything did. */
  report(now: number, reloaded = false): Trouble | null {
    this.alive(now, this.hidden);
    const quiet = now - this.news;
    if (quiet < TROUBLE) return null;
    return { quiet, frozen: this.frozen, offline: this.offline, hidden: this.hidden, reloaded, fps: this.fps };
  }
  /** Something came in. Returns what went wrong before that. */
  heard(now: number, hidden = false): Trouble | null {
    const report = this.report(now);
    this.news = now;
    this.frozen = 0; this.offline = false; this.hidden = hidden;
    return report;
  }
}

/** Tells the server afterwards what a bad moment looked like from here. */
export function keepDiary(room: Room, name: string, slow: Slow): void {
  const key = `trouble-${name}`, now = () => Date.now() / 1000, diary = new Diary(now());
  // Old news can still come in just before a dead connection ends, and then the report gets lost with it. So keep it for a while.
  let last: Trouble | null = null, told = 0;
  const send = (t: Trouble | null) => { if (!t) return; last = t; told = now(); room.send("trouble", t); };
  const lately = () => (now() - told < AGAIN ? last : null);
  // From before the page loaded again.
  try {
    const { at, trouble } = JSON.parse(sessionStorage.getItem(key) ?? "null") ?? {};
    sessionStorage.removeItem(key);
    if (now() - at < OLD) send(trouble);
  } catch { /* Then not. */ }
  // The server takes one report every few seconds, so this one waits for the one above.
  if (slow.fails || slow.loading >= SLOW) setTimeout(() => room.send("trouble", slow), 4000);
  let frames = 0, since = now();
  const frame = () => { frames++; requestAnimationFrame(frame); };
  requestAnimationFrame(frame);
  setInterval(() => {
    const t = now();
    diary.alive(t, document.hidden);
    if (t - since >= 10) { diary.fps = frames / (t - since); frames = 0; since = t; }
  }, 500);
  addEventListener("offline", () => diary.noNetwork());
  addEventListener("pagehide", () => {
    const trouble = diary.report(now(), true) ?? lately();
    try { if (trouble) sessionStorage.setItem(key, JSON.stringify({ at: now(), trouble: { ...trouble, reloaded: true } })); } catch { /* Then not. */ }
  });
  let again = false;
  room.onReconnect(() => { again = true; });
  room.onStateChange(() => {
    const t = diary.heard(now(), document.hidden);
    send(t ?? (again ? lately() : null));
    again = false;
  });
}
