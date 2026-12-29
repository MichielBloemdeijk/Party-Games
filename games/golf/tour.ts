import type { Content, LevelDef } from "./spec.ts";

// A place whose holes are of other courses. Every hole keeps the look of the course that it is from.

const listOf = (l: LevelDef): string[] => l.holes.split(",").map((id) => id.trim());
/** The course that this hole is from, or undefined when only mixed places have it. */
const homeOf = (content: Content, hole: string): string | undefined => Object.keys(content.levels).find((id) => !content.levels[id].mixed && (content.levels[id].field === hole || listOf(content.levels[id]).includes(hole)));

/** The same holes, so that neighbours are from different courses for as long as that is possible. */
export function spread(content: Content, holes: readonly string[]): string[] {
  const turns = new Map<string | undefined, number>();
  return holes.map((id) => { const home = homeOf(content, id), turn = turns.get(home) ?? 0; turns.set(home, turn + 1); return { id, turn }; }).sort((a, b) => a.turn - b.turn).map((h) => h.id);
}
/** What it looks like now. `n` is which hole of the match, and without it the one that is being played. */
export function levelNow(content: Content, s: { level: string; course: string; hole: number }, n = s.hole): LevelDef {
  const level = content.levels[s.level] ?? Object.values(content.levels)[0], home = level.mixed ? homeOf(content, s.course.split(",")[n] ?? "") : undefined;
  return home ? content.levels[home] : level;
}
/** How many holes a match has here. */
export const holesIn = (content: Content, s: { level: string; mode: string }): number => {
  const level = content.levels[s.level] ?? Object.values(content.levels)[0], mode = content.modes[s.mode] ?? Object.values(content.modes)[0];
  return Math.max(1, Math.min(Math.floor(mode.holes), listOf(level).filter((id) => Object.hasOwn(content.holes, id)).length));
};
