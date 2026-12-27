import type { Seen } from "../schema.ts";
import { planetName } from "../spec.ts";

/** A pick can stay private aboard. A returning player with a seat must rejoin the game. */
export function canWaitAboard(s: Seen, me: string, clock: number): boolean {
  if (!s.here.includes(me) || s.people[me].bot) return false;
  if (s.stage === "choose") return clock < 0 && s.chosen.includes(me);
  return s.stage === "play" && !!s.round?.invited && !s.round.invited.includes(me);
}

/** Settlement moves the campaign clock forward before the result is shown. */
export function finishedTurn({ war, last }: Pick<Seen, "war" | "last">) {
  if (!last?.gains) return { chapter: war.chapter, turn: war.turn - 1 };
  return { chapter: war.phase === "finale" ? war.chapter : war.chapter - 1, turn: war.rules.turns };
}

/** Report the actual owner, even when a fleet or a fort changed the outcome. */
export function planetResult({ war, last }: Pick<Seen, "war" | "last">, me: string, side: number, name: (side: number) => string): string {
  const i = last?.choices[me];
  if (!last || i === undefined || side < 0) return "";
  const planet = planetName(i), owner = war.planets[i].owner, change = last.falls.find((f) => f.planet === i);
  if (owner < 0) return "";
  if (!change) return `${name(owner)} kept ${planet}`;
  if (change.from < 0) return `${name(owner)} claimed ${planet}`;
  return `${name(owner)} took ${planet} from ${change.from === side ? "you" : name(change.from)}`;
}

/** A player who left after voting no longer counts towards the total. */
export const readyCount = (s: Seen): number => s.go.filter((id) => s.here.includes(id) && !s.people[id]?.bot).length;
