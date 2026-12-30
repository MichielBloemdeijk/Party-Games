import { describe, expect, test } from "vitest";
import { quorum } from "../../../core/shared/long.ts";
import { rngFrom } from "../../../core/shared/random.ts";
import { Campaign } from "../campaign.ts";
import type { Plan } from "../deck.ts";
import { Finale, UNIT_IDS, armyOf, sizeOf } from "../finale.ts";
import { playWar } from "../simulate.ts";
import { LAWS, TWISTS, bigTurn, type Twist, type WarRules } from "../spec.ts";

const people = [["ann"], ["bob"], ["cat"], ["dan"]];
const start = (rules: Partial<WarRules> = {}, twists: Twist[] = []) => { const c = Campaign.start(rngFrom(5), people, rules); c.state.twists = twists; plain(c); return c; };
/** Without leaders, natives and events, so that only what is tested happens. See depth.test.ts for those. */
const plain = (c: Campaign) => { for (const x of c.state.sides) x.leaders = []; for (const p of c.state.planets) { p.guest = ""; p.hidden = false; p.owner = -1; delete p.cradle; } c.state.rules.turnsOf = { event: [], vote: [], comet: [] }; };
/** Puts people somewhere without looking at the way there, and lets them end in this order. */
function turn(c: Campaign, at: Record<string, number>, order = Object.keys(at)) {
  c.state.choices = { ...at }; c.bell();
  return c.settle(Object.fromEntries(order.map((id, i) => [id, i + 1])));
}
const rest = (c: Campaign) => { while (c.state.phase === "choose") { const n = c.state.chapter; turn(c, { ann: c.reach(0)[0] }); if (c.state.chapter !== n) break; } if (c.state.phase === "twist") c.pickTwist(c.state.chooser, c.state.offer[0]); };

describe("stars for holding a planet", () => {
  test("only for whoever stayed, was attacked and kept it", () => {
    const c = start({ economy: false, hold: 2 }); c.state.planets[4].owner = 1; c.state.planets[5].owner = 2; c.state.planets[6].owner = 3;
    turn(c, { ann: 4, bob: 4, cat: 5 }, ["bob", "cat", "ann"]);
    expect(c.state.sides.map((x) => x.stars)).toEqual([0, 2, 0, 0]);
    expect(c.state.news.filter((n) => n.k === "stood")).toEqual([{ k: "stood", side: 1, planet: 4, n: 2 }]);
  });
  test("nothing when it falls, or in a war with resources", () => {
    const c = start({ economy: false, hold: 2 }); c.state.planets[4].owner = 1;
    turn(c, { ann: 4, bob: 4 }, ["ann", "bob"]); expect(c.state.planets[4].owner).toBe(0); expect(c.state.sides.every((x) => x.stars === 0)).toBe(true);
    const d = start(); d.state.planets[4].owner = 1; turn(d, { ann: 4, bob: 4 }, ["bob", "ann"]);
    expect(d.state.planets[4].owner).toBe(1); expect(d.state.news.some((n) => n.k === "stood")).toBe(false);
  });
});

