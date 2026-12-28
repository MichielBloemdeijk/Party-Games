import * as THREE from "three";
import { makeSounds, playSound } from "../../../../core/client/audio.ts";
import { solid, software } from "../../../../core/client/device.ts";
import { WORLD, WORLD_AT, clock, patch } from "../../../../core/client/shade.ts";
import { puck } from "../../../../core/client/surface.ts";
import { G, mat } from "../shapes.ts";
import type { Place, Shot } from "../stage.ts";
import "./pub.css";

// What The Last Bitterbal, Cheers and One Too Many share: beer, glass, foam, breadcrumbs, a camera and sounds.

const HASH = "float h2(vec2 p) { return fract(sin(dot(p, vec2(41.7, 289.3))) * 43758.5); }";
/** Shapes that are made once and never thrown away. */
const shapes = new Map<string, THREE.BufferGeometry>();
export function shape(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry { let g = shapes.get(key); if (!g) shapes.set(key, (g = make())); return g; }
/** A round shape from its outline, [radius, height]. */
export const turned = (key: string, line: [number, number][], parts = 32) => shape(key, () => new THREE.LatheGeometry(line.map(([a, b]) => new THREE.Vector2(a, b)), parts));

/** Glass: nearly nothing in the middle, bright along the edges. */
export const glass = patch(solid({ color: "#eaf4ff", roughness: 0.08, transparent: true, opacity: software ? 0.3 : 0.2, depthWrite: false, side: THREE.DoubleSide }) as THREE.MeshStandardMaterial, {
  key: "pubglass", end: "float gf = pow(1. - abs(dot(normalize(vViewPosition), normal)), 3.2); outgoingLight = outgoingLight * .5 + vec3(.95, .93, .85) * gf * .8; diffuseColor.a = mix(.05, .75, gf);",
});
/** Beer with light through it, and bubbles that go up. */
export function beer(color = "#f2a01e", deep = "#a8480c"): THREE.Material {
  const key = `beer${color}${deep}`; let m = brewed.get(key);
  if (!m) brewed.set(key, (m = patch(solid({ color, roughness: 0.25, emissive: color, emissiveIntensity: 0.5 }) as THREE.MeshStandardMaterial, {
    key: "pubbeer", uniforms: { time: clock, deepBeer: { value: new THREE.Color(deep) } }, head: `${WORLD} uniform float time; uniform vec3 deepBeer; varying vec3 vMine; ${HASH}`, vertex: `${WORLD_AT} vMine = position;`,
    color: `float bf = abs(dot(normalize(vViewPosition), normalize(vNormal))); diffuseColor.rgb = mix(deepBeer, diffuseColor.rgb * 1.15, smoothstep(.1, .85, bf));
      float an = atan(vMine.z, vMine.x) * 9., up = vMine.y * 9. - time * (1.1 + h2(vec2(floor(an), 1.)) * 1.4); vec2 cell = vec2(floor(an), floor(up)), at = fract(vec2(an, up)) - .5; float on = step(.62, h2(cell)) * smoothstep(.2, .1, length(at)); diffuseColor.rgb += on * vec3(.5, .4, .2);`,
  })));
  return m;
}
const brewed = new Map<string, THREE.Material>();
export const foam = mat("#fff4dc", { rough: 0.95 });
/** A soft lump of foam of size 1. */
export const froth = () => shape("froth", () => bumpy(new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), 0.09, 5));
function bumpy(g: THREE.BufferGeometry, by: number, often: number): THREE.BufferGeometry {
  const p = g.getAttribute("position") as THREE.BufferAttribute, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); const n = v.clone().normalize(), a = n.x * often, b = n.y * often, c = n.z * often;
    v.multiplyScalar(1 + by * (Math.sin(a + 1.3 * Math.sin(b * 1.7)) * Math.sin(b * 1.3 + c) + 0.5 * Math.sin(c * 2.3 + a * 1.9) * Math.sin(b * 2.9)));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals(); return g;
}

