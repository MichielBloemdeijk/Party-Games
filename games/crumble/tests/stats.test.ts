import { expect, test } from "vitest";
import type { Fx } from "../schema.ts";
import stats from "../stats.ts";

/** "a" and "A" are in the same team, and "x" is a bot. */
const players = new Map([..."abcAx"].map((id) => [id, { id, bot: id === "x" }]));
/** What a stat counts, when these things happen at these times. */
function counted(id: string, ...story: [time: number, f: Partial<Fx> & { k: Fx["k"] }][]): unknown[] {
  const memo = new Map(), on = stats.list[id].on as Record<string, (f: object, sim: object, memo: Map<string, unknown>) => unknown>;
  return story.map(([time, f]) => on[f.k]?.(f, { time, state: { players }, sameTeam: (p: { id: string }, q: { id: string }) => p.id.toLowerCase() === q.id.toLowerCase() }, memo)).filter(Boolean);
}
const hit = (id: string, by: string, src: "gun" | "dash" | "blast") => ({ k: "hit", id, by, src }) as const, fall = (id: string, by = "") => ({ k: "fall", id, by }) as const;

test("ramming people out", () => {
  expect(counted("rams", [1, hit("b", "a", "dash")], [2, fall("b", "a")])).toEqual(["a"]);
  expect(counted("rams", [1, hit("b", "a", "dash")], [1, { k: "down", id: "b", by: "a" }])).toEqual(["a"]);
  // A shot came after it, or it was a bot or a team mate.
  expect(counted("rams", [1, hit("b", "a", "dash")], [1.5, hit("b", "a", "gun")], [2, fall("b", "a")])).toEqual([]);
  expect(counted("rams", [1, hit("x", "a", "dash")], [2, fall("x", "a")], [3, hit("A", "a", "dash")], [4, fall("A", "a")])).toEqual([]);
});
test("your own bomb, or nobody's fault at all", () => {
  const story = [[1, hit("a", "a", "blast")], [2, fall("a")]] as const;
  expect([counted("own", ...story.map((s) => [...s] as [number, any])), counted("slips", ...story.map((s) => [...s] as [number, any]))]).toEqual([["a"], []]);
  expect([counted("own", [9, fall("a")]), counted("slips", [9, fall("a")])]).toEqual([[], ["a"]]);
  expect(counted("slips", [1, hit("a", "b", "gun")], [2, fall("a", "b")])).toEqual([]);
  expect(counted("own", [1, { k: "down", id: "a", by: "a" }])).toEqual(["a"]);
});
test("scaring people, not bots", () => {
  expect(counted("boos", [1, { k: "boo", id: "a", to: ["b", "c", "x"] }])).toEqual([{ a: 2 }]);
});
