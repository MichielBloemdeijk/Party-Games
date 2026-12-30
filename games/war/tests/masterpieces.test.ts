import { expect, test } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { Campaign } from "../campaign.ts";
import type { Seen } from "../schema.ts";
import { WarSim } from "../sim.ts";

const start = () => Campaign.start(rngFrom(42), [["ann"], ["bob"], ["cat"]], {
  chapters: 2, turns: 2, leaders: false, twists: false, turnsOf: { event: [], vote: [], comet: [] },
});

test("each tier-three technology adds two base stars in every chapter", () => {
  const c = start(), s = c.state, x = s.sides[0];
  x.ideas = ["guards", "drill"];
  expect(c.sources(0).find(([kind]) => kind === "masterpieces")).toBeUndefined();
  x.ideas.push("cannons", "domino");
  for (let chapter = 1; chapter <= 2; chapter++) {
    for (let turn = 1; turn <= 2; turn++) {
      for (const [i, side] of s.sides.entries()) expect(c.choose(side.people[0], c.reach(i)[0])).toBe(true);
      expect(c.bell()).toBeGreaterThanOrEqual(0);
      c.settle({ ann: 1, bob: 2, cat: 3 });
    }
    const tally = s.tally!.sides[0];
    expect(s.tally!.chapter).toBe(chapter);
    expect(tally.from).toContainEqual(["masterpieces", 4]);
    expect(tally.gain).toBe(Math.round(tally.from.reduce((sum, [, stars]) => sum + stars, 0) * c.worth(chapter)));
  }
});

test("an older war keeps its four-star reward for scoring and the players after loading", () => {
  const old = new WarSim({ rng: rngFrom(42) });
  old.addPlayer("ann", "Ann");
  old.setMode("evening");
  old.startMatch();
  const war = old.war!;
  expect(war.state.rules.star.masterpiece).toBe(2);
  war.state.rules.star.masterpiece = 4;
  war.state.sides[0].ideas = ["settlers", "robots", "night"];

  const again = new WarSim({ rng: rngFrom(9) });
  again.restore(old.unsaved());
  again.tick(0.05);
  expect(again.war!.sources(0)).toContainEqual(["masterpieces", 4]);
  expect((JSON.parse(again.state.war) as Seen).war.rules.star.masterpiece).toBe(4);
  expect(start().state.rules.star.masterpiece).toBe(2);
});
