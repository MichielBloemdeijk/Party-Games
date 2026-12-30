import { describe, expect, it } from "vitest";
import { LOOK } from "../../../core/shared/practice.ts";
import { offer, pay, pileOf } from "../forge.ts";
import { defaultContent } from "../library.ts";
import { lessonOf, type PracticeSim } from "../practice.ts";
import { IDLE, type CellsMessage, type Command, type Fx } from "../schema.ts";
import { BreachSim } from "../sim.ts";
import { KINDS, isGear } from "../spec.ts";

const DT = 1 / 60;
function live({ level = "mountain", mode = "clans", teams = 2, bob = true, change = (_: ReturnType<typeof defaultContent>) => {} } = {}) {
  const content = defaultContent(); content.modes[mode].teams = teams; change(content);
  const sim = new BreachSim({ content, rng: () => 0.4 });
  sim.toLobby(); if (bob) sim.addPlayer("bob", "Bob"); sim.addPlayer("ann", "Ann"); sim.setMode(mode); sim.setLevel(level); sim.setBots(3); sim.startMatch();
  return { content, sim };
}
const begin = (m: ReturnType<typeof live>, show: (f: Fx) => void = () => {}, map?: (c: CellsMessage) => void) => lessonOf(m.sim.state, m.content, "ann", show, map);
/** Somebody who does what the arrow says. */
function follow(s: PracticeSim, now = 0): Command {
  const p = s.you, to = s.step;
  if (!to) return IDLE;
  if (to.what === "forge") return { ...IDLE, aim: p.aim, act: now % 2 ? KINDS.indexOf("sword") + 1 : 0 };
  const x = to.x - p.x, y = to.y - p.y, d = Math.hypot(x, y);
  return { ...IDLE, aim: Math.atan2(y, x), dist: d, mx: d > 1 ? x / d : 0, my: d > 1 ? y / d : 0, use: true };
}

