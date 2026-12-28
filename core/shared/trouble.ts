/** What a browser remembers about a moment without news from the server, to tell a bad network from a computer that could not keep up. All times are in seconds. */
export interface Trouble {
  /** Without any news. */
  quiet: number;
  /** How much of that the page itself stood still. */
  frozen: number;
  /** The browser said that there was no network at all. */
  offline: boolean;
  /** Somebody looked at another tab or window, where browsers slow a page down. */
  hidden: boolean;
  /** The page had to load again. */
  reloaded: boolean;
  /** Pictures per second before it went wrong. */
  fps: number;
}
/** How it went when a page had a hard time before it was in the game. */
export interface Slow {
  /** From opening the page until it was in the game, in seconds. */
  loading: number;
  /** How many downloads and tries to join went wrong, and what the last one said. */
  fails: number; why: string;
}
/** Loading may take this long, in seconds. */
export const SLOW = 20;

/** Shorter than this is not worth mentioning. */
export const TROUBLE = 4;

/** One line for the window of the server, or "" for something that is no report. */
export function describe(m: unknown): string {
  if (!m || typeof m !== "object") return "";
  const t = m as Partial<Record<keyof Trouble, unknown>>, n = (v: unknown, most: number) => (typeof v === "number" && v >= 0 ? Math.min(most, Math.round(v)) : 0);
  const s = m as Partial<Record<keyof Slow, unknown>>, loading = n(s.loading, 3600), fails = n(s.fails, 999);
  if (fails || loading >= SLOW) return `needed ${loading} seconds to load${fails ? `, and ${fails} ${fails === 1 ? "try" : "tries"} went wrong (${String(s.why).replace(/[^\w .,:'-]/g, "").slice(0, 80)})` : ""}`;
  const quiet = n(t.quiet, 3600), frozen = Math.min(quiet, n(t.frozen, 3600));
  if (quiet < TROUBLE) return "";
  const why = t.offline === true ? "their computer had no network" : frozen > quiet / 2 ? `their page or computer stood still for ${frozen} of them` : `their page kept running${frozen ? ` except for ${frozen} of them` : ""}, so the network was silent`;
  return `heard nothing for ${quiet} seconds: ${why}${t.hidden === true ? ", in a hidden tab" : ""}${t.reloaded === true ? ", and the page loaded again" : ""} (${n(t.fps, 500)} pictures per second before)`;
}
