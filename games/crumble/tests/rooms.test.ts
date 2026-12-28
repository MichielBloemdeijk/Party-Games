import { describe, expect, test } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { HEX, SQUARE, circleHitsBlock, wallBetween } from "../grid.ts";
import { buildLevel, buildObstacles, sized, writeMap } from "../level.ts";
import { store } from "../library.ts";
import { distancesTo, reachable } from "../paths.ts";
import { TILE, type Command, type Fx } from "../schema.ts";
import { Sim } from "../sim.ts";

const DT = 1 / 60, NONE: Command = { mx: 0, my: 0, aim: 0, dist: 5, a: false, b: false, barrier: false, dash: false, reload: false };
const content = store.defaultContent(), rooms = Object.entries(content.levels).filter(([, l]) => l.grid === "square");
/** One big room of 11 by 7 tiles with a wall down the middle and a door at the bottom. */
const TEST_ROOM = ["#############", ...Array(5).fill("#.....#.....#"), "#...........#", "#...........#", "#############"].join("\n");

function setup(mode: string, ...ids: string[]) {
  const c = store.defaultContent(), fx: Fx[] = [];
  c.levels.test = { ...c.levels.office, map: TEST_ROOM, smallMap: "" };
  Object.assign(c.modes[mode], { countdown: 0, spawnShield: 0 });
  const sim = new Sim({ content: c, emit: (f) => fx.push(f), rng: rngFrom(1) });
  sim.setMode(mode); sim.setLevel("test");
  ids.forEach((id) => { sim.addPlayer(id, id); sim.enter(id); });
  sim.startMatch();
  const run = (seconds: number, cmds: Record<string, Partial<Command>> = {}) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) { for (const id of ids) sim.apply(id, { ...NONE, ...cmds[id] }, DT); sim.tick(DT); }
  };
  const p = (id: string) => sim.state.players.get(id)!;
  const put = (id: string, x: number, y: number) => Object.assign(p(id), { x, y, vx: 0, vy: 0, mx: 0, my: 0 });
  return { sim, fx, run, p, put };
}

describe("square levels", () => {
  test("every tile centre maps back to its tile", () => SQUARE.tiles.forEach((t, i) => expect(SQUARE.at(t.x, t.y)).toBe(i)));
  const connected = (level: (typeof content.levels)[string], name?: string) => {
    const tiles = buildLevel(level), kinds = buildObstacles(level, content.obstacles), blocked = (i: number) => tiles[i] >= TILE.FALLING || kinds.has(i);
    const open = tiles.map((_, i) => i).filter((i) => !blocked(i)), way = distancesTo(SQUARE, open[0], blocked);
    const places = (bad: (i: number) => boolean) => open.filter(bad).map((i) => [SQUARE.tiles[i].q, SQUARE.tiles[i].r]);
    expect(open.length, name).toBeGreaterThan(60);
    expect(places((i) => !reachable(way[i])), name).toEqual([]);
    // Nobody can walk out of the building. One expect for all tiles, because one for each is slow.
    expect(places((i) => SQUARE.tiles[i].neighbors.length !== 4 || SQUARE.tiles[i].neighbors.some((n) => tiles[n] === TILE.GONE)), name).toEqual([]);
  };
  test.each(rooms)("%s is closed, and you can walk everywhere", (_, level) => { connected(level); connected(sized(level, true)); });
  test("a small group plays on the small map", () => {
    const g = setup("shootout", "a", "b"), s = g.sim.state, size = () => s.tiles.filter((t) => t !== TILE.GONE).length; g.sim.toLobby(); g.sim.setLevel("office"); const small = size();
    for (let i = 0; i < 6; i++) g.sim.addPlayer(`x${i}`, `x${i}`); for (const id of s.players.keys()) g.sim.enter(id); g.run(0.1); expect(s.few).toBe(false); expect(size()).toBeGreaterThan(small * 1.6);
  });
  test("so is every random building", () => {
    for (let seed = 1; seed <= 200; seed++) connected({ ...content.levels.maze, map: "", seed, randomObstacles: 0, rings: 5 + (seed % 9), roomSize: 3 + (seed % 5) }, `seed ${seed}`);
  }, 30000);
  test("a map survives being written and read again", () => {
    for (const level of [content.levels.office, content.levels.duel]) {
      const tiles = buildLevel(level), chars = tiles.map((s) => (level.grid === "square" ? ".x__#" : "#x..")[s]);
      expect(buildLevel({ ...level, map: writeMap(level, chars) })).toEqual(tiles);
    }
  });
  test("the line of sight agrees with walking along the line", () => {
    const tiles = buildLevel(content.levels.office), rng = rngFrom(3), open = tiles.map((_, i) => i).filter((i) => tiles[i] === TILE.SOLID);
    for (let n = 0; n < 2000; n++) {
      const a = SQUARE.tiles[open[Math.floor(rng() * open.length)]], b = SQUARE.tiles[open[Math.floor(rng() * open.length)]], x = a.x + rng() - 0.5, y = a.y + rng() - 0.5;
      let hits = 0;
      for (let k = 0; k <= 4000; k++) if (tiles[SQUARE.at(x + ((b.x - x) * k) / 4000, y + ((b.y - y) * k) / 4000)] === TILE.WALL) hits++;
      const wall = wallBetween(SQUARE, tiles, x, y, b.x, b.y);
      if (hits > 2) expect(wall).toBe(true);
      if (!hits && wall) throw new Error(`Sees a wall that is not there: ${x},${y} to ${b.x},${b.y}`);
    }
  });
  test("hexagons have no walls", () => { expect(circleHitsBlock(HEX, [], 0, 0, 1)).toBe(null); expect(wallBetween(HEX, [], 0, 0, 9, 9)).toBe(false); });
});

