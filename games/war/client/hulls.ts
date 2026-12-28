import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * The ships and stations of the map, built out of parts with their nose to +z. Each has three pieces: what takes the colour of its owner,
 * what is the same for everybody, and the windows and engines that give light. So hundreds of them are three things to draw.
 */
export interface Hull { dyed: THREE.BufferGeometry; rest: THREE.BufferGeometry; glow: THREE.BufferGeometry }

const paint = (g: THREE.BufferGeometry, c: string, k = 1): THREE.BufferGeometry => {
  const n = g.index ? g.toNonIndexed() : g, col = new THREE.Color(c).multiplyScalar(k), a = new Float32Array(n.attributes.position.count * 3);
  for (let i = 0; i < a.length; i += 3) a.set([col.r, col.g, col.b], i);
  n.deleteAttribute("uv"); n.computeVertexNormals();
  return n.setAttribute("color", new THREE.BufferAttribute(a, 3));
};
export class Kit {
  dyed: THREE.BufferGeometry[] = []; rest: THREE.BufferGeometry[] = []; glow: THREE.BufferGeometry[] = [];
  /** A long body through slices: how far along, how wide, how high, and how far up. The corners are cut off. */
  loft(slices: [z: number, w: number, h: number, y?: number][], c: string, dyed = false, cut = 0.35): this {
    const pos: number[] = [], ring = ([z, w, h, y = 0]: [number, number, number, number?]) => [[1 - cut, 1], [1, 1 - cut], [1, cut - 1], [1 - cut, -1], [cut - 1, -1], [-1, cut - 1], [-1, 1 - cut], [cut - 1, 1]].map(([a, b]) => [a * w / 2, y + b * h / 2, z]);
    const tri = (...v: number[][]) => { for (const p of v) pos.push(...p); };
    for (let i = 0; i + 1 < slices.length; i++) { const a = ring(slices[i]), b = ring(slices[i + 1]); for (let k = 0; k < 8; k++) { const m = (k + 1) % 8; tri(a[k], a[m], b[m]); tri(a[k], b[m], b[k]); } }
    for (const [s, back] of [[slices[0], true], [slices.at(-1)!, false]] as const) { const r = ring(s); for (let k = 1; k < 7; k++) if (back) tri(r[0], r[k + 1], r[k]); else tri(r[0], r[k], r[k + 1]); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    (dyed ? this.dyed : this.rest).push(paint(g, c)); return this;
  }
  box(w: number, h: number, l: number, c: string, x = 0, y = 0, z = 0, to: "dyed" | "rest" | "glow" = "rest", turn: [number, number, number] = [0, 0, 0]): this { this[to].push(paint(new THREE.BoxGeometry(w, h, l).rotateX(turn[0]).rotateY(turn[1]).rotateZ(turn[2]).translate(x, y, z), c, to === "glow" ? 2.2 : 1)); return this; }
  /** Along the ship. */
  tube(r0: number, r1: number, l: number, c: string, x = 0, y = 0, z = 0, to: "dyed" | "rest" | "glow" = "rest", n = 10): this { this[to].push(paint(new THREE.CylinderGeometry(r1, r0, l, n).rotateX(Math.PI / 2).translate(x, y, z), c, to === "glow" ? 2.2 : 1)); return this; }
  add(g: THREE.BufferGeometry, c: string, to: "dyed" | "rest" | "glow" = "rest"): this { this[to].push(paint(g, c, to === "glow" ? 2.2 : 1)); return this; }
  /** A flat wing, as a list of corners seen from above, for both sides. */
  wings(corners: [number, number][], thick: number, y: number, c: string, dyed = false, drop = 0): this {
    for (const s of [1, -1]) {
      const pos: number[] = [], top = corners.map(([x, z]) => [x * s, y + thick / 2 - x * drop, z]), low = corners.map(([x, z]) => [x * s, y - thick / 2 - x * drop, z]), tri = (a: number[], b: number[], d: number[]) => { if (s > 0) pos.push(...a, ...b, ...d); else pos.push(...a, ...d, ...b); };
      for (let i = 1; i + 1 < corners.length; i++) { tri(top[0], top[i], top[i + 1]); tri(low[0], low[i + 1], low[i]); }
      corners.forEach((_, i) => { const k = (i + 1) % corners.length; tri(top[i], low[i], low[k]); tri(top[i], low[k], top[k]); });
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      (dyed ? this.dyed : this.rest).push(paint(g, c));
    }
    return this;
  }
  done(): Hull { const m = (l: THREE.BufferGeometry[]) => mergeGeometries(l.length ? l : [paint(new THREE.BoxGeometry(0, 0, 0), "#000")])!; return { dyed: m(this.dyed), rest: m(this.rest), glow: m(this.glow) }; }
}
const PALE = "#dfe6f2", GREY = "#8d98b0", DARK = "#39425c", LAMP = "#ffe2a0", FIRE = "#7fd8ff";

/** The big ship of a fleet, about two long. */
export function cruiser(): Hull {
  const k = new Kit();
  // The keel and the armour over it, with a dark gap where the windows are.
  k.loft([[-0.82, 0.34, 0.2], [-0.5, 0.46, 0.26], [0.3, 0.34, 0.2], [0.95, 0.1, 0.09, -0.01]], DARK);
  k.loft([[-0.74, 0.4, 0.1, 0.12], [-0.42, 0.52, 0.13, 0.13], [0.24, 0.4, 0.11, 0.1], [1.02, 0.1, 0.05, 0.03]], "#ffffff", true, 0.5);
  k.loft([[-0.7, 0.42, 0.08, -0.12], [-0.4, 0.54, 0.1, -0.12], [0.3, 0.38, 0.08, -0.1], [0.98, 0.1, 0.04, -0.045]], PALE, false, 0.5);
  // The bow splits in two, like a fork.
  k.loft([[0.2, 0.1, 0.12, 0.02], [0.75, 0.07, 0.08], [1.16, 0.03, 0.03]], GREY);
  // Bridge.
  k.loft([[-0.5, 0.2, 0.12, 0.23], [-0.3, 0.22, 0.14, 0.24], [-0.06, 0.12, 0.08, 0.21]], PALE).loft([[-0.46, 0.13, 0.1, 0.33], [-0.34, 0.15, 0.11, 0.34], [-0.2, 0.08, 0.06, 0.32]], GREY);
  k.box(0.13, 0.022, 0.012, LAMP, 0, 0.352, -0.262, "glow", [-0.4, 0, 0]);
  k.tube(0.008, 0.004, 0.02, GREY, 0, 0.42, -0.42); k.box(0.012, 0.2, 0.012, GREY, 0.03, 0.46, -0.42).box(0.01, 0.13, 0.01, GREY, -0.04, 0.42, -0.4).box(0.09, 0.01, 0.03, GREY, 0.03, 0.5, -0.42);
  // Rows of windows in the gap.
  for (const s of [-1, 1]) for (let i = 0; i < 13; i++) { const z = -0.56 + i * 0.085, w = 0.23 - Math.max(0, i - 2) * 0.0092; if (i % 5 === 3) continue; k.box(0.012, 0.018, 0.036, i % 4 ? LAMP : "#fff6dc", s * w, 0.026, z, "glow").box(0.012, 0.014, 0.022, "#9fe2ff", s * (w - 0.004), -0.03, z + 0.02, "glow"); }
  // Wings with a light at each end.
  k.wings([[0.2, 0.06], [0.62, -0.46], [0.66, -0.74], [0.52, -0.74], [0.2, -0.5]], 0.045, 0.0, "#ffffff", true, 0.12).wings([[0.2, -0.04], [0.5, -0.46], [0.5, -0.66], [0.2, -0.5]], 0.07, -0.01, GREY, false, 0.12);
  for (const s of [-1, 1]) { k.loft([[-0.86, 0.05, 0.06, -0.075], [-0.6, 0.07, 0.08, -0.075], [-0.16, 0.02, 0.03, -0.07]].map((q) => q as [number, number, number, number]), PALE); const g = k.rest.pop()!; g.translate(s * 0.64, 0, 0); k.rest.push(g); k.box(0.02, 0.02, 0.05, s > 0 ? "#8dffb0" : "#ff7a6a", s * 0.665, -0.05, -0.62, "glow"); }
  // A fin, guns, and plates here and there.
  k.dyed.push(paint(new THREE.BoxGeometry(0.03, 0.26, 0.22).translate(0, 0.2, 0).applyMatrix4(new THREE.Matrix4().makeShear(0, 0, 0, -0.7, 0, 0)).translate(0, 0.06, -0.62), "#ffffff"));
  for (const [x, y, z] of [[0.13, 0.2, 0.08], [-0.13, 0.2, 0.08], [0, 0.165, 0.42], [0.12, -0.19, 0.1], [-0.12, -0.19, 0.1]]) { k.add(new THREE.SphereGeometry(0.045, 8, 5).translate(x, y, z), GREY); k.tube(0.01, 0.008, 0.16, DARK, x - 0.014, y + 0.012 * Math.sign(y), z + 0.09, "rest", 5).tube(0.01, 0.008, 0.16, DARK, x + 0.014, y + 0.012 * Math.sign(y), z + 0.09, "rest", 5); }
  for (let i = 0; i < 9; i++) k.box(0.05 + (i % 3) * 0.025, 0.02, 0.05 + (i % 4) * 0.02, i % 2 ? GREY : PALE, (i % 2 ? 1 : -1) * (0.06 + (i % 3) * 0.045), 0.185 - Math.abs(i - 3) * 0.006, -0.3 + i * 0.07 - 0.2);
  // A hangar with light inside.
  for (const s of [-1, 1]) k.box(0.02, 0.05, 0.14, "#ffb765", s * 0.262, -0.075, -0.34, "glow");
  // Engines.
  for (const [x, y, r] of [[0, 0.02, 0.095], [-0.17, 0.01, 0.075], [0.17, 0.01, 0.075]]) k.tube(r * 1.12, r * 0.9, 0.16, DARK, x, y, -0.88).tube(r * 1.2, r * 1.2, 0.03, GREY, x, y, -0.95).tube(r * 0.86, r * 0.86, 0.02, FIRE, x, y, -0.968, "glow", 12);
  return k.done();
}
/** The big ship in two pieces, the back and the front, torn apart in the middle. */
export function broken(): [Hull, Hull] {
  const whole = cruiser(), cut = (g: THREE.BufferGeometry, front: boolean): THREE.BufferGeometry => {
    const p = g.attributes.position.array, c = g.attributes.color.array, n = g.attributes.normal.array, pos: number[] = [], col: number[] = [], nor: number[] = [];
    for (let i = 0; i < p.length; i += 9) {
      const x = (p[i] + p[i + 3] + p[i + 6]) / 3, y = (p[i + 1] + p[i + 4] + p[i + 7]) / 3, tear = -0.06 + 0.13 * Math.sin(x * 31 + y * 17), back = front ? -1 : 1, z = [p[i + 2], p[i + 5], p[i + 8]];
      if (z.every((v) => (v - tear) * back > 0)) continue;
      // Long plates end where it tore.
      for (let k = 0; k < 9; k++) { pos.push(k % 3 === 2 ? (front ? Math.max(p[i + k], tear) : Math.min(p[i + k], tear)) : p[i + k]); col.push(c[i + k]); nor.push(n[i + k]); }
    }
    const o = new THREE.BufferGeometry(); if (!pos.length) pos.push(0, 0, 0, 0, 0, 0, 0, 0, 0), col.push(0, 0, 0, 0, 0, 0, 0, 0, 0), nor.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    for (const [name, list] of [["position", pos], ["color", col], ["normal", nor]] as const) o.setAttribute(name, new THREE.Float32BufferAttribute(list, 3));
    return o;
  };
  // Its lamps are out. Only the edge of the tear still glows.
  const half = (front: boolean): Hull => {
    const k = new Kit(), z = -0.06; for (let i = 0; i < 9; i++) { const a = i * 0.7, r = 0.05 + (i % 3) * 0.055; k.box(0.05, 0.03, 0.05 + 0.03 * (i % 2), i % 2 ? "#ff7a2a" : "#ffb04a", Math.cos(a) * r * 1.5, Math.sin(a) * r * 0.7, z + (front ? 0.05 : -0.05), "glow", [a, a, 0]); }
    k.loft([[z + (front ? 0.02 : -0.16), 0.36, 0.2], [z + (front ? 0.16 : -0.02), 0.34, 0.19]], "#1a1620"); const inner = k.done();
    return { dyed: cut(whole.dyed, front), rest: mergeGeometries([cut(whole.rest, front), strip(inner.rest)])!, glow: inner.glow };
  };
  const strip = (g: THREE.BufferGeometry) => { for (const n of Object.keys(g.attributes)) if (!["position", "color", "normal"].includes(n)) g.deleteAttribute(n); return g; };
  return [half(false), half(true)];
}
/** The small ship next to it, about one long. */
export function escort(): Hull {
  const k = new Kit();
  k.loft([[-0.42, 0.16, 0.13], [-0.2, 0.22, 0.17], [0.16, 0.15, 0.12], [0.56, 0.03, 0.03, -0.02]], PALE);
  k.loft([[-0.38, 0.1, 0.06, 0.09], [-0.1, 0.13, 0.08, 0.1], [0.24, 0.07, 0.04, 0.055]], "#ffffff", true);
  k.loft([[-0.02, 0.07, 0.05, 0.13], [0.08, 0.08, 0.06, 0.12], [0.22, 0.03, 0.03, 0.08]], "#1f2b4d").box(0.03, 0.012, 0.09, "#9fe2ff", 0, 0.153, 0.07, "glow");
  k.wings([[0.08, 0.1], [0.5, -0.3], [0.52, -0.46], [0.42, -0.46], [0.08, -0.3]], 0.03, 0, "#ffffff", true, 0.22);
  for (const s of [-1, 1]) k.tube(0.05, 0.04, 0.4, DARK, s * 0.17, -0.01, -0.3).tube(0.055, 0.055, 0.03, GREY, s * 0.17, -0.01, -0.5).tube(0.038, 0.038, 0.02, FIRE, s * 0.17, -0.01, -0.516, "glow").tube(0.012, 0.01, 0.4, DARK, s * 0.5, -0.12, -0.16, "rest", 5).box(0.014, 0.014, 0.03, s > 0 ? "#8dffb0" : "#ff7a6a", s * 0.52, -0.1, -0.44, "glow");
  return k.done();
}
/** A small station that goes round a planet with an owner. */
export function station(): Hull {
  const k = new Kit(), ring = (r: number, t: number, y = 0) => new THREE.TorusGeometry(r, t, 6, 28).rotateX(Math.PI / 2).translate(0, y, 0), up = (r: number, h: number, y: number, n = 10) => new THREE.CylinderGeometry(r, r, h, n).translate(0, y, 0);
  k.add(ring(0.42, 0.05), "#ffffff", "dyed").add(ring(0.42, 0.02, 0.05), GREY).add(up(0.13, 0.36, 0), PALE).add(up(0.09, 0.62, 0), GREY).add(new THREE.SphereGeometry(0.14, 12, 6, 0, 6.3, 0, 1.57).translate(0, 0.17, 0), "#ffffff", "dyed").add(up(0.012, 0.36, 0.46, 5), GREY).add(new THREE.CylinderGeometry(0.02, 0.1, 0.14, 8).translate(0, -0.36, 0), DARK);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, s = Math.sin(a), c = Math.cos(a); k.box(0.03, 0.03, 0.4, GREY, s * 0.22, 0, c * 0.22, "rest", [0, a, 0]); }
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; k.box(0.03, 0.02, 0.014, LAMP, Math.sin(a) * 0.468, 0, Math.cos(a) * 0.468, "glow", [0, a, 0]); }
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; k.box(0.03, 0.03, 0.012, i % 3 ? LAMP : "#9fe2ff", Math.sin(a) * 0.132, 0.03, Math.cos(a) * 0.132, "glow", [0, a, 0]); }
  for (const s of [-1, 1]) k.box(0.5, 0.012, 0.2, "#2f56a8", s * 0.78, -0.12, 0).box(0.5, 0.004, 0.012, "#8fb8ff", s * 0.78, -0.11, 0).box(0.3, 0.02, 0.02, GREY, s * 0.42, -0.12, 0);
  k.add(new THREE.SphereGeometry(0.03, 6, 4).translate(0, 0.66, 0), "#ff6a5a", "glow");
  return k.done();
}
/** Your own little ship: a round toy with a glass dome, in which you sit yourself. */
export function rocket(): Hull {
  const k = new Kit(), lathe = (pts: [number, number][], n = 36) => new THREE.LatheGeometry(pts.map(([r, z]) => new THREE.Vector2(r, z)), n).rotateX(Math.PI / 2);
  const round = (pts: [number, number][], n = 14) => lathe(new THREE.CatmullRomCurve3(pts.map(([r, z]) => new THREE.Vector3(r, z, 0))).getPoints(n).map((p) => [Math.max(0.001, p.x), p.y] as [number, number]));
  // A fat body, a white nose with a cap in the colour of the pilot, and a belt of plates.
  k.add(round([[0.2, -0.42], [0.27, -0.3], [0.32, -0.08], [0.322, 0.1], [0.29, 0.27]]), "#ffffff", "dyed").add(lathe([[0.001, -0.42], [0.2, -0.42]]), DARK).add(round([[0.293, 0.262], [0.297, 0.29], [0.255, 0.4], [0.18, 0.5]]), "#f6f8ff").add(round([[0.182, 0.5], [0.13, 0.56], [0.06, 0.61], [0.001, 0.625]]), "#ffffff", "dyed")
    .add(lathe([[0.295, 0.262], [0.301, 0.266], [0.301, 0.278], [0.295, 0.282]]), DARK).add(lathe([[0.183, 0.492], [0.189, 0.497], [0.184, 0.508]]), DARK).add(new THREE.SphereGeometry(0.045, 10, 8).translate(0, 0, 0.65), "#ffd166", "glow");
  k.add(lathe([[0.322, -0.03], [0.33, -0.02], [0.33, 0.03], [0.322, 0.04]]), "#f6f8ff").add(lathe([[0.274, -0.3], [0.285, -0.29], [0.292, -0.24], [0.286, -0.23]]), DARK);
  // The edge of the cockpit.
  k.add(new THREE.TorusGeometry(0.232, 0.03, 8, 32).rotateX(Math.PI / 2).translate(0, 0.262, 0.02), "#e8edf8").add(new THREE.CylinderGeometry(0.22, 0.22, 0.02, 28).translate(0, 0.245, 0.02), "#2a3150");
  k.wings([[0.24, 0.1], [0.5, -0.26], [0.56, -0.5], [0.46, -0.52], [0.24, -0.3]], 0.055, -0.03, "#ffffff", true, 0.16).wings([[0.4, -0.06], [0.52, -0.25], [0.575, -0.5], [0.545, -0.5], [0.44, -0.2]], 0.062, -0.028, "#f6f8ff", false, 0.16);
  k.dyed.push(paint(new THREE.BoxGeometry(0.05, 0.3, 0.2).applyMatrix4(new THREE.Matrix4().makeShear(0, 0, 0, -0.75, 0, 0)).translate(0, 0.35, -0.36), "#ffffff")); k.rest.push(paint(new THREE.BoxGeometry(0.058, 0.07, 0.2).translate(0, 0.51, -0.47), "#f6f8ff"));
  for (const s of [-1, 1]) k.tube(0.06, 0.07, 0.3, DARK, s * 0.32, -0.08, -0.32, "rest", 12).tube(0.075, 0.075, 0.04, "#ffd166", s * 0.32, -0.08, -0.2, "rest", 12).tube(0.05, 0.05, 0.02, FIRE, s * 0.32, -0.08, -0.475, "glow", 12).add(new THREE.SphereGeometry(0.03, 8, 6).translate(s * 0.56, -0.12, -0.5), s > 0 ? "#7dffa8" : "#ff6a5a", "glow").add(new THREE.SphereGeometry(0.04, 10, 8).scale(1, 1, 0.5).translate(s * 0.13, 0.0, 0.555), "#fff6d8", "glow");
  k.tube(0.15, 0.13, 0.1, DARK, 0, 0, -0.45, "rest", 16).tube(0.115, 0.115, 0.02, FIRE, 0, 0, -0.5, "glow", 16);
  // Portholes.
  for (const s of [-1, 1]) for (const z of [-0.14, 0.12]) k.add(new THREE.TorusGeometry(0.05, 0.014, 6, 14).rotateY(Math.PI / 2).translate(s * 0.315, 0.05, z), "#e8edf8").add(new THREE.SphereGeometry(0.042, 10, 6).scale(0.4, 1, 1).translate(s * 0.312, 0.05, z), "#a8ecff", "glow");
  return k.done();
}
/** A stone of the belts. */
export function stone(seed: number, detail = 1): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, detail), v = g.getAttribute("position") as THREE.BufferAttribute, p = new THREE.Vector3();
  for (let i = 0; i < v.count; i++) { p.fromBufferAttribute(v, i); p.multiplyScalar(0.78 + 0.2 * Math.sin(p.x * 3.1 + seed) + 0.17 * Math.sin(p.y * 4.3 + p.z * 2 + seed * 2) + 0.12 * Math.cos(p.z * 6.7 + p.x * 3 + seed)); v.setXYZ(i, p.x, p.y * 0.8, p.z); }
  g.computeVertexNormals();
  return g;
}

