import { tacticsOf } from "../tactics.ts";
import arena from "../arena.ts";
import { describe, expect, test } from "vitest";
import { store } from "../library.ts";
import { TILES, tileAt } from "../../../core/shared/hex.ts";
import { buildLevel, buildObstacles } from "../level.ts";
import { Barrier, TILE, type Command, type Fx } from "../schema.ts";
import { Sim } from "../sim.ts";
import { rngFrom } from "../../../core/shared/random.ts";

const { applyOp, defaultContent, diffContent, loadContent } = store;
const DT = 1 / 60;
const NONE: Command = { mx: 0, my: 0, aim: 0, dist: 5, a: false, b: false, barrier: false, dash: false, reload: false };

test("the TV leaves a match behind walls quiet even near its finish", () => {
  const sim = new Sim({ rng: rngFrom(1) });
  sim.setMode("shootout");
  sim.state.timer = sim.mode.timeLimit - 1;
  expect(sim.tvCue()).toBe("quiet");
  sim.setMode("korace");
  expect(sim.tvCue()).toBeUndefined();
});

function setup(...ids: string[]) {
  const fx: Fx[] = [];
  const sim = new Sim({ emit: (f) => fx.push(f), rng: rngFrom(1) });
  sim.setMode("practice");
  ids.forEach((id) => { sim.addPlayer(id, id); sim.enter(id); });
  const run = (seconds: number, cmds: Record<string, Partial<Command>> = {}) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      for (const id of ids) sim.apply(id, { ...NONE, ...cmds[id] }, DT);
      sim.tick(DT);
    }
  };
  const p = (id: string) => sim.state.players.get(id)!;
  const put = (id: string, x: number, y: number) => Object.assign(p(id), { x, y, vx: 0, vy: 0, mx: 0, my: 0 });
  const wall = (x: number, y: number, a = 0) => {
    const b = new Barrier();
    Object.assign(b, { x, y, a, len: 3, hp: 15, maxHp: 15, life: 8, owner: "a" });
    sim.state.barriers.set("test", b);
  };
  return { sim, fx, run, p, put, wall };
}

describe("arena", () => {
  test("every tile centre maps back to its tile", () => TILES.forEach((t, i) => expect(tileAt(t.x, t.y)).toBe(i)));
  test("every built-in level has floor", () => {
    for (const l of Object.values(defaultContent().levels)) expect(buildLevel(l).filter((s) => s !== TILE.GONE).length).toBeGreaterThan(30);
  });
});

describe("movement", () => {
  test("walks at class speed", () => {
    const g = setup("a"); g.put("a", -5, 0); g.run(1, { a: { mx: 1 } });
    expect(g.p("a").x).toBeGreaterThan(0.4); expect(g.p("a").x).toBeLessThanOrEqual(1.01);
  });
  test("a dash covers speed times duration", () => {
    const g = setup("a"); g.put("a", 0, 0);
    g.run(DT, { a: { mx: 1, dash: true } });
    while (g.p("a").dashT > 0) g.run(DT, { a: { mx: 1 } });
    expect(g.p("a").x).toBeCloseTo(4, 1);
  });
  test("a dash crosses one missing tile, walking does not", () => {
    for (const dash of [true, false]) {
      const g = setup("a"); g.put("a", -1.5, 0); g.sim.state.tiles[tileAt(0, 0)] = TILE.GONE;
      g.run(0.5, { a: { mx: 1, dash } });
      expect(g.p("a").fall > 0).toBe(!dash);
    }
  });
  test("a dash breaks a barrier and stops there", () => {
    const g = setup("a"); g.put("a", 0, 0); g.wall(2, 0);
    g.run(0.1, { a: { mx: 1, dash: true } });
    expect(g.sim.state.barriers.size).toBe(0); expect(g.p("a").x).toBeLessThan(1.5);
  });
});

