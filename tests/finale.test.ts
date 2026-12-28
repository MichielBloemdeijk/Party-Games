import { expect, test } from "vitest";
import { armyOf, Finale, UNIT_IDS, UNITS } from "../core/shared/finale.ts";
import { rngFrom } from "../core/shared/random.ts";

function finish(crowns: number[], fleets: number[], rng: () => number) {
  const state = Finale.state([], fleets.map((n, x) => ({ x, y: 0, fleets: n, next: [] })), 1);
  state.crowns = crowns;
  state.left = 0.1;
  new Finale(rng, state).tick(0.1);
  expect(state.phase).toBe("over");
  return state;
}

test("crowns come first, then surviving units, without drawing lots", () => {
  const unexpected = () => { throw new Error("unexpected draw"); };
  expect(finish([2, 1, 3], [3, 5, 0], unexpected).winner).toBe(2);
  expect(finish([2, 2, 1], [1, 2, 5], unexpected).winner).toBe(1);
});

test("only sides still tied for first draw lots, and replaying the seed repeats the winner", () => {
  const play = (seed: number) => finish([3, 3, 2, 3], [0, 1, 4, 1], rngFrom(seed));
  const winners = new Set<number>();
  for (let seed = 0; seed < 16; seed++) {
    const result = play(seed);
    expect(result.draw).toEqual([1, 3]);
    expect(play(seed).winner).toBe(result.winner);
    winners.add(result.winner);
  }
  expect(winners).toEqual(new Set([1, 3]));
});

test("equal planet time accumulated in a different order leaves the decision to fleets", () => {
  const unexpected = () => { throw new Error("unexpected draw"); };
  expect(finish([48.00499999998776, 48.0049999999811], [1, 3], unexpected).winner).toBe(1);
  expect(finish([48.005, 48.004], [1, 3], unexpected).winner).toBe(0);
});

test.each(UNIT_IDS)("an equal fleet of %s ships defeats the type it counters", (unit) => {
  const state = Finale.state([{ x: 0, y: 0, next: [], owner: -1, building: "", level: 0 }], [
    { x: 1, y: 0, next: [0], fleets: 0 }, { x: -1, y: 0, next: [0], fleets: 0 },
  ], 1);
  const planet = state.nodes[0];
  planet.armies = { 0: armyOf(), 1: armyOf() };
  planet.armies[0][unit] = 10;
  planet.armies[1][UNITS[unit].beats] = 10;
  const battle = new Finale(rngFrom(1), state);
  for (let i = 0; i < 600 && planet.owner < 0; i++) battle.tick(0.05);
  expect(planet.owner).toBe(0);
});
