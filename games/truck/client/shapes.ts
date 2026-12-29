import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { software, solid } from "../../../core/client/device.ts";
import { airLight, rim } from "../../../core/client/shade.ts";

// Simple shapes in plain colours, put together to one. x is ahead, y is up and z is to the right.

type At = [x: number, y: number, z: number];
const E = new THREE.Euler(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), M = new THREE.Matrix4();

/** Collects shapes and makes one geometry of them. */
export class Mold {
  private parts: THREE.BufferGeometry[] = [];
  private c = new THREE.Color();
  add(g: THREE.BufferGeometry, color: THREE.ColorRepresentation, at: At = [0, 0, 0], turn: At = [0, 0, 0], size: At = [1, 1, 1]): this {
    const o = g.index ? g.toNonIndexed() : g.clone();
    for (const k of Object.keys(o.attributes)) if (k !== "position" && k !== "normal") o.deleteAttribute(k);
    o.applyMatrix4(M.compose(P.set(...at), Q.setFromEuler(E.set(...turn)), S.set(...size)));
    const n = o.getAttribute("position").count, rgb = new Float32Array(n * 3);
    this.c.set(color);
    for (let i = 0; i < n; i++) this.c.toArray(rgb, i * 3);
    o.setAttribute("color", new THREE.BufferAttribute(rgb, 3));
    this.parts.push(o);
    g.dispose();
    return this;
  }
  /** From corner to corner, with slanted edges. */
  box(color: THREE.ColorRepresentation, x: number, y: number, z: number, w: number, h: number, d: number, edge = 0.08, turn: At = [0, 0, 0]): this { return this.add(chamfer(w, h, d, Math.min(edge, w / 3, h / 3, d / 3)), color, [x, y, z], turn); }
  /** Lies along x, stands along y or goes across along z. */
  tube(color: THREE.ColorRepresentation, x: number, y: number, z: number, r: number, long: number, way: "x" | "y" | "z" = "y", sides = 14, r2 = r): this { return this.add(new THREE.CylinderGeometry(r2, r, long, sides), color, [x, y, z], way === "x" ? [0, 0, -Math.PI / 2] : way === "z" ? [Math.PI / 2, 0, 0] : [0, 0, 0]); }
  ball(color: THREE.ColorRepresentation, x: number, y: number, z: number, r: number, size: At = [1, 1, 1], fine = 12): this { return this.add(new THREE.SphereGeometry(r, fine, Math.ceil(fine * 0.7)), color, [x, y, z], [0, 0, 0], size); }
  make(): THREE.BufferGeometry { const g = mergeGeometries(this.parts) ?? new THREE.BufferGeometry(); for (const p of this.parts) p.dispose(); this.parts = []; return g; }
}

/** A box with slanted edges: 44 triangles that catch the light. */
export function chamfer(w: number, h: number, d: number, e: number): THREE.BufferGeometry {
  const s = new THREE.Shape(), x = w / 2 - e, y = h / 2 - e;
  s.moveTo(-x, -y - e); s.lineTo(x, -y - e); s.lineTo(x + e, -y); s.lineTo(x + e, y); s.lineTo(x, y + e); s.lineTo(-x, y + e); s.lineTo(-x - e, y); s.lineTo(-x - e, -y);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, d - e * 2), bevelEnabled: true, bevelThickness: e, bevelSize: 0.0001, bevelSegments: 1, bevelOffset: 0 });
  g.translate(0, 0, -(d - e * 2) / 2);
  // The ends get smaller, so that they have slanted edges too.
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) if (Math.abs(Math.abs(p.getZ(i)) - d / 2) < 1e-4) { p.setX(i, p.getX(i) * ((w / 2 - e) / (w / 2))); p.setY(i, p.getY(i) * ((h / 2 - e) / (h / 2))); }
  g.computeVertexNormals();
  return g;
}

const mats = new Map<string, THREE.Material>();
/** The colours come from the shape. Shared, so never dispose of it. */
export function paint(o: THREE.MeshStandardMaterialParameters = {}): THREE.Material {
  const key = JSON.stringify(o);
  let m = mats.get(key);
  if (!m) mats.set(key, (m = solid({ vertexColors: true, roughness: 0.55, metalness: 0.05, ...o })));
  return m;
}
/** Light that does not need light. */
export function glowing(power = 1): THREE.Material {
  const key = `glow${power}`;
  let m = mats.get(key);
  if (!m) mats.set(key, (m = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(power, power, power) })));
  return m;
}

