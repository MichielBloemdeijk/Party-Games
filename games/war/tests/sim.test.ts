import { expect, test } from "vitest";
import { compare } from "../../../core/shared/fair.ts";
import { rngFrom } from "../../../core/shared/random.ts";
import type { MatchResult } from "../../../core/shared/result.ts";
import { goalWords, type RoundModes, type RoundOrder } from "../../../core/shared/round.ts";
import { roundRanks } from "../../../core/shared/trip.ts";
import { atTheBell, preview } from "../client/preview.ts";
import { canWaitAboard, finishedTurn, planetResult, readyCount } from "../client/recap.ts";
import { Campaign } from "../campaign.ts";
import { store } from "../library.ts";
import { autoOrder } from "../port.ts";
import type { Fx, Seen } from "../schema.ts";
import { WarSim } from "../sim.ts";
import { planetName } from "../spec.ts";
import { prizes } from "../story.ts";

const ROUNDS: Record<string, RoundModes> = { one: { race: { name: "Race", laws: ["tiny", "huge", "coffee"], levels: ["a", "b"] } }, two: { duel: { name: "Duel", laws: ["tiny", "dark", "rink"] }, more: { name: "More", laws: ["tiny", "huge", "wrong"] } } };
/** A war with people who play by themselves, and a place where the other games would be. */
function start(names: string[], o: { mode?: string; level?: string; bots?: number; seed?: number; rounds?: "play" | "silent" | "none"; say?: (sim: WarSim, id: string, what: { k: string; ranking: string[] }) => void } = {}) {
  const rng = rngFrom(o.seed ?? 3), asked: RoundOrder[] = [], fx: Fx[] = [], results: MatchResult[] = [];
  const sim: WarSim = new WarSim({ rng, rounds: ROUNDS, say: o.say && ((to, id, what) => { expect(to).toBe("ship"); if ((what as { k: string }).k === "chapter") o.say!(sim, id, what as never); }), emit: (f) => fx.push(f), ask: o.rounds === "none" ? undefined : (r) => { asked.push(r); if (o.rounds === "silent") return; sim.onRound({ id: r.id, room: `room-${r.id}` }); } });
  sim.onResult = (r) => results.push(r);
  sim.setBots(o.bots ?? 0);
  for (const n of names) sim.addPlayer(n, n);
  sim.setMode(o.mode ?? "short"); sim.setLevel(o.level ?? "alone");
  const seen = () => JSON.parse(sim.state.war) as Seen;
  /** Runs for a while. Rounds take three seconds here. */
  const run = (seconds: number, until?: () => boolean, auto = names) => {
    let next = 0, done = "", at = 0;
    for (let t = 0; t < seconds; t += 0.05) {
      if (until?.()) return t;
      if (t >= next) { next = t + 0.5; for (const id of auto) if (sim.state.players.get(id)?.inGame) { const x = autoOrder(sim, id, rng); if (x) sim.order(id, x); } }
      const r = asked.at(-1);
      if (r && r.id !== done) { at += 0.05; if (at > 9) { at = 0; done = r.id; if (o.rounds !== "silent") sim.onRound({ id: r.id, players: [...r.people, ...r.bots].map((p) => ({ p, v: rng() })).sort((a, b) => a.v - b.v).map(({ p }, i) => ({ id: p.id, name: p.name, bot: false, team: 0, place: i + 1, score: 0, wins: 0, falls: 0 })) }); } }
      sim.tick(0.05);
    }
    return seconds;
  };
  return { sim, asked, fx, results, seen, run };
}

test("a law cannot crowd the last unplayed game out of the rotation", () => {
  const w = start(["ann", "bob", "cat"], { mode: "every" });
  w.sim.startMatch();
  w.run(.5, undefined, []);
  const war = w.sim.war!, s = war.state, planet = s.planets[0];
  // Only Duel is left after More. Race supports both laws, but has already run.
  war.countGame("one/race");
  planet.game = "two/more";
  planet.laws = [{ law: "tiny", by: "bob", title: "Small" }, { law: "huge", by: "cat", title: "Giants" }];
  s.choices = { ann: 0, bob: 0, cat: 0 };
  w.run(180, () => w.sim.stage === "result", []);
  expect(w.asked[0].mode).toBe("more");
  expect(planet.game).toBe("two/duel");
  expect(planet.laws.map((l) => l.law)).toEqual(["tiny", "huge"]);
  expect(w.seen().war.planets[0].laws.map((l) => l.title)).toEqual(["Small"]);
  w.run(100, () => w.sim.stage === "choose", []);
  s.choices = { ann: 0, bob: 0, cat: 0 };
  w.run(180, () => w.asked.length === 2, []);
  expect(w.asked[1].mode).toBe("duel");
  // The new law replaces the oldest one. Giants is still saved but sits this game out.
  expect(planet.laws[0].law).toBe("huge");
  expect(w.asked[1].laws).toEqual([planet.laws[1].law]);
  expect(w.asked[1].written?.map((l) => l.law)).toEqual(w.asked[1].laws);
});

test("the night recap keeps a broken pact through a mid-war save and restore", () => {
  const ids = ["ann", "bob", "cat"], w = start(ids);
  w.sim.startMatch();
  w.run(.5, undefined, []);
  const war = w.sim.war!, s = war.state, by = war.sideOf("ann"), against = war.sideOf("bob");
  s.twists = ["pacts"];
  s.sides[by].stars = 1;
  s.planets[0].owner = against;
  expect(war.makePact(by, against)).toBe(true);
  s.choices = { ann: 0, bob: 0, cat: 1 };
  w.run(180, () => w.sim.stage === "result", []);
  expect(w.sim.stage).toBe("result");
  const next = start(ids);
  next.sim.restore(w.sim.unsaved());
  next.run(3600, () => next.results.length > 0);
  expect(next.results[0].betrayals).toEqual([{ by: ["ann"], against: ["bob"], cost: 1 }]);
});

test("results belong to the turn just played, including both chapter endings", () => {
  const w = start(["ann", "bob", "cat"]);
  w.sim.startMatch();
  const turns: number[][] = [];
  let previous = "";
  w.run(3600, () => {
    if (w.sim.stage === "finale") return true;
    if (w.sim.stage !== "result" || previous === w.sim.state.war) return false;
    previous = w.sim.state.war;
    const s = w.seen();
    if (s.stage !== "result" || !s.last) return false;
    const { chapter, turn } = finishedTurn(s);
    if (turns.at(-1)?.[0] !== chapter || turns.at(-1)?.[1] !== turn) turns.push([chapter, turn]);
    const side = w.sim.war!.sideOf("ann"), i = s.last.choices.ann;
    const name = (k: number) => k === side ? "You" : s.war.sides[k].people[0];
    const outcome = planetResult(s, "ann", side, name);
    expect(outcome).toContain(planetName(i));
    expect(outcome.startsWith(name(s.war.planets[i].owner))).toBe(true);
    expect(planetResult(s, "late", -1, name)).toBe("");
    return false;
  });
  expect(turns).toEqual(Array.from({ length: 12 }, (_, i) => [1 + Math.floor(i / 6), 1 + i % 6]));
});

