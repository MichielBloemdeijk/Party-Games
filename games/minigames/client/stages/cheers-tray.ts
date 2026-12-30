import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { software, solid } from "../../../../core/client/device.ts";
import { puck } from "../../../../core/client/surface.ts";
import type { Player, Thing } from "../../schema.ts";
import { G, dyed, mat, put } from "../shapes.ts";
import { beer, shape } from "./pub.ts";
import { NOZZLE } from "./cheers-fixtures.ts";

const UP = new THREE.Vector3(0, 1, 0);
const crystal = solid({ vertexColors: true, roughness: 0.18, emissive: "#cce8ff", emissiveIntensity: 0.22, side: THREE.DoubleSide });
const cream = mat("#fff3cd", { rough: 0.9, glow: 0.38 });
const amber = beer("#ffa416", "#d06805");
const lacquer = mat("#402232", { rough: 0.38 });
const edge = mat("#ecb755", { metal: 0.42, rough: 0.33 });
const stable = mat("#70ffbd", { glow: 0.86 });
const R = 0.235, H = 0.56;

/** Open at the front. The light rim, base, back and handle form a single shell around the beer. */
function shell(): THREE.BufferGeometry {
  return shape("cheersTankard", () => {
    const n = software ? 10 : 18;
    const ring = (radius: number, y: number) => new THREE.TorusGeometry(radius, 0.019, 5, n).rotateX(Math.PI / 2).translate(0, y, 0);
    const back = new THREE.CylinderGeometry(R, R * 0.9, H, n, 1, true, Math.PI / 2, Math.PI);
    back.translate(0, H * 0.5, 0);
    const handle = new THREE.TorusGeometry(0.135, 0.032, 5, 9, Math.PI).rotateZ(-Math.PI / 2).translate(R * 0.92, H * 0.5, 0);
    return mergeGeometries([
      dyed(back, "#b0c2d6"), dyed(handle, "#c8dfe6"),
      dyed(ring(R, H), "#ffffff"), dyed(ring(R * 0.91, 0.04), "#c8dfe6"),
      dyed(new THREE.CylinderGeometry(R * 0.9, R * 0.93, 0.06, n).translate(0, 0.03, 0), "#99b9c9"),
    ]);
  });
}

function tankard(tray: THREE.Group) {
  const mug = new THREE.Group();
  tray.add(mug);
  const glass = put(mug, shell(), crystal, 0, 0, 0, 1, false);
  const brew = shape("cheersBrew", () => new THREE.CylinderGeometry(1, 0.94, 1, software ? 10 : 18).translate(0, 0.5, 0));
  const liquid = put(mug, brew, amber, 0, 0, 0, 1, false);
  const head = put(mug, G.low, cream, 0, 0, 0, 1, false);
  liquid.matrixAutoUpdate = false;
  return { mug, glass, liquid, head, fill: 0 };
}

/** One triangular arrangement fits both a full tray and partially poured orders. */
export class Tray {
  readonly all = new THREE.Group();
  readonly tip = new THREE.Vector3();
  readonly stream: THREE.Mesh;
  private plate = put(this.all, puck(1, 0.07, 0.018, 20), lacquer, 0, -0.035);
  private rim = put(this.all, G.rim, edge, 0, 0.008, 0, 1, false);
  private mugs = [tankard(this.all), tankard(this.all), tankard(this.all)];
  private axis = new THREE.Vector3();
  private side = 1;
  private last = new THREE.Vector2();
  private velocity = new THREE.Vector2();
  private tilt = new THREE.Vector2();
  glug = 0;
  foam = 0;

  constructor(hero: THREE.Object3D) {
    this.stream = put(hero, G.tube, mat("#ffb02a", { glow: 0.7 }), 0, 0, 0, 1, false);
    this.all.position.set(0.75, 0.6, 0.22);
    hero.add(this.all);
  }

