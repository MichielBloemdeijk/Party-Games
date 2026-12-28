import { expect, test } from "vitest";
import { SKINS, SKIN_FIELDS, type SkinDef } from "../core/shared/common.ts";
import { mixOf, mixed, withMixes } from "../core/shared/outfit.ts";

const blank = Object.fromEntries(Object.entries(SKIN_FIELDS).map(([k, f]) => [k, f.def]));

test("an outfit that somebody put together fits in its name", () => {
  for (const s of Object.values(SKINS)) {
    const def = { ...blank, ...s } as SkinDef, back = mixed(mixOf(def))!;
    expect({ ...back, name: "", accent: back.accent.toLowerCase() }).toEqual({ ...def, name: "", accent: def.accent.toLowerCase() });
  }
});
test("nothing else becomes an outfit", () => {
  for (const id of ["", "rookie", "mix-", "mix-zzzzab-ffffff", "mix-aaaaab-fffff", "mix-aaaaab-gggggg", "constructor"]) expect(mixed(id)).toBeNull();
});
test("a list with mixes keeps its own outfits", () => {
  const list = withMixes<Record<string, SkinDef>>({ rookie: blank as SkinDef }), id = mixOf({ ...blank, hat: "party" } as SkinDef);
  expect(Object.keys(list)).toEqual(["rookie"]);
  expect(list[id].hat).toBe("party");
  expect(list.nobody).toBeUndefined();
  // Some games change a copy of their settings.
  expect(structuredClone({ skins: list })).toEqual({ skins: { rookie: blank } });
});
