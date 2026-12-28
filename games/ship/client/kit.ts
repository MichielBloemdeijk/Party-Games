import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { software, solid } from "../../../core/client/device.ts";
import { FAB, SIDEWAYS, dress, kindOf, type Fab } from "./craft.ts";

// Small shapes that everything on a ship is made of. Models are built from many of them and then melted together, so a phone has little to draw.
// In Three.js y is up: game (x, y, z) is (x, z, y) here. Models look towards +z, which is forwards.

type V = [number, number, number];
export type Spec = THREE.MeshStandardMaterialParameters;
export const mat = (color: THREE.ColorRepresentation, o: Spec = {}) => dress(new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.05, ...o }));
/** The same, for something that is made of felt, cardboard, wood and so on. */
export const fab = (color: THREE.ColorRepresentation, kind: Fab, o: Spec = {}) => { const m = mat(color, { ...(kind === "metal" ? { metalness: 0.7, roughness: 0.35 } : kind === "china" ? { roughness: 0.15 } : {}), ...o }); m.userData.fab = FAB[kind]; return m; };
/** A lamp is hot in the middle and warmer to the edge, so that a globe looks round and not like a flat disc. */
const lit = <T extends THREE.Material>(m: T): T => {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 glN, glV;").replace("#include <project_vertex>", "#include <project_vertex>\nglN = normalMatrix * normal; glV = -mvPosition.xyz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 glN, glV;").replace("#include <opaque_fragment>", "{ float q = abs(dot(glN, glV)) / (length(glN) * length(glV) + 1e-6); outgoingLight = mix(outgoingLight * mix(vec3(.5), vec3(.8), diffuseColor.rgb / max(max(diffuseColor.r, diffuseColor.g), diffuseColor.b)), outgoingLight * 1.15 + .25 * q, smoothstep(.1, .95, q)); }\n#include <opaque_fragment>");
  };
  m.customProgramCacheKey = () => "lit"; return m;
};
export const glow = (color: THREE.ColorRepresentation, k = 1.6) => lit(new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k) }));
export const clear = (color: THREE.ColorRepresentation, opacity: number, o: THREE.MeshBasicMaterialParameters = {}) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, ...o });
export function mesh(geo: THREE.BufferGeometry, m: THREE.Material | string, at: V = [0, 0, 0], turn: V = [0, 0, 0], size: V | number = 1): THREE.Mesh {
  const o = new THREE.Mesh(geo, typeof m === "string" ? mat(m) : m);
  o.position.set(...at);
  o.rotation.set(...turn);
  if (typeof size === "number") o.scale.setScalar(size); else o.scale.set(...size);
  o.castShadow = o.receiveShadow = !(o.material as THREE.Material).transparent;
  return o;
}
/** Tiny boxes get sharp edges, because nobody sees the difference. */
export const box = (x: number, y: number, z: number, r = 0.04): THREE.BufferGeometry => (r < 0.021 || Math.min(x, y, z) < 0.05 ? new THREE.BoxGeometry(x, y, z) : new RoundedBoxGeometry(x, y, z, fine.k < 1 || (Math.min(r, x, y, z) < 0.03 && Math.max(x, y, z) < 1) ? 1 : 2, Math.min(r, x / 2.01, y / 2.01, z / 2.01)));
/** How round everything is: 1 is as asked. Lower on a phone, and for ships that are far away. */
export const fine = { k: matchMedia("(pointer: coarse)").matches ? 0.6 : 1 };
/** Builds something with less detail. */
export function roughly<T>(k: number, make: () => T): T { const old = fine.k; fine.k = Math.min(old, k); try { return make(); } finally { fine.k = old; } }
const sides = (n: number) => (n < 9 ? n : Math.max(8, Math.round(n * fine.k)));
export const cyl = (top: number, bottom: number, h: number, n = 20) => new THREE.CylinderGeometry(top, bottom, h, sides(n));
export const ball = (r: number, d = 24) => new THREE.SphereGeometry(r, sides(d), Math.max(5, Math.round(sides(d) * 0.7)));
export const rock = (r: number, d = 1) => new THREE.IcosahedronGeometry(r, d);
export const cone = (r: number, h: number, n = 16) => new THREE.ConeGeometry(r, h, sides(n));
export const ring = (r: number, w: number, n = 40, around = 8) => new THREE.TorusGeometry(r, w, fine.k < 0.5 ? 5 : fine.k < 1 ? 6 : around, sides(n));
export const group = (...o: THREE.Object3D[]) => { const g = new THREE.Group(); if (o.length) g.add(...o); return g; };
/** The same "random" numbers every time. */
export function random(seed = 1): () => number {
  let a = seed * 7919;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** Text on a board, in as many lines as you give. */
export function sign(w: number, h: number, lines: string[], ink = "#1b1f2e", paper = "#fff4d6"): THREE.Mesh {
  const c = document.createElement("canvas"), g = c.getContext("2d")!, W = (c.width = Math.round(w * 200)), H = (c.height = Math.round(h * 200));
  g.fillStyle = paper;
  g.beginPath(); g.roundRect(0, 0, W, H, H * 0.12); g.fill();
  let s = (H * 0.8) / lines.length;
  Object.assign(g, { textAlign: "center", textBaseline: "middle", fillStyle: ink });
  const font = () => { g.font = `800 ${s}px system-ui, sans-serif`; };
  for (font(); lines.some((l) => g.measureText(l).width > W * 0.88); font()) s *= 0.94;
  lines.forEach((l, i) => g.fillText(l, W / 2, H / 2 + (i - (lines.length - 1) / 2) * s * 1.12));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true }));
}

// ---------------------------------------------------------------- melting

