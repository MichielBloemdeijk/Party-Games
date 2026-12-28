import { expect, test } from "vitest";
import { Diary } from "../core/client/trouble.ts";
import { describe } from "../core/shared/trouble.ts";

/** Runs the clock of the page from one moment to another. */
const run = (d: Diary, from: number, to: number) => { for (let t = from; t <= to; t += 0.5) d.alive(t); };

test("a silent network and a page that stood still are told apart", () => {
  const network = new Diary(0); network.fps = 58.6;
  run(network, 0, 20);
  expect(describe(network.heard(20))).toBe("heard nothing for 20 seconds: their page kept running, so the network was silent (59 pictures per second before)");

  const frozen = new Diary(0);
  run(frozen, 0, 2);
  expect(describe(frozen.heard(20))).toContain("their page or computer stood still for 18 of them");
});

test("short gaps are not reported, and every report starts from nothing", () => {
  const d = new Diary(0);
  expect([d.heard(1), d.heard(4.5)]).toEqual([null, null]);
  d.noNetwork();
  expect(describe(d.heard(12))).toContain("had no network");
  run(d, 12, 18);
  expect(d.heard(18)).toMatchObject({ quiet: 6, frozen: 0, offline: false });
});

test("the server only writes down numbers it understands", () => {
  for (const odd of [null, 7, "x", {}, { quiet: "99" }, { quiet: NaN }, { quiet: -5 }]) expect(describe(odd)).toBe("");
  expect(describe({ quiet: 1e99, frozen: 1e99, fps: "\n<b>" })).toBe("heard nothing for 3600 seconds: their page or computer stood still for 3600 of them (0 pictures per second before)");
});

test("a page that had a hard time loading says why", () => {
  expect(describe({ loading: 43.2, fails: 3, why: "knight.glb: it stood still" })).toBe("needed 43 seconds to load, and 3 tries went wrong (knight.glb: it stood still)");
  expect(describe({ loading: 31, fails: 0, why: "" })).toBe("needed 31 seconds to load");
  expect(describe({ loading: 5, fails: 0, why: "" })).toBe("");
  expect(describe({ loading: 5, fails: 1, why: "\n<b>" })).toBe("needed 5 seconds to load, and 1 try went wrong (b)");
});
