import * as THREE from "three";
import { LOOKS } from "../../../../core/client/light.ts";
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
  /** How painted the colours of buildings and things look, 0 (flat) to 1. Left out: 0.6. Smooth and clean places (tiles, plastic, paper) want 0.25 or less. */ grain?: number;
  /** How far the shared balance of the light goes, 0 (the light exactly as it is written) to 1. Left out: 1. See `balanced`. */ balance?: number;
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

const hsl = { h: 0, s: 0, l: 0 };
/** A colour with more colour in it, as light as `as`: mixed with a night sky it would get dark. */
const richer = (c: string, more: number, as = c): string => { const k = new THREE.Color(as), l = k.getHSL(hsl, THREE.SRGBColorSpace).l; k.set(c).getHSL(hsl, THREE.SRGBColorSpace); return `#${k.setHSL(hsl.h, Math.min(1, hsl.s * more), l, THREE.SRGBColorSpace).getHexString()}`; };
const between = (a: string, b: string, t: number): string => `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;
/**
 * The light of a place, in balance: shade takes the colour of the sky above it and of the floor below it instead of grey, the sun stands out a
 * little more, and far away things go into the colour of the sky behind them. The hour of the day and the mood stay what the place says.
 */
export function balanced(place: Place): Place {
  const t = place.balance ?? 1; if (!t) return place;
  const l = { ...LOOKS[place.mood], ...place.light?.look };
  const sky = richer(between(l.sky, l.mid, 0.3 * t), 1 + 0.35 * t, l.sky), look = { ...place.light?.look, sky, ground: richer(l.ground, 1 + 0.45 * t), key: richer(l.key, 1 + 0.1 * t), power: l.power * (1 + 0.08 * t), ...(l.haze ? { haze: richer(between(l.haze, l.mid, 0.12 * t), 1 + 0.15 * t, l.haze) } : {}) };
  return { ...place, light: { ...place.light, look } };
}