/** Surfaces that are not a fabric, by the list MATERIALS in pieces.ts. */
const LOOKS: Record<string, Spec> = {
  pane: { color: "#cfeaff", roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide },
  4: { roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.38, depthWrite: false },
};
/** The other materials that people can choose are fabrics. */
const CHOSEN: Record<string, Fab> = { 1: "plain", 2: "china", 3: "metal", 6: "wood", 7: "felt", 8: "card", 9: "cloth", 10: "rubber", 11: "stone", 12: "shag" };
const shared = new Map<string, THREE.Material>();
/** Materials take their colour from the points of a shape, so the whole game needs only a handful. */
export function material(look: string, side: THREE.Side = THREE.FrontSide): THREE.Material {
  const own = LOOKS[look] ? look : look === "glow" || look === "5" ? "glow" : "craft", key = `${own}${side}`;
  let m = shared.get(key);
  if (!m) {
    m = own === "glow" ? lit(new THREE.MeshBasicMaterial({ vertexColors: true, side })) : dress(solid({ vertexColors: own !== "pane", side, roughness: 0.6, metalness: 0, ...LOOKS[own] }), own === "craft");
    m.userData.keep = true;
    shared.set(key, m);
  }
  return m;
}
/** What something is made of, when nobody said so: brown is wood, and the rest shows in how it shines. */
function guess(k: THREE.MeshStandardMaterial, c: THREE.Color): number {
  if (k.userData.fab !== undefined) return k.userData.fab as number;
  c.getHSL(hsl);
  if (k.metalness > 0.3) return FAB.metal;
  if (hsl.h > 0.045 && hsl.h < 0.105 && hsl.s > 0.25 && hsl.s < 0.75 && hsl.l > 0.03 && hsl.l < 0.45) return FAB.wood;
  if (k.roughness < 0.3) return FAB.china;
  if (hsl.l < 0.045) return FAB.rubber;
  return k.roughness > 0.95 ? FAB.felt : FAB.plain;
}
const hsl = { h: 0, s: 0, l: 0 };
export interface Melted { geo: THREE.BufferGeometry; mat: THREE.Material }
export const grey = (c: THREE.Color) => 0.3 + 0.7 * (c.r * 0.3 + c.g * 0.59 + c.b * 0.11);
/** Melts everything in `g` that never moves on its own and takes it out. See-through things and pictures stay. */
export function melt(g: THREE.Object3D, o: { look?: number | string; tint?: string } = {}): Melted[] {
  g.updateMatrixWorld(true);
  const inv = g.matrixWorld.clone().invert(), sets = new Map<string, THREE.BufferGeometry[]>(), gone: THREE.Mesh[] = [], tint = o.tint ? new THREE.Color(o.tint) : null, col = new THREE.Color(), m4 = new THREE.Matrix4();
  g.traverse((q) => {
    const m = q as THREE.Mesh, k = m.material as THREE.MeshStandardMaterial;
    if (!m.isMesh || k.transparent || k.map || (m as THREE.InstancedMesh).isInstancedMesh) return;
    for (let a: THREE.Object3D | null = m; a && a !== g; a = a.parent) if (!a.visible) { gone.push(m); return; }
    gone.push(m);
    const a = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    for (const n of Object.keys(a.attributes)) if (n !== "position" && n !== "normal" && !(n === "color" && k.vertexColors) && n !== "craft") a.deleteAttribute(n);
    m4.multiplyMatrices(inv, m.matrixWorld);
    a.applyMatrix4(m4);
    if (k.flatShading || !a.attributes.normal) a.computeVertexNormals();
    const light = (k as THREE.Material as THREE.MeshBasicMaterial).isMeshBasicMaterial, n = a.attributes.position.count, c = new Float32Array(n * 3), own = k.vertexColors ? a.attributes.color as THREE.BufferAttribute | undefined : undefined;
    const old = a.attributes.craft as THREE.BufferAttribute | undefined, craft = new Float32Array(n * 4), P = a.attributes.position, all = CHOSEN[String(o.look)];
    let kind = 0;
    // Wood grows along the longest side of a board, so its lines run that way.
    let way = 1;
    if (!old) { m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox!.getSize(new THREE.Vector3()).multiply(m.scale); way = b.x > b.y && b.x > b.z ? 0 : b.z > b.y ? 2 : 1; }
    // A model has a colour for every point, with its shadows in it.
    for (let i = 0; i < n; i++) {
      if (own || !i) {
        col.copy(k.color); if (own) col.multiply(new THREE.Color().fromBufferAttribute(own, i));
        // One triangle is of one thing.
        if (i % 3 === 0) kind = all ? FAB[all] : old ? kindOf(old.getW(i)) : light ? 0 : guess(k, col);
        if (tint && !light) { const l = grey(col); col.copy(tint).multiplyScalar(l); }
      }
      col.toArray(c, i * 3);
      if (old) { craft[i * 4] = old.getX(i); craft[i * 4 + 1] = old.getY(i); craft[i * 4 + 2] = old.getZ(i); } else { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), w = kind === FAB.wood || kind === FAB.painted || kind === FAB.metal ? way : 1; craft[i * 4] = w ? x : y; craft[i * 4 + 1] = w === 1 ? y : w ? z : x; craft[i * 4 + 2] = w === 2 ? y : z; }
      craft[i * 4 + 3] = kind;
    }
    // From which side the pattern lies on each triangle. The graphics card can't choose that well: on a slope of 45 degrees it would choose anew for every pixel.
    for (let i = 0; i + 2 < n; i += 3) {
      const q = i * 4, ux = craft[q + 4] - craft[q], uy = craft[q + 5] - craft[q + 1], uz = craft[q + 6] - craft[q + 2], vx = craft[q + 8] - craft[q], vy = craft[q + 9] - craft[q + 1], vz = craft[q + 10] - craft[q + 2];
      const ax = Math.abs(uy * vz - uz * vy), ay = Math.abs(uz * vx - ux * vz) * 1.03, az = Math.abs(ux * vy - uy * vx) * 1.06, side = ax > ay && ax > az ? 0 : ay > az ? 1 : 2;
      for (const k of [3, 7, 11]) craft[q + k] = kindOf(craft[q + k]) + side * SIDEWAYS;
    }
    a.setAttribute("color", new THREE.BufferAttribute(c, 3));
    a.setAttribute("craft", new THREE.BufferAttribute(craft, 4));
    const key = `${light ? "glow" : LOOKS[String(o.look)] || o.look === 5 || o.look === "5" ? o.look : "craft"}|${k.side}`;
    if (!sets.has(key)) sets.set(key, []);
    sets.get(key)!.push(a);
  });
  for (const m of gone) { m.removeFromParent(); if (!m.geometry.userData.keep) m.geometry.dispose(); }
  return [...sets].map(([key, list]) => {
    const [look, side] = key.split("|"), geo = mergeGeometries(list)!;
    for (const a of list) a.dispose();
    return { geo, mat: material(look, Number(side) as THREE.Side) };
  });
}
export const solidMesh = ({ geo, mat }: Melted): THREE.Mesh => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = !mat.transparent; if (mat.transparent) m.renderOrder = 3; return m; };
/** Melts a group in place. */
export function fuse(g: THREE.Object3D): THREE.Mesh[] {
  const list = melt(g).map(solidMesh);
  if (list.length) g.add(...list);
  return list;
}
/** Lets everything in here throw shadows, or nothing. What never did still does not. */
export function shadows(o: THREE.Object3D, on: boolean): void {
  if (o.userData.shades === on) return;
  o.userData.shades = on;
  o.traverse((q) => { if (!(q as THREE.Mesh).isMesh) return; q.userData.casts ??= q.castShadow; q.castShadow = on && (q.userData.casts as boolean); });
}
/** The same shape with fewer triangles: points closer together than `cell` metres become one, and triangles that are nothing after that go. */
export function coarse(g: THREE.BufferGeometry, cell: number): THREE.BufferGeometry {
  const P = g.attributes.position, ix = g.index, n = ix ? ix.count : P.count, at = new Map<number, number>(), keep: number[] = [], to: number[] = [], W = 1 << 17;
  const spot = (i: number): number => { const k = (Math.round(P.getX(i) / cell) + W / 2) * W * W + (Math.round(P.getY(i) / cell) + W / 2) * W + Math.round(P.getZ(i) / cell) + W / 2; let r = at.get(k); if (r === undefined) at.set(k, (r = i)); return r; };
  for (let i = 0; i + 2 < n; i += 3) { const a = ix ? ix.getX(i) : i, b = ix ? ix.getX(i + 1) : i + 1, c = ix ? ix.getX(i + 2) : i + 2, x = spot(a), y = spot(b), z = spot(c); if (x !== y && y !== z && x !== z) { keep.push(a, b, c); to.push(x, y, z); } }
  const out = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes) as [string, THREE.BufferAttribute][]) { const s = a.itemSize, from = name === "position" ? to : keep, v = new (a.array.constructor as Float32ArrayConstructor)(keep.length * s); for (let i = 0; i < from.length; i++) for (let j = 0; j < s; j++) v[i * s + j] = a.array[from[i] * s + j]; out.setAttribute(name, new THREE.BufferAttribute(v, s, a.normalized)); }
  return out;
}
/** From how far away, and how big a detail you still see there. */
export type Levels = readonly (readonly [number, number])[];
export const SPACE: Levels = [[17, 0.07], [30, 0.17], [60, 0.4], [110, 0.9]], FLEET: Levels = [[-1, 0.02], [16, 0.045], [34, 0.1], [70, 0.3]];
/** For what stands on a planet: trees keep their stems. */
export const STEMS: Levels = [[30, 0.04], [70, 0.09]];
/** The shape with everything on it, whatever is drawn now. */
export const full = (m: THREE.Mesh): THREE.BufferGeometry => (m.userData.levels as { full: THREE.BufferGeometry } | undefined)?.full ?? m.geometry;
interface Level { full: THREE.BufferGeometry; made: Map<number, THREE.BufferGeometry>; cell: number }
export function unlevel(m: THREE.Mesh): void { const l = m.userData.levels as Level | undefined; if (l) { for (const g of l.made.values()) g.dispose(); m.geometry = l.full; delete m.userData.levels; } }
const count = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;
/** Gives a shape in the distance fewer triangles, and all of them when you come close. Returns true when it had to make one, so that the rest can wait. */
export function level(m: THREE.Mesh, far: number, table: Levels): boolean {
  const l = (m.userData.levels ??= { full: m.geometry, made: new Map(), cell: 0 }) as Level;
  if (l.full.userData.keep || (l.full.userData.many ??= count(l.full)) < 700) return false;
  let cell = 0; for (const [d, c] of table) if (far > (c <= l.cell ? d * 0.92 : d)) cell = c;
  if (cell === l.cell) return false;
  const fresh = cell > 0 && !l.made.has(cell);
  if (fresh) l.made.set(cell, coarse(l.full, cell));
  l.cell = cell; m.geometry = cell ? l.made.get(cell)! : l.full;
  return fresh;
}
/** Frees the shapes of something that is not needed any more. Shapes that others still use are marked with `keep`. */
export function free(o: THREE.Object3D): void {
  o.removeFromParent();
  o.traverse((q) => {
    const m = q as THREE.Mesh; unlevel(m);
    if (!m.geometry || m.geometry.userData.keep) return;
    m.geometry.dispose();
    const k = m.material as THREE.MeshBasicMaterial;
    if (k.map && !k.map.userData.keep) k.map.dispose();
    if (!k.userData.keep) k.dispose?.();
  });
}

