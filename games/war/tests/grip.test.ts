import { expect, test } from "vitest";
import { destinations } from "../client/fleets.ts";
import { brave, gripOf, lootOf, turnOf, waysBack } from "../client/grip.ts";
import { behindBy, standings } from "../client/recap.ts";
import { armyOf, Finale } from "../finale.ts";
import type { Front } from "../schema.ts";
import { battlePrizes, newStory } from "../story.ts";

/** Three planets in a row. The first side holds all of them, and the ship of the second is next to the last one. */
function front(more: Partial<Front> = {}): Front {
  const spots = [0, 1, 2].map((x) => ({ x, y: 0, next: [x - 1, x + 1].filter((i) => i >= 0 && i < 3), owner: 0, building: "" as const, level: 0 }));
  const s = Finale.state(spots, [{ x: -1, y: 0, next: [0], fleets: 0 }, { x: 3, y: 0, next: [2], fleets: 0 }], 3, 60);
  return { ...s, act: 3, pause: 0, crowns: [10, 30], grip: { side: 0, left: 12 }, ...more };
}
const after = (f: Front, change: (f: Front) => void): Front => { const c = structuredClone(f); change(c); return c; };

test("the countdown only counts when it ends before the clock", () => {
  expect(gripOf(front())).toEqual({ side: 0, left: 12, wins: true });
  expect(gripOf(front({ act: 1 }))?.wins).toBe(false);
  expect(gripOf(front({ left: 8 }))).toBeNull();
  expect(gripOf(front({ pause: 3 }))).toBeNull();
  expect(gripOf(front({ grip: undefined }))).toBeNull();
});

test("it begins, it is broken by whoever took a planet, or it runs out", () => {
  const f = front(), before = front({ grip: undefined });
  expect(turnOf(before, f)?.k).toBe("begins");
  expect(turnOf(f, after(f, (n) => { n.grip!.left = 11; }))).toBeNull();
  expect(turnOf(f, after(f, (n) => { delete n.grip; n.nodes[2].owner = 1; }))).toEqual({ k: "broken", from: 0, by: 1, planet: 2 });
  expect(turnOf(f, after(f, (n) => { delete n.grip; n.phase = "over"; n.swept = true; }))).toEqual({ k: "held", side: 0 });
  // The clock was first, so nobody held on to anything.
  const late = front({ left: 0.1, grip: { side: 0, left: 6 } });
  expect(turnOf(late, after(late, (n) => { delete n.grip; n.phase = "over"; }))).toBeNull();
});

test("the planets that light up are the ones next to your ship and your fleets", () => {
  const f = front();
  expect([...waysBack(f, 1)]).toEqual([2]);
  expect(waysBack(f, 0).size).toBe(0);
  f.nodes[2].armies[1] = armyOf(3);
  expect([...waysBack(f, 1)].sort()).toEqual([1, 2]);
});

test("a flight that lands after the countdown is late", () => {
  const f = front({ grip: { side: 0, left: 2 } });
  expect(destinations(f, 4, 1, 1).get(2)?.late).toBe(true);
  expect(destinations(front(), 4, 1, 1).get(2)?.late).toBe(false);
});

test("a side without planets is brave, and a taken planet brings crowns", () => {
  const f = front(), taken = after(f, (n) => { n.nodes[2].owner = 1; });
  expect([brave(f, 0), brave(f, 1), brave(taken, 1), brave(f, -1)]).toEqual([false, true, false, false]);
  expect(lootOf(f, taken)).toEqual([{ planet: 2, from: 0, to: 1, crowns: 1 }]);
  // Two at once: the second tenth is of what was left.
  expect(lootOf(f, after(f, (n) => { n.nodes[1].owner = n.nodes[2].owner = 1; })).map((x) => x.crowns)).toEqual([1, 0.9]);
  expect(lootOf(after(f, (n) => { n.crowns = [0, 0]; }), taken)).toEqual([]);
});

test("whoever held everything is first, also with fewer crowns", () => {
  const sides = [{ stars: 0 }, { stars: 0 }, { stars: 0 }] as never, rows = standings({ sides, emperor: 0, standing: 0 }, [10, 30, 5], true);
  expect(rows.map((r) => [r.side, r.place])).toEqual([[0, 1], [1, 2], [2, 3]]);
  expect(behindBy(rows, 1, true, (i) => ["Pip", "You", "Moss"][i])).toBe("More crowns than Pip, but no planets");
  const s = newStory(["a", "b", "c"]); s.acts = [0, 10]; s.crowns = [[0, 0, 0], [1, 5, 2], [10, 30, 5]];
  const got = battlePrizes(s, ["a", "b", "c"], { winner: 0, swept: true }, (id) => "abc".indexOf(id), (g) => g);
  expect(got.find((p) => p.title === "The last one laughing")).toMatchObject({ id: "a", text: "Held every planet at the end." });
  expect(got.find((p) => p.title === "Always almost")).toMatchObject({ id: "b", text: "Had 30 crowns, but not one planet." });
  // With one act there is no "after the first act", also not for whoever wins with the fewest crowns.
  const one = newStory(["a", "b", "c", "d"]); one.acts = [0]; one.crowns = [[0, 0, 0, 0], [1, 9, 8, 7]];
  expect(battlePrizes(one, one.ids, { winner: 0, swept: true }, (id) => "abcd".indexOf(id), (g) => g).filter((p) => p.text.includes("first act"))).toEqual([]);
});
