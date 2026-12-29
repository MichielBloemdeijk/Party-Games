import { expect, test } from "vitest";
import { Stamps } from "../client/stamps.ts";

test("field paint replays the newest pieces in order through repeated resets, then clears for a fresh match", () => {
  const shape = new Float32Array(2), point = new Float32Array(4), stamps = new Stamps(5, 2, shape, point);
  const mark = (i: number) => {
    const at = i % 2;
    shape[at] = i; point[at * 2] = i * 10; point[at * 2 + 1] = -i;
    stamps.keep(at);
  };
  const recover = () => {
    const result: number[][] = [];
    stamps.replay(n => {
      expect(n).toBeLessThanOrEqual(2);
      for (let i = 0; i < n; i++) result.push([shape[i], point[i * 2], point[i * 2 + 1]]);
    });
    return result;
  };
  for (let i = 1; i <= 8; i++) mark(i);
  const recent = [4, 5, 6, 7, 8].map(i => [i, i * 10, -i]);
  expect(recover()).toEqual(recent);
  expect(recover()).toEqual(recent);
  mark(9);
  expect(recover()).toEqual([...recent.slice(1), [9, 90, -9]]);
  stamps.clear();
  expect(recover()).toEqual([]);
  mark(10);
  expect(recover()).toEqual([[10, 100, -10]]);
});