/** The fire of an engine. Something moves it, so it is not melted. */
/** The clock of every fire. */
export const FIRE = { value: 0 };
/** Fire that licks and tears, from the origin backwards. */
export function flame(colors = ["#ff7a1a", "#ffd166", "#ffffff"]): THREE.Group {
  const g = new THREE.LatheGeometry([[0, 0], [0.12, 0.02], [0.23, 0.16], [0.27, 0.36], [0.24, 0.62], [0.16, 0.95], [0.08, 1.25], [0, 1.5]].map(([x, y]) => new THREE.Vector2(x, y)), 18), [a, b, c] = colors.map((q) => new THREE.Color(q));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: FIRE, a: { value: a }, b: { value: b }, c: { value: c } },
    vertexShader: "uniform float t; varying vec3 p, n, v; varying float s; void main() { p = position; s = dot(modelMatrix[3].xyz, vec3(3.1, 1.7, 2.3)); float h = position.y / 1.5; vec3 q = position; q.x += sin(t * 9. + s + h * 5.) * .07 * h * h; q.z += cos(t * 7.6 + s * 2. + h * 4.) * .07 * h * h; q.y *= .9 + .12 * sin(t * 13. + s); vec4 w = modelViewMatrix * vec4(q, 1.); n = normalMatrix * normal; v = -w.xyz; gl_Position = projectionMatrix * w; }",
    fragmentShader: `uniform float t; uniform vec3 a, b, c; varying vec3 p, n, v; varying float s; float h1(vec2 q) { return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); } float ns(vec2 q) { vec2 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + 1.), f.x), f.y); }
      void main() { float h = p.y / 1.5, face = abs(dot(normalize(n), normalize(v))), an = atan(p.z, p.x) * 1.6; float k = ns(vec2(an + s, h * 4. - t * 3.4)) * .6 + ns(vec2(an * 2. - s, h * 8. - t * 5.)) * .4;
        float heat = (1.15 - h * 1.1) * face + (k - .5) * .9; float l = smoothstep(.16, .5, heat); vec3 q = mix(a, b, smoothstep(.35, .75, heat)); q = mix(q, c, smoothstep(.85, 1.25, heat)); gl_FragColor = vec4(q * l * .8 * smoothstep(0., .06, h), 1.); }`,
  }));
  m.rotation.x = -Math.PI / 2; m.raycast = () => {};
  return group(m);
}

// ---------------------------------------------------------------- the parts