describe("who gets a planet", () => {
  test("without anybody defending, the best attacker gets it, unless even they did badly", () => {
    const c = start(); c.state.planets[0].owner = 3;
    expect(turn(c, { ann: 0, bob: 0, cat: 1, dan: 2 }, ["cat", "bob", "dan", "ann"])).toContainEqual({ planet: 0, from: 3, to: 1 });
    const d = start(); d.state.planets[0].owner = 3;
    expect(turn(d, { ann: 0, bob: 0, cat: 1, dan: 2 }, ["cat", "dan", "ann", "bob"]).some((f) => f.planet === 0)).toBe(false);
  });
  test("a planet with its owner there only falls to somebody who beats them, and is strong enough", () => {
    for (const [order, owner] of [[["ann", "bob", "cat", "dan"], 0], [["bob", "ann", "cat", "dan"], 1], [["cat", "dan", "ann", "bob"], 1]] as const) {
      const c = start(); c.state.planets[0].owner = 1;
      turn(c, { ann: 0, bob: 0, cat: 2, dan: 3 }, [...order]);
      expect(c.state.planets[0].owner, order.join()).toBe(owner);
      expect(c.state.planets[0].shield).toBe(owner === 1);
    }
  });
  test("equal places go to the smaller side, and never to an attacker who only draws with the defender", () => {
    const c = start(); c.state.planets[1].owner = c.state.planets[2].owner = 0;
    c.state.choices = { ann: 0, bob: 0 }; c.bell(); c.settle({ ann: 1, bob: 1 });
    expect(c.state.planets[0].owner).toBe(1);
    const d = start(); d.state.planets[0].owner = 1;
    d.state.choices = { ann: 0, bob: 0 }; d.bell(); d.settle({ ann: 1, bob: 1 });
    expect(d.state.planets[0].owner).toBe(1);
  });
  test("a fort counts, and against the leader a coalition takes that away", () => {
    for (const twists of [[], ["coalition"]] as Twist[][]) {
      const c = start({}, twists); c.state.planets[0].owner = 1; Object.assign(c.state.planets[0], { building: "fort", level: 1 }); c.state.sides[1].stars = 1;
      turn(c, { ann: 0, bob: 1, cat: 2, dan: 3 }, ["cat", "ann", "dan", "bob"]);
      expect(c.state.planets[0].owner).toBe(twists.length ? 0 : 1);
    }
  });
});

test("the busiest planet hosts and is closed for one turn", () => {
  const c = start();
  turn(c, { ann: 0, bob: 0, cat: 0, dan: 1 });
  expect(c.state.host).toBe(0);
  expect(c.state.planets[0].dark).toBe(true);
  for (let i = 0; i < 4; i++) expect(c.reach(i)).not.toContain(0);
  turn(c, { ann: 1 });
  expect(c.state.planets[0].dark).toBe(false);
});

test("leaving doesn't dodge an attack, but afterwards the planets are safe and earn only for the turns they were there", () => {
  const c = start(); c.state.planets[0].owner = 1; c.state.planets[1].owner = 1;
  c.setAway(1, true);
  turn(c, { ann: 0, cat: 9, dan: 9 });
  expect(c.state.planets[0].owner).toBe(0);
  expect(c.reach(0)).not.toContain(1);
  rest(c);
  expect(c.state.planets[1].owner).toBe(1);
  expect(c.state.sides[1].stars).toBe(0);
});

test("breaking a promise costs stars, and the victim gets them", () => {
  const c = start({}, ["pacts"]); c.state.sides[0].stars = 5; c.state.planets[0].owner = 1;
  expect(c.makePact(0, 1)).toBe(true);
  expect(c.makePact(0, 2)).toBe(false);
  turn(c, { ann: 0, cat: 9 });
  expect([c.state.sides[0].stars, c.state.sides[1].stars, c.allied(0, 1)]).toEqual([3, 2, false]);
});

describe("the length of a war", () => {
  test("changes when more than half want it, and not before", () => {
    const c = start({ chapters: 6 });
    c.voteLength(0, 10); c.voteLength(1, 10);
    expect(c.state.rules.chapters).toBe(6);
    c.voteLength(2, 10);
    expect(c.state.rules.chapters).toBe(10);
  });
  test("can only end the chapter that is being played, or continue after the last one, when everybody agrees", () => {
    const c = start({ chapters: 6 }); rest(c);
    for (const i of [0, 1, 2]) c.voteLength(i, 2);
    expect(c.state.rules.chapters).toBe(6);
    c.voteLength(3, 2);
    expect(c.state.rules.chapters).toBe(2);
    for (const i of [0, 1, 2]) c.voteLength(i, 5);
    expect(c.last).toBe(true);
    c.voteLength(3, 5);
    expect(c.last).toBe(false);
  });
  test("doesn't wait for somebody who left", () => {
    const c = start({ chapters: 6 });
    c.setAway(2, true); c.setAway(3, true);
    c.voteLength(0, 3); c.voteLength(1, 3);
    expect(c.state.rules.chapters).toBe(3);
  });
});

test("a saved war goes on exactly the same", () => {
  const c = start({ chapters: 8 });
  for (let i = 0; i < 4; i++) rest(c);
  const copy = new Campaign(rngFrom(9), JSON.parse(JSON.stringify(c.state))), same = new Campaign(rngFrom(9), c.state);
  rest(copy); rest(same);
  expect(copy.state).toEqual(same.state);
});

