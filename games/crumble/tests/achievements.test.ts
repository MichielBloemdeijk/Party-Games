import { expect, test } from "vitest";
import list from "../achievements.ts";
import type { Fx } from "../schema.ts";

/** Who earns this achievement, when these things happen at these times? */
function earned(id: string, ...story: [at: number, f: Partial<Fx> & { k: Fx["k"] }][]): string[] {
  const memo = new Map(), on = list[id].on as Record<string, (f: object, sim: object, memo: Map<string, unknown>) => any>;
  return story.flatMap(([time, f]) => on[f.k]?.(f, { time }, memo) || []);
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
