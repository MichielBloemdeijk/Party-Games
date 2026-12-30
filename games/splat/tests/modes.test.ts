import { describe, expect, test } from "vitest";
import { CLEAN, SICK, ladderOf, scoresByTeam, zoneSpots } from "../goals.ts";
import { fieldOf } from "../level.ts";
import { defaultContent } from "../library.ts";
import { IDLE, type Command, type Fx } from "../schema.ts";
import { PaintSim } from "../sim.ts";
import type { Content } from "../spec.ts";
import { styleName } from "../tactics.ts";
import { rngFrom } from "../../../core/shared/random.ts";

const DT = 1 / 60, FLAT = Array<string>(9).fill("................");
/** People on an empty field, in a mode that has begun. They only do what the test says. */
function setup(mode: string, ids: string[], tune: (c: Content) => void = () => {}, rows = FLAT) {
  const fx: Fx[] = [], content = defaultContent();
  content.levels.test = { ...content.levels.speedball, map: rows.join("\n"), mirror: false };
  content.world.main.spawnShield = 0; content.world.main.respawnDelay = content.modes[mode].respawnDelay = 1; content.modes[mode].countdown = 0;
  tune(content);
  const sim = new PaintSim({ content, emit: (f) => fx.push(f), rng: rngFrom(2) }), s = sim.state;
  for (const id of ids) sim.addPlayer(id, id);
  sim.toLobby(); sim.setMode(mode); sim.setLevel("test"); sim.startMatch(); sim.tick(DT);
  const p = (id: string) => s.players.get(id)!, all = () => [...s.players.keys()];
  const put = (id: string, x: number, y: number, z = 0, aim = 0) => Object.assign(p(id), { x, y, z, aim, vx: 0, vy: 0, vz: 0, mx: 0, my: 0, air: 0 });
  const run = (seconds: number, cmds: Record<string, Partial<Command>> = {}) => { for (let i = 0; i < Math.max(1, Math.round(seconds * 60)); i++) { for (const id of ids) if (s.players.has(id)) sim.apply(id, { ...IDLE, aim: p(id).aim, pitch: p(id).pitch, ...cmds[id] }, DT); sim.tick(DT); } };
  /** `by` splats `id`, with the first weapon that they have. An empty weapon is a dash. */
  const splat = (id: string, by: string, weapon = p(by).a.weapon) => { p(id).shield = 0; sim.hurt(id, 0, 0, 0, 9999, by, weapon); };
  return { sim, s, p, all, fx, put, run, splat, has: (k: Fx["k"]) => fx.some((f) => f.k === k) };
}

test("Last One Standing awards the win to the survivor with the most splats at timeout", () => {
  const g = setup("elimination", ["a", "b", "c", "d", "e"], (c) => { c.modes.elimination.timeLimit = 60; });
  g.sim.single = true;
  let first: string[] = [];
  g.sim.onResult = (r) => { first = r.players.filter((p) => p.place === 1).map((p) => p.id); };
  g.splat("d", "a"); g.splat("e", "a"); g.splat("a", "b");
  g.s.timer = 60 - DT;
  g.run(DT);
  expect(g.s.winner).toBe("b wins the match!");
  expect(first).toEqual(["b"]);
});

describe("Gun Game", () => {
  test("every splat gives the next gun, and the last one wins", () => {
    const g = setup("gungame", ["a", "b"]), guns = ladderOf(g.sim.content);
    expect(guns.length).toBe(g.sim.mode.koTarget);
    for (const [i, gun] of guns.entries()) { expect(g.p("a").kit).toBe(gun); expect(g.p("a").a.weapon).toBe(g.sim.content.kits[gun].primary); expect(g.s.phase).toBe("playing"); g.splat("b", "a"); expect(g.p("a").kos).toBe(i + 1); if (i < guns.length - 1) g.run(1.2); }
    g.run(DT); expect(g.s.phase).toBe("results"); expect(g.s.winner).toContain("a wins");
  });
  test("a dash sets somebody back, and does not give a gun", () => {
    const g = setup("gungame", ["a", "b"]);
    for (let i = 0; i < 3; i++) { g.splat("b", "a"); g.run(1.2); }
    g.splat("a", "b", ""); g.run(1.2);
    expect([g.p("a").kos, g.p("b").kos]).toEqual([2, 0]); expect(g.p("a").kit).toBe(ladderOf(g.sim.content)[2]);
  });
  test("in the lobby everybody has their own class again", () => {
    const g = setup("gungame", ["a", "b"]); g.sim.toLobby(); expect(g.p("a").kit).toBe(""); expect(g.p("a").a.weapon).toBe("marker");
  });
});