test("every war ends, for 2 to 12 sides and every length", () => {
  const seen = new Set<string>();
  for (let sides = 2; sides <= 12; sides++) for (const chapters of [1, 4, 12]) {
    const r = playWar({ sides, size: sides > 6 ? 1 : 2, seed: sides * 50 + chapters, rules: { chapters, acts: 3 }, each: (c) => {
      c.state.twists.forEach((t) => seen.add(t));
      expect(c.state.twists.length).toBeLessThanOrEqual(3);
      c.state.sides.forEach((_, i) => expect(c.reach(i).length).toBeGreaterThan(0));
    } });
    expect(r.c.state.phase).toBe("over");
    expect(r.turns).toBe(chapters * 6);
  }
  expect(seen.size).toBe(Object.keys(TWISTS).length);
}, 30_000);


describe("resources", () => {
  const rich = (c: Campaign, n = 30) => { for (const x of c.state.sides) x.goods = { energy: n, minerals: n, science: n }; return c; };
  test("planets give what they are made of, and a mine gives more", () => {
    const c = rich(start()), kind = c.state.planets[0].kind; c.state.planets[0].owner = 0;
    expect(c.yields(0)[kind]).toBe(4);
    expect(c.build(0, 0, "mine")).toBe(true); expect(c.build(0, 0, "mine")).toBe(true);
    expect(c.yields(0)[kind]).toBe(8);
    expect(c.build(1, 0, "fort")).toBe(false);
  });
  test("a fleet can win a fight you would have lost, and is gone when you still lose", () => {
    for (const [fleet, bob, owner, left] of [[false, 2, 1, 2], [true, 2, 0, 2], [true, 0, 1, 1]] as const) {
      const c = start(), at = c.reach(0)[0]; c.state.planets[at].owner = 1;
      expect(c.choose("ann", at)).toBe(true); if (fleet) expect(c.escort(0, at)).toBe(true); Object.assign(c.state.choices, { bob: (at + bob) % 4, cat: (at + 2) % 4 }); c.bell();
      c.settle({ bob: 1, cat: 2, ann: 3 });
      expect([c.state.planets[at].owner, c.state.sides[0].fleets.length]).toEqual([owner, left]);
    }
  });
  test("a fleet that was called home can go along at once, so two attack together", () => {
    const c = start(), x = c.state.sides[0], at = c.reach(0).find((i) => c.state.planets[i].owner < 0)!; c.state.planets[at].owner = 1;
    const post = c.state.planets.findIndex((_, i) => i !== at && c.state.planets[i].owner < 0); c.state.planets[post].owner = 0; x.fleets = [post, -1]; x.orders = [post, -1];
    expect([c.fly(0, 0, -1), x.orders]).toEqual([true, [-1, -1]]);
    expect([c.escort(0, at), c.escort(0, at), c.escort(0, at), x.orders]).toEqual([true, true, false, [at, at]]);
    expect(c.power(0, at).n).toBe(2);
    // The guard of another planet goes last.
    x.orders = [post, -1]; c.escort(0, at); expect(x.orders).toEqual([post, at]);
    // Called back to where it stood, it stays there.
    x.orders = [-1, at]; expect([c.escort(0, post), x.orders]).toEqual([true, [post, at]]);
  });
  test("the next fleet comes from home, then from where it does not count, and last from a planet in danger", () => {
    const c = start(), x = c.state.sides[0], at = c.reach(0)[0]; c.state.planets.forEach((p) => { p.owner = -1; }); c.state.chapter = 2;
    const [risky, calm] = [c.reach(1).find((i) => i !== at)!, c.state.planets.findIndex((_, i) => i !== at && [1, 2, 3].every((k) => !c.reach(k).includes(i)))];
    c.state.planets[risky].owner = c.state.planets[calm].owner = 0; x.fleets = [risky, risky, calm, -1]; x.orders = [...x.fleets];
    const from: number[] = []; for (let k = c.next(0, at); k >= 0; k = c.next(0, at)) { from.push(x.fleets[k]); c.escort(0, at); }
    expect(from).toEqual([-1, risky, calm, risky]);
  });
  test("nobody attacks on a day off, so fleets that would go along stay", () => {
    const c = start(), x = c.state.sides[0], [at, post] = c.reach(0); c.state.planets[post].owner = 0; x.fleets = [post, -1]; x.orders = [...x.fleets]; c.choose("ann", at); c.escort(0, at); c.escort(0, at);
    expect(x.orders).toEqual([at, at]);
    expect(c.setPlan(0, "dayoff")).toBe(true); expect(x.orders).toEqual([post, -1]);
    expect(c.escort(0, at)).toBe(false); expect(c.escort(0, post)).toBe(true); expect(x.orders).toEqual([post, post]);
  });
  test("whatever you do with your fleets: no fleet gets lost, each stands somewhere of yours, and one more that fits is always one more", () => {
    const rng = rngFrom(7), pick = <T>(all: readonly T[]) => all[Math.floor(rng() * all.length)]; let more = 0, full = 0;
    for (let war = 0; war < 40; war++) {
      const n = 2 + (war % 7), names = Array.from({ length: n }, (_, i) => `p${i}`), c = Campaign.start(rngFrom(war + 1), names.map((id) => (war % 5 ? [id] : [id, `${id}b`]))), s = c.state;
      for (let t = 0; t < 14 && s.phase !== "finale"; t++) {
        if (s.phase === "twist") { c.pickTwist(s.chooser, s.offer[0]); continue; }
        for (let side = 0; side < n; side++) {
          const x = s.sides[side], count = () => x.orders.length; x.goods = { energy: 20, minerals: 20, science: 20 };
          for (const at of x.fleets) expect(at < 0 || s.planets[at].owner === side, `war ${war} turn ${t}: a fleet stands at ${at}`).toBe(true);
          for (const id of x.people) c.choose(id, pick(c.reach(side)));
          for (let k = 0; k < 9; k++) {
            const to = pick([-1, ...c.reach(side)]), own = to >= 0 && s.planets[to].owner === side, what = rng(); expect(count()).toBe(x.fleets.length);
            if (what < 0.15) c.buyFleet(side); else if (what < 0.3) c.choose(x.people[0], pick(c.reach(side))); else if (what < 0.4) c.setPlan(side, pick(["dayoff", "", "boast"] as const)); else if (what < 0.6 && x.fleets.length) c.fly(side, Math.floor(rng() * x.fleets.length), to);
            else if (to >= 0 && s.mood !== "wild" && (own || (x.plan !== "dayoff" && x.people.some((id) => s.choices[id] === to)))) {
              const num = () => (own ? c.defence(to).n : c.power(side, to).n), before = num(), room = c.room(side, to), next = c.next(side, to), big = c.owned(side).length > 3;
              expect(c.escort(side, to)).toBe(next >= 0);
              if (next < 0) continue;
              if (room && s.mood !== "peace" && !big) { more++; expect(num(), `war ${war} turn ${t} planet ${to}`).toBe(before + 1); } else if (!room) { full++; expect(num()).toBe(before); }
              // And back again.
              if (rng() < 0.4) { expect(c.fly(side, next, x.fleets[next])).toBe(true); if (x.fleets[next] !== to) expect(c.next(side, to)).toBeGreaterThanOrEqual(0); }
            }
          }
        }
        const had = s.sides.map((x) => x.fleets.length); c.bell(); expect(s.sides.map((x) => x.fleets.length).every((q, i) => q >= had[i] - 1)).toBe(true);
        for (const [i, x] of s.sides.entries()) for (const [k, to] of x.orders.entries()) expect(to < 0 || to === x.fleets[k] || s.planets[to].owner === i || x.people.some((id) => s.choices[id] === to)).toBe(true);
        const at = s.sides.map((x) => x.fleets.length), ids = Object.keys(s.choices).sort(() => rng() - 0.5); c.settle(Object.fromEntries(ids.map((id, i) => [id, i + 1])));
        const sunk = s.sides.map((_, i) => s.news.reduce((a, q) => a + (q.k === "sunk" && q.side === i ? q.names.length : 0), 0));
        for (const [i, x] of s.sides.entries()) { expect(x.crew.length).toBe(x.fleets.length); expect(x.orders).toEqual(x.fleets); expect(x.fleets.length, `war ${war} turn ${t} side ${i}`).toBeGreaterThanOrEqual(at[i] - sunk[i] - 1); }
      }
    }
    expect(more).toBeGreaterThan(200); expect(full).toBeGreaterThan(50);
  });
  test("nobody can take more fleets along than they have, or keep more than they can feed", () => {
    const c = Campaign.start(rngFrom(1), [["ann", "abe"], ["bob"]]);
    for (const i of [0, 1]) expect(c.escort(0, c.reach(0)[i])).toBe(true);
    expect(c.escort(0, c.reach(0)[0])).toBe(false);
    const x = c.state.sides[0]; x.fleets = Array(8).fill(-1); x.orders = [...x.fleets]; x.goods.energy = 0; turn(c, { ann: c.reach(0)[0] });
    expect(x.fleets.length).toBe(7);
  });
  test("a guard keeps a planet, learns from that, and as a veteran comes home when the planet is lost", () => {
    const c = start(), p = c.state.planets[0], b = c.state.sides[1]; p.owner = 1; b.fleets = b.orders = [0]; b.raids = 1;
    turn(c, { ann: 0, cat: 9, dan: 9 }, ["cat", "dan", "ann"]);
    expect([p.owner, p.shield, b.fleets]).toEqual([1, true, [0]]);
    b.orders = [0]; turn(c, { ann: 0, cat: 9, dan: 9 }, ["ann", "cat", "dan"]);
    expect([p.owner, b.fleets, b.crew[0].xp]).toEqual([0, [-1], 0]);
  });
  test("what you find on a planet helps, for as long as you hold it", () => {
    const c = rich(start()), p = c.state.planets[0], before = [c.gateCost(0), c.marketCost(0), c.ideaCost(0), c.income(0)]; p.owner = 0;
    expect((["fuel", "spice", "coral", "relic"] as const).map((f, i) => { p.find = f; return before[i] - [c.gateCost(0), c.marketCost(0), c.ideaCost(0), c.income(0)][i]; })).toEqual([2, 1, 3, -7]);
    c.state.sides[0].fleets = [-1, -1, -1]; p.find = ""; expect(c.upkeep(0)).toBe(1); p.find = "steel"; expect(c.upkeep(0)).toBe(0);
  });
  test("a war from before fleets had a place goes on", () => {
    const old = JSON.parse(JSON.stringify(start().state)); for (const x of old.sides) { x.fleets = 2; delete x.orders; } for (const p of old.planets) delete p.find; old.escorts = [];
    const c = new Campaign(rngFrom(1), old);
    expect(c.state.sides[0].fleets).toEqual([-1, -1]);
    turn(c, { ann: c.reach(0)[0] });
    expect(c.state.turn).toBe(2);
  });
  test("a wonder goes to whoever takes the planet", () => {
    const c = rich(start()); c.state.planets[0].owner = 1; c.state.planets[1].owner = 1;
    for (let i = 0; i < 3; i++) { rich(c); expect(c.raise(1, 0, "kettle")).toBe(true); }
    rich(c); expect(c.raise(1, 1, "kettle")).toBe(false); expect(c.raise(1, 0, "duck")).toBe(false);
    const before = c.income(0); turn(c, { ann: 0, cat: 9, dan: 9 });
    expect(c.income(0) - before).toBe(8); // The planet, the wonder, and the titles of builder and champion.
  });
  test("deals and the market never make or lose more than they say", () => {
    const c = rich(start(), 9);
    expect(c.give(0, 1, "energy", 4)).toBe(true); expect(c.give(0, 1, "energy", 6)).toBe(false); expect(c.give(0, 1, "energy", -3)).toBe(false);
    expect(c.trade(0, "minerals", "science", 3)).toBe(true); expect(c.trade(0, "minerals", "science")).toBe(false);
    expect([c.state.sides[0].goods, c.state.sides[1].goods.energy]).toEqual([{ energy: 5, minerals: 0, science: 12 }, 13]);
  });
  test("a ship helps a little, once a chapter", () => {
    const c = start();
    expect(c.shipGift(0, "energy", 99)).toBe(true); expect(c.shipGift(0, "energy", 1)).toBe(false);
    expect(c.state.sides[0].goods.energy).toBe(5);
  });
});