describe("walls", () => {
  test("stop walking, dashing and hard pushes, and you slide along them", () => {
    const g = setup("shootout", "a");
    g.put("a", -3, -3); g.run(2, { a: { mx: 1, my: 0.4 } });
    expect(g.p("a").x).toBeCloseTo(-0.75 - 0.5, 1); expect(g.p("a").y).toBeGreaterThan(-1);
    g.put("a", -3, -3); g.run(0.5, { a: { mx: 1, dash: true } }); expect(g.p("a").x).toBeLessThan(-1.2);
    g.put("a", -1.4, -3); g.p("a").vx = 200; g.run(0.5); expect(g.p("a").x).toBeLessThan(-1.2);
  });
  test("stop bullets, bombs and explosions", () => {
    const g = setup("shootout", "a", "b"); g.put("a", -4, -3); g.put("b", 2, -3);
    g.run(2.5, { a: { a: true, b: true, dist: 6 } });
    expect(g.p("b").hp).toBe(100); expect(g.fx.some((f) => f.k === "boom" && f.x < 0)).toBe(true);
  });
  test("have no room for barriers", () => {
    const g = setup("shootout", "a"); g.put("a", -1.5, -3); g.run(0.1, { a: { barrier: true } });
    expect(g.sim.state.barriers.size).toBe(0);
  });
});

