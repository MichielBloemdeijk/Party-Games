import { expect, test } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import list from "../achievements.ts";
import { CELL, built } from "../cave.ts";
import { SKINS, say } from "../client/skins.ts";
import { defaultContent } from "../library.ts";
import { IDLE, pileAt, type Command, type Fx, type Note } from "../schema.ts";
import { BreachSim } from "../sim.ts";
import { KINDS, MATERIALS, SKIN_IDS } from "../spec.ts";

const DT = 1 / 60;
/** Ann and Cat against Bob and Dan, in a round that has just started. Remembers who earned what, and everything that players were sent. */
function match(seed = 4) {
  const content = defaultContent(), got: string[] = [], emitted: Fx[] = [], noted: (Fx | Note)[] = [], told: [string, string, any][] = [], memos = new Map(Object.keys(list).map((id) => [id, new Map()]));
  content.modes.clans.countdown = 0;
  let sim: BreachSim | undefined;
  const see = (f: Fx | Note) => { if (sim) for (const [id, a] of Object.entries(list)) for (const who of [(a.on as any)[f.k]?.(f, sim, memos.get(id)) || []].flat()) got.push(`${id} ${who}`); };
  sim = new BreachSim({ content, rng: rngFrom(seed), emit: (f) => { emitted.push(f); see(f); }, note: (f) => { noted.push(f); see(f); }, tell: (...m) => told.push(m) });
  const s = sim;
  s.toLobby();
  for (const [id, team] of [["ann", 1], ["bob", 2], ["cat", 1], ["dan", 2]] as const) { s.addPlayer(id, id); s.setProfile(id, { team }); }
  s.startMatch();
  const p = (id: string) => s.state.players.get(id)!, cell = (x: number, y: number) => Math.floor(y) * s.cave.w + Math.floor(x);
  const put = (x: number, y: number, c: number) => (s as any).set(cell(x, y), c);
  const run = (seconds: number, id = "ann", c: Partial<Command> = {}) => { for (let t = 0; t < seconds - 1e-9; t += DT) { s.apply(id, { ...IDLE, ...c }, DT); s.tick(DT); } };
  const open = () => { s.state.timer = s.mode.prepare; run(DT * 2); s.state.timer = s.mode.prepare + s.rules.wallCalm; run(DT); };
  /** Somebody stands in lava, and has almost had it. */
  const burn = (id: string) => { Object.assign(p(id), { x: 8.5, y: 12.5, hp: 1 }); put(8, 12, CELL.HAZARD); run(0.2); };
  const earned = (id: string) => got.filter((g) => g.startsWith(`${id} `)).map((g) => g.split(" ")[1]);
  emitted.length = noted.length = told.length = 0;
  return { sim: s, emitted, noted, told, p, cell, put, run, open, burn, earned };
}

test("breaking the core of others", () => {
  const { sim, p, run, open, earned } = match(), core = sim.cave.cores[2];
  open();
  Object.assign(p("ann"), { x: core.x - 1.6, y: core.y - 0.5 });
  sim.state.cores[2] = 1;
  run(0.5, "ann", { use: true, aim: 0 });
  expect([sim.state.cores[2], earned("core")]).toEqual([0, ["ann"]]);
  // In the last stand they go out by themselves.
  const late = match();
  late.sim.state.timer = late.sim.mode.prepare + late.sim.mode.fight;
  late.run(DT * 3);
  expect([late.sim.state.cores[2], late.earned("core")]).toEqual([0, []]);
});

test("a core that a bomb breaks counts too, and only once", () => {
  const { sim, open, earned } = match(), core = sim.cave.cores[2];
  open();
  sim.state.cores[2] = 1;
  (sim as any).explode({ tx: core.x, ty: core.y, team: 1, owner: "cat" });
  expect(earned("core")).toEqual(["cat"]);
});

test("taking out 2 while you are the last one, without a core", () => {
  const story = (change: (m: ReturnType<typeof match>) => void) => { const m = match(); m.open(); m.p("cat").alive = false; m.sim.state.cores[1] = 0; change(m); m.sim.hurt("bob", 999, "ann"); m.sim.hurt("dan", 999, "ann"); return m.earned("alone"); };
  expect(story(() => {})).toEqual(["ann"]);
  expect(story((m) => { m.p("cat").alive = true; })).toEqual([]);
  expect(story((m) => { m.sim.state.cores[1] = 1; })).toEqual([]);
  // One in each of two rounds is not enough.
  const m = match();
  for (const foe of ["bob", "dan"]) { m.sim.loadLevel(); m.p("cat").alive = false; m.sim.state.cores[1] = 0; m.sim.hurt(foe, 999, "ann"); }
  expect(m.earned("alone")).toEqual([]);
});

test("lava cannot drain health or give an achievement during the wall truce", () => {
  const { sim, p, burn, earned } = match();
  sim.state.timer = sim.mode.prepare;
  burn("bob");
  expect(p("bob").hp).toBeGreaterThan(0);
  expect(earned("lava")).toEqual([]);
});

