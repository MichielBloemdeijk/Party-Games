import { describe, expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { hit, lies, roll, stepBall, type Ball } from "../ball.ts";
import { groundAt, holeFrom } from "../course.ts";
import { COURSES } from "../courses/index.ts";
import { defaultContent } from "../library.ts";
import { IDLE, STAGE, type Fx } from "../schema.ts";
import type { Hand } from "../sabotage.ts";
import { GolfSim, POINTS } from "../sim.ts";
import { KINDS, OFF_CUP, distance, drag, fits, handFor, holeWith, near, read, sensible, settle, shapeOf, write, type Kind, type Thing } from "../things.ts";

const DT = 1 / 60, R = defaultContent().world.main, ALL = Object.keys(KINDS) as Kind[];
const maps = Object.values(COURSES).flatMap((c) => Object.entries(c.holes).map(([id, h]) => [id, h.map] as const));
const ball = (x: number, y: number, vx = 0, vy = 0): Ball => ({ x, y, vx, vy, t: 0, shots: 0, wet: 0, sunk: false, bx: x, by: y });
const run = (b: Ball, map: string, seconds: number) => { const h = holeFrom(map); for (let t = 0; t < seconds; t += DT) stepBall(b, IDLE, h, R, false, DT); return b; };
/** Twelve things. Every other time all of them want the narrowest place, to close the hole. */
const wild = (map: string, seed: number): Thing[] => {
  const h = holeFrom(map), rng = rngFrom(seed), x = rng() * h.w, y = rng() * h.h;
  return Array.from({ length: 12 }, (_, i) => ({ kind: seed % 3 ? ALL[Math.floor(rng() * ALL.length)] : (["wall", "block", "mill", "bumper"] as const)[Math.floor(rng() * 4)], x: seed % 2 ? rng() * h.w : x + rng(), y: seed % 2 ? rng() * h.h : y + rng(), turn: Math.floor(rng() * 8), by: `p${i}` }));
};

describe("things on a hole", () => {
  it("does what it says: a fan, a bumper, sand and ice", () => {
    const field = `${"....................\n".repeat(6)}O${".".repeat(19)}\nTTT${".".repeat(17)}\n---\n`;
    // It blows, and then it is quiet, so a ball in the wind can be hit again.
    const b = run(ball(12, 5), `${field}fan 5 2.5 e`, 2); expect(b.x).toBeGreaterThan(14); expect(b.y).toBeCloseTo(5);
    const h = holeFrom(`${field}fan 5 2.5 e`), q = ball(12, 5); let calm = 0; for (let t = 0; t < 8; t += DT) { stepBall(q, IDLE, h, R, false, DT); if (lies(q, R)) calm += DT; } expect(calm).toBeGreaterThan(3);
    expect(run(ball(5, 5, 8, 0), `${field}bumper 5 2.5`, 1).x).toBeLessThan(7);
    const far = (line: string) => run(ball(5, 5, 9, 0), field + line, 3).x; expect(far("sand 5 2.5 2")).toBeLessThan(far("") - 1); expect(far("ice 5 2.5 2")).toBeGreaterThan(far("") + 1);
  });
  it("lets a ball rest in the end, also between things that throw it back and forth", () => {
    const map = `......\n......\n.....O\nTTT...`, both = write([{ kind: "boost", x: 4, y: 3, turn: 0, by: "a" }, { kind: "boost", x: 8, y: 3, turn: 4, by: "b" }]), h = holeWith(map, both), b = ball(6, 3); hit(b, 0, 0.3, R);
    let t = 0; for (; t < 30 && !lies(b, R); t += DT) { b.t += DT; roll(b, h, R, DT); } expect(t).toBeLessThan(15);
  });
  it.each(maps)("%s: what you drag always fits, and it doesn't jump back and forth", (id, map) => {
    const h = holeFrom(map), rng = rngFrom(5);
    for (const kind of handFor(h, rng)) {
      let t = near(h, [], { kind, x: h.w / 2, y: h.h / 2, turn: 0, by: "" })!, x = t.x, y = t.y;
      for (let n = 0; n < 3; n++) {
        const tx = rng() * h.w, ty = rng() * h.h, steps = Math.ceil(Math.hypot(tx - x, ty - y) / 0.2), sx = x, sy = y;
        for (let i = 1; i <= steps; i++) {
          x = sx + ((tx - sx) * i) / steps; y = sy + ((ty - sy) * i) / steps;
          const to = drag(h, t, { x, y }); expect(fits(h, [], to), `${id} ${kind}`).toBe(true); t = to;
          if (i % 5) continue;
          // A finger is never still. That may move it to a better place once, but not back again.
          let jumps = 0; for (let k = 0; k < 6; k++) { const next = drag(h, t, { x: x + (k % 2 ? -0.05 : 0.05), y: y + (k % 2 ? 0.05 : -0.05) }); if (Math.hypot(next.x - t.x, next.y - t.y) > 1) jumps++; t = next; }
          expect(jumps, `${id} ${kind} at ${x} ${y}`).toBeLessThan(2);
        }
      }
    }
  });
  it("never keeps you between a boost and a wall", () => {
    // Every way that a boost can lie against a wall, also in a corner and at the end of a passage as wide as itself.
    const rows = (n: number, w: number) => `${".".repeat(w)}\n`.repeat(n), room = `${rows(6, 8)}O.......\nTTT.....`, lane = `..######\n..######\n..######\n..######\n........\n........\nO.......\nTTT.....`, slim = `.#######\n.#######\n.#######\n.#######\n........\n........\nO.......\nTTT.....`;
    for (const [name, map, places] of [["room", room, [[5, 1], [1, 1], [15, 1], [15, 7], [9, 5]]], ["lane", lane, [[2, 1], [1, 3], [3, 5], [2, 7]]], ["slim", slim, [[1, 1], [1, 3], [1, 5], [1, 7]]]] as [string, string, [number, number][]][]) for (const [x, y] of places) for (let turn = 0; turn < 8; turn++) {
      const h = holeWith(map, write([{ kind: "boost", x, y, turn, by: "" }])), start = ball(x, y); start.bx = start.by = -99;
      const rest = (b: Ball) => { let t = 0; do { b.t += DT; roll(b, h, R, DT); t += DT; } while (t < 20 && !b.sunk && !lies(b, R)); expect(t, `${name} ${x} ${y} ${turn} never rests`).toBeLessThan(20); return b; };
      // It is thrown and lies still. From there the cup has to be within reach, in a few shots.
      let from = [rest(start)], shots = 0; const seen = new Set<string>();
      for (; shots < 6 && !from.some((b) => b.sunk); shots++) from = from.flatMap((b) => Array.from({ length: 48 }, (_, i) => { const c = { ...b }; hit(c, (i * Math.PI) / 12, i < 24 ? 0.3 : 0.7, R); return rest(c); })).filter((b) => { const key = `${b.sunk} ${Math.round(b.x)} ${Math.round(b.y)}`; return !seen.has(key) && seen.add(key); });
      expect(from.some((b) => b.sunk), `${name} ${x} ${y} ${turn}: stuck`).toBe(true);
    }
  });
  it("is written and read without changing", () => { const list = settle(maps[0][1], wild(maps[0][1], 1)); expect(read(write(list))).toEqual(list); expect(list.length).toBeGreaterThan(5); });
  it.each(maps)("%s: twelve things at once leave a way to the cup, and nothing stands where it may not", (id, map) => {
    const h = holeFrom(map); let many = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const list = settle(map, wild(map, seed)), full = holeWith(map, write(list)); many += list.length;
      expect(full.errors, `${id} ${seed}`).toEqual([]);
      for (const [i, t] of list.entries()) {
        expect(fits(h, list.filter((_, k) => k !== i), t), `${id} ${seed} ${t.kind}`).toBe(true);
        expect(distance(h.cup.x, h.cup.y, shapeOf(t))).toBeGreaterThanOrEqual(OFF_CUP); for (const tee of h.tees) expect(distance(tee.x, tee.y, shapeOf(t))).toBeGreaterThan(1);
      }
      // Hard shots everywhere: nobody leaves the hole, and every ball can be hit again.
      const rng = rngFrom(seed);
      for (let n = 0; n < 4; n++) {
        const s = h.tees[n], b = ball(s.x, s.y); let since = 0;
        for (let k = 0; k < 900 && !b.sunk; k++) {
          const go = lies(b, R); since = go ? 0 : since + DT; expect(since, `${id} ${seed} never rests`).toBeLessThan(12);
          stepBall(b, go ? { aim: rng() * 7, power: rng(), hit: true } : IDLE, full, R, false, DT); expect(groundAt(full, b.x, b.y), `${id} ${seed}`).not.toBe("");
        }
      }
    }
    expect(many / 12, id).toBeGreaterThan(4);
  });
  it.each(maps)("%s: everybody has a choice of three, and doing nothing puts it somewhere that fits", (_id, map) => {
    const h = holeFrom(map), rng = rngFrom(4);
    for (let n = 0; n < 10; n++) { const hand = handFor(h, rng); expect(new Set(hand).size).toBe(3); const t = sensible(h, hand[0], "a", rng)!; expect(fits(h, [], t)).toBe(true); expect(near(h, [], t)).toEqual(t); }
  });
});

