import { expect, it } from "vitest";
import { shuffled } from "../rules/mini.ts";

it("gives each of the six seating orders an equal share of the draw", () => {
  const room = ["a", "b", "c"], orders = [];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
    const draws = [(i + 0.5) / 3, (j + 0.5) / 2];
    orders.push(shuffled(room, () => draws.shift()!).join(""));
  }
  expect(orders.sort()).toEqual(["abc", "acb", "bac", "bca", "cab", "cba"]);
  expect(room).toEqual(["a", "b", "c"]);
});
