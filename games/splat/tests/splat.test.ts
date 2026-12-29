import { describe, expect, test } from "vitest";
import { defaultContent } from "../library.ts";
import { UNIT, buildField, findPath, nodeAt, nodeSpot } from "../level.ts";
import { TALL } from "../move.ts";
import { IDLE, type Command, type Fx } from "../schema.ts";
import { PaintSim } from "../sim.ts";
import { castRay, makeSolid, rayHit } from "../solids.ts";
import { WET, renderWet, type Wet } from "../client/sounds.ts";
import { terrainOf } from "../terrain.ts";
import { rngFrom } from "../../../core/shared/random.ts";

const DT = 1 / 60;
/** A game on a hand-drawn field. The first column starts at x = -10. */
function setup(rows: string[], ...ids: string[]) {
  const fx: Fx[] = [], content = defaultContent();
  content.levels.test = { ...content.levels.speedball, map: rows.join("\n"), mirror: false };
  content.world.main.spawnShield = 0;
  const sim = new PaintSim({ content, emit: (f) => fx.push(f), rng: rngFrom(2) });
  sim.setMode("practice"); sim.setLevel("test");
  ids.forEach((id) => { sim.addPlayer(id, id); sim.enter(id); });
  const p = (id: string) => sim.state.players.get(id)!;
  const put = (id: string, x: number, y: number, z = 0, aim = 0) => Object.assign(p(id), { x, y, z, aim, vx: 0, vy: 0, vz: 0, mx: 0, my: 0, air: 0 });
  const run = (seconds: number, cmds: Record<string, Partial<Command>> = {}) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) { for (const id of ids) sim.apply(id, { ...IDLE, aim: p(id).aim, pitch: p(id).pitch, ...cmds[id] }, DT); sim.tick(DT); }
  };
  return { sim, fx, p, put, run };
}
const FLAT = Array<string>(5).fill("..........");
const lane = (row: string) => ["..........", "..........", row, "..........", ".........."];

describe("time is up", () => {
  const late = (a: number, b: number) => { const g = setup(FLAT, "a", "b"); g.sim.setMode("splatrace"); g.sim.startMatch(); while (g.sim.state.phase !== "playing") g.sim.tick(DT); g.p("a").kos = a; g.p("b").kos = b; g.sim.state.timer = g.sim.content.modes.splatrace.timeLimit - DT; g.run(0.1); return g; };
  test("whoever is ahead wins", () => { expect(late(3, 2).sim.state.winner).toBe("a wins the match!"); });
  test("after a tie the next splat wins", () => {
    const g = late(2, 2); expect(g.sim.state.phase).toBe("playing"); g.run(3); expect(g.sim.state.phase).toBe("playing");
    g.p("b").kos++; g.run(0.1); expect(g.sim.state.winner).toBe("b wins the match!");
  });
  test("but it does not go on for ever", () => { const g = late(0, 0); g.run(g.sim.content.modes.splatrace.overtime + 0.2); expect(g.sim.state.winner).toBe("Draw"); });
});

describe("shapes", () => {
  test("lines hit boxes, barrels and slopes from the right side", () => {
    const box = makeSolid({ w: 2, d: 2, z1: 2 }), ramp = makeSolid({ kind: "ramp", w: 2, d: 2, z1: 2 }), can = makeSolid({ kind: "can", w: 2, z1: 2 });
    expect(rayHit(box, -5, 0, 1, 10, 0, 0)).toMatchObject({ t: 0.4, nx: -1 });
    expect(rayHit(box, 0, 0, 5, 0, 0, -10)).toMatchObject({ t: 0.3, nz: 1 });
    expect(rayHit(box, -5, 0, 3, 10, 0, 0)).toBeNull();
    expect(rayHit(can, -5, 0, 1, 10, 0, 0)!.t).toBeCloseTo(0.4);
    expect(rayHit(ramp, 0, 0, 5, 0, 0, -10)!.t).toBeCloseTo(0.4);
    expect(rayHit(ramp, -5, 0, 1.5, 10, 0, 0)!.t).toBeCloseTo(0.55);
    expect(castRay([box], -5, 0, 1, 0, 0, -10)!.nz).toBe(1);
  });
});

