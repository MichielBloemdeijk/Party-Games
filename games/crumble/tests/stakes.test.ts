import { describe, expect, test } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { store } from "../library.ts";
import { TILE, type Command, type Fx } from "../schema.ts";
import { buildLevel } from "../level.ts";
import { gridOf } from "../grid.ts";
import { Sim } from "../sim.ts";
import { STAR_FALL, doomTimes, isFinale, leaderOf, podium, raceOrder, racePlace, shoved, teamPlaces, warnEdge } from "../stakes.ts";

const DT = 1 / 60, NONE: Command = { mx: 0, my: 0, aim: 0, dist: 5, a: false, b: false, barrier: false, dash: false, reload: false }, content = store.defaultContent(), race = content.modes.korace;

/** A match of KO Race that is running, with two people who stand still in the middle. */
function match(...ids: string[]) {
  const fx: Fx[] = [], sim = new Sim({ emit: (f) => fx.push(f), rng: rngFrom(1) });
  for (const id of ids) { sim.addPlayer(id, id); sim.enter(id); }
  sim.setLevel("disc"); sim.setMode("korace"); if (sim.state.phase === "lobby") sim.startMatch();
  const p = (id: string) => sim.state.players.get(id)!, run = (s: number, cmds: Record<string, Partial<Command>> = {}) => { for (let i = 0; i < Math.round(s * 60); i++) { for (const id of ids) sim.apply(id, { ...NONE, ...cmds[id] }, DT); sim.tick(DT); } };
  while (sim.state.phase !== "playing") run(DT);
  for (const q of sim.state.players.values()) q.shield = 0;
  const put = (id: string, x: number, y: number) => Object.assign(p(id), { x, y, vx: 0, vy: 0, dashT: 0 });
  return { sim, fx, p, run, put };
}
const seen = (fx: Fx[], k: Fx["k"]) => fx.filter((f) => f.k === k).length;
/** `a` hits `b`, who then stands above nothing. */
function knock(g: ReturnType<typeof match>, a: string, b: string): void {
  g.p(b).shield = 0; g.put(b, 0, 0); g.put(a, -1.1, 0); const had = g.p(b).falls;
  for (let i = 0; i < 40 && g.p(b).dmg <= 0 && Math.hypot(g.p(b).vx, g.p(b).vy) < 1; i++) g.run(DT, { [a]: { mx: 1, dash: true, a: true } });
  g.put(b, 60, 60); g.run(0.5); expect(g.p(b).falls).toBe(had + 1);
}

describe("the giant star", () => {
  test("falls where there is floor, and makes whoever takes it a heavy giant for a while", () => {
    const g = match("a", "b"), s = g.sim.state; g.put("a", 4, 0); g.put("b", -4, 0);
    while (s.star === 0) { g.put("a", 4, 0); g.put("b", -4, 0); g.run(DT); }
    expect(s.timer).toBeGreaterThan(race.starEvery * 0.5); expect(seen(g.fx, "star")).toBe(1);
    g.put("a", s.starX, s.starY); g.run(1); expect(g.p("a").giant).toBe(0);
    g.run(STAR_FALL); expect(g.p("a").giant).toBeGreaterThan(0); expect(s.star).toBe(0); expect(seen(g.fx, "giant")).toBe(1);
    g.run(content.world.main.giantTime + 0.1); expect(g.p("a").giant).toBe(0);
  });
  test("bullets do nothing to a giant, whose fists throw everybody around over and crack the floor", () => {
    const g = match("a", "b"); g.put("a", 0, 0); g.put("b", 2, 0); g.p("a").giant = 7;
    g.sim.hurt("a", 1, 0, 1, 10, "b", "gun"); expect(g.p("a").dmg).toBe(0); expect(seen(g.fx, "shrug")).toBe(1); g.sim.hurt("a", 1, 0, 0.1, 10, "b", "blast"); expect(g.p("a").dmg).toBeGreaterThan(0);
    g.run(DT, { a: { a: true } }); expect(g.p("a").slam).toBeGreaterThan(0.3); expect(seen(g.fx, "shot")).toBe(0); expect(g.p("b").dmg).toBe(0);
    g.run(content.world.main.slamWindup + 0.05); expect(g.p("b").dmg).toBeGreaterThan(5); expect(g.p("b").vx).toBeGreaterThan(1); expect(g.sim.tile(g.sim.grid.at(0, 0))).toBe(TILE.CRACKED);
    g.put("a", 0, 0); g.run(content.world.main.slamRest + content.world.main.slamWindup + 1, { a: { a: true } }); expect(g.p("a").fall > 0 || !g.p("a").alive).toBe(true);
  });
  test("a giant walks through walls and rocks, and the star never lands on one", () => {
    const g = match("a", "b"); g.sim.setLevel("stones"); g.sim.startMatch(); while (g.sim.state.phase !== "playing") g.run(DT);
    const o = [...g.sim.state.obstacles.values()].find((q) => q.kind === "rock")!, n = g.sim.state.obstacles.size; g.put("b", 9, 0); g.put("a", o.x - 1.4, o.y); g.p("a").giant = 7; g.run(DT); expect(g.sim.state.obstacles.size).toBeLessThan(n);
    for (let i = 0; i < 12; i++) { const s = g.sim.state; s.star = 0; (g.sim as unknown as { starIn: number }).starIn = 0; g.run(DT); expect(s.star).toBeLessThan(0); for (const q of s.obstacles.values()) expect(Math.hypot(q.x - s.starX, q.y - s.starY)).toBeGreaterThan(q.r + 0.7); }
  });
  test("does not fall when the time is almost up", () => {
    const g = match("a", "b"); g.sim.state.timer = race.timeLimit - 5; g.run(4); expect(seen(g.fx, "star")).toBe(0);
  });
});

