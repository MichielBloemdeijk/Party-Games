import * as THREE from "three";
import type { Live } from "./pieces.ts";
/** What a theme adds to a room. Nobody can move it, it comes and goes with the theme. */
export const THEME_DECOR: Record<number, (still: THREE.Group, live: THREE.Group, has: (dx: number, dy: number) => boolean, rnd: () => number) => Live | void> = {};
