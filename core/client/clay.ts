import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { surface } from "./surface.ts";
import { software, solid } from "./device.ts";
import { toys, type Dyes } from "./toys.ts";

export interface Put {
  /** Turned, in radians, and how large. */ turn?: [number, number, number]; size?: number | [number, number, number];
  /** Another colour at the top of the shape. By default the bottom is a bit darker. */ top?: string;
  /** Gives light, this many times as bright as white. */ glow?: number;
  /** Shines like polished metal. */ metal?: boolean;
}
/**
 * Where something round gets steep, the pattern of a surface is laid on from another side. Seen at a low angle that gives a line of black and white dots.
 * This leaves the bumps out wherever they would be steeper than the thing itself. For every surface in the menus.
 */
export function calm<T extends THREE.Material>(m: T): T {
  if (software || m.userData.calm) return m;
  m.userData.calm = true; const before = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (sh, r) => { before.call(m, sh, r); sh.fragmentShader = sh.fragmentShader.replace("normal = normalize(max(abs(det), 1e-9) * normal - g);", "if (length(g) < abs(det)) normal = normalize(max(abs(det), 1e-9) * normal - g);"); };
  m.customProgramCacheKey = () => `${key}-calm`; return m;
}
const paint = () => calm(surface("paint", { color: "#ffffff", own: true, vertexColors: true, wear: 0.35, rough: 0.5 }));
let shiny: THREE.Material | null = null, bright: THREE.Material | null = null;
const metal = () => (shiny ??= solid({ vertexColors: true, roughness: 0.28, metalness: 0.72 }));
const light = () => (bright ??= new THREE.MeshBasicMaterial({ vertexColors: true }));

/**
 * A lump of clay: put many small shapes in it, each with its own colour, and take out at most three big ones, for paint, metal and lamps.
 * That is how a place with a hundred things in it costs three draw calls.
 */
export class Clay {
  private parts: Record<"paint" | "metal" | "glow", THREE.BufferGeometry[]> = { paint: [], metal: [], glow: [] };
  private at = new THREE.Matrix4();
  /** Everything that follows is moved by this. */
  frame = new THREE.Matrix4();

  add(geo: THREE.BufferGeometry, color: string, x: number, y: number, z: number, o: Put = {}): this {
    const g = new THREE.BufferGeometry(), from = geo.attributes, n = from.position.count, s = o.size ?? 1;
    g.setAttribute("position", from.position.clone()); g.setAttribute("normal", from.normal.clone());
    g.setAttribute("edge", from.edge ? from.edge.clone() : new THREE.BufferAttribute(new Float32Array(n), 1));
    g.setIndex(geo.index ? geo.index.clone() : Array.from({ length: n }, (_, i) => i));
    const low = new THREE.Color(color), high = new THREE.Color(o.top ?? color), c = new THREE.Color(), rgb = new Float32Array(n * 3), k = o.glow ?? 1;
    if (!o.glow && !o.top) low.multiplyScalar(0.86);
    geo.computeBoundingBox(); const { min, max } = geo.boundingBox!, tall = Math.max(1e-6, max.y - min.y);
    for (let i = 0; i < n; i++) c.lerpColors(low, high, (from.position.getY(i) - min.y) / tall).multiplyScalar(k).toArray(rgb, i * 3);
    if (from.color) for (let i = 0; i < n; i++) { rgb[i * 3] *= from.color.getX(i); rgb[i * 3 + 1] *= from.color.getY(i); rgb[i * 3 + 2] *= from.color.getZ(i); }
    g.setAttribute("color", new THREE.BufferAttribute(rgb, 3));
    this.at.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(o.turn ?? [0, 0, 0]))), typeof s === "number" ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s)).premultiply(this.frame);
    g.applyMatrix4(this.at);
    this.parts[o.glow ? "glow" : o.metal ? "metal" : "paint"].push(g);
    return this;
  }
  /** A model from art/models. Its file has to be here already, see `Toys.whenReady`. */
  toy(file: string, name: string, dyes: Dyes, x: number, y: number, z: number, o: Pick<Put, "turn" | "size"> = {}): this {
    const t = toys(file).get(name, dyes);
    if (t?.body) this.add(t.body, "#ffffff", x, y, z, { ...o, top: "#ffffff" });
    if (t?.glow) this.add(t.glow, "#ffffff", x, y, z, { ...o, glow: 1.5 });
    return this;
  }
  /** Everything so far, as one object. */
  bake(shadow = true): THREE.Group {
    const out = new THREE.Group();
    for (const [kind, list] of Object.entries(this.parts)) {
      if (!list.length) continue;
      const g = mergeGeometries(list)!, m = new THREE.Mesh(g, kind === "paint" ? paint() : kind === "metal" ? metal() : light());
      for (const p of list) p.dispose();
      list.length = 0;
      m.castShadow = shadow && kind !== "glow"; m.receiveShadow = kind !== "glow";
      out.add(m);
    }
    return out;
  }
  /** The painted part as a shape, for many copies of the same thing. */
  shape(): THREE.BufferGeometry { const g = mergeGeometries(this.parts.paint)!; this.parts.paint = []; return g; }
}

