import { describe, expect, it } from "vitest";
import { COUNT, PRACTICE as PHASE } from "../../../core/shared/match.ts";
import { LOOK } from "../../../core/shared/practice.ts";
import { rngFrom } from "../../../core/shared/random.ts";
import { COURSES } from "../course.ts";
import type { DerbyFx } from "../derbySchema.ts";
import def from "../game.ts";
import { defaultContent } from "../library.ts";
import { lessonOf, type PracticeSim } from "../practice.ts";
import { IDLE } from "../schema.ts";
import { ShipSim } from "../sim.ts";

const DT = 1 / 60, LIMIT = 60, MODES = ["race", "scrap"] as const;
function match(people: string[], mode: string, seed = 4, know = new Set<string>()) {
  const content = defaultContent(), sim = new ShipSim({ content, rng: rngFrom(seed) });
  sim.toLobby(); sim.setMode(mode); sim.setBots(2); for (const id of people) sim.addPlayer(id, id);
  sim.rehearsal = { when: () => "first", kind: () => def.practice!.kind(content.modes[mode], mode), seconds: () => LIMIT, knows: (id) => know.has(id), learned: (id) => { know.add(id); }, here: () => true };
  sim.startMatch(); sim.tick(DT);
  const fx: DerbyFx[] = [];
  return { sim, content, know, fx, lesson: () => lessonOf(sim.state, content, "ann", (f) => fx.push(f)), run: (seconds: number) => { for (let t = 0; t < seconds; t += 0.05) sim.tick(0.05); } };
}
/** Points at something, like a finger does. */
const to = (sim: PracticeSim, x: number, y: number) => { const p = sim.derby.pilot("ann"), l = Math.hypot(x - p.x, y - p.y) || 1; return { ...IDLE, mx: (x - p.x) / l, my: (y - p.y) / l }; };
const rivals = (sim: PracticeSim) => [...sim.state.pilots].filter(([id]) => id !== "ann").map(([, p]) => p);

describe("practice of the race", () => {
  it("whoever points at the first ring flies through it soon, on every course, and then the others fly too", () => {
    const seen = new Set<number>();
    for (let seed = 1; seen.size < COURSES && seed < 60; seed++) {
      const live = match(["ann"], "race", seed); if (seen.has(live.sim.state.course)) continue;
      const before = JSON.stringify(live.sim.state.toJSON()), lesson = live.lesson(), { sim } = lesson; seen.add(sim.state.course);
      expect(sim.state.course).toBe(live.sim.state.course);
      let t = 0;
      for (; t < 10 && !lesson.got; t += DT) { expect(rivals(sim).every((p) => !p.vx && !p.vy)).toBe(true); lesson.step(to(sim, sim.ring.x, sim.ring.y), DT); }
      expect(t).toBeGreaterThan(1); expect(t).toBeLessThan(4);
      for (let i = 0; i < 60 * (LOOK + 3); i++) lesson.step(IDLE, DT);
      expect(rivals(sim).every((p) => Math.hypot(p.vx, p.vy) > 5)).toBe(true);
      expect(JSON.stringify(live.sim.state.toJSON())).toBe(before);
    }
    expect(seen.size).toBe(COURSES);
  });
  it("flying straight on misses the ring, and then the glove brings you back for another try", () => {
    for (let seed = 1; seed < 12; seed++) {
      const live = match(["ann"], "race", seed), lesson = live.lesson(), { sim } = lesson, a = sim.derby.pilot("ann").a, x = sim.derby.pilot("ann").x;
      for (let i = 0; i < 60 * 20 && !live.fx.some((f) => f.k === "tow"); i++) lesson.step({ ...IDLE, mx: Math.sin(a), my: Math.cos(a) }, DT);
      expect(live.fx.some((f) => f.k === "tow")).toBe(true); expect(lesson.got).toBe(false);
      expect(Math.abs(sim.derby.pilot("ann").x - x)).toBeLessThan(1);
      for (let i = 0; i < 60 * 5; i++) lesson.step(to(sim, sim.ring.x, sim.ring.y), DT);
      expect(lesson.got).toBe(true);
    }
  });
});

