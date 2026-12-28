import { expect, test } from "vitest";
import { DOES, HELM, Helm, flyers, good, pack, unpack, hornOf, style, trailOf } from "../helm.ts";

const pose = { x: 12.3, y: -1.5, z: -48.25, yaw: 4, pitch: -0.3, bank: 0.8, does: DOES.boost };

test("a place survives the trip over the network", () => {
  const p = unpack(pack(pose));
  expect(p.x).toBeCloseTo(12.3, 1); expect(p.z).toBeCloseTo(-48.25, 1); expect(p.yaw).toBeCloseTo(4, 1); expect(p.pitch).toBeCloseTo(-0.3, 1); expect(p.bank).toBeCloseTo(0.8, 1); expect(p.does).toBe(1);
  expect(good(pack(pose))).toBe(true);
  expect(JSON.stringify(pack(pose)).length).toBeLessThan(36);
});
test("nonsense goes nowhere", () => {
  const helm = new Helm();
  for (const v of [undefined, "x", {}, [], [1, 2, 3], [0, 0, 0, 0, 0, 0, 512], [NaN, 0, 0, 0, 0, 0, 0], [1e9, 0, 0, 0, 0, 0, 0], [0.5, 0, 0, 0, 0, 0, 0], [0, 0, 0, -1, 0, 0, 0], Array(500).fill(0)]) expect(helm.set("a", v)).toBe(false);
  expect(helm.tick(1, () => 0)).toBeNull();
});
test("everybody gets one list, ten times a second, and only while somebody flies", () => {
  const helm = new Helm(), ids = ["ann", "bob"], index = (id: string) => ids.indexOf(id);
  helm.set("ann", pack(pose)); helm.set("bob", pack({ ...pose, x: 1 })); helm.set("ghost", pack(pose));
  let lists = 0;
  for (let i = 0; i < 60; i++) { helm.set("ann", pack(pose)); helm.set("bob", pack({ ...pose, x: 1 })); const l = helm.tick(1 / 60, index); if (l) { lists++; expect([...flyers(l)].map(([i]) => i).sort()).toEqual([0, 1]); } }
  expect(lists).toBeGreaterThan(7); expect(lists).toBeLessThan(12);
  helm.set("ann", null);
  // Bob lost his connection, so he is gone after a while. The empty list comes once.
  let last: number[] | null = null, empty = 0;
  for (let t = 0; t < HELM.quiet + 2; t += 0.1) { const l = helm.tick(0.1, index); if (l) last = l; if (l && !l.length) empty++; }
  expect(last).toEqual([]); expect(empty).toBe(1);
});
test("a honk between two lists is not lost", () => {
  const helm = new Helm();
  helm.set("a", pack(pose)); helm.tick(1, () => 0);
  helm.set("a", pack({ ...pose, does: DOES.honk })); helm.set("a", pack({ ...pose, does: 0 }));
  expect([...flyers(helm.tick(1, () => 0)!)][0][1].does & DOES.honk).toBe(DOES.honk);
});

test("carries the tail and the horn next to what somebody does", () => {
  const p = unpack(pack({ ...pose, does: DOES.star | DOES.honk | style(3, 2) }));
  expect([trailOf(p.does), hornOf(p.does), p.does & DOES.star, p.does & DOES.honk, p.does & DOES.boost]).toEqual([3, 2, DOES.star, DOES.honk, 0]);
  expect(good([...pack(pose).slice(0, 6), 512])).toBe(false);
});
