import * as THREE from "three";
import { solid } from "../../client/device.ts";

/** All models are made in code. Shapes are shared, so never dispose of them. */
const hull = solid({ color: "#c9d2e6", metalness: 0.55, roughness: 0.38, flatShading: true });
const dark = solid({ color: "#39425c", metalness: 0.6, roughness: 0.5, flatShading: true });
export const rock = solid({ color: "#8b8199", roughness: 0.95, flatShading: true });
const paints = new Map<string, { panel: THREE.Material; light: THREE.Material; bubble: THREE.Material }>();
/** The materials in the colour of one empire. */
export function paint(color: string) {
  let p = paints.get(color);
  if (!p) {
    const c = new THREE.Color(color);
    paints.set(color, (p = {
      panel: solid({ color: c, emissive: c, emissiveIntensity: 0.35, roughness: 0.4, metalness: 0.2, flatShading: true }),
      light: new THREE.MeshBasicMaterial({ color: c.clone().lerp(new THREE.Color("#fff"), 0.35).multiplyScalar(1.7) }),
      bubble: new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    }));
  }
  return p;
}
const shapes = new Map<string, THREE.BufferGeometry>();
const shape = (key: string, make: () => THREE.BufferGeometry) => { let g = shapes.get(key); if (!g) shapes.set(key, (g = make())); return g; };
const box = (x: number, y: number, z: number) => shape(`b${x},${y},${z}`, () => new THREE.BoxGeometry(x, y, z));
const cone = (r: number, h: number, n: number, r2 = 0) => shape(`c${r},${h},${n},${r2}`, () => new THREE.CylinderGeometry(r2, r, h, n));
const ring = (r: number, w: number, n = 32) => shape(`r${r},${w},${n}`, () => new THREE.TorusGeometry(r, w, 8, n));
const ball = (r: number, d = 2) => shape(`s${r},${d}`, () => new THREE.IcosahedronGeometry(r, d));
const gem = (r: number) => shape(`g${r}`, () => new THREE.OctahedronGeometry(r));

function part(g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, turn: [number, number, number] = [0, 0, 0], size: [number, number, number] = [1, 1, 1]): THREE.Mesh {
  const mesh = new THREE.Mesh(g, m);
  mesh.position.set(x, y, z);
  mesh.rotation.set(...turn);
  mesh.scale.set(...size);
  return mesh;
}
const NOSE: [number, number, number] = [Math.PI / 2, 0, 0];

/** Ships point at +z. */
export function makeShip(strength: number, color: string): THREE.Group {
  const g = new THREE.Group(), { panel, light } = paint(color);
  const engine = (x: number, y: number, z: number, r: number) => g.add(part(cone(r, r * 1.4, 8, r * 0.8), dark, x, y, z, NOSE), part(ball(r * 0.75, 1), light, x, y, z - r * 0.8));
  const pair = (f: (side: number) => void) => { f(-1); f(1); };
  if (strength === 1) {
    // A dart with swept wings.
    g.add(part(cone(0.17, 0.85, 4), hull, 0, 0, 0.12, NOSE, [1, 1, 0.7]), part(ball(0.09, 1), light, 0, 0.09, 0.1));
    pair((s) => g.add(part(box(0.4, 0.04, 0.2), panel, s * 0.25, 0, -0.2, [0, s * 0.55, 0])));
    engine(0, 0, -0.34, 0.09);
  } else if (strength === 2) {
    // Two hulls with a bridge between them.
    g.add(part(box(0.3, 0.14, 0.5), hull, 0, 0.02, -0.05), part(cone(0.14, 0.4, 5), hull, 0, 0.04, 0.36, NOSE), part(box(0.16, 0.1, 0.16), light, 0, 0.13, 0.02));
    pair((s) => { g.add(part(cone(0.1, 0.95, 6, 0.06), panel, s * 0.34, 0, 0.08, NOSE), part(box(0.24, 0.05, 0.16), dark, s * 0.22, 0, -0.1)); engine(s * 0.34, 0, -0.44, 0.09); });
  } else if (strength === 3) {
    // A broad hammerhead with fins.
    g.add(part(box(0.3, 0.2, 1.15), hull), part(box(0.72, 0.13, 0.26), hull, 0, 0, 0.6), part(box(0.74, 0.05, 0.1), light, 0, 0, 0.72), part(box(0.2, 0.18, 0.3), dark, 0, 0.18, -0.12), part(box(0.14, 0.05, 0.05), light, 0, 0.23, 0.04));
    pair((s) => { g.add(part(box(0.42, 0.06, 0.44), panel, s * 0.32, 0, -0.32, [0, s * 0.3, s * 0.35])); engine(s * 0.16, 0, -0.62, 0.11); });
  } else {
    // A long citadel: a spine, a ring around it, and towers.
    g.add(part(cone(0.24, 1.75, 6, 0.1), hull, 0, 0, 0.08, NOSE), part(ring(0.5, 0.065), panel, 0, 0, -0.12), part(ring(0.5, 0.025), light, 0, 0, -0.03), part(box(1, 0.07, 0.12), dark, 0, 0, -0.12), part(box(0.07, 1, 0.12), dark, 0, 0, -0.12), part(cone(0.12, 0.34, 6, 0.06), hull, 0, 0.3, -0.32), part(ball(0.07, 1), light, 0, 0.5, -0.32));
    pair((s) => { g.add(part(box(0.1, 0.1, 0.6), panel, s * 0.27, 0, 0.36)); engine(s * 0.17, 0, -0.82, 0.13); });
    engine(0, 0.12, -0.84, 0.13);
  }
  g.scale.setScalar(1.08);
  return g;
}