test("Sticks and Cans: the can takes all points, the bow does not", () => {
  const g = setup("sticks", ["a", "b"]);
  for (let i = 0; i < 4; i++) { g.splat("b", "a"); g.run(1.2); }
  g.splat("a", "b"); g.run(1.2); expect(g.p("a").kos).toBe(4);
  g.splat("a", "b", "canthrow"); expect(g.p("a").kos).toBe(0); expect(g.fx.find((f) => f.k === "broke")).toMatchObject({ id: "a", by: "b", n: 4 });
});
test("Sticks and Cans: a thrown can really is one", () => {
  const g = setup("sticks", ["a", "b"]);
  g.splat("b", "a"); g.run(1.2); g.put("a", 4, 0); g.put("b", -2, 0, 0, 0); g.run(0.8, { b: { b: true, pitch: 0.05 } });
  expect(g.has("broke")).toBe(true); expect(g.p("a").kos).toBe(0);
});

describe("One Ball Left", () => {
  test("a ball is gone when you miss, and a splat gives one back", () => {
    const g = setup("lastball", ["a", "b", "c"]);
    g.put("a", -5, 0, 0, Math.PI); g.put("b", 5, 5); g.put("c", 5, -5);
    expect(g.p("a").a.ammo).toBe(1); g.run(DT, { a: { a: true } }); g.run(4); expect(g.p("a").a.ammo).toBe(0);
    const shots = g.fx.filter((f) => f.k === "shot").length; g.run(1, { a: { a: true, reload: true } }); expect(g.fx.filter((f) => f.k === "shot").length).toBe(shots);
    g.splat("b", "a"); expect(g.p("a").a.ammo).toBe(1);
  });
  test("three lives, and the last one who has any wins", () => {
    const g = setup("lastball", ["a", "b", "c"]); let result: { id: string; place: number }[] = []; g.sim.onResult = (r) => { result = r.players; };
    for (let i = 0; i < 3; i++) { expect(g.p("b").alive).toBe(true); g.splat("b", "a"); g.run(1.2); }
    expect([g.p("b").alive, g.p("b").lives, g.s.phase]).toEqual([false, 0, "playing"]);
    for (let i = 0; i < 3; i++) { g.splat("c", "a"); g.run(1.2); }
    expect(g.s.winner).toContain("a wins"); expect(result.map((p) => [p.id, p.place])).toEqual([["a", 1], ["c", 2], ["b", 3]]);
  });
});

describe("Infected", () => {
  const five = ["a", "b", "c", "d", "e"];
  test("first nobody can be hurt, then somebody turns, and whoever they get joins them", () => {
    const g = setup("infected", five), after = g.sim.content.goals.main.infectAfter, team = (t: number) => five.filter((id) => g.p(id).team === t);
    expect(team(CLEAN)).toEqual(five); g.run(after - 0.5); expect(team(SICK)).toEqual([]); g.run(1);
    const [first] = team(SICK); expect(team(SICK).length).toBe(1); expect(g.p(first).a.weapon).toBe("roller");
    const [next] = team(CLEAN); g.splat(next, first); g.run(1.2); expect(g.p(next).team).toBe(SICK); expect(g.p(next).a.weapon).toBe("roller");
    // The infected come back as what they are.
    g.splat(first, team(CLEAN)[0]); g.run(1.2); expect(g.p(first).team).toBe(SICK);
    for (const id of team(CLEAN)) { g.splat(id, first); g.run(DT); } expect(g.s.phase).toBe("results"); expect(g.s.winner).toContain("Red");
  });
  test("whoever is clean when time is up wins, and afterwards everybody has their own team back", () => {
    const g = setup("infected", five, (c) => { c.modes.infected.timeLimit = 20; }); g.sim.toLobby(); five.forEach((id, i) => { g.p(id).team = (i % 2) + 1; }); g.sim.startMatch();
    g.run(21); expect(g.s.phase).toBe("results"); expect(g.s.winner).toContain("Blue");
    g.sim.toLobby(); expect(five.map((id) => g.p(id).team)).toEqual([1, 2, 1, 2, 1]);
  });
});

