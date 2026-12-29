import { describe, expect, it } from "vitest";
import { check, complaints } from "../courses/check.ts";
import { COURSES } from "../courses/index.ts";
import { FIELDS } from "../courses/fields.ts";
import { fieldOf } from "../jackpot.ts";
import { holeFrom } from "../course.ts";
import { store } from "../library.ts";

const holes = Object.entries(COURSES).flatMap(([course, c]) => Object.keys(c.holes).map((id) => [course, id] as const));
describe("every course", () => {
  it("has three holes or more, with ids that no other course uses", () => {
    for (const c of Object.values(COURSES)) expect(Object.keys(c.holes).length).toBeGreaterThanOrEqual(3);
    expect(new Set(holes.map(([, id]) => id)).size).toBe(holes.length); for (const [, id] of holes) expect(id).toMatch(/^[a-z0-9-]{1,24}$/);
  });
  it("fits in what the console can save", () => {
    const content = store.defaultContent();
    for (const [id, h] of Object.entries(content.holes)) expect(store.applyOp(content, { op: "set", group: "holes", id, key: "map", value: h.map }) ?? content.holes[id].map).toBe(holeText(id));
  });
  it.each(holes)("%s: %s can be played by everybody", (_course, id) => { expect(complaints(check(id, 4))).toEqual([]); });
});
const holeText = (id: string) => { const map = [...Object.values(COURSES).map((c) => c.holes), ...Object.values(FIELDS)].flatMap((holes) => Object.entries(holes)).find(([k]) => k === id)![1].map; expect(map.length).toBeLessThanOrEqual(2000); expect((fieldOf(map)?.bare ?? holeFrom(map)).errors).toEqual([]); return map; };