describe("the crown and the last seconds", () => {
  test("an exact tie at the bell never rewards joining first", () => {
    const g = match("a", "b"); g.sim.state.timer = race.timeLimit - DT / 2;
    g.run(DT); expect(g.sim.state.winner).toBe("Draw"); expect(g.p("a").wins).toBe(0);
  });
  test("a shared win in Party ranks the player with more falls third", () => {
    const g = match("a", "b", "c"); g.sim.single = true;
    for (const id of ["a", "b", "c"]) Object.assign(g.p(id), { kos: 4, falls: id === "a" ? 5 : 1 });
    const places: Record<string, number> = {};
    g.sim.onResult = (r) => { for (const p of r.players) places[p.id] = p.place; };
    g.sim.state.timer = race.timeLimit - DT / 2; g.run(DT);
    expect(places).toEqual({ a: 3, b: 1, c: 1 });
  });
  test("the live order agrees with the result on points, fewer falls and exact ties", () => {
    const g = match("a", "b", "c", "d");
    for (const [i, id] of ["a", "b", "c", "d"].entries()) Object.assign(g.p(id), { kos: [4, 4, 4, 3][i], falls: [3, 2, 2, 0][i] });
    const ordered = [...g.sim.state.players.values()].sort((a, b) => raceOrder(a.kos, a.falls, b.kos, b.falls));
    expect(ordered.map((p) => p.name)).toEqual(["b", "c", "a", "d"]);
    expect(ordered.map((p) => racePlace(g.sim.state, p))).toEqual([1, 1, 3, 4]);
  });
  test.each(["teamkorace", "teamshootout"])("%s shows teammates in the same place even when one scored more", (mode) => {
    const g = match("a", "b", "c", "d"), s = g.sim.state;
    g.sim.toLobby(); g.sim.setMode(mode);
    for (const id of ["a", "b", "c", "d"]) g.sim.setProfile(id, { team: id === "a" || id === "b" ? 1 : 2 });
    g.sim.startMatch();
    while (s.phase !== "playing") g.run(DT);
    g.p("a").kos = g.p("b").kos = 3; g.p("c").kos = 1; g.p("d").kos = 4;
    s.timer = g.sim.mode.timeLimit; g.run(DT);
    expect(s.winner).toBe("Red team wins the match!");
    expect(teamPlaces(s)).toEqual(new Map([[1, 1], [2, 2]]));
  });
  test("the crown is for whoever is alone in front", () => {
    const g = match("a", "b", "c"), s = g.sim.state; expect(leaderOf(s, race)).toBe("");
    g.p("a").kos = 1; expect(leaderOf(s, race)).toBe(""); g.p("a").kos = 3; expect(leaderOf(s, race)).toBe("a");
    g.p("b").kos = 3; expect(leaderOf(s, race)).toBe(""); expect(leaderOf(s, content.modes.teamkorace)).toBe("");
  });
  test("knocking the crown off counts double, and the last seconds double that", () => {
    const g = match("a", "b"); knock(g, "a", "b"); expect(g.p("a").kos).toBe(1); expect(seen(g.fx, "bonus")).toBe(0);
    g.run(3); g.p("a").kos = 0; g.p("b").kos = 5; knock(g, "a", "b"); expect(g.p("a").kos).toBe(1 + race.crown); expect(g.fx.find((f) => f.k === "bonus")).toMatchObject({ id: "a", of: "b", n: 2, crown: true });
    g.run(3); g.sim.state.timer = race.timeLimit - 10; g.p("a").kos = 0; knock(g, "a", "b"); expect(g.p("a").kos).toBe(2 * (1 + race.crown));
  });
  test("begin on time, and only with a time limit", () => {
    expect(isFinale(race, race.timeLimit - race.finale - 1)).toBe(false); expect(isFinale(race, race.timeLimit - race.finale)).toBe(true); expect(isFinale({ ...race, timeLimit: 0 }, 999)).toBe(false);
  });
});