describe("moving in 3D", () => {
  test("walks up a slope onto high ground and down the other side", () => {
    const g = setup(lane("..>>22<<.."), "a"); g.put("a", -8, 0);
    g.run(1.2, { a: { mx: 1 } }); expect(g.p("a").z).toBeCloseTo(2 * UNIT, 1); expect(g.p("a").air).toBe(0);
    g.run(1.3, { a: { mx: 1 } }); expect(g.p("a").z).toBeCloseTo(0, 2);
  });
  test("jumps onto a low block but not onto a high one", () => {
    for (const [h, top] of [["1", UNIT], ["2", 0]] as const) {
      const g = setup(lane(`.....${h}${h}${h}..`), "a"); g.put("a", -2, 0);
      g.run(0.5, { a: { mx: 1 } }); expect(g.p("a").z).toBe(0); expect(g.p("a").x).toBeLessThan(0);
      g.run(1, { a: { mx: 1, jump: true } }); g.run(1); expect(g.p("a").z).toBeCloseTo(top, 2);
    }
  });
  test("walks under and over a bridge", () => {
    const low = setup(lane("....==...."), "a"); low.put("a", -4, 0); low.run(1.2, { a: { mx: 1 } });
    expect(low.p("a").x).toBeGreaterThan(2.5); expect(low.p("a").z).toBe(0);
    const high = setup(lane("..22==22.."), "a"); high.put("a", -4, 0, 2 * UNIT); high.run(1, { a: { mx: 1 } });
    expect(high.p("a").x).toBeGreaterThan(1.5); expect(high.p("a").z).toBeCloseTo(2 * UNIT, 2);
  });
  test("crouching fits under a low roof and you stay down below it", () => {
    const g = setup(FLAT, "a"), roof = makeSolid({ x: 0, y: 0, z0: 1.2, z1: 1.5, w: 2, d: 10 });
    g.sim.field = { ...g.sim.field, solids: [roof] }; g.sim.solidsChanged();
    g.put("a", -3, 0); g.run(1, { a: { mx: 1 } }); expect(g.p("a").x).toBeLessThan(-1);
    g.run(0.7, { a: { mx: 1, duck: true } }); expect(Math.abs(g.p("a").x)).toBeLessThan(1);
    g.run(0.3); expect(g.p("a").duck).toBe(1);
    g.run(1, { a: { mx: 1 } }); expect(g.p("a").x).toBeGreaterThan(1.4); expect(g.p("a").duck).toBe(0);
  });
  test("crouching while you run is a slide, crouching from standing still is not", () => {
    const far = (run: boolean) => {
      const g = setup(FLAT, "a"); g.put("a", -8, 0);
      if (run) g.run(0.5, { a: { mx: 1 } });
      const from = g.p("a").x; g.run(0.5, { a: { mx: 1, duck: true } }); return g.p("a").x - from;
    };
    expect(far(true)).toBeGreaterThan(far(false) * 1.8);
  });
  test("nobody leaves the field", () => {
    const g = setup(FLAT, "a"); g.put("a", 8, 0); g.run(2, { a: { mx: 1, dash: true, jump: true } });
    expect(g.p("a").x).toBeLessThan(10);
  });
});