test("only people still here count as ready", () => {
  const w = start(["ann", "bob"], { bots: 1 });
  w.sim.startMatch();
  w.run(0.25);
  const s = w.seen();
  const bot = s.here.find((id) => s.people[id].bot)!;
  expect(bot).toBeDefined();
  expect(readyCount({ ...s, go: ["ann", "bob", bot], here: ["ann", bot] })).toBe(1);
});

test.each([["short", "alone", 4, 0], ["short", "alone", 2, 3], ["evening", "pairs", 5, 1], ["evening", "alone", 12, 0], ["short", "pairs", 1, 0]] as const)("a whole %s war, %s, with %i people and %i bots, reaches two winners", (mode, level, people, bots) => {
  const w = start(Array.from({ length: people }, (_, i) => `p${i}`), { mode, level, bots });
  w.sim.startMatch();
  w.run(6 * 3600, () => w.results.length > 0);
  const [r] = w.results, won = r.players.filter((p) => p.place === 1), everybody = r.players.length;
  expect(everybody).toBeGreaterThanOrEqual(Math.max(3, people + bots));
  expect(r.allies).toHaveLength(level === "pairs" ? everybody / 2 : 0);
  for (const round of w.asked) for (const p of round.people) {
    expect(p.mates ?? []).toEqual(r.allies?.find((g) => g.includes(p.id))?.filter((id) => id !== p.id) ?? []);
  }
  expect(won.length).toBeGreaterThanOrEqual(level === "pairs" ? 2 : 1);
  expect(won.length).toBeLessThanOrEqual(level === "pairs" ? 4 : 2);
  const front = w.sim.front!.state;
  expect(front.acts).toBe(mode === "short" ? 3 : 4);
  if (front.act < front.acts) expect(front.swept).toBe(true);
  expect(w.asked.length).toBe((mode === "short" ? 2 : 4) * 6 + front.act - 1);
  // Only laws that do something in that game.
  for (const o of w.asked) for (const l of o.laws) expect(ROUNDS[o.game][o.mode].laws).toContain(l);
  expect(w.asked.some((o) => o.laws.length)).toBe(true);
  for (const o of w.asked) expect(o.people.length + o.bots.length).toBe(everybody);
  expect(w.sim.state.phase).toBe("results");
  // The prizes and graphs stay until the host starts something new.
  w.run(40);
  expect([w.sim.state.phase, w.seen().stage]).toEqual(["results", "over"]);
  const s = w.seen().story!, sides = w.sim.war!.state.sides, who = r.players.map((p) => p.id);
  expect([...s.ids].sort()).toEqual([...who].sort());
  expect(s.games.length).toBe(w.asked.length);
  expect(s.planets.length).toBe(s.games.filter((g) => g.turn).length + 1);
  for (const [i, x] of sides.entries()) expect(s.stars.at(-1)![i]).toBeCloseTo(x.stars, 0);
  expect(s.crowns.length).toBeGreaterThan(10);
  const given = prizes(s, who, () => 0, (g) => g);
  for (const id of who) expect(given.filter((p) => p.id === id).length).toBeGreaterThanOrEqual(1);
  expect(new Set(given.filter((p) => p.icon !== "🎖️").map((p) => p.title)).size).toBe(given.filter((p) => p.icon !== "🎖️").length);
  // Also after a restart of the server, and that does not count as another war.
  const b = start([], {}); b.sim.restore(JSON.parse(JSON.stringify({ now: (w.sim as any).snapshot() })));
  b.run(5);
  expect([b.sim.state.phase, b.seen().stage, b.results.length]).toEqual(["results", "over", 0]);
  expect(b.seen().story).toEqual(s);
  w.sim.toLobby();
  expect([w.sim.state.phase, w.sim.war]).toEqual(["lobby", null]);
}, 60_000);

test("a war that goes on skips a long game that is hidden by now", () => {
  const w = start(["ann", "bob", "cat"], {}); w.sim.startMatch(); w.run(5);
  const saved = JSON.parse(JSON.stringify(w.sim.unsaved()));
  saved.now.war.bigs = ["gone/dash", "one/race"];
  const b = start([], {}); b.sim.restore(saved);
  expect(b.sim.war!.state.bigs).toEqual(["one/race"]);
});

test("after every step it can go on somewhere else, with everybody and everything", () => {
  const a = start(["ann", "bob", "cat"], { mode: "evening", bots: 1 });
  a.sim.startMatch();
  let steps = 0;
  a.run(900, () => {
    const saved = a.sim.unsaved(); if (!saved) return false;
    const b = start([], {}); b.sim.restore(JSON.parse(JSON.stringify(saved)));
    if (!a.sim.war) return false;
    steps++;
    expect(b.sim.war!.state).toEqual(a.sim.war.state);
    expect(b.sim.stage).toBe(a.sim.stage === "play" ? "bell" : a.sim.stage);
    // Ann comes back as herself, somebody else watches or takes the place of the bot.
    const p = b.sim.addPlayer("ann", "whatever");
    expect([p.name, p.inGame, p.color]).toEqual(["ann", true, a.sim.people.ann.color]);
    return steps > 60;
  });
  expect(steps).toBeGreaterThan(60);
});

test("a phone that loses the connection for a moment does not lose its turn", () => {
  const { sim, run } = start(["ann"], { mode: "evening", bots: 3 }), left = () => (sim as unknown as { left: number }).left;
  sim.startMatch();
  run(6, undefined, []);
  expect([sim.stage, left() > sim.rules.bell]).toEqual(["choose", true]);
  sim.removePlayer("ann");
  run(3, undefined, []);
  expect([sim.stage, left() > sim.rules.bell]).toEqual(["choose", true]);
  sim.addPlayer("ann", "ann");
  run(20, undefined, []);
  expect([sim.stage, left() > sim.rules.bell, "ann" in sim.war!.state.choices]).toEqual(["choose", true, false]);
});

test("a round that nobody answers, or that cannot start, never stops the war", () => {
  for (const rounds of ["silent", "none"] as const) {
    const w = start(["ann", "bob", "cat"], { rounds });
    w.sim.startMatch();
    expect(w.run(900, () => w.sim.war!.state.turn > 2)).toBeLessThan(900);
    expect(w.seen().last!.dice).toBe(true);
  }
});