describe("the podium of a single elimination round", () => {
  function round(mode: string, ...ids: string[]) {
    const g = match(...ids), { sim } = g, reported = new Map<string, number>();
    sim.single = true;
    sim.onResult = (r) => { for (const p of r.players) reported.set(p.id, p.place); };
    sim.setMode(mode);
    while (sim.state.phase !== "playing") g.run(DT);
    const check = (places: number[], winner?: string) => {
      expect(sim.state.phase).toBe("results");
      const finish = podium(sim.state, sim.mode);
      expect(ids.map((id) => reported.get(id))).toEqual(places);
      expect(ids.map((id) => finish.place(g.p(id)))).toEqual(places);
      expect(finish.winner).toBe(winner);
    };
    return { ...g, check };
  }

  test("a ghost with two knockouts finishes behind both survivors at the bell", () => {
    const g = round("lastgun", "a", "b", "c", "d", "e");
    for (const [by, id] of [["a", "b"], ["a", "c"], ["d", "a"]]) {
      g.sim.hurt(id, 1, 0, 0, 0, by, "gun", 200);
      g.run(DT);
    }
    expect(g.p("a").ghost).toBe(true);
    g.sim.state.timer = g.sim.mode.timeLimit - DT / 2;
    g.run(DT);
    g.check([3, 5, 4, 1, 2]);
    g.sim.startMatch();
    expect([...g.sim.state.players.values()].every((p) => p.finalPlace === undefined)).toBe(true);
  });

  test("a winning team shares its place with a knocked out teammate", () => {
    const g = round("elimination", "a", "b", "c", "d");
    g.sim.hurt("b", 1, 0, 0, 0, "a", "gun", 200);
    g.sim.hurt("a", 1, 0, 0, 0, "d", "gun", 200);
    g.run(DT);
    g.sim.hurt("d", 1, 0, 0, 0, "c", "gun", 200);
    g.run(DT);
    g.check([1, 2, 1, 2], "Red team");
  });

  test.each([0, 0.1])("two falls %s seconds apart wait for both rescue windows", (apart) => {
    const g = round("laststanding", "a", "b");
    g.p("a").kos = 2;
    g.put("a", -40, 0); g.run(apart);
    g.put("b", 40, 0); g.run(0.2);
    expect(g.sim.state.phase).toBe("playing");
    g.run(0.4);
    if (apart) g.check([2, 1]);
    else g.check([1, 1], "Draw");
  });
});

describe("the edge", () => {
  test("warns before the edge starts falling even in a small group", () => {
    const g = match("a", "b"), s = g.sim.state;
    expect(s.edge).toBeLessThan(race.crumbleAfter);
    s.timer = s.edge - 4; expect(warnEdge(s)).toBe(false);
    g.run(1); expect(warnEdge(s)).toBe(true);
    expect(warnEdge({ edge: 0, timer: 90 })).toBe(false);
  });
  test("goes ring by ring, and leaves a middle for the last ten seconds, on every level", () => {
    for (const level of Object.values(content.levels)) {
      if (level.grid !== "hex") continue;
      const tiles = gridOf(level).tiles, base = buildLevel(level), doom = doomTimes(race, tiles, base, 14), left = (t: number) => tiles.filter((_, i) => base[i] < TILE.FALLING && doom[i] > t).length, all = left(0);
      expect(left(race.crumbleAfter - 1)).toBe(all); expect(left(race.crumbleAfter + 5)).toBeLessThan(all); expect(left(race.timeLimit - 30)).toBeGreaterThan(20);
      expect(left(race.timeLimit - race.crumbleBy)).toBe(14); expect(left(9999)).toBe(14);
      const last = doomTimes(content.modes.laststanding, tiles, base, 0); expect(Math.max(...tiles.map((_, i) => (base[i] < TILE.FALLING ? last[i] : 0)))).toBeLessThan(56);
    }
  });
  test("does not grow back", () => {
    const g = match("a", "b"); g.sim.state.timer = race.crumbleAfter + 1; for (let i = 0; i < 2; i++) g.run(1); const floor = () => [...g.sim.state.tiles].filter((t) => t === TILE.SOLID).length, before = floor();
    for (let i = 0; i < 20; i++) { g.put("a", 0, 0); g.put("b", 2, 0); g.run(1); } expect(floor()).toBeLessThan(before - 10);
  });
});

