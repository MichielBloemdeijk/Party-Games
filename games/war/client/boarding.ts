import type { Seen } from "../schema.ts";
import { canWaitAboard } from "./recap.ts";

/** Here "the clock" only counts once the bell is near. Before that a turn has all the time in the world, also when people can see how long it takes. */
export const bellClock = (stage: string, clock: number, bell: number): number => stage === "choose" && clock > bell ? -1 : clock;
const crew = (s: Seen, me: string): boolean => !!s.homes && s.here.includes(me) && !!s.people[me] && !s.people[me].bot && s.war.sides.some((x) => x.people.includes(me));
/** There is time to walk around in your ship: nothing in the war waits for you now, or the bell is far away. */
export const mayBoard = (s: Seen, me: string, clock: number): boolean => crew(s, me) && (s.stage === "chapter" || s.stage === "wait" || (s.stage === "choose" ? clock < 0 : canWaitAboard(s, me)));
/** Whoever is aboard already only has to leave when the war needs them. */
export const mayStay = (s: Seen, me: string, clock: number): boolean => mayBoard(s, me, clock) || (crew(s, me) && canWaitAboard(s, me));
/**
 * Nobody is moved without asking for it. Whoever chose so in the menu starts aboard: when a war begins, and after each game.
 * `before` is the stage before this one, "lobby" when there was no war yet, or "" for somebody who comes in the middle: they see the map first. After waiting for people everybody stays where they are.
 */
export const startsAboard = (before: string, s: Seen, me: string, clock: number, wants: boolean): boolean => wants && !!before && before !== "wait" && before !== s.stage && (s.stage === "chapter" || s.stage === "choose") && mayBoard(s, me, clock);
/** You can fly over the map all the time, but not when the bell has come and you did not choose yet. */
export const mayFly = (s: Seen, me: string, clock: number, chosen: boolean): boolean => s.stage !== "bell" && s.stage !== "over" && !!s.people[me] && s.war.sides.some((x) => x.people.includes(me)) && !(s.stage === "choose" && clock >= 0 && !chosen);
