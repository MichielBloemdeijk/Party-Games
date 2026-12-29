import { describe, expect, it } from "vitest";
import { LOOK } from "../../../core/shared/practice.ts";
import def from "../game.ts";
import { defaultContent } from "../library.ts";
import { seatAt } from "../move.ts";
import { lessonOf, type PracticeSim } from "../practice.ts";
import { IDLE, type Command, type Fx } from "../schema.ts";
import { BusSim } from "../sim.ts";

const content = defaultContent(), DT = 1 / 60;
function live(mode = "night", level = "heath") {
  const sim = new BusSim({ content, rng: () => 0.5 });
  sim.toLobby(); sim.addPlayer("ann", "Ann"); sim.addPlayer("bob", "Bob"); sim.setMode(mode); sim.setLevel(level); sim.startMatch();
  return sim;
}
const me = (s: PracticeSim) => s.state.players.get("ann")!;
const others = (s: PracticeSim) => [...s.state.players].filter(([id]) => id !== "ann").map(([, p]) => p);
/** Somebody who walks to the wheel, and swings it once a second. */
function play(s: PracticeSim): Command {
  const p = me(s), [x, y] = seatAt(0, s.state.long);
  return p.seat ? { ...IDLE, my: s.state.time % 1.2 < 0.6 ? 1 : 0 } : { ...IDLE, mx: Math.sign(x - p.x), my: Math.abs(y - p.y) > 0.3 ? Math.sign(y - p.y) : 0 };
}

describe("practice of the night bus", () => {
  it.each(Object.keys(content.levels))("%s: the wheel is free and right in front of you", (level) => {
    const { sim } = lessonOf(live("night", level).state, content, "ann", () => {}), p = me(sim), [x, y] = seatAt(0, sim.state.long);
    expect(sim.state.level).toBe(level); expect(sim.state.wheels[0].driver).toBe("");
    expect(Math.hypot(x - p.x, y - p.y)).toBeLessThan(6); expect(others(sim).every((o) => o.x < p.x - 1.5)).toBe(true);
  });
  it("lets you look first, and nobody takes the wheel from you or presses STOP before you did it", () => {
    const seen: Fx[] = [], lesson = lessonOf(live().state, content, "ann", (f) => { seen.push(f); }), at = others(lesson.sim).map((p) => [p.x, p.y]);
    for (let t = 0; t < LOOK - 0.1; t += DT) lesson.step(IDLE, DT);
    expect(others(lesson.sim).map((p) => [p.x, p.y])).toEqual(at);
    for (let t = 0; t < 60; t += DT) lesson.step(IDLE, DT);
    expect(seen.filter((f) => ["ding", "lit"].includes(f.k))).toEqual([]);
    expect(lesson.sim.state.wheels[0].driver).toBe("");
    expect(lesson.got).toBe(false); expect(me(lesson.sim).up).toBe(0);
  });
  it("somebody shows how it goes when you do nothing, and leaves the wheel to you as soon as you come", () => {
    const seen: Fx[] = [], lesson = lessonOf(live().state, content, "ann", (f) => { seen.push(f); }), s = lesson.sim, go = (secs: number, cmd: () => Command) => { for (let t = 0; t < secs; t += DT) lesson.step(cmd(), DT); };
    go(LOOK + 5, () => IDLE); expect(seen.some((f) => f.k === "seat")).toBe(false);
    go(8, () => IDLE); expect(seen.some((f) => f.k === "seat" && f.id !== "ann")).toBe(true); expect(seen.some((f) => f.k === "swing")).toBe(true); expect(lesson.got).toBe(false);
    go(12, () => play(s)); expect(lesson.got).toBe(true);
  });
  it.each(Object.keys(content.modes))("%s: whoever swings the wheel gets it soon, and then the others play too", (mode) => {
    const match = live(mode), before = JSON.stringify(match.state.toJSON()), seen: Fx[] = [], lesson = lessonOf(match.state, content, "ann", (f) => { seen.push(f); });
    let t = 0;
    for (; t < 14 && !lesson.got; t += DT) lesson.step(play(lesson.sim), DT);
    expect(lesson.got).toBe(true);
    for (let i = 0; i < 60 * 20; i++) lesson.step(IDLE, DT);
    expect(seen.some((f) => f.k === "ding" && f.id !== "ann")).toBe(true); expect(seen.some((f) => f.k === "seat" && f.id !== "ann")).toBe(true);
    expect(lesson.sim.state.phase).toBe("playing");
    // The match itself noticed nothing.
    expect(JSON.stringify(match.state.toJSON())).toBe(before);
  });
  it("is the same for all modes", () => {
    expect(new Set(Object.entries(content.modes).map(([id, m]) => def.practice!.kind(m as never, id)))).toEqual(new Set(["nightbus"]));
  });
});
