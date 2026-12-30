import { describe, expect, it } from "vitest";
import { LOOK } from "../../../core/shared/practice.ts";
import { rescueStep } from "../client/rescue.ts";
import game from "../game.ts";
import { defaultContent } from "../library.ts";
import { lessonOf, type PracticeSim } from "../practice.ts";
import { IDLE, type Fx } from "../schema.ts";
import { ElasticSim } from "../sim.ts";

const content = defaultContent(), DT = 1 / 60;
function live(level = "disc", mode = "pairs") {
  const sim = new ElasticSim({ content, rng: () => 0.5 });
  sim.toLobby(); sim.addPlayer("ann", "Ann"); sim.addPlayer("bob", "Bob"); sim.setMode(mode); sim.setLevel(level); sim.startMatch();
  return sim;
}
const me = (s: PracticeSim) => s.state.players.get("ann")!;
function arrow(sim: PracticeSim) {
  const from = me(sim), partner = sim.state.players.get(sim.partner)!;
  const step = rescueStep(from, [partner], sim.safeAt.bind(sim), sim.rules.playerRadius);
  if (!step) return null;
  const dx = step.x - from.x, dy = step.y - from.y, d = Math.hypot(dx, dy);
  return { ...IDLE, mx: dx / d, my: dy / d };
}
function followArrow(lesson: ReturnType<typeof lessonOf>) {
  for (let i = 0; i < 60; i++) {
    const walk = arrow(lesson.sim);
    if (!walk) break;
    lesson.step(walk, DT);
  }
  expect(arrow(lesson.sim)).toBeNull();
}
const rivals = (s: PracticeSim) => [...s.state.players.values()].filter((p) => s.isRival(p));
const every = Object.keys(content.modes).flatMap((mode) => Object.keys(content.levels).map((level) => [mode, level]));

