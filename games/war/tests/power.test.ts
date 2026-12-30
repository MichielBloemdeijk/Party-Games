import { describe, expect, test } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { duelOf, takerOf, type Goal } from "../../../core/shared/round.ts";
import { STYLES, decide } from "../bots.ts";
import { Campaign } from "../campaign.ts";
import { IDEA_IDS, LEADERS, type Idea, type Leader, type Mood } from "../deck.ts";
import type { Force } from "../fight.ts";
import { TWISTS, type Twist } from "../spec.ts";

const NAMES = ["ann", "bob", "cat", "dan", "eve", "fay", "gus", "hal"];
/** A war with only planets, so that nothing happens but what is tested. */
const start = (n = 4) => {
  const c = Campaign.start(rngFrom(5), NAMES.slice(0, n).map((id) => [id]));
  for (const p of c.state.planets) { p.guest = ""; p.hidden = false; p.owner = -1; delete p.cradle; }
  for (const x of c.state.sides) { x.leaders = []; x.raids = 1; }
  c.state.rules.turnsOf = { event: [], vote: [], comet: [] };
  return c;
};
/** `at` says where everybody goes. The others are at a planet of nobody, far away. `order` is the finish. */
const ring = (c: Campaign, at: Record<string, number>) => { c.state.choices = Object.fromEntries(c.state.sides.flatMap((x, i) => x.people.map((id) => [id, at[id] ?? c.state.planets.length - 1 - i]))); c.bell(); };
const end = (c: Campaign, order: string[]) => { c.settle(Object.fromEntries(order.map((id, i) => [id, i + 1]))); return c.state.fights!; };
const turn = (c: Campaign, at: Record<string, number>, order: string[]) => { ring(c, at); return end(c, order); };
const send = (c: Campaign, side: number, to: number, n: number, from = -1) => { const x = c.state.sides[side]; x.fleets = Array(n).fill(from); x.orders = Array(n).fill(to); x.crew = Array.from({ length: n }, (_, k) => ({ name: side * 10 + k, xp: 0 })); };
const adds = (f: Force) => { expect(f.parts.reduce((a, p) => a + p.n, 0)).toBe(f.n); expect(Number.isInteger(f.n)).toBe(true); };

