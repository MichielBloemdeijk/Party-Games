import { describe, expect, test } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { TUNES, renderTune, type Tune } from "../client/sounds.ts";
import { defaultContent } from "../library.ts";
import { makeSolid } from "../solids.ts";
import { IDLE, type Command, type Fx } from "../schema.ts";
import { newSenses, sense } from "../senses.ts";
import { PaintSim } from "../sim.ts";
import { NUKE_SHOW, ladder } from "../streaks.ts";
import { placeOf, terrainOf } from "../terrain.ts";

const DT = 1 / 60, FLAT = Array<string>(8).fill("............").join("\n");
/** Everybody stands on an empty field of 24 by 16. */
function setup(mode = "splatrace", ...ids: string[]) {
  const fx: Fx[] = [], content = defaultContent();
  content.levels.test = { ...content.levels.speedball, map: FLAT, mirror: false };
  content.world.main.spawnShield = content.modes[mode].countdown = 0;
  const sim = new PaintSim({ content, emit: (f) => fx.push(f), rng: rngFrom(3) });
  sim.setLevel("test");
  ids.forEach((id, i) => { sim.addPlayer(id, id); sim.enter(id); sim.state.players.get(id)!.team = 1 + (i % 2); });
  sim.setMode(mode);
  const p = (id: string) => sim.state.players.get(id)!;
  const put = (id: string, x: number, y: number, aim = 0) => Object.assign(p(id), { x, y, z: 0, aim, vx: 0, vy: 0, vz: 0, mx: 0, my: 0, air: 0 });
  const run = (seconds: number, cmds: Record<string, Partial<Command>> = {}) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) { for (const id of ids) sim.apply(id, { ...IDLE, aim: p(id).aim, pitch: p(id).pitch, ...cmds[id] }, DT); sim.tick(DT); }
  };
  /** Lets `a` splat `b` this many times. */
  const splat = (a: string, b: string, times: number, weapon = "marker") => { for (let i = 0; i < times; i++) { if (!p(b).alive) sim.spawn(b); sim.hurt(b, 1, 0, 0, 999, a, weapon); } };
  const has = (k: string, more: object = {}) => fx.some((f) => f.k === k && Object.entries(more).every(([n, v]) => (f as any)[n] === v));
  return { sim, fx, p, put, run, splat, has, s: sim.state };
}

