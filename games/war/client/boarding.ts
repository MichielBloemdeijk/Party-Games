import type { Seen } from "../schema.ts";
import { canWaitAboard } from "./recap.ts";

/** There is time to walk around in your ship: nothing in the war waits for you now, or there is no bell yet. */
export function mayBoard(s: Seen, me: string, clock: number): boolean {
  if (!s.homes || !s.here.includes(me) || !s.people[me] || s.people[me].bot || !s.war.sides.some((x) => x.people.includes(me))) return false;
  return s.stage === "chapter" || s.stage === "wait" || (s.stage === "choose" && clock < 0) || canWaitAboard(s, me, clock);
}
/**
 * People start aboard their own ship: when a war begins, and after each game. Somebody who wants to stay on the map stays there.
 * `before` is the stage before this one, "lobby" when there was no war yet, or "" for somebody who comes in the middle: they see the map first. After waiting for people everybody stays where they are.
 */
export const startsAboard = (before: string, s: Seen, me: string, clock: number, stay: boolean): boolean => !stay && !!before && before !== "wait" && before !== s.stage && (s.stage === "chapter" || s.stage === "choose") && mayBoard(s, me, clock);
/** You can fly over the map all the time, but not when the bell has come and you did not choose yet. */
export const mayFly = (s: Seen, me: string, clock: number, chosen: boolean): boolean => s.stage !== "bell" && s.stage !== "over" && !!s.people[me] && s.war.sides.some((x) => x.people.includes(me)) && !(s.stage === "choose" && clock >= 0 && !chosen);
