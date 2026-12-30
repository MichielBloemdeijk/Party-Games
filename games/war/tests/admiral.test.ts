import { expect, test } from "vitest";
import { TICK_RATE } from "../../../core/shared/config.ts";
import { rngFrom } from "../../../core/shared/random.ts";
import { Campaign } from "../campaign.ts";
import { commandExpert } from "../admiral.ts";
import { armyOf, Finale, FINALE, UNIT_IDS, UNITS } from "../finale.ts";
import { EXPERT_ORDER_SECONDS } from "../spec.ts";

/** Three planets in a row. Each home is next to one end of it. */
function battle(owners = [0, -1, 1]) {
  const planets = owners.map((owner, x) => ({
    x, y: 1, owner, next: [x - 1, x + 1].filter((i) => i >= 0 && i < owners.length), building: "" as const, level: 0,
  }));
  const homes = (owners.includes(2) ? [0, 2, 1] : [0, 2]).map((x) => ({ x, y: 0, next: [x], fleets: 0 }));
  return new Finale(() => 0, Finale.state(planets, homes, 2));
}
const order = (f: Finale, dt = 1 / TICK_RATE) => commandExpert(f, 0, () => 0, dt);

test("one order at a time, with the clock stopped between acts", () => {
  const f = battle(), s = f.state;
  s.shield = 20;
  order(f);
  expect(s.moves).toMatchObject([{ from: 0, to: 1 }]);
  expect(s.nodes[3].make).toBe("dart");
  s.phase = "game";
  order(f, EXPERT_ORDER_SECONDS);
  s.phase = "map";
  order(f, EXPERT_ORDER_SECONDS - 0.1);
  expect(s.nodes[3].make).toBe("dart");
  order(f, 0.1);
  expect(s.nodes[3].make).toBe("tank");
  expect(s.moves).toHaveLength(1);
});

test("a full, landless home takes the weakest reachable defence even outside its lanes", () => {
  const f = battle([1, 1, 1]), s = f.state;
  s.nodes[3].armies[0] = armyOf(FINALE.full);
  for (const i of [0, 1, 2]) s.nodes[i].armies[1] = armyOf(100 - 10 * i);
  commandExpert(f, 0, () => 1, 1 / TICK_RATE);
  expect(s.moves).toMatchObject([{ from: 3, to: 2, army: armyOf(FINALE.full) }]);
  expect(s.nodes[3].next).toEqual([0]);
});

test("a damaged home fleet that looks full gets the same first order as a fresh one", () => {
  const f = battle([1, 1, 1]);
  f.state.nodes[3].armies[0] = armyOf(10.5, 9.7, 9.78);
  commandExpert(f, 0, () => 1, 1 / TICK_RATE);
  expect(f.state.moves).toHaveLength(1);
});

test("a desperate launch still respects shields, the black hole and the last clock", () => {
  const f = battle([1, 1, 1]), s = f.state;
  s.nodes[3].armies[0] = armyOf(FINALE.full);
  s.shield = 1;
  order(f);
  expect(s.moves).toEqual([]);
  delete s.shield;
  s.nodes[0].gone = true;
  s.nodes[1].doomed = true;
  s.left = 1;
  order(f, EXPERT_ORDER_SECONDS);
  // The planet at the other end will still exist after the break.
  expect(s.moves).toMatchObject([{ from: 3, to: 2 }]);
  s.moves = [];
  s.nodes[3].armies[0] = armyOf(FINALE.full);
  s.act = s.acts;
  order(f, EXPERT_ORDER_SECONDS);
  expect(s.moves).toEqual([]);
});

test("evacuate the whole fleet to a surviving planet before it is eaten", () => {
  const f = battle([0, 0, 1]), s = f.state;
  s.nodes[0].doomed = true;
  s.nodes[0].armies[0] = armyOf(9, 7, 5);
  s.left = 8;
  order(f);
  expect(s.moves).toMatchObject([{ from: 0, to: 1, army: armyOf(9, 7, 5) }]);
});

test("production counters every visible ship type without peeking at build timers", () => {
  for (const type of UNIT_IDS) {
    const f = battle([0, 1, 1]), s = f.state;
    for (const n of s.nodes) {
      n.make = type;
      n.armies[n.owner] = armyOf();
      if (n.owner === 1) n.armies[1][type] = 15;
      Object.defineProperty(n, "ready", { get() { throw new Error("Unpublished timer"); } });
    }
    order(f);
    expect(UNITS[s.nodes[3].make].beats).toBe(type);
  }
});

test("in a close finish take crowns from the leader, skipping a planet our ships will already take", () => {
  for (const underway of [false, true]) {
    const f = battle([1, 0, 2]), s = f.state;
    s.act = s.acts;
    s.left = 10;
    s.crowns = [90, 50, 100];
    s.nodes[1].armies[0] = armyOf(20);
    s.nodes[3].armies[0] = armyOf();
    if (underway) s.moves.push({ from: 1, to: 2, side: 0, army: armyOf(20), at: 0.7 });
    order(f);
    expect(s.moves.at(-1)).toMatchObject({ from: 1, to: underway ? 0 : 2 });
  }
});

test("differences too small to see on the map do not break a tie", () => {
  function target(offset: number) {
    const f = battle([1, 0, 2]), s = f.state;
    s.act = s.acts;
    s.left = 10;
    s.crowns = [90, 100 + offset, 100 - offset];
    s.nodes[0].armies[1] = armyOf(3 - offset);
    s.nodes[2].armies[2] = armyOf(3 + offset);
    s.nodes[1].armies[0] = armyOf(20);
    s.nodes[3].armies[0] = armyOf();
    order(f);
    expect(s.moves).toHaveLength(1);
    return s.moves[0].to;
  }
  expect(target(0.01)).toBe(target(-0.01));
});

test("in both kinds of War the commander can expand while the opening shields are up", () => {
  for (const economy of [false, true]) {
    const rng = rngFrom(211), war = Campaign.start(rng, [["a"], ["b"], ["c"], ["d"]], { economy });
    const f = Finale.from(rng, war), before = f.held(0);
    for (let k = 0; k < 18 * TICK_RATE; k++) {
      f.tick(1 / TICK_RATE);
      commandExpert(f, 0, rng, 1 / TICK_RATE);
    }
    expect(f.state.shield).toBeGreaterThan(0);
    expect(f.held(0)).toBeGreaterThan(before);
  }
});
