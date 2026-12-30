import * as THREE from "three";
import { software } from "../../../../core/client/device.ts";
import { dice, flowers, grass, type GrassOptions, type PlantSpot } from "../../../../core/client/nature.ts";
import { clock, noiseUniform, patch, wind } from "../../../../core/client/shade.ts";
import type { Track } from "../../track.ts";
import type { Kit, Paint, V3 } from "./kit.ts";
import type { Yard } from "./parts.ts";

// Living plants beside the road, for a place that wants them: see jungle.ts. There may be tens of thousands along a lap, but only those in front of the
// camera and close to it are drawn, and each kind is one draw call. With the graphics on Low there are none at all.

/** Draws only the instances that are close to the camera and in view. For anything of nature.ts that has a spot `at` for each instance; they shrink before they are gone. */
export function near(y: Yard, mesh: THREE.Mesh, far: number): THREE.Mesh {
  const g = mesh.geometry as THREE.InstancedBufferGeometry, SIDE = 24, spot = g.getAttribute("at"), count = spot.count, cells = new Map<number, number[]>();
  for (let i = 0; i < count; i++) { const key = Math.floor(spot.getX(i) / SIDE) * 4096 + Math.floor(spot.getZ(i) / SIDE); let c = cells.get(key); if (!c) cells.set(key, (c = [])); c.push(i); }
  // Neighbours lie next to each other, so that a whole cell is copied at once.
  const order = [...cells.values()], parts: { ball: THREE.Sphere; from: number; n: number }[] = []; let from = 0;
  for (const list of order) { const box = new THREE.Box3(), p = new THREE.Vector3(); let r = 0; for (const i of list) { box.expandByPoint(p.set(spot.getX(i), spot.getY(i), spot.getZ(i))); r = Math.max(r, spot.getW(i)); } const ball = box.getBoundingSphere(new THREE.Sphere()); ball.radius += r + 4; parts.push({ ball, from, n: list.length }); from += list.length; }
  const all = Object.keys(g.attributes).filter((k) => g.getAttribute(k) instanceof THREE.InstancedBufferAttribute).map((k) => {
    const was = g.getAttribute(k) as THREE.InstancedBufferAttribute, w = was.itemSize, a = new Float32Array(count * w); let n = 0; for (const list of order) for (const i of list) for (let q = 0; q < w; q++) a[n++] = was.array[i * w + q];
    const now = new THREE.InstancedBufferAttribute(new Float32Array(count * w), w).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, now); return { a, w, now };
  });
  patch(mesh.material as THREE.Material, { key: `near${far}`, move: `transformed *= 1. - smoothstep(${(far * 0.72).toFixed(1)}, ${far.toFixed(1)}, distance(at.xyz, cameraPosition));` });
  delete mesh.userData.plants; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; g.instanceCount = 0; mesh.visible = false;
  const view = new THREE.Frustum(), m = new THREE.Matrix4(), shown: number[] = []; let was = "";
  y.looking.push((cam) => {
    view.setFromProjectionMatrix(m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); shown.length = 0;
    parts.forEach((p, i) => { if (p.ball.distanceToPoint(cam.position) < far && view.intersectsSphere(p.ball)) shown.push(i); });
    const key = shown.join(); if (key === was) return; was = key; let n = 0;
    for (const i of shown) { const p = parts[i]; for (const { a, w, now } of all) (now.array as Float32Array).set(a.subarray(p.from * w, (p.from + p.n) * w), n * w); n += p.n; }
    for (const { w, now } of all) { now.clearUpdateRanges(); now.addUpdateRange(0, n * w); now.needsUpdate = true; } g.instanceCount = n; mesh.visible = n > 0;
  });
  return mesh;
}