/** Many of the same shape in one draw call. Begin, put as many as you like, and end, every frame. */
export class Many {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  private c = new THREE.Color();
  constructor(g: THREE.BufferGeometry, m: THREE.Material, max: number, shadow = true) {
    this.mesh = new THREE.InstancedMesh(g, m, max);
    this.mesh.castShadow = this.mesh.receiveShadow = shadow; this.mesh.frustumCulled = false; this.mesh.count = 0;
  }
  put(m: THREE.Matrix4, color?: THREE.ColorRepresentation): void {
    if (this.n >= this.mesh.instanceMatrix.count) return;
    this.mesh.setMatrixAt(this.n, m);
    if (color !== undefined) this.mesh.setColorAt(this.n, this.c.set(color));
    this.n++;
  }
  end(): void {
    this.mesh.count = this.n; this.mesh.visible = this.n > 0; this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.n = 0;
  }
}

// ---------------------------------------------------------------- one material for everything on wheels

/** What a part is made of: how rough, how much like metal, how bright it shines by itself, and which channel it listens to. */
export type Stuff = readonly [rough: number, metal: number, glow: number, channel: number];
/** Channel 1 takes the colour of the owner. 2 is headlamps, 3 brakes, 4 and 5 the blinkers left and right, 6 the lamps for going backwards, 7 the second colour. */
export const PAINT: Stuff = [0.26, 0.12, 0, 1], TRIM: Stuff = [0.35, 0.1, 0, 7], CHROME: Stuff = [0.16, 0.85, 0, 0], STEEL: Stuff = [0.42, 0.6, 0, 0], RUBBER: Stuff = [0.92, 0, 0, 0], PLAIN: Stuff = [0.72, 0, 0, 0], GLOSS: Stuff = [0.2, 0.05, 0, 0],
  GLASS: Stuff = [0.07, 0.55, 0, 0], HEAD: Stuff = [0.4, 0, 2.6, 2], BRAKE: Stuff = [0.4, 0, 2.4, 3], LEFT: Stuff = [0.4, 0, 2.6, 4], RIGHT: Stuff = [0.4, 0, 2.6, 5], REVERSE: Stuff = [0.4, 0, 2.2, 6], GLOW: Stuff = [0.5, 0, 1.6, 0];

