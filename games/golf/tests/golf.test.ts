import { describe, expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { hit, lies, roll, stepBall, trace, type Ball } from "../ball.ts";
import { clear, farFrom, groundAt, holeFrom } from "../course.ts";
import { defaultContent } from "../library.ts";
import { IDLE, STAGE, type Command, type Fx } from "../schema.ts";
import { GolfSim, POINTS } from "../sim.ts";

const DT = 1 / 60, R = defaultContent().world.main;
const ball = (x: number, y: number, vx = 0, vy = 0): Ball => ({ x, y, vx, vy, t: 0, shots: 0, wet: 0, sunk: false, bx: x, by: y });
const run = (b: Ball, map: string, seconds: number, each: (b: Ball) => void = () => {}) => { const h = holeFrom(map); for (let t = 0; t < seconds; t += DT) { stepBall(b, IDLE, h, R, false, DT); each(b); } return b; };
const BOX = "......\n......\n......\n......\n.....O\nTTT...";

describe("a hole from text", () => {
  it("has straight walls around the grass, in one piece, and round corners", () => {
    const h = holeFrom(BOX), long = h.walls.filter((w) => Math.hypot(w.bx - w.ax, w.by - w.ay) > 3), low = h.walls.find((w) => w.ay === h.h && w.by === h.h)!;
    expect(h.errors).toEqual([]); expect(long).toHaveLength(4); expect(low.ny).toBe(1); expect(h.walls.length).toBeLessThan(40);
    // Everybody can lie in the bend, but not in the corner itself.
    expect(groundAt(h, 0.2, 0.2)).toBe(""); expect(groundAt(h, 0.5, 0.5)).toBe("."); expect(groundAt(h, 0.05, 6)).toBe("."); expect(h.tees.length).toBeGreaterThanOrEqual(12);
    expect(groundAt(h, 1, 1)).toBe("."); expect(groundAt(h, -1, 1)).toBe("");
  });
  it("cuts a cell in half on the side of the grass", () => {
    const h = holeFrom("/.\\\n.O.\n\\./\nTTT");
    expect([groundAt(h, 0.3, 0.3), groundAt(h, 1.7, 1.7), groundAt(h, 5.7, 0.3), groundAt(h, 4.3, 1.7)]).toEqual(["", ".", "", "."]);
  });
  it("gives a pond a soft edge that stays close to its cells", () => {
    const h = holeFrom(".O.....\n.......\n..~~~..\n..~~~..\n.......\nTTT....");
    expect([groundAt(h, 7, 6), groundAt(h, 4.6, 6), groundAt(h, 3.4, 6), groundAt(h, 4.1, 4.1)]).toEqual(["~", "~", ".", "."]);
  });
  it("knows the way around a wall and through a pipe", () => {
    const wall = holeFrom("O....\n.....\nTTT..\n---\nwall 0 1 4 1");
    expect(clear(wall, { x: 1, y: 1 }, { x: 1, y: 3 })).toBe(false); expect(farFrom(wall, 1, 3)).toBeGreaterThan(10);
    const pipe = holeFrom("O..\n   \nTTT\n---\npipe 1.5 2.5 2.5 0.5 w");
    expect(pipe.errors).toEqual([]); expect(farFrom(pipe, 5, 5)).toBeLessThan(Infinity);
  });
  it.each([["", "no map"], ["...\nTTT", "one cup"], [".O.\nT..", "3 cells"], [".O.\n   \nTTT", "no way"], [".O.\nTTT\n---\nmill 1", "numbers"], [".O.\nTTT\n---\nduck 1 2", "nobody knows"], [".Ox\nTTT", "Nobody knows"]])("says what is wrong with %j, and still works", (text, why) => {
    const h = holeFrom(text); expect(h.errors.join().toLowerCase()).toContain(why.toLowerCase()); expect(h.tees.length).toBeGreaterThan(0);
  });
});

describe("a ball", () => {
  it("never leaves the hole, however hard it is hit", () => {
    const maps = Object.values(defaultContent().holes).map((h) => h.map), rng = rngFrom(5);
    for (const map of maps) { const h = holeFrom(map); for (let i = 0; i < 60; i++) { const s = h.tees[i % 12], b = ball(s.x, s.y); hit(b, rng() * 7, 1, R); for (let k = 0; k < 240 && !b.sunk && !b.wet; k++) { b.t += DT; roll(b, h, R, DT); expect(groundAt(h, b.x, b.y)).not.toBe(""); } } }
  });
  it("comes to rest, sooner in sand and later on ice", () => {
    const far = (k: string) => { const row = k.repeat(20), h = `${row}\n${row}\n${"O".padEnd(20, k)}\n${"TTT".padEnd(20, k)}`, b = run(ball(3, 2, 12, 0), h, 4); return b.x; };
    expect(far(",")).toBeLessThan(far(".") - 2); expect(far("i")).toBeGreaterThan(far(".") + 2);
    const b = run(ball(3, 2, 12, 0), `${".".repeat(20)}\n${".".repeat(20)}\nO${".".repeat(19)}\nTTT`, 8); expect(lies(b, R)).toBe(true);
  });
  it("goes in when it is slow enough, and over the cup when it is not", () => {
    expect(run(ball(5, 9, 9.5, 0), BOX, 3).sunk).toBe(true);
    const long = `${".".repeat(20)}\n.....O${".".repeat(14)}\nTTT`; let over = false;
    run(ball(3, 3, 26, 0), long, 0.6, (b) => { over ||= !b.sunk && b.x > 13; }); expect(over).toBe(true);
  });
  it("is not squeezed through a wall by a slider that closes against it", () => {
    const h = holeFrom("....O.\n......\n......\nTTT...\n---\nslide 3 1.5 0.5 1.5 1 1 2"), rng = rngFrom(3); let stuck = 0;
    for (let i = 0; i < 300; i++) {
      const b = ball(0.5 + rng() * 3, 2.2 + rng() * 1.6); hit(b, rng() * 7, rng(), R); b.t = rng() * 2;
      for (let k = 0; k < 240 && !b.sunk; k++) { b.t += DT; roll(b, h, R, DT); expect(groundAt(h, b.x, b.y)).not.toBe(""); }
      // And it can go on, although the block can still eat a shot.
      if (!b.sunk) { const x = b.x, y = b.y; let far = 0; for (let k = 0; k < 240; k++) { if (lies(b, R)) hit(b, 1.2, 0.5, R); b.t += DT; roll(b, h, R, DT); far = Math.max(far, Math.hypot(b.x - x, b.y - y)); } if (far < 0.3) stuck++; }
    }
    expect(stuck).toBe(0);
  });
  it("comes back out of the water to where it was hit", () => {
    const b = ball(1, 3); hit(b, 0, 0.6, R); let wet = false;
    run(b, "O.....\n..~~~~\nTTT...", 3, (q) => { wet ||= q.wet > 0; }); expect(wet).toBe(true); expect([b.x, b.y]).toEqual([1, 3]);
  });
  it("does not come back on a slope, where it would roll into the same water again", () => {
    const h = holeFrom("O.....\n~<<...\nTTT..."), b = ball(9, 3), go = (aim: number, seconds: number) => { stepBall(b, { aim, power: 0.01, hit: true }, h, R, false, DT); for (let t = 0; t < seconds; t += DT) stepBall(b, IDLE, h, R, false, DT); };
    go(0, 0.5); const { bx, by } = b; Object.assign(b, { x: 4.5, y: 3, vx: 0, vy: 0 });
    go(Math.PI, 4); expect(b.shots).toBe(2); expect([b.x, b.y]).toEqual([bx, by]);
  });
  it("is pushed by a mill, a slider, a slope and a boost, and moved by a pipe", () => {
    expect(Math.hypot(...((b) => [b.x - 7, b.y - 5])(run(ball(7, 5), `${"......\n".repeat(5)}O.TTT.\n---\nmill 2.5 2.5 1.5 2`, 2)))).toBeGreaterThan(1);
    expect(run(ball(6, 3), "......\n......\nO.TTT.\n---\nslide 0.5 1.5 3 1.5 1 1 2", 1).x).toBeGreaterThan(6.4);
    expect(run(ball(1, 1), ">>>...\n......\nO.TTT.", 1.5).x).toBeGreaterThan(4);
    expect(run(ball(0.2, 1, 3, 0), "..........\n..........\nO.TTT.....\n---\nboost 1 0.5 e", 0.6).x).toBeGreaterThan(5);
    expect(run(ball(1, 5, 11, 0), ".....O\n      \nTTT...\n---\npipe 2.5 2.5 1.5 0.5 e", 1).y).toBeCloseTo(1, 0);
  });
  it("follows its dotted line", () => {
    const h = holeFrom(BOX), from = ball(3, 9), { points, bounce } = trace(from, -0.8, 0.9, h, R), b = ball(3, 9); hit(b, -0.8, 0.9, R);
    expect(bounce).not.toBeNull();
    for (const p of points.slice(1)) { b.t += DT; roll(b, h, R, DT); expect(Math.hypot(b.x - p.x, b.y - p.y)).toBeLessThan(1e-9); }
  });
});

function match(seed = 1, bots = 6) {
  const fx: Fx[] = [], sim = new GolfSim({ rng: rngFrom(seed), emit: (f) => fx.push(f) });
  sim.setBots(bots); sim.toLobby(); return { sim, fx };
}
describe("a match of Rush", () => {
  it("lets you hit only when the hole has begun and your ball lies still", () => {
    const { sim, fx } = match(1, 0); sim.addPlayer("ann", "Ann"); sim.startMatch(); const p = sim.state.players.get("ann")!, shot = { aim: -1.5, power: 0.5, hit: true };
    sim.apply("ann", shot, DT); expect(p.shots).toBe(0);
    while (sim.state.phase !== "playing" || sim.state.stage !== STAGE.play) sim.tick(DT);
    for (let i = 0; i < 5; i++) { sim.apply("ann", shot, DT); sim.tick(DT); }
    expect(p.shots).toBe(1); expect(fx.filter((f) => f.k === "hit")).toHaveLength(1);
  });
  it("makes you a ghost until your first shot is over, and then parts balls gently", () => {
    const { sim, fx } = match(1, 0); sim.addPlayer("ann", "Ann"); sim.addPlayer("bob", "Bob"); sim.startMatch(); while (sim.frozen) sim.tick(DT);
    const a = sim.state.players.get("ann")!, b = sim.state.players.get("bob")!, step = (shot: Command = IDLE) => { sim.apply("ann", shot, DT); sim.apply("bob", shot, DT); sim.tick(DT); };
    Object.assign(b, { x: a.x, y: a.y });
    // However long you wait, nobody pushes you off the tee.
    for (let i = 0; i < 60 * 8; i++) step(); expect(a.ghost && b.ghost).toBe(true); expect([b.x, b.y]).toEqual([a.x, a.y]);
    step({ aim: -Math.PI / 2, power: 0.2, hit: true }); expect(a.ghost).toBe(true);
    for (let i = 0; i < 60 * 5 && a.ghost; i++) step(); expect(a.ghost || b.ghost).toBe(false); expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(0.2);
    let far = 0; for (let i = 0; i < 90; i++) { step(); far = Math.max(far, Math.hypot(a.vx, a.vy)); }
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(R.radius * 2 - 0.01); expect(far).toBeLessThan(1.3); expect(fx.filter((f) => f.k === "knock")).toHaveLength(0);
    // The next hole begins as a ghost again.
    a.sunk = b.sunk = true; while (sim.state.hole === 0) step(); expect(a.ghost).toBe(true);
  });
  it("says who knocked somebody into the water", () => {
    const { sim, fx } = match(1, 0); sim.addPlayer("ann", "Ann"); sim.addPlayer("bob", "Bob");
    sim.content.holes = { x: { name: "x", map: "......O\n......~\nTTTTTT~" } }; sim.content.levels = { x: { ...sim.content.levels.garden, holes: "x" } }; sim.contentChanged(); sim.startMatch();
    while (sim.frozen) sim.tick(DT);
    const a = sim.state.players.get("ann")!, b = sim.state.players.get("bob")!; Object.assign(a, { x: 7, y: 5, ghost: false }); Object.assign(b, { x: 10, y: 5, bx: 10, by: 5, ghost: false });
    sim.apply("ann", { aim: 0, power: 0.7, hit: true }, DT);
    for (let i = 0; i < 90; i++) { sim.apply("ann", IDLE, DT); sim.apply("bob", IDLE, DT); sim.tick(DT); }
    expect(fx.find((f) => f.k === "splash" && f.id === "bob")).toMatchObject({ by: "ann" }); expect(b.falls).toBe(1);
  });
  it.each([1, 2, 3])("ends with one order that fits the points, seed %i", (seed) => {
    const { sim, fx } = match(seed, 8); let result: { place: number; score: number }[] | null = null; sim.onResult = (r) => { result = r.players; };
    sim.startMatch(); for (let t = 0; t < 400 && !result; t += DT) sim.tick(DT);
    expect(result!.map((p) => p.place)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(result!.map((p) => p.score)).toEqual([...result!.map((p) => p.score)].sort((a, b) => b - a));
    // The last hole counts double.
    const last = fx.slice(fx.findLastIndex((f) => f.k === "hole")).find((f) => f.k === "sunk"); expect(last).toMatchObject({ place: 1, points: POINTS[0] * 2 });
  });
  it("draws other holes for the next match, in the order of the course", () => {
    const { sim } = match(4, 2), all = sim.content.levels.fair.holes.split(","); sim.setLevel("fair"); expect(all).toHaveLength(5);
    const seen = new Set<string>(); sim.startMatch(); while (sim.frozen) sim.tick(DT);
    for (let i = 0; i < 12; i++) {
      const last = sim.state.course.split(","); sim.toLobby(); sim.startMatch(); while (sim.frozen) sim.tick(DT); const now = sim.state.course.split(",");
      expect(now).toHaveLength(3); expect(now).toEqual(all.filter((id) => now.includes(id)));
      for (const id of all) if (!last.includes(id)) expect(now).toContain(id);
      seen.add(now.join());
    }
    expect(seen.size).toBeGreaterThan(3);
  });
  it("goes on when nobody gets it in", () => {
    const { sim } = match(1, 0); sim.addPlayer("ann", "Ann"); sim.addPlayer("bob", "Bob"); let over = false; sim.onResult = () => { over = true; };
    sim.startMatch(); for (let t = 0; t < 260 && !over; t += DT) sim.tick(DT); expect(over).toBe(true);
  });
  it("puts whoever has the fewest points in front at the next tee", () => {
    const { sim } = match(2, 8); sim.startMatch(); while (sim.state.hole === 0) sim.tick(DT);
    const all = [...sim.state.players.values()].sort((a, b) => a.kos - b.kos), far = all.map((p) => farFrom(sim.hole, p.x, p.y)); expect(far[0]).toBeLessThanOrEqual(far.at(-1)!);
  });
});
