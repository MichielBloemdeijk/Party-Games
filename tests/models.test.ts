import { readFileSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CUPS, STATUES, statueOf } from "../core/client/prizes.ts";

const FILES = ["war", "minigames", "ship", "rare", "prizes"], path = (f: string) => new URL(`../public/models/${f}.glb`, import.meta.url);
/** The first part of such a file says what is in it. */
function names(f: string): string[] {
  const raw = readFileSync(path(f));
  return (JSON.parse(raw.toString("utf8", 20, 20 + raw.readUInt32LE(12))) as { nodes: { name: string }[] }).nodes.map((n) => n.name);
}

describe("models", () => {
  it.each(FILES)("%s is small enough for a phone, and has every model once", (f) => {
    const all = names(f);
    expect(statSync(path(f)).size).toBeLessThan(1.6e6);
    expect(new Set(all).size).toBe(all.length);
  });
  it("has a model for every prize", () => {
    const all = names("prizes");
    for (const n of [...Object.keys(STATUES), ...CUPS, "base", "cupbase"]) expect(all).toContain(n);
  });
  it("knows which statue belongs to a picture", () => {
    expect(new Set(Object.values(STATUES)).size).toBe(Object.keys(STATUES).length);
    expect(statueOf("🐌")).toBe("snail");
    expect(statueOf("?")).toBe("best");
  });
});
