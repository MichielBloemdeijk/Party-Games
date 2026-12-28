import { expect, test } from "vitest";
import list from "../achievements.ts";
import { AROUND, LAND, SIZE } from "../map.ts";
import { BUILD, type Order } from "../rules.ts";
import type { Fx, Note } from "../schema.ts";
import { FlareSim } from "../sim.ts";
import { rngFrom } from "../../../core/shared/random.ts";

/** What happened in which round. `seats` is there when somebody else sits down first. */
type Event = [round: number, f: Partial<Fx | Note> & { k: (Fx | Note)["k"] }, seats?: string[]];
const SEATS = ["ann", "bob", "cat"];
/** Who earns this achievement when these things happen, and then `winner` wins the match? */
function earned(id: string, story: Event[], winner = "", teams = false): string[] {
  const memo = new Map(), a = list[id], on = (a.on ?? {}) as Record<string, (f: object, sim: object, memo: Map<string, unknown>) => any>, state = { seats: SEATS, round: 1, serial: 0 };
  const got = story.flatMap(([round, f, seats]) => { Object.assign(state, { seats: seats ?? state.seats, round, serial: 100 + round }); return on[f.k]?.(f, { state }, memo) || []; });
  // The next planning begins before anybody has won.
  state.serial++;
  const all = { teams, players: state.seats.map((id) => ({ id, place: id === winner ? 1 : 2 })) };
  return [...got, ...(a.result ? all.players.filter((me) => a.result!(me as any, all as any, { state } as any, memo)).map((p) => p.id) : [])];
}
const fall = (id: string, by: string, out = false) => ({ k: "fall", id, by, out }) as const;
const times = (n: number, e: Event): Event[] => Array.from({ length: n }, () => e);

test("going bankrupt", () => {
  expect(earned("broke", [[3, { k: "broke", id: "ann" }]])).toEqual(["ann"]);
  // Losing one fleet is not enough.
  expect(earned("broke", [[3, { k: "wreck", at: 4 }]])).toEqual([]);
});
test("having 25 fleets sent back", () => {
  const back: Event = [3, { k: "bounce", by: 1 }];
  expect(earned("bounce", times(25, back))).toEqual(["ann"]);
  expect(earned("bounce", [...times(24, back), [3, { k: "bounce", by: 2 }]])).toEqual([]);
  // What a stand-in did does not count.
  expect(earned("bounce", [...times(24, back), [4, { k: "bounce", by: 1 }, ["away1", "bob", "cat"]]])).toEqual([]);
});
test("losing your Capital again and again", () => {
  expect(earned("moving", times(4, [3, fall("ann", "bob")]))).toEqual(["ann"]);
  expect(earned("moving", [...times(3, [3, fall("ann", "bob")]), [4, fall("ann", "bob", true)], [5, fall("cat", "bob")]])).toEqual([]);
});
test("winning because the galaxy ends", () => {
  expect(earned("lights", [[60, { k: "end" }]], "ann")).toEqual(["ann"]);
  expect(earned("lights", [[30, fall("bob", "ann", true)]], "ann")).toEqual([]);
  // A draw, and then a normal win in the next galaxy.
  expect(earned("lights", [[60, { k: "end" }], [90, fall("bob", "ann", true)]], "ann")).toEqual([]);
});
test("taking two Capitals at once", () => {
  expect(earned("double", [[5, fall("bob", "ann")], [5, fall("cat", "ann")]])).toEqual(["ann"]);
  expect(earned("double", [[5, fall("bob", "ann")], [5, fall("ann", "cat")], [6, fall("cat", "ann")]])).toEqual([]);
});
test("being gone early", () => {
  expect(earned("tourist", [[15, fall("ann", "bob", true)]])).toEqual(["ann"]);
  expect(earned("tourist", [[10, fall("ann", "bob")], [16, fall("ann", "bob", true)]])).toEqual([]);
});
test("taking a Capital back", () => {
  expect(earned("revenge", [[5, fall("ann", "bob")], [9, fall("bob", "ann")]])).toEqual(["ann"]);
  expect(earned("revenge", [[5, fall("ann", "bob")], [9, fall("cat", "ann")]])).toEqual([]);
  expect(earned("revenge", [[5, fall("ann", "bob")], [5, fall("bob", "ann")]])).toEqual([]);
  // It was the stand-in of Bob, and now Bob is back.
  expect(earned("revenge", [[5, fall("ann", "away1"), ["ann", "away1", "cat"]], [9, fall("bob", "ann"), SEATS]])).toEqual(["ann"]);
});
test("winning after losing your Capital", () => {
  expect(earned("comeback", [[5, fall("ann", "bob")]], "ann")).toEqual(["ann"]);
  expect(earned("comeback", [[5, fall("bob", "ann")]], "ann")).toEqual([]);
  expect(earned("comeback", [[5, fall("ann", "bob")]], "ann", true)).toEqual([]);
});
test("winning without taking a Capital", () => {
  expect(earned("kind", [[5, fall("bob", "cat")]], "ann")).toEqual(["ann"]);
  expect(earned("kind", [[5, fall("bob", "ann")]], "ann")).toEqual([]);
  expect(earned("kind", [], "ann", true)).toEqual([]);
  // Your stand-in did it, but it was your empire.
  expect(earned("kind", [[5, fall("bob", "away1"), ["away1", "bob", "cat"]], [6, { k: "end" }, SEATS]], "ann")).toEqual([]);
});
test("taking a system through a hypergate", () => {
  expect(earned("gate", [[5, { k: "gate", at: 4, by: 2 }]])).toEqual(["bob"]);
  expect(earned("gate", [[5, { k: "take", at: 4, by: 2, lost: 0 }]])).toEqual([]);
});