describe("combat", () => {
  test("knockback distance matches the setting and grows with damage", () => {
    const g = setup("a"); g.put("a", 0, 0);
    g.sim.hurt("a", 1, 0, 3, 0, "", "gun"); g.run(3);
    expect(g.p("a").x).toBeCloseTo(3, 1);
    g.put("a", 0, 0); g.p("a").dmg = 100; g.sim.hurt("a", 1, 0, 3, 0, "", "gun"); g.run(3);
    expect(g.p("a").x).toBeCloseTo(3 * (1 + g.sim.rules.damageToKnock), 1);
  });
  test("barriers stop bullets", () => {
    const g = setup("a", "b"); g.put("a", -4, 0); g.put("b", 4, 0); g.wall(0, 0);
    g.run(0.5, { a: { a: true } });
    expect(g.p("b").dmg).toBe(0); expect(g.sim.state.barriers.get("test")!.hp).toBeLessThan(15);
  });
  test("the sniper shoots through barriers", () => {
    const g = setup("a", "b"); g.sim.setClass("a", "sniper"); g.put("a", -4, 0); g.put("b", 4, 0); g.wall(0, 0);
    g.run(0.3, { a: { a: true } });
    expect(g.p("b").dmg).toBeGreaterThan(0);
  });
  test("a bomb drops its tile, cracks the ring around it and pushes players", () => {
    const g = setup("a", "b"); g.put("a", -6, 0); g.put("b", 1.5, 0);
    g.run(1.1, { a: { b: true, dist: 6 } });
    const c = tileAt(0, 0);
    expect(g.sim.state.tiles[c]).toBe(TILE.FALLING);
    for (const n of TILES[c].neighbors) expect(g.sim.state.tiles[n]).toBe(TILE.CRACKED);
    expect(g.p("b").dmg).toBeGreaterThan(7);
    g.run(0.6); expect(g.sim.state.tiles[c]).toBe(TILE.GONE);
  });
  test("a barrier absorbs a bomb and shields the player and floor behind it", () => {
    const g = setup("a", "b"); g.put("a", -6, 0); g.put("b", 2, 0); g.wall(0.8, 0);
    g.run(1.1, { a: { b: true, dist: 6 } });
    expect(g.p("b").dmg).toBe(0); expect(g.sim.state.barriers.size).toBe(0);
    expect(g.sim.state.tiles[tileAt(2, 0)]).toBe(TILE.SOLID);
    expect(g.sim.state.tiles[tileAt(-2, 0)]).toBe(TILE.CRACKED);
  });
  test("pushing somebody off scores a knockout and they respawn in practice", () => {
    const g = setup("a", "b"); g.put("a", 0, 0); g.put("b", 14, 0);
    g.sim.hurt("b", 1, 0, 8, 0, "a", "gun"); g.run(0.8);
    expect(g.p("a").kos).toBe(1);
    g.run(1.5); expect(g.p("b").alive).toBe(true); expect(g.p("b").fall).toBe(0);
  });
});

describe("rounds", () => {
  test("last one standing wins, and the next round starts", () => {
    const g = setup("a", "b"); g.sim.setMode("laststanding");
    expect(g.sim.state.phase).toBe("countdown"); g.run(4.5); expect(g.sim.state.phase).toBe("playing");
    g.put("a", 0, 3); g.put("b", 17.2, 0); g.run(0.15);
    expect(g.p("b").fall).toBeGreaterThan(0); expect(g.sim.state.phase).toBe("playing");
    g.run(0.5, { b: { mx: -1, dash: true } });
    expect(g.p("b").fall).toBe(0); expect(g.p("b").falls).toBe(0); expect(g.sim.state.phase).toBe("playing");
    g.put("b", 60, 0); g.run(0.5);
    expect(g.p("b").falls).toBe(1);
    expect(g.sim.state.phase).toBe("results"); expect(g.p("a").wins).toBe(1);
    g.run(3.1); expect(g.sim.state.phase).toBe("countdown"); expect(g.p("b").alive).toBe(true);
  });
  test("KO race ends when the time is up, with a winner", () => {
    const sim = new Sim({ rng: rngFrom(5) });
    sim.setBots(6); sim.setMode("korace");
    let t = 0;
    while (sim.state.phase !== "results" && t < 200) { sim.tick(DT); t += DT; }
    const top = Math.max(...[...sim.state.players.values()].map((p) => p.kos));
    console.log(`KO race: ${t.toFixed(0)}s, top score ${top}`);
    expect(sim.state.phase).toBe("results"); expect(t).toBeCloseTo(sim.mode.countdown + sim.mode.timeLimit, 0); expect(sim.state.winner).toMatch(/wins the match/);
  });
  test("every level and class survives bot matches with sane numbers", () => {
    for (const level of Object.keys(defaultContent().levels)) {
      const sim = new Sim({ rng: rngFrom(3) });
      sim.setBots(6); sim.setLevel(level); sim.setMode("laststanding");
      let rounds = 0, prev = "";
      for (let i = 0; i < 60 * 240; i++) {
        sim.tick(DT);
        if (sim.state.phase === "lobby") sim.startMatch();
        if (sim.state.phase === "results" && prev !== "results") rounds++;
        prev = sim.state.phase;
        for (const p of sim.state.players.values()) if (!Number.isFinite(p.x + p.y + p.vx + p.dmg)) throw new Error("NaN");
      }
      console.log(`${level}: ${rounds} rounds in 240s`);
      expect(rounds).toBeGreaterThan(1);
    }
  }, 120000);
});

