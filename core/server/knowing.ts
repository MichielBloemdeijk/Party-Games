import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { Rehearsal } from "../shared/match.ts";
import type { News } from "../shared/result.ts";

// Who practised or finished which kind of game, and when everybody practises. Every game has its own process, so the front door keeps what
// people know and says it again when somebody comes in, and the choice of the host is a small file that all games read.

const known = new Map<string, Set<string>>();
const of = (game: string, player: string): Set<string> => {
  const key = `${game}/${player}`;
  if (!known.has(key)) { if (known.size > 5000) known.clear(); known.set(key, new Set()); }
  return known.get(key)!;
};
export const knows = (game: string, player: string, kind: string): boolean => !!known.get(`${game}/${player}`)?.has(kind);
/** Returns false when that was no news. */
export function learn(game: string, player: string, kind: string): boolean { const k = of(game, player); if (!kind || k.has(kind)) return false; k.add(kind); return true; }
/** What the front door remembers about somebody. `kindOf` says what kind of game a mode is. */
export function remember(n: Extract<News, { k: "knows" }>, kindOf: (mode: string) => string): void {
  for (const k of n.kinds) learn(n.game, n.player, k);
  for (const m of n.modes) learn(n.game, n.player, kindOf(m));
}
/** Forgets everything, as after a restart. For tests. */
export const forget = (): void => known.clear();

export type When = ReturnType<Rehearsal["when"]>;
const WHEN: readonly When[] = ["first", "always", "never"];
export const isWhen = (w: unknown): w is When => WHEN.includes(w as When);
/** When to practise, the same for all games on this server. */
export function readWhen(file: string): When {
  try { const { when } = JSON.parse(readFileSync(file, "utf8")) as { when?: unknown }; if (isWhen(when)) return when; } catch { /* Nobody chose yet. */ }
  return "first";
}
export function writeWhen(file: string, when: When): void {
  try { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, JSON.stringify({ when })); } catch (e) { console.warn(`Could not save ${file}`, e); }
}
