import { expect, test } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { Campaign } from "../campaign.ts";
import type { Mine } from "../schema.ts";
import { standing, tacticNow } from "../client/aim.ts";
import { summary } from "../client/destinations.ts";
import { WarSim } from "../sim.ts";

const solos = [["ann"], ["bob"], ["cat"], ["dan"]];
const pairs = [["ann", "ben"], ["cat", "dan"], ["eve", "flo"]];
const fast = { chapters: 1, turns: 2, pace: 3, leaders: false, tech: false, twists: false, turnsOf: { event: [], vote: [], comet: [] } };

test("All In cannot cost energy on a protected home, even in a short custom war", () => {
  for (const rules of [{}, fast]) {
    const c = Campaign.start(rngFrom(72021), solos, rules), x = c.state.sides[0], home = x.home[0];
    if (rules !== fast) x.goods.energy = 9;
    expect(c.choose("ann", home)).toBe(true);
    expect(c.setPlan(0, "allin")).toBe(false);
    // A turn saved before this check may still have the tactic selected.
    x.plan = "allin";
    c.bell();
    expect(x.plan).toBe("");
    expect(x.goods.energy).toBe(9);
  }
});

test("a partner can win All In while you stay at the protected home", () => {
  const c = Campaign.start(rngFrom(8), pairs, fast), x = c.state.sides[0], home = x.home[0];
  const target = c.reach(0).find((i) => c.state.planets[i].owner < 0)!;
  Object.assign(c.state.planets[target], { owner: 1, guest: "" });
  c.choose("ann", home); c.choose("ben", target);
  expect(c.setPlan(0, "allin")).toBe(true);
  c.bell();
  expect(x.goods.energy).toBe(5);
  c.settle({ ben: 1, ann: 2 });
  expect(c.state.planets[target].owner).toBe(0);
  expect(c.state.news).toContainEqual(expect.objectContaining({ k: "plan", side: 0, plan: "allin", ok: true }));
});

test("when a partner changes the last possible fight, only the pair gets the updated choice", () => {
  const notices = new Map<string, Mine>();
  const sim = new WarSim({ rng: rngFrom(4), emit: () => {}, tell: (id, type, data) => { if (type === "mine") notices.set(id, data as Mine); } });
  for (const id of pairs.flat()) sim.addPlayer(id, id);
  sim.setBots(0); sim.setMode("evening"); sim.setLevel("pairs"); sim.startMatch();
  const c = sim.war!, side = c.sideOf("ann"), x = c.state.sides[side], home = x.home[0], mate = x.people.find((id) => id !== "ann")!;
  const target = c.reach(side).find((i) => c.state.planets[i].owner < 0)!;
  x.goods.energy = 9;
  Object.assign(c.state.planets[target], { owner: (side + 1) % 3, guest: "" });
  notices.clear();
  expect(sim.order("ann", { k: "choose", planet: home })).toBe(true);
  expect(notices.get("ann")?.allInBlocked).toBe(true);
  expect(sim.order(mate, { k: "choose", planet: target })).toBe(true);
  expect(notices.get("ann")?.allInBlocked).toBe(false);
  expect(sim.order("ann", { k: "plan", plan: "allin" })).toBe(true);
  expect(sim.order(mate, { k: "choose", planet: home })).toBe(true);
  expect(new Set(notices.keys())).toEqual(new Set(x.people));
  for (const id of x.people) expect(notices.get(id)).toMatchObject({ plan: "", allInBlocked: true });
  expect(sim.order("ann", { k: "plan", plan: "allin" })).toBe(false);
  c.bell();
  expect(x.goods.energy).toBe(9);
});

test("after protection ends, a defence still costs energy even when nobody comes", () => {
  const c = Campaign.start(rngFrom(5), solos, { ...fast, chapters: 2 }), x = c.state.sides[0], home = x.home[0];
  c.state.chapter = 2;
  expect(c.choose("ann", home)).toBe(true);
  expect(c.setPlan(0, "allin")).toBe(true);
  c.bell();
  expect(x.goods.energy).toBe(5);
  c.settle({ ann: 1 });
  expect(c.state.news).toContainEqual(expect.objectContaining({ k: "plan", side: 0, plan: "allin", ok: false }));
});

