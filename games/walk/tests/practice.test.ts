import { describe, expect, it } from "vitest";
import { LOOK } from "../../../core/shared/practice.ts";
import { practicePole } from "../client/cues.ts";
import def from "../game.ts";
import { defaultContent } from "../library.ts";
import { buttonAt, polesOf, seatAt } from "../move.ts";
import { lessonOf, type PracticeSim } from "../practice.ts";
import { HANDLE, IDLE, LIT, REST, type Command, type Fx } from "../schema.ts";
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
    go(12, () => play(s)); expect(s.part).toBeGreaterThan(1);
  });
  it("guides a rider to the rear pole without changing its number in the match", () => {
    const match = live(); match.setBots(2); match.startMatch();
    const lesson = lessonOf(match.state, content, "ann", () => {}), s = lesson.sim, p = me(s);
    expect(s.state.poles).toBe(match.state.poles);
    const [front, back] = polesOf(match.state.poles);
    for (let t = 0; t < 14 && s.part === 1; t += DT) lesson.step(play(s), DT);
    expect(s.part).toBe(2);
    for (let t = 0; t < 6 && s.state.what === REST; t += DT) lesson.step({ ...IDLE, mx: -1, my: 0.3 }, DT);
    expect(s.state.what).toBe(LIT);
    expect(practicePole(s.state.poles, p)).toEqual(back);
    for (let t = 0; t < 2 && !p.held; t += DT) lesson.step(learn(s), DT);
    expect(p.held).toBe(2);
    expect(match.ground("ann").poles).toEqual([front, back]);
  });
  /** Does what the step asks: swing, hold the nearest pole, or keep a hand on STOP for a moment. */
  function learn(s: PracticeSim): Command {
    const p = me(s), t = s.state; if (s.part === 1) return play(s); if (p.up || p.seat || t.what === REST) return IDLE;
    if (p.held > HANDLE) return { ...IDLE, a: t.what === LIT && t.grown < 1 }; if (p.held) return { ...IDLE, a: true };
    const [x, y] = s.part === 3 && t.what === LIT ? buttonAt(t.lit, t.long, t.wide, t.wheels.length) : practicePole(t.poles, p)!, d = Math.hypot(x - p.x, y - p.y);
    return { ...IDLE, mx: (x - p.x) / d, my: (y - p.y) / d, a: d < 0.8 };
  }
  it.each(Object.keys(content.modes))("%s: first the wheel, then a pole, then STOP, and after that the others play too", (mode) => {
    const match = live(mode), before = JSON.stringify(match.state.toJSON()), seen: Fx[] = [], parts: number[] = [], lesson = lessonOf(match.state, content, "ann", (f) => { seen.push(f); });
    let t = 0;
    for (; t < 40 && !lesson.got; t += DT) { lesson.step(learn(lesson.sim), DT); if (parts.at(-1) !== lesson.sim.part) parts.push(lesson.sim.part); }
    expect(lesson.got).toBe(true); expect(parts).toEqual([1, 2, 3]); expect(t).toBeLessThan(28);
    // One bell of somebody else, and one of you, and that one throws them all out.
    expect(seen.filter((f) => f.k === "ding").map((f) => (f as { id: string }).id === "ann")).toEqual([false, true]);
    for (let i = 0; i < 60 * 4; i++) lesson.step(IDLE, DT);
    const stops = seen.filter((f): f is Extract<Fx, { k: "stop" }> => f.k === "stop"); expect(stops.at(-1)!.n).toBe(3);
    seen.length = 0; for (let i = 0; i < 60 * 25; i++) lesson.step(IDLE, DT);
    expect(seen.some((f) => f.k === "ding" && f.id !== "ann")).toBe(true); expect(seen.some((f) => f.k === "seat" && f.id !== "ann")).toBe(true);
    expect(lesson.sim.content.bell.main.warn).toBe(content.bell.main.warn); expect(lesson.sim.state.phase).toBe("playing");
    // The match itself noticed nothing.
    expect(JSON.stringify(match.state.toJSON())).toBe(before);
  });
  it("rings again until you hold on, and never gives STOP to somebody who does nothing", () => {
    const seen: Fx[] = [], lesson = lessonOf(live().state, content, "ann", (f) => { seen.push(f); }), s = lesson.sim;
    for (let t = 0; t < 14 && s.part === 1; t += DT) lesson.step(play(s), DT);
    expect(s.part).toBe(2);
    for (let t = 0; t < 45; t += DT) lesson.step(IDLE, DT);
    expect(s.part).toBe(2); expect(seen.filter((f) => f.k === "ding").length).toBeGreaterThan(2); expect(lesson.got).toBe(false);
  });
  it("is the same for all modes", () => {
    expect(new Set(Object.entries(content.modes).map(([id, m]) => def.practice!.kind(m as never, id)))).toEqual(new Set(["nightbus"]));
  });
});
