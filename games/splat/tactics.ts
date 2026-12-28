import type { ClassDef, Content, WeaponDef } from "./spec.ts";

/** How a class is played. Distances are in units, times in seconds, and the rest is about 0 to 1. */
export interface Style {
  /** Fights best between these distances. */
  near: number; far: number;
  /** Avoids open ground and places that enemies can see. */
  care: number;
  /** Comes from the side or from behind. */
  flank: number;
  /** Likes to stand higher than the enemy. */
  high: number;
  /** Waits this long at a corner where somebody disappeared, before going after them. */
  hold: number;
  /** Takes cover below this share of its health. */
  retreat: number;
  /** Aims down the sights from this distance. */
  sights: number;
  /** Aims for the helmet: 0 is the belly, 1 the middle of the helmet. */
  head: number;
  /** Keeps shooting this long at the place where somebody just disappeared. */
  suppress: number;
  /** Picks a place with a long view and lets others come. */
  nest: number;
  /** Goes elsewhere after this many shots from one place. 0 = never. */
  move: number;
  /** Aims at the ground next to people who are lower. */
  splash: number;
  /** Dashes at people and out of trouble. */
  dash: number;
  /** Steps out of cover to shoot, and back in while the gun is not ready. */
  peek: number;
  /** Throws a grenade when it expects at least this share of its damage: at somebody it could shoot at, and at somebody behind something. */
  throwSeen: number; throwHidden: number;
}
export type StyleName = "allround" | "stream" | "scope" | "rush" | "lob" | "melee";

/** Tuned with simulated matches, see training.ts. */
export const STYLES: Record<StyleName, Style> = {
  // Holds the middle distance, and uses grenades to open up cover.
  allround: { near: 6, far: 15, care: 0.2, flank: 0.4, high: 0.4, hold: 0.9, retreat: 0.22, sights: 10, head: 0.75, suppress: 0.3, nest: 0, move: 0, splash: 0, dash: 0.5, peek: 0.3, throwSeen: 0.25, throwHidden: 0.25 },
  // Many weak shots: keeps the paint flying, also at the corner where somebody hides.
  stream: { near: 4, far: 10, care: 0.2, flank: 0.3, high: 0.3, hold: 0.6, retreat: 0.2, sights: 7, head: 0.75, suppress: 1, nest: 0, move: 0, splash: 0, dash: 0.3, peek: 0, throwSeen: 0.25, throwHidden: 0.25 },
  // One precise shot at a time, from far away and out of cover.
  scope: { near: 16, far: 45, care: 0.5, flank: 0, high: 0.5, hold: 1.2, retreat: 0.5, sights: 8, head: 0.85, suppress: 0, nest: 0.6, move: 2, splash: 0, dash: 0.8, peek: 0.1, throwSeen: 0.25, throwHidden: 0.25 },
  // Deadly up close and harmless from afar: sneaks up, strikes and is gone.
  rush: { near: 1.5, far: 6, care: 0.15, flank: 0.85, high: 0, hold: 0.2, retreat: 0.25, sights: 99, head: 0.4, suppress: 0, nest: 0, move: 0, splash: 0, dash: 1, peek: 0, throwSeen: 0.25, throwHidden: 0.25 },
  // Hits what is behind or next to cover, preferably from above.
  lob: { near: 6, far: 12, care: 0.2, flank: 0.1, high: 1, hold: 1, retreat: 0.4, sights: 99, head: 0, suppress: 0.6, nest: 0, move: 0, splash: 1, dash: 0.6, peek: 0.15, throwSeen: 0.25, throwHidden: 0.25 },
  // Only an arm's length: straight at them, from the side when there is time.
  melee: { near: 0, far: 2, care: 0.1, flank: 0.5, high: 0, hold: 0, retreat: 0, sights: 99, head: 0.2, suppress: 0, nest: 0, move: 0, splash: 0, dash: 1.4, peek: 0, throwSeen: 0.25, throwHidden: 0.25 },
};

/** Worked out from the first weapon, so that classes from the console get fitting tactics too. */
export const styleName = (w: WeaponDef | undefined): StyleName =>
  !w ? "allround" : w.range < 5 ? "melee" : w.blastRadius > 0 ? "lob" : w.zoom >= 2 ? "scope" : w.range < 22 || (w.pellets > 2 && w.spread > 0.08) ? "rush" : w.fireRate >= 9 ? "stream" : "allround";
export const styleOf = (content: Content, C: ClassDef): Style => STYLES[styleName(content.weapons[C.primary])];