describe("lobby and teams", () => {
  test("a match starts from the lobby, and returns there with the winner shown", () => {
    const g = setup("a", "b"); g.sim.toLobby(); g.sim.setMode("laststanding"); g.sim.setLevel("donut");
    expect(g.sim.state.phase).toBe("lobby");
    g.put("a", 0, 7); const x = g.p("a").x; g.run(0.5, { a: { mx: 1, a: true } }); expect(g.p("a").x).toBe(x);
    g.sim.startMatch();
    for (let i = 0; i < 3; i++) { g.run(4.5); g.put("b", 60, 0); g.run(0.5); expect(g.sim.state.phase).toBe("results"); if (i < 2) g.run(3); }
    g.run(6.2);
    expect(g.sim.state.phase).toBe("lobby"); expect(g.sim.state.winner).toBe("a wins the match!"); expect(g.p("b").alive).toBe(true);
  });
  test("the first match after the lobby gives time to choose a fighter and to look, once", () => {
    const g = setup("a", "b"); g.sim.toLobby(); g.sim.setMode("korace"); g.run(1.5); g.sim.startMatch(); const m = g.sim.mode, s = g.sim.state;
    expect(s.timer).toBeCloseTo(m.countdown + m.introTime + m.pickTime); g.run(1); expect(s.timer).toBeGreaterThan(m.countdown + m.introTime);
    // It goes on as soon as everybody is ready.
    g.sim.setProfile("a", { ready: true }); g.run(0.1); expect(s.timer).toBeGreaterThan(m.countdown + m.introTime); g.sim.setProfile("b", { ready: true }); g.run(0.1); expect(s.timer).toBeLessThanOrEqual(m.countdown + m.introTime); expect(s.timer).toBeGreaterThan(m.countdown);
    g.sim.toLobby(); g.run(1.5); g.sim.startMatch(); expect(s.timer).toBeCloseTo(m.countdown);
    // Somebody new gets it too, in a later match. It does not wait for people who know it.
    g.sim.toLobby(); g.sim.addPlayer("c", "c"); g.run(1.5); g.sim.startMatch(); expect(s.timer).toBeCloseTo(m.countdown + m.introTime + m.pickTime);
    expect([g.p("a").ready, g.p("c").ready]).toEqual([true, false]); g.sim.setProfile("c", { ready: true }); g.run(0.1); expect(s.timer).toBeLessThanOrEqual(m.countdown + m.introTime);
    g.sim.toLobby(); g.run(1.5); g.sim.startMatch(); expect(s.timer).toBeCloseTo(m.countdown);
    // A round of the big game has no lobby, and starts at once.
    const r = setup("a", "b"); r.sim.toLobby(); r.run(1.5); r.sim.single = true; r.sim.startMatch(); expect(r.sim.state.timer).toBeCloseTo(r.sim.mode.countdown);
  });

  test("a late joiner waits in the menu and doesn't affect the round", () => {
    const g = setup("a", "b"); g.sim.setMode("laststanding"); g.run(4.5);
    const c = g.sim.addPlayer("c", "c"); g.run(1);
    expect(c.inGame).toBe(false); expect(c.alive).toBe(false); expect(g.sim.state.phase).toBe("playing");
    g.sim.enter("c"); expect(c.alive).toBe(false);
    g.put("b", 60, 0); g.run(0.5); expect(g.p("a").wins).toBe(1); g.run(3.1); expect(c.alive).toBe(true);
  });
  test("teammates can't hurt each other unless the mode allows it", () => {
    const g = setup("a", "b", "c", "d"); g.sim.toLobby(); g.sim.setMode("teamstanding");
    for (const [id, team] of [["a", 1], ["b", 1], ["c", 2], ["d", 2]] as const) g.sim.setProfile(id, { team });
    g.sim.startMatch(); g.run(6.1);
    g.sim.hurt("b", 1, 0, 1, 10, "a", "gun"); expect(g.p("b").dmg).toBe(0);
    g.sim.hurt("c", 1, 0, 1, 10, "a", "gun"); expect(g.p("c").dmg).toBe(10);
    g.sim.content.modes.teamstanding.friendlyFire = true;
    g.sim.hurt("b", 1, 0, 1, 10, "a", "gun"); expect(g.p("b").dmg).toBe(10);
    g.put("c", 60, 0); g.run(0.5); expect(g.sim.state.phase).toBe("playing");
    g.put("d", 60, 0); g.run(0.5);
    expect(g.sim.state.winner).toBe("Red team wins the round"); expect(g.sim.state.teamWins[1]).toBe(1);
  });
  test("bots even out the teams and give up their colour", () => {
    const g = setup("a", "b"); g.sim.toLobby(); g.sim.setMode("teamstanding"); g.sim.setBots(4);
    g.sim.setProfile("a", { team: 1 }); g.sim.setProfile("b", { team: 1 });
    const teams = [...g.sim.state.players.values()].map((p) => p.team);
    expect(teams.filter((t) => t === 1).length).toBe(3);
    const bot = [...g.sim.state.players.values()].find((p) => p.bot)!, taken = bot.color;
    g.sim.setProfile("a", { color: g.p("b").color }); expect(g.p("a").color).not.toBe(g.p("b").color);
    g.sim.setProfile("a", { color: taken }); expect(g.p("a").color).toBe(taken); expect(bot.color).not.toBe(taken);
  });
  test("a team KO race finishes", () => {
    const sim = new Sim({ rng: rngFrom(5) }); sim.setBots(6); sim.setMode("teamkorace");
    for (let t = 0; sim.state.phase !== "results" && t < 260; t += DT) sim.tick(DT);
    expect(sim.state.winner).toMatch(/team wins|Draw/);
  });
});

