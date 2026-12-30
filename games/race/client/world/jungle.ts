import * as THREE from "three";
import { software } from "../../../../core/client/device.ts";
import { LOOKS } from "../../../../core/client/light.ts";
import { water } from "../../../../core/client/nature.ts";
import { clock } from "../../../../core/client/shade.ts";
import { skyline } from "../../../../core/client/sky.ts";
import { nearest, type Path, type Track } from "../../track.ts";
import { TREE } from "../../tracks/jungle.ts";
import { drift, floorOf, Leaves, verge } from "./green.ts";
import { Kit, kitMaterial, rgb, type Paint, type RGB, type Steps, type V3 } from "./kit.ts";
import { bow, landOf, lines, sweep } from "./land.ts";
import { oldRoad } from "./oldroad.ts";
import { paper, plain, signs } from "./paper.ts";
import type { Yard } from "./parts.ts";
import type { Site } from "./place.ts";
import { palm, stall, stone, tube } from "./shapes.ts";

// A temple in the jungle on a warm morning: the biggest tree there is, a rope bridge over a gorge, waterfalls, a stone giant who swallows the road, and
// monkeys who came to watch.

const S = signs({
  aaah: plain("SAY AAAH!", "#5b1f2f", "#ffe9b0", undefined, { edge: "#2b0c14" }), elephant: plain("MAX 1 ELEPHANT", "#ffd23d", "#2a1c10"),
  gate: plain("TREE GATE", "#2f5a24", "#eaffb0", undefined, { edge: "#173312" }), bananas: plain("BANANA BANK", "#ffe14a", "#5a3a10"), feed: plain("DON'T FEED DRIVERS", "#f4f6ff", "#d8323f"),
  curse: plain("CURSES: 50% OFF", "#5a1fae", "#ffe08a"), gifts: plain("EXIT VIA GIFT SHOP", "#12b886", "#ffffff"), vine: plain("THIS IS NOT A VINE", "#24502c", "#b8ff8a"), map: plain("MAP? WHAT MAP?", "#e8d2a0", "#6a3b1e"), lost: plain("LOST CITY FOUND", "#7a3b1e", "#ffe6b8"),
});
const LOW = -5, BRIDGE = [1096, 1190] as const, TEMPLE = [1206, 1369] as const;
const STONE = ["#8f9288", "#80847b", "#9ea095", "#727870"], MOSS = "#7fb03e", GOLD = "#ffcf3d", FIRE = "#ffae4a", RUNE = "#3dffd0", WOOD = "#8a5c36", LEAF = ["#4f9a38", "#3a853c", "#6cae3c", "#2f7644", "#85b844"];
/** The water: two arms that fall off the cliff, a lake below the temple, and one river that leaves below the first straight. */
const RIVER: (readonly [number, number])[][] = [[[46, -424], [44, -330], [14, -240], [-50, -186]], [[122, -424], [70, -384], [45, -346]], [[-214, -424], [-206, -340], [-178, -271], [-120, -212], [-70, -170]], [[-70, -160], [-74, -60], [-70, 0], [-62, 90], [-40, 200], [-60, 700]]], LAKE = { x: -72, z: -158, r: 46 };
const lineTo = (x: number, z: number, list: readonly (readonly [number, number])[]) => { let least = Infinity; for (let i = 0; i + 1 < list.length; i++) { const [ax, az] = list[i], bx = list[i + 1][0] - ax, bz = list[i + 1][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz))); least = Math.min(least, Math.hypot(x - ax - bx * t, z - az - bz * t)); } return least; };
const ease = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const toWater = (x: number, z: number) => Math.min(...RIVER.map((r) => lineTo(x, z, r)), Math.max(0, Math.hypot(x - LAKE.x, z - LAKE.z) - LAKE.r));

/** The land follows the road that is near and stays below it. To the north it is a cliff, and the water cuts deep into it. */
function shapeOf(t: Track): (x: number, z: number) => number {
  const at: [number, number, number, number][] = []; for (const p of t.paths) for (let i = 0; i < p.n; i += 3) { const wide = p.half[i] + Math.max(p.left[i], p.right[i]); at.push([p.x[i], p.y[i], Math.min(p.z[i], p.z[(i + 2) % p.n], p.z[(i + p.n - 2) % p.n]) - Math.abs(p.tilt[i]) * wide, wide]); }
  return (x, z) => {
    let sum = 0, w = 0, free = Infinity, top = Infinity;
    for (const [a, b, h, wide] of at) { const d = Math.sqrt((a - x) * (a - x) + (b - z) * (b - z)), f = d - wide, e = d > 3 ? d : 3, k = 1 / (e * e * e); sum += h * k; w += k; if (f < free) free = f; if (f < 17) top = Math.min(top, h - 0.6 + Math.max(0, f - 11) * 0.8); }
    let y = sum / w - 0.8 + ease(12, 60, free) * (2 + 4 * Math.sin(x * 0.023 + 1) * Math.cos(z * 0.019) + 2 * Math.sin(x * 0.06 + z * 0.045)) + ease(70, 240, free) * 10;
    const cliff = ease(-402, -430, z + 9 * Math.sin(x * 0.045) + 5 * Math.sin(x * 0.11)); y += (54 + 6 * Math.sin(x * 0.02) - y) * cliff;
    if (top < y) y = top;
    const wet = toWater(x, z) + Math.sin(x * 0.11 + z * 0.09) * 1.6; return LOW - 2.4 + (Math.max(y, Math.min(top, LOW + 0.5)) - LOW + 2.4) * ease(8, 22, wet);
  };
}

// ---------------------------------------------------------------- what grows here

/** Leaves are cool in the shade and almost yellow in the sun. */
const SUN = ["#86cc42", "#6cba46", "#a8d83e", "#5cae50", "#c4dc4a"], leafy = (i: number): Paint => ({ color: LEAF[i % 5], sun: SUN[i % 5] });
/** A tree as high as a house: a trunk with roots like walls, and a crown like an umbrella, so that you see the road below it. */
function giant(k: Kit, green: Leaves, rnd: () => number, x: number, y: number, z: number, h: number, R: number, fine = 1): void {
  if (software) fine = 0; k.put(x, y, z, rnd() * 6.3); const r = 0.45 + h * 0.04, bark: Paint = { color: ["#8d7350", "#7c6a50", "#9a8058"][Math.floor(rnd() * 3)], foot: 0.7 };
  k.round(0, 0, 0, [[r * 1.45, -2], [r, h * 0.2], [r * 0.72, h * 0.75], [r * 0.95, h + 0.5]], 7, bark);
  for (let i = 0; i < 4; i++) { const a = i * 1.571 + rnd() * 0.6, c = Math.cos(a), s = Math.sin(a), far = r * (3 + rnd()), A: V3 = [c * r * 0.6, h * 0.28, s * r * 0.6], B: V3 = [c * far - s * 0.25, -1.2, s * far + c * 0.25], C: V3 = [c * r * 0.5 - s * 0.5, -1.2, s * r * 0.5 + c * 0.5], D: V3 = [c * far + s * 0.25, -1.2, s * far - c * 0.25], E: V3 = [c * r * 0.5 + s * 0.5, -1.2, s * r * 0.5 - c * 0.5]; k.tri(C, B, A, bark); k.tri(D, E, A, bark); }
  const n = 3, tone = Math.floor(rnd() * 5); for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + rnd() * 0.5, d = R * (0.48 + rnd() * 0.14), q = R * (0.56 + rnd() * 0.13), up = h + rnd() * R * 0.22; green.ball(k, Math.cos(a) * d, up, Math.sin(a) * d, q, leafy(tone + i), 0.52, fine, 0.5); if (i % 2) k.beam([0, h * 0.72, 0], [Math.cos(a) * d, up, Math.sin(a) * d], r * 0.5, bark); else { const l = 5 + rnd() * 7, x = Math.cos(a) * d * 1.2, z = Math.sin(a) * d * 1.2; k.beam([x, up, z], [x, up - l, z], 0.2, { color: "#4c7a34" }); k.round(x, up - l - 0.6, z, [[0, 0], [0.42, 0.6], [0, 1.3]], 4, { color: LEAF[(i + tone) % 5] }); } }
  green.ball(k, 0, h + R * 0.27, 0, R * 0.62, leafy(tone + 2), 0.55, software ? 0 : 1, 0.6);
}
/** Large leaves from one point, as a fern or a banana plant has them. */
function fan(k: Kit, rnd: () => number, x: number, y: number, z: number, size: number, color: string, n = 6): void {
  k.put(x, y, z, rnd() * 6.3, size); for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + rnd() * 0.5, c = Math.cos(a), s = Math.sin(a), up = 0.9 + rnd() * 0.7, l = 1 + rnd() * 0.4, p = (t: number, w: number): V3 => [c * l * t * 1.5 - s * w, up * Math.sin(t * 2.1) * 1.25, s * l * t * 1.5 + c * w], q: Paint = { color, foot: 0.62 }, d: Paint = { color, foot: 0.5 };
    k.quad(p(0, 0.05), p(0.55, 0.36), p(0.55, -0.36), p(0, -0.05), q); k.quad(p(0.55, 0.36), p(1.1, 0.03), p(1.1, -0.03), p(0.55, -0.36), q); k.quad(p(0, -0.05), p(0.55, -0.36), p(0.55, 0.36), p(0, 0.05), d); k.quad(p(0.55, -0.36), p(1.1, -0.03), p(1.1, 0.03), p(0.55, 0.36), d); }
}
const FLOWERS = ["#ff5f9a", "#ff8a2b", "#ffe14a", "#c86bff", "#ff4a4a"];
function flower(k: Kit, rnd: () => number, x: number, y: number, z: number): void { const color = FLOWERS[Math.floor(rnd() * 5)]; for (let i = 0; i < 2; i++) { const a = rnd() * 6.3, h = 0.6 + rnd() * 0.7; k.put(x + Math.cos(a) * 0.5, y, z + Math.sin(a) * 0.5); k.tri([-0.06, -0.1, 0], [0.06, -0.1, 0], [0, h + 0.1, 0], { color: "#3f8a3a" }); k.tri([0.06, -0.1, 0], [-0.06, -0.1, 0], [0, h + 0.1, 0], { color: "#3f8a3a" }); k.round(0, h, 0, [[0.06, 0], [0.42, 0.26], [0.1, 0.2]], 5, (_, j) => ({ color: j % 2 ? color : "#fff3dc", glow: 0.25 })); } }

