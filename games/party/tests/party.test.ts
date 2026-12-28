import { describe, expect, it } from "vitest";
import { duelOf } from "../../../core/shared/round.ts";
import { rngFrom } from "../../../core/shared/random.ts";
import { takerOf, type RoundModes, type RoundOrder } from "../../../core/shared/round.ts";
import type { MatchResult } from "../../../core/shared/result.ts";
import { defaultContent } from "../library.ts";
import type { Seen } from "../schema.ts";
import { PartySim } from "../sim.ts";
import { worth } from "../spec.ts";

const mode = (name: string, laws: string[], big?: number) => ({ name, laws, big });
const MODES: Record<string, RoundModes> = {
  a: { one: mode("One", ["dark", "tiny", "bob"]), two: mode("Two", ["dark", "tiny", "bob"]), three: mode("Three", ["dark", "tiny", "bob", "loud"]) },
  b: { four: mode("Four", ["dark"]), five: mode("Five", ["dark", "tiny", "huge", "bob"]), long: mode("Long", [], 300) },
};
/** A party in which other games answer as they should: the first of `wins` that takes part comes first, and so on. */
function party(o: { people?: string[]; bots?: number; mode?: string; level?: string; wins?: string[]; seed?: number; came?: (i: number) => { place: number; none?: boolean } } = {}) {
  const orders: RoundOrder[] = [], results: MatchResult[] = [], late: (() => void)[] = [], { people = ["ann", "bob"], wins = ["ann"] } = o;
  const sim = new PartySim({ content: defaultContent(), rng: rngFrom(o.seed ?? 1), rounds: MODES, ask: (order) => {
    orders.push(order);
    late.push(() => {
      sim.onRound({ id: order.id, room: "r1" });
      const all = [...order.people, ...order.bots].sort((x, y) => (wins.indexOf(x.id) + 1 || 99) - (wins.indexOf(y.id) + 1 || 99));
      late.push(() => sim.onRound({ id: order.id, players: all.map((p, i) => ({ id: p.id, name: p.name, bot: false, team: 0, place: i + 1, score: 0, wins: 0, falls: 0, ...o.came?.(i) })) }));
    });
  } });
  sim.onResult = (r) => results.push(r);
  sim.setBots(o.bots ?? 0);
  for (const p of people) { sim.addPlayer(p, p); sim.setProfile(p, { name: p }); }
  if (o.mode) sim.setMode(o.mode);
  if (o.level) sim.setLevel(o.level);
  const seen = () => JSON.parse(sim.state.party) as Seen;
  const run = (seconds: number, until: () => boolean = () => false) => { for (let i = 0; i < seconds * 20 && !until(); i++) { sim.tick(0.05); if (i % 20 === 19) late.shift()?.(); } };
  const to = (stage: string) => { run(300, () => sim.stage === stage); expect(sim.stage).toBe(stage); sim.tick(0); };
  return { sim, orders, results, seen, run, to };
}

