import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { colourTarget, solid } from "../../../core/client/device.ts";
import { fuse } from "../../../core/client/fuse.ts";
import type { Building } from "../map.ts";
import type { Unit } from "../finale.ts";
import { homeModel, planetModel } from "./models.ts";
import type { World } from "../worlds.ts";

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
/** What stands on and around a planet, including the flag of its owner. */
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
let bubbles: THREE.ShaderMaterial | undefined;
export const makeShield = (): THREE.Mesh => new THREE.Mesh(ball(R * 1.55, 24), bubbles ??= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: clock },
  vertexShader: "varying vec3 n, v, p; void main() { p = position; n = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.); v = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }",
  // A thin bubble with a pattern of six-sided plates that light up in turn.
  fragmentShader: `varying vec3 n, v, p; uniform float t; float hex(vec2 q) { q.x *= 1.1547; q.y += mod(floor(q.x), 2.) * .5; q = abs(fract(q) - .5); return abs(max(q.x * 1.5 + q.y, q.y * 2.) - 1.); }
    void main() { vec3 P = normalize(p); float e = 1. - abs(dot(normalize(n), v)), line = smoothstep(.09, .0, hex(vec2(atan(P.z, P.x) * 3.2, P.y * 5.5))), run = smoothstep(.12, 0., abs(P.y - sin(t * .7) * 1.1)); gl_FragColor = vec4(vec3(.42, .78, 1.) * (pow(e, 3.) * .75 + line * (.05 + .5 * run) * (.35 + e) + .012), 1.); }` }));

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
  const target = new THREE.WebGLRenderTarget(size, size, { type: colourTarget });
  const draw = () => bake(renderer, new THREE.ShaderMaterial({
    uniforms: { c: { value: new THREE.Color(arms) }, k: { value: new THREE.Color(core) } }, depthTest: false,
    vertexShader: "varying vec2 p; void main() { p = position.xy; gl_Position = vec4(position.xy, 0., 1.); }",
    fragmentShader: `varying vec2 p; uniform vec3 c, k; ${NOISE}
      void main() {
        // A broken blue ridge and a hotter, thinner inner lip. Bake the dust once.
        float r = length(p), turn = atan(-p.y, p.x) - log(r + .06) * 2.6;
        vec2 q = vec2(cos(turn), sin(turn)) * r;
        float dust = fbm(vec3(q * 7., 1.)), fine = fbm(vec3(q * 39., 7.));
        float a = turn * 3. + (dust - .5) * 2.5 + (fine - .5) * .9;
        float ridge = .5 + .5 * cos(a), seam = .5 + .5 * cos(a + .52);
        float fade = 1. - smoothstep(.34, 1., r), cloud = dust * (.18 + 1.65 * fine);
        vec3 col = mix(c, vec3(.12, .68, 1.), dust) * (.04 + pow(ridge, 5.) * 1.25) * cloud;
        col += mix(k, vec3(1., .16, .45), fine) * pow(seam, 26.) * cloud * cloud * 2.2;
        col *= 1. - .86 * smoothstep(.48, .64, fbm(vec3(q * 15., 30.)));
        col = col * fade + k * (exp(-r * 9.) * .62 + exp(-r * 3.6) * .09);
        gl_FragColor = vec4(col, 1.);
      }`,
  }), target);
  draw();
  const canvas = renderer.domElement;
  const forget = () => {
    canvas.removeEventListener("webglcontextlost", release);
    canvas.removeEventListener("webglcontextrestored", draw);
  };
  const release = () => {
    target.removeEventListener("dispose", forget);
    target.dispose();
    target.addEventListener("dispose", forget);
  };
  canvas.addEventListener("webglcontextlost", release);
  canvas.addEventListener("webglcontextrestored", draw);
  target.addEventListener("dispose", forget);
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
