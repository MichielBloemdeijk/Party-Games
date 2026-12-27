import { describe, expect, test } from "vitest";
import { TILE, HEX_FLOOR } from "../../../core/shared/floor.ts";
import { rngFrom } from "../../../core/shared/random.ts";
import type { MatchResult } from "../../../core/shared/result.ts";
import { hanging, matesOf, strandsOf, tension } from "../group.ts";
import { IDLE, Input, type Command, type Fx } from "../schema.ts";
import { ElasticSim } from "../sim.ts";

const DT = 1 / 60;

/** Two groups of people, on a floor that does not crumble: a and b (and e) against c and d (and f). */
function setup(groupSize = 2) {
  const fx: Fx[] = [], sim = new ElasticSim({ emit: (f) => fx.push(f), rng: rngFrom(1), groupSize }), ids = groupSize === 2 ? ["a", "b", "c", "d"] : ["a", "b", "e", "c", "d", "f"], mode = sim.content.modes.pairs;
  Object.assign(mode, { countdown: 0, crumbleAfter: 0 }); sim.content.world.main.spawnShield = 0;
  sim.toLobby();
  for (const id of ids) sim.addPlayer(id, id);
  ids.forEach((id, i) => sim.setProfile(id, { team: i < groupSize ? 1 : 2 }));
  sim.setBots(0); sim.startMatch();
  const p = (id: string) => sim.state.players.get(id)!;
  const put = (id: string, x: number, y: number) => Object.assign(p(id), { x, y, vx: 0, vy: 0, mx: 0, my: 0, air: 0, hang: 0, yankT: 0 });
  put("a", 0, 0); put("b", 2, 0); put("c", 0, 9); put("d", 2, 9);
  if (groupSize === 3) { put("e", 1, 1.5); put("f", 1, 10.5); }
  const run = (seconds: number, cmds: Record<string, Partial<Command>> = {}, each = () => {}) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) { for (const id of ids) sim.apply(id, { ...IDLE, ...cmds[id] }, DT); sim.tick(DT); each(); }
  };
  const gap = (q = "a", r = "b") => Math.hypot(p(q).x - p(r).x, p(q).y - p(r).y);
  return { sim, fx, p, put, run, gap, mode };
}
type Game = ReturnType<typeof setup>;
/** The disc reaches 16 to the right, so b at 18 hangs over the edge. */
function dangle(g: Game) { g.put("a", 14, 0); g.put("b", 18, 0); g.run(0.2); expect(hanging(g.p("b"))).toBe(true); }
const points = (g: Game, ...ids: string[]) => ids.reduce((n, id) => n + g.p(id).kos, 0);

test("the match in this test has only the people in it", () => {
  for (const size of [2, 3]) expect(setup(size).sim.state.players.size).toBe(size * 2);
});

describe("the band", () => {
  test("a loose one does nothing", () => {
    const g = setup(); g.put("b", 3.9, 0); g.run(0.5);
    expect(g.gap()).toBeCloseTo(3.9, 5);
  });
  test("a tight one pulls both back, equally", () => {
    const g = setup(); g.put("a", -3, 0); g.put("b", 3, 0); g.run(1);
    expect(g.gap()).toBeLessThan(4.3); expect(g.p("a").x).toBeCloseTo(-g.p("b").x, 0);
  });
  test("two people walking apart end up at a fixed distance, without shaking", () => {
    const g = setup(); g.run(4, { a: { mx: -1 }, b: { mx: 1 } });
    const far = g.gap(), seen: number[] = [];
    g.run(1, { a: { mx: -1 }, b: { mx: 1 } }, () => seen.push(g.gap()));
    expect(far).toBeGreaterThan(g.mode.bandLength + 0.5); expect(far).toBeLessThan(g.mode.bandLength + g.mode.bandStretch);
    expect(Math.max(...seen) - Math.min(...seen)).toBeLessThan(0.02);
  });
  test("inputs from the network work too", () => {
    const g = setup(), input = Object.assign(new Input(), { mx: 1, my: 0, aim: 0 });
    for (let i = 0; i < 30; i++) g.sim.apply("a", input as never, DT);
    expect(g.p("a").x).toBeGreaterThan(2);
  });
  test("you can drag a partner who stands still", () => {
    const g = setup(); g.run(3, { a: { mx: -1 } });
    expect(g.p("b").x).toBeLessThan(-2);
  });
  test("a tight one sweeps others away, a loose one does not", () => {
    for (const tight of [true, false]) {
      const g = setup(), half = tight ? 2.6 : 1.5, x = tight ? 1 : 0; g.put("a", -half, 0); g.put("b", half, 0); g.put("c", 0, 1); g.put("d", 0, 3);
      g.run(0.25, { a: { my: 1, mx: -x }, b: { my: 1, mx: x } });
      expect(g.fx.some((f) => f.k === "hit" && f.id === "c")).toBe(tight);
      if (tight) { g.run(0.4); expect(g.p("c").y).toBeGreaterThan(3); }
    }
  });
});