/** A match of bots, without anybody watching. */
function bots(level: string, seed: number, n: number, emit: (f: Fx, sim: PaintSim) => void = () => {}) {
  const content = defaultContent(); Object.assign(content.modes.splatrace, { countdown: 0, koTarget: 99, timeLimit: 0 });
  const sim: PaintSim = new PaintSim({ content, rng: rngFrom(seed), emit: (f) => emit(f, sim) });
  sim.toLobby(); sim.setMode("splatrace"); sim.setLevel(level); sim.setBots(n); sim.startMatch();
  return sim;
}
describe("starting and coming back", () => {
  const levels = Object.keys(defaultContent().levels);
  test.each(levels)("everybody starts out of sight and looks at open ground on %s", (level) => {
    for (let seed = 1; seed < 5; seed++) {
      const sim = bots(level, seed, 8), all = [...sim.state.players.values()];
      let near = Infinity, seen = 0;
      for (const a of all) for (const b of all) if (a !== b) { near = Math.min(near, Math.hypot(a.x - b.x, a.y - b.y)); if (sim.clear(a.x, a.y, 1.4, b.x, b.y, 1.4)) seen++; }
      expect(near).toBeGreaterThan(5.5); expect(seen).toBeLessThanOrEqual(2);
      for (const p of all) expect((castRay(sim.solids(), p.x, p.y, 1.4, Math.cos(p.aim) * 20, Math.sin(p.aim) * 20, 0)?.t ?? 1) * 20).toBeGreaterThan(6);
    }
  });
  test("every life has its own number, so that a player looks the new way", () => {
    const sim = bots("street", 1, 2), [id, p] = [...sim.state.players][0], was = p.born; sim.spawn(id); expect(p.born).toBe((was + 1) % 256);
  });
  test("a life is hardly ever over before it began", () => {
    const share: Record<string, number> = {};
    for (const level of levels) {
      let all = 0, short = 0;
      // One more match when it is not clear yet.
      for (let seed = 1; seed < 3 || (seed < 4 && short / all > 0.06); seed++) {
        const born = new Map<string, number>(), sim = bots(level, seed, 6, (f, s) => { if (f.k === "out") { all++; if (s.time - (born.get(f.id) ?? 0) < 5) short++; } }), was = new Map<string, number>();
        for (let i = 0; i < 60 * 100; i++) { sim.tick(DT); for (const [id, p] of sim.state.players) if (was.get(id) !== p.born) { was.set(id, p.born); born.set(id, sim.time); } }
      }
      share[level] = Math.round((100 * short) / all);
    }
    console.log("% of lives under 5 seconds", share);
    for (const [level, s] of Object.entries(share)) expect(s, level).toBeLessThan(12);
    expect(Object.values(share).reduce((a, b) => a + b, 0) / levels.length).toBeLessThan(9);
  }, 120000);
  test("one balloon or grenade never takes out somebody who was not hit yet", () => {
    const { weapons: W, world, classes } = defaultContent();
    for (const id of ["launcher", "grenade"]) expect(W[id].damage).toBeLessThan(world.main.health * classes.allrounder.health);
  });
});

describe("breakable scenery", () => {
  const glass = lane("....wWw...");
  test("one hit breaks a pane at the crossing point and carries on to the player behind", () => {
    const { sim, fx, put, run } = setup(glass, "a", "b");
    put("a", 1.2, -3); put("b", 1.2, 3);
    const fire = () => sim.shoot("a", "marker", sim.content.weapons.marker, 1.2, -3, 1.4, Math.PI / 2, 0, 0);
    fire(); run(0.2); fire(); run(0.2);
    expect(sim.state.broken).toHaveLength(1);
    expect(sim.state.broken[0]).toMatchObject({ cell: 25, side: 1, u: expect.closeTo(0.2, 3) });
    expect(fx.filter((e) => e.k === "hit" && e.id === "b")).toHaveLength(2);
    expect(sim.state.players.get("a")!.painted).toBe(0);
    sim.startMatch(); expect(sim.state.broken).toHaveLength(0);
  });
  test("the sill, a post and a player on this side keep the pane intact", () => {
    const { sim, put, run } = setup(glass, "a", "b");
    put("a", 1, -3); put("b", 1, -1.5);
    for (const [x, z] of [[1, 1.5], [1.5, 0.7], [1.85, 1.5]]) sim.shoot("a", "longshot", sim.content.weapons.longshot, x, -3, z, Math.PI / 2, 0, 0);
    run(0.15); expect(sim.state.broken).toHaveLength(0);
  });
  test("a throw through a sideways pane breaks it before the fuse runs out", () => {
    const { sim, put, run } = setup(["..........", ".....w....", ".....W....", ".....w....", ".........."], "a");
    put("a", 4, 0, 0, Math.PI);
    run(0.25, { a: { b: true, pitch: -0.1 } });
    expect(sim.state.bombs.size).toBe(1);
    expect(sim.state.broken[0]).toMatchObject({ cell: 25, side: 2 });
  });
  test("a blast can reach the pane through open air only", () => {
    const { sim } = setup(["..........", ".....w....", "....wWw...", "..........", ".........."]);
    const blast = (y: number) => sim.explode(1, y, 1.4, "grenade", sim.content.weapons.grenade, "");
    blast(-3); expect(sim.state.broken).toHaveLength(0);
    blast(3); expect(sim.state.broken).toHaveLength(1);
  });
  test("a blast takes one exposed board and the crate shields the one behind it", () => {
    const { sim } = setup(lane(".....xx..."));
    sim.explode(-1, 0, 0.5, "grenade", sim.content.weapons.grenade, "");
    expect(sim.state.broken).toHaveLength(1);
    expect(sim.state.broken[0]).toMatchObject({ cell: 25, side: 2 });
  });
  test("crates shed only the boards hit, once per side, and keep stopping shots", () => {
    const { sim, fx, run } = setup(lane(".....x...."));
    const fire = (x: number, h: number) => sim.shoot("a", "longshot", sim.content.weapons.longshot, x, 0, h, x > 1 ? Math.PI : 0, 0, 0);
    fire(4, 0.94); run(0.1); expect(sim.state.broken).toHaveLength(0);
    fire(4, 0.55); fire(4, 0.55); fire(-4, 0.55); run(0.1);
    expect(sim.state.broken.map((b) => b.side)).toEqual([0, 2]);
    expect(fx.filter((f) => f.k === "splat")).toHaveLength(4);
  });
});

