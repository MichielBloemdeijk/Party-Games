import { describe, expect, it } from "vitest";
import { compare } from "../../../core/shared/fair.ts";
import { rngFrom } from "../../../core/shared/random.ts";
import { duelOf, takerOf, type RoundModes, type RoundOrder } from "../../../core/shared/round.ts";
import type { MatchResult } from "../../../core/shared/result.ts";
import { defaultContent, store } from "../library.ts";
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
  it("brings the TV to a round from the draw until the points", () => {
    const { sim, run } = party();
    sim.startMatch();
    expect(sim.tvCue()).toBe("break");
    for (const stage of ["draw", "play", "points"]) {
      run(60, () => sim.stage === stage);
      expect(sim.stage).toBe(stage);
      expect(sim.tvCue()).toBe(stage === "points" ? "break" : "round");
    }
  });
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
  it("gives only people tickets and keeps bots in the game and eligible for a law", () => {
    const { sim, seen, run, to, orders } = party({ bots: 3 });
    sim.startMatch(); run(5);
    expect(seen().votes).toEqual({});
    const bot = seen().here.find((id) => seen().guests[id].bot)!;
    expect(sim.order(bot, { k: "vote", n: 0 })).toBe(false);
    for (const id of ["ann", "bob"]) sim.order(id, { k: "vote", n: 1 });
    run(1.5);
    expect(seen()).toMatchObject({ stage: "draw", won: 1 });
    expect(seen().votes).toEqual({ ann: 1, bob: 1 });
    to("points"); to("vote");
    expect(seen().guests[seen().writer].bot).toBe(true);
    for (const id of ["ann", "bob"]) sim.order(id, { k: "vote", n: 2 });
    run(1.5);
    expect(seen()).toMatchObject({ stage: "draw", won: 2 });
    to("play");
    expect(orders[1].bots).toHaveLength(3);
    expect(orders[1].written?.[0]?.by).toBe(seen().writer);
  });
  it("waits for the last person's law even after all the tickets are in", () => {
    const wins = ["ann"], { sim, seen, to, run } = party({ wins, bots: 3 });
    sim.startMatch(); sim.tick(0);
    wins.push(...seen().here.filter((id) => seen().guests[id].bot), "bob");
    to("points");
    for (const id of ["ann", "bob"]) sim.order(id, { k: "go" });
    sim.tick(0);
    expect(seen()).toMatchObject({ stage: "vote", writer: "bob" });
    for (const id of ["ann", "bob"]) sim.order(id, { k: "vote", n: 0 });
    run(3);
    expect(sim.stage).toBe("vote");
    sim.order("bob", { k: "law", law: seen().cards[0] });
    run(1.5);
    expect(seen()).toMatchObject({ stage: "draw", won: 0 });
  });
  it("draws only from the split tickets or from all cards if everybody abstains", () => {
    const split = new Set<number>(), none = new Set<number>();
    for (let seed = 1; seed <= 30; seed++) {
      for (const abstain of [true, false]) {
        const { sim, seen, to } = party({ bots: 3, seed });
        sim.startMatch();
        if (!abstain) {
          sim.order("ann", { k: "vote", n: 1 });
          sim.order("ann", { k: "vote", n: 0 });
          sim.order("bob", { k: "vote", n: 2 });
        }
        to("draw");
        expect(seen().votes).toEqual(abstain ? {} : { ann: 0, bob: 2 });
        (abstain ? none : split).add(seen().won);
      }
    }
    expect(split).toEqual(new Set([0, 2]));
    expect(none).toEqual(new Set([0, 1, 2]));
  });
  it("removes a ticket when someone leaves before the draw and freezes the wheel once it starts", () => {
    const { sim, seen, to } = party({ people: ["ann", "bob", "cat"], bots: 1 });
    sim.startMatch();
    sim.order("ann", { k: "vote", n: 0 }); sim.order("bob", { k: "vote", n: 1 });
    sim.leaveMatch("ann"); sim.removePlayer("bob"); sim.tick(0);
    expect(seen().votes).toEqual({});
    expect(sim.order("ann", { k: "vote", n: 1 })).toBe(false);
    expect(sim.order("bob", { k: "vote", n: 1 })).toBe(false);
    sim.addPlayer("dan", "dan");
    expect(sim.order("dan", { k: "vote", n: 0 })).toBe(false);
    sim.enter("dan"); sim.tick(0);
    expect(seen().votes).toEqual({});
    expect(sim.order("dan", { k: "vote", n: 2 })).toBe(true);
    to("draw");
    expect(sim.order("cat", { k: "vote", n: 1 })).toBe(false);
    sim.removePlayer("dan"); sim.tick(0);
    expect(seen().votes).toEqual({ dan: 2 });
    expect(seen().won).toBe(2);
  });
  it("does not wait long for the last vote, and asks for the game while the wheel turns", () => {
    const { sim, orders, run } = party({ people: ["ann", "bob", "cat"] }); sim.startMatch(); run(1);
    sim.order("ann", { k: "vote", n: 0 }); run(5); expect(sim.stage).toBe("vote");
    sim.order("bob", { k: "vote", n: 0 }); expect(orders.length).toBe(0); run(defaultContent().world.main.hurry + 0.2); expect(sim.stage).toBe("draw");
    // Halfway the wheel at the latest, because the game still has to load.
    run(defaultContent().world.main.draw / 2 - 0.2); expect(sim.stage).toBe("draw"); expect(orders.length).toBe(1);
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
  it("counts a leaver once and reports when a late guest joined", () => {
    const { sim, run, to, results, seen } = party({ people: ["ann", "bob", "cat"], mode: "short", wins: ["ann", "bob", "cat"] });
    sim.startMatch();
    for (let i = 0; i < 3; i++) { to("points"); to("vote"); }
    sim.addPlayer("dan", "dan"); sim.enter("dan");
    to("points"); sim.removePlayer("ann");
    run(60, () => results.length > 0);
    const { players, left } = results[0];
    expect(left?.map((p) => p.id)).toEqual(["ann"]);
    expect(players.map((p) => p.id)).toEqual(["bob", "cat", "dan"]);
    expect(players.map((p) => p.place)).toEqual([1, 2, 3]);
    expect(players[0].came).toBe(0);
    expect(players[2].came).toBeGreaterThan(0.5);
    expect(seen().order).toEqual(players.map((p) => p.id));
    expect(sim.state.winner).toBe("bob wins the party!");
    sim.addPlayer("ann", "ann"); sim.enter("ann"); sim.tick(0);
    expect(seen().order).toEqual(["bob", "cat", "dan"]);
  });
  it("gives somebody new the place of a bot, or as many points as the last one has", () => {
    const { sim, to, seen } = party({ bots: 1, wins: ["ann", "bob"] }); sim.startMatch(); to("points");
    sim.addPlayer("cat", "cat"); sim.enter("cat"); sim.tick(0);
    expect(Object.keys(seen().guests).sort()).toEqual(["ann", "bob", "cat"]); expect(seen().guests.cat.points).toBe(6);
    sim.addPlayer("dan", "dan"); sim.enter("dan"); sim.tick(0);
    expect(seen().guests.dan.points).toBe(6);
  });
  it("credits the bot's last round to its replacement even if the result is still on the way", () => {
    const { sim, to, seen, orders, run } = party({ people: ["ann"], bots: 1 });
    sim.startMatch(); to("draw");
    run(8, () => !!seen().invited.length);
    sim.addPlayer("bob", "bob"); sim.enter("bob");
    to("points");
    expect(seen().guests.ann).toMatchObject({ place: 1, gain: 10 });
    expect(seen().guests.bob).toMatchObject({ place: 2, gain: 8 });
    to("play");
    expect(orders[1].people.map((p) => p.id)).toEqual(["ann", "bob"]);
    expect(orders[1].bots).toEqual([]);
  });
  it("preserves a shared win if a bot gives up its seat before the points arrive", () => {
    const { sim, to, seen, run } = party({ people: ["ann"], bots: 1, came: () => ({ place: 1 }) });
    sim.startMatch();
    // The result is already queued but the points have not been handed out yet.
    run(40, () => sim.stage === "play");
    sim.addPlayer("bob", "bob"); sim.enter("bob");
    to("points");
    for (const g of Object.values(seen().guests)) expect(g).toMatchObject({ gain: 9, won: 1 });
  });
  it("shows who sat out and lets them come back to a game they were invited to", () => {
    const { sim, to, seen, run } = party();
    sim.startMatch(); to("draw");
    run(8, () => !!seen().invited.length);
    expect(seen().invited).toEqual(["ann", "bob"]);
    sim.leaveMatch("bob"); sim.tick(0);
    expect(seen().here).toEqual(["ann"]);
    expect(seen().invited).toEqual(["ann"]);
    sim.enter("bob"); sim.tick(0);
    expect(seen().invited).toEqual(["ann", "bob"]);
  });
  it("returns to the lobby if everybody sits out before the prizes", () => {
    const { sim, to, run } = party();
    sim.content.modes.evening.rounds = 1;
    sim.startMatch(); to("points");
    sim.leaveMatch("ann"); sim.leaveMatch("bob"); run(20);
    expect(sim.state.phase).toBe("lobby");
    expect(sim.state.party).toBe("");
  });
  it("starts over with a fresh vote, scores and the requested number of bots", () => {
    const { sim, to, seen } = party();
    sim.startMatch(); to("points");
    sim.setBots(2); sim.startMatch(); sim.tick(0);
    expect(seen()).toMatchObject({ round: 1, stage: "vote", votes: {}, trip: null });
    expect(seen().here).toHaveLength(4);
    for (const g of Object.values(seen().guests)) expect(g).toMatchObject({ points: 0, won: 0, gain: 0 });
  });
  it("sends the comeback bonus to a guest who joined after the spin but before the invitation", () => {
    const { sim, to, seen, orders } = party({ bots: 4 });
    sim.startMatch(); to("points"); to("draw");
    expect(seen().guests[seen().boost!.id].bot).toBe(true);
    sim.addPlayer("cat", "cat"); sim.enter("cat");
    to("points");
    expect(orders[1].stake?.multipliers).toEqual({ cat: 1.5 });
    expect(seen().guests.cat.gain).toBe(9);
  });
  it("waits for somebody to come back instead of opening a round nobody can enter", () => {
    const { sim, to, run, orders } = party();
    sim.startMatch(); to("draw");
    sim.leaveMatch("ann"); sim.leaveMatch("bob"); run(30);
    expect(orders).toHaveLength(0);
    sim.enter("ann"); sim.enter("bob"); to("points");
    expect(orders[0].people.map((p) => p.id)).toEqual(["ann", "bob"]);
  });
  it("keeps colours distinct when somebody comes back after a new guest joined", () => {
    const { sim, to, orders } = party();
    sim.startMatch(); sim.removePlayer("ann");
    sim.addPlayer("cat", "cat"); sim.enter("cat");
    sim.addPlayer("ann", "ann"); to("play");
    const invited = orders[0].people;
    expect(new Set(invited.map((p) => p.color)).size).toBe(3);
    for (const p of invited) expect(sim.state.players.get(p.id)?.color).toBe(p.color);
  });
  it("keeps every colour in use exactly once when replacing a bot in a full party", () => {
    const { sim, to, seen } = party({ people: ["ann", "bob", "cat", "dan"], bots: 8 });
    sim.startMatch(); to("points");
    const taken = Object.values(seen().guests).find((g) => g.bot)!.color;
    sim.addPlayer("late", "late"); sim.setProfile("late", { color: taken }); sim.enter("late"); sim.tick(0);
    const guests = Object.entries(seen().guests);
    expect(guests.map(([, g]) => g.color).sort((a, b) => a - b)).toEqual(Array.from({ length: 12 }, (_, i) => i));
    for (const [id, g] of guests) expect(sim.state.players.get(id)?.color).toBe(g.color);
  });
  it("does not award wins when everybody scored nothing", () => {
    const { sim, to, seen } = party({ came: () => ({ place: 1, none: true }) });
    sim.startMatch(); to("points");
    for (const g of Object.values(seen().guests)) expect(g).toMatchObject({ gain: 0, won: 0, place: 0 });
  });
  it("lets luck decide when no other game is running", () => {
    const sim = new PartySim({ rng: rngFrom(3) }), results: MatchResult[] = []; sim.onResult = (r) => results.push(r);
    sim.setBots(4); sim.startMatch();
    for (let i = 0; i < 20 * 900 && !results.length; i++) sim.tick(0.05);
    expect(results[0].players.length).toBe(4);
  });
});
describe("coming back", () => {
  const many = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`);
  it("gives whoever is last double points in the next round, half of that in a smaller group and nothing in a small one", () => {
    for (const [n, times] of [[8, 2], [7, 1.5], [6, 1.5], [5, 1]] as const) {
      const people = many(n), { sim, to, seen } = party({ people, wins: people }); sim.startMatch(); sim.tick(0);
      expect(seen().boost).toBeNull();
      to("points"); to("vote");
      const last = people.at(-1)!, before = seen().guests[last].points;
      expect(seen().boost).toEqual(times > 1 ? { id: last, times } : null);
      to("points");
      expect(seen().guests[last].points - before).toBe(Math.round(worth("10,8,6,5,4,3,2,1", n) * times));
      expect(seen().guests.p0.gain).toBe(10);
    }
  });
  it("shows a comeback in the round and pays it in the standings", () => {
    const people = many(8), wins = [...people], { sim, orders, to, seen } = party({ people, wins });
    sim.startMatch(); to("points"); to("vote");
    wins.unshift(wins.pop()!);
    to("points");
    const goals = orders[1].stake!.goals!, order = wins.map((id, i) => ({ id, place: i + 1 }));
    expect(duelOf(goals.p7, "p7", order).won).toBe(true);
    expect(duelOf(goals.p0, "p0", order)).toMatchObject({ won: false, foe: "p7" });
    expect(seen().guests.p7.gain).toBe(20);
    expect(seen().order[0]).toBe("p7");
  });
  it("applies the comeback on top of the final and splits ties first", () => {
    const people = many(8), wins = [...people];
    const { sim, to, seen } = party({ people, wins, came: (i) => ({ place: i === 1 ? 1 : i + 1 }) });
    sim.content.modes.evening.rounds = 2;
    sim.startMatch(); to("points"); to("vote");
    wins.unshift(wins.pop()!);
    expect(seen().times).toBe(2);
    to("points");
    expect(seen().guests.p7.gain).toBe(36);
    expect(seen().guests.p0.gain).toBe(18);
  });
  it("lets somebody who is behind come back now and then, while the best still wins most parties", () => {
    // Two who are good, four in the middle and two beginners. How well somebody does in a round is that and luck.
    const people = many(8), skill = [0.6, 0.6, 0, 0, 0, 0, -0.6, -0.6], parties = 200, rng = rngFrom(5), bell = () => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
    const outcome = (behind: number) => {
      const content = defaultContent(); Object.assign(content.world.main, { behind, vote: 3, draw: 4, points: 3 });
      let back = 0, good = 0;
      for (let i = 0; i < parties; i++) {
        let order: RoundOrder | null = null, half = "", done: MatchResult | null = null;
        const sim = new PartySim({ content, rng, rounds: MODES, ask: (o) => { order = o; } }); sim.onResult = (r) => { done = r; }; sim.setBots(0);
        for (const p of people) sim.addPlayer(p, p);
        sim.startMatch();
        for (let t = 0; t < 9999 && !done; t++) {
          sim.tick(0.25);
          if (order) { const o: RoundOrder = order, at = new Map(people.map((p, k) => [p, skill[k] + bell()])); order = null; sim.onRound({ id: o.id, room: "r" }); sim.onRound({ id: o.id, players: [...people].sort((a, b) => at.get(b)! - at.get(a)!).map((id, k) => ({ id, name: id, bot: false, team: 0, place: k + 1, score: 0, wins: 0, falls: 0 })) }); }
          if (!half && sim.round === 5) half = sim.ranking.at(-1)!;
        }
        const places = done!.players.map((p) => p.id); if (places.indexOf(half) < 3) back++; if (people.indexOf(places[0]) < 2) good++;
      }
      return { back: back / parties, good: good / parties };
    };
    const without = outcome(0), now = outcome(1);
    expect(now.back).toBeGreaterThan(without.back + 0.04); expect(now.back).toBeGreaterThan(0.08); expect(now.back).toBeLessThan(0.25);
    expect(now.good).toBeGreaterThan(0.6);
  });
});
it("offers Cheers by default and respects the games a host left out", () => {
  const rounds: Record<string, RoundModes> = { minigames: { cheers: mode("Cheers", []), rocket: mode("Rocket", []) }, ship: { scrap: mode("Scrapyard", [], 170), race: mode("Race", [], 170) } };
  const offered = (skip?: string) => {
    const content = defaultContent(), all = new Set<string>(); if (skip !== undefined) content.world.main.skip = skip;
    const sim = new PartySim({ content, rng: rngFrom(2), rounds }); sim.setBots(3); sim.setMode("night"); sim.startMatch();
    for (let i = 0; i < 20 * 900; i++) { sim.tick(0.05); for (const g of sim.options) all.add(g); }
    return [...all].sort();
  };
  expect(offered()).toEqual(["minigames/cheers", "minigames/rocket", "ship/race"]);
  expect(offered("minigames/cheers, ship/scrap")).toEqual(["minigames/rocket", "ship/race"]);
  expect(offered("")).toEqual(["minigames/cheers", "minigames/rocket", "ship/race", "ship/scrap"]);
});
it("knows what a place is worth", () => { expect([1, 2, 3, 9].map((p) => worth("10,8,1", p))).toEqual([10, 8, 1, 1]); expect(worth("", 1)).toBe(0); });

it("waiting shorter or longer does not keep a party off the leaderboards, more points for the last round does", () => {
  const c = store.defaultContent(), odd = () => compare(store, store.defaultContent(), c, Object.keys(c.modes)[0]).odd.map((o) => o.key);
  Object.assign(c.world.main, { vote: 3, draw: 30, points: 120 });
  expect(odd()).toEqual([]);
  c.world.main.final = 5;
  expect(odd()).toEqual(["final"]);
});
it("shares the points of a shared place, and pays nothing for nothing", () => {
  const { sim, orders, to, seen } = party({ people: ["ann", "bob", "cat", "dan"], wins: ["ann", "bob", "cat", "dan"], came: (i) => (i < 2 ? { place: 1 } : { place: 3, none: true }) }); sim.startMatch(); to("points");
  const g = seen().guests, { pays } = orders[0].stake!;
  expect([g.ann.gain, g.bob.gain, g.cat.gain, g.dan.gain]).toEqual([Math.round((pays![0] + pays![1]) / 2), Math.round((pays![0] + pays![1]) / 2), 0, 0]);
});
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