/** Height of the land as it is drawn: flat triangles between the points of the grid that `landOf` got. What stands on `high` itself floats or sinks between them. */
export function floorOf(xs: readonly number[], zs: readonly number[], high: (x: number, z: number) => number): (x: number, z: number) => number {
  const known = new Map<number, number>(), h = (i: number, k: number) => { const key = i + k * xs.length; let v = known.get(key); if (v === undefined) known.set(key, (v = high(xs[i], zs[k]))); return v; };
  const find = (list: readonly number[], v: number) => { let a = 0, b = list.length - 2; while (a < b) { const m = (a + b + 1) >> 1; if (list[m] <= v) a = m; else b = m - 1; } return a; };
  return (x, z) => {
    const i = find(xs, x), k = find(zs, z), u = (x - xs[i]) / (xs[i + 1] - xs[i]), v = (z - zs[k]) / (zs[k + 1] - zs[k]), a = h(i, k), b = h(i + 1, k), c = h(i, k + 1), d = h(i + 1, k + 1);
    if (Math.abs(a - d) < Math.abs(b - c)) return u > v ? a + (b - a) * u + (d - b) * v : a + (d - c) * u + (c - a) * v;
    return u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
  };
}
/** Says fast whether a place is on a road, or less than `room` metres from its wall. */
export function roadsOf(t: Track, room = 0.5): (x: number, z: number) => boolean {
  const on = new Set<number>(), key = (x: number, z: number) => Math.round(x) * 8192 + Math.round(z);
  for (const p of t.paths) for (let i = 0; i < p.n; i++) { const c = Math.cos(p.a[i]), s = Math.sin(p.a[i]); for (let along = 0; along < p.step; along += 0.7) for (let l = -p.half[i] - p.left[i] - room; l <= p.half[i] + p.right[i] + room; l += 0.7) on.add(key(p.x[i] + c * along - s * l, p.y[i] + s * along + c * l)); }
  return (x, z) => on.has(key(x, z));
}

export interface VergeOptions {
  floor: (x: number, z: number) => number;
  /** May something grow here? */ ok: (x: number, y: number, z: number, s: number) => boolean;
  /** Tufts and flowers for each metre of road, both sides together. */ grass?: number; flowers?: number;
  /** Metres from the wall that it goes on. */ wide?: number; look?: GrassOptions; colors: readonly string[]; /** Size of the flowers. */ size?: number; far?: number;
}
/** Grass and flowers along every road. */
export function* verge(y: Yard, o: VergeOptions): Generator<void, void, void> {
  if (software) return;
  const { t } = y, rnd = dice(77), road = roadsOf(t), tufts: PlantSpot[] = [], buds: PlantSpot[] = [], wide = o.wide ?? 14;
  for (const p of t.paths) for (const [list, many] of [[tufts, o.grass ?? 16], [buds, o.flowers ?? 3]] as const) for (let i = 0, n = Math.round(p.length * many); i < n; i++) {
    if (!(i & 511)) yield; const s = ((i + rnd()) / n) * p.length, at = Math.min(p.n - 1, Math.round(s / p.step)), side = i & 1 ? 1 : -1; if (p.hole[at]) continue;
    // Flowers of one colour stand together.
    const spot = Math.floor(s / 5), group = Math.abs(Math.sin(spot * 12.9 + side * 4.1) * 43758.5) % 1; if (list === buds && group < 0.45) continue;
    const l = side * (p.half[at] + (side > 0 ? p.right[at] : p.left[at]) + 0.9 + rnd() ** 1.6 * wide), a = p.a[at], along = s - at * p.step, x = p.x[at] + Math.cos(a) * along - Math.sin(a) * l, z = p.y[at] + Math.sin(a) * along + Math.cos(a) * l; if (road(x, z)) continue;
    const h = o.floor(x, z); if (h < p.z[at] - 7 || !o.ok(x, h, z, s)) continue; const size = 0.65 + rnd() * 0.7;
    list.push(list === tufts ? { x, y: h - 0.05, z, s: size } : { x, y: h - 0.05, z, s: size * (o.size ?? 4), color: o.colors[Math.floor(group * 97) % o.colors.length] });
  }
  yield; const far = o.far ?? 85; if (tufts.length) y.extra.push(near(y, grass(tufts, { high: 1.05, wide: 0.1, blades: 6, ...o.look }), far)); yield; if (buds.length) y.extra.push(near(y, flowers(buds), far * 0.8));
}

