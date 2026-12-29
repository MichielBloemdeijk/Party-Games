import { describe, expect, it } from "vitest";
import { LOOK } from "../../../core/shared/practice.ts";
import { defaultContent } from "../library.ts";
import { eyeOf, tallness } from "../move.ts";
import { lessonOf, type PracticeSim } from "../practice.ts";
import { IDLE, type Command, type Player } from "../schema.ts";
import { PaintSim } from "../sim.ts";

const content = defaultContent(), DT = 1 / 60;
function live(level = "street", mode = "splatrace", cls = "allrounder") {
  const sim = new PaintSim({ content, rng: () => 0.5 });
  sim.toLobby(); sim.addPlayer("ann", "Ann"); sim.addPlayer("bob", "Bob"); sim.setProfile("ann", { cls }); sim.setMode(mode); sim.setLevel(level); sim.startMatch();
  return sim;
}
const me = (s: PracticeSim) => s.state.players.get("ann")!;
const others = (s: PracticeSim) => [...s.state.players].filter(([id]) => id !== "ann").map(([, p]) => p);
const sees = (s: PracticeSim, p: Player, q: Player) => { const e = eyeOf(p); return s.clear(e.x, e.y, e.z, q.x, q.y, q.z + tallness(q) * 0.6); };
/** Somebody who turns to the closest one and keeps the button down. */
function shoot(s: PracticeSim): Command {
  const p = me(s), [q] = others(s).filter((o) => o.alive).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y)), d = Math.hypot(q.x - p.x, q.y - p.y);
  return { ...IDLE, aim: Math.atan2(q.y - p.y, q.x - p.x), pitch: Math.atan2(-0.4 + d * 0.012, d), a: true };
}

describe("practice of Splat", () => {
  it.each(Object.keys(content.levels))("%s: somebody stands in plain sight right in front of you", (level) => {
    const { sim } = lessonOf(live(level).state, content, "ann", () => {}), p = me(sim), [q] = others(sim), d = Math.hypot(q.x - p.x, q.y - p.y);
    expect(sim.state.level).toBe(level);
    expect(d).toBeGreaterThan(5); expect(d).toBeLessThan(10);
    expect(sees(sim, p, q)).toBe(true);
    expect(Math.cos(p.aim - Math.atan2(q.y - p.y, q.x - p.x))).toBeGreaterThan(0.99);
  });
  it("lets you look first, and nobody shoots until you splatted somebody", () => {
    const shots: string[] = [], lesson = lessonOf(live().state, content, "ann", (f) => { if (f.k === "shot") shots.push(f.id); }), at = others(lesson.sim).map((p) => [p.x, p.y]);
    for (let t = 0; t < LOOK - 0.1; t += DT) lesson.step(IDLE, DT);
    expect(others(lesson.sim).map((p) => [p.x, p.y])).toEqual(at);
    for (let t = 0; t < 60; t += DT) lesson.step(IDLE, DT);
    expect(shots).toEqual([]); expect(lesson.got).toBe(false); expect(me(lesson.sim).alive).toBe(true);
  });
  it.each(Object.keys(content.classes).flatMap((cls) => ["splatrace", "teamsplat", "elimination", "onehit"].map((mode) => [cls, mode])))("%s in %s: whoever aims and shoots gets it soon, and then they shoot back", (cls, mode) => {
    const match = live("street", mode, cls), before = JSON.stringify(match.state.toJSON()), shots = new Set<string>(), lesson = lessonOf(match.state, content, "ann", (f) => { if (f.k === "shot") shots.add(f.id); });
    let t = 0;
    for (; t < 14 && !lesson.got; t += DT) lesson.step(shoot(lesson.sim), DT);
    expect(lesson.got).toBe(true);
    // Easy bots take their time to find somebody who stands still, most of all between houses.
    for (let i = 0; i < 60 * 80 && shots.size < 2; i++) lesson.step(IDLE, DT);
    expect(shots.size).toBeGreaterThan(1);
    expect(lesson.sim.state.phase).toBe("playing");
    // The match itself noticed nothing.
    expect(JSON.stringify(match.state.toJSON())).toBe(before);
  });
  it.each(["gungame", "sticks", "lastball", "infected", "flags", "battle"])("%s: you hold what the match starts with, and it is only about splats", (mode) => {
    const { sim } = lessonOf(live(content.modes[mode].level || "dock", mode).state, content, "ann", () => {});
    expect(me(sim).kit).toBe({ gungame: "pistol", sticks: "sticks" }[mode] ?? ""); expect(sim.state.players.size).toBe(4); expect(sim.mode.goal).toBe("splats");
    let t = 0; const lesson = lessonOf(live("street", mode).state, content, "ann", () => {}); for (; t < 20 && !lesson.got; t += DT) lesson.step(shoot(lesson.sim), DT);
    expect(lesson.got).toBe(true);
  });
  it("is not there for free play, and is the same for all other modes", async () => {
    const { default: def } = await import("../game.ts"), kinds = Object.entries(content.modes).map(([id, m]) => [id, def.practice!.kind(m as never, id)]);
    expect(kinds.filter(([, k]) => !k)).toEqual([["practice", ""]]);
    expect(new Set(kinds.map(([, k]) => k)).size).toBe(2);
  });
});