/** A big glass of beer that stands somewhere. `full` 0..1. */
export function pint(to: THREE.Object3D, x: number, y: number, z: number, r: number, h: number, full = 0.8, mug = false, color?: string): void {
  const g = new THREE.Group(); g.position.set(x, y, z); to.add(g);
  const line: [number, number][] = [[0.01, 0], [0.78, 0], [0.84, 0.02], [0.82, 0.06], [0.8, 0.1], [0.86, 0.4], [0.97, 0.85], [1, 1], [0.95, 1], [0.92, 0.85], [0.8, 0.4], [0.74, 0.1], [0.01, 0.08]];
  const body = new THREE.Mesh(turned("pint", line, 40), glass); body.scale.set(r, h, r); body.renderOrder = 3; g.add(body);
  const top = 0.09 + full * 0.8, in_ = new THREE.Mesh(turned("pintbeer", [[0.01, 0], [0.74, 0], [0.8, 0.32], [0.92, 0.9], [0.93, 1], [0.01, 1]], 32), beer(color)); in_.scale.set(r * (0.86 + full * 0.12), h * (top - 0.09), r * (0.86 + full * 0.12)); in_.position.y = h * 0.09; in_.castShadow = true; g.add(in_);
  const head = new THREE.Mesh(froth(), foam); head.scale.set(r * 0.9, h * 0.11, r * 0.9); head.position.y = h * (top + 0.01); head.castShadow = true; g.add(head);
  if (mug) { const e = new THREE.Mesh(shape("ear", () => new THREE.TorusGeometry(1, 0.17, 12, 28, Math.PI)), glass); e.scale.set(h * 0.26, h * 0.26, h * 0.26); e.rotation.z = -Math.PI / 2; e.position.set(r * 0.88, h * 0.52, 0); e.renderOrder = 3; g.add(e); }
}

/** What a bitterbal is made of. `heat` in the uniforms goes from 0 (brown) to 1 (glows from the inside). */
export const crumbs = () => shape("crumbs", () => bumpy(new THREE.IcosahedronGeometry(1, software ? 3 : 6), 0.05, 7));
export function crust(): { m: THREE.Material; heat: { value: number }; gold: { value: number } } {
  const heat = { value: 0 }, gold = { value: 0 };
  const m = patch(solid({ color: "#c47a2c", roughness: 0.92 }) as THREE.MeshStandardMaterial, {
    key: "pubcrust", uniforms: { heat, gold }, head: `varying vec3 vMine; uniform float heat, gold; float h3(vec3 p) { return fract(sin(dot(p, vec3(41.7, 289.3, 97.1))) * 43758.5); }
      float crumb(vec3 p) { vec3 i = floor(p), f = fract(p); float d = 1.; for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) { vec3 o = vec3(x, y, z), c = i + o; vec3 q = o + vec3(h3(c), h3(c + 3.), h3(c + 7.)) - f; d = min(d, dot(q, q)); } return d; }`,
    vertex: "vMine = position;",
    color: `float a = crumb(vMine * 7.), b = crumb(vMine * 15. + 3.); float hi = 1. - smoothstep(0., .5, a), lo = smoothstep(.35, .75, a);
      vec3 base = mix(vec3(.60, .25, .055), vec3(.95, .55, .14), hi * .7 + (1. - smoothstep(0., .4, b)) * .35); base = mix(base, vec3(.28, .1, .025), lo * .8); base = mix(base, vec3(1., .6, .1) * (.5 + hi * .6), gold * .8); diffuseColor.rgb = base;`,
    normal: "float ca = crumb(vMine * 7.) * .09; vec3 dx = dFdx(vViewPosition), dy = dFdy(vViewPosition); vec3 r1 = cross(dy, normal), r2 = cross(normal, dx); float de = dot(dx, r1); normal = normalize(abs(de) * normal - sign(de) * (dFdx(ca) * r1 + dFdy(ca) * r2) * -1.);",
    light: "float cr = smoothstep(.25, .7, crumb(vMine * 7.)); totalEmissiveRadiance += vec3(1., .17, .01) * heat * (.12 + cr * 1.25) + vec3(1., .42, .04) * gold * .3;",
  });
  return { m, heat, gold };
}

