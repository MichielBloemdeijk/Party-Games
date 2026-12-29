import * as THREE from "three";
import type { SkinDef } from "../../../core/shared/common.ts";
import { ModernBody } from "../../../core/client/models.ts";
import { CLOTH, DARK, EYE, GLASS, HAT, SHELL, weld, type Welded } from "../../../core/client/weld.ts";

const q = new THREE.Quaternion(), up = new THREE.Quaternion(), k = new THREE.Quaternion(), a = new THREE.Vector3(), b = new THREE.Vector3(), JOINTS = ["head", "spine", "upperarml", "lowerarml", "upperarmr", "lowerarmr"];
/** How everything above a joint is turned, in the space of the whole body. */
function above(bone: THREE.Object3D): THREE.Quaternion { up.identity(); for (let o = bone.parent; o && (o as THREE.Bone).isBone; o = o.parent) up.premultiply(o.quaternion); return up; }
type Way = readonly [number, number, number];
/** One of our characters as a single mesh, whose arms you can point. */
export class Person {
  readonly body: ModernBody; readonly suit: Welded; readonly bones: Record<string, THREE.Object3D> = {};
  constructor(color: string, skin: SkinDef) {
    this.body = new ModernBody(color, skin); this.body.obj.traverse((o) => { this.bones[o.name] = o; });
    this.suit = weld(this.body.obj, (part) => {
      const m = part.material as THREE.MeshStandardMaterial, c = m.color.getHexString();
      if (part instanceof THREE.SkinnedMesh) return CLOTH;
      if (m.emissive?.getHexString() === "dff6ff") return EYE;
      return c === "0b0e1a" ? GLASS : c === "262d42" ? DARK : m.map || m.side === THREE.DoubleSide || c === "ffffff" ? HAT : SHELL;
    }, { own: color });
    this.body.obj.matrixAutoUpdate = false;
  }
  private kept = new Map<string, { base: THREE.Quaternion; mine: THREE.Quaternion }>();
  stand(dt: number, aim: number, cheer: boolean, size = 1.5): void {
    this.body.pose({ dt, vx: 0, vy: 0, aim, dashing: false, dashDir: 0, fall: 0, flash: 0, kick: 0, reloading: false, bare: true, cheer, size });
    // An animation leaves a joint alone that does not move. So take back what was done to it before.
    for (const n of JOINTS) { const o = this.bones[n]; if (!o) continue; const s = this.kept.get(n); if (!s) this.kept.set(n, { base: o.quaternion.clone(), mine: new THREE.Quaternion(9, 9, 9, 9) }); else if (o.quaternion.equals(s.mine)) o.quaternion.copy(s.base); else s.base.copy(o.quaternion); }
  }
  /** The upper and the lower part of an arm, as [to its own side, up, forward]: 1 is left, -1 is right. */
  arm(side: 1 | -1, upper: Way, lower: Way): void { const n = side > 0 ? "l" : "r"; this.point(`upperarm${n}`, side, upper); this.point(`lowerarm${n}`, side, lower); }
  private point(n: string, side: number, w: Way): void {
    const o = this.bones[n]; if (!o) return;
    b.set(w[0] * side, w[1], w[2]).normalize().applyQuaternion(q.copy(above(o)).invert()); a.set(0, 1, 0).applyQuaternion(o.quaternion); o.quaternion.premultiply(q.setFromUnitVectors(a, b)); this.kept.get(n)?.mine.copy(o.quaternion);
  }
  /** Turns the head or the back around an axis of the whole body: y is up, z is forward and x is to the left. */
  turn(n: "head" | "spine", x: number, y: number, z: number, angle: number): void {
    const o = this.bones[n]; if (!o) return;
    const t = above(o); k.setFromAxisAngle(a.set(x, y, z), angle); q.copy(t).invert().multiply(k).multiply(t); o.quaternion.premultiply(q); this.kept.get(n)?.mine.copy(o.quaternion);
  }
  at(m: THREE.Matrix4): void { this.body.obj.matrix.copy(m); this.body.obj.matrixWorldNeedsUpdate = true; }
  dispose(): void { this.body.obj.removeFromParent(); this.suit.dispose(); this.body.dispose(); }
}
