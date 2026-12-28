import { describe, expect, it } from "vitest";
import { COUNT, PRACTICE } from "../../../core/shared/match.ts";
import { rngFrom } from "../../../core/shared/random.ts";
import type { CampaignSim } from "../campaign-sim.ts";
import def from "../game.ts";
import { defaultContent } from "../library.ts";
import { lessonOf } from "../practice.ts";

const DT = 1 / 60, LIMIT = 60, short = Object.entries(defaultContent().modes).filter(([, m]) => !m.chapters).map(([id]) => id);
function match(people: string[], mode = "suns", know = new Set<string>()) {
  const content = defaultContent(), sim = def.create({ content, rng: rngFrom(4), emit: () => {}, tell: () => {} }) as CampaignSim;
  sim.setBots(3); for (const id of people) sim.addPlayer(id, id);
  sim.setMode(mode); sim.toLobby();
  sim.rehearsal = { when: () => "first", kind: () => def.practice!.kind(content.modes[mode], mode), seconds: () => LIMIT, knows: (id) => know.has(id), learned: (id) => { know.add(id); }, here: () => true };
  sim.startMatch(); sim.tick(DT);
  return { sim, content, know, run: (seconds: number) => { for (let t = 0; t < seconds; t += 0.05) sim.tick(0.05); } };
}

describe("practice", () => {
  it.each(short)("%s: whoever sends their fleet to the star next to it gets it soon, and then the other one plays too", (mode) => {
    const live = match(["ann"], mode), before = JSON.stringify(live.sim.state.toJSON()), lesson = lessonOf(live.sim.state, live.content, "ann", () => {}), { sim } = lesson, { owners } = sim.state, theirs = () => [...sim.state.owners].flatMap((o, i) => (o === 2 ? [i] : [])).join();
    expect([[...owners].filter((o) => o === 1).length, owners[sim.fleet], owners[sim.target]]).toEqual([5, 1, 2]);
    lesson.step({ k: "move", from: sim.fleet, to: sim.target }, DT); lesson.step({ k: "end" }, DT);
    let t = 0;
    for (; t < 12 && !lesson.got; t += DT) lesson.step({}, DT);
    // It waits for the battle that is shown.
    expect(t).toBeGreaterThan(3); expect(t).toBeLessThan(6.5); expect([owners[sim.target], sim.won]).toEqual([1, sim.target]);
    const at = theirs();
    for (let round = 0; round < 8; round++) { lesson.step({ k: "end" }, DT); for (let i = 0; i < 60 * 8; i++) lesson.step({}, DT); }
    expect(theirs()).not.toBe(at);
    expect(sim.state.phase).toBe("playing");
    // The match itself noticed nothing.
    expect(JSON.stringify(live.sim.state.toJSON())).toBe(before);
  });
  it("never says that you got it when you do nothing, and stays just as easy meanwhile", () => {
    const live = match(["ann"]), lesson = lessonOf(live.sim.state, live.content, "ann", () => {}), { sim } = lesson, board = () => JSON.stringify([[...sim.state.owners], [...sim.state.ships]]), at = board();
    for (let round = 0; round < 6; round++) { for (let i = 0; i < 60 * 5; i++) lesson.step({}, DT); if (round > 2) lesson.step({ k: "end" }, DT); }
    expect([lesson.got, board()]).toEqual([false, at]);
    lesson.step({ k: "move", from: sim.fleet, to: sim.target }, DT); lesson.step({ k: "end" }, DT);
    for (let i = 0; i < 60 * 8; i++) lesson.step({}, DT);
    expect(lesson.got).toBe(true);
  });
  it("needs an order that is really played: not one that you take back, and not a move at home", () => {
    const live = match(["ann"]), lesson = lessonOf(live.sim.state, live.content, "ann", () => {}), { sim } = lesson, home = sim.around.find((i) => i !== sim.fleet && sim.state.owners[i] === 1)!;
    lesson.step({ k: "move", from: sim.fleet, to: sim.target }, DT); lesson.step({ k: "undo" }, DT); lesson.step({ k: "move", from: sim.fleet, to: home }, DT); lesson.step({ k: "end" }, DT);
    for (let i = 0; i < 60 * 8; i++) lesson.step({}, DT);
    expect([lesson.got, sim.state.ships[home]]).toEqual([false, 3]);
  });
});

describe("before a match", () => {
  it.each(short)("%s waits for everybody who practises, and then it counts down and begins", (mode) => {
    const { sim, run, know } = match(["ann", "bob"], mode);
    expect(sim.state).toMatchObject({ phase: "countdown", practice: PRACTICE.on });
    sim.setProfile("ann", { ready: true }); run(5);
    expect(sim.state.practice).toBe(PRACTICE.on);
    sim.setProfile("bob", { ready: true }); run(0.1);
    expect(sim.state).toMatchObject({ phase: "countdown", practice: PRACTICE.over });
    expect([...know]).toEqual(["ann", "bob"]);
    run(COUNT + 1.2);
    expect(sim.state).toMatchObject({ phase: "playing", round: 1 });
  });
  it("is one thing to learn for all short modes, and a campaign goes its own way", () => {
    expect(new Set(short.map((id) => def.practice!.kind(defaultContent().modes[id], id)))).toEqual(new Set(["flare"]));
    expect(match(["ann"], "evening").sim.state.practice).toBe(PRACTICE.none);
  });
});
