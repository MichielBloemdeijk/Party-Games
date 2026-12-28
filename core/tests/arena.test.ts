import { describe, expect, test } from "vitest";
import type { Fighter } from "../arena/arena.ts";
import { changeOf, duels, judge, mixed, shareOf, type Played } from "../arena/stats.ts";

const traits = { class: ["a", "b", "c"], skill: ["low", "high"] }, o = { levels: ["one", "two"], mode: "m", seed: 3 };
/** Pretends that matches were played. The chance to win is a fighter's strength divided by that of everybody. */
const pretend = (strength: (f: Fighter) => number, matches = 6000): Played[] => mixed(traits, { ...o, matches, players: 4 }).map((job, n) => {
  const power = job.fighters.map(strength), roll = ((n * 0.6180339887) % 1) * power.reduce((a, b) => a + b);
  let sum = 0;
  const winner = power.findIndex((p) => (sum += p) > roll);
  return { job, outcome: { place: power.map((_, i) => (i === winner ? 1 : 2)), seconds: 1, stats: power.map(() => ({ kos: 2 })) } };
});
/** The same matches, but `turned` of them are won by the first fighter with class a instead. */
const nudged = (before: Played[], turned: number): Played[] => before.map((p) => {
  const at = p.job.fighters.findIndex((f) => f.class === "a");
  if (at < 0 || p.outcome.place[at] === 1 || turned-- <= 0) return p;
  return { job: p.job, outcome: { ...p.outcome, place: p.outcome.place.map((_, i) => (i === at ? 1 : 2)) } };
});
const isA = (f: Fighter) => f.class === "a";
const verdict = (p: Played[], cls: string) => judge(shareOf(p, (f) => f.class === cls), 0.25, 0.15);

describe("arena numbers", () => {
  test("equal classes are fine, however much skill matters", () => {
    const p = pretend((f) => (f.skill === "high" ? 4 : 1));
    for (const c of traits.class) expect(verdict(p, c)).toBe("fine");
    expect(shareOf(p, (f) => f.skill === "high").share).toBeGreaterThan(0.35);
    expect(shareOf(p, () => true).stats.kos).toBe(2);
  });
  test("a class that is too strong or too weak is found", () => {
    const p = pretend((f) => ({ a: 3, b: 1, c: 1 })[f.class]! * (f.skill === "high" ? 4 : 1));
    expect(verdict(p, "a")).toBe("too strong"); expect(verdict(p, "b")).toBe("too weak");
  });
  test("few matches give no verdict", () => { expect(verdict(pretend(() => 1, 20), "a")).toBe("unsure"); });
  test("a shared win counts for a part, and an unfinished match for nobody", () => {
    const job = mixed(traits, { ...o, matches: 1, players: 4 })[0], share = (place: number[]) => shareOf([{ job, outcome: { place, seconds: 1, stats: place.map(() => ({})) } }], () => true).share;
    expect(share([1, 1, 3, 3])).toBe(0.25); expect(share([0, 0, 0, 0])).toBe(0);
  });
  test("the same matches before and after show a small change that two averages miss", () => {
    const before = pretend(() => 1, 2000), after = nudged(before, 40), [a, b] = [before, after].map((p) => shareOf(p, isA)), change = changeOf(before, after, isA);
    expect(change.by).toBeCloseTo(b.share - a.share, 10);
    expect(change.by).toBeGreaterThan(change.margin);
    expect(b.share - a.share).toBeLessThan(Math.hypot(a.margin, b.margin));
  });
  test("a few matches that went another way prove nothing", () => {
    const before = pretend(() => 1, 2000);
    for (const n of [0, 1, 3]) { const { by, margin } = changeOf(before, nudged(before, n), isA); expect(Math.abs(by)).toBeLessThan(margin); }
  });
  test("only the same matches can be compared", () => { const p = pretend(() => 1, 20); expect(() => changeOf(p, p.slice(1), isA)).toThrow(); expect(() => changeOf(p, pretend(() => 1, 20), isA)).toThrow(); });
  test("duels cover every pair, with equal other traits and both sides", () => {
    const jobs = duels(traits, "class", { ...o, each: 8 });
    expect(jobs).toHaveLength(24);
    for (const { fighters: [a, b] } of jobs) { expect(a.skill).toBe(b.skill); expect(a.class).not.toBe(b.class); }
    expect(jobs.filter((j) => j.fighters[0].class === "a")).toHaveLength(8);
  });
});