describe("power against defence", () => {
  test("a planet by itself gets stronger with more people, and so does the most that help can add", () => {
    for (const [n, base, most] of [[2, 0, 2], [3, 0, 2], [4, 1, 2], [5, 1, 2], [6, 2, 2], [8, 3, 3]]) {
      const c = start(n); c.state.planets[0].owner = 1; send(c, 0, 0, 5);
      expect([c.defence(0).n, c.power(0, 0).n], `${n} people`).toEqual([base, most]);
    }
  });
  test("more power takes it, and a tie keeps it", () => {
    // Of four people, second beats two. A planet by itself has one, and a guard makes that two.
    for (const guards of [0, 1]) {
      const c = start(); c.state.planets[0].owner = 1; if (guards) send(c, 1, 0, guards, 0);
      const f = turn(c, { ann: 0 }, ["cat", "ann", "dan", "bob"]).find((q) => q.planet === 0)!;
      expect([f.raids[0].power.n, f.defence.n, f.to, f.tie, f.home]).toEqual([2, 1 + guards, guards, guards ? "owner" : undefined, ""]);
      expect([c.state.planets[0].owner, c.state.planets[0].shield]).toEqual([guards, !!guards]);
    }
  });
  test("the owner's own result counts when they are there and it is higher", () => {
    for (const [order, to, defence] of [[["bob", "ann", "cat", "dan"], 1, 3], [["ann", "bob", "cat", "dan"], 0, 2], [["ann", "cat", "dan", "bob"], 0, 1]] as const) {
      const c = start(); c.state.planets[0].owner = 1; const [f] = turn(c, { ann: 0, bob: 0 }, [...order]).filter((q) => q.planet === 0);
      expect([f.to, f.defence.n, f.home, f.place], order.join()).toEqual([to, defence, "bob", order.indexOf("bob") + 1]);
    }
    // Two who share a place both beat the other, and then it stays where it is.
    const c = start(2); c.state.planets[0].owner = 1; c.state.choices = { ann: 0, bob: 0 }; c.bell(); c.settle({ ann: 1, bob: 1 });
    expect(c.state.fights![0]).toMatchObject({ to: 1, tie: "owner", defence: { n: 1 }, raids: [{ power: { n: 1 } }] });
  });
  test("on a day off somebody is not there, but their guards are, and nothing goes along with them", () => {
    const c = start(); c.state.planets[0].owner = 1; send(c, 1, 0, 1, 0); c.state.sides[1].plan = "dayoff"; send(c, 0, 0, 1);
    const [f] = turn(c, { ann: 0, bob: 0 }, ["bob", "ann", "cat", "dan"]).filter((q) => q.planet === 0);
    expect(f).toMatchObject({ to: 0, home: "", defence: { n: 2 }, raids: [{ power: { n: 3 } }] });
    const d = start(); d.state.planets[0].owner = 1; send(d, 0, 0, 1); d.state.sides[0].plan = "dayoff";
    expect(turn(d, { ann: 0 }, ["ann", "bob", "cat", "dan"]).some((q) => q.planet === 0)).toBe(false);
    expect([d.state.planets[0].owner, d.state.sides[0].fleets]).toEqual([1, [-1]]);
  });
  test("of two attackers the strongest gets it, then the side with fewer planets, then the first", () => {
    const both = (more: (c: Campaign) => void, order = ["ann", "cat", "bob", "dan"]) => { const c = start(); c.state.planets[0].owner = 1; more(c); return turn(c, { ann: 0, cat: 0 }, order).find((q) => q.planet === 0)!; };
    expect(both(() => {})).toMatchObject({ to: 0, raids: [{ side: 0, power: { n: 3 } }, { side: 2, power: { n: 2 } }] });
    const fleet = both((c) => { send(c, 2, 0, 1); c.state.planets[5].owner = 0; }); expect(fleet).toMatchObject({ to: 2, tie: "small" }); expect(fleet.raids.map((r) => r.power.n)).toEqual([3, 3]);
    expect(both((c) => { send(c, 2, 0, 1); })).toMatchObject({ to: 0, tie: "first" });
    // Who loses among them loses the fleets, and both came in vain when neither is strong enough.
    expect(both((c) => { send(c, 2, 0, 1); }).raids[1].sunk).toEqual([20]);
    const none = both((c) => { send(c, 1, 0, 1, 0); }, ["bob", "dan", "ann", "cat"]); expect(none).toMatchObject({ to: 1, raids: [{ side: 0 }, { side: 2 }] }); expect(none.tie).toBeUndefined();
  });
  test("a free planet is for whoever is strongest, also with nothing, and it has no defence", () => {
    const c = start(); const fights = turn(c, { ann: 0, bob: 1, cat: 1 }, ["dan", "cat", "bob", "ann"]);
    expect(fights.find((q) => q.planet === 0)).toMatchObject({ from: -1, to: 0, guest: "", defence: { n: 0, parts: [] }, raids: [{ power: { n: 0, parts: [{ why: "beaten", n: 0 }] } }] });
    expect(fights.find((q) => q.planet === 1)).toMatchObject({ to: 2 });
  });
  test("whoever lives there defends it, and a monster is one stronger, but not for Uncle Fang", () => {
    for (const [guest, place, fang, to] of [["natives", 2, false, 0], ["natives", 3, false, -1], ["pirates", 2, false, 0], ["monster", 1, false, 0], ["monster", 2, false, -1], ["monster", 2, true, 0]] as const) {
      const c = start(); c.state.planets[0].guest = guest; if (fang) c.state.sides[0].leader = "fang";
      const order = ["bob", "cat", "dan"]; order.splice(place - 1, 0, "ann"); const f = turn(c, { ann: 0 }, order).find((q) => q.planet === 0)!;
      expect([f.to, f.guest, f.tie], `${guest} ${place}`).toEqual([to, guest, to < 0 ? "owner" : undefined]);
    }
  });
  test("a big empire has less defence everywhere, but never less than none", () => {
    const c = start(8), at = (own: number) => { c.state.planets.forEach((p, i) => { p.owner = i < own ? 1 : -1; }); return c.defence(0); };
    expect([3, 4, 5, 6, 7].map((n) => at(n).n)).toEqual([3, 2, 1, 0, 0]);
    expect(at(5).parts).toEqual([{ why: "base", n: 3 }, { why: "big", n: -2 }]); adds(at(7));
  });
  test("in a pair the best of the two counts, on both sides", () => {
    const c = Campaign.start(rngFrom(1), [["ann", "abe"], ["bob", "ben"], ["cat", "cas"]]), P = c.state.planets; for (const p of P) { p.owner = -1; p.guest = ""; delete p.cradle; } for (const x of c.state.sides) { x.leaders = []; x.raids = 1; } P[0].owner = 1;
    const [f] = turn(c, { ann: 0, abe: 0, bob: 0, ben: 0 }, ["cat", "abe", "ben", "cas", "bob", "ann"]).filter((q) => q.planet === 0);
    expect(f).toMatchObject({ to: 0, home: "ben", place: 3, defence: { n: 3 }, raids: [{ id: "abe", place: 2, power: { n: 4 } }] });
  });
  test("whoever misses the game beat nobody, and nobody says that they played", () => {
    const c = start(); c.state.planets[0].owner = 1; const [f] = turn(c, { ann: 0, bob: 0 }, ["cat", "dan"]).filter((q) => q.planet === 0);
    expect(f).toMatchObject({ to: 1, home: "bob", place: 0, defence: { n: 1 }, raids: [{ id: "", place: 0, power: { n: 0 } }] });
  });
});