describe("a push", () => {
  test("KO Race uses the weapon’s direct-hit multiplier, without changing damage", () => {
    const g = match("a", "b"); g.put("a", 0, 0); g.put("b", 3, 0);
    g.sim.setClass("a", "sniper"); g.run(0.1, { a: { a: true } });
    const w = content.weapons.sniper, hit = g.fx.find((f) => f.k === "hit");
    expect(hit).toMatchObject({ by: "a", id: "b", power: w.knock * w.racePower });
    expect(g.p("b").dmg).toBeCloseTo(w.damage * (1 + content.world.main.fewPeople * 6));
  });
  test("bombs cool down while playing a fighter without bombs", () => {
    const g = match("a", "b"); g.put("a", -5, 0); g.put("b", 6, 3);
    g.run(DT, { a: { b: true } }); expect(seen(g.fx, "throw")).toBe(1);
    g.sim.setClass("a", "sniper"); g.run(1);
    g.sim.setClass("a", "allrounder"); g.run(DT, { a: { b: true } });
    expect(seen(g.fx, "throw")).toBe(1);
    g.sim.setClass("a", "sniper"); g.run(5);
    g.sim.setClass("a", "allrounder"); g.run(DT, { a: { b: true } });
    expect(seen(g.fx, "throw")).toBe(2);
  });
  test("a last-second dash turns towards land even when still steering outwards", () => {
    const g = match("a", "b"); g.put("b", 0, 3); g.put("a", 17.4, 0); g.run(0.39);
    const a = g.p("a"); expect(a.fall).toBeGreaterThan(0.28);
    g.run(DT, { a: { mx: 1, dash: true } });
    expect(a.dashX).toBeLessThan(0); expect(seen(g.fx, "dash")).toBe(1);
    g.run(0.45);
    expect(a.fall).toBe(0); expect(a.falls).toBe(0); expect(a.mx).toBe(0);
    expect(g.sim.solidAt(a.x, a.y)).toBe(true);
    expect(Math.hypot(a.x - 17.4, a.y)).toBeLessThanOrEqual(4.001);
  });
  test("a dash on the ground can still miss, and a spent dash cannot rescue you", () => {
    const g = match("a", "b"); g.put("b", 0, 3); g.put("a", 16, 0);
    g.run(0.3, { a: { mx: 1, dash: true } }); expect(g.p("a").fall).toBeGreaterThan(0);
    g.run(0.5, { a: { mx: -1, dash: true } }); expect(g.p("a").falls).toBe(1);
  });
  test("swapping fighters preserves the magazine share and ability timers", () => {
    const g = match("a", "b"), p = g.p("a");
    p.a.ammo = 6; p.a.cd = 0.1; p.b.cd = 3; p.dashCd = 1; p.barrierCd = 2;
    g.sim.setClass("a", "allrounder"); expect(p.a.ammo).toBe(6);
    g.sim.setClass("a", "sniper"); expect(p.a.ammo).toBe(2);
    g.sim.setClass("a", "gunner");
    expect(p.a.ammo).toBe(30); expect(p.a.cd).toBeCloseTo(0.1);
    expect(p.dashCd).toBe(1); expect(p.barrierCd).toBe(2); expect(p.b.cd).toBe(3);
  });
  test("is a stumble for somebody fresh, and a launch for somebody who took a lot", () => {
    const more = content.world.main.damageToKnock, blaster = content.weapons.blaster.knock;
    expect(blaster * shoved(0, more)).toBeLessThan(0.8); expect(content.weapons.rocket.knock * shoved(60, more)).toBeGreaterThan(3); expect(content.weapons.rocket.knock * shoved(120, more)).toBeGreaterThan(7);
  });
  test("somebody just over the edge dashes back, but not a moment later", () => {
    for (const [wait, back] of [[0.15, true], [0.5, false]] as const) {
      const g = match("a", "b"); g.put("b", 0, 3); const edge = 16; g.put("a", edge + 1.2, 0); g.p("a").aim = Math.PI; g.run(wait); expect(g.p("a").fall).toBeGreaterThan(0);
      g.run(0.5, { a: { mx: -1, dash: true } }); expect(g.p("a").fall === 0 && g.p("a").alive).toBe(back); expect(g.p("a").falls).toBe(back ? 0 : 1);
    }
  });
  test("everybody comes back far from the edge, with some seconds of protection that shooting ends", () => {
    const g = match("a", "b", "c"); g.put("a", 60, 0); g.run(1.95);
    const a = g.p("a"); expect(a.alive).toBe(true); expect(a.fall).toBe(0); expect(Math.hypot(a.x, a.y)).toBeLessThan(16 - 5); expect(a.shield).toBeGreaterThan(1);
    g.sim.hurt("a", 1, 0, 9, 9, "b", "gun"); expect(a.vx).toBe(0); g.run(DT, { a: { a: true } }); expect(a.shield).toBe(0); g.sim.hurt("a", 1, 0, 9, 9, "b", "gun"); expect(a.vx).toBeGreaterThan(1);
  });
});

