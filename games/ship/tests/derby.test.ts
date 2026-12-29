import { describe, expect, test } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import type { MatchResult } from "../../../core/shared/result.ts";
import { COURSES, NARROW, beside, courseOf, follow, lidOpen, pointAt } from "../course.ts";
import { untouched } from "../derby.ts";
import { ON } from "../derbySchema.ts";
import { ITEMS, type Item } from "../race.ts";
import type { DerbyFx } from "../derbySchema.ts";
import { IDLE, type Fx } from "../schema.ts";
import { ShipSim } from "../sim.ts";
import type { Keep } from "../saves.ts";
import stats from "../stats.ts";

const DT = 1 / 60;
function play(mode: "race" | "scrap", people: number, bots = 0, seed = 1, keep?: Keep) {
  const fx: Fx[] = [], results: MatchResult[] = [], sim = new ShipSim({ rng: rngFrom(seed), emit: (f) => fx.push(f), keep });
  sim.toLobby(); sim.setMode(mode); sim.setBots(bots);
  for (let i = 0; i < people; i++) sim.addPlayer(`p${i}`, `Person ${i}`);
  sim.onResult = (r) => results.push(r);
  sim.content.modes[mode].countdown = 0;
  sim.startMatch();
  const run = (seconds: number, each?: () => void) => { for (let t = 0; t < seconds && sim.state.phase === "playing"; t += DT) { each?.(); sim.tick(DT); } };
  return { sim, fx, results, run, pilot: (id: string) => sim.state.pilots.get(id)!, fly: (id: string) => sim.derby.flies.get(id)! };
}
const shipOf = (sim: ShipSim) => JSON.stringify([...sim.state.ships].map(([id, s]) => [id, s.rooms.toJSON(), s.pieces.toJSON()]));

test("the TV follows the derby finish but stays quiet on visits", () => {
  const { sim, pilot } = play("race", 2);
  expect(sim.tvCue()).toBeUndefined();
  const first = pilot("p0");
  first.done = 30; first.place = 1;
  sim.state.timer = first.done + sim.content.race.main.late - 5;
  expect(sim.tvCue()).toBe("finish");
  sim.toLobby(); sim.setMode("tour"); sim.startMatch();
  expect(sim.tvCue()).toBe("quiet");
});

describe("the courses", () => {
  test("nothing solid stands in the middle, and following the line ends at the toilet", () => {
    for (let n = 0; n < COURSES; n++) {
      const c = courseOf(n);
      expect(c.cuts.map((q) => q.kind).sort(), c.name).toEqual(["narrow", "pipe"]);
      for (const p of c.line) for (const o of c.rocks) expect(Math.hypot(p.x - o.x, p.y - o.y) - o.r, `${c.name} at ${p.x},${p.y}`).toBeGreaterThan(8);
      let at = 0;
      for (let d = 0; d <= c.long; d += 5) { const [x, y] = beside(c, d, 12); at = follow(c, x, y, at).at; }
      expect(at).toBeGreaterThan(c.long - 25);
      expect(Math.hypot(pointAt(c, c.long).x - c.toilet.x, pointAt(c, c.long).y - c.toilet.y)).toBeLessThan(1);
      // The narrow way is really free, and shorter.
      const q = c.cuts.find((k) => k.kind === "narrow")!;
      for (let l = 0; l < q.long; l += 3) for (const o of c.rocks) expect(Math.hypot(q.x + Math.sin(q.a) * l - o.x, q.y + Math.cos(q.a) * l - o.y) - o.r).toBeGreaterThan(NARROW - 1);
      for (const k of c.cuts) expect(k.to - k.from).toBeGreaterThan(k.long + 25);
    }
  });
});

