import { expect, test } from "vitest";
import { duelOf, payOf, type Goal } from "../core/shared/round.ts";

const order = ["a", "b", "c", "d", "e", "f"].map((id, i) => ({ id, place: i + 1 }));
const goal = (g: Partial<Goal>): Goal => ({ title: "", ...g });
test("your own goal says whether you made it, and against whom", () => {
  // Just come before the others who want it.
  expect(duelOf(goal({ foes: ["c", "e"] }), "b", order)).toMatchObject({ won: true, foe: "c" });
  expect(duelOf(goal({ foes: ["c", "e"] }), "d", order)).toMatchObject({ won: false, foe: "c" });
  // A guard also holds it when nobody made it to the better half.
  expect(duelOf(goal({ foes: ["e"], holds: true, top: 3 }), "f", order)).toMatchObject({ won: true, foe: "e" });
  expect(duelOf(goal({ foes: ["c"], holds: true, top: 3 }), "f", order)).toMatchObject({ won: false, foe: "c" });
  expect(duelOf(goal({ foes: ["a"], top: 3 }), "d", order)).toMatchObject({ won: false, foe: "a" });
  // Nobody there, only a line to reach.
  expect(duelOf(goal({ top: 3 }), "c", order)).toMatchObject({ won: true, foe: "" });
  expect(duelOf(goal({ top: 3 }), "d", order)).toMatchObject({ won: false, foe: "" });
  // A fleet makes you count as better, and the best of a side counts.
  expect(duelOf(goal({ foes: ["c"], ahead: { d: 1.5 } }), "d", order).won).toBe(true);
  expect(duelOf(goal({ foes: ["c"], mates: ["b"] }), "f", order).won).toBe(true);
  // Points: you have to make up more than you were behind.
  const pays = [10, 7, 5, 3, 2, 1];
  expect(duelOf(goal({ foes: ["c"], behind: { c: 4 }, pays }), "a", order).won).toBe(true);
  expect(duelOf(goal({ foes: ["c"], behind: { c: 5 }, pays }), "a", order)).toMatchObject({ won: false, tied: true });
  expect(duelOf(goal({ foes: ["c"], behind: { c: 6 }, pays }), "a", order)).toMatchObject({ won: false, tied: false });
  // Whoever ends highest is the one that counts, not the one that came first.
  expect(duelOf(goal({ foes: ["c", "b"], behind: { c: 9, b: 1 }, pays }), "a", order).foe).toBe("c");
  // Level before, level after.
  const same = [{ id: "a", place: 1 }, { id: "b", place: 2 }, { id: "c", place: 2 }];
  expect(duelOf(goal({ foes: ["c"], behind: { c: 0 }, pays }), "b", same)).toMatchObject({ won: false, tied: true, foe: "c" });
  expect([payOf(pays, same[1], same), payOf(pays, { ...same[1], none: true }, same)]).toEqual([6, 0]);
  expect(duelOf(goal({ foes: ["a"], behind: { a: -9 }, pays }), "e", order).won).toBe(true);
});

test("a personal bonus changes the duel for both players after a shared place", () => {
  const tie = [{ id: "a", place: 1 }, { id: "b", place: 1 }];
  const rates = { pays: [10, 7], multipliers: { b: 1.5 } };
  expect(payOf(rates.pays, tie[1], tie, rates.multipliers)).toBe(14);
  expect(payOf(rates.pays, { ...tie[1], none: true }, tie, rates.multipliers)).toBe(0);
  expect(duelOf(goal({ ...rates, foes: ["a"], behind: { a: 4 } }), "b", tie).won).toBe(true);
  expect(duelOf(goal({ ...rates, foes: ["b"], behind: { b: -4 } }), "a", tie).won).toBe(false);
});