const steel = () => mat("#c9d1dd", { metalness: 0.5, roughness: 0.35 }), dark = () => mat("#2b3145", { metalness: 0.3, roughness: 0.5 });
const wood = () => mat("#c58b52", { roughness: 0.85 }), white = () => mat("#f7f9ff", { roughness: 0.25 });
/** Every part fills one square of 1 by 1 and stands on y = 0. Engines push towards +z, so their flame is at -z. `c` is the colour of the owner. */
export const MODELS: Record<string, (c?: string) => THREE.Group> = {
  bathtub: (c = "#4cc9f0") => {
    const g = group(
      mesh(
        new THREE.LatheGeometry(
          [
            [0, 0],
            [0.3, 0],
            [0.42, 0.1],
            [0.5, 0.46],
            [0.54, 0.5],
            [0.5, 0.54],
            [0.44, 0.48],
            [0.36, 0.14],
            [0, 0.1],
          ].map(([x, y]) => new THREE.Vector2(x, y)),
          28,
        ),
        mat("#f7f9ff", { roughness: 0.2, side: THREE.DoubleSide }),
        [0, 0.08, 0],
        [0, 0, 0],
        [0.86, 1, 1.05],
      ),
      mesh(cyl(0.43, 0.4, 0.03, 28), mat("#6fd0ff", { roughness: 0.1 }), [0, 0.44, 0], [0, 0, 0], [0.86, 1, 1.05]),
      mesh(box(0.92, 0.07, 1.1, 0.03), c, [0, 0.27, 0], [0, 0, 0], [0.98, 1, 0.98]),
    );
    g.children[2].visible = false;
    for (const s of [-1, 1]) for (const z of [-1, 1]) g.add(mesh(ball(0.07, 10), mat("#ffd166", { metalness: 0.7, roughness: 0.25 }), [s * 0.27, 0.05, z * 0.32]));
    g.add(mesh(cyl(0.03, 0.03, 0.2, 8), steel(), [0, 0.68, 0.5]), mesh(cyl(0.03, 0.03, 0.18, 8), steel(), [0, 0.77, 0.42], [Math.PI / 2, 0, 0]));
    for (const [x, z, r] of [
      [0.15, 0.2, 0.09],
      [-0.12, 0.28, 0.07],
      [0.02, 0.34, 0.1],
      [-0.2, 0.1, 0.06],
    ])
      g.add(mesh(ball(r, 10), white(), [x, 0.47, z]));
    g.add(mesh(ring(0.42, 0.045), c, [0, 0.3, 0], [Math.PI / 2, 0, 0], [0.96, 1.16, 1]));
    return g;
  },
  chair: (c = "#4cc9f0") => {
    const m = mat(c, { roughness: 0.5 }),
      f = white(),
      g = group(mesh(box(0.7, 0.07, 0.66), m, [0, 0.42, 0]));
    for (let i = 0; i < 5; i++) g.add(mesh(box(0.1, 0.72, 0.05), i % 2 ? f : m, [-0.28 + i * 0.14, 0.8, -0.36], [-0.22, 0, 0]));
    for (const s of [-1, 1]) g.add(mesh(box(0.08, 0.06, 0.6), f, [s * 0.39, 0.66, 0.02]), mesh(box(0.06, 0.66, 0.06), f, [s * 0.36, 0.33, 0.28]), mesh(box(0.06, 0.5, 0.06), f, [s * 0.36, 0.25, -0.3]));
    return g;
  },
  rocket: (c = "#4cc9f0") => {
    const g = group(
      mesh(cyl(0.26, 0.3, 0.72, 18), white(), [0, 0.36, 0.02], [Math.PI / 2, 0, 0]),
      mesh(cone(0.26, 0.36, 18), c, [0, 0.36, 0.56], [Math.PI / 2, 0, 0]),
      mesh(cyl(0.31, 0.31, 0.12, 18), c, [0, 0.36, -0.12], [Math.PI / 2, 0, 0]),
      mesh(cyl(0.2, 0.3, 0.2, 18), dark(), [0, 0.36, -0.44], [-Math.PI / 2, 0, 0]),
    );
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      g.add(mesh(box(0.05, 0.3, 0.34, 0.02), c, [Math.sin(a) * 0.36, 0.36 + Math.cos(a) * 0.36, -0.3], [0, 0, -a]));
    }
    return g;
  },
  fan: (c = "#4cc9f0") => {
    const g = group(mesh(cyl(0.3, 0.34, 0.09, 24), c, [0, 0.05, 0]), mesh(cyl(0.05, 0.05, 0.42, 10), steel(), [0, 0.28, 0]), mesh(cyl(0.12, 0.12, 0.24, 14), c, [0, 0.56, 0.06], [Math.PI / 2, 0, 0]));
    for (const [r, z] of [
      [0.38, -0.16],
      [0.38, -0.04],
      [0.25, -0.18],
      [0.12, -0.19],
    ])
      g.add(mesh(ring(r, 0.014, 36), steel(), [0, 0.56, z]));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.add(mesh(cyl(0.008, 0.008, 0.38, 5), steel(), [Math.cos(a) * 0.19, 0.56 + Math.sin(a) * 0.19, -0.18], [0, 0, a + Math.PI / 2]));
    }
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      g.add(mesh(ball(0.15, 12), white(), [Math.cos(a) * 0.17, 0.56 + Math.sin(a) * 0.17, -0.1], [0, 0, a], [1.15, 0.7, 0.12]));
    }
    return g;
  },
  plank: (_c = "") => {
    const g = new THREE.Group();
    for (let i = 0; i < 3; i++) g.add(mesh(box(0.29, 0.1, 1, 0.02), mat(["#c58b52", "#b67a43", "#d29a60"][i], { roughness: 0.9 }), [-0.32 + i * 0.32, 0.2, 0]));
    for (const z of [-0.3, 0.3]) {
      g.add(mesh(box(0.96, 0.08, 0.13, 0.02), wood(), [0, 0.12, z]));
      for (const x of [-0.32, 0, 0.32]) g.add(mesh(ball(0.025, 8), dark(), [x, 0.255, z]));
    }
    return g;
  },
  crate: (_c = "") => {
    const g = group(mesh(box(0.86, 0.09, 0.86), "#1f8a4c", [0, 0.06, 0])),
      m = mat("#25a35a", { roughness: 0.5 });
    for (const s of [-1, 1]) for (const y of [0.2, 0.44]) g.add(mesh(box(0.88, 0.13, 0.06, 0.02), m, [0, y, s * 0.42]), mesh(box(0.06, 0.13, 0.88, 0.02), m, [s * 0.42, y, 0]));
    for (const x of [-1, 1]) for (const z of [-1, 1]) g.add(mesh(box(0.08, 0.46, 0.08, 0.02), m, [x * 0.41, 0.28, z * 0.41]));
    for (let i = 0; i < 9; i++) {
      const x = ((i % 3) - 1) * 0.25,
        z = (Math.floor(i / 3) - 1) * 0.25;
      g.add(
        mesh(cyl(0.09, 0.09, 0.36, 10), mat("#7a4a1e", { roughness: 0.15 }), [x, 0.28, z]),
        mesh(cyl(0.035, 0.08, 0.2, 10), mat("#7a4a1e", { roughness: 0.15 }), [x, 0.55, z]),
        mesh(cyl(0.045, 0.045, 0.04, 10), mat("#ffd166", { metalness: 0.6 }), [x, 0.66, z]),
      );
    }
    return g;
  },
  toilet: (c = "#4cc9f0") =>
    group(
      mesh(cyl(0.2, 0.26, 0.34, 18), white(), [0, 0.17, 0.02], [0, 0, 0], [0.9, 1, 1.15]),
      mesh(cyl(0.34, 0.2, 0.2, 22), white(), [0, 0.42, 0.08], [0, 0, 0], [0.92, 1, 1.2]),
      mesh(ring(0.28, 0.06, 30), c, [0, 0.54, 0.08], [Math.PI / 2, 0, 0], [0.92, 1.2, 0.7]),
      mesh(cyl(0.24, 0.24, 0.02, 20), mat("#6fd0ff", { roughness: 0.1 }), [0, 0.5, 0.08], [0, 0, 0], [0.9, 1, 1.2]),
      mesh(box(0.7, 0.52, 0.24, 0.06), white(), [0, 0.72, -0.36]),
      mesh(box(0.76, 0.07, 0.3, 0.03), white(), [0, 1.0, -0.36]),
      mesh(cyl(0.29, 0.29, 0.05, 22), c, [0, 0.82, -0.19], [Math.PI / 2 - 0.15, 0, 0], [0.92, 1, 1.15]),
      mesh(cyl(0.05, 0.05, 0.05, 12), mat("#ffd166", { metalness: 0.7, roughness: 0.2 }), [0, 1.05, -0.36]),
    ),
  trampoline: (c = "#4cc9f0") => {
    const g = group(mesh(ring(0.44, 0.055, 36), c, [0, 0.32, 0], [Math.PI / 2, 0, 0]), mesh(cyl(0.36, 0.36, 0.03, 30), "#20263a", [0, 0.32, 0]));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.add(mesh(box(0.1, 0.03, 0.03, 0.01), white(), [Math.cos(a) * 0.4, 0.33, Math.sin(a) * 0.4], [0, -a, 0]));
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.78;
      g.add(mesh(cyl(0.035, 0.035, 0.32, 8), steel(), [Math.cos(a) * 0.42, 0.16, Math.sin(a) * 0.42]));
    }
    return g;
  },
  anchor: (_c = "") => {
    const m = mat("#566078", { metalness: 0.6, roughness: 0.4 }),
      g = group(
        mesh(cyl(0.06, 0.07, 0.86, 10), m, [0, 0.6, 0]),
        mesh(ring(0.12, 0.045, 20), m, [0, 1.12, 0]),
        mesh(cyl(0.05, 0.05, 0.52, 10), m, [0, 0.9, 0], [0, 0, Math.PI / 2]),
        mesh(new THREE.TorusGeometry(0.4, 0.07, 10, 26, Math.PI), m, [0, 0.52, 0], [0, 0, Math.PI]),
      );
    for (const s of [-1, 1]) g.add(mesh(cone(0.13, 0.24, 8), m, [s * 0.41, 0.6, 0], [0, 0, s * -0.3]));
    return g;
  },
  plunger: (c = "#4cc9f0") =>
    group(
      mesh(box(0.42, 0.3, 0.42), c, [0, 0.16, -0.1]),
      mesh(cyl(0.13, 0.13, 0.62, 16), dark(), [0, 0.42, 0.02], [Math.PI / 2, 0, 0]),
      mesh(cyl(0.035, 0.035, 0.5, 8), wood(), [0, 0.42, 0.44], [Math.PI / 2, 0, 0]),
      mesh(cyl(0.2, 0.09, 0.2, 18), "#e2433f", [0, 0.42, 0.74], [Math.PI / 2, 0, 0]),
      mesh(ring(0.15, 0.035, 18), wood(), [0.24, 0.3, -0.12], [0, Math.PI / 2, 0]),
    ),
  balloon: (c = "#4cc9f0") =>
    group(
      mesh(ball(0.42, 26), mat(c, { roughness: 0.12 }), [0, 1.3, 0], [0, 0, 0], [1, 1.16, 1]),
      mesh(cone(0.07, 0.1, 10), c, [0, 0.8, 0]),
      mesh(cyl(0.012, 0.012, 0.66, 6), "#ffffff", [0, 0.44, 0]),
      mesh(box(0.3, 0.12, 0.3), wood(), [0, 0.08, 0]),
    ),
  shed: (c = "#4cc9f0") => {
    const g = new THREE.Group();
    for (let i = 0; i < 5; i++)
      for (const s of [-1, 1])
        g.add(
          mesh(box(0.17, 0.72, 0.05, 0.01), mat(i % 2 ? "#b67a43" : "#c58b52"), [-0.35 + i * 0.175, 0.38, s * 0.4]),
          mesh(box(0.05, 0.72, 0.17, 0.01), mat(i % 2 ? "#b67a43" : "#c58b52"), [s * 0.43, 0.38, -0.33 + i * 0.165]),
        );
    for (const s of [-1, 1]) g.add(mesh(box(0.66, 0.06, 1.0, 0.02), c, [s * 0.26, 0.93, 0], [0, 0, -s * 0.65]));
    g.add(mesh(box(0.36, 0.56, 0.05, 0.01), "#f1e3c4", [0.2, 0.32, 0.56], [0, -0.9, 0]), mesh(box(0.32, 0.52, 0.02, 0.01), "#22283a", [0, 0.32, 0.43]));
    return g;
  },
  disco: (c = "#4cc9f0") => {
    const g = group(
      mesh(cyl(0.3, 0.36, 0.14, 20), dark(), [0, 0.08, 0]),
      mesh(cyl(0.03, 0.03, 0.4, 8), steel(), [0, 0.3, 0]),
      mesh(rock(0.38, 3), mat("#e6edff", { metalness: 0.95, roughness: 0.1, flatShading: true }), [0, 0.8, 0]),
    );
    [c, "#ff5fa2", "#ffd166"].forEach((k, i) => g.add(mesh(ball(0.07, 10), glow(k, 1.8), [Math.cos(i * 2.1) * 0.27, 0.18, Math.sin(i * 2.1) * 0.27])));
    return g;
  },
  sheep: (_c = "") => {
    const w = mat("#fbf7ee", { roughness: 1 }),
      d = mat("#3a3440"),
      g = new THREE.Group();
    for (const [x, y, z, r] of [
      [0, 0.5, 0, 0.32],
      [0.17, 0.56, 0.12, 0.2],
      [-0.17, 0.56, 0.12, 0.2],
      [0.17, 0.54, -0.18, 0.21],
      [-0.17, 0.54, -0.18, 0.21],
      [0, 0.7, 0, 0.23],
      [0, 0.6, -0.3, 0.17],
    ])
      g.add(mesh(rock(r, 2), w, [x, y, z]));
    g.add(mesh(ball(0.17, 16), d, [0, 0.66, 0.4], [0.3, 0, 0], [0.85, 0.9, 1.25]), mesh(rock(0.13, 1), w, [0, 0.84, 0.32]));
    for (const s of [-1, 1])
      g.add(mesh(ball(0.07, 10), d, [s * 0.2, 0.72, 0.34], [0, 0, s * -0.5], [1.5, 0.6, 0.8]), mesh(ball(0.05, 10), "#ffffff", [s * 0.08, 0.73, 0.54]), mesh(ball(0.024, 8), "#10142a", [s * 0.08, 0.73, 0.585]));
    for (const x of [-0.15, 0.15]) for (const z of [-0.2, 0.18]) g.add(mesh(cyl(0.045, 0.045, 0.28, 8), d, [x, 0.14, z]));
    return g;
  },
  blower: (c = "#4cc9f0") =>
    group(
      mesh(box(0.46, 0.44, 0.48, 0.1), c, [0, 0.32, -0.2]),
      mesh(cyl(0.17, 0.17, 0.05, 16), dark(), [0.24, 0.32, -0.2], [0, 0, Math.PI / 2]),
      mesh(cyl(0.09, 0.15, 0.72, 16), dark(), [0, 0.32, 0.32], [Math.PI / 2, 0, 0]),
      mesh(box(0.1, 0.07, 0.4, 0.03), dark(), [0, 0.66, -0.2]),
      mesh(box(0.08, 0.16, 0.07, 0.02), dark(), [0, 0.58, -0.04]),
      mesh(box(0.08, 0.16, 0.07, 0.02), dark(), [0, 0.58, -0.36]),
    ),
  // Rare parts, only from a box. Each weighs and pushes the same as a normal part.
  fishtank: (c = "#4cc9f0") => {
    const w = (op: number, col: string) => new THREE.MeshStandardMaterial({ color: col, transparent: true, opacity: op, roughness: 0.05, depthWrite: false, side: THREE.DoubleSide }),
      g = group(
        mesh(cyl(0.3, 0.36, 0.1, 24), c, [0, 0.05, 0]),
        mesh(cyl(0.34, 0.3, 0.08, 22), "#f2d9a0", [0, 0.18, 0]),
        mesh(new THREE.SphereGeometry(0.47, 28, 18, 0, Math.PI * 2, 0.75, 2.1), w(0.22, "#e9f8ff"), [0, 0.5, 0]),
        mesh(cyl(0.45, 0.3, 0.42, 26), w(0.45, "#3fb6f0"), [0, 0.42, 0]),
        mesh(ring(0.33, 0.035, 32), "#f4f7ff", [0, 0.85, 0], [Math.PI / 2, 0, 0]),
      );
    for (const [x, y, z, r] of [
      [0.24, 0.44, 0.16, 0.5],
      [-0.24, 0.54, -0.1, 3.4],
    ])
      g.add(mesh(ball(0.075, 14), "#ff8a2b", [x, y, z], [0, r, 0], [1.4, 1, 0.7]), mesh(cone(0.06, 0.1, 8), "#ff8a2b", [x - Math.cos(r) * 0.13, y, z + Math.sin(r) * 0.13], [0, r, -Math.PI / 2]));
    g.add(mesh(cone(0.05, 0.24, 7), "#4fbf6a", [0.12, 0.34, -0.2]), mesh(cone(0.04, 0.18, 7), "#3aa557", [-0.1, 0.32, 0.22]));
    return g;
  },
  bottle: (c = "#4cc9f0") => {
    const d = mat("#5a2413", { roughness: 0.12 }),
      g = group(
        mesh(cyl(0.29, 0.29, 0.52, 22), d, [0, 0.36, 0.2], [Math.PI / 2, 0, 0]),
        mesh(ball(0.29, 20), d, [0, 0.36, 0.46], [0, 0, 0], [1, 1, 0.45]),
        mesh(cyl(0.29, 0.1, 0.3, 22), d, [0, 0.36, -0.2], [Math.PI / 2, 0, 0]),
        mesh(cyl(0.1, 0.1, 0.12, 16), d, [0, 0.36, -0.4], [Math.PI / 2, 0, 0]),
        mesh(cyl(0.125, 0.125, 0.04, 16), "#ffffff", [0, 0.36, -0.36], [Math.PI / 2, 0, 0]),
        mesh(cyl(0.3, 0.3, 0.3, 24), c, [0, 0.36, 0.2], [Math.PI / 2, 0, 0]),
        mesh(cyl(0.303, 0.303, 0.07, 24), "#ffffff", [0, 0.36, 0.2], [Math.PI / 2, 0, 0]),
      );
    for (const s of [-1, 1]) g.add(mesh(box(0.08, 0.14, 0.5, 0.02), wood(), [s * 0.22, 0.07, 0.15]));
    return g;
  },
  piano: (c = "#4cc9f0") => {
    const w = mat("#6b3f24", { roughness: 0.35 }),
      g = group(
        mesh(box(0.96, 0.78, 0.3, 0.03), w, [0, 0.42, -0.24]),
        mesh(box(1.0, 0.06, 0.36, 0.02), mat("#7d4c2d", { roughness: 0.3 }), [0, 0.84, -0.24]),
        mesh(box(0.96, 0.1, 0.26, 0.02), w, [0, 0.4, 0.02]),
        mesh(box(0.4, 0.2, 0.02, 0.01), c, [0, 0.66, -0.08], [-0.15, 0, 0]),
      );
    for (let i = 0; i < 8; i++) g.add(mesh(box(0.1, 0.03, 0.2, 0.008), "#ffffff", [-0.385 + i * 0.11, 0.465, 0.03]));
    for (const i of [0, 1, 3, 4, 5]) g.add(mesh(box(0.05, 0.035, 0.12, 0.008), "#1b1f2e", [-0.33 + i * 0.11, 0.49, -0.01]));
    for (const s of [-1, 1]) g.add(mesh(box(0.07, 0.36, 0.07, 0.015), w, [s * 0.43, 0.18, 0.1]));
    g.add(mesh(cyl(0.16, 0.16, 0.06, 18), c, [0, 0.3, 0.36]), mesh(cyl(0.03, 0.05, 0.28, 8), dark(), [0, 0.14, 0.36]));
    return g;
  },
  coop: (c = "#4cc9f0") => {
    const g = group(mesh(box(0.74, 0.46, 0.6, 0.03), "#d29a60", [0, 0.46, -0.1]));
    for (const s of [-1, 1]) {
      g.add(mesh(box(0.54, 0.05, 0.76, 0.02), c, [s * 0.2, 0.82, -0.1], [0, 0, -s * 0.62]));
      for (const z of [-0.34, 0.14]) g.add(mesh(box(0.07, 0.26, 0.07), wood(), [s * 0.31, 0.13, z]));
    }
    g.add(
      mesh(cyl(0.13, 0.13, 0.03, 18), "#22283a", [0, 0.48, 0.2], [Math.PI / 2, 0, 0]),
      mesh(box(0.22, 0.03, 0.42, 0.01), wood(), [0, 0.16, 0.34], [0.72, 0, 0]),
      mesh(ball(0.15, 16), "#fbf7ee", [0, 1.12, -0.08], [0, 0, 0], [0.85, 0.9, 1.15]),
      mesh(ball(0.085, 12), "#fbf7ee", [0, 1.28, 0.06]),
      mesh(cone(0.03, 0.07, 8), "#ff9f2b", [0, 1.27, 0.16], [Math.PI / 2, 0, 0]),
      mesh(box(0.03, 0.07, 0.1, 0.012), "#e2433f", [0, 1.37, 0.05]),
      mesh(cone(0.09, 0.2, 8), "#fbf7ee", [0, 1.2, -0.25], [-0.9, 0, 0]),
    );
    return g;
  },
  phonebox: (c = "#4cc9f0") => {
    const g = group(mesh(box(1.02, 0.12, 0.92, 0.03), c, [0, 0.06, 0]), mesh(box(1.08, 0.2, 0.98, 0.05), c, [0, 2.2, 0]), mesh(box(0.8, 0.14, 0.7, 0.05), c, [0, 2.36, 0]), mesh(box(0.7, 0.13, 0.02), glow("#fff4d6", 1.1), [0, 2.2, 0.5]));
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.add(mesh(box(0.1, 2.05, 0.1, 0.02), c, [x * 0.45, 1.1, z * 0.4]));
    for (const y of [0.55, 1.05, 1.55]) { g.add(mesh(box(0.84, 0.035, 0.03), c, [0, y, -0.41])); for (const x of [-1, 1]) g.add(mesh(box(0.03, 0.035, 0.74), c, [x * 0.46, y, 0])); }
    g.add(
      mesh(box(0.4, 0.5, 0.14, 0.03), "#2b3145", [0, 1.3, -0.3]), mesh(box(0.1, 0.34, 0.1, 0.04), "#1b1f2e", [-0.13, 1.32, -0.19]),
      mesh(cyl(0.09, 0.09, 0.03, 18), "#f4f1e8", [0.08, 1.34, -0.22], [Math.PI / 2, 0, 0]), mesh(cyl(0.035, 0.035, 0.035, 12), "#ffd166", [0.08, 1.34, -0.21], [Math.PI / 2, 0, 0]),
      mesh(new THREE.PlaneGeometry(0.8, 1.9), clear("#bfe6ff", 0.22, { side: THREE.DoubleSide }), [0, 1.1, -0.42]),
      ...[-1, 1].map((x) => mesh(new THREE.PlaneGeometry(0.72, 1.9), clear("#bfe6ff", 0.22, { side: THREE.DoubleSide }), [x * 0.47, 1.1, 0], [0, Math.PI / 2, 0])),
    );
    return g;
  },
  booth: (c = "#4cc9f0") => {
    const g = group(
      mesh(box(1.6, 0.1, 0.9, 0.03), "#2b3145", [0, 0.05, 0]), mesh(box(1.6, 0.34, 0.9, 0.05), c, [0, 2.02, 0]), mesh(box(1.6, 1.9, 0.08, 0.02), "#f4f1e8", [0, 1, -0.4]),
      mesh(box(0.55, 1.9, 0.9, 0.03), "#f4f1e8", [-0.52, 1, 0]), mesh(box(0.08, 1.9, 0.9, 0.02), "#f4f1e8", [0.76, 1, 0]),
      mesh(cyl(0.18, 0.18, 0.05, 20), "#2b3145", [0.3, 0.6, -0.05]), mesh(cyl(0.04, 0.04, 0.5, 10), "#8f9bb3", [0.3, 0.33, -0.05]),
      mesh(cyl(0.11, 0.13, 0.08, 20), "#1b1f2e", [-0.55, 1.42, 0.47], [Math.PI / 2, 0, 0]), mesh(cyl(0.07, 0.07, 0.02, 18), glow("#8fd6ff", 0.9), [-0.55, 1.42, 0.515], [Math.PI / 2, 0, 0]),
      mesh(box(0.3, 0.12, 0.04, 0.02), "#1b1f2e", [-0.55, 0.85, 0.45]), mesh(box(0.2, 0.26, 0.012), "#fffaf0", [-0.55, 0.72, 0.48], [0.18, 0, 0.06]),
    );
    // A curtain, half open.
    for (let i = 0; i < 6; i++) g.add(mesh(cyl(0.05, 0.055, 1.15, 10), i % 2 ? "#ff6b6b" : "#e2433f", [-0.2 + i * 0.085, 1.28, 0.38]));
    const s = sign(1.3, 0.26, ["PHOTOS. BAD ONES."], "#fff", "#2b3145"); s.position.set(0, 2.02, 0.456); g.add(s);
    return g;
  },
  cannon: (c = "#4cc9f0") => {
    const tube = group(
      mesh(cyl(0.44, 0.36, 1.7, 28), c, [0, 0.45, 0]), mesh(ring(0.44, 0.07, 30), "#ffd166", [0, 1.3, 0], [Math.PI / 2, 0, 0]), mesh(cyl(0.38, 0.38, 0.03, 28), "#141726", [0, 1.31, 0]),
      mesh(ring(0.41, 0.045, 30), "#f4f1e8", [0, 0.55, 0], [Math.PI / 2, 0, 0]), mesh(ring(0.38, 0.045, 30), "#f4f1e8", [0, -0.05, 0], [Math.PI / 2, 0, 0]), mesh(ball(0.36, 24), c, [0, -0.4, 0]), mesh(ball(0.1, 14), "#ffd166", [0, -0.78, 0]),
    );
    tube.position.set(0, 0.78, -0.1); tube.rotation.x = 0.85;
    const g = group(tube, mesh(box(0.9, 0.16, 1.3, 0.03), wood(), [0, 0.34, -0.15]));
    for (const x of [-1, 1]) {
      g.add(mesh(ring(0.42, 0.06, 28), "#a8733f", [x * 0.56, 0.48, 0], [0, Math.PI / 2, 0]), mesh(cyl(0.09, 0.09, 0.14, 14), "#ffd166", [x * 0.56, 0.48, 0], [0, 0, Math.PI / 2]));
      for (let i = 0; i < 4; i++) g.add(mesh(box(0.05, 0.8, 0.07), "#a8733f", [x * 0.56, 0.48, 0], [(i * Math.PI) / 4, 0, 0]));
    }
    return g;
  },
  gnome: (c = "#4cc9f0") => group(
    mesh(cyl(0.13, 0.19, 0.3, 18), c, [0, 0.21, 0]), mesh(ring(0.155, 0.022, 22), "#2b3145", [0, 0.2, 0], [Math.PI / 2, 0, 0]), mesh(box(0.06, 0.05, 0.02), "#ffd166", [0, 0.2, 0.17]),
    ...[-1, 1].flatMap((x) => [mesh(ball(0.075, 12), "#5b3a24", [x * 0.09, 0.045, 0.05], [0, 0, 0], [1, 0.65, 1.5]), mesh(ball(0.055, 12), "#f2c49b", [x * 0.19, 0.22, 0.05]), mesh(cyl(0.045, 0.05, 0.17, 10), c, [x * 0.165, 0.29, 0.02], [0, 0, x * 0.5]), mesh(ball(0.017, 8), "#1b1f2e", [x * 0.05, 0.47, 0.115])]),
    mesh(ball(0.13, 18), "#f2c49b", [0, 0.44, 0]), mesh(ball(0.035, 10), "#e88f78", [0, 0.44, 0.135]),
    mesh(cone(0.13, 0.3, 14), "#fbf7ee", [0, 0.31, 0.09], [Math.PI - 0.25, 0, 0], [1, 1, 0.55]), mesh(ball(0.05, 10), "#fbf7ee", [-0.04, 0.405, 0.125], [0, 0, 0.4], [1.3, 0.55, 0.7]), mesh(ball(0.05, 10), "#fbf7ee", [0.04, 0.405, 0.125], [0, 0, -0.4], [1.3, 0.55, 0.7]),
    mesh(cone(0.15, 0.42, 18), "#e2433f", [0, 0.72, -0.02], [-0.1, 0, 0]),
  ),
  washer: (c = "#4cc9f0") => group(
    mesh(box(0.86, 0.92, 0.8, 0.05), "#f7f9ff", [0, 0.48, 0]), mesh(box(0.86, 0.14, 0.03, 0.01), c, [0, 0.85, 0.4]), mesh(cyl(0.045, 0.045, 0.05, 14), "#2b3145", [0.3, 0.85, 0.42], [Math.PI / 2, 0, 0]), mesh(box(0.2, 0.06, 0.02), glow("#80ed99", 0.9), [-0.25, 0.85, 0.42]),
    mesh(ring(0.27, 0.05, 30), "#c9d1dd", [0, 0.43, 0.41]), mesh(cyl(0.25, 0.25, 0.02, 28), "#23304a", [0, 0.43, 0.405], [Math.PI / 2, 0, 0]),
  ),
  copier: (c = "#4cc9f0") => group(
    mesh(box(1, 0.62, 0.66, 0.04), "#e8ecf4", [0, 0.36, 0]), mesh(box(1.04, 0.16, 0.7, 0.03), c, [0, 0.74, 0]), mesh(box(0.8, 0.02, 0.5, 0.005), "#173042", [-0.04, 0.83, 0]), mesh(box(0.8, 0.05, 0.52, 0.02), "#f7f9ff", [-0.04, 1.06, -0.3], [1.25, 0, 0]),
    mesh(box(0.34, 0.03, 0.4, 0.01), "#8f9bb3", [0.62, 0.42, 0], [0, 0, 0.2]), mesh(box(0.26, 0.012, 0.34), "#ffffff", [0.62, 0.445, 0], [0, 0, 0.2]), mesh(box(0.14, 0.03, 0.14, 0.01), glow("#80ed99", 0.8), [0.42, 0.83, 0.12]), ...[-1, 1].map((x) => mesh(box(0.36, 0.03, 0.02), "#a9b4c6", [x * 0.2, 0.3, 0.335])),
  ),
};

