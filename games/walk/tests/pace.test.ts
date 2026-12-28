import { expect, it } from "vitest";
import { playMatch } from "../arena.ts";
import { defaultContent } from "../library.ts";

// Somebody always has to be in danger. These numbers say how a match should feel, whatever else changes.
const content = defaultContent(), RUNS = 12;
for (const m of Object.values(content.modes)) m.countdown = 0;
const middle = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1];
const play = (mode: string, plays: string[]) => Array.from({ length: RUNS }, (_, i) => playMatch(content, mode, Object.keys(content.levels)[i % 3], 700 + i, plays.map((p) => ({ plays: p, skill: "normal" })), 1 / 30));

it.each(["dash", "short"])("%s: soon a first warning, then the first one out, and a few left for the end", (mode) => {
  const all = play(mode, ["selfish", "careful", "normal", "kind", "saint", "normal", "normal"]);
  for (const r of all) expect(r.warned[0], "first warning").toBeLessThan(35);
  expect(middle(all.map((r) => r.outs[0] / r.seconds)), "first one out").toBeLessThan(0.5);
  // Nobody has to watch the whole evening: the first 45 seconds are for everybody.
  expect(Math.min(...all.map((r) => r.outs[0])), "first one out").toBeGreaterThan(44);
  const left = all.map((r) => r.left), mean = left.reduce((a, b) => a + b, 0) / RUNS;
  expect(mean, "left for the last stretch").toBeGreaterThan(2); expect(mean).toBeLessThan(5);
  // It still has to be a match when the street begins, nearly always.
  expect(left.filter((n) => n < 2).length).toBeLessThan(3);
}, 30_000);
it.each(["still", "sprint"])("whoever only holds the stick is the first to go: %s", (trick) => {
  const all = play("dash", [trick, "normal", "kind", "normal", "careful", "normal", "kind"]);
  expect(middle(all.map((r) => r.places[0]))).toBeGreaterThanOrEqual(5);
}, 30_000);
