import { expect, it } from "vitest";
import { TRICKS, playMatch } from "../arena.ts";
import { defaultContent } from "../library.ts";

const content = defaultContent(), STEP = 1 / 30;
for (const m of Object.values(content.modes)) m.countdown = 0;

/** How often each sort of person wins, where 1 is as often as everybody else. */
function wins(plays: string[], runs: number, mode = "dash") {
  const won: Record<string, number> = {}, played: Record<string, number> = {};
  for (let i = 0; i < runs; i++) {
    const how = plays.map((_, k) => ({ plays: plays[(k + i) % plays.length], skill: "normal" })), r = playMatch(content, mode, Object.keys(content.levels)[i % 3], 500 + i, how, STEP);
    how.forEach((h, k) => { played[h.plays] = (played[h.plays] ?? 0) + 1 / plays.length; if (r.places[k] === 1) won[h.plays] = (won[h.plays] ?? 0) + 1; });
  }
  return (who: string) => (won[who] ?? 0) / played[who];
}
it("only thinking of yourself does not always win, and only helping does not either", () => {
  const w = wins(["selfish", "kind", "saint", "selfish", "kind", "normal", "careful", "saint"], 32);
  for (const who of ["selfish", "kind", "saint"]) { expect(w(who), who).toBeGreaterThan(0.3); expect(w(who), who).toBeLessThan(2); }
}, 20_000);
it("one bad apple among friends does well, but does not win most of the time", () => {
  expect(wins(["selfish", "kind", "kind", "kind", "kind", "kind", "kind", "kind"], 24)("selfish")).toBeLessThan(4);
}, 20_000);
it.each(Object.keys(TRICKS))("cannot be won by a simple trick: %s", (trick) => {
  expect(wins([trick, "normal", "kind", "normal", "careful", "normal", "kind", "selfish"], 48)(trick)).toBeLessThan(1);
}, 20_000);
it("the bot levels differ", () => {
  let hard = 0;
  for (let i = 0; i < 16; i++) { const r = playMatch(content, "dash", "heath", 900 + i, Array.from({ length: 8 }, (_, k) => ({ plays: "normal", skill: k % 2 ? "hard" : "easy" })), STEP); if (r.places.indexOf(1) % 2) hard++; }
  expect(hard).toBeGreaterThan(9);
}, 20_000);