describe("Checkpoints", () => {
  const start = (mode = "checkpoints") => { const g = setup(mode, ["a", "b"]); g.p("a").team = 1; g.p("b").team = 2; return g; };
  test("standing on one paints it, two teams stop each other, and it gives points", () => {
    const g = start(), z = g.s.zones.get("B")!, G = g.sim.content.goals.main; g.put("b", 14, 8); g.put("a", z.x, z.y);
    g.run(G.zoneTake * 0.5); expect(z.take).toBeCloseTo(0.5, 1); g.put("b", z.x + 1, z.y); g.run(1); expect(z.fight).toBe(true); expect(z.take).toBeCloseTo(0.5, 1);
    g.put("b", 14, 8); g.run(G.zoneTake * 0.6); expect(z.team).toBe(1); expect(g.p("a").kos).toBe(G.zonePoints);
    g.put("a", -14, -8); g.run(G.zoneEvery * 2 + 0.5); expect([...g.s.scores]).toEqual([0, 2, 0]);
    // Taking it over goes past nobody first.
    g.put("b", z.x, z.y); g.run(G.zoneTake * 1.1); expect(z.team).toBe(0); g.run(G.zoneTake); expect(z.team).toBe(2);
  });
  test("they lie just as far from both teams on every field", () => {
    for (const [name, level] of Object.entries(defaultContent().levels)) for (const n of [3, 5]) {
      const f = fieldOf(level), spots = zoneSpots(f, n); expect(spots.length, name).toBe(n);
      for (const s of spots) expect(spots.some((o) => Math.hypot(o.x + s.x, f.flip ? o.y - s.y : o.y + s.y) < 0.1), `${name}: ${JSON.stringify(spots)}`).toBe(true);
    }
  });
  test("the hot spot moves, and only gives points to who is there alone", () => {
    const g = start("hotspot"), on = () => [...g.s.zones].filter(([, z]) => z.on).map(([n]) => n), [first] = on(), z = g.s.zones.get(first)!;
    expect(on().length).toBe(1); g.put("a", z.x, z.y); g.put("b", 14, 8); g.run(5.1); expect(g.s.scores[1]).toBe(5); g.put("b", z.x, z.y + 1); g.run(3); expect(g.s.scores[1]).toBe(5);
    g.run(g.sim.content.goals.main.hillMove); expect(on().length).toBe(1); expect(on()).not.toEqual([first]);
  });
});

test("Capture the Flag: take it, lose it, bring it back, and bring it in", () => {
  const g = setup("flags", ["a", "b"]); g.p("a").team = 1; g.p("b").team = 2;
  const own = g.s.flags.get("1")!, their = g.s.flags.get("2")!, home = { x: own.x, y: own.y }, away = { x: their.x, y: their.y };
  const go = (id: string, at: { x: number; y: number }) => { g.put(id, at.x, at.y); g.run(DT * 2); };
  go("b", { x: 0, y: 8 }); go("a", away); expect(their.by).toBe("a");
  go("a", { x: 0, y: 0 }); g.splat("a", "b"); g.run(DT); expect([their.by, their.home]).toEqual(["", false]); expect(their.x).toBeCloseTo(0);
  go("b", { x: 0, y: 0 }); expect(their.home).toBe(true); expect(their.x).toBeCloseTo(away.x);
  // Not while your own flag is gone.
  g.run(1.2); go("a", away); go("b", home); expect([own.by, their.by]).toEqual(["b", "a"]); go("a", home); expect(g.s.scores[1]).toBe(0);
  go("b", { x: 0, y: 8 }); g.splat("b", "a"); g.run(DT); go("a", { x: 0, y: 8 }); expect(own.home).toBe(true); expect(their.by).toBe("a");
  go("a", home); expect(g.s.scores[1]).toBe(1); expect(their.home).toBe(true);
});

