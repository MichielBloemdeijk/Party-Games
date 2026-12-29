import { expect, test } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { FloorPlan } from "../client/floor.ts";
import { CELL } from "../place.ts";
import { HeistSim } from "../sim.ts";

test("the floor seen on TV follows opened locks, broken furniture, departed cars and a new site", () => {
  const sim = new HeistSim({ rng: rngFrom(41) }), floor = new FloorPlan(), state = sim.state;
  sim.toLobby();
  sim.setLevel("bank");
  sim.setBots(5);
  sim.startMatch();
  const first = floor.build(state)!;
  expect(first.block).toEqual(sim.ground.block);
  state.locks.forEach((_lock, n) => { state.locks[n] = 0; });
  state.broken.push(sim.ground.place.cells.indexOf(CELL.LOW));
  state.cars[0].gone = true;
  sim.refresh();
  expect(first.block).not.toEqual(sim.ground.block);
  expect(floor.build(state)).toBe(first);
  expect(first.block).toEqual(sim.ground.block);
  sim.toLobby();
  sim.setLevel("museum");
  sim.startMatch();
  const next = floor.build(state)!;
  expect(next).not.toBe(first);
  expect(next.block).toEqual(sim.ground.block);
});