/** A monkey that looks towards +z. The giant ones are made of stone. */
function monkey(k: Kit, fur: string, skin: string, arms: "up" | "knees" | "point", o: { eye?: Paint; detail?: number } = {}): void {
  const f: Paint = { color: fur }, c: Paint = { color: skin }, d = o.detail ?? 0; k.ball(0, 0.42, 0, 0.36, f, 1.15, d); k.ball(0, 0.41, 0.12, 0.28, c, 1.05, d); k.ball(0, 1.02, 0.02, 0.33, f, 0.95, Math.max(1, d)); k.ball(0, 0.97, 0.14, 0.25, c, 0.85, d); k.ball(0, 0.87, 0.3, 0.15, c, 0.75, d);
  for (const e of [-1, 1]) { k.ball(e * 0.35, 1.04, 0, 0.13, c, 1, d); k.ball(e * 0.1, 1.04, 0.36, 0.05, o.eye ?? { color: "#17131f" }, 1.3, 0); k.ball(e * 0.27, 0.1, 0.3, 0.14, f, 0.8, d); k.beam([e * 0.2, 0.2, 0], [e * 0.34, 0.34, 0.24], 0.17, f);
    const way = arms === "point" ? (e > 0 ? "up" : "side") : arms, hand: V3 = way === "up" ? [e * 0.56, 1.32, 0.06] : way === "side" ? [e * 0.95, 0.78, 0.12] : [e * 0.32, 0.38, 0.36]; k.beam([e * 0.27, 0.62, 0], hand, 0.12, f); k.ball(...hand, 0.11, c, 1, d); }
  const tail: V3[] = [[0, 0.12, -0.3], [0.1, 0.1, -0.6], [0.25, 0.35, -0.78], [0.2, 0.68, -0.72], [0.05, 0.66, -0.6]]; for (let i = 0; i < 4; i++) k.beam(tail[i], tail[i + 1], 0.08, f);
}
/** A post of old stone with a fire on it. */
function torch(y: Yard, s: number, side: number, p: Path = y.main): void {
  if (p.hole[nearest(p, s)]) return; const q = y.at(s, side * (y.wall(s, side, p) + 0.95), 0, p); if (y.blocks(q.x, q.z, q.y, p)) return; const k = y.kit, foot = Math.max(-9, Math.min(0, y.ground(q.x, q.z, q.y) - q.y));
  k.put(q.x, q.y, q.z, q.turn); k.box(0, foot - 0.4, 0, 0.85, 2.5 - foot, 0.85, { color: STONE[1] }, { tip: 0.78 }); k.box(0, 2.1, 0, 1.05, 0.3, 1.05, { color: STONE[2] }); flame(y, 0, 2.4, 0, 1, q.y);
}
/** Orange fire turns pink where the sun makes it too bright, so the outside is almost yellow. */
function flame(y: Yard, x: number, h: number, z: number, size = 1, floor?: number): void { const k = y.kit; k.round(x, h, z, [[0.2 * size, 0], [0.42 * size, 0.3 * size]], 6, { color: "#4a3a2e" }); k.round(x, h + 0.28 * size, z, [[0.34 * size, 0], [0.38 * size, 0.3 * size], [0, 1.15 * size]], 5, { color: "#ff9c10", glow: 0.45, foot: 1 }); k.round(x, h + 0.3 * size, z, [[0.4 * size, 0], [0, 0.6 * size]], 4, { color: "#ffc400", glow: 0.8, foot: 1 }); const [a, b, c] = k.world(x, h + 0.7 * size, z); y.lamp(a, b, c, FIRE, { size: 1.9 * size, power: 1.6, reach: 15, bright: 0.5, floor }); }
/** An old tower in steps, with a door that glows. `turn` is where the door looks. */
function ruin(y: Yard, x: number, h: number, z: number, turn: number, wide: number, steps: number): void {
  const { kit: k, rnd } = y; k.put(x, h, z, turn); let w = wide, up = -4; for (let i = 0; i < steps; i++) { const tall = i ? wide * 0.24 : wide * 0.3 + 4; k.box(0, up, 0, w, tall, w, { color: STONE[(i + 1) % 4] }, { tip: 0.94 }); k.box(0, up + tall - 0.5, 0, w * 1.02, 0.7, w * 1.02, { color: i % 2 ? STONE[2] : MOSS }); up += tall; w *= 0.78; }
  k.box(0, up, 0, w * 0.8, wide * 0.2, w * 0.8, { color: STONE[0] }); k.box(0, up + wide * 0.2, 0, w, wide * 0.06, w, { color: STONE[2] }); k.box(0, up + wide * 0.26, 0, w * 0.7, wide * 0.14, w * 0.7, { color: STONE[3] }, { tip: 0.3 }); k.quad([-w * 0.14, up + 0.2, w * 0.4 + 0.06], [w * 0.14, up + 0.2, w * 0.4 + 0.06], [w * 0.14, up + wide * 0.15, w * 0.4 + 0.06], [-w * 0.14, up + wide * 0.15, w * 0.4 + 0.06], { color: FIRE, glow: 2.2 });
  for (let i = 0; i < 7; i++) k.quad([-w * 0.3, -1 + (i * up) / 7, wide * (0.53 - i * 0.032)], [w * 0.3, -1 + (i * up) / 7, wide * (0.53 - i * 0.032)], [w * 0.3, -1 + ((i + 1) * up) / 7, wide * (0.5 - i * 0.032)], [-w * 0.3, -1 + ((i + 1) * up) / 7, wide * (0.5 - i * 0.032)], { color: STONE[i % 2 ? 2 : 0] }); for (let i = 0; i < 5; i++) { const a = rnd() * 6.3; k.ball(Math.cos(a) * wide * 0.5, rnd() * up * 0.5, Math.sin(a) * wide * 0.5, 0.8 + rnd() * 1.6, { color: LEAF[i % 5] }, 0.7, 0, 0.5); }
}

// ---------------------------------------------------------------- light and water that move

