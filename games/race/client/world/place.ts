import type { Mood } from "../../../../core/client/film.ts";
import type { StudioOptions } from "../../../../core/client/studio.ts";
import type { Track } from "../../track.ts";
import type { Steps } from "./kit.ts";
import type { Yard } from "./parts.ts";
import type { RoadLook, Sides } from "./road.ts";

// What every place has to say about itself. The file with its name exports one `Site`, and index.ts builds the world out of it.

/** The light, and the colours of everything that all places have. */
export interface Place {
  mood: Mood; light?: StudioOptions; road: RoadLook;
  /** How bright people are without lamps, and how much the road shines. */
  air: number; wet: number; fence: string; tyres: [string, string];
  /** The arch at the start line: how much its board glows, its beams and its lamps. */
  gate: { glow: number; color: string; lamp: string };
  /** What you fall into next to an open edge: how high it lies, and the colour of the splash when it is no water. Left out: only dust, far below. Whoever falls from a road below it only gets dust too. `over` says where it is, when it does not lie everywhere; outside of it, a place is as one without a sea. */
  sea?: { high: number; splash?: string; over?: (x: number, z: number) => boolean };
}
/** What a place knows once it has seen the road. */
export interface Plan {
  /** Height of the land. Lamps, walls and stands put their feet on it. */
  ground: (x: number, z: number, y?: number) => number;
  /** Puts everything there. It stops after every small step. */
  build(y: Yard): Steps;
  /** Where the road has no wall, or a low one. */
  sides?: Sides;
}
export interface Site {
  /** A function, because the pictures on the boards are only there when a page draws. */
  look(): Place;
  plan(t: Track): Plan;
}
