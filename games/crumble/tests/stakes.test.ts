import { describe, expect, test } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { store } from "../library.ts";
import { TILE, type Command, type Fx } from "../schema.ts";
import { Sim } from "../sim.ts";
import { STAR_FALL, edgeAt, isFinale, leaderOf } from "../stakes.ts";

const DT = 1 / 60, NONE: Command = { mx: 0, my: 0, aim: 0, dist: 5, a: false, b: false, barrier: false, dash: false, reload: false }, content = store.defaultContent(), race = content.modes.korace;

/** A match of KO Race that is running, with two people who stand still in the middle. */
function match(...ids: string[]) {
  const fx: Fx[] = [], sim = new Sim({ emit: (f) => fx.push(f), rng: rngFrom(1) });
  for (const id of ids) { sim.addPlayer(id, id); sim.enter(id); }
  sim.setLevel("disc"); sim.setMode("korace"); if (sim.state.phase === "lobby") sim.startMatch();
  const p = (id: string) => sim.state.players.get(id)!, run = (s: number, cmds: Record<string, Partial<Command>> = {}) => { for (let i = 0; i < Math.round(s * 60); i++) { for (const id of ids) sim.apply(id, { ...NONE, ...cmds[id] }, DT); sim.tick(DT); } };
  while (sim.state.phase !== "playing") run(DT);
  const put = (id: string, x: number, y: number) => Object.assign(p(id), { x, y, vx: 0, vy: 0, dashT: 0 });
  return { sim, fx, p, run, put };
}
const seen = (fx: Fx[], k: Fx["k"]) => fx.filter((f) => f.k === k).length;
/** `a` hits `b`, who then stands above nothing. */
function knock(g: ReturnType<typeof match>, a: string, b: string): void {
  g.put(b, 0, 0); g.put(a, -1.1, 0); const had = g.p(b).falls;
  for (let i = 0; i < 40 && g.p(b).dmg <= 0 && Math.hypot(g.p(b).vx, g.p(b).vy) < 1; i++) g.run(DT, { [a]: { mx: 1, dash: true, a: true } });
  g.put(b, 60, 60); g.run(0.2); expect(g.p(b).falls).toBe(had + 1);
}

describe("the giant star", () => {
  test("falls where there is floor, and makes whoever takes it a heavy giant for a while", () => {
    const g = match("a", "b"), s = g.sim.state; g.put("a", 4, 0); g.put("b", -4, 0);
    while (s.star === 0) { g.put("a", 4, 0); g.put("b", -4, 0); g.run(DT); }
    expect(s.timer).toBeGreaterThan(race.starEvery * 0.5); expect(seen(g.fx, "star")).toBe(1);
    g.put("a", s.starX, s.starY); g.run(1); expect(g.p("a").giant).toBe(0);
    g.run(STAR_FALL); expect(g.p("a").giant).toBeGreaterThan(0); expect(s.star).toBe(0); expect(seen(g.fx, "giant")).toBe(1);
    g.run(content.world.main.giantTime + 0.1); expect(g.p("a").giant).toBe(0);
  });
  test("does not fall when the time is almost up", () => {
    const g = match("a", "b"); g.sim.state.timer = race.timeLimit - 5; g.run(4); expect(seen(g.fx, "star")).toBe(0);
  });
});

describe("the crown and the last seconds", () => {
  test("the crown is for whoever is alone in front", () => {
    const g = match("a", "b", "c"), s = g.sim.state; expect(leaderOf(s, race)).toBe("");
    g.p("a").kos = 1; expect(leaderOf(s, race)).toBe(""); g.p("a").kos = 3; expect(leaderOf(s, race)).toBe("a");
    g.p("b").kos = 3; expect(leaderOf(s, race)).toBe(""); expect(leaderOf(s, content.modes.teamkorace)).toBe("");
  });
  test("knocking the crown off counts double, and the last seconds double that", () => {
    const g = match("a", "b"); knock(g, "a", "b"); expect(g.p("a").kos).toBe(1); expect(seen(g.fx, "bonus")).toBe(0);
    g.run(3); g.p("a").kos = 0; g.p("b").kos = 5; knock(g, "a", "b"); expect(g.p("a").kos).toBe(1 + race.crown); expect(g.fx.find((f) => f.k === "bonus")).toMatchObject({ id: "a", of: "b", n: 2, crown: true });
    g.run(3); g.sim.state.timer = race.timeLimit - 10; g.p("a").kos = 0; knock(g, "a", "b"); expect(g.p("a").kos).toBe(2 * (1 + race.crown));
  });
  test("begin on time, and only with a time limit", () => {
    expect(isFinale(race, race.timeLimit - race.finale - 1)).toBe(false); expect(isFinale(race, race.timeLimit - race.finale)).toBe(true); expect(isFinale({ ...race, timeLimit: 0 }, 999)).toBe(false);
  });
});

describe("the edge", () => {
  test("goes ring by ring, and leaves a middle to fight on", () => {
    expect(edgeAt(race, 0, 8, race.crumbleAfter - 1)).toBe(99); expect(edgeAt(race, 0, 8, race.crumbleAfter)).toBe(8); expect(edgeAt(race, 0, 8, race.crumbleAfter + race.crumbleEvery)).toBe(7);
    expect(edgeAt(race, 0, 8, race.timeLimit)).toBeGreaterThanOrEqual(race.crumbleKeep); expect(edgeAt(race, 0, 8, race.timeLimit + 10)).toBeLessThan(race.crumbleKeep);
  });
  test("does not grow back", () => {
    const g = match("a", "b"); g.sim.state.timer = race.crumbleAfter + 1; const floor = () => [...g.sim.state.tiles].filter((t) => t === TILE.SOLID).length, before = floor();
    for (let i = 0; i < 20; i++) { g.put("a", 0, 0); g.put("b", 2, 0); g.run(1); } expect(floor()).toBeLessThan(before - 10);
  });
});