/** Falling water: from a place at the top to one at the foot. All of them are one shape. */
function falls(list: { from: V3; to: V3; wide: number }[]): THREE.Mesh {
  const at: number[] = [], uv: number[] = [], index: number[] = []; for (const { from, to, wide } of list) { const dx = to[0] - from[0], dz = to[2] - from[2], l = Math.hypot(dx, dz) || 1, sx = dz / l, sz = -dx / l, n = 10, high = from[1] - to[1]; for (let i = 0; i <= n; i++) { const t = i / n, out = Math.sqrt(t), w = wide * (0.5 + 0.12 * t); for (const e of [-1, 1]) { at.push(from[0] + dx * out + sx * w * e, from[1] - high * t * t * 0.35 - high * t * 0.65, from[2] + dz * out + sz * w * e); uv.push(((e + 1) / 2) * (wide / 9), t * (high / 30)); } if (i) { const k = at.length / 3; index.push(k - 4, k - 3, k - 2, k - 3, k - 1, k - 2); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index);
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]), vertexShader: "varying vec2 q;\n#include <fog_pars_vertex>\nvoid main() { q = uv; vec4 mvPosition = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}",
    fragmentShader: "varying vec2 q; uniform float time;\n#include <fog_pars_fragment>\nfloat r(float x) { return fract(sin(x * 91.7) * 4375.5); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(r(i.x + i.y * 57.), r(i.x + 1. + i.y * 57.), f.x), mix(r(i.x + i.y * 57. + 57.), r(i.x + i.y * 57. + 58.), f.x), f.y); } void main() { float a = n(vec2(q.x * 11., q.y * 5. - time * 2.4)), b = n(vec2(q.x * 27., q.y * 8. - time * 3.6)), k = a * .6 + b * .4; vec3 c = mix(vec3(.24, .66, .68), vec3(.92, 1., .97), smoothstep(.28, .66, k)); gl_FragColor = vec4(c, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>\n}" });
  m.uniforms.time = clock; const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; return mesh;
}
/** Beams of sun between the trees, and mist above the water: soft pieces of light that turn towards you. One draw call. */
function air(beams: V3[], mist: { at: V3; size: number }[]): THREE.Mesh {
  const g = new THREE.InstancedBufferGeometry(), all = [...beams.map((p) => [...p, 0, 0]), ...mist.map((m) => [...m.at, m.size, 1])], at = new Float32Array(all.length * 4), kind = new Float32Array(all.length); all.forEach((v, i) => { at.set([v[0], v[1], v[2], v[3]], i * 4); kind[i] = v[4]; });
  g.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute("at", new THREE.InstancedBufferAttribute(at, 4)); g.setAttribute("kind", new THREE.InstancedBufferAttribute(kind, 1)); g.instanceCount = all.length;
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { time: clock },
    vertexShader: "attribute vec4 at; attribute float kind; uniform float time; varying vec2 q; varying float k_, a_; void main() { q = vec2(position.x, position.y); k_ = kind; float id = fract(at.x * .137 + at.z * .071); vec3 way = normalize(vec3(-.62, .84, -.06)), p; float far = distance(at.xyz, cameraPosition); vec3 see = normalize(at.xyz - cameraPosition); if (kind < .5) { vec3 side = normalize(cross(way, see)); p = at.xyz + way * position.y * 34. + side * position.x * (1.6 + 2.4 * id); a_ = (.5 + .5 * sin(time * .35 + id * 40.)) * .5 + .5; a_ *= smoothstep(12., 34., far) * smoothstep(300., 150., far) * .42; } else { vec3 side = normalize(vec3(-see.z, 0., see.x)); p = at.xyz + side * (position.x + .12 * sin(time * .2 + id * 30.)) * at.w * 1.5 + vec3(0., (position.y - .5) * at.w, 0.); a_ = smoothstep(16., 60., far) * smoothstep(620., 300., far) * .3; } gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }",
    fragmentShader: "varying vec2 q; varying float k_, a_; void main() { float a; if (k_ < .5) a = pow(max(0., 1. - abs(q.x)), 1.6) * smoothstep(0., .25, q.y) * smoothstep(1., .55, q.y); else { vec2 p = vec2(q.x, q.y * 2. - 1.); a = pow(max(0., 1. - dot(p, p)), 1.7); } gl_FragColor = vec4(mix(vec3(1., .9, .5), vec3(.8, .95, .85), k_) * a * a_, 1.); }" });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 4; mesh.matrixAutoUpdate = false; return mesh;
}
/** Butterflies next to the road, and parrots that fly over it. */
function wings(list: { at: V3; size: number; round: number; color: string }[]): THREE.Mesh {
  const g = new THREE.InstancedBufferGeometry(), at = new Float32Array(list.length * 4), more = new Float32Array(list.length * 4), c = new THREE.Color(); list.forEach((b, i) => { at.set([...b.at, b.size], i * 4); c.set(b.color); more.set([c.r, c.g, c.b, b.round], i * 4); });
  g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, -0.45, 0, 0, 0.5, 1, 0, -0.3, 0, 0, 0.5, 1.1, 0, 0.45, 1, 0, -0.3, 0, 0, -0.45, -1, 0, -0.3, 0, 0, 0.5, 0, 0, 0.5, -1, 0, -0.3, -1.1, 0, 0.45, -0.1, 0.02, -0.9, 0.1, 0.02, -0.9, 0, 0.02, 0.8], 3)); g.setAttribute("at", new THREE.InstancedBufferAttribute(at, 4)); g.setAttribute("more", new THREE.InstancedBufferAttribute(more, 4)); g.instanceCount = list.length;
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]),
    vertexShader: "attribute vec4 at, more; uniform float time; varying vec3 c; varying float w;\n#include <fog_pars_vertex>\nvoid main() { float id = fract(at.x * .37 + at.z * .11) * 6.28, big = step(8., more.w), t = time * mix(.7, .16, big) + id, f = sin(time * mix(17., 9., big) + id * 9.) * .95; vec3 p = position * at.w; w = abs(position.x); p.y += abs(position.x) * f * at.w; float a = -t, s = sin(a), k = cos(a); p.xz = vec2(p.x * k - p.z * s, p.x * s + p.z * k); p += at.xyz + vec3(cos(t) * more.w, sin(t * 2.3) * more.w * .18, -sin(t) * more.w); c = more.rgb * (.75 + .35 * f * sign(position.x)); vec4 mvPosition = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}",
    fragmentShader: "varying vec3 c; varying float w;\n#include <fog_pars_fragment>\nvoid main() { gl_FragColor = vec4(mix(c * 1.25, c * .45, smoothstep(.72, .8, w)), 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>\n}" });
  m.uniforms.time = clock; const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; return mesh;
}

// ---------------------------------------------------------------- the big things

/** The biggest tree there is. The shortcut goes through its trunk, and high above the road is its crown, with lanterns in it. */
function greatTree(y: Yard, green: Leaves, high: (x: number, z: number) => number): void {
  const { kit: k, rnd, t } = y, p = t.paths[1], c = S(), base = high(TREE.x - 20, TREE.y), bark = ["#8f6f4a", "#7f6242", "#9b7a52", "#745a3e"]; let mid = 0, least = Infinity; for (let i = 0; i < p.n; i++) { const d = Math.hypot(p.x[i] - TREE.x, p.y[i] - TREE.y); if (d < least) { least = d; mid = i * p.step; } }
  const o = y.at(mid, 0, 0, p), N = 22, rings: [number, number][] = [[19, -4], [16, 2], [13.6, 7.5], [12, 13], [10.4, 22], [9.4, 32], [10.5, 42]], H = 8.4; k.put(o.x, o.y, o.z, o.turn); // along the shortcut is x now
  const ring = (j: number, i: number): V3 => { const a = (i / N) * 6.2832, r = rings[j][0] * (1 + 0.1 * Math.sin(i * 2.86) * (1 - j / 9)); return [Math.cos(a) * r, rings[j][1], Math.sin(a) * r]; };
  const door = (i: number) => { const a = ((i + 0.5) / N) * 6.2832; return Math.abs(Math.sin(a)) < 0.52; };
  for (let j = 0; j + 1 < rings.length; j++) for (let i = 0; i < N; i++) { if (j < 2 && door(i)) continue; k.quad(ring(j, i + 1), ring(j, i), ring(j + 1, i), ring(j + 1, i + 1), { color: bark[(i * 3 + (i >> 2)) % 4], foot: j ? 1 : 0.7 }); }
  // The gate: wood all round, and a frame of light.
  const half = (s: number) => y.wall(s, 1, p) + 0.5, R = 15.5; sweep(k, p, mid - R, mid + R, 3.9, (s) => bow(half(s), 6.6, 8, -0.8, 0.7), (_, j) => ({ color: ["#6b5138", "#7a5e40", "#634a33", "#735839"][(j * 3) % 4] }));
  for (const way of [-1, 1]) { const q = y.at(mid + way * R, 0, 0, p), h = half(mid + way * R), inn = bow(h, 6.6, 8, -0.8, 0.7), out = bow(9.6, H, 8, -3, 0.6); k.put(q.x, q.y, q.z, q.turn + (way < 0 ? 0 : Math.PI)); for (let j = 0; j < 8; j++) { const f = (v: [number, number], x: number): V3 => [x, v[1], v[0]]; k.quad(f(inn[j + 1], 0), f(inn[j], 0), f(out[j], 1.5), f(out[j + 1], 1.5), { color: bark[j % 4] }); k.quad(f(out[j + 1], 1.5), f(out[j], 1.5), f(out[j], 7), f(out[j + 1], 7), { color: bark[(j + 1) % 4] }); }
    const ringL = bow(h - 0.1, 6.4, 10, 0.2, 0.7); for (let j = 0; j < 10; j++) k.beam([-0.15, ringL[j][1], ringL[j][0]], [-0.15, ringL[j + 1][1], ringL[j + 1][0]], 0.28, { color: "#d8ff6a", glow: 2.2 }); const [lx, ly, lz] = k.world(-2, 5.4, 0); y.lamp(lx, ly, lz, "#d8ff8a", { size: 3, power: 1.5, reach: 18, bright: 0.25, floor: q.y }); k.box(-0.5, 7.2, 0, 0.3, 2, 7.8, { color: "#4a2f1a" }); k.quad([-0.68, 7.35, -3.6], [-0.68, 7.35, 3.6], [-0.68, 9.05, 3.6], [-0.68, 9.05, -3.6], { color: "#ffffff", cell: c.gate, glow: 0.9 }); }
  for (let s = mid - 9; s < mid + 12; s += 9) { const q = y.at(s, 0, 5.6, p); k.put(q.x, q.y, q.z); k.ball(0, 0, 0, 0.4, { color: "#ffd98a", glow: 3.4 }, 1.2, 0); y.light.add(q.x, q.y - 0.5, q.z, "#ffd08a", 1.8, 13); }
  // Roots that crawl away from it, never over a road, and thin where they start next to the gate.
  k.put(TREE.x, 0, TREE.y); for (let i = 0; i < 11; i++) { const a = (i / 11) * 6.283 + 0.2, far = 26 + rnd() * 6, line: V3[] = [], room: number[] = []; let ok = true; for (let n = 0; n <= 5; n++) { const d = 12 + ((far - 12) * n) / 5, b = a + Math.sin(n * 1.3 + i) * 0.07, x = Math.cos(b) * d, z = Math.sin(b) * d; const f = y.free(TREE.x + x, TREE.y + z); if (n && f < 3.4) ok = false; room.push(Math.max(0.05, f - 0.7)); line.push([x, high(TREE.x + x, TREE.y + z) + (n < 5 ? 5.4 * (1 - n / 5) ** 1.8 : -1), z]); } if (ok) tube(k, line, (u) => Math.min(2.3 * (1 - u) + 0.5, room[Math.round(u * 5)]), 6, (n, j) => ({ color: j === 3 ? MOSS : bark[(n + j) % 4] })); }
  // Branches, the crown, and what hangs in it.
  k.put(TREE.x, base, TREE.y); const LAMPS = ["#ffb04a", "#ff6f9a", "#ffe27a", "#6ff0d0"]; for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283 + 0.3, d = 27 + (i % 3) * 5, h = 47 + (i % 2) * 5, x = Math.cos(a) * d, z = Math.sin(a) * d; tube(k, [[Math.cos(a) * 5, 33, Math.sin(a) * 5], [Math.cos(a) * d * 0.5, 42, Math.sin(a) * d * 0.5], [x, h, z]], (u) => 2.6 - 1.5 * u, 6, (n, j) => ({ color: bark[(n + j) % 4] })); k.ball(x, h + 3, z, 13.5 + (i % 3) * 2, { color: LEAF[i % 5] }, 0.55, software ? 1 : 2, 0.5); const x2 = x * 0.82, z2 = z * 0.82, low = 27 + (i * 5) % 9; k.beam([x2, h, z2], [x2, low, z2], 0.12, { color: "#5f7a3a" }); k.ball(x2, low - 1, z2, 1.25, { color: LAMPS[i % 4], glow: 2.6 }, 1.15, 1, 1); y.glows.push({ x: TREE.x + x2, y: base + low - 1, z: TREE.y + z2, color: LAMPS[i % 4], size: 4.6, power: 0.45, floor: -400 }); }
  for (const [x, h, z, r] of [[0, 60, 0, 20], [14, 57, 12, 15], [-15, 58, 8, 15], [2, 57, -17, 15]] as const) green.ball(k, x, h, z, r, leafy(Math.round(r + h)), 0.6, software ? 1 : 2, 0.6);
  // Houses against the trunk, with a stair around it.
  for (let i = 0; i < 30; i++) { const a = i * 0.32 + 2, h = 9 + i * 0.75, r = 12.3 - i * 0.07; k.put(TREE.x, base, TREE.y, a); k.box(r + 0.6, h, 0, 3, 0.3, 2.6, { color: WOOD }, { under: true }); if (!(i % 3)) k.beam([r - 1, h - 2.6, 0], [r + 2, h, 0], 0.3, { color: "#6a4528" }); k.beam([r + 2, h + 0.3, 0], [r + 2, h + 1.4, 0], 0.14, { color: "#6a4528" }); }
  for (const [a, h] of [[0.4, 20], [2.4, 26], [4.5, 21]] as const) { k.put(TREE.x, base, TREE.y, a); k.box(13.4, h, 0, 8, 0.5, 8.5, { color: "#6a4528" }, { under: true }); k.beam([8, h - 5, 0], [16, h, 0], 0.7, { color: "#6a4528" }); k.box(13.2, h + 0.5, 0, 5, 3.6, 5.6, { color: WOOD }); k.box(13.2, h + 4.1, 0, 7.4, 2.8, 8, { color: "#c9a14a" }, { tip: 0.1, tipX: 0.5 }); for (const e of [-1.4, 1.4]) k.quad([15.75, h + 1.5, e + 0.7], [15.75, h + 1.5, e - 0.7], [15.75, h + 3.1, e - 0.7], [15.75, h + 3.1, e + 0.7], { color: "#ffdc94", glow: 2 }); }
}

