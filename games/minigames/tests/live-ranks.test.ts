import { expect, test } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import type { Came } from "../../../core/shared/round.ts";
import { PartySim } from "../sim.ts";

test("the live order breaks a points tie by time and preserves a simultaneous tie", () => {
  const sim = new PartySim({ rng: rngFrom(44) }), ids = ["one", "two", "three", "four", "five", "six"];
  sim.toLobby(); sim.setBots(0); sim.setMode("bitterbal"); sim.single = true;
  Object.assign(sim.content.modes.bitterbal, { countdown: 0, timeLimit: 1 });
  sim.content.world.main.sudden = 0;
  for (const id of ids) sim.addPlayer(id, id);
  let final: Came[] = [];
  sim.onResult = (r) => { final = r.players; };
  sim.startMatch(); sim.tick(0.1);
  sim.give("one", 4, ""); sim.give("two", 3, ""); sim.tick(0.06);
  sim.give("three", 3, ""); sim.give("four", 1, ""); sim.give("five", 1, "");
  const places = (order: Came[]) => ids.map((id) => order.find((p) => p.id === id)?.place);
  expect(places(sim.liveRanks())).toEqual([1, 2, 3, 4, 4, 6]);
  expect([...sim.state.players.values()].every((p) => !p.place)).toBe(true);
  for (let n = 0; n < 60 && !final.length; n++) sim.tick(0.1);
  expect(places(final)).toEqual([1, 2, 3, 4, 4, 6]);
});
