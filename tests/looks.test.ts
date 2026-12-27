import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, expect, test } from "vitest";
import { LookStore, mayPick } from "../core/server/looks.ts";
import { allGames } from "../core/server/games.ts";
import { defaultLooks, isLook, lookFor } from "../core/shared/looks.ts";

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

test("every game and minigame starts with its chosen look, with a matching preview", () => {
  const games = Object.fromEntries(allGames.map((id) => [id, JSON.parse(readFileSync(`games/${id}/game.json`, "utf8"))]));
  const defaults = defaultLooks(games);
  expect(defaults).toMatchObject({
    breach: "torch", crumble: "pixel", flare: "haze", ship: "felt",
    "minigames/rocket": "print", "minigames/sheep": "felt", "minigames/airlock": "line",
    "minigames/chairs": "print", "minigames/chute": "flat", "minigames/blanket": "felt",
    "minigames/behind": "haze", "minigames/walkies": "felt", "minigames/shade": "line",
  });
  for (const [id, game] of Object.entries(games)) {
    for (const key of game.looks ? [id] : Object.keys(game.rounds).map((mode) => `${id}/${mode}`)) {
      const look = lookFor({}, defaults, [key]);
      expect(isLook(look), key).toBe(true);
      expect(readFileSync(`public/looks/${key.replace("/", "-")}-${look}.webp`).length).toBeGreaterThan(0);
    }
  }
});

test("saved looks beat defaults and a deliberate original survives a restart", () => {
  const path = join(dir, "host.json"), key = "minigames/rocket", copy = "minigames/copy";
  const defaults = { [key]: "print", ship: "felt" } as const;
  writeFileSync(path, JSON.stringify({ [key]: "ink" }));
  const host = new LookStore(path, ["minigames", "ship"]);
  expect(lookFor(host.picked, defaults, [copy, key])).toBe("ink");
  expect(host.set(copy, "now")).toBe(true);
  const reopened = new LookStore(path, ["minigames", "ship"]);
  expect(lookFor(reopened.picked, defaults, [copy, key])).toBe("");
  expect(lookFor(reopened.picked, defaults, [key])).toBe("ink");
  expect(lookFor(reopened.picked, defaults, ["ship"])).toBe("felt");
  expect(reopened.picked).not.toHaveProperty("ship");
  expect(reopened.set(key, "")).toBe(true);
  expect(lookFor(reopened.picked, defaults, [key])).toBe("print");
  expect(lookFor({}, defaults, ["unknown"])).toBe("");
});