/** A view on a round or a wide floor from low enough to see what is behind it. On a narrow screen it comes closer and follows you. */
export function stand(at: Place | null, o: { wide: number; deep: number; pitch: number; z?: number; up?: number; near?: number }): Shot {
  const aspect = innerWidth / Math.max(1, innerHeight), half = Math.tan((23 * Math.PI) / 180), tall = aspect < 1;
  const pitch = o.pitch * (tall ? 1.22 : 1), sin = Math.sin(pitch), cos = Math.cos(pitch), z0 = o.z ?? 0;
  // Far enough for the width at the front, and for the depth.
  const need = Math.max((o.wide / (half * aspect)) + o.deep * cos * 0.45, (o.deep * sin) / half * 0.98 + o.deep * cos * 0.6), most = tall ? (o.near ?? 17) + 10 : need, d = Math.min(need, most), follow = 1 - d / need;
  const lim = (v: number, room: number) => Math.max(-room, Math.min(room, v)), x = at ? lim(at.x, Math.max(0, (o.wide - d * half * aspect) * 0.92)) * (follow > 0.02 ? 1 : 0) + at.x * 0.05 : 0, z = z0 + (at ? at.y * (0.05 + follow * 0.55) : 0), up = o.up ?? 0;
  return { from: [x, up + sin * d, z + cos * d], to: [x, up, z] };
}

/** A round spot below something in the air. */
export const spot = (color: string, opacity: number) => { const m = new THREE.Mesh(G.spot, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false })); m.renderOrder = 2; return m; };
/** Metal of a barrel hoop, brass, dark wood: the same everywhere. */
export const brass = mat("#d9a23c", { metal: 0.75, rough: 0.28 });
export const steel = mat("#c9ced8", { metal: 0.8, rough: 0.3 });

/** A barrel that lies on its side, with the front at +x. Radius 1, length 2.4. */
export function barrel(to: THREE.Object3D, wood: THREE.Material, dark: THREE.Material): THREE.Group {
  const g = new THREE.Group(), body = new THREE.Mesh(turned("barrel", [[0.01, -1.16], [0.8, -1.16], [0.8, -1.2], [0.86, -1.2], [0.95, -0.6], [1, 0], [0.95, 0.6], [0.86, 1.2], [0.8, 1.2], [0.8, 1.14], [0.01, 1.14]], 28), wood);
  body.castShadow = body.receiveShadow = true; g.add(body);
  for (const [y, r] of [[-1.02, 0.9], [-0.52, 0.975], [0.52, 0.975], [1.02, 0.9]]) { const h = new THREE.Mesh(puck(r + 0.015, 0.13, 0.02, 28), dark); h.position.y = y; h.castShadow = true; g.add(h); }
  g.rotation.z = -Math.PI / 2; const o = new THREE.Group(); o.add(g); to.add(o); return o;
}

