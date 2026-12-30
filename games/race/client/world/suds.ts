import * as THREE from "three";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { software, solid } from "../../../../core/client/device.ts";
import { clock, patch, WORLD, WORLD_AT } from "../../../../core/client/shade.ts";
import { OUTSIDE, WINDOW } from "./nightbath.ts";
import { Kit, lamplit, type Paint, type V3 } from "./kit.ts";
import { paper } from "./paper.ts";
import type { Yard } from "./parts.ts";
import { FULL, RIM } from "../../tracks/bath.ts";

const WATER = RIM - FULL;

// What makes the bathroom wet and shiny: glaze that mirrors the room, soap film, towelling, the tiles with their lamps and drops, and the things
// that stand around for the mood. On slow computers none of it is there: every shape goes into the ordinary kit.

export type Finish = "china" | "chrome" | "terry" | "leaf";

/** The room as a shiny thing sees it: the floor, teal walls with their coral band, the ceiling, the blue window and the warm lamp. */
const ROOM_SEEN = `
vec3 lampSeen(vec3 r) { return vec3(1.6, 1.05, .55) * (pow(max(dot(r, vec3(.1, .55, .83)), 0.), 60.) + .6 * pow(max(dot(r, vec3(-.62, .45, -.64)), 0.), 120.)); }
vec3 roomSeen(vec3 r) {
  vec3 c = mix(vec3(.05, .34, .42), vec3(.02, .13, .25), smoothstep(-.4, -.02, r.y));
  c = mix(c, vec3(.6, .3, .1), smoothstep(.13, .16, r.y) * smoothstep(.24, .21, r.y));
  c = mix(c, vec3(.16, .2, .62), smoothstep(.22, .6, r.y)); c += vec3(.9, .85, .95) * smoothstep(.93, .97, dot(r, normalize(vec3(.8, .42, .1))));
  float w = smoothstep(.6, .7, -r.z) * smoothstep(.02, .06, r.y) * smoothstep(.55, .5, r.y) * smoothstep(.36, .3, abs(r.x));
  w *= smoothstep(.008, .025, abs(r.x)) * smoothstep(.008, .025, abs(r.y - .28));
  return mix(c, vec3(.32, .42, 1.), w);
}`;
const SEE = `vec3 V = normalize(vAt - cameraPosition), N = normalize(vUp); if (dot(N, V) > 0.) N = -N; vec3 R = reflect(V, N); float f = pow(1. - max(dot(-V, N), 0.), 3.);`;

const made = new Map<Finish, THREE.Material>();
function material(kind: Finish): THREE.Material {
  let m = made.get(kind); if (m) return m;
  const base = lamplit(solid({ vertexColors: true, map: paper().texture, roughness: kind === "china" ? 0.34 : kind === "chrome" ? 0.25 : 0.85 }));
  const common = { key: `bath-${kind}`, head: WORLD + ROOM_SEEN, vertex: WORLD_AT };
  m = kind === "china" ? patch(base, { ...common, end: `${SEE} outgoingLight = mix(outgoingLight, roomSeen(R), .04 + .3 * f); outgoingLight += diffuseColor.rgb * f * .22 + lampSeen(R) * .5;` })
    : kind === "chrome" ? patch(base, { ...common, end: `${SEE} vec3 tint = mix(vec3(1.), diffuseColor.rgb, .75); outgoingLight = mix(outgoingLight, roomSeen(R) * tint * 1.35, .66) + lampSeen(R) * tint * .8;` })
    // Towelling: loops of thread that catch the light, and a soft edge against it.
    : kind === "terry" ? patch(base, { ...common,
      color: "vec3 q = floor(vAt * 3.7); float h = fract(sin(dot(q, vec3(12.99, 78.23, 37.71))) * 43758.5); float near = smoothstep(220., 40., distance(vAt, cameraPosition)); diffuseColor.rgb *= 1. + (h - .5) * .15 * near + .05 * sin(vAt.y * 2.1) * near;",
      end: `${SEE} outgoingLight += diffuseColor.rgb * f * .45;` })
    : patch(base, { ...common, end: `${SEE} outgoingLight += diffuseColor.rgb * vec3(1.3, 1.4, .5) * f * .6 + lampSeen(R) * .16;` });
  made.set(kind, m); return m;
}

