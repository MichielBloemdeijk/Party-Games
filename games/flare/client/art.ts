import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import { SHARED, VEIL, clock, shared } from "./look.ts";
import type { Skin } from "./skins/skin.ts";

/**
 * All models are made in code and then baked into one shape each, see models.ts. `ink` says what the colour of an empire does:
 * 1 is paint in that colour, 2 is light in it. Everything else keeps its own colour.
 */
export const ink = (color: string, what = 0, smooth = false): THREE.MeshStandardMaterial => { const m = new THREE.MeshStandardMaterial({ color }); m.userData = { ink: what, smooth }; return m; };
const hull = ink("#c3cde0"), pale = ink("#eef2fa"), dark = ink("#2d364e"), mid = ink("#76829e"), glass = ink("#1c4f7a", 0, true), panel = ink("#ffffff", 1), shade = ink("#8a8a9a", 1), light = ink("#ffffff", 2);
const bubble = new THREE.MeshBasicMaterial({ blending: THREE.AdditiveBlending });
const shapes = new Map<string, THREE.BufferGeometry>();
export const shape = (key: string, make: () => THREE.BufferGeometry) => { let g = shapes.get(key); if (!g) shapes.set(key, (g = make())); return g; };
export const box = (x: number, y: number, z: number) => shape(`b${x},${y},${z}`, () => new THREE.BoxGeometry(x, y, z));
export const cone = (r: number, h: number, n: number, r2 = 0) => shape(`c${r},${h},${n},${r2}`, () => new THREE.CylinderGeometry(r2, r, h, n));
export const ring = (r: number, w: number, n = 32) => shape(`r${r},${w},${n}`, () => new THREE.TorusGeometry(r, w, 6, n));
export const ball = (r: number, d = 2) => shape(`s${r},${d}`, () => new THREE.IcosahedronGeometry(r, d));
export const gem = (r: number) => shape(`g${r}`, () => new THREE.OctahedronGeometry(r));
/** A plate with a slanted edge, drawn from above: half of its outline, from the nose to the back. */
export const plate = (half: readonly [number, number][], high: number, slant: number) => shape(`p${half.join()},${high},${slant}`, () => {
  const s = new THREE.Shape(), all = [...half, ...[...half].reverse().filter(([x]) => x > 0.001).map(([x, z]) => [-x, z] as const)];
  all.forEach(([x, z], i) => (i ? s.lineTo(x, z) : s.moveTo(x, z))); s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: Math.max(0.005, high - slant * 1.4), bevelEnabled: true, bevelThickness: slant * 0.7, bevelSize: slant, bevelOffset: -slant, bevelSegments: 1 }).translate(0, 0, -(high - slant * 1.4) / 2).rotateX(-Math.PI / 2).scale(1, 1, -1);
});

export function part(g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, turn: [number, number, number] = [0, 0, 0], size: [number, number, number] = [1, 1, 1]): THREE.Mesh {
  const mesh = new THREE.Mesh(g, m);
  mesh.position.set(x, y, z);
  mesh.rotation.set(...turn);
  mesh.scale.set(...size);
  return mesh;
}
const NOSE: [number, number, number] = [Math.PI / 2, 0, 0];

/** Where the engines of each ship are, and how wide their flames: x, y, z, size. */
export const ENGINES: [number, number, number, number][][] = [
  [], [[-0.13, 0, -0.36, 0.075], [0.13, 0, -0.36, 0.075]], [[-0.36, 0, -0.62, 0.1], [0.36, 0, -0.62, 0.1], [0, 0.03, -0.56, 0.08]],
  [[-0.2, 0, -0.86, 0.13], [0.2, 0, -0.86, 0.13], [-0.52, 0, -0.6, 0.09], [0.52, 0, -0.6, 0.09]], [[-0.34, 0, -1.2, 0.17], [0, 0.04, -1.24, 0.2], [0.34, 0, -1.2, 0.17], [-0.7, 0, -0.98, 0.11], [0.7, 0, -0.98, 0.11]],
];