type Wave = (t: number, noise: () => number) => number;
const TAU = Math.PI * 2, tone = (f: number, t: number) => Math.sin(TAU * f * t), fade = (t: number, k: number) => Math.exp(-t * k);
const MAKE = {
  /** Teeth through a crust. */
  crunch: [0.24, (t, n) => n() * (fade(t, 26) + (t > 0.05 ? fade(t - 0.05, 34) * 0.8 : 0) + (t > 0.1 ? fade(t - 0.1, 40) * 0.6 : 0)) * 0.55 * (0.4 + 0.6 * Math.abs(tone(47, t)))],
  /** Two thick glasses. */
  clink: [0.9, (t, n) => (tone(1870, t) * fade(t, 6) + tone(2790, t) * fade(t, 8) * 0.7 + tone(4310, t) * fade(t, 13) * 0.4) * 0.34 + n() * fade(t, 130) * 0.5 + tone(170, t) * fade(t, 40) * 0.5],
  /** Beer from a tap, or on the floor. */
  pour: [0.4, (t, n) => n() * 0.16 * Math.sin((Math.PI * t) / 0.4) + tone(320 + 140 * Math.sin(t * 40), t) * 0.12 * Math.sin((Math.PI * t) / 0.4)],
  splash: [0.45, (t, n) => n() * fade(t, 11) * 0.5 * (0.6 + 0.4 * tone(23, t)) + tone(240 - 260 * t, t) * fade(t, 20) * 0.4],
  /** Shoes that find nothing to hold on to. */
  slip: [0.4, (t) => Math.sin(TAU * (500 * t + 1900 * t * t)) * 0.35 * Math.sin((Math.PI * t) / 0.4)],
  /** Everybody together: hey! */
  cheer: [1.1, (t, n) => { let s = 0; for (let i = 0; i < 7; i++) { const f = (130 + i * 31) * (1 + 0.12 * Math.sin(Math.min(1, t * 5) * 1.6)); s += (tone(f, t + i * 0.013) + 0.6 * tone(f * 2.02, t) + 0.4 * tone(f * 3.9, t)) / 11; } return (s + n() * 0.05) * Math.min(1, t * 14) * Math.min(1, (1.1 - t) * 3) * 0.8; }],
  /** Out of the fryer. */
  pop: [0.22, (t, n) => Math.sin(TAU * (180 * t + 900 * t * t)) * fade(t, 13) * 0.8 + n() * fade(t, 60) * 0.3],
  /** A fat hand on a table. */
  thud: [0.5, (t, n) => (tone(62 - 20 * t, t) * fade(t, 9) + n() * fade(t, 45) * 0.4) * 0.9],
  hmm: [0.7, (t) => (tone(118 + 26 * Math.sin(t * 5), t) + tone(236 + 52 * Math.sin(t * 5), t) * 0.5 + tone(354, t) * 0.2) * 0.42 * Math.sin((Math.PI * t) / 0.7)],
  /** A steel cable that gives up. */
  snap: [1, (t, n) => n() * fade(t, 70) * 0.9 + (Math.sin(TAU * (900 * t - 500 * t * t)) * 0.4 + tone(1350, t) * 0.2) * fade(t, 5) * (0.5 + 0.5 * tone(19, t))],
  /** An old lift that starts. */
  motor: [1.7, (t, n) => (Math.sign(tone(46 + Math.min(30, t * 26), t)) * 0.16 + tone(92 + t * 24, t) * 0.2 + n() * 0.03) * Math.min(1, t * 5) * Math.min(1, (1.7 - t) * 3)],
  crash: [1.3, (t, n) => n() * fade(t, 4.5) * 0.7 + tone(48, t) * fade(t, 6) * 0.8 + (t > 0.22 ? n() * fade(t - 0.22, 9) * 0.4 : 0) + tone(620, t) * fade(t, 7) * 0.12],
  kick: [0.25, (t, n) => tone(150 - 200 * t, t) * fade(t, 22) * 0.9 + n() * fade(t, 60) * 0.35],
} satisfies Record<string, [seconds: number, wave: Wave]>;
const made = new Map<string, AudioBuffer[]>();
export function pubSound(name: keyof typeof MAKE, near = 1, speed = 1): void {
  let list = made.get(name);
  if (!list?.length) { const [time, wave] = MAKE[name] as [number, Wave]; made.set(name, (list = makeSounds((rate) => Float32Array.from({ length: Math.floor(rate * time) }, (_, i) => Math.max(-1, Math.min(1, wave(i / rate, () => Math.random() * 2 - 1)))), 2))); }
  playSound(list, near * 0.8, speed);
}
