import * as THREE from "three";
import { software, solid } from "../../../core/client/device.ts";
import { bevel } from "./bits.ts";

/** Seconds after the last splat: until then it goes slowly, and from then on everybody stands at the blocks. */
export const SLOW = 0.9, BLOCKS_AT = 2.1;
export interface Spot { x: number; y: number; z: number; aim: number; cheer: boolean }
const HIGH = [0.95, 0.62, 0.4], SIDE = [0, -1.4, 1.4], COLOR = ["#ffc62e", "#c9d3e6", "#e0935a"];

/** Three blocks in the arena, where the best three stand when it is over. The rest stands around them. */
export class Podium {
  readonly obj = new THREE.Group();
  private made = false;
  constructor(scene: THREE.Scene) { this.obj.visible = false; scene.add(this.obj); }
  private make(): void {
    this.made = true;
    for (let i = 0; i < 3; i++) {
      const h = HIGH[i], block = new THREE.Mesh(bevel(1.24, h, 1.1, 0.05), solid({ color: "#2b3564", roughness: 0.6 })), top = new THREE.Mesh(bevel(1.34, 0.12, 1.2, 0.04), solid({ color: COLOR[i], roughness: 0.4 })), g = new THREE.Group();
      block.position.y = h / 2 - 0.04; top.position.y = h - 0.06; for (const m of [block, top]) m.castShadow = m.receiveShadow = !software;
      const c = document.createElement("canvas"); c.width = c.height = 128; const q = c.getContext("2d")!; q.font = "900 104px system-ui, sans-serif"; q.textAlign = "center"; q.textBaseline = "middle"; q.lineJoin = "round"; q.lineWidth = 16; q.strokeStyle = "#0b1030"; q.strokeText(String(i + 1), 64, 68); q.fillStyle = COLOR[i]; q.fillText(String(i + 1), 64, 68);
      const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; const size = Math.min(0.62, h * 0.8), nr = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map, transparent: true })); nr.position.set(0, (h - 0.12) / 2, 0.56);
      g.add(block, top, nr); g.position.set(SIDE[i], 0, i ? 0.12 : -0.1); this.obj.add(g);
    }
  }
  /** Puts it down: the middle, and which way the crowd looks from. */
  place(x: number, y: number, yaw: number): void { if (!this.made) this.make(); this.obj.position.set(x, 0, y); this.obj.rotation.y = -yaw - Math.PI / 2; this.obj.visible = true; }
  /** Where number `i` stands, seen from the blocks at (x, y). The camera looks along `yaw`. */
  static spot(i: number, many: number, x: number, y: number, yaw: number): Spot {
    const c = Math.cos(yaw), n = Math.sin(yaw), at = (back: number, side: number, z: number, cheer: boolean): Spot => ({ x: x + c * back - n * side, y: y + n * back + c * side, z, aim: Math.atan2(y - n * 5 - (y + n * back + c * side), x - c * 5 - (x + c * back - n * side)), cheer });
    if (i < 3) return at(i ? -0.12 : 0.1, SIDE[i], HIGH[i], true);
    // The others in a half circle, turned to the blocks and the camera.
    const k = i - 3, all = Math.max(1, many - 3), half = Math.ceil(all / 2), left = k % 2 === 0, j = k >> 1, side = (left ? -1 : 1) * (2.55 + j * 0.62), s = at(-0.1 + j * 0.72 - (half > 3 ? 0.3 : 0), side, 0, true);
    return { ...s, aim: Math.atan2(y + n * -1.6 - s.y, x + c * -1.6 - s.x) };
  }
}
