import { expect, test } from "vitest";
import { duelOf, type Goal } from "../core/shared/round.ts";

const order = ["a", "b", "c", "d", "e", "f"].map((id, i) => ({ id, place: i + 1 }));
const goal = (g: Partial<Goal>): Goal => ({ title: "", ...g });
test("your own goal says whether you made it, and against whom", () => {
  // Just come before the others who want it.
  expect(duelOf(goal({ foes: ["c", "e"] }), "b", order)).toEqual({ won: true, foe: "c" });
  expect(duelOf(goal({ foes: ["c", "e"] }), "d", order)).toEqual({ won: false, foe: "c" });
  // A guard also holds it when nobody made it to the better half.
  expect(duelOf(goal({ foes: ["e"], holds: true, top: 3 }), "f", order)).toEqual({ won: true, foe: "e" });
  expect(duelOf(goal({ foes: ["c"], holds: true, top: 3 }), "f", order)).toEqual({ won: false, foe: "c" });
  expect(duelOf(goal({ foes: ["a"], top: 3 }), "d", order)).toEqual({ won: false, foe: "a" });
  // Nobody there, only a line to reach.
  expect(duelOf(goal({ top: 3 }), "c", order)).toEqual({ won: true, foe: "" });
  expect(duelOf(goal({ top: 3 }), "d", order)).toEqual({ won: false, foe: "" });
  // A fleet makes you count as better, and the best of a side counts.
  expect(duelOf(goal({ foes: ["c"], ahead: { d: 1.5 } }), "d", order).won).toBe(true);
  expect(duelOf(goal({ foes: ["c"], mates: ["b"] }), "f", order).won).toBe(true);
  // Points: you have to make up more than you were behind.
  const pays = [10, 7, 5, 3, 2, 1];
  expect(duelOf(goal({ foes: ["c"], behind: 4, pays }), "a", order).won).toBe(true);
  expect(duelOf(goal({ foes: ["c"], behind: 5, pays }), "a", order).won).toBe(false);
  expect(duelOf(goal({ foes: ["a"], behind: -9, pays }), "e", order).won).toBe(true);
});
