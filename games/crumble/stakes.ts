import { TEAM_NAMES } from "../../core/shared/config.ts";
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
/** The live scoreboard and the final placings use the same order. */
export const raceOrder = (pointsA: number, fallsA: number, pointsB: number, fallsB: number): number => pointsB - pointsA || fallsA - fallsB;

/** KO Race breaks ties by fewer falls. Two equal winners still rank ahead of a third
 * who scored as many knockouts but fell more often. */
export function racePlace(state: GameState, p: Player): number {
  let place = 1;
  for (const q of state.players.values()) if (q.inGame && raceOrder(q.kos, q.falls, p.kos, p.falls) < 0) place++;
  return place;
}

/** A whole team shares its place. Between rounds, show the team that just won first. */
export function teamPlaces(state: GameState): Map<number, number> {
  const totals = new Map<number, number>(), places = new Map<number, number>();
  for (const p of state.players.values()) if (p.inGame) totals.set(p.team, (totals.get(p.team) ?? 0) + p.kos);
  const winner = TEAM_NAMES.findIndex((name) => state.winner.startsWith(`${name} team wins`));
  for (const [team, kos] of totals) {
    let place = 1;
    if (team !== winner) for (const [other, score] of totals) {
      const wins = state.teamWins[other] - state.teamWins[team];
      if (other === winner || wins > 0 || (wins === 0 && score > kos)) place++;
    }
    places.set(team, place);
  }
  return places;
}

/** Single elimination rounds can put someone with fewer knockouts ahead because they lasted longer. */
export function podium(state: GameState, mode: ModeDef) {
  const teams = mode.teams >= 2, byKos = mode.winBy === "kos" || mode.winBy === "none";
  const first = [...state.players.values()].filter((p) => p.inGame && p.finalPlace === 1);
  if (first.length) {
    // When the last two fall during overlapping rescue windows, the last to fall may still have first place alone.
    const draw = teams ? first.some((p) => p.team !== first[0].team) : first.length > 1;
    return { place: (p: Player) => p.finalPlace, winner: draw ? "Draw" : teams ? `${TEAM_NAMES[first[0].team]} team` : undefined };
  }
  const places = teams ? teamPlaces(state) : null;
  const place = (p: Player) => places ? places.get(p.team) : mode.winBy === "kos" && mode.finale > 0 ? racePlace(state, p) : placeOf(state, p, byKos);
  return { place, winner: teams || state.winner === "Draw" ? state.winner.split(" wins")[0] : undefined };
}

/** Between rounds, show the winner first and everyone else in score order. */
function placeOf(state: GameState, p: Player, byKos: boolean): number {
  if (state.winner.startsWith(`${p.name} wins`)) return 1;
  let place = 2; for (const o of state.players.values()) if (o.inGame && o !== p && !state.winner.startsWith(`${o.name} wins`) && (byKos ? o.kos > p.kos : o.wins > p.wins || (o.wins === p.wins && o.kos > p.kos))) place++;
  return state.winner === "Draw" ? place - 1 : place;
}

/** Smaller groups lose the outside ring earlier. Warn them on the round's actual schedule. */
export const warnEdge = (state: Pick<GameState, "timer" | "edge">): boolean => state.edge > 0 && state.timer > state.edge - 3.5;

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