describe("the toilet race", () => {
  test("all twelve ships start on the road, with no speed penalty in the back row", () => {
    const { sim, fly, pilot } = play("race", 12);
    for (const id of sim.state.pilots.keys()) expect(sim.derby.rules!.speed(id, pilot(id), fly(id))).toBe(1);
  });
  test("an uneven build can still hold a straight heading", () => {
    const { sim, run, fly, pilot } = play("race", 1);
    const p = pilot("p0"), a = p.a;
    fly("p0").frame.lean = 0.3;
    run(1, () => sim.apply("p0", { ...IDLE, mx: Math.sin(a), my: Math.cos(a) }, DT));
    expect(p.a).toBeCloseTo(a, 5);
    expect(Math.hypot(p.vx, p.vy)).toBeGreaterThan(5);
  });
  test("bots reach the toilet, and everybody gets a place of their own", () => {
    for (const seed of [3, 4]) {
      const { sim, results, run } = play("race", 0, 8, seed);
      run(181);
      expect(sim.state.phase).toBe("results");
      expect(results[0].players.map((p) => p.place)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
      expect(results[0].seconds).toBeGreaterThan(90);
      expect(results[0].seconds).toBeLessThan(170);
      expect([...sim.state.pilots.values()].filter((p) => p.done).length).toBeGreaterThan(5);
    }
  });
  test("nobody has to wait for bots, and somebody who does nothing comes last", () => {
    const { sim, results, run } = play("race", 2, 6, 5);
    run(181);
    expect(results).toHaveLength(1);
    const last = results[0].players.filter((p) => !p.bot);
    expect(last.map((p) => p.place)).toEqual([7, 7]);
    expect(sim.state.timer).toBeLessThan(sim.mode.resultsTime * 2 + 1);
  });
  test("every thing in the boxes works, and a duck stops the bad ones", () => {
    for (const what of Object.keys(ITEMS) as Item[]) for (const duck of [false, true]) {
      const { sim, fx, run, pilot, fly } = play("race", 3), c = courseOf(sim.state.course);
      run(0.05);
      for (const [i, id] of ["p0", "p1", "p2"].entries()) { const p = pilot(id), at = 300 + i * 30, q = pointAt(c, at); Object.assign(p, { x: q.x, y: q.y, a: q.a, far: at, on: duck && id !== "p0" ? ON.duck : 0 }); }
      run(DT);
      pilot("p0").has = what;
      const before = pilot("p0").far;
      sim.apply("p0", { ...IDLE, jump: true }, DT);
      run(DT);
      expect(pilot("p0").has === what && pilot("p0").talent !== "supply", what).toBe(false);
      const hit = (id: string) => (pilot(id).on & (ON.paper | ON.sheep)) !== 0 || fly(id).spin > 0, item = fx.find((f): f is Extract<DerbyFx, { k: "item" }> => f.k === "item")!;
      expect(item.what).toBe(what);
      if (what === "sheep") expect(hit("p2")).toBe(!duck);
      if (what === "flush") expect([hit("p1"), hit("p2")]).toEqual([!duck, !duck]);
      if (what === "horn") expect(hit("p1")).toBe(!duck);
      if (what === "soda") expect(fly("p0").boost).toBeGreaterThan(1);
      if (what === "plunger") expect(pilot("p0").hook).toBe("p1");
      if (what === "duck") expect(pilot("p0").on & ON.duck).toBeTruthy();
      if (what === "swap" && !duck) expect(pilot("p0").far).toBeGreaterThan(before + 20);
      if (what === "paper") expect([...sim.state.loose.values()].filter((q) => q.kind === "paper")).toHaveLength(1);
    }
  });
  test("a box goes off by itself for people with one thumb", () => {
    const { sim, fx, run, pilot } = play("race", 2);
    run(0.1);
    pilot("p0").has = "duck";
    run(sim.content.race.main.auto + 0.2);
    expect(fx.some((f) => f.k === "item" && f.id === "p0")).toBe(true);
  });
  test("the sewer only lets you in while it is open", () => {
    for (const open of [true, false]) {
      const { sim, fx, run, pilot } = play("race", 2), c = courseOf(sim.state.course), q = c.cuts.find((k) => k.kind === "pipe")!;
      run(8);
      while (lidOpen(sim.derby.time) !== open || lidOpen(sim.derby.time + 0.9) !== open) run(DT);
      const d = [Math.sin(q.a), Math.cos(q.a)];
      Object.assign(pilot("p0"), { x: q.x - d[0] * 9, y: q.y - d[1] * 9, a: q.a, vx: d[0] * 30, vy: d[1] * 30, far: q.from });
      run(0.8, () => sim.apply("p0", { ...IDLE, mx: d[0], my: d[1] }, DT));
      expect(fx.some((f) => f.k === "pipe" && f.id === "p0"), String(open)).toBe(open);
      if (!open) continue;
      run(8);
      expect(pilot("p0").far).toBeGreaterThanOrEqual(q.to - 40);
    }
  });
  test("whoever gets lost is pulled back", () => {
    const { fx, run, pilot } = play("race", 2);
    run(0.1);
    Object.assign(pilot("p0"), { x: 5000, y: 5000 });
    run(2);
    expect(fx.some((f) => f.k === "tow" && f.id === "p0")).toBe(true);
    expect(Math.abs(pilot("p0").x)).toBeLessThan(2000);
  });
});

describe("the scrapyard", () => {
  test("timing a ram protects the nose but leaves the sides exposed", () => {
    const damage = (ram: boolean, a: number) => {
      const { sim, run, pilot } = play("scrap", 3);
      run(1.5);
      if (ram) { sim.apply("p0", { ...IDLE, jump: true }, DT); run(DT); }
      Object.assign(pilot("p0"), { x: 0, y: 0, a });
      Object.assign(pilot("p1"), { x: 0, y: 10, a: Math.PI });
      sim.derby.rules!.crash("p0", "p1", { x: 0, y: 5, nx: 0, ny: 1, a: 0, b: 19 });
      return pilot("p0").worn;
    };
    const exposed = damage(false, 0);
    expect(exposed).toBeGreaterThan(0);
    expect(damage(true, 0)).toBeLessThan(exposed);
    // Without a ram the nose still blocks a part, but the side does not.
    expect(damage(false, Math.PI / 2)).toBeGreaterThan(exposed);
    expect(damage(true, Math.PI / 2)).toBe(damage(false, Math.PI / 2));
  });
  test("both hits count when two ships ram each other down to their seats", () => {
    const { sim, run, pilot, fly, fx } = play("scrap", 3);
    run(1.5);
    for (const id of ["p0", "p1"]) {
      while (fly(id).rooms.length > 2) sim.derby.tear(id, 0, 0);
    }
    sim.derby.rules!.crash("p0", "p1", { x: 0, y: 0, nx: 1, ny: 0, a: 500, b: 500 });
    for (const id of ["p0", "p1"]) {
      expect(pilot(id).pest).toBe(true);
      expect(pilot(id).hits).toBe(1);
    }
    const credited = fx.flatMap((f) => f.k === "bare" ? [stats.ko.on.bare!(f, sim, new Map())] : []);
    expect(credited).toHaveLength(2);
    expect(credited).toEqual(expect.arrayContaining([expect.objectContaining({ by: "p1", id: "p0" }), expect.objectContaining({ by: "p0", id: "p1" })]));
    const out = pilot("p0").done;
    sim.leaveMatch("p0"); sim.enter("p0");
    expect(pilot("p0").done).toBe(out);
    expect(pilot("p0").pest).toBe(true);
  });
  test("breaking rooms counts, and lasting long is worth a few points at the end", () => {
    const { sim, run, pilot, fly, results } = play("scrap", 4);
    run(1.5);
    pilot("p0").hits = 5; pilot("p1").hits = 1; run(DT);
    // Until the end only what you broke counts.
    expect([pilot("p0").place, pilot("p1").place]).toEqual([1, 2]);
    for (const id of ["p0", "p1", "p2"]) { while (fly(id).rooms.length > 2) sim.derby.tear(id, 0, 0); sim.derby.rules!.crash("p3", id, { x: pilot(id).x, y: pilot(id).y, nx: 1, ny: 0, a: 500, b: 0 }); run(1); }
    run(1);
    expect(results).toHaveLength(1);
    // p3 broke three and is the last one. p0 broke five, but was out first.
    expect(["p0", "p1", "p2", "p3"].map((id) => pilot(id).points)).toEqual([5, 2, 2, 6]);
    expect(["p3", "p0", "p2", "p1"].map((id) => pilot(id).place)).toEqual([1, 2, 3, 4]);
  });
  test("rejoining cannot repair a ship or improve its elimination time", () => {
    const { sim, run, pilot } = play("scrap", 3);
    run(3);
    sim.leaveMatch("p0"); run(1); sim.enter("p0");
    expect(pilot("p0").pest).toBe(true);
    const out = pilot("p0").done;
    sim.leaveMatch("p0"); run(22); sim.enter("p0");
    expect(pilot("p0").done).toBe(out);
    sim.addPlayer("late", "Late"); sim.enter("late"); run(DT);
    expect(pilot("late").place).toBeGreaterThan(pilot("p0").place);
  });
  test("it always ends with one winner, and no real ship changes", () => {
    for (const [seed, bots] of [[1, 2], [2, 8]] as const) {
      const { sim, results, run } = play("scrap", 0, bots, seed), before = shipOf(sim);
      run(176);
      expect(results).toHaveLength(1);
      expect(results[0].players.map((p) => p.place)).toEqual(Array.from({ length: bots }, (_, i) => i + 1));
      expect([...sim.state.pilots.values()].filter((p) => p.pest)).toHaveLength(bots - 1);
      expect(shipOf(sim)).toBe(before);
    }
  });
  test("without anybody flying, everything rusts away in time", () => {
    const { sim, run } = play("scrap", 3);
    run(176);
    expect(sim.state.phase).toBe("results");
    expect([...sim.state.pilots.values()].filter((p) => !p.pest).length).toBeLessThan(2);
  });
  test("a hard hit breaks off the room that was hit, never the seat, and a pest can throw it", () => {
    const { sim, fx, run, pilot, fly } = play("scrap", 3);
    run(1.5);
    const rooms = fly("p1").rooms.length;
    sim.derby.rules!.crash("p0", "p1", { x: pilot("p1").x, y: pilot("p1").y, nx: 1, ny: 0, a: 200, b: 0 });
    expect(fly("p1").rooms.length).toBeLessThan(rooms);
    expect(fly("p1").rooms.some((r) => r.seat)).toBe(true);
    expect(sim.state.loose.size).toBe(rooms - fly("p1").rooms.length);
    while (!pilot("p1").pest) { run(0.5); sim.derby.rules!.crash("p0", "p1", { x: pilot("p1").x, y: pilot("p1").y, nx: 1, ny: 0, a: 200, b: 0 }); }
    expect(fx.some((f) => f.k === "bare" && f.id === "p1")).toBe(true);
    // It touches a piece, flies in front of somebody and throws.
    run(3);
    const t = [...sim.state.loose.values()].find((q) => !q.by)!;
    Object.assign(pilot("p1"), { x: t.x, y: t.y });
    run(0.1);
    expect(pilot("p1").has).not.toBe("");
    const p2 = pilot("p2"), worn = p2.worn + p2.lost.length * 100;
    Object.assign(p2, { x: 0, y: 0, vx: 0, vy: 0 });
    Object.assign(pilot("p1"), { x: 0, y: -24, vx: 0, vy: 0, a: 0 });
    run(0.8);
    sim.apply("p1", { ...IDLE, my: 1, jump: true }, DT);
    run(0.8);
    expect(p2.worn + p2.lost.length * 100).toBeGreaterThan(worn);
  });
});

describe("around the match", () => {
  test("whoever never built a ship borrows a good one, and whoever did flies their own", () => {
    const { sim } = play("race", 2);
    expect([...sim.state.loaners.keys()]).toEqual(["p0", "p1"]);
    sim.toLobby(); sim.setMode("hangout"); sim.startMatch();
    expect(sim.state.pilots.size + sim.state.loaners.size).toBe(0);
    expect(untouched(sim.state.ships.get("p0")!)).toBe(true);
    for (let i = 0; i < 9 && untouched(sim.state.ships.get("p0")!); i++) sim.order("p0", { k: "shake" });
    sim.setMode("scrap");
    expect([...sim.state.loaners.keys()]).toEqual(["p1"]);
  });
  test("people come late, leave, and nobody builds in the middle", () => {
    for (const mode of ["race", "scrap"] as const) {
      const { sim, run, pilot } = play(mode, 2, 3, 7);
      run(30);
      expect(sim.order("p0", { k: "shake" })).toBe(false);
      sim.addPlayer("late", "Late");
      sim.enter("late");
      if (mode === "scrap") expect(pilot("late").pest).toBe(true); else expect(pilot("late").far).toBeGreaterThan(200);
      run(3);
      sim.removePlayer("p1"); sim.leaveMatch("p0");
      expect(sim.state.pilots.size).toBe(4);
      run(5);
      sim.enter("p0");
      expect(sim.state.pilots.has("p0")).toBe(true);
      run(170);
      expect(sim.state.phase).toBe("results");
    }
  });
  test.each(["race", "scrap"] as const)("%s respects the time limit and lets a returning host take everyone home", (mode) => {
    const { sim, run } = play(mode, 3);
    const settings = sim.content.modes[mode];
    settings.timeLimit = 0;
    run(2);
    expect(sim.state.phase).toBe("playing");
    settings.timeLimit = 3;
    run(2);
    expect(sim.state.phase).toBe("results");
    // Results are final, so somebody coming back has no pilot on the stage.
    sim.leaveMatch("p0"); sim.enter("p0");
    expect(sim.state.pilots.has("p0")).toBe(false);
    expect(sim.order("p0", { k: "again" })).toBe(false);
    expect(sim.order("p0", { k: "ships" })).toBe(false);
    sim.state.players.get("p0")!.host = true;
    expect(sim.order("p0", { k: "ships" })).toBe(true);
    expect([sim.state.mode, sim.state.derby]).toEqual(["hangout", ""]);
  });
  test("more than half of the people can start another one, and only the host goes back", () => {
    const { sim, run, results } = play("scrap", 3, 2, 3);
    run(176);
    expect(results.length + Number(sim.state.winner === "Draw")).toBe(1);
    for (const p of sim.state.players.values()) p.host = false;
    expect(sim.order("p0", { k: "ships" })).toBe(false);
    sim.order("p0", { k: "again" });
    expect(sim.state.phase).toBe("results");
    sim.order("p1", { k: "again" });
    expect(sim.state.phase).not.toBe("results");
    run(176);
    sim.state.players.get("p2")!.host = true;
    expect(sim.order("p2", { k: "ships" })).toBe(true);
    expect([sim.state.mode, sim.state.derby]).toEqual(["hangout", ""]);
  });
  // Two people who built a ship and have a planet, kept in files like the server does.
  function kept() {
    const files = new Map<string, string>(), wrote: string[] = [], keep: Keep = { read: (id) => (files.has(id) ? JSON.parse(files.get(id)!) : null), write: (id, make) => { wrote.push(id); files.set(id, JSON.stringify(make())); } };
    const home = new ShipSim({ rng: rngFrom(5), keep });
    for (const id of ["p0", "p1"]) { home.addPlayer(id, id); home.enter(id); home.order(id, { k: "shake" }); }
    for (let i = 0; i < 90; i++) home.tick(DT);
    home.order("p0", { k: "planet", id: "p0" });
    return { files, wrote, keep, home };
  }
  const world = (sim: ShipSim) => JSON.stringify([shipOf(sim), sim.state.homes.toJSON(), [...sim.state.ships.values()].map((s) => [s.stickers.toJSON(), s.things.size])]);
  test("a round of the war flies the kept ships, and writes nothing", () => {
    for (const mode of ["race", "scrap"]) {
      const { files, wrote, keep, home } = kept(), before = JSON.stringify([...files]);
      wrote.length = 0;
      const sim = new ShipSim({ rng: rngFrom(1), keep });
      sim.single = true;
      sim.setMode(mode); sim.addPlayer("p0", "Ann"); sim.addPlayer("p1", "Ben"); sim.addPlayer("b", "Bot", true); sim.startMatch();
      expect(sim.state.loaners.size).toBe(0);
      const rooms = (s: ShipSim) => [...s.state.ships.get("p0")!.rooms.values()].map((r) => `${r.part},${r.x},${r.y}`).sort();
      expect(rooms(sim)).toEqual(rooms(home));
      for (let i = 0; i < 190 * 60 && sim.state.phase !== "results"; i++) sim.tick(DT);
      expect(sim.state.phase).toBe("results");
      sim.removePlayer("p0");
      expect(wrote).toEqual([]);
      expect(JSON.stringify([...files])).toBe(before);
    }
  });
  test("a loose game leaves ships, planets and files as they were, also for whoever stood on a planet", () => {
    for (const mode of ["race", "scrap"]) {
      const { files, home: sim } = kept(), p = sim.state.players.get("p0")!;
      expect(p.on).toBeGreaterThanOrEqual(100);
      const before = world(sim), saved = JSON.stringify([...files].sort());
      sim.setMode(mode); sim.setBots(3); sim.startMatch();
      expect(p.on).toBe(0);
      const was = sim.state.homes.size;
      for (const o of [{ k: "planet", id: "p1" }, { k: "board", home: "p1" }, { k: "note", text: "Hi", art: 0 }]) sim.order("p0", o);
      expect(p.on).toBe(0);
      for (let i = 0; i < 190 * 60 && sim.state.phase !== "results"; i++) sim.tick(DT);
      expect(sim.state.phase).toBe("results");
      expect(sim.state.homes.size).toBe(was);
      sim.setBots(0); sim.setMode("hangout"); sim.startMatch();
      expect(world(sim)).toBe(before);
      expect(JSON.stringify([...files].sort())).toBe(saved);
      expect(sim.order("p0", { k: "planet", id: "p1" })).toBe(true);
      expect(p.on).toBeGreaterThanOrEqual(100);
    }
  });
});
