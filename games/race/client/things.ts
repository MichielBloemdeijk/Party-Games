import * as THREE from "three";
import { solid } from "../../../core/client/device.ts";
import type { RaceState } from "../schema.ts";
import { heightAt, spot, type Track } from "../track.ts";

// What lies and drives on the road next to the cars: item boxes, cones, Toy Cars and the Safety Car.

export class Things {
  readonly obj = new THREE.Group();
  private boxes: THREE.InstancedMesh; private cones: THREE.InstancedMesh; private toys: THREE.InstancedMesh; private safety = new THREE.Group(); private lamp: THREE.MeshBasicMaterial;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private p = new THREE.Vector3(); private s = new THREE.Vector3(); private up = new THREE.Vector3(0, 1, 0); private size: number[]; private t = 0; private smooth = new Map<string, { x: number; y: number; z: number }>(); private at = -1;
  private track: Track;
  constructor(scene: THREE.Scene, track: Track) {
    this.track = track; this.size = track.boxes.map(() => 1);
    this.boxes = new THREE.InstancedMesh(new THREE.BoxGeometry(1.5, 1.5, 1.5), new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffd23d").multiplyScalar(1.25), transparent: true, opacity: 0.82 }), Math.max(1, track.boxes.length));
    this.cones = new THREE.InstancedMesh(new THREE.ConeGeometry(0.62, 1.5, 12), solid({ color: "#ff7a1f", emissive: "#a03000" }), 60);
    this.toys = new THREE.InstancedMesh(new THREE.BoxGeometry(1.5, 0.7, 0.9), solid({ color: "#ff3d5e", emissive: "#80102a" }), 24);
    this.lamp = new THREE.MeshBasicMaterial({ color: "#ffb020" });
    const paint = solid({ color: "#f4f6ff" }), low = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.8, 2), paint), top = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.7, 1.7), solid({ color: "#20253f" })), bar = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.3, 1.5), this.lamp);
    low.position.y = 0.75; top.position.set(-0.2, 1.4, 0); bar.position.set(-0.2, 1.9, 0); this.safety.add(low, top, bar); this.safety.visible = false;
    for (const x of [this.boxes, this.cones, this.toys]) x.frustumCulled = false;
    this.obj.add(this.boxes, this.cones, this.toys, this.safety); scene.add(this.obj);
  }
  update(state: RaceState, dt: number): void {
    this.t += dt;
    this.track.boxes.forEach((b, i) => {
      const want = state.taken[i] === "1" ? 0 : 1; this.size[i] += (want - this.size[i]) * (want ? Math.min(1, dt * 7) : 1);
      this.q.setFromEuler(new THREE.Euler(0.5, this.t * 1.8 + i, 0.4)); this.boxes.setMatrixAt(i, this.m.compose(this.p.set(b.x, b.z + 1.25 + Math.sin(this.t * 3 + i) * 0.12, b.y), this.q, this.s.setScalar(Math.max(0.001, this.size[i]))));
    });
    this.boxes.instanceMatrix.needsUpdate = true;
    let cones = 0, toys = 0; const k = 1 - Math.exp(-dt * 22);
    for (const id of this.smooth.keys()) if (!state.things.has(id)) this.smooth.delete(id);
    for (const [id, o] of state.things) {
      if (o.kind === "cone") { if (cones < 60) this.cones.setMatrixAt(cones++, this.m.makeTranslation(o.x, o.z + 0.75, o.y)); continue; }
      let at = this.smooth.get(id); if (!at) this.smooth.set(id, (at = { x: o.x, y: o.y, z: o.z }));
      at.x += (o.x + Math.cos(o.a) * 3 - at.x) * k; at.y += (o.y + Math.sin(o.a) * 3 - at.y) * k; at.z += (o.z - at.z) * k;
      this.q.setFromAxisAngle(this.up, -o.a); if (toys < 24) this.toys.setMatrixAt(toys++, this.m.compose(this.p.set(at.x, at.z + 0.45, at.y), this.q, this.s.setScalar(1)));
    }
    this.cones.count = cones; this.toys.count = toys; this.cones.instanceMatrix.needsUpdate = this.toys.instanceMatrix.needsUpdate = true;
    this.safety.visible = state.safety > 0;
    if (state.safety > 0) {
      if (this.at < 0 || Math.abs(this.at - state.safetyS) > 60) this.at = state.safetyS; this.at += (state.safetyS - this.at) * (1 - Math.exp(-dt * 14));
      const w = spot(this.track.paths[0], this.at); this.safety.position.set(w.x, heightAt(this.track.paths[0], this.at, 0), w.y); this.safety.rotation.y = -w.a; this.lamp.color.set("#ffb020").multiplyScalar(Math.sin(this.t * 22) > 0 ? 3 : 0.4);
    } else this.at = -1;
  }
  dispose(): void { this.obj.removeFromParent(); this.obj.traverse((o) => (o as THREE.Mesh).geometry?.dispose?.()); }
}