test("Splat Confirmed: only a blot that you pick up counts, and a teammate can deny it", () => {
  const g = setup("tags", ["a", "b", "c", "d"]); for (const [id, t] of [["a", 1], ["b", 2], ["c", 2], ["d", 1]] as const) g.p(id).team = t;
  g.put("a", -10, 0); g.put("d", -12, 4); g.put("c", 12, 6); g.put("b", 3, 0); g.splat("b", "a"); g.run(DT); expect(g.s.tags.size).toBe(1); expect(g.s.scores[1]).toBe(0);
  g.put("a", 3, 0); g.run(DT * 2); expect([g.s.scores[1], g.s.tags.size]).toEqual([1, 0]);
  g.put("a", -10, 0); g.put("c", 5, 5); g.splat("c", "a"); g.run(1.3); g.put("b", 5, 5); g.run(DT * 2); expect([g.s.scores[1], g.s.tags.size]).toEqual([1, 0]);
});

describe("Big Battle", () => {
  test("fifty play, the extra bots are gone in the lobby, and people take the place of a bot", () => {
    const g = setup("battle", ["a"]); g.sim.setBots(8); g.sim.setLevel("paintburg"); g.sim.startMatch();
    const teams = () => [1, 2].map((t) => [...g.s.players.values()].filter((p) => p.inGame && p.team === t).length);
    expect(g.s.players.size).toBe(50); expect(teams()).toEqual([25, 25]); expect(new Set([...g.s.players.values()].map((p) => p.name)).size).toBe(50);
    g.sim.addPlayer("late", "late"); g.sim.enter("late"); expect(g.p("late").alive).toBe(true); expect(g.s.players.size).toBe(50); expect(Math.abs(teams()[0] - teams()[1])).toBeLessThanOrEqual(1);
    g.sim.removePlayer("late"); expect(g.s.players.size).toBe(50);
    g.sim.toLobby(); expect(g.s.players.size).toBe(9);
  });
  test("a splat costs a ticket, and so does having fewer checkpoints", () => {
    const g = setup("battle", ["a", "b"], (c) => { c.modes.battle.fill = 0; }); g.p("a").team = 1; g.p("b").team = 2; const all = g.sim.mode.koTarget, G = g.sim.content.goals.main;
    g.put("a", -14, -8); g.put("b", 14, 8); g.splat("b", "a"); expect([...g.s.scores]).toEqual([0, all, all - 1]);
    g.s.zones.get("A")!.team = 1; g.run(G.bleed + 0.1); expect([...g.s.scores]).toEqual([0, all, all - 2]);
    g.s.scores[2] = 0; g.run(DT); expect(g.s.winner).toContain("Red");
  });
});

test("the last bots play every mode to its end on every field that fits", () => {
  const modes = Object.entries(defaultContent().modes).filter(([, m]) => m.goal !== "splats");
  for (const [mode, m] of modes) for (const level of m.level ? [] : ["dock", "terminal"]) {
    const content = defaultContent(), done: string[] = []; content.modes[mode].countdown = 0;
    const sim = new PaintSim({ content, rng: rngFrom(5) }); sim.onResult = (r) => { done.push(mode); expect(r.players.length).toBe(8); expect(Math.min(...r.players.map((p) => p.place))).toBe(1); };
    sim.toLobby(); sim.setMode(mode); sim.setLevel(level); sim.setBots(8); sim.startMatch();
    let points = 0; while (sim.state.phase === "playing" && sim.state.timer < m.timeLimit + m.overtime + 1) { sim.tick(DT); for (const p of sim.state.players.values()) if (!Number.isFinite(p.x + p.y + p.z + p.hp)) throw new Error(`${mode} on ${level}: NaN`); if (scoresByTeam(m)) points = Math.max(points, ...sim.state.scores); }
    expect(sim.state.phase, `${mode} on ${level}`).toBe("results"); expect([...sim.state.players.values()].reduce((n, p) => n + p.falls, 0), `${mode} on ${level}`).toBeGreaterThan(3); if (sim.state.winner !== "Draw") expect(done, `${mode} on ${level}`).toEqual([mode]); if (scoresByTeam(m)) expect(points, `${mode} on ${level}`).toBeGreaterThan(0);
  }
}, 240000);

test("every kit works, and only a brush makes somebody come close", () => {
  const c = defaultContent(); for (const [id, k] of Object.entries(c.kits)) { expect(c.weapons[k.primary], id).toBeTruthy(); expect(styleName(c.weapons[k.primary]) === "melee", id).toBe(["brush", "infected"].includes(id)); }
});
