import { expect, test } from "vitest";
import { AutoTV } from "../core/client/auto-tv.ts";
import type { GameInfo, TVCue } from "../core/shared/game.ts";

const game = (tv?: TVCue, people = 2, phase = "playing"): GameInfo => ({ phase, tv, people, mode: "Standard" });
const two = { a: game(), b: game() };

test("the unattended screen waits, follows a start and stays with the only match", () => {
  const tv = new AutoTV();
  const empty = { a: game(undefined, 4, "lobby"), b: game("action", 0), c: game(undefined, 8, "results") };
  expect(tv.pick(empty, 0)).toBe("");
  expect(tv.pick({ ...empty, b: game(undefined, 1, "countdown") }, 3)).toBe("b");
  expect(tv.pick({ ...empty, b: game() }, 100)).toBe("b");
  expect(tv.pick({ ...empty, b: game() }, 128, {}, true)).toBe("b");
  expect(tv.pick(empty, 130)).toBe("");
});

test("a finish beats a popular match, a current shot gets time, and an action cue can bring a cut forward", () => {
  const tv = new AutoTV();
  const live = { busy: game("action", 12), race: game("finish"), preparing: game("quiet", 8) };
  expect(tv.pick(live, 0)).toBe("race");
  expect(tv.pick(live, 12)).toBe("race");
  expect(tv.pick({ ...live, race: game() }, 14)).toBe("busy");
  expect(tv.pick(live, 19)).toBe("busy");
  expect(tv.pick(live, 25)).toBe("race");
});

test("quiet stretches rotate through all the live games, even with one busy channel", () => {
  const tv = new AutoTV();
  const games = { ...two, c: game("action", 12), d: game("quiet", 12) };
  const visits = new Set(Array.from({ length: 60 }, (_, i) => tv.pick(games, i * 2)));
  expect([...visits].sort()).toEqual(["a", "b", "c"]);
  expect(tv.pick({ d: games.d }, 122)).not.toBe("d");
  expect(tv.pick({ d: games.d }, 124)).toBe("d");
});

test("a missing worker gets a grace poll, an ended game gives way and an explicit choice wins", () => {
  const tv = new AutoTV("a");
  expect(tv.pick({ b: game() }, 5)).toBe("a");
  expect(tv.pick(two, 7)).toBe("a");
  expect(tv.pick({ b: game() }, 9)).toBe("a");
  expect(tv.pick({ b: game() }, 11)).toBe("b");
  expect(tv.pick({ ...two, b: game(undefined, 2, "lobby") }, 13)).toBe("a");
  expect(tv.pick(two, 14, { hold: true, round: true }, true)).toBe("b");
  expect(tv.pick(two, 16, { stalled: true })).toBe("a");
});

test("films, camera choices, a borrowed round and its return survive a competing channel", () => {
  const tv = new AutoTV("party");
  const games = { party: game("round"), other: game("finish") };
  expect(tv.pick(games, 16, { round: true })).toBe("party");
  expect(tv.pick(games, 33, { round: true })).toBe("party");
  expect(tv.pick(games, 36)).toBe("party");
  expect(tv.pick(games, 43, { hold: true })).toBe("party");
  expect(tv.pick(games, 45)).toBe("other");
  expect(tv.pick({ ...games, other: game(undefined, 2, "results") }, 80)).toBe("other");
  expect(tv.pick({ ...games, other: game(undefined, 2, "results") }, 86)).toBe("other");
  expect(tv.pick({ ...games, other: game(undefined, 2, "results") }, 93)).toBe("party");
});
