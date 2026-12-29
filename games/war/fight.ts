/**
 * Who gets a planet, in one comparison: Power against Defence. Whoever comes with more Power than the planet has Defence takes it, and a tie changes nothing.
 * Power is one for everybody you beat in the game, and one for every fleet that went along. Defence stands on the planet. The numbers are whole and are never hidden.
 */
export type Reason = "beaten" | "fleets" | "guards" | "base" | "guest" | "fort" | "wonder" | "tech" | "leader" | "friend" | "big" | "rule";
/** After the number: "2 fleets", "1 fort". */
export const REASONS: Record<Reason, [one: string, more: string]> = {
  beaten: ["beaten", "beaten"], fleets: ["fleet", "fleets"], guards: ["guard", "guards"], base: ["planet", "planet"], guest: ["who lives there", "who lives there"], fort: ["fort", "fort"], wonder: ["wonder", "wonder"],
  tech: ["technology", "technology"], leader: ["your leader", "your leader"], friend: ["good neighbour", "good neighbour"], big: ["big empire", "big empire"], rule: ["rule", "rule"],
};
/** A number, and everything it is made of. The parts always add up to the number. */
export interface Force { n: number; parts: { why: Reason; n: number }[] }
/** One side that came for a planet. `id` is who of them did best, or "" when nobody of them could play, and then `place` is 0. */
export interface Raid { side: number; id: string; place: number; power: Force; /** Fleets that did not come back, by name. */ sunk: number[] }
/** Everything about one planet that somebody came for, after the game. The strongest comes first in `raids`. */
export interface Fight { planet: number; from: number; to: number; guest: string; defence: Force; /** The owner was there in person, or "". `place` is 0 when they were not there or could not play. */ home: string; place: number; raids: Raid[]; /** Guards that were lost, by name. */ sunk: number[]; /** Two were just as strong, and this decided: whoever has it keeps it, the side with fewer planets gets it, or with just as many the first in the list. */ tie?: "owner" | "small" | "first" }