/** One cross-section of something smooth: where along x, how high its middle, half its width and half its height, and how square (2 is round, 6 nearly a box). */
export interface Ring { x: number; y: number; w: number; h: number; n?: number; z?: number }
/** Shapes that know what they are made of. With `far` everything gets fewer corners and small parts stay away. */
export class Model extends Mold {
  readonly far: boolean;
  private s: Stuff = PLAIN; private from: [number, Stuff][] = [];
  constructor(far = false) { super(); this.far = far; }
  /** What comes next is made of this. */
  of(s: Stuff): this { this.s = s; return this; }
  override add(g: THREE.BufferGeometry, color: THREE.ColorRepresentation, at?: At, turn?: At, size?: At): this { this.from.push([(g.index ? g.index.count : g.getAttribute("position").count), this.s]); return super.add(g, color, at, turn, size); }
  /** Only close by. */
  near(what: (m: this) => void): this { if (!this.far) what(this); return this; }
  /** The same on the right and on the left. */
  both(z: number, what: (z: number, side: 1 | -1) => void): this { what(z, 1); what(-z, -1); return this; }
  override box(color: THREE.ColorRepresentation, x: number, y: number, z: number, w: number, h: number, d: number, edge = 0.08, turn?: At): this { return this.far || Math.min(w, h, d) < 0.16 || edge < 0.03 ? this.add(new THREE.BoxGeometry(w, h, d), color, [x, y, z], turn) : super.box(color, x, y, z, w, h, d, edge, turn); }
  override tube(color: THREE.ColorRepresentation, x: number, y: number, z: number, r: number, long: number, way: "x" | "y" | "z" = "y", sides = 14, r2 = r): this { return super.tube(color, x, y, z, r, long, way, this.far ? Math.max(5, Math.round(sides * 0.5)) : sides, r2); }
  override ball(color: THREE.ColorRepresentation, x: number, y: number, z: number, r: number, size?: At, fine = 12): this { return super.ball(color, x, y, z, r, size, this.far ? Math.max(5, Math.round(fine * 0.55)) : fine); }
  /** A smooth skin around cross-sections, from back to front. */
  loft(color: THREE.ColorRepresentation, rings: Ring[], sides = 20): this {
    const S = this.far ? Math.max(8, Math.round(sides * 0.5)) : sides, at: number[] = [], index: number[] = [], last = rings.length - 1;
    for (const r of rings) for (let k = 0; k < S; k++) { const a = ((k + 0.5) / S) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = 2 / (r.n ?? 3); at.push(r.x, r.y + Math.sign(s) * Math.abs(s) ** e * r.h, (r.z ?? 0) + Math.sign(c) * Math.abs(c) ** e * r.w); }
    for (let i = 0; i < last; i++) for (let k = 0; k < S; k++) { const a = i * S + k, b = i * S + ((k + 1) % S), c = a + S, d = b + S; index.push(a, c, b, b, c, d); }
    const skin = new THREE.BufferGeometry(); skin.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); skin.setIndex(index); skin.computeVertexNormals(); this.add(skin, color);
    // Both ends are flat.
    for (const end of [0, last]) { const cap: number[] = [], r = rings[end], P = (k: number) => at.slice((end * S + (k % S)) * 3, (end * S + (k % S)) * 3 + 3); for (let k = 0; k < S; k++) cap.push(r.x, r.y, r.z ?? 0, ...(end ? P(k + 1) : P(k)), ...(end ? P(k) : P(k + 1))); const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(cap, 3)); g.computeVertexNormals(); this.add(g, color); }
    return this;
  }
  /** A bent plate over a wheel, from one angle to another (0 is ahead, a quarter turn is up). */
  arch(color: THREE.ColorRepresentation, x: number, y: number, z: number, r: number, wide: number, thick: number, from: number, to: number, steps = 9): this {
    const n = this.far ? Math.max(3, Math.round(steps * 0.5)) : steps, s = new THREE.Shape();
    for (let i = 0; i <= n; i++) { const a = from + ((to - from) * i) / n; s[i ? "lineTo" : "moveTo"](Math.cos(a) * (r + thick), Math.sin(a) * (r + thick)); }
    for (let i = n; i >= 0; i--) { const a = from + ((to - from) * i) / n; s.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    s.closePath();
    return this.add(new THREE.ExtrudeGeometry(s, { depth: wide, bevelEnabled: !this.far, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1, curveSegments: 1 }).translate(0, 0, -wide / 2), color, [x, y, z]);
  }
  /** A round bar through points. */
  pipe(color: THREE.ColorRepresentation, points: At[], r: number, sides = 8, steps = points.length * 3): this { return this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), this.far ? Math.max(3, steps >> 1) : steps, r, this.far ? 4 : sides), color); }
  hoop(color: THREE.ColorRepresentation, x: number, y: number, z: number, r: number, thick: number, turn: At = [0, 0, 0], sides = 20, arc = Math.PI * 2): this { return this.add(new THREE.TorusGeometry(r, thick, this.far ? 4 : 7, this.far ? sides >> 1 : sides, arc), color, [x, y, z], turn); }
  /** `low` and `high`: between these heights it goes from dark to light, because under a truck there is no light. */
  override make(low = 0.2, high = 1.5): THREE.BufferGeometry {
    const g = super.make(), n = g.getAttribute("position").count, stuff = new Float32Array(n * 4), at = g.getAttribute("position"), nor = g.getAttribute("normal"), rgb = g.getAttribute("color");
    let i = 0;
    for (const [count, s] of this.from) for (const end = i + count; i < end; i++) { stuff.set(s, i * 4); const k = s[2] ? 1 : (0.6 + 0.4 * Math.min(1, Math.max(0, (at.getY(i) - low) / (high - low)))) * (nor.getY(i) < -0.4 ? 0.6 : 1); rgb.setXYZ(i, rgb.getX(i) * k, rgb.getY(i) * k, rgb.getZ(i) * k); }
    g.setAttribute("stuff", new THREE.BufferAttribute(stuff, 4)); this.from = [];
    const all = mergeVertices(g, 1e-3); g.dispose();
    return all;
  }
}

const toys = new Map<string, THREE.Material>();
/** The material of a Model: lacquer in the colour of its owner, chrome, rubber, glass and lamps, all in one draw call. Shared, so never dispose of it. */
export function toy(o: THREE.MeshStandardMaterialParameters = {}): THREE.Material {
  const key = JSON.stringify(o), was = toys.get(key); if (was) return was;
  const m = rim(solid({ vertexColors: true, roughness: 1, metalness: 1, ...o }), 0.5), before = m.onBeforeCompile, name = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r);
    s.uniforms.toyAir = airLight;
    const VARY = "varying vec4 vStuff; varying vec3 vOwn, vTrim; varying vec4 vLit; varying float vBack;", put = (code: string, chunk: string, add: string) => code.replace(`#include <${chunk}>`, `#include <${chunk}>\n{ ${add} }`);
    s.vertexShader = put(s.vertexShader.replace("void main() {", `attribute vec4 stuff; attribute vec3 own, trim; attribute vec4 lit; attribute float back; ${VARY}\nvoid main() {`), "begin_vertex", "vStuff = stuff; vOwn = own; vTrim = trim; vLit = lit; vBack = back;");
    let f = s.fragmentShader.replace("void main() {", `${VARY} uniform vec3 toyAir;\nvoid main() {`);
    f = put(f, "color_fragment", "float ch = vStuff.w; if (ch > .5 && ch < 1.5) diffuseColor.rgb *= vOwn; else if (ch > 6.5) diffuseColor.rgb *= vTrim;");
    f = put(f, "roughnessmap_fragment", "roughnessFactor = vStuff.x;"); f = put(f, "metalnessmap_fragment", "metalnessFactor = vStuff.y;");
    f = put(f, "emissivemap_fragment", "float ch = vStuff.w, on = ch < 1.5 ? 1. : ch < 2.5 ? vLit.w : ch < 3.5 ? vLit.x : ch < 4.5 ? vLit.y : ch < 5.5 ? vLit.z : ch < 6.5 ? vBack : 1.; totalEmissiveRadiance += diffuseColor.rgb * vStuff.z * on;");
    // The soft window of a photographer, in everything that shines.
    if (!software) f = f.replace("#include <opaque_fragment>", "if (vStuff.x < .3) { float w_ = dot(reflect(-normalize(vViewPosition), normal), normalize(vec3(-.42, .72, .55))); outgoingLight += toyAir * (smoothstep(.8, .97, w_) * .16 + smoothstep(.955, .975, w_) * .26); }\n#include <opaque_fragment>");
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => name + "toy";
  toys.set(key, m);
  return m;
}