describe("paint", () => {
  test("hits a player, helmets hurt more, and enough paint takes you out", () => {
    const g = setup(FLAT, "a", "b"); g.put("a", -4, 0); g.put("b", 4, 0);
    g.run(0.3, { a: { a: true, pitch: -0.06 } }); g.run(0.3);
    const hits = g.fx.filter((f) => f.k === "hit"); expect(hits[0]).toMatchObject({ id: "b", by: "a", head: false, damage: g.sim.content.weapons.marker.damage });
    g.fx.length = 0; g.run(0.05, { a: { a: true, pitch: 0.02 } }); g.run(0.3);
    expect(g.fx.find((f) => f.k === "hit")).toMatchObject({ head: true });
    g.put("a", -4, 0); g.put("b", 4, 0); g.run(1.2, { a: { a: true, pitch: -0.03 } });
    expect(g.p("a").kos).toBe(1); expect(g.p("b").falls).toBe(1); expect(g.p("b").alive).toBe(false);
    g.run(3); expect(g.p("b").alive).toBe(true); expect(g.p("b").hp).toBe(100);
  });
  test("a shield stops a shot and tells the shooter why", () => {
    const g = setup(FLAT, "a", "b"); g.put("a", -4, 0); g.put("b", 4, 0);
    g.p("b").shield = 1;
    g.run(DT, { a: { a: true, pitch: -0.04 } }); g.run(0.4);
    expect(g.fx).toContainEqual({ k: "blocked", id: "b", by: "a" });
    expect(g.p("b").hp).toBe(100); expect(g.fx.some((f) => f.k === "hit")).toBe(false);
  });
  test("a dash keeps your shield until contact and both sides can hit head on", () => {
    const g = setup(FLAT, "a", "b"); g.put("a", -2, 0); g.put("b", 2, 0);
    g.p("a").shield = g.p("b").shield = 1;
    const charge = { a: { mx: 1, dash: true }, b: { mx: -1, dash: true } };
    g.run(DT, charge); expect(g.p("a").shield).toBeGreaterThan(0);
    g.run(0.2, charge);
    for (const id of ["a", "b"]) {
      expect(g.p(id).shield).toBe(0);
      expect(g.p(id).hp).toBe(100 - g.sim.classOf(g.p(id)).dashDamage);
    }
  });
  test("choosing a class mid-fight cannot refresh ammo, grenades, reload or abilities", () => {
    const g = setup(FLAT, "a", "b"); g.sim.setMode("splatrace");
    while (g.sim.state.phase !== "playing") g.sim.tick(DT);
    const a = g.p("a"); g.put("a", -5, 0); g.put("b", 5, 0);
    g.run(DT, { a: { a: true, b: true, dash: true, barrier: true } });
    const waits = () => [a.a.cd, a.b.cd, a.dashCd, a.barrierCd], before = waits();
    expect(before.every((t) => t > 0)).toBe(true);
    g.sim.setProfile("a", { cls: "allrounder" });
    expect(a.a.ammo).toBe(19); expect(waits()).toEqual(before);
    g.sim.setClass("a", "gunner");
    expect(a.a.ammo).toBe(57); expect(waits()).toEqual(before);
    g.run(DT, { a: { reload: true } });
    const reload = a.a.reload; expect(reload).toBeGreaterThan(0);
    g.sim.setClass("a", "sniper"); g.sim.setClass("a", "allrounder");
    expect(a.a.reload).toBe(reload); expect(a.b.cd).toBeGreaterThan(0);
    g.sim.spawn("a"); expect(a.a.ammo).toBe(20); expect(a.a.reload).toBe(0);
  });
  test("a block stops paint and gets a mark, a crouched player is hidden behind it", () => {
    const g = setup(lane("....1....."), "a", "b"); g.put("a", -6, 0); g.put("b", 1, 0);
    g.run(0.8, { a: { a: true, pitch: -0.05 }, b: { duck: true } });
    expect(g.p("b").hp).toBe(100); expect(g.fx.some((f) => f.k === "splat")).toBe(true);
  });
  test("high ground can shoot down over cover", () => {
    const g = setup(lane(".2...1...."), "a", "b"); g.put("a", -7, 0, 2 * UNIT); g.put("b", 6, 0);
    const pitch = Math.atan2(0.95 - 2 * UNIT - TALL + 0.2, 13);
    g.run(0.6, { a: { a: true, pitch }, b: { duck: true } }); expect(g.p("b").hp).toBeLessThan(100);
  });
  test("placed bunkers stop paint, break, and a dash smashes them", () => {
    const g = setup(FLAT, "a", "b"); g.put("a", -4, 0); g.put("b", 0, 0, 0, Math.PI);
    g.run(DT, { b: { barrier: true } }); expect(g.sim.state.barriers.size).toBe(1);
    g.run(0.5, { a: { a: true, pitch: -0.1 } }); expect(g.p("b").hp).toBe(100); expect([...g.sim.state.barriers.values()][0].hp).toBeLessThan(30);
    g.run(0.3, { a: { mx: 1, dash: true } }); expect(g.sim.state.barriers.size).toBe(0);
  });
  test("a grenade bounces, bursts, and walls protect from it", () => {
    for (const covered of [false, true]) {
      const g = setup(FLAT, "a", "b"); g.put("a", -9, 0); g.put("b", 3, 0);
      if (covered) { g.sim.field = { ...g.sim.field, solids: [makeSolid({ x: 1.9, z1: 3, w: 0.4, d: 8 })] }; g.sim.solidsChanged(); }
      g.run(DT, { a: { b: true } }); g.run(1.6);
      expect(g.fx.some((f) => f.k === "boom")).toBe(true); expect(g.fx.some((f) => f.k === "bounce")).toBe(true);
      expect(g.p("b").hp < 100).toBe(!covered);
    }
  });
  test("one hit is enough in the one hit mode", () => {
    const g = setup(FLAT, "a", "b"); g.sim.content.modes.practice.oneHit = true; g.put("a", -4, 0); g.put("b", 4, 0);
    g.run(DT, { a: { a: true, pitch: -0.04 } }); g.run(0.4); expect(g.p("b").alive).toBe(false);
  });
  test("realistic modes take you out in one hit and bring you back after their own delay", () => {
    for (const [id, mode] of Object.entries(defaultContent().modes).filter(([k]) => /realistic/.test(k))) {
      const g = setup(FLAT, "a", "b"); Object.assign(g.sim.content.modes.practice, { oneHit: mode.oneHit, respawn: mode.respawn, respawnDelay: mode.respawnDelay });
      g.put("a", -4, 0); g.put("b", 4, 0);
      g.run(DT, { a: { a: true, pitch: -0.04 } }); g.run(0.4); expect(g.p("b").alive, id).toBe(false); expect(g.p("a").kos).toBe(1);
      g.run(mode.respawnDelay - 1); expect(g.p("b").alive).toBe(false);
      g.run(1); expect(g.p("b").alive).toBe(true);
    }
  });
});