test("the rules note a fleet that needed a hypergate, once the plan is carried out", () => {
  const at = (q: number, r = 0) => { let i = SIZE >> 1; for (let n = 0; n < Math.abs(q); n++) i = AROUND[i][q > 0 ? 0 : 3]; for (let n = 0; n < r; n++) i = AROUND[i][1]; return i; };
  const move = (from: number, to: number): Order => ({ k: "move", from, to });
  /** Ann has a gate and a fleet far away from Bob, who has the other gate. Cat's system is next to Ann. */
  const play = (...orders: Order[]) => {
    const notes: Note[] = [], sim = new FlareSim({ rng: rngFrom(4), note: (f) => notes.push(f) }), s = sim.state;
    sim.setBots(0); sim.setMode("conquest"); sim.content.modes.conquest.countdown = 0;
    for (const id of SEATS) sim.addPlayer(id, id);
    sim.startMatch(); sim.tick(1 / 60);
    sim.land.fill(LAND.SUN); sim.lanes.fill(63);
    for (let i = 0; i < SIZE; i++) for (const k of ["owners", "ships", "builds", "wrecks"] as const) s[k][i] = 0;
    s.seats.splice(0, 9); s.seats.push(...SEATS);
    const put = (o: number, i: number, build = 0, ship = 0) => { s.owners[i] = o; s.builds[i] = build; s.ships[i] = ship; };
    put(1, at(-5), BUILD.CORE); put(1, at(-4), BUILD.GATE, 2); put(3, at(-3)); put(2, at(3), BUILD.GATE); put(2, at(5), BUILD.CORE); put(3, at(0, 5), BUILD.CORE);
    for (const p of s.players.values()) p.energy = 50;
    (sim as any).beginPlanning();
    expect(orders.map((o) => sim.order("ann", o))).toEqual(orders.map(() => true));
    expect(notes).toEqual([]);
    sim.finish();
    return [s.owners[at(3)], s.owners[at(-3)], notes];
  };
  expect(play(move(at(-4), at(3)))).toEqual([1, 3, [{ k: "gate", at: at(3), by: 1 }]]);
  // Along a lane, with a gate that has nothing to do with it.
  expect(play(move(at(-4), at(-3)))).toEqual([2, 1, []]);
  expect(play({ k: "build", what: "ship1", at: at(-3) })).toEqual([2, 1, []]);
  // Changing your mind leaves no trace.
  expect(play(move(at(-4), at(3)), { k: "undo" }, move(at(-4), at(-3)))).toEqual([2, 1, []]);
});
