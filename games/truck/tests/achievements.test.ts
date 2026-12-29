import { expect, test } from "vitest";
import list from "../achievements.ts";
import { defaultContent } from "../library.ts";
import { Trailer, type Fx } from "../schema.ts";
import { TruckSim } from "../sim.ts";
import { titlesOf } from "../titles.ts";

type Story = (Record<string, unknown> & { k: Fx["k"] })[];
/** Who earns this achievement when these things happen? */
function earned(id: string, story: Story, set: (sim: TruckSim) => void = () => {}): string[] {
  const sim = new TruckSim({ content: defaultContent(), rng: () => 0.5 }), memo = new Map(), on = list[id].on as Record<string, (f: object, sim: TruckSim, memo: Map<string, unknown>) => any>;
  sim.toLobby(); for (const p of ["a", "b", "c"]) sim.addPlayer(p, p); sim.startMatch(); set(sim);
  return story.flatMap((f) => on[f.k]?.({ x: 0, y: 0, by: "", n: 0, ...f }, sim, memo) || []);
}
const paid = (id: string, more: object = {}) => ({ k: "paid", id, grade: 70, load: "jelly", left: 1, ...more }) as Story[number];
const times = (n: number, f: Story[number]): Story => Array(n).fill(f);

test("parking very well, and a giraffe that slept all the way", () => {
  expect(earned("glove", [paid("a", { grade: 99 })])).toEqual(["a"]); expect(earned("glove", [paid("a", { grade: 98 })])).toEqual([]);
  expect(earned("shhh", [paid("a", { load: "giraffe" })])).toEqual(["a"]);
  expect(earned("shhh", [paid("a"), paid("a", { load: "giraffe", left: 0.8 }), paid("a", { load: "giraffe", grade: -1 })])).toEqual([]);
});
test("gold", () => {
  expect(earned("gold", [paid("a", { load: "gold" })])).toEqual(["a"]); expect(earned("gold", [paid("a", { load: "gold", grade: -1 })])).toEqual([]);
  const steal: Story = [{ k: "steal", id: "b", by: "a" }], has = (gold: string) => (sim: TruckSim) => { sim.state.trailers.set("g", new Trailer()); sim.state.gold = gold; sim.state.players.get("a")!.trailer = "g"; };
  expect(earned("heist", steal, has("g"))).toEqual(["a"]); expect(earned("heist", steal, has(""))).toEqual([]);
});
test("stealing it back, but only from the thief", () => {
  expect(earned("back", [{ k: "steal", id: "a", by: "b" }, { k: "steal", id: "b", by: "a" }])).toEqual(["a"]);
  expect(earned("back", [{ k: "steal", id: "a", by: "b" }, { k: "steal", id: "c", by: "a" }])).toEqual([]);
});
test("waking giraffes, the last seconds, and a goose", () => {
  expect(earned("alarm", [{ k: "wake", id: "b" }], (s) => { s.state.players.get("a")!.tale.woke = 3; })).toEqual(["a"]);
  expect(earned("bell", [paid("a")], (s) => { s.state.clock = 2; })).toEqual(["a"]); expect(earned("bell", [paid("a")], (s) => { s.state.clock = 5; })).toEqual([]);
  expect(earned("goose", [paid("a"), paid("b")], (s) => { s.state.players.get("b")!.goose = 1; })).toEqual(["b"]);
});
test("things that have to happen more often", () => {
  expect(earned("swim", times(2, { k: "splash", id: "a" }))).toEqual([]); expect(earned("swim", times(4, { k: "splash", id: "a" }))).toEqual(["a"]);
  expect(earned("bangs", times(5, { k: "bang", id: "a" }))).toEqual(["a"]); expect(earned("bangs", [...times(4, { k: "bang", id: "a" }), { k: "hitch", id: "a" }, { k: "bang", id: "a" }])).toEqual([]);
  expect(earned("zoo", ["giraffe", "jelly", "jelly", "piano", "soup", "wheel", "rockets"].map((load) => paid("a", { load })))).toEqual(["a"]);
});
test("everybody has a silly title, and nobody has the same one", () => {
  const p = (o: object = {}) => ({ kos: 100, loads: 1, perfects: 0, stolen: 0, lost: 0, shaves: 0, dents: 0, falls: 0, best: 100, ...o });
  const all = titlesOf([["a", p({ stolen: 4 })], ["b", p({ stolen: 2 })], ["c", p({ kos: 0, loads: 0 })], ...Array.from({ length: 9 }, (_, i) => [`n${i}`, p()] as const)] as never);
  expect(all.size).toBe(12); expect(new Set([...all.values()].map((t) => t.title)).size).toBe(12);
  expect(all.get("a")!.title).toBe("Highway robber"); expect(all.get("b")!.title).not.toBe("Highway robber"); expect(all.get("c")!.title).toBe("Still looking");
});
