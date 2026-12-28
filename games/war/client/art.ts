import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { solid } from "../../../core/client/device.ts";
import { fuse } from "../../../core/client/fuse.ts";
import { Planet, type World } from "../../../core/client/planet.ts";
import type { Building } from "../map.ts";
import type { Unit } from "../finale.ts";
import { homeModel, planetModel } from "./models.ts";

/** The simple shapes of the map, for until the models are here (see models.ts), and everything that is only light. Shapes and materials are shared, so never dispose of them. */
export const clock = { value: 0 };
const mats = new Map<string, THREE.Material>();
const mat = (c: string, o: THREE.MeshStandardMaterialParameters = {}): THREE.Material => { const k = c + JSON.stringify(o); let m = mats.get(k); if (!m) mats.set(k, (m = solid({ color: c, roughness: 0.7, ...o }))); return m; };
const glow = (c: string, k = 1.3): THREE.Material => { const id = `g${c}${k}`; let m = mats.get(id); if (!m) mats.set(id, (m = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) }))); return m; };
const shapes = new Map<string, THREE.BufferGeometry>();
const shape = (key: string, make: () => THREE.BufferGeometry) => { let g = shapes.get(key); if (!g) shapes.set(key, (g = make())); return g; };
const box = (x: number, y: number, z: number) => shape(`b${x},${y},${z}`, () => new THREE.BoxGeometry(x, y, z));
const cyl = (a: number, b: number, h: number, n = 12) => shape(`c${a},${b},${h},${n}`, () => new THREE.CylinderGeometry(a, b, h, n));
const ring = (r: number, w: number, n = 48) => shape(`r${r},${w},${n}`, () => new THREE.TorusGeometry(r, w, 8, n));
const ball = (r: number, n = 12) => shape(`s${r},${n}`, () => new THREE.SphereGeometry(r, n, Math.ceil(n * 0.7)));
const FLAT: [number, number, number] = [Math.PI / 2, 0, 0];
function part(g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, turn: [number, number, number] = [0, 0, 0]): THREE.Mesh {
  const mesh = new THREE.Mesh(g, m);
  mesh.position.set(x, y, z); mesh.rotation.set(...turn);
  return mesh;
}
const random = (seed: number) => { let s = seed * 7919 + 13; return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; };
const grey = (c: string, on: boolean) => (on ? `#${new THREE.Color(c).lerp(new THREE.Color("#6d7a96"), 0.85).getHexString()}` : c);

export const R = 1.35;
export interface Look { seed: number; owner: string; grey: boolean; gold: boolean; world: World; building: Building; level: number; wonder: number; laws: number; shield: boolean; dark: boolean }

/** Where the light on the map comes from. */
export const SUN = new THREE.Vector3(-8, 16, 12);
/** What a planet looks like says what it gives. Without resources any planet can be anything. */
const LOOKS: Record<string, readonly World[]> = { energy: ["desert", "lava", "gas"], minerals: ["rock", "toxic", "ice"], science: ["green", "ocean"], "": ["green", "desert", "ocean", "toxic", "gas", "ice", "lava", "rock"] };
export const worldOf = (kind: string, i: number): World => LOOKS[kind][(i * 5 + (i >> 2)) % LOOKS[kind].length];
/** The planet itself, under everything that stands on it. */
export function makeGlobe(o: Look): Planet {
  const p = new Planet(o.world, R * 0.985, o.seed + 1, SUN);
  p.mat.uniforms.shine.value = 0.12;
  p.mat.uniforms.dim.value = o.grey ? 0.85 : o.dark ? 0.7 : 0;
  if (o.gold) for (const [k, c] of [["a", "#7a4a08"], ["b", "#d99a1c"], ["c", "#ffcf45"], ["d", "#fff0b0"]]) (p.mat.uniforms[k].value as THREE.Color).set(c);
  if (o.world === "gas") p.ring(1.18, 1.32, "#e8c9a0", 0.3);
  return p;
}

