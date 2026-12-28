import { describe, expect, it } from "vitest";
import { CARD, PRACTICE } from "../../../core/shared/match.ts";
import { LOOK } from "../../../core/shared/practice.ts";
import game from "../game.ts";
import { defaultContent } from "../library.ts";
import { lessonOf, type PracticeSim } from "../practice.ts";
import { IDLE, type Command, type Fx } from "../schema.ts";
import { Sim } from "../sim.ts";

const content = defaultContent(), DT = 1 / 60;
function live(level = "disc", mode = "korace", cls = "allrounder") {
  const sim = new Sim({ content, rng: () => 0.5 });
  sim.toLobby(); sim.addPlayer("ann", "Ann"); sim.addPlayer("bob", "Bob"); sim.setProfile("ann", { cls }); sim.setMode(mode); sim.setLevel(level); sim.startMatch();
  return sim;
}
const me = (s: PracticeSim) => s.state.players.get("ann")!;
const others = (s: PracticeSim) => [...s.state.players].filter(([id]) => id !== "ann").map(([, p]) => p);
/** Somebody who points at the first one and keeps the button down. */
function shoot(s: PracticeSim): Command { const p = me(s), [q] = others(s); return { ...IDLE, aim: Math.atan2(q.y - p.y, q.x - p.x), a: true }; }
const played = ["korace", "laststanding", "teamkorace", "shootout", "elimination"];

describe("practice of Crumble", () => {
  it.each(Object.keys(content.levels))("%s: somebody stands close by, right in front of you", (level) => {
    const { sim } = lessonOf(live(level).state, content, "ann", () => {}), p = me(sim), [q] = others(sim), d = Math.hypot(q.x - p.x, q.y - p.y);
    expect(sim.state.level).toBe(level);
    expect(d).toBeGreaterThan(3); expect(d).toBeLessThan(7);
    expect(Math.cos(p.aim - Math.atan2(q.y - p.y, q.x - p.x))).toBeGreaterThan(0.99);
    // Everybody has a place of their own.
    const all = [...sim.state.players.values()];
    for (const a of all) for (const b of all) if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(1.5);
  });
  it.each(["korace", "shootout"])("%s: lets you look first, and whoever does nothing never gets it and is left alone", (mode) => {
    const seen: Fx[] = [], lesson = lessonOf(live("disc", mode).state, content, "ann", (f) => seen.push(f)), at = others(lesson.sim).map((p) => [p.x, p.y]);
    for (let t = 0; t < LOOK - 0.1; t += DT) lesson.step(IDLE, DT);
    expect(others(lesson.sim).map((p) => [p.x, p.y])).toEqual(at);
    for (let t = 0; t < 60; t += DT) lesson.step(IDLE, DT);
    expect(lesson.got).toBe(false); expect(me(lesson.sim).alive).toBe(true);
    expect(seen.filter((f) => f.k === "shot" || f.k === "hit" || f.k === "fall")).toEqual([]);
  });
  it.each(Object.keys(content.classes).flatMap((cls) => played.map((mode) => [cls, mode])))("%s in %s: whoever aims and shoots gets it soon, and then they play too", (cls, mode) => {
    const match = live("disc", mode, cls), before = JSON.stringify(match.state.toJSON()), shots = new Set<string>(), lesson = lessonOf(match.state, content, "ann", (f) => { if (f.k === "shot" && "id" in f) shots.add(String(f.id)); });
    let t = 0;
    for (; t < 10 && !lesson.got; t += DT) lesson.step(shoot(lesson.sim), DT);
    expect(lesson.got).toBe(true); expect(t).toBeLessThan(5);
    for (let i = 0; i < 60 * 20; i++) lesson.step(IDLE, DT);
    expect(lesson.sim.state.phase).toBe("playing");
    // The match itself noticed nothing.
    expect(JSON.stringify(match.state.toJSON())).toBe(before);
  });
  it("also works on every level", () => {
    for (const level of Object.keys(content.levels)) for (const mode of ["korace", "shootout"]) {
      const lesson = lessonOf(live(level, mode).state, content, "ann", () => {});
      for (let t = 0; t < 6 && !lesson.got; t += DT) lesson.step(shoot(lesson.sim), DT);
      expect([level, mode, lesson.got]).toEqual([level, mode, true]);
    }
  });
  it("lets you try another fighter without beginning again", () => {
    const { sim } = lessonOf(live().state, content, "ann", () => {}), last = Object.keys(content.classes).at(-1)!;
    sim.setClass("ann", last);
    expect(me(sim).cls).toBe(last);
  });
  it("is there once for knocking off and once for shooting down, and not for free play", () => {
    const kinds = Object.entries(content.modes).map(([id, m]) => [id, game.practice!.kind(m as never, id)] as const);
    expect(new Set(kinds.map(([, k]) => k))).toEqual(new Set(["crumble", "shootout", ""]));
    for (const [id, k] of kinds) expect(k === "").toBe(content.modes[id].winBy === "none");
  });
  /** Two people who wait in the lobby and then start. */
  function party(when: "always" | "first" | "never", known: boolean) {
    const sim = new Sim({ content, rng: () => 0.5 });
    sim.toLobby(); sim.addPlayer("ann", "Ann"); sim.addPlayer("bob", "Bob"); sim.setMode("korace"); sim.setLevel("disc");
    sim.rehearsal = { when: () => when, kind: () => "crumble", seconds: () => 60, knows: () => known, learned: () => {}, here: () => true };
    for (let i = 0; i < 90; i++) sim.tick(DT);
    sim.startMatch();
    return sim;
  }
  const say = (sim: Sim) => { for (const p of sim.state.players.values()) if (!p.bot) p.ready = true; };
  it("replaces the fighter screen and the pictures: once everybody is ready the match only counts down", () => {
    const sim = party("first", false);
    expect(sim.state.practice).toBe(PRACTICE.on);
    for (let i = 0; i < 60 * 5; i++) sim.tick(DT);
    expect(sim.state.practice).toBe(PRACTICE.on);
    say(sim); sim.tick(DT);
    expect(sim.state.practice).toBe(PRACTICE.over);
    expect(sim.state.timer).toBeLessThan(5);
    // And they do not come one match later either.
    sim.toLobby(); for (let i = 0; i < 90; i++) sim.tick(DT);
    sim.rehearsal!.knows = () => true; sim.startMatch();
    // Only the card, and then no time to choose a fighter.
    expect(sim.state.timer).toBe(CARD);
  });
  it.each(["first", "never"] as const)("whoever knows the game still chooses a fighter first (%s)", (when) => {
    const sim = party(when, true), m = content.modes.korace;
    expect(sim.state.practice).toBe(when === "never" ? PRACTICE.none : PRACTICE.offer);
    expect(sim.state.timer).toBeCloseTo(m.countdown + m.pickTime + m.introTime);
    say(sim); sim.tick(DT);
    expect(sim.state.timer).toBeLessThanOrEqual(m.countdown + m.introTime);
    expect(sim.state.timer).toBeGreaterThan(m.introTime);
  });
});
