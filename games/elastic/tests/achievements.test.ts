import { expect, test } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import list from "../achievements.ts";
import { IDLE, type Command, type Fx, type Note } from "../schema.ts";
import { ElasticSim } from "../sim.ts";

const DT = 1 / 60;
type Event = Fx | Note;

/** Who earns this achievement, when these things happen at these times? a and b are a pair, and so are c and d. `hits` says when somebody was hit last. */
function earned(id: string, story: [at: number, f: Partial<Event> & { k: Event["k"] }][], hits: Record<string, number> = {}): string[] {
  const memo = new Map(), on = list[id].on as Record<string, (f: object, sim: object, memo: Map<string, unknown>) => any>, pair: Record<string, string> = { a: "b", b: "a", c: "d", d: "c" };
  const sim = { mode: { hangTime: 3 }, bands: { mates: (p: string) => [[pair[p], {}]] }, meta: { get: (p: string) => ({ lastHitAt: hits[p] ?? -99 }) } };
  return story.flatMap(([time, f]) => on[f.k]?.(f, { ...sim, time }, memo) || []);
}

/** The real rules, with two pairs of people on a floor that stays: a and b against c and d. b hangs over the edge if you put them at 18. */
function match() {
  const seen: Event[] = [], see = (f: Event) => { seen.push(f); }, sim = new ElasticSim({ emit: see, note: see, rng: rngFrom(1) }), ids = ["a", "b", "c", "d"];
  Object.assign(sim.content.modes.pairs, { countdown: 0, crumbleAfter: 0 }); sim.content.world.main.spawnShield = 0;
  sim.setBots(0); sim.toLobby();
  for (const id of ids) sim.addPlayer(id, id);
  ids.forEach((id, i) => sim.setProfile(id, { team: i < 2 ? 1 : 2 }));
  sim.setBots(0); sim.startMatch();
  const put = (id: string, x: number, y: number) => Object.assign(sim.state.players.get(id)!, { x, y, vx: 0, vy: 0, mx: 0, my: 0 });
  put("a", 0, 0); put("b", 2, 0); put("c", 0, 9); put("d", 2, 9);
  const run = (seconds: number, cmds: Record<string, Partial<Command>> = {}) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) { for (const id of ids) sim.apply(id, { ...IDLE, ...cmds[id] }, DT); sim.tick(DT); }
  };
  const notes = (k: Event["k"]) => seen.filter((f) => f.k === k);
  return { sim, put, run, notes };
}

test("yanking your partner to their doom", () => {
  expect(earned("oops", [[1, { k: "yank", id: "a", to: ["b"] }], [1.5, { k: "fall", id: "a" }], [1.5, { k: "fall", id: "b" }]])).toEqual(["a"]);
  expect(earned("oops", [[1, { k: "yank", id: "a", to: ["b"] }], [2.5, { k: "fall", id: "b" }]])).toEqual([]);
  // A rescue attempt that did not help.
  expect(earned("oops", [[1, { k: "yank", id: "a", to: ["b"] }], [1, { k: "attempt", id: "a", who: ["b"] }], [1.5, { k: "fall", id: "b" }]])).toEqual([]);
});
test("winning without falling", () => {
  const wins = (place: number, ...happened: [string, Partial<Event>][]) => {
    const memo = new Map(), on = list.dry.on as Record<string, (f: object, sim: object, memo: Map<string, unknown>) => void>;
    for (const [k, f] of happened) on[k](f, {}, memo);
    return list.dry.result!({ id: "a", name: "a", bot: false, team: 1, place, score: 1, wins: 1, falls: 0 }, {} as never, {} as never, memo);
  };
  expect([wins(1), wins(1, ["fall", { id: "c" }]), wins(2)]).toEqual([true, true, false]);
  expect([wins(1, ["fall", { id: "a" }]), wins(1, ["swap", { id: "a" }])]).toEqual([false, false]);
});
test("bowling over five people with one yank", () => {
  const bowl = (at: number, ...to: string[]) => to.map((id): [number, Note] => [at, { k: "bowl", id: "a", to: id }]), yank = (at: number): [number, Fx] => [at, { k: "yank", id: "a", to: ["b"] }];
  expect(earned("bowling", [yank(1), ...bowl(1.1, "c", "d", "e", "f", "g")])).toEqual(["a"]);
  expect(earned("bowling", [yank(1), ...bowl(1.1, "c", "d", "e"), yank(3), ...bowl(3.1, "f", "g")])).toEqual([]);
  expect(earned("bowling", [yank(1), ...bowl(1.1, "c", "d", "e", "f", "c")])).toEqual([]);
});
test("knocking off six groups together", () => {
  const out = (...by: string[]) => by.map((id): [number, Fx] => [1, { k: "out", id: "c", by: id }]);
  expect(earned("cleaning", out("a", "b", "a", "a", "b", "a", "a"))).toEqual(["a", "b"]);
  expect(earned("cleaning", out("a", "b", "a", "a", "b", "", "c"))).toEqual([]);
});
test("falling without any help", () => {
  expect(earned("ourselves", [[20, { k: "out", id: "a", by: "" }]], { a: 5, c: 19 })).toEqual(["a", "b"]);
  expect(earned("ourselves", [[20, { k: "out", id: "a", by: "c" }]], { a: 5 })).toEqual([]);
  // Whoever hit them has left since.
  expect(earned("ourselves", [[20, { k: "out", id: "a", by: "" }]], { b: 18 })).toEqual([]);
});
test("saving a partner", () => {
  expect(earned("lifeline", [[1, { k: "save", id: "a", who: ["b", "e"] }]])).toEqual(["a"]);
  expect(earned("lifeline", [[1, { k: "yank", id: "a", to: ["b"] }]])).toEqual([]);
});

test("the rules tell a save from any other yank", () => {
  const g = match(); g.put("b", 4, 0); g.run(DT, { a: { yank: true } });
  expect([g.notes("yank").length, g.notes("save")]).toEqual([1, []]);
  g.run(2.5); g.put("a", 14, 0); g.put("b", 18, 0); g.run(0.2); g.run(DT, { a: { yank: true } });
  expect(g.notes("save")).toEqual([]);
  g.run(0.5);
  expect(g.notes("save")).toEqual([{ k: "save", id: "a", who: ["b"] }]);
});
test("the rules tell who was bowled over, and by whose yank", () => {
  const g = match(); g.put("b", 4, 0); g.put("c", 2, 0.4); g.put("d", 2, 3); g.run(DT, { a: { yank: true } }); g.run(0.3);
  expect(g.notes("bowl")).toEqual([{ k: "bowl", id: "a", to: "c" }]);
});
test("whoever is dragged into the depth bowls for nobody", () => {
  const g = match(); g.put("b", 4, 0); g.run(DT, { a: { yank: true } }); g.run(2.5);
  // a dangles until the time is up, and c stands in the way of b.
  g.put("b", 14, 0); g.put("a", 18, 0); g.run(0.1);
  g.sim.state.players.get("a")!.hang = DT; g.put("b", 13, 0); g.put("c", 14.6, 0.3); g.run(0.3);
  expect([g.notes("hit").length, g.notes("bowl")]).toEqual([1, []]);
});
test("leaving halfway and coming back is noticed, also while you dangle", () => {
  const g = match(); g.put("a", 14, 0); g.put("b", 18, 0); g.run(0.2);
  g.sim.leaveMatch("b"); g.sim.enter("b");
  expect([g.notes("swap"), g.notes("fall")]).toEqual([[{ k: "swap", id: "b" }, { k: "swap", id: "b" }], []]);
});
