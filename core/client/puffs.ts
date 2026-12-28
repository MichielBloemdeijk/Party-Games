import * as THREE from "three";

interface Puff { x: number; y: number; z: number; vx: number; vy: number; vz: number; size: number; age: number; long: number; color: THREE.Color }
const MOST = 72, m4 = new THREE.Matrix4(), at = new THREE.Vector3(), turn = new THREE.Quaternion(), size = new THREE.Vector3(), none = new THREE.Matrix4().makeScale(0, 0, 0);

/**
 * Small round clouds that roll away over the ground when somebody lands or stops. They are real balls, so that a floor never cuts them off in a straight line.
 * All of them together are one draw call, and none when there is no cloud.
 */
export class Puffs {
  readonly obj: THREE.InstancedMesh;
  private all: Puff[] = []; private next = 0;
  constructor() {
    this.obj = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshStandardMaterial({ roughness: 1, emissive: "#8a7bb0", emissiveIntensity: 0.35 }), MOST);
    this.obj.frustumCulled = false; this.obj.receiveShadow = true; this.obj.visible = false; for (let i = 0; i < MOST; i++) { this.obj.setMatrixAt(i, none); this.obj.setColorAt(i, new THREE.Color("#ffffff")); }
  }
  /** A ring of clouds from here. `power` is how far they roll. */
  add(x: number, y: number, z: number, many = 7, power = 1, color = "#fff1f8"): void {
    const from = Math.random() * 6.3;
    for (let i = 0; i < many; i++) {
      const a = from + (i / many) * Math.PI * 2 + Math.random() * 0.4, v = (2.2 + Math.random() * 1.3) * power;
      this.all[this.next] = { x: x + Math.cos(a) * 0.3, y: y + 0.05, z: z + Math.sin(a) * 0.3, vx: Math.cos(a) * v, vy: 0.5 + Math.random() * 0.6, vz: Math.sin(a) * v, size: (0.13 + Math.random() * 0.09) * (0.6 + power * 0.4), age: 0, long: 0.42 + Math.random() * 0.2, color: new THREE.Color(color) }; this.next = (this.next + 1) % MOST;
    }
  }
  update(dt: number): void {
    let any = false; const slow = Math.exp(-dt * 5.5);
    this.all.forEach((p, i) => {
      if (p.age >= p.long) return; p.age += dt; const k = Math.min(1, p.age / p.long), s = p.size * Math.min(1, k * 7) * (1 - k * k * k);
      p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.vy * dt; p.vx *= slow; p.vz *= slow;
      this.obj.setMatrixAt(i, k >= 1 ? none : m4.compose(at.set(p.x, p.y + p.size * 0.5, p.z), turn, size.setScalar(s))); this.obj.setColorAt(i, p.color); any = true;
    });
    if (any) { this.obj.instanceMatrix.needsUpdate = true; this.obj.instanceColor!.needsUpdate = true; } this.obj.visible = any;
  }
}
