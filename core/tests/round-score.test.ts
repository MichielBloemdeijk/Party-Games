import { expect, test } from "vitest";
import { Conductor, score, urgency, type Note } from "../client/round-score.ts";

test("the red clock and the flashing clock each bring in another part", () => {
  expect([30, 10.1, 10, 5.1, 5, 0.1, 0, -1].map(urgency)).toEqual([0, 0, 1, 1, 2, 2, 0, 0]);
});

test.each(["bounce", "swing", "chase", "drive"] as const)("%s builds twice and leaves the whistle clear", (theme) => {
  for (const low of [false, true]) {
    const notes = score(theme, low);
    expect(notes[0].left).toBe(30);
    expect(notes.every((n, i) => !i || n.left <= notes[i - 1].left)).toBe(true);
    expect(notes.every((n) => n.duration > 0 && n.left - n.duration > 0.17)).toBe(true);
    expect(notes.every((n) => n.pitch === 0 || n.pitch >= 36 && n.pitch <= 84)).toBe(true);
    const rate = (from: number, to: number) => notes.filter((n) => n.left <= from && n.left > to).length / (from - to);
    expect(rate(10, 5)).toBeGreaterThan(rate(30, 10));
    expect(rate(5, 0)).toBeGreaterThan(rate(10, 5));
    const together = (at: Note) => notes.filter((n) => n.left >= at.left && n.left - n.duration < at.left).length;
    expect(Math.max(...notes.map(together))).toBeLessThanOrEqual(low ? 6 : 9);
  }
  expect(score(theme, true).length).toBeLessThan(score(theme, false).length * 0.65);
});

test("the KO finale may be shorter or longer than half a minute", () => {
  for (const from of [4, 17.5, 60, 120]) {
    const notes = score("drive", true, from);
    expect(notes[0].left).toBeLessThanOrEqual(from);
    expect(notes[0].left).toBeGreaterThan(from - 0.55);
    expect(notes.every((n) => n.duration > 0 && n.left > n.duration)).toBe(true);
  }
});

test("a slow picture and repeated snapshots never double a note or play missed beats in a burst", () => {
  const song = score("swing", true), conductor = new Conductor(), heard = new Set<Note>();
  for (let frame = 0; frame < 300; frame++) {
    const now = frame / 20 + (frame >= 100 ? 3 : 0);
    conductor.update(now, 18 - Math.floor(now * 10) / 10, song, () => { throw Error("Unexpected fade"); }, (n, at) => {
      expect(heard.has(n)).toBe(false);
      expect(at).toBeGreaterThanOrEqual(now);
      expect(Math.abs(at - (18 - n.left))).toBeLessThan(0.06);
      heard.add(n);
    });
  }
  expect(heard.size).toBeGreaterThan(80);
  expect([...heard].every((n) => n.left < 10.1 || n.left > 12.7)).toBe(true);
});

test("a longer clock replaces the ending, unmuting rejoins it, and a rematch can play it again", () => {
  const song = score("bounce", true), conductor = new Conductor();
  let fades = 0;
  const frame = (now: number, left: number) => {
    const played: number[] = [];
    conductor.update(now, left, song, () => fades++, (n) => played.push(n.left));
    return played;
  };
  expect(frame(0, 5)[0]).toBe(5);
  expect(frame(0.01, 5)).not.toContain(5);
  expect(frame(1, 5)).toEqual([]);
  expect(frame(1.2, 18)[0]).toBe(18);
  expect(fades).toBe(1);
  conductor.reset();
  expect(frame(15.2, 4)[0]).toBeCloseTo(4, 1);
  conductor.reset();
  expect(frame(20, 30)[0]).toBe(30);
});
