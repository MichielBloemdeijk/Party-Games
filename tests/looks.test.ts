import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, expect, test } from "vitest";
import { LookStore, mayPick } from "../core/server/looks.ts";
import { allGames } from "../core/server/games.ts";
import { isLook } from "../core/shared/looks.ts";

const dir = mkdtempSync(join(tmpdir(), "party-games-look-")), file = join(dir, "looks.json");
afterAll(() => rmSync(dir, { recursive: true, force: true }));

test("remembers which look was picked, for a game and for one minigame", () => {
  const a = new LookStore(file, ["splat", "minigames"]);
  expect(a.set("splat", "ink")).toBe(true);
  expect(a.set("minigames/rocket", "haze")).toBe(true);
  expect(new LookStore(file, ["splat", "minigames"]).picked).toEqual({ splat: "ink", "minigames/rocket": "haze" });
  expect(a.set("splat", "")).toBe(true);
  expect(new LookStore(file, ["splat", "minigames"]).picked).toEqual({ "minigames/rocket": "haze" });
});
test("does not remember nonsense", () => {
  const a = new LookStore(join(dir, "other.json"), ["splat"]);
  for (const [key, look] of [["nothing", "ink"], ["splat", "constructor"], ["splat", 3], [null, "ink"], ["../splat", "ink"], ["splat/a/b", "ink"], ["__proto__", "ink"]]) expect(a.set(key, look)).toBe(false);
  expect(a.picked).toEqual({});
  writeFileSync(join(dir, "broken.json"), "{");
  expect(new LookStore(join(dir, "broken.json"), ["splat"]).picked).toEqual({});
});
test("only the host picks while people are playing", () => {
  const info = { people: 2, phase: "playing", mode: "", host: "ann" };
  expect(mayPick(info, "bob", false)).toBe(false);
  expect(mayPick(info, "", false)).toBe(false);
  expect(mayPick(info, "ann", false)).toBe(true);
  expect(mayPick(info, "bob", true)).toBe(true);
  expect(mayPick({ ...info, openAdmin: true }, "bob", false)).toBe(true);
  expect(mayPick({ ...info, people: 0, host: "" }, "bob", false)).toBe(true);
});
test("every game offers three looks that exist", () => {
  for (const id of allGames) {
    const info = JSON.parse(readFileSync(`games/${id}/game.json`, "utf8")) as { looks?: string[]; rounds?: Record<string, { looks?: string[] }> };
    const lists = info.looks ? [info.looks] : Object.values(info.rounds ?? {}).flatMap((r) => (r.looks ? [r.looks] : []));
    for (const l of lists) { expect(new Set(l).size, id).toBe(3); expect(l.every(isLook), `${id}: ${l}`).toBe(true); }
  }
});
