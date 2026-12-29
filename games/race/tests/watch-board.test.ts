import { expect, test } from "vitest";
import { raceLabel, raceRank } from "../client/watch-board.ts";
import { defaultContent } from "../library.ts";
import { Player, RaceState } from "../schema.ts";

test("the leader shows the lap and the other drivers show gaps, even on different laps", () => {
  const s = new RaceState(), c = defaultContent(), a = new Player(), b = new Player();
  s.phase = "playing"; s.stage = "race"; s.mode = "quick"; s.laps = 3;
  a.place = 1; a.lap = 2; a.far = 1850;
  b.place = 2; b.lap = 1; b.far = 1770; b.gap = 2.71;
  expect(raceRank(a, s)).toBeGreaterThan(raceRank(b, s));
  expect(raceLabel(a, s, c)).toBe("Lap 2/3");
  expect(raceLabel(b, s, c)).toBe("+2.7s");
  s.mode = "free";
  expect(raceLabel(a, s, c)).toBe("Lap 2");
});

test("coasting after the line cannot change the finish or the Grand Prix order", () => {
  const s = new RaceState(), c = defaultContent(), a = new Player(), b = new Player();
  s.phase = "playing"; s.stage = "flag";
  a.place = 1; a.time = 71.34; a.far = 5800;
  b.place = 2; b.time = 71.62; b.far = 5815;
  expect(raceRank(a, s)).toBeGreaterThan(raceRank(b, s));
  expect(raceLabel(a, s, c)).toBe("1:11.34");
  s.stage = "table"; s.races = 3;
  a.place = 2; a.kos = 21; b.place = 1; b.kos = 23;
  expect(raceRank(b, s)).toBeGreaterThan(raceRank(a, s));
  expect(raceLabel(b, s, c)).toBe("23 pts");
  const next = new Player();
  expect(raceRank(a, s)).toBeGreaterThan(raceRank(next, s));
  expect(raceLabel(next, s, c)).toBe("Waiting");
});
