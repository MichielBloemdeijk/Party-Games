import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { KEYS, OPENS, SHARED } from "../client/keys.ts";

const core = (f: string) => readFileSync(new URL(`../../../core/client/${f}.ts`, import.meta.url), "utf8");
describe("the keys", () => {
  it("knows which keys belong to every game", () => { for (const [, code] of core("help").matchAll(/e\.code === "(\w+)"/g)) expect(Object.keys(SHARED)).toContain(code); });
  it("uses none of those for something on the ship", () => {
    const own = [...Object.values(KEYS).map((k) => `Key${k}`), ...Object.keys(OPENS)];
    for (const code of own) expect(Object.keys(SHARED), code).not.toContain(code);
  });
  it("gives a key to one thing at a time", () => {
    // These two are never there together with something else on the same key.
    const once = Object.entries(KEYS).filter(([k]) => k !== "in").map(([, v]) => v);
    expect(new Set(once).size).toBe(once.length);
    for (const v of once) expect(Object.keys(OPENS)).not.toContain(`Key${v}`);
  });
});
