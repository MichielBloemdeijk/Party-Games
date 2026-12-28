import { TILE, type GameState, type Player } from "./schema.ts";
import type { ModeDef } from "./spec.ts";

/** Seconds that everybody sees the giant star coming. */
export const STAR_FALL = 2.5;
/** Who wears the crown: whoever is alone in front, with at least two knockouts. Empty when nobody does. */
export function leaderOf(state: Pick<GameState, "players" | "phase">, mode: ModeDef | undefined): string {
  if (!mode || mode.crown <= 0 || mode.teams >= 2 || mode.winBy !== "kos" || state.phase !== "playing") return "";
  let best = 1, id = "";
  for (const [i, p] of state.players as unknown as Iterable<[string, Player]>) { if (!p.inGame) continue; if (p.kos > best) { best = p.kos; id = i; } else if (p.kos === best) id = ""; }
  return id;
}
/** KO Race breaks ties by fewer falls. Two equal winners still rank ahead of a third
 * who scored as many knockouts but fell more often. */
export function racePlace(state: GameState, p: Player): number {
  let place = 1;
  for (const q of state.players.values()) if (q.inGame && (q.kos > p.kos || (q.kos === p.kos && q.falls < p.falls))) place++;
  return place;
}
/** Are these the last seconds, in which everybody flies further and a knockout counts twice? */
export const isFinale = (mode: ModeDef | undefined, timer: number): boolean => !!mode && mode.finale > 0 && mode.timeLimit > 0 && timer >= mode.timeLimit - mode.finale;
/** How much further a push sends somebody with this much damage. A stumble when fresh, a real shove from about 60%, a launch from 120%. */
export const shoved = (dmg: number, more: number): number => 1 + more * (dmg / 100) ** 1.5;
/** Evenly spread over 0..1, so that a ring breaks all around and not from one side. */
const mixed = (i: number): number => (i * 0.6180339887) % 1;
/**
 * When every tile lets go because the edge crumbles, in seconds of the round. Infinity = never. The outermost go first, one ring
 * after the other, until `keep` tiles are left. The server drops them, and the client warns for them, so both work it out here.
 */
export function doomTimes(mode: ModeDef, tiles: readonly { ring: number }[], base: ArrayLike<number>, keep: number, after = mode.crumbleAfter): Float32Array {
  const out = new Float32Array(tiles.length).fill(Infinity);
  if (mode.crumbleAfter <= 0) return out;
  const order: number[] = []; tiles.forEach((_, i) => { if (base[i] !== TILE.GONE) order.push(i); });
  order.sort((a, b) => tiles[b].ring - tiles[a].ring || mixed(a) - mixed(b));
  const goes = order.length - keep; if (goes <= 0) return out;
  const outer = tiles[order[0]].ring, rings = outer - tiles[order[goes - 1]].ring + 1, time = mode.timeLimit - mode.crumbleBy - after;
  const every = mode.crumbleBy > 0 && mode.timeLimit > 0 && time > 0 ? time / rings : mode.crumbleEvery;
  for (let n = 0; n < goes; n++) { const i = order[n]; out[i] = after + every * (outer - tiles[i].ring + mixed(i) * 0.65); }
  return out;
}