describe("yank", () => {
  test("brings your partner next to you and bowls over who is in between", () => {
    const g = setup(); g.put("b", 4, 0); g.put("c", 2, 0.4); g.put("d", 2, 3);
    g.run(DT, { a: { yank: true } }); expect(g.p("b").yankT).toBeGreaterThan(0);
    g.run(0.3);
    expect(g.gap()).toBeLessThan(2); expect(g.fx.some((f) => f.k === "hit" && f.id === "c" && f.by === "a")).toBe(true);
    g.run(0.4); expect(Math.hypot(g.p("c").x - 2, g.p("c").y - 0.4)).toBeGreaterThan(2);
  });
  test("has to recharge", () => {
    const g = setup(); g.put("b", 4, 0); g.run(1, { a: { yank: true } });
    expect(g.fx.filter((f) => f.k === "yank")).toHaveLength(1);
  });
});

describe("dangling", () => {
  test("a yank saves your partner", () => {
    const g = setup(); dangle(g);
    g.run(DT, { a: { yank: true } }); g.run(1);
    expect(g.sim.active(g.p("b"))).toBe(true); expect(g.sim.solidAt(g.p("b").x, g.p("b").y)).toBe(true); expect(g.p("b").falls).toBe(0);
  });
  test("the one who dangles can't yank", () => {
    const g = setup(); dangle(g); g.run(0.5, { b: { yank: true } });
    expect(g.fx.some((f) => f.k === "yank")).toBe(false);
  });
  test("both fall when the time is up, and come back together after 3 seconds", () => {
    const g = setup(); dangle(g);
    g.run(g.mode.hangTime - 0.5, { a: { mx: -0.3 } }); expect(hanging(g.p("b"))).toBe(true); expect(g.p("a").alive).toBe(true);
    g.run(1); expect(g.p("a").fall).toBeGreaterThan(0); expect(g.p("b").fall).toBeGreaterThan(0);
    g.run(1.7); expect([g.p("a").alive, g.p("b").alive]).toEqual([false, false]);
    g.run(1.2); expect([g.sim.active(g.p("a")), g.sim.active(g.p("b"))]).toEqual([true, true]); expect(g.gap()).toBeLessThan(4);
  });
  test("both fall when the floor below the other one goes", () => {
    const g = setup(); dangle(g); g.sim.setTile(HEX_FLOOR.at(g.p("a").x, g.p("a").y), TILE.GONE); g.run(0.3);
    expect(g.p("a").fall).toBeGreaterThan(0); expect(g.p("b").fall).toBeGreaterThan(0);
  });
});

describe("points", () => {
  test("one for a whole pair, and none for half of it", () => {
    const g = setup(); dangle(g);
    Object.assign(g.sim.meta.get("b")!, { lastHitBy: "c", lastHitAt: g.sim.time });
    g.run(1); expect(points(g, "c", "d")).toBe(0);
    g.run(3); expect(points(g, "c", "d")).toBe(1); expect(points(g, "a", "b")).toBe(0);
    expect(g.fx.filter((f) => f.k === "out")).toEqual([{ k: "out", id: expect.any(String), by: "c" }]);
  });
  test("none for falling by yourself", () => {
    const g = setup(); dangle(g); g.run(4);
    expect(points(g, "a", "b", "c", "d")).toBe(0); expect(g.fx.filter((f) => f.k === "out")).toHaveLength(1);
  });
});

