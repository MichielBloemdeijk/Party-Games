import { expect, test } from "vitest";
import { defaultContent } from "../library.ts";
import type { Fx } from "../schema.ts";
import { PaintSim } from "../sim.ts";
import stats from "../stats.ts";

/** What a stat counts when this happens. "a" and "c" are a team in the team modes, and so are "b" and "d". "a" stands at x, and the others at 0. */
function counted(id: string, f: Partial<Fx> & { k: Fx["k"] }, { mode = "splatrace", x = 0, bot = "" } = {}): unknown {
  const sim = new PaintSim({ content: defaultContent() });
  sim.setMode(mode);
  ["a", "b", "c", "d"].forEach((p, i) => { sim.addPlayer(p, p, p === bot); Object.assign(sim.state.players.get(p)!, { team: 1 + (i % 2), alive: true, x: p === "a" ? x : 0, y: 0 }); });
  return (stats.list[id].on as any)[f.k]?.({ x: 0, y: 0, ...f }, sim, new Map()) || null;
}
const out = (by: string, id: string, w = "marker") => ({ k: "out", by, id, w }) as const;

test("headshots on people", () => {
  const hit = { k: "hit", by: "a", id: "b", head: true } as const;
  expect([counted("heads", hit), counted("heads", { ...hit, head: false }), counted("heads", hit, { bot: "b" }), counted("heads", { ...hit, id: "c" }, { mode: "teamsplat" })]).toEqual(["a", null, null, null]);
});
test("the longest splat, by your own hand", () => {
  expect(counted("far", out("a", "b"), { x: 31 })).toEqual({ a: 31 });
  expect([counted("far", out("a", "b", "sentry"), { x: 31 }), counted("far", out("a", "b", ""), { x: 31 }), counted("far", out("a", "b"), { x: 31, bot: "b" })]).toEqual([null, null, null]);
});
test("what your things and rewards do", () => {
  expect([counted("sentry", out("a", "b", "sentry")), counted("sentry", out("a", "b"))]).toEqual(["a", null]);
  expect([counted("called", { k: "called", id: "a" }), counted("called", { k: "earned", id: "a" }), counted("nukes", { k: "nuke", id: "a" })]).toEqual(["a", null, "a"]);
  expect([counted("own", out("a", "a")), counted("own", out("a", "b"))]).toEqual(["a", null]);
});