test("it waits for two thirds of the people, and goes on with them", () => {
  const w = start(["ann", "bob", "cat", "dan", "eve", "fay"]);
  w.sim.startMatch(); w.run(2, undefined, []);
  for (const id of ["dan", "eve"]) w.sim.removePlayer(id);
  w.run(25, undefined, []);
  // Four of six is enough. The two others are away.
  expect([w.sim.stage, w.seen().war.sides.filter((x) => x.away).length]).toEqual(["choose", 2]);
  w.sim.order("ann", { k: "choose", planet: w.sim.war!.reach(w.sim.war!.sideOf("ann"))[0] });
  w.sim.removePlayer("cat");
  w.run(25, undefined, []);
  // Waiting does not tell where somebody goes.
  expect([w.seen().chosen, w.seen().choices]).toEqual([["ann"], {}]);
  expect([w.sim.stage, w.seen().need, w.seen().are]).toEqual(["wait", 4, 3]);
  w.run(120, undefined, []);
  expect(w.sim.stage).toBe("wait");
  expect(w.sim.call()).toEqual({ text: "is waiting for you", who: ["cat", "dan", "eve"] });
  w.sim.addPlayer("eve", "x"); w.run(1, undefined, []);
  expect([w.sim.stage, w.seen().war.sides.filter((x) => x.away).length]).toEqual(["choose", 2]);
  // After twenty minutes half is enough.
  w.sim.removePlayer("eve"); w.run(25, undefined, []);
  expect(w.sim.stage).toBe("wait");
  expect(w.run(1500, () => w.sim.stage !== "wait", [])).toBeGreaterThan(1100);
  expect(w.sim.stage).toBe("choose");
});

test("when one of two people leaves, the other goes on after twenty minutes", () => {
  const w = start(["ann", "bob"], { bots: 2 });
  w.sim.startMatch(); w.run(2, undefined, []);
  w.sim.removePlayer("bob"); w.run(25, undefined, []);
  expect(w.seen()).toMatchObject({ stage: "wait", need: 2, are: 1 });
  expect(w.run(1500, () => w.sim.stage !== "wait", [])).toBeGreaterThan(1100);
  // From now on she is not stopped again every turn.
  w.run(60, undefined, []);
  expect([w.sim.stage, w.seen().war.small]).toEqual(["choose", true]);
});

test("somebody new takes the place of a bot, and nobody takes the place of a person", () => {
  const w = start(["ann", "bob"], { bots: 1 });
  w.sim.startMatch(); w.run(1);
  const bot = Object.keys(w.sim.people).find((id) => w.sim.people[id].bot)!, side = w.sim.war!.sideOf(bot);
  w.sim.addPlayer("cat", "Cat"); expect(w.sim.state.players.get("cat")!.inGame).toBe(false);
  w.sim.enter("cat");
  expect([w.sim.war!.sideOf("cat"), w.sim.war!.sideOf(bot), w.sim.state.players.get(bot)]).toEqual([side, -1, undefined]);
  w.sim.addPlayer("dan", "Dan"); w.sim.enter("dan");
  expect(w.sim.war!.sideOf("dan")).toBe(-1);
  expect(w.sim.order("dan", { k: "choose", planet: 0 })).toBe(false);
});

test("taking a bot seat during a game gives a place in the next room, not the current one", () => {
  const w = start(["ann", "bob"], { bots: 1 });
  w.sim.startMatch();
  w.run(100, () => w.sim.stage === "play");
  w.sim.addPlayer("cat", "Cat"); w.sim.enter("cat");
  w.sim.removePlayer("bob"); w.sim.addPlayer("bob", "Bob");
  w.run(0.3);
  expect(w.seen().here).toContain("cat");
  expect(w.seen().round?.invited).toEqual(["ann", "bob"]);
  const canVisit = (id: string) => canWaitAboard(w.seen(), id);
  expect([canVisit("cat"), canVisit("bob"), canVisit("")]).toEqual([true, false, false]);
  w.run(180, () => w.asked.length === 2 && w.sim.stage === "play", ["ann", "bob", "cat"]);
  w.run(0.3);
  expect(w.seen().round?.invited).toContain("cat");
  expect(canVisit("cat")).toBe(false);
});

test("choices stay secret until the bell, and it rings right after the last one has chosen", () => {
  const w = start(["ann", "bob", "cat"]);
  w.sim.startMatch(); w.run(1, undefined, []);
  const go = (id: string) => w.sim.order(id, { k: "choose", planet: w.sim.war!.reach(w.sim.war!.sideOf(id))[0] }) && w.sim.order(id, { k: "go" });
  expect([go("ann"), go("bob")]).toEqual([true, true]);
  w.run(1, undefined, []);
  // Everybody sees from the start how long a turn takes.
  expect([w.seen().chosen, w.seen().choices, w.sim.state.clock]).toEqual([["ann", "bob"], {}, w.sim.rules.choose - 1]);
  const canVisit = (id: string) => canWaitAboard(w.seen(), id);
  expect([canVisit("ann"), canVisit("cat")]).toEqual([true, false]);
  go("cat"); w.run(0.2, undefined, []);
  expect(w.sim.state.clock).toBe(w.sim.rules.ready);
  // Aboard you hear it coming, and the bell brings you back.
  expect(canVisit("ann")).toBe(true);
  expect(w.run(20, () => w.sim.stage === "bell", [])).toBeLessThan(w.sim.rules.ready + 0.2);
  w.run(0.3, undefined, []);
  expect(Object.keys(w.seen().choices).sort()).toEqual(["ann", "bob", "cat"]);
});

test("taking more time to plan keeps the same leaderboard rules", () => {
  const normal = store.defaultContent(), custom = store.defaultContent();
  custom.world.main.turnTimer = false;
  for (const id of Object.keys(normal.modes)) expect(compare(store, normal, custom, id)).toEqual({ odd: [], exact: true });
  custom.world.main.prize *= 5;
  expect(compare(store, normal, custom, "evening").odd.map(o => o.key)).toEqual(["prize"]);
});

test("turning off the timer waits for the last planet, then counts down to the bell as usual", () => {
  const { sim, run } = start(["ann", "bob", "cat"]);
  expect(sim.rules.turnTimer).toBe(true);
  sim.rules.turnTimer = false; sim.contentChanged();
  sim.startMatch(); run(1, undefined, []);
  const pick = (id: string) => { sim.order(id, { k: "choose", planet: sim.war!.reach(sim.war!.sideOf(id))[0] }); sim.order(id, { k: "go" }); };
  pick("ann"); pick("bob");
  run(sim.rules.choose * 2, undefined, []);
  expect([sim.stage, sim.state.clock, sim.war!.state.choices.cat]).toEqual(["choose", -1, undefined]);
  pick("cat"); sim.tick(0.05);
  expect(sim.state.clock).toBe(sim.rules.ready);
  expect(run(10, () => sim.stage === "bell", [])).toBeCloseTo(sim.rules.ready, 0);
  expect(sim.state.clock).toBe(sim.rules.reveal);
  run(40, () => sim.stage === "result", []);
  expect([sim.stage, sim.state.clock]).toEqual(["result", sim.rules.result]);
});

