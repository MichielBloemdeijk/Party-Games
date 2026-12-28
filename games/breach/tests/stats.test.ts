import { expect, test } from "vitest";
import { CELL } from "../cave.ts";
import stats from "../stats.ts";

const players = new Map(["ann 1", "bob 2", "cat 1", "bot 2"].map((p) => { const [id, team] = p.split(" "); return [id, { id, team, bot: id === "bot" }]; }));
const sim = { state: { players }, sameTeam: (a: { team: string }, b: { team: string }) => a.team === b.team };
const counted = (id: string, f: { k: string; [key: string]: unknown }) => (stats.list[id].on as any)[f.k]?.(f, sim, new Map()) || null;

test("digging, building and breaking", () => {
  expect([counted("dug", { k: "gone", was: CELL.DIRT, id: "ann" }), counted("dug", { k: "gone", was: 250, id: "ann" }), counted("chests", { k: "gone", was: CELL.CHEST, id: "ann" })]).toEqual(["ann", null, "ann"]);
  expect([counted("built", { k: "build", id: "ann" }), counted("cores", { k: "broke", id: "ann", team: 2 })]).toEqual(["ann", "ann"]);
});
test("hazards and bombs", () => {
  const sank = (id: string, by: string) => ({ k: "sank", id, by });
  expect([counted("pushed", sank("bob", "ann")), counted("pushed", sank("cat", "ann")), counted("pushed", sank("bot", "ann")), counted("pushed", sank("bob", ""))]).toEqual(["ann", null, null, null]);
  expect([counted("sank", sank("bob", "")), counted("sank", sank("bob", "ann")), counted("own", { k: "ko", id: "ann", by: "ann" })]).toEqual(["bob", null, "ann"]);
});
