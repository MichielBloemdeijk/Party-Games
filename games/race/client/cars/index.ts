import * as THREE from "three";
import { colorOf, skinOf } from "../../../../core/client/character.ts";
import { solid } from "../../../../core/client/device.ts";
import { ModernBody } from "../../../../core/client/models.ts";
import { stageOf } from "../../drive.ts";
import type { Player, RaceState } from "../../schema.ts";
import type { Content } from "../../spec.ts";
import type { Seen } from "../seen.ts";
import { WHEELS, carShape, flapShape, wheelShape } from "./shape.ts";

export const SPARKS = ["#ffffff", "#4db8ff", "#ff9a2e", "#ff4fd8"] as const;
interface Car { root: THREE.Group; tilt: THREE.Group; body: THREE.Mesh; flap: THREE.Mesh; driver: ModernBody; key: string; roll: number; turn: number; lean: number; squat: number; speed: number; spun: number }

/** All cars with their drivers. The wheels of everybody are one draw call. */
export class Cars {
  readonly obj = new THREE.Group();
  private cars = new Map<string, Car>();
  private paint = solid({ vertexColors: true, roughness: 0.34, metalness: 0.25 });
  private wheels = new THREE.InstancedMesh(wheelShape(), solid({ vertexColors: true, roughness: 0.75 }), 4 * 14);
  private bags = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshBasicMaterial({ color: "#bfe9ff", transparent: true, opacity: 0.3, depthWrite: false }), 14);
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private p = new THREE.Vector3(); private s = new THREE.Vector3();
  constructor(scene: THREE.Scene) { this.wheels.frustumCulled = this.bags.frustumCulled = false; this.wheels.castShadow = true; this.obj.add(this.wheels, this.bags); scene.add(this.obj); }

  private make(p: Player, content: Content, key: string): Car {
    const color = colorOf(p), root = new THREE.Group(), tilt = new THREE.Group(), body = new THREE.Mesh(carShape(color, p.cls), this.paint), flap = new THREE.Mesh(flapShape(color), this.paint), driver = new ModernBody(color, skinOf(content, p));
    body.castShadow = true; flap.position.set(-1.68, 1.1, 0);
    driver.obj.position.set(-0.05, -0.12, 0); tilt.add(body, flap, driver.obj); root.add(tilt); this.obj.add(root);
    return { root, tilt, body, flap, driver, key, roll: 0, turn: 0, lean: 0, squat: 0, speed: 0, spun: 0 };
  }
  private drop(c: Car): void { c.root.removeFromParent(); c.body.geometry.dispose(); c.flap.geometry.dispose(); c.driver.dispose(); }

  update(list: readonly Seen[], state: RaceState, content: Content, dt: number): void {
    const R = content.drive.main, seen = new Set<string>(); let n = 0, bags = 0;
    for (const o of list) {
      const { p, id } = o, key = [colorOf(p), p.skin, p.cls].join(); seen.add(id);
      let c = this.cars.get(id);
      if (c?.key !== key) { if (c) this.drop(c); this.cars.set(id, (c = this.make(p, content, key))); }
      const k = 1 - Math.exp(-dt * 10), f = o.speed, gain = (f - c.speed) / Math.max(dt, 1e-3); c.speed = f;
      c.turn += (p.steer * 0.42 - c.turn) * k * 1.5; c.lean += (p.yaw * f * 0.0016 - c.lean) * k; c.squat += (Math.max(-1, Math.min(1, gain / 40)) * 0.045 - c.squat) * k * 0.6;
      c.spun = p.spin > 0 ? c.spun + dt * (Math.PI * 4) / R.spinTime : c.spun * Math.exp(-dt * 12);
      c.root.position.set(o.x, o.z, o.y); c.root.rotation.set(0, -o.aim - (p.spin > 0 ? c.spun : 0), 0); if (p.spin <= 0) c.spun = 0;
      c.tilt.rotation.order = "YZX"; c.tilt.rotation.z = o.pitch + c.squat; c.tilt.rotation.x = o.roll + c.lean;
      if (p.trick && o.up > 0.1) c.tilt.rotation.x += p.trick * Math.min(1, p.air * 1.6) * Math.PI * 2;
      c.tilt.position.y = p.drift ? 0.02 : 0;
      const flick = (p.ghost > 0 || p.back > 0) && Math.floor(performance.now() / 70) % 2 === 0; c.root.visible = !flick;
      c.flap.rotation.z += ((p.wing ? 0.1 : -0.75) - c.flap.rotation.z) * k;
      c.driver.obj.scale.setScalar(1);
      c.driver.pose({ dt, vx: 0, vy: 0, aim: 0, bare: true, dashing: false, dashDir: 0, fall: 0, flash: p.spin > 0 ? 0.4 : 0, kick: 0, size: 0.62, reloading: false, cheer: state.phase === "results" || p.time > 0 });
      c.driver.obj.rotation.x = -c.lean * 3 - c.turn * 0.25;
      c.roll -= (f / 0.42) * dt;
      c.root.updateMatrixWorld(true);
      if (!flick) for (const [i, [x, z, r, w]] of WHEELS.entries()) {
        this.e.set(0, i < 2 ? -c.turn : 0, 0, "YXZ"); this.q.setFromEuler(this.e); this.q.multiply(new THREE.Quaternion().setFromAxisAngle(AXIS, c.roll * (0.42 / r)));
        this.m.compose(this.p.set(x, r, z), this.q, this.s.set(r, r, w)).premultiply(c.tilt.matrixWorld); this.wheels.setMatrixAt(n++, this.m);
      }
      if (p.bag > 0 && (p.bag > 1.5 || Math.floor(performance.now() / 90) % 2)) { this.m.makeScale(2.7, 1.5, 1.7).premultiply(this.s.set(0, 0, 0) && new THREE.Matrix4().makeTranslation(0, 0.6, 0)).premultiply(c.root.matrixWorld); this.bags.setMatrixAt(bags++, this.m); }
    }
    for (const [id, c] of this.cars) if (!seen.has(id)) { this.drop(c); this.cars.delete(id); }
    this.wheels.count = n; this.bags.count = bags; this.wheels.instanceMatrix.needsUpdate = this.bags.instanceMatrix.needsUpdate = true;
  }
  /** For the camera and the effects: what a drift looks like now. */
  static color(p: Player, content: Content): string { return SPARKS[stageOf(content.drive.main, p.spark)]; }
}
const AXIS = new THREE.Vector3(0, 0, 1);