describe("cards", () => {
  /** What a card changes for eight people: the power of ann at a planet of bob, at one of nobody, and the defence of bob. */
  const differs = (more: (c: Campaign) => void) => { const get = () => { const c = start(8); c.state.planets[0].owner = 1; c.state.sides[1].stars = 1; return c; }, a = get(), b = get(); more(b); return [b.power(0, 0).n - a.power(0, 0).n, b.power(0, 1).n - a.power(0, 1).n, b.defence(0).n - a.defence(0).n]; };
  const idea = (side: number, i: Idea) => (c: Campaign) => { c.state.sides[side].ideas = [i]; }, lead = (side: number, l: Leader) => (c: Campaign) => { c.state.sides[side].leader = l; };
  test("every card adds what it says", () => {
    expect(differs(idea(0, "raiders"))).toEqual([0, 1, 0]); expect(differs(idea(0, "ambush"))).toEqual([1, 0, 0]); expect(differs(lead(0, "thunder"))).toEqual([1, 0, 0]); expect(differs(lead(0, "handshake"))).toEqual([-1, 0, 0]);
    expect(differs(idea(1, "guards"))).toEqual([0, 0, 1]); expect(differs(lead(1, "nap"))).toEqual([0, 0, 1]); expect(differs(lead(1, "soup"))).toEqual([0, 0, -1]);
    expect(differs((c) => { Object.assign(c.state.planets[0], { building: "fort", level: 2 }); })).toEqual([0, 0, 2]);
    expect(differs((c) => { Object.assign(c.state.planets[0], { great: "kettle", wonder: 3 }); })).toEqual([0, 0, 1]);
    expect(differs((c) => { Object.assign(c.state.planets[5], { owner: 1, great: "cheese", wonder: 3 }); })).toEqual([0, 0, 2]);
    expect(differs((c) => { c.state.turn = 2; c.state.sides[1].raids = 0; })).toEqual([0, 0, 1]);
    expect(differs((c) => { c.state.twists = ["coalition"]; })).toEqual([0, 0, -1]);
    expect(differs((c) => { c.state.mood = "wild"; })).toEqual([0, 0, -3]);
  });
  test("together they never add more than the limit, and Silly Big Guns makes that one higher", () => {
    const c = start(), x = c.state.sides[0]; c.state.planets[0].owner = 1; c.state.planets[1].owner = 0;
    expect(c.room(0, 0)).toBe(2); send(c, 0, 0, 3); x.ideas = ["ambush"]; expect(c.power(0, 0)).toEqual({ n: 3, parts: [{ why: "fleets", n: 2 }, { why: "tech", n: 1 }] }); expect(c.idle(0, 0)).toBe(1); expect(c.room(0, 0)).toBe(0);
    x.ideas = ["ambush", "cannons"]; expect(c.power(0, 0)).toEqual({ n: 3, parts: [{ why: "fleets", n: 3 }] });
    send(c, 0, 1, 2); expect(c.defence(1)).toEqual({ n: 3, parts: [{ why: "base", n: 1 }, { why: "guards", n: 2 }] }); x.ideas = []; expect(c.defence(1).n).toBe(2);
    x.fleets = x.orders = []; expect(c.room(0, 1)).toBe(1); Object.assign(c.state.planets[1], { building: "fort", level: 3 }); expect([c.room(0, 1), c.defence(1).parts[1]]).toEqual([1, { why: "fort", n: 1 }]); send(c, 0, 1, 1); expect([c.room(0, 1), c.defence(1).n]).toEqual([0, 3]);
  });
  test("peace keeps every planet where it is, and the other vote takes away all defence", () => {
    for (const mood of ["peace", "wild"] as Mood[]) {
      const c = start(); c.state.planets[0].owner = 1; c.state.mood = mood; send(c, 0, 0, 1); send(c, 1, 0, 1, 0);
      const f = turn(c, { ann: 0, bob: 0 }, mood === "peace" ? ["ann", "bob", "cat", "dan"] : ["bob", "cat", "ann", "dan"]).find((q) => q.planet === 0)!;
      expect([f.to, f.tie]).toEqual([mood === "peace" ? 1 : 0, undefined]); adds(f.defence); expect(f.defence.parts.at(-1)!.why).toBe("rule");
    }
  });
  test("Domino needs the top third of the game itself", () => {
    for (const [order, more] of [[["ann", "bob", "cat", "dan"], true], [["cat", "dan", "ann", "bob"], false]] as const) {
      const c = start(); c.state.sides[0].ideas = ["domino", "raiders"]; turn(c, { ann: 0 }, [...order]);
      expect(c.owned(0).length, order.join()).toBe(more ? 2 : 1);
    }
  });
  test("All In is for taking a planet from somebody, or being there and holding one", () => {
    const paid = (owner: number, at: Record<string, number>, order: string[]) => { const c = start(); c.state.planets[0].owner = owner; expect(c.setPlan(0, "allin")).toBe(false); c.state.sides[0].goods.energy = 9; c.setPlan(0, "allin"); turn(c, at, order); return c.state.sides[0].stars; };
    expect(paid(1, { ann: 0 }, ["ann", "bob", "cat", "dan"])).toBe(1); expect(paid(0, { ann: 0, bob: 0 }, ["ann", "bob", "cat", "dan"])).toBe(1);
    expect(paid(-1, { ann: 0 }, ["ann", "bob", "cat", "dan"])).toBe(0); expect(paid(0, { ann: 0 }, ["ann", "bob", "cat", "dan"])).toBe(0); expect(paid(0, { ann: 0, bob: 0 }, ["bob", "ann", "cat", "dan"])).toBe(0);
  });
  test("Better Music only works where nothing adds to the defence", () => {
    for (const [what, joins] of [[() => {}, true], [(c: Campaign) => { Object.assign(c.state.planets[1], { building: "fort", level: 1 }); }, false], [(c: Campaign) => { send(c, 1, 1, 1, 1); }, false], [(c: Campaign) => { c.state.sides[1].leader = "nap"; }, false]] as const) {
      const c = start(), P = c.state.planets; P.forEach((p, i) => { p.owner = i ? 1 : 0; }); for (const i of P[0].next) if (i !== 1) P[i].guest = "monster"; for (const i of P[0].next) if (i !== 1) P[i].owner = -1;
      c.state.sides[0].ideas = ["culture"]; c.state.rules.turns = 1; what(c); turn(c, { ann: 0, bob: 1, cat: P[0].next[1], dan: P[0].next[1] }, ["bob", "ann", "cat", "dan"]);
      expect(P[1].owner === 0).toBe(joins);
    }
  });
});