describe("health", () => {
  test("respawns near a teammate without landing on them or on missing floor", () => {
    const g = setup("teamshootout", "a", "b");
    g.p("b").team = g.p("a").team;
    g.put("b", 4.5, 0);
    // Leave only the occupied tile, its neighbour, and one across the room.
    SQUARE.tiles.forEach((t, i) => {
      if (g.sim.tile(i) === TILE.SOLID && (t.y !== 0 || ![-4.5, 3, 4.5].includes(t.x))) g.sim.setTile(i, TILE.GONE);
    });
    g.sim.spawn("a");
    expect(g.p("a").x).toBe(3);
    g.sim.setTile(SQUARE.at(3, 0), TILE.GONE);
    g.sim.spawn("a");
    expect(g.p("a").x).toBe(-4.5);
  });
  test("shots take health, and at zero you are out and come back", () => {
    const g = setup("shootout", "a", "b"); g.put("a", -4, 4); g.put("b", 4, 4);
    g.run(0.4, { a: { a: true } });
    expect(g.p("b").hp).toBeLessThan(100); expect(g.p("b").dmg).toBe(0); expect(g.p("b").alive).toBe(true);
    for (let i = 0; i < 20 && g.p("b").alive; i++) { g.put("b", 4, 4); g.run(0.1, { a: { a: true } }); }
    expect(g.p("b").alive).toBe(false); expect(g.p("a").kos).toBe(1); expect(g.p("b").falls).toBe(1);
    g.run(2.5); expect(g.p("b").alive).toBe(true); expect(g.p("b").hp).toBe(100);
  });
  test("comes back after a while without hits", () => {
    const g = setup("shootout", "a"); g.sim.hurt("a", 1, 0, 0, 0, "", "gun", 50);
    g.run(4); expect(g.p("a").hp).toBe(50); g.run(5); expect(g.p("a").hp).toBe(100);
  });
  test("depends on the class, and keeps its share when you switch", () => {
    const g = setup("shootout", "a"); g.sim.hurt("a", 1, 0, 0, 0, "", "gun", 50); g.sim.setClass("a", "gunner"); g.run(DT);
    expect(g.p("a").maxHp).toBe(125); expect(g.p("a").hp).toBeCloseTo(62.5);
  });
  test("protection after coming back ends when you shoot", () => {
    const g = setup("shootout", "a"); g.p("a").shield = 1; g.sim.hurt("a", 1, 0, 0, 0, "", "gun", 50); expect(g.p("a").hp).toBe(100);
    g.run(DT, { a: { a: true } }); g.sim.hurt("a", 1, 0, 0, 0, "", "gun", 50); expect(g.p("a").hp).toBe(50);
  });
  test("the last team standing wins the round", () => {
    const g = setup("elimination", "a", "b"); g.sim.hurt("b", 1, 0, 0, 0, "a", "gun", 500); g.run(DT * 2);
    expect(g.p("b").ghost).toBe(true); expect(g.sim.state.phase).toBe("results"); expect(g.p("a").wins).toBe(1);
  });
  test("explosions leave the floor alone in these modes", () => {
    const g = setup("shootout", "a"); g.put("a", -6, 4); g.run(1.5, { a: { b: true, dist: 6 } });
    expect([...g.sim.state.tiles].some((s) => s === TILE.CRACKED || s === TILE.FALLING)).toBe(false);
  });
});

describe("mode and level", () => {
  test("follow each other", () => {
    const sim = new Sim({ rng: rngFrom(1) }), s = sim.state, kind = () => content.levels[s.level].grid;
    for (const lobby of [true, false]) {
      if (lobby) sim.toLobby(); else sim.startMatch();
      sim.setMode("shootout"); expect(kind()).toBe("square");
      sim.setLevel("donut"); expect(s.mode).toBe("korace"); expect(s.level).toBe("donut");
      sim.setLevel("bunker"); expect(s.mode).toBe("shootout"); expect(s.level).toBe("bunker");
      sim.setMode("teamstanding"); expect(kind()).toBe("hex");
    }
  });
});

test("bots find and beat each other in every building", () => {
  for (const [level] of rooms) {
    const c = store.defaultContent(); Object.assign(c.modes.shootout, { koTarget: 5, countdown: 0 });
    const sim = new Sim({ content: c, rng: rngFrom(9) });
    sim.setMode("shootout"); sim.setLevel(level); sim.setBots(5); sim.startMatch();
    let t = 0;
    for (; t < 200 && sim.state.phase === "playing"; t += DT) {
      sim.tick(DT);
      for (const p of sim.state.players.values()) if (p.alive && sim.grid.at(p.x, p.y) >= 0) expect(sim.state.tiles[sim.grid.at(p.x, p.y)]).toBe(TILE.SOLID);
    }
    expect(Math.max(...[...sim.state.players.values()].map((p) => p.kos)), level).toBeGreaterThanOrEqual(5);
  }
}, 60000);