describe("practice of Breach", () => {
  it.each(["mountain", "lava", "cavern", "honeycomb"].flatMap((level) => [2, 3, 4].map((teams): [string, number] => [level, teams])))("%s with %i clans: rock in front of you, the forge next to you, and somebody close behind the rock", (level, teams) => {
    for (const bob of [true, false]) {
      const m = live({ level, teams, bob }), { sim } = begin(m), p = sim.you, q = sim.them, step = sim.step!;
      expect(p.team).toBe(m.sim.state.players.get("ann")!.team); expect(q.team).not.toBe(p.team);
      expect(step.what).toBe("dig"); expect(Math.hypot(step.x - p.x, step.y - p.y)).toBeLessThan(1.4);
      expect(Math.cos(p.aim - Math.atan2(step.y - p.y, step.x - p.x))).toBeGreaterThan(0.99);
      const f = sim.cave.forges[p.team]; expect(Math.hypot(f.x - p.x, f.y - p.y)).toBeLessThan(sim.rules.forgeReach);
      // Upright on a phone you see about four blocks to each side.
      expect(Math.hypot(q.x - p.x, q.y - p.y)).toBeLessThan(3.8); expect(sim.clear(p.x, p.y, q.x, q.y)).toBe(false);
    }
  });
  it("lets you look first, and nobody comes until you did it", () => {
    const lesson = begin(live()), { sim } = lesson, at = [sim.them.x, sim.them.y, sim.them.aim, sim.them.swings];
    for (let t = 0; t < 60; t += DT) lesson.step(IDLE, DT);
    expect([sim.them.x, sim.them.y, sim.them.aim, sim.them.swings]).toEqual(at);
    expect([lesson.got, lesson.tries, sim.you.hp]).toEqual([false, 0, sim.rules.health]);
  });
  it.each([2, 3, 4].flatMap((teams) => ["shared", "personal"].map((materials): [number, string] => [teams, materials])))("%i clans, %s materials: whoever does it gets it soon, and after that they come for you", (teams, materials) => {
    const m = live({ teams, change: (c) => { c.world.main.materials = materials as "shared"; c.world.main.gear = materials as "shared"; } }), before = JSON.stringify(m.sim.state.toJSON()), lesson = begin(m), { sim } = lesson, seen: string[] = [];
    let t = 0;
    for (let n = 0; t < 12 && !lesson.got; t += DT, n++) { const w = sim.step?.what; if (w && w !== seen.at(-1)) seen.push(w); lesson.step(follow(sim, n), DT); }
    expect(lesson.got).toBe(true); expect(t).toBeLessThan(8); expect(t).toBeGreaterThan(LOOK);
    expect(seen).toEqual(["dig", "forge", "dig", "fight"]);
    // And now they walk to you.
    sim.you.x = sim.cave.spot(sim.you.team, 5, sim.cave.mid).x;
    for (let i = 0; i < 60 * 9; i++) lesson.step({ ...IDLE, aim: sim.you.aim }, DT);
    expect(sim.you.hp).toBeLessThan(sim.rules.health); expect(sim.you.alive).toBe(true);
    // Their core is there too, and after that it begins again.
    for (let n = 0, u = 0; u < 60 && !lesson.tries; u += DT, n++) lesson.step(follow(sim, n), DT);
    expect(lesson.tries).toBe(1); expect(sim.step!.what).toBe("dig"); expect(lesson.got).toBe(true);
    // The match itself noticed nothing.
    expect(JSON.stringify(m.sim.state.toJSON())).toBe(before);
  });
  it("guides you to the core again when you keep practising after success", () => {
    const lesson = begin(live());
    for (let attempt = 0; attempt < 2; attempt++) {
      const hints = new Set<string>();
      for (let n = 0; n * DT < 25 && lesson.tries === attempt; n++) {
        const step = lesson.sim.step;
        if (step) hints.add(step.what);
        lesson.step(follow(lesson.sim, n), DT);
      }
      expect([...hints]).toEqual(["dig", "forge", "fight", "core"]);
      expect(lesson.tries).toBe(attempt + 1);
      expect(lesson.got).toBe(true);
    }
  });
  it("asks for both: making something and winning a fight", () => {
    const lesson = begin(live()), { sim } = lesson;
    for (let i = 0; i < 60 * 12; i++) { const c = follow(sim, i); lesson.step(sim.step?.what === "forge" ? { ...follow(sim, i), act: 0, use: true, aim: sim.you.aim, mx: Math.cos(sim.you.aim) } : c, DT); }
    expect(sim.you.kos).toBeGreaterThan(0); expect(lesson.got).toBe(false);
    lesson.step({ ...IDLE, act: KINDS.indexOf("sword") + 1 }, DT);
    expect(lesson.got).toBe(false);
  });
  it("lets you pay for the sword and nothing else, after the first timber", () => {
    const lesson = begin(live()), { sim } = lesson, can = () => KINDS.filter((k) => { const o = offer(sim.content, sim.state, sim.you, k); return o && pay(pileOf(sim.content, sim.state, sim.you), o.cost, sim.rules.swap); });
    expect(can()).toEqual([]);
    for (let i = 0; i < 90 && sim.step?.what === "dig"; i++) lesson.step(follow(sim), DT);
    expect(can()).toEqual(["sword"]); expect(can().every(isGear)).toBe(true);
  });
  it("shows the whole map at the start, and then only what changes", () => {
    const got: CellsMessage[] = [], lesson = begin(live(), undefined, (m) => got.push(m));
    expect(got.length).toBe(1); expect("all" in got[0] && got[0].all.length).toBe(lesson.sim.cells.length);
    for (let i = 0; i < 90; i++) lesson.step(follow(lesson.sim, i), DT);
    expect(got.length).toBeGreaterThan(1); expect(got.slice(1).every((m) => "at" in m)).toBe(true);
  });
  it("is the same for every mode", async () => {
    const { default: def } = await import("../game.ts"), { modes } = defaultContent();
    expect(new Set(Object.entries(modes).map(([id, m]) => def.practice!.kind(m as never, id)))).toEqual(new Set(["breach"]));
  });
});