describe("a party", () => {
  it("plays all its rounds, counts the last one double and names the best", () => {
    const { sim, orders, results, run } = party({ people: ["ann", "bob", "cat"], mode: "short", wins: ["bob", "cat", "ann"] });
    sim.startMatch();
    run(2000, () => results.length > 0);
    expect(orders.length).toBe(4);
    expect(results[0].players.map((p) => [p.name, p.place, p.score, p.wins])).toEqual([["bob", 1, 50, 4], ["cat", 2, 40, 0], ["ann", 3, 30, 0]]);
    expect(sim.state.winner).toBe("bob wins the party!");
  });
  it("never offers the game of the round before, and gives every game a turn", () => {
    const { sim, orders, results, run } = party({ mode: "night", bots: 2 });
    sim.startMatch();
    run(6000, () => results.length > 0);
    const games = orders.map((o) => `${o.game}/${o.mode}`);
    expect(games.length).toBe(20);
    games.forEach((g, i) => { if (i) expect(g).not.toBe(games[i - 1]); });
    expect(new Set(games).size).toBe(6);
  });
  it("only plays the kind of games that was asked for", () => {
    for (const [level, big] of [["short", false], ["long", true]] as const) {
      const { sim, orders, results, run } = party({ level, mode: "short" });
      sim.startMatch(); run(2500, () => results.length > 0);
      expect(orders.every((o) => (o.mode === "long") === big)).toBe(true);
    }
  });
  it("draws one of the votes, so what everybody wants always wins", () => {
    for (let seed = 1; seed < 12; seed++) {
      const { sim, to, seen } = party({ seed }); sim.startMatch();
      expect([sim.order("ann", { k: "vote", n: 1 }), sim.order("bob", { k: "vote", n: 1 }), sim.order("bob", { k: "vote", n: 9 })]).toEqual([true, true, false]);
      to("draw");
      expect(seen().won).toBe(1);
    }
  });
  it("goes on as soon as everybody has voted, and also when nobody does", () => {
    const { sim, run, to } = party(); sim.startMatch();
    sim.order("ann", { k: "vote", n: 0 }); run(3); expect(sim.stage).toBe("vote");
    sim.order("bob", { k: "vote", n: 0 }); run(2); expect(sim.stage).toBe("draw");
    to("vote"); to("draw");
  });
  it("lets whoever is last choose a law, from the second round on", () => {
    const { sim, orders, to, seen } = party({ wins: ["ann", "bob"] }); sim.startMatch(); sim.tick(0);
    expect(seen().writer).toBe("");
    to("points"); to("vote");
    const { writer, cards } = seen();
    expect(writer).toBe("bob"); expect(cards.length).toBeGreaterThan(0);
    expect(sim.order("ann", { k: "law", law: cards[0] })).toBe(false);
    expect(sim.order("bob", { k: "law", law: cards[0] })).toBe(true);
    to("play");
    expect(orders[1].laws).toEqual([cards[0]]);
    expect(orders[1].written![0]).toMatchObject({ law: cards[0], by: "bob", name: "bob" });
  });
  it("says what every round is about", () => {
    const { sim, orders, to } = party({ wins: ["ann", "bob"] }); sim.startMatch(); to("play"); to("vote"); to("play");
    expect(orders[0].stake).toMatchObject({ spoils: "+10 points", about: "The winner gets 10 points" });
    expect(orders[0].stake!.goals).toBeUndefined();
    expect(orders[1].stake!.about).toMatch(/^ann leads/);
    const { ann, bob } = orders[1].stake!.goals!;
    expect([ann.title, ann.foes, bob.title, bob.foes]).toEqual(["Keep the lead!", ["bob"], expect.stringMatching(/Take the lead!|Pass ann!/), ["ann"]]);
    // What it says at the end is what the points say a moment later.
    expect(duelOf(bob, "bob", [{ id: "bob", place: 1 }, { id: "ann", place: 2 }]).won).toBe(bob.behind!.ann < bob.pays![0] - bob.pays![1]);
  });
  it("keeps the points of somebody who leaves and comes back", () => {
    const { sim, to, seen } = party({ people: ["ann", "bob", "cat"] }); sim.startMatch();
    to("points"); sim.removePlayer("ann"); sim.tick(0);
    expect(seen().here).not.toContain("ann"); expect(seen().order[0]).toBe("ann");
    to("vote"); sim.addPlayer("ann", "ann"); sim.tick(0);
    expect(seen().here).toContain("ann"); expect(seen().guests.ann.points).toBe(10);
  });
  it("gives somebody new the place of a bot, or as many points as the last one has", () => {
    const { sim, to, seen } = party({ bots: 1, wins: ["ann", "bob"] }); sim.startMatch(); to("points");
    sim.addPlayer("cat", "cat"); sim.enter("cat"); sim.tick(0);
    expect(Object.keys(seen().guests).sort()).toEqual(["ann", "bob", "cat"]); expect(seen().guests.cat.points).toBe(6);
    sim.addPlayer("dan", "dan"); sim.enter("dan"); sim.tick(0);
    expect(seen().guests.dan.points).toBe(6);
  });
  it("lets luck decide when no other game is running", () => {
    const sim = new PartySim({ rng: rngFrom(3) }), results: MatchResult[] = []; sim.onResult = (r) => results.push(r);
    sim.setBots(4); sim.startMatch();
    for (let i = 0; i < 20 * 900 && !results.length; i++) sim.tick(0.05);
    expect(results[0].players.length).toBe(4);
  });
});
it("shares the points of a shared place, and pays nothing for nothing", () => {
  const { sim, orders, to, seen } = party({ people: ["ann", "bob", "cat", "dan"], wins: ["ann", "bob", "cat", "dan"], came: (i) => (i < 2 ? { place: 1 } : { place: 3, none: true }) }); sim.startMatch(); to("points");
  const g = seen().guests, { pays } = orders[0].stake!;
  expect([g.ann.gain, g.bob.gain, g.cat.gain, g.dan.gain]).toEqual([Math.round((pays![0] + pays![1]) / 2), Math.round((pays![0] + pays![1]) / 2), 0, 0]);
});
it("knows what a place is worth", () => { expect([1, 2, 3, 9].map((p) => worth("10,8,1", p))).toEqual([10, 8, 1, 1]); expect(worth("", 1)).toBe(0); });
it("knows who gets what a round is about", () => {
  const row = (...ids: string[]) => ids.map((id, i) => ({ id, place: i + 1 })), all = { title: "Battle", prize: "takes it" }, some = { ...all, wants: ["bob", "cat"], holder: "ann", keeps: "keeps it" };
  expect(takerOf(all, row("ann", "bob"))).toEqual({ id: "ann", kept: false });
  expect(takerOf(some, row("dan", "cat", "ann", "bob"))).toEqual({ id: "cat", kept: false });
  expect(takerOf(some, row("ann", "cat"))).toEqual({ id: "ann", kept: true });
  expect(takerOf({ ...some, top: 1 }, row("dan", "cat", "ann"))).toEqual({ id: "ann", kept: true });
  expect(takerOf({ ...some, ahead: { bob: 2.5 } }, row("dan", "cat", "bob", "ann"))).toEqual({ id: "bob", kept: false });
  expect(takerOf({ ...some, ahead: { bob: 1 } }, row("dan", "cat", "bob", "ann"))).toBeNull();
  expect(takerOf(all, [])).toBeNull();
});
