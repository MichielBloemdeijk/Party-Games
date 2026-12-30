import { expect, test } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import type { MatchResult } from "../../../core/shared/result.ts";
import type { RoundOrder } from "../../../core/shared/round.ts";
import type { Seen } from "../schema.ts";
import def from "../game.ts";
import type { WarSim } from "../sim.ts";
import { battlePrizes, newStory } from "../story.ts";

const table = def.tables.battle;
/** A battle with people who do nothing, and bots who fight. */
function start(people: string[], mode: string, bots = 5, seed = 1) {
  const asked: RoundOrder[] = [], said: string[] = [], results: MatchResult[] = [];
  const sim = table.create({ content: table.store.defaultContent(), rng: rngFrom(seed), emit: () => {}, tell: () => {}, say: (to) => said.push(to), ask: (o) => asked.push(o), rounds: { one: { race: { name: "Race", laws: [] } } } }) as WarSim;
  sim.onResult = (r) => results.push(r);
  sim.setBots(bots);
  for (const id of people) sim.addPlayer(id, id);
  sim.setMode(mode); sim.toLobby(); sim.startMatch();
  const run = (seconds: number, until = () => false) => { let t = 0; for (; t < seconds && !until(); t += 0.05) { const o = asked.pop(); if (o) sim.onRound({ id: o.id, players: [...o.people, ...o.bots].map((p, i) => ({ id: p.id, name: p.name, bot: false, team: 0, place: i + 1, score: 0, wins: 0, falls: 0 })) }); sim.tick(0.05); } return t; };
  return { sim, said, results, run, seen: () => JSON.parse(sim.state.war) as Seen };
}
const over = (sim: WarSim) => () => sim.stage === "over";

test("the TV knows when the last battle is almost won", () => {
  const { sim } = start(["ann", "bob"], "grand"), f = sim.front!.state;
  expect(sim.tvCue()).toBe("action");
  f.left = 5;
  expect(sim.tvCue()).toBe("action");
  f.act = f.acts;
  expect(sim.tvCue()).toBe("finish");
  f.act = 1; f.left = 60; f.grip = { side: 0, left: 8 };
  expect(sim.tvCue()).toBe("action");
  delete f.shield;
  expect(sim.tvCue()).toBe("finish");
  f.left = 6;
  expect(sim.tvCue()).toBe("action");
  f.act = f.acts;
  expect(sim.tvCue()).toBe("finish");
});

test("a battle starts at once, and everybody starts with the same", () => {
  for (const mode of ["quick", "real", "grand"]) for (const bots of [0, 2, 8]) {
    const { sim, seen } = start(["ann"], mode, bots), f = sim.front!, sides = f.state.sides;
    expect([sim.stage, sides]).toEqual(["finale", Math.max(3, bots + 1)]);
    for (let i = 0; i < sides; i++) expect([f.held(i), f.units(i), f.state.nodes.find((n) => n.home && n.owner === i)!.next.some((n) => f.state.nodes[n].owner === i)]).toEqual([1, f.units(0), true]);
    expect(new Set(f.state.nodes.filter((n) => n.owner >= 0 && !n.home).map((n) => n.building)).size).toBe(1);
    sim.tick(0.05);
    expect(seen().war.sides.length).toBe(sides);
  }
});

test("a quick battle takes about five minutes, has one winner and tells nobody else", () => {
  const { sim, results, said, run, seen } = start(["ann"], "quick");
  const seconds = run(900, over(sim)), { emperor, standing } = seen().war;
  expect(seconds).toBeGreaterThan(240); expect(seconds).toBeLessThan(330);
  expect(emperor).toBe(standing);
  expect(results).toHaveLength(1);
  const [r] = results, crowns = sim.front!.state.crowns;
  expect(r.players.map((p) => p.place)).toEqual([1, 2, 3, 4, 5, 6]);
  expect(r.players[0]).toMatchObject({ score: Math.round(Math.max(...crowns)), wins: 1 });
  expect(sim.state.winner).toBe(`${r.players[0].name} won the battle`);
  expect([said, sim.unsaved(), sim.call(), sim.stays()]).toEqual([[], undefined, undefined, false]);
});

