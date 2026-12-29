import { describe, expect, test } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { TUNES, renderTune, type Tune } from "../client/sounds.ts";
import { defaultContent } from "../library.ts";
import { RIDE } from "../move.ts";
import { makeSolid } from "../solids.ts";
import { IDLE, type Command, type Fx } from "../schema.ts";
import { newSenses, sense } from "../senses.ts";
import { PaintSim } from "../sim.ts";
import { HELD, NUKE_SHOW, bitOf, canExitHeli, ladder } from "../streaks.ts";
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
    g.splat("a", "b", 8); expect(g.p("a").held).toBe(31); expect(g.p("a").gold).toBe(false);
    g.splat("a", "b", 1); expect(g.p("a").gold).toBe(true);
    // Being splatted ends it, gives a bonus, and leaves you what you still had.
    g.splat("b", "a", 1);
    expect(g.p("a")).toMatchObject({ streak: 0, gold: false, held: 31 }); expect(g.p("b").kos).toBe(3); expect(g.has("shutdown", { id: "b", n: 14 })).toBe(true);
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
    expect(ladder(defaultContent().streaks.main).map((r) => r.reward)).toEqual(["uav", "drop", "sentry", "strike", "missile", "rain", "heli", "gold", "nuke"]);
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
  test("a Paint Drop lands, fills your marker, gives a kill streak, and can be stolen", () => {
    for (const taker of ["a", "b"]) {
      const g = setup("splatrace", "a", "b"); g.put("a", 0, 0); g.put("b", 9, 0); g.p("a").held = 1;
      g.run(DT, { a: { use: 1 } }); expect(g.s.crates.size).toBe(1); expect(g.p("a").held).toBe(0);
      const c = [...g.s.crates.values()][0]; g.put(taker, c.x, c.y); g.p(taker).a.ammo = 1;
      const S = g.sim.content.streaks.main; g.run(S.dropFall - 0.2); expect(g.has("pickup")).toBe(false);
      // Whoever called it has it to themselves for a while.
      if (taker === "b") { g.run(S.dropHold); expect(g.has("pickup")).toBe(false); }
      g.run(0.4); expect(g.has("pickup", { id: taker, by: "a" })).toBe(true); expect(g.p(taker).a.ammo).toBeGreaterThan(1);
      expect(g.fx.filter((f) => (f.k === "earned" || (f.k === "called" && f.r !== "drop")) && f.id === taker).length).toBe(1);
      expect(g.p(taker).boost).toBe(false);
    }
  });
  test("a Paint Drop is for everybody when whoever called it has left", () => {
    const g = setup("splatrace", "a", "b", "c"); g.put("a", 0, 0); g.put("b", 9, 0); g.put("c", -9, 0); g.p("a").held = 1; g.run(DT, { a: { use: 1 } });
    const c = [...g.s.crates.values()][0]; g.put("b", c.x, c.y); g.run(g.sim.content.streaks.main.dropFall + 0.2); expect(g.has("pickup")).toBe(false);
    g.sim.leaveMatch("a"); g.run(0.1); expect(g.has("pickup", { id: "b", by: "a" })).toBe(true);
  });
  test("a Paint Drop never has a nuke, another crate or what you have already, and the lower ones a bit more often", () => {
    const g = setup("splatrace", "a", "b"), n: Record<string, number> = {}, some = (p = g.p("a")) => (g.sim.rewards as any).surprise(p) as string;
    for (let i = 0; i < 9000; i++) { const r = some(); n[r] = (n[r] ?? 0) + 1; }
    const order = ladder(g.sim.content.streaks.main).map((r) => r.reward).filter((r) => r !== "drop" && r !== "nuke");
    expect(Object.keys(n).sort()).toEqual([...order].sort());
    for (let i = 1; i < order.length; i++) expect(n[order[i]], order[i]).toBeLessThan(n[order[i - 1]] * 1.05);
    expect(n[order.at(-1)!] / n[order[0]]).toBeGreaterThan(0.3); expect(n[order.at(-1)!] / n[order[0]]).toBeLessThan(0.65);
    g.p("a").held = 31; g.p("a").gold = true;
    expect(new Set(Array.from({ length: 200 }, () => some()))).toEqual(new Set(["uav", "rain"]));
  });
  test("the golden marker in the middle reloads faster and has one more grenade", () => {
    const g = setup("splatrace", "a", "b"); let n = 0; while (!g.s.crates.size && n++ < 80) g.run(1);
    const c = [...g.s.crates.values()][0]; g.put("b", 9, 6); g.run(g.sim.content.streaks.main.prizeFall + 0.1); g.put("a", c.x, c.y); g.run(DT);
    expect(g.p("a")).toMatchObject({ gold: true, boost: true, extra: 1 });
    // Holding the button throws one. Pressing again throws the extra one.
    g.put("a", -9, -6); g.run(0.6, { a: { b: true } }); expect(g.fx.filter((f) => f.k === "throw").length).toBe(1);
    g.run(0.3); g.run(DT, { a: { b: true } }); expect(g.fx.filter((f) => f.k === "throw").length).toBe(2); expect(g.p("a").extra).toBe(0);
    g.run(DT, { a: { a: true } }); g.run(DT, { a: { reload: true } }); expect(g.p("a").a.reload).toBeCloseTo(1.3 * 0.6, 1);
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

test.each(["missile", "heli"] as const)("holding the %s trigger never fires the marker until a fresh press", (reward) => {
  const g = setup("splatrace", "a", "b"), p = g.p("a"), ammo = p.a.ammo, use = HELD.indexOf(reward) + 1;
  g.put("a", -8, 0); g.put("b", 6, 6);
  p.held = bitOf(reward);
  g.run(DT, { a: { use } });
  expect(p.ride).toBe(RIDE[reward]);
  // Keep the trigger down through impact or getting out.
  const held = { a: { a: true, pitch: -1.1 } };
  g.run(1.5, held);
  if (reward === "heli") g.run(DT, { a: { ...held.a, use } });
  g.run(2, held);
  expect(p.ride).toBe(RIDE.none);
  expect(p.a.ammo).toBe(ammo);
  g.run(DT);
  g.run(DT, { a: { a: true } });
  expect(p.a.ammo).toBe(ammo - 1);
});

describe("the missile you steer", () => {
  const launch = (mode?: string) => { const g = setup(mode, "a", "b"); g.put("a", -8, 0); g.put("b", 6, 0); g.p("a").held = bitOf("missile"); g.run(DT, { a: { use: HELD.indexOf("missile") + 1 } }); return g; };
  /** Looks at a spot, seen from the missile. */
  const at = (g: ReturnType<typeof launch>, x: number, y: number) => { const m = g.s.missiles.get("a"); return m ? { aim: Math.atan2(y - m.y, x - m.x), pitch: Math.atan2(-m.z, Math.hypot(x - m.x, y - m.y)) } : {}; };
  test("starts high, goes where you look, and splats whoever is there, while you stand still", () => {
    const g = launch(); expect(g.p("a")).toMatchObject({ ride: RIDE.missile, held: 0 }); expect(g.s.missiles.get("a")!.z).toBeGreaterThan(50);
    let t = 0; for (; g.s.missiles.size && t < 20; t += DT) g.run(DT, { a: { ...at(g, 6, 0), mx: 1, jump: true, a: true } });
    expect(t).toBeLessThan(4); expect(g.p("b").falls).toBe(1); expect(g.p("a")).toMatchObject({ ride: RIDE.none, x: -8, y: 0, z: 0, kos: 1, streak: 0 });
    expect(g.has("shot", { id: "a" })).toBe(false);
  });
  test("flies slower when you do not hold the button", () => {
    const g = launch(); let t = 0; for (; g.s.missiles.size && t < 20; t += DT) g.run(DT, { a: at(g, 6, 0) });
    expect(t).toBeGreaterThan(4); expect(t).toBeLessThan(7);
  });
  test("goes on without you when you are splatted, and stops when you leave", () => {
    const g = launch(); g.run(0.5, { a: at(g, 6, 0) }); g.splat("b", "a", 1); expect(g.p("a").ride).toBe(RIDE.none); expect(g.s.missiles.size).toBe(1);
    g.run(8); expect(g.s.missiles.size).toBe(0); expect(g.has("boom", { by: "a", r: g.sim.content.weapons.missile.blastRadius })).toBe(true);
    const h = launch(); h.sim.leaveMatch("a"); h.run(DT); expect(h.s.missiles.size).toBe(0);
  });
  test("a new match ends it", () => { const g = launch(); g.sim.startMatch(); expect(g.s.missiles.size).toBe(0); expect(g.p("a").ride).toBe(RIDE.none); });
});

describe("the heli", () => {
  const USE = HELD.indexOf("heli") + 1;
  const fly = (mode?: string, ...more: string[]) => { const g = setup(mode, "a", "b", ...more); g.put("a", -8, 2); g.put("b", 6, 0); g.p("a").hp = 60; g.p("a").held = bitOf("heli"); g.run(DT, { a: { use: USE } }); return g; };
  const heli = (g: ReturnType<typeof fly>) => g.s.helis.get("a")!;
  test("flies around the field by itself, while your body stands there", () => {
    const g = fly(), S = g.sim.content.streaks.main, f = g.sim.field; expect(g.p("a")).toMatchObject({ ride: RIDE.heli, maxHp: 100, held: 0 }); expect(heli(g)).toMatchObject({ hp: S.heliHealth, maxHp: S.heliHealth });
    let far = 0, x = heli(g).x, y = heli(g).y; const sides = new Set<string>();
    for (let i = 0; i < 60 * 12; i++) { g.run(DT, { a: { mx: 1, jump: true, dash: true } }); const h = heli(g); far += Math.hypot(h.x - x, h.y - y); x = h.x; y = h.y; sides.add(`${x > 0}${y > 0}`); expect(Math.abs(x)).toBeLessThan(f.hx); expect(Math.abs(y)).toBeLessThan(f.hy); }
    expect(far).toBeCloseTo(S.heliSpeed * 12, -1); expect(sides.size).toBe(4); expect(heli(g).z).toBeCloseTo(S.heliHeight, 1);
    expect(g.p("a")).toMatchObject({ x: -8, y: 2, z: 0 });
  });
  test("shoots where you look", () => {
    const g = fly(); g.run(1.5);
    for (let i = 0; i < 240 && !g.p("b").falls; i++) { const a = heli(g), b = g.p("b"); g.run(DT, { a: { a: true, aim: Math.atan2(b.y - a.y, b.x - a.x), pitch: Math.atan2(b.z + 1 - a.z, Math.hypot(b.x - a.x, b.y - a.y)) } }); }
    expect(g.p("b").falls).toBe(1); expect(g.p("a")).toMatchObject({ kos: 1, streak: 0 });
  });
  test("takes more to shoot down when there are many enemies, but not for teammates", () => {
    const S = defaultContent().streaks.main, more = Array.from({ length: 11 }, (_, i) => `p${i}`);
    expect(heli(fly("splatrace", ...more.slice(0, 4))).maxHp).toBe(S.heliHealth);
    expect(heli(fly("splatrace", ...more)).maxHp).toBe(S.heliHealth + 7 * S.heliCrowd);
    expect(heli(fly("teamsplat", ...more.slice(0, 10))).maxHp).toBe(S.heliHealth + S.heliCrowd);
  });
  test("ends after its time, or when you get out", () => {
    for (const early of [false, true]) {
      const g = fly(), S = g.sim.content.streaks.main; g.run(0.5, { a: { use: USE } }); expect(g.p("a").ride).toBe(RIDE.heli); expect(canExitHeli(heli(g), S)).toBe(false);
      g.run(1); expect(canExitHeli(heli(g), S)).toBe(true); if (early) g.run(DT, { a: { use: USE } }); else g.run(S.heliTime - 1.4);
      expect(g.p("a")).toMatchObject({ ride: RIDE.none, x: -8, y: 2, z: 0, maxHp: 100 }); expect(g.s.helis.size).toBe(0);
      g.run(0.5, { a: { mx: 1 } }); expect(g.p("a").x).toBeGreaterThan(-7);
    }
  });
  test("can be shot down, but not by one hit, and whoever was in it stays alive", () => {
    for (const mode of ["splatrace", "realistic"]) {
      const g = fly(mode), w = g.sim.content.weapons.longshot; g.run(1); const hp = g.p("a").hp, shoot = () => { const { x, y, z } = heli(g); g.sim.shoot("b", "longshot", w, x - 6, y, z + 1, 0, 0); g.run(0.2); };
      shoot(); expect(heli(g).hp, mode).toBe(heli(g).maxHp - w.damage); expect(g.has("hit", { id: "a", air: true })).toBe(true); expect(g.has("crash")).toBe(false);
      heli(g).hp = 1; shoot(); expect(g.s.helis.size).toBe(0); expect(g.has("crash", { id: "a", by: "b" })).toBe(true);
      expect(g.p("a")).toMatchObject({ alive: true, ride: RIDE.none, falls: 0 }); expect(g.p("a").hp).toBeGreaterThanOrEqual(hp); expect(g.p("b").kos).toBe(0); expect(g.has("out")).toBe(false);
    }
  });
  test("is over when your body is splatted", () => {
    const g = fly(); g.run(1); g.p("a").hp = 5; const { x, y } = g.p("a"); g.sim.shoot("b", "longshot", g.sim.content.weapons.longshot, x + 5, y, 1, Math.PI, 0); g.run(0.2);
    expect(g.p("a")).toMatchObject({ alive: false, ride: RIDE.none }); expect(g.s.helis.size).toBe(0); expect(g.p("b").kos).toBe(1); expect(g.has("crash")).toBe(false);
  });
  test("an explosion and a sentry hurt it, but not that of a teammate", () => {
    for (const [mode, hurts] of [["splatrace", true], ["teamsplat", false]] as const) {
      const g = fly(mode, "c"), boom = g.sim.content.weapons.missile; g.run(1); g.p("c").team = g.p("a").team; const { x, y, z } = heli(g);
      g.sim.explode(x, y, z - 0.5, "missile", boom, "c"); expect(heli(g)?.hp !== heli(g)?.maxHp, mode).toBe(hurts);
    }
    const g = fly(); g.run(1); g.put("a", -11, -7); const { x, y } = heli(g); g.put("b", Math.max(-9, Math.min(9, x)), y); g.p("b").held = bitOf("sentry"); g.run(DT, { b: { use: 2 } });
    g.p("a").shield = 99; g.run(4); expect(heli(g).hp).toBeLessThan(heli(g).maxHp);
  });
  test("two of them never meet", () => {
    const g = fly("splatrace", "c"); g.run(3); g.p("c").held = bitOf("heli"); g.run(DT, { c: { use: USE } });
    for (let i = 0; i < 60 * 15; i++) { g.run(DT); const [a, b] = [...g.s.helis.values()]; expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(5); }
  });
  test("waits when the sky is full, or when you carry a flag", () => {
    const g = fly("splatrace", "c", "d"); for (const id of ["c", "d"]) { g.p(id).held = bitOf("heli"); g.run(DT, { [id]: { use: USE } }); }
    expect(g.p("c").ride).toBe(RIDE.heli); expect(g.p("d")).toMatchObject({ ride: RIDE.none, held: bitOf("heli") }); expect(g.has("denied", { id: "d", why: "sky" })).toBe(true);
    const h = setup("flags", "a", "b"); h.sim.startMatch(); h.run(DT); [...h.s.flags.values()][0].by = "a"; h.p("a").held = bitOf("heli"); (h.sim.rewards as any).use("a", h.p("a"), USE);
    expect(h.p("a").ride).toBe(RIDE.none); expect(h.has("denied", { id: "a", why: "flag" })).toBe(true);
  });
  test("keeps flying when you choose another class, and ends with the match or when you leave", () => {
    const g = fly(); g.sim.setClass("a", "sniper"); expect(g.p("a").ride).toBe(RIDE.heli); expect(g.s.helis.size).toBe(1);
    g.sim.startMatch(); expect(g.p("a").ride).toBe(RIDE.none); expect(g.s.helis.size).toBe(0);
    const h = fly(); h.sim.leaveMatch("a"); h.run(DT); expect(h.s.helis.size).toBe(0);
  });
  test("bots fly both, and shoot helicopters down", () => {
    const splats: Record<string, number> = {}; let down = 0;
    const sim = new PaintSim({ rng: rngFrom(8), emit: (f) => { if (f.k === "crash") down++; if (f.k === "out" && f.id !== f.by) splats[f.w] = (splats[f.w] ?? 0) + 1; } });
    sim.content.modes.teamsplat.koTarget = 999; sim.content.modes.teamsplat.timeLimit = 0;
    // Whether they get it down depends on their classes. Here it is about whether they try.
    sim.content.streaks.main.heliHealth = 300;
    sim.setMode("teamsplat"); sim.setLevel("street"); sim.setBots(8); sim.startMatch();
    for (let i = 0; i < 60 * 240; i++) { if (i % 900 === 0) { const all = [...sim.state.players.values()].filter((p) => p.alive && !p.ride), p = all[(i / 900) % all.length]; if (p) p.held |= bitOf(i % 1800 ? "heli" : "missile"); } sim.tick(DT); }
    expect(splats.missile).toBeGreaterThan(0); expect(splats.heli).toBeGreaterThan(0); expect(down).toBeGreaterThan(0);
  }, 60000);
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
    const sim: PaintSim = new PaintSim({ rng: rngFrom(40 + i), emit: (f) => { if (f.k === "called") called[f.r] = (called[f.r] ?? 0) + 1; if (f.k === "out" && f.id !== f.by) { all++; if (["sentry", "strike", "rain", "missile", "heli"].includes(f.w)) helped++; } } });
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
