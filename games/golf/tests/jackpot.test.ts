import { describe, expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { stepBall, type Ball } from "../ball.ts";
import { cupNear, farFrom } from "../course.ts";
import { COURSES } from "../courses/index.ts";
import { FIELDS } from "../courses/fields.ts";
import { fieldOf, openField, worthOf } from "../jackpot.ts";
import { defaultContent } from "../library.ts";
import { lessonOf } from "../practice.ts";
import { IDLE, STAGE, type Fx } from "../schema.ts";
import { GolfSim, holeOf } from "../sim.ts";

const DT = 1 / 60, content = defaultContent(), R = content.world.main, mode = content.modes.jackpot, fields = Object.entries(FIELDS).flatMap(([course, f]) => Object.entries(f).map(([id, h]) => [course, id, h.map] as const));
/** A match in which nobody waits, with the people that you name and so many bots. */
function match(level: string, people: string[], bots = 0, seed = 1) {
  const c = defaultContent(), fx: Fx[] = []; c.modes.jackpot.countdown = 0; const sim = new GolfSim({ content: c, rng: rngFrom(seed), emit: (f) => fx.push(f) });
  sim.setBots(0); sim.toLobby(); sim.setMode("jackpot"); sim.setLevel(level); for (const p of people) sim.addPlayer(p, p); sim.setBots(bots); sim.startMatch(); while (sim.frozen) sim.tick(DT);
  return { sim, fx, field: fieldOf(c.holes[sim.state.course].map)! };
}
/** Puts somebody right above a cup. */
const drop = (sim: GolfSim, id: string, at: { x: number; y: number }) => { Object.assign(sim.state.players.get(id)!, { x: at.x, y: at.y, vx: 0.5, vy: 0 }); sim.apply(id, IDLE, DT); };
const openOf = (s: GolfSim["state"], n: number) => Array.from({ length: n }, (_, i) => i).filter((i) => s.open & (1 << i));

describe("the fields of Jackpot", () => {
  it("there is one for every course, and no hole of Rush is one", () => {
    expect(Object.keys(FIELDS)).toEqual(Object.keys(COURSES)); for (const c of Object.values(COURSES)) for (const h of Object.values(c.holes)) expect(fieldOf(h.map)).toBeNull();
  });
  it.each(fields)("%s: has enough cups, and a way to each of them", (_c, _id, map) => {
    const f = fieldOf(map)!; expect(f.bare.errors).toEqual([]); expect(map.length).toBeLessThanOrEqual(2000); expect(f.spots.length).toBeLessThanOrEqual(16); expect(new Set(map.split("---")[0].split("\n").filter(Boolean).map((r) => r.length)).size).toBeLessThanOrEqual(2);
    const many = [0, 1, 2].map((k) => f.spots.filter((s) => s.kind === k).length); expect(many[0]).toBeGreaterThanOrEqual(5); expect(many[1]).toBeGreaterThanOrEqual(4); expect(many[2]).toBeGreaterThanOrEqual(2);
    for (const [i] of f.spots.entries()) for (const t of f.bare.tees) expect(farFrom(openField(f, 1 << i, i), t.x, t.y)).toBeLessThan(120);
  });
  it.each(fields)("%s: a bot gets into every cup, and the hard ones take longer", (course, _id, map) => {
    const f = fieldOf(map)!, long = f.spots.map((_, i) => { let all = 0; for (let seed = 1; seed <= 12; seed++) { const { sim } = match(course, [], 1, seed), p = [...sim.state.players.values()][0]; for (let t = 0; t < 60 * 80 && !p.firsts; t++) { sim.state.open = 1 << i; sim.tick(DT); } all += p.firsts ? sim.state.clock : 80; } return all / 12; });
    for (const s of long) expect(s).toBeLessThan(45);
    const usual = [0, 1, 2].map((k) => { const l = long.filter((_, i) => f.spots[i].kind === k); return l.reduce((a, b) => a + b, 0) / l.length; }); expect(usual[1]).toBeGreaterThan(usual[0]); expect(usual[2]).toBeGreaterThan(usual[0] * 1.2);
  }, 60_000);
});

describe("many cups", () => {
  const f = fieldOf(fields[0][2])!;
  it("a ball drops into any open cup, rolls over a closed one, and the way leads to the closest", () => {
    const a = f.spots[0], b = f.spots[1], h = openField(f, 0b10), roll = (at: { x: number; y: number }) => { const q: Ball = { x: at.x - 1.5, y: at.y, vx: 5, vy: 0, t: 0, shots: 1, wet: 0, sunk: false, bx: 0, by: 0 }; for (let i = 0; i < 40; i++) stepBall(q, IDLE, h, R, false, DT); return q; };
    expect(roll(b)).toMatchObject({ sunk: true, x: b.x, y: b.y }); expect(roll(a).sunk).toBe(false);
    const both = openField(f, 0b11); expect(farFrom(both, a.x + 3, a.y)).toBeCloseTo(3, 0); expect(farFrom(both, b.x + 3, b.y)).toBeLessThan(5); expect(cupNear(openField(f, 0), a.x, a.y).x).toBeLessThan(0);
  });
});

describe("a match of Jackpot", () => {
  it("pays, closes the cup, lets you play on from there, and opens another one of its kind", () => {
    const { sim, fx, field } = match("garden", ["ann", "bob"]), s = sim.state, ann = s.players.get("ann")!, i = openOf(s, field.spots.length).find((k) => field.spots[k].kind === 1)!, spot = field.spots[i], before = openOf(s, field.spots.length).length;
    drop(sim, "ann", spot); expect(ann.sunk).toBe(true); sim.tick(DT);
    expect(ann.kos).toBe(mode.hardPays); expect(s.pot).toBe(mode.potPays + mode.potGrows); expect(s.open & (1 << i)).toBe(0); expect(fx.filter((x) => x.k === "scored")).toMatchObject([{ id: "ann", points: mode.hardPays, kind: 1 }]);
    // Nobody can score there now, also not somebody who rolls over it.
    drop(sim, "bob", spot); expect(s.players.get("bob")!.sunk).toBe(false); Object.assign(s.players.get("bob")!, { x: field.bare.tees[0].x, y: field.bare.tees[0].y, vx: 0 });
    for (let t = 0; t < 2.2; t += DT) sim.tick(DT);
    expect(ann.sunk).toBe(false); expect(Math.hypot(ann.x - spot.x, ann.y - spot.y)).toBeLessThan(0.1); expect(ann.kos).toBe(mode.hardPays);
    const now = openOf(s, field.spots.length); expect(now).toHaveLength(before); expect(now).not.toContain(i); expect(fx.filter((x) => x.k === "open")).toMatchObject([{ kind: 1 }]);
    sim.apply("ann", { aim: 1, power: 0.5, hit: true }, DT); expect(ann.shots).toBe(1);
  });
  it("starts the jackpot again once somebody wins it, and the next one is somewhere else", () => {
    const { sim, field } = match("snow", ["ann"]), s = sim.state, i = openOf(s, field.spots.length).find((k) => field.spots[k].kind === 2)!; s.pot = 135;
    expect(worthOf(field.spots[i], mode, s.pot)).toBe(135); drop(sim, "ann", field.spots[i]); sim.tick(DT); expect(s.players.get("ann")!.kos).toBe(135); expect(s.pot).toBe(mode.potPays);
    for (let t = 0; t < 5; t += DT) sim.tick(DT); const next = openOf(s, field.spots.length).filter((k) => field.spots[k].kind === 2); expect(next).toHaveLength(1); expect(next[0]).not.toBe(i);
  });
  it("gives two balls in at the same moment both everything", () => {
    const { sim, field } = match("fair", ["ann", "bob"]), i = openOf(sim.state, field.spots.length)[0]; drop(sim, "ann", field.spots[i]); drop(sim, "bob", field.spots[i]); sim.tick(DT);
    expect([...sim.state.players.values()].map((p) => p.kos)).toEqual([mode.easyPays, mode.easyPays]); expect(sim.state.pot).toBe(mode.potPays + mode.potGrows);
  });
  it.each([1, 6, 12])("with %i bots it lasts 100 seconds, never runs out of cups, and the most points wins", (n) => {
    const { sim, field } = match("castle", [], n), s = sim.state; let result: { winner?: string } | undefined, least = 99, gap = 0, longest = 0; sim.onResult = (r) => { result = r as never; };
    while (s.stage === STAGE.play) { sim.tick(DT); const now = openOf(s, field.spots.length); least = Math.min(least, now.length); gap = now.some((i) => field.spots[i].kind === 2) ? 0 : gap + DT; longest = Math.max(longest, gap); expect(s.clock).toBeLessThan(110); }
    expect(s.clock).toBeGreaterThan(99); expect(least).toBeGreaterThan(0); expect(longest).toBeLessThan(12);
    const all = [...s.players.values()]; expect(all.find((p) => p.place === 1)!.kos).toBe(Math.max(...all.map((p) => p.kos))); expect(Math.max(...all.map((p) => p.kos))).toBeGreaterThan(0);
    for (let t = 0; t < 10 && !result; t += DT) sim.tick(DT); expect(result).toBeDefined();
  });
  it("plays the field of the course that you chose, and Rush never gets one", () => {
    for (const level of Object.keys(COURSES)) { const { sim } = match(level, ["ann"]); expect(sim.state.course).toBe(Object.keys(FIELDS[level])[0]); expect(holeOf(sim.content, sim.state).cups!.length).toBeGreaterThan(3); sim.toLobby(); sim.setMode("rush"); sim.startMatch(); expect(sim.state.course).not.toContain("jackpot"); expect(sim.hole.cups).toBeUndefined(); }
  });
});

describe("practice of Jackpot", () => {
  it.each(Object.keys(COURSES))("%s: an open cup is in sight, and one putt straight at it is enough", (level) => {
    const { sim } = match(level, ["ann"]), before = JSON.stringify(sim.state.toJSON()), lesson = lessonOf(sim.state, content, "ann", () => {}), p = lesson.sim.state.players.get("ann")!, { cup } = lesson.sim.hole, d = Math.hypot(cup.x - p.x, cup.y - p.y);
    expect(d).toBeGreaterThan(3); expect(d).toBeLessThan(11); lesson.step({ aim: Math.atan2(cup.y - p.y, cup.x - p.x), power: 0.25 + d / 45, hit: true }, DT); for (let i = 0; i < 180 && !lesson.got; i++) lesson.step(IDLE, DT);
    expect(lesson.got).toBe(true); for (let i = 0; i < 60 * 12; i++) lesson.step(IDLE, DT); expect(lesson.tries).toBeGreaterThan(0); expect(JSON.stringify(sim.state.toJSON())).toBe(before);
  });
});
