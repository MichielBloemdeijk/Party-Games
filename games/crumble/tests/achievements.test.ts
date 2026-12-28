import { expect, test } from "vitest";
import type { MatchResult } from "../../../core/shared/result.ts";
import list from "../achievements.ts";
import type { Fx } from "../schema.ts";

/** What the achievements ask the rules. "a" and "A" are in the same team, and so on. */
const players = new Map([..."abcdefgA"].map((id) => [id, { id }]));
const rules = { state: { players }, sameTeam: (p: { id: string }, q: { id: string }) => p.id.toLowerCase() === q.id.toLowerCase(), mode: { health: 0, winBy: "kos" } };

/** Who earns this achievement, when these things happen at these times? */
function earned(id: string, ...story: [at: number, f: Partial<Fx> & { k: Fx["k"] }][]): string[] {
  const memo = new Map(), on = list[id].on as Record<string, (f: object, sim: object, memo: Map<string, unknown>) => any>;
  return story.flatMap(([time, f]) => on[f.k]?.(f, { ...rules, time }, memo) || []);
}

test("dashing off the edge by yourself", () => {
  expect(earned("leap", [1, { k: "dash", id: "a" }], [2, { k: "fall", id: "a", by: "" }])).toEqual(["a"]);
  expect(earned("leap", [1, { k: "dash", id: "a" }], [2, { k: "fall", id: "a", by: "b" }])).toEqual([]);
  expect(earned("leap", [1, { k: "dash", id: "a" }], [4, { k: "fall", id: "a", by: "" }], [4, { k: "fall", id: "b", by: "" }])).toEqual([]);
});
test("taking each other along", () => {
  expect(earned("together", [1, { k: "fall", id: "a", by: "b" }], [1.5, { k: "down", id: "b", by: "a" }])).toEqual(["b", "a"]);
  expect(earned("together", [1, { k: "fall", id: "a", by: "b" }], [3, { k: "fall", id: "b", by: "a" }])).toEqual([]);
  expect(earned("together", [1, { k: "down", id: "a", by: "a" }], [1.2, { k: "down", id: "a", by: "a" }])).toEqual([]);
});
test("scaring somebody off", () => {
  expect(earned("ghost", [1, { k: "boo", id: "g", to: ["a", "b"] }], [2, { k: "fall", id: "b", by: "" }])).toEqual(["g"]);
  expect(earned("ghost", [1, { k: "boo", id: "g", to: ["a"] }], [2, { k: "fall", id: "a", by: "b" }])).toEqual([]);
  expect(earned("ghost", [1, { k: "boo", id: "g", to: ["a"] }], [2, { k: "fall", id: "b", by: "" }], [4, { k: "fall", id: "a", by: "" }])).toEqual([]);
});
test("blowing yourself off the edge", () => {
  const own = { k: "hit", id: "a", by: "a", src: "blast" } as const;
  expect(earned("ownBomb", [1, own], [2, { k: "fall", id: "a", by: "" }])).toEqual(["a"]);
  // Somebody else helped, it was somebody else's bomb, or it was too long ago.
  expect(earned("ownBomb", [1, own], [2, { k: "fall", id: "a", by: "b" }])).toEqual([]);
  expect(earned("ownBomb", [1, { ...own, by: "b" }], [2, { k: "fall", id: "a", by: "" }])).toEqual([]);
  expect(earned("ownBomb", [1, own], [4, { k: "fall", id: "a", by: "" }])).toEqual([]);
});
test("ramming people off", () => {
  const ram = (at: number, id: string, by = "a"): Parameters<typeof earned>[1][] => [[at, { k: "hit", id, by, src: "dash" }], [at + 1, { k: "fall", id, by }]];
  expect(earned("bumper", ...ram(1, "b"), ...ram(9, "c"), ...ram(20, "b"), ...ram(30, "c"))).toEqual(["a"]);
  expect(earned("bumper", ...ram(1, "b"), ...ram(9, "c"), ...ram(20, "d", "b"))).toEqual([]);
  expect(earned("bumper", ...ram(1, "b"), ...ram(9, "c"), ...ram(20, "A"))).toEqual([]);
  // The last one was shot off after the ram.
  expect(earned("bumper", ...ram(1, "b"), ...ram(9, "c"), [20, { k: "hit", id: "d", by: "a", src: "dash" }], [20.5, { k: "hit", id: "d", by: "a", src: "gun" }], [21, { k: "fall", id: "d", by: "a" }])).toEqual([]);
});
test("4 knockouts in a few seconds", () => {
  const out = (at: number, id: string, by = "a"): Parameters<typeof earned>[1] => [at, { k: id === "c" ? "down" : "fall", id, by }];
  expect(earned("strike", out(1, "b"), out(2, "c"), out(3, "d"), out(5, "e"))).toEqual(["a"]);
  // Every knockout is close to the one before it, but together they took too long.
  expect(earned("strike", out(1, "b"), out(3, "c"), out(5, "d"), out(7, "e"))).toEqual([]);
  expect(earned("strike", out(1, "b"), out(1, "c"), out(1, "d"), out(1, "a"), out(1, "A"), out(1, "e", ""))).toEqual([]);
});
test("the same player again and again", () => {
  const out = (id: string, by: string): Parameters<typeof earned>[1] => [1, { k: "fall", id, by }], four = Array(4).fill(out("a", "b"));
  expect(earned("personal", ...four, out("a", "c"), out("c", "a"), out("a", "b"), out("a", "b"))).toEqual(["a"]);
  expect(earned("personal", ...four, out("b", "a"), out("a", "b"))).toEqual([]);
  expect(earned("personal", ...Array(6).fill(out("a", "A")), ...Array(6).fill(out("a", "a")), ...Array(6).fill(out("a", "")))).toEqual([]);
});
test("scaring a group", () => {
  const boo = (health: number, ...to: string[]) => (list.therapy.on as any).boo({ k: "boo", id: "g", to }, { mode: { health } });
  expect([boo(0, "a", "b"), boo(100, "a", "b", "c")]).toEqual(["g", "g"]);
  expect([boo(0, "a"), boo(0), boo(100, "a", "b")]).toEqual([false, false, false]);
});

