import { describe, expect, test } from "vitest";
import { rngFrom } from "../shared/level.ts";
import { defaultContent } from "../flare/library.ts";
import { AROUND, LAND, SIZE, buildGalaxy, isOpen, wedgeOf } from "../flare/map.ts";
import { BUILD, budget, defence, powerCache, reach, type Order } from "../flare/rules.ts";
import type { Fx } from "../flare/schema.ts";
import { FlareSim } from "../flare/sim.ts";

const DT = 1 / 60;
const at = (q: number, r = 0) => { let i = SIZE >> 1; for (let n = 0; n < Math.abs(q); n++) i = AROUND[i][q > 0 ? 0 : 3]; for (let n = 0; n < Math.abs(r); n++) i = AROUND[i][r > 0 ? 1 : 4]; return i; };
/** Ann on the left, Bob on the right and maybe Cat above, in open space with all lanes. Everybody plans at once. */
function duel(mode = "calm", cat = false) {
  const fx: Fx[] = [], sim = new FlareSim({ rng: rngFrom(4), emit: (f) => fx.push(f) }), ids = ["ann", "bob", ...(cat ? ["cat"] : [])];
  sim.setBots(0);
  for (const id of ids) sim.addPlayer(id, id);
  sim.setMode(mode);
  for (const id of ids) sim.setClass(id, "miners");
  sim.startMatch(); sim.tick(DT);
  const s = sim.state;
  sim.land.fill(LAND.SUN); sim.lanes.fill(63);
  for (let i = 0; i < SIZE; i++) for (const k of ["owners", "ships", "builds", "wrecks"] as const) s[k][i] = 0;
  s.seats.splice(0, 9); s.seats.push(...ids);
  const put = (o: number, i: number, v: { ship?: number; build?: number } = {}) => { s.owners[i] = o; s.ships[i] = v.ship ?? 0; s.builds[i] = v.build ?? 0; };
  put(1, at(-5), { build: BUILD.CORE }); put(2, at(5), { build: BUILD.CORE });
  if (cat) put(3, at(0, -5), { build: BUILD.CORE });
  /** Call after put(), so that everybody plans with the new position. */
  const go = () => { for (const p of s.players.values()) p.energy = 50; s.round = 1; (sim as any).beginPlanning(); };
  const all = (...o: [string, Order][]) => { const ok = o.map(([id, x]) => sim.order(id, x)); return ok.every(Boolean); };
  return { sim, s, fx, put, go, all, end: () => sim.finish(), ann: s.players.get("ann")!, bob: s.players.get("bob")! };
}
const move = (from: number, to: number): Order => ({ k: "move", from, to });

test("every galaxy connects everybody by lanes, with the same home, for 1 to 20 empires", () => {
  for (const level of Object.values(defaultContent().levels)) for (let n = 1; n <= 20; n++) for (let seed = 1; seed < 4; seed++) {
    const { land, lanes, starts } = buildGalaxy(level, n, rngFrom(seed * 77 + n));
    expect(new Set(starts).size).toBe(n);
    const seen = new Set([starts[0]]);
    for (const i of seen) AROUND[i].forEach((j, k) => { if (lanes[i] >> k & 1) { expect(lanes[j] >> ((k + 3) % 6) & 1).toBe(1); seen.add(j); } });
    expect(seen.size).toBe(land.filter(isOpen).length);
    for (const s of starts) { expect(lanes[s]).toBe(63); expect(AROUND[s].filter((j) => land[j] === LAND.GIANT).length).toBe(1); }
  }
});

