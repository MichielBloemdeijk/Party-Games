import { expect, test } from "vitest";
import { armyOf, Finale } from "../../../core/shared/finale.ts";
import { FlareState, Player } from "../schema.ts";
import { fight, standings } from "../client/television.ts";

test("Flare TV ranks the public territory count for players and combined sides", () => {
  const s = new FlareState(), counts = [17, 7, 5, 6, 9];
  for (const [i, id] of ["a", "b", "c", "d"].entries()) {
    const who = new Player(); who.name = id; who.team = 1 + i % 2; who.alive = id !== "d";
    s.seats.push(id); s.players.set(id, who);
  }
  expect(standings(s, counts, false).map(p => [p.name, p.score])).toEqual([["a", 7], ["c", 6], ["b", 5], ["d", 0]]);
  expect(standings(s, counts, true).map(p => p.score)).toEqual([13, 5]);
});

test("in a campaign, frame the route and then the battle on the right tiles", () => {
  const spot = { x: 0, y: 1, next: [1], owner: 0, building: "" as const, level: 0 };
  const front = { ...Finale.state([spot, { ...spot, owner: 1 }], [], 3), tiles: [71, 23], pause: 0 };
  expect(fight(front)).toEqual([]);
  front.moves.push({ from: 0, to: 1, side: 0, at: 0.5, army: armyOf(4) });
  expect(fight(front)).toEqual([71, 23]);
  front.nodes[1].armies[0] = armyOf(2);
  expect(fight(front)).toEqual([23]);
  front.nodes[1].gone = true;
  expect(fight(front)).toEqual([]);
});
