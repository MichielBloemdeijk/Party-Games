import { expect, test } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { lessonOf } from "../practice.ts";
import { guestOf, lane, question, WIDTH } from "../rules/date.ts";
import { DATES } from "../rules/dates.ts";
import { IDLE, type Fx } from "../schema.ts";
import { PartySim } from "../sim.ts";

function open(n = 2, guests = 3, seed = 392, limit = 0) {
  const effects: Fx[] = [], sim = new PartySim({ rng: rngFrom(seed), emit: (e) => effects.push(e) });
  sim.toLobby(); sim.setBots(0);
  Object.assign(sim.content.modes.date, { countdown: 0, timeLimit: limit });
  sim.content.date.main.guests = guests;
  sim.setMode("date");
  const people = Array.from({ length: n }, (_, i) => sim.addPlayer("p" + i, "Pat " + i));
  sim.startMatch(); sim.tick(1 / 60);
  const s = sim.state, guest = guestOf(s)!;
  const choose = (i: number, reply: number, rose = false) => {
    const p = people[i];
    p.x = (guest.owner.indexOf(String(reply)) - 1) * WIDTH;
    sim.apply("p" + i, { ...IDLE, a: !rose, b: rose }, 1 / 60);
    sim.apply("p" + i, IDLE, 1 / 60);
  };
  const wait = (time: number) => {
    for (let i = 0; i < time * 60 && s.phase === "playing"; ++i) sim.tick(1 / 60);
  };
  return { sim, people, guest, s, effects, choose, wait, scores: () => people.map((p) => p.score) };
}

test("every guest can carry a conversation with distinct replies and an answer to each", () => {
  const questions = DATES.flatMap((d) => d.scenes.flat());
  expect(new Set(questions.map((t) => t.ask)).size).toBe(questions.length);
  for (const t of questions) {
    expect(new Set(t.replies).size).toBe(3);
    for (const word of t.replies) expect(word.length).toBeLessThanOrEqual(14);
    for (const line of t.reactions) expect(line.trim()).not.toBe("");
  }
});

test("both halves of a scene stay together, the lanes shuffle and all five guests have a turn", () => {
  const lanes = new Set<string>();
  for (let seed = 1; seed <= 8; ++seed) {
    const { guest, s, choose, wait } = open(2, 5, seed), seen = new Set<number>();
    for (let i = 0; i < 5; i++) {
      const guestId = guest.n, pair = DATES[guestId].scenes[guest.v];
      seen.add(guestId);
      for (let k = 0; k < 2; k++) {
        expect(guest.n).toBe(guestId);
        expect(question(guest, s.beat)).toBe(pair[k]);
        expect([...guest.owner].sort().join("")).toBe("012");
        lanes.add(guest.owner);
        choose(1, 0); choose(0, 0);
        wait(2.7);
      }
    }
    expect(seen.size).toBe(5);
    expect(s.phase).toBe("results");
  }
  expect(lanes.size).toBe(6);
});

test("hearts arrive together, with a bonus for the rarer fitting reply and none for the comic miss", () => {
  const { choose, wait, scores, s, guest, people } = open(4);
  choose(0, 0); choose(1, 1); choose(2, 0);
  wait(1);
  expect(scores()).toEqual([0, 0, 0, 0]);
  expect(guest.a).toBe(-1);
  choose(3, 2, true); wait(0.1);
  expect(s.clock).toBeLessThan(0);
  expect(scores()).toEqual([3, 4, 3, 0]);
  expect(guest.a).toBe(1);
  wait(2.6);
  expect(people[3].hold).toBe("spent");
  choose(3, 0, true);
  expect(people[3].tag).toBe(0);
  choose(0, 1, true); choose(1, 1); choose(2, 0); choose(3, 0);
  wait(0.1);
  expect(scores()).toEqual([9, 8, 8, 3]);
});

test("a reply cannot be replaced or held across questions", () => {
  const { sim, people, effects, wait, choose, s } = open();
  const p = people[0], x = p.x;
  sim.apply("p0", { ...IDLE, a: true }, 1 / 60);
  for (let i = 0; i < 10; i++) sim.apply("p0", { ...IDLE, a: true, b: true, mx: 1 }, 1 / 60);
  expect(p.x).toBe(x);
  expect(p.tag).toBe(lane(x) + 1);
  expect(p.hold).toBe("");
  choose(1, 0); wait(2.7);
  expect(s.beat).toBe(1);
  sim.apply("p0", { ...IDLE, a: true, b: true }, 1 / 60);
  expect(p.tag).toBe(0);
  expect(effects.filter((fx) => fx.k === "do" && fx.what === "offer")).toHaveLength(2);
});

test("a twelve-way tie is shared, with no speed or seat tiebreaker", () => {
  const { choose, people, wait, s } = open(12, 1);
  for (let i = 11; i >= 0; i--) { choose(i, 0, true); wait(0.15); }
  expect(new Set(people.map((p) => p.x + "," + p.y)).size).toBe(12);
  for (const p of people) expect(lane(p.x)).toBe(p.tag - 1);
  wait(2.6);
  for (let i = 0; i < 12; i++) choose(i, 1);
  wait(3);
  expect(s.phase).toBe("results");
  for (const p of people) expect([p.score, p.place, p.wins]).toEqual([10, 1, 1]);
});

test("leavers and late ghosts do not vote or hold up the reveal", () => {
  const { sim, s, choose, scores, wait } = open(4);
  choose(0, 0); choose(1, 1); choose(2, 1);
  sim.removePlayer("p2"); sim.removePlayer("p3");
  const p = sim.addPlayer("late", "Late");
  sim.enter("late"); sim.apply("late", { ...IDLE, a: true }, 1 / 60);
  wait(0.2);
  expect(p.ghost).toBe(true);
  expect(p.tag).toBe(0);
  expect(s.clock).toBeLessThan(0);
  expect(scores()).toEqual([3, 2, 0, 0]);
});

test("a short borrowed clock scores the replies in hand, never an idle lane", () => {
  const { choose, wait, scores, s } = open(2, 3, 54, 4);
  choose(0, 0); wait(5);
  expect(s.phase).toBe("results");
  expect(scores()).toEqual([3, 0]);
});

test("practice waits for an answer the guest actually likes", () => {
  const { sim, s } = open(), lesson = lessonOf(s, sim.content, "p0", () => {});
  const p = lesson.sim.state.players.get("p0")!, g = guestOf(lesson.sim.state)!;
  const send = (reply: string) => {
    p.x = (g.owner.indexOf(reply) - 1) * WIDTH;
    lesson.step({ ...IDLE, a: true }, 1 / 60);
    for (let i = 0; i < 420; i++) lesson.step(IDLE, 1 / 60);
  };
  send("2"); expect(lesson.got).toBe(false);
  for (let i = 0; i < 180 && lesson.sim.state.clock < 0; i++) lesson.step(IDLE, 1 / 60);
  send("1"); expect(lesson.got).toBe(true);
});
