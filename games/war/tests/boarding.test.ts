import { expect, test } from "vitest";
import { bellClock, mayBoard, mayFly, mayStay, startsAboard } from "../client/boarding.ts";
import type { Seen } from "../schema.ts";

const seen = (stage: string, more: object = {}): Seen => ({ stage, homes: true, here: ["ann"], chosen: [], people: { ann: { name: "Ann", color: 0, skin: "", bot: false }, bot: { name: "Bot", color: 1, skin: "", bot: true } }, war: { sides: [{ people: ["ann"] }, { people: ["bot"] }] }, ...more }) as unknown as Seen;

test("nobody is brought to the ship without asking for it", () => {
  for (const [before, stage] of [["lobby", "choose"], ["result", "choose"], ["result", "chapter"]]) expect(startsAboard(before, seen(stage), "ann", -1, false)).toBe(false);
});
test("whoever wants to starts aboard when a war begins and after each game", () => {
  expect(startsAboard("lobby", seen("choose"), "ann", -1, true)).toBe(true);
  expect(startsAboard("result", seen("choose"), "ann", -1, true)).toBe(true);
  expect(startsAboard("result", seen("chapter"), "ann", 90, true)).toBe(true);
  expect(startsAboard("choose", seen("choose"), "ann", -1, true)).toBe(false);
});
test("somebody who comes in the middle of a turn sees the map first", () => expect(startsAboard("", seen("choose"), "ann", -1, true)).toBe(false));
test("nobody is moved when a war goes on after waiting for people", () => expect(startsAboard("wait", seen("choose"), "ann", -1, true)).toBe(false));
test("the clock of a turn hurries nobody until the bell is near", () => {
  expect([bellClock("choose", 90, 10), bellClock("choose", 10, 10), bellClock("choose", -1, 10), bellClock("chapter", 90, 10)]).toEqual([-1, 10, -1, 90]);
});
test("the bell brings back who still has to choose, and leaves the others aboard until it rings", () => {
  expect(mayBoard(seen("choose"), "ann", -1)).toBe(true);
  for (const stage of ["choose", "bell", "finale"]) for (const may of [mayBoard, mayStay]) expect(may(seen(stage), "ann", 9)).toBe(false);
  expect([mayBoard(seen("choose", { chosen: ["ann"] }), "ann", 9), mayStay(seen("choose", { chosen: ["ann"] }), "ann", 9)]).toEqual([false, true]);
  expect(mayFly(seen("choose"), "ann", 9, false)).toBe(false); expect(mayFly(seen("choose"), "ann", 9, true)).toBe(true); expect(mayFly(seen("bell"), "ann", 5, true)).toBe(false);
});
test("a game that you did not play ends without taking you out of the ship", () => {
  expect(mayStay(seen("result", { last: { places: [{ id: "bot", place: 1 }] } }), "ann", 20)).toBe(true);
  expect(mayStay(seen("result", { last: { places: [{ id: "ann", place: 1 }] } }), "ann", 20)).toBe(false);
});
test("nobody goes to a ship that is not running, and a bot or a watcher never does", () => {
  expect(mayBoard(seen("choose", { homes: undefined }), "ann", -1)).toBe(false);
  expect(mayBoard(seen("choose"), "bot", -1)).toBe(false); expect(mayBoard(seen("choose"), "", -1)).toBe(false); expect(mayFly(seen("choose"), "", -1, false)).toBe(false);
});
test("during a game only somebody who does not play it is aboard", () => {
  expect(mayBoard(seen("play", { round: { invited: ["ann"] } }), "ann", -1)).toBe(false);
  expect(mayBoard(seen("play", { round: { invited: ["bot"] } }), "ann", -1)).toBe(true);
});
