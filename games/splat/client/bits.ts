import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import { bevel as fineBevel, puck as finePuck } from "../../../core/client/surface.ts";
import type { Paintwork } from "./paintwork.ts";

/** Belongs to nothing that can be painted, or to the floor. */
export const NONE = -2, FLOOR = -1;
const M = new THREE.Matrix4(), N = new THREE.Matrix3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), V = new THREE.Vector3(), C = new THREE.Color();

/** Without a graphics card every corner counts, so there a box is a box and small things are left out. */
const plain = new Map<string, THREE.BufferGeometry>();
const once = (key: string, make: () => THREE.BufferGeometry) => { let g = plain.get(key); if (!g) plain.set(key, (g = make())); return g; };
export const bevel: typeof fineBevel = software ? (w, h, d) => once(`box${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d)) : fineBevel;
export const puck: typeof finePuck = software ? (r, h, _edge, sides = 48, r2 = r) => once(`can${r},${h},${sides},${r2}`, () => new THREE.CylinderGeometry(r, r2, h, Math.max(5, Math.min(14, sides >> 1)))) : finePuck;
const tiny = (g: THREE.BufferGeometry): boolean => { if (!g.boundingBox) g.computeBoundingBox(); const s = g.boundingBox!.getSize(P); return s.x + s.y + s.z - Math.max(s.x, s.y, s.z) - Math.min(s.x, s.y, s.z) < 0.09; };

/** Collects many small shapes with one material into one object. Every shape has a colour, and says which solid of the field it belongs to, so that paint sticks to it. */
export class Bits {
  private at: number[] = []; private up: number[] = []; private rgb: number[] = []; private edge: number[] = []; private uv: number[] = []; private paint: number[] = [];
  private work: Paintwork;
  constructor(work: Paintwork) { this.work = work; }
  get empty(): boolean { return !this.at.length; }

  add(g: THREE.BufferGeometry, x: number, y: number, z: number, color: THREE.ColorRepresentation = "#ffffff", solid = NONE, turn = 0, tiltX = 0, tiltZ = 0, sx = 1, sy = 1, sz = 1): this {
    return this.put(g, M.compose(P.set(x, y, z), Q.setFromEuler(E.set(tiltX, turn, tiltZ, "YXZ")), S.set(sx, sy, sz)), color, solid);
  }
  put(g: THREE.BufferGeometry, m: THREE.Matrix4, color: THREE.ColorRepresentation, solid = NONE): this {
    if (software && tiny(g)) return this;
    const p = g.getAttribute("position"), n = g.getAttribute("normal"), e = g.getAttribute("edge"), t = g.getAttribute("uv"), own = g.getAttribute("color"), ix = g.index, count = ix ? ix.count : p.count, first = this.at.length;
    N.getNormalMatrix(m); C.set(color);
    for (let i = 0; i < count; i++) {
      const k = ix ? ix.getX(i) : i;
      V.fromBufferAttribute(p, k).applyMatrix4(m); this.at.push(V.x, V.y, V.z);
      V.fromBufferAttribute(n, k).applyMatrix3(N).normalize(); this.up.push(V.x, V.y, V.z);
      this.rgb.push(C.r * (own ? own.getX(k) : 1), C.g * (own ? own.getY(k) : 1), C.b * (own ? own.getZ(k) : 1)); this.edge.push(e ? e.getX(k) : 0);
      if (t) this.uv.push(t.getX(k), t.getY(k)); else this.uv.push(0, 0);
    }
    if (solid === NONE) for (let i = 0; i < count; i++) this.paint.push(0, 0);
    // Leaves lie every way, so for those the side of the hedge counts and not that of the leaf.
    else for (let i = first; i < this.at.length; i += 9) this.work.map(solid, this.at, i, this.paint, g.userData.byNormal ? this.up : undefined);
    return this;
  }
  /** A pole between two points. */
  pole(a: readonly number[], b: readonly number[], r: number, color: THREE.ColorRepresentation, solid = NONE, sides = 8): this {
    const from = new THREE.Vector3(...(a as [number, number, number])), way = new THREE.Vector3(...(b as [number, number, number])).sub(from), l = way.length();
    return this.put(puck(r, 1, 0.01, sides), new THREE.Matrix4().compose(from.addScaledVector(way, 0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.normalize()), new THREE.Vector3(1, l, 1)), color, solid);
  }
  /** A flat picture: `a` is the corner below on the left, `u` goes to the right and `v` up. `cell` is x, y, w, h in the picture, from 0 to 1. */
  quad(a: THREE.Vector3, u: THREE.Vector3, v: THREE.Vector3, cell: readonly number[], color: THREE.ColorRepresentation, solid = NONE): this {
    const n = u.clone().cross(v).normalize(), c = C.set(color), p = [a, a.clone().add(u), a.clone().add(u).add(v), a.clone().add(v)], t = [[0, 0], [1, 0], [1, 1], [0, 1]], first = this.at.length;
    for (const k of [0, 1, 2, 0, 2, 3]) { this.at.push(p[k].x, p[k].y, p[k].z); this.up.push(n.x, n.y, n.z); this.rgb.push(c.r, c.g, c.b); this.edge.push(0); this.uv.push(cell[0] + t[k][0] * cell[2], cell[1] + t[k][1] * cell[3]); }
    if (solid === NONE) for (let i = 0; i < 6; i++) this.paint.push(0, 0);
    else for (let i = first; i < this.at.length; i += 9) this.work.map(solid, this.at, i, this.paint);
    return this;
  }
  private position!: THREE.BufferAttribute;
  /** A loose board can come off the same mesh that holds the rest of the wood. */
  removable(draw: () => void): (gone: boolean) => void {
    const start = this.at.length;
    draw();
    const length = this.at.length - start;
    let saved: Float32Array | undefined;
    return (gone) => {
      if (!length || gone === !!saved) return;
      const a = this.position;
      if (gone) {
        saved = (a.array as Float32Array).slice(start, start + length);
        a.array.fill(0, start, start + length);
      } else { a.array.set(saved!, start); saved = undefined; }
      a.addUpdateRange(start, length); a.needsUpdate = true;
    };
  }
  mesh(m: THREE.Material, cast = true, receive = true): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    for (const [name, a, n] of [["position", this.at, 3], ["normal", this.up, 3], ["color", this.rgb, 3], ["edge", this.edge, 1], ["uv", this.uv, 2], ["paint", this.paint, 2]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(a, n));
    this.position = g.getAttribute("position") as THREE.BufferAttribute;
    const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = receive; o.matrixAutoUpdate = false;
    this.at = []; this.up = []; this.rgb = []; this.edge = []; this.uv = []; this.paint = [];
    return o;
  }
}

/** A wall of sheet metal with folds, `w` wide and `h` high, that looks along +z. The folds go inward from z = 0. */
const folds = new Map<string, THREE.BufferGeometry>();
export function corrugated(w: number, h: number, step = 0.24, deep = 0.05): THREE.BufferGeometry {
  if (software) return once(`flat${w},${h}`, () => new THREE.PlaneGeometry(w, h).translate(0, 0, -deep / 2));
  const n = Math.max(2, Math.round(w / step)), key = [w.toFixed(2), h.toFixed(2), n].join();
  let g = folds.get(key);
  if (g) return g;
  const at: number[] = [], up: number[] = [], edge: number[] = [], s = w / n, line: [number, number][] = [];
  for (let i = 0; i < n; i++) { const x = -w / 2 + i * s; line.push([x, 0], [x + s * 0.38, 0], [x + s * 0.5, -deep], [x + s * 0.88, -deep]); }
  line.push([w / 2, 0]);
  for (let i = 0; i + 1 < line.length; i++) {
    const [x0, z0] = line[i], [x1, z1] = line[i + 1], l = Math.hypot(x1 - x0, z1 - z0), nx = (z0 - z1) / l, nz = (x1 - x0) / l;
    for (const [x, y, z] of [[x0, 0, z0], [x1, 0, z1], [x1, h, z1], [x0, 0, z0], [x1, h, z1], [x0, h, z0]]) { at.push(x, y - h / 2, z); up.push(nx, 0, nz); edge.push(0); }
  }
  g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(up, 3)); g.setAttribute("edge", new THREE.Float32BufferAttribute(edge, 1));
  folds.set(key, g);
  return g;
}

/** A wedge: from height `lo` on the left to `hi` on the right, `w` long and `d` deep, with its foot at y = 0. */
export function wedge(w: number, d: number, lo: number, hi: number): THREE.BufferGeometry {
  const U = w / 2, D = d / 2, at: number[] = [], up: number[] = [], edge: number[] = [], n = new THREE.Vector3();
  const face = (...p: number[][]) => {
    n.set(p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]).cross(V.set(p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2])).normalize();
    for (let i = 2; i < p.length; i++) for (const k of [p[0], p[i - 1], p[i]]) { at.push(...k); up.push(n.x, n.y, n.z); edge.push(0); }
  };
  face([-U, lo, D], [U, hi, D], [U, hi, -D], [-U, lo, -D]);
  face([U, 0, D], [U, 0, -D], [U, hi, -D], [U, hi, D]);
  if (lo > 0) face([-U, 0, -D], [-U, 0, D], [-U, lo, D], [-U, lo, -D]);
  face([-U, 0, D], [U, 0, D], [U, hi, D], [-U, lo, D]);
  face([U, hi, -D], [U, 0, -D], [-U, 0, -D], [-U, lo, -D]);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(up, 3)); g.setAttribute("edge", new THREE.Float32BufferAttribute(edge, 1));
  return g;
}
