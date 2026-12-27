import { Finale, type FinaleState, type Home, type Spot } from "../../core/shared/finale.ts";
import { TILES } from "../../core/shared/hex.ts";
import { makeSectors } from "./campaign.ts";
import { AROUND, SIZE, distance, isOpen } from "./map.ts";
import { BUILD, linked, type Board } from "./rules.ts";

/** How far apart the empires are at the start: the most places somebody has, and how many fleets everybody has at least. Nobody has more than 5. */
export interface Fair { places: number; fleets: number }
/** The finale is played on the same galaxy, but with far fewer places. `tiles` says where on the map each of them is. */
export interface Stage { state: FinaleState; tiles: number[] }

export function layFinale(board: Board, empires: number, acts: number, seconds: number, rng: () => number, fair: Fair): Stage {
  const { at, sector } = makeSectors(board, Math.max(12, Math.round(empires * 2.2)), rng), homes = Array.from({ length: empires }, (_, n) => { for (let i = 0; i < SIZE; i++) if (board.owner[i] === n + 1 && board.build[i] & BUILD.CORE) return i; return 0; });
  // A place is never drawn on top of a Capital.
  const tiles = at.map((c, k) => (homes.includes(c) ? AROUND[c].find((j) => j >= 0 && isOpen(board.land[j]) && sector[j] === k && !homes.includes(j)) ?? c : c));
  const next = at.map(() => new Set<number>()), by = at.map(() => Array<number>(empires + 1).fill(0)), fort = at.map(() => Array<number>(empires + 1).fill(0)), mines = at.map(() => Array<number>(empires + 1).fill(0));
  for (let i = 0; i < SIZE; i++) {
    const k = sector[i], o = board.owner[i];
    if (k < 0) continue;
    if (o) { by[k][o]++; if (board.build[i] & (BUILD.FORT | BUILD.SHIELD)) fort[k][o]++; if (board.build[i] & BUILD.MINE) mines[k][o]++; }
    for (const j of linked(board, i)) if (sector[j] >= 0 && sector[j] !== k) next[k].add(sector[j]);
  }
  // Neighbours are about 1 apart, whatever the size of the galaxy.
  const far = (a: number, b: number) => Math.hypot(TILES[a].x - TILES[b].x, TILES[a].y - TILES[b].y), all = next.flatMap((s, k) => [...s].map((j) => far(tiles[k], tiles[j]))), unit = all.reduce((a, b) => a + b, 0) / Math.max(1, all.length);
  const spots: Spot[] = tiles.map((t, k) => {
    const top = Math.max(...by[k].slice(1)), o = top ? by[k].indexOf(top, 1) : 0;
    return { x: TILES[t].x / unit, y: TILES[t].y / unit, next: [...next[k]], owner: o - 1, building: o && fort[k][o] ? "fort" : o && mines[k][o] ? "yard" : "", level: Math.min(3, o ? Math.max(1, mines[k][o]) : 0) };
  });
  // Every Capital has two places next to it that no other Capital has, and starts with them. Without this, whoever lives in a crowded corner can't win.
  const doors = homes.map((): number[] => []), taken = new Set<number>(), near = homes.map((h) => [...tiles.keys()].sort((a, b) => distance(tiles[a], h) - distance(tiles[b], h)));
  for (const round of [0, 1]) for (const left = new Set(homes.keys()); left.size;) {
    const { n, k } = [...left].map((n) => { const k = near[n].find((i) => !taken.has(i)) ?? near[n][round]; return { n, k, far: distance(tiles[k], homes[n]) }; }).sort((a, b) => a.far - b.far)[0];
    doors[n].push(k); taken.add(k); left.delete(n);
  }
  doors.forEach((two, n) => { for (const k of two) if (spots[k].owner !== n) Object.assign(spots[k], { owner: n, building: "", level: 1 }); });
  // A large empire is ahead, but not so far that the battle is over before it starts. What is furthest from its Capital breaks away.
  near.forEach((list, n) => { for (const k of list.filter((i) => spots[i].owner === n && !doors[n].includes(i)).slice(Math.max(0, fair.places - 2))) Object.assign(spots[k], { owner: -1, building: "", level: 0 }); });
  const ships: Home[] = homes.map((h, n) => {
    let strength = 0;
    for (let i = 0; i < SIZE; i++) if (board.owner[i] === n + 1) strength += board.ship[i];
    return { x: TILES[h].x / unit, y: TILES[h].y / unit, next: doors[n], fleets: Math.max(fair.fleets, Math.min(5, strength / 4)) };
  });
  return { state: new Finale(rng, Finale.state(spots, ships, acts, seconds)).begin().state, tiles: [...tiles, ...homes] };
}
