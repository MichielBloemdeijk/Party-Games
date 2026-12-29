import { describe, expect, it } from "vitest";
import { COUNT, KNOWN, PRACTICE } from "../../../core/shared/match.ts";
import { rngFrom } from "../../../core/shared/random.ts";
import def from "../game.ts";
import { lessonOf } from "../practice.ts";
import { autoOrder } from "../port.ts";
import type { Seen } from "../schema.ts";
import type { WarSim } from "../sim.ts";

const table = def.tables.battle, DT = 1 / 60, LIMIT = 60;
/** Who knows the last battle, and what the room would do with that. */
function rehearse(sim: WarSim, know: Set<string>): void {
  sim.rehearsal = { when: () => "first", kind: () => "battle", seconds: () => LIMIT, knows: (id) => know.has(id), learned: (id) => { know.add(id); }, here: () => true };
}
function battle(people: string[], mode = "quick", know = new Set<string>()) {
  const content = table.store.defaultContent(), sim = table.create({ content, rng: rngFrom(4), emit: () => {}, tell: () => {} }) as WarSim;
  sim.setBots(5); for (const id of people) sim.addPlayer(id, id);
  sim.setMode(mode); sim.toLobby(); rehearse(sim, know); sim.startMatch();
  const run = (seconds: number) => { for (let t = 0; t < seconds; t += 0.05) sim.tick(0.05); };
  return { sim, content, run, know };
}

describe("practice of the last battle", () => {
  it.each(Object.keys(table.store.defaultContent().modes))("%s: whoever sends their ships to the planet next to them gets it soon, and then the other one plays too", (mode) => {
    const live = battle(["ann"], mode), before = JSON.stringify([live.sim.state.toJSON(), live.sim.front!.state, live.sim.war!.state]), lesson = lessonOf(live.sim.state, live.content, "ann", () => {}), { sim } = lesson, { nodes } = sim.front!.state;
    expect([nodes.length, nodes[sim.first].owner, nodes[sim.ship].owner, nodes[sim.ship].next]).toEqual([8, 1, 0, [sim.first]]);
    for (let t = 0; t < 1; t += DT) lesson.step({}, DT);
    lesson.step({ k: "send", from: sim.ship, to: sim.first, share: 1 }, DT);
    let t = 0;
    for (; t < 12 && !lesson.got; t += DT) lesson.step({}, DT);
    expect(t).toBeGreaterThan(1.5); expect(t).toBeLessThan(6);
    let moved = false;
    for (let i = 0; i < 60 * 30; i++) { lesson.step({}, DT); moved ||= sim.front!.state.moves.some((m) => m.side === 1); }
    expect(moved).toBe(true);
    // The battle itself noticed nothing.
    expect(JSON.stringify([live.sim.state.toJSON(), live.sim.front!.state, live.sim.war!.state])).toBe(before);
  });
  it("never says that you got it when you do nothing, and stays just as easy meanwhile", () => {
    const live = battle(["ann"]), lesson = lessonOf(live.sim.state, live.content, "ann", () => {}), { sim } = lesson, others = () => JSON.stringify(sim.front!.state.nodes.filter((n) => n.owner !== 0).map((n) => n.armies)), at = others();
    for (let i = 0; i < 60 * 60; i++) lesson.step({}, DT);
    expect([lesson.got, others(), sim.front!.state.moves]).toEqual([false, at, []]);
    lesson.step({ k: "send", from: sim.ship, to: sim.first, share: 1 }, DT);
    for (let i = 0; i < 60 * 6; i++) lesson.step({}, DT);
    expect(lesson.got).toBe(true);
  });
  it("sending ships home and back is not it", () => {
    const live = battle(["ann"]), lesson = lessonOf(live.sim.state, live.content, "ann", () => {}), { sim } = lesson;
    lesson.step({ k: "send", from: sim.ship, to: 3, share: 1 }, DT);
    for (let i = 0; i < 60 * 3; i++) lesson.step({ k: "send", from: sim.ship, to: sim.ship, share: 1 }, DT);
    expect(lesson.got).toBe(false);
  });
});

