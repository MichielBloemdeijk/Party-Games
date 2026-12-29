import { expect, test } from "vitest";
import { renderCue, Variations, type Cue } from "../client/cue.ts";

const piece: Cue = {
  length: 0.34,
  notes: [[0, 340, 140, 0.08, 0.6, "wood"], [0.05, 700, 490, 0.14, 0.45, "metal"], [0.12, 340, 196, 0.06, 0.46, "rubber"]],
  noise: [0.6, 0.04, 3700, 1100, 0.01],
  scatter: [8, 0.25, 1150, 0.36, "glass"],
};

test.each([16000, 44100, 48000])("a layered cue at %i Hz starts promptly with no clicks or clipping", (rate) => {
  const d = renderCue(piece, rate);
  expect(d.length).toBe(Math.floor(rate * piece.length));
  expect(d[0]).toBe(0);
  expect(Math.abs(d.at(-1)!)).toBe(0);
  expect(d.every((x) => Math.abs(x) <= 1)).toBe(true);
  expect(d.subarray(0, Math.floor(rate * 0.01)).some((x) => Math.abs(x) > 0.2)).toBe(true);
});

test("the second impact waits for the latch", () => {
  const d = renderCue({ length: 0.2, notes: [[0.08, 640, 310, 0.03, 0.7, "reed"]], noise: [0.4, 0.02, 2400, 900, 0.08] }, 48000);
  expect(d.subarray(0, 3840).every((x) => x === 0)).toBe(true);
  expect(d.subarray(3840).some((x) => Math.abs(x) > 0.1)).toBe(true);
});

test("one packet of hits leaves the louder local one audible", () => {
  const v = new Variations();
  expect(v.pick(0, 0.4, 1)).toBe(0);
  expect(v.pick(0.01, 0.4, 1)).toBe(-1);
  expect(v.pick(0.01, 1, 1)).toBe(0);
  expect(v.pick(0.02, 0.4, 1)).toBe(-1);
  expect(v.pick(0.05, 0.4, 1)).toBe(0);
});

test("rapid fire doesn't play the same recording twice in a row", () => {
  const v = new Variations();
  let last = -1;
  for (let i = 0; i < 80; i++) {
    const next = v.pick(i / 12, 0.5, 3);
    expect([0, 1, 2]).toContain(next);
    expect(next).not.toBe(last);
    last = next;
  }
});
