import { expect, it } from "vitest";
import { label, standing } from "../client/standings.ts";
import { RoundClock } from "../client/time.ts";
import { defaultContent } from "../library.ts";
import { PartyState, Player } from "../schema.ts";
import { GAMES } from "../spec.ts";

it.each(GAMES)("uses the server's final places, including ties, for %s", (game) => {
  const winner = Object.assign(new Player(), { place: 1 });
  const other = Object.assign(new Player(), { place: 2, lives: 5, score: 125 });
  expect(standing(winner, game)).toBeGreaterThan(standing(other, game));
  other.place = 1;
  expect(standing(winner, game)).toBe(standing(other, game));
});

it("ranks survival games by hearts, then by the mode's tie breaker", () => {
  const ahead = Object.assign(new Player(), { lives: 2, meter: 0.3 });
  const behind = Object.assign(new Player(), { lives: 1, score: 12, meter: 0.7 });
  expect(standing(ahead, "rocket")).toBeGreaterThan(standing(behind, "rocket"));
  expect(label(ahead, "rocket", 0)).toBe("2 ♥");
  behind.lives = 2;
  expect(standing(ahead, "magnets")).toBeLessThan(standing(behind, "magnets"));
  expect(standing(ahead, "shade")).toBeGreaterThan(standing(behind, "shade"));
});

it("keeps a warm player ahead of one who froze after a long time", () => {
  const cold = Object.assign(new Player(), { alive: false, score: 49 });
  const warm = Object.assign(new Player(), { alive: true, meter: 0.55 });
  expect(standing(warm, "blanket")).toBeGreaterThan(standing(cold, "blanket"));
  expect(label(warm, "blanket", 0)).toBe("20°");
  expect(label(cold, "blanket", 0)).toBe("49.0s");
});

it("follows lap progress in the office, then shows the finishing time", () => {
  const chair = Object.assign(new Player(), { tag: 1, score: 1.65 });
  expect(standing(chair, "chairs")).toBeCloseTo(1.65);
  expect(label(chair, "chairs", 3)).toBe("L2/3");
  Object.assign(chair, { tag: 5, vz: 42.375 });
  expect(label(chair, "chairs", 3)).toBe("42.4s");
});

it("breaks equal bridge scores by progress and leaves equal points tied in Group Photo", () => {
  const a = Object.assign(new Player(), { score: 13, meter: 16 });
  const b = Object.assign(new Player(), { score: 13, meter: 12 });
  expect(standing(a, "tiles")).toBeGreaterThan(standing(b, "tiles"));
  expect(standing(a, "photo")).toBe(standing(b, "photo"));
  expect(label(a, "tiles", 0)).toBe("13");
});

it("uses beer served to break a Cheers points tie without ever counting it as another point", () => {
  const full = Object.assign(new Player(), { score: 20, vz: 6000 });
  const spilled = Object.assign(new Player(), { score: 20, vz: 5999 });
  expect(standing(full, "cheers")).toBeGreaterThan(standing(spilled, "cheers"));
  expect(label(full, "cheers", 0)).toBe("20");
  const leader = Object.assign(new Player(), { score: 21, vz: 150 });
  expect(standing(full, "cheers")).toBeLessThan(standing(leader, "cheers"));
});

it("keeps the public clock in sync through a tie, a new round and a host's shorter time limit", () => {
  const c = defaultContent(), s = new PartyState(), clock = new RoundClock();
  s.phase = "playing"; s.mode = "rocket"; s.timer = 13;
  expect(clock.remaining(s, c)).toBe(c.rocket.main.time - 13);
  clock.extend(s.timer, 10); s.timer += 2;
  expect(clock.remaining(s, c)).toBe(8);
  s.phase = "countdown";
  expect(clock.remaining(s, c)).toBeUndefined();
  s.phase = "playing"; s.timer = 2;
  expect(clock.remaining(s, c)).toBe(c.rocket.main.time - 2);
  s.mode = "sheep"; c.modes.sheep.timeLimit = 12;
  expect(clock.remaining(s, c)).toBe(10);
});
