import { describe, expect, test } from "vitest";
import { botThink, newBrain } from "../bots.ts";
import { defaultContent } from "../library.ts";
import { fieldOf } from "../level.ts";
import { IDLE, Turret } from "../schema.ts";
import { PaintSim } from "../sim.ts";
import { castRay } from "../solids.ts";
import { wallBetween } from "../squares.ts";
import { explore, newRoutes, routeTo, terrainOf } from "../terrain.ts";
import { rngFrom } from "../../../core/shared/random.ts";

const DT = 1 / 60;
/** One bot, and others that only do what the test says. The first column starts at x = -20. */
function setup(rows: string[], skill = "hard") {
  const content = defaultContent();
  content.levels.test = { ...content.levels.speedball, map: rows.join("\n"), mirror: false };
  content.world.main.spawnShield = 0;
  content.modes.splatrace.countdown = 0;
  const sim = new PaintSim({ content, rng: rngFrom(4) });
  sim.setLevel("test");
  for (const id of ["bot", "foe"]) { sim.addPlayer(id, id); sim.enter(id); }
  sim.setMode("splatrace"); sim.setBotLevel(skill);
  const p = (id: string) => sim.state.players.get(id)!, brain = newBrain(), rng = rngFrom(8);
  const put = (id: string, x: number, y: number, aim = 0) => { Object.assign(p(id), { x, y, z: 0, aim, vx: 0, vy: 0, vz: 0, mx: 0, my: 0, air: 0 }); if (id === "bot") brain.gaze = aim; };
  /** Lets the bot play, and calls `each` before every step. */
  const run = (seconds: number, each: (t: number) => void = () => {}) => {
    for (let i = 0; i < seconds * 60; i++) {
      each(i * DT);
      const own = sim.rng; (sim as { rng: () => number }).rng = rng;
      const c = botThink(sim, "bot", p("bot"), brain, DT);
      (sim as { rng: () => number }).rng = own;
      sim.apply("bot", c, DT); sim.tick(DT);
    }
  };
  return { sim, p, put, run, brain };
}
const OPEN = Array<string>(9).fill("....................");
const WALL = OPEN.map((_, i) => (i > 0 && i < 8 ? "..........##........" : "...................."));

describe("bots only know what a person could know", () => {
  test("somebody behind a wall who makes no sound changes nothing", () => {
    const play = (y: number) => {
      const g = setup(WALL), log: string[] = [];
      g.put("bot", -8, 0);
      g.run(1.5, () => { g.put("foe", 8, y); const b = g.p("bot"); log.push([b.x, b.y, b.aim, b.pitch].map((v) => v.toFixed(9)).join()); });
      return log;
    };
    expect(play(-3)).toEqual(play(2));
  });
  test("nobody is noticed behind their back, and somebody in front only after a moment", () => {
    const when = (aim: number, x: number, skill = "hard") => {
      const g = setup(OPEN, skill); let seen = Infinity;
      g.run(1.2, (t) => { g.put("bot", 0, 0, aim); g.put("foe", x, 0); g.brain.gaze = aim; g.brain.glance = 99; if (seen === Infinity && g.brain.senses.contacts.get("foe")?.seen) seen = t; });
      return seen;
    };
    expect(when(Math.PI, 10)).toBe(Infinity);
    expect(when(0, 10)).toBeGreaterThan(0.15); expect(when(0, 10)).toBeLessThan(0.5);
    // The edge of the screen and less attentive players take longer.
    expect(when(0.8, 10)).toBeGreaterThan(when(0, 10));
    expect(when(0, 10, "easy")).toBeGreaterThan(when(0, 10) + 0.2);
  });
  test("they remember where somebody was, go and look there, and forget", () => {
    const g = setup(WALL); g.put("bot", -8, 0);
    g.run(0.6, () => { g.put("bot", -8, 0); g.put("foe", -1, 0); g.brain.gaze = 0; g.brain.glance = 99; });
    const c = g.brain.senses.contacts.get("foe")!;
    expect(c.seen).toBe(true);
    // Gone behind the wall without a trace.
    g.run(1, () => g.put("foe", 17, 7));
    expect(c.seen).toBe(false);
    expect(Math.hypot(c.x + 1, c.y)).toBeLessThan(1);
    g.run(10, () => g.put("foe", 17, 7 - (g.p("bot").x > 0 ? 14 : 0)));
    expect(g.sim.time - c.at > 8 || c.gone || c.seen).toBe(true);
  });
  test("a view never turns faster than their skill allows", () => {
    for (const skill of ["easy", "hard"]) {
      const g = setup(OPEN, skill), most = g.sim.content.bots[skill].turnSpeed; g.put("bot", 0, 0); let last = 0, fastest = 0;
      g.run(6, (t) => { g.put("foe", Math.cos(t * 3) * 8, Math.sin(t * 3) * 7); const a = g.p("bot").aim; if (t > 0) fastest = Math.max(fastest, Math.abs(Math.atan2(Math.sin(a - last), Math.cos(a - last))) / DT); last = a; });
      expect(fastest).toBeLessThanOrEqual(most + 1e-6); expect(fastest).toBeGreaterThan(1);
    }
  });
});

