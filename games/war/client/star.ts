import * as THREE from "three";
import { software } from "../../../core/client/device.ts";

/** One star that everybody wants. Fly into it and it is yours, until somebody touches you. Only for fun. */
export const STAR = { touch: 2.7, /** Seconds before it can be taken again. */ safe: 1.8, /** How much faster you go just after you took it, in seconds. */ push: 1.1 } as const;
const MANY = software ? 24 : 90;
export class Star {
  readonly obj = new THREE.Group();
  /** Where it waits when nobody has it. */
  readonly home = new THREE.Vector3(0, 2.4, 19);
  private body: THREE.Mesh; private dust: THREE.InstancedMesh; private bits = Array.from({ length: MANY }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), t: 0, size: 1 })); private at = 0; private wait = 0;
  private o = new THREE.Object3D(); private c = new THREE.Color();
  constructor() {
    const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.4 : 0.86; s[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r); } s.closePath();
    this.body = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.22, bevelEnabled: true, bevelSize: 0.1, bevelThickness: 0.1, bevelSegments: 3 }).translate(0, 0, -0.11), new THREE.MeshStandardMaterial({ color: "#ffc02e", emissive: "#ff9d1c", emissiveIntensity: 1.1, roughness: 0.3 }));
    this.dust = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.1, 0), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), MANY); this.dust.frustumCulled = false; this.dust.setColorAt(0, this.c);
    this.obj.add(this.body, this.dust); this.obj.visible = false;
  }
  /** `holder` is where the ship with the star is, or null when it waits. */
  update(dt: number, T: number, on: boolean, holder: THREE.Vector3 | null, speed: number, eye: THREE.Vector3): void {
    this.obj.visible = on; if (!on) return;
    const p = this.o.position.copy(holder ?? this.home), size = holder ? 0.42 : 1.5; if (holder) p.y += 1.75; p.y += Math.sin(T * 2.4) * (holder ? 0.06 : 0.3);
    this.body.position.lerp(p, this.body.position.distanceToSquared(p) > 400 ? 1 : 1 - Math.exp(-dt * 16)); this.body.rotation.y = T * 2.6; this.body.scale.setScalar(this.body.scale.x + (size - this.body.scale.x) * Math.min(1, dt * 6));
    this.wait += dt * (holder ? 14 + Math.min(40, speed) : 9);
    for (; this.wait > 1; this.wait--) { const b = this.bits[this.at++ % MANY], a = Math.random() * 6.283; b.p.copy(this.body.position); if (holder) b.p.y -= 1.5 * Math.random(); b.v.set(Math.cos(a), 0.4 + Math.random(), Math.sin(a)).multiplyScalar(holder ? 0.8 : 1.4); b.t = 1; b.size = 0.6 + Math.random(); }
    this.bits.forEach((b, i) => { b.t = Math.max(0, b.t - dt * 0.85); b.p.addScaledVector(b.v, dt); this.o.position.copy(b.p); this.o.rotation.set(T * 3 + i, i, 0); this.o.scale.setScalar(b.t * b.size * Math.min(1, Math.max(0, b.p.distanceTo(eye) - 2) / 4)); this.o.updateMatrix(); this.dust.setMatrixAt(i, this.o.matrix); this.dust.setColorAt(i, this.c.setHSL(0.11 + 0.05 * Math.sin(i), 1, 0.6).multiplyScalar(1.6 * b.t)); });
    this.dust.instanceMatrix.needsUpdate = true; this.dust.instanceColor!.needsUpdate = true;
  }
}
