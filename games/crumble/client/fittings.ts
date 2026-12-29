import * as THREE from "three";
import { rngFrom } from "../../../core/shared/random.ts";
import { TILE } from "../schema.ts";
import { uploadActive } from "./instances.ts";

const MANY = 160;

/** All copies of one shape. A monitor has a case, a screen and letters, all sharing a pose. */
export class Copies {
  readonly centre: THREE.Vector3;
  readonly half: THREE.Vector3;
  private many: THREE.InstancedMesh[];
  private n = 0;
  constructor(scene: THREE.Object3D, root: THREE.Group) {
    const box = new THREE.Box3().setFromObject(root);
    this.centre = box.getCenter(new THREE.Vector3());
    this.half = box.getSize(new THREE.Vector3()).multiplyScalar(0.5);
    this.many = root.children.map((o) => {
      const m = o as THREE.Mesh, copies = new THREE.InstancedMesh(m.geometry, m.material, MANY);
      copies.castShadow = m.castShadow; copies.receiveShadow = true; copies.frustumCulled = false;
      copies.count = 0; copies.visible = false; scene.add(copies); return copies;
    });
    for (let i = 1; i < this.many.length; i++) this.many[i].instanceMatrix = this.many[0].instanceMatrix;
  }
  add(matrix: THREE.Matrix4): void {
    if (this.n < MANY) this.many[0].setMatrixAt(this.n++, matrix);
  }
  draw(): void {
    for (const part of this.many) { part.count = this.n; part.visible = this.n > 0; }
    if (this.n) uploadActive(this.many[0].instanceMatrix, this.n);
    this.n = 0;
  }
  dispose(): void { for (const part of this.many) { part.removeFromParent(); part.dispose(); } }
}

interface Loose {
  part: Copies; p: THREE.Vector3; v: THREE.Vector3; spin: THREE.Vector3;
  turn: THREE.Euler; age: number; life: number; gravity: number;
}

/** A fitting uses the very same geometry in flight as it did on its support. */
export class Fittings {
  private flying: Loose[] = [];
  private pose = new THREE.Object3D();
  private offset = new THREE.Matrix4();
  terrain: (x: number, y: number) => number = () => TILE.GONE;
  constructor(private limit: number) {}

  release(parts: Copies[], mask: number, at: THREE.Object3D, light: boolean): void {
    at.updateMatrix();
    for (let i = 0; i < parts.length; i++) {
      if (!(mask & (1 << i))) continue;
      const part = parts[i], p = part.centre.clone().applyMatrix4(at.matrix);
      const rnd = rngFrom(Math.round(p.x * 149 + p.z * 373) + i);
      const a = (i ? 0 : Math.PI) - at.rotation.y + (rnd() - 0.5) * 1.15;
      const pace = (light ? 2 : 3.2) + rnd() * 1.4;
      const v = new THREE.Vector3(Math.cos(a) * pace, 3.3 + rnd() * 2.2, Math.sin(a) * pace);
      const spin = new THREE.Vector3(-3 - 5 * rnd(), 5 * rnd(), (i ? -1 : 1) * (5 + 6 * rnd()));
      if (this.flying.length >= this.limit) this.flying.shift();
      this.flying.push({ part, p, v, spin, turn: at.rotation.clone(), age: 0, life: 1.05 + rnd() * 0.35, gravity: light ? 11 : 19 });
    }
  }

  update(dt: number): void {
    const o = this.pose;
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const f = this.flying[i], { part, p, v, turn, spin } = f;
      if ((f.age += dt) >= f.life) { this.flying.splice(i, 1); continue; }
      // Spring away from room walls. Over a missing tile the piece simply falls.
      const x = p.x + v.x * dt, z = p.z + v.z * dt;
      if (this.terrain(x, p.z) === TILE.WALL) v.x *= -0.5; else p.x = x;
      if (this.terrain(p.x, z) === TILE.WALL) v.z *= -0.5; else p.z = z;
      turn.x += dt * spin.x; turn.y += dt * spin.y; turn.z += dt * spin.z;
      // Quickly shrink flying parts so that fighters and hazards stay easy to see.
      const size = Math.min(0.62 + 0.38 * Math.exp(-5 * f.age), (f.life - f.age) * 2.3);
      o.rotation.copy(turn); o.scale.setScalar(size); o.updateMatrix();
      // Land on the lowest corner of the turning piece. Once below the floor, it keeps falling.
      const e = o.matrix.elements, h = part.half, foot = Math.abs(e[1]) * h.x + Math.abs(e[5]) * h.y + Math.abs(e[9]) * h.z;
      const y = p.y + (v.y - f.gravity * dt / 2) * dt;
      v.y -= f.gravity * dt;
      if (v.y < 0 && y <= foot && p.y >= 0 && this.terrain(p.x, p.z) !== TILE.GONE) {
        p.y = foot; v.y *= -0.32; v.x *= 0.62; v.z *= 0.62; spin.multiplyScalar(0.42);
      } else p.y = y;
      o.matrix.setPosition(p);
      const c = part.centre;
      part.add(o.matrix.multiply(this.offset.makeTranslation(-c.x, -c.y, -c.z)));
    }
  }
  clear(): void { this.flying.length = 0; }
}
