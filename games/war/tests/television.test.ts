import { expect, test } from "vitest";
import { armyOf, Finale } from "../../../core/shared/finale.ts";
import { battleAt } from "../client/television.ts";

test("the TV follows launches and active fighting, skipping empty or swallowed planets", () => {
  const spot = { x: 0, y: 1, next: [1], owner: 0, building: "" as const, level: 0 };
  const front = { ...Finale.state([spot, { ...spot, owner: 1 }, { ...spot, owner: -1 }], [], 3), pause: 0 };
  expect(battleAt(front)).toBe(-1);
  front.moves.push({ from: 0, to: 1, side: 0, at: 0.5, army: armyOf(4) });
  expect(battleAt(front)).toBe(1);
  front.nodes[0].armies[1] = armyOf(7);
  expect(battleAt(front)).toBe(0);
  front.nodes[0].gone = true;
  expect(battleAt(front)).toBe(1);
  front.nodes[1].gone = true;
  expect(battleAt(front)).toBe(-1);
});
