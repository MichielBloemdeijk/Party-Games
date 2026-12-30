import { execFileSync } from "node:child_process";
import { describe, expect, test } from "vitest";
import { think } from "../bots.ts";
import { MINDS } from "../minds.ts";
import { defaultContent } from "../library.ts";
import { AROUND, LAND, SIZE, buildGalaxy, isOpen, wedgeOf } from "../map.ts";
import { BUILD, WRECK, budget, costOf, defence, powerCache, reach, type Order } from "../rules.ts";
import type { Fx } from "../schema.ts";
import { resolve, type Claim } from "../resolve.ts";
import { FlareSim } from "../sim.ts";
import { spread } from "../storms.ts";
import { rngFrom } from "../../../core/shared/random.ts";

const DT = 1 / 60;
const at = (q: number, r = 0) => { let i = SIZE >> 1; for (let n = 0; n < Math.abs(q); n++) i = AROUND[i][q > 0 ? 0 : 3]; for (let n = 0; n < Math.abs(r); n++) i = AROUND[i][r > 0 ? 1 : 4]; return i; };
/** Ann on the left, Bob on the right and maybe Cat above, in open space with all lanes. Everybody plans at once. */
function duel(mode = "conquest", cat = false) {
  const fx: Fx[] = [], sim = new FlareSim({ rng: rngFrom(4), emit: (f) => fx.push(f) }), ids = ["ann", "bob", ...(cat ? ["cat"] : [])];
  sim.setBots(0);
  for (const id of ids) sim.addPlayer(id, id);
  sim.setMode(mode); sim.content.modes[mode].countdown = 0;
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

test("in Burning Suns a bot buys single fleets, joins them and flies through a shield", () => {
  const { sim, s, put, go } = duel("suns"), home = at(-5), target = at(-4);
  put(2, at(5));
  put(2, target, { build: BUILD.CORE | BUILD.SHIELD });
  go();
  const d = sim.draftOf("ann")!, rng = rngFrom(12);
  d.energy = 100;
  const choose = () => think(sim.worldOf(d), 1, d.energy, MINDS.quick, rng, -1);
  for (const cost of [9, 10, 11]) {
    const buy = choose(), before = d.energy;
    expect(buy).toEqual({ k: "build", at: home, what: "ship1" });
    expect(sim.order("ann", buy!)).toBe(true);
    expect(before - d.energy).toBe(cost);
  }
  const attack = choose();
  expect(attack).toEqual(move(home, target));
  expect(sim.order("ann", attack!)).toBe(true);
  sim.finish();
  expect([s.owners[target], s.ships[target]]).toEqual([1, 3]);
});

test("every galaxy connects everybody by lanes, with the same home, for 1 to 20 empires", () => {
  for (const level of Object.values(defaultContent().levels)) for (let n = 1; n <= 20; n++) for (let seed = 1; seed < 4; seed++) {
    const { land, lanes, starts } = buildGalaxy(level, n, rngFrom(seed * 77 + n));
    expect(new Set(starts).size).toBe(n);
    const seen = new Set([starts[0]]);
    for (const i of seen) AROUND[i].forEach((j, k) => { if (lanes[i] >> k & 1) { expect(lanes[j] >> ((k + 3) % 6) & 1).toBe(1); seen.add(j); } });
    expect(seen.size).toBe(land.filter(isOpen).length);
    for (const s of starts) { expect(lanes[s]).toBe(63); expect(AROUND[s].filter((j) => land[j] === LAND.GIANT).length).toBe(1); }
  }
}, 30_000);

test("the smallest galaxy with the largest black hole still has a home for everybody", () => {
  // This used to go on forever, so it runs in a process that can be stopped.
  const code = `
    const { buildGalaxy } = await import("./games/flare/map.ts"), { defaultContent } = await import("./games/flare/library.ts"), { rngFrom } = await import("./core/shared/random.ts");
    const level = { ...defaultContent().levels.ember, rings: 4, holeSize: 2 };
    console.log(JSON.stringify([1, 2, 3].map((n) => new Set(buildGalaxy(level, n, rngFrom(n)).starts).size)));`;
  const out = execFileSync(process.execPath, ["--import", "tsx", "--input-type=module", "-e", code], { timeout: 15_000, killSignal: "SIGKILL", encoding: "utf8" });
  expect(JSON.parse(out)).toEqual([1, 2, 3]);
}, 20_000);

describe("planning", () => {
  test("a fleet moving through its own systems heads towards the enemy when alliances change", () => {
    const { sim, put } = duel("conquest", true);
    // One lane with Ann in the middle and a defended system at each end.
    sim.lanes.fill(0);
    for (let q = -2; q < 2; q++) { sim.lanes[at(q)] |= 1; sim.lanes[at(q + 1)] |= 8; }
    put(2, at(-2), { ship: 2 }); put(3, at(2), { ship: 2 });
    put(1, at(-1)); put(1, at(0), { ship: 1 }); put(1, at(1));
    const w = sim.world;
    for (const ally of [2, 3]) {
      w.team = (owner) => owner === 1 || owner === ally ? 1 : 2;
      expect(think(w, 1, 0, MINDS.quick, rngFrom(1), -1)).toEqual(move(at(0), at(ally === 2 ? 1 : -1)));
    }
  });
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
    const { sim, put, go } = duel(), build = (what: "mine" | "shield" | "gate") => sim.order("ann", { k: "build", what, at: at(-4) });
    put(1, at(-4)); go();
    expect([build("mine"), build("mine"), build("shield"), build("gate")]).toEqual([true, false, true, false]);
  });
});

