import { expect, test } from "vitest";
import { Pace, STEPS } from "../client/pace.ts";

/** A screen of 60 Hz: a frame that takes too long waits for the next one. */
const run = (pace: Pace, frames: number, cost: (pixels: number) => number) => {
  let time = 0, late = 0;
  for (let i = 0; i < frames; i++) {
    late += cost(STEPS[pace.step]);
    const gap = Math.max(1, Math.ceil((late - 0.01) / 16.67)) * 16.67;
    late = Math.max(0, late - gap);
    time += gap;
    pace.frame(gap);
  }
  return 1000 * frames / time;
};

test("a fast computer gets the sharpest picture", () => {
  const pace = new Pace();
  run(pace, 600, () => 5);
  expect(pace.step).toBe(0);
});

test("a slower computer finds a picture that runs at about 60 frames per second", () => {
  const pace = new Pace(), cost = (px: number) => 6 + px / 90000;
  run(pace, 1200, cost);
  expect(run(pace, 3000, cost)).toBeGreaterThan(56);
  expect(cost(STEPS[pace.step])).toBeGreaterThan(9);
});

test("the picture gets sharp again after a heavy moment", () => {
  const pace = new Pace();
  run(pace, 1200, () => 30);
  expect(pace.step).toBe(STEPS.length - 1);
  run(pace, 9000, () => 5);
  expect(pace.step).toBe(0);
});