const WHITE = new THREE.Color("#ffffff"), C1 = new THREE.Color(), C2 = new THREE.Color();
/** How the lamps burn: brakes, blinker left, blinker right, headlamps, and going backwards. */
export type Lit = readonly [brake: number, left: number, right: number, head: number, back: number];
const DARK_: Lit = [0.35, 0, 0, 0.6, 0];
/** Many of the same Model in two draw calls: the ones close by, and far away a simple copy, which also makes the shadows. Put as many as you like, and end, every frame. */
export class Fleet {
  /** Where the camera is, and from how far the simple copy is enough. Set once per picture. */
  static readonly eye = new THREE.Vector3(); static far = 46;
  readonly meshes: THREE.InstancedMesh[] = [];
  private n = [0, 0]; private far: number;
  constructor(build: (m: Model) => void, max: number, o: { shadow?: boolean; far?: number; look?: THREE.MeshStandardMaterialParameters; low?: number; high?: number } = {}) {
    this.far = o.far ?? 1;
    const shapes = [false, true].map((far) => { const m = new Model(far); build(m); return m.make(o.low, o.high); }), [fine, rough] = shapes, look = toy(o.look);
    // Close by the simple copy is only for the shadow, so both are in one geometry.
    const both = mergeGeometries([fine, rough])!, count = fine.index!.count, all = both.index!.count; both.setDrawRange(0, count); fine.dispose();
    [both, rough].forEach((g, i) => {
      for (const [k, size] of [["own", 3], ["trim", 3], ["lit", 4], ["back", 1]] as const) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(max * size), size).setUsage(THREE.DynamicDrawUsage));
      const m = new THREE.InstancedMesh(g, look, max); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; m.visible = false; m.receiveShadow = true; m.castShadow = (o.shadow ?? true) && i === 0;
      if (!i) { m.onBeforeShadow = () => both.setDrawRange(count, all - count); m.onAfterShadow = () => both.setDrawRange(0, count); }
      this.meshes.push(m);
    });
  }
  put(m: THREE.Matrix4, own: THREE.ColorRepresentation = WHITE, lit: Lit = DARK_, trim: THREE.ColorRepresentation = WHITE): void {
    const e = m.elements, i = Math.hypot(e[12] - Fleet.eye.x, e[13] - Fleet.eye.y, e[14] - Fleet.eye.z) > Fleet.far * this.far ? 1 : 0, mesh = this.meshes[i], n = this.n[i], g = mesh.geometry;
    if (n >= mesh.instanceMatrix.count) return;
    mesh.setMatrixAt(n, m); C1.set(own); C2.set(trim);
    (g.getAttribute("own") as THREE.BufferAttribute).setXYZ(n, C1.r, C1.g, C1.b); (g.getAttribute("trim") as THREE.BufferAttribute).setXYZ(n, C2.r, C2.g, C2.b);
    (g.getAttribute("lit") as THREE.BufferAttribute).setXYZW(n, lit[0], lit[1], lit[2], lit[3]); (g.getAttribute("back") as THREE.BufferAttribute).setX(n, lit[4]);
    this.n[i]++;
  }
  end(): void {
    this.meshes.forEach((m, i) => { const n = this.n[i]; m.count = n; m.visible = n > 0; if (n) { m.instanceMatrix.needsUpdate = true; for (const k of ["own", "trim", "lit", "back"]) m.geometry.getAttribute(k).needsUpdate = true; } this.n[i] = 0; });
  }
  dispose(): void { for (const m of this.meshes) { m.removeFromParent(); m.geometry.dispose(); m.dispose(); } }
}