describe("planning", () => {
  test("stays secret until everybody is done, and can be undone", () => {
    const { sim, s, put, go, all, ann } = duel();
    put(1, at(-4), { ship: 1 }); go();
    expect(all(["ann", move(at(-4), at(-3))], ["ann", { k: "build", what: "mine", at: at(-4) }])).toBe(true);
    expect([s.owners[at(-3)], s.builds[at(-4)], ann.energy]).toEqual([0, 0, 50]);
    const d = sim.draftOf("ann")!;
    expect([d.owners[at(-3)], d.builds[at(-4)], d.energy < 50]).toEqual([1, BUILD.MINE, true]);
    all(["ann", { k: "undo" }], ["ann", { k: "undo" }]);
    expect([sim.draftOf("ann")!.owners[at(-3)], sim.draftOf("ann")!.energy, sim.order("ann", { k: "undo" })]).toEqual([0, 50, false]);
    all(["ann", move(at(-4), at(-3))], ["ann", { k: "end" }]);
    expect(sim.order("ann", { k: "undo" })).toBe(false);
    for (let i = 0; i < 200; i++) sim.tick(DT);
    expect([s.round, s.owners[at(-3)]]).toEqual([1, 0]);
    expect(sim.order("ann", { k: "open" })).toBe(true); sim.order("ann", { k: "end" }); sim.order("bob", { k: "end" }); sim.tick(DT);
    expect([s.round, s.owners[at(-3)], s.ships[at(-3)]]).toEqual([2, 1, 1]);
  });
  test("follows lanes, and starts from what you held when the round began", () => {
    const { sim, put, go } = duel();
    put(1, at(-4), { ship: 1 }); put(1, at(-3), { ship: 1 });
    sim.lanes[at(-3)] &= ~1; sim.lanes[at(-2)] &= ~8; go();
    expect(sim.order("ann", move(at(-3), at(-2)))).toBe(false);
    sim.lanes[at(-3)] |= 1; sim.lanes[at(-2)] |= 8;
    expect(sim.order("ann", move(at(-3), at(-2)))).toBe(true);
    expect(sim.order("ann", move(at(-4), at(-1)))).toBe(false);
    expect(sim.order("ann", { k: "build", what: "ship1", at: at(-1) })).toBe(false);
    expect(sim.order("ann", { k: "build", what: "mine", at: at(-2) })).toBe(false);
  });
  test("each planet has room for one improvement", () => {
    const { sim, put, go } = duel(), build = (what: "mine" | "trade" | "shield") => sim.order("ann", { k: "build", what, at: at(-4) });
    put(1, at(-4)); go();
    expect([build("mine"), build("mine"), build("trade"), build("shield")]).toEqual([true, false, true, false]);
  });
});

