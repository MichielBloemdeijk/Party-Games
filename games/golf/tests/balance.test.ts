import { describe, expect, it } from "vitest";
import { playMatch } from "../arena.ts";
import { defaultContent } from "../library.ts";

// The same matches every time. The limits are far from what a long run of balance.ts finds, so another course or a small change does not break them.
const content = defaultContent(), levels = Object.keys(content.levels);
for (const m of Object.values(content.modes)) m.countdown = 0;
const people = (n: number, first: { plays: string; skill: string }[] = []) => [...first, ...Array.from({ length: n - first.length }, () => ({ plays: "person", skill: "normal" }))];
const rounds = (runs: number, how: (i: number) => { plays: string; skill: string }[]) => Array.from({ length: runs }, (_, i) => playMatch(content, "rush", levels[i % levels.length], 70 + i, how(i)));

describe("the balance of Rush", () => {
  it.each([2, 6, 12])("a match with %i people takes a minute or so, and nearly everybody gets in", (n) => {
    const all = rounds(6, () => people(n)), played = all.flatMap((r) => r.holes.flat());
    for (const r of all) { expect(r.places).toContain(1); expect(r.seconds).toBeLessThan(200); }
    expect(played.filter((h) => h.came).length / played.length).toBeGreaterThan(0.75);
  }, 60_000);
  it("somebody who plays well gets many more points than somebody who does not", () => {
    const sum = [0, 0];
    for (const r of rounds(30, () => people(4, [{ plays: "person", skill: "good" }, { plays: "person", skill: "weak" }]))) for (const h of r.holes) { sum[0] += h[0].got; sum[1] += h[1].got; }
    expect(sum[0]).toBeGreaterThan(sum[1] * 1.15);
  }, 60_000);
  it.each(["still", "full", "soft", "straight", "patient", "hasty", "masher", "hunter", "lurker", "behind"])("one idea is not enough: %s", (plays) => {
    // Points say more than wins after so few matches. 1 is as much as everybody else.
    let mine = 0, all = 0;
    for (const r of rounds(24, () => people(4, [{ plays, skill: "normal" }]))) for (const h of r.holes) { mine += h[0].got; all += h.reduce((v, p) => v + p.got, 0) / 4; }
    expect(mine / all).toBeLessThan(1.25);
  }, 60_000);
});
