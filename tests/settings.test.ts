import { describe, expect, test } from "vitest";
import { find } from "../core/client/find-settings.ts";
import { allGames } from "../core/server/games.ts";
import type { Field } from "../core/shared/fields.ts";
import { every, fine, num } from "../core/shared/fields.ts";
import type { GameDef } from "../core/shared/game.ts";
import { rngFrom } from "../core/shared/random.ts";
import { nearest, stepsOf } from "../core/shared/steps.ts";

type Entries = Record<string, Record<string, Record<string, unknown>>>;
const storeOf = async (id: string) => ((await import(`../games/${id}/game.ts`)).default as GameDef<any, any>).store;

describe("the values that the console offers", () => {
  test.each(allGames)("of %s are possible, far enough apart, and have the normal one", async (id) => {
    const store = await storeOf(id), content = store.defaultContent() as Entries;
    for (const [group, entries] of Object.entries(content)) for (const [key, f] of Object.entries(store.fieldsOf(group))) {
      if (f.type !== "num") continue;
      const all = Object.values(entries).map((e) => e[key] as number);
      for (const normal of new Set([undefined, ...all])) {
        const steps = stepsOf(f, normal, all), name = `${group}.${key} ${normal}: ${steps.slice(0, 60).join(" ")}`;
        expect(steps.every((v, i) => v >= f.min && v <= f.max && (!i || v > steps[i - 1])), name).toBe(true);
        if (normal !== undefined) expect(steps, name).toContain(normal);
        if (f.min <= 0 && f.max >= 0) expect(steps, name).toContain(0);
        if (f.step) continue;
        expect(steps.length, name).toBeLessThan(45);
        // Nothing like 3.75, except for what the makers of the game chose.
        const own = [f.min, f.max, normal];
        expect(steps.filter((v) => !own.includes(v) && Number(v.toPrecision(2)) !== v), name).toEqual([]);
      }
    }
  });

  test("are few, round, and further apart where the number is larger", () => {
    expect(stepsOf(fine(1, 0, 3), 1, [1])).toEqual([0, 0.25, 0.3, 0.4, 0.5, 0.6, 0.8, 1, 1.2, 1.5, 2, 2.5, 3]);
    // The normal value takes the place of the round one next to it.
    expect(stepsOf(num(3.8, 0, 6), 3.8, [3.8])).toEqual([0, 1, 1.2, 1.5, 2, 2.5, 3, 3.8, 5, 6]);
  });
  test("are whole for what you count, and all of them when there are few", () => {
    expect(stepsOf(num(1, 1, 30), 1, [1])).toEqual([1, 2, 3, 4, 5]);
    expect(stepsOf(num(12, 0, 200), 12, [12])).toEqual([0, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60]);
    expect(stepsOf(num(-1, -4, 4), -1, [-1])).toEqual([-4, -3, -2, -1, 0, 1, 2, 3, 4]);
  });
  test("go up to five times what is in the game, or everything", () => {
    expect(stepsOf(num(5, 0, 9999), 5, [5]).at(-1)).toBe(25);
    expect(stepsOf(num(0.05, 0, 1), 0.05, [0.05]).at(-1)).toBe(1);
  });
  test("can have steps of their own", () => expect(stepsOf(every(30, num(0, 0, 120)), 75, [0, 75])).toEqual([0, 30, 60, 75, 90, 120]));
  test("take what somebody types to the closest one", () => expect([0.3, 1.4, 1.6, 99].map((v) => nearest([0, 1, 2, 5], v))).toEqual([0, 1, 2, 3]));
});

// The first mode is the one that a game opens with, before it has made everything.
test.each(allGames)("%s opens whatever the console did to its first mode", async (id) => {
  const def = (await import(`../games/${id}/game.ts`)).default as GameDef<any, any>, base = def.store.defaultContent() as Entries, first = Object.keys(base.modes)[0];
  for (const [key, f] of Object.entries(def.store.fieldsOf("modes"))) {
    if (f.type !== "num") continue;
    const steps = stepsOf(f, base.modes[first][key] as number, Object.values(base.modes).map((e) => e[key] as number));
    for (const value of [steps[0], steps.at(-1)!]) {
      const content = def.store.defaultContent();
      content.modes[first][key] = value;
      expect(() => { const sim = def.create({ content, rng: rngFrom(1), emit: () => {}, tell: () => {} }); sim.setBots(3); sim.startMatch(); sim.tick(1 / 60); }, `${key} ${value}`).not.toThrow();
    }
  }
}, 60_000);

describe("searching the settings", async () => {
  const words = (k: string) => k.replace(/([A-Z])/g, " $1").toLowerCase();
  const items = Object.fromEntries(await Promise.all(["crumble", "splat"].map(async (id) => {
    const store = await storeOf(id), content = store.defaultContent() as Entries;
    return [id, Object.keys(content).flatMap((group) => Object.entries(store.fieldsOf(group)).map(([key, f]: [string, Field]) => ({ id: `${group}.${key}`, label: words(key), place: group, help: f.help })))] as const;
  })));
  const best = (game: string, query: string, n = 4) => find(query, items[game]).slice(0, n).map((r) => r.item.id);

  test.each([
    ["crumble", "respawn delay", "world.respawnDelay"],
    // Other words for it.
    ["crumble", "walk faster", "classes.moveSpeed"], ["crumble", "loud", "view.volume"], ["crumble", "ammo", "weapons.magazine"], ["crumble", "how long is a match", "modes.timeLimit"], ["splat", "jump higher", "classes.jumpSpeed"], ["splat", "helicopter", "streaks.heliAt"],
    // Typos.
    ["crumble", "respwan", "modes.respawn"], ["crumble", "dammage", "weapons.damage"], ["crumble", "veloctiy", "weapons.speed"],
    // Half a word, and two words without a space.
    ["crumble", "cool", "world.cooldownScale"], ["crumble", "friendlyfire", "modes.friendlyFire"], ["crumble", "knockScale", "world.knockScale"],
  ])("%s: %s", (game, query, id) => expect(best(game, query)).toContain(id));

  test("puts the very words first, and leaves out what only looks like them", () => {
    expect(best("crumble", "screen shake", 1)).toEqual(["view.shake"]);
    expect(best("crumble", "speed", 99)).not.toContain("levels.seed");
    expect(best("crumble", "ice", 99)).not.toContain("world.practice");
    expect(best("crumble", "xyzzy")).toEqual([]);
  });
  test("a tab has everything that is in it", () => expect(best("crumble", "bots", 99)).toEqual(expect.arrayContaining(items.crumble.filter((f) => f.place === "bots").map((f) => f.id))));
});
