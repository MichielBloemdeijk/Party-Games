import { expect, test } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { botStyle, decide, STYLES } from "../bots.ts";
import { Campaign } from "../campaign.ts";

test("bot empires keep their different strategies after a save", () => {
  const ids = ["a", "b", "c", "d"], c = Campaign.start(rngFrom(2), ids.map((id) => [id]), {}, [], {}, ids);
  const paths = ids.map((_, i) => botStyle(c, i));
  expect(new Set(paths)).toEqual(new Set([STYLES.fighter, STYLES.builder, STYLES.friend, STYLES.scholar]));
  const resumed = new Campaign(rngFrom(3), JSON.parse(JSON.stringify(c.state)));
  expect(ids.map((_, i) => botStyle(resumed, i))).toEqual(paths);
});

test("even a raider defends instead of wasting fleets on an impossible attack", () => {
  const c = Campaign.start(rngFrom(4), [["a"], ["b"], ["c"]]), s = c.state;
  s.chapter = 2; s.mood = "peace";
  for (const p of s.planets) { p.owner = 1; p.hidden = false; p.guest = ""; }
  for (const i of [0, 1, 2, 3, 4]) s.planets[i].owner = 0;
  s.sides[0].leaders = [];
  const enemies = c.reach(0).filter((i) => s.planets[i].owner !== 0);
  expect(enemies.length).toBeGreaterThan(0);
  expect(enemies.every((i) => !c.needs(0, i, 3))).toBe(true);
  decide(c, 0, { ...STYLES.raider, fleets: 1 }, rngFrom(6));
  expect(c.owned(0)).toContain(s.choices.a);
  expect(s.sides[0].orders.some((i) => enemies.includes(i))).toBe(false);
});

test("a bot teammate picks a destination but leaves shared fleets and goods to the human", () => {
  const c = Campaign.start(rngFrom(8), [["a", "bot"], ["b", "c"], ["d", "e"]]);
  const x = c.state.sides[0];
  c.choose("a", c.reach(0)[0]);
  c.escort(0, c.reach(0)[0]);
  const before = structuredClone(x);
  decide(c, 0, { ...STYLES.mixed, fleets: 1 }, rngFrom(3), (id) => id === "bot");
  expect(c.reach(0)).toContain(c.state.choices.bot);
  expect(x).toEqual(before);
});
