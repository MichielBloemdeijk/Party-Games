import { expect, test, describe } from "vitest";
import { rngFrom } from "../shared/level.ts";
import { defaultContent } from "../flare/library.ts";
import { AROUND, LAND, SIZE, buildSystem, isOpen, wedgeOf } from "../flare/map.ts";
import { BUILD, budget, defence, powerCache, reach } from "../flare/rules.ts";
import type { Fx } from "../flare/schema.ts";
import { FlareSim } from "../flare/sim.ts";

const DT = 1 / 60;
/** Two people on an empty board of open space: Ann on the left, Bob on the right. It is Ann's turn. */
function duel() {
  const fx: Fx[] = [], sim = new FlareSim({ rng: rngFrom(4), emit: (f) => fx.push(f) });
  sim.setBots(0); sim.addPlayer("ann", "Ann"); sim.addPlayer("bob", "Bob");
  sim.setMode("calm"); sim.setClass("ann", "miners"); sim.setClass("bob", "miners");
  sim.startMatch(); sim.tick(DT);
  const s = sim.state, at = (q: number, r: number) => { let i = AROUND.length >> 1; for (let n = 0; n < Math.abs(q); n++) i = AROUND[i][q > 0 ? 0 : 3]; for (let n = 0; n < Math.abs(r); n++) i = AROUND[i][r > 0 ? 1 : 4]; return i; };
  for (let i = 0; i < SIZE; i++) { s.land[i] = LAND.SPACE; for (const k of ["owners", "ships", "done", "builds", "wrecks"] as const) s[k][i] = 0; }
  s.seats[0] = "ann"; s.seats[1] = "bob"; s.turn = 0;
  const put = (o: number, i: number, v: { ship?: number; build?: number } = {}) => { s.owners[i] = o; s.ships[i] = v.ship ?? 0; s.builds[i] = v.build ?? 0; };
  put(1, at(-5, 0), { build: BUILD.CORE }); put(2, at(5, 0), { build: BUILD.CORE });
  for (const p of s.players.values()) p.energy = 50;
  return { sim, s, fx, at, put, ann: s.players.get("ann")!, bob: s.players.get("bob")! };
}

describe("systems", () => {
  test("every level gives everybody the same connected start, for 1 to 20 empires", () => {
    for (const level of Object.values(defaultContent().levels)) for (let n = 1; n <= 20; n++) for (let seed = 1; seed < 4; seed++) {
      const { land, starts } = buildSystem(level, n, rngFrom(seed * 77 + n));
      expect(new Set(starts).size).toBe(n);
      const seen = new Set([starts[0]]);
      for (const i of seen) for (const j of AROUND[i]) if (j >= 0 && isOpen(land[j])) seen.add(j);
      for (const s of starts) { expect(seen.has(s)).toBe(true); expect(AROUND[s].filter((j) => land[j] === LAND.NEBULA).length).toBe(1); }
    }
  });
});

describe("ships", () => {
  test("fly through your own space and take one sector beyond it", () => {
    const { sim, s, at, put } = duel();
    put(1, at(-4, 0), { ship: 1 }); put(1, at(-3, 0));
    const go = reach(sim.world, at(-4, 0), powerCache(sim.world));
    expect([go.has(at(-2, 0)), go.has(at(-1, 0))]).toEqual([true, false]);
    expect(sim.order("bob", { k: "end" })).toBe(false);
    expect(sim.order("ann", { k: "move", from: at(-4, 0), to: at(-2, 0) })).toBe(true);
    expect([s.owners[at(-2, 0)], s.ships[at(-2, 0)], s.ships[at(-4, 0)]]).toEqual([1, 1, 0]);
    expect(sim.order("ann", { k: "move", from: at(-2, 0), to: at(-1, 0) })).toBe(false);
  });
  test("need more strength than the protection, except the strongest", () => {
    const { sim, at, put } = duel();
    put(1, at(1, 0), { ship: 2 }); put(2, at(2, 0)); put(2, at(3, 0), { ship: 2 });
    const can = () => reach(sim.world, at(1, 0), powerCache(sim.world)).has(at(2, 0));
    expect(defence(sim.world, at(2, 0), powerCache(sim.world)(2))).toBe(2);
    expect(can()).toBe(false);
    sim.state.ships[at(1, 0)] = 3; expect(can()).toBe(true);
    sim.state.ships[at(3, 0)] = 4; expect(can()).toBe(false);
    sim.state.ships[at(1, 0)] = 4; expect(can()).toBe(true);
  });
  test("join up, and everything can be undone in order", () => {
    const { sim, s, at, put, ann } = duel();
    put(1, at(-4, 0), { ship: 1 }); put(1, at(-3, 0), { ship: 2 });
    sim.order("ann", { k: "move", from: at(-4, 0), to: at(-3, 0) });
    expect([s.ships[at(-3, 0)], s.done[at(-3, 0)]]).toEqual([3, 0]);
    sim.order("ann", { k: "build", what: "extractor", at: at(-4, 0) });
    expect(ann.energy).toBeLessThan(50);
    sim.order("ann", { k: "undo" }); sim.order("ann", { k: "undo" });
    expect([s.ships[at(-4, 0)], s.ships[at(-3, 0)], s.builds[at(-4, 0)], ann.energy, s.canUndo]).toEqual([1, 2, 0, 50, false]);
  });
  test("cut off from the Core they wither, and a jumpgate keeps them supplied", () => {
    const { sim, s, at, put } = duel();
    put(1, at(0, 0), { ship: 2 });
    sim.order("ann", { k: "end" }); sim.order("bob", { k: "end" });
    sim.order("ann", { k: "end" }); sim.order("bob", { k: "end" });
    expect(s.ships[at(0, 0)]).toBeLessThan(2);
    put(1, at(0, 0), { ship: 2, build: BUILD.GATE }); put(1, at(-4, 0), { build: BUILD.GATE });
    sim.order("ann", { k: "end" }); sim.order("bob", { k: "end" });
    expect(s.ships[at(0, 0)]).toBe(2);
    expect(reach(sim.world, at(0, 0), powerCache(sim.world)).has(at(-5, 0))).toBe(true);
  });
});