test("lava finishes whoever you pushed, or whoever walks in alone", () => {
  for (const early of [true, false]) {
    const pushed = match(), self = match(), hit = match(), late = match();
    if (!early) for (const m of [pushed, self, hit, late]) m.open();
    pushed.sim.hurt("bob", 1, "ann", 0.1); pushed.burn("bob");
    expect([pushed.earned("push"), pushed.earned("lava")]).toEqual([["ann"], []]);
    self.burn("bob");
    expect([self.earned("push"), self.earned("lava")]).toEqual([[], ["bob"]]);
    // Your sword did it, and not the lava.
    hit.put(8, 12, CELL.HAZARD); Object.assign(hit.p("bob"), { x: 8.5, y: 12.5 }); hit.run(0.2); hit.sim.hurt("bob", 999, "ann", 1);
    expect([hit.p("bob").alive, hit.earned("push"), hit.earned("lava")]).toEqual([false, [], []]);
    late.sim.hurt("bob", 1, "ann", 0.1); late.run(3.1); late.burn("bob");
    expect([late.earned("push"), late.earned("lava")]).toEqual([[], ["bob"]]);
  }
});

test("blowing yourself up, but nobody else", () => {
  const { sim, p, earned } = match(), boom = (owner: string) => (sim as any).explode({ tx: 8.5, ty: 12.5, team: p(owner).team, owner });
  Object.assign(p("ann"), { x: 8.5, y: 12.5, hp: 5 });
  boom("bob");
  expect([p("ann").alive, earned("fuse")]).toEqual([false, []]);
  Object.assign(p("ann"), { alive: true, hp: 5 });
  boom("ann");
  expect([p("ann").alive, earned("fuse"), earned("push")]).toEqual([false, ["ann"], []]);
});

test("building 15 things in one round", () => {
  const { sim, p, put, earned } = match();
  Object.assign(p("ann"), { x: 6.5, y: 12.5 });
  const build = (n: number) => { MATERIALS.forEach((_, m) => { sim.state.piles[pileAt(1, m)] = 500; }); for (let i = 0; i < n; i++) { put(8, 12, CELL.FLOOR); expect(sim.buy("ann", p("ann"), "barricade", 8.5, 12.5)).toBe(true); } };
  build(14);
  // There is no room, so this is not built.
  expect(sim.buy("ann", p("ann"), "barricade", 8.5, 12.5)).toBe(false);
  sim.loadLevel();
  Object.assign(p("ann"), { x: 6.5, y: 12.5 });
  build(14);
  expect(earned("builder")).toEqual([]);
  build(3);
  expect(earned("builder")).toEqual(["ann"]);
});

test("digging counts rock, before and after the wall falls, and treasure is something else", () => {
  const { sim, p, put, run, open, earned } = match();
  const hit = (c: number) => { Object.assign(p("ann"), { x: 7.5, y: 12.5 }); put(8, 12, c); (sim as any).hitCell(12 * sim.cave.w + 8, 99, "ann"); };
  hit(CELL.DIRT);
  expect([earned("dig"), earned("chest")]).toEqual([["ann"], []]);
  open();
  hit(CELL.STONE); hit(built(2, "barricade"));
  expect([earned("dig").length, earned("chest")]).toEqual([2, []]);
  hit(CELL.CHEST); run(DT);
  expect([earned("dig").length, earned("chest")]).toEqual([3, ["ann"]]);
});

test("before the wall falls everything is noted, and the other clan hears nothing of it", () => {
  const { sim, p, emitted, noted, told, put, run, burn } = match();
  Object.assign(p("ann"), { x: 7.5, y: 12.5 });
  put(8, 12, CELL.DIRT);
  run(2, "ann", { use: true, aim: 0 });
  MATERIALS.forEach((_, m) => { sim.state.piles[pileAt(1, m)] = 500; });
  run(DT, "ann", { act: KINDS.indexOf("barricade") + 1, aim: 0, dist: 1 });
  burn("ann");
  const kinds = noted.map((f) => f.k);
  for (const k of ["gone", "built", "build", "burn", "sank", "ko"] as const) expect(kinds.filter((o) => o === k), k).toHaveLength(1);
  const heard = (id: string) => told.filter(([to, type]) => to === id && type === "fx").flatMap(([, , list]) => list.map((f: Fx) => f.k));
  expect([emitted, heard("bob"), heard("dan")]).toEqual([[], [], []]);
  expect(heard("cat")).toEqual(kinds.filter((k) => k !== "build" && k !== "sank"));
});

test("notes change nothing for players, and nothing is both noted and shown", () => {
  const play = (note?: (f: object) => void) => {
    const content = defaultContent(), sent: unknown[] = [], shown = new Set<object>();
    content.modes.quick.countdown = 0;
    const sim = new BreachSim({ content, rng: rngFrom(3), emit: (f) => { shown.add(f); sent.push(structuredClone(f)); }, note, tell: (...m) => sent.push(structuredClone(m)) });
    sim.setMode("quick"); sim.setBots(5); sim.toLobby(); sim.addPlayer("ann", "ann"); sim.startMatch();
    for (let t = 0; t < 130 * 60; t++) sim.tick(DT);
    return { sent, shown };
  };
  const noted: object[] = [], { sent, shown } = play((f) => noted.push(f));
  expect(noted.length).toBeGreaterThan(100);
  expect(noted.some((f) => shown.has(f))).toBe(false);
  expect(play().sent).toEqual(sent);
}, 60_000);

test.each(SKIN_IDS)("the texts are right for %s", (skin) => {
  for (const { name, about } of Object.values(list)) for (const text of [name, about]) for (const word of Object.keys(SKINS[skin].words)) {
    // Another word in this skin has to be in there as well.
    if (new RegExp(`\\b${word}\\b`, "i").test(text)) expect(text.toLowerCase(), word).toContain(say(skin, word.toLowerCase()));
  }
});
