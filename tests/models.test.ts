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
  it.each(["knight", "mage", "rogue", "barbarian"])("%s has a joint for every skin index after removing the rig controls", (f) => {
    const raw = readFileSync(path(f)), size = raw.readUInt32LE(12);
    const g = JSON.parse(raw.toString("utf8", 20, 20 + size));
    const skin = g.skins[0], count = skin.joints.length;
    expect(g.accessors[skin.inverseBindMatrices].count).toBe(count);
    const attached = new Set<number>(g.scenes[g.scene].nodes);
    for (const i of attached) for (const child of g.nodes[i].children ?? []) attached.add(child);
    for (const joint of skin.joints) {
      expect(attached.has(joint)).toBe(true);
      expect(g.nodes[joint].name).not.toMatch(/IK|control-/);
    }
    for (const mesh of g.meshes) for (const p of mesh.primitives) {
      if (p.attributes.JOINTS_0 === undefined) continue;
      const a = g.accessors[p.attributes.JOINTS_0], view = g.bufferViews[a.bufferView];
      expect(a.componentType).toBe(5121); // The packer writes one byte per joint index.
      const start = 28 + size + view.byteOffset;
      expect(raw.subarray(start, start + view.byteLength).every((i) => i < count)).toBe(true);
    }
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
