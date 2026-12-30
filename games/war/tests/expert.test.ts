import { expect, test } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { Campaign } from "../campaign.ts";
import { decideExpert } from "../expert.ts";
import type { WarRules } from "../spec.ts";

function game(rules: Partial<WarRules> = {}, pairs = false, sides = 4): Campaign {
  const people = Array.from({ length: sides }, (_, i) => pairs ? [`a${i}`, `b${i}`] : [`a${i}`]);
  return Campaign.start(rngFrom(173), people, { leaders: false, ...rules }, ["round"], {}, people.flat());
}

test("changing secret orders, tactics, guests and finds cannot change an expert's choice", () => {
  function decision(reverse: boolean) {
    const c = game({}, true, 6), s = c.state, x = s.sides[0];
    s.chapter = 2; s.turn = 3;
    x.gate = -2; // The wormhole opens every planet, but reveals no secrets.
    x.goods = { energy: 16, minerals: 12, science: 12 };
    for (const p of s.planets) if (p.owner < 0) {
      p.hidden = true;
      p.guest = reverse ? "monster" : "natives";
      p.find = reverse ? "relic" : "fuel";
    }
    for (const y of s.sides.slice(1)) {
      y.orders = y.fleets.map(() => reverse ? y.home[0] : x.home[0]);
      y.plan = reverse ? "dayoff" : "feud"; y.foe = reverse ? -1 : 0;
      y.goal = reverse ? "grow" : "hold"; y.charm = reverse ? 7 : -1;
      for (const id of y.people) s.choices[id] = reverse ? y.home[0] : x.home[0];
    }
    decideExpert(c, 0, rngFrom(199));
    expect(x.charm).toBe(-1);
    expect(new Set(x.people.map((id) => s.choices[id])).size).toBe(2);
    return { side: x, destinations: x.people.map((id) => s.choices[id]), home: s.planets[x.home[0]] };
  }
  expect(decision(true)).toEqual(decision(false));
});

test("no spending or orders for a mixed side or a completed turn, even after a restore", () => {
  const c = game({}, true), s = c.state, x = s.sides[0];
  s.bots = s.bots.filter((id) => id !== "a0");
  const mixed = structuredClone(s);
  decideExpert(c, 0, rngFrom(21));
  expect(s).toEqual(mixed);
  s.bots.push("a0");
  c.choose("a0", x.home[0]);
  c.fly(0, 0, x.home[0]);
  const before = structuredClone(x);
  decideExpert(c, 0, rngFrom(21));
  expect(x).toEqual(before);
  expect(s.choices.a0).toBe(x.home[0]);
  expect(c.reach(0)).toContain(s.choices.b0);
  const resumed = new Campaign(rngFrom(22), structuredClone(s));
  decideExpert(resumed, 0, rngFrom(23));
  expect(resumed.state).toEqual(s);
});

test("a market trade can finish the third step of a branch on the same turn", () => {
  const c = game(), x = c.state.sides[0];
  x.ideas = ["guards", "drill"];
  x.cards = ["settlers", "charm", "cannons"];
  x.goods = { energy: 0, minerals: c.marketCost(0) + c.state.rules.cost.gate, science: c.ideaCost(0) - 1 };
  decideExpert(c, 0, rngFrom(3));
  expect(x.ideas).toContain("cannons");
  expect(x.goods.science).toBe(0);
  expect(x.plan).toBe("study");
});

test("reassigns guards to the raid limit and keeps a guard on the threatened planet", () => {
  const c = game({ tech: false }), s = c.state, x = s.sides[0], home = x.home[0], target = x.home[1];
  s.chapter = 2;
  for (const [i, p] of s.planets.entries()) {
    p.owner = i === home ? 0 : 1;
    p.dark = i !== home && i !== target;
    p.hidden = false; p.guest = "";
  }
  x.goods.minerals = c.fleetCost(0);
  expect(c.buyFleet(0)).toBe(true);
  x.fleets.fill(home); x.orders.fill(home);
  x.goods.energy = s.rules.plans.allin;
  const room = c.room(0, target);
  decideExpert(c, 0, rngFrom(4));
  expect(s.choices.a0).toBe(target);
  expect(x.orders.filter((i) => i === target)).toHaveLength(room);
  expect(x.orders).toContain(home);
  expect(c.idle(0, target)).toBe(0);
  expect(x.plan).toBe("allin");
});

test("a protected site can finish a wonder on the final turn", () => {
  const c = game({ tech: false, chapters: 2, turns: 2 }), s = c.state, x = s.sides[0], p = s.planets[x.home[0]];
  s.chapter = 2; s.turn = 2; p.dark = true;
  for (const planet of s.planets) planet.guest = "";
  const full = c.wonderCost(0) * s.rules.maxWonder;
  x.goods = { energy: full, minerals: full, science: full };
  decideExpert(c, 0, rngFrom(5));
  expect(c.owns(0, "statue")).toBe(true);
  expect(x.goods).toEqual({ energy: 0, minerals: 0, science: 0 });
});

test("quick, custom and paired campaigns finish with legal destinations, escorts and budgets", () => {
  for (const rules of [{ economy: false }, { pace: 3, tech: false }, { pace: 2, leaders: true }]) {
    const c = game({ ...rules, chapters: 2, turns: 3 }, true), s = c.state, rng = rngFrom(42);
    for (let turn = 0; turn < 6; turn++) {
      if (s.phase === "twist") c.pickTwist(s.chooser, s.offer[0]);
      if (turn === 4) s.mood = "peace";
      for (const [i, x] of s.sides.entries()) {
        decideExpert(c, i, rng);
        for (const id of x.people) expect(c.reach(i)).toContain(s.choices[id]);
        for (const to of x.orders) if (to >= 0) {
          expect(s.planets[to].owner === i || x.people.some((id) => s.choices[id] === to)).toBe(true);
          expect(c.idle(i, to)).toBe(0);
        }
        expect(Math.min(...Object.values(x.goods))).toBeGreaterThanOrEqual(0);
      }
      expect(c.bell()).toBeGreaterThanOrEqual(0);
      const ids = s.sides.flatMap((x) => x.people);
      c.settle(Object.fromEntries(ids.map((id, i) => [id, 1 + (i + turn) % ids.length])));
    }
    expect(s.phase).toBe("finale");
  }
});

test.each(["duckling", "wreck"] as const)("Expert compares %s with buying a fleet and keeping the change", (event) => {
  function pick(energy: number, copy: boolean) {
    const c = game(), x = c.state.sides[0];
    x.event = event;
    x.goods = { energy, minerals: 4, science: 0 };
    if (copy) x.ideas.push("copy");
    decideExpert(c, 0, rngFrom(235));
    return x.outcome?.pick;
  }
  expect(pick(14, false)).toBe(0);
  expect(pick(event === "duckling" ? 3 : 5, false)).toBe(1);
  expect(pick(14, true)).toBe(1);
});
