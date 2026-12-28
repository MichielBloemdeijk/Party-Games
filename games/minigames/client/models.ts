import * as THREE from "three";
import { lighter } from "../../../core/client/weld.ts";
import { glowMat, toyMat, toys, type Dyes } from "../../../core/client/toys.ts";

/** What stands in the middle of the minigames, made by art/models/minigames.py. Until it is here, or without it, a stage draws simple shapes. */
export const MODELS = toys("minigames");

/** Adds a model, and gives null when there is none. Models are shared, so there is nothing to free. */
export function model(to: THREE.Object3D, name: string, dyes: Dyes = [], x = 0, y = 0, z = 0, size: number | [number, number, number] = 1, turn = 0): THREE.Group | null {
  const m = MODELS.make(name, dyes, true);
  if (!m) return null;
  m.position.set(x, y, z); m.rotation.y = turn;
  if (typeof size === "number") m.scale.setScalar(size); else m.scale.set(...size);
  to.add(m);
  return m;
}

/** The same model many times in a circle, drawn at once. `spread` puts them in place again when the arena gets another size. */
export class Circle {
  readonly obj = new THREE.Group();
  private at = 0;
  private o = new THREE.Object3D();
  private name: string; private n: number; private turn: number;
  constructor(name: string, n: number, turn = 0) { this.name = name; this.n = n; this.turn = turn; }
  /** False when there are no models. `colors` gives the first ones another colour than the next ones. */
  build(to: THREE.Object3D, colors: Dyes[] = [[]]): boolean {
    if (!MODELS.has(this.name)) return false;
    colors.forEach((c) => {
      const t = MODELS.get(this.name, c)!;
      for (const [geo, mat] of [[t.body, toyMat], [t.glow, glowMat]] as const) if (geo) {
        const m = new THREE.InstancedMesh(geo, mat, Math.ceil(this.n / colors.length));
        m.frustumCulled = false; m.castShadow = m.receiveShadow = mat === toyMat; m.userData.free = () => m.dispose();
        this.obj.add(m);
      }
    });
    this.kinds = colors.length;
    to.add(this.obj);
    return true;
  }
  private kinds = 1;
  /** `place` moves one, that stands on the edge already and looks along x to the outside. */
  spread(r: number, place?: (o: THREE.Object3D, a: number, i: number) => void): void {
    if (!this.obj.children.length || Math.abs(this.at - r) < 1e-4) return;
    this.at = r;
    const each = this.obj.children.length / this.kinds;
    for (let i = 0; i < this.n; i++) {
      const a = ((i + this.turn) / this.n) * Math.PI * 2, o = this.o;
      o.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); o.rotation.set(0, -a, 0); o.scale.setScalar(1);
      place?.(o, a, i);
      o.updateMatrix();
      for (let k = 0; k < each; k++) (this.obj.children[(i % this.kinds) * each + k] as THREE.InstancedMesh).setMatrixAt(Math.floor(i / this.kinds), o.matrix);
    }
    for (const m of this.obj.children as THREE.InstancedMesh[]) { m.count = Math.min(m.count, Math.ceil(this.n / this.kinds)); m.instanceMatrix.needsUpdate = true; }
  }
}

/** Many of the same model that all move, drawn at once. Every frame: `put` for each one, and then `draw`. */
export class Flock {
  readonly obj = new THREE.Group();
  /** False when there is no such model. */
  readonly ok: boolean;
  private n = 0;
  constructor(name: string, small = false, max = 48) {
    const t = MODELS.get(name); this.ok = !!t;
    for (const [geo, mat] of [[t?.body, toyMat], [t?.glow, glowMat]] as const) if (geo) { const l = lighter(geo, small), m = new THREE.InstancedMesh(l.geo, mat, max); l.on(m); m.frustumCulled = false; m.count = 0; m.castShadow = m.receiveShadow = mat === toyMat; m.userData.free = () => { m.dispose(); l.geo.dispose(); }; this.obj.add(m); }
  }
  put(at: THREE.Matrix4): void { for (const m of this.obj.children as THREE.InstancedMesh[]) if (this.n < m.instanceMatrix.count) m.setMatrixAt(this.n, at); this.n++; }
  draw(): void { for (const m of this.obj.children as THREE.InstancedMesh[]) { m.count = Math.min(this.n, m.instanceMatrix.count); m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; } this.n = 0; }
}
