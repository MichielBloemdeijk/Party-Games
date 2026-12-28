import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { software, solid } from "../../../core/client/device.ts";
import { noiseUniform, patch } from "../../../core/client/shade.ts";
import { bevel } from "../../../core/client/surface.ts";
import { lit, sinks } from "./glow.ts";

/** Simple shapes of size 1, shared by everything on screen. */
export const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  ball: new THREE.SphereGeometry(1, 20, 14),
  low: new THREE.IcosahedronGeometry(1, 1),
  tube: new THREE.CylinderGeometry(1, 1, 1, 20),
  cone: new THREE.ConeGeometry(1, 1, 18),
  cup: new THREE.CylinderGeometry(1, 0.6, 1, 18),
  ring: new THREE.TorusGeometry(1, 0.14, 8, 32).rotateX(Math.PI / 2),
  thin: new THREE.TorusGeometry(1, 0.05, 6, 36).rotateX(Math.PI / 2),
  flat: new THREE.RingGeometry(0.82, 1, 40).rotateX(-Math.PI / 2),
  spot: new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2),
  half: new THREE.SphereGeometry(1, 20, 9, 0, Math.PI * 2, 0, Math.PI / 2),
};
/** The same shapes with fewer corners, for knobs, candles and other small things. */
const FEW = new Map<THREE.BufferGeometry, THREE.BufferGeometry>([[G.ball, new THREE.SphereGeometry(1, 10, 7)], [G.tube, new THREE.CylinderGeometry(1, 1, 1, 9)], [G.ring, new THREE.TorusGeometry(1, 0.14, 5, 18).rotateX(Math.PI / 2)], [G.thin, new THREE.TorusGeometry(1, 0.05, 4, 22).rotateX(Math.PI / 2)], [G.cone, new THREE.ConeGeometry(1, 1, 9)], [G.half, new THREE.SphereGeometry(1, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2)]]);
/** And for things that you hardly see at all. */
const DOTS = new Map<THREE.BufferGeometry, THREE.BufferGeometry>([[G.ball, new THREE.SphereGeometry(1, 6, 4)], [G.tube, new THREE.CylinderGeometry(1, 1, 1, 6)], [G.cone, new THREE.ConeGeometry(1, 1, 6)], [G.half, new THREE.SphereGeometry(1, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2)]]);
/** Phones show everything small, so everything there is made of fewer points. */
export const phone = matchMedia("(pointer: coarse)").matches && Math.min(innerWidth, innerHeight) < 600;
const soft_ = new Map<string, THREE.BufferGeometry>();
/** A box with round edges, for upholstery, cars and other friendly things. In its real size, so do not scale it. */
export function soft(w: number, h: number, d: number, r = 0.08, n = phone || Math.max(w, h, d) < 0.6 ? 1 : 2): THREE.BufferGeometry {
  const key = [w, h, d, r, n].map((v) => v.toFixed(3)).join();
  let g = soft_.get(key);
  if (!g) {
    const round = new RoundedBoxGeometry(w, h, d, n, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
    g = round.index ? round : grid(round, 2 * n + 1);
    soft_.set(key, g);
  }
  return g;
}

/** RoundedBoxGeometry expands a BoxGeometry into separate triangles. Restore the original grid
 * so adjacent triangles share vertices, keeping each face's own normals and UVs. */
function grid(round: RoundedBoxGeometry, segments: number): THREE.BufferGeometry {
  const { width, height, depth } = round.parameters;
  const box = new THREE.BoxGeometry(width, height, depth, segments, segments, segments), index = box.index!;
  if (index.count !== round.attributes.position.count) return round;
  for (const name of ["position", "normal", "uv"]) {
    const to = box.attributes[name] as THREE.BufferAttribute, from = round.attributes[name] as THREE.BufferAttribute;
    for (let i = 0; i < index.count; i++) to.copyAt(index.getX(i), from, i);
  }
  return box;
}

const lathes = new Map<string, THREE.BufferGeometry>();
/** A turned shape, such as a vase or a table leg: pairs of radius and height, from the bottom to the top. */
export function turned(points: [number, number][], sides = 20): THREE.BufferGeometry {
  // Small ones need fewer sides.
  let wide = 0; for (const [r] of points) wide = Math.max(wide, r);
  sides = Math.max(6, Math.round(Math.min(sides, 7 + wide * 40) * (phone ? 0.62 : 1)));
  const key = points.join("|") + sides;
  let g = lathes.get(key);
  if (!g) lathes.set(key, (g = new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), sides)));
  return g;
}