  update(p: Player, at: THREE.Vector3, size: number, aim: number, tap: Thing | undefined, time: number, dt: number): void {
    const steady = p.hold === "steady", vx = p.mx + p.vx, vz = p.my + p.vy;
    // The beer lags behind when you start and runs forward when you stop.
    const accel = (change: number) => THREE.MathUtils.clamp(change / Math.max(dt, 0.004), -60, 60);
    const ax = accel(vx - this.last.x), az = accel(vz - this.last.y);
    this.last.set(vx, vz);
    for (let left = Math.min(dt, 0.05); left > 0; left -= 0.01) {
      const h = Math.min(left, 0.01);
      this.velocity.x -= (ax * 0.6 + this.tilt.x * 150 + this.velocity.x * 3.6) * h;
      this.velocity.y -= (az * 0.6 + this.tilt.y * 150 + this.velocity.y * 3.6) * h;
      this.tilt.addScaledVector(this.velocity, h);
    }
    const rough = steady || tap ? 0 : Math.hypot(vx, vz);
    const tip = (v: number) => THREE.MathUtils.clamp(v, -0.58, 0.58) * (steady || tap ? 0.1 : 1);
    const kx = tip(this.tilt.x + Math.sin(time * 17) * rough * 0.035);
    const kz = tip(this.tilt.y + Math.cos(time * 13) * rough * 0.035);
    // At shared taps carry on opposite sides, so neighbours can count their own glasses.
    const facing = tap ? at.x - tap.x : Math.cos(aim);
    if (Math.abs(facing) > 0.24) this.side = Math.sign(facing);
    const reach = (tap ? 0.73 : steady ? 0.68 : 0.8) * (0.46 + 0.54 * size);
    const ease = 1 - Math.exp(-dt * 11), o = this.all.position;
    o.x += (this.side * reach - o.x) * ease;
    o.z += ((tap ? -0.21 : 0.32) + 0.54 * (1 - Math.min(1, Math.abs(o.x) / reach)) - o.z) * ease;
    o.y = 0.59 * size + Math.sin(time * 12) * 0.046 * Math.min(1, rough);
    this.all.visible = true; this.all.rotation.set(kz * 0.28, 0, -kx * 0.3);
    const count = THREE.MathUtils.clamp(Math.max(p.tray, Math.ceil(p.meter)), 1, 3);
    const radius = count === 1 ? 0.46 : 0.64;
    this.plate.scale.set(radius, 1, radius);
    this.rim.scale.set(radius, 1, radius);
    this.rim.material = steady ? stable : edge;
    for (const [i, cup] of this.mugs.entries()) {
      cup.mug.visible = i < count;
      if (!cup.mug.visible) { cup.fill = 0; continue; }
      const size = count === 1 ? 1.33 : 1;
      cup.mug.scale.setScalar(size);
      cup.mug.position.set(count === 1 || i === 2 ? 0 : i ? 0.285 : -0.285, 0, count === 3 ? (i === 2 ? -0.31 : 0.165) : 0);
      cup.glass.scale.x = !i && count > 1 ? -1 : 1;
      const fill = THREE.MathUtils.clamp(p.meter - i, 0, 1);
      cup.fill += (fill - cup.fill) * Math.min(1, dt * 13);
      const h = 0.45 * cup.fill, top = 0.065 + h, r = R * 0.98;
      cup.head.visible = cup.liquid.visible = cup.fill > 0.02;
      cup.liquid.matrix.set(r, 0, 0, 0, kx * r * cup.fill, h, kz * r * cup.fill, 0.065, 0, 0, r, 0, 0, 0, 0, 1);
      cup.liquid.matrixWorldNeedsUpdate = true;
      cup.head.position.y = top;
      cup.head.scale.set(R, 0.066 + 0.049 * cup.fill + Math.sin(time * 13 + i) * rough * 0.004, R);
      cup.head.rotation.set(kz * 0.83, 0, -kx * 0.83);
      if (i === count - 1) this.tip.copy(cup.mug.position).addScaledVector(UP, size * top).applyQuaternion(this.all.quaternion).add(o);
    }
    // Between whole mugs the handle rests, giving time to release the button.
    this.stream.visible = !!tap && (p.hold === "pour" || (p.hold === "top" && p.meter !== p.tray));
    if (tap && this.stream.visible) {
      const v = this.axis.set(tap.x - at.x, NOZZLE.y - at.y, tap.y + NOZZLE.z - at.z).sub(this.tip);
      this.stream.position.copy(this.tip).addScaledVector(v, 0.5);
      this.stream.scale.set(0.05, v.length(), 0.05);
      this.stream.quaternion.setFromUnitVectors(UP, v.normalize());
    }
    this.tip.add(at);
  }
}