/** Planks and ropes over the gorge, between four posts. On Max the road itself has the planks, see oldroad.ts, and the floor of the temple too. */
function ropeBridge(y: Yard): void {
  const { kit: k, rnd, main } = y, [A, B] = BRIDGE, c = S(), rope: Paint = { color: "#d9b878" }, pole: Paint = { color: "#7a5230" }, L = B - A;
  for (let s = A, i = 0; s < B - 0.4; s += 0.92, i++) { const w = y.at(s + 0.4, 0), l = y.wall(s, 1) + 0.4 + rnd() * 0.4, h = 0.045; k.put(w.x, w.y, w.z, w.turn); const q: Paint = { color: ["#94754f", "#866843", "#a08259", "#7a5f3f"][Math.floor(rnd() * 4)] }; if (software) { k.quad([-0.4, h, l], [0.4, h, l], [0.4, h, -l], [-0.4, h, -l], q); k.quad([0.4, h, l], [0.52, h, l], [0.52, h, -l], [0.4, h, -l], { color: "#2e2418" }); } if (i % 4 === 0) k.box(0, -0.75, 0, 0.45, 0.6, l * 2 + 0.6, pole, { under: true }); }
  for (const side of [-1, 1]) {
    const at = (s: number, up: number): V3 => { const q = y.at(s, side * (y.wall(s, side) + 0.35)); return [q.x, q.y + up, q.z]; }, join = (a: V3, b: V3, thick: number, q: Paint) => { k.put(a[0], a[1], a[2]); k.beam([0, 0, 0], [b[0] - a[0], b[1] - a[1], b[2] - a[2]], thick, q); };
    for (let s = A; s < B - 0.5; s += 4.7) { const e = Math.min(B, s + 4.7), sag = (v: number) => 1.55 + 8.2 * (2 * ((v - A) / L) - 1) ** 2; join(at(s, 0), at(s, sag(s)), 0.13, rope); join(at(s, sag(s)), at(e, sag(e)), 0.26, rope); join(at(s, 1.1), at(e, 1.1), 0.16, rope); join(at(s, 0.5), at(e, 0.5), 0.12, rope); join(at(s, 0.5), at(e, 1.1), 0.08, rope); }
    for (const s of [A - 0.6, B + 0.6]) { const q = y.at(s, side * (y.wall(s, side) + 1)); k.put(q.x, q.y, q.z, q.turn); k.round(0, -6, 0, [[1.1, 0], [0.8, 7], [0.65, 16.6]], 8, pole); for (const h of [1.6, 5.4, 9.2]) k.round(0, h, 0, [[0.95, 0], [0.95, 0.7]], 8, { color: h > 5 && h < 6 ? "#e8503a" : "#e9d7a8" }); k.round(0, 10.6, 0, [[1.3, 0], [0.5, 1.2]], 8, { color: GOLD }); k.put(q.x, q.y, q.z, q.turn); flame(y, 0, 11.8, 0, 1.3, LOW); }
    // Flags of cloth on the ropes.
    for (let s = A + 7, i = 0; s < B - 6; s += 9.4, i++) { const q = y.at(s, side * (y.wall(s, side) + 0.52), 1.1); k.put(q.x, q.y, q.z, q.turn); const a: V3 = [-0.8, 0, 0], b: V3 = [0.8, 0, 0], d: V3 = [0, -1.5, 0], f: Paint = { color: ["#ff5a4a", "#ffd23d", "#3dbbff", "#ff5fa8"][i % 4], glow: 0.15 }; k.tri(a, d, b, f); k.tri(b, d, a, f); }
  }
  for (const s of [A - 0.6, B + 0.6]) { const w = y.at(s, 0), r = y.wall(s, 1) + 1; k.put(w.x, w.y, w.z, w.turn); k.beam([0, 8.8, -r], [0, 8.8, r], 0.55, pole); if (s < A) { k.box(-0.35, 7.2, 0, 0.25, 2, 7.8, { color: "#4a2f1a" }); k.quad([-0.5, 7.35, -3.6], [-0.5, 7.35, 3.6], [-0.5, 9.05, 3.6], [-0.5, 9.05, -3.6], { color: "#ffffff", cell: c.elephant, glow: 0.35 }); } }
}

