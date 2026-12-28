/** What kind of world every planet on the map is, and in which two colours it is drawn as a small picture: the map, the goal of a round and the result all show the same planet. */
export const PAINT = {
  green: ["#5fae52", "#2f7fb5"], ocean: ["#2f86c9", "#e6f5dd"], desert: ["#e2ad62", "#b8703a"], ice: ["#e4f4ff", "#93bfe4"],
  lava: ["#5a3540", "#ff6a1f"], gas: ["#f0cf9e", "#c98f5e"], toxic: ["#8a4fbd", "#7ff0a0"], rock: ["#a3a8b5", "#676c7b"],
} satisfies Record<string, [string, string]>;
export type World = keyof typeof PAINT;
/** What a planet looks like says what it gives. Without resources any planet can be anything. */
const LOOKS: Record<string, readonly World[]> = { energy: ["desert", "lava", "gas"], minerals: ["rock", "toxic", "ice"], science: ["green", "ocean"], "": ["green", "desert", "ocean", "toxic", "gas", "ice", "lava", "rock"] };
export const worldOf = (kind: string, i: number): World => LOOKS[kind][(i * 5 + (i >> 2)) % LOOKS[kind].length];
/** The two colours of planet `i`. */
export const paintOf = (war: { rules: { economy: boolean }; planets: readonly { kind: string }[] }, i: number): [string, string] => PAINT[worldOf(war.rules.economy ? war.planets[i].kind : "", i)];
