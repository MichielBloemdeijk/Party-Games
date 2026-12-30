import { expect, test } from "vitest";
import { rounds } from "../../../core/server/games.ts";
import { rngFrom } from "../../../core/shared/random.ts";
import { WarSim } from "../sim.ts";

test("Every game once fits each small game exactly once, including the breaks between acts", () => {
  // Keep the real catalogue and the whole war. Only the borrowed games finish instantly.
  const sim: WarSim = new WarSim({ rounds, rng: rngFrom(4554), ask({ id, people }) {
    sim.onRound({ id, players: people.map(({ id, name }, i) => ({ id, name, bot: false, team: 0, place: i + 1, score: 0, wins: 0, falls: 0 })) });
  } });
  sim.setBots(0);
  for (const id of ["ann", "bob", "cat"]) sim.addPlayer(id, id);
  sim.setMode("every");
  sim.startMatch();
  for (let second = 0; second < 2 * 3600 && sim.stage !== "over"; second++) sim.tick(1);

  expect(sim.stage).toBe("over");
  expect(sim.story.games.filter((g) => g.big)).toHaveLength(3);
  const small = sim.story.games.filter((g) => !g.big).map((g) => g.game);
  expect(small.sort()).toEqual([...sim.war!.state.games].sort());
});
