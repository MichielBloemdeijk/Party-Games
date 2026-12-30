import { expect, test } from "vitest";
import { defaultContent } from "../library.ts";
import { IDLE, type Fx } from "../schema.ts";
import { PaintSim } from "../sim.ts";
import { SKIP, type Content } from "../spec.ts";
import { rngFrom } from "../../../core/shared/random.ts";

const DT = 1 / 60;
/** A round that has just begun. With `harmless`, paint does nothing, so nobody goes out by themselves. */
function setup(ids: string[], o: { mode?: string; bots?: number; harmless?: boolean; tune?: (c: Content) => void; single?: boolean } = {}) {
  const shown: Fx[] = [], noted: Fx[] = [], content = defaultContent();
  if (o.harmless) content.world.main.damageScale = 0;
  o.tune?.(content);
  const sim = new PaintSim({ content, emit: (f) => shown.push(f), note: (f) => noted.push(f), rng: rngFrom(4) }), s = sim.state;
  for (const id of ids) sim.addPlayer(id, id);
  sim.setBots(o.bots ?? 5);
  sim.toLobby();
  sim.setMode(o.mode ?? "elimination");
  sim.single = !!o.single;
  sim.startMatch();
  while (s.phase !== "playing") sim.tick(DT);
  const p = (id: string) => s.players.get(id)!, press = (id: string) => sim.apply(id, { ...IDLE, skip: true }, DT);
  const out = (...who: string[]) => { for (const id of who) p(id).alive = false; sim.tick(DT); };
  /** Ticks until the round is over. */
  const finish = (most = 5000) => { let n = 0; while (s.phase === "playing" && n < most) { sim.tick(DT); n++; } return n; };
  return { sim, s, p, press, out, finish, shown, noted };
}

test("the bots play the rest quickly, and then the next round starts", () => {
  const g = setup(["ann"]);
  g.press("ann"); g.sim.tick(DT); expect(g.s.skip).toBe("");
  g.out("ann"); expect(g.s.skip).toBe("can");
  const from = g.s.timer;
  g.press("ann"); g.shown.length = g.noted.length = 0;
  const ticks = g.finish(), took = g.s.timer;
  expect(g.s.phase).toBe("results"); expect(g.s.skip).toBe("");
  expect(ticks).toBeLessThanOrEqual((150 * 60) / SKIP.speed + 1); expect(took).toBeGreaterThan(0); expect(from).toBeLessThan(1);
  // One bot is left and has won, by really splatting the others.
  const left = [...g.s.players.values()].filter((p) => p.alive);
  expect(left.length).toBe(1); expect(left[0].bot).toBe(true); expect(g.s.winner).toContain(left[0].name);
  // It counts, but nobody sees it all at once.
  expect(g.noted.filter((f) => f.k === "out").length).toBeGreaterThan(2); expect(g.shown).toEqual([]);
  while (g.s.phase !== "playing") g.sim.tick(DT);
  expect(g.p("ann").alive).toBe(true); expect(g.s.skip).toBe("");
  const now = g.s.timer; g.sim.tick(DT); expect(g.s.timer - now).toBeCloseTo(DT, 3);
});

test("it ends the way it would have ended without skipping", () => {
  const [slow, fast] = [setup(["ann"]), setup(["ann"])];
  for (const g of [slow, fast]) g.out("ann");
  fast.press("ann");
  slow.finish(20000); fast.finish();
  expect([fast.s.winner, fast.s.timer]).toEqual([slow.s.winner, slow.s.timer]);
});

test("not while a person is still in it, and anybody who is out may press", () => {
  const g = setup(["ann", "bob"], { harmless: true });
  g.out("ann"); g.press("ann"); g.sim.tick(DT); expect(g.s.skip).toBe("");
  g.out("bob"); expect(g.s.skip).toBe("can");
  g.press("bob"); expect(g.s.skip).toBe("on");
  // Pressing it again changes nothing.
  g.sim.tick(DT); const before = g.s.timer; g.press("ann"); g.press("bob"); g.sim.tick(DT);
  expect(g.s.timer - before).toBeCloseTo(SKIP.speed * DT, 2);
  // Somebody plays again, for whatever reason: back to normal at once.
  g.sim.spawn("bob"); g.sim.tick(DT); expect(g.s.skip).toBe("");
});