/** What something is made of. It becomes part of the points of a shape, so that everything in a room is one draw call. */
export interface Stuff { color: string; glow: number; rough: number; metal: number; clear: number }
const stuffs = new Map<string, THREE.Material>();
/** A coloured material. `clear` is how much you see of see-through things. */
export function mat(color: string, o: { glow?: number; rough?: number; metal?: number; clear?: number } = {}): THREE.Material {
  const key = color + JSON.stringify(o);
  let m = stuffs.get(key);
  if (!m) { m = new THREE.Material(); m.userData.stuff = { color, glow: o.glow ?? 0, rough: o.rough ?? 0.6, metal: o.metal ?? 0, clear: o.clear ?? 0 } satisfies Stuff; stuffs.set(key, m); }
  return m;
}
/** The materials behind `mat`: one for solid things, one for glass. `hung` ones sink into the floor together with the wall they are on. */
const made = new Map<string, THREE.Material>();
export function clay(glass = false, hung = false, bright = false): THREE.Material {
  const key = `${glass}${hung}${bright}`;
  let m = made.get(key);
  if (m) return m;
  m = solid({ color: software ? "#c4bfcf" : "#ffffff", vertexColors: true, roughness: 1, metalness: 1, ...(glass ? { transparent: true, opacity: 0.45, depthWrite: false } : {}) });
  if (software) { made.set(key, m); return m; }
  patch(m, {
    key: `clay${glass}`, uniforms: { noise: noiseUniform }, attributes: "attribute vec3 stuff; attribute float edge;", head: "varying vec3 vStuff, vOwn; varying float vWorn; uniform sampler2D noise;",
    vertex: "vStuff = stuff; vOwn = position; vWorn = edge;",
    // Nothing is one flat colour: some wear in patches, and lighter edges.
    color: `vec4 n = texture2D(noise, vOwn.xy * .31 + vOwn.zz * .17), k = texture2D(noise, vOwn.zx * 1.3 + vOwn.y); diffuseColor.rgb *= (.9 + .17 * n.r) * (.965 + .07 * k.b); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.35 + .03, vWorn * (.35 + .5 * n.g) * (1. - vStuff.z));`,
    rough: "roughnessFactor = clamp(vStuff.x + (texture2D(noise, vOwn.xz * .7 + vOwn.y).g - .5) * .16, .05, 1.);", normal: "metalnessFactor = vStuff.y;",
    light: "totalEmissiveRadiance += diffuseColor.rgb * vStuff.z;",
  });
  if (hung) sinks(m);
  lit(m, { glow: "vStuff.z", lift: bright ? 0.38 : 0 });
  made.set(key, m);
  return m;
}
/** A see-through colour without light on it, for rings and marks on the floor. */
export const paint = (color: string, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });

type Size = number | [number, number, number];
/** Puts a shape somewhere: x to the right, y up, z to the viewer. */
export function put(to: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, s: Size = 1, turn: [number, number, number] = [0, 0, 0]): THREE.Mesh {
  // Boxes get slanted edges in their real size, because those catch the light.
  if (geo === G.box && typeof s !== "number" && !software && Math.max(...s) > (phone ? 0.3 : 0.12)) { geo = bevel(s[0], s[1], s[2], Math.min(0.03, Math.min(...s) * 0.22)); s = 1; }
  // Flat and thin things count for the size that you see.
  const [mid, most] = typeof s === "number" ? [s, s] : ((v) => [v[1], v[2]])([...s].sort((p, q) => p - q)), wide = geo === G.tube || geo === G.cone ? (typeof s === "number" ? s : Math.max(s[0], s[2])) : Math.min(most, mid * 1.4);
  const k = (geo === G.tube || geo === G.cone ? 1 : geo === G.ball || geo === G.half ? 2 : 5) * (phone ? 2.4 : 1);
  if (wide < 0.022 * k && DOTS.has(geo)) geo = DOTS.get(geo)!; else if (wide < 0.085 * k) geo = FEW.get(geo) ?? geo;
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set(x, y, z);
  mesh.rotation.set(...turn);
  if (typeof s === "number") mesh.scale.setScalar(s); else mesh.scale.set(...s);
  to.add(mesh);
  return mesh;
}
interface Part { mesh: THREE.Mesh; stuff: Stuff; cell?: [number, number] }