/** A toy planet, with a hoop and a flag of its owner and everything that was built on it. */
export function makePlanet(o: Look): { obj: THREE.Group; free: () => void } {
  const real = planetModel(o);
  if (real) return real;
  const g = new THREE.Group(), r = R, off = o.grey || o.dark;
  if (o.owner) {
    const c = grey(o.owner, off);
    g.add(part(ring(r * 1.38, r * 0.065), glow(c, off ? 0.8 : 1.2), 0, 0, 0, FLAT), part(cyl(0.05, 0.05, r * 0.95, 6), mat("#e9eefb"), r * 0.5, r * 1.25), part(box(r * 0.62, r * 0.38, 0.06), mat(c, { roughness: 0.8 }), r * 0.82, r * 1.55));
  }
  const stone = mat(grey("#a3acbe", off), { flatShading: true }), top = r * 0.92, metal = mat(grey("#dfe5ee", off), { metalness: 0.3, roughness: 0.4 }), k = 0.8 + o.level * 0.16;
  const at = new THREE.Group();
  if (o.building === "fort") for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; at.add(part(box(0.5, 0.42, 0.18), stone, Math.cos(a) * 0.55, 0.05, Math.sin(a) * 0.55, [0, -a + Math.PI / 2, 0]), part(cyl(0.16, 0.18, 0.62, 8), stone, Math.cos(a + 0.52) * 0.62, 0.12, Math.sin(a + 0.52) * 0.62)); }
  if (o.building === "mine") { at.add(part(cyl(0.05, 0.3, 0.9, 4), metal, 0, 0.35), part(cyl(0.02, 0.17, 0.5, 8), mat(grey("#ffb03a", off)), 0, 0.05), part(box(0.34, 0.24, 0.34), mat(grey("#e2433f", off)), 0.42, 0.02, 0.1), part(ball(0.12, 8), glow(grey("#ffd166", off)), 0, 0.85)); }
  if (o.building === "yard") { for (const s of [-1, 1]) at.add(part(box(0.09, 0.85, 0.09), metal, s * 0.42, 0.32), part(box(0.09, 0.09, 0.5), metal, s * 0.42, 0.1)); at.add(part(box(0.95, 0.1, 0.12), mat(grey("#ffb03a", off)), 0, 0.75), part(cyl(0, 0.16, 0.55, 8), mat(grey(o.owner || "#4cc9f0", off)), 0, 0.3)); }
  if (o.building === "monument") at.add(part(box(0.5, 0.16, 0.5), stone, 0, 0.02), part(cyl(0.1, 0.17, 0.85, 4), stone, 0, 0.5), part(shape("star", () => new THREE.OctahedronGeometry(0.2)), glow(grey("#ffd166", off), 1.4), 0, 1.08));
  at.scale.setScalar(k); at.position.set(-0.12, top, 0); g.add(at);
  // A wonder grows around the planet, one part at a time.
  for (let i = 0; i < o.wonder; i++) { const a = (i / 5) * Math.PI * 2 + 0.6; g.add(part(box(0.42, 0.62, 0.3), mat(grey("#ffd166", off), { metalness: 0.5, roughness: 0.3 }), Math.cos(a) * r * 1.68, 0, Math.sin(a) * r * 1.68, [0, -a, 0]), part(box(0.2, 0.9, 0.16), mat(grey("#fff3c9", off)), Math.cos(a) * r * 1.68, 0.1, Math.sin(a) * r * 1.68, [0, -a, 0])); }
  for (let i = 0; i < o.laws; i++) {
    const x = -r * (0.85 + i * 0.3), z = r * (0.55 - i * 0.75), y = r * 0.75;
    g.add(part(cyl(0.045, 0.045, 1.1, 6), metal, x, y, z), part(box(0.78, 0.52, 0.07), mat(grey("#ff4d5e", off)), x, y + 0.62, z), part(box(0.64, 0.38, 0.03), mat("#fff4d6"), x, y + 0.62, z + 0.04));
    for (let l = 0; l < 3; l++) g.add(part(box(l === 2 ? 0.28 : 0.5, 0.05, 0.02), mat("#1b1f2e"), x - (l === 2 ? 0.11 : 0), y + 0.72 - l * 0.1, z + 0.06));
  }
  const free = fuse(g, () => false);
  return { obj: g, free };
}
let bubbles: THREE.MeshBasicMaterial | undefined;
export const makeShield = (): THREE.Mesh => new THREE.Mesh(ball(R * 1.55, 24), bubbles ??= new THREE.MeshBasicMaterial({ color: "#8fd8ff", transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false }));

/** The ship of a side, which is its home on this map, with the paint of the real ship if there is any. Its people stand on top. */
export function makeHome(color: string, [top = "#eef2fb", legs = "#2a3148"]: readonly string[] = []): { obj: THREE.Group; free: () => void } {
  const real = homeModel(color, top, legs);
  if (real) return real;
  const g = new THREE.Group(), white = mat(top, { roughness: 0.35 }), c = mat(color), dark = mat(legs);
  g.add(part(cyl(1.35, 1.0, 0.3, 28), white), part(cyl(1.0, 0.35, 0.42, 28), c, 0, -0.35), part(ring(1.33, 0.11), c, 0, 0.08, 0, FLAT), part(ball(0.32, 16), glow("#8fe3ff", 1.2), 0, -0.56));
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; g.add(part(ball(0.075, 8), glow("#ffe9b0", 1.5), Math.cos(a) * 1.18, -0.12, Math.sin(a) * 1.18)); }
  for (const s of [-1, 1]) g.add(part(cyl(0.16, 0.22, 0.5, 10), dark, s * 0.95, -0.35, -0.75, [0.5, 0, 0]));
  return { obj: g, free: fuse(g, () => false) };
}

