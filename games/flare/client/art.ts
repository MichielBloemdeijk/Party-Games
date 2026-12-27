import * as THREE from "three";
import { solid } from "../../../core/client/device.ts";

/** How Flare looks. Everybody picks their own, and it never affects the game. */
export const STYLES = { galaxy: "Galaxy", clear: "Clear" } as const;
export type Style = keyof typeof STYLES;
export const isStyle = (s: string): s is Style => s in STYLES;
/** 1 in the clear style: shaders then draw the scenery softer, and what matters for the game stronger. */
export const calm = { value: 0 };
/** For shaders of the clear style, which mix colours as you see them. The result is then the same with and without a graphics card. */
export const SEEN = "vec3 seen(vec3 c) { return pow(max(c, 0.), vec3(1. / 2.2)); } vec4 show(vec3 c, float a) { return linearToOutputTexel(vec4(pow(max(c, 0.), vec3(2.2)), a)); }";

/** Plates with seams, a few of them lighter or darker, and here and there a lit window. */
function plates(): THREE.Texture {
  const c = document.createElement("canvas"), x = c.getContext("2d")!, n = 4, s = 32;
  c.width = c.height = n * s;
  for (let i = 0; i < n * n; i++) {
    const px = (i % n) * s, py = Math.floor(i / n) * s, tone = 255 - ((i * 7) % 5) * 13;
    x.fillStyle = `rgb(${tone},${tone},${tone})`; x.fillRect(px, py, s, s);
    x.fillStyle = "#6f7890"; x.fillRect(px, py, s, 2.5); x.fillRect(px, py, 2.5, s);
    if (i % 3 === 1) { x.fillStyle = "#8d96ad"; x.fillRect(px + 9, py + 12, 16, 3); x.fillRect(px + 9, py + 18, 16, 3); }
    if (i % 5 === 2) { x.fillStyle = "#39425c"; x.fillRect(px + 8, py + 9, 5, 8); x.fillRect(px + 18, py + 9, 5, 8); }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}
/** All models are made in code. Shapes are shared, so never dispose of them. */
const plating = plates(), hull = solid({ color: "#c9d2e6", map: plating, metalness: 0.45, roughness: 0.42, flatShading: true });
const glass = solid({ color: "#16304f", emissive: "#2f7fc4", emissiveIntensity: 0.35, metalness: 0.3, roughness: 0.12 });
const dark = solid({ color: "#39425c", metalness: 0.6, roughness: 0.5, flatShading: true });
const paints = new Map<string, { panel: THREE.Material; light: THREE.Material; bubble: THREE.Material; hull: THREE.Material; flame: THREE.Material }>();
/** The materials in the colour of one empire. */
export function paint(color: string) {
  const key = color + calm.value;
  let p = paints.get(key);
  if (!p) {
    const c = new THREE.Color(color).offsetHSL(0, calm.value * 0.1, calm.value * -0.06), white = new THREE.Color("#fff");
    paints.set(key, (p = {
      panel: solid({ color: c, emissive: c, emissiveIntensity: calm.value ? 0.3 : 0.35, roughness: 0.5, metalness: calm.value ? 0 : 0.2, flatShading: true }),
      light: new THREE.MeshBasicMaterial({ color: c.clone().lerp(white, 0.35).multiplyScalar(calm.value ? 1.05 : 1.7) }),
      bubble: new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: calm.value ? 0.2 : 0.13, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
      // The hull carries some of the colour too, so that a fleet can be recognised from far away.
      hull: solid({ color: new THREE.Color("#dbe2f2").lerp(c, calm.value ? 0.22 : 0.12), map: plating, metalness: 0.35, roughness: 0.45, flatShading: true }),
      flame: new THREE.MeshBasicMaterial({ color: c.clone().lerp(white, calm.value ? 0.2 : 0.45).multiplyScalar(calm.value ? 0.9 : 1.5), transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }),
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

/** Ships point at +z. The flames of the engines are in `userData.flames`. */
export function makeShip(strength: number, color: string): THREE.Group {
  const g = new THREE.Group(), { panel, light, hull, flame } = paint(color), flames: THREE.Object3D[] = [];
  const engine = (x: number, y: number, z: number, r: number) => {
    const f = part(shape(`f${r}`, () => new THREE.ConeGeometry(r * 0.8, r * 5, 8).rotateX(-Math.PI / 2).translate(0, 0, -r * 2.5)), flame, x, y, z - r * 0.7);
    flames.push(f);
    g.add(part(cone(r, r * 1.4, 8, r * 0.8), dark, x, y, z, NOSE), part(ball(r * 0.75, 1), light, x, y, z - r * 0.8), f);
  };
  const pair = (f: (side: number) => void) => { f(-1); f(1); };
  if (strength === 1) {
    // A dart with swept wings.
    g.add(part(cone(0.18, 0.95, 4), hull, 0, 0, 0.14, NOSE, [1, 1, 0.7]), part(ball(0.1, 1), glass, 0, 0.09, 0.14, [0, 0, 0], [0.75, 0.75, 1.6]), part(box(0.05, 0.03, 0.2), light, 0, 0.14, -0.1), part(box(0.03, 0.2, 0.22), panel, 0, 0.12, -0.26, [-0.5, 0, 0]));
    pair((s) => g.add(part(box(0.46, 0.05, 0.24), panel, s * 0.27, 0, -0.18, [0, s * 0.6, 0]), part(box(0.05, 0.07, 0.34), hull, s * 0.47, 0, -0.3)));
    engine(0, 0, -0.36, 0.1);
  } else if (strength === 2) {
    // Two hulls with a bridge between them.
    g.add(part(box(0.3, 0.15, 0.56), hull, 0, 0.02, -0.05), part(cone(0.15, 0.44, 4), hull, 0, 0.03, 0.42, NOSE), part(box(0.17, 0.1, 0.2), glass, 0, 0.12, 0.1), part(box(0.1, 0.06, 0.24), panel, 0, 0.12, -0.2));
    pair((s) => {
      g.add(part(cone(0.12, 1.1, 6, 0.06), panel, s * 0.37, 0, 0.1, NOSE), part(box(0.3, 0.06, 0.18), dark, s * 0.23, 0, -0.1), part(box(0.05, 0.05, 0.3), light, s * 0.37, 0.09, 0.08), part(box(0.03, 0.17, 0.2), hull, s * 0.37, 0.12, -0.32, [-0.4, 0, 0]));
      engine(s * 0.37, 0, -0.5, 0.1);
    });
  } else if (strength === 3) {
    // A broad hammerhead with fins and guns.
    g.add(part(box(0.32, 0.2, 1.2), hull), part(box(0.84, 0.14, 0.28), hull, 0, 0, 0.64), part(box(0.86, 0.05, 0.08), light, 0, 0, 0.79), part(box(0.22, 0.18, 0.34), panel, 0, 0.18, -0.12), part(box(0.16, 0.05, 0.05), light, 0, 0.23, 0.07), part(box(0.12, 0.06, 0.5), panel, 0, 0.12, 0.34));
    pair((s) => {
      g.add(part(box(0.5, 0.07, 0.5), panel, s * 0.36, 0, -0.32, [0, s * 0.35, s * 0.3]), part(box(0.05, 0.05, 0.4), dark, s * 0.36, 0, 0.9), part(box(0.08, 0.17, 0.3), panel, s * 0.42, 0, 0.64));
      engine(s * 0.17, 0, -0.65, 0.12);
    });
  } else {
    // A long citadel: a spine, a ring around it, and towers.
    g.add(part(cone(0.27, 1.9, 6, 0.09), hull, 0, 0, 0.1, NOSE), part(ring(0.54, 0.085), panel, 0, 0, -0.12), part(ring(0.54, 0.03), light, 0, 0, 0), part(box(1.06, 0.09, 0.14), dark, 0, 0, -0.12), part(box(0.09, 1.06, 0.14), dark, 0, 0, -0.12), part(box(0.16, 0.26, 0.34), hull, 0, 0.26, -0.36), part(box(0.18, 0.05, 0.2), light, 0, 0.36, -0.24), part(cone(0.03, 0.3, 4), panel, 0, 0.52, -0.4));
    pair((s) => {
      g.add(part(box(0.12, 0.12, 0.74), panel, s * 0.3, 0, 0.4), part(box(0.04, 0.04, 0.34), light, s * 0.3, 0.07, 0.5), part(cone(0.07, 0.24, 4), panel, s * 0.3, 0, 0.88, NOSE));
      engine(s * 0.2, 0, -0.86, 0.14);
    });
    engine(0, 0.16, -0.88, 0.14);
  }
  g.scale.setScalar(1.08);
  g.userData.flames = flames;
  return g;
}

/**
 * Lies below a fleet in the clear style: a ring in its colour, and one bright mark per strength at the front.
 * `state` is 0 for a fleet of somebody else, 1 for one of yours that has moved, and 2 for one that can still move.
 */
export function makeBase(): THREE.Mesh {
  const m = new THREE.Mesh(shape("base", () => new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { t: clock, c: { value: new THREE.Color() }, strength: { value: 1 }, state: { value: 0 } },
    vertexShader: "varying vec2 p; void main() { p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: `varying vec2 p; uniform float t, strength, state; uniform vec3 c; ${SEEN}
      void main() {
        float r = length(p), ready = step(1.5, state), beat = .5 + .5 * sin(t * 4.);
        float disc = smoothstep(.56, .53, r), ring = smoothstep(.035, .015, abs(r - .56)) * (.75 + ready * .25);
        float glow = ready * smoothstep(.12, 0., abs(r - .58)) * (.25 + .35 * beat);
        float pips = 0., dark = 0.;
        for (float i = 0.; i < 4.; i++) { if (i >= strength) break; vec2 q = p - vec2((i - (strength - 1.) * .5) * .27, .7); float d = max(abs(q.x) * .87 + abs(q.y) * .5, abs(q.y)); pips = max(pips, smoothstep(.115, .095, d)); dark = max(dark, smoothstep(.165, .14, d)); }
        vec3 k = seen(c), lit = mix(k, vec3(1.), ready * .6);
        vec3 col = mix(k * .12, lit, max(ring, glow));
        float a = max(max(disc * .72, ring), glow);
        col = mix(col, vec3(.01, .015, .03), dark); a = max(a, dark * .9);
        col = mix(col, state > .5 && state < 1.5 ? vec3(.42, .46, .55) : vec3(1.), pips); a = max(a, pips);
        gl_FragColor = show(col, a);
      }`,
  }));
  m.renderOrder = 2;
  return m;
}
export function setBase(m: THREE.Mesh, color: string, strength: number, state: number): void {
  const u = (m.material as THREE.ShaderMaterial).uniforms;
  u.c.value.set(color); u.strength.value = strength; u.state.value = state;
}

/** An improvement on a planet, about 0.2 in size. `spin` turns all the time. */
export interface Building { obj: THREE.Group; spin: THREE.Object3D[] }
const lava = solid({ color: "#b5653a", roughness: 0.9, flatShading: true }), ice = solid({ color: "#cfe4f5", roughness: 0.4 });
const FLAT: [number, number, number] = [Math.PI / 2, 0, 0];
export type Kind = "core" | "mine" | "shield" | "fort" | "gate";
export function makeBuilding(kind: Kind, color: string): Building {
  const g = new THREE.Group(), spin: THREE.Object3D[] = [], { panel, light, bubble } = paint(color);
  if (kind === "core") {
    // A ringworld around the star of the Capital.
    const wheel = new THREE.Group();
    wheel.add(part(ring(0.4, 0.05, 48), hull, 0, 0, 0, FLAT), part(ring(0.4, 0.022, 48), light, 0, 0.05, 0, FLAT));
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; wheel.add(part(box(0.12, 0.13, 0.16), i % 2 ? panel : hull, Math.cos(a) * 0.4, 0, Math.sin(a) * 0.4, [0, -a, 0])); }
    wheel.rotation.x = 0.12;
    g.add(wheel);
    spin.push(wheel);
  } else if (kind === "mine") {
    // A glowing hot world with a drilling ring.
    const world = new THREE.Group();
    world.add(part(ball(0.125, 1), lava), part(gem(0.05), light, 0, 0.15, 0, [0, 0, 0], [1, 1.6, 1]), part(gem(0.04), light, 0.1, 0.1, 0.03), part(ring(0.19, 0.016, 28), hull, 0, 0, 0, FLAT));
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; world.add(part(box(0.05, 0.04, 0.05), panel, Math.cos(a) * 0.19, 0, Math.sin(a) * 0.19)); }
    g.add(world);
    spin.push(world);
  } else if (kind === "shield" || kind === "fort") {
    // An ice world that carries the generator. The strong one has a second ring, and a thicker bubble.
    const halo = part(ring(0.17, 0.014, 24), light, 0, 0.02, 0, FLAT);
    g.add(part(ball(0.11, 2), ice), part(cone(0.035, 0.12, 6, 0.02), hull, 0, 0.15, 0), part(ball(0.04, 1), light, 0, 0.23, 0), halo, part(ball(0.22, 2), bubble));
    spin.push(halo);
    if (kind === "fort") {
      const cage = part(ring(0.2, 0.024, 6), hull, 0, 0.02, 0);
      g.add(cage, part(ring(0.2, 0.024, 6), light, 0, 0.02, 0, [0, Math.PI / 2, 0]), part(ball(0.26, 2), bubble));
      spin.push(cage);
    }
  } else {
    const swirl = part(shape("swirl", () => new THREE.CircleGeometry(0.17, 28)), gate(color));
    g.add(part(ring(0.19, 0.03, 8), hull), part(ring(0.19, 0.013, 28), light, 0, 0, 0.026), swirl);
    for (let i = 0; i < 4; i++) { const a = (i / 4 + 0.125) * Math.PI * 2; g.add(part(box(0.075, 0.05, 0.08), panel, Math.cos(a) * 0.19, Math.sin(a) * 0.19, 0, [0, 0, a])); }
    g.rotation.x = -0.5;
  }
  return { obj: g, spin };
}

export const clock = { value: 0 };
const gates = new Map<string, THREE.Material>();
function gate(color: string): THREE.Material {
  let m = gates.get(color);
  if (!m) gates.set(color, (m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: clock, c: { value: new THREE.Color(color) } },
    vertexShader: "varying vec2 p; void main() { p = position.xy / .17; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: "varying vec2 p; uniform float t; uniform vec3 c; void main() { float r = length(p), a = atan(p.y, p.x); float s = .5 + .5 * sin(a * 3. + 9. * r - t * 4.); gl_FragColor = vec4(mix(c, vec3(1.), s * .5) * (.5 + s), smoothstep(1., .75, r) * (.45 + .5 * s)); }",
  })));
  return m;
}

export function makeWreck(): THREE.Group {
  const g = new THREE.Group();
  g.add(part(box(0.5, 0.08, 0.2), dark, 0.1, 0.18, 0, [0.4, 0.6, 0.5]), part(cone(0.13, 0.4, 5), hull, -0.3, 0.2, 0.15, [1, 0.4, 1.1]), part(box(0.2, 0.06, 0.3), hull, -0.05, 0.3, -0.32, [0.7, 1, 0.2]), part(ball(0.06, 0), ember, 0.05, 0.22, 0.1));
  return g;
}
/** A storm that hides a system. All of them share one material. */
export function makeStorm(): THREE.Mesh {
  const m = new THREE.Mesh(shape("storm", () => new THREE.CircleGeometry(0.95, 32).rotateX(-Math.PI / 2)), stormy ??= new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { t: clock, calm },
    vertexShader: "varying vec2 p; flat varying float id; void main() { p = position.xz; id = floor(modelMatrix[3].x) * 1.7 + floor(modelMatrix[3].z); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: `varying vec2 p; flat varying float id; uniform float t, calm; ${NOISE}
      void main() { float r = length(p) / .95, a = atan(p.y, p.x) + r * 3.2 - t * .5;
        float n = fbm(vec3(cos(a) * r * 3., sin(a) * r * 3., id + t * .08)), cloud = smoothstep(.22, .62, n) * smoothstep(1., .45, r);
        float bolt = smoothstep(.035, 0., abs(noise(vec3(p * 4., id + floor(t * 7.))) - .5)) * step(.8, hash(vec3(id, floor(t * 5.), 2.))) * smoothstep(.9, .3, r) * (1. - calm * .75);
        gl_FragColor = vec4(mix(vec3(.05, .1, .09), vec3(.3, .62, .5), n * n * 1.6) + vec3(.7, 1., .85) * bolt * 1.5, max(cloud * .9, bolt)); }`,
  }));
  m.position.y = 0.4;
  return m;
}
let stormy: THREE.ShaderMaterial | undefined;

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
        vec3 col = vec3(.004, .005, .013) + c * pow(n, 3.6) * .3;
        col *= .35 + .9 * smoothstep(.25, .7, w);
        for (int k = 0; k < 3; k++) { float s = 60. + float(k) * 55.; vec3 q = d * s, i = floor(q); float h = hash(i + float(k) * 13.); if (h > .982) { float r = length(fract(q) - .5); col += mix(vec3(.7, .8, 1.), vec3(1., .85, .7), hash(i + 3.)) * smoothstep(.22, 0., r) * (.3 + 1.6 * hash(i + 9.)); } }
        gl_FragColor = vec4(col, 1.);
      }`,
  });
  bake(renderer, mat, target);
  return target;
}

/** Draws a spiral galaxy once into a texture, to lie below the systems. */
export function makeSpiral(renderer: THREE.WebGLRenderer, arms: string, core: string, size: number): THREE.WebGLRenderTarget {
  const target = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType });
  const mat = new THREE.ShaderMaterial({
    uniforms: { c: { value: new THREE.Color(arms) }, k: { value: new THREE.Color(core) } }, depthTest: false,
    vertexShader: "varying vec2 p; void main() { p = position.xy; gl_Position = vec4(position.xy, 0., 1.); }",
    fragmentShader: `varying vec2 p; uniform vec3 c, k; ${NOISE}
      void main() {
        float r = length(p), a = atan(p.y, p.x), turn = a - log(r + .06) * 2.6; vec2 q = vec2(cos(turn), sin(turn)) * r;
        float dust = fbm(vec3(q * 5., 1.)), fine = fbm(vec3(q * 15., 7.)), arm = pow(.5 + .5 * cos(turn * 3. + dust * 2.2), 1.7), fade = smoothstep(1., .25, r);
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
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: clock, calm, c: { value: c }, r0: { value: radius * 0.95 }, r1: { value: R } },
    vertexShader: "varying vec2 p; void main() { p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: `varying vec2 p; uniform float t, r0, r1, calm; uniform vec3 c; ${NOISE}
      void main() { float r = length(p), f = (r - r0) / (r1 - r0), a = atan(p.y, p.x) + t * (.9 - f * .5) + f * 5.;
        float n = fbm(vec3(cos(a) * 2.2, sin(a) * 2.2, f * 7.)), hot = pow(1. - f, 2.2); float glow = (.35 + n * 1.3) * hot * smoothstep(0., .06, f);
        gl_FragColor = vec4(mix(c, vec3(1., .95, .88), hot * .75) * glow * 1.5 * (1. + .45 * p.x / r1), min(1., glow * 1.6) * smoothstep(1., .6, f)) * (1. - calm * .65); }`,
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
