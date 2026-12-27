import { expect, test } from "vitest";
import { score } from "../client/music.ts";

test("the countdown brings back the map melody at a quicker tempo", () => {
  const keys = (part: "map" | "rush") => score(part).filter((n) => n.voice === "keys").slice(0, 10);
  const opening = keys("map"), countdown = keys("rush");
  expect(opening).toHaveLength(10);
  expect(countdown.map((n) => n.pitch)).toEqual(opening.map((n) => n.pitch));
  countdown.forEach((note, i) => expect(note.at).toBeCloseTo(opening[i].at * 0.75));
});

test("the whole countdown fits between the first double ring and the last tick", () => {
  const notes = score("rush");
  expect(notes[0].at).toBe(0);
  expect(notes.every((n) => n.at + n.duration <= 8)).toBe(true);
  expect(notes.some((n) => n.at >= 7.5)).toBe(true);
});

test("the winners hear the opening leap resolve on a high C", () => {
  const theme = (part: "map" | "victory") => score(part).filter((n) => n.voice === "keys").map((n) => n.pitch);
  expect(theme("victory").slice(0, 3)).toEqual(theme("map").slice(0, 3));
  expect(theme("victory").at(-1)).toBe(84);
  expect(score("victory").every((n) => n.at + n.duration < 5)).toBe(true);
});
