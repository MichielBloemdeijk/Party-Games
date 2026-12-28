import * as THREE from "three";
import { Kit, cruiser, lamps, steel, type Hull } from "./hulls.ts";

/** How big the place is that a building stands on, as a part of the radius of its planet. */
export const PLOT = 0.15;
export interface Landmark { obj: THREE.Group; /** Moves what moves. */ update(t: number): void; free(): void }

const PALE = "#eef2fb", GREY = "#8d98b0", DARK = "#39425c", WARM = "#ffdf9a", YELLOW = "#ffb93d", GOLD = "#ffc93a";
const cyl = (low: number, high: number, h: number, n: number, x = 0, y = 0, z = 0) => new THREE.CylinderGeometry(high, low, h, n).translate(x, y + h / 2, z);
/** A beam from one place to another. */
const beam = (a: [number, number, number], b: [number, number, number], r: number, n = 5) => {
  const p = new THREE.Vector3(...a), way = new THREE.Vector3(...b).sub(p), long = way.length();
  return new THREE.CylinderGeometry(r, r, long, n).translate(0, long / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.divideScalar(long))).translate(p.x, p.y, p.z);
};

/** The mine, fort, shipyard or monument of a planet as you see it close by: far bigger than the houses, and busy. */
export function landmark(building: string, level: number, owner: string): Landmark {
  const obj = new THREE.Group(), base = new Kit(), all: THREE.BufferGeometry[] = [], turns: { o: THREE.Object3D; run: (o: THREE.Object3D, t: number) => void }[] = [];
  const show = (h: Hull, at: THREE.Object3D) => { for (const [g, m] of [[h.rest, steel], [h.dyed, steel], [h.glow, lamps]] as const) { all.push(g); if (g.attributes.position.count > 36) at.add(new THREE.Mesh(g, m)); } };
  const part = (k: Kit, x: number, y: number, z: number, run: (o: THREE.Object3D, t: number) => void) => { const o = new THREE.Group(); o.position.set(x, y, z); show(k.done(), o); obj.add(o); turns.push({ o, run }); };
  // The ground is never flat, so the floor goes down a long way.
  base.add(cyl(1.0, 1.06, 0.62, 12, 0, -0.52), GREY).add(cyl(1.08, 1.08, 0.05, 12, 0, 0.06), owner).add(cyl(1.0, 1.0, 0.03, 12, 0, 0.095), PALE);
  for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * Math.PI * 2; base.add(new THREE.SphereGeometry(0.032, 6, 4).translate(Math.sin(a) * 0.96, 0.15, Math.cos(a) * 0.96), WARM, "glow"); }
  const F = 0.12;
  if (building === "yard") {
    // A ship that is being built, between frames, with cranes that work on it.
    const ship = cruiser(), long = 1.45, body = new THREE.Group(), tint = ship.dyed.getAttribute("color") as THREE.BufferAttribute, c = new THREE.Color(owner);
    for (let i = 0; i < tint.count; i++) tint.setXYZ(i, tint.getX(i) * c.r, tint.getY(i) * c.g, tint.getZ(i) * c.b);
    show(ship, body); const size = new THREE.Box3().setFromObject(body), k = long / (size.max.z - size.min.z); body.scale.setScalar(k); body.position.set(0, F + 0.14 - size.min.y * k, -(size.max.z + size.min.z) / 2 * k); obj.add(body);
    for (const z of [-0.5, 0, 0.5]) base.box(0.5, 0.16, 0.08, DARK, 0, F + 0.06, z);
    const high = 0.72 + level * 0.06;
    for (let i = 0; i < 1 + level; i++) { const z = level === 1 ? i - 0.5 : (i / level - 0.5) * 1.3; for (const s of [-1, 1]) base.box(0.06, high, 0.06, YELLOW, s * 0.5, F + high / 2, z).box(0.13, 0.05, 0.13, DARK, s * 0.5, F + 0.02, z); base.box(1.06, 0.07, 0.07, YELLOW, 0, F + high, z).box(0.05, 0.05, 0.05, WARM, 0, F + high - 0.06, z, "glow"); }
    for (const s of [-1, 1]) base.box(0.05, 0.05, 1.3, YELLOW, s * 0.5, F + high, 0);
    for (let i = 0; i < level; i++) {
      const [x, z] = [[-0.82, 0.28], [0.82, -0.3], [-0.72, -0.58]][i], tall = 1.2 - i * 0.14, arm = new Kit();
      base.box(0.1, tall, 0.1, YELLOW, x, F + tall / 2, z).box(0.2, 0.09, 0.2, DARK, x, F + 0.04, z);
      arm.box(0.16, 0.12, 0.16, owner, 0, 0.06, 0).box(0.06, 0.07, 1.15, YELLOW, 0, 0.14, 0.34).box(0.15, 0.13, 0.15, DARK, 0, 0.12, -0.24).add(beam([0, 0.34, 0], [0, 0.17, 0.86], 0.012), GREY).add(beam([0, 0.34, 0], [0, 0.17, -0.24], 0.012), GREY).box(0.05, 0.24, 0.05, YELLOW, 0, 0.24, 0).add(beam([0, 0.12, 0.8], [0, -0.28, 0.8], 0.01), DARK).box(0.13, 0.1, 0.13, PALE, 0, -0.32, 0.8).box(0.04, 0.04, 0.04, "#ff6a5a", 0, 0.38, 0, "glow");
      const to = Math.atan2(-x, -z), odd = i * 2.1; part(arm, x, F + tall, z, (o, t) => { o.rotation.y = to + Math.sin(t * 0.42 + odd) * 0.75; });
    }
    if (level > 2) { base.box(0.34, 0.3, 0.44, PALE, 0.76, F + 0.15, 0.34).box(0.38, 0.05, 0.48, owner, 0.76, F + 0.32, 0.34); for (const z of [0.2, 0.34, 0.48]) base.box(0.02, 0.08, 0.07, WARM, 0.94, F + 0.17, z, "glow"); }
  } else if (building === "mine") {
    // A tower over a deep hole, with a drill that goes up and down and a wheel that turns.
    base.add(cyl(0.4, 0.4, 0.05, 14, -0.12, F), DARK).add(new THREE.CircleGeometry(0.27, 14).rotateX(-Math.PI / 2).translate(-0.12, F + 0.056, 0), "#ff9a3c", "glow");
    const top = 0.95 + level * 0.12; for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { base.add(beam([x * 0.36 - 0.12, F, z * 0.36], [x * 0.1 - 0.12, F + top, z * 0.1], 0.035), YELLOW); for (const h of [0.35, 0.66]) { const w = 0.36 - 0.26 * h, nx = -z, nz = x; base.add(beam([x * w - 0.12, F + top * h, z * w], [nx * w - 0.12, F + top * h, nz * w], 0.018), YELLOW); } }
    base.box(0.32, 0.09, 0.32, owner, -0.12, F + top, 0);
    const drill = new Kit(); drill.add(cyl(0.05, 0.05, 0.7, 8), GREY).add(cyl(0.02, 0.17, 0.24, 8, 0, -0.2), PALE).add(cyl(0.13, 0.13, 0.08, 8, 0, 0.05), owner); part(drill, -0.12, 0, 0, (o, t) => { const b = (t * 0.55) % 1; o.position.y = F + 0.24 + 0.26 * (b < 0.7 ? 1 - Math.cos(b / 0.7 * Math.PI) : 1 + Math.cos((b - 0.7) / 0.3 * Math.PI)) / 2; o.rotation.y = t * 3; });
    const wheel = new Kit(); wheel.add(new THREE.TorusGeometry(0.17, 0.025, 6, 18), owner); for (let i = 0; i < 3; i++) wheel.box(0.32, 0.025, 0.025, GREY, 0, 0, 0, "rest", [0, 0, i * Math.PI / 3]); part(wheel, -0.12, F + top + 0.2, 0, (o, t) => { o.rotation.z = -t * 1.4; });
    // The stuff goes up over a belt into a silo.
    base.add(beam([0.1, F + 0.1, 0.3], [0.62, F + 0.52, 0.42], 0.05, 4), DARK);
    for (let i = 0; i < level; i++) { const a = [0.45, -0.25, -1.0][i], x = Math.cos(a) * 0.72, z = Math.sin(a) * 0.72; base.add(cyl(0.17, 0.17, 0.42, 12, x, F, z), PALE).add(new THREE.SphereGeometry(0.17, 12, 6, 0, 6.3, 0, 1.57).translate(x, F + 0.42, z), owner).box(0.03, 0.06, 0.09, WARM, x + 0.16, F + 0.25, z, "glow"); }
    for (let i = 0; i < 4 + level * 2; i++) { const a = 2.2 + i * 0.27, r = 0.68 + (i % 3) * 0.1; base.add(new THREE.OctahedronGeometry(0.08 + (i % 3) * 0.03).scale(1, 1.5, 1).translate(Math.cos(a) * r, F + 0.07, Math.sin(a) * r), "#b48cff", i % 2 ? "glow" : "rest"); }
  } else if (building === "fort") {
    // Walls with towers, and guns in the middle that look around.
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2, b = a + Math.PI / 6, x = Math.sin(a) * 0.82, z = Math.cos(a) * 0.82;
      base.add(cyl(0.17, 0.14, 0.5, 8, x, F, z), PALE).add(cyl(0.18, 0.18, 0.1, 8, x, F + 0.5, z), owner).add(cyl(0.08, 0.08, 0.04, 6, x, F + 0.6, z), WARM, "glow").box(0.66, 0.32, 0.1, PALE, Math.sin(b) * 0.71, F + 0.16, Math.cos(b) * 0.71, "rest", [0, b, 0]).box(0.66, 0.05, 0.14, GREY, Math.sin(b) * 0.71, F + 0.34, Math.cos(b) * 0.71, "rest", [0, b, 0]);
    }
    const high = 0.4 + level * 0.14; base.add(cyl(0.42, 0.34, high, 10, 0, F), PALE).add(cyl(0.38, 0.38, 0.07, 10, 0, F + high), owner); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; base.box(0.07, 0.09, 0.03, WARM, Math.sin(a) * 0.385, F + high * 0.55, Math.cos(a) * 0.385, "glow", [0, a, 0]); }
    const gun = new Kit(); gun.add(new THREE.SphereGeometry(0.27, 14, 8, 0, 6.3, 0, 1.57), PALE).add(new THREE.TorusGeometry(0.265, 0.035, 6, 20).rotateX(Math.PI / 2), DARK); for (let i = 0; i < level; i++) { const x = (i - (level - 1) / 2) * 0.17; gun.add(beam([x, 0.12, 0.1], [x, 0.4, 0.8], 0.05, 8), GREY).add(beam([x, 0.36, 0.7], [x, 0.41, 0.83], 0.068, 8), owner); }
    part(gun, 0, F + high + 0.07, 0, (o, t) => { o.rotation.y = Math.sin(t * 0.31) * 1.7 + Math.sin(t * 0.83) * 0.35; });
  } else {
    // Steps, pillars and a golden star that turns.
    for (let i = 0; i < 3; i++) base.box(1.2 - i * 0.26, 0.11, 1.2 - i * 0.26, i === 1 ? owner : PALE, 0, F + 0.05 + i * 0.11, 0);
    const high = 0.55 + level * 0.16; base.add(cyl(0.19, 0.12, high, 4, 0, F + 0.33), PALE).add(cyl(0.18, 0.18, 0.06, 8, 0, F + 0.33 + high), GOLD);
    for (let i = 0; i < 4 * Math.min(2, level); i++) { const a = (i + 0.5) / (4 * Math.min(2, level)) * Math.PI * 2, x = Math.sin(a) * 0.82, z = Math.cos(a) * 0.82; base.add(cyl(0.07, 0.055, 0.42, 8, x, F, z), PALE).add(cyl(0.09, 0.09, 0.05, 8, x, F + 0.42, z), GOLD).add(new THREE.SphereGeometry(0.06, 8, 6).translate(x, F + 0.53, z), WARM, "glow"); }
    const form = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, r = i % 2 ? 0.15 : 0.34; form[i ? "lineTo" : "moveTo"](Math.sin(a) * r, Math.cos(a) * r); }
    const star = new Kit(); star.add(new THREE.ExtrudeGeometry(form, { depth: 0.07, bevelEnabled: true, bevelSize: 0.035, bevelThickness: 0.04, bevelSegments: 2 }).translate(0, 0, -0.035), GOLD); part(star, 0, F + 0.78 + high, 0, (o, t) => { o.rotation.y = t * 0.7; });
  }
  // The flag of whoever it belongs to.
  if (building !== "monument") base.add(beam([0.74, F, 0.62], [0.74, F + 1.0, 0.62], 0.02), PALE).box(0.32, 0.2, 0.02, owner, 0.91, F + 0.88, 0.62).add(new THREE.SphereGeometry(0.035, 8, 6).translate(0.74, F + 1.02, 0.62), GOLD);
  show(base.done(), obj);
  return { obj, update: (t) => { for (const p of turns) p.run(p.o, t); }, free: () => { for (const g of all) g.dispose(); } };
}
