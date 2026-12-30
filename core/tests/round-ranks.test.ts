import { expect, test } from "vitest";
import { duelOf, goalOrder } from "../shared/round.ts";
import { roundRanks, RoundTrip } from "../shared/trip.ts";

const players = ["ann", "bob", "cat", "dan", "eve", "fay"].map((id, i) => ({
  id, name: id, bot: false, team: Math.floor(i / 2) + 1, place: Math.floor(i / 2) + 1,
  score: i === 3 ? 5 : 2, falls: i === 0 ? 1 : 0, wins: 0,
}));

test("team place, contribution, falls and the same final draw decide the sign and the result", () => {
  const live = roundRanks("r", players, false), final = roundRanks("r", [...players].reverse(), true);
  expect(live.order.map((p) => p.id).slice(0, 4)).toEqual(["bob", "ann", "dan", "cat"]);
  expect(live.teams?.cat).toBe(2);
  expect(live.order).toEqual(final.order);
  const trip = new RoundTrip(() => { throw Error("No fresh draw"); });
  trip.plan("r", "sample", [], 10, [], { title: "Battle", prize: "", individual: "War" });
  trip.hear({ id: "r", players }, () => true, () => []);
  expect(trip.places).toEqual(final.order);
});

test("the opening draw is not a lead while every team and every player is level", () => {
  const start = players.map((p) => ({ ...p, score: 0, falls: 0, place: 1 }));
  const live = roundRanks("r", start, false), final = roundRanks("r", start, true);
  expect(live.drawOnly).toBe(true);
  expect(final.drawOnly).toBeUndefined();
  expect(live.order).toEqual(final.order);
  start[0].falls++;
  expect(roundRanks("r", start, false).drawOnly).toBeUndefined();
});

test("a caller that shares team places still awards both winners first", () => {
  const trip = new RoundTrip(() => 0);
  trip.plan("r", "sample", [], 10);
  trip.hear({ id: "r", players }, () => true, () => [], true);
  expect(trip.places?.map((p) => p.place)).toEqual([1, 1, 3, 3, 5, 5]);
});

test("two absences count as zero beaten, even when a missing player brought a fleet", () => {
  const goals = Object.fromEntries(players.map(({ id }) => [id, { title: id }]));
  const stake = { title: "Battle", prize: "", individual: "War", goals };
  const me = { title: "Take it", foes: ["eve"], ahead: { eve: 1 } };
  const result = players.slice(0, 4).map(({ id }, i) => ({ id, place: i + 1 }));
  const order = goalOrder(stake, result);
  expect(result).toHaveLength(4);
  expect(duelOf(me, "dan", order).won).toBe(true);
  expect(order.slice(-2)).toEqual([{ id: "eve", place: 6 }, { id: "fay", place: 6 }]);
});
