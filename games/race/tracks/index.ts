import type { TrackDef } from "../track.ts";
import { canyon } from "./canyon.ts";
import { funfair } from "./funfair.ts";
import { harbour } from "./harbour.ts";
import { jungle } from "./jungle.ts";
import { snow } from "./snow.ts";
import { volcano } from "./volcano.ts";

// How to describe a track. All fields are explained in TrackDef (track.ts), and this is how to work with it:
//
// - `corners` are the corners of the road before they are rounded, in metres, with how round each one is. x goes right on the map and y goes
//   down. Straights are what is left between two corners, so make the distance between two of them larger than both cuts. The lap closes by itself.
// - Everything else says where it is with the number of a corner: 3 is the middle of corner 3 and 3.5 is halfway to corner 4.
//   So moving one corner moves everything with it.
// - Radius and speed: 46 m/s goes round about 53 m without lifting, a drift about 34 m. Below 20 m everybody has to brake.
// - A lap of about 1750 m takes 41 seconds.
// - `side` goes from -1, the left edge of the road, to 1, the right edge. Beyond that is the verge.
//
// Look at it with `node --import tsx games/race/tracks/look.ts`, which also says how long a lap is, how tight every corner is and what is wrong.

// - A spiral is a row of corners from `spiral` (shape.ts). Two pieces of road above each other need about 8 m between them.
//
/** All tracks by the name that a level uses. Which ones make a Grand Prix together is in cups.ts. */
export const TRACKS = { harbour, canyon, funfair, snow, jungle, volcano } satisfies Record<string, TrackDef>;
export type TrackId = keyof typeof TRACKS;