test("untimed planning waits for End turn, and taking it back preserves the time saved by the host", () => {
  const names = ["ann", "bob", "cat"], { sim, run } = start(names, { mode: "evening" });
  sim.startMatch(); run(1, undefined, []);
  for (const id of names) {
    sim.order(id, { k: "choose", planet: sim.war!.reach(sim.war!.sideOf(id))[0] });
    if (id !== "cat") sim.order(id, { k: "go" });
  }
  run(sim.left - 1.5, undefined, []);
  const remaining = sim.left;
  expect(remaining).toBeLessThan(sim.rules.ready);
  sim.unsaved();
  expect(store.applyOp(sim.content, { op: "set", group: "world", id: "main", key: "turnTimer", value: false })).toBeNull();
  sim.contentChanged(); sim.tick(0.05);
  const next = start([]);
  next.sim.content = store.loadContent(store.diffContent(sim.content)); next.sim.contentChanged();
  next.sim.restore(JSON.parse(JSON.stringify(sim.unsaved())));
  next.run(2);
  expect(next.sim.stage).toBe("wait");
  for (const id of names) next.sim.addPlayer(id, id);
  next.run(180, undefined, []);
  expect([next.sim.stage, next.sim.state.clock, next.seen().go]).toEqual(["choose", -1, ["ann", "bob"]]);
  next.sim.order("cat", { k: "go" }); next.sim.tick(0.05);
  expect(next.sim.state.clock).toBe(next.sim.rules.ready);
  next.run(1, undefined, []);
  next.sim.order("cat", { k: "go" }); next.sim.tick(0.05);
  expect([next.sim.state.clock, next.sim.left]).toEqual([-1, remaining]);
  next.sim.rules.turnTimer = true; next.sim.contentChanged();
  next.sim.tick(0.05);
  expect(next.sim.state.clock).toBe(Math.ceil(remaining - 0.05));
  next.run(2, undefined, []);
  expect(next.sim.stage).toBe("bell");
});

test("whoever plays with bots only has no clock, and an open menu stops the war", () => {
  const w = start(["ann"], { bots: 4, mode: "evening" });
  w.sim.startMatch(); w.run(900, undefined, []);
  expect([w.sim.stage, w.sim.state.clock, w.sim.war!.state.turn]).toEqual(["choose", -1, 1]);
  w.sim.order("ann", { k: "choose", planet: w.sim.war!.reach(w.sim.war!.sideOf("ann"))[0] }); w.sim.order("ann", { k: "go" }); w.run(0.2, undefined, []);
  expect(w.sim.state.clock).toBe(w.sim.rules.ready);
  // With the menu open even these last seconds wait.
  w.sim.order("ann", { k: "hold", on: true }); w.run(60, undefined, []);
  expect(w.sim.stage).toBe("choose");
  w.sim.order("ann", { k: "hold", on: false });
  // A result stays until you have read it, and so does the end of a chapter.
  expect(w.run(60, () => w.sim.stage === "result", [])).toBeLessThan(40);
  w.run(300, undefined, []);
  expect([w.sim.stage, w.sim.state.clock]).toEqual(["result", -1]);
  w.sim.order("ann", { k: "go" }); w.run(0.2, undefined, []);
  expect(w.sim.stage).toBe("choose");
  // With a second person the clock runs, and nobody can stop it.
  w.sim.addPlayer("bob", "Bob"); w.sim.enter("bob"); w.sim.order("ann", { k: "hold", on: true }); w.run(10, undefined, []);
  expect(w.sim.state.clock).toBeLessThan(112);
});

test("whoever changes their mind in the last seconds gets the rest of the turn back", () => {
  const w = start(["ann", "bob"], { mode: "evening", bots: 2 });
  w.sim.startMatch(); w.run(10, undefined, []);
  for (const id of ["ann", "bob"]) { w.sim.order(id, { k: "choose", planet: w.sim.war!.reach(w.sim.war!.sideOf(id))[0] }); w.sim.order(id, { k: "go" }); }
  w.run(1, undefined, []);
  expect(w.sim.state.clock).toBeLessThan(4);
  w.sim.order("bob", { k: "go" }); w.run(1, undefined, []);
  expect(w.sim.state.clock).toBeGreaterThan(105);
});

test("the host gives the seat of somebody who left to a bot, and they get it back with everything they had", () => {
  const w = start(["ann", "bob"], { bots: 2, mode: "evening" }); w.sim.startMatch(); w.sim.state.players.get("ann")!.host = true;
  const side = w.sim.war!.sideOf("bob"), s = () => w.sim.war!.state.sides[side];
  // Not while they are here, and only the host.
  expect(w.sim.order("ann", { k: "stand", id: "bob" })).toBe(false);
  w.sim.removePlayer("bob"); w.run(90, () => w.sim.stage === "wait", []);
  expect(w.sim.stage).toBe("wait");
  s().goods.energy = 33;
  expect(w.sim.order("ann", { k: "stand", id: "bob" })).toBe(true); w.run(1, undefined, []);
  expect([w.sim.stage, w.seen().people.bob, w.seen().need]).toEqual(["choose", expect.objectContaining({ name: "bob", bot: true, stand: true }), 1]);
  // Somebody new gets the seat of a real bot, and it survives a restart.
  w.sim.addPlayer("cat", "Cat"); w.sim.enter("cat");
  expect([w.sim.war!.sideOf("bob"), w.sim.war!.sideOf("cat") === side]).toEqual([side, false]);
  const saved = w.sim.unsaved(); w.sim.restore(JSON.parse(JSON.stringify(saved)));
  expect(w.seen().people.bob.stand).toBe(true); w.run(12, undefined, []);
  // The bot really plays.
  expect(w.sim.war!.state.choices.bob).toBeDefined();
  const had = JSON.stringify([s().goods, s().fleets, s().ideas]);
  w.sim.addPlayer("bob", "Somebody"); w.run(0.3, undefined, []);
  expect(w.seen().people.bob).toEqual({ name: "bob", color: expect.any(Number), skin: expect.any(String), bot: false });
  expect([w.sim.war!.sideOf("bob"), w.sim.war!.state.bots.includes("bob"), JSON.stringify([s().goods, s().fleets, s().ideas]), w.seen().need]).toEqual([side, false, had, 2]);
  expect(w.sim.order("bob", { k: "choose", planet: w.sim.war!.reach(side)[0] })).toBe(true);
});