test("last place on the busiest planet writes a law, which stays, and at most two count", () => {
  const c = start({ chapters: 40 });
  for (let i = 0; i < 6; i++) {
    c.state.planets[0].dark = false; turn(c, { ann: 0, bob: 0, cat: 0 }, ["bob", "ann", "cat"]);
    if (c.state.phase === "twist") c.pickTwist(c.state.chooser, c.state.offer[0]);
    const card = c.state.cards[1];
    expect(c.state.writer).toBe("cat");
    expect(c.writeLaw("ann", card, "no")).toBe(false);
    expect(c.writeLaw("cat", card, "  My   law ")).toBe(true);
    expect(c.state.planets[0].laws.at(-1)).toEqual({ law: card, title: "My law", by: "cat" });
    expect(LAWS[card]).toBeDefined();
  }
  expect(c.state.planets[0].laws.length).toBe(2);
});

test("the war goes on with two thirds, or half after 20 minutes but not twice in a row", () => {
  const c = Campaign.start(rngFrom(1), Array.from({ length: 10 }, (_, i) => [`p${i}`])), here = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`);
  expect([c.needed(0), c.needed(20)]).toEqual([7, 5]);
  expect(c.resume(here(5), 3)).toBe(false); expect(c.resume(here(5), 20)).toBe(true);
  expect(c.state.sides.filter((s) => s.away).length).toBe(5);
  expect(c.resume(here(6), 60)).toBe(false); expect(c.resume(here(7), 0)).toBe(true);
});

test("of two people one is half: after 20 minutes the other can play on, but not twice in a row", () => {
  const c = Campaign.start(rngFrom(1), [["ann"], ["bob"], ["bot"]], {}, [""], {}, ["bot"]);
  expect([c.needed(0), c.needed(19), c.needed(20)]).toEqual([2, 2, 1]);
  expect(c.resume(["ann"], 19)).toBe(false); expect(c.resume(["ann"], 20)).toBe(true);
  expect([c.state.small, c.minimumActive, c.state.sides.map((s) => s.away)]).toEqual([true, 1, [false, true, false]]);
  expect(c.resume(["ann"], 600)).toBe(false); expect(c.resume(["ann", "bob"], 0)).toBe(true); expect(c.state.small).toBe(false);
  // With three people nobody goes on alone.
  expect([1, 2, 3, 4, 5].map((n) => quorum(n, 60, false))).toEqual([1, 1, 2, 2, 3]);
});

describe("the finale", () => {
  const war = (acts = 4) => { const c = start({ chapters: 1, acts }); while (c.state.phase === "choose") turn(c, { ann: c.reach(0)[0], bob: c.reach(1)[0] }); return Finale.from(rngFrom(2), c); };
  test("the most stars makes the Emperor, and the finale the other winner", () => {
    const { c, f } = playWar({ sides: 5, size: 2, seed: 3, rules: { chapters: 2 } }), s = c.state;
    expect(Math.max(...s.sides.map((x) => x.stars))).toBe(s.sides[s.emperor].stars);
    expect(s.standing).toBe(f.state.winner);
    if (!f.state.swept) expect(f.state.crowns[s.standing]).toBe(Math.max(...f.state.crowns));
  });
  test("every unit beats one other and loses to the third", () => {
    for (const [i, u] of UNIT_IDS.entries()) {
      const wins = UNIT_IDS.map((v) => { const f = war(), n = f.state.nodes[0]; n.owner = -1; n.building = ""; n.armies = { 0: { ...armyOf(), [u]: 20 }, 1: { ...armyOf(), [v]: 20 } }; for (let t = 0; t < 400; t++) f.tick(0.25); return sizeOf(n.armies[0]) > sizeOf(n.armies[1]); });
      expect(wins.filter(Boolean).length, `${u} ${i} ${wins}`).toBeGreaterThanOrEqual(1);
      expect(wins.every(Boolean)).toBe(false);
    }
  });
  test("a ship can't be entered or eaten, and always has somewhere to go", () => {
    const f = war(3), s = f.state, home = s.nodes.findIndex((n) => n.home && n.owner === 1), next = s.nodes[home].next[0];
    s.nodes[next].armies[0] = armyOf(20);
    expect(f.send(0, next, home)).toBe(false);
    while (s.phase !== "over") { f.tick(0.5); f.played([1, 0, 2, 3]); }
    for (const n of s.nodes.filter((x) => x.home)) { expect(n.gone).toBe(false); expect(n.next.length).toBeGreaterThan(0); }
    expect(s.nodes.filter((n) => !n.gone && !n.home).length).toBe(5);
    expect(s.act).toBe(3);
  });
});

test("the last turn of a chapter is a long game, and every short game comes along before one comes back", () => {
  const games = Array.from({ length: 17 }, (_, i) => `g${i}`), c = Campaign.start(rngFrom(3), people, { chapters: 3, turns: 6 }, games, {}, [], ["breach", "flare"]), s = c.state, seen: string[] = [], long: string[] = [];
  while (s.phase !== "finale") {
    if (s.phase === "twist") { c.pickTwist(s.chooser, s.offer[0]); continue; }
    people.flat().forEach((id, i) => c.choose(id, c.reach(c.sideOf(id))[i % 2] ?? c.reach(c.sideOf(id))[0]));
    c.bell();
    const kept = s.planets[s.host].game, game = c.big || kept;
    (c.big ? long : seen).push(game);
    c.countGame(game);
    const host = s.host, was = c.big;
    c.settle(Object.fromEntries(people.flat().map((id, i) => [id, i + 1])));
    if (was) expect(s.planets[host].game).toBe(kept);
  }
  expect(long).toEqual(["breach", "flare", "breach"]);
  expect(new Set(seen).size).toBe(seen.length);
});

describe("tactics without resources", () => {
  const play = (plan: Plan, order: string[], foe = -1, stars = 0) => { const c = start({ economy: false }); c.state.planets[9].owner = 0; expect(c.owned(0)).toEqual([9]); c.state.sides.forEach((x) => { x.stars = stars; }); expect(c.setPlan(0, plan, foe)).toBe(true); turn(c, { ann: 1, bob: 2, cat: 3, dan: 5 }, order); return c.state.sides.map((x) => x.stars); };
  const first = ["ann", "bob", "cat", "dan"], last = ["bob", "cat", "dan", "ann"];
  test("each pays in stars, and nobody ends below zero", () => {
    expect([play("boast", first)[0], play("boast", last)[0], play("boast", last, -1, 2)[0]]).toEqual([1, 0, 1.5]);
    expect([play("study", first)[0], play("study", last, -1, 2)[0]]).toEqual([1, 2]);
    expect([play("dayoff", first)[0], play("dayoff", last)[0]]).toEqual([1, 0.5]);
    expect([play("allin", first)[0], play("allin", first, -1, 2)[0]]).toEqual([0, 1.5]);
    expect(play("feud", ["bob", "ann", "cat", "dan"], 2).slice(0, 3)).toEqual([0.5, 0, 0]);
    expect(play("feud", last, 2, 2).slice(0, 3)).toEqual([1.5, 2, 2.5]);
  });
  test("all in pays for a planet taken from somebody", () => {
    const c = start({ economy: false }); c.state.planets[4].owner = 1; c.setPlan(0, "allin"); turn(c, { ann: 4, bob: 5, cat: 6, dan: 7 });
    expect([c.state.planets[4].owner, c.state.sides[0].stars]).toEqual([0, 1]);
  });
});

test("big games are spread over a chapter and end it", () => {
  const all = (often: number, turns = 6) => Array.from({ length: turns }, (_, i) => i + 1).filter((t) => bigTurn(t, turns, often));
  expect([all(0), all(1), all(2), all(3), all(6), all(9), all(2, 8)]).toEqual([[], [6], [3, 6], [2, 4, 6], [1, 2, 3, 4, 5, 6], [1, 2, 3, 4, 5, 6], [4, 8]]);
});
