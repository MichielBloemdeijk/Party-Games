import { expect, test } from "vitest";
import { musicLeft, themes } from "../client/music.ts";
import { defaultContent } from "../library.ts";
import { CLOSED, FOLDING, OPEN, WARNING } from "../rules/airlock.ts";
import { FIGHT, WAITING } from "../rules/lift.ts";
import { PartyState, Thing } from "../schema.ts";
import { GAMES } from "../spec.ts";

const content = defaultContent();

test("every minigame has a tune and honours an earlier time limit", () => {
  const state = new PartyState();
  state.clock = content.cheers.main.time;
  for (const game of GAMES) {
    expect(themes[game]).toBeTruthy();
    expect(musicLeft(game, state, content, 4)).toBe(4);
  }
});

test("the music follows the bar shift or the final flash, and leaves room for the album", () => {
  const s = new PartyState();
  for (const game of ["photo", "cheers"] as const) {
    s.beat = game === "photo" ? content.photo.main.photos - 1 : 0;
    s.clock = 6;
    expect(musicLeft(game, s, content, 22)).toBe(6);
    expect(musicLeft(game, s, content, 4)).toBe(4);
    s.clock = 0;
    expect(musicLeft(game, s, content, 12)).toBeNull();
  }
  s.beat = content.photo.main.photos; s.clock = -0.5;
  expect(musicLeft("photo", s, content, 12)).toBeNull();
  s.clock = 3;
  expect(musicLeft("photo", s, content, 35)).toBe(3);
});

test("the flag, the collapsing bridge and the last lift have their own clocks", () => {
  const s = new PartyState(), t = new Thing();
  s.things.set("one", t); s.timer = 33; t.kind = "flag"; t.v = 37;
  expect(musicLeft("chairs", s, content, 30)).toBe(4);
  t.kind = "size"; t.z = 8;
  expect(musicLeft("tiles", s, content, null)).toBe(8);
  t.kind = "lift"; t.target = "last"; s.beat = WAITING; s.clock = 3;
  expect(musicLeft("lift", s, content, 26)).toBe(3);
  s.beat = FIGHT;
  expect(musicLeft("lift", s, content, 26)).toBeNull();
});

test("the last door and a ring that fell early leave room for their own sounds", () => {
  const s = new PartyState(), one = new Thing(), two = new Thing();
  one.kind = two.kind = "bar"; two.n = FOLDING;
  s.things.set("one", one); s.things.set("two", two);
  s.beat = CLOSED; s.clock = 3;
  expect(musicLeft("airlock", s, content, 19)).toBe(3 + content.airlock.main.warning);
  s.beat = WARNING; s.clock = 1;
  expect(musicLeft("airlock", s, content, 19)).toBe(1);
  s.beat = OPEN;
  expect(musicLeft("airlock", s, content, 19)).toBeNull();
  s.beat = content.magnets.main.rings - 1; s.clock = 2;
  expect(musicLeft("magnets", s, content, 16)).toBe(2);
  s.beat++;
  expect(musicLeft("magnets", s, content, 14)).toBeNull();
});
