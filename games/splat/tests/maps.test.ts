import { describe, expect, test } from "vitest";
import { zoneSpots } from "../goals.ts";
import { apartness, judge, kindOf, layoutOf, type Layout } from "../layout.ts";
import { buildField, fieldOf, findPath, nodeAt, nodeSpot } from "../level.ts";
import { defaultContent } from "../library.ts";
import { RIDE } from "../move.ts";
import { roomsOf } from "../rooms.ts";
import { IDLE, type Command } from "../schema.ts";
import { PaintSim } from "../sim.ts";
import { castRay } from "../solids.ts";
import { HELD, bitOf } from "../streaks.ts";
import { terrainOf } from "../terrain.ts";
import { rngFrom } from "../../../core/shared/random.ts";

/** Looking at a big map takes seconds, so once is enough. */
const seen = new Map<string, Layout>(), shape = (id: string): Layout => { let l = seen.get(id); if (!l) seen.set(id, (l = layoutOf(fieldOf(defaultContent().levels[id])))); return l; };
const DT = 1 / 60, levels = Object.entries(defaultContent().levels), field = (rows: string[], more = {}) => buildField({ map: rows.join("\n"), mirror: false, ...more });
/** A house of one room. Its middle is (0, 0), with a door on the right. */
const HOUSE = ["........", "..wwww..", "..w,,d..", "..wwww..", "........"];

describe("the maps that come with the game", () => {
  test("every row is just as long", () => { for (const [id, l] of levels) expect(new Set(l.map.trim().split("\n").map((r) => r.trim().length)).size, id).toBe(1); });
  test.each(levels)("%s has what its kind of map needs", (id) => {
    expect(judge(shape(id), kindOf(id)).filter((a) => !a.good).map((a) => `${a.ask}: ${a.got}, should be ${a.want}. ${a.todo}`)).toEqual([]);
  }, 60000);
  test("no two of them play the same", () => {
    const all = levels.map(([id]) => ({ id, l: shape(id) }));
    all.forEach((a, i) => all.slice(i + 1).forEach((b) => expect(apartness(a.l, b.l), `${a.id} and ${b.id}`).toBeGreaterThan(0.38)));
  }, 60000);
});

describe("rooms", () => {
  const f = field(HOUSE);
  test("a wall is thin and stops paint, and a door lets you through", () => {
    const inside = nodeAt(f, 1, 0, 0), left = nodeAt(f, -7, 0, 0);
    expect(castRay(f.solids, -7, 0, 1.4, 6, 0, 0)).not.toBeNull(); expect(castRay(f.solids, 7, 0, 1.4, -8, 0, 0)).toBeNull();
    expect(findPath(f, left, inside)!.map((s) => nodeSpot(f, s.to)).some((s) => s.x === 3 && s.y === 0)).toBe(true);
    expect(f.solids.filter((s) => Math.min(s.w, s.d) < 0.5).length).toBeGreaterThan(5);
  });
  test("the roof covers the room and its walls, and carries people", () => {
    for (let c = 2; c < 6; c++) for (let r = 1; r < 4; r++) expect(f.roof[r * f.cols + c]).toBe(1);
    expect(castRay(f.solids, 0, 0, 1, 0, 0, 5)!.t * 5 + 1).toBeCloseTo(2.2, 1); expect(castRay(f.solids, 0, 0, 5, 0, 0, -5)!.t * 5).toBeCloseTo(2.5, 1);
  });
  test("they are found, with their doors", () => { const r = roomsOf(f); expect(r.list).toHaveLength(1); expect(r.list[0]).toMatchObject({ doors: 1, roofed: true }); expect(r.at(0, 0)).toBe(0); expect(r.at(-7, 0)).toBe(-1); expect(r.house(0, 0)).toBe(0); });
  test("you walk in by the door, stay below the roof and cannot walk through a wall", () => {
    const content = defaultContent(); content.levels.test = { ...content.levels.speedball, map: HOUSE.join("\n"), mirror: false };
    const sim = new PaintSim({ content, rng: rngFrom(2) }); sim.setMode("practice"); sim.setLevel("test"); sim.addPlayer("a", "a"); sim.enter("a");
    const p = sim.state.players.get("a")!, walk = (x: number, aim: number, cmd: Partial<Command>) => { Object.assign(p, { x, y: 0, z: 0, aim, vx: 0, vy: 0, vz: 0, air: 0 }); for (let i = 0; i < 90; i++) { sim.apply("a", { ...IDLE, aim, ...cmd }, DT); sim.tick(DT); } };
    walk(7, Math.PI, { mx: -1 }); expect(p.x).toBeLessThan(0); expect(p.z).toBe(0);
    walk(-7, 0, { mx: 1 }); expect(p.x).toBeLessThan(-3);
  });
});