describe("live content", () => {
  test("a duplicated weapon can be edited, given to a class and fired", () => {
    const g = setup("a", "b"), c = g.sim.content;
    expect(applyOp(c, { op: "clone", group: "weapons", id: "blaster", newId: "cannon", name: "Cannon" })).toBeNull();
    applyOp(c, { op: "set", group: "weapons", id: "cannon", key: "damage", value: 50 });
    applyOp(c, { op: "set", group: "classes", id: "allrounder", key: "primary", value: "cannon" });
    g.put("a", -3, 0); g.put("b", 3, 0); g.run(0.3, { a: { a: true } });
    expect(g.p("b").dmg).toBeGreaterThanOrEqual(50); expect(c.weapons.blaster.damage).toBe(defaultContent().weapons.blaster.damage);
    expect(applyOp(c, { op: "delete", group: "weapons", id: "cannon" })).toMatch(/Still used/);
  });
  test("bad edits are refused or clamped", () => {
    const c = defaultContent();
    for (const op of [
      { op: "set", group: "__proto__", id: "x", key: "y", value: 1 }, { op: "set", group: "world", id: "main", key: "constructor", value: 1 },
      { op: "set", group: "world", id: "main", key: "knockScale", value: NaN }, { op: "set", group: "classes", id: "gunner", key: "primary", value: "nope" },
      { op: "clone", group: "weapons", id: "bomb", newId: "__proto__", name: "x" }, { op: "delete", group: "weapons", id: "bomb" }, null,
    ]) expect(applyOp(c, op as never)).toBeTypeOf("string");
    applyOp(c, { op: "set", group: "world", id: "main", key: "knockScale", value: 1e9 });
    expect(c.world.main.knockScale).toBe(5);
  });
  test("saving keeps only changes and loads them back", () => {
    const c = defaultContent(); expect(diffContent(c)).toEqual({});
    applyOp(c, { op: "clone", group: "weapons", id: "bomb", newId: "nuke", name: "Nuke" });
    applyOp(c, { op: "set", group: "classes", id: "gunner", key: "secondary", value: "nuke" });
    expect(loadContent(JSON.parse(JSON.stringify(diffContent(c))))).toEqual(c);
    expect(loadContent({ weapons: { bomb: { damage: "x", gone: 1 } }, junk: 1 })).toEqual(defaultContent());
  });
});