describe("after the win", () => {
  test("whoever dangles is put back, and nobody can be hit or yanked", () => {
    const g = setup(); dangle(g); g.p("c").kos = 1; g.sim.state.timer = g.mode.timeLimit; g.run(DT);
    expect(g.sim.state.phase).toBe("results"); expect(hanging(g.p("b"))).toBe(false); expect(g.sim.solidAt(g.p("b").x, g.p("b").y)).toBe(true);
    g.sim.push("d", 1, 0, 9, "a"); g.run(1, { a: { yank: true, mx: 1 }, c: { mx: -1 } });
    expect(g.p("d").vx).toBe(0); expect(g.fx.some((f) => f.k === "yank" || f.k === "fall" || f.k === "hit")).toBe(false);
  });
  test("bots leave each other alone until the next match", () => {
    for (let seed = 1; seed <= 8; seed++) {
      const fx: Fx[] = [], sim = new ElasticSim({ rng: rngFrom(seed), emit: (f) => fx.push(f) });
      const until = (phase: string) => { while (sim.state.phase !== phase) sim.tick(DT); };
      sim.setBots(8); sim.toLobby(); sim.startMatch(); until("playing");
      sim.state.timer = sim.mode.timeLimit - 12; until("results");
      fx.length = 0; let wrong = 0;
      while (sim.state.phase === "results") {
        for (const p of sim.state.players.values()) if (hanging(p) || (sim.active(p) && !sim.solidAt(p.x, p.y))) wrong++;
        sim.tick(DT);
      }
      expect(wrong).toBe(0); expect(fx).toEqual([]);
    }
  });
});

describe("who plays with whom", () => {
  const sizes = (sim: ElasticSim) => [1, 2, 3, 4].map((t) => [...sim.state.players.values()].filter((p) => p.team === t && p.inGame).length);
  const mate = (sim: ElasticSim, id: string) => sim.bands.mates(id)[0];
  test("bots fill every place, and come and go as pairs", () => {
    const sim = new ElasticSim({ rng: rngFrom(2) }); sim.setBots(8); sim.toLobby(); sim.addPlayer("a", "a");
    expect(sizes(sim)).toEqual([2, 2, 2, 2]); expect(mate(sim, "a")[1].bot).toBe(true);
    sim.setBots(sim.state.botCount - 1); expect(sizes(sim)).toEqual([2, 2, 2, 0]);
    sim.setBots(sim.state.botCount + 1); expect(sizes(sim)).toEqual([2, 2, 2, 2]);
    sim.setBots(0); expect(sizes(sim)).toEqual([2, 2, 0, 0]);
  });
  test("more people than the host expected all get a partner", () => {
    const sim = new ElasticSim({ rng: rngFrom(2) }); sim.setBots(0); sim.toLobby();
    for (const id of "abcdefg") sim.addPlayer(id, id);
    expect(sizes(sim)).toEqual([2, 2, 2, 2]); expect(sim.state.botCount).toBe(1);
  });
  test("somebody who joins or leaves halfway swaps with a bot", () => {
    const sim = new ElasticSim({ rng: rngFrom(2) }); sim.setBots(8); sim.toLobby(); sim.addPlayer("a", "a"); sim.startMatch();
    sim.addPlayer("b", "b"); expect(sizes(sim)).toEqual([2, 2, 2, 2]);
    sim.enter("b"); expect(sizes(sim)).toEqual([2, 2, 2, 2]);
    expect(mate(sim, "a")[0]).toBe("b");
    sim.removePlayer("b"); expect(sizes(sim)).toEqual([2, 2, 2, 2]); expect(mate(sim, "a")[1].bot).toBe(true);
    sim.leaveMatch("a"); expect(sizes(sim)).toEqual([2, 2, 2, 2]);
    sim.enter("a"); expect(sizes(sim)).toEqual([2, 2, 2, 2]);
  });
  test("bots play a whole match", () => {
    const results: MatchResult[] = [], sim = new ElasticSim({ rng: rngFrom(3) });
    sim.onResult = (r) => results.push(r); sim.setBots(8); sim.toLobby(); sim.startMatch();
    for (let i = 0; i < 60 * 600 && !results.length; i++) sim.tick(DT);
    expect(results).toHaveLength(1); expect(results[0].players.filter((p) => p.place === 1)).toHaveLength(2);
    expect(results[0].players.reduce((n, p) => n + p.score, 0)).toBeGreaterThan(2);
  });
});

