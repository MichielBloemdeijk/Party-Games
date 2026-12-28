import { expect, test } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import list from "../achievements.ts";
import { defaultContent } from "../library.ts";
import type { Fx } from "../schema.ts";
import { PaintSim } from "../sim.ts";

type Story = (Partial<Fx> & { k: Fx["k"] })[];
/** Who earns this achievement, when these things happen? "a" and "c" are a team in the team modes, and so are "b" and "d". */
function earned(id: string, story: Story, { mode = "splatrace", out = "", x = 0 } = {}): string[] {
  const sim = new PaintSim({ content: defaultContent() }), memo = new Map(), on = list[id].on as Record<string, (f: object, sim: PaintSim, memo: Map<string, unknown>) => any>;
  sim.setMode(mode);
  ["a", "b", "c", "d"].forEach((p, i) => { sim.addPlayer(p, p); Object.assign(sim.state.players.get(p)!, { team: 1 + (i % 2), alive: p !== out, x, y: 0 }); });
  return story.flatMap((f) => on[f.k]?.({ x: 0, y: 0, ...f }, sim, memo) || []);
}
const out = (by: string, id: string, w = "marker") => ({ k: "out", by, id, w }) as const;
const times = (n: number, f: Story[number]): Story => Array(n).fill(f);

test("taking a Paint Drop of an enemy", () => {
  const take = (id: string): Story => [{ k: "pickup", id, by: "a" }];
  expect(earned("thief", take("b"))).toEqual(["b"]);
  expect(earned("thief", take("a"))).toEqual([]);
  expect([earned("thief", take("c"), { mode: "teamsplat" }), earned("thief", take("b"), { mode: "teamsplat" })]).toEqual([[], ["b"]]);
});
test("splatting with a dash", () => {
  expect(earned("shoulder", [out("a", "b", "")])).toEqual(["a"]);
  expect(earned("shoulder", [out("a", "b")])).toEqual([]);
  expect(earned("shoulder", [out("a", "c", "")], { mode: "teamsplat" })).toEqual([]);
});
test("splatting while you are out", () => {
  expect(earned("grave", [out("a", "b"), out("a", "c"), out("a", "d")], { out: "a" })).toEqual(["a"]);
  expect(earned("grave", [out("a", "b"), out("a", "a")], { out: "a" })).toEqual([]);
  expect(earned("grave", times(3, out("a", "b")))).toEqual([]);
});
test("splatting yourself", () => {
  expect(earned("self", [out("a", "a", "launcher")])).toEqual(["a"]);
  expect(earned("self", [out("a", "b", "launcher")])).toEqual([]);
});
test("being splatted all the time", () => {
  expect(earned("victim", [...times(24, out("a", "b")), out("c", "b")])).toEqual(["b"]);
  expect(earned("victim", [...times(24, out("a", "b")), ...times(9, out("b", "b", "launcher"))])).toEqual([]);
});
test("two with one balloon", () => {
  const boom = { k: "boom", by: "a" } as const;
  expect(earned("double", [boom, out("a", "b", "launcher"), out("a", "c", "launcher")])).toEqual(["a"]);
  expect(earned("double", [boom, out("a", "b", "launcher"), boom, out("a", "c", "launcher")])).toEqual([]);
  expect(earned("double", [boom, out("a", "a", "grenade"), out("a", "b", "grenade"), out("a", "c")])).toEqual([]);
});
test("splatting from far away", () => {
  expect(earned("far", [out("a", "b")], { x: 41 })).toEqual(["a"]);
  expect(earned("far", [out("a", "b")], { x: 39 })).toEqual([]);
  expect(earned("far", [out("a", "b", "strike")], { x: 41 })).toEqual([]);
  expect(earned("far", [out("a", "b")], { x: 41, out: "a" })).toEqual([]);
});
test("ending a long streak", () => {
  expect(earned("shutdown", [{ k: "shutdown", id: "a", n: 10 }])).toEqual(["a"]);
  // The host can give the bonus for shorter ones.
  expect(earned("shutdown", [{ k: "shutdown", id: "a", n: 3 }])).toEqual([]);
});
test("letting the Sentry do the work", () => {
  expect(earned("robot", times(4, out("a", "b", "sentry")))).toEqual(["a"]);
  expect(earned("robot", [...times(2, out("a", "b", "sentry")), out("c", "b", "sentry"), out("a", "b")])).toEqual([]);
});
test("the nuke counts when it lands", () => {
  expect(earned("nuke", [{ k: "nuke", id: "a" }])).toEqual(["a"]);
  expect(earned("nuke", [{ k: "called", id: "a", r: "nuke" }])).toEqual([]);
});

test("the real rules tell it the same way", () => {
  const got: string[] = [], memos = new Map(Object.keys(list).map((id) => [id, new Map()])), content = defaultContent();
  content.modes.splatrace.countdown = content.world.main.spawnShield = 0;
  let sim: PaintSim | undefined;
  sim = new PaintSim({ content, rng: rngFrom(3), emit: (f) => { if (sim) for (const [id, a] of Object.entries(list)) for (const who of [(a.on as any)?.[f.k]?.(f, sim, memos.get(id)) || []].flat()) got.push(`${who} ${id}`); } });
  for (const p of ["a", "b", "c"]) { sim.addPlayer(p, p); sim.enter(p); }
  sim.setBots(0); sim.setMode("splatrace"); sim.toLobby(); sim.startMatch(); sim.tick(1 / 60);
  const p = (id: string) => sim!.state.players.get(id)!;
  const { x, y } = p("a");
  // A balloon between two people, and its owner out of reach.
  Object.assign(p("a"), { x: x + 9 }); for (const id of ["b", "c"]) Object.assign(p(id), { x, y, z: 0, hp: 1 });
  sim.explode(x, y, 1, "launcher", content.weapons.launcher, "a");
  expect(got).toEqual(["a double"]);
  // Up to the nuke, and then until it lands.
  for (let i = 0; i < 18; i++) { sim.spawn("b"); sim.hurt("b", 1, 0, 0, 999, "a", "marker"); }
  expect(sim.state.nukeBy).toBe("a"); expect(got).not.toContain("a nuke");
  for (let t = 0; t < 8 * 60; t++) sim.tick(1 / 60);
  expect(got).toContain("a nuke");
});