describe("everything happens at once", () => {
  /** Runs the same plans in both orders: the result must never depend on who was first. */
  const both = (setup: (d: ReturnType<typeof duel>) => void, orders: [string, Order][], check: (d: ReturnType<typeof duel>) => void) => {
    for (const list of [orders, [...orders].reverse()]) { const d = duel("calm", true); setup(d); d.go(); expect(d.all(...list)).toBe(true); d.end(); check(d); }
  };
  test("the strongest fleet gets a contested system, equal ones go back", () => {
    const setup = (a: number, b: number) => (d: ReturnType<typeof duel>) => { for (const q of [-4, -3, -2, -1]) d.put(1, at(q)); for (const q of [4, 3, 2, 1]) d.put(2, at(q)); d.put(1, at(-1), { ship: a }); d.put(2, at(1), { ship: b }); };
    const orders: [string, Order][] = [["ann", move(at(-1), at(0))], ["bob", move(at(1), at(0))]];
    both(setup(2, 1), orders, ({ s }) => expect([s.owners[at(0)], s.ships[at(0)], s.ships[at(1)], s.ships[at(-1)]]).toEqual([1, 2, 1, 0]));
    both(setup(1, 1), orders, ({ s }) => expect([s.owners[at(0)], s.ships[at(1)], s.ships[at(-1)]]).toEqual([0, 1, 1]));
  });
  test("a head-on swap only lets the stronger through, and a fleet without a home is lost", () => {
    // Nothing else protects these systems.
    const setup = (d: ReturnType<typeof duel>) => { for (const q of [-4, -3, -2, -1]) d.put(1, at(q)); for (const q of [4, 3, 2, 1, 0]) d.put(2, at(q)); d.put(1, at(-1), { ship: 3 }); d.put(2, at(0), { ship: 2 }); };
    both((d) => { setup(d); d.s.ships[at(-1)] = 4; d.s.ships[at(0)] = 4; }, [["ann", move(at(-1), at(0))], ["bob", move(at(0), at(-1))]], ({ s }) => expect([s.owners[at(-1)], s.owners[at(0)], s.ships[at(-1)], s.ships[at(0)]]).toEqual([1, 2, 3, 3]));
    both((d) => { setup(d); }, [["ann", move(at(-1), at(0))]], ({ s }) => expect([s.owners[at(0)], s.ships[at(0)]]).toEqual([1, 3]));
  });
  test("protection counts after everybody has moved", () => {
    const setup = (d: ReturnType<typeof duel>) => { for (const q of [-4, -3, -2, -1]) d.put(1, at(q)); d.put(1, at(-1), { ship: 2 }); for (const q of [0, 1, 2, 3, 4]) d.put(2, at(q)); d.put(2, at(3), { ship: 2 }); };
    both(setup, [["ann", move(at(-1), at(0))]], ({ s }) => expect(s.owners[at(0)]).toBe(1));
    both(setup, [["ann", move(at(-1), at(0))], ["bob", move(at(3), at(1))]], ({ s }) => expect([s.owners[at(0)], s.ships[at(-1)]]).toEqual([2, 2]));
  });
  test("two Capitals can fall together, and that is a draw", () => {
    for (const mode of ["calm", "expansion"]) {
      const { sim, s, put, go, all, end } = duel(mode);
      put(1, at(4, 0), { ship: 3 }); put(2, at(-4, 0), { ship: 3 }); go();
      expect(all(["ann", move(at(4), at(5))], ["bob", move(at(-4), at(-5))])).toBe(true);
      end(); sim.tick(DT);
      expect([s.phase, s.winner]).toEqual(["results", "Draw"]);
    }
  });
});

test("taking a Capital ends that empire, and planets keep their improvements", () => {
  const { sim, s, fx, put, go, all, end, ann, bob } = duel();
  put(1, at(4), { ship: 3 }); put(2, at(5), { build: BUILD.CORE | BUILD.MINE }); put(2, at(6), { ship: 1 }); go();
  expect(all(["ann", move(at(4), at(5))])).toBe(true); end();
  expect([bob.alive, s.owners[at(6)], s.wrecks[at(6)], s.builds[at(5)], ann.energy > 60]).toEqual([false, 0, 1, BUILD.MINE, true]);
  expect(fx.some((f) => f.k === "fall" && f.id === "bob" && f.at === at(5))).toBe(true);
  sim.tick(DT);
  expect([s.phase, s.winner]).toEqual(["results", "ann wins the match!"]);
});

test("fleets without supplies wither, and hypergates carry supplies", () => {
  const { sim, s, put, go, end } = duel();
  put(1, at(0), { ship: 2 }); go(); end();
  expect(s.ships[at(0)]).toBe(1);
  put(1, at(0), { ship: 2, build: BUILD.GATE }); put(1, at(-4), { build: BUILD.GATE }); go(); end();
  expect(s.ships[at(0)]).toBe(2);
  expect(reach(sim.world, at(0), powerCache(sim.world)).has(at(-5))).toBe(true);
});

test("a trade world earns by lanes to your own systems", () => {
  const { sim, put } = duel();
  put(1, at(-4)); put(1, at(-3));
  const before = budget(sim.world, 1, powerCache(sim.world)(1)).income;
  put(1, at(-4), { build: BUILD.TRADE });
  expect(budget(sim.world, 1, powerCache(sim.world)(1)).income).toBe(before + 2);
  expect(defence(sim.world, at(-4), powerCache(sim.world)(1))).toBe(2);
});