const coats: (THREE.Material | undefined)[] = [];
/** The leaves of all balls together: they sway, hang down a little, and light shines through them. */
const leafMaterial = () => patch(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), {
  key: "coat", uniforms: { noise: noiseUniform, time: clock, wind }, attributes: "attribute vec4 at; attribute vec3 more; attribute vec3 tint; attribute vec2 leaf;", head: "uniform sampler2D noise; uniform float time; uniform vec3 wind; varying vec3 vCoat; varying float vThin;",
  bend: "float sn = sin(more.x), cs = cos(more.x); objectNormal.xz = mat2(cs, sn, -sn, cs) * objectNormal.xz;",
  move: `float sn = sin(more.x), cs = cos(more.x); vec3 p = transformed; p.xz = mat2(cs, sn, -sn, cs) * p.xz; p.y *= more.y; float k = (texture2D(noise, at.xz * .021 + p.xz * .05 - wind.xy * time * .035).r - .35) * wind.z;
    p += normal * leaf.x * sin(time * 2.7 + dot(p, vec3(9., 7., 5.)) + at.x) * .03; transformed = at.xyz + p * at.w; transformed.xz += wind.xy * k * (.35 + leaf.x * .35);
    vThin = leaf.x; float sunny = clamp(normal.y * .55 + .45, 0., 1.); vCoat = tint * (.42 + .75 * sunny + (leaf.y - .5) * .42) * mix(vec3(.9, 1., 1.06), vec3(1.16, 1.08, .8), sunny * (.5 + leaf.y * .5));`,
  color: "diffuseColor.rgb *= vCoat * mix(.72, 1.1, vThin);", normal: "normal = normalize(vNormal);",
  end: `
    #if NUM_DIR_LIGHTS > 0
    vec3 sun = directionalLights[0].direction; float through = pow(saturate(dot(normalize(vViewPosition), -sun) * .5 + .62), 3.) * vThin; outgoingLight += diffuseColor.rgb * vec3(1.1, 1., .35) * directionalLights[0].color * through * .2;
    #endif`,
});
/** `n` leaves around a ball of size 1, like the tiles of a roof. Two triangles each. */
function coatOf(n: number, size: number): THREE.BufferGeometry {
  const rnd = dice(n), at: number[] = [], up: number[] = [], leaf: number[] = [], index: number[] = [], Y = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3(), s = new THREE.Vector3(), t = new THREE.Vector3(), q = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const h = 1 - (1.72 * (i + 0.5)) / n, a = i * 2.39996 + rnd() * 0.5, w = Math.sqrt(1 - h * h), k = size * (0.75 + rnd() * 0.5), first = at.length / 3, tone = rnd(); d.set(Math.cos(a) * w, h, Math.sin(a) * w);
    s.crossVectors(Y, d).normalize().applyAxisAngle(d, (rnd() - 0.5) * 1.5); t.crossVectors(s, d).normalize(); t.multiplyScalar(d.y > 0.8 ? 0.7 : 0.95).addScaledVector(d, 0.35 + rnd() * 0.4).normalize();
    for (const [l, side, thin] of [[-0.25, 0, 0], [0.35, -0.4, 0.7], [0.35, 0.4, 0.7], [1, 0, 1]]) { q.copy(d).multiplyScalar(0.97).addScaledVector(t, k * l).addScaledVector(s, k * side); at.push(q.x, q.y, q.z); v.copy(d).addScaledVector(s, side * 0.9).addScaledVector(t, 0.12).normalize(); up.push(v.x, v.y, v.z); leaf.push(thin, tone); }
    index.push(first, first + 1, first + 3, first, first + 3, first + 2);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(up, 3)); g.setAttribute("leaf", new THREE.Float32BufferAttribute(leaf, 2)); g.setIndex(index); return g;
}
/** Remembers balls of leaves while a place is built, and gives them a coat of real leaves in the end. The ball itself stays, for its shadow and for far away. */
export class Leaves {
  private balls: { at: V3; r: number; high: number; color: string }[] = [];
  /** The same as `ball` of a kit, with leaves on it. */
  ball(k: Kit, x: number, y: number, z: number, r: number, q: Paint, high = 1, detail = 1, under = 0.62): void { k.ball(x, y, z, r, q, high, detail, under); if (!software) this.balls.push({ at: k.world(x, y, z), r: r * k.size, high, color: q.sun ?? q.color }); }
  /** `big` is the size in metres from which a ball gets more leaves and shows them from further away. */
  *bake(y: Yard, big = 3.8, far: readonly [number, number] = [75, 135]): Generator<void, void, void> {
    for (const large of [false, true]) {
      yield; const list = this.balls.filter((b) => b.r >= big === large), g = new THREE.InstancedBufferGeometry(), base = coatOf(large ? 190 : 80, large ? 0.27 : 0.36), rnd = dice(5), c = new THREE.Color(); if (!list.length) { base.dispose(); continue; }
      g.index = base.index; for (const k in base.attributes) g.setAttribute(k, base.attributes[k]);
      const own = (w: number, f: (b: (typeof list)[number]) => number[]) => new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(f)), w);
      g.setAttribute("at", own(4, (b) => [...b.at, b.r])); g.setAttribute("more", own(3, (b) => [rnd() * 6.283, b.high, 0])); g.setAttribute("tint", own(3, (b) => c.set(b.color).toArray()));
      const m = new THREE.Mesh(g, (coats[large ? 1 : 0] ??= leafMaterial())); m.receiveShadow = large; y.extra.push(near(y, m, far[large ? 1 : 0]));
    }
  }
}