test("a deal happens completely or not at all", () => {
  const w = start(["ann", "bob", "cat"], { mode: "evening" });
  w.sim.startMatch(); w.run(1, undefined, []);
  const c = w.sim.war!, a = c.sideOf("ann"), b = c.sideOf("bob"), goods = (i: number) => c.state.sides[i].goods;
  Object.assign(goods(a), { energy: 5, minerals: 5 }); Object.assign(goods(b), { energy: 1, minerals: 5 });
  expect(w.sim.order("ann", { k: "offer", to: b, give: ["minerals", 2], want: ["energy", 3] })).toBe(true);
  w.run(0.3, undefined, []);
  const id = w.seen().offers[0].id;
  expect(w.sim.order("cat", { k: "answer", id, yes: true })).toBe(false);
  expect(w.sim.order("bob", { k: "answer", id, yes: true })).toBe(false);
  expect([goods(a).minerals, goods(b).minerals]).toEqual([5, 5]);
  w.sim.order("ann", { k: "offer", to: b, give: ["minerals", 2], want: ["energy", 1] }); w.run(0.3, undefined, []);
  expect(w.sim.order("bob", { k: "answer", id: w.seen().offers[0].id, yes: true })).toBe(true);
  expect([goods(a), goods(b)]).toMatchObject([{ energy: 6, minerals: 3 }, { energy: 0, minerals: 7 }]);
});

test("the menu can't end a war by accident, and the host gets it back after ending it", () => {
  const w = start(["ann", "bob", "cat"]);
  w.sim.startMatch(); w.run(60);
  const { turn, chapter } = w.sim.war!.state;
  w.sim.setMode("campaign"); w.sim.setLevel("pairs"); w.sim.startMatch();
  expect([w.sim.state.mode, w.sim.war!.state.turn]).toEqual(["short", turn]);
  w.sim.toLobby();
  expect(w.sim.war).toBe(null);
  w.sim.state.players.get("ann")!.host = true;
  expect(w.sim.order("bob", { k: "revive" })).toBe(false);
  expect(w.sim.order("ann", { k: "revive" })).toBe(true);
  expect([w.sim.war!.state.chapter, w.sim.war!.state.turn, w.sim.state.phase]).toEqual([chapter, turn, "playing"]);
});

test("nonsense from a browser changes nothing", () => {
  const w = start(["ann", "bob", "cat"], { mode: "evening" });
  w.sim.startMatch(); w.run(1, undefined, []);
  const before = JSON.stringify(w.sim.war!.state);
  for (const o of [null, 5, {}, { k: "choose", planet: "x" }, { k: "choose", planet: 99 }, { k: "build", planet: 0, what: "__proto__" }, { k: "learn", idea: "constructor" }, { k: "trade", from: "energy", to: "gold", n: 1 }, { k: "trade", from: "energy", to: "science", n: 0.5 }, { k: "offer", to: 99, give: ["energy", 1] }, { k: "offer", to: 1, give: ["energy", -4] }, { k: "send", from: 0, to: 1, share: 1 }, { k: "law", law: "tiny", title: 4 }, { k: "length", chapters: 1.5 }, { k: "answer", id: 4, yes: true }, { k: "make", planet: 0, unit: "toString" }, { k: "goal", goal: "x" }])
    expect(w.sim.order("ann", o as never), JSON.stringify(o)).toBe(false);
  expect(JSON.stringify(w.sim.war!.state)).toBe(before);
});

test("a war that was saved before there were graphs, gets them from there on", () => {
  const a = start(["ann", "bob"], { bots: 2 });
  a.sim.startMatch();
  a.run(900, () => a.asked.length === 3);
  const saved = JSON.parse(JSON.stringify((a.sim as any).snapshot())); delete saved.story;
  const b = start(["ann", "bob"], {}); b.sim.restore({ now: saved });
  b.run(6 * 3600, () => b.results.length > 0);
  const s = b.seen().story!;
  expect(s.games.length).toBeGreaterThan(5);
  expect([s.planets.length, s.stars.length]).toEqual([s.games.filter((g) => g.turn).length + 1, s.games.filter((g) => g.turn).length + 1]);
  expect(prizes(s, ["ann", "bob"], () => 0, (g) => g).length).toBeGreaterThanOrEqual(2);
}, 60_000);
const ship = (points: object, paint: unknown = []) => ({ perks: { speed: 0, attack: 0, defence: 0, supply: 0, mood: 0, ...points }, paint });
test("after a chapter the ship hears who did best, and brings a little of one thing, once", () => {
  const said: [string, string[]][] = [];
  const w = start(["ann", "bob", "cat"], { mode: "evening", bots: 1, say: (sim, id, { ranking }) => { said.push([id, ranking]); sim.onHeard("ship", id, { ships: { ann: ship({ speed: 5, attack: 4 }, ["#ff6b6b", "red", "#4cc9f0"]), bob: ship({ mood: 3 }), cat: ship({}) } }); } });
  w.sim.startMatch();
  let before: Record<string, number>[] = [];
  w.run(4000, () => { if (w.sim.stage === "play") before = w.sim.war!.state.sides.map((s) => ({ ...s.goods })); return w.sim.stage === "chapter"; });
  w.run(0.3);
  const { ship: got, last, war } = w.seen(), order = said[0][1];
  expect(said).toHaveLength(1);
  // Without the bot, and in the order of the stars of this chapter.
  expect([...order].sort()).toEqual(["ann", "bob", "cat"]);
  const side = (id: string) => war.sides.findIndex((s) => s.people.includes(id)), gains = order.map((id) => last!.gains![side(id)]);
  expect(gains).toEqual([...gains].sort((a, b) => b - a));
  expect(["ann", "bob", "cat"].map((id) => got!.gifts[side(id)])).toEqual([{ by: "ann", kind: "energy", n: 2 }, { by: "bob", kind: "science", n: 1 }, null]);
  expect(got!.paint.ann).toEqual(["#ff6b6b", "#4cc9f0"]);
  expect(before.length).toBe(4);
  // Saying it again changes nothing, and neither does a restart.
  const goods = () => JSON.stringify(w.sim.war!.state.sides.map((s) => s.goods)), now = goods();
  w.sim.onHeard("ship", said[0][0], { ships: { ann: ship({ mood: 5 }) } });
  w.sim.restore(JSON.parse(JSON.stringify(w.sim.unsaved())));
  w.run(6, () => w.sim.stage !== "chapter", []);
  expect([goods(), said.length, w.seen().ship]).toEqual([now, 1, got]);
  // The next chapter has another number.
  w.run(4000, () => said.length > 1);
  expect(said[1][0]).not.toBe(said[0][0]);
});
test("without the ship the war goes on, and the ship hears it later, oldest first", () => {
  const said: string[] = [];
  let runs = false;
  const w = start(["ann", "bob", "cat"], { mode: "evening", say: (sim, id) => { if (said.at(-1) !== id) said.push(id); sim.onHeard("ship", id, runs ? { ships: { ann: ship({ mood: 5 }) } } : [null, 3, { ships: 7 }][said.length % 3]); } });
  w.sim.startMatch();
  w.run(8000, () => w.sim.war!.state.chapter === 3 && w.sim.stage === "choose");
  expect([said.length, w.seen().ship]).toEqual([1, undefined]);
  w.sim.restore(JSON.parse(JSON.stringify(w.sim.unsaved())));
  runs = true;
  w.run(8, undefined, []);
  expect(said).toHaveLength(2);
  // Only the last one still brings something.
  expect(w.seen().ship!.gifts.filter(Boolean)).toEqual([{ by: "ann", kind: "science", n: 2 }]);
});
test("in a war without resources a ship brings nothing, but it is still there to visit", () => {
  const w = start(["ann", "bob", "cat"], { mode: "short", say: (sim, id) => sim.onHeard("ship", id, { ships: { ann: ship({ mood: 5 }) } }) });
  w.sim.startMatch();
  w.run(4000, () => w.sim.stage === "chapter"); w.run(0.3);
  expect(w.seen().ship!.gifts).toEqual([null, null, null]);
});

