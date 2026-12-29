import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import type { Effects } from "../../../core/client/effects.ts";
import type { Country } from "../country.ts";
import { CHROME, Fleet, GLOSS, PLAIN, RUBBER, STEEL, type Model } from "./shapes.ts";

/** Everything that can fall off a truck, as a shape in the middle of itself. */
const SHAPES: Record<string, (m: Model) => void> = {
  jelly: (m) => m.of([0.06, 0, 0.18, 1]).loft("#ffffff", [{ x: -0.42, y: 0, w: 0.7, h: 0.66, n: 2.2 }, { x: 0, y: 0, w: 0.86, h: 0.8, n: 2.2 }, { x: 0.42, y: 0, w: 0.7, h: 0.66, n: 2.2 }], 14).both(0.26, (z) => m.of([0.12, 0, 0.35, 0]).ball("#ffffff", 0.5, 0.16, z, 0.2, [0.6, 1, 1], 9).ball("#17141f", 0.6, 0.16, z, 0.1, [0.6, 1, 1], 6)).of([0.5, 0, 0, 0]).ball("#6d1238", 0.46, -0.2, 0, 0.13, [0.4, 1.2, 1], 7),
  key: (m) => m.of(GLOSS).box("#fffaf0", 0, 0, 0, 1.05, 0.13, 0.3, 0.03), black: (m) => m.of(GLOSS).box("#17141f", 0, 0, 0, 0.8, 0.16, 0.18, 0.03), plank: (m) => m.of([0.1, 0.12, 0, 1]).box("#ffffff", 0, 0, 0, 1.2, 0.09, 0.62, 0.02),
  drop: (m) => m.of([0.14, 0, 0.14, 1]).ball("#ffffff", 0, 0, 0, 0.3, [1, 0.85, 1], 9), carrot: (m) => m.of([0.4, 0, 0, 0]).tube("#ff7a2e", 0, 0, 0, 0.17, 0.75, "x", 8, 0.03).of(PLAIN).ball("#5fae3c", -0.45, 0, 0, 0.16, [1.2, 0.7, 0.7], 6),
  tread: (m) => m.of(RUBBER).box("#8a5a3a", 0, 0, 0, 0.6, 0.24, 0.85, 0.06).box("#3a2a26", 0, -0.14, 0, 0.5, 0.1, 0.7, 0), bolt: (m) => m.of(CHROME).tube("#e6ebf5", 0, 0, 0, 0.12, 0.42, "x", 7).tube("#e6ebf5", 0.24, 0, 0, 0.2, 0.14, "x", 6),
  rocket: (m) => m.of([0.28, 0, 0, 1]).tube("#ffffff", 0, 0, 0, 0.23, 1.2, "x", 10).tube("#ffffff", 0.86, 0, 0, 0.32, 0.54, "x", 10, 0.01).of(PLAIN).tube("#fff4dc", 0, 0, 0, 0.236, 0.2, "x", 10).of([0.5, 0, 5, 0]).ball("#ffd27a", -0.66, 0, 0, 0.18, [1.6, 1, 1], 7),
  star: (m) => { m.of([0.2, 0.8, 0.3, 0]).tube("#ffd23e", 0, 0, 0, 0.3, 0.1, "z", 12).tube("#fff0a8", 0, 0, 0.03, 0.2, 0.1, "z", 5); },
  lamp: (m) => m.of(CHROME).tube("#e6ebf5", 0, 0, 0, 0.2, 0.2, "x", 10, 0.26).of([0.3, 0, 0.6, 0]).tube("#fff0c4", 0.1, 0, 0, 0.23, 0.05, "x", 10), bumper: (m) => m.of(CHROME).box("#e6ebf5", 0, 0, 0, 1.3, 0.2, 0.16, 0.05), nut: (m) => m.of(STEEL).tube("#a9adbb", 0, 0, 0, 0.2, 0.12, "y", 6),
  slipper: (m) => m.of([0.9, 0, 0, 0]).ball("#5d86d0", 0, 0, 0, 0.3, [1.5, 0.5, 0.8], 9).ball("#fffdf4", 0.24, 0.12, 0, 0.14, [1, 1, 1], 7), pillow: (m) => m.of([0.9, 0, 0, 0]).box("#fff3e2", 0, 0, 0, 0.8, 0.26, 0.55, 0.12),
};
const MAX = 90, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3();
interface Bit { kind: string; x: number; y: number; z: number; vx: number; vy: number; vz: number; rx: number; ry: number; rz: number; wx: number; wy: number; wz: number; size: number; life: number; color: string; trail: number }
/** Pieces that fly, bounce, roll on and shrink. A rocket does not fall. */
export class Debris {
  readonly obj = new THREE.Group();
  private bits: Bit[] = []; private kinds: Record<string, Fleet> = {};
  constructor(private fx: Effects) {}
  /** `v` is how fast the truck went, so that pieces go along with it. */
  add(kind: string, x: number, y: number, z: number, o: { vx?: number; vz?: number; up?: number; wild?: number; size?: number; color?: string; life?: number } = {}): void {
    const wild = o.wild ?? 3, r = () => (Math.random() - 0.5) * 2; if (this.bits.length >= (software ? MAX / 2 : MAX)) this.bits.shift();
    this.bits.push({ kind, x: x + r() * 0.3, y, z: z + r() * 0.3, vx: (o.vx ?? 0) + r() * wild, vy: (o.up ?? 5) * (0.7 + Math.random() * 0.6), vz: (o.vz ?? 0) + r() * wild, rx: Math.random() * 6, ry: Math.random() * 6, rz: Math.random() * 6, wx: r() * 7, wy: r() * 7, wz: r() * 7, size: (o.size ?? 1) * (0.85 + Math.random() * 0.3), life: (o.life ?? 5) * (0.8 + Math.random() * 0.4), color: o.color ?? "#ffffff", trail: 0 });
  }
  clear(): void { this.bits.length = 0; }
  update(C: Country, dt: number): void {
    for (let i = this.bits.length - 1; i >= 0; i--) {
      const b = this.bits[i]; b.life -= dt;
      if (b.kind === "rocket") {
        // Up and around, and then a party
        b.vx += Math.sin(b.life * 9) * 30 * dt; b.vz += Math.cos(b.life * 11) * 30 * dt; b.vy += 26 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if ((b.trail -= dt) < 0) { b.trail = 0.03; this.fx.sparks(b.x, b.y, b.z, 2, "#ffc861", { speed: 3, up: 0, size: 0.09 }); }
        if (b.life <= 0) { this.fx.confetti(b.x, b.y, b.z, 46, { up: 5, speed: 13, size: 0.3 }); this.fx.sparks(b.x, b.y, b.z, 34, b.color, { speed: 17, up: 9, size: 0.14, life: 0.9 }); this.fx.glow(b.x, b.y, b.z, 7, b.color, 0.35, 2); this.bits.splice(i, 1); continue; }
        M.compose(V.set(b.x, b.y, b.z), Q.setFromUnitVectors(S.set(1, 0, 0), new THREE.Vector3(b.vx, b.vy, b.vz).normalize()), S.set(b.size, b.size, b.size));
      } else {
        if (b.life <= 0) { this.bits.splice(i, 1); continue; }
        const soft = b.kind === "jelly" || b.kind === "drop", h = C.height(b.x, b.z) + b.size * (b.kind === "jelly" ? 0.5 : 0.12);
        b.vy -= 19 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.rx += b.wx * dt; b.ry += b.wy * dt; b.rz += b.wz * dt;
        if (b.y < h) { b.y = h; if (b.kind === "drop") { this.fx.dust(b.x, b.z, 1, { y: h, color: b.color, size: 0.7 }); this.bits.splice(i, 1); continue; } if (b.vy < -2) { b.vy *= soft ? -0.62 : -0.42; } else b.vy = 0; const k = Math.exp(-dt * (soft ? 1.4 : 3.2)); b.vx *= k; b.vz *= k; b.wx *= k; b.wy *= k; b.wz *= k; }
        const g = b.size * Math.min(1, b.life * 2.2), sq = soft ? 1 + Math.max(-0.25, Math.min(0.3, b.vy * 0.03)) : 1; M.compose(V.set(b.x, b.y, b.z), Q.setFromEuler(E.set(b.rx, b.ry, b.rz)), S.set(g / Math.sqrt(sq), g * sq, g / Math.sqrt(sq)));
      }
      let f = this.kinds[b.kind]; if (!f) { f = this.kinds[b.kind] = new Fleet(SHAPES[b.kind], MAX, { low: -9, high: -8, look: b.kind === "jelly" ? { transparent: true, opacity: 0.88 } : undefined }); this.obj.add(...f.meshes); }
      f.put(M, b.color);
    }
    for (const f of Object.values(this.kinds)) f.end();
  }
}
