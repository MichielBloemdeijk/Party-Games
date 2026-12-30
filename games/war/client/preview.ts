import type { Came } from "../../../core/shared/round.ts";
import type { Seen } from "../schema.ts";
import { standing } from "./aim.ts";

/** A new player can take a bot's place on the map while that bot is still finishing the game. */
export function atTheBell(seen: Seen): Seen {
  const seats = seen.round?.seats;
  if (!seats) return seen;
  const before = new Map(Object.entries(seats).map(([id, next]) => [next, id]));
  const was = (id: string) => before.get(id) ?? id;
  const choices = Object.fromEntries(Object.entries(seen.choices).map(([id, p]) => [was(id), p]));
  const people = Object.fromEntries(Object.entries(seen.people).map(([id, p]) => [was(id), p]));
  const sides = seen.war.sides.map((s) => ({ ...s, people: s.people.map(was) }));
  return { ...seen, choices, people, war: { ...seen.war, sides } };
}

/** Same result as the ribbon, using the order in the borrowed room. */
export function preview(seen: Seen, me: string, order: Came[], final = false) {
  const places = new Map(order.map((r) => [r.id, r.place])), place = (id: string) => places.get(id) ?? Infinity;
  const stake = seen.round?.stake?.goals?.[me], known = places.has(me) && (final || order.some((r) => r.place > 1));
  const count = known ? standing(seen, me, place) : null;
  const won = count?.ahead ?? false;
  const tie = !!count && count.mine === count.theirs && (stake?.top !== undefined || !!stake?.foes?.length);
  return { count, won, tie, place, known };
}