/** Ships point at +z. */
export function makeShip(strength: number): THREE.Group {
  const g = new THREE.Group(), pair = (f: (side: number) => void) => { f(-1); f(1); };
  for (const [x, y, z, r] of ENGINES[strength]) g.add(part(cone(r * 1.25, r * 2, 8, r), dark, x, y, z + r * 0.6, NOSE), part(ball(r * 0.85, 1), light, x, y, z - r * 0.1, [0, 0, 0], [1, 1, 0.5]));
  if (strength === 1) {
    // A dart with swept wings.
    g.add(part(plate([[0, 0.58], [0.075, 0.3], [0.12, -0.05], [0.13, -0.36], [0, -0.3]], 0.15, 0.04), hull, 0, 0.02), part(plate([[0, 0.3], [0.5, -0.3], [0.52, -0.42], [0.36, -0.36], [0, -0.22]], 0.05, 0.015), panel),
      part(ball(0.09, 1), glass, 0, 0.1, 0.12, [0, 0, 0], [0.7, 0.7, 1.9]), part(box(0.03, 0.03, 0.3), light, 0, 0.115, -0.16));
    pair((s) => g.add(part(box(0.04, 0.05, 0.42), dark, s * 0.5, 0, -0.24), part(box(0.025, 0.16, 0.2), panel, s * 0.17, 0.1, -0.28, [-0.5, 0, s * -0.4]), part(box(0.05, 0.02, 0.06), light, s * 0.5, 0.03, -0.42)));
  } else if (strength === 2) {
    // Two hulls with a bridge between them.
    g.add(part(plate([[0, 0.62], [0.1, 0.5], [0.17, 0.1], [0.17, -0.42], [0.1, -0.55], [0, -0.55]], 0.2, 0.05), hull, 0, 0.03), part(plate([[0, 0.3], [0.4, 0.02], [0.4, -0.34], [0, -0.22]], 0.07, 0.02), shade), part(plate([[0, 0.2], [0.09, 0.08], [0.09, -0.3], [0, -0.3]], 0.12, 0.03), pale, 0, 0.16, -0.05), part(box(0.14, 0.045, 0.05), glass, 0, 0.19, 0.08), part(box(0.05, 0.02, 0.42), light, 0, 0.225, -0.16));
    pair((s) => g.add(part(plate([[0, 0.82], [0.055, 0.5], [0.1, 0.1], [0.1, -0.5], [0, -0.6]], 0.17, 0.045), panel, s * 0.38, 0, -0.02), part(box(0.03, 0.03, 0.4), dark, s * 0.38, 0.02, 0.9), part(box(0.035, 0.02, 0.5), light, s * 0.38, 0.09, -0.02), part(box(0.03, 0.22, 0.24), panel, s * 0.4, 0.14, -0.42, [-0.45, 0, s * -0.2])));
  } else if (strength === 3) {
    // A broad cruiser with decks on top of each other.
    g.add(part(plate([[0, 1.02], [0.16, 0.86], [0.24, 0.3], [0.46, -0.1], [0.56, -0.6], [0.3, -0.82], [0, -0.82]], 0.22, 0.06), hull), part(plate([[0, 0.55], [0.13, 0.3], [0.3, -0.16], [0.34, -0.6], [0, -0.66]], 0.13, 0.04), panel, 0, 0.15), part(plate([[0, 0.1], [0.12, 0], [0.16, -0.5], [0, -0.54]], 0.16, 0.04), pale, 0, 0.27, -0.06), part(box(0.2, 0.05, 0.05), glass, 0, 0.31, -0.03), part(box(0.05, 0.22, 0.12), mid, 0, 0.42, -0.4, [-0.3, 0, 0]), part(box(0.36, 0.03, 0.05), light, 0, 0.42, -0.36), part(box(0.05, 0.02, 0.6), light, 0, 0.12, 0.6));
    pair((s) => g.add(part(plate([[0, 0.5], [0.1, 0.2], [0.12, -0.46], [0, -0.56]], 0.15, 0.04), shade, s * 0.54, -0.02, -0.06), part(cone(0.075, 0.07, 8, 0.055), mid, s * 0.2, 0.15, 0.36), part(box(0.025, 0.025, 0.24), dark, s * 0.2, 0.17, 0.5), part(cone(0.075, 0.07, 8, 0.055), mid, s * 0.34, 0.15, -0.02), part(box(0.025, 0.025, 0.24), dark, s * 0.34, 0.17, 0.12), part(box(0.025, 0.02, 0.6), light, s * 0.56, 0.07, -0.1), part(box(0.04, 0.3, 0.3), panel, s * 0.6, 0.14, -0.4, [-0.4, 0, s * -0.35])));
  } else {
    // A dreadnought: a wedge like a mountain, with a city on its back.
    g.add(part(plate([[0, 1.75], [0.14, 1.5], [0.62, 0.1], [0.82, -0.9], [0.5, -1.18], [0, -1.18]], 0.26, 0.09), hull), part(plate([[0, 1.1], [0.1, 0.9], [0.44, 0], [0.56, -0.86], [0, -0.98]], 0.2, 0.06), panel, 0, 0.18), part(plate([[0, 0.45], [0.12, 0.3], [0.32, -0.3], [0.34, -0.84], [0, -0.9]], 0.2, 0.06), hull, 0, 0.34), part(plate([[0, -0.1], [0.14, -0.2], [0.2, -0.7], [0, -0.76]], 0.22, 0.05), pale, 0, 0.52), part(box(0.44, 0.09, 0.14), pale, 0, 0.7, -0.56), part(box(0.4, 0.035, 0.03), glass, 0, 0.71, -0.485), part(box(0.03, 0.34, 0.03), mid, 0, 0.88, -0.6), part(box(0.05, 0.02, 0.95), light, 0, 0.29, 0.62), part(box(0.3, 0.03, 0.06), light, 0, 0.61, -0.3));
    pair((s) => {
      g.add(part(plate([[0, 0.62], [0.12, 0.3], [0.16, -0.5], [0, -0.62]], 0.2, 0.05), shade, s * 0.78, -0.02, -0.36), part(box(0.03, 0.025, 0.8), light, s * 0.82, 0.09, -0.4), part(box(0.05, 0.42, 0.42), panel, s * 0.88, 0.18, -0.72, [-0.35, 0, s * -0.3]));
      for (const [x, y, z] of [[0.18, 0.31, 0.72], [0.3, 0.31, 0.3], [0.4, 0.31, -0.14]]) g.add(part(cone(0.085, 0.08, 8, 0.06), mid, s * x, y, z), part(box(0.022, 0.022, 0.3), dark, s * x - 0.025, y + 0.025, z + 0.17), part(box(0.022, 0.022, 0.3), dark, s * x + 0.025, y + 0.025, z + 0.17));
    });
  }
  return g;
}