/** `spin` turns all the time. */
export interface Building { obj: THREE.Group; spin: THREE.Object3D[] }
export function makeBuilding(kind: number, color: string): Building {
  const g = new THREE.Group(), spin: THREE.Object3D[] = [], { panel, light, bubble } = paint(color);
  if (kind === 1) {
    const wheel = new THREE.Group();
    wheel.add(part(ring(0.72, 0.075, 40), hull, 0, 0, 0, NOSE), part(ring(0.72, 0.03, 40), light, 0, 0.08, 0, NOSE));
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; wheel.add(part(box(0.5, 0.05, 0.07), dark, Math.cos(a) * 0.45, 0, Math.sin(a) * 0.45, [0, -a, 0]), part(box(0.17, 0.17, 0.22), panel, Math.cos(a) * 0.72, 0, Math.sin(a) * 0.72, [0, -a, 0])); }
    wheel.position.y = 0.45;
    g.add(part(cone(0.3, 0.5, 6, 0.2), dark, 0, 0.25, 0), part(ball(0.27), light, 0, 0.62, 0), part(cone(0.12, 0.5, 6, 0.03), hull, 0, 1.05, 0), wheel);
    spin.push(wheel);
  } else if (kind === 2) {
    const crystal = part(gem(0.2), light, 0, 0.5, 0, [0, 0, 0], [1, 1.5, 1]);
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; g.add(part(box(0.09, 0.62, 0.09), hull, Math.cos(a) * 0.36, 0.28, Math.sin(a) * 0.36, [Math.sin(a) * -0.45, 0, Math.cos(a) * 0.45]), part(box(0.16, 0.1, 0.16), panel, Math.cos(a) * 0.48, 0.07, Math.sin(a) * 0.48)); }
    g.add(part(ring(0.24, 0.045, 20), dark, 0, 0.52, 0, NOSE), crystal);
    spin.push(crystal);
  } else if (kind === 3) {
    const halo = part(ring(0.3, 0.035, 24), light, 0, 0.62, 0, NOSE);
    g.add(part(cone(0.3, 0.24, 6, 0.2), dark, 0, 0.12, 0), part(cone(0.1, 0.6, 6, 0.06), hull, 0, 0.45, 0), part(ball(0.13, 1), light, 0, 0.8, 0), part(cone(0.32, 0.1, 6, 0.28), panel, 0, 0.28, 0), halo, part(ball(0.92, 3), bubble, 0, 0.05, 0));
    spin.push(halo);
  } else {
    const swirl = part(shape("swirl", () => new THREE.CircleGeometry(0.5, 32)), gate(color), 0, 0.68, 0), frame = new THREE.Group();
    frame.add(part(ring(0.55, 0.08, 8), hull, 0, 0.68, 0), part(ring(0.55, 0.035, 32), light, 0, 0.68, 0.07), swirl);
    for (let i = 0; i < 4; i++) { const a = (i / 4 + 0.125) * Math.PI * 2; frame.add(part(box(0.2, 0.14, 0.2), panel, Math.cos(a) * 0.56, 0.68 + Math.sin(a) * 0.56, 0, [0, 0, a])); }
    g.add(frame);
    frame.rotation.y = 0.5;
  }
  return { obj: g, spin };
}