describe("streaks", () => {
  test("count your own splats in one life, and pay out at the right moment", () => {
    const g = setup("splatrace", "a", "b");
    g.splat("a", "b", 3); expect(g.p("a").uav).toBeGreaterThan(0);
    g.splat("a", "b", 2); expect(g.p("a").held).toBe(1);
    g.splat("a", "b", 4, "sentry"); expect(g.p("a").streak).toBe(5); expect(g.p("a").kos).toBe(9);
    g.splat("a", "b", 8); expect(g.p("a").held).toBe(7); expect(g.p("a").gold).toBe(true);
    // Being splatted ends it, gives a bonus, and leaves you what you still had.
    g.splat("b", "a", 1);
    expect(g.p("a")).toMatchObject({ streak: 0, gold: false, held: 7 }); expect(g.p("b").kos).toBe(3); expect(g.has("shutdown", { id: "b", n: 13 })).toBe(true);
  });
  test("a UAV lasts just as long when whoever called it is splatted, and shows enemies to the whole team", () => {
    const g = setup("teamsplat", "a", "b", "c", "d"), S = g.sim.content.streaks.main, mate = [...g.s.players].find(([id, p]) => id !== "a" && p.team === g.p("a").team)![0], foe = [...g.s.players].find(([, p]) => p.team !== g.p("a").team)![0];
    g.splat("a", foe, 3); expect(g.p("a").uav).toBe(S.uavTime);
    g.splat(foe, "a", 1); expect(g.p("a").alive).toBe(false);
    g.run(1); expect(g.p("a").uav).toBeCloseTo(S.uavTime - 1, 1);
    if (!g.p(foe).alive) g.sim.spawn(foe);
    // What a teammate knows, without seeing or hearing anything.
    const senses = newSenses(), t = terrainOf(g.sim.field), q = g.p(mate);
    sense(g.sim, mate, q, senses, g.sim.content.bots.hard, t, placeOf(t, q), DT); senses.pinged = -99; sense(g.sim, mate, q, senses, g.sim.content.bots.hard, t, placeOf(t, q), DT);
    expect(senses.contacts.get(foe)).toMatchObject({ x: g.p(foe).x, y: g.p(foe).y, gone: false });
    g.run(S.uavTime - 1.1); expect(g.p("a").uav).toBeGreaterThan(0);
    g.run(0.2); expect(g.p("a").uav).toBe(0);
  });
  test("only exist in modes that use them, and can be switched off", () => {
    const M = defaultContent().modes;
    expect(Object.keys(M).filter((m) => M[m].streaks)).toEqual(["splatrace", "practice", "teamsplat", "realistic", "teamrealistic", "checkpoints", "hotspot", "flags", "tags", "battle"]);
    for (const m of Object.values(M)) if (m.streaks && m.winBy === "kos" && m.goal === "splats") expect(m.koTarget).toBeGreaterThan(defaultContent().streaks.main.nukeAt);
    const g = setup("splatrace", "a", "b"); g.sim.content.streaks.main.on = false; g.splat("a", "b", 16);
    expect(g.p("a").streak).toBe(0); expect(g.s.nukeBy).toBe("");
    expect(ladder(defaultContent().streaks.main).map((r) => r.reward)).toEqual(["uav", "drop", "sentry", "strike", "rain", "gold", "nuke"]);
  });
  test("a new match takes everything away", () => {
    const g = setup("splatrace", "a", "b"); g.splat("a", "b", 11); g.sim.startMatch();
    expect(g.p("a")).toMatchObject({ streak: 0, held: 0, uav: 0 });
  });
});

describe("the crown and the golden marker", () => {
  test("whoever is ahead wears the crown, and it is worth one more", () => {
    const g = setup("splatrace", "a", "b", "c"); g.splat("a", "b", 2); g.run(DT); expect(g.s.leader).toBe("");
    g.splat("a", "b", 2); g.run(DT); expect(g.s.leader).toBe("a");
    g.p("c").kos = 4; g.run(DT); expect(g.s.leader).toBe("a");
    g.splat("b", "a", 1); expect(g.p("b").kos).toBe(2); expect(g.has("crown", { id: "b", from: "a" })).toBe(true);
    g.p("c").kos = 5; g.run(DT); expect(g.s.leader).toBe("c");
    g.sim.setMode("elimination"); g.run(0.1); expect(g.s.leader).toBe("");
  });
  test.each(Object.keys(defaultContent().levels))("lands in the middle of %s, where you can walk to", (level) => {
    const g = setup("splatrace", "a", "b"), S = g.sim.content.streaks.main; g.sim.setLevel(level); g.sim.startMatch();
    let n = 0; while (!g.s.crates.size && n++ < 80) g.run(1);
    const c = [...g.s.crates.values()][0]; expect(c.owner).toBe(""); expect(g.has("prize")).toBe(true); expect(Math.hypot(c.x, c.y)).toBeLessThan(9);
    g.run(S.prizeFall + 0.1); g.put("a", c.x, c.y); g.p("a").z = c.z; g.run(DT); expect(g.p("a").gold).toBe(true); expect(g.s.crates.size).toBe(0);
  });
});

