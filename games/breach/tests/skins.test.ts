import { expect, test } from "vitest";
import { BLOCKS } from "../cave.ts";
import { rulesOf } from "../client/rules.ts";
import { SKINS, dress, say, shift } from "../client/skins.ts";
import { TONES, render } from "../client/sounds.ts";
import { defaultContent, store } from "../library.ts";
import { BreachSim } from "../sim.ts";
import { MATERIALS, SKIN_IDS, SPEC, type SkinId } from "../spec.ts";

const inSkin = (skin: SkinId) => { const c = defaultContent(); c.world.main.skin = skin; return c; };
const OTHERS = SKIN_IDS.filter((id) => id !== "dwarves");
/** What only dwarves say. */
const DWARVISH = /\b(dwar(f|ves)|clans?|mountains?|caves?|forges?|cores?|pickaxe|swords?|bows?|iron|stone|timber|gems?|lava)\b/i;
const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const apart = (a: string, b: string) => { const x = rgb(a), y = rgb(b); return Math.hypot(...x.map((v, i) => v - y[i])); };
const light = (c: string) => { const [r, g, b] = rgb(c); return 0.3 * r + 0.59 * g + 0.11 * b; };

test("dwarves see exactly what is in the settings", () => {
  const c = inSkin("dwarves");
  c.goods.pick2.name = "Big Bertha";
  expect(dress(c)).toEqual(c);
  expect(say("dwarves", "The core of the clan")).toBe("The core of the clan");
});

test.each(OTHERS)("%s have a name of their own for everything", (skin) => {
  const plain = defaultContent(), c = dress(inSkin(skin));
  for (const group of ["blocks", "goods", "classes", "levels"] as const) for (const [id, e] of Object.entries(c[group])) {
    if (id !== "chest") expect(e.name, `${group} ${id}`).not.toBe((plain[group][id] as { name: string }).name);
    expect(e.name, `${group} ${id}`).not.toMatch(DWARVISH);
    // Everything has to fit on its button.
    expect(e.name.length, e.name).toBeLessThanOrEqual(24);
  }
  expect(new Set(Object.values(c.goods).map((g) => g.name)).size).toBe(Object.keys(c.goods).length);
  for (const m of Object.values(c.modes)) expect(m.name + m.about).not.toMatch(DWARVISH);
  for (const m of [...MATERIALS, "gems", "forge", "core", "wall", "clan", "cave", "barricade", "spikes"]) expect(say(skin, m), m).not.toBe(m);
  // Only names and colours change.
  const numbers = (x: unknown) => JSON.parse(JSON.stringify(x, (k, v) => (typeof v === "string" && k !== "kind" ? undefined : v)));
  expect(numbers(c)).toEqual(numbers(plain));
});

test("what the host changes wins from the skin", () => {
  for (const skin of OTHERS) {
    const c = inSkin(skin);
    for (const op of [{ group: "goods", id: "sword3", key: "name", value: "Excalibur of iron" }, { group: "blocks", id: "wood", key: "blockColor", value: "#123456" }]) expect(store.applyOp(c, { op: "set", ...op })).toBeNull();
    store.applyOp(c, { op: "clone", group: "goods", id: "bomb", newId: "big", name: "Iron bomb" });
    const d = dress(c);
    expect([d.goods.sword3.name, d.blocks.wood.blockColor, d.goods.big.name]).toEqual(["Excalibur of iron", "#123456", "Iron bomb"]);
    expect(d.goods.sword2.name).toBe(SKINS[skin].content.goods.sword2.name);
  }
});

test.each(SKIN_IDS)("how to play is right for %s with every setting", (skin) => {
  const sim = new BreachSim();
  for (const teams of [2, 3, 4]) for (const materials of SPEC.world.materials.options) for (const gear of SPEC.world.gear.options) for (const mode of Object.keys(sim.content.modes)) for (const level of Object.keys(sim.content.levels)) {
    const c = inSkin(skin);
    Object.assign(c.world.main, { materials, gear });
    c.modes[mode].teams = teams;
    sim.state.mode = mode; sim.state.level = level;
    const text = JSON.stringify(rulesOf(dress(c), sim.state));
    expect(text).not.toMatch(/undefined|NaN|\ba [aeio]\w/i);
    if (skin !== "dwarves") expect(text).not.toMatch(DWARVISH);
  }
});

test("texts keep their capitals, and longer phrases go first", () => {
  expect(say("penguins", "Your core")).toBe("Your egg");
  expect(say("penguins", "Clan member")).toBe("Colony member");
  expect(say("penguins", "until the cave comes down")).toBe("until the iceberg breaks up");
  expect(say("astronauts", "until the wall falls")).toBe("until the shield drops");
  expect(say("penguins", "Not enough gems")).toBe("Not enough pearls");
  expect(say("astronauts", "Go to your forge first")).toBe("Go to your printer first");
});

test.each(SKIN_IDS)("you can tell everything apart with %s", (skin) => {
  const c = dress(inSkin(skin)), colors = MATERIALS.map((m) => c.blocks[m].blockColor);
  for (const l of Object.values(c.levels)) {
    expect(l.rockColor).toMatch(/^#[0-9a-f]{6}$/);
    expect(light(l.rockColor) - light(l.floorColor), l.name).toBeGreaterThan(25);
    for (const [n, m] of colors.entries()) {
      for (const other of [l.floorColor, ...colors.slice(n + 1)]) expect(apart(m, other), `${m} ${other}`).toBeGreaterThan(45);
      // Pale things in pale rock also have a shape of their own.
      expect(apart(m, l.rockColor), `${m} rock`).toBeGreaterThan(45);
    }
    expect(apart(SKINS[skin].hazard.flow, l.floorColor), "hazard").toBeGreaterThan(45);
  }
  expect(BLOCKS.slice(1).every((b) => c.blocks[b])).toBe(true);
});

test("levels stay different from each other in every skin", () => {
  expect(shift("#dce9f3", "#77696a", "#77696a")).toBe("#dce9f3");
  for (const skin of OTHERS) {
    const c = inSkin(skin);
    c.levels.red = { ...c.levels.mountain, rockColor: "#a04030" };
    const d = dress(c);
    expect(apart(d.levels.red.rockColor, d.levels.mountain.rockColor), skin).toBeGreaterThan(25);
  }
});

test.each(SKIN_IDS)("%s can be heard, and never too loudly", (skin) => {
  expect(Object.keys(TONES[skin]).sort()).toEqual(Object.keys(TONES.dwarves).sort());
  for (const [name, t] of Object.entries(TONES[skin])) {
    const s = render(t, 16000), top = s.reduce((m, v) => Math.max(m, Math.abs(v)), 0), flat = s.filter((v) => Math.abs(v) > 0.97).length / s.length;
    expect(s.every(Number.isFinite), name).toBe(true);
    expect(top, name).toBeGreaterThan(0.02);
    expect(top, name).toBeLessThanOrEqual(1);
    expect(flat, name).toBeLessThan(0.02);
    expect(Math.abs(s.at(-1)!), name).toBeLessThan(0.01);
  }
});