describe("before a battle", () => {
  it("waits for everybody who practises, and then it counts down and begins", () => {
    const { sim, run, know } = battle(["ann", "bob"]), left = sim.front!.state.left;
    expect(sim.state).toMatchObject({ phase: "countdown", practice: PRACTICE.on });
    run(5);
    sim.setProfile("ann", { ready: true }); run(5);
    expect(sim.state.practice).toBe(PRACTICE.on);
    expect(sim.front!.state.left).toBe(left);
    sim.setProfile("bob", { ready: true }); run(0.1);
    expect(sim.state).toMatchObject({ phase: "countdown", practice: PRACTICE.over });
    expect([...know]).toEqual(["ann", "bob"]);
    run(COUNT + 1.2);
    expect(sim.state.phase).toBe("playing");
    expect(sim.front!.state.left).toBeLessThan(left);
  });
  it("is shorter for who knows it, and shows the map from the start", () => {
    const { sim, run } = battle(["ann"], "quick", new Set(["ann"]));
    run(0.2);
    expect(sim.state).toMatchObject({ phase: "countdown", practice: PRACTICE.on });
    expect(sim.state.timer).toBeLessThanOrEqual(KNOWN + COUNT);
    expect((JSON.parse(sim.state.war) as Seen).stage).toBe("finale");
    expect(sim.order("ann", { k: "send", from: 0, to: 1, share: 1 })).toBe(false);
    sim.setProfile("ann", { ready: true }); run(0.1); expect(sim.state.practice).toBe(PRACTICE.over);
  });
});

describe("at the end of a war", () => {
  /** A short war up to its last battle. */
  function war(know: Set<string>) {
    const rng = rngFrom(3), sim = def.create({ content: def.store.defaultContent(), rng, emit: () => {}, tell: () => {} }) as WarSim;
    for (const id of ["ann", "bob"]) sim.addPlayer(id, id);
    sim.setMode("short"); rehearse(sim, know); sim.startMatch();
    expect(sim.state).toMatchObject({ phase: "playing", practice: 0 });
    for (let i = 0; i < 20 * 3600 && sim.stage !== "finale"; i++) { if (i % 10 === 0) for (const id of ["ann", "bob"]) { const o = autoOrder(sim, id, rng); if (o) sim.order(id, o); } sim.tick(0.05); }
    expect(sim.stage).toBe("finale");
    return sim;
  }
  it("comes right before the last battle for who never did it, and then the war goes on", () => {
    const know = new Set(["ann"]), sim = war(know), left = sim.front!.state.left;
    expect(sim.state).toMatchObject({ phase: "countdown", practice: PRACTICE.on });
    expect(["ann", "bob"].map((id) => sim.state.players.get(id)!.ready)).toEqual([true, false]);
    for (let i = 0; i < 100; i++) sim.tick(0.05);
    expect(sim.front!.state.left).toBe(left);
    sim.setProfile("bob", { ready: true });
    for (let i = 0; i < 20 * (COUNT + 1.5); i++) sim.tick(0.05);
    expect(sim.state).toMatchObject({ phase: "playing", practice: 0 });
    expect(sim.front!.state.left).toBeLessThan(left);
    expect(know.has("bob")).toBe(true);
  });
  it("counts the whole practice even when nobody presses Ready", () => {
    const know = new Set<string>(), sim = war(know);
    for (let i = 0; i < 20 * (LIMIT + COUNT + 2); i++) sim.tick(0.05);
    expect(sim.state.phase).toBe("playing");
    expect([...know].sort()).toEqual(["ann", "bob"]);
  });
  it("lets a latecomer join practice without holding up the original players", () => {
    const know = new Set<string>(), sim = war(know);
    sim.addPlayer("eve", "Eve"); sim.enter("eve");
    expect(sim.war!.sideOf("eve")).toBeGreaterThanOrEqual(0);
    for (const id of ["ann", "bob"]) sim.setProfile(id, { ready: true });
    sim.tick(0.05);
    expect(sim.state.practice).toBe(PRACTICE.over);
    expect(know.has("eve")).toBe(false);
  });
  it("changes nothing for people who all know it", () => {
    const sim = war(new Set(["ann", "bob"])), left = sim.front!.state.left;
    expect(sim.state).toMatchObject({ phase: "playing", practice: 0 });
    for (let i = 0; i < 20 * 11; i++) sim.tick(0.05);
    expect(sim.front!.state.left).toBe(left);
    for (let i = 0; i < 20 * 2; i++) sim.tick(0.05);
    expect(sim.front!.state.left).toBeLessThan(left);
  });
  it("goes on with the battle after a restart of the server, with time to look at the map", () => {
    const old = war(new Set()), saved = JSON.parse(JSON.stringify(old.unsaved())), sim = def.create({ content: def.store.defaultContent(), rng: rngFrom(3), emit: () => {}, tell: () => {} }) as WarSim;
    rehearse(sim, new Set()); sim.restore(saved); for (const id of ["ann", "bob"]) sim.addPlayer(id, id);
    const left = sim.front!.state.left, run = (seconds: number) => { for (let i = 0; i < 20 * seconds; i++) sim.tick(0.05); };
    expect([sim.stage, sim.state.phase, sim.state.practice]).toEqual(["finale", "playing", 0]);
    run(10); expect(sim.front!.state.left).toBe(left);
    run(5); expect(sim.front!.state.left).toBeLessThan(left);
  });
});