test("the round prize does not move the coalition target after the bell", () => {
  const order = ["ann", "cat", "bob", "dan"], { sim, run, asked } = start(order);
  sim.startMatch();
  run(5, () => sim.stage === "choose", []);
  const war = sim.war!, s = war.state;
  s.twists = ["coalition"];
  s.planets[0].owner = war.sideOf("dan");
  Object.assign(s.planets[0], { building: "fort", level: 1 });
  s.choices = { ann: 1, bob: 2, cat: 0, dan: 3 };
  expect(war.leader()).toBe(war.sideOf("dan"));
  for (const id of order) sim.order(id, { k: "go" });
  run(30, () => sim.stage === "play", []);
  expect(asked[0].stake!.goals!.cat.top).toBe(2);
  sim.onRound({ id: asked[0].id, players: order.map((id, i) => ({ id, name: id, bot: false, team: 0, place: i + 1, score: 0, wins: 0, falls: 0 })) });
  sim.tick(0.05);
  expect(s.planets[0].owner).toBe(war.sideOf("cat"));
  expect(s.sides[war.sideOf("ann")].stars).toBe(sim.rules.prize);
});

test("orders stay private until the bell, then the escort counts in both views of the goal", () => {
  const { sim, run, seen, asked } = start(["ann", "bob", "cat"], { mode: "evening" });
  sim.startMatch();
  const c = sim.war!, a = c.sideOf("ann"), at = c.reach(a).find((i) => c.state.planets[i].owner < 0)!;
  c.state.planets[at].guest = "monster";
  c.state.sides[a].leaders = [];
  sim.order("ann", { k: "choose", planet: at });
  sim.order("ann", { k: "escort", planet: at });
  run(0.3, undefined, []);
  expect(seen().war.sides[a].orders).toEqual([]);
  run(150, () => sim.stage === "play", []);
  expect(seen().war.sides[a].orders).toEqual([at, -1]);
  expect(asked[0].stake!.goals!.ann.ahead!.ann).toBe(c.power(a, at).n);
});

test("a reconnect during the bell keeps a seat, and a newcomer before the call gets the right goal", () => {
  const { sim, run, asked, seen } = start(["ann", "bob"], { bots: 1 });
  sim.startMatch();
  run(90, () => sim.stage === "bell");
  const bot = sim.war!.state.bots[0], at = sim.war!.state.choices[bot];
  sim.removePlayer("bob");
  sim.addPlayer("cat", "Cat"); sim.enter("cat");
  run(10, () => sim.stage === "play", []);
  sim.addPlayer("bob", "Bob");
  run(0.3, undefined, []);
  expect(seen().round?.invited).toEqual(["ann", "bob", "cat"]);
  expect(seen().choices.cat).toBe(at);
  expect(asked[0].stake!.goals!.cat).toBeDefined();
  expect(asked[0].stake!.goals![bot]).toBeUndefined();
});

test("a shared first place defends with five, even when the planet started with two", () => {
  const ids = ["ann", "bob", "cat", "dan", "eve", "fay"];
  const { sim, run, asked, seen } = start(ids, { level: "pairs" });
  sim.startMatch();
  run(15, () => sim.stage === "choose", []);
  const s = sim.war!.state;
  for (const side of s.sides) { side.plan = ""; side.orders = []; side.fleets = []; }
  const owner = sim.war!.sideOf("ann");
  s.planets[0].owner = owner; s.planets[0].guest = "";
  s.choices = Object.fromEntries(ids.map((id) => [id, id === "ann" || sim.war!.sideOf(id) !== owner ? 0 : 1]));
  for (const id of ids) sim.order(id, { k: "go" });
  run(30, () => sim.stage === "play", []);
  const goal = asked[0].stake!.goals!.ann, order = ids.map((id) => ({ id, place: 1 }));
  expect(goal.about).toContain("Defence is 2 or more");
  expect(preview(seen(), "ann", order, true)).toMatchObject({ count: { mine: 5, theirs: 5 }, won: true, tie: true });
  expect(goalWords(goal.won!, goal, "ann", order)).toContain("Defence 5 held");
  sim.onRound({ id: asked[0].id, players: order.map((p) => ({ ...p, name: p.id, team: 0, bot: false, wins: 0, score: 0, falls: 0 })) });
  sim.tick(0.05);
  expect(s.fights?.find((f) => f.planet === 0)).toMatchObject({ defence: { n: 5 }, to: owner, tie: "owner" });
});

test("second as a team but fourth for War means a tied attack, so the owner keeps the planet", () => {
  const { sim, run, asked, seen } = start(["ann", "bob", "cat", "dan", "eve", "fay"], { level: "pairs" });
  sim.startMatch();
  run(15, () => sim.stage === "choose", []);
  const s = sim.war!.state, crew = s.sides.flatMap((side) => side.people), me = crew[3];
  for (const side of s.sides) { side.plan = ""; side.orders = []; side.fleets = []; }
  s.planets[0].owner = 2; s.planets[0].guest = "";
  s.choices = Object.fromEntries(crew.map((id, i) => [id, id === me ? 0 : i % 3 + 1]));
  for (const id of crew) sim.order(id, { k: "go" });
  run(30, () => sim.stage === "play", []);
  const { id } = asked[0], players = crew.map((id, i) => ({ id, name: id, bot: false, team: Math.floor(i / 2) + 1, place: Math.floor(i / 2) + 1, score: 6 - i, wins: 0, falls: 0 }));
  expect(seen().round?.stake?.individual).toBe("War");
  const live = preview(seen(), me, roundRanks(id, players, false).order);
  expect(live.place(me)).toBe(4);
  expect(live).toMatchObject({ count: { mine: 2, theirs: 2 }, won: false, tie: true });
  sim.onRound({ id, players }); sim.tick(0.05);
  expect(s.fights?.find((f) => f.planet === 0)).toMatchObject({ to: 2, raids: [{ place: 4 }] });
});