/** The stone giant. The road goes into his mouth, and his temple is behind it. */
function temple(y: Yard): void {
  const { kit: k, rnd, main } = y, [A, B] = TEMPLE, HIGH = 9.4, half = (s: number, side: number) => y.wall(s, side) + 0.5;
  // Inside: blocks, a band of signs that glow, pillars with fires, and a floor of large stones.
  const line = (s: number): [number, number][] => { const r = half(s, 1), l = -half(s, -1); return [[r, -0.8], [r, 2], [r, 3.6], [r, 4.2], [r, 6.6], [r - 2, HIGH], [l + 2, HIGH], [l, 6.6], [l, 4.2], [l, 3.6], [l, 2], [l, -0.8]]; };
  sweep(k, main, A, B, 3.4, line, (i, j) => (j === 2 || j === 8 ? { color: i % 3 ? RUNE : "#1f6a5a", glow: i % 3 ? 1.5 : 0.1, foot: 1 } : { color: ["#4d4f4c", "#474946", "#535552", "#424441"][(i * 3 + j * 5) % 4], foot: 1 }));
  if (software) for (let s = A + 1, n = 0; s < B - 26; s += 3.4, n++) for (let i = 0; i < 4; i++) { const e = 1.7, f = (v: number, u: number) => { const h = main.half[nearest(main, v)] - 0.6, q = y.at(v, (u / 4) * 2 * h - h, 0.04); return [q.x, q.y, q.z] as V3; }, a = f(s, i), o = (v: V3): V3 => [v[0] - a[0], v[1] - a[1], v[2] - a[2]]; if (Math.abs(s - y.t.pads[0].s) < 6) continue; k.put(a[0], a[1], a[2]); k.quad(o(f(s, i + 0.97)), o(f(s + e * 1.94, i + 0.97)), o(f(s + e * 1.94, i + 0.02)), o(f(s, i + 0.02)), { color: ["#62635d", "#585953", "#6a6b64", "#5d5e58"][(i * 7 + n * 5) % 4] }); }
  for (let s = A + 9, i = 0; s < B - 4; s += 11, i++) for (const side of [-1, 1]) { const q = y.at(s, side * (half(s, side) - 0.35)); k.put(q.x, q.y, q.z, q.turn); k.box(0, -0.4, 0, 1.7, 7.2, 1.3, { color: STONE[(i + 1) % 4] }); k.box(0, 6.6, -side * 0.5, 2.1, 0.8, 2.4, { color: STONE[2] }, { under: true }); k.box(0, 3, -side * 0.85, 0.7, 0.35, 0.7, { color: "#5a4a34" }, { under: true }); flame(y, 0, 3.3, -side * 0.9, 0.9, q.y); if (i % 2) for (const e of [-0.42, 0.42]) k.box(e, 5.2, -side * 0.68, 0.36, 0.5, 0.1, { color: RUNE, glow: 2.6 }); }
  for (let s = A + 4; s < B; s += 11) { const q = y.at(s, 0, 6); y.light.add(q.x, q.y, q.z, "#ffbe7a", 0.55, 16); }
  // Traps from long ago, that only still swing for show: high above your head.
  const trap = (s: number, make: (m: Kit) => void) => { const m = new Kit(y.light, true); m.put(0, 0, 0); make(m); const o = m.whole(true), q = y.at(s, 0, HIGH - 0.1), g = new THREE.Group(); g.position.set(q.x, q.y, q.z); g.rotation.y = -q.turn; o.matrixAutoUpdate = true; g.add(o); y.extra.push(g); return o; };
  for (const [s, n] of [[A + 26, 0], [A + 70, 1], [A + 103, 2]] as const) { const axe = trap(s, (m) => { m.beam([0, 0, 0], [0, -2.3, 0], 0.22, { color: "#6a4528" }); for (let i = 0; i < 8; i++) { const a = -2.75 + (i / 8) * 2.36, b = -2.75 + ((i + 1) / 8) * 2.36, f = (g: number, r: number, x: number): V3 => [x, -1.7 + Math.sin(g) * r * 0.95, Math.cos(g) * r]; const c: Paint = { color: i % 2 ? "#dfe8ee" : "#c4d0d8", glow: 0.15 }; m.quad(f(a, 0.5, -0.14), f(a, 2, 0), f(b, 2, 0), f(b, 0.5, -0.14), c); m.quad(f(b, 0.5, 0.14), f(b, 2, 0), f(a, 2, 0), f(a, 0.5, 0.14), c); } }); y.moving.push((t) => { axe.rotation.x = Math.sin(t * 1.9 + n * 1.3) * 0.75; }); }

  // His temple: steps that follow the road, and a pyramid with a golden sun on top of them.
  sweep(k, main, A + 4, B, 6, (s, p) => { const r = half(s, 1) + 13 - p * 4, l = -half(s, -1) - 13 + p * 4; return [[r + 5, -13], [r + 4, 5.4], [r, 5.4], [r - 0.6, 11.4], [l + 0.6, 11.4], [l, 5.4], [l - 4, 5.4], [l - 5, -13]]; }, (i, j) => ({ color: j === 1 || j === 5 ? "#8fae52" : j === 3 ? "#9aa85a" : STONE[(i + j) % 4], foot: 0.86 }), false);
  const m = y.at((A + B) / 2 - 8, 0), top = m.y + 11.2; k.put(m.x, top, m.z, m.turn); for (let i = 0, up = 0, w = 66, d = 34; i < 6; i++) { const h = 6 - i * 0.35; k.box(0, up, 0, w, h, d, { color: STONE[i % 4], foot: 0.82 }, { tip: 0.95, top: { color: i % 2 ? "#a9b06a" : "#8fae52" } }); k.box(0, up + h - 0.7, 0, w * 0.965, 0.75, d * 0.985, { color: STONE[(i + 2) % 4] }); for (const e of [-1, 1]) { if (i < 5) for (let n = -2; n <= 2; n++) if (n) k.box(n * w * 0.17, up + h * 0.3, e * (d / 2 - 0.4), 1.4, h * 0.42, 0.5, { color: "#5a4a34" }); k.box(0, up, e * (d / 2 + 0.2), 9 - i, h, 1.6, { color: STONE[(i + 1) % 4] }); } up += h; w -= 10.4; d -= 4.4; if (i === 5) { k.box(0, up, 0, 11, 6, 9, { color: STONE[2] }); for (const e of [-1, 1]) { k.quad([-1.6 * e, up + 0.2, 4.56 * e], [1.6 * e, up + 0.2, 4.56 * e], [1.6 * e, up + 4.4, 4.56 * e], [-1.6 * e, up + 4.4, 4.56 * e], { color: FIRE, glow: 2 }); } k.box(0, up + 6, 0, 13, 1.2, 11, { color: "#8fae52" }); k.box(0, up + 7.2, 0, 8, 2.6, 6, { color: STONE[0] }, { tip: 0.8 });
    const g = up + 14.6; for (const e of [-1, 1]) { const f = (a: number, r: number, z: number): V3 => [Math.cos(a) * r * e, g + Math.sin(a) * r, z * e]; for (let q = 0; q < 16; q++) { const a = (q / 16) * 6.283, b = ((q + 1) / 16) * 6.283, z = 0.5; k.tri([0, g, 1 * e], f(a, 3.6, z), f(b, 3.6, z), { color: "#ffe27a", glow: 1.7 }); k.tri(f(a + 0.04, 3.9, z), f((a + b) / 2, q % 2 ? 6.4 : 5.4, 0.2), f(b - 0.04, 3.9, z), { color: GOLD, glow: 1.3 }); } } const [x, h, z] = k.world(0, g, 0); y.glows.push({ x, y: h, z, color: GOLD, size: 17, power: 0.6, floor: -400 }); } }
  for (let i = 0; i < 46; i++) { const s = A + 8 + rnd() * (B - A - 14), side = rnd() < 0.5 ? -1 : 1, q = y.at(s, side * (half(s, side) + 9 + rnd() * 5), 5.4); k.put(q.x, q.y, q.z); if (i % 2) k.ball(0, 0, 0, 1.2 + rnd() * 2, { color: LEAF[i % 5] }, 0.6, 1, 0.5); else fan(k, rnd, q.x, q.y, q.z, 1.8 + rnd() * 1.4, LEAF[i % 5]); }

  head(y, A);
  // The way out: a gate with two stone snakes, over the gorge.
  const q = y.at(B, 0), r = half(B, 1); k.put(q.x, q.y, q.z, q.turn + Math.PI); for (const e of [-1, 1]) { k.box(0, -15, e * (r + 4.4), 2.6, 27.5, 8.6, { color: STONE[1] }); k.box(-1.4, -1, e * (r + 0.7), 1.2, HIGH + 1.5, 1.4, { color: STONE[2] }); k.box(-2.1, 2.2, e * (r + 0.7), 0.3, 4.6, 0.5, { color: RUNE, glow: 2.4 }); tube(k, [[-2, -4, e * (r + 6)], [-3, 3, e * (r + 6)], [-3, 8, e * (r + 5)], [-4.6, 11, e * (r + 4.6)], [-7, 10.6, e * (r + 4.4)], [-8.6, 9.6, e * (r + 4.4)]], (u) => (u > 0.75 ? 1.7 : 1.15), 7, (i, j) => ({ color: (i + j) % 2 ? "#6fa04a" : "#8fbc58" })); for (const f of [-1, 1]) k.ball(-7.4, 11.9, e * (r + 4.4) + f * 0.95, 0.4, { color: GOLD, glow: 3 }, 1, 0); flame(y, -2.6, HIGH + 3.4, e * (r - 1), 1.7, q.y); }
  k.box(0, HIGH - 0.2, 0, 2.6, 3.4, r * 2 + 2, { color: STONE[0], foot: 1 }, { under: true }); k.box(-0.5, HIGH + 3.2, 0, 4, 1, r * 2 + 18.5, { color: "#8fae52" }); k.quad([-1.33, HIGH + 0.4, -5.4], [-1.33, HIGH + 0.4, 5.4], [-1.33, HIGH + 2.9, 5.4], [-1.33, HIGH + 2.9, -5.4], { color: "#ffffff", cell: S().gifts, glow: 0.5 });
}
function head(y: Yard, s: number): void {
  const { kit: k, rnd } = y, q = y.at(s, 0), r = y.wall(s, 1) + 0.5; k.put(q.x, q.y, q.z, q.turn); // he looks towards -x
  const b = (x: number, h: number, z: number, w: number, t: number, d: number, i: number, o: { tip?: number; tipX?: number; under?: boolean; top?: Paint } = {}) => k.box(x, h, z, w, t, d, { color: STONE[i % 4], foot: 0.84 }, o), top = { color: "#8fae52" };
  for (const e of [-1, 1]) {
    // Cheeks, jaws, ears with golden rings, and an eye.
    b(4, -16, e * (r + 6), 13, 20, 12, 1); b(3.4, 4, e * (r + 5.2), 12, 9, 10.4, 0); b(3, 13, e * (r + 3.4), 11, 9, 13.6, 2, { tip: 0.96 }); b(-3, -1.4, e * (r + 2.3), 3.4, 4, 4.6, 3, { tip: 0.8 }); b(-2.7, 9, e * (r + 2.6), 2.4, 4, 6, 1, { tip: 0.8 });
    b(3.5, 7, e * (r + 12.4), 5, 11, 4.4, 3, { tip: 0.9 }); for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283, c = ((i + 1) / 10) * 6.283; k.beam([1, 4.6 + Math.sin(a) * 2.4, e * (r + 13) + Math.cos(a) * 2.4], [1, 4.6 + Math.sin(c) * 2.4, e * (r + 13) + Math.cos(c) * 2.4], 0.75, { color: GOLD, glow: 0.35 }); }
    k.box(-2.7, 15.6, e * 6.2, 0.7, 4.4, 5.8, { color: "#3a3222", foot: 1 }); k.box(-3.1, 16.2, e * 6, 0.6, 3.1, 3.9, { color: "#ffb52e", glow: 2.6, foot: 1 }); k.box(-3.45, 16.7, e * 5.6, 0.5, 2.1, 1.2, { color: "#5a1f0e", foot: 1 }); const [x, h, z] = k.world(-6, 17, e * 6); y.lamp(x, h, z, "#ffb52e", { size: 5, power: 1.6, reach: 22, bright: 0.45, floor: q.y });
    k.beam([-3.6, 19.6, e * 1.8], [-3.6, 22.4, e * 11.4], 3, { color: STONE[2] }, 2); for (const [h0, z0, h1, z1] of [[11.6, 3.6, 10.2, 7.4], [10.2, 7.4, 12.2, 10.6], [12.2, 10.6, 14.2, 9.4]]) k.beam([-2.9, h0, e * z0], [-2.9, h1, e * z1], 0.7, { color: "#5c5746" });
    k.round(-3.2, 5.4, e * (r - 1), [[0, 0], [0.95, 3.4]], 7, { color: "#fff3d0", foot: 1 });
    // Teeth from above and from below, beside the road.
    for (let i = 0; i < 3; i++) k.box(-1.7, 7.9, e * (1.5 + i * 2.75), 1.5, 1.7, 2.1, { color: "#fff3d0", foot: 1 }, { under: true }); k.box(-2.2, 0, e * (r + 0.5), 1.8, 4, 1.7, { color: "#fff3d0", foot: 0.9 }, { tip: 0.5 });
    flame(y, -7, 3.4, e * (r + 3), 2, q.y); k.box(-7, -9, e * (r + 3), 2.6, 12.4, 2.6, { color: STONE[2] }, { tip: 0.85 });
  }
  // Lips, nose, forehead, and a crown with feathers.
  b(1, 9.4, 0, 9, 3.8, r * 2 + 3, 2, { under: true }); b(-2.6, 9.3, 0, 2.6, 1.7, r * 2 + 1, 3, { under: true }); b(1.5, 13, 0, 9, 9, 9, 0); b(-4, 12.8, 0, 4.4, 3.4, 6.4, 3, { tip: 0.82, under: true }); b(-3.4, 16, 0, 3.4, 5.2, 3.6, 2, { tip: 0.8 }); for (const e of [-1, 1]) k.box(-6.3, 13.3, e * 1.5, 0.2, 1.1, 1.2, { color: "#4a3f2a", foot: 1 });
  b(3, 22, 0, 13, 5, r * 2 + 13, 1, { tip: 0.98 }); k.box(-3.6, 23, 0, 0.8, 2.8, r * 2 + 11, { color: "#2fa58a", glow: 0.25 }); for (let i = -4; i <= 4; i++) k.box(-4.1, 23.4, i * 2.9, 0.6, 2, i ? 1.5 : 2.8, { color: i ? GOLD : "#ff5a4a", glow: i ? 0.6 : 1.4 }); b(3, 27, 0, 12, 2.6, r * 2 + 16, 2, { top });
  for (let i = -5; i <= 5; i++) { const a = i * 0.2, h = 11.5 - Math.abs(i) * 0.75, f = (u: number, v: number): V3 => [1.5, 29.4 + Math.cos(a) * u - Math.sin(a) * v * 0.4, i * 1.9 + Math.sin(a) * u + Math.cos(a) * v], col = ["#ff5a4a", "#ffd23d", "#2fa58a"][Math.abs(i) % 3]; k.quad(f(0, -0.8), f(0, 0.8), f(h, 1.5), f(h, -1.5), { color: col, foot: 0.8, glow: 0.12 }); k.quad(f(0, 0.8), f(0, -0.8), f(h, -1.5), f(h, 1.5), { color: col, foot: 0.8 }); k.tri(f(h, -1.5), f(h, 1.5), f(h + 2, 0), { color: "#fff3d0" }); k.tri(f(h, 1.5), f(h, -1.5), f(h + 2, 0), { color: "#fff3d0" }); }
  // Moss, plants and vines on him, and his tongue is the road.
  for (let i = 0; i < 16; i++) k.ball(-1 + rnd() * 7, 29.3, (rnd() - 0.5) * 32, 1 + rnd() * 1.6, { color: LEAF[i % 5] }, 0.6, 0, 0.5); for (const [z, h, l] of [[-13, 27, 9], [-11.5, 27, 5], [12.5, 27, 11], [14, 27, 6], [10.5, 22, 3]] as const) { k.beam([-3.9, h, z], [-3.9, h - l, z], 0.35, { color: "#4f8a3a" }); for (let n = 1; n < l; n += 1.6) k.ball(-4, h - n, z + (n % 2 ? 0.3 : -0.3), 0.55, { color: LEAF[Math.round(n) % 5] }, 0.8, 0); }
  for (let i = 0; i < 6; i++) { const a = s - 15 + i * 2.5, w = (v: number) => 4.4 * Math.sqrt(Math.min(1, (v - s + 15.6) / 5)), f = (v: number, l: number): V3 => { const p = y.at(v, l, 0.055), [ox, oy, oz] = [q.x, q.y, q.z]; return [p.x - ox, p.y - oy, p.z - oz]; }; k.put(q.x, q.y, q.z); for (const [l0, l1, c] of [[-1, -0.06, "#c4524a"], [-0.06, 0.06, "#8f322f"], [0.06, 1, "#c4524a"]] as const) k.quad(f(a, l1 * w(a)), f(a + 2.5, l1 * w(a + 2.5)), f(a + 2.5, l0 * w(a + 2.5)), f(a, l0 * w(a)), { color: c }); }
}