/** Small things that float down around the camera wherever it goes: leaves here, and in another place petals, snow, paper or dust. One draw call. `fall` and `along` are metres in a second. */
export function drift(y: Yard, colors: readonly string[], o: { many?: number; size?: number; fall?: number; along?: number } = {}): void {
  if (software) return;
  const many = o.many ?? 90, rnd = dice(31), g = new THREE.InstancedBufferGeometry(), c = new THREE.Color(), at: number[] = [], tint: number[] = []; for (let i = 0; i < many; i++) { at.push(rnd(), rnd(), rnd(), rnd()); tint.push(...c.set(colors[i % colors.length]).toArray()); }
  g.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, 0, 0, 0, -0.45, 1, 0, 0, 0, 0, 0.45], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute("at", new THREE.InstancedBufferAttribute(new Float32Array(at), 4)); g.setAttribute("tint", new THREE.InstancedBufferAttribute(new Float32Array(tint), 3)); g.instanceCount = many;
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { time: clock, wind, size: { value: o.size ?? 0.16 }, speed: { value: new THREE.Vector2(o.along ?? 1.6, o.fall ?? 0.9) } },
    // The same few are used again and again: who leaves the box around the camera comes in on the other side. None are right before your eyes.
    vertexShader: "attribute vec4 at; attribute vec3 tint; uniform float time, size; uniform vec3 wind; uniform vec2 speed; varying vec3 c; void main() { vec3 room = vec3(56., 18., 56.), p = at.xyz * room + vec3(wind.x * speed.x, -speed.y * (.7 + .6 * at.w), wind.y * speed.x) * time; p.xz += sin(time * (.6 + at.w) + at.w * 40.) * .7; p = mod(p - cameraPosition, room) - room * .5; float far = length(p), k = size * (.7 + .6 * at.w) * smoothstep(4., 9., far) * (1. - smoothstep(20., 28., far)); float a = time * (1.2 + 2. * at.w) + at.w * 50., s = sin(a), q = cos(a); vec3 v = position * k; v = vec3(v.x * q, v.x * s, v.z); v = vec3(v.x * s + v.z * q, v.y + v.z * s * .7, v.x * q - v.z * s); c = tint * (.75 + .35 * abs(q)); gl_Position = projectionMatrix * viewMatrix * vec4(p + cameraPosition + v, 1.); }",
    fragmentShader: "varying vec3 c; void main() { gl_FragColor = vec4(c, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}" });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.userData.free = () => { g.dispose(); m.dispose(); }; y.extra.push(mesh);
}
