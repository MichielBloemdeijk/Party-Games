import { expect, test } from "vitest";
import { mayBoard, mayFly, startsAboard } from "../client/boarding.ts";
import type { Seen } from "../schema.ts";

const seen = (stage: string, more: object = {}): Seen => ({ stage, homes: true, here: ["ann"], chosen: [], people: { ann: { name: "Ann", color: 0, skin: "", bot: false }, bot: { name: "Bot", color: 1, skin: "", bot: true } }, war: { sides: [{ people: ["ann"] }, { people: ["bot"] }] }, ...more }) as unknown as Seen;

test("people start aboard when a war begins and after each game", () => {
  expect(startsAboard("lobby", seen("choose"), "ann", -1, false)).toBe(true);
  expect(startsAboard("result", seen("choose"), "ann", -1, false)).toBe(true);
  expect(startsAboard("result", seen("chapter"), "ann", 90, false)).toBe(true);
  expect(startsAboard("choose", seen("choose"), "ann", -1, false)).toBe(false);
});
test("somebody who comes in the middle of a turn sees the map first", () => expect(startsAboard("", seen("choose"), "ann", -1, false)).toBe(false));
test("nobody is moved when a war goes on after waiting for people", () => expect(startsAboard("wait", seen("choose"), "ann", -1, false)).toBe(false));
test("whoever wants to stay on the map stays there", () => expect(startsAboard("result", seen("choose"), "ann", -1, true)).toBe(false));
test("the bell brings everybody back", () => {
  expect(mayBoard(seen("choose"), "ann", -1)).toBe(true);
  for (const stage of ["choose", "bell", "result", "finale"]) expect(mayBoard(seen(stage), "ann", 9)).toBe(false);
  expect(mayFly(seen("choose"), "ann", 9, false)).toBe(false); expect(mayFly(seen("choose"), "ann", 9, true)).toBe(true); expect(mayFly(seen("bell"), "ann", 5, true)).toBe(false);
});
test("nobody goes to a ship that is not running, and a bot or a watcher never does", () => {
  expect(mayBoard(seen("choose", { homes: undefined }), "ann", -1)).toBe(false);
  expect(mayBoard(seen("choose"), "bot", -1)).toBe(false); expect(mayBoard(seen("choose"), "", -1)).toBe(false); expect(mayFly(seen("choose"), "", -1, false)).toBe(false);
});
test("during a game only somebody who does not play it is aboard", () => {
  expect(mayBoard(seen("play", { round: { invited: ["ann"] } }), "ann", -1)).toBe(false);
  expect(mayBoard(seen("play", { round: { invited: ["bot"] } }), "ann", -1)).toBe(true);
});
