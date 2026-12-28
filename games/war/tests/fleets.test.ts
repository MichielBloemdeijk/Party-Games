import { expect, test } from "vitest";
import { counts, crownRace, destinations, fleet, formation, launch } from "../client/fleets.ts";
import { Finale, UNIT_IDS, armyOf, sizeOf } from "../finale.ts";

test("the fleet total and the three columns agree during a fight", () => {
  // A damaged group can still hold a planet even if all three types round to zero.
  expect(counts(armyOf(0.1, 0.2, 0.4))).toEqual(armyOf(0, 0, 1));
  expect(counts(armyOf(1.7, 4.9, 0.8))).toEqual(armyOf(1, 5, 1));
  expect(fleet(armyOf(1.7, 4.9, 0.8))).toEqual({ lead: "tank", total: 7 });
});

test("a small formation keeps its leading ship and never shows more ships than the fleet", () => {
  for (const a of [armyOf(), armyOf(0.4, 0.3, 0.3), armyOf(0, 1, 0), armyOf(8, 8, 8), armyOf(1, 4, 7), armyOf(2, 25, 3)]) {
    const { lead, total } = fleet(a);
    expect(sizeOf(counts(a))).toBe(total);
    for (const limit of [1, 2, 3, 8]) {
      const shown = formation(a, limit).map((i) => UNIT_IDS[i]);
      expect(shown).toHaveLength(Math.min(limit, total));
      if (total) expect(shown[0]).toBe(lead);
      for (const u of shown) expect(a[u]).toBeGreaterThan(0);
    }
  }
});


function match() {
  const front = Object.assign(Finale.state([0, 1, 2].map((x) => ({
    x, y: 1, next: x === 0 ? [1, 2] : [0], owner: 0, building: "", level: 0,
  })), [0, 1].map((x) => ({ x, y: 2, next: [0], fleets: 0 })), 2), { pause: 0 });
  return { front, sim: new Finale(() => 0, front) };
}

test("launch strength and time match the ships that leave, even when the tank stays behind", () => {
  for (const share of [0.5, 1]) {
    const { front, sim } = match();
    const army = front.nodes[0].armies[0] = armyOf(7, 1);
    const routes = destinations(front, 0, 0, share);
    expect([...routes.keys()]).toEqual([1, 2, 3]); // The fourth node is home, the fifth is another side's ship.
    expect(launch(army, share)?.total).toBe(share === 1 ? 8 : 3);
    expect(sim.send(0, 0, 1, share)).toBe(true);
    expect(sizeOf(front.moves[0].army)).toBe(share === 1 ? 8 : 3);
    const duration = routes.get(1)!.seconds;
    sim.tick(duration - 1);
    expect(front.moves).toHaveLength(1);
    sim.tick(1);
    expect(front.moves).toHaveLength(0);
  }
});

test("no route for an impossible split or a paused game, and a late warning only if time runs out", () => {
  const { front } = match();
  front.nodes[0].armies[0] = armyOf(1, 1, 1);
  front.nodes[2].doomed = true;
  front.left = 1;
  expect(destinations(front, 0, 0, 0.5).size).toBe(0);
  const routes = destinations(front, 0, 0, 1);
  expect(routes.get(1)?.late).toBe(false);
  expect(routes.get(2)?.late).toBe(true);
  front.act = front.acts;
  expect(destinations(front, 0, 0, 1).get(1)?.late).toBe(true);
  front.pause = 1;
  expect(destinations(front, 0, 0, 1).size).toBe(0);
});

test("the last act shows the margin and separates rounding from a true tie", () => {
  const { front, sim } = match();
  front.crowns = [6.8, 6.5];
  expect(crownRace(front, 0)).toBe("0.3 crowns ahead");
  expect(crownRace(front, 1)).toBe("0.3 crowns behind");
  front.winner = 0;
  front.crowns = [6.52, 6.51];
  expect(sim.tiebreak()).toBe("fraction");
  front.crowns = [7, 7];
  expect(crownRace(front, 1)).toBe("Level on crowns");
  expect(sim.tiebreak()).toBe("ships");
  Object.assign(front, { draw: [0, 1] });
  expect(sim.tiebreak()).toBe("draw");
});
