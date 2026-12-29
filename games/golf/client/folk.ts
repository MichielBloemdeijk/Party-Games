import { ball, hoop, lathe, rod, type Clay } from "../../../core/client/clay.ts";
import { bevel, puck } from "../../../core/client/surface.ts";
import * as THREE from "three";

/** Puts what `f` draws at a place, turned around and in another size. `turn` 0 looks at the camera, to +z. */
export function at(clay: Clay, x: number, y: number, z: number, turn: number, size: number, f: () => void): void {
  const old = clay.frame.clone(); clay.frame.multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, turn, 0)), new THREE.Vector3(size, size, size))); f(); clay.frame.copy(old);
}
/** How somebody stands: arms along the body, both up, one up to wave, on the hips, or lying down. */
export type Pose = "stand" | "cheer" | "wave" | "hold" | "sit" | "sleep";
export interface FolkLook { x: number; y: number; z: number; turn?: number; size?: number; color: string; pose?: Pose; /** On the head. */ hat?: "cap" | "straw" | "top" | "pirate" | "knight" | "hard" | "wool" | "crown" | "party"; trim?: string }
/** A small person with a helmet and eyes, like the characters of all games. About 1.5 metres high. */
export function folk(c: Clay, o: FolkLook): void {
  const { color, pose = "stand", trim = "#fff3dc" } = o, small = 14;
  at(c, o.x, o.y, o.z, o.turn ?? 0, o.size ?? 1, () => {
    const body = () => {
      const low = pose === "sit" ? 0.14 : 0.34;
      if (pose === "sit") for (const s of [-1, 1]) c.add(ball(10), "#2b3050", s * 0.17, 0.12, 0.34, { size: [0.13, 0.12, 0.3] }); else for (const s of [-1, 1]) c.add(rod(0.12, 0.34, 0.13, 10), "#2b3050", s * 0.16, 0.17, 0);
      c.add(ball(small), color, 0, low + 0.28, 0, { size: [0.36, 0.4, 0.29] }); c.add(ball(small), color, 0, low + 0.86, 0, { size: 0.37, top: color });
      c.add(ball(small), "#0b0e1a", 0, low + 0.86, 0.13, { size: [0.29, 0.2, 0.27], top: "#1b2140" });
      for (const s of [-1, 1]) if (pose === "sleep") c.add(bevel(0.1, 0.025, 0.02, 0.005), "#dff6ff", s * 0.11, low + 0.85, 0.4, { glow: 1.1 }); else c.add(ball(8), "#e9fbff", s * 0.105, low + 0.88, 0.375, { size: [0.042, 0.08, 0.03], glow: 1.4 });
      const arm = (s: number, tilt: number, lift: number) => c.add(rod(0.085, 0.42, 0.1, 8), color, s * (0.38 + Math.sin(tilt) * 0.16), low + 0.42 + lift, 0.02, { turn: [0, 0, s * tilt] });
      const up = (s: number) => arm(s, 2.5, 0.28), down = (s: number) => arm(s, pose === "hold" ? 1.2 : 0.45, -0.12);
      if (pose === "cheer") { up(-1); up(1); } else if (pose === "wave") { up(1); down(-1); } else { down(-1); down(1); }
      const y = low + 1.1;
      switch (o.hat) {
        case "cap": c.add(ball(small), trim, 0, y - 0.02, 0, { size: [0.36, 0.2, 0.36] }); c.add(puck(0.24, 0.05, 0.02, 14), trim, 0, y, 0.3); break;
        case "straw": c.add(puck(0.62, 0.05, 0.02, 20), "#eac56e", 0, y + 0.02, 0); c.add(rod(0.32, 0.24, 0.26, 16), "#eac56e", 0, y + 0.14, 0); c.add(rod(0.325, 0.08, 0.31, 16), trim, 0, y + 0.08, 0); break;
        case "top": c.add(puck(0.46, 0.05, 0.02, 20), "#23243a", 0, y + 0.02, 0); c.add(rod(0.27, 0.5, 0.31, 16), "#23243a", 0, y + 0.27, 0); c.add(rod(0.28, 0.1, 0.285, 16), trim, 0, y + 0.1, 0); break;
        case "pirate": c.add(lathe([[0.44, 0], [0.5, 0.16], [0.3, 0.3], [0, 0.36]], 16), "#23243a", 0, y - 0.08, 0, { size: [1.15, 1, 0.8] }); c.add(ball(8), "#fff8ee", 0, y + 0.08, 0.34, { size: [0.1, 0.1, 0.05] }); break;
        case "knight": c.add(lathe([[0.41, -0.32], [0.42, 0], [0.3, 0.24], [0, 0.34]], 16), "#aab3c8", 0, y - 0.06, -0.03, { metal: true }); c.add(ball(10), trim, 0, y + 0.36, -0.06, { size: [0.07, 0.2, 0.2] }); break;
        case "hard": c.add(ball(small), trim, 0, y - 0.04, 0, { size: [0.41, 0.27, 0.43] }); c.add(puck(0.45, 0.05, 0.02, 18), trim, 0, y - 0.02, 0.04); break;
        case "wool": c.add(ball(small), trim, 0, y - 0.05, 0, { size: [0.39, 0.3, 0.39] }); c.add(hoop(0.35, 0.07, 6.2832, 16), "#fff8ee", 0, y - 0.06, 0, { turn: [Math.PI / 2, 0, 0] }); c.add(ball(8), "#fff8ee", 0, y + 0.3, 0, { size: 0.11 }); break;
        case "crown": c.add(rod(0.3, 0.16, 0.34, 14), "#ffcf3f", 0, y + 0.04, 0, { metal: true }); for (let i = 0; i < 6; i++) c.add(ball(6), "#ffcf3f", Math.cos(i * 1.047) * 0.33, y + 0.18, Math.sin(i * 1.047) * 0.33, { size: 0.07, metal: true }); break;
        case "party": c.add(rod(0.24, 0.5, 0.01, 12), trim, 0.05, y + 0.22, 0, { turn: [0, 0, -0.15] }); c.add(ball(8), "#fff8ee", 0.09, y + 0.5, 0, { size: 0.09 }); break;
      }
    };
    if (pose === "sleep") { const old = c.frame.clone(); c.frame.multiply(new THREE.Matrix4().makeRotationX(-1.25)).multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.3)); body(); c.frame.copy(old); } else body();
  });
}
/** A rubber duck, because every course hides one. It looks to +z and is 1 high. */
export function duck(c: Clay, x: number, y: number, z: number, turn = 0, size = 1, color = "#ffd23f"): void {
  at(c, x, y, z, turn, size, () => { c.add(ball(14), color, 0, 0.26, -0.05, { size: [0.36, 0.28, 0.46], top: color }); c.add(ball(10), color, 0, 0.4, -0.46, { size: [0.16, 0.16, 0.16] }); c.add(ball(14), color, 0, 0.72, 0.2, { size: 0.27, top: color }); c.add(ball(8), "#ff8a2b", 0, 0.68, 0.48, { size: [0.14, 0.05, 0.14] }); for (const s of [-1, 1]) { c.add(ball(6), "#17182a", s * 0.12, 0.78, 0.42, { size: 0.045 }); c.add(ball(10), color, s * 0.33, 0.32, -0.08, { size: [0.09, 0.15, 0.27] }); } });
}
