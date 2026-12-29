import * as THREE from "three";
import { Clay, ball, hoop, rod } from "../../../core/client/clay.ts";
import { solid } from "../../../core/client/device.ts";
import { CUP, type Hole } from "../course.ts";

/** The hole in the ground with its white edge, and the flag that somebody lifts out when a ball comes close. */
export class Cup {
  readonly obj = new THREE.Group(); readonly flag = new THREE.Group(); private cloth: THREE.Mesh; private rest: Float32Array;
  constructor(h: Pick<Hole, "cup">) {
    const deep = 1.1, inner = new THREE.CylinderGeometry(CUP, CUP, deep, 28, 3, true), rgb: number[] = [], p = inner.getAttribute("position");
    // White at the top, and dark where the light doesn't come.
    for (let i = 0; i < p.count; i++) { const k = Math.max(0.02, ((p.getY(i) + deep / 2) / deep) ** 2.4); rgb.push(k * 0.8, k * 0.82, k * 0.9); }
    inner.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3)); const tin = new THREE.Mesh(inner, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })); tin.position.y = -deep / 2;
    const bottom = new THREE.Mesh(new THREE.CircleGeometry(CUP, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#0c0b14" })); bottom.position.y = -deep + 0.02;
    const c = new Clay(); c.add(hoop(CUP + 0.05, 0.075, Math.PI * 2, 40), "#ffffff", 0, 0.015, 0, { turn: [Math.PI / 2, 0, 0], glow: 1.12 }); this.obj.add(tin, bottom, c.bake());
    // A pole with stripes, a golden ball on top, and a pennant that is easy to see from far away.
    const f = new Clay(), high = 4.1, n = 8; for (let i = 0; i < n; i++) f.add(rod(0.065, high / n, 0.065, 10), i % 2 ? "#ff3b5c" : "#fff8ee", 0, (high / n) * (i + 0.5) - 0.5, 0, { top: i % 2 ? "#ff3b5c" : "#fff8ee" });
    f.add(ball(12), "#ffcf3f", 0, high - 0.42, 0, { size: 0.15, metal: true }); this.flag.add(f.bake());
    const g = new THREE.PlaneGeometry(2, 1.25, 12, 4).translate(1.06, 0, 0), at = g.getAttribute("position"), tint: number[] = [], a = new THREE.Color("#ff2f52"), b = new THREE.Color("#fff8ee");
    // It ends in a point, with a white band along it.
    for (let i = 0; i < at.count; i++) { const u = (at.getX(i) - 0.06) / 2; at.setY(i, at.getY(i) * (1 - u * 0.86)); const w = i % 13 === 3 || i % 13 === 4 ? b : a; tint.push(w.r, w.g, w.b); }
    g.setAttribute("color", new THREE.Float32BufferAttribute(tint, 3)); this.rest = new Float32Array(at.array);
    this.cloth = new THREE.Mesh(g, solid({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide, emissive: "#ff2f52", emissiveIntensity: 0.18 })); this.cloth.position.y = high - 1.25; this.cloth.castShadow = true; this.flag.add(this.cloth);
    this.obj.add(this.flag); this.obj.position.set(h.cup.x, 0, h.cup.y);
    this.obj.traverse((o) => { o.userData.own = true; });
  }
  update(t: number, dt: number, near: number): void {
    this.flag.position.y += ((near < 3.5 ? 2.3 : 0) - this.flag.position.y) * Math.min(1, dt * 7);
    const p = this.cloth.geometry.getAttribute("position"), r = this.rest;
    for (let i = 0; i < p.count; i++) { const x = r[i * 3]; p.setXYZ(i, x * (0.97 + 0.03 * Math.cos(t * 5 - x * 3)), r[i * 3 + 1] + Math.sin(t * 3.1 - x * 2) * 0.05 * x, Math.sin(t * 5.2 - x * 3.1 + r[i * 3 + 1]) * 0.17 * x); }
    p.needsUpdate = true; this.cloth.geometry.computeVertexNormals();
  }
}