/** Who earns this at the end of a match? */
function atEnd(id: string, winBy: string, teams: boolean, ...all: [id: string, team: number, place: number, score: number, falls?: number][]): string[] {
  const r = { teams, players: all.map(([id, team, place, score, falls = 1]) => ({ id, team, place, score, falls })) } as MatchResult;
  return r.players.filter((p) => list[id].result!(p, r, { ...rules, mode: { health: 0, winBy } } as any, new Map())).map((p) => p.id);
}
test("winning without going down", () => {
  expect(atEnd("teflon", "last", false, ["a", 0, 1, 5, 0], ["b", 0, 2, 5, 0])).toEqual(["a"]);
  expect(atEnd("teflon", "last", false, ["a", 0, 1, 5, 1], ["b", 0, 2, 5, 0])).toEqual([]);
  expect(atEnd("teflon", "last", true, ["a", 1, 1, 5, 0], ["b", 2, 2, 5, 3])).toEqual([]);
});
test("losing by one point", () => {
  expect(atEnd("close", "kos", false, ["a", 0, 1, 10], ["b", 0, 2, 9], ["c", 0, 2, 9], ["d", 0, 4, 8])).toEqual(["b", "c"]);
  expect(atEnd("close", "last", false, ["a", 0, 1, 10], ["b", 0, 2, 9])).toEqual([]);
  // In a team the points of everybody count.
  expect(atEnd("close", "kos", true, ["a", 1, 1, 15], ["A", 1, 1, 5], ["b", 2, 2, 10], ["c", 2, 2, 9])).toEqual(["b", "c"]);
  expect(atEnd("close", "kos", true, ["a", 1, 1, 11], ["A", 1, 1, 9], ["b", 2, 2, 10], ["c", 2, 2, 2])).toEqual([]);
});