describe("fleets", () => {
  test("go along and stay as guards when you win, and sink when you lose", () => {
    for (const won of [true, false]) {
      const c = start(); c.state.planets[0].owner = 1; send(c, 0, 0, 1); send(c, 1, 0, 1, 0);
      const f = turn(c, { ann: 0 }, won ? ["ann", "bob", "cat", "dan"] : ["bob", "cat", "ann", "dan"]).find((q) => q.planet === 0)!;
      expect([c.state.sides[0].fleets, c.state.sides[1].fleets, f.sunk, f.raids[0].sunk]).toEqual(won ? [[0], [], [10], []] : [[], [0], [], [0]]);
      expect(c.state.news.filter((q) => q.k === "sunk")).toEqual([{ k: "sunk", side: won ? 1 : 0, planet: 0, names: [won ? 10 : 0] }]);
    }
  });
  test("a veteran survives a defeat and drops one rank, and the Golden Duck saves all of them", () => {
    const c = start(), x = c.state.sides[0]; Object.assign(c.state.planets[0], { owner: 1, building: "fort", level: 1 }); send(c, 0, 0, 3); x.crew.forEach((q, k) => { q.xp = [0, 1, 6][k]; });
    const f = turn(c, { ann: 0 }, ["bob", "cat", "dan", "ann"]).find((q) => q.planet === 0)!;
    expect([f.raids[0].sunk, x.fleets, x.crew.map((q) => c.rank(q))]).toEqual([[0], [-1, -1], [0, 2]]);
    const d = start(); d.state.planets[0].owner = 1; Object.assign(d.state.planets[5], { owner: 0, great: "duck", wonder: 3 }); send(d, 0, 0, 1);
    expect([turn(d, { ann: 0 }, ["bob", "cat", "dan", "ann"]).find((q) => q.planet === 0)!.raids[0].sunk, d.state.sides[0].fleets]).toEqual([[], [-1]]);
  });
  test("an order to a planet where nobody of the side goes comes home at the bell", () => {
    const c = start(), P = c.state.planets; P[0].owner = 0; P[1].owner = 1; send(c, 0, 1, 2); c.state.sides[0].fleets = [0, -1];
    ring(c, { ann: 5 }); expect(c.state.sides[0].orders).toEqual([0, -1]); expect(c.flights()).toEqual([]);
    const fights = end(c, ["ann", "bob", "cat", "dan"]); expect(fights.some((f) => f.planet === 1)).toBe(false); expect([P[1].owner, c.state.sides[0].fleets, c.state.sides[0].raids]).toEqual([1, [0, -1], 1]);
  });
  test("another choice leaves the fleets that went along where they were", () => {
    const c = start(), [a, b] = c.reach(0); expect(c.choose("ann", a)).toBe(true); c.escort(0, a); c.escort(0, b); expect(c.state.sides[0].orders).toEqual([a, b]);
    c.choose("ann", b); expect(c.state.sides[0].orders).toEqual([-1, b]); expect(c.power(0, b).n).toBe(1);
  });
});