describe("rewards", () => {
  test("a Paint Drop lands, gives a faster reload and one more grenade, and can be stolen", () => {
    for (const taker of ["a", "b"]) {
      const g = setup("splatrace", "a", "b"); g.put("a", 0, 0); g.put("b", 9, 0); g.p("a").held = 1;
      g.run(DT, { a: { use: 1 } }); expect(g.s.crates.size).toBe(1); expect(g.p("a").held).toBe(0);
      const c = [...g.s.crates.values()][0]; g.put(taker, c.x, c.y);
      g.run(2.8); expect(g.p(taker).boost).toBe(false);
      g.run(0.4); expect(g.p(taker).boost).toBe(true); expect(g.has("pickup", { id: taker, by: "a" })).toBe(true);
      // Holding the button throws one. Pressing again throws the extra one.
      g.put(taker, -9, -6); g.run(0.6, { [taker]: { b: true } }); expect(g.fx.filter((f) => f.k === "throw").length).toBe(1);
      g.run(0.3); g.run(DT, { [taker]: { b: true } }); expect(g.fx.filter((f) => f.k === "throw").length).toBe(2); expect(g.p(taker).extra).toBe(0);
      g.run(DT, { [taker]: { a: true } }); g.run(DT, { [taker]: { reload: true } }); expect(g.p(taker).a.reload).toBeCloseTo(1.3 * 0.6, 1);
    }
  });
  test("a class without a grenade gets a bigger magazine", () => {
    const g = setup("splatrace", "a", "b"); g.sim.setClass("a", "sniper"); g.p("a").boost = true; g.sim.fill(g.p("a"));
    expect(g.p("a").a.ammo).toBe(8); g.run(0.1); expect(g.p("a").a.ammo).toBe(8);
    g.splat("b", "a", 1); g.sim.spawn("a"); expect(g.p("a").a.ammo).toBe(5);
  });
  test("a sentry shoots enemies, not its owner, and breaks", () => {
    const g = setup("splatrace", "a", "b"); g.put("a", -6, 0); g.put("b", 5, 0); g.p("a").held = 2;
    g.run(DT, { a: { use: 2 } }); expect(g.s.turrets.size).toBe(1);
    g.put("a", -6, 4); g.run(4); expect(g.p("b").falls).toBeGreaterThan(0); expect(g.p("a").hp).toBe(100); expect(g.p("a").streak).toBe(0); expect(g.p("a").kos).toBeGreaterThan(0);
    const [id, t] = [...g.s.turrets][0]; g.sim.rewards.hitTurret(id, 999, "a"); expect(g.s.turrets.size).toBe(1);
    g.sim.shoot("b", "longshot", g.sim.content.weapons.longshot, t.x + 6, t.y, t.z + 0.6, Math.PI, 0); g.run(0.2); expect(t.hp).toBe(g.sim.content.streaks.main.sentryHealth - g.sim.content.weapons.longshot.damage);
    g.run(25); expect(g.s.turrets.size).toBe(0);
  });
  test("there must be room for a sentry, or you keep it", () => {
    const g = setup("splatrace", "a", "b"); g.put("a", 11.5, 0); g.p("a").held = 2; g.run(DT, { a: { use: 2 } });
    expect(g.p("a").held).toBe(2); expect(g.has("denied")).toBe(true);
  });
  test("an airstrike warns first, and a roof protects", () => {
    for (const roof of [false, true]) {
      const g = setup("splatrace", "a", "b"); g.put("a", -10, 0); g.put("b", 4, 0); g.p("a").held = 4;
      if (roof) { g.sim.field = { ...g.sim.field, solids: [makeSolid({ x: 4, y: 0, z0: 2.5, z1: 2.8, w: 14, d: 14 })] }; g.sim.solidsChanged(); }
      g.run(DT, { a: { use: 3, pitch: -0.05 } }); const s = [...g.s.strikes.values()][0]; expect(Math.abs(4 - s.x)).toBeLessThan(s.len / 2); expect(s.x - s.len / 2).toBeGreaterThan(-6);
      g.run(1.9); expect(g.p("b").hp).toBe(100);
      g.run(3); expect(g.p("b").falls, `roof ${roof}`).toBe(roof ? 0 : 1); expect(g.s.strikes.size).toBe(0);
    }
  });
  test("paint rain falls on others and leaves its owner alone", () => {
    const g = setup("splatrace", "a", "b"); g.splat("a", "b", 11); g.sim.spawn("b"); g.p("a").hp = 100; g.run(12);
    expect(g.fx.filter((f) => f.k === "boom").length).toBeGreaterThan(80); expect(g.has("hit", { id: "b" })).toBe(true); expect(g.p("a").hp).toBe(100);
  });
});

