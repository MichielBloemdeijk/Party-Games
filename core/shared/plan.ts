import type { Sided } from "./split.ts";

/** One match of a game among several that are played after each other. */
export interface Planned { mode: string; /** Empty: another place every time. */ level: string; /** See split.ts. */ split: number; /** Who won, once it is over. */ won?: string }
export const MOST_PLANNED = 9;

/** `random` in the state: may the game choose the place? Empty where there is nothing to choose. */
export type Random = "" | "on" | "off";
interface Things { modes: Record<string, Sided & { level?: string }>; levels: Record<string, unknown> }

/** `plan` in the state. Empty where a match is a whole evening by itself, and a list with nothing in it as long as there is only one match. */
export function readPlan(text: string): Planned[] { try { const p = JSON.parse(text || "[]"); return Array.isArray(p) ? p : []; } catch { return []; } }
/** What somebody sent, with only what this game has. */
export function cleanPlan(raw: unknown, { modes, levels }: Things): Planned[] {
  if (!Array.isArray(raw)) return [];
  const list = raw.slice(0, MOST_PLANNED).filter((r) => r && typeof r === "object" && Object.hasOwn(modes, r.mode)).map((r): Planned => ({
    mode: r.mode, level: Object.hasOwn(levels, r.level) ? r.level : "", split: Number.isInteger(r.split) && r.split >= 0 && r.split < 9 ? r.split : 0, ...(typeof r.won === "string" && r.won ? { won: r.won.slice(0, 40) } : {}) }));
  return list.length > 1 ? list : [];
}
/** Which one comes next: the first that nobody has played. When all of them are over it starts from the beginning. */
export const nextOf = (plan: Planned[]): number => Math.max(0, plan.findIndex((r) => !r.won));

/** A mode with a place of its own is only played there, and nothing else is. */
export function goesWith(modes: Things["modes"], mode: string, level: string): boolean {
  const own = modes[mode]?.level;
  return own ? own === level : !Object.values(modes).some((m) => m.level === level);
}