test("taking a Core ends that empire and the match", () => {
  const { sim, s, fx, at, put, ann, bob } = duel();
  put(1, at(4, 0), { ship: 3 }); put(2, at(6, 0), { ship: 1 });
  expect(sim.order("ann", { k: "move", from: at(4, 0), to: at(5, 0) })).toBe(true);
  expect([bob.alive, s.owners[at(6, 0)], s.wrecks[at(6, 0)], ann.energy, s.canUndo]).toEqual([false, 0, 1, 75, false]);
  expect(fx.some((f) => f.k === "fall" && f.id === "bob")).toBe(true);
  sim.tick(DT);
  expect([s.phase, s.winner]).toEqual(["results", "Ann wins the match!"]);
});

test("a flare weakens ships in its path unless a shield covers them, and lights up the sectors", () => {
  const { sim, s, at, put } = duel();
  s.flareIn = 1; s.flareDir = 0;
  put(1, at(2, 0), { ship: 2 }); put(1, at(-4, 0), { ship: 1 });
  put(2, at(4, 0), { ship: 2, build: BUILD.SHIELD });
  const w = sim.world, before = budget(w, 2, powerCache(w)(2)).income;
  expect([wedgeOf(at(2, 0)), wedgeOf(at(-4, 0))]).toEqual([0, 3]);
  sim.order("ann", { k: "end" }); sim.order("bob", { k: "end" });
  // Ann's ship is also cut off, which costs it the rest.
  expect([s.ships[at(2, 0)], s.wrecks[at(2, 0)], s.ships[at(-4, 0)], s.ships[at(4, 0)]]).toEqual([0, 1, 1, 2]);
  expect(budget(sim.world, 2, powerCache(sim.world)(2)).income).toBe(before + 2);
});

test("somebody who leaves gets their empire back", () => {
  const { sim, s, ann } = duel();
  ann.energy = 33;
  const seat = sim.seatOf("ann")!;
  sim.removePlayer("ann");
  expect([s.players.size, s.phase]).toEqual([2, "playing"]);
  for (let i = 0; i < 60 * 5; i++) sim.tick(DT);
  expect([s.turn, s.phase]).toEqual([0, "playing"]);
  sim.addPlayer("ann2", "Ann"); sim.keepSeat("ann2", seat); sim.enter("ann2");
  expect([s.seats[0], s.players.get("ann2")!.energy, s.players.get("ann2")!.alive, s.players.size]).toEqual(["ann2", 33, true, 2]);
  sim.leaveMatch("ann2"); expect(s.seats[0]).not.toBe("ann2");
  sim.enter("ann2"); expect(s.seats[0]).toBe("ann2");
});

test("turns run out, late arrivals watch, and the lobby cleans up", () => {
  const { sim, s } = duel();
  for (let i = 0; i < 61 * 60; i++) sim.tick(DT);
  expect(s.turn).toBe(1);
  sim.addPlayer("cat", "Cat"); sim.enter("cat");
  expect([s.players.get("cat")!.alive, s.seats.length]).toEqual([false, 2]);
  sim.removePlayer("ann"); sim.toLobby(); sim.tick(DT);
  expect([...s.seats].sort()).toEqual(["bob", "cat"]);
});

test("bots finish matches in every mode and level", () => {
  const c = defaultContent(), report: string[] = [];
  for (const b of Object.values(c.bots)) b.delay = 0.02;
  for (const mode of Object.keys(c.modes)) for (const level of Object.keys(c.levels)) {
    const sim = new FlareSim({ content: structuredClone(c), rng: rngFrom(mode.length * 31 + level.length) });
    sim.setBots(4); sim.setLevel(level); sim.setMode(mode); sim.startMatch();
    let n = 0;
    while (sim.state.phase !== "results" && n++ < 60000) sim.tick(0.05);
    report.push(`${mode}/${level}: ${sim.state.round} rounds, ${sim.state.winner}`);
  }
  console.log(report.join("\n"));
  expect(report.filter((r) => r.endsWith(", "))).toEqual([]);
}, 120_000);