describe("good bots use grenades", () => {
  /** Somebody walks behind a wall in sight of the bot, or was there all along. */
  const play = (shown: boolean, skill = "hard", grenades?: number) => {
    let threw = 0, hurt = 0;
    for (const seed of [1, 2, 3, 4]) {
      const g = setup(OPEN.map((r, i) => (i === 3 || i === 4 ? "............#......." : r)), skill), listen = g.sim.emit;
      if (grenades !== undefined) g.sim.content.bots[skill].grenades = grenades;
      (g.sim as { emit: typeof listen }).emit = (f) => { if (f.k === "throw" && f.id === "bot") threw++; if (f.k === "hit" && f.id === "foe") hurt += f.damage; listen(f); };
      g.run(4, (t) => { g.put("bot", -5, -2, t ? g.p("bot").aim : 0); if (t < 0.8) g.brain.gaze = 0.5; g.p("bot").a.cd = 1; if (t < 1.7) g.p("bot").b.cd = 0.1; g.p("foe").hp = 100; g.put("foe", 7, shown ? Math.max(-0.5, 6 + seed * 0.3 - t * 6) : -0.5); });
    }
    return { threw, hurt };
  };
  test("at somebody who went behind a wall, and it gets there", () => {
    const r = play(true); expect(r.threw).toBeGreaterThan(1); expect(r.hurt).toBeGreaterThan(20);
    expect(play(true, "hard", 0).threw).toBe(0);
  });
  test("but not at somebody there who they never saw", () => { expect(play(false).threw).toBe(0); });
});

test("bots aim like people: better at somebody who stands still than at somebody who dodges", () => {
  const hits = (dodge: boolean, skill: string) => {
    const g = setup(OPEN, skill); let shots = 0, hit = 0;
    g.sim.content.world.main.health = 500; g.sim.content.world.main.regenRate = 0;
    const listen = g.sim.emit; (g.sim as { emit: typeof listen }).emit = (f) => { if (f.k === "shot") shots++; if (f.k === "hit") hit++; listen(f); };
    let y = 0, way = 1;
    g.run(12, (t) => { if (dodge) { if (Math.floor(t / 0.45) % 2 === (way > 0 ? 1 : 0)) way *= -1; y += way * 6 * DT; } g.put("bot", -6, 0, g.p("bot").aim); g.put("foe", 6, y); g.p("foe").hp = 100; g.p("foe").mx = 0; g.p("foe").my = dodge ? way * 6 : 0; });
    return hit / Math.max(1, shots);
  };
  const still = hits(false, "hard"), moving = hits(true, "hard"), beginner = hits(true, "easy");
  expect(still).toBeGreaterThan(0.6); expect(moving).toBeLessThan(still * 0.75); expect(moving).toBeGreaterThan(0.1); expect(beginner).toBeLessThan(moving);
});