/** An improvement on a planet, about 0.2 in size. `spin` turns all the time. */
export interface Building { obj: THREE.Group; spin: THREE.Object3D[] }
const lava = ink("#b5653a"), ice = ink("#cfe4f5", 0, true);
const FLAT: [number, number, number] = [Math.PI / 2, 0, 0];
export type Kind = "core" | "mine" | "shield" | "fort" | "gate";
export function makeBuilding(kind: Kind): Building {
  const g = new THREE.Group(), spin: THREE.Object3D[] = [];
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
    g.add(part(ring(0.19, 0.03, 8), hull), part(ring(0.19, 0.013, 28), light, 0, 0, 0.026), part(shape("swirl", () => new THREE.CircleGeometry(0.16, 20)), light, 0, 0, 0, [0, 0, 0], [0.7, 0.7, 1]));
    for (let i = 0; i < 4; i++) { const a = (i / 4 + 0.125) * Math.PI * 2; g.add(part(box(0.075, 0.05, 0.08), panel, Math.cos(a) * 0.19, Math.sin(a) * 0.19, 0, [0, 0, a])); }
    g.rotation.x = -0.5;
  }
  return { obj: g, spin };
}

export { clock };
export function makeWreck(): THREE.Group {
  const g = new THREE.Group();
  g.add(part(box(0.5, 0.08, 0.2), dark, 0.1, 0.18, 0, [0.4, 0.6, 0.5]), part(cone(0.13, 0.4, 5), hull, -0.3, 0.2, 0.15, [1, 0.4, 1.1]), part(box(0.2, 0.06, 0.3), hull, -0.05, 0.3, -0.32, [0.7, 1, 0.2]), part(ball(0.06, 0), ember, 0.05, 0.22, 0.1));
  return g;
}
/** A storm that hides a system, drawn once for each place in `at`. */
export const stormMaterial = (): THREE.ShaderMaterial => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { t: clock },
  vertexShader: "attribute vec4 at; varying vec2 p; flat varying float id; void main() { p = position.xz; id = floor(at.x) * 1.7 + floor(at.z); gl_Position = projectionMatrix * viewMatrix * vec4(position + at.xyz, 1.); }",
  fragmentShader: `varying vec2 p; flat varying float id; uniform float t; ${NOISE}
    void main() { float r = length(p) / .95, a = atan(p.y, p.x) + r * 3.2 - t * .5;
      float n = fbm(vec3(cos(a) * r * 3., sin(a) * r * 3., id + t * .08)), cloud = smoothstep(.22, .62, n) * smoothstep(1., .45, r);
      float bolt = smoothstep(.035, 0., abs(noise(vec3(p * 4., id + floor(t * 7.))) - .5)) * step(.8, hash(vec3(id, floor(t * 5.), 2.))) * smoothstep(.9, .3, r);
      gl_FragColor = vec4(mix(vec3(.05, .1, .09), vec3(.3, .62, .5), n * n * 1.6) + vec3(.7, 1., .85) * bolt * 1.5, max(cloud * .9, bolt)); }`,
});

const ember = ink("#ff8a3d", 0);

/** Smooth noise for all shaders below. */
export const NOISE = `
float hash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y), mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p) { float v = 0., a = .5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 7.1; a *= .5; } return v; }`;