test("a flare weakens fleets in its path unless a shield covers them, and lights up the systems", () => {
  const { s, put, go, end } = duel("conquest");
  s.flareDir = 3;
  put(1, at(-4), { ship: 2 }); put(1, at(-3), { ship: 2 }); put(2, at(4), { ship: 2 }); go(); s.flareIn = 1; end();
  expect([wedgeOf(at(-4)), s.ships[at(-4)], s.ships[at(-3)], s.ships[at(4)], s.lit]).toEqual([3, 1, 1, 2, 4]);
  put(1, at(-4), { ship: 2, build: BUILD.SHIELD }); put(1, at(-3), { ship: 2 }); go(); s.flareIn = 1; s.flareDir = 3; end();
  expect([s.ships[at(-4)], s.ships[at(-3)]]).toEqual([2, 2]);
});

test("somebody who leaves gets their empire and their plan back", () => {
  const { sim, s, put, go } = duel();
  put(1, at(-4), { ship: 1 }); go(); sim.order("ann", move(at(-4), at(-3)));
  const seat = sim.seatOf("ann")!;
  sim.removePlayer("ann");
  for (let i = 0; i < 60 * 5; i++) sim.tick(DT);
  sim.addPlayer("ann2", "Ann"); sim.keepSeat("ann2", seat); sim.enter("ann2");
  expect([s.seats[0], s.players.get("ann2")!.alive, s.players.size, sim.draftOf("ann2")!.owners[at(-3)]]).toEqual(["ann2", true, 2, 1]);
  sim.leaveMatch("ann2"); expect(s.seats[0]).not.toBe("ann2");
  sim.enter("ann2"); expect(s.seats[0]).toBe("ann2");
});

test("time runs out, and one by one only one empire plans", () => {
  const a = duel();
  a.put(1, at(-4), { ship: 1 }); a.go(); a.sim.order("ann", move(at(-4), at(-3)));
  for (let i = 0; i < 76 * 60; i++) a.sim.tick(DT);
  expect([a.s.round, a.s.owners[at(-3)]]).toEqual([2, 1]);
  const { sim, s } = duel("classic");
  expect([sim.order("bob", { k: "end" }), sim.order("ann", { k: "end" })]).toEqual([false, true]);
  for (let i = 0; i < 120; i++) sim.tick(DT);
  expect([s.turn, s.round, sim.order("bob", { k: "end" })]).toEqual([1, 1, true]);
});

test("after the final round only the largest empire survives", () => {
  const { sim, s, put, go, end } = duel();
  put(1, at(-4)); go(); s.round = 30; end(); sim.tick(DT);
  expect([s.phase, s.winner]).toEqual(["results", "ann wins the match!"]);
});

test("late arrivals watch, and the lobby cleans up", () => {
  const { sim, s } = duel();
  sim.addPlayer("dan", "Dan"); sim.enter("dan");
  expect([s.players.get("dan")!.alive, s.seats.length]).toEqual([false, 2]);
  sim.removePlayer("ann"); sim.toLobby(); sim.tick(DT);
  expect([...s.seats].sort()).toEqual(["bob", "dan"]);
});

test("bots finish matches in every mode and galaxy", () => {
  const c = defaultContent(), report: string[] = [];
  for (const mode of Object.keys(c.modes)) for (const level of Object.keys(c.levels)) {
    const sim = new FlareSim({ content: structuredClone(c), rng: rngFrom(mode.length * 31 + level.length) });
    sim.setBots(4); sim.setLevel(level); sim.setMode(mode); sim.startMatch();
    let n = 0;
    while (sim.state.phase !== "results" && n++ < 40000) sim.tick(0.05);
    report.push(`${mode}/${level}: ${sim.state.round} rounds, ${sim.state.winner}`);
  }
  console.log(report.join("\n"));
  expect(report.filter((r) => r.endsWith(", "))).toEqual([]);
}, 240_000);
