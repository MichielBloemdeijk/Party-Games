import * as THREE from "three";
import { ball, hoop, lathe, rod, type Clay } from "../../../core/client/clay.ts";
import { bevel, puck } from "../../../core/client/surface.ts";
import { at } from "./folk.ts";

// Things that more than one course has. Everything stands on y = 0 and looks to +z.

type Turn = [number, number, number];
const kept = new Map<string, THREE.BufferGeometry>();
/** One slice of a round roof, for stripes. */
const slice = (r: number, top: number, high: number, n: number): THREE.BufferGeometry => { const key = [r, top, high, n].join(); let g = kept.get(key); if (!g) kept.set(key, (g = new THREE.CylinderGeometry(top, r, high, Math.max(2, Math.round(24 / n)), 1, true, 0, (Math.PI * 2) / n))); return g; };
/** A round roof with stripes, `high` metres from its edge to its top, and a hem that hangs down. */
export function roof(c: Clay, x: number, y: number, z: number, r: number, high: number, colors: readonly string[], n = 12, hem = 0.3, top = 0.05): void {
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, color = colors[i % colors.length]; c.add(slice(r, top, high, n), color, x, y + high / 2, z, { turn: [0, a, 0], top: color }); if (hem) c.add(slice(r * 1.005, r, hem, n), color, x, y - hem / 2, z, { turn: [0, a, 0] }); }
}
/** A line between two points. */
export function beam(c: Clay, color: string, a: Turn, b: Turn, r = 0.05, r2 = r, sides = 7): void {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  c.add(rod(1, 1, r2 / r, sides), color, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, { turn: [e.x, e.y, e.z], size: [r, l, r] });
}
/** Something long and round that bends: an arm of a kraken, a snake, a tail. `points` are [x, y, z, radius]. */
export function bendy(c: Clay, points: [number, number, number, number][], colors: readonly string[], steps = 26, top?: string): THREE.Vector3[] {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z))), out: THREE.Vector3[] = [];
  for (let i = 0; i <= steps; i++) { const u = i / steps, k = u * (points.length - 1), n = Math.min(points.length - 2, Math.floor(k)), r = points[n][3] + (points[n + 1][3] - points[n][3]) * (k - n), p = curve.getPoint(u), q = curve.getPoint(Math.min(1, u + 1 / steps)); out.push(p); const color = colors[i % colors.length]; if (i < steps) beam(c, color, [p.x, p.y, p.z], [q.x, q.y, q.z], r, r, 11); c.add(ball(10), color, p.x, p.y, p.z, { size: r * 1.02, top: top ?? color }); }
  return out;
}
export function palm(c: Clay, x: number, y: number, z: number, high: number, lean = 0.5, turn = 0, leaf: [string, string] = ["#3f8f3c", "#a5d84f"], nuts = true): void {
  at(c, x, y, z, turn, 1, () => {
    const n = 7, X = (k: number) => lean * k * k; for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n; beam(c, i % 2 ? "#a8794c" : "#94683f", [X(a), a * high, 0], [X(b), b * high, 0], 0.24 - a * 0.1, 0.2 - a * 0.1, 9); }
    const cx = X(1), top = high;
    for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2 + (i % 2) * 0.15, long = 1.9 + (i % 3) * 0.25; for (let k = 0; k < 5; k++) { const u = (k + 0.5) / 5, d = u * long, drop = 0.35 * Math.sin(u * 2.2) - u * u * 1.15, w = 0.3 * Math.sin(0.35 + u * 2.5); c.add(ball(8), leaf[0], cx + Math.cos(a) * d, top + drop, Math.sin(a) * d, { size: [long * 0.19, 0.045, w * 0.85], turn: [0, -a, 0.35 - u * 1.25], top: leaf[1] }); } }
    if (nuts) for (let i = 0; i < 3; i++) c.add(ball(10), "#6b4527", cx + Math.cos(i * 2.1) * 0.22, top - 0.12, Math.sin(i * 2.1) * 0.22, { size: 0.17 });
  });
}
export function barrel(c: Clay, x: number, y: number, z: number, size = 1, wood = "#a4693c", ring = "#5a5f72", lying = 0): void {
  at(c, x, y + (lying ? 0.42 * size : 0), z, lying, size, () => { const old = c.frame.clone(); if (lying) c.frame.multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)).multiply(new THREE.Matrix4().makeTranslation(0, -0.5, 0)); c.add(lathe([[0.33, 0], [0.42, 0.25], [0.44, 0.5], [0.42, 0.75], [0.33, 1]], 16), wood, 0, 0, 0); for (const h of [0.2, 0.8]) c.add(hoop(0.42, 0.035, Math.PI * 2, 18), ring, 0, h, 0, { turn: [Math.PI / 2, 0, 0] }); c.add(puck(0.33, 0.05, 0.02, 16), "#d3a06a", 0, 0.98, 0); c.frame.copy(old); });
}
export function crate(c: Clay, x: number, y: number, z: number, turn = 0, size = 1, wood = "#c08a50", edge = "#8f5f34"): void {
  at(c, x, y, z, turn, size, () => { c.add(bevel(0.9, 0.86, 0.9, 0.04), wood, 0, 0.44, 0); for (const a of [-1, 1]) for (const b of [-1, 1]) { c.add(bevel(0.12, 0.94, 0.12, 0.02), edge, a * 0.42, 0.47, b * 0.42); c.add(bevel(0.94, 0.1, 0.12, 0.02), edge, 0, 0.9, b * 0.42); c.add(bevel(0.12, 0.1, 0.94, 0.02), edge, a * 0.42, 0.9, 0); } });
}
/** A pole with a flag that hangs in the wind. */
export function flag(c: Clay, x: number, y: number, z: number, high: number, color: string, turn = 0, pole = "#fff3dc"): void {
  at(c, x, y, z, turn, 1, () => { c.add(rod(0.06, high, 0.05, 8), pole, 0, high / 2, 0); c.add(ball(8), "#ffcf3f", 0, high + 0.05, 0, { size: 0.12, metal: true }); for (let i = 0; i < 6; i++) c.add(bevel(0.24, 0.72 - i * 0.1, 0.05, 0.02), color, 0.16 + i * 0.21, high - 0.42 + Math.sin(i * 0.9) * 0.05, Math.sin(i * 1.1) * 0.12, { turn: [0, Math.cos(i * 1.1) * -0.5, 0] }); });
}
/** Small flags on a line that hangs between two points. */
export function bunting(c: Clay, a: Turn, b: Turn, colors: readonly string[], sag = 0.6): void {
  const l = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(4, Math.round(l / 0.75)), P = (k: number): Turn => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - Math.sin(k * Math.PI) * sag, a[2] + (b[2] - a[2]) * k], turn = -Math.atan2(b[2] - a[2], b[0] - a[0]);
  for (let i = 0; i < n; i++) { beam(c, "#fff3dc", P(i / n), P((i + 1) / n), 0.025, 0.025, 4); const p = P((i + 0.5) / n); c.add(rod(0.3, 0.05, 0.3, 3), colors[i % colors.length], p[0], p[1] - 0.17, p[2], { turn: [Math.PI / 2 - 0.35, 0, turn] }); }
}
/** Only what sticks out of the water. */
export function crocodile(c: Clay, x: number, y: number, z: number, turn: number, size = 1): void {
  at(c, x, y, z, turn, size, () => { c.add(ball(12), "#3d7a40", 0, 0, -0.5, { size: [0.36, 0.16, 0.85], top: "#64a04a" }); c.add(ball(12), "#3d7a40", 0, 0.02, 0.55, { size: [0.24, 0.12, 0.62], top: "#64a04a" }); for (let i = 0; i < 6; i++) c.add(rod(0.09, 0.16, 0.01, 4), "#2c5c34", 0, 0.18 - Math.abs(i - 2) * 0.02, -1.2 + i * 0.26); for (const s of [-1, 1]) { c.add(ball(8), "#64a04a", s * 0.17, 0.15, 0.28, { size: 0.12 }); c.add(ball(8), "#fff8d8", s * 0.17, 0.19, 0.36, { size: 0.075 }); c.add(ball(6), "#17182a", s * 0.17, 0.2, 0.42, { size: 0.04 }); c.add(ball(6), "#2c5c34", s * 0.1, 0.13, 1.08, { size: 0.05 }); } });
}
/** Smoke or steam that rises in soft balls. */
export function smoke(add: (o: THREE.Object3D) => void, tick: (f: (t: number) => void) => void, x: number, y: number, z: number, color = "#ffffff", size = 0.5, high = 2.6, n = 7): void {
  const m = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshLambertMaterial({ color, transparent: true, opacity: 0.7, depthWrite: false }), n), o = new THREE.Object3D(); m.userData.own = true; m.frustumCulled = false; add(m);
  tick((t) => { for (let i = 0; i < n; i++) { const k = (t * 0.22 + i / n) % 1; o.position.set(x + Math.sin(k * 4 + i) * 0.25 * k + k * 0.7, y + k * high, z - k * 0.4); o.scale.setScalar(size * (0.35 + k) * Math.min(1, (1 - k) * 3)); o.updateMatrix(); m.setMatrixAt(i, o.matrix); } m.instanceMatrix.needsUpdate = true; });
}
/** Small things that fall slowly over everything: snow, or leaves. They stay few, so that they never look like something of the game. */
export function falling(add: (o: THREE.Object3D) => void, tick: (f: (t: number) => void) => void, w: number, h: number, color: string, n = 50, size = 0.06, speed = 0.9): void {
  const m = new THREE.InstancedMesh(new THREE.SphereGeometry(size, 6, 4), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85 }), n), o = new THREE.Object3D(); m.userData.own = true; m.frustumCulled = false; add(m);
  tick((t) => { for (let i = 0; i < n; i++) { const a = (i * 0.6180339) % 1, b = (i * 0.7548776) % 1, k = (t * speed * 0.12 * (0.8 + a * 0.4) + b) % 1; o.position.set(-6 + a * (w + 12) + Math.sin(t * 0.8 + i) * 0.5, 9 * (1 - k), -6 + ((i * 0.5698402) % 1) * (h + 12) + Math.cos(t * 0.6 + i) * 0.4); o.updateMatrix(); m.setMatrixAt(i, o.matrix); } m.instanceMatrix.needsUpdate = true; });
}
