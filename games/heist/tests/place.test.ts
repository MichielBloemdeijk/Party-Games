import { expect, test } from "vitest";
import { TICK_RATE } from "../../../core/shared/config.ts";
import { rngFrom } from "../../../core/shared/random.ts";
import { Ground, doorAt } from "../ground.ts";
import { defaultContent } from "../library.ts";
import { DOOR, OUTSIDE, buildPlace, dock, flood, nodeOf, packPlace, parseLoot, readPlace, unfair } from "../place.ts";
import { IDLE } from "../schema.ts";
import { HeistSim } from "../sim.ts";

const content = defaultContent(), sizes = (kind: string) => content.loot[kind];
const SEEDS = 25, all = Object.keys(content.levels).flatMap((level) => [1, 2, 3, 4].flatMap((crews) => Array.from({ length: SEEDS }, (_, seed) => ({ level, crews, seed }))));
const build = (e: (typeof all)[number]) => buildPlace(content.levels[e.level], rngFrom(e.seed + 1), e.crews, sizes);

test("every building has enough loot, and everything in it can be reached from every car", () => {
  for (const e of all) {
    const p = build(e), name = JSON.stringify(e), g = new Ground(p);
    expect(p.cars.length, name).toBe(e.crews);
    expect(p.items.length, name).toBeGreaterThan(5 + e.crews * 3);
    expect(p.items.filter((i) => sizes(i.kind).people > 1).length, name).toBeGreaterThanOrEqual(1);
    expect(p.rounds.length, name).toBeGreaterThan(0);
    // Without opening a single lock there is always something to take.
    g.update((n) => (p.doors[n].kind === DOOR.OPEN ? 0 : 100), () => false);
    // A guard at the main entrance must leave a second way out, even with one crew.
    const exits = p.doors.filter((d) => d.kind === DOOR.OPEN && d.rooms[1] === -1).map(doorAt);
    expect(exits.length, name).toBeGreaterThanOrEqual(2);
    const inside = exits.map(({ x, y }) => ({
      x: Math.max(OUTSIDE + 2, Math.min(p.w - OUTSIDE - 2, x)),
      y: Math.max(OUTSIDE + 2, Math.min(p.h - OUTSIDE - 2, y)),
    }));
    const loop = flood(p, nodeOf(p, inside[0]), (x, y) => !g.inside(x, y) || g.solid(x, y));
    for (const door of inside) expect(loop[nodeOf(p, door)], name).toBeLessThan(200);
    p.cars.forEach((c, i) => {
      const keys = g.way(dock(c), true), none = g.way(dock(c));
      for (const at of [...p.items, p.phone, p.fuse, ...p.rounds.flat()]) expect(keys[nodeOf(p, at)], `${name} car ${i}`).toBeLessThan(200);
      const easy = p.items.filter((k) => none[nodeOf(p, k)] < 200), home = dock(c);
      expect(easy.length, `${name} without locks`).toBeGreaterThan(2);
      expect(easy.some((k) => !k.prize && sizes(k.kind).people === 2), name).toBe(true);
      expect(easy.some((k) => sizes(k.kind).people === 1 && g.sees(home.x, home.y, k.x, k.y) && none[nodeOf(p, k)] <= 7), name).toBe(true);
    });
    // Everybody starts at the same distance from the loot, more or less.
    expect(unfair(p, sizes), name).toBeLessThan(0.75);
  }
}, 30_000);