function match(seed: number, bots: number, level = "garden") {
  const fx: Fx[] = [], told: [string, Hand][] = [], sim = new GolfSim({ rng: rngFrom(seed), emit: (f) => fx.push(f), tell: (id, type, data) => { if (type === "hand") told.push([id, data as Hand]); } });
  sim.setBots(bots); sim.toLobby(); sim.setMode("sabotage"); sim.setLevel(level); return { sim, fx, told };
}
const until = (sim: GolfSim, stage: number, most = 90) => { let t = 0; for (; t < most && !(sim.state.phase === "playing" && sim.state.stage === stage); t += DT) sim.tick(DT); expect(sim.state.stage).toBe(stage); return t; };

describe("a match of Sabotage", () => {
  it("keeps what you place secret until everybody may see it", () => {
    const { sim, told } = match(1, 0); for (const id of ["ann", "bob"]) sim.addPlayer(id, id); sim.startMatch(); until(sim, STAGE.place); sim.tick(DT); for (const id of ["ann", "bob"]) sim.apply(id, IDLE, 0);
    const before = JSON.stringify({ ...sim.state.toJSON(), left: 0, clock: 0 }), hand = told.find(([id]) => id === "ann")![1], spot = near(sim.hole, [], { kind: hand.kinds[1], x: 11, y: 5, turn: 2, by: "ann" })!;
    const mine = { ...IDLE, pick: 2, x: spot.x, y: spot.y, turn: 2 };
    sim.apply("ann", mine, 0);
    // Not one letter of what the others receive is different.
    expect(JSON.stringify({ ...sim.state.toJSON(), left: 0, clock: 0 })).toBe(before);
    for (let t = 0; t < 1.2; t += DT) sim.tick(DT);
    expect(told.findLast(([id]) => id === "ann")![1].mine).toMatchObject({ kind: spot.kind }); expect(told.findLast(([id]) => id === "bob")![1].mine).toBeNull();
    sim.apply("ann", { ...mine, done: true }, DT); expect(sim.state.players.get("ann")!.set).toBe(true); sim.tick(DT); expect(sim.state.stage).toBe(STAGE.place); expect(sim.state.things).toBe("");
    // As soon as the last one is ready, everybody sees it. Bob chose nothing himself, and has something anyway.
    sim.apply("bob", { ...IDLE, pick: 1, x: 11, y: 11, done: true }, DT); sim.tick(DT);
    expect(sim.state.stage).toBe(STAGE.show); const all = read(sim.state.things); expect(all.map((t) => t.by).sort()).toEqual(["ann", "bob"]);
    const { x, y } = all.find((t) => t.by === "ann")!; expect(Math.hypot(x - spot.x, y - spot.y)).toBeLessThan(5);
  });
  it("ignores nonsense, and places something for whoever does nothing", () => {
    const { sim } = match(2, 0); for (const id of ["ann", "bob"]) sim.addPlayer(id, id); sim.startMatch(); until(sim, STAGE.place);
    for (let i = 0; i < 9; i++) { sim.apply("ann", { ...IDLE, pick: 200, x: NaN, y: -5, turn: 99, done: true }, DT); sim.tick(DT); } expect(sim.state.players.get("ann")!.set).toBe(false);
    expect(until(sim, STAGE.show)).toBeLessThan(15.1); expect(read(sim.state.things)).toHaveLength(2);
  });
  it("gives the fewest strokes the most points, and with just as many whoever was in first", () => {
    const { sim } = match(3, 0); for (const id of ["ann", "bob", "cat", "dan"]) sim.addPlayer(id, id); sim.startMatch(); until(sim, STAGE.play);
    const inWith = (id: string, shots: number) => { const p = sim.state.players.get(id)!; p.shots = shots; p.sunk = true; sim.tick(DT); };
    inWith("cat", 4); expect(sim.state.left).toBeGreaterThan(40); inWith("ann", 2); expect(sim.state.left).toBeGreaterThan(40); expect(sim.state.players.get("cat")!.kos).toBe(0);
    // Most of them are in, so the last one has to hurry.
    inWith("bob", 2); expect(sim.state.left).toBeLessThanOrEqual(20); until(sim, STAGE.over);
    expect(["ann", "bob", "cat", "dan"].map((id) => sim.state.players.get(id)!.kos)).toEqual([POINTS[0], POINTS[1], POINTS[2], 0]);
  });
  it.each(Object.keys(COURSES))("%s: twelve bots finish a match with one winner, in time", (level) => {
    const { sim, fx } = match(5, 8, level); for (const id of ["ann", "bob", "cat", "dan"]) { sim.addPlayer(id, id, true); }
    let result: { place: number; score: number }[] | null = null, seconds = 0, got = 0; sim.onResult = (r) => { result = r.players; seconds = r.seconds; };
    sim.startMatch(); for (let t = 0; t < 400 && !result; t += DT) sim.tick(DT);
    expect(result!.map((p) => p.place)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]); got = fx.filter((f) => f.k === "sunk").length;
    if (process.env.SHOW) console.log(level, seconds.toFixed(0), "s", got, "of 36 in, strokes", (fx.filter((f) => f.k === "sunk").reduce((n, f) => n + (f as { shots: number }).shots, 0) / got).toFixed(1));
    expect(seconds).toBeLessThan(300); expect(got).toBeGreaterThan(12);
  });
  it("leaves Rush without any of it", () => {
    const { sim } = match(1, 4); sim.setMode("rush"); sim.startMatch(); const seen = new Set<number>(); for (let t = 0; t < 40; t += DT) { sim.tick(DT); seen.add(sim.state.stage); expect(sim.state.things).toBe(""); }
    expect(seen.has(STAGE.place)).toBe(false); expect(holeWith(maps[0][1], "")).toBe(holeFrom(maps[0][1]));
  });
});
