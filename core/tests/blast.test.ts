import { expect, test } from "vitest";
import { BLASTS, renderBlast, type Blast } from "../client/blast.ts";

test.each(Object.entries(BLASTS) as [string, Blast][])("%s starts at once, stays in range and ends silent", (_name, b) => {
  const d = renderBlast(b, 44100), peak = (from: number, to: number) => d.subarray(from, to).reduce((m, x) => Math.max(m, Math.abs(x)), 0);
  expect(d.every(Number.isFinite)).toBe(true);
  expect(peak(0, d.length)).toBeLessThanOrEqual(0.96);
  expect(peak(0, 441)).toBeGreaterThan(0.2);
  expect(peak(d.length - 50, d.length)).toBeLessThan(0.02);
});
