import { describe, expect, test } from "vitest";
import { defaultContent } from "../library.ts";
import { bodyOf, eyeOf } from "../move.ts";
import { IDLE, type Command } from "../schema.ts";
import { PaintSim } from "../sim.ts";
import { rngFrom } from "../../../core/shared/random.ts";

const DT = 1 / 60;
function setup(rows: string[], ...ids: string[]) {
  const content = defaultContent();
  content.levels.test = { ...content.levels.speedball, map: rows.join("\n"), mirror: false };
  content.world.main.spawnShield = 0;
  const sim = new PaintSim({ content, rng: rngFrom(2) });
  sim.setMode("practice"); sim.setLevel("test");
  ids.forEach((id) => { sim.addPlayer(id, id); sim.enter(id); });
  const p = (id: string) => sim.state.players.get(id)!;
  const put = (id: string, x: number, y: number, aim = 0) => Object.assign(p(id), { x, y, z: 0, aim, vx: 0, vy: 0, vz: 0, mx: 0, my: 0, air: 0 });
  const run = (seconds: number, cmds: Record<string, Partial<Command>> = {}) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) { for (const id of ids) sim.apply(id, { ...IDLE, aim: p(id).aim, pitch: p(id).pitch, ...cmds[id] }, DT); sim.tick(DT); }
  };
  return { sim, p, put, run };
}
const FLAT = Array<string>(5).fill("..........");
// A wall two high from x = -2 to 0 and y = -5 to -1.
const WALL = ["....2.....", "....2.....", "..........", "..........", ".........."];

describe("leaning", () => {
  test("moves your head and the paint you shoot sideways, and springs back", () => {
    const g = setup(FLAT, "a"); g.put("a", 0, 0);
    g.run(0.4, { a: { lean: 1 } });
    expect(g.p("a").lean).toBeCloseTo(0.55); expect(eyeOf(g.p("a")).y).toBeCloseTo(0.55); expect(g.p("a").y).toBeCloseTo(0);
    g.run(1 / 60, { a: { lean: 1, a: true } });
    expect([...g.sim.state.bullets.values()][0].y).toBeCloseTo(0.55);
    g.run(0.4); expect(g.p("a").lean).toBe(0);
  });
  test("shows an enemy around a corner, who can hit your head but not your body", () => {
    const g = setup(WALL, "a", "b"); g.put("a", -2.6, -1.45); g.put("b", 6, -0.9, Math.PI);
    const sees = () => { const e = eyeOf(g.p("a")), q = g.p("b"); return g.sim.clear(e.x, e.y, e.z, q.x, q.y, 1.3); };
    expect(sees()).toBe(false);
    g.run(0.4, { a: { lean: 1 } });
    expect(sees()).toBe(true);
    const [legs, , head] = bodyOf(g.p("a"), 0.42);
    expect(head.y - legs.y).toBeGreaterThan(0.45);
    const shoot = (z: number) => { const hp = g.p("a").hp, from = eyeOf(g.p("b")), dx = -2.6 - from.x, dy = -0.75 - from.y; Object.assign(g.p("b"), { aim: Math.atan2(dy, dx), pitch: Math.atan2(z - from.z + 0.1, Math.hypot(dx, dy)) }); g.p("b").a.cd = 0; g.run(1 / 60, { a: { lean: 1 }, b: { a: true } }); g.run(0.5, { a: { lean: 1 } }); return hp - g.p("a").hp; };
    expect(shoot(1.3)).toBeGreaterThan(0);
    expect(shoot(0.3)).toBe(0);
  });
  test("stops at a wall, and does not work in the air", () => {
    const g = setup(WALL, "a"); g.put("a", -1, -0.5, -Math.PI);
    g.run(0.4, { a: { lean: 1 } }); // to the wall
    expect(g.p("a").lean).toBeLessThan(0.35);
    g.run(0.4, { a: { lean: -1 } }); expect(g.p("a").lean).toBeCloseTo(-0.55);
    g.run(0.25, { a: { lean: -1, jump: true } }); expect(g.p("a").lean).toBe(0);
  });
});

test("zooming is slower and shoots straighter", () => {
  const walk = (zoom: boolean) => { const g = setup(FLAT, "a"); g.put("a", -8, 0); g.run(1, { a: { mx: 1, zoom } }); return g.p("a").x + 8; };
  expect(walk(true)).toBeLessThan(walk(false) * 0.75);
  const spread = (zoom: boolean) => {
    const g = setup(FLAT, "a"); g.sim.setClass("a", "gunner"); g.put("a", -8, 0);
    let total = 0;
    g.run(0.3, { a: { zoom } });
    for (let i = 0; i < 60; i++) { g.sim.state.bullets.clear(); g.p("a").a.cd = 0; g.p("a").a.ammo = 50; g.sim.apply("a", { ...IDLE, zoom, a: true }, DT); for (const b of g.sim.state.bullets.values()) total += Math.abs(b.vy); }
    return total;
  };
  expect(spread(true)).toBeLessThan(spread(false) * 0.7);
});

test("trees and hedges stop paint, branches do not", () => {
  const g = setup(["..........", "..........", "....T.H...", "..........", ".........."], "a");
  expect(g.sim.clear(-8, 0, 1, 0, 0, 1)).toBe(false);
  expect(g.sim.clear(1, 0, 1, 6, 0, 1)).toBe(false);
  expect(g.sim.clear(-8, 1, 4, 8, 1, 4)).toBe(true);
});
