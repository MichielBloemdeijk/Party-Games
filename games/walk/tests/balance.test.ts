import { describe, expect, it } from "vitest";
import { TRICKS, playMatch } from "../arena.ts";
import { defaultContent } from "../library.ts";

const content = defaultContent(), STEP = 1 / 30;
for (const m of Object.values(content.modes)) m.countdown = 0;
const normal = (n: number) => Array.from({ length: n }, () => ({ plays: "normal", skill: "normal" }));

describe.each([2, 4, 6, 8, 12])("with %i people", (n) => {
  it("takes as long as it should, gives everybody points, and nobody waits for long", () => {
    let leads = 0;
    for (let i = 0; i < 6; i++) {
      const r = playMatch(content, "ride", Object.keys(content.levels)[i % 3], 40 + i, normal(n), STEP);
      expect(r.seconds).toBeGreaterThan(60); expect(r.seconds).toBeLessThan(80);
      expect(Math.min(...r.points)).toBeGreaterThan(0);
      expect(Math.max(...r.points)).toBeGreaterThan(11); expect(Math.max(...r.points)).toBeLessThan(45);
      expect(r.away).toBeLessThan(0.25);
      leads += r.leads;
    }
    expect(leads / 6).toBeGreaterThan(n > 2 ? 1.5 : 0.5);
  }, 30_000);
});

/** How often this trick wins, where 1 is as often as everybody else. */
function wins(trick: string, n: number, runs = 36): number {
  let won = 0;
  for (let i = 0; i < runs; i++) { const how = normal(n); how[i % n].plays = trick; if (playMatch(content, "ride", "heath", 500 + i, how, STEP).places[i % n] === 1) won++; }
  return (won / runs) * n;
}
it.each(Object.keys(TRICKS).flatMap((t) => [2, 6].map((n) => [t, n] as const)))("cannot be won by a simple trick: %s with %i people", (trick, n) => {
  // The aim is 1.3 (see README.md). With so few matches chance does the rest.
  expect(wins(trick, n)).toBeLessThan(1.7);
}, 60_000);
it("is won more often by whoever plays better", () => {
  let hard = 0;
  for (let i = 0; i < 24; i++) { const r = playMatch(content, "ride", "heath", 900 + i, Array.from({ length: 6 }, (_, k) => ({ plays: "normal", skill: k % 2 ? "hard" : "easy" })), STEP); if (r.places.indexOf(1) % 2) hard++; }
  expect(hard).toBeGreaterThan(13);
}, 60_000);
