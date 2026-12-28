import type * as THREE from "three";
import type { Kind } from "../art.ts";
import type { Style } from "../music.ts";

/** What a place on the map is: a yellow star, a nebula, a blue giant or a red dwarf. In space those are stars, elsewhere islands or flowers. */
export type Place = "sun" | "nebula" | "giant" | "dwarf";

/**
 * How one skin looks and sounds. The rules know nothing about it. Every model is made in code with the parts of art.ts and then baked
 * into one shape. `ink` 1 is paint in the colour of the empire, 2 is light in it, and 3 glows as hot as the sun is about to burst.
 */
export interface Skin {
  name: string;
  /** Points at +z. The lengths have to stay those of the ships in space, because the films and their collisions count on them:
   *  1.0, 1.6, 2.1 and 3.0 for strength 1 to 4, and never wider or higher than half of that to each side. */
  ship(strength: number): THREE.Group;
  /** What each kind of ship has behind it: x, y, z, size. Index 0 is empty. */
  engines: [number, number, number, number][][];
  /** How bright the flames behind those are, 0..1. */
  flame: number;
  /** Bubbles instead of flames. */
  bubbles?: boolean;
  /** Under water: what bursts becomes foam and bubbles instead of fire and smoke. */
  water?: boolean;
  /** All of it stays within 1 of the middle, on every side: in a film the ships fly right above it. The camera looks from above, at 45 to 60 degrees. */
  place(kind: Place): THREE.Group;
  /** What stands there when it is going to burst: the same size, and it grows with every round. Its hot parts have ink 3. */
  hot(): THREE.Group;
  /** About 0.2 in size, and the core is a ring of about 0.4 around a place. */
  building(kind: Kind): THREE.Group;
  /** Room for a building that is not there yet. Within 1 of the middle, drawn very small. */
  spot(): THREE.Group;
  /** GLSL. `n4(vec2)` is smooth noise that repeats every 1, `h1(float)` a random number and `t` the time. Colours are linear, 0..1.
   *  `vec3 sky(vec3 d)` is the colour in direction d (y is up), painted once. It may also use `fbm(vec3)`. */
  sky: string;
  /** `vec3 ground(vec2 p, vec2 slope, float r)` is what lies below the map at p. With `p + slope * depth` something lies deeper. r is 1 at the edge of the galaxy. */
  ground: string;
  /** `vec4 middle(vec2 p)` is what is in the middle instead of the black hole, with p from -1 to 1. Alpha says how much it covers. */
  middle: string;
  /** Light from everywhere, and from above. */
  light: { all: [number, number, number]; key: [number, number, number] };
  /** From close by: seams of plates, which look like planks, and rows of windows with light behind them. */
  close: { seams: boolean; windows: boolean };
  music: Style;
}