describe("ghosts", () => {
  const haunted = () => {
    const g = setup("a", "b", "c");
    g.sim.setMode(Object.entries(g.sim.content.modes).find(([, m]) => m.winBy === "last" && !m.respawn && !m.teams)![0]);
    while (g.sim.state.phase !== "playing") g.run(DT);
    g.put("b", 0, 0); g.put("c", -6, 0);
    Object.assign(g.p("a"), { x: 99, y: 0 });
    g.run(2);
    g.put("b", 0, 0);
    return g;
  };
  test("being knocked out makes you a ghost until the next round", () => {
    const g = haunted();
    expect(g.p("a")).toMatchObject({ alive: false, ghost: true, fall: 0 });
    expect(g.sim.state.phase).toBe("playing");
    // Above the floor, and not where they fell.
    expect(g.sim.solidAt(g.p("a").x, g.p("a").y)).toBe(true); expect(g.p("a").x).toBeGreaterThan(3);
    g.sim.startMatch();
    expect(g.p("a")).toMatchObject({ alive: true, ghost: false });
  });
  test("a boo pushes without damage, and not again right away", () => {
    const g = haunted();
    Object.assign(g.p("a"), { x: -1, y: 0, dashCd: 0 });
    g.run(1, { a: { a: true } });
    expect(g.p("b").x).toBeGreaterThan(0.7); expect(g.p("b").x).toBeLessThan(1.2);
    expect(g.p("b").dmg).toBe(0);
    expect(g.fx.filter((f) => f.k === "boo")).toHaveLength(1);
    const x = g.p("b").x;
    g.p("a").dashCd = 0; g.p("a").x = x - 1;
    g.run(0.3, { a: { a: true } });
    expect(g.p("b").x).toBeCloseTo(x, 1);
  });
  test("ghosts float over holes and through walls, and cannot be hit", () => {
    const g = haunted();
    let edge = 0; while (g.sim.solidAt(edge, 0)) edge += 0.1;
    Object.assign(g.p("a"), { x: edge - 1, y: 0 });
    g.run(3, { a: { mx: 1 } });
    // Over the edge, but not so far that you no longer see the floor.
    const leash = g.sim.content.world.main.ghostLeash; expect(g.p("a").x).toBeGreaterThan(edge + leash - 1.5); expect(g.p("a").x).toBeLessThanOrEqual(edge + leash + 0.1);
    expect(g.p("a").ghost).toBe(true);
    g.sim.hurt("a", 1, 0, 5, 5, "b", "gun");
    expect(g.p("a").vx).toBe(0);
  });
  test("no ghosts when you respawn, or when switched off", () => {
    const g = setup("a", "b");
    Object.assign(g.p("a"), { x: 99 }); g.run(1.2);
    expect(g.p("a").ghost).toBe(false);
    const h = haunted();
    h.sim.content.world.main.ghosts = false; h.run(DT);
    expect(h.p("a").ghost).toBe(false);
  });
});