describe("everything happens at once", () => {
  /** Runs the same plans in both orders: the result must never depend on who was first. */
  const both = (setup: (d: ReturnType<typeof duel>) => void, orders: [string, Order][], check: (d: ReturnType<typeof duel>) => void) => {
    for (const list of [orders, [...orders].reverse()]) { const d = duel("conquest", true); setup(d); d.go(); expect(d.all(...list)).toBe(true); d.end(); check(d); }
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
  /** Two Dreadnoughts on each side and a steady supply of Scouts to repair them. */
  function lane(gap = 0, mode = "conquest") {
    const d = duel(mode), { sim, s, put, go } = d;
    sim.land.fill(LAND.VOID); sim.lanes.fill(0);
    for (let q = -10; q <= 9 + gap; q++) {
      const i = at(q);
      sim.land[i] = LAND.SUN; sim.lanes[i] = (q > -10 ? 8 : 0) | (q < 9 + gap ? 1 : 0);
      if (q < 0 || q >= gap) put(q < 0 ? 1 : 2, i, { ship: q >= -2 && q <= 1 + gap ? 4 : 0, build: BUILD.MINE | (Math.abs(q) === 5 ? BUILD.CORE : 0) });
    }
    go();
    const a = at(-1), b = at(gap);
    const clash = (repair = false) => {
      if (repair) expect(d.all(["ann", { k: "build", at: a, what: "ship1" }], ["bob", { k: "build", at: b, what: "ship1" }])).toBe(true);
      expect(d.all(["ann", move(a, at(0))], ["bob", move(b, gap ? at(0) : a)])).toBe(true);
      d.end();
    };
    return { ...d, a, b, clash };
  }
  test("Dreadnoughts that tie twice on a lane let luck decide, and the film shows who broke through", () => {
    const { sim, s, fx, clash, a, b } = lane();
    clash();
    expect([s.owners[a], s.owners[b], s.ships[a], s.ships[b]]).toEqual([1, 2, 3, 3]);
    expect([...s.breakthroughs].map((x) => [x.by, x.from, x.to, x.chance.toFixed(2)])).toEqual([[1, a, b, "0.40"], [2, b, a, "0.40"]]);
    (sim as any).rng = () => 0.1; clash(true);
    expect([s.owners[a], s.owners[b], s.ships[b], s.ships[a], s.breakthroughs.length]).toEqual([1, 1, 4, 0, 0]);
    const film = fx.find((e) => e.k === "film" && e.round === 2);
    expect(film?.k === "film" && film.fights[0].breakthrough).toBe(1);
  });
  test("a second tie can also be a draw, and is then drawn again", () => {
    const { sim, s, clash, a, b } = lane(1);
    clash(); (sim as any).rng = () => 0.5; clash(true);
    expect([s.owners[at(0)], s.ships[a], s.ships[b], s.breakthroughs.length]).toEqual([0, 3, 3, 2]);
    (sim as any).rng = () => 0.9; clash(true);
    expect([s.owners[at(0)], s.ships[at(0)]]).toEqual([2, 4]);
  });
  test("whoever lost the last ties gets better odds, and practically never loses three in a row", () => {
    const odds = (...lost: [number, number][]) => { const { sim, s, clash } = lane(1); for (const [o, n] of lost) (sim as any).unlucky.set(o, n); clash(); return [...s.breakthroughs].map((x) => Number(x.chance.toFixed(2))); };
    expect([odds(), odds([1, 1]), odds([1, 1], [2, 1]), odds([2, 2]), odds([1, 5], [2, 2])]).toEqual([[0.4, 0.4], [0.6, 0.2], [0.4, 0.4], [0, 0.8], [0.4, 0.4]]);
  });
  test("losing a tie counts for the next one, and winning starts again", () => {
    const { sim, clash } = lane(1), lost = (sim as any).unlucky as Map<number, number>;
    clash(); (sim as any).rng = () => 0.1; clash(true);
    expect([lost.get(1), lost.get(2)]).toEqual([0, 1]);
  });
  test("the odds are gone when nobody ties there for a round", () => {
    const { s, end, clash } = lane(1);
    clash(); expect(s.breakthroughs[0].from).toBe(-1);
    end(); expect(s.breakthroughs.length).toBe(0);
  });
  test("the marked bot repairs its front fleet and pushes it through, keeping its supply line", () => {
    const { sim, s, clash } = lane();
    clash();
    const { from, to, by } = s.breakthroughs[0]; s.breakthroughs[0].chance = 0.6;
    const id = s.seats[by - 1], draft = sim.draftOf(id)!;
    const play = () => think(sim.worldOf(draft), by, draft.energy, MINDS[sim.content.bots.medium.mind], rngFrom(4), -1);
    const repair = play();
    expect(repair).toEqual({ k: "build", at: from, what: "ship1" });
    expect(sim.order(id, repair!)).toBe(true);
    expect(play()).toEqual(move(from, to));
  });
  test("a three-way tie goes by the odds, but stronger attacks, ranks and other targets ignore it", () => {
    const { sim } = duel("conquest", true);
    for (const order of [[1, 2, 3], [3, 2, 1]]) {
      const fight = (to: number, strong = 0, first = 0, priority = 2) => {
        const w = sim.world;
        w.breakthroughs = [{ from: -1, to: at(0), by: priority, chance: 0.8 }];
        const claims: Claim[] = order.map((by) => ({ by, to, from: at(by), strength: 4 }));
        resolve(w, claims, { strong: (o) => o === strong, rank: (o) => Number(o !== first), attack: true }, () => 0.9);
        return w.board.owner[to];
      };
      expect([fight(at(0)), fight(at(0), 3), fight(at(0), 0, 1), fight(at(-1)), fight(at(0), 0, 0, 4)]).toEqual([2, 3, 1, 0, 0]);
    }
  });
  test("a race ends if another fleet eliminates one of the rivals that same round", () => {
    const { s, put, go, all, end, ann } = duel("conquest", true);
    put(1, at(-1), { ship: 4 }); put(2, at(1), { ship: 4 }); put(3, at(-4), { ship: 4 });
    go();
    expect(all(["ann", move(at(-1), at(0))], ["bob", move(at(1), at(0))], ["cat", move(at(-4), at(-5))])).toBe(true);
    end();
    expect([ann.alive, s.owners[at(0)], s.breakthroughs.length]).toEqual([false, 0, 0]);
  });
  test("luck does not break ties between damaged fleets", () => {
    const { s, clash, a, b } = lane(1);
    clash(); clash();
    expect([s.owners[a], s.owners[b], s.ships[a], s.ships[b], s.breakthroughs.length]).toEqual([1, 2, 2, 2, 0]);
  });
  test("One by One lets the attacker take an equally strong fleet immediately", () => {
    const { s, all, end, a, b } = lane(0, "classic");
    expect(all(["ann", move(a, b)])).toBe(true);
    end();
    expect([s.owners[b], s.ships[b], s.breakthroughs.length]).toEqual([1, 4, 0]);
  });
  test("protection counts after everybody has moved", () => {
    const setup = (d: ReturnType<typeof duel>) => { for (const q of [-4, -3, -2, -1]) d.put(1, at(q)); d.put(1, at(-1), { ship: 2 }); for (const q of [0, 1, 2, 3, 4]) d.put(2, at(q)); d.put(2, at(3), { ship: 2 }); };
    both(setup, [["ann", move(at(-1), at(0))]], ({ s }) => expect(s.owners[at(0)]).toBe(1));
    both(setup, [["ann", move(at(-1), at(0))], ["bob", move(at(3), at(1))]], ({ s }) => expect([s.owners[at(0)], s.ships[at(-1)]]).toEqual([2, 2]));
  });
  test("two Capitals can fall together, and both move", () => {
    const { s, put, go, all, end, ann, bob } = duel();
    put(1, at(4), { ship: 3 }); put(2, at(-4), { ship: 3 }); go();
    expect(all(["ann", move(at(4), at(5))], ["bob", move(at(-4), at(-5))])).toBe(true);
    end();
    expect([ann.alive, bob.alive, s.builds[at(4)], s.builds[at(5)], s.builds[at(-4)]]).toEqual([true, true, BUILD.CORE, 0, BUILD.CORE]);
  });
});

test("an empire without two connected systems is over, and planets keep their improvements", () => {
  const { sim, s, fx, put, go, all, end, ann, bob } = duel();
  put(1, at(4), { ship: 3 }); put(2, at(5), { build: BUILD.CORE | BUILD.MINE }); put(2, at(6), { ship: 1 }); go();
  expect(all(["ann", move(at(4), at(5))])).toBe(true); end();
  expect([bob.alive, s.owners[at(6)], s.wrecks[at(6)], s.builds[at(5)], ann.energy > 60]).toEqual([false, 0, 1, BUILD.MINE, false]);
  expect(fx.some((f) => f.k === "fall" && f.out && f.id === "bob" && f.at === at(5))).toBe(true);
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

test("a larger empire that loses its Capital keeps its land and shields, but no energy", () => {
  const { sim, s, put, go, all, end, ann, bob } = duel();
  put(1, at(4), { ship: 3 }); put(2, at(6)); put(2, at(7)); put(2, at(6, 1), { build: BUILD.SHIELD }); put(2, at(-1)); go();
  expect(all(["ann", move(at(4), at(5))])).toBe(true); end();
  const home = [...s.builds].findIndex((b, i) => s.owners[i] === 2 && b & BUILD.CORE);
  // It goes to an empty system of the largest part.
  expect([bob.alive, [at(6), at(7)].includes(home), s.owners[at(-1)], ann.energy < 80]).toEqual([true, true, 2, true]);
  expect(bob.energy).toBe(budget(sim.world, 2, powerCache(sim.world)(2)).net);
});

test("upkeep rises steeply, and without energy all fleets are lost and become storms", () => {
  expect(Object.values(defaultContent().ships).map((d) => d.upkeep)).toEqual([2, 6, 14, 24]);
  const { sim, s, fx, put, go, end, ann } = duel();
  put(1, at(-4), { ship: 4 }); put(1, at(-3), { ship: 1 }); put(2, at(4), { ship: 1 }); go();
  sim.draftOf("ann")!.energy = 5; end();
  expect([ann.energy, s.ships[at(-4)], s.ships[at(-3)], s.wrecks[at(-4)], s.ships[at(4)]]).toEqual([0, 0, 0, WRECK.WRECK, 1]);
  expect(fx.some((f) => f.k === "broke" && f.id === "ann")).toBe(true);
  end(); expect(s.wrecks[at(-4)]).toBe(WRECK.STORM);
});

test("storms spread like trees, and clearing one pays", () => {
  const { sim, s, put, go, all, end } = duel(), flat = (w: [number, number][], ships: number[] = []) => { const z = () => Array<number>(SIZE).fill(0), wrecks = z(), sh = z(); for (const [i, k] of w) wrecks[i] = k; for (const i of ships) sh[i] = 1; return { land: Array<number>(SIZE).fill(LAND.SUN), ships: sh, builds: z(), wrecks }; };
  const always = () => 0, none = new Set<number>();
  // One storm alone stays put, two reach the systems that touch both.
  expect([...spread(flat([[at(0), WRECK.STORM]]), none, 0.2, 0.3, always)]).toEqual([]);
  expect([...spread(flat([[at(0), WRECK.STORM], [at(1), WRECK.STORM]]), none, 0.2, 0.3, always).keys()].sort()).toEqual([at(0, 1), at(1, -1)].sort());
  expect(spread(flat([[at(0), WRECK.STORM], [at(1), WRECK.STORM]], [at(0, 1), at(1, -1)]), none, 0.2, 0.3, always).size).toBe(0);
  expect(spread(flat([[at(0), WRECK.STORM], [at(1), WRECK.STORM]]), new Set([at(0), at(1)]), 0.2, 0.3, always).size).toBe(0);
  const rim = flat([[at(0), WRECK.RIM]]); rim.land[at(2)] = LAND.VOID;
  expect([...spread(rim, none, 0.2, 0.3, always)]).toEqual([[at(1), WRECK.RIM]]);

  put(1, at(-4), { ship: 1 }); put(1, at(-3)); s.wrecks[at(-3)] = WRECK.STORM; go();
  const before = budget(sim.world, 1, powerCache(sim.world)(1)).income;
  expect(all(["ann", move(at(-4), at(-3))])).toBe(true);
  const d = sim.draftOf("ann")!;
  expect([d.energy, d.wrecks[at(-3)], d.done[at(-3)], budget(sim.worldOf(d), 1, powerCache(sim.worldOf(d))(1)).income]).toEqual([53, 0, 1, before + 1]);
  s.wrecks[at(0)] = WRECK.WRECK; end(); expect(s.wrecks[at(0)]).toBe(WRECK.WRECK); end(); expect(s.wrecks[at(0)]).toBe(WRECK.STORM);
});

test("a captured hypergate opens the network, and every gate costs more", () => {
  const { sim, put, go } = duel();
  put(1, at(-4), { build: BUILD.GATE, ship: 2 }); put(2, at(3), { build: BUILD.GATE }); go();
  const range = () => reach(sim.world, at(-4), powerCache(sim.world));
  expect([range().has(at(3)), range().has(at(2)), costOf(sim.world, 1, "gate"), costOf(sim.world, 3, "gate")]).toEqual([true, false, 45, 35]);
  put(2, at(3), { build: BUILD.GATE, ship: 2 }); expect(range().has(at(3))).toBe(false);
  put(2, at(3), { build: BUILD.GATE }); sim.content.world.main.gatesShared = false; expect(range().has(at(3))).toBe(false);
});

test("mining worlds grow outwards from the Capital, along lanes", () => {
  const { sim, put, go } = duel(), mine = (q: number) => sim.order("ann", { k: "build", what: "mine", at: at(q) });
  for (const q of [-4, -3, -2]) put(1, at(q));
  go();
  expect([mine(-3), mine(-4), mine(-2), mine(-3)]).toEqual([false, true, false, true]);
  sim.order("ann", { k: "undo" }); sim.lanes[at(-4)] &= ~1; sim.lanes[at(-3)] &= ~8;
  expect(mine(-3)).toBe(false);
});

test("a fortress world stops strength 3, and can replace a shield world", () => {
  const { sim, put, go } = duel(), build = (what: "shield" | "fort") => sim.order("ann", { k: "build", what, at: at(-4) }), fort = () => { const d = sim.draftOf("ann")!, w = sim.worldOf(d); return [d.builds[at(-4)], defence(w, at(-4), powerCache(w)(1)), budget(w, 1, powerCache(w)(1)).upkeep, d.energy]; };
  put(1, at(-4)); go();
  expect([build("shield"), ...fort()]).toEqual([true, BUILD.SHIELD, 2, 1, 40]);
  expect([build("fort"), ...fort()]).toEqual([true, BUILD.FORT, 3, 2, 20]);
  sim.draftOf("ann")!.energy = 99;
  expect([build("fort"), build("shield")]).toEqual([false, false]);
});

test("shields reach as far, and survive a capture, as the settings say", () => {
  for (const [reach, falls] of [[1, false], [2, true]] as const) {
    const { sim, s, put, go, end } = duel(), rules = sim.content.world.main;
    rules.shieldReach = reach; rules.shieldsFall = falls;
    for (let q = -4; q <= -1; q++) put(1, at(q), { build: q === -4 ? BUILD.SHIELD : 0 });
    go();
    expect([-3, -2, -1].map((q) => defence(sim.world, at(q), powerCache(sim.world)(1)))).toEqual(reach === 1 ? [2, 0, 0] : [2, 2, 0]);
    put(2, at(-4, 1), { ship: 3 }); go();
    expect(sim.order("bob", move(at(-4, 1), at(-4)))).toBe(true);
    end();
    expect([s.owners[at(-4)], s.builds[at(-4)] & BUILD.SHIELD]).toEqual([2, falls ? 0 : BUILD.SHIELD]);
  }
});

test("factions only count when they are on", () => {
  const { sim, s, put } = duel();
  put(1, at(-4), { ship: 1 }); s.players.get("ann")!.cls = "nomads";
  const far = () => { for (const q of [-3, -2, -1, 0]) put(1, at(q)); return reach(sim.world, at(-4), powerCache(sim.world)).has(at(1)); };
  expect(far()).toBe(false);
  sim.content.world.main.factions = true;
  expect([far(), sim.content.modes.conquest.flareEvery]).toEqual([true, 0]);
});

test("the Guild saves 15% on the rising price only when factions are on", () => {
  const { sim, put, ann } = duel();
  ann.cls = "miners";
  put(1, at(-4), { build: BUILD.MINE });
  expect(costOf(sim.world, 1, "mine")).toBe(14);
  sim.content.world.main.factions = true;
  expect(costOf(sim.world, 1, "mine")).toBe(12);
});

test("a mining world earns a fixed amount, and the next one costs more", () => {
  const { sim, put } = duel();
  put(1, at(-4)); put(1, at(-3));
  const before = budget(sim.world, 1, powerCache(sim.world)(1)).income;
  put(1, at(-4), { build: BUILD.MINE });
  const bill = budget(sim.world, 1, powerCache(sim.world)(1));
  expect(bill.income).toBe(before + 5);
  expect(bill.upkeep).toBe(1);
  expect([costOf(sim.world, 1, "mine"), costOf(sim.world, 2, "mine")]).toEqual([14, 12]);
  expect(defence(sim.world, at(-4), powerCache(sim.world)(1))).toBe(1);
});

test("a flare weakens fleets in its path unless a shield covers them, and lights up the systems", () => {
  const { s, put, go, end } = duel("flares");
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
  put(1, at(-4)); go(); s.round = 60; end(); sim.tick(DT);
  expect([s.phase, s.winner]).toEqual(["results", "ann wins the match!"]);
});

test("in Last Empire 60% of the galaxy wins at once, and everybody keeps their place", () => {
  const { sim, s, fx, put, go, end } = duel("conquest", true), open = sim.land.filter(isOpen).length, need = Math.ceil(open * 0.6);
  const free = [...sim.land.keys()].filter((i) => isOpen(sim.land[i]) && !s.owners[i]);
  for (let n = 0; n < 5; n++) put(2, free.pop()!);
  for (const i of free.slice(0, need - 2)) put(1, i);
  go(); end(); sim.tick(DT);
  expect(s.phase).toBe("playing");
  put(1, free[need - 2]); go(); end(); sim.tick(DT);
  expect([s.phase, s.winner, fx.some((f) => f.k === "reign" && f.by === 1), s.players.get("bob")!.alive, s.players.get("bob")!.kos > 0]).toEqual(["results", "ann wins the match!", true, true, true]);
});

test("only the modes that are won by staying last end early", () => {
  expect(Object.entries(defaultContent().modes).filter(([, m]) => m.dominion).map(([id]) => id)).toEqual(["conquest", "alliance", "flares", "classic"]);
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