/** The three units of the finale, as one shape each. They point at +z, and are drawn in the colour of their side. */
export function unitShape(u: Unit): THREE.BufferGeometry {
  const t = (g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0) => { const n = g.index ? g.toNonIndexed() : g; return n.rotateX(rx).translate(x, y, z); };
  const parts = u === "dart" ? [t(new THREE.ConeGeometry(0.13, 0.55, 6), 0, 0, 0.05, Math.PI / 2), t(new THREE.BoxGeometry(0.5, 0.04, 0.18), 0, 0, -0.12), t(new THREE.BoxGeometry(0.04, 0.2, 0.16), 0, 0.1, -0.16)]
    : u === "tank" ? [t(new THREE.BoxGeometry(0.42, 0.2, 0.52), 0, 0, 0), t(new THREE.CylinderGeometry(0.13, 0.16, 0.16, 8), 0, 0.17, -0.03), t(new THREE.CylinderGeometry(0.045, 0.045, 0.42, 6), 0, 0.18, 0.26, Math.PI / 2)]
    : [t(new THREE.SphereGeometry(0.22, 10, 7), 0, 0, 0), t(new THREE.TorusGeometry(0.3, 0.06, 6, 14), 0, 0, 0, Math.PI / 2), t(new THREE.BoxGeometry(0.12, 0.12, 0.16), 0, 0.2, 0)];
  return mergeGeometries(parts)!;
}
/** The big ship of a fleet, with its nose to +z: what takes the colour of its owner, and what is the same for everybody. */
export function cruiser(): { hull: THREE.BufferGeometry; rest: THREE.BufferGeometry } {
  const paint = (g: THREE.BufferGeometry, c: string, x = 0, y = 0, z = 0) => {
    const n = (g.index ? g.toNonIndexed() : g).translate(x, y, z), k = new THREE.Color(c), a = new Float32Array(n.attributes.position.count * 3);
    for (let i = 0; i < a.length; i += 3) a.set([k.r, k.g, k.b], i);
    n.deleteAttribute("uv"); n.computeVertexNormals(); return n.setAttribute("color", new THREE.BufferAttribute(a, 3));
  };
  const wedge = (w: number, h: number, l: number) => new THREE.CylinderGeometry(0.16, 1, 1, 4, 1).rotateY(Math.PI / 4).rotateX(Math.PI / 2).scale(w, h, l);
  const wing = (side: number) => { const s = new THREE.Shape(); s.moveTo(0, 0.28); s.lineTo(0.66, -0.34); s.lineTo(0.66, -0.52); s.lineTo(0, -0.3); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false }).rotateX(Math.PI / 2).scale(side, 1, 1); };
  const engine = (x: number) => [paint(new THREE.CylinderGeometry(0.1, 0.12, 0.34, 8).rotateX(Math.PI / 2), "#39415c", x, 0, -0.52), paint(new THREE.CylinderGeometry(0.075, 0.075, 0.03, 8).rotateX(Math.PI / 2), "#9ff0ff", x, 0, -0.7)];
  return {
    hull: mergeGeometries([paint(wedge(0.3, 0.17, 1.3), "#ffffff"), paint(wing(1), "#e8e8e8"), paint(wing(-1), "#e8e8e8"), paint(new THREE.BoxGeometry(0.05, 0.24, 0.3), "#ffffff", 0, 0.16, -0.42)])!,
    rest: mergeGeometries([...engine(-0.2), ...engine(0.2), paint(wedge(0.13, 0.12, 0.42), "#eef3ff", 0, 0.13, -0.1), paint(new THREE.BoxGeometry(0.1, 0.05, 0.16), "#253055", 0, 0.2, 0.06), paint(new THREE.BoxGeometry(0.05, 0.07, 0.34), "#eef3ff", 0.66, -0.02, -0.4), paint(new THREE.BoxGeometry(0.05, 0.07, 0.34), "#eef3ff", -0.66, -0.02, -0.4)])!,
  };
}
/** A board that hangs over the planet where everybody plays. */
export function makeBeam(color: string): THREE.Mesh {
  return new THREE.Mesh(shape("beam", () => new THREE.CylinderGeometry(R * 1.3, R * 1.5, 7, 32, 1, true).translate(0, 3.5, 0)), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: clock, c: { value: new THREE.Color(color) } },
    vertexShader: "varying vec2 u; void main() { u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: "varying vec2 u; uniform float t; uniform vec3 c; void main() { gl_FragColor = vec4(c, pow(max(0., 1. - u.y), 1.6) * (.45 + .15 * sin(t * 5. - u.y * 12.))); }" }));
}

/** Smooth noise for all shaders below. */
export const NOISE = `
float hash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y), mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p) { float v = 0., a = .5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 7.1; a *= .5; } return v; }`;

