import { expect, test } from "vitest";
import { cycle, firstOrders } from "../client/commands.ts";
import { destinations } from "../client/fleets.ts";
import { armyOf, Finale, sizeOf } from "../finale.ts";
import type { Front } from "../schema.ts";

/** Three planets in a row: of the first side, of nobody, and of the second side. Every ship is next to its own planet. */
function row(shield?: number) {
  const spot = (x: number, owner: number, next: number[]) => ({ x, y: 1, next, owner, building: "" as const, level: 0 });
  const state = Finale.state([spot(0, 0, [1]), spot(1, -1, [0, 2]), spot(2, 1, [1])], [{ x: 0, y: 0, next: [0], fleets: 0 }, { x: 2, y: 0, next: [2], fleets: 0 }], 2);
  const f = new Finale(() => 0, state);
  if (shield) f.state.shield = shield;
  return f;
}
const front = (f: Finale) => ({ ...f.state, pause: 0 }) as Front;

test("at the start only free planets can be taken, until the shields go down", () => {
  const f = row(2);
  f.state.nodes[1].armies[0] = armyOf(5);
  expect(f.send(0, 1, 2)).toBe(false);
  expect(destinations(front(f), 1, 0, 1).has(2)).toBe(false);
  expect(f.send(0, 0, 1)).toBe(true);
  for (let i = 0; i < 50; i++) f.tick(0.05);
  expect(f.state.shield).toBeUndefined();
  expect(f.send(0, 1, 2)).toBe(true);
});

test("without a planet your ship can land anywhere, and not on the ship of somebody else", () => {
  const f = row();
  expect(f.send(0, 3, 2)).toBe(false);
  f.state.nodes[0].owner = 1; f.state.nodes[0].armies = { 1: armyOf(3) };
  expect([...destinations(front(f), 3, 0, 1).keys()]).toEqual([0, 1, 2]);
  expect(f.send(0, 3, 4)).toBe(false);
  expect(f.send(0, 3, 2)).toBe(true);
  expect(f.state.nodes[3].next).toEqual([0]);
});

test("ships on their way to a planet that vanishes turn around when the act ends early", () => {
  const f = row(), s = f.state;
  s.nodes[2].doomed = true;
  for (const n of s.nodes) if (!n.home) { n.owner = 1; n.armies = { 1: armyOf(20) }; }
  s.nodes[3].armies[0] = armyOf(6);
  f.send(0, 3, 2);
  s.grip = { side: 1, left: 0.01 };
  f.tick(0.05);
  expect(s.phase).toBe("game");
  expect(sizeOf(s.nodes[3].armies[0])).toBeGreaterThanOrEqual(6);
});

test("the first orders: a free planet, and then the big fleet", () => {
  const f = row(20);
  expect(firstOrders(front(f), 0, 0)).toMatchObject({ from: 0, to: 1 });
  expect(firstOrders(front(f), 0, 1)).toMatchObject({ from: 3, to: 0 });
  expect(firstOrders(front(f), 0, 0, 3)).toMatchObject({ from: 3, to: 0 });
  expect(firstOrders(front(f), 0, 2)).toBeNull();
});

test("starting with Space still teaches how to take a free planet after reinforcing from home", () => {
  const f = row(20), home = cycle(front(f), 0, -1, 1);
  expect(home).toBe(3);
  expect(f.send(0, home, 0, 0.5)).toBe(true);
  for (const wait of [0, 5]) {
    f.tick(wait);
    expect(firstOrders(front(f), 0, 1, -1, home)).toMatchObject({ from: 0, to: 1 });
    expect(firstOrders(front(f), 0, 1, 0, home)).toMatchObject({ from: 0, to: 1 });
    expect(firstOrders(front(f), 0, 1, home, home)).toMatchObject({ from: home, to: 0 });
  }
  expect(f.send(0, 0, 1, 0.5)).toBe(true);
  expect(firstOrders(front(f), 0, 2, -1, 0)).toBeNull();
});

test("the guide prefers a clear lane and stops when no free planet remains after reinforcing", () => {
  const f = row(20), { nodes } = f.state;
  const other = nodes.push({ ...nodes[1], next: [0], armies: {} }) - 1;
  nodes[0].next.push(other);
  expect(f.send(0, 3, 0, 0.5)).toBe(true);
  expect(f.send(1, 2, 1)).toBe(true);
  expect(firstOrders(front(f), 0, 1, -1, 3)).toMatchObject({ from: 0, to: other });
  expect(firstOrders(front(f), 0, 1, 0, 3)).toMatchObject({ from: 0, to: other });
  nodes[other].gone = true;
  expect(firstOrders(front(f), 0, 1, -1, 3)).toMatchObject({ to: 1, text: "Ships are heading here too" });
  f.tick(5);
  expect(firstOrders(front(f), 0, 1, -1, 3)).toBeNull();
});
