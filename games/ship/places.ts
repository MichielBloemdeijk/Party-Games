import { dirOf } from "./globe.ts";
import { OUTPOSTS, type OutpostDeed } from "./outposts.ts";
import type { Deed } from "./pieces.ts";

export { dirOf };

type Vec = [number, number, number];
export interface PlaceDef {
  name: string; hello: string;
  /** Where its middle is in space, and how deep it hangs below the ships. */
  x: number; y: number; r: number; ground: string; seed: number;
  /** Where you want to go once you are there. */
  look: Vec;
  /** `hot` throws back whoever touches it. */
  solids: { at: Vec; r: number; h: number; hot?: boolean }[];
  uses: { at: Vec; up: number; label: string; does: PlaceDeed; says: string[]; /** Which one, for things that are there more than once. */ n?: number }[];
  /** They throw you up. */
  pads?: Vec[];
}
export type PlaceDeed = "talk" | "bell" | "box" | "button" | OutpostDeed | Deed;

/** Where the nine sheep of the sheep moon stand. The one with number BELL has a bell on. */
export const HERD = Array.from({ length: 9 }, (_, i) => dirOf(1 - (i % 3) * 0.42, i * 2.2 + 0.6)), BELL = 7;
export const PADS = Array.from({ length: 20 }, (_, i) => dirOf(Math.asin(1 - (i + 0.5) / 10), i * 2.4));
export const BOX = dirOf(0.72, 0.25), BUTTON = dirOf(1.15, 0.2), SOFA = dirOf(1.1, 0.9), LENS = dirOf(0.88, 0.75), BARN = dirOf(1.35, 0.3);
/** Wreckage: part, place, size and how it lies. */
export const WRECK = [["bathtub", 1.15, 0.2, 1.9, 0.5, 0.9], ["rocket", 0.9, 1.3, 2, -0.6, 0.3], ["plank", 0.75, -0.5, 1.9, 0.3, 0.9], ["plank", 0.5, 0.7, 1.9, 0.1, 0.35], ["fan", 0.65, 2.3, 1.7, 1.2, 0.2], ["toilet", 0.1, -0.9, 1.6, 0.2, 2.4]] as const;

/** The moving van drives, so its x and y are where it is now. */
export const PLACES: PlaceDef[] = [
  {
    name: "the sheep moon", hello: "The sheep moon. One of them has a bell on. You can feel it.", x: 0, y: 72, r: 13, ground: "#7fb069", seed: 1, look: dirOf(1, 0.6),
    solids: [...HERD.map((at) => ({ at, r: 0.5, h: 1 })), { at: BARN, r: 1.95, h: 9 }],
    uses: HERD.map((at, i) => ({ at, up: 0.8, label: "Pet the sheep", does: i === BELL ? "bell" : "talk", says: i === BELL ? ["Sheep bell! The sheep on your ship no longer kicks. It rings now."] : ["Baa.", "Baa?", "It is not this one.", "This one bites.", "It ignores you."] })),
  },
  {
    name: "the wreck", hello: "Somebody had a worse ship than you. There is a box in it.", x: -80, y: 108, r: 11, ground: "#c2875f", seed: 5, look: BOX,
    solids: [...WRECK.filter(([p]) => p !== "plank").map(([, lat, lon]) => ({ at: dirOf(lat, lon), r: 0.8, h: 9 })), { at: BOX, r: 0.75, h: 1 }],
    uses: [{ at: BOX, up: 0.7, label: "Open the box", does: "box", says: ["Empty. Somebody always leaves something new, so come back later."] }],
  },
  {
    name: "the lookout", hello: "The lookout. From this sofa you can see everybody.", x: 84, y: 92, r: 10, ground: "#9b8bd6", seed: 8, look: SOFA,
    solids: [{ at: SOFA, r: 1.25, h: 1 }, { at: LENS, r: 0.45, h: 9 }],
    uses: [{ at: SOFA, up: 0.8, label: "Lie on the sofa", does: "talk", says: ["Nothing happens. Wonderful."] }, { at: LENS, up: 1.3, label: "Look through it", does: "talk", says: ["You see your own ship. It could use a sticker.", "Somebody waves. Or is it a sheep?"] }],
  },
  {
    name: "the jumping moon", hello: "The jumping moon. Everything bounces here.", x: -46, y: 180, r: 11, ground: "#d9a7c7", seed: 13, look: dirOf(1, 0.3), solids: [], uses: [], pads: PADS,
  },
  {
    name: "the button", hello: "A moon with one button. What could go wrong?", x: 62, y: 176, r: 9, ground: "#e8c547", seed: 21, look: BUTTON,
    solids: [{ at: BUTTON, r: 1.9, h: 1.1 }],
    uses: [{ at: BUTTON, up: 0.95, label: "Press the button", does: "button", says: ["The button makes the moon jump. That is all it does.", "Again? It really is only this.", "You like this button."] }],
  },
  ...OUTPOSTS,
];
/** The number of the first one in outposts.ts. */
export const FIRST_PLACE = PLACES.length - OUTPOSTS.length + 1;
/** How far the ground is from the middle, in this direction. Planets are a bit bumpy. */
export const heightOf = (p: PlaceDef, x: number, y: number, z: number): number => p.r * (1 + 0.022 * Math.sin(x * 5.1 + p.seed) * Math.cos(y * 4.7) * Math.sin(z * 4.3 + 1));
/** How close to the middle of a planet a ship can come. */
export const berth = (p: PlaceDef): number => p.r + 6.5;