test("the first grab through a car entrance goes straight back into the car without help", () => {
  // A larger object just inside the door used to catch the grab intended for the first small item.
  for (const [level, seed] of [["museum", 550], ["bank", 519], ["hotel", 528], ["villa", 568]] as const) {
    const sim = new HeistSim({ content: defaultContent(), rng: rngFrom(seed) });
    sim.setMode("job"); sim.setLevel(level); sim.toLobby();
    sim.addPlayer("a", "A"); sim.addPlayer("b", "B"); sim.startMatch();
    const s = sim.state, p = s.players.get("a")!, side = sim.ground.place.cars[0].side;
    const dx = [0, -1, 0, 1][side], dy = [1, 0, -1, 0][side];
    for (let t = 0; t < (sim.mode.countdown + 5) * TICK_RATE && !s.cars[0].things; t++) {
      const walk = p.hold ? -1 : 1;
      sim.apply("a", { ...IDLE, mx: dx * walk, my: dy * walk, a: !p.hold && p.can === "grab" }, 1 / TICK_RATE);
      sim.tick(1 / TICK_RATE);
    }
    expect(s.cars[0].things, level).toBe(1);
  }
});

test("even the small hotel with a vault offers a shared load before opening locks", () => {
  const p = buildPlace(content.levels.hotel, rngFrom(191), 1, sizes), g = new Ground(p);
  g.update((i) => p.doors[i].kind === DOOR.OPEN ? 0 : 100, () => false);
  const way = g.way(g.dock(0));
  expect(p.items.some((k) => !k.prize && sizes(k.kind).people === 2 && way[nodeOf(p, k)] < 200)).toBe(true);
});

test("a building arrives the same over the network", () => {
  for (const e of all.filter((_, i) => i % 9 === 0)) {
    const p = build(e), text = packPlace(p), q = readPlace(text);
    expect(q.cells).toEqual(p.cells);
    expect([q.w, q.h, q.doors, q.cars]).toEqual([p.w, p.h, p.doors, p.cars]);
    expect(text.length).toBeLessThan(9000);
  }
});

test("the same numbers give the same building, and other numbers another one", () => {
  const [a, b, c] = [1, 1, 2].map((seed) => packPlace(buildPlace(content.levels.museum, rngFrom(seed), 2, sizes)));
  expect(a).toBe(b);
  expect(a).not.toBe(c);
  expect(parseLoot("bag 2, piano, nonsense!, duck 1")).toEqual(["bag", "bag", "piano", "duck"]);
  expect(flood(build(all[0]), 0)[0]).toBe(0);
});

test("every big thing fits through every building to every car, with walls that really stop it", () => {
  let hauled = 0;
  for (const level of Object.keys(content.levels)) for (let seed = 1; seed <= 6; seed++) {
    const sim = new HeistSim({ content: defaultContent(), rng: rngFrom(seed * 31) });
    sim.content.levels[level].guards = 0;
    sim.content.world.main.alarmAt = 1000; sim.content.world.main.noise = 0;
    sim.content.modes.evening.quiet = 600; sim.content.modes.evening.countdown = 0;
    sim.setLevel(level); sim.toLobby();
    for (let i = 0; i < 6; i++) sim.addPlayer(`p${i}`, `P${i}`);
    sim.startMatch();
    sim.state.locks.forEach((_, i) => { sim.state.locks[i] = 0; }); sim.refresh();
    const crew = [...sim.state.players].filter(([, p]) => p.team === 1), g = sim.ground;
    for (const [loot, l] of [...sim.state.loot]) {
      if (!sim.isBig(l)) continue;
      const kind = l.kind, start = sim.now, count = sim.stock[0].length, body = sim.things.get(loot)!.body;
      crew.forEach(([id, p], i) => { sim.letGo(id, true); Object.assign(p, g.near(l.x + Math.cos(i * 2) * 1.2, l.y + Math.sin(i * 2) * 1.2)); sim.grab(id, p, loot); });
      while (sim.stock[0].length === count && sim.now - start < 60) {
        // Something heavy may break what is in the middle of a room, and then there is another way.
        const d = g.haul(g.way(g.dock(0)), body);
        for (const [id] of crew) sim.apply(id, { mx: d.x, my: d.y, a: false, b: false, c: false }, 1 / 60);
        sim.tick(1 / 60);
      }
      expect(sim.now - start, `${kind} in ${level} ${seed}`).toBeLessThan(45);
      hauled++;
    }
  }
  expect(hauled).toBeGreaterThan(80);
}, 30_000);