test("a bot that finishes first keeps the win for whoever takes the seat during play", () => {
  const { sim, run, asked, seen } = start(["ann", "bob"], { bots: 1 });
  sim.startMatch();
  run(90, () => sim.stage === "play");
  for (const x of sim.war!.state.sides) x.plan = "";
  const { id, people, bots } = asked[0], at = sim.war!.state.choices[bots[0].id];
  sim.addPlayer("cat", "Cat"); sim.enter("cat");
  const during = atTheBell(seen());
  expect(during.choices[bots[0].id]).toBe(at);
  expect(during.choices.cat).toBeUndefined();
  expect(during.war.sides[sim.war!.sideOf("cat")].people).toContain(bots[0].id);
  sim.onRound({ id, players: [...bots, ...people].map((p, i) => ({ ...p, bot: !i, team: 0, place: i + 1, score: 3 - i, wins: 0, falls: 2 })) });
  run(0.3, undefined, []);
  const s = seen(), cat = sim.war!.sideOf("cat");
  expect(s.last!.places).toEqual([{ id: "cat", place: 1 }, { id: "ann", place: 2 }, { id: "bob", place: 3 }]);
  expect(s.war.sides[cat].stars).toBe(sim.rules.prize);
  expect(s.last!.choices.cat).toBe(at);
  expect(sim.story.counts[sim.story.ids.indexOf("cat")].falls).toBe(2);
});

test("waiting and restarting keep finished turns, including bot orders and spending", () => {
  const w = start(["ann", "bob", "cat"], { mode: "evening", bots: 1 });
  w.sim.startMatch();
  const c = w.sim.war!, bot = c.state.bots[0], side = c.sideOf(bot);
  w.sim.order("ann", { k: "choose", planet: c.reach(c.sideOf("ann"))[0] });
  w.sim.order("ann", { k: "go" });
  w.run(9, undefined, []);
  const at = c.state.choices[bot], before = structuredClone(c.state.sides[side]);
  expect(at).toBeDefined();
  w.sim.removePlayer("bob"); w.sim.removePlayer("cat");
  w.run(20, undefined, []);
  expect(w.sim.stage).toBe("wait");
  const next = start(["ann", "cat"]);
  next.sim.restore(JSON.parse(JSON.stringify(w.sim.unsaved())));
  next.run(9, undefined, []);
  expect(next.seen().stage).toBe("choose");
  expect(next.seen().go).toEqual(["ann"]);
  expect(next.sim.war!.state.choices[bot]).toBe(at);
  expect(next.sim.war!.state.sides[side]).toEqual(before);
});

test("the wait survives a restart and half the table can keep playing after it, once", () => {
  const w = start(["ann", "bob", "cat", "dan", "eve", "fay"], { mode: "evening" });
  w.sim.startMatch();
  for (const id of ["cat", "dan", "eve", "fay"]) w.sim.removePlayer(id);
  w.run(21, undefined, []);
  expect(w.seen()).toMatchObject({ stage: "wait", need: 4, waited: 0 });
  w.sim.unsaved();
  w.run(1200, undefined, []);
  expect(w.seen()).toMatchObject({ stage: "wait", need: 3, waited: 20 });
  const next = start(["ann", "bob", "cat"]);
  next.sim.restore(JSON.parse(JSON.stringify(w.sim.unsaved())));
  next.run(30, undefined, []);
  expect(next.seen()).toMatchObject({ stage: "choose", war: { small: true } });
  next.sim.removePlayer("cat");
  next.run(1220, undefined, []);
  expect(next.seen()).toMatchObject({ stage: "wait", need: 4, waited: 20 });
  next.sim.addPlayer("cat", "Cat");
  next.run(1, undefined, []);
  expect(next.sim.stage).toBe("wait");
  next.sim.addPlayer("dan", "Dan");
  next.run(1, undefined, []);
  expect(next.seen()).toMatchObject({ stage: "choose", war: { small: false } });
});

test("a restored round waits for people before opening and keeps the choices at the bell", () => {
  const w = start(["ann", "bob", "cat"]);
  w.sim.startMatch();
  w.run(90, () => w.sim.stage === "play");
  const next = start([]);
  next.sim.restore(JSON.parse(JSON.stringify(w.sim.unsaved())));
  next.run(35);
  expect(next.asked).toHaveLength(0);
  expect(next.sim.stage).toBe("wait");
  next.sim.addPlayer("ann", "Ann"); next.sim.addPlayer("bob", "Bob");
  next.run(10, () => next.sim.stage === "play");
  expect(next.asked[0].people.map((p) => p.id)).toEqual(["ann", "bob", "cat"]);
  expect(next.sim.war!.state.choices).toEqual(w.sim.war!.state.choices);
});

test("restoring the final seconds of a war cannot crown a winner in an empty room", () => {
  const w = start(["ann", "bob", "cat"]);
  w.sim.startMatch();
  // Straight to the last seconds, because whoever holds every planet can end it before those.
  w.run(3600, () => { const f = w.sim.front?.state; if (w.sim.stage !== "finale" || f!.act !== f!.acts || f!.phase !== "map" || (w.sim as any).pause > 0) return false; f!.left = 1.95; return true; });
  w.sim.removePlayer("ann");
  const next = start([]);
  next.sim.restore(JSON.parse(JSON.stringify(w.sim.unsaved())));
  next.run(8);
  expect(next.sim.stage).toBe("wait");
  expect(JSON.parse(next.sim.state.front).left).toBeCloseTo(2, 0);
  expect(next.sim.front!.state.left).toBe(w.sim.front!.state.left);
  next.sim.addPlayer("ann", "Ann"); next.sim.addPlayer("bob", "Bob");
  next.run(4);
  expect(next.sim.stage).toBe("over");
});

test("a newcomer at a full table takes the bot colour instead of wrapping to another player's", () => {
  const { sim } = start(["ann", "bob", "cat", "dan"], { bots: 8, seed: 1 });
  sim.startMatch();
  sim.war!.state.sides[0].stars = 1;
  sim.addPlayer("late", "Late");
  sim.setProfile("late", { color: 9 });
  sim.enter("late");
  expect(Object.values(sim.people).map((p) => p.color).sort((a, b) => a - b)).toEqual(Array.from({ length: 12 }, (_, i) => i));
});

