import { expect, test } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { Campaign } from "../campaign.ts";
import { EVENTS } from "../deck.ts";

function offer(event: "duckling" | "wreck" | "egg", yard = false) {
  const c = Campaign.start(rngFrom(17), [["ann"], ["bob"], ["cat"], ["dan"]], { leaders: false });
  const x = c.state.sides[0];
  if (yard) {
    x.goods.minerals = c.state.rules.cost.building;
    expect(c.build(0, x.home[0], "yard")).toBe(true);
  }
  x.goods = { energy: 5, minerals: 5, science: 0 };
  x.event = event;
  const choose = (label: string) => c.answer(0, EVENTS[event].choices.findIndex((choice) => choice.say === label));
  return { c, x, choose };
}

test("two minerals teach the ducks to fly, and one is not enough", () => {
  const { x, choose } = offer("duckling");
  x.goods.minerals = 1;
  expect(choose("Teach them to fly")).toBe(false);
  expect(x.event).toBe("duckling");
  x.goods.minerals = 2;
  expect(choose("Teach them to fly")).toBe(true);
  expect(x.goods).toEqual({ energy: 5, minerals: 0, science: 0 });
  expect(x.fleets).toHaveLength(3);
  expect(choose("Sell them")).toBe(false);
});

test("repairing the wreck spends five energy for one fleet, even with Copy Machine", () => {
  const { x, choose } = offer("wreck");
  x.ideas = ["copy", "drill"];
  expect(choose("Fix it up")).toBe(true);
  expect(x.goods).toEqual({ energy: 0, minerals: 5, science: 0 });
  expect(x.fleets).toHaveLength(3);
  expect(x.crew[2].xp).toBe(1);
});

test.each([{ yard: false, price: 5 }, { yard: true, price: 4 }])("selling the ducks or dismantling the wreck still leaves part of a fleet's price to pay (yard $yard)", ({ yard, price }) => {
  const ducks = offer("duckling", yard), wreck = offer("wreck", yard);
  expect(ducks.choose("Sell them")).toBe(true);
  expect(wreck.choose("Take it apart")).toBe(true);
  expect(ducks.x.goods).toEqual({ energy: 7, minerals: 7, science: 0 });
  expect(wreck.x.goods).toEqual({ energy: 5, minerals: 8, science: 0 });
  for (const { c, x } of [ducks, wreck]) {
    const before = x.goods.minerals;
    expect(x.fleets).toHaveLength(2);
    expect(c.buyFleet(0)).toBe(true);
    expect(x.goods.minerals).toBe(before - price);
    expect(x.fleets).toHaveLength(3);
  }
});

test("taking the last fleet slot still awards a fleet, also after loading the result", () => {
  const { c, x, choose } = offer("duckling");
  x.goods.minerals = c.store(0);
  while (x.fleets.length < c.state.rules.maxFleets - 1) expect(c.buyFleet(0)).toBe(true);
  expect(c.fleetEnergy(0, EVENTS.duckling.choices[0])).toBeUndefined();
  expect(choose("Teach them to fly")).toBe(true);
  expect(x.fleets).toHaveLength(c.state.rules.maxFleets);
  const loaded = new Campaign(rngFrom(8), structuredClone(c.state));
  expect(loaded.state.sides[0].outcome).toEqual({ event: "duckling", pick: 0, won: true });
});

test.each([
  { event: "duckling", energy: 5, reward: 4, left: 9 },
  { event: "duckling", energy: 29, reward: 1, left: 30 },
  { event: "duckling", energy: 30, reward: 0, left: 30 },
  { event: "wreck", energy: 30, reward: 4, left: 29 },
  { event: "egg", energy: 5, reward: 4, left: 9 },
] as const)("at the fleet limit, $event with $energy energy offers and pays $reward energy", ({ event, energy, reward, left }) => {
  const { c, x } = offer(event);
  c.state.rules.maxFleets = x.fleets.length;
  x.goods.energy = energy;
  expect(c.fleetEnergy(0, EVENTS[event].choices[0])).toBe(reward);
  const win = new Campaign(() => 0, c.state);
  expect(win.answer(0, 0)).toBe(true);
  expect(x.fleets).toHaveLength(c.state.rules.maxFleets);
  expect(x.goods.energy).toBe(left);
  const loaded = new Campaign(rngFrom(8), structuredClone(c.state));
  expect(loaded.state.sides[0].outcome).toEqual({ event, pick: 0, won: true, fleetEnergy: reward });
});

test("an egg that does not hatch still loses minerals at the fleet limit", () => {
  const { c, x } = offer("egg");
  c.state.rules.maxFleets = x.fleets.length;
  expect(new Campaign(() => 0.9, c.state).answer(0, 0)).toBe(true);
  expect(x.goods).toEqual({ energy: 5, minerals: 2, science: 0 });
  expect(x.outcome).toEqual({ event: "egg", pick: 0, won: false });
});
