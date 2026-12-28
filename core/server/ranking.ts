import type { Period } from "../shared/stats.ts";

/** The numbers behind the leaderboards. docs/how-it-works.md tells why they are like this. */
export const RULES = {
  /** After this many evenings of a game, a result counts half. Evenings on which nobody plays it don't count, so nothing fades by itself. */
  half: 6,
  /** Results that count for less than this are left out. */
  least: 0.02,
  /** Somebody who came in later than this part of the match is not in its result. */
  late: 0.5,
  /** Whoever leaves after this part of the match comes last. */
  stayed: 0.25,
  /** The first time somebody leaves on an evening is free: phones run empty. */
  freeLeaves: 1,
  /** How much an uncertain strength is lowered. */
  careful: 0.5,
  /** An evening ends at this hour of the next day. */
  dawn: 6,
  /** What you need before you get a place: matches in a game, and matches and games for the leaderboard of all games. */
  need: { all: { matches: 5, total: 10, games: 3 }, month: { matches: 5, total: 10, games: 3 }, tonight: { matches: 3, total: 5, games: 2 } } satisfies Record<Period, object>,
};

/** The evening that a moment belongs to, such as "2026-05-31". */
export function eveningOf(at: number): string {
  const d = new Date(at);
  d.setHours(d.getHours() - RULES.dawn);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Everybody on one side of a match, with "" for each bot. A lower place is better. */
export interface Side { ids: string[]; place: number }
export interface Contest { evening: string; sides: Side[] }
export interface Strength { value: number; matches: number }

/** How strong somebody seems who never played. */
export const UNKNOWN = -RULES.careful;
/** The chance to beat an average friend, from 0 to 100. */
export const scoreOf = (strength: number): number => 100 / (1 + Math.exp(-strength));

/**
 * Finds the strength of everybody that explains all results best, looking at all of them at once (a Bradley-Terry model). So it matters who you
 * play against: winning from somebody much weaker tells almost nothing. Everybody starts out average, and moves away from that with more results.
 * The strength of a team is the average of its members. All bots together count as one player who plays in many teams.
 */
export function strengths(list: Contest[], fading: boolean): Map<string, Strength> {
  const evenings = [...new Set(list.map((c) => c.evening))].sort(), age = new Map(evenings.map((e, i) => [e, evenings.length - 1 - i]));
  const index = new Map<string, number>(), matches = new Map<string, number>(), at = (id: string) => { let i = index.get(id); if (i === undefined) index.set(id, i = index.size); return i; };
  /** The first side did better, or as well when `goal` is a half. */
  const pairs: { a: number[]; b: number[]; goal: number; weight: number }[] = [];
  for (const { evening, sides } of list) {
    for (const id of new Set(sides.flatMap((s) => s.ids))) if (id) matches.set(id, (matches.get(id) ?? 0) + 1);
    const fresh = fading ? 0.5 ** (age.get(evening)! / RULES.half) : 1;
    if (fresh < RULES.least) continue;
    const all = [...sides].sort((x, y) => x.place - y.place).map((s) => ({ place: s.place, ids: s.ids.map(at) }));
    // A match with many people tells more than a duel, but it is still one match with one kind of luck.
    all.forEach((a, i) => { for (const b of all.slice(i + 1)) pairs.push({ a: a.ids, b: b.ids, goal: a.place === b.place ? 0.5 : 1, weight: fresh / Math.sqrt(all.length - 1) }); });
  }
  const value = new Float64Array(index.size), slope = new Float64Array(index.size), curve = new Float64Array(index.size);
  const mean = (ids: number[]) => { let sum = 0; for (const i of ids) sum += value[i]; return sum / ids.length; };
  for (let round = 0; round < 40; round++) {
    for (let i = 0; i < value.length; i++) { slope[i] = -value[i]; curve[i] = 1; }
    for (const { a, b, goal, weight } of pairs) {
      const chance = 1 / (1 + Math.exp(mean(b) - mean(a))), off = weight * (goal - chance), sure = weight * chance * (1 - chance);
      for (const i of a) { slope[i] += off / a.length; curve[i] += sure / a.length; }
      for (const i of b) { slope[i] -= off / b.length; curve[i] += sure / b.length; }
    }
    let largest = 0;
    for (let i = 0; i < value.length; i++) {
      const step = Math.max(-1, Math.min(1, (0.7 * slope[i]) / curve[i]));
      value[i] += step;
      largest = Math.max(largest, Math.abs(step));
    }
    if (largest < 1e-4) break;
  }
  // Somebody whose results are all too old is as unknown as somebody who never played.
  return new Map([...matches].map(([id, n]) => { const i = index.get(id); return [id, { value: i === undefined ? UNKNOWN : value[i] - RULES.careful / Math.sqrt(curve[i]), matches: n }]; }));
}