test("bots price each place once per search and reconsider the route when danger moves", () => {
  const t = terrainOf(fieldOf({ map: ".1....", mirror: false })), routes = newRoutes(t.n);
  let visits = 0;
  explore(t, routes, 0, (n) => {
    if (n !== 1) return 1;
    visits++;
    return 10;
  });
  expect(visits).toBe(1);
  expect(routeTo(routes, 2)).toEqual([6, 7, 8, 2]);

  explore(t, routes, 0, () => 1);
  expect(routeTo(routes, 2)).toEqual([1, 2]);
  expect(routes.price[2]).toBe(3); // Two steps and a jump.
});

test("the fast check for walls gives the same answer as the slow one", () => {
  const rng = rngFrom(3);
  for (const level of Object.values(defaultContent().levels)) {
    const f = fieldOf(level), at = () => [(rng() * 2 - 1) * f.hx, (rng() * 2 - 1) * f.hy, rng() * 5] as const;
    for (let i = 0; i < 1500; i++) { const [x, y, z] = at(), [a, b, c] = at(); expect(wallBetween(f, x, y, z, a, b, c)).toBe(!!castRay(f.solids, x, y, z, a - x, b - y, c - z)); }
  }
});

test("better bots win, in every kind of mode, and nobody gets stuck", () => {
  const kos: Record<string, number> = { easy: 0, medium: 0, hard: 0 }, skills = Object.keys(kos);
  for (const [n, mode] of ["splatrace", "splatrace", "realistic", "realistic", "elimination"].entries()) for (const level of ["castle", "woods"]) {
    const sim = new PaintSim({ rng: rngFrom(n + 1) }), skillOf = new Map<unknown, string>(), walked = new Map<string, number>();
    (sim as { skillOf: PaintSim["skillOf"] }).skillOf = (p) => sim.content.bots[skillOf.get(p) ?? "hard"];
    Object.assign(sim.content.modes[mode], { countdown: 0, koTarget: 99 });
    sim.setBots(9); sim.setLevel(level); sim.setMode(mode);
    // The same class for everybody, so that only skill counts.
    [...sim.state.players].forEach(([id, p], i) => { sim.setClass(id, "allrounder"); skillOf.set(p, skills[i % 3]); });
    for (let i = 0; i < 60 * 60; i++) {
      sim.tick(DT);
      for (const [id, p] of sim.state.players) walked.set(id, (walked.get(id) ?? 0) + Math.hypot(p.mx, p.my) * DT);
    }
    for (const p of sim.state.players.values()) kos[skillOf.get(p)!] += p.kos;
    if (mode === "splatrace") for (const far of walked.values()) expect(far).toBeGreaterThan(60);
  }
  expect(kos.hard).toBeGreaterThan(kos.medium * 1.2); expect(kos.medium).toBeGreaterThan(kos.easy * 1.2);
}, 60000);

test("the fire rate can differ in modes where every hit counts", () => {
  const shots = (mode: string) => {
    let n = 0;
    const sim = new PaintSim({ rng: rngFrom(1), emit: (f) => { if (f.k === "shot") n++; } });
    sim.content.modes[mode].countdown = 0; sim.content.weapons.marker.oneHitRate = 0.5;
    for (const id of ["a", "b"]) { sim.addPlayer(id, id); sim.enter(id); }
    sim.setMode(mode);
    for (let i = 0; i < 120; i++) { sim.apply("a", { ...IDLE, a: true, pitch: 1.4 }, DT); sim.tick(DT); }
    return n;
  };
  expect(shots("realistic") / shots("splatrace")).toBeCloseTo(0.5, 1);
});

test("a bot with very big explosions shoots at a sentry gun, also when it sees nobody", () => {
  const g = setup(OPEN);
  g.sim.content.weapons.launcher.blastRadius = 12;
  g.sim.setClass("bot", "demolisher"); g.sim.enter("bot");
  g.run(4, () => {
    g.put("foe", 9, 4); Object.assign(g.p("foe"), { alive: false, x: 500 });
    if (!g.sim.state.turrets.size) { const t = new Turret(); Object.assign(t, { owner: "foe", x: 8, y: 0, z: 0, hp: 1e6, life: 99 }); g.sim.state.turrets.set("t", t); g.sim.solidsChanged(); }
    g.put("bot", -8, 0);
  });
  expect(g.p("bot").a.ammo).toBeLessThan(4);
});
