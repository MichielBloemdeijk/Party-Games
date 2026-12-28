import { expect, test } from "vitest";
import { cycle, initialShare } from "../client/commands.ts";
import { armyOf, command, Finale, FINALE } from "../finale.ts";

function map() {
  const state = Finale.state([0, 1, 2].map((x) => ({
    x, y: 1, next: [], owner: 1, building: "", level: 0,
  })), [0, 1].map((x) => ({ x, y: 0, next: [0, 1, 2], fleets: 0 })), 2);
  return Object.assign(state, { pause: 0 });
}

test("fleet keys wrap in both directions, including contested fleets but skipping empty bases", () => {
  const f = map();
  f.nodes[0].owner = 0;
  f.nodes[1].armies[0] = armyOf(3);
  f.nodes[2].gone = true;
  expect(cycle(f, 0, -1, 1)).toBe(3);
  expect(cycle(f, 0, 3, 1)).toBe(1);
  expect(cycle(f, 0, 3, -1)).toBe(1);
  expect(cycle(f, 0, 1, 1)).toBe(3);
  expect(cycle(f, 0, 3, 1, true)).toBe(0);
  expect(initialShare(armyOf(1, 1, 1))).toBe(1);
  expect(initialShare(armyOf(2, 1, 1))).toBe(0.5);
});

test("a stranded bot with a full home fleet challenges the weakest reachable defence", () => {
  const f = map(), sim = new Finale(() => 0, f);
  f.nodes[3].armies[0] = armyOf(FINALE.full);
  f.nodes[0].armies[1] = armyOf(FINALE.full + 4);
  f.nodes[1].armies[1] = armyOf(FINALE.full);
  f.nodes[2].gone = true;
  command(sim, 0, () => 1, 0.05, 0.35);
  expect(f.moves).toMatchObject([{ from: 3, to: 1, army: armyOf(FINALE.full) }]);
  f.nodes[3].armies[0] = armyOf(FINALE.full);
  f.act = f.acts; f.left = 0.1;
  command(sim, 0, () => 1, 0.05, 0.35);
  expect(f.moves).toHaveLength(1);
});