// ---------------------------------------------------------------- shapes that many things are made of

const kept = new Map<string, THREE.BufferGeometry>();
const once = (key: string, make: () => THREE.BufferGeometry) => { let g = kept.get(key); if (!g) kept.set(key, (g = make())); return g; };
export const ball = (fine = 20): THREE.BufferGeometry => once(`ball${fine}`, () => new THREE.SphereGeometry(1, fine, Math.round(fine * 0.7)));
export const rod = (r = 1, h = 1, r2 = r, sides = 18): THREE.BufferGeometry => once(`rod${[r, h, r2, sides]}`, () => new THREE.CylinderGeometry(r2, r, h, sides));
export const hoop = (r: number, thick: number, arc = Math.PI * 2, fine = 48): THREE.BufferGeometry => once(`hoop${[r, thick, arc, fine]}`, () => new THREE.TorusGeometry(r, thick, 10, fine, arc));
/** A shape that was turned on a lathe: points of [radius, height], from the bottom to the top. */
export const lathe = (line: [number, number][], sides = 40, smooth = true): THREE.BufferGeometry => once(`lathe${JSON.stringify(line)}${sides}${smooth}`, () => {
  const p = line.map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(smooth ? new THREE.SplineCurve(p).getPoints(line.length * 6) : p, sides);
});
export const star = (r = 1, deep = 0.3): THREE.BufferGeometry => once(`star${[r, deep]}`, () => {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, k = i % 2 ? r * 0.52 : r; if (i) s.lineTo(Math.cos(a) * k, Math.sin(a) * k); else s.moveTo(Math.cos(a) * k, Math.sin(a) * k); }
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: deep * 0.4, bevelEnabled: true, bevelThickness: deep * 0.3, bevelSize: r * 0.1, bevelSegments: 3 }).translate(0, 0, -deep * 0.2);
});
/** Soft lumps that belong together: the leaves of a tree, a cloud. Dark below and light above. */
export function puffs(clay: Clay, list: readonly [x: number, y: number, z: number, r: number][], dark: string, bright: string, rough = 0.12, fine = 3): void {
  const low = Math.min(...list.map((p) => p[1] - p[3])), high = Math.max(...list.map((p) => p[1] + p[3])), a = new THREE.Color(dark), b = new THREE.Color(bright);
  list.forEach(([x, y, z, r], i) => {
    const g = new THREE.IcosahedronGeometry(1, fine), v = g.attributes.position, n = new THREE.Vector3(), rgb = new Float32Array(v.count * 3), c = new THREE.Color();
    for (let k = 0; k < v.count; k++) {
      n.fromBufferAttribute(v, k);
      const w = 1 + rough * (Math.sin(n.x * 5 + i * 2) * Math.sin(n.y * 6 + i) * Math.sin(n.z * 5.5 + i * 3) * 1.6 + 0.4 * Math.sin(n.x * 11 + n.z * 9));
      const up = (y + n.y * r * w - low) / (high - low);
      c.lerpColors(a, b, Math.max(0, Math.min(1, up * 0.75 + n.y * 0.3))).toArray(rgb, k * 3);
      n.multiplyScalar(w); v.setXYZ(k, n.x, n.y, n.z);
    }
    g.deleteAttribute("uv"); g.setAttribute("color", new THREE.BufferAttribute(rgb, 3));
    const whole = weld(g);
    clay.add(whole, "#ffffff", x, y, z, { size: r, top: "#ffffff" });
    g.dispose(); whole.dispose();
  });
}
/** Smooth again: an icosahedron comes with separate faces. */
function weld(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const seen = new Map<string, number>(), at: number[] = [], rgb: number[] = [], index: number[] = [], p = g.attributes.position, c = g.attributes.color;
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    let k = seen.get(key);
    if (k === undefined) { k = at.length / 3; seen.set(key, k); at.push(p.getX(i), p.getY(i), p.getZ(i)); rgb.push(c.getX(i), c.getY(i), c.getZ(i)); }
    index.push(k);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); out.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3)); out.setIndex(index); out.computeVertexNormals();
  return out;
}