test("whoever went to the menu or is gone does not count, and can't press", () => {
  const g = setup(["ann", "bob", "cat"], { harmless: true });
  g.out("ann"); expect(g.s.skip).toBe("");
  g.sim.leaveMatch("bob"); g.sim.tick(DT); expect(g.s.skip).toBe("");
  g.sim.removePlayer("cat"); g.sim.tick(DT); expect(g.s.skip).toBe("can");
  g.press("bob"); g.press("cat"); expect(g.s.skip).toBe("can");
  const bot = [...g.s.players].find(([, p]) => p.bot)![0]; g.press(bot); expect(g.s.skip).toBe("can");
  g.sim.leaveMatch("ann"); g.sim.tick(DT); expect(g.s.skip).toBe("");
});

test("not where you come back by yourself, in the lobby, or in a round for another game", () => {
  for (const mode of ["practice", "splatrace", "realistic"]) { const g = setup(["ann"], { mode }); g.out("ann"); g.press("ann"); expect([mode, g.s.skip]).toEqual([mode, ""]); }
  const round = setup(["ann"], { single: true, harmless: true }); round.out("ann"); round.press("ann"); round.sim.tick(DT); expect(round.s.skip).toBe("");
  const lobby = setup(["ann"]); lobby.sim.toLobby(); lobby.press("ann"); lobby.sim.tick(DT); expect(lobby.s.skip).toBe("");
});

test("it always ends, also without a time limit", () => {
  for (const [winBy, teams] of [["last", 0], ["kos", 2]] as const) {
    const g = setup(["ann"], { bots: 3, harmless: true, tune: (c) => { Object.assign(c.modes.elimination, { timeLimit: 0, winBy, teams, koTarget: 99 }); } });
    const best = [...g.s.players].find(([, p]) => p.bot)![1]; best.kos = 2;
    if (winBy === "last") g.p("ann").kos = 3;
    g.out("ann"); g.press("ann");
    expect(g.finish()).toBeLessThanOrEqual((SKIP.longest * 60) / SKIP.speed + 2);
    expect(g.s.phase).toBe("results"); expect([winBy, teams, best.wins]).toEqual([winBy, teams, 1]);
  }
  const tie = setup(["ann"], { bots: 2, harmless: true, tune: (c) => { c.modes.elimination.timeLimit = 0; } });
  tie.p("ann").kos = 1;
  tie.out("ann"); tie.press("ann"); tie.finish(); expect(tie.s.winner).toBe("Draw");
});

test("the skip limit counts splats from fallen teammates only for teams still standing", () => {
  const g = setup(["ann"], { mode: "teamelimination", bots: 5, harmless: true, tune: (c) => {
    Object.assign(c.modes.teamelimination, { timeLimit: 0, teams: 3 });
  } });
  const [a, b, c, d, e, f] = [...g.s.players.keys()];
  for (const [i, id] of [a, b, c, d, e, f].entries()) g.p(id).team = 1 + i % 3;
  g.p(a).kos = 3; g.p(b).kos = 2; g.p(c).kos = 1;
  g.out(a, b, d); g.press(a); g.finish();
  expect([g.p(a).wins, g.p(b).wins, g.p(c).wins, g.p(e).wins]).toEqual([0, 1, 0, 1]);
});

test("the host starting something else in the middle of it stops it", () => {
  const g = setup(["ann"], { harmless: true });
  g.out("ann"); g.press("ann"); g.sim.tick(DT); expect(g.s.skip).toBe("on");
  g.sim.setLevel("castle"); expect([g.s.phase, g.s.skip]).toEqual(["countdown", ""]);
  const before = g.s.timer; g.sim.tick(DT); expect(before - g.s.timer).toBeCloseTo(DT, 3);
});
