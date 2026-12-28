// What playing a whole war and a whole campaign have in common: one round of a real game, and what is kept. See playthrough.ts.
import { allGames, rounds } from "../core/server/games.ts";
import { setUpRound } from "../core/server/rounds.ts";
import type { GameDef } from "../core/shared/game.ts";
import type { PlayerResult } from "../core/shared/result.ts";
import type { RoundOrder } from "../core/shared/round.ts";
import type { Prize } from "../core/shared/story.ts";

export interface Job { seed: number; mode: string; level: string; people: number; bots: number; log: boolean; save?: string; /** A campaign of Flare, not a war. */ campaign?: boolean }
export interface Played { game: string; laws: string[]; seconds: number; dice: boolean; finale: boolean; winner: string; wrong?: string }
export interface Outcome { seed: number; seconds: number; took: number; games: Played[]; stages: Record<string, number>; winner: string; wonder: number; prizes: Prize[]; size: number; wrong: string[]; restarts: number; gifts: number; orders: Record<string, [number, number]>; log: string[]; campaign?: boolean; /** One empire won both titles. */ twice?: boolean }

export const emptyOutcome = (seed: number): Outcome => ({ seed, seconds: 0, took: 0, games: [], stages: {}, winner: "", wonder: 0, prizes: [], size: 0, wrong: [], restarts: 0, gifts: 0, orders: {}, log: [] });

const STEP = 1 / 60;
/** Seconds per step while nobody plays a round. */
export const STEP_SLOW = 0.1;
const defs = new Map<string, GameDef<any, any>>();
export async function load(): Promise<void> {
  for (const id of allGames) if (Object.keys(rounds[id]).length) defs.set(id, (await import(`../games/${id}/game.ts`)).default);
}

/** One round of the real game. People play like bots here. */
export function playRound(order: RoundOrder, rng: () => number): { players: PlayerResult[] | null; seconds: number; wrong?: string } {
  const def = defs.get(order.game)!, sim = def.create({ content: def.store.defaultContent(), rng, emit: () => {}, tell: () => {} }), all = [...order.bots, ...order.people];
  let players: PlayerResult[] | null = null, t = 0;
  setUpRound(order.game, def, sim, { ...order, bots: all });
  sim.onResult = (r) => { players = r.players; };
  sim.startMatch();
  for (const most = order.seconds + 60; t < most && !players; t += STEP) sim.tick(STEP);
  const got = players as PlayerResult[] | null;
  if (!got) return { players: null, seconds: t, wrong: `is not over after ${Math.round(t)} seconds` };
  const missing = all.filter((p) => !got.some((q) => q.id === p.id)), odd = got.find((p) => !(p.place >= 1 && p.place <= got.length));
  return { players: got, seconds: t + 3, wrong: missing.length ? `gives no place to ${missing.map((p) => p.name).join(", ")}` : odd ? `gives ${odd.name} place ${odd.place}` : undefined };
}