describe("obstacles", () => {
  const at = (kind: string, x = 2) => {
    const g = setup("a", "b");
    g.put("a", -2, 0); g.put("b", -8, 0);
    (g.sim as any).addObstacle(tileAt(x, 0), kind);
    (g.sim as any).places.set(tileAt(x, 0), { kind, gone: 0 });
    const count = () => g.sim.state.obstacles.size;
    const bomb = (tx: number, ty = 0) => { g.sim.explode(tx, ty, g.sim.content.weapons.bomb, "a"); };
    return { ...g, count, bomb };
  };
  test("maps place them by letter, and every built-in map with letters has some", () => {
    const c = defaultContent(), kinds = new Set<string>();
    for (const l of Object.values(c.levels)) {
      const found = buildObstacles(l, c.obstacles), tiles = buildLevel(l);
      for (const [i, k] of found) { kinds.add(k); expect(tiles[i]).toBe(TILE.SOLID); }
      if (l.randomObstacles) continue;
      if (/[A-Z]/.test(l.map)) expect(found.size).toBeGreaterThan(5); else expect(found.size).toBe(0);
    }
    expect([...kinds].sort()).toEqual(Object.keys(c.obstacles).sort());
    expect(buildObstacles({ ...c.levels.disc, randomObstacles: 0.2 }, c.obstacles).size).toBeGreaterThan(15);
  });
  test("they stop walking, dashing and shots", () => {
    const g = at("crate"); g.run(2, { a: { mx: 1 } });
    expect(g.p("a").x).toBeCloseTo(2 - 0.88 - 0.5, 1);
    g.run(0.3, { a: { mx: 1, dash: true } }); expect(g.p("a").x).toBeLessThan(0.7); expect(g.count()).toBe(1);
    g.put("a", -2, 0); g.put("b", 5, 0); g.run(2, { a: { a: true } });
    expect(g.p("b").dmg).toBe(0); expect(g.count()).toBe(1);
  });
  test("each side of a desk loses one monitor, keeps blocking shots and resets on regrowth", () => {
    const g = at("desk"), desk = [...g.sim.state.obstacles.values()][0];
    g.put("b", 6, 0);
    g.run(0.7, { a: { a: true } });
    expect(desk.chipped).toBe(1); expect(desk.hp).toBe(1); expect(g.p("b").dmg).toBe(0);
    g.run(0.5, { b: { a: true, aim: Math.PI } });
    expect(desk.chipped).toBe(3); expect(desk.hp).toBe(1);
    g.bomb(0.9); expect(g.fx.find((e) => e.k === "smash")).toMatchObject({ kind: "desk", chipped: 3 });
    g.run(10.2 + g.sim.mode.tileRegrow);
    expect([...g.sim.state.obstacles.values()][0]?.chipped).toBe(0);
  });
  test("a dash and an exposed blast strip opposite fittings from a pillar", () => {
    const g = at("pillar"), pillar = [...g.sim.state.obstacles.values()][0];
    g.run(0.35, { a: { dash: true, mx: 1 } });
    expect(pillar.chipped).toBe(1);
    g.bomb(3.2); expect(pillar.chipped).toBe(3); expect(pillar.hp).toBe(1);
  });
  test("a rock turned almost halfway around loses its right stone to a blast from the left", () => {
    const g = at("rock", 4);
    g.bomb(2.9);
    expect([...g.sim.state.obstacles.values()][0]).toMatchObject({ chipped: 2, hp: 0.5 });
  });
  test("a crate shields fittings behind it too", () => {
    const g = at("crate"); (g.sim as any).addObstacle(tileAt(4, 0), "pillar");
    g.bomb(0.9);
    expect([...g.sim.state.obstacles.values()][0]).toMatchObject({ kind: "pillar", chipped: 0, hp: 1 });
  });
  test("everyone can shoot over a hedge", () => {
    const g = at("hedge"); g.put("b", 5, 0); g.run(1, { a: { a: true } });
    expect(g.p("b").dmg).toBeGreaterThan(0);
    expect([...g.sim.state.obstacles.values()][0].chipped).toBe(0);
  });
  test("bombs break a crate at once, a rock in two and a pillar never", () => {
    for (const [kind, bombs] of [["crate", 1], ["rock", 2], ["pillar", 0]] as const) {
      const g = at(kind);
      for (let i = 1; i <= 3; i++) { if (g.count()) g.bomb(0.5); expect(g.count(), `${kind} ${i}`).toBe(bombs && i >= bombs ? 0 : 1); }
    }
  });
  test("how to break them can be changed while playing", () => {
    const g = at("crate"), set = (key: string, value: number) => { expect(applyOp(g.sim.content, { op: "set", group: "obstacles", id: "crate", key, value })).toBeNull(); g.sim.contentChanged(); };
    set("bombsToBreak", 0); g.bomb(0.5); expect(g.count()).toBe(1);
    set("shotsToBreak", 2); g.run(1, { a: { a: true } }); expect(g.count()).toBe(0);
  });
  test("a thrown bomb breaks the crate it is aimed at, and high throws pass over", () => {
    const g = at("crate", 4); g.run(DT, { a: { b: true, dist: 6 } }); g.run(2); expect(g.count()).toBe(0);
    const h = at("crate", 2); h.put("a", -3, 0); h.run(DT, { a: { b: true, dist: 10 } }); h.run(0.6);
    expect([...h.sim.state.bombs.values()][0].x).toBeGreaterThan(5);
  });
  test("a crate shields what is behind it", () => {
    const g = at("crate"); g.put("b", 3.4, 0); g.bomb(0.9); expect(g.p("b").dmg).toBe(0); expect(g.count()).toBe(0);
  });
  test("barrels explode, and set off their neighbours", () => {
    const g = at("barrel"); (g.sim as any).addObstacle(tileAt(4, 0), "barrel"); g.put("b", 5.5, 0);
    g.bomb(0.5); g.run(1); expect(g.count()).toBe(0); expect(g.p("b").dmg).toBeGreaterThan(5);
    expect(g.fx.filter((f) => f.k === "boom")).toHaveLength(3);
  });
  test("they fall with their tile, and return in modes that say so", () => {
    const g = at("crate"); g.sim.setTile(tileAt(2, 0), TILE.GONE); g.run(DT); expect(g.count()).toBe(0);
    g.run(5); expect(g.count()).toBe(0); g.run(6 + g.sim.mode.tileRegrow); expect(g.count()).toBe(1);
  });
  test("nobody starts inside one", () => {
    const sim = new Sim({ rng: rngFrom(3) }); sim.setBots(8); sim.setLevel("warehouse");
    for (const p of sim.state.players.values()) for (const o of sim.state.obstacles.values()) expect(Math.hypot(p.x - o.x, p.y - o.y)).toBeGreaterThan(o.r + 0.5);
  });
});