/** Write straight into the finished buffers. A room can have thousands of little shapes. */
function combine(parts: Part[], vertices: number, inverse: THREE.Matrix4, hung: boolean): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const attribute = (name: string, size: number) => {
    const a = new THREE.BufferAttribute(new Float32Array(vertices * size), size);
    geo.setAttribute(name, a);
    return a;
  };
  const position = attribute("position", 3), normal = attribute("normal", 3), tint = attribute("color", 3);
  const stuff = attribute("stuff", 3), edge = attribute("edge", 1), cell = hung ? attribute("cell", 2) : null;
  const count = parts.reduce((n, { mesh }) => n + (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count), 0);
  const index = vertices > 65535 ? new Uint32Array(count) : new Uint16Array(count);
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  const m = new THREE.Matrix4(), normals = new THREE.Matrix3(), v = new THREE.Vector3(), color = new THREE.Color();
  let base = 0, next = 0;
  for (const part of parts) {
    const { mesh, stuff: s } = part, from = mesh.geometry, a = from.attributes, n = a.position.count;
    m.multiplyMatrices(inverse, mesh.matrixWorld);
    normals.getNormalMatrix(m);
    color.set(s.color);
    if (a.edge) edge.array.set(a.edge.array, base);
    for (let i = 0; i < n; i++) {
      const k = base + i;
      v.fromBufferAttribute(a.position, i).applyMatrix4(m).toArray(position.array, 3 * k);
      v.fromBufferAttribute(a.normal, i).applyNormalMatrix(normals).toArray(normal.array, 3 * k);
      tint.setXYZ(k, color.r, color.g, color.b);
      stuff.setXYZ(k, s.rough, s.metal, s.glow);
      if (cell) cell.setXY(k, part.cell?.[0] ?? -1, part.cell?.[1] ?? -1);
    }
    const start = next;
    if (from.index) for (let i = 0; i < from.index.count; i++) index[next++] = base + from.index.getX(i);
    else for (let i = 0; i < n; i++) index[next++] = base + i;
    // A mirrored shape would be inside out.
    if (m.determinant() < 0) for (let i = start; i < next; i += 3) { const t = index[i]; index[i] = index[i + 1]; index[i + 1] = t; }
    base += n;
  }
  return geo;
}
let depth: THREE.MeshDepthMaterial | null = null;
/** A wall that went down has no shadow any more. */
export const sunkShadow = () => (depth ??= sinks(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })));
/** Turns a group of many shapes into one shape, and one more for its glass. What is in there with another material stays as it is. */
export function still(g: THREE.Group, o: { shadow?: boolean; hung?: boolean; bright?: boolean } = {}): THREE.Group {
  g.updateWorldMatrix(true, true);
  const where: [string, number, number, number][] = [], filled = [0, 0];
  const inverse = g.matrixWorld.clone().invert(), parts: Part[][] = [[], []], free: THREE.BufferGeometry[] = [];
  g.traverse((x) => {
    if (!(x instanceof THREE.Mesh)) return;
    const stuff = (x.material as THREE.Material).userData?.stuff as Stuff | undefined;
    if (!stuff) return;
    const layer = stuff.clear ? 1 : 0, n = x.geometry.attributes.position.count;
    const part: Part = { mesh: x, stuff };
    if (o.hung) for (let q: THREE.Object3D | null = x; q; q = q.parent) if (q.userData.cell) { part.cell = q.userData.cell; break; }
    for (let q: THREE.Object3D | null = x; q && q !== g; q = q.parent) if (q.userData.tag) { where.push([q.userData.tag as string, layer, filled[layer], n]); break; }
    filled[layer] += n; parts[layer].push(part);
  });
  const out: (THREE.BufferGeometry | null)[] = [null, null];
  parts.forEach((list, glass) => {
    if (!list.length) return;
    const geo = combine(list, filled[glass], inverse, !!o.hung), mesh = new THREE.Mesh(geo, clay(!!glass, o.hung, o.bright));
    for (const p of list) p.mesh.removeFromParent();
    geo.computeBoundingSphere();
    mesh.castShadow = !glass && o.shadow !== false; mesh.receiveShadow = true; mesh.layers.enable(1);
    if (o.hung && !glass && !software) mesh.customDepthMaterial = sunkShadow();
    g.add(mesh); free.push(geo); out[glass] = geo;
  });
  /** Takes everything with this `tag` out again, without making the shape anew. */
  g.userData.lose = (tag: string) => { for (const [t, layer, from, n] of where) if (t === tag) { const at = out[layer]!.attributes.position as THREE.BufferAttribute; for (let i = from; i < from + n; i++) at.setXYZ(i, 0, -50, 0); at.addUpdateRange(from * 3, n * 3); at.needsUpdate = true; } };
  g.userData.free = () => { for (const f of free) f.dispose(); };
  return g;
}
/** Takes something out of the picture and gives its memory back. */
export function drop(o: THREE.Object3D): void {
  o.removeFromParent();
  const all: THREE.Object3D[] = [];
  o.traverse((x) => { if (x.userData.free) all.push(x); });
  for (const x of all) (x.userData.free as () => void)();
}
export const shade = (c: string, by: number) => `#${new THREE.Color(c).offsetHSL(0, 0, by).getHexString()}`;
export const mix = (a: string, b: string, k: number) => `#${new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString()}`;

const signs = new Map<string, THREE.SpriteMaterial>();
/** A short text that always faces the camera, such as a question mark above a guard. */
export function sign(text: string, tint = "#ffffff"): THREE.SpriteMaterial {
  const key = text + tint;
  let m = signs.get(key);
  if (!m) {
    const c = document.createElement("canvas"), g = (c.width = c.height = 128, c.getContext("2d")!);
    g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round"; g.font = `900 104px ${getComputedStyle(document.documentElement).getPropertyValue("--title") || "system-ui, sans-serif"}`;
    g.lineWidth = 26; g.strokeStyle = "#0b1030"; g.strokeText(text, 64, 68);
    g.fillStyle = tint; g.fillText(text, 64, 68);
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    signs.set(key, (m = new THREE.SpriteMaterial({ map, depthTest: false, transparent: true, toneMapped: false })));
  }
  return m;
}
/** The same number for the same spot, to make things look different from each other. */
export const some = (n: number): number => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
