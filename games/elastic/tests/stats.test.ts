import { expect, test } from "vitest";
import { compare } from "../../../core/shared/fair.ts";
import { rngFrom } from "../../../core/shared/random.ts";
import { store } from "../library.ts";
import type { Fx, Note } from "../schema.ts";
import { ElasticSim } from "../sim.ts";
import stats from "../stats.ts";

type Event = Fx | Note;
type On = Record<string, (f: object, sim: object, memo: Map<string, unknown>) => any>;

/** a and b are a pair, c and d too, and x and y are two bots. `by` is who hit everybody last. */
const pair: Record<string, string> = { a: "b", b: "a", c: "d", d: "c", x: "y", y: "x" };
const fake = (by: string) => ({
  time: 20, mode: { hangTime: 3 }, state: { players: new Map(Object.keys(pair).map((id) => [id, { bot: id >= "x" }])) },
  bands: { mates: (p: string) => [[pair[p], {}]], blame: () => by }, meta: { get: () => ({ lastHitAt: by ? 19 : -99 }) },
});
function counted(id: string, f: Partial<Event> & { k: Event["k"] }, by = ""): unknown { return (stats.list[id].on as On)[f.k]?.(f, fake(by), new Map()) || null; }
/** Who gets the point for each of these falls, in one match. */
function points(...falls: [id: string, by: string][]): string[] {
  const memo = new Map();
  return falls.map(([id, by]) => (stats.ko.on as On).fall({ k: "fall", id }, fake(by), memo).by);
}

test("partners take turns, whoever of them the rules name", () => {
  expect(points(["c", "a"], ["d", "a"], ["c", "a"], ["d", "a"])).toEqual(["a", "b", "a", "b"]);
  expect(points(["c", "b"], ["d", "b"], ["c", "a"])).toEqual(["b", "a", "a"]);
  // Bots are worth nothing, so they don't use up a turn.
  expect(points(["x", "a"], ["c", "a"], ["y", "a"], ["d", "a"])).toEqual(["a", "a", "b", "b"]);
  expect(points(["c", ""], ["c", "x"])).toEqual(["", "x"]);
});
test("knocking off a group counts for all partners, unless they are all bots", () => {
  expect([counted("groups", { k: "out", id: "c", by: "a" }), counted("groups", { k: "out", id: "x", by: "a" }), counted("groups", { k: "out", id: "c", by: "" })]).toEqual([["a", "b"], null, null]);
});
test("saving, bowling and yanking", () => {
  expect([counted("saves", { k: "save", id: "a", who: ["b", "e"] }), counted("yanks", { k: "yank", id: "a", to: ["b"] })]).toEqual([{ a: 2 }, "a"]);
  expect([counted("bowled", { k: "bowl", id: "a", to: "c" }), counted("bowled", { k: "bowl", id: "a", to: "x" })]).toEqual(["a", null]);
});
test("your own fault", () => {
  expect([counted("alone", { k: "out", id: "a", by: "" }), counted("alone", { k: "out", id: "a", by: "c" }, "c")]).toEqual([["a", "b"], null]);
  const memo = new Map(), on = stats.list.oops.on as On;
  on.yank({ k: "yank", id: "a", to: ["b"] }, fake(""), memo);
  expect(on.fall({ k: "fall", id: "b" }, fake(""), memo)).toBe("a");
});

test("the real rules: a pair that is swept off gives both partners one", () => {
  const kos: object[] = [], groups: unknown[] = [], memo = new Map(), ids = ["a", "b", "c", "d"];
  const sim: ElasticSim = new ElasticSim({ rng: rngFrom(1), emit: (f) => { if (f.k === "fall") kos.push((stats.ko.on as On).fall(f, sim, memo)); if (f.k === "out") groups.push((stats.list.groups.on as On).out(f, sim, new Map())); } });
  Object.assign(sim.content.modes.pairs, { countdown: 0, crumbleAfter: 0 }); sim.content.world.main.spawnShield = 0;
  sim.setBots(0); sim.toLobby();
  for (const id of ids) sim.addPlayer(id, id);
  ids.forEach((id, i) => sim.setProfile(id, { team: i < 2 ? 1 : 2 }));
  sim.setBots(0); sim.startMatch();
  const put = (id: string, x: number, y: number) => Object.assign(sim.state.players.get(id)!, { x, y, vx: 0, vy: 0, mx: 0, my: 0 });
  put("a", 0, 0); put("b", 2, 0); put("c", 14, 0); put("d", 14, 2);
  sim.tick(1 / 60);
  sim.push("c", 1, 0, 1, "a");
  put("c", 40, 0); put("d", 40, 2);
  for (let i = 0; i < 120; i++) { for (const id of ids) sim.apply(id, { mx: 0, my: 0, aim: 0, yank: false }, 1 / 60); sim.tick(1 / 60); }
  expect(kos).toHaveLength(2);
  expect(kos).toEqual(expect.arrayContaining([expect.objectContaining({ by: "a" }), expect.objectContaining({ by: "b" })]));
  expect(groups).toEqual([["a", "b"]]);
});

test("which settings still count", () => {
  const odd = (mode: string, change: object) => { const c = store.defaultContent(); Object.assign(c.modes[mode], change); return compare(store, store.defaultContent(), c, mode).odd.map((o) => o.key); };
  for (const mode of ["pairs", "trios"]) expect(odd(mode, { timeLimit: 300, winsNeeded: 3, botGroups: 2, teams: 2 })).toEqual([]);
  expect([odd("pairs", { timeLimit: 20 }), odd("pairs", { yankKnock: 20 }), odd("pairs", { crumbleAfter: 0 })]).toEqual([["timeLimit"], ["yankKnock"], ["crumbleAfter"]]);
});
