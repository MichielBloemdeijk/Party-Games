import * as THREE from "three";
import { ball, box, cyl, free, fuse, group, mat, mesh } from "./kit.ts";

// The giant glove on its spring. The model comes from the pictures of the plan: chubby fingers, three seams and a white cuff.

type V = [number, number, number];
/** A fat bent sausage through points. */
export function sausage(points: V[], r: number, m: THREE.Material): THREE.Group {
  const c = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  return group(mesh(new THREE.TubeGeometry(c, 12, r, 10), m), mesh(ball(r * 0.997, 12), m, points[0]), mesh(ball(r * 0.997, 12), m, points[points.length - 1]));
}
/** Fingers point to -y and the back of the hand to +z, with room for somebody between the fingers and the thumb. The middle of that room is at 0. */
function model(color: string): THREE.Group {
  const m = mat(color), deep = mat(new THREE.Color(color).multiplyScalar(0.62)), g = new THREE.Group(), up = 0.95;
  g.add(mesh(box(1.26, 1.12, 0.66, 0.3), m, [0, up, 0.12]));
  [-0.45, -0.15, 0.15, 0.45].forEach((x, i) => { const l = [1.02, 1.2, 1.16, 0.92][i], s = (i - 1.5) * 0.07; g.add(sausage([[x, up - 0.35, 0.2], [x + s * 0.6, up - 0.72, 0.5], [x + s * 1.2, up - 0.62 - l * 0.55, 0.47], [x + s * 1.3, up - 0.4 - l, 0.24]], 0.185, m)); });
  g.add(sausage([[-0.3, up + 0.1, 0], [-0.5, up - 0.35, -0.32], [-0.35, up - 0.85, -0.52], [-0.1, up - 1.3, -0.42]], 0.22, m));
  for (const x of [-0.3, 0, 0.3]) g.add(sausage([[x, up + 0.24, 0.435], [x, up, 0.455], [x, up - 0.24, 0.435]], 0.035, deep));
  g.add(mesh(cyl(0.5, 0.52, 0.3, 20), m, [0, up + 0.6, 0.07], [0, 0, 0], [1, 1, 0.72]), mesh(box(1.36, 0.36, 1.02, 0.17), "#f3f5fc", [0, up + 0.82, 0.06]));
  fuse(g);
  return g;
}
/** One long spring, for y from 0 to 1. */
export function coil(n = 9): THREE.Group {
  const points = Array.from({ length: n * 10 + 1 }, (_, i) => new THREE.Vector3(Math.cos((i / 10) * 6.2832) * 0.11, i / (n * 10), Math.sin((i / 10) * 6.2832) * 0.11));
  const g = group(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), n * 14, 0.022, 5), mat("#c3cad8", { metalness: 0.55, roughness: 0.35 })));
  fuse(g);
  return g;
}

const OUT = 0.13, BACK = 0.2, Y = new THREE.Vector3(0, 1, 0);
export class GloveView {
  readonly obj = new THREE.Group();
  private hand: THREE.Group;
  private spring = coil();
  private shot = 9;
  private away: THREE.Vector3 | null = null;
  constructor(readonly color: string) { this.hand = model(color); this.obj.add(this.hand, this.spring); }
  /** Shoots out. `at` is where it goes when it takes nothing. */
  shoot(at: THREE.Vector3 | null): void { this.shot = 0; this.away = at; }
  get busy(): boolean { return this.shot < OUT + BACK; }
  /** From a hand to what it holds. Without something it is on its way out or back. */
  update(from: THREE.Vector3, to: THREE.Vector3 | null, up: THREE.Vector3, size: number, dt: number): void {
    this.shot += dt;
    const k = this.shot < OUT ? this.shot / OUT : to ? 1 : Math.max(0, 1 - (this.shot - OUT) / BACK), end = to ?? this.away;
    this.obj.visible = !!end && (k > 0.02);
    if (!end || !this.obj.visible) return;
    const at = from.clone().lerp(end, k), dir = at.clone().sub(from), long = Math.max(0.01, dir.length());
    dir.divideScalar(long);
    // The fingers point away from the arm, and close around somebody from the side.
    const y = dir.clone().negate(), z = new THREE.Vector3().crossVectors(up, y);
    if (z.lengthSq() < 0.01) z.set(1, 0, 0);
    z.normalize();
    this.hand.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, z), y, z));
    this.hand.position.copy(at);
    this.hand.scale.setScalar(size);
    this.spring.position.copy(from);
    this.spring.quaternion.setFromUnitVectors(Y, dir);
    this.spring.scale.set(size * 1.8, Math.max(0.02, long - 1.7 * size), size * 1.8);
  }
  /** Flat against a wall: `turn` says how the hand lies, `k` how far it is on its way, `off` how far from the wall it is and `flat` how hard it presses. */
  palm(from: THREE.Vector3, at: THREE.Vector3, n: THREE.Vector3, turn: THREE.Matrix4, size: number, k: number, off: number, flat: number): void {
    this.hand.quaternion.setFromRotationMatrix(turn);
    // The middle of the palm is not where the arm holds on.
    this.hand.scale.set(size * (1 + flat * 0.14), size * (1 + flat * 0.1), size * (1 - flat * 0.45));
    this.hand.position.set(0, -0.3 * size, 0.55 * size * (1 - flat * 0.45)).applyQuaternion(this.hand.quaternion).add(at).addScaledVector(n, off).sub(from).multiplyScalar(k).add(from);
    const dir = this.hand.position.clone().addScaledVector(n, 0.2 * size).sub(from), long = Math.max(0.01, dir.length()); dir.divideScalar(long);
    this.spring.position.copy(from); this.spring.quaternion.setFromUnitVectors(Y, dir); this.spring.scale.set(size * 1.3, long, size * 1.3);
  }
  dispose(): void { free(this.obj); }
}
/** Three stars that circle over somebody who was thrown. */
export function stars(): THREE.Group {
  const g = group(...[0, 1, 2].map((i) => mesh(new THREE.OctahedronGeometry(0.075), new THREE.MeshBasicMaterial({ color: "#ffd83d" }), [Math.cos(i * 2.094) * 0.34, 0, Math.sin(i * 2.094) * 0.34])));
  fuse(g);
  return g;
}
