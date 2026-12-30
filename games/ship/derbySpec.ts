import { fine, num } from "../../core/shared/fields.ts";

// Settings of the two games with your own ship. Distances are in metres, times in seconds.
export const RACE_FIELDS = {
  speed: num(31, 5, 80, "How fast a normal ship flies"),
  pull: num(26, 5, 120, "How fast it gets there"),
  turn: num(3.1, 0.5, 10, "How fast a normal ship turns"),
  build: num(0.6, 0, 3, "How much it matters how a ship is built. 0 = every ship flies the same"),
  catchUp: num(0.26, 0, 1, "How much faster the last one flies than the first"),
  gap: num(280, 20, 2000, "How far behind you get all of that"),
  lead: num(0.05, 0, 0.5, "How much slower somebody flies who is far in front"),
  boost: num(0.6, 0, 2, "How much faster a boost is"),
  ring: num(0.45, 0, 5, "Seconds of boost for flying through a ring"),
  mud: num(0.55, 0.1, 1, "Part of the speed that is left outside of the course"),
  back: num(4, 0.5, 30, "Seconds beside the course until the glove puts you back on it"),
  wide: num(34, 10, 100, "From the middle of the course to its edge"),
  boxes: num(4, 0.5, 60, "Seconds until a box is back"),
  auto: num(9, 1, 60, "What you picked up goes off by itself after this long, for people with one free hand"),
  wrapped: num(3.2, 0, 20, "Seconds with toilet paper over your screen"),
  sheep: fine(4, 0, 20, "Seconds with a sheep on your roof"),
  spin: num(1.1, 0, 5, "Seconds that you spin"),
  late: num(24, 1, 120, "Seconds for the others after the first one is there"),
} as const;

export const SCRAP_FIELDS = {
  speed: num(24, 5, 80, "How fast a normal ship flies"),
  pull: num(24, 5, 120, "How fast it gets there"),
  turn: num(3.3, 0.5, 10, "How fast a normal ship turns"),
  build: num(0.8, 0, 3, "How much it matters how a ship is built. 0 = every ship flies the same"),
  hurt: num(1, 0.05, 10, "How much a hit breaks"),
  from: num(6, 0, 40, "Slower hits than this break nothing"),
  whole: num(270, 5, 2000, "How much a whole ship can take. A big one has more rooms, but each of them breaks sooner"),
  ram: num(0.75, 0.1, 5, "Seconds of a run-up"),
  ramSpeed: num(0.9, 0, 3, "How much faster you are then"),
  guard: num(1, 0, 1, "Part of a hit that your nose blocks during a ram"),
  armour: num(0.6, 0, 1, "Part of a hit that your nose blocks without a ram"),
  side: num(1.6, 0.1, 5, "How much more a hit on the side or the back breaks"),
  lasted: num(3, 0, 20, "Points for the last ship. The one before gets one less, and so on. Every room you break is one point"),
  ramRest: num(3.4, 0.2, 30, "Seconds until the next one"),
  yard: num(46, 20, 200, "Size of the yard, from the middle to the edge"),
  perShip: num(3.4, 0, 20, "How much further for every ship"),
  small: num(26, 10, 200, "Size at the end"),
  shrinkFrom: num(35, 0, 300, "When the yard starts to get smaller"),
  shrinkTo: num(120, 1, 300, "When it is at its smallest"),
  rust: num(135, 10, 300, "From here on everybody loses a room every few seconds, so it always ends"),
  rustEvery: num(4.5, 0.5, 30),
  throwSpeed: num(46, 5, 120, "How fast scrap flies that somebody throws"),
  throwHurt: num(15, 0, 100, "How much it breaks"),
  scraps: num(34, 0, 100, "Loose pieces at most"),
} as const;

/** Which game a mode is: "" is walking around on your ship. */
export const DERBIES = ["", "race", "scrap"] as const;
export type DerbyKind = (typeof DERBIES)[number];
