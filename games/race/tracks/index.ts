import type { TrackDef } from "../track.ts";
import { airport } from "./airport.ts";
import { aisle } from "./aisle.ts";
import { bath } from "./bath.ts";
import { canyon } from "./canyon.ts";
import { deep } from "./deep.ts";
import { funfair } from "./funfair.ts";
import { harbour } from "./harbour.ts";
import { house } from "./house.ts";
import { jungle } from "./jungle.ts";
import { moon } from "./moon.ts";
import { nap } from "./nap.ts";
import { popup } from "./popup.ts";
import { siesta } from "./siesta.ts";
import { snow } from "./snow.ts";
import { soup } from "./soup.ts";
import { volcano } from "./volcano.ts";

// How to describe a track. All fields are explained in TrackDef (track.ts), and this is how to work with it:
//
// - `corners` are the corners of the road before they are rounded, in metres, with how round each one is. x goes right on the map and y goes
//   down. Straights are what is left between two corners, so make the distance between two of them larger than both cuts. The lap closes by itself.
// - Everything else says where it is with the number of a corner: 3 is the middle of corner 3 and 3.5 is halfway to corner 4.
//   So moving one corner moves everything with it.
// - Radius and speed: the top is 50 m/s. Without drifting that goes round 74 m, and 46 m/s round 62 m. A drift goes round 45 m at 50 m/s, and round 38 m
//   at 46 m/s. Banking helps: at 10 degrees 35 m is enough for a drift at full speed. Below 20 m everybody has to brake.
// - A lap is 1900 to 2300 m, and takes 40 to 48 seconds. The model of line.ts needs about 41 seconds for 2140 m.
// - `side` goes from -1, the left edge of the road, to 1, the right edge. Beyond that is the verge.
//
// - A spiral is a row of corners from `spiral` (shape.ts). Two pieces of road above each other need about 8 m between them.
// - Bots take a shortcut in 12 to 42% of the laps, the better ones more. At a fork, where one way is as good as the other, `often` says how many do.
//
// Look at it with `node --import tsx games/race/tracks/look.ts`, which also says how long a lap is, how tight every corner is and what is wrong.

/** All tracks by the name that a level uses. Which ones make a Grand Prix together is in cups.ts. */
export const TRACKS = {
  airport, siesta, canyon, harbour,
  snow, jungle, deep, volcano,
  aisle, house, bath, nap,
  funfair, popup, soup, moon,
} satisfies Record<string, TrackDef>;
export type TrackId = keyof typeof TRACKS;
