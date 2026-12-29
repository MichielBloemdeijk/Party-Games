import { expect, test } from "vitest";
import { BlackHoleSound, meal, mealText, warning } from "../client/black-hole.ts";
import { launch } from "../client/fleets.ts";
import { mapArmy } from "../sim.ts";
import { armyOf, Finale, FINALE } from "../finale.ts";

function battle() {
  const state = Finale.state([0, 1, 2, 3].map((x) => ({
    x, y: 1, next: x === 0 ? [1, 2, 3] : [0], owner: 1, building: "", level: 0,
  })), [0, 1].map((x) => ({ x, y: 2, fleets: 1, next: [0] })), 3);
  const [a, b, , d] = state.nodes;
  a.doomed = b.doomed = true;
  d.gone = true;
  a.armies[0] = armyOf(7);
  const front = Object.assign(state, { pause: 0 });
  const sound = new BlackHoleSound();
  const cue = (seconds: number, side = 0) => sound.update(front, seconds, warning(front, seconds, side));
  return { front, a, b, cue, fight: new Finale(() => 0, state) };
}

test("a contested fleet can escape to a surviving neighbour or its own ship", () => {
  for (const to of [2, 4]) {
    const { front, fight } = battle();
    expect(warning(front, 10, 0)?.fleets).toEqual([{ at: 0, ships: 7, canSplit: true, exits: [2, 4] }]);
    expect(fight.send(0, 0, to)).toBe(true);
    expect(warning(front, 10, 0)?.fleets).toHaveLength(0);
    front.left = 0.1;
    fight.tick(0.1);
    expect(front.nodes[0].gone).toBe(true);
    expect(front.moves[0]).toMatchObject({ to, army: armyOf(7) });
  }
});

test("Find prioritizes a direct exit and knows when Send half rounds down to nothing", () => {
  const { front, a, b, fight } = battle();
  b.armies[0] = armyOf(12);
  a.armies[0] = armyOf(1, 1, 1);
  expect(warning(front, 9, 0)?.fleets).toEqual([
    { at: 0, ships: 3, canSplit: false, exits: [2, 4] },
    { at: 1, ships: 12, canSplit: true, exits: [] },
  ]);
  expect(fight.send(0, 0, 2, 0.5)).toBe(false);
  expect(fight.send(0, 0, 2, 1)).toBe(true);
  a.armies[0] = armyOf(0.7);
  expect(warning(front, 9, 0)?.fleets.map((f) => f.at)).toEqual([1]);
});

test("no calls to move on the big screen, during a break or in the last act", () => {
  const { front, cue } = battle();
  expect(warning(front, 5, -1)).toEqual({ planets: 2, fleets: [] });
  expect(cue(5, -1)).toBeUndefined();
  expect(warning(front, FINALE.warning + 1, 0)).toBeNull();
  front.pause = 1;
  expect(warning(front, 20, 0)).toBeNull();
  front.pause = 0;
  front.act = front.acts;
  expect(warning(front, 5, 0)).toBeNull();
});

test("a late arrival hears one current alarm, skips missed notes and stops hearing ticks on departure", () => {
  const { a, cue, front } = battle();
  expect(cue(18)).toBe("alarm");
  expect(cue(18)).toBeUndefined();
  expect(cue(4)).toBe("alarm");
  expect(cue(3)).toBe("tick");
  delete a.armies[0];
  expect(cue(2)).toBeUndefined();
  a.gone = true;
  front.act++;
  expect(cue(90)).toBe("hole");
  expect(cue(90)).toBeUndefined();
  expect(cue(25)).toBeUndefined();
  front.nodes[1].armies[0] = armyOf(2);
  expect(cue(24)).toBe("alarm");
  expect(cue(10)).toBe("alarm");
  expect(cue(5)).toBe("alarm");
  expect(cue(5)).toBeUndefined();
});

test("damage near a whole ship never makes the map offer an impossible escape", () => {
  for (const army of [armyOf(0.96), armyOf(0.34, 0.34, 0.34), armyOf(1.96), armyOf(0.25, 2.01)]) {
    const { front, a, fight } = battle();
    a.armies[0] = army;
    const map = structuredClone(front);
    map.nodes[0].armies[0] = mapArmy(army);
    const risk = warning(map, 10, 0)?.fleets[0];
    const half = new Finale(() => 0, structuredClone(front));
    expect(!!risk).toBe(fight.send(0, 0, 2, 1));
    expect(!!risk?.canSplit).toBe(half.send(0, 0, 2, 0.5));
  }
});

test("map rounding preserves which units set the launch speed and how many leave", () => {
  for (const army of [armyOf(3.96, 2), armyOf(4, 1.99), armyOf(5, 0.02), armyOf(4.49, 1.03)]) {
    for (const share of [0.5, 1]) expect(launch(mapArmy(army), share)).toEqual(launch(army, share));
  }
});

test("in flight only the destination decides who goes down with a planet", () => {
  const { front, fight } = battle();
  front.left = 0.1;
  expect(fight.send(0, 0, 1, 0.5)).toBe(true);
  expect(fight.send(1, 0, 2)).toBe(true);
  const before = structuredClone(front);
  fight.tick(0.1);
  expect(front.moves.map((m) => m.to)).toEqual([2]);
  // Four at the launch site and three still heading for the other striped planet.
  expect(meal(before, front, 0)).toEqual({ planets: 2, yours: 0, ships: 7, worst: { side: 1, ships: 3 } });
  expect(meal(before, front, -1)?.worst).toEqual({ side: 0, ships: 7 });
});

test("what the black hole ate is told to everybody, first what you lost yourself", () => {
  const { front, a, b } = battle(), copy = () => JSON.parse(JSON.stringify(front)), before = copy(), name = (k: number) => ["You", "Pip"][k];
  b.armies[1] = armyOf(3); const full = copy();
  a.gone = b.gone = true; a.armies = {}; b.armies = {}; const after = copy();
  expect(meal(full, after, 0)).toEqual({ planets: 2, yours: 0, ships: 7, worst: { side: 1, ships: 6 } });
  expect(meal(full, after, 1)).toEqual({ planets: 2, yours: 2, ships: 6, worst: { side: 0, ships: 7 } });
  expect(meal(after, after, 0)).toBeNull(); expect(meal(null, after, 0)).toBeNull(); expect(meal(before, full, 0)).toBeNull();
  expect(mealText(meal(full, after, 0)!, name)).toBe("You lost 7 ships");
  expect(mealText(meal(full, after, 1)!, name)).toBe("You lost 2 planets and 6 ships");
  expect(mealText(meal(full, after, -1)!, (k) => ["Jo", "Pip"][k])).toBe("Jo lost 7 ships");
  expect(mealText({ planets: 1, yours: 0, ships: 0, worst: null }, name)).toBe("Nobody was there");
});
