import type { MatchResult } from "../core/shared/result.ts";
import type { Tallied } from "../core/shared/stats.ts";

/** A finished match, the same in the books of everybody who was there. */
export interface Played { uid: string; game: string; ended: string; tuned: boolean; result: MatchResult; tally?: Tallied }
/** What somebody has on their own phone: achievements by "game/achievement", their matches, and what they practised as "game/kind". */
export interface Book { name: string; skin: string; color: number; classes: Record<string, string>; has: Record<string, { times: number; /** When, or empty. */ earned: string }>; matches: Played[]; knows: string[] }
/** How many matches somebody keeps. The browser has room for about 5 MB. */
export const MATCHES = 300;

/** Adds what is new. Nothing that somebody earned ever gets lost this way. */
export function mix(old: Book, news: Partial<Book>): Book {
  const has = { ...old.has };
  for (const [k, a] of Object.entries(news.has ?? {})) { const b = has[k]; has[k] = { times: Math.max(a.times, b?.times ?? 0), earned: b?.earned || a.earned }; }
  const all = new Map(old.matches.map((m) => [m.uid, m]));
  for (const m of news.matches ?? []) all.set(m.uid, m);
  const matches = [...all.values()].sort((a, b) => Date.parse(a.ended) - Date.parse(b.ended)).slice(-MATCHES);
  return { name: news.name || old.name, skin: news.skin || old.skin, color: news.color ?? old.color, classes: { ...old.classes, ...news.classes }, has, matches, knows: news.knows ?? old.knows };
}

// In the browser of somebody.
const EMPTY: Book = { name: "", skin: "", color: 0, classes: {}, has: {}, matches: [], knows: [] }, where = (code: string) => `book:${code}`;
export function readBook(code: string): Book { try { return { ...EMPTY, ...JSON.parse(localStorage.getItem(where(code)) ?? "{}") as Partial<Book> }; } catch { return EMPTY; } }
export function writeBook(code: string, news: Partial<Book>): void {
  const book = mix(readBook(code), news);
  // When the browser is full, the oldest matches go. Achievements are small.
  for (let keep = MATCHES; keep >= 0; keep = keep > 10 ? Math.floor(keep / 2) : keep - 10) try { localStorage.setItem(where(code), JSON.stringify({ ...book, matches: keep ? book.matches.slice(-keep) : [] })); return; } catch { /* Try with fewer. */ }
  console.warn("Could not write in the book");
}