describe("practice of the scrapyard", () => {
  /** Points at the first one, and presses the button when they are close, or never. */
  const ram = (lesson: ReturnType<ReturnType<typeof match>["lesson"]>, seconds: number, press = true) => {
    const { sim } = lesson; let t = 0;
    for (; t < seconds && !lesson.got; t += DT) { const q = rivals(sim)[0], p = sim.derby.pilot("ann"); lesson.step({ ...to(sim, q.x, q.y), jump: press && Math.hypot(q.x - p.x, q.y - p.y) < 22 && Math.floor(t * 4) % 2 === 0 }, DT); }
    return t;
  };
  it("whoever points at the first one and rams knocks a room off soon, and then the others fight too", () => {
    for (let seed = 1; seed < 14; seed++) {
      const live = match(["ann"], "scrap", seed), before = JSON.stringify(live.sim.state.toJSON()), lesson = live.lesson(), { sim } = lesson;
      expect(ram(lesson, 12), `yard ${sim.state.course}`).toBeLessThan(5);
      expect(lesson.got).toBe(true); expect(rivals(sim)[0].lost.length).toBeGreaterThan(0);
      for (let i = 0; i < 60 * (LOOK + 3); i++) lesson.step(IDLE, DT);
      expect(rivals(sim).some((p) => Math.hypot(p.vx, p.vy) > 5)).toBe(true);
      expect(JSON.stringify(live.sim.state.toJSON())).toBe(before);
    }
  });
  it("only counts with a run-up", () => {
    const live = match(["ann"], "scrap"), lesson = live.lesson();
    ram(lesson, 20, false);
    expect([lesson.got, rivals(lesson.sim).some((p) => p.lost.length)]).toEqual([false, false]);
    // Pushed against each other there is no room for one, and the button works all the same.
    expect(ram(lesson, 12)).toBeLessThan(3);
    expect(lesson.got).toBe(true);
  });
  it("begins again when somebody won or lost", () => {
    const live = match(["ann"], "scrap"), lesson = live.lesson(), { sim } = lesson;
    ram(lesson, 12);
    for (const p of sim.state.pilots.values()) p.pest = p !== sim.derby.pilot("ann");
    for (let i = 0; i < 60 * 3; i++) lesson.step(IDLE, DT);
    expect(lesson.tries).toBe(1); expect(rivals(sim).every((p) => !p.pest && !p.lost.length)).toBe(true); expect(lesson.got).toBe(true);
  });
});

describe("practice of your own ship", () => {
  it.each(MODES)("%s: whoever does nothing never gets it, and nothing comes for them", (mode) => {
    const live = match(["ann"], mode), lesson = live.lesson(), where = () => JSON.stringify([...lesson.sim.state.pilots.values()].map((p) => [p.x, p.y, p.a])), at = where();
    for (let i = 0; i < 60 * LIMIT; i++) lesson.step(IDLE, DT);
    expect([lesson.got, lesson.tries, live.fx.length]).toEqual([false, 0, 0]);
    expect(where()).toBe(at);
  });
  it.each(MODES)("%s: you fly the ship of the match, and a whole minute goes well", (mode) => {
    const live = match(["ann"], mode), lesson = live.lesson(), { state } = live.sim, ship = state.loaners.get("ann") ?? state.ships.get("ann")!, mine = lesson.sim.state.ships.get("ann")!;
    expect(mine).not.toBe(ship);
    for (const k of ["rooms", "pieces", "stickers", "authors", "gold", "hull"] as const) expect(mine[k].toJSON(), k).toEqual(ship[k].toJSON());
    lesson.sim.done = true;
    for (let i = 0; i < 60 * LIMIT; i++) lesson.step({ ...IDLE, mx: Math.sin(i / 90), my: Math.cos(i / 70), jump: i % 50 < 5 }, DT);
  });
});

describe("before a match with your own ship", () => {
  it.each(MODES)("%s waits for everybody who practises, and then it counts down and begins", (mode) => {
    const { sim, run, know } = match(["ann", "bob"], mode);
    expect(sim.state).toMatchObject({ phase: "countdown", practice: PHASE.on });
    sim.setProfile("ann", { ready: true }); run(5);
    expect(sim.state.practice).toBe(PHASE.on);
    sim.setProfile("bob", { ready: true }); run(0.1);
    expect(sim.state).toMatchObject({ phase: "countdown", practice: PHASE.over });
    expect([...know]).toEqual(["ann", "bob"]);
    run(COUNT + 1.2);
    expect(sim.state.phase).toBe("playing");
  });
  it("walking around on the ships has no practice, because the ship teaches that itself", () => {
    for (const mode of ["hangout", "tour"]) expect(match(["ann"], mode).sim.state.practice).toBe(PHASE.none);
  });
});