export const clock = { value: 0 };
const gates = new Map<string, THREE.Material>();
function gate(color: string): THREE.Material {
  let m = gates.get(color);
  if (!m) gates.set(color, (m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: clock, c: { value: new THREE.Color(color) } },
    vertexShader: "varying vec2 p; void main() { p = position.xy * 2.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: "varying vec2 p; uniform float t; uniform vec3 c; void main() { float r = length(p), a = atan(p.y, p.x); float s = .5 + .5 * sin(a * 3. + 9. * r - t * 4.); gl_FragColor = vec4(mix(c, vec3(1.), s * .5) * (.5 + s), smoothstep(1., .75, r) * (.45 + .5 * s)); }",
  })));
  return m;
}

export function makeWreck(): THREE.Group {
  const g = new THREE.Group();
  g.add(part(box(0.5, 0.08, 0.2), dark, 0.1, 0.18, 0, [0.4, 0.6, 0.5]), part(cone(0.13, 0.4, 5), hull, -0.3, 0.2, 0.15, [1, 0.4, 1.1]), part(box(0.2, 0.06, 0.3), hull, -0.05, 0.3, -0.32, [0.7, 1, 0.2]), part(ball(0.06, 0), ember, 0.05, 0.22, 0.1));
  return g;
}
const ember = new THREE.MeshBasicMaterial({ color: new THREE.Color("#ff8a3d").multiplyScalar(1.6) });

/** Smooth noise for all shaders below. */
export const NOISE = `
float hash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y), mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p) { float v = 0., a = .5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 7.1; a *= .5; } return v; }`;

/** Draws the sky once into a texture: dust in the colour of the level, and stars. */
export function makeSky(renderer: THREE.WebGLRenderer, color: string, size: number): THREE.WebGLRenderTarget {
  const target = new THREE.WebGLRenderTarget(size * 2, size, { type: THREE.HalfFloatType });
  target.texture.mapping = THREE.EquirectangularReflectionMapping;
  const mat = new THREE.ShaderMaterial({
    uniforms: { c: { value: new THREE.Color(color) } }, depthTest: false,
    vertexShader: "varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0., 1.); }",
    fragmentShader: `varying vec2 u; uniform vec3 c; ${NOISE}
      void main() {
        float a = (u.x - .5) * 6.2831853, b = (u.y - .5) * 3.1415927; vec3 d = vec3(cos(b) * cos(a), sin(b), cos(b) * sin(a));
        float w = fbm(d * 2.2 + 4.), n = fbm(d * 3. + w * 2.4), m = fbm(d * 7. + n * 2. + 20.);
        vec3 col = vec3(.006, .008, .02) + c * pow(n, 3.2) * .95 + mix(c, vec3(1., .45, .35), .65) * pow(m * w, 2.6) * 1.2;
        col *= .35 + .9 * smoothstep(.25, .7, w);
        for (int k = 0; k < 3; k++) { float s = 60. + float(k) * 55.; vec3 q = d * s, i = floor(q); float h = hash(i + float(k) * 13.); if (h > .982) { float r = length(fract(q) - .5); col += mix(vec3(.7, .8, 1.), vec3(1., .85, .7), hash(i + 3.)) * smoothstep(.22, 0., r) * (.3 + 1.6 * hash(i + 9.)); } }
        gl_FragColor = vec4(col, 1.);
      }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat), scene = new THREE.Scene(), old = renderer.getRenderTarget();
  quad.frustumCulled = false;
  scene.add(quad);
  renderer.setRenderTarget(target);
  renderer.render(scene, new THREE.Camera());
  renderer.setRenderTarget(old);
  mat.dispose(); quad.geometry.dispose();
  return target;
}

export function makeStar(color: string, radius: number): THREE.Group {
  const g = new THREE.Group(), c = new THREE.Color(color);
  const core = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 32), new THREE.ShaderMaterial({
    uniforms: { t: clock, c: { value: c } },
    vertexShader: "varying vec3 p, n, v; void main() { p = position; n = normalMatrix * normal; vec4 m = modelViewMatrix * vec4(position, 1.); v = -m.xyz; gl_Position = projectionMatrix * m; }",
    fragmentShader: `varying vec3 p, n, v; uniform float t; uniform vec3 c; ${NOISE}
      void main() { vec3 q = normalize(p) * 3.; float a = fbm(q + vec3(0., t * .12, 0.)), b = fbm(q * 2. + a * 3. - t * .1);
        float rim = 1. - max(0., dot(normalize(n), normalize(v))); vec3 col = mix(c * .55, mix(c, vec3(1.), .55) * 1.5, smoothstep(.3, .75, b)); gl_FragColor = vec4(col + c * pow(rim, 2.) * 1.3, 1.); }`,
  }));
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDot(), color: c, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true, opacity: 0.5 }));
  glow.scale.setScalar(radius * 5.5);
  g.add(core, glow);
  return g;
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
