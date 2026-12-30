import { describe, expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import type { MatchResult } from "../../../core/shared/result.ts";
import { lies } from "../ball.ts";
import { defaultContent } from "../library.ts";
import { OneBall, PART, both, pairOf, turnOf } from "../oneball.ts";
import { lessonOf } from "../practice.ts";
import { IDLE, STAGE, type Command, type Fx, type Player } from "../schema.ts";
import { GolfSim, POINTS } from "../sim.ts";

const content = defaultContent(), DT = 1 / 60, mode = content.modes.oneball; for (const m of Object.values(content.modes)) m.countdown = 0;
function match(names: string[], { bots = 0, level = "garden", seed = 3, start = true } = {}) {
  const fx: Fx[] = [], sim = new OneBall({ content, rng: rngFrom(seed), emit: (f) => fx.push(f) }), s = sim.state, get = (id: string) => s.players.get(id)!;
  sim.setBots(bots); sim.toLobby(); sim.setMode("oneball"); sim.setLevel(level);
  for (const n of names) sim.addPlayer(n, n.toUpperCase());
  let result: MatchResult | undefined; sim.onResult = (r) => { result = r; };
  const hands = new Map<string, Partial<Command>>();
  /** Everybody holds what they do, like the room does with their inputs. */
  const run = (seconds: number, until: () => boolean = () => false) => { for (let t = 0; t < seconds && !until(); t += DT) { for (const n of names) if (s.players.has(n)) sim.apply(n, { ...IDLE, turn: turnOf(s, get(n)), ...hands.get(n) }, DT); sim.tick(DT); } };
  const go = () => { sim.startMatch(); run(5, () => s.phase === "playing" && s.stage === STAGE.play); run(DT * 2); };
  if (start) go();
  const pairs = () => { const all = new Map<number, string[]>(); for (const [id, p] of s.players) if (p.inGame) all.set(p.team, [...(all.get(p.team) ?? []), id]); return [...all.values()]; };
  const parts = (id: string) => { const two = pairOf(s, id); return { aims: two.find(([, p]) => p.part === PART.aim)![0], pulls: two.find(([, p]) => p.part === PART.power)![0] }; };
  return { sim, s, fx, get, hands, run, go, pairs, parts, result: () => result, rest: (id: string) => run(12, () => lies(get(id), sim.rules) && get(id).until > 0) };
}
const same = (a: Player, b: Player) => { for (const k of ["x", "y", "vx", "vy", "shots", "wet", "sunk", "kos", "came", "until", "ghost"] as const) expect(a[k], k).toBe(b[k]); };

describe("who play together", () => {
  it.each([[1, 0, 4], [1, 7, 8], [1, 8, 10], [2, 0, 4], [2, 8, 10], [3, 0, 4], [5, 0, 6], [5, 8, 12], [7, 3, 10], [11, 0, 12], [12, 8, 12]])("%i people and %i bots make %i", (people, bots, all) => {
    const m = match(Array.from({ length: people }, (_, i) => `p${i}`), { bots });
    expect(m.s.players.size).toBe(all); for (const two of m.pairs()) expect(two).toHaveLength(2);
  });
  it("puts two people together before bots", () => { const m = match(["a", "b", "c"], { bots: 5 }); expect(m.pairs().filter((two) => two.every((id) => m.get(id).bot))).toHaveLength(2); });
  it("lets you choose your partner in the lobby", () => {
    const m = match(["a", "b", "c", "d"], { start: false }); m.sim.setProfile("c", { team: 2 }); m.sim.setProfile("a", { team: 2 }); m.sim.setProfile("b", { team: 1 }); m.go();
    expect(m.get("a").team).toBe(m.get("c").team); for (const two of m.pairs()) expect(two).toHaveLength(2);
  });
  it("gives the bots back when you choose another mode, and everybody their own ball", () => {
    const m = match(["a", "b"], { bots: 5, start: false }); m.sim.setMode("rush"); expect(m.s.botCount).toBe(5); m.sim.startMatch(); m.sim.tick(DT);
    for (const p of m.s.players.values()) expect(p.part).toBe(0);
    const at = [...m.s.players.values()].map((p) => `${p.x} ${p.y}`); expect(new Set(at).size).toBe(at.length);
  });
  it("plays with as many pairs as the host chooses, or more when there are too many people", () => {
    const m = match(["a", "b"], { bots: 3, start: false }); m.sim.setSplit(5); expect(m.s.players.size).toBe(10); m.go(); expect(m.pairs()).toHaveLength(5); for (const two of m.pairs()) expect(two).toHaveLength(2);
    // During a match it starts again with the new number.
    m.sim.setSplit(3); m.sim.tick(DT); expect(m.pairs()).toHaveLength(3);
    m.sim.toLobby(); m.sim.setBots(6); expect([m.s.split, m.s.players.size]).toEqual([4, 8]);
    m.sim.setSplit(0); expect(m.sim.suits).toBe(true); m.sim.setSplit(1); expect(m.sim.suits).toBe(false);
    const many = match(["a", "b", "c", "d", "e"], { start: false }); many.sim.setSplit(2); many.go(); expect(many.pairs()).toHaveLength(3);
  });
  it("adds and removes bots per pair", () => {
    const m = match(["a", "b"], { bots: 4, start: false }); expect(m.s.botCount).toBe(4); m.sim.setBots(5); expect(m.s.botCount).toBe(6); m.sim.setBots(5); expect(m.s.botCount).toBe(4); m.sim.setBots(3); m.sim.setBots(1); m.sim.setBots(0); expect(m.s.botCount).toBe(2);
  });
});

describe("one shot of two people", () => {
  it("goes when both have let go, the way of one and as hard as the other, and then they swap", () => {
    const m = match(["a", "b"]), { aims, pulls } = m.parts("a"); same(m.get("a"), m.get("b"));
    m.hands.set(aims, { hit: true, aim: -1.2, power: 0.9 }); m.hands.set(pulls, { hit: true, aim: 2, power: 0.6 }); m.run(0.5);
    // Everybody sees what the other one does.
    expect(m.get(aims).aim).toBeCloseTo(-1.2); expect(m.get(pulls).pull).toBeCloseTo(0.6); expect(m.get("a").shots).toBe(0);
    m.hands.set(aims, { done: true, aim: -1.3, power: 0.9 }); m.run(0.5); expect(m.get(aims).set).toBe(true); expect(m.get("a").shots).toBe(0);
    m.hands.set(pulls, { done: true, aim: 2, power: 0.7 }); m.run(DT * 2);
    expect(m.fx.filter((f) => f.k === "hit" && pairOf(m.s, "a").some(([id]) => id === f.id))).toMatchObject([{ a: -1.3, power: 0.7 }]);
    expect(m.get("a").shots).toBe(1); same(m.get("a"), m.get("b")); expect(m.parts("a")).toEqual({ aims: pulls, pulls: aims });
  });
  it("lets you change your mind until the other one lets go", () => {
    const m = match(["a", "b"]), { aims, pulls } = m.parts("a");
    m.hands.set(aims, { done: true, aim: 1 }); m.run(0.2); m.hands.set(aims, { hit: true, aim: 2 }); m.hands.set(pulls, { done: true, power: 0.5 }); m.run(0.2);
    expect(m.get("a").shots).toBe(0); m.hands.set(aims, { done: true, aim: 2 }); m.run(DT * 2); expect(m.get("a").shots).toBe(1);
  });
  it("does not wait long: after the clock it goes by itself", () => {
    const m = match(["a", "b"]); m.run(mode.turnTime + 4, () => m.get("a").shots > 0); expect(m.get("a").shots).toBe(1); expect(m.fx.filter((f) => f.k === "slept")).toHaveLength(2);
    m.rest("a"); const { aims } = m.parts("a"), from = m.s.clock; m.hands.set(aims, { done: true, aim: 0 }); m.run(20, () => m.get("a").shots > 1); expect(m.s.clock - from).toBeLessThan(mode.turnHurry + 0.1);
  });
  it("hears nothing that was meant for the last shot", () => {
    const m = match(["a", "b"]), old = turnOf(m.s, m.get("a")); for (const n of ["a", "b"]) m.hands.set(n, { done: true, aim: -1.5, power: 0.1, turn: old });
    m.run(0.1); expect(m.get("a").shots).toBe(1); m.run(4); expect(m.get("a").shots).toBe(1); expect(m.get("a").set || m.get("b").set).toBe(false);
  });
  it("takes over for somebody who fell asleep, until they touch the screen", () => {
    const m = match(["a", "b"]); let took = 0;
    // b always does their part at once, and a never does anything.
    for (let n = 0; n < 4 && !m.get("a").sunk; n++) { m.rest("a"); if (m.get("a").sunk) break; const shots = m.get("a").shots, from = m.s.clock; m.hands.set("b", { done: true, aim: Math.PI / 2, power: 0.08 }); m.run(15, () => m.get("a").shots > shots); took = m.s.clock - from; }
    expect(took).toBeGreaterThan(0.3); expect(took).toBeLessThan(mode.turnHurry - 0.3);
    m.rest("a"); m.hands.set("a", { hit: true, aim: 0.5, power: 0.5 }); m.hands.delete("b"); m.run(1); expect(m.get("a").set).toBe(false);
  });
});

describe("a bot as partner", () => {
  it("shows a power while you aim, but waits until you let go", () => {
    const m = match(["a"], { bots: 3 }); m.sim.setBotLevel("hard"); while (m.get("a").part !== PART.aim) { m.hands.set("a", { done: true, power: 0.2 }); m.run(12, () => m.get("a").part === PART.aim); } m.hands.clear(); m.rest("a");
    const shots = m.get("a").shots, bot = m.parts("a").pulls; m.hands.set("a", { hit: true, aim: -Math.PI / 2 }); m.run(3); expect(m.get("a").shots).toBe(shots); expect(m.get(bot).pull).toBeGreaterThan(0.05);
    m.hands.set("a", { done: true, aim: -Math.PI / 2 }); const from = m.s.clock; m.run(5, () => m.get("a").shots > shots); expect(m.s.clock - from).toBeLessThan(2); expect(m.s.clock - from).toBeGreaterThan(0.2);
  });
  it.each(["easy", "medium", "hard"])("aims in time for you: %s", (level) => {
    const m = match(["a"], { bots: 3 }); m.sim.setBotLevel(level); while (m.get("a").part !== PART.power) { m.hands.set("a", { done: true, aim: -1.5 }); m.run(12, () => m.get("a").part === PART.power); } m.hands.clear(); m.rest("a");
    const from = m.s.clock; m.run(8, () => m.get(m.parts("a").aims).set); expect(m.s.clock - from).toBeLessThan(5.5); expect(m.fx.some((f) => f.k === "slept")).toBe(false);
  });
});

describe("leaving and coming back", () => {
  it("puts a bot in the place of somebody who leaves, on the same ball and with the same half", () => {
    const m = match(["a", "b"], { bots: 2 }), { aims, pulls } = m.parts("a"); m.hands.set(aims, { done: true, aim: -1.5 }); m.hands.set(pulls, { done: true, power: 0.5 }); m.run(1);
    const { team, part, x, y } = m.get("a"); m.get("a").kos = m.get("b").kos = 7; m.sim.removePlayer("a"); m.run(DT);
    const two = pairOf(m.s, "b"); expect(two).toHaveLength(2); expect(two[1][1].bot).toBe(true); same(two[0][1], two[1][1]); expect(two[1][1]).toMatchObject({ team, part, kos: 7 }); expect(Math.hypot(two[1][1].x - x, two[1][1].y - y)).toBeLessThan(1);
    // And back in, with who they played with.
    const at = { x: m.get("b").x, y: m.get("b").y }, all = m.s.players.size; m.sim.addPlayer("a", "A"); m.get("a").team = m.get("b").team; m.sim.enter("a"); m.run(DT);
    expect(m.s.players.size).toBe(all); expect(pairOf(m.s, "a").map(([id]) => id).sort()).toEqual(["a", "b"]); same(m.get("a"), m.get("b")); expect(m.get("a").kos).toBe(7); expect(Math.hypot(m.get("a").x - at.x, m.get("a").y - at.y)).toBeLessThan(1);
  });
  it("still plays when both leave, and when somebody goes to the menu", () => {
    const m = match(["a", "b", "c"], { bots: 1 }); m.run(2); m.sim.leaveMatch("a"); m.run(1); m.sim.removePlayer("b"); m.run(1); for (const two of m.pairs()) expect(two).toHaveLength(2);
    m.sim.enter("a"); m.run(1); for (const two of m.pairs()) expect(two).toHaveLength(2); expect(m.get("a").alive).toBe(true);
  });
  it("finds a place for whoever comes later", () => { const m = match(["a", "b", "c", "d"]); m.run(1); m.sim.addPlayer("e", "E"); m.sim.enter("e"); m.run(1); expect(m.pairs()).toHaveLength(3); for (const two of m.pairs()) expect(two).toHaveLength(2); expect(m.get("e").alive).toBe(true); });
});

describe("a whole match", () => {
  it.each(Object.keys(content.levels))("%s: bots finish it, and a pair shares its points and its place", (level) => {
    const m = match([], { bots: 8, level, seed: 11 }), hit = new Set<string>(); m.run(60 * 6, () => !!m.result()); const r = m.result()!; expect(r).toBeTruthy(); expect(r.teams).toBe(true);
    for (const f of m.fx) if (f.k === "hit") hit.add(f.id); expect(hit.size).toBe(4);
    for (const p of r.players) { const mate = r.players.find((q) => q.team === p.team && q.id !== p.id)!; expect(mate.place).toBe(p.place); expect(mate.score).toBe(p.score); }
    expect(r.players.filter((p) => p.place === 1)).toHaveLength(2); expect(Math.max(...r.players.map((p) => p.score))).toBeLessThanOrEqual(4 * POINTS[0]); expect(m.s.winner).toContain(" and ");
    const places = new Set([...m.s.players.values()].map((p) => p.place)); expect([...places].sort()).toEqual([1, 2, 3, 4]);
  });
  it("leaves the other modes exactly as they are", () => {
    const play = (Sim: typeof GolfSim) => { const sim = new Sim({ content, rng: rngFrom(5) }); sim.setBots(6); sim.toLobby(); sim.setMode("rush"); sim.startMatch(); for (let i = 0; i < 60 * 30; i++) sim.tick(DT); return JSON.stringify(sim.state.toJSON()); };
    expect(play(OneBall)).toBe(play(GolfSim));
  });
});

it.each(["ann", "bob"])("practice waits for %s to release their half, then swaps roles", (me) => {
  const m = match(["ann", "bob"], { seed: 11101 }), before = JSON.stringify(m.s.toJSON()), part = m.get(me).part;
  const lesson = lessonOf(m.s, content, me, () => {}), s = lesson.sim.state, p = s.players.get(me)!;
  for (let i = 0; i < 60 * 40; i++) lesson.step(IDLE, DT);
  expect(lesson.got).toBe(false); expect(lesson.tries).toBe(0); expect(p.shots).toBe(0);
  expect(p.part).toBe(part); expect(pairOf(s, me).find(([id]) => id !== me)?.[1]).toMatchObject({ bot: true, part: 3 - part });

  const { cup } = lesson.sim.hole, aim = Math.atan2(cup.y - p.y, cup.x - p.x), power = 0.25 + Math.hypot(cup.x - p.x, cup.y - p.y) / 45;
  const pull = { ...IDLE, turn: turnOf(s, p), aim, power };
  for (let i = 0; i < 60 * 12; i++) lesson.step({ ...pull, hit: true }, DT);
  expect(p.shots).toBe(0);
  lesson.step({ ...pull, done: true }, DT);
  for (let i = 0; i < 60 * 6 && !lesson.got; i++) lesson.step(IDLE, DT);
  expect(lesson.got).toBe(true); expect(p.shots).toBe(1);
  for (let i = 0; i < 60 * 3 && !lesson.tries; i++) lesson.step(IDLE, DT);
  expect(lesson.tries).toBe(1); expect(lesson.sim.state.players.get(me)!.part).toBe(3 - part);
  expect(JSON.stringify(m.s.toJSON())).toBe(before);
});

it("practises the opening hole on a mixed course", () => {
  const m = match(["ann", "bob"], { level: "everywhere", seed: 11116 });
  const lesson = lessonOf(m.s, content, "ann", () => {});
  expect(lesson.sim.state.course.split(",")[0]).toBe(m.s.course.split(",")[0]);
});

it("practises with a bot on your ball", () => {
  const m = match(["ann"], { bots: 3 }), lesson = lessonOf(m.s, content, "ann", () => {}), s = lesson.sim.state, p = s.players.get("ann")!; expect(pairOf(s, "ann")).toHaveLength(2);
  for (let i = 0; i < 60 * 60 && !lesson.got; i++) { const { cup } = lesson.sim.hole, q = s.players.get("ann")!, d = Math.hypot(cup.x - q.x, cup.y - q.y); lesson.step({ ...IDLE, done: true, turn: turnOf(s, q), aim: Math.atan2(cup.y - q.y, cup.x - q.x), power: 0.2 + d / 45 }, DT); }
  expect(p.part).toBeGreaterThan(0); expect(lesson.got).toBe(true);
});

it("both of a pair get the credit for their ball", () => {
  const content = defaultContent(), sim = new OneBall({ content, rng: rngFrom(3) });
  sim.setBots(4); sim.toLobby(); sim.setMode("oneball"); sim.startMatch();
  const [id, p] = [...sim.state.players][0], crew = both(sim, id);
  expect(crew).toHaveLength(2); expect(crew).toContain(id); for (const c of crew) expect(sim.state.players.get(c)!.team).toBe(p.team);
  sim.toLobby(); sim.setMode("rush"); expect(both(sim, id)).toEqual([id]);
});