// The game only makes pairs for now. This is for the next step.
describe("three on one band", () => {
  test("people group up in the order they joined", () => {
    const players = new Map("abcdefg".split("").map((id) => [id, { team: 1, inGame: true }]));
    expect(matesOf(players, "b", 3).map(([id]) => id)).toEqual(["a", "c"]); expect(matesOf(players, "d", 3).map(([id]) => id)).toEqual(["e", "f"]);
    expect(matesOf(players, "g", 3)).toEqual([]); expect(matesOf(players, "b").map(([id]) => id)).toEqual(["a"]);
  });
  test("two have one band, three have half a band each to the knot", () => {
    const { mode } = setup(), at = (p: { x: number; y: number }) => p, two = strandsOf([{ x: 0, y: 0 }, { x: 4, y: 0 }], at), three = strandsOf([{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 0, y: 6 }], at);
    expect(two).toHaveLength(1); expect(tension(two[0], mode)).toBe(0);
    expect(three).toHaveLength(3); for (const s of three) expect(s.b).toEqual({ x: 2, y: 2 });
  });
  test("three who walk apart are held together, without shaking", () => {
    const g = setup(3), cmds = { a: { mx: -0.87, my: -0.5 }, b: { mx: 0.87, my: -0.5 }, e: { my: 1 } }, seen: number[] = [];
    g.run(4, cmds); g.run(1, cmds, () => seen.push(g.gap()));
    expect(Math.max(...seen)).toBeLessThan(9); expect(Math.max(...seen) - Math.min(...seen)).toBeLessThan(0.05);
  });
  test("a yank brings both, also the one who dangles", () => {
    const g = setup(3); g.put("e", 13, 2); dangle(g); g.run(DT, { a: { yank: true } });
    expect(g.fx.filter((f) => f.k === "yank")).toEqual([{ k: "yank", id: "a", to: ["b", "e"] }]);
    g.run(1); for (const id of ["a", "b", "e"]) expect(g.sim.active(g.p(id)) && g.sim.solidAt(g.p(id).x, g.p(id).y)).toBe(true);
  });
  test("one point when all three are gone, and they come back together", () => {
    const g = setup(3); g.put("e", 13, 2); dangle(g);
    Object.assign(g.sim.meta.get("b")!, { lastHitBy: "c", lastHitAt: g.sim.time });
    g.run(3.6); expect(["a", "b", "e"].map((id) => g.p(id).falls)).toEqual([1, 1, 1]); expect(points(g, "c", "d", "f")).toBe(1);
    g.run(3); expect(["a", "b", "e"].map((id) => g.sim.active(g.p(id)))).toEqual([true, true, true]); expect(g.gap("a", "e")).toBeLessThan(4);
  });
  test("bots play a whole match, and save each other", () => {
    const fx: Fx[] = [], sim = new ElasticSim({ rng: rngFrom(4), groupSize: 3, emit: (f) => fx.push(f) }); sim.content.modes.pairs.teams = 2; let saves = 0, hung = new Set<string>();
    sim.setBots(6); sim.toLobby(); expect(sim.state.players.size).toBe(6); sim.startMatch();
    for (let i = 0; i < 60 * 100 && sim.state.phase !== "results"; i++) {
      sim.tick(DT);
      for (const [id, p] of sim.state.players) if (p.yankT > 0 && hung.has(id)) saves++;
      hung = new Set([...sim.state.players].filter(([, p]) => hanging(p)).map(([id]) => id));
    }
    expect(sim.state.phase).toBe("results"); expect(saves).toBeGreaterThan(2);
  });
});
