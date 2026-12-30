import { expect, test, vi } from "vitest";
import { Choices, type Now } from "../core/client/choose.ts";

vi.hoisted(() => { for (const [name, is] of Object.entries({ location: { search: "", hash: "" }, window: {}, parent: null })) vi.stubGlobal(name, is); });

// What the menu does with teams, modes and maps that don't go together. Nothing is ever forbidden: the rest moves along.
const modes = { korace: { name: "KO Race", teams: 0 }, teamkorace: { name: "Team KO Race", teams: 2, maxTeams: 4 }, practice: { name: "Practice", teams: 0 }, laststanding: { name: "Last One Standing", teams: 0 } };
const levels = { small: { name: "Small" }, big: { name: "Big" }, huge: { name: "Huge" } }, room: Record<string, number> = { small: 2, big: 3, huge: 3 };
const all = new Choices("crumble", modes, levels, { homes: (l) => room[l] }), now = (more: Partial<Now> = {}): Now => ({ mode: "korace", level: "small", split: 0, random: "off", ...more });

test("modes with and without teams are one card, with only the teams that some map has room for", () => {
  expect(all.families.map((f) => f.ids)).toEqual([["korace", "teamkorace"], ["practice"], ["laststanding"]]);
  expect(all.splits(all.of("teamkorace"))).toEqual([1, 2, 3]);
  expect(all.splits(all.of("practice"))).toEqual([1]);
});

test("teams change the mode, and the map when it is too small", () => {
  expect(all.teams(2, now())).toEqual({ split: 2, mode: "teamkorace" });
  expect(all.teams(3, now())).toEqual({ split: 3, mode: "teamkorace", random: true });
  // A map that the game chose may be another one, and so it stays random.
  expect(all.teams(3, now({ random: "on" }))).toEqual({ split: 3, mode: "teamkorace" });
  expect(all.teams(1, now({ mode: "teamkorace", split: 3, level: "big" }))).toEqual({ split: 1, mode: "korace" });
});

test("a smaller map makes fewer teams, and a mode without teams leaves the wish alone", () => {
  expect(all.level("small", now({ mode: "teamkorace", split: 3, level: "big" }))).toEqual({ split: 2, level: "small" });
  expect(all.level("huge", now({ mode: "teamkorace", split: 3, level: "big" }))).toEqual({ level: "huge" });
  expect(all.family("practice", now({ mode: "teamkorace", split: 3, level: "big" }), 3)).toEqual({ mode: "practice", split: 0 });
  expect(all.family("korace", now({ mode: "practice", level: "big" }), 3)).toEqual({ mode: "teamkorace", split: 3 });
});

test("teams of another game are kept when they can be, and forgotten otherwise", () => {
  expect(all.mend(now({ split: 3 }))).toEqual({ split: 3, mode: "teamkorace", random: true });
  expect(all.mend(now({ split: 6 }))).toEqual({ split: 0 });
});