/**
 * The black hole. Every pixel follows its own ray of light, which bends on its way past the hole. That is why you see the far side of
 * the disc above and below it. `radius` is the size of the dark part, and the disc is about 2.7 times as wide.
 */
export function makeHole(color: string, radius: number): { obj: THREE.Mesh; radius: number } {
  const size = radius / 2.45, m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    ...VEIL, defines: { STEPS: software ? 20 : 40, PACE: software ? "0.24" : "0.125" }, uniforms: { ...shared(), c: { value: new THREE.Color(color) }, size: { value: size }, light: { value: 1 } },
    // A card in front of the hole. From close by it is the whole screen, because then the light around the hole is everywhere.
    vertexShader: `uniform float size; varying vec3 w; void main() { vec3 at = modelMatrix[3].xyz, V = cameraPosition - at; float D = length(V) / size; V = normalize(V); vec3 R = normalize(cross(vec3(0., 1., 0.), V)), U = cross(V, R);
      if (D < 11.) { vec3 e = vec3((position.x + projectionMatrix[2][0]) / projectionMatrix[0][0], (position.y + projectionMatrix[2][1]) / projectionMatrix[1][1], -1.); w = cameraPosition + transpose(mat3(viewMatrix)) * e; vec4 m = projectionMatrix * viewMatrix * vec4(at, 1.); gl_Position = vec4(position.xy, D < 9. ? .9 : clamp(m.z / max(m.w, .01), -.99, .999), 1.); return; }
      w = at + (R * position.x + U * position.y) * size * 9. * D / sqrt(D * D - 81.); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
    fragmentShader: `varying vec3 w; uniform vec3 c; uniform float size, light; ${SHARED}
      void main() {
        vec3 at = vec3(0., .05, 0.), o = (cameraPosition - at) / size, d = normalize(w - cameraPosition), col = vec3(0.); float left = 1.;
        // Start close to the hole. Before that the light goes straight on.
        float b = dot(o, d), k = b * b - dot(o, o) + 81.; float miss = dot(o, o) - b * b; if (k < 0. || b > 0. && dot(o, o) > 81.) discard; vec3 p = o + d * max(0., -b - sqrt(k)), l = cross(p, d); float h = dot(l, l); bool fell = false;
        for (int i = 0; i < STEPS; i++) {
          float r = length(p); if (r < 1.) { fell = true; break; } if (r > 9.2 && dot(p, d) > 0.) break;
          float s = PACE * r; d += -1.5 * h * p / pow(r, 5.) * s; vec3 q = p + d * s;
          if (p.y * q.y < 0.) {
            vec3 x = mix(p, q, p.y / (p.y - q.y)); float e = length(x.xz), f = (e - 2.7) / 4.6;
            if (f > 0. && f < 1.) {
              float a = atan(x.z, x.x) / 6.2831853 + t * .012, a2 = a + .5 * log(e) - t * .01;
              float n = n4(vec2(a2 * 2., e * .11)).r * .6 + n4(vec2(a2 * 5., e * .34)).b * .75, band = .7 + .3 * n4(vec2(e * .21, .3)).g, thick = smoothstep(0., .05, f) * pow(1. - f, 1.7) * smoothstep(.16, .85, n * band + (1. - f) * .34);
              // The side that comes towards you is brighter.
              float to = dot(normalize(vec3(-x.z, 0., x.x)), -d) / sqrt(e), beam = pow(1. + 1.1 * to, 3.); vec3 heat = mix(c * vec3(.9, .5, .35), mix(c, vec3(1., .96, .9), .6), smoothstep(.75, .0, f));
              col += left * heat * thick * beam * (.95 + 1.3 * exp(-f * 8.)); left *= 1. - min(.94, thick * 1.2);
            }
          }
          p = q; if (left < .03) break;
        }
        float a = fell ? 1. : 1. - left, rim = smoothstep(79., 58., miss); gl_FragColor = vec4(col * light, a) * rim;
      }`,
  }));
  m.frustumCulled = false; m.renderOrder = 2;
  return { obj: m, radius };
}

/** What a skin has in the middle instead of a black hole: a flat disc. */
export function makeMiddle(skin: Skin, radius: number): { obj: THREE.Mesh; radius: number } {
  const m = new THREE.Mesh(new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2).scale(radius * 1.9, 1, radius * 1.9), new THREE.ShaderMaterial({
    ...VEIL, uniforms: shared(), vertexShader: "varying vec2 p; void main() { p = vec2(uv.x * 2. - 1., 1. - uv.y * 2.); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: `varying vec2 p; ${SHARED} ${skin.middle} void main() { vec4 c = middle(p); c.a *= smoothstep(1., .96, length(p)); gl_FragColor = vec4(c.rgb * c.a, c.a); }`,
  }));
  m.renderOrder = 2;
  return { obj: m, radius };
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