describe("arena", () => {
  test("bots get the class and skill that the match asks for, and better ones win more", () => {
    const content = defaultContent();
    let won = 0;
    for (let seed = 1; seed <= 30; seed++) won += arena.play(content, { fighters: [{ class: "sniper", skill: "hard", style: "rush" }, { class: "sniper", skill: "easy", style: "rush" }], level: "disc", mode: "laststanding", seed }).place[0] === 1 ? 1 : 0;
    expect(won).toBeGreaterThan(18);
  }, 30000);
});

describe("bot tactics", () => {
  const c = defaultContent(), of = (id: string) => tacticsOf(c, c.classes[id]);
  test("follow from the weapons and the dash of a class", () => {
    expect(of("brawler").range).toBeLessThan(3.5); expect(of("sniper").range).toBeGreaterThan(6);
    expect(of("brawler").ram).toBeGreaterThan(of("allrounder").ram * 1.5);
    expect(of("demolisher").blast).toBeGreaterThan(c.weapons.rocket.blastRadius); expect(of("gunner").blast).toBe(0);
    expect(of("sniper").bunker).toBe(true); expect(of("gunner").shy).toBe(false);
    for (const id of Object.keys(c.classes)) { const t = of(id); expect(t.reach).toBeGreaterThanOrEqual(t.range); expect(t.range).toBeGreaterThanOrEqual(2); }
  });
  test("every kind of class gains from skill", () => {
    const wins = (cls: string) => Array.from({ length: 24 }, (_, n) => arena.play(c, { fighters: [{ class: cls, skill: "hard", style: "middle" }, { class: cls, skill: "easy", style: "middle" }], level: "garden", mode: "laststanding", seed: n + 1 }).place[0] === 1 ? 1 : 0).reduce<number>((a, b) => a + b, 0);
    expect(wins("demolisher")).toBeGreaterThan(12); expect(wins("brawler")).toBeGreaterThan(14);
  }, 60000);
});
