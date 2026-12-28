import { expect, test } from "vitest";
import stats from "../stats.ts";

const sim = { state: { seats: ["ann", "bob"] } };
const counted = (id: string, f: { k: string; [key: string]: unknown }) => (stats.list[id].on as any)[f.k]?.(f, sim, new Map()) || null;

test("what empires do counts for the player in their seat", () => {
  expect([counted("systems", { k: "take", at: 3, by: 2, lost: 1 }), counted("gates", { k: "gate", at: 3, by: 1 }), counted("bounced", { k: "bounce", from: 1, to: 2, by: 1 })]).toEqual(["bob", "ann", "ann"]);
  expect([counted("broke", { k: "broke", id: "ann" }), counted("systems", { k: "place", at: 3, by: 2 })]).toEqual(["ann", null]);
  expect(stats.list.share.result!({ score: 61 } as never, {} as never, sim as never, new Map())).toBe(61);
  expect((stats.ko.on.fall as any)({ k: "fall", id: "ann", by: "bob" }, sim, new Map())).toMatchObject({ id: "ann", by: "bob" });
});