describe("fields", () => {
  test("every start reaches the other bases and everything on the ground, and whatever has something to do up high", () => {
    for (const [id, level] of Object.entries(defaultContent().levels)) {
      const f = buildField(level), from = f.starts[1][0], a = nodeAt(f, from.x, from.y, 0);
      expect(f.starts[2].length, id).toBe(f.starts[1].length);
      const lost: string[] = [], t = terrainOf(f), busy = new Set([...f.starts.flat(), ...f.havens.flat(), ...f.marks, ...f.flags].map((s) => nodeAt(f, s.x, s.y, 0)));
      // Tall walls and some roofs are only there to stop paint.
      f.links.forEach((l, i) => { if (l.length && i !== a && (t.z[i] < 2 || busy.has(i)) && !findPath(f, a, i)) { const s = nodeSpot(f, i); lost.push(`${id} ${s.x},${s.y}`); } });
      expect(lost).toEqual([]);
    }
  });
  test("easy bots lose to medium ones, and medium ones to hard ones", () => {
    const score = (low: string, high: string) => {
      const out = [0, 0];
      for (let k = 0; k < 6; k++) {
        const content = defaultContent(), sim = new PaintSim({ content, rng: rngFrom(20 + k) });
        content.modes.teamsplat.koTarget = 100;
        sim.setLevel(Object.keys(content.levels)[k % 4]); sim.setBots(8); sim.setMode("teamsplat");
        sim.skillOf = (p) => content.bots[p.team === 1 ? low : high];
        for (let i = 0; i < 60 * 90; i++) sim.tick(DT);
        for (const p of sim.state.players.values()) out[p.team - 1] += p.kos;
      }
      return out;
    };
    for (const [low, high] of [["easy", "medium"], ["medium", "hard"]]) {
      const [a, b] = score(low, high);
      console.log(`${low} ${a} - ${b} ${high}`);
      expect(b).toBeGreaterThan(a * 1.3);
    }
  }, 60000);
  // Modes with a goal of their own are played to the end in modes.test.ts, except the ones that only fit one field.
  test("bots play every field and mode to the end", () => {
    const all = defaultContent(), levels = Object.keys(all.levels), modes = Object.keys(all.modes).filter((id) => id !== "practice" && (all.modes[id].goal === "splats" || all.modes[id].level)), free = modes.filter((id) => !all.modes[id].level), played = new Set<string>();
    // Every mode to the end, and a minute on the fields that are left.
    const plan = [...modes.filter((id) => all.modes[id].level).map((id) => [id, all.modes[id].level]), ...Array.from({ length: Math.max(free.length, levels.length) }, (_, i) => [free[i % free.length], levels[i % levels.length]])];
    plan.forEach(([mode, level], i) => {
      const sim = new PaintSim({ rng: rngFrom(5 + i) }); let high = 0, steps = 0, up = 0;
      // Fifty bots take ten times as long, and they come across everything in a shorter match too.
      sim.content.modes.battle.koTarget = 100;
      sim.setBots(8); sim.setLevel(level); sim.setMode(mode);
      const whole = plan.findIndex(([m]) => m === mode) === i;
      while (sim.state.phase !== "results" && steps < 60 * (whole ? 900 : 60)) {
        sim.tick(DT); steps++;
        for (const p of sim.state.players.values()) {
          if (!Number.isFinite(p.x + p.y + p.z + p.hp)) throw new Error("NaN");
          if (p.z > 1) up++; high = Math.max(high, p.z);
        }
      }
      const all = [...sim.state.players.values()];
      console.log(`${mode} on ${sim.state.level}: ${(steps / 60).toFixed(0)}s, ${all.reduce((n, p) => n + p.kos, 0)} splats, highest ${high.toFixed(1)}, ${Math.round((up / steps / 8) * 100)}% on high ground, ${sim.state.winner}`);
      if (whole) expect(sim.state.phase).toBe("results"); expect(all.reduce((n, p) => n + p.falls, 0)).toBeGreaterThan(3); played.add(sim.state.level);
    });
    expect([...played].sort()).toEqual([...levels].sort());
  }, 120000);
});

test.each(Object.entries(WET) as [string, Wet][])("the %s sound starts at once, stays in range and ends silent", (_name, w) => {
  const d = renderWet(w, 44100), peak = (from: number, to: number) => d.subarray(from, to).reduce((m, x) => Math.max(m, Math.abs(x)), 0);
  expect(d.every(Number.isFinite)).toBe(true);
  expect(peak(0, d.length)).toBeLessThanOrEqual(0.96);
  expect(peak(0, 882)).toBeGreaterThan(0.2);
  expect(peak(d.length - 50, d.length)).toBeLessThan(0.02);
});
