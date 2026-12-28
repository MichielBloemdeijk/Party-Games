import * as THREE from "three";
import type { Shot } from "../stage.ts";

// Where the camera and the sun of shade.ts are. The sun may be as angry as it likes, but it never stands in front of the game.

type Looks = Extract<Shot, { height: number }>;
const HALF = Math.tan(Math.PI / 9);

/** What the camera sees of an arena of size `R` that once was `full`: all of it, with the sea behind it. When that gets too small it goes along with `at`. */
export function frame(R: number, full: number, aspect: number, at: { x: number; y: number } | null): Looks {
  // While the sea comes closer there stays some room around the rope.
  const up = aspect < 1, size = R + (full - R) * 0.3, tilt = up ? 0.74 : 1.12, a = Math.atan(tilt), sin = Math.sin(a), cos = Math.cos(a);
  // The front of the arena sits low in the picture. What is left is for the sea.
  const low = up ? 0.57 : 0.9, wide = (size + 0.5) / (HALF * aspect), high = (d: number, z: number) => (z * cos) / ((d - z * sin) * HALF);
  let h = Math.max(wide * 0.98 - 1, size * 1.9); for (let i = 0; i < 40 && high(h, -size) - high(h, size) < -(low + (up ? 0.4 : 0.47)); i++) h *= 1.02;
  const most = up ? Math.min(h, 40) : h, over = 1 - most / h; let z = 0; for (let i = 0; i < 12; i++) z += (high(most, size - z) - low) * most * HALF * 0.8;
  const room = Math.max(0, size + 0.8 - HALF * aspect * most), x = at ? Math.max(-room, Math.min(room, at.x)) + (over > 0.02 ? 0 : at.x * 0.04) : 0;
  if (over > 0.02 && at) z += (at.y - z) * Math.min(0.5, over * 1.6) - most * 0.02;
  return { x, y: z + (over > 0.02 || !at ? 0 : at.y * 0.03), height: most / 1.05, tilt };
}
/** The camera that belongs to it, as the view makes it. */
export function lookFrom(s: Looks, aspect: number, c = new THREE.PerspectiveCamera(40, aspect, 0.1, 400)): THREE.PerspectiveCamera {
  const a = Math.atan(s.tilt ?? 1), h = s.height * 1.05; c.position.set(s.x, Math.cos(a) * h, s.y + Math.sin(a) * h); c.lookAt(s.x, 0, s.y); c.updateMatrixWorld(); return c;
}

/** The sun with its rays is this much wider than its face. */
export const RAYS = 2;
/** People with their hats are not higher than this. */
export const TALLEST = 2.15;
/** A round place on the screen: the middle and the radius, where the picture is 2 high and 2 times `aspect` wide. */
export interface Spot { x: number; y: number; r: number }
const POINTS = 27, edge = new Float32Array(POINTS * 2), v = new THREE.Vector3();
/**
 * Where the sun is when shadows fall towards `turn`: over the sea, above everybody who stands at the far rope. It is as big as you `want`, or smaller when that does not fit.
 * `bar` is how much of the picture the clock covers at the top (0..2), and `right` how much the list of players covers at the side.
 */
export function sunSpot(camera: THREE.PerspectiveCamera, R: number, turn: number, want: number, bar: number, right: number, to: Spot): Spot {
  const A = camera.aspect, u = Math.max(-1, Math.min(1, -Math.cos(turn) / 0.87)), top = 1 - bar;
  for (let i = 0; i < POINTS; i++) { const a = Math.PI + (i / (POINTS - 1)) * Math.PI; v.set(Math.cos(a) * (R + 0.2), TALLEST, Math.sin(a) * (R + 0.2)).project(camera); edge[i * 2] = v.x * A; edge[i * 2 + 1] = v.y; }
  for (let r = want; ; r *= 0.94) {
    const side = u < 0 ? A - r * 0.8 : A - right - r * 0.85, x = Math.sign(u) * Math.abs(u) ** 0.6 * side; let y = -1;
    // The far rope is an arch: the disc rests on it like a ball on a hill.
    for (let i = 0; i < POINTS - 1; i++) for (let k = 0; k < 4; k++) { const f = k / 4, dx = edge[i * 2] + (edge[i * 2 + 2] - edge[i * 2]) * f - x, dy = edge[i * 2 + 1] + (edge[i * 2 + 3] - edge[i * 2 + 1]) * f; if (Math.abs(dx) < r) y = Math.max(y, dy + Math.sqrt(r * r - dx * dx)); }
    y += 0.02;
    // Only the tips of its rays may leave the picture.
    if (y + r * 0.72 <= top || r < 0.1) { to.x = x; to.y = Math.max(y, top - r * 0.9 - 0.12); to.r = r; if (to.y + r * 0.72 > top) to.y = Math.max(y, top - r * 0.72); return to; }
  }
}
/** How much of the picture the page covers there: at the top, and at the right by the list of players. On a phone on its side that list is a row at the top. */
export function covered(w: number, h: number, turn: number): [number, number] {
  const up = w < h, low = !up && h < 520; return [(up ? Math.min(150, h * 0.19) : low && turn > Math.PI / 2 ? 48 : 6) / (h / 2), up || low ? 0.02 : Math.min(260, w * 0.14) / (h / 2)];
}
/** That place in the world, `far` away from the camera. Returns how big it has to be there. */
export function hang(camera: THREE.PerspectiveCamera, s: Spot, far: number, to: THREE.Vector3): number {
  const half = Math.tan((camera.fov * Math.PI) / 360); to.set(s.x * half * far, s.y * half * far, -far).applyMatrix4(camera.matrixWorld); return s.r * half * far;
}
