import type { Grid } from "./grid.ts";

type States = ArrayLike<number>;
const FAR = 30000;

/** Steps from every tile to the goal, walking around `blocked` tiles. FAR = no way there. */
export function distancesTo(grid: Grid, goal: number, blocked: (i: number) => boolean): Int16Array {
  const out = new Int16Array(grid.tiles.length).fill(FAR), queue = [goal];
  out[goal] = 0;
  for (let n = 0; n < queue.length; n++) {
    const i = queue[n];
    for (const j of grid.tiles[i].neighbors) if (out[j] === FAR && !blocked(j)) { out[j] = out[i] + 1; queue.push(j); }
  }
  return out;
}
export const reachable = (d: number) => d < FAR;

/** The furthest tile on the way to the goal that you can walk to in a straight line. */
export function nextStep(grid: Grid, distances: States, from: number, clear: (i: number) => boolean): number {
  let at = from, best = -1;
  for (let n = 0; n < 9 && distances[at] > 0; n++) {
    let next = -1;
    for (const j of grid.tiles[at].neighbors) if (distances[j] < distances[next < 0 ? at : next]) next = j;
    if (next < 0) break;
    at = next;
    if (best >= 0 && !clear(at)) break;
    best = at;
  }
  return best;
}
