import { expect, test } from "vitest";
import { armyOf, Finale, sizeOf, UNIT_IDS, UNITS } from "../core/shared/finale.ts";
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

/** Two ships with a planet each, next to each other. */
function duel(acts = 1) {
  const f = new Finale(rngFrom(1), Finale.state([{ x: 0, y: 0, next: [1], owner: 0, building: "", level: 0 }, { x: 1, y: 0, next: [0], owner: 0, building: "", level: 0 }], [{ x: -1, y: 0, next: [0], fleets: 0 }, { x: 2, y: 0, next: [1], fleets: 0 }], acts, 100));
  return { f, s: f.state, run: (seconds: number) => { for (let t = 0; t < seconds - 1e-9; t += 0.25) f.tick(0.25); } };
}

test("whoever holds every planet for twenty seconds wins the last act, also with fewer crowns", () => {
  const { s, run } = duel(); s.crowns = [0, 500];
  run(19); expect([s.phase, s.grip?.side]).toEqual(["map", 0]);
  run(1); expect([s.phase, s.winner, s.swept]).toEqual(["over", 0, true]);
});

test("before the last act it only ends the act, with the crowns that were still to come", () => {
  const { s, run } = duel(3); run(20);
  // Two planets, a hundred seconds, one crown every ten seconds.
  expect([s.phase, s.winner, s.swept, s.grip]).toEqual(["game", -1, undefined, undefined]);
  expect(s.crowns[0]).toBeCloseTo(20, 1);
});

test("taking one planet back stops it and steals a tenth of the crowns of its owner", () => {
  const { s, run } = duel(); s.crowns = [100, 0]; run(10);
  s.nodes[1].armies = { 1: armyOf(5) }; run(0.25);
  expect([s.grip, s.nodes[1].owner]).toEqual([undefined, 1]);
  expect(s.crowns[1]).toBeCloseTo(10.2, 0); expect(s.crowns[0] + s.crowns[1]).toBeCloseTo(102, 0);
  run(20); expect(s.phase).toBe("map");
});

test("whoever is about to take a planet may finish that fight, but a single ship can not stretch it", () => {
  const fight = (foes: number) => { const { s, run } = duel(); run(19); for (const n of s.nodes) n.armies = { 0: armyOf(6) }; s.nodes[1].armies[1] = armyOf(foes); run(1.5); return { s, run }; };
  const { s, run } = fight(14); expect([s.phase, s.nodes[1].owner]).toEqual(["map", 0]);
  run(12); expect([s.phase, s.nodes[1].owner, s.grip]).toEqual(["map", 1, undefined]);
  expect(fight(2).s.phase).toBe("over");
});

test("ships without any planet hit harder, but not once they have one", () => {
  const left = (planet: boolean) => {
    const { s, run } = duel(); s.nodes[0].owner = planet ? 1 : 0; s.nodes[0].armies = planet ? { 1: armyOf(1) } : { 0: armyOf(1) };
    s.nodes[1].armies = { 0: armyOf(10), 1: armyOf(10) }; run(3); return sizeOf(s.nodes[1].armies[0]);
  };
  expect(left(false)).toBeLessThan(left(true) - 0.5);
});