/** Soft glows around lamps, all of them in one drawing. */
export function halos(list: readonly { at: [number, number, number]; size: number; color: THREE.ColorRepresentation }[], strong = 1): THREE.Points {
  const g = new THREE.BufferGeometry(), c = new THREE.Color();
  g.setAttribute("position", new THREE.Float32BufferAttribute(list.flatMap((l) => l.at), 3)); g.setAttribute("size", new THREE.Float32BufferAttribute(list.map((l) => l.size), 1));
  g.setAttribute("tint", new THREE.Float32BufferAttribute(list.flatMap((l) => { c.set(l.color); return [c.r, c.g, c.b]; }), 3));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: strong * (software ? 0.5 : 1) }, high: { value: 720 } },
    vertexShader: "attribute float size; attribute vec3 tint; uniform float high; varying vec3 c; void main() { c = tint; vec4 p = modelViewMatrix * vec4(position, 1.); p.xyz *= 1. - min(.5, .16 / max(.2, length(p.xyz))); gl_Position = projectionMatrix * p; gl_PointSize = min(high * .6, size * high * .5 * projectionMatrix[1][1] / gl_Position.w); }",
    fragmentShader: "uniform float k; varying vec3 c; void main() { float d = length(gl_PointCoord - .5) * 2.; if (d > 1.) discard; float a = 1. - d; gl_FragColor = vec4(c * k * (a * a * a * .55 + smoothstep(.3, .0, d) * .5), 1.);\n#include <colorspace_fragment>\n}" });
  const o = new THREE.Points(g, m), size = new THREE.Vector2(); o.raycast = () => {}; o.renderOrder = 6;
  o.onBeforeRender = (r) => { const t = r.getRenderTarget(); m.uniforms.high.value = t ? t.height : r.getDrawingBufferSize(size).y; };
  return o;
}
/** A soft round dot, for points. */
export function dot(): THREE.Texture { const c = document.createElement("canvas"), g = c.getContext("2d")!; c.width = c.height = 32; const q = g.createRadialGradient(16, 16, 0, 16, 16, 16); q.addColorStop(0, "#fff"); q.addColorStop(0.35, "#ffffffd0"); q.addColorStop(1, "#fff0"); g.fillStyle = q; g.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); }
/** Smoke leaves holes in the alpha of the canvas, and the page behind it would shine through. This closes them, after drawing. */
export function seal(r: THREE.WebGLRenderer): void {
  const gl = r.getContext(); r.setRenderTarget(null);
  gl.colorMask(false, false, false, true); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.colorMask(true, true, true, true); r.state.buffers.color.reset();
}