describe("the nuke", () => {
  test("wins the match after its countdown, whatever else happens", () => {
    const g = setup("splatrace", "a", "b"); g.sim.content.streaks.main.rainAt = 0; g.splat("a", "b", 16); expect(g.s.nukeBy).toBe("a");
    g.p("b").kos = 40; g.run(5); expect(g.s.phase).toBe("playing");
    g.splat("b", "a", 1); g.run(2.1);
    expect(g.s.phase).toBe("results"); expect(g.s.winner).toBe("a wins the match!"); expect(g.has("nuke", { id: "a" })).toBe(true);
    expect(g.p("a").alive).toBe(true); expect(g.p("b").z).toBeGreaterThan(0.5); expect(g.s.timer).toBeGreaterThan(NUKE_SHOW - 1);
    g.run(NUKE_SHOW + 0.2); expect(g.s.phase).toBe("lobby"); expect(g.s.nukeBy).toBe("");
  });
  test("wins for the whole team", () => {
    const g = setup("teamsplat", "a", "b", "c", "d"); g.splat("a", "b", 16); g.run(7.2);
    expect(g.s.winner).toMatch(/team wins the match/); expect(g.p("c").wins).toBe(1); expect(g.p("b").wins).toBe(0);
  });
  test("only shows itself in free play, is not for bots, and goes away with its owner", () => {
    const g = setup("practice", "a", "b"); g.splat("a", "b", 16); g.run(7.2); expect(g.has("nuke")).toBe(true); expect(g.s.phase).toBe("playing"); g.run(NUKE_SHOW); expect(g.s.nukeBy).toBe("");
    const h = setup("splatrace", "a", "b"); h.p("a").bot = true; h.splat("a", "b", 16); expect(h.s.nukeBy).toBe("");
    const i = setup("splatrace", "a", "b"); i.splat("a", "b", 16); i.sim.leaveMatch("a"); i.run(8); expect(i.s.nukeBy).toBe(""); expect(i.s.phase).toBe("playing");
  });
});

test("rewards help without deciding the match", () => {
  const called: Record<string, number> = {}, best: number[] = []; let helped = 0, all = 0;
  for (const [i, mode] of ["splatrace", "teamsplat", "realistic", "teamrealistic"].entries()) {
    let longest = 0;
    const sim: PaintSim = new PaintSim({ rng: rngFrom(40 + i), emit: (f) => { if (f.k === "called") called[f.r] = (called[f.r] ?? 0) + 1; if (f.k === "out" && f.id !== f.by) { all++; if (["sentry", "strike", "rain"].includes(f.w)) helped++; } } });
    sim.setBots(8); sim.setBotLevel(i % 2 ? "medium" : "hard"); sim.setLevel(Object.keys(defaultContent().levels)[(i + (i >> 2)) % 4]); sim.setMode(mode);
    let t = 0;
    while (sim.state.phase !== "results" && t < 60 * 900) { sim.tick(DT); t++; for (const p of sim.state.players.values()) longest = Math.max(longest, p.streak); }
    expect(sim.state.phase).toBe("results");
    best.push(longest);
    console.log(`${mode}: ${Math.round(t / 60)}s, longest streak ${longest}, ${[...sim.state.players.values()].map((p) => p.kos).sort((a, b) => b - a)}`);
  }
  console.log(`rewards made ${helped} of ${all} splats`, called, best);
  for (const r of ["uav", "drop"]) expect(called[r], r).toBeGreaterThan(0);
  expect(helped / all).toBeLessThan(0.3);
}, 120000);

test.each(Object.entries(TUNES) as [string, Tune][])("the %s sound stays in range and ends silent", (_name, tune) => {
  const d = renderTune(tune, 22050);
  expect(d.every(Number.isFinite)).toBe(true); expect(d.reduce((m, x) => Math.max(m, Math.abs(x)), 0)).toBeLessThanOrEqual(0.96); expect(Math.abs(d.at(-1)!)).toBeLessThan(0.02);
});