function* build(y: Yard, high: (x: number, z: number) => number): Steps {
  const { kit: k, rnd, main } = y, c = paper().cells, P = paper().sponsors, J = S(); k.thinShadow = false; k.grain = 1; const green = new Leaves(), XS = lines(-520, 440, 10, 460), ZS = lines(-460, 110, 10, 460);
  const grass = rgb("#6c9c3c"), deep = rgb("#3f7836"), earth = rgb("#a8814e"), rock = rgb("#9a8f70"), color = (x: number, h: number, z: number, steep: number): RGB => { const a = Math.min(1, Math.max(0, steep - 0.12) * 4), b = 0.5 + 0.5 * Math.sin(x * 0.035 + z * 0.027) * Math.cos(z * 0.05 - x * 0.012), d = Math.max(0, Math.sin(x * 0.071 + 2) * Math.sin(z * 0.063) - 0.55) * 1.6, w = h < LOW + 1.2 ? 0.7 : 0; return [0, 1, 2].map((i) => { let v = grass[i] + (deep[i] - grass[i]) * b; v += (earth[i] - v) * Math.max(d, w); return v * (1 - a) + rock[i] * a; }) as unknown as RGB; };
  yield; y.extra.push(...yield* landOf({ xs: XS, zs: ZS, high, color, style: 3, light: y.light }));

  // Fires along the road, stands and boards.
  const inside = (s: number) => s > BRIDGE[0] - 6 && s < TEMPLE[1] + 26;
  yield; for (let s = 12, n = 0; s < main.length; s += 27, n++) if (!inside(s) && Math.abs(s - 105) > 16) torch(y, s, n % 2 ? 1 : -1);
  const wood = { color: "#7a5230", lamp: "#ffd9a8", seats: ["#e8503a", "#ffc93d", "#3fb88a"] };
  yield; y.stand(-45, 1, 60, { rows: 7, roof: "#d9ab4a", board: c.start, ...wood }); yield; y.stand(36, 1, 48, { rows: 6, roof: "#8fbc4a", ...wood }); yield; y.stand(-104, -1, 36, { rows: 6, roof: "#d9ab4a", ...wood }); yield; y.stand(560, 1, 36, { rows: 6, roof: "#8fbc4a", ...wood }); yield; y.stand(1450, 1, 36, { rows: 5, roof: "#d9ab4a", ...wood }); yield; y.stand(1890, 1, 36, { rows: 6, roof: "#8fbc4a", ...wood });
  yield; for (const [s, side] of [[276, 1], [420, -1], [930, 1], [1588, 1], [1846, 1]] as const) y.brake(s, side);
  yield; const beam = { high: 7.2, color: "#6a4528", glow: 0.35 }; y.arch(214, J.lost, beam); y.arch(500, J.bananas, beam); y.arch(985, J.aaah, beam); y.arch(1452, c.whoosh, beam); y.arch(1770, J.curse, beam);
  yield; for (const [s, side, cell] of [[60, -1, J.map], [235, -1, J.feed], [352, 1, J.vine], [470, -1, c.juice], [700, 1, J.feed], [860, 1, J.map], [1040, 1, J.elephant], [1430, 1, J.gifts], [1530, -1, J.vine], [1690, 1, J.bananas], [1800, -1, P[8]], [1985, -1, J.curse]] as const) y.sign(s, side, cell, { w: 7, up: 1.6, off: 3, glow: 0.3, pole: "#6a4528" });
  yield; y.way(1, J.gate, { color: "#c8ff5a", at: 20, high: 5, glow: 1.1 });

  if (!software) { const p = y.t.paths[1]; let mid = 0, least = Infinity; for (let i = 0; i < p.n; i++) { const d = Math.hypot(p.x[i] - TREE.x, p.y[i] - TREE.y); if (d < least) { least = d; mid = i * p.step; } } y.extra.push(oldRoad(y, mid)); }
  yield; greatTree(y, green, high); yield; ropeBridge(y); yield; k.soft = 0.35; temple(y); k.soft = 0;

  // Old towers, and a stone monkey as high as a church, who shows the way at the end of the first straight.
  const big: { x: number; z: number; r: number }[] = [{ x: TREE.x, z: TREE.y, r: 21 }], put = (x: number, z: number, r: number) => { big.push({ x, z, r }); return Math.min(high(x, z), high(x + r * 0.6, z), high(x - r * 0.6, z), high(x, z + r * 0.6), high(x, z - r * 0.6)); };
  yield; { const x = 196, z = 2, h = put(x, z, 20); k.put(x, h, z, Math.PI / 2, 1); k.box(0, -4, 0, 27, 9, 25, { color: STONE[1] }, { tip: 0.93, top: { color: "#8fae52" } }); k.box(0, 4.4, 0, 25.6, 1.2, 23.6, { color: STONE[2] }); k.box(0, 0.8, 12, 17, 3.4, 0.5, { color: "#4a2f1a" }); k.board(0, 1, 12.3, 16, 3, J.feed, 0.4); k.put(x, h + 5.4, z, Math.PI / 2, 19); monkey(k, STONE[0], STONE[2], "point", { eye: { color: GOLD, glow: 2.4 }, detail: 1 });
    for (let i = 0; i < 5; i++) { const a = -0.9 + i * 0.36, b = a + 0.36, f = (g: number): V3 => [0.56 + Math.cos(g) * 0.3 - 0.22, 1.52 + Math.sin(g) * 0.42, 0.08]; k.beam(f(a), f(b), i === 0 || i === 4 ? 0.09 : 0.15, { color: "#ffe14a", glow: 0.9 }); } k.put(x, h, z); for (const [dx, dy, dz, r] of [[-3, 33, 2, 2.6], [2, 24, 8, 2], [4, 6, 11, 2.6], [-6, 6, -9, 3], [1, 17, -7, 2]] as const) k.ball(dx, dy, dz, r, { color: MOSS }, 0.5, 1, 0.6); y.glows.push({ x: x + 1.5, y: h + 5.4 + 28, z: z - 7, color: GOLD, size: 10, power: 0.4, floor: -400 }); }
  yield; for (const [x, z, a, w, n] of [[-548, 66, 2.3, 30, 6], [-322, -98, 0.6, 22, 5], [20, -90, 0.2, 22, 5], [-180, 92, Math.PI, 26, 5], [262, -128, 0.4, 20, 4], [-486, -330, 1, 28, 6], [440, -120, -1.9, 26, 6], [190, -120, 0.4, 18, 4]] as const) if (y.free(x, z) > w * 0.62) ruin(y, x, put(x, z, w * 0.62), z, a, w, n);

  // Water: the lake and the rivers, and what falls off the cliff.
  const look = { ...LOOKS.day, ...LOOK }, deepAt = new Map<string, number>(), key = (x: number, z: number) => `${Math.round(x * 4)} ${Math.round(z * 4)}`, known = (x: number, z: number) => deepAt.get(key(x, z)) ?? LOW - high(x, z), blue = { shallow: "#5fd6b4", deep: "#1c8a8c", foam: "#f4fff0", depth: 2.4 };
  for (const [x0, z0, x1, z1, n] of [[-250, -440, 150, 60, 50], [-110, 60, 0, 480, 22]]) for (let i = 0; i <= n; i++) { if (!(i & 3)) yield; for (let j = 0; j <= n; j++) { const x = x0 + ((x1 - x0) * i) / n, z = z0 + ((z1 - z0) * j) / n, w = toWater(x, z); deepAt.set(key(x, z), w < 21 ? LOW - high(x, z) : -3); } }
  yield; y.extra.push(water(-250, -440, 150, 60, LOW, look, known, { ...blue, waves: 0.9, parts: 50, flow: [-0.2, 0.9] }), water(-110, 60, 0, 480, LOW, look, known, { ...blue, waves: 1, parts: 22, flow: [0.2, 1.4] }));
  const F = [{ from: [46, 57, -441], to: [46, LOW, -420], wide: 17 }, { from: [122, 57, -441], to: [120, LOW, -421], wide: 11 }, { from: [-214, 55, -441], to: [-213, LOW, -420], wide: 19 }] as { from: V3; to: V3; wide: number }[]; yield; y.extra.push(falls(F));

  // What grows low has no shadow and is left out from far away: there are thousands of leaves.
  const low = new Kit(y.light), roof = new Kit(y.light, true); low.grain = roof.grain = 1;
  // What grows: giants first, then palms, then everything low that fills the ground between them. With the graphics on Low there is less of it, in simpler shapes.
  const clear = (x: number, z: number, r: number) => y.taken.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + r) && big.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + r), beams: V3[] = [], steep = (x: number, z: number) => Math.abs(high(x + 5, z) - high(x - 5, z)) + Math.abs(high(x, z + 5) - high(x, z - 5)) > 4.5 || (z < -385 && high(x, z) > 18), inTemple = (x: number, z: number) => x < 30 && x > -200 && z < -262 && z > -372;
  yield; for (let i = 0, n = 0; i < 900 && n < (software ? 90 : 120); i++) { if (!(i & 7)) yield; const s = rnd() * main.length, side = rnd() < 0.5 ? -1 : 1, q = y.at(s, side * (y.wall(s, side) + 8 + rnd() ** 1.5 * 95)), f = y.free(q.x, q.z), h = high(q.x, q.z); if (f < 9 || h < LOW + 2.5 || h > 50 || inTemple(q.x, q.z) || !clear(q.x, q.z, 7) || toWater(q.x, q.z) < 14 || (q.z < -346 && q.x > -10 && q.x < 170) || steep(q.x, q.z)) continue; const tall = 17 + rnd() * 11 + Math.min(8, f * 0.08); if ((q.x > 120 && q.x < 215 && Math.abs(q.z) < 46) || (Math.hypot(q.x - TREE.x, q.z - TREE.y) < 92 && q.x < TREE.x + 12 && q.z < -100 && q.z > -262)) continue; giant(k, green, rnd, q.x, h, q.z, tall, 7.5 + rnd() * 4, f < 42 ? 1 : 0); big.push({ x: q.x, z: q.z, r: 4 + rnd() * 3 }); if (n++ % 3 === 0 && f < 40) beams.push([q.x + 7, h + 0.5, q.z + 3]); }
  yield; for (let i = 0; i < (software ? 45 : 75); i++) { if (!(i & 7)) yield; const s = rnd() * main.length, side = rnd() < 0.5 ? -1 : 1, q = y.at(s, side * (y.wall(s, side) + 3.4 + rnd() ** 2 * 40)), f = y.free(q.x, q.z), h = high(q.x, q.z); if (f < 3.2 || h < LOW + 1 || inTemple(q.x, q.z) || !clear(q.x, q.z, 1.5)) continue; palm(k, rnd, q.x, h - 0.2, q.z, 6.5 + rnd() * 4, LEAF[i % 5]); }
  yield; for (let i = 0; i < (software ? 700 : 1200); i++) { if (!(i & 15)) yield; const s = rnd() * main.length, side = rnd() < 0.5 ? -1 : 1, q = y.at(s, side * (y.wall(s, side) + 1.6 + rnd() ** 2 * 44)), f = y.free(q.x, q.z), h = high(q.x, q.z), kind = rnd(); if (f < 1.5 || h < LOW + 0.6 || inTemple(q.x, q.z) || !clear(q.x, q.z, 0.6)) continue;
    if (kind < 0.5) fan(low, rnd, q.x, h - 0.1, q.z, Math.min(0.7 + rnd() * 1.3, 0.4 + f * 0.35), LEAF[i % 5], 5); else if (kind < 0.68) { low.put(q.x, h, q.z, rnd() * 6); const r = Math.min(2.2, 0.5 + f * 0.2); for (let n = 0; n < 2; n++) green.ball(low, (rnd() - 0.5) * r * 2, 0.2, (rnd() - 0.5) * r * 2, r * (0.6 + rnd() * 0.5), leafy(i + n), 0.8, 0, 0.5); } else if (kind < 0.88) flower(low, rnd, q.x, h, q.z); else { stone(low, rnd, q.x, h - 0.1, q.z, 0.4 + rnd() * Math.min(2.4, f * 0.3), STONE[i % 4]); if (rnd() < 0.5) low.ball(0, 0.5, 0, 0.7, { color: MOSS }, 0.6, 0); } }
  // Behind that it is green all the way up: heaps of leaves that close the view between the trunks.
  yield; for (let i = 0; i < 420; i++) { if (!(i & 7)) yield; const s = rnd() * main.length, side = rnd() < 0.5 ? -1 : 1, q = y.at(s, side * (y.wall(s, side) + 15 + rnd() * 75)), f = y.free(q.x, q.z), h = high(q.x, q.z); if (f < 13 || h < LOW + 3 || h > 50 || inTemple(q.x, q.z) || !clear(q.x, q.z, 4) || toWater(q.x, q.z) < 20 || steep(q.x, q.z)) continue; const r = 2.6 + rnd() * Math.min(4.4, f * 0.1); low.put(q.x, h, q.z); green.ball(low, 0, r * 0.2, 0, r, leafy([1, 3, 0, 1, 3][i % 5]), 0.85, f < 30 && !software ? 1 : 0, 0.42); green.ball(low, r * 0.8, 0, r * 0.4, r * 0.7, leafy(i), 0.9, 0, 0.42); }
  // And further away you only see the roof of the jungle.
  yield; for (let i = 0; i < 1500; i++) { if (!(i & 7)) yield; const x = -640 + rnd() * 1200, z = -390 + rnd() * 660, f = y.free(x, z); if (f < 82 || (Math.abs(x + 60) < 30 && z > 0) || inTemple(x, z) || toWater(x, z) < 34 || !clear(x, z, 9) || steep(x, z)) continue; const h = high(x, z), r = 9 + rnd() * 7; roof.put(x, h, z); roof.ball(0, 1.5 + rnd() * 3, 0, r, leafy([1, 3, 0, 1, 2][i % 5]), 0.78, 0, 0.35); big.push({ x, z, r: r * 0.35 }); }
  yield; y.extra.push(...roof.meshes(false));
  yield; for (const m of low.meshes(false)) { if (!(m instanceof THREE.Mesh)) { y.extra.push(m); continue; } const at = m.geometry.boundingSphere!.center.clone(), l = new THREE.LOD(); m.geometry.translate(-at.x, -at.y, -at.z); l.matrixAutoUpdate = false; l.position.copy(at); l.addLevel(m, 0).addLevel(new THREE.Object3D(), software ? 110 : 175, 0.06); y.extra.push(l); }

  // Leaves on all of it, and grass and flowers that look over the wall.
  yield* green.bake(y); const bare = y.taken.slice(), floor = floorOf(XS, ZS, high);
  yield* verge(y, { floor, ok: (x, h, z) => h > LOW + 0.8 && !inTemple(x, z) && bare.every((o) => (o.x - x) ** 2 + (o.z - z) ** 2 > o.r * o.r), look: { color: "#3f8a34", tip: "#b4dc4e" }, colors: FLOWERS, flowers: 6, size: 5 });
  drift(y, ["#e8c93a", "#a8d048", "#ff8fb4", "#f0a03a"]);

  // Broken pillars and old faces beside the road.
  yield; k.soft = 0.16; for (let s = 24, i = 0; s < main.length; s += 33, i++) { if (inside(s)) continue; const side = i % 2 ? 1 : -1, q = y.at(s + 8, side * (y.wall(s + 8, side) + 5 + rnd() * 2)); if (y.free(q.x, q.z) < 3 || !clear(q.x, q.z, 2)) continue; const h = high(q.x, q.z); if (h < LOW + 2) continue; k.put(q.x, h, q.z, q.turn + rnd() * 0.3); if (i % 3 === 0) { k.box(0, -0.6, 0, 2.7, 4.2, 2.5, { color: STONE[i % 4] }, { tip: 0.94 }); k.box(0, 3.5, 0, 3.1, 0.9, 2.9, { color: MOSS }); for (const e of [-1, 1]) k.box(-1.35, 2.1, e * 0.62, 0.24, 0.55, 0.6, { color: RUNE, glow: 2.4 }); k.box(-1.4, 1.2, 0, 0.5, 1.1, 0.5, { color: STONE[2] }); k.box(-1.35, 0.5, 0, 0.24, 0.4, 1.3, { color: "#4a3f2a" }); } else { const n = 2 + (i % 4); for (let j = 0; j < n; j++) k.round(0, j * 1.3 - 0.4, 0, [[1, 0], [1.08, 0.15], [1.08, 1.12], [1, 1.28]], 8, { color: STONE[(i + j) % 4], foot: 0.8 }); if (n > 4) k.box(0, n * 1.3 - 0.4, 0, 2.7, 0.6, 2.7, { color: STONE[2] }); k.ball(0.3, n * 1.3 - 0.3, 0, 0.8, { color: MOSS }, 0.5, 0); if (n < 5) { k.put(q.x, h + n * 1.3 - 0.45, q.z, q.turn + (side > 0 ? Math.PI : 0) + 0.5 * side, 1.7); monkey(k, FUR[i % 3], "#f0c896", i % 4 ? "knees" : "up"); } } }

  k.soft = 0;

  // Monkeys. They sit on walls, pillars and branches, and some jump up and down.
  yield; apes(y, high);
  yield; for (const [s, side, cell] of [[-86, 1, J.bananas], [-95, 1, c.juice], [-104, 1, c.soup], [604, 1, J.gifts]] as const) { const q = y.at(s, side * (y.wall(s, side) + 5)); if (clear(q.x, q.z, 1)) stall(k, q.x, high(q.x, q.z), q.z, q.turn + Math.PI, "#3f9a5a", "#8a5a3c", cell); }
  yield; for (let i = 0; i < 90; i++) { const s = [-120 + rnd() * 60, 640 + rnd() * 90, 1870 + rnd() * 70][i % 3], q = y.at(s, y.wall(s, 1) + 1.4 + rnd() * 1.6); if (clear(q.x, q.z, 0)) y.people.add(q.x, high(q.x, q.z), q.z, 1); }

  // Far away: green towers of rock, one behind the other.
  const far = new Kit(y.light, true); far.put(0, 0, 0); for (let i = 0; i < 36; i++) { const a = (i / 36) * 6.283 + rnd() * 0.14, d = 1 + rnd() * 0.6, R = 26 + rnd() * 30, h = 60 + rnd() ** 1.5 * 130, lean = rnd() * 0.12; far.round(-30 + Math.cos(a) * 690 * d, -4, -160 + Math.sin(a) * 540 * d, [[R * 1.3, 0], [R, h * 0.2], [R * (0.9 + lean), h * 0.52], [R * 0.86, h * 0.76], [R * 0.6, h * 0.93], [0, h]], 9, (q, n) => ({ color: q > 2 ? ["#6fa04a", "#5f9244"][n % 2] : q === 0 ? "#6f9450" : ["#a39c7a", "#938d6c", "#87966a"][(n * 2 + q) % 3], foot: 0.9 }), { smooth: false, from: rnd() * 6 }); } yield; y.extra.push(...far.meshes(false));
  y.extra.push(skyline("mountains", look, { near: 980, far: 1200, high: 230, foot: -30, layers: 2, color: "#6f9a78", seed: 9 }));

  if (!software) { const mist: { at: V3; size: number }[] = F.flatMap(({ to, wide }) => [0, 1, 2].map((i) => ({ at: [to[0] + (i - 1) * wide * 0.6, LOW + 5, to[2] + 4 + i * 3] as V3, size: 24 }))); for (let i = 0; i < 9; i++) mist.push({ at: [LAKE.x + Math.cos(i * 2.4) * 38, LOW + 3, LAKE.z + Math.sin(i * 2.4) * 34], size: 20 }); for (let i = 0; i < 6; i++) mist.push({ at: [44 - i * 6, LOW + 7, -400 + i * 34], size: 26 }, { at: [-210 + i * 9, LOW + 6, -400 + i * 32], size: 24 }); y.extra.push(air(beams, mist)); }
  const fly: Parameters<typeof wings>[0] = []; for (let i = 0; i < 70; i++) { const s = rnd() * main.length, side = rnd() < 0.5 ? -1 : 1; if (inside(s)) continue; const q = y.at(s, side * (y.wall(s, side) + 1.5 + rnd() * 5)); fly.push({ at: [q.x, q.y + 1.6 + rnd() * 1.6, q.z], size: 0.3 + rnd() * 0.16, round: 1 + rnd() * 1.4, color: ["#4ab8ff", "#ffb02e", "#ff6fb0", "#fff06a"][i % 4] }); }
  for (let i = 0; i < 14; i++) { const s = (i / 14) * main.length + 40, q = y.at(s, 0); fly.push({ at: [q.x, q.y + 24 + (i % 3) * 5, q.z], size: 1.5, round: 20 + (i % 4) * 7, color: ["#ff3f3f", "#2f8aff", "#ffc52e"][i % 3] }); } y.extra.push(wings(fly));
}
/** Rows of monkeys on fallen trees, who jump when the cars come. Each row is one draw call. */
function apes(y: Yard, high: (x: number, z: number) => number): void {
  const { kit: k, rnd } = y, o = new THREE.Object3D(); ROWS.forEach(([s, side], n) => {
    const w = y.at(s, side * (y.wall(s, side) + 3.6)), h = high(w.x, w.z), many = 5, one = new Kit(y.light, true); if (y.free(w.x, w.z) < 2) return; y.taken.push({ x: w.x, z: w.z, r: 7 });
    k.put(w.x, h, w.z, w.turn); tube(k, [[-8, 0.7, 0.4], [-4, 0.9, 0], [0, 0.95, 0], [4, 1.05, 0], [8.4, 1.2, -0.3]], (u) => 1 - u * 0.25, 7, (i, j) => ({ color: j === 3 || j === 4 ? MOSS : i % 2 ? "#7c6a50" : "#8d7350" })); k.round(-8.1, 0.7, 0.4, [[0, -0.1], [0.7, 0]], 7, { color: "#d9b878" });
    one.put(0, 0, 0); monkey(one, FUR[n % 3], "#f0c896", "up"); const m = new THREE.InstancedMesh(one.whole().geometry, kitMaterial(), many), at = Array.from({ length: many }, (_, i) => ({ p: k.world((i - 2) * 2.7 + rnd() * 0.5, 1.6 + i * 0.05, 0), turn: -w.turn + (side > 0 ? Math.PI : 0) + (rnd() - 0.5) * 0.7, size: 1.25 + rnd() * 0.55, fast: 6 + rnd() * 3 })); m.castShadow = true;
    const move = (time: number) => { at.forEach((a, i) => { o.position.set(a.p[0], a.p[1] + Math.max(0, Math.sin(time * a.fast + i * 2.1)) * 0.55, a.p[2]); o.rotation.set(0, a.turn + Math.sin(time * 2 + i) * 0.2, Math.sin(time * a.fast * 0.5 + i) * 0.1); o.scale.setScalar(a.size); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.instanceMatrix.needsUpdate = true; };
    move(0); m.computeBoundingSphere(); m.boundingSphere!.radius += 1; y.extra.push(m); y.moving.push(move);
  });
}
const FUR = ["#8a5a34", "#6f4a30", "#a8703c"], ROWS = [[172, 1], [262, 1], [668, 1], [760, 1], [1470, 1], [1745, -1], [1905, 1]] as const;
const LOOK = { power: 4.1, fill: 1.1, key: "#ffe2a4", sky: "#b9def0", ground: "#7f9a4c", hazeFrom: 90, hazeTo: 820, haze: "#c4e6d2", top: "#2f8fd2", mid: "#7fcbe6", horizon: "#fbf3cc", low: "#b4dcae", edge: "#fff0b8" };

export const jungle: Site = {
  look: () => ({ mood: "day", light: { below: "none", look: LOOK }, air: 0.95, wet: 0, gate: { glow: 0.4, color: "#6a4528", lamp: "#ffd98a" }, sea: { high: LOW }, fence: "#6a5a3a", tyres: ["#fff3d0", "#e8503a"],
    road: { style: 1, slabs: true, road: "#868078", kerb: ["#e8503a", "#fff0cc"], line: "#fff6dc", ground: { tarmac: "#887c66", grass: "#618c3a", sand: "#76883e", snow: "#eef4ff" }, wall: { tall: 0.95, color: "#c4b68c", cap: "#7fae42", back: "#857a58", boards: 0.35 }, deck: { color: "#97896a", leg: "#8a7d5e", every: 22 }, sign: paper().cells.turn } }),
  plan: (t) => { const high = shapeOf(t), p = t.paths[0], a = p.x[nearest(p, BRIDGE[0] - 4)], b = p.x[nearest(p, BRIDGE[1] + 4)]; return { ground: (x, z, y) => (y !== undefined && y > 10 && z < -310 && x < a && x > b ? y - 1 : high(x, z)), build: (y) => build(y, high), sides: { skip: (path, s) => !path && s > BRIDGE[0] - 1 && s < BRIDGE[1], low: (path, s) => !path && ((s > 78 && s < 134) || (s > 1392 && s < 1424)) } }; },
};