test("a war from before Power and Defence goes on, with the new numbers and without fleets that fly alone", () => {
  const c = start(), old = JSON.parse(JSON.stringify(c.state)), R = old.rules; for (const k of ["help", "spread", "tough"]) delete R[k];
  Object.assign(R, { escort: { first: 1.5, more: 0.5, rank: 0.34, learn: [1, 3, 6] }, claim: 1, calm: 1, stretch: { free: 2, each: 1.25 } });
  old.planets[0].owner = 0; old.planets[1].owner = old.planets[2].owner = 1; Object.assign(old.sides[0], { claim: 1, fleets: [0, -1, -1], orders: [2, 1, 0], crew: [1, 2, 3].map((name) => ({ name, xp: 0 })) }); old.choices = { ann: 1 };
  old.aims = [{ side: 0, planet: 1, place: 3, need: 2, how: "lost", by: 1, plus: { n: 2.5, from: ["fleet", "claim"] }, over: { n: -1.25, from: ["size"] } }];
  const d = new Campaign(rngFrom(1), old), x = d.state.sides[0];
  expect("aims" in d.state).toBe(false); expect([x.orders, "claim" in x, "stretch" in d.state.rules, "claim" in d.state.rules, "calm" in d.state.rules, d.state.rules.escort]).toEqual([[0, 1, 0], false, false, false, false, { learn: [1, 3, 6] }]);
  expect([d.power(0, 1).n, d.defence(0).n]).toEqual([1, 2]);
  expect(turn(d, { ann: 1 }, ["ann", "bob", "cat", "dan"]).find((f) => f.planet === 1)).toMatchObject({ from: 1, to: 0 });
  for (let i = 0; i < 30 && d.state.phase !== "finale"; i++) { if (d.state.phase === "twist") d.pickTwist(d.state.chooser, d.state.offer[0]); turn(d, {}, ["ann", "bob", "cat", "dan"]); }
  expect(JSON.stringify(d.state)).not.toMatch(/null,null|NaN/);
});