/** Most ships are only a few pixels big. A shiny edge of one pixel would blink, so they are dull and no light on them can be brighter than white paint. */
export const steel = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.15, emissive: "#0c1020" });
steel.onBeforeCompile = (o) => { o.fragmentShader = o.fragmentShader.replace("#include <opaque_fragment>", "outgoingLight = min(max(outgoingLight, vec3(0.)), vec3(1.6));\n#include <opaque_fragment>"); };
export const lamps = new THREE.MeshBasicMaterial({ vertexColors: true });
/** Many of one ship at once. Fill it again every frame: `begin`, then `put` for each, then `end`. */
export class Swarm {
  readonly parts: THREE.InstancedMesh[];
  private n = 0;
  private readonly most: number;
  constructor(hull: Hull, most: number, scene: THREE.Object3D) {
    this.most = most;
    this.parts = [new THREE.InstancedMesh(hull.dyed, steel, most), new THREE.InstancedMesh(hull.rest, steel, most), new THREE.InstancedMesh(hull.glow, lamps, most)];
    for (const m of this.parts) { m.frustumCulled = false; m.count = 0; scene.add(m); }
    // One list of places for all three.
    this.parts[1].instanceMatrix = this.parts[2].instanceMatrix = this.parts[0].instanceMatrix;
    this.parts[0].instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }
  begin(): void { this.n = 0; }
  put(m: THREE.Matrix4, c: THREE.Color): void { if (this.n >= this.most) return; this.parts[0].setMatrixAt(this.n, m); this.parts[0].setColorAt(this.n, c); this.n++; }
  end(): void {
    for (const m of this.parts) { m.count = this.n; m.visible = this.n > 0; }
    if (!this.n) return;
    this.parts[0].instanceMatrix.needsUpdate = true; if (this.parts[0].instanceColor) this.parts[0].instanceColor.needsUpdate = true;
  }
}