test("the host leaves games out and picks how many big ones there are, also during a war", () => {
  const { sim, run, asked } = start(["ann", "bob", "cat"]);
  sim.rules.without = "one/race, two/duel,gone/game"; sim.rules.bigGames = 0; sim.contentChanged();
  sim.startMatch(); run(1, undefined, []);
  const small = sim.war!.state.games; expect(small).not.toContain("one/race"); expect(small).not.toContain("two/duel"); expect(small.length).toBeGreaterThan(0);
  expect(sim.war!.state.planets.every((p) => small.includes(p.game))).toBe(true);
  run(400, () => asked.length === 2);
  expect(asked.every((r) => small.includes(`${r.game}/${r.mode}`))).toBe(true);
  // A change counts from the next turn, and leaving out everything counts for nothing.
  sim.rules.without = small.join(","); sim.contentChanged();
  run(400, () => asked.length === 3);
  run(400, () => asked.length === 4);
  expect(sim.war!.state.games).toContain("one/race"); expect(sim.war!.state.games).not.toContain(small[0]);
  expect(sim.war!.state.planets.every((p) => sim.war!.state.games.includes(p.game))).toBe(true);
});

test("tactics are secret in a quick war too, and open at the bell", () => {
  const { sim, run, seen } = start(["ann", "bob"]);
  sim.startMatch(); run(1, undefined, []);
  for (const id of ["ann", "bob"]) sim.order(id, { k: "choose", planet: sim.war!.reach(sim.war!.sideOf(id))[0] });
  const a = sim.war!.sideOf("ann"), b = sim.war!.sideOf("bob");
  expect(sim.order("ann", { k: "plan", plan: "feud", foe: b })).toBe(true);
  expect(seen().war.sides[a].plan).toBe("");
  run(30, undefined, []); expect(sim.stage).toBe("choose");
  for (const id of ["ann", "bob"]) sim.order(id, { k: "go" });
  run(8, () => sim.stage === "bell", []); sim.tick(0.2);
  expect([seen().war.sides[a].plan, seen().war.sides[a].foe]).toEqual(["feud", b]);
});

test("a fleet you buy during a turn takes nothing away from the orders of the others, also on your own screen", () => {
  const told: string[] = [], { sim, run } = start(["ann", "bob"], { bots: 2, mode: "evening" });
  (sim as unknown as { tell: (id: string, k: string, m: { orders: number[] }) => void }).tell = (id, k, m) => { if (id === "ann" && k === "mine") told.push(JSON.stringify(m.orders)); };
  sim.startMatch(); run(1, undefined, []);
  const war = sim.war!, side = war.sideOf("ann"), x = war.state.sides[side], at = war.reach(side).find((i) => war.state.planets[i].owner !== side)!; x.goods.minerals = 50;
  sim.order("ann", { k: "choose", planet: at }); sim.order("ann", { k: "escort", planet: at }); sim.order("ann", { k: "fleet" });
  expect(x.orders).toEqual([at, -1, -1]); expect(told.at(-1)).toBe(JSON.stringify(x.orders));
  // The news of the purchase can come before the news of the orders.
  const c = new Campaign(() => 0, { ...structuredClone(war.state), sides: war.state.sides.map((q) => ({ ...q, orders: [at, -1] })) });
  expect(c.state.sides[side].orders).toEqual([at, -1, -1]);
});

test("Expert is optional, changes how bot empires play and leaves shared resources in human hands", () => {
  function planning(expert: boolean) {
    const { sim, run } = start(["ann"], { level: "pairs", mode: "evening", bots: 5 });
    expect(sim.rules.expert).toBe(false);
    if (expert) {
      expect(store.applyOp(sim.content, { op: "set", group: "world", id: "main", key: "expert", value: true })).toBeNull();
      sim.contentChanged();
    }
    sim.startMatch();
    const state = sim.war!.state, side = sim.war!.sideOf("ann"), mine = state.sides[side];
    const before = structuredClone(mine.goods);
    run(10, undefined, []);
    expect(Object.keys(state.choices).sort()).toEqual([...state.bots].sort());
    expect(mine.goods).toEqual(before);
    expect(mine.ideas).toEqual([]);
    expect(mine.leader).toBeFalsy();
    expect(state.choices.ann).toBeUndefined();
    return state.sides.filter((_, n) => n !== side).map((s) => [s.plan, s.leader, s.ideas, s.orders, s.goods]);
  }
  const ordinary = planning(false);
  expect(planning(true)).not.toEqual(ordinary);
  expect(planning(false)).toEqual(ordinary);
});

test.each(["short", "own", "evening"])("Expert finishes a whole %s war with the same games and prizes", (mode) => {
  const { sim, run, results, asked } = start(["ann", "bob"], { mode, bots: 4 });
  sim.rules.expert = true;
  sim.startMatch();
  const { chapters, turns, acts } = sim.war!.state.rules;
  run(6 * 3600, () => results.length > 0);
  expect(sim.stage).toBe("over");
  expect(results[0].players).toHaveLength(6);
  expect(results[0].players.some((p) => p.place === 1)).toBe(true);
  const front = sim.front!.state;
  expect(front.act).toBe(front.swept ? sim.story.acts.length : acts);
  expect(asked).toHaveLength(chapters * turns + front.act - 1);
});

test("a pair that holds the galaxy in act one settles the battle without another minigame", () => {
  const w = start(["ann", "ben", "cam", "dot", "eve", "fay"], { mode: "own", level: "pairs" });
  w.sim.content.modes.own.chapters = 1;
  w.sim.startMatch();
  w.run(3600, () => w.sim.stage === "finale");
  const f = w.sim.front!.state, war = w.sim.war!.state, games = w.asked.length, emperor = war.emperor, side = (emperor + 1) % war.sides.length;
  expect([war.sides.length, f.act, f.acts]).toEqual([3, 1, 3]);
  // Nobody issues another order. Even a rival with more crowns loses the battle.
  f.crowns[emperor] = 1000;
  for (const n of f.nodes) if (!n.home) { n.owner = side; n.armies = { [side]: { dart: 10, tank: 0, bomber: 0 } }; }
  w.run(60, () => !!f.grip, []);
  expect(f.shield).toBeUndefined();
  expect(f.grip!.left).toBeCloseTo(20, 0);
  w.run(6, undefined, []);
  expect(w.sim.tvCue()).toBe("finish");
  w.run(16, () => w.sim.stage === "over", []);
  expect(w.sim.stage).toBe("over");
  expect(w.asked).toHaveLength(games);
  expect(f).toMatchObject({ act: 1, phase: "over", winner: side, swept: true });
  expect([war.emperor, war.standing]).toEqual([emperor, side]);
  expect(w.results).toHaveLength(1);
  expect(w.seen().story!.acts).toHaveLength(1);
  expect(w.seen().story!.games.every((g) => g.turn > 0)).toBe(true);
  for (const id of war.sides[side].people) expect(w.results[0].players.find((p) => p.id === id)).toMatchObject({ place: 1, wins: 1 });
});