test("the real thing has a game between the acts", () => {
  const { sim, run, seen } = start(["ann"], "real");
  run(1500, over(sim));
  expect(sim.stage).toBe("over");
  expect(seen().story!.games.map((g) => g.game)).toEqual(["one/race", "one/race", "one/race"]);
});

test("the next act reaches the map with its loss report even when the game already ended at the bell", () => {
  const { sim, run, seen } = start(["ann"], "real");
  run(240, () => sim.front!.state.act === 2);
  expect(JSON.parse(sim.state.front).act).toBe(2);
  expect(seen().stage).toBe("finale");
});

test("the next battle starts right away, and somebody new takes over a bot", () => {
  const { sim, run } = start(["ann"], "quick");
  run(60);
  sim.addPlayer("bob", "Bob"); sim.enter("bob");
  expect(sim.war!.sideOf("bob")).toBeGreaterThanOrEqual(0);
  sim.startMatch();
  expect(sim.front!.state.left).toBeLessThan(80);
  run(900, over(sim));
  const before = sim.matchId;
  sim.startMatch();
  expect([sim.stage, sim.matchId, sim.front!.state.act, sim.front!.state.crowns.every((c) => c === 0), sim.war!.state.sides.length]).toEqual(["finale", before + 1, 1, true, 6]);
  expect(sim.war!.sideOf("bob")).toBeGreaterThanOrEqual(0);
});

test("a battle goes on when somebody leaves, and leaves nothing to go on with", () => {
  const { sim, run } = start(["ann", "bob"], "quick");
  sim.leaveMatch("ann"); sim.leaveMatch("bob");
  run(60);
  expect(sim.stage).toBe("finale");
  sim.toLobby();
  expect([sim.state.phase, sim.state.old, sim.war]).toEqual(["lobby", "", null]);
});

test("everybody gets a prize after a battle", () => {
  for (let seed = 1; seed < 6; seed++) {
    const { sim, run, seen } = start(["ann", "bob"], "quick", 6, seed);
    run(900, over(sim));
    const s = seen(), ids = Object.keys(s.people), all = battlePrizes(s.story!, ids, sim.front!.state, (id) => sim.war!.sideOf(id), (g) => g);
    expect(new Set(all.map((p) => p.id)).size).toBe(ids.length);
    expect(all.find((p) => p.icon === "👑")!.id).toBe(s.war.sides[s.war.standing].people[0]);
    expect(all[0].icon).toBe("👑");
    expect(new Set(all.map((p) => p.title)).size).toBe(all.length);
    expect(all.every((p) => !/NaN|undefined|-\d/.test(p.text))).toBe(true);
  }
});

test("a single act cannot earn an award for changing places after the first act", () => {
  const s = newStory(["a", "b", "c"]);
  s.acts = [0];
  s.crowns = [[0, 0, 0], [4, 2, 1]];
  const awards = battlePrizes(s, s.ids, { winner: 0 }, id => s.ids.indexOf(id), g => g);
  expect(awards.map(p => p.text).join(" ")).not.toContain("after the first act");
});

test("a standalone Expert game finishes without sending the human's fleet", () => {
  const { sim, run, results } = start(["ann"], "quick");
  expect(sim.rules.expert).toBe(false);
  sim.rules.expert = true;
  const home = sim.war!.sideOf("ann");
  run(25);
  expect(sim.front!.state.moves.some((m) => m.side === home)).toBe(false);
  expect(sim.story.crowns.length).toBeGreaterThan(0);
  run(900, over(sim));
  expect(sim.stage).toBe("over");
  expect(results).toHaveLength(1);
});