describe("practice of Elastic", () => {
  it.each(every)("%s on %s: one other group stands close by, with their back to the edge, and you keep your colour", (mode, level) => {
    const match = live(level, mode), { sim } = lessonOf(match.state, content, "ann", () => {}), p = me(sim), size = content.modes[mode].groupSize;
    expect(sim.state.players.size).toBe(size * 2); expect(rivals(sim).length).toBe(size);
    expect(p.team).toBe(match.state.players.get("ann")!.team);
    for (const q of rivals(sim)) {
      const d = Math.hypot(q.x - p.x, q.y - p.y); expect(d).toBeGreaterThan(2); expect(d).toBeLessThan(5.5);
      expect(sim.solidAt(q.x, q.y)).toBe(true); expect(sim.solidAt(q.x, q.y - 3)).toBe(false);
    }
    // Everybody else in your group has floor below their feet too.
    for (const q of sim.state.players.values()) expect(sim.solidAt(q.x, q.y)).toBe(true);
  });
  it.each(every)("%s on %s: whoever does nothing never gets it, and nothing happens to them", (mode, level) => {
    const seen: Fx[] = [], lesson = lessonOf(live(level, mode).state, content, "ann", (f) => seen.push(f)), at = rivals(lesson.sim).map((p) => [p.x, p.y]);
    for (let t = 0; t < LOOK - 0.1; t += DT) lesson.step(IDLE, DT);
    expect(rivals(lesson.sim).map((p) => [p.x, p.y])).toEqual(at);
    for (let t = 0; t < 60; t += DT) lesson.step(IDLE, DT);
    expect(lesson.got).toBe(false); expect(seen).toEqual([]);
  });
  it.each(every)("%s on %s: whoever only walks straight ahead never gets it", (mode, level) => {
    const lesson = lessonOf(live(level, mode).state, content, "ann", () => {});
    for (let t = 0; t < 20; t += DT) lesson.step({ ...IDLE, my: -1 }, DT);
    expect(lesson.sim.step).toBe(1); expect(lesson.got).toBe(false);
  });
  it.each(every)("%s on %s: walk apart and sweep, then yank your partner back up, and then they play too", (mode, level) => {
    const match = live(level, mode), before = JSON.stringify(match.state.toJSON());
    for (const apart of [0.16, 0.25]) {
      const outs: string[] = [], lesson = lessonOf(match.state, content, "ann", (f) => { if (f.k === "out") outs.push(f.by); });
      let t = 0;
      for (; t < 6 && lesson.sim.step === 1; t += DT) lesson.step({ ...IDLE, ...(t < apart ? { mx: -1 } : { my: -1 }) }, DT);
      // That was only the first half. Your partner goes over the edge and stays there until you help.
      expect(lesson.got).toBe(false); expect(lesson.sim.step).toBe(2);
      const low = () => lesson.sim.state.players.get(lesson.sim.partner)!.hang > 0;
      for (t = 0; t < 2.6 && !low(); t += DT) lesson.step(IDLE, DT);
      for (let i = 0; i < 60 * 6; i++) lesson.step(IDLE, DT);
      expect(low()).toBe(true); expect(lesson.got).toBe(false);
      followArrow(lesson);
      for (t = 0; t < 4 && !lesson.got; t += DT) lesson.step({ ...IDLE, yank: true }, DT);
      expect(lesson.got).toBe(true); expect(low()).toBe(false);
      // Not back over the edge right away.
      for (t = 0; t < 0.5; t += DT) { lesson.step(IDLE, DT); expect(low()).toBe(false); } expect(lesson.sim.step).toBe(3);
      const moved = rivals(lesson.sim);
      for (let i = 0; i < 60 * 20; i++) lesson.step(IDLE, DT);
      // They really fell, and it was your group.
      expect(lesson.sim.isRival(lesson.sim.state.players.get(outs[0])!)).toBe(false);
      expect(moved.length).toBeGreaterThan(0);
      expect(lesson.sim.state.phase).toBe("playing");
    }
    // The match itself noticed nothing.
    expect(JSON.stringify(match.state.toJSON())).toBe(before);
  });
  it.each(every)("%s on %s: a short pull needs another try from further in", (mode, level) => {
    const lesson = lessonOf(live(level, mode).state, content, "ann", () => {}), { sim } = lesson, you = me(sim);
    for (let t = 0; t < 6 && sim.step === 1; t += DT) lesson.step({ ...IDLE, ...(t < 0.25 ? { mx: -1 } : { my: -1 }) }, DT);
    const p = sim.state.players.get(sim.partner)!; for (let t = 0; t < 3 && !p.hang; t += DT) lesson.step(IDLE, DT);
    let edge = you.y; while (sim.solidAt(you.x, edge)) edge -= 0.05;
    Object.assign(you, { y: edge + 0.15, vx: 0, vy: 0, mx: 0, my: 0 });
    Object.assign(p, { x: you.x, y: edge - 1.55, vx: 0, vy: 0 });
    expect(arrow(sim)).not.toBeNull();
    lesson.step({ ...IDLE, yank: true }, DT);
    for (let t = 0; t < 1; t += DT) lesson.step(IDLE, DT);
    expect(lesson.got).toBe(false); expect(p.hang).toBeGreaterThan(0);
    expect(arrow(sim)).not.toBeNull();
    followArrow(lesson);
    for (let t = 0; t < 4 && !lesson.got; t += DT) lesson.step({ ...IDLE, yank: true }, DT);
    expect(lesson.got).toBe(true); expect(sim.solidAt(p.x, p.y)).toBe(true);
  });
  it("a band knocked back during rescue practice cannot sweep the learner", () => {
    const lesson = lessonOf(live("ruins", "trios").state, content, "ann", () => {}), { sim } = lesson;
    sim.sweep();
    const [id] = [...sim.state.players].find(([, p]) => sim.isRival(p))!, you = me(sim);
    sim.push("ann", 1, 0, 5, id);
    expect(you.vx).toBe(0);
    sim.wake();
    sim.push("ann", 1, 0, 5, id);
    expect(you.vx).toBeGreaterThan(0);
  });
  it("only pulling or only standing on the other side does not count", () => {
    for (const cmd of [{ yank: true }, { my: 1 }]) {
      const lesson = lessonOf(live().state, content, "ann", () => {});
      for (let t = 0; t < 15; t += DT) lesson.step({ ...IDLE, ...cmd }, DT);
      expect(lesson.got).toBe(false);
    }
  });
  it("your partner saves you when you go over the edge", () => {
    const seen: string[] = [], lesson = lessonOf(live().state, content, "ann", (f) => { if (f.k === "yank") seen.push(...f.to); }), p = me(lesson.sim);
    // Just over the edge, with the band still on.
    p.y -= 5.4; expect(lesson.sim.solidAt(p.x, p.y)).toBe(false);
    for (let t = 0; t < 3; t += DT) lesson.step(IDLE, DT);
    expect(seen).toContain("ann"); expect(p.falls).toBe(0);
    expect(lesson.sim.solidAt(p.x, p.y)).toBe(true); expect(p.alive).toBe(true); expect(lesson.got).toBe(false);
  });
  it("is the same for pairs and trios", () => {
    expect(new Set(Object.entries(content.modes).map(([id, m]) => game.practice!.kind(m as never, id)))).toEqual(new Set(["elastic"]));
  });
});