describe("a map that is reflected", () => {
  const f = field([".A..>1..", ".A...w..", "...P...."], { mirror: true, flip: true });
  test("has the same things on both sides, and the slopes turn along", () => {
    expect(f.grid[0]).toBe(".A..>1....1<..B."); expect(f.starts[2]).toHaveLength(f.starts[1].length);
    for (const s of f.solids) expect(f.solids.some((o) => Math.abs(o.x + s.x) < 1e-6 && Math.abs(o.y - s.y) < 1e-6 && o.z1 === s.z1)).toBe(true);
  });
  test("has its checkpoints just as far from both", () => { for (const s of zoneSpots(f, 3)) expect(zoneSpots(f, 3).some((o) => Math.hypot(o.x + s.x, o.y - s.y) < 0.1)).toBe(true); });
});

describe("another place to come back", () => {
  const ROWS = [".A..............B.", ".A......##......B.", "........##........", "........##........", "................S.", "........##........", "........##........", ".S......##........"];
  function game(safe: number) {
    const content = defaultContent(); content.levels.test = { ...content.levels.speedball, map: ROWS.join("\n"), mirror: false }; content.goals.main.homeSafe = safe; content.modes.teamsplat.countdown = 0;
    const sim = new PaintSim({ content, rng: rngFrom(3) }); for (const id of ["a", "b"]) sim.addPlayer(id, id);
    sim.toLobby(); sim.setMode("teamsplat"); sim.setLevel("test"); sim.startMatch(); sim.tick(DT);
    const a = sim.state.players.get("a")!, b = sim.state.players.get("b")!; a.team = 1; b.team = 2; return { sim, a, b };
  }
  test("is used once an enemy stands at home, and home as long as nobody is there", () => {
    const { sim, a, b } = game(13);
    Object.assign(b, { x: 15, y: -7 }); sim.spawn("a"); expect(a.x).toBeLessThan(-13); expect(a.y).toBeLessThan(-4);
    Object.assign(b, { x: -14, y: -5 }); sim.spawn("a"); expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(10);
  });
  test("is not used when that is switched off", () => { const { sim, a, b } = game(0); Object.assign(b, { x: -14, y: -5 }); sim.spawn("a"); expect(a.y).toBeLessThan(-4); expect(a.x).toBeLessThan(-13); });
});

test("the golden marker lies where people can get it, also below a roof", () => {
  for (const [id, level] of levels) {
    const f = fieldOf(level), sim = new PaintSim({}); sim.setLevel(id);
    const at = (sim.rewards as unknown as { middle(): { x: number; y: number; z: number } }).middle(), from = f.starts[1][0], node = nodeAt(f, at.x, at.y, at.z);
    expect(Math.abs(terrainOf(f).z[node] - at.z), id).toBeLessThan(0.3); expect(findPath(f, nodeAt(f, from.x, from.y, 0), node), id).not.toBeNull();
  }
});

describe("below the roof of a house", () => {
  /** `a` stands outside, `b` in the room. */
  function game(calls: "a" | "b", what: "missile" | "heli") {
    const content = defaultContent(); content.levels.test = { ...content.levels.speedball, map: HOUSE.join("\n"), mirror: false }; content.world.main.spawnShield = content.modes.splatrace.countdown = 0;
    const sim = new PaintSim({ content, rng: rngFrom(3) }); sim.setLevel("test"); for (const id of ["a", "b"]) { sim.addPlayer(id, id); sim.enter(id); }
    sim.setMode("splatrace"); const p = (id: string) => sim.state.players.get(id)!, at = { z: 0, vx: 0, vy: 0, vz: 0, mx: 0, my: 0, air: 0 };
    Object.assign(p("a"), at, { x: -7, y: -4 }); Object.assign(p("b"), at, { x: 0, y: 0 }); p(calls).held = bitOf(what);
    const step = (cmd: Partial<Command>) => { for (const id of ["a", "b"]) sim.apply(id, { ...IDLE, ...(id === calls ? cmd : {}) }, DT); sim.tick(DT); };
    step({ use: HELD.indexOf(what) + 1 }); return { sim, p, step };
  }
  test("a missile does not reach you", () => {
    const { sim, p, step } = game("a", "missile"); expect(sim.state.missiles.size).toBe(1);
    for (let i = 0; i < 900 && sim.state.missiles.size; i++) { const m = sim.state.missiles.get("a")!; step({ a: true, aim: Math.atan2(-m.y, -m.x), pitch: Math.atan2(-m.z, Math.hypot(m.x, m.y)) }); }
    expect(sim.state.missiles.size).toBe(0); expect(p("b")).toMatchObject({ falls: 0, hp: 100 });
  });
  test("you can call a heli, and you come back there", () => {
    const { sim, p, step } = game("b", "heli"); for (let i = 0; i < 120; i++) step({ mx: 1 });
    expect(p("b").ride).toBe(RIDE.heli); expect(p("b").z).toBeGreaterThan(8);
    for (let i = 0; i < 60 * sim.content.streaks.main.heliTime; i++) step({});
    expect(p("b")).toMatchObject({ ride: RIDE.none, x: 0, y: 0 }); expect(p("b").z).toBeLessThan(0.1);
  });
});