test("in any war at all: what was shown before, the round sign, the fights and the map agree, and all parts add up", () => {
  const rng = rngFrom(99), pick = <T>(all: readonly T[]) => all[Math.floor(rng() * all.length)], chance = (p: number) => rng() < p, seen = { taken: 0, held: 0, home: 0, small: 0, owner: 0, first: 0, guest: 0 };
  for (let k = 0; k < 1500; k++) {
    const n = 2 + Math.floor(rng() * 7), pairs = chance(0.25), c = Campaign.start(rngFrom(k + 1), NAMES.slice(0, n).map((id) => (pairs ? [id, `${id}2`] : [id])), { turnsOf: { event: [], vote: [], comet: [] }, economy: chance(0.85) }), s = c.state, P = s.planets, owner = Math.floor(rng() * n);
    s.turn = 2; s.chapter = 1 + Math.floor(rng() * 2); s.mood = pick(["", "", "", "", "far", "peace", "wild"] as Mood[]); s.twists = (Object.keys(TWISTS) as Twist[]).filter(() => chance(0.2));
    for (const p of P) { p.hidden = false; p.owner = chance(0.6) ? (chance(0.3) ? owner : Math.floor(rng() * n)) : -1; p.guest = p.owner < 0 ? pick(["", "natives", "monster", "pirates"] as const) : ""; p.building = pick(["", "", "fort", "fort", "mine"] as const); p.level = p.building ? 1 + Math.floor(rng() * 3) : 0; }
    P[0].great = pick(["cheese", "duck", "kettle"] as const); P[0].wonder = 3;
    s.sides.forEach((x, i) => {
      x.raids = Number(chance(0.7)); x.stars = Math.floor(rng() * 9); x.leader = pick(Object.keys(LEADERS) as Leader[]); x.leaders = []; x.ideas = IDEA_IDS.filter(() => chance(0.25)); if (chance(0.15) && c.owned(i).length) x.plan = "dayoff";
      for (const id of x.people) s.choices[id] = chance(0.6) ? pick([0, 1, 2, 3]) : pick(c.reach(i));
      const own = [-1, ...c.owned(i)], count = Math.floor(rng() * 6); x.fleets = Array.from({ length: count }, () => pick(own)); x.orders = x.fleets.map((at) => pick([at, ...own, ...x.people.map((id) => s.choices[id]), Math.floor(rng() * P.length)])); x.crew = x.fleets.map((_, q) => ({ name: i * 10 + q, xp: Math.floor(rng() * 8) }));
    });
    c.bell();
    // The rule once more, in the words of the design and not in those of the code.
    const ids = Object.keys(s.choices), count = ids.length, B = Math.max(0, Math.floor(count / 2) - 1), H = Math.min(3, Math.max(1, B)), late = chance(0.2) ? pick(ids) : "", order = ids.filter((id) => id !== late).map((id) => ({ id, luck: rng() })).sort((a, b) => a.luck - b.luck), tied = chance(0.3), places = Object.fromEntries(order.map((o, i) => [o.id, tied && i % 2 ? i : i + 1])), came = order.map((o) => ({ id: o.id, place: places[o.id] }));
    const beat = (id: string) => (id in places ? count - places[id] : 0), there = (i: number) => ids.filter((id) => s.choices[id] === i && s.sides[c.sideOf(id)].plan !== "dayoff"), knows = (o: number, i: Idea) => Number(c.knows(o, i)), sizes = s.sides.map((_, i) => c.owned(i).length), before = structuredClone(s);
    const fleets = (o: number, i: number) => before.sides[o].orders.filter((to) => to === i).length, led = (o: number, l: Leader) => Number(before.sides[o].leader === l), best = (o: number, i: number) => Math.max(...there(i).filter((id) => c.sideOf(id) === o).map(beat));
    const help = (o: number, raid: boolean, n: number, cards: number) => { const big = knows(o, "cannons"), most = Math.max(raid ? 2 : 1, H) + big; return Math.min(Math.max(most, raid ? 3 : 2), Math.min(most, n) + Math.min(H + big, cards)); };
    const powers = new Map<number, Map<number, number>>(), walls = new Map<number, number>();
    for (const i of new Set(ids.map((id) => s.choices[id]))) {
      const p = P[i], o = p.owner, foes = [...new Set(there(i).map((id) => c.sideOf(id)))].filter((q) => q !== o); if (!foes.length) continue;
      powers.set(i, new Map(foes.map((q) => [q, Math.max(0, best(q, i) + help(q, true, fleets(q, i), (o < 0 ? knows(q, "raiders") : knows(q, "ambush") + led(q, "thunder") - led(q, "handshake"))) + (o < 0 && p.guest === "monster" && s.mood !== "wild" ? led(q, "fang") : 0))])));
      const own = o >= 0 && there(i).some((id) => c.sideOf(id) === o) ? best(o, i) : 0;
      walls.set(i, s.mood === "wild" ? 0 : o < 0 ? (p.guest ? B + Number(p.guest === "monster") : 0) : s.mood === "peace" ? 99 : Math.max(0, Math.max(B, own) + help(o, false, fleets(o, i), (p.building === "fort" ? p.level : 0) + Number(i === 0) + 2 * Number(P[0].great === "cheese" && P[0].owner === o) + knows(o, "guards") + led(o, "nap") - led(o, "soup") + Number(c.calm(o)) - Number(c.has("coalition") && c.leader() === o)) - Math.max(0, sizes[o] - 3)));
    }
    const signs = new Map([...powers.keys()].map((i) => [i, c.sign(i)])), shown = new Map([...powers].map(([i, all]) => [i, new Map([...all.keys()].map((q) => [q, c.power(q, i, best(q, i)).n]))])), judged = JSON.stringify(c.judge(places)); expect(JSON.stringify(s)).toBe(JSON.stringify(before));
    c.settle(places); const fights = s.fights!; expect(JSON.stringify(fights)).toBe(judged); expect(new Set(fights.map((f) => f.planet))).toEqual(new Set(powers.keys()));
    for (const f of fights) {
      const all = powers.get(f.planet)!, wall = walls.get(f.planet)!, o = before.planets[f.planet].owner, free = o < 0 && !before.planets[f.planet].guest, say = `war ${k} planet ${f.planet} ${JSON.stringify(f)}`;
      const first = [...all].sort((a, b) => b[1] - a[1] || sizes[a[0]] - sizes[b[0]] || a[0] - b[0])[0], to = free || first[1] > wall ? first[0] : o;
      expect([f.from, f.to, s.planets[f.planet].owner], say).toEqual([o, to, to]); for (const x of [f.defence, ...f.raids.map((r) => r.power)]) adds(x);
      if (before.mood === "peace" && o >= 0) expect(f.defence.n, say).toBeGreaterThan(first[1]); else expect(f.defence.n, say).toBe(wall);
      expect(f.raids.map((r) => [r.side, r.power.n]), say).toEqual([...all].sort((a, b) => b[1] - a[1] || sizes[a[0]] - sizes[b[0]] || a[0] - b[0])); for (const r of f.raids) expect(shown.get(f.planet)!.get(r.side), say).toBe(r.power.n);
      // The round sign, the way core works it out.
      const { top, ahead } = signs.get(f.planet)!, here = before.choices, at = Object.keys(ahead), side = (id: string) => c.sideOf(id), first2 = (a: string, b: string) => sizes[side(a)] - sizes[side(b)] || side(a) - side(b);
      for (const id of at) {
        expect(here[id]).toBe(f.planet); const mine = side(id), foes = at.filter((q) => side(q) !== mine), holds = mine === o, goal: Goal = { title: "", ahead, foes, mates: at.filter((q) => q !== id && side(q) === mine), even: holds ? [] : foes.filter((q) => side(q) !== o && first2(id, q) < 0), ...(holds ? { holds, tops: Object.fromEntries(foes.map((q) => [q, top!])) } : top === undefined ? {} : { top }) };
        expect(duelOf(goal, id, came).won, `${say} ${id} ${JSON.stringify(goal)} ${JSON.stringify(came)}`).toBe(mine === to);
      }
      const guards = at.filter((q) => side(q) === o); // Core looks for the winner among people who finished, so it cannot see the fleets of somebody who left.
      if (guards.length < 2 && !at.includes(late)) { const taker = takerOf({ title: "", prize: "x", ...(guards[0] && { holder: guards[0] }), wants: at.filter((q) => side(q) !== o), ahead, ...(top !== undefined && { top }) }, came); if (taker) expect(side(taker.id), say).toBe(to); }
      if (to === o) seen.held++; else seen.taken++; if (f.home) seen.home++; if (f.guest) seen.guest++; if (f.tie) seen[f.tie]++;
      expect(s.news.filter((q) => q.k === "sunk" && q.planet === f.planet).flatMap((q) => (q.k === "sunk" ? q.names : [])).sort(), say).toEqual([...f.raids.flatMap((r) => r.sunk), ...f.sunk].sort());
    }
    const changed = P.flatMap((p, i) => (p.owner !== before.planets[i].owner && !powers.has(i) ? [i] : [])); for (const i of changed) expect(s.news.some((q) => q.k === "domino" && q.planet === i), `war ${k}`).toBe(true);
    s.sides.forEach((x, i) => { expect(x.fleets.length).toBe(x.crew.length); for (const at of x.fleets) if (at >= 0) expect(P[at].owner).toBe(i); });
  }
  for (const [what, many] of Object.entries(seen)) expect(many, what).toBeGreaterThan(20);
}, 30_000);

test("bots go by what everybody can see, not by secret orders", () => {
  const go = (secret: boolean) => { const c = Campaign.start(rngFrom(3), NAMES.map((id) => [id]), {}, [""], {}, NAMES), s = c.state; s.chapter = 2; s.planets.forEach((p, i) => { p.hidden = false; p.guest = ""; p.owner = i % 8; }); for (const x of s.sides) x.leaders = []; if (secret) s.sides.forEach((x, i) => { if (i) { x.orders = x.orders.map(() => i); s.choices[NAMES[i]] = i; x.plan = "study"; } }); decide(c, 0, STYLES.fighter, rngFrom(8)); return [s.choices.ann, s.sides[0].orders, s.sides[0].plan]; };
  expect(go(true)).toEqual(go(false));
});
