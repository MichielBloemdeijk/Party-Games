import * as THREE from "three";
import { BODIES, FRONT, WHEEL, chassis, flatbed, helm, tyre, type BodyName } from "./bodies.ts";
import * as C from "./critters.ts";
import { Model, toy } from "./shapes.ts";

// Trucks without a match around them: for the picture on the box (scripts/covers), and for choosing one in the menu.

/** One shape by itself, in a colour, with its lamps on. */
function solo(build: (m: Model) => void, color: string, low = -9, high = -8): THREE.Mesh {
  const m = new Model(); build(m); const g = m.make(low, high), n = g.getAttribute("position").count, own = new THREE.Color(color), white = new THREE.Color("#fff6e0");
  const fill = (name: string, v: number[]) => { const a = new Float32Array(n * v.length); for (let i = 0; i < n; i++) a.set(v, i * v.length); g.setAttribute(name, new THREE.BufferAttribute(a, v.length)); };
  fill("own", own.toArray()); fill("trim", white.toArray()); fill("lit", [0.4, 0, 0, 1.4]); fill("back", [0]);
  return new THREE.Mesh(g, toy());
}
const put = (to: THREE.Object3D, o: THREE.Object3D, x: number, y: number, z: number, turn: [number, number, number] = [0, 0, 0], size = 1) => { o.position.set(x, y, z); o.rotation.set(...turn, "YXZ"); o.scale.setScalar(size); to.add(o); return o; };

/** A head with its cap and mask, and a neck from `from` that bends to it. Looks along x. */
function sleeper(out: THREE.Group, from: THREE.Vector3, over: THREE.Vector3, to: THREE.Vector3, turn: [number, number, number], size: number): void {
  const c = C.TAN, curve = new THREE.CubicBezierCurve3(from, from.clone().lerp(over, 0.75), over.clone().lerp(to, 0.1), to), n = 9, X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const a = curve.getPoint(i / n), b = curve.getPoint((i + 1) / n), l = solo((m) => C.link(m, c), "#ffffff"), w = size * (0.86 - i * 0.03); Y.copy(b).sub(a); const long = Y.length(); Y.normalize();
    X.set(1, 0.2, 0).addScaledVector(Y, -Y.dot(X.set(1, 0.2, 0))).normalize(); Z.crossVectors(X, Y); l.applyMatrix4(new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(a)); l.scale.set(w, long / 0.5, w); out.add(l);
  }
  const head = new THREE.Group(); head.add(solo((m) => C.giraffeHead(m, c), "#ffffff")); put(head, solo(C.mask, "#ffffff"), 0, 0.52, 0); put(head, solo(C.nightcap, "#ffffff"), -0.28, 0.86, 0, [0, 0, 0.42]); put(head, solo(C.pompom, "#ffffff"), -0.98, 1.42, 0.34, [0, 0, -0.3]);
  put(out, head, to.x, to.y, to.z, turn, size);
}

/** A truck without a trailer, that looks along x. */
export function cab(kind: BodyName, color: string): THREE.Group {
  const out = new THREE.Group(), B = BODIES[kind]; out.add(solo(chassis, color), solo((m) => B.build(m), color));
  for (const z of [1, -1]) for (const x of [0.62, -0.62, FRONT]) put(out, solo(tyre, color), x, WHEEL, z, [0, (z < 0 ? Math.PI : 0) - (x === FRONT ? 0.35 : 0), 0]);
  put(out, solo(helm, color), B.seat + 0.84, B.roof + 0.5, 0, [0, 0, 0.62]);
  return out;
}
/** That truck with a giraffe on its trailer that has put its head on the roof. */
export function hauler(kind: BodyName = "snout", color = "#ff5f5f", asleep = true): THREE.Group {
  const out = cab(kind, color);
  out.add(solo(flatbed, color)); for (const z of [1, -1]) for (const x of [-8.6, -9.8]) put(out, solo(tyre, color), x, WHEEL, z, [0, z < 0 ? Math.PI : 0, 0]);
  if (asleep) { put(out, solo((m) => C.lying(m, C.TAN), "#ffffff"), -4.2, 1.45, 0, [0, 0, 0], 1.1); sleeper(out, new THREE.Vector3(-3.1, 2.6, 0), new THREE.Vector3(-3.2, 7, 0.6), new THREE.Vector3(-0.6, 4.1, 1.4), [-0.15, 0.12, -0.22], 1.8); }
  return out;
}