/** Makes a finished mesh shiny (or fluffy), and round where it was made of flat pieces. */
export function shine<T extends THREE.Mesh>(mesh: T, kind: Finish): T {
  if (software) return mesh;
  mesh.geometry = toCreasedNormals(mesh.geometry, 0.95); mesh.material = material(kind); return mesh;
}

const kits = new WeakMap<Yard, Map<Finish, Kit>>();
/** A kit for things with this finish. On slow computers it is the ordinary kit. */
export function finished(y: Yard, kind: Finish): Kit {
  if (software) return y.kit;
  let all = kits.get(y); if (!all) kits.set(y, (all = new Map()));
  let k = all.get(kind); if (!k) { all.set(kind, (k = new Kit(y.light, true))); k.put(0, 0, 0); }
  return k;
}
/** After the last shape: one mesh for every finish. */
export function* finish(y: Yard): Generator<void, void, void> {
  for (const [kind, k] of kits.get(y) ?? []) { yield; for (const mesh of k.meshes(kind === "leaf" || kind === "china")) { const m = shine(mesh as THREE.Mesh, kind); m.matrixAutoUpdate = false; y.extra.push(m); } }
  kits.delete(y);
}

// ---------------------------------------------------------------- foam

interface Ball { x: number; y: number; z: number; r: number; high: number }
const foams = new WeakMap<Yard, Ball[]>();
/** One soap bubble of a heap. */
export function bubble(y: Yard, x: number, h: number, z: number, r: number, high: number): void {
  let all = foams.get(y); if (!all) foams.set(y, (all = [])); all.push({ x, y: h, z, r, high });
}
/** All the heaps: round bubbles with a skin of rainbow, and small ones that cling to them. */
export function froth(y: Yard): void {
  const all = foams.get(y); if (!all || software) return; foams.delete(y);
  const skin = patch(solid({ color: "#ffffff", roughness: 0.3, emissive: "#5a6c80", emissiveIntensity: 0.4 }), { key: "bath-bubble", head: WORLD + ROOM_SEEN, vertex: WORLD_AT,
    end: `${SEE} vec3 bow = .58 + .55 * cos(6.283 * (f * 1.4 + N.y * .4 + (vAt.x + vAt.z) * .045 + vec3(0., .33, .67))); outgoingLight = mix(outgoingLight, bow, smoothstep(.02, .6, f) * .85); outgoingLight += lampSeen(R) * .55 + vec3(.5) * pow(max(dot(R, vec3(.45, .8, -.4)), 0.), 40.);` });
  // Only the upper part of a ball, because the rest is always in the water. In four pieces, because most of the bath is behind you.
  const half = new THREE.SphereGeometry(1, 10, 5, 0, Math.PI * 2, 0, Math.PI * 0.62), o = new THREE.Object3D(), parts: Ball[][] = [[], [], [], []];
  all.forEach((b, i) => { const part = parts[(b.x > 40 ? 1 : 0) + (b.z > -212 ? 2 : 0)]; part.push(b); if (i % 3) return; const a = i * 2.4, r = b.r * (0.22 + 0.2 * ((i * 7) % 5) / 5), up = 0.35 + 0.5 * ((i * 3) % 4) / 4, d = b.r * Math.sqrt(1 - up * up); part.push({ x: b.x + Math.cos(a) * d, y: b.y + up * b.r * b.high, z: b.z + Math.sin(a) * d, r, high: 1 }); });
  for (const part of parts) { if (!part.length) continue; const m = new THREE.InstancedMesh(half, skin, part.length); part.forEach((b, i) => { o.position.set(b.x, b.y, b.z); o.scale.set(b.r, b.r * b.high, b.r); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.computeBoundingSphere(); m.receiveShadow = false; m.matrixAutoUpdate = false; y.extra.push(m); }
}

// ---------------------------------------------------------------- walls and floor

/** Lamps on the walls: where they hang, and which wall they are on (the way out of it). */
export const SCONCES: readonly (readonly [number, number, number, number, number])[] = [[-75, 66, -432, 0, 1], [195, 66, -432, 0, 1], [-110, 66, 122, 0, -1], [232, 66, 122, 0, -1], [-330, 66, -340, 1, 0], [-330, 66, -170, 1, 0], [420, 66, -124, -1, 0], [420, 66, -200, -1, 0]];

/** Glazed tiles: a mosaic band with ducks on the waves, pools of lamp light, the lamps mirrored in the glaze, drops that run down, and light off the water on walls and ceiling. */
export function glaze<M extends THREE.Material>(m: M): M {
  const lamps = SCONCES.map(([x, h, z, a, b]) => `vec3(${(x + a * 9).toFixed(1)}, ${h.toFixed(1)}, ${(z + b * 9).toFixed(1)})`).join(", ");
  return patch(m, { key: "bath-glaze", uniforms: { time: clock }, head: WORLD + WINDOW + OUTSIDE + `
uniform float time; vec3 glazeAdd = vec3(0.);
float hash21(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float disc(vec2 p, vec2 c, float r) { return smoothstep(r + .12, r - .12, length(p - c)); }`, vertex: WORLD_AT,
    color: `
vec3 n = normalize(vUp); float h = vAt.y + .35, dist = distance(vAt, cameraPosition), near = smoothstep(560., 220., dist);
float wall = step(abs(n.y), .5), floorish = step(.5, n.y), ceiling = step(n.y, -.5), along = abs(n.x) > .5 ? vAt.z : vAt.x;
vec2 tile = floor(vec2(wall > .5 ? along : vAt.x, wall > .5 ? h : vAt.z) / 13.);
float odd = hash21(tile);
if (ceiling > .5 || (wall > .5 && h > 117.)) diffuseColor.rgb = ceiling > .5 ? vec3(.045, .05, .2) : vec3(.1, .095, .27);
else diffuseColor.rgb *= 1. + (odd - .5) * (wall > .5 ? .09 : .06);
if (floorish > .5) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.2, .45, .55), .35) * vec3(.24, .32, .56);
if (wall > .5 && h < 117.) diffuseColor.rgb *= mix(vec3(.4, .5, .82), vec3(.5, .66, .84), smoothstep(8., 100., h));
if (wall > .5 && h < 78.) {
  // A mosaic all around the room: three rows of waves with scales, a line of gold on each, and ducks that ride on the last.
  vec2 cell = floor(vec2(along, h) / 1.5), p = mix(vec2(along, h), (cell + .5) * 1.5, .8 * near), seam = abs(fract(vec2(along, h) / 1.5) - .5); vec3 c = diffuseColor.rgb; float on = 0.;
  for (int i = 0; i < 3; i++) {
    float n = float(i), u = p.x + n * 37., top = 56. - n * 17. + (7. - n) * sin(u * (.052 + n * .013)) + 3. * sin(u * .117 + n * 2.), d = top - p.y;
    if (i == 1) { float at = floor(along / 104.), x = p.x - at * 104. - 52., foot = 56. + 7. * sin((at * 104. + 52.) * .052) + 3. * sin((at * 104. + 52.) * .117) + 4.; vec2 q = vec2(x * (hash21(vec2(at, 3.)) > .5 ? 1. : -1.), p.y - foot) / 2.3;
      float duck = max(max(disc(q * vec2(.8, 1.), vec2(0.), 3.1), disc(q, vec2(5.4, 3.2), 2.2)), disc(q, vec2(-3.2, 1.9), 1.6)); if (h > top - 17. ) { c = mix(c, vec3(1., .62, .02), duck); c = mix(c, vec3(.95, .2, .03), disc(q, vec2(8., 2.8), 1.)); c = mix(c, vec3(.01), disc(q, vec2(6., 3.9), .5)); on = max(on, duck); } }
    if (d > 0.) {
      vec2 g = vec2(u / 15., d / 7.5), id = floor(g); g.x += .5 * mod(id.y, 2.); vec2 z = vec2(fract(g.x) - .5, fract(g.y)); float r = length(z * vec2(15., 7.5) - vec2(0., 7.5)), scale = smoothstep(.75, .25, abs(mod(r + 1.6, 2.7) - 1.35)) * step(r, 7.6);
      c = i == 0 ? vec3(.03, .27, .37) : i == 1 ? vec3(.025, .13, .33) : vec3(.02, .05, .2); c *= 1. + .55 * scale * near; c = mix(c, vec3(.42, .72, .78), smoothstep(3.2, 2.4, d) * .7); if (i < 2) c = mix(c, vec3(.8, .47, .1), smoothstep(1.3, .8, abs(d - 4.4)) * .65); on = 1.;
    }
  }
  c *= 1. - .28 * smoothstep(.36, .5, max(seam.x, seam.y)) * near * on; c *= mix(1., .84 + .32 * hash21(cell), on * near); diffuseColor.rgb = c;
}
// The glaze: every tile lies a little crooked, so each mirrors the lamps in its own way.
vec3 bent = normalize(n + (vec3(hash21(tile + 3.1), hash21(tile + 7.7), hash21(tile + 9.2)) - .5) * .035);
vec3 V = (vAt - cameraPosition) / dist, Rf = reflect(V, bent);
float shiny = ceiling > .5 || (wall > .5 && h > 117.) ? 0. : 1.;
vec3 warm = vec3(0.), spark = vec3(0.);
vec3 lamps[${SCONCES.length}] = vec3[${SCONCES.length}](${lamps});
for (int i = 0; i < ${SCONCES.length}; i++) {
  vec3 d = lamps[i] - vAt; float l = length(d * vec3(1., .72, 1.));
  warm += vec3(1.5, .72, .25) * (exp(-l * l / 1500.) + .3 * exp(-l * l / 9000.));
  spark += vec3(1.3, .85, .45) * pow(max(dot(Rf, normalize(d)), 0.), 900.) * shiny;
}
float moon = exp(-pow(length((vAt - vec3(60., 70., -432.)) * vec3(.7, 1., 1.)) / 105., 2.));
glazeAdd = diffuseColor.rgb * (warm * 1.6 + vec3(.1, .18, .75) * moon * .9 + vec3(.9, 1.3, 2.6) * moonPatch(vAt) * floorish) + spark * .3;
float fres = pow(1. - max(dot(-V, n), 0.), 3.);
glazeAdd += vec3(.22, .28, .4) * fres * shiny * (floorish > .5 ? .55 : .25);
// Light off the water, wavering on walls and ceiling.
if (floorish < .5) {
  vec3 p = vAt * .085; float t = time * .7;
  float a = sin(p.x * 1.3 + t + 2. * sin(p.z * .7 - t * .6)) + sin(p.z * 1.2 - t * .8 + 2. * sin(p.y * .9 + t * .5)) + sin((p.x + p.y * 1.7 - p.z) * .8 + t * .9);
  float c = pow(max(0., 1. - abs(a) * .8), 4.);
  glazeAdd += vec3(.35, .75, .8) * c * exp(-length(vAt.xz - vec2(70., -214.)) / 210.) * (ceiling > .5 ? .8 : .3) * smoothstep(3., 12., h);
}
// The ceiling is painted as the night, with stars of gold, and green from the bath below it.
if (ceiling > .5) {
  float r = length((vAt.xz - vec2(60., -214.)) * vec2(.7, 1.)); glazeAdd += vec3(.02, .2, .25) * exp(-r * r / 22000.) + vec3(.03, .03, .11);
  vec2 g = vAt.xz / 46., id = floor(g), q = (fract(g) - .3 - .4 * vec2(hash21(id), hash21(id + 5.))) * 46.; float big = 3. + 5. * hash21(id + 2.), star = pow(abs(q.x) / big, .55) + pow(abs(q.y) / big, .55);
  glazeAdd += vec3(.9, .6, .2) * smoothstep(1.08, .92, star) * step(.35, hash21(id + 8.)) * (.75 + .25 * sin(time * 1.3 + id.x * 5. + id.y * 3.));
}
// The big window at the end of the start straight.
if (n.x < -.5) {
  vec2 w = vec2(vAt.z, h); float d = pane(w); glazeAdd += diffuseColor.rgb * vec3(.25, .4, 1.5) * exp(-max(d, 0.) / 26.);
  if (d < 6.) {
    float frame = max(smoothstep(-.4, .4, d), bars(w, 1.7, .5));
    vec3 o = outside(vAt, (vAt - cameraPosition) / dist, time); o += vec3(.05, .07, .2) * smoothstep(-22., 0., d);
    diffuseColor.rgb = mix(vec3(0.), vec3(.62, .56, .6), frame); glazeAdd = mix(o, vec3(.05, .06, .16) * (1. + smoothstep(3., 5., d)), frame);
  } else {
    float x = abs(w.x - 10.), edge = 82. + 10. * smoothstep(74., 30., abs(h - 74.)) * -1. + 6. * sin(h * .06); 
    if (x > 76. && x < edge + 26. && h > 14. && h < 150.) { float fold = .5 + .5 * sin(x * .95 + sin(h * .045) * 1.5), tie = smoothstep(4., 3., abs(h - 74.)); vec3 c = mix(vec3(.3, .05, .1), vec3(.85, .22, .2), fold); diffuseColor.rgb = mix(c, vec3(1., .65, .1), tie); glazeAdd = diffuseColor.rgb * vec3(.35, .3, .55); }
    if (h > 149. && h < 152.5 && x < 112.) { diffuseColor.rgb = vec3(1., .65, .2); glazeAdd = vec3(.3, .18, .06); }
  }
}
// Where it is steamy the wall is wet, and drops run down it.
if (wall > .5 && h < 117. && dist < 420. && n.x > -.5) {
  vec2 q = vec2(along / 5.5, h / 22.); float col = floor(q.x), r1 = hash21(vec2(col, 1.3));
  float fall = q.y + time * (.04 + .1 * r1) + r1 * 9.; vec2 id = vec2(col, floor(fall));
  if (hash21(id) > .82) {
    vec2 d = vec2((fract(q.x) - .2 - .6 * hash21(id + 4.)) * 5.5, (fract(fall) - .25) * 22.);
    float drop = smoothstep(1., .7, length(d * vec2(1.5, 1.))), trail = smoothstep(.45, .1, abs(d.x)) * step(0., d.y) * smoothstep(13., 1., d.y);
    glazeAdd += (vec3(.1, .2, .26) * trail * .4 + drop * (vec3(.1, .2, .24) + vec3(.55) * smoothstep(.55, .1, length(d - vec2(-.2, .35))))) * near;
    diffuseColor.rgb *= 1. - .25 * drop * smoothstep(.2, -.6, d.y) * near;
  }
}`,
    light: "totalEmissiveRadiance += glazeAdd;" });
}

// ---------------------------------------------------------------- what stands around for the mood

/** Whether nothing of the road or anything else is within `r` metres. */
function clear(y: Yard, x: number, z: number, r: number): boolean {
  for (const p of y.t.paths) for (let i = 0; i < p.n; i += 2) if (Math.hypot(p.x[i] - x, p.y[i] - z) < r + p.half[i] + p.left[i] + 3) return false;
  return true;
}
/** Wall lamps, candles as thick as towers, pot plants and a stool with rolled towels. */
export function mood(y: Yard, floor: number, depth: (x: number, z: number) => number): void {
  if (software) return;
  const chrome = finished(y, "chrome"), china = finished(y, "china"), terry = finished(y, "terry"), leaf = finished(y, "leaf");
  for (const [x, h, z, a, b] of SCONCES) {
    chrome.put(x + a * 2, h - 8, z + b * 2); chrome.round(0, -3, 0, [[0, 0], [3, 1], [1.4, 4], [1.4, 8]], 10, { color: "#ffd58a" }); chrome.beam([0, 2, 0], [a * 7, 2, b * 7], 1.4, { color: "#ffd58a" });
    china.put(x + a * 9, h, z + b * 9, 0, 1.6); china.round(0, -4, 0, [[0, 0], [7, 0.2], [4, 10], [0, 10.2]], 16, { color: "#ffc673", glow: 0.75 });
    chrome.put(x + a * 9, h, z + b * 9, 0, 1.6); chrome.round(0, -6.5, 0, [[0, 0], [1.6, 1], [0.8, 2.6]], 10, { color: "#ffd58a" }); chrome.round(0, 6, 0, [[4.4, 0], [3.8, 1], [0, 1.6]], 12, { color: "#ffd58a" });
    y.glows.push({ x: x + a * 12, y: h, z: z + b * 12, color: "#ffa640", size: 16, power: 0.22, floor: -400 });
  }
  const candle = (x: number, z: number, r: number, h: number, color: string) => {
    china.put(x, floor, z); china.round(0, 0, 0, [[r + 1, 0], [r + 1.6, 1], [r, 1.2]], 16, { color: "#8fb0c4" }); china.round(0, 1, 0, [[r, 0], [r, h], [r * 0.82, h + 0.7], [r * 0.3, h - 0.3], [0, h - 0.4]], 16, { color, glow: 0.02 });
    china.pole(0, h, 0, 0.22, 1.8, { color: "#4a3a30" }, 4); china.round(0, h + 1.4, 0, [[0.5, 0], [1.15, 1.6], [0.6, 3], [0, 4.6]], 8, { color: "#ffc35a", glow: 3.2 });
    y.glows.push({ x, y: floor + h + 4, z, color: "#ffac4a", size: 12, power: 0.55, floor }); y.light.add(x, floor + h + 6, z, "#ffb060", 1.3, 26);
  };
  const candles = (x: number, z: number) => { if (!clear(y, x, z, 11) || depth(x, z) > -5) return; candle(x, z, 3.6, 19, "#d9a56a"); candle(x + 8, z + 3, 3, 12, "#d4546a"); candle(x - 2, z + 8, 2.6, 8, "#8a62c8"); };
  /** A pot with big leaves on stems that bend outward. */
  const plant = (x: number, z: number, size: number) => {
    if (!clear(y, x, z, 17 * size) || depth(x, z) > -17 * size) return;
    china.put(x, floor, z, 0, size); china.round(0, 0, 0, [[7, 0], [10.5, 14], [11.5, 15], [11.5, 17], [9.6, 17], [9, 15], [0, 15]], 18, (j) => ({ color: j === 1 || j === 2 || j === 3 ? "#fff1e2" : "#ff7f6b" }));
    for (let i = 0; i < 13; i++) {
      const a = i * 2.4 + x, out = 6 + (i % 4) * 4.5, up = 46 - (i % 5) * 6, c = Math.cos(a), s = Math.sin(a), wide = 6.5 + (i % 3) * 1.5;
      leaf.put(x, floor, z, 0, size);
      const P = (u: number, side: number): V3 => { const r = out + u * 16, h = up + Math.sin(u * 2.4) * 7 - u * u * 9, w = side * wide * Math.sin(Math.PI * Math.min(1, 0.06 + u * 0.94)) ** 0.8; return [c * r - s * w, h - Math.abs(side) * 1.6, s * r + c * w]; };
      leaf.beam([c * 2, 15, s * 2], P(0, 0), 0.8, { color: "#3f7a34" });
      const paint: Paint = { color: ["#2f8f4a", "#46a84c", "#1f7550"][i % 3] }, light: Paint = { color: ["#57b35a", "#74c552", "#3d9c62"][i % 3] };
      for (let j = 0; j < 5; j++) for (const [p, q, side] of [[paint, -1, 0], [light, 0, 1]] as const) { const A = P(j / 5, q), B = P(j / 5, side), C = P((j + 1) / 5, side), D = P((j + 1) / 5, q); leaf.quad(A, B, C, D, p); leaf.quad(D, C, B, A, p); }
    }
  };
  for (const [x, z] of [[-200, -250], [300, -150], [180, -60]] as const) plant(x, z, 1.15);
  for (const [x, z] of [[-130, -330], [252, -250], [-175, -150], [110, -60], [330, -250], [30, -100], [-140, -40]] as const) candles(x, z);
  /** Rolled towels in a stack. */
  const towels = (x: number, z: number, turn: number) => {
    if (!clear(y, x, z, 21) || depth(x, z) > -14) return; terry.put(x, floor, z, turn);
    [[0, -11, "#ff8f7a"], [0, 0, "#fff1e2"], [0, 11, "#ffd23a"], [1, -5.5, "#fff1e2"], [1, 5.5, "#54cfd2"], [2, 0, "#ff8f7a"]].forEach(([level, at, color]) => { const h = 5.4 + (level as number) * 9.4, N = 16, len = 13; for (let i = 0; i < N; i++) { const A = (i / N) * 6.2832, B = ((i + 1) / N) * 6.2832, P = (a: number, x2: number, r: number): V3 => [x2, h + Math.sin(a) * r, (at as number) + Math.cos(a) * r], q = { color: color as string }; terry.quad(P(A, -len, 5.4), P(A, len, 5.4), P(B, len, 5.4), P(B, -len, 5.4), q); for (const e of [-1, 1]) for (const [r0, r1, c] of [[0, 2, color], [2, 3.4, "#e8d8c8"], [3.4, 5.4, color]] as const) { const Q = { color: c as string }; if (e > 0) terry.quad(P(A, len, r0), P(A, len, r1), P(B, len, r1), P(B, len, r0), Q); else terry.quad(P(B, -len, r0), P(B, -len, r1), P(A, -len, r1), P(A, -len, r0), Q); } } });
  };
  for (const [x, z, turn] of [[-160, -220, 0.5], [285, -215, 1.9], [130, -340, 0.2]] as const) towels(x, z, turn);
  /** A bar of soap in its dish, sitting in its own lather. */
  const dish = (x: number, z: number, turn: number, color: string) => {
    if (!clear(y, x, z, 12) || depth(x, z) > -12) return; china.put(x, floor, z, turn, 0.75);
    china.round(0, 0, 0, [[9, 0], [12.5, 3.5], [13.5, 4], [12, 4.6], [9, 2.4], [0, 2.2]], 20, { color: "#fff1e2" }); china.soft = 0.45; china.box(0, 2.4, 0, 15, 7, 10, { color }); china.soft = 0;
    for (let i = 0; i < 16; i++) { const a = i * 2.4; bubble(y, x + Math.cos(a) * (5 + (i % 3) * 1.8), floor + 3 + (i % 4) * 0.4, z + Math.sin(a) * (5 + (i % 3) * 1.8), 0.7 + ((i * 7) % 5) * 0.22, 0.9); }
  };
  // Along the long stretches over the floor, something to drive past: just behind the wall, and high enough to be seen over it.
  const L = y.t.length;
  ([[70, 1, 0], [128, -1, 2], [1270, -1, 1], [1330, 1, 2], [1400, -1, 0], [1720, 1, 1], [1800, -1, 2], [1880, 1, 0], [L - 190, -1, 1], [L - 90, 1, 2]] as const).forEach(([s, side, what], i) => {
    const q = y.at(s, side * (y.wall(s, side) + 17)); if (y.taken.some((v) => Math.hypot(v.x - q.x, v.z - q.z) < v.r + 12)) return;
    if (what === 0) candles(q.x, q.z); else if (what === 1) towels(q.x, q.z, q.turn + 1.3); else dish(q.x, q.z, q.turn + 0.4, ["#ff8fc0", "#8fe3c4", "#b59cff"][i % 3]);
  });
  boats(y, depth);
}
/** Toy boats that rock on the water. */
function boats(y: Yard, depth: (x: number, z: number) => number): void {
  const m = new Kit(y.light, true), white: Paint = { color: "#ffffff" }; m.put(0, 0, 0);
  const hull = (h: number, w: number): V3[] => [[7, h, 0], [3, h, w], [-5, h, w * 0.85], [-5, h, -w * 0.85], [3, h, -w]], low = hull(-0.6, 2), top = hull(2.4, 3.6);
  for (let i = 0; i < 5; i++) { const j = (i + 1) % 5; m.quad(low[j], low[i], top[i], top[j], { color: "#e8434f" }); m.tri([0, 2.4, 0], top[j], top[i], { color: "#ffd23a" }); }
  m.pole(0, 2.4, 0, 0.35, 11, { color: "#fff1e2" }, 6); for (const [a, b, c, p] of [[[0.4, 4, 0], [6, 4.4, 0], [0.4, 13, 0], white], [[-0.4, 3.8, 0], [-4.6, 4.4, 0], [-0.4, 11.5, 0], { color: "#2ec4c6" }]] as const) { m.tri(a, b, c, p); m.tri(a, c, b, p); }
  const at = ([[150, -190], [30, -250], [-60, -195], [170, -240]] as const).filter(([x, z]) => depth(x, z) > 9 && clear(y, x, z, 4));
  if (!at.length) return;
  const one = shine(m.whole(false), "china"), all = new THREE.InstancedMesh(one.geometry, one.material as THREE.Material, at.length), o = new THREE.Object3D(); all.frustumCulled = false; y.extra.push(all);
  y.moving.push((time) => { at.forEach(([x, z], i) => { o.position.set(x + Math.sin(time * 0.17 + i * 2) * 3, WATER + 0.25 * Math.sin(time * 1.2 + i), z + Math.cos(time * 0.13 + i) * 3); o.rotation.set(0.14 * Math.sin(time * 1.4 + i * 1.7), i * 1.9 + Math.sin(time * 0.2 + i) * 0.5, 0.07 * Math.sin(time * 0.9 + i)); o.scale.setScalar(1.15); o.updateMatrix(); all.setMatrixAt(i, o.matrix); }); all.instanceMatrix.needsUpdate = true; });
}