/** Matches with eight bots. These numbers are how the fight should feel: change the weapons and see here whether it still does. */
describe("the rhythm of a match", () => {
  const LEVELS = Object.entries(content.levels).filter(([, l]) => l.grid === "hex").map(([id]) => id).filter((_, i) => i % 2 === 0); // half of them, because this takes a while
  test("KO Race: people live long enough to care, and somebody flies off all the time", () => {
    const lives: { life: number; dmg: number }[] = []; let seconds = 0;
    for (const [n, level] of LEVELS.entries()) {
      const sim = new Sim({ rng: rngFrom(n + 1) }), was = new Map<string, { out: boolean; since: number; dmg: number }>(); sim.setBots(8); sim.setMode("korace"); sim.setLevel(level); let falls = 0;
      while (sim.state.phase !== "results") {
        sim.tick(DT); const t = sim.state.timer; if (sim.state.phase !== "playing") continue; seconds += DT;
        for (const [id, p] of sim.state.players) {
          const w = was.get(id) ?? { out: false, since: 0, dmg: 0 }, out = !p.alive || p.fall > content.world.main.edgeSave; was.set(id, w);
          if (out && !w.out) { lives.push({ life: t - w.since, dmg: w.dmg }); falls++; } if (!out && w.out) w.since = t; if (!out) w.dmg = p.dmg; w.out = out;
        }
        expect(t).toBeLessThan(race.timeLimit + 0.1);
      }
      expect(falls, level).toBeGreaterThan(25);
      const [first, second] = [...sim.state.players.values()].sort((a, b) => b.kos - a.kos || a.falls - b.falls);
      const tied = first.kos === second.kos && first.falls === second.falls;
      expect(sim.state.winner).toBe(tied ? "Draw" : `${first.name} wins the match!`);
    }
    const life = lives.reduce((a, l) => a + l.life, 0) / lives.length, fresh = lives.filter((l) => l.dmg < 20).length / lives.length, gap = seconds / lives.length;
    console.log(`KO Race with 8: a life lasts ${life.toFixed(1)} s, a knockout every ${gap.toFixed(1)} s, ${(fresh * 100).toFixed(0)}% below 20% damage`);
    expect(life).toBeGreaterThan(12); expect(life).toBeLessThan(24); expect(gap).toBeGreaterThan(2); expect(gap).toBeLessThan(4); expect(fresh).toBeLessThan(0.15);
  }, 120000);
  test("Last One Standing: a round has time to get exciting", () => {
    const ends: number[] = []; for (const [n, level] of LEVELS.entries()) for (const people of [4, 8]) { const sim = new Sim({ rng: rngFrom(n + 20) }); sim.setBots(people); sim.setMode("laststanding"); sim.setLevel(level); let t = 0; while (sim.state.phase !== "results" && t < 90) { sim.tick(DT); t += DT; } ends.push(t - 3); }
    const mean = ends.reduce((a, b) => a + b, 0) / ends.length; console.log(`Last One Standing: a round lasts ${mean.toFixed(0)} s, from ${Math.min(...ends).toFixed(0)} to ${Math.max(...ends).toFixed(0)}`); expect(mean).toBeGreaterThan(28); expect(Math.max(...ends)).toBeLessThan(60);
  }, 120000);
});