test("a bot partner updates the shared tactic while the human is choosing", () => {
  const notices: Mine[] = [];
  const sim = new WarSim({ rng: rngFrom(5), emit: () => {}, tell: (id, type, data) => { if (id === "ann" && type === "mine") notices.push(data as Mine); } });
  sim.addPlayer("ann", "ann"); sim.setBots(5); sim.setMode("own"); sim.setLevel("pairs"); sim.startMatch();
  const c = sim.war!, side = c.sideOf("ann"), x = c.state.sides[side], mate = x.people.find((id) => id !== "ann")!;
  expect(sim.order("ann", { k: "choose", planet: x.home[0] })).toBe(true);
  notices.length = 0;
  for (let tick = 0; tick < 200 && !(mate in c.state.choices); tick++) sim.tick(0.05);
  expect(c.state.choices[mate]).toBeDefined();
  expect(notices.at(-1)).toMatchObject({ planet: x.home[0], allInBlocked: c.allInBlocked(side) });
});

test("in a custom war without resources, the other partner can still bet on a rival's planet", () => {
  const c = Campaign.start(rngFrom(8), pairs, { ...fast, economy: false }), x = c.state.sides[0], [free, enemy] = c.reach(0);
  c.state.planets[enemy].owner = 1;
  c.choose("ann", free); c.choose("ben", free);
  expect(c.setPlan(0, "allin")).toBe(false);
  c.choose("ben", enemy);
  expect(c.setPlan(0, "allin")).toBe(true);
  const energy = x.goods.energy;
  c.bell(); c.settle({ ben: 1, ann: 2 });
  expect(x.goods.energy).toBe(energy);
  expect(x.stars).toBe(1);
});

test("the turn summary still warns about your chosen planet on a day off", () => {
  const c = Campaign.start(rngFrom(8), solos, fast), x = c.state.sides[0], home = x.home[0];
  const risk = new Map([[home, [1]]]);
  expect(c.choose("ann", home)).toBe(true);
  x.orders.fill(-1);
  expect(summary(c, 0, home, risk).warns).toBe("");
  expect(c.setPlan(0, "dayoff")).toBe(true);
  const rest = summary(c, 0, home, risk);
  expect(rest.does).toBe("Day Off. Only your guards defend.");
  expect(rest.warns).toMatch(/has no guards/);
  x.orders[0] = home;
  expect(summary(c, 0, home, risk).warns).toBe("");
});

test("partners see the same All In result when only one wins a fight", () => {
  const c = Campaign.start(rngFrom(8), pairs, fast), s = c.state;
  const [a, b] = c.reach(0).filter((i) => s.planets[i].owner < 0);
  for (const [i, owner] of [[a, 1], [b, 2]]) Object.assign(s.planets[i], { owner, guest: "", hidden: false });
  expect(c.choose("ann", a)).toBe(true);
  expect(c.choose("ben", b)).toBe(true);
  expect(c.setPlan(0, "allin")).toBe(true);
  s.choices.cat = a; s.choices.eve = b;
  c.bell();
  const seen = { war: s, choices: s.choices };
  const places: Record<string, number> = { ann: 1, eve: 2, cat: 3, dan: 4, flo: 5, ben: 6 };
  const score = (id: string) => places[id];
  expect(standing(seen, "ann", score)?.ahead).toBe(true);
  expect(standing(seen, "ben", score)?.ahead).toBe(false);
  for (const id of pairs[0]) {
    expect(tacticNow(seen, id, () => Infinity, String)?.ok).toBeNull();
    expect(tacticNow(seen, id, score, String)?.ok).toBe(true);
  }
  c.settle(places);
  expect(s.news).toContainEqual(expect.objectContaining({ k: "plan", side: 0, plan: "allin", ok: true }));
});