/** Draws a spiral galaxy once into a texture, to lie below the systems. */
export function makeSpiral(renderer: THREE.WebGLRenderer, arms: string, core: string, size: number): THREE.WebGLRenderTarget {
  const target = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType });
  const mat = new THREE.ShaderMaterial({
    uniforms: { c: { value: new THREE.Color(arms) }, k: { value: new THREE.Color(core) } }, depthTest: false,
    vertexShader: "varying vec2 p; void main() { p = position.xy; gl_Position = vec4(position.xy, 0., 1.); }",
    fragmentShader: `varying vec2 p; uniform vec3 c, k; ${NOISE}
      void main() {
        float r = length(p), a = atan(p.y, p.x), turn = a - log(r + .06) * 2.6; vec2 q = vec2(cos(turn), sin(turn)) * r;
        float dust = fbm(vec3(q * 5., 1.)), fine = fbm(vec3(q * 15., 7.)), arm = pow(max(0., .5 + .5 * cos(turn * 3. + dust * 2.2)), 1.7), fade = smoothstep(1., .25, r);
        vec3 col = mix(c, vec3(1., .75, .9), .22 * fine) * (arm * .75 + .1) * (dust * 1.1 + .15) * fade * .62;
        col += vec3(.95, .3, .5) * pow(arm * fine, 3.) * fade * 1.1;
        col += mix(k, vec3(1.), .3) * (exp(-r * 9.) * .75 + exp(-r * 3.6) * .14);
        col *= 1. - .55 * smoothstep(.5, .72, fbm(vec3(q * 8., 30.))) * arm;
        vec2 g = p * 190., i = floor(g); float h = hash(vec3(i, 3.));
        if (h > .93 - arm * .12) col += mix(vec3(.7, .8, 1.), k, hash(vec3(i, 5.))) * smoothstep(.42, 0., length(fract(g) - .5)) * fade * (.1 + .6 * hash(vec3(i, 9.)));
        gl_FragColor = vec4(col, 1.);
      }`,
  });
  bake(renderer, mat, target);
  return target;
}
function bake(renderer: THREE.WebGLRenderer, mat: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget): void {
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat), scene = new THREE.Scene(), old = renderer.getRenderTarget();
  quad.frustumCulled = false;
  scene.add(quad);
  renderer.setRenderTarget(target);
  renderer.render(scene, new THREE.Camera());
  renderer.setRenderTarget(old);
  mat.dispose(); quad.geometry.dispose();
}

/** The black hole: a dark ball, a ring of bent light that always faces the camera, and a disc of hot gas. */
export function makeHole(color: string, radius: number): { obj: THREE.Group; face: THREE.Object3D } {
  const g = new THREE.Group(), c = new THREE.Color(color), R = radius * 2.5;
  const disc = new THREE.Mesh(new THREE.RingGeometry(radius * 0.95, R, 96, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: clock, c: { value: c }, r0: { value: radius * 0.95 }, r1: { value: R } },
    vertexShader: "varying vec2 p; void main() { p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: `varying vec2 p; uniform float t, r0, r1; uniform vec3 c; ${NOISE}
      void main() { float r = length(p), f = (r - r0) / (r1 - r0), a = atan(p.y, p.x) + t * (.9 - f * .5) + f * 5.;
        float n = fbm(vec3(cos(a) * 2.2, sin(a) * 2.2, f * 7.)), hot = pow(max(0., 1. - f), 2.2); float glow = (.35 + n * 1.3) * hot * smoothstep(0., .06, f);
        gl_FragColor = vec4(mix(c, vec3(1., .95, .88), hot * .75) * glow * 1.5 * (1. + .45 * p.x / r1), min(1., glow * 1.6) * smoothstep(1., .6, f)) ; }`,
  }));
  disc.position.y = 0.12;
  const face = new THREE.Group();
  face.add(new THREE.Mesh(new THREE.TorusGeometry(radius * 1.06, radius * 0.045, 12, 72), new THREE.MeshBasicMaterial({ color: c.clone().lerp(new THREE.Color("#fff"), 0.6).multiplyScalar(1.2) })));
  g.add(disc, face, new THREE.Mesh(new THREE.SphereGeometry(radius, 40, 28), new THREE.MeshBasicMaterial({ color: "#000" })));
  return { obj: g, face };
}

let dot: THREE.Texture | null = null;
export function softDot(): THREE.Texture {
  if (dot) return dot;
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const x = c.getContext("2d")!, f = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  f.addColorStop(0, "#ffffff"); f.addColorStop(0.25, "#ffffff88"); f.addColorStop(0.6, "#ffffff1c"); f.addColorStop(1, "#ffffff00");
  x.fillStyle = f; x.fillRect(0, 0, 128, 128);
  return (dot = new THREE.CanvasTexture(c));
}
