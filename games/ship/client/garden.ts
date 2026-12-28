import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { COLORS } from "../../../core/client/character.ts";
import { BASE, CUPBASE, statueOf } from "../../../core/client/prizes.ts";
import { software } from "../../../core/client/device.ts";
import { heightOf, type PlaceDef } from "../places.ts";
import { WIND, anywhere, fluff, ground, leaves, meadow, plume, skirt, water } from "./nature.ts";
import { ART } from "../art.ts";
import { picture } from "./art.ts";
import { ball, box, clear, cone, cyl, fab, flame, free, fuse, glow, group, halos, mat, mesh, ring, rock, sign } from "./kit.ts";
import { prize, toy } from "./models.ts";
import type { Around, Live } from "./pieces.ts";

// How everything looks that only stands on a home planet, see garden.ts next to the rules. Few and large shapes, because a planet has many of them.

type V3 = [number, number, number];
interface Build { still: THREE.Group; live: THREE.Group; c: string }
const GOLD = "#ffc62e", WOOD = "#a8733f", BARK = "#7a5236", STONE = "#a9b0c0";
/** A stone or a clump: round, with a few flat sides, as if water polished it. */
const leaf = (r: number, c: THREE.ColorRepresentation, at: V3, turn = 0, _d = 1) => {
  const g = rock(r, 4), p = g.attributes.position, v = new THREE.Vector3(), k = turn * 3 + r * 40;
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); let l = 1; for (let q = 0; q < 6; q++) { const a = k + q * 2.4, y = Math.sin(k * 1.7 + q * 1.9), m = Math.sqrt(1 - y * y); l = Math.min(l, 0.84 / Math.max(0.6, v.x * Math.cos(a) * m + v.y * y + v.z * Math.sin(a) * m)); } v.multiplyScalar(r * l * 1.06); p.setXYZ(i, v.x, v.y, v.z); }
  const s = mergeVertices(g.deleteAttribute("uv").deleteAttribute("normal"), 1e-4); s.computeVertexNormals(); g.dispose();
  return mesh(s, mat(c, { roughness: 0.9 }), at, [turn, turn * 2, 0]);
};
const shade = (c: string, k: number) => new THREE.Color(c).multiplyScalar(k);
const gold = () => mat(GOLD, { metalness: 0.7, roughness: 0.25 });
const fused = (...o: THREE.Object3D[]): THREE.Group => { const g = group(...o); fuse(g); return g; };
/** How far the ground of a planet drops at this distance from where a piece stands. */
const drop = (r: number) => Math.sqrt(100 - r * r) - 10;
/** Embers that rise from a fire, sway, and go out. */
function embers(): THREE.Points {
  const n = 18, g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute("seed", new THREE.BufferAttribute(Float32Array.from({ length: n }, (_, i) => i), 1)); g.userData.keep = true;
  const o = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 } },
    vertexShader: "attribute float seed; uniform float t; varying float k; void main() { float a = fract(sin(seed * 12.99) * 437.5), b = fract(a * 57.3), v = fract(t * (.22 + a * .2) + b); k = min(1., v * 8.) * pow(1. - v, 1.4) * (.7 + .3 * sin(t * 19. + seed)); vec3 p = vec3(sin(t * (1. + a) + seed) * (.1 + v * .32) + (b - .5) * .3, .5 + v * (2. + b), cos(t * (1.2 - b * .4) + seed * 2.) * (.1 + v * .3) + (a - .5) * .3); vec4 q = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * q; gl_PointSize = clamp(52. * (.6 + a) / -q.z, 2., 40.); }",
    fragmentShader: "varying float k; void main() { float d = length(gl_PointCoord - .5) * 2.; if (d > 1.) discard; gl_FragColor = vec4(mix(vec3(1., .22, .02), vec3(1., .72, .25), smoothstep(.5, .0, d)) * k * (pow(1. - d, 2.) * .8 + smoothstep(.42, .2, d)), 1.); }" }));
  o.frustumCulled = false; o.raycast = () => {}; o.renderOrder = 3; return o;
}
/** Light that a lamp throws on the ground around it. It follows the round ground. */
function pool(r: number, color: string, strong: number): THREE.Object3D {
  if (software) return group();
  const g = new THREE.RingGeometry(0.02, r, 28, 7).rotateX(-Math.PI / 2), p = g.attributes.position, a = new Float32Array(p.count * 3), c = new THREE.Color(color);
  for (let i = 0; i < p.count; i++) { const l = Math.hypot(p.getX(i), p.getZ(i)), k = Math.max(0, 1 - l / r) ** 1.7 * strong; p.setY(i, drop(l) + 0.09); a.set([c.r * k, c.g * k, c.b * k], i * 3); }
  g.setAttribute("color", new THREE.BufferAttribute(a, 3)); g.userData.keep = true;
  const o = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3 })); o.raycast = () => {}; o.renderOrder = 1; return o;
}
/** What a flag shows until somebody chose a sticker for it. */
const FLAGS = ["Toy rocket", "Star", "Heart", "Rubber duck", "Crown", "Happy sun", "Sheep", "Ringed planet", "Mushroom", "Lightning"].map((n) => ART.indexOf(n));
/** Is somebody close enough to read this? */
const near = (a: Around, far: number): boolean => { const me = a.me(); return !!me && me.lengthSq() < far * far; };

/** Words that a war left on a piece: title, text, and an icon or a number. Drawn again when they change. */
function written(live: THREE.Group, draw: (title: string, text: string, more: string) => THREE.Object3D[]): Live {
  let was: string | undefined;
  const at = group();
  live.add(at);
  return { tick: (_dt, a) => {
    at.visible = !a.home || near(a, 17);
    const now = a.home?.words.get(a.id ?? "") ?? "";
    if (now === was || !at.visible) return;
    was = now;
    for (const o of [...at.children]) free(o);
    const [title = "", text = "", more = ""] = now.split("\n");
    at.add(...draw(title, text, more));
  } };
}
/** A text in lines of about this many letters. */
function lines(text: string, wide: number, most = 4): string[] {
  const out: string[] = [];
  for (const w of text.split(" ")) if (out.length && (out.at(-1)!.length + w.length < wide)) out[out.length - 1] += ` ${w}`; else out.push(w);
  if (out.length > most) { out.length = most; out[most - 1] += "..."; }
  return out;
}
const board = (w: number, h: number, text: string[], at: V3, turn = 0, ink?: string, paper?: string) => { const s = sign(w, h, text.length ? text : [" "], ink, paper); s.position.set(...at); s.rotation.set(turn, 0, 0); return s; };

/** Eight soft puffs out of a chimney, that grow, drift and dissolve. */
function fumes(at: V3): THREE.Points {
  const n = 8, g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(Array.from({ length: n }, () => at).flat(), 3)); g.setAttribute("seed", new THREE.Float32BufferAttribute(Array.from({ length: n }, (_, i) => i / n), 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: WIND.time, high: { value: 720 } },
    vertexShader: "attribute float seed; uniform float t, high; varying float a, s; void main() { float k = fract(t * .13 + seed), w = t * .7 + seed * 19.; s = seed; a = smoothstep(0., .14, k) * pow(1. - k, 1.3) * .62; vec3 p = position + vec3(k * k * .9 + sin(w) * .1 * k, k * 1.9, cos(w * 1.3) * .12 * k); vec4 v = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; gl_PointSize = min(high * .4, (.3 + k * .85) * high * .5 * projectionMatrix[1][1] / gl_Position.w); }",
    fragmentShader: "varying float a, s; void main() { vec2 q = gl_PointCoord * 2. - 1.; float r = length(q), wob = sin(atan(q.y, q.x) * 5. + s * 40.) * .06; float d = smoothstep(1., .15, r + wob); if (d < .01) discard; gl_FragColor = vec4(mix(vec3(.72, .76, .86), vec3(1., .98, .95), smoothstep(.7, -.7, q.y)), d * a);\n#include <colorspace_fragment>\n}" });
  const o = new THREE.Points(g, m), size = new THREE.Vector2(); o.raycast = () => {}; o.frustumCulled = false; o.renderOrder = 4; o.visible = !software;
  o.onBeforeRender = (r) => { const t = r.getRenderTarget(); m.uniforms.high.value = t ? t.height : r.getDrawingBufferSize(size).y; };
  return o;
}
/** A cloth in the wind, with a sticker printed on it. */
function cloth(live: THREE.Group, w: number, h: number, at: V3): { m: THREE.Mesh; wave(t: number): void; paint(color: string, n: number): void } {
  const g = new THREE.PlaneGeometry(w, h, 16, 3).translate(w / 2, 0, 0), c = document.createElement("canvas"), q = c.getContext("2d")!; c.width = software ? 128 : 384; c.height = Math.round((c.width * h) / w);
  // The picture is printed on the cloth itself, so nothing can ever come through anything.
  const map = new THREE.CanvasTexture(c), m = mesh(g, fab("#ffffff", "cloth", { side: THREE.DoubleSide, map }), at); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; live.add(m);
  return {
    m,
    wave: (t) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, Math.sin(x * 4.2 - t * 5 + p.getY(i) * 0.7) * 0.13 * Math.min(1, x * 1.4)); } p.needsUpdate = true; g.computeVertexNormals(); },
    paint: (color, n) => {
      const W = c.width, H = c.height; q.fillStyle = color; q.fillRect(0, 0, W, H); q.fillStyle = "#fff8ea"; q.fillRect(0, 0, W * 0.05, H);
      if (n) { q.beginPath(); q.arc(W / 2, H / 2, H * 0.42, 0, 7); q.fill(); q.drawImage(picture(n), W / 2 - H * 0.35, H * 0.15, H * 0.7, H * 0.7); }
      q.strokeStyle = "#fff8eab0"; q.lineWidth = Math.max(1, H * 0.012); q.setLineDash([H * 0.035, H * 0.03]); q.strokeRect(H * 0.04, H * 0.04, W - H * 0.08, H * 0.92); map.needsUpdate = true;
    },
  };
}

/** Colours of plants, that have nothing to do with their owner. */
export const GARDEN_COLORS: Record<string, string> = { tree: "#5cb85f", pine: "#2f8f6b", palm: "#59bb5a", bush: "#6cc265", cactus: "#4fbf6a", mushroom: "#ff5470", rocks: STONE, fence: "#f4efe4", gardenbench: "#c58b52", nose: "#f6a58c", sign: WOOD };

export const GARDEN_BUILD: Record<string, (b: Build) => Live | void> = {
  tree: ({ still, live, c }) => {
    still.add(mesh(cyl(0.13, 0.27, 1.8, 10), BARK, [0, 0.8, 0]), mesh(cyl(0.05, 0.09, 0.85, 7), BARK, [0.27, 1.45, 0], [0, 0, -0.8]), mesh(cyl(0.04, 0.08, 0.7, 7), BARK, [-0.22, 1.55, 0.05], [0.2, 0, 0.8]));
    for (let i = 0; i < 5; i++) { const a = i * 1.257 + 0.3; still.add(mesh(cone(0.09, 0.5, 6), BARK, [Math.cos(a) * 0.27, 0.06, Math.sin(a) * 0.27], [Math.sin(a) * 1.25, 0, -Math.cos(a) * 1.25])); }
    const top = fused(leaves(fluff(0.98, c, 190, 1), [0, 2.45, 0]), leaves(fluff(0.66, shade(c, 1.1), 110, 2), [0.72, 2.0, 0.2]), leaves(fluff(0.68, shade(c, 0.9), 110, 3), [-0.64, 2.08, -0.24]), leaves(fluff(0.56, shade(c, 1.12), 90, 4), [0.1, 3.12, 0.12]), ...[[0.55, 1.62, 0.72], [-0.5, 1.8, 0.72], [0.24, 2.5, 1.02], [-0.8, 2.35, 0.55], [0.95, 2.35, 0.5]].map(([x, y, z]) => mesh(ball(0.105, 12), mat("#f0443e", { roughness: 0.25 }), [x, y, z])));
    live.add(top);
    let k = 0;
    return { tick: (dt, a) => { k = Math.max(0, k - dt); top.rotation.z = Math.sin(a.t * 0.8) * 0.012 + Math.sin(k * 24) * k * 0.07; top.rotation.x = Math.cos(a.t * 0.63) * 0.01; }, react: (_n, _v, a) => { k = 1; a.note(210, 0.12, "triangle", 330); a.spray([0, 2, 0], 14, c, { speed: 2, size: 0.12, life: 1.1, gravity: 5 }); } };
  },
  pine: ({ still, live, c }) => {
    still.add(mesh(cyl(0.12, 0.22, 0.9, 9), BARK, [0, 0.35, 0]));
    const top = fused(...[[1.08, 1.25, 0.6], [0.88, 1.15, 1.2], [0.68, 1.05, 1.8], [0.48, 0.95, 2.4], [0.27, 0.8, 2.95]].map(([r, h, y], i) => leaves(skirt(r, h, shade(c, 0.8 + i * 0.09), 24 - i * 3, i + 2), [0, y, 0], i * 0.5)));
    live.add(top);
    return { tick: (_dt, a) => { top.rotation.z = Math.sin(a.t * 0.7) * 0.012; } };
  },
  palm: ({ still, live, c }) => {
    for (let i = 0; i < 6; i++) still.add(mesh(cyl(0.12 - i * 0.008, 0.15 - i * 0.008, 0.52, 7), i % 2 ? "#a5794c" : "#b98a59", [Math.sin(i * 0.17) * i * 0.13, 0.24 + i * 0.47, 0], [0, 0, -i * 0.09]));
    const top = group(), x = 0.66, y = 2.95;
    for (let i = 0; i < 10; i++) { const m = leaves(plume(1.55 - (i % 3) * 0.12, shade(c, 0.85 + (i % 3) * 0.12), i + 1), [0, 0.02, 0], i * 0.628 + (i % 2) * 0.2); m.rotation.order = "YXZ"; m.rotation.x = (i % 2) * -0.28; top.add(m); }
    top.add(mesh(ball(0.12, 8), "#6b4526", [0.1, -0.06, 0.1]), mesh(ball(0.12, 8), "#7a5230", [-0.12, -0.06, 0.04]), mesh(ball(0.11, 8), "#6b4526", [0.02, -0.08, -0.13]));
    fuse(top);
    top.position.set(x, y, 0);
    live.add(top);
    let k = 0;
    return { tick: (dt, a) => { k = Math.max(0, k - dt); top.rotation.z = Math.sin(a.t * 0.9) * 0.03 + Math.sin(k * 20) * k * 0.12; }, react: (_n, _v, a) => { k = 1; a.note(500, 0.5, "sine", 130); setTimeout(() => a.note(90, 0.12, "square"), 480); a.spray([x, y, 0], 5, "#6b4526", { speed: 1.2, size: 0.2, life: 0.9, gravity: 9 }); } };
  },
  bush: ({ still, c }) => { still.add(leaves(fluff(0.48, c, 90, 5), [0, 0.32, 0]), leaves(fluff(0.36, shade(c, 1.12), 60, 6), [0.4, 0.22, 0.1]), leaves(fluff(0.34, shade(c, 0.88), 60, 7), [-0.38, 0.2, 0.12]), ...[[0.1, 0.72, 0.1], [0.4, 0.5, 0.25], [-0.25, 0.48, 0.36], [0.05, 0.42, 0.46]].map(([x, y, z], i) => mesh(ball(0.07, 6), i % 2 ? "#ff8fb3" : "#ffffff", [x, y, z]))); },
  cactus: ({ still, live, c }) => {
    const g = fused(mesh(new THREE.CapsuleGeometry(0.24, 1.15, 3, 9), mat(c, { flatShading: true }), [0, 0.75, 0]), mesh(new THREE.CapsuleGeometry(0.12, 0.3, 3, 7), mat(c, { flatShading: true }), [0.42, 1.12, 0]), mesh(cyl(0.11, 0.11, 0.3, 7), c, [0.28, 0.9, 0], [0, 0, 1.4]), mesh(new THREE.CapsuleGeometry(0.11, 0.24, 3, 7), mat(c, { flatShading: true }), [-0.4, 0.88, 0]), mesh(cyl(0.1, 0.1, 0.3, 7), c, [-0.27, 0.72, 0], [0, 0, 1.7]), mesh(ball(0.11, 8), "#ff5fa2", [0, 1.62, 0], [0, 0, 0], [1, 0.7, 1]), mesh(ball(0.07, 7), "#ffd166", [0.42, 1.42, 0]));
    live.add(g);
    still.add(mesh(cyl(0.34, 0.42, 0.06, 9), "#d9b97c", [0, 0.02, 0]));
    let k = 0;
    return { tick: (dt) => { k = Math.max(0, k - dt * 1.4); g.scale.set(1 - Math.sin(k * 20) * k * 0.1, 1 + Math.sin(k * 20) * k * 0.12, 1 - Math.sin(k * 20) * k * 0.1); }, react: (_n, _v, a) => { k = 1; a.note(900, 0.3, "sawtooth", 1500); a.spray([0, 1, 0.3], 10, "#ffffff", { speed: 3, size: 0.05, life: 0.5 }); } };
  },
  flowers: ({ still, live }) => {
    const tints = ["#ff8fb3", "#ffd166", "#ffffff", "#c77dff", "#ff6b6b"];
    for (let i = 0; i < 9; i++) { const a = i * 2.4, r = Math.sqrt(i / 9) * 0.62, h = 0.26 + ((i * 0.37) % 1) * 0.2, x = Math.cos(a) * r, z = Math.sin(a) * r; still.add(mesh(cyl(0.012, 0.015, h, 4), "#3f9e4d", [x, h / 2, z]), mesh(cyl(0.1, 0.05, 0.05, 6), mat(tints[i % 5], { flatShading: true }), [x, h, z]), mesh(ball(0.035, 5), i % 5 === 1 ? "#a8733f" : "#ffc62e", [x, h + 0.03, z])); }
    const bee = fused(mesh(ball(0.05, 7), "#ffd23f", [0, 0, 0], [0, 0, 0], [0.8, 0.8, 1.2]), mesh(cyl(0.043, 0.043, 0.025, 8), "#2b3145", [0, 0, -0.01], [Math.PI / 2, 0, 0]), mesh(ball(0.03, 5), "#ffffff", [0.05, 0.05, 0], [0, 0, 0.6], [1, 0.3, 0.7]), mesh(ball(0.03, 5), "#ffffff", [-0.05, 0.05, 0], [0, 0, -0.6], [1, 0.3, 0.7]));
    live.add(bee);
    let k = 0;
    return { tick: (dt, a) => { k = Math.max(0, k - dt * 0.4); const s = a.t * (1.4 + k * 9), r = 0.42 + k * 0.5; bee.position.set(Math.cos(s) * r, 0.62 + Math.sin(a.t * 3.1) * 0.08 + k * 0.6, Math.sin(s * 1.3) * r); bee.rotation.y = -s; }, react: (_n, v, a) => { if (v % 3) { k = 1; a.note(210, 1.4, "sawtooth", 260); } else a.note(780, 0.25, "sine", 980); } };
  },
  mushroom: ({ still, live, c }) => {
    const model = toy("mushroom", c), cap = model ?? group(mesh(new THREE.SphereGeometry(0.85, 32, 14, 0, 6.3, 0, 1.5), mat(c, { roughness: 0.35 }), [0, 0.42, 0], [0, 0, 0], [1, 0.55, 1]));
    if (!model) still.add(mesh(cyl(0.3, 0.42, 0.5, 10), "#fff4e0", [0, 0.25, 0]));
    if (!model) for (let j = 0; j < 6; j++) cap.add(mesh(ball(0.13, 7), "#ffffff", [Math.cos(j * 1.05) * 0.55, 0.76, Math.sin(j * 1.05) * 0.55], [0, 0, 0], [1, 0.4, 1]));
    if (!model) fuse(cap);
    live.add(cap);
    let k = 0;
    return { tick: (dt, a) => { k = Math.max(0, k - dt * 2); cap.scale.y = 1 - Math.sin(k * 9) * k * 0.4; const me = a.me(); if (me && k < 0.4 && me.y < 2.3 && me.x * me.x + me.z * me.z < 0.8) { k = 1; a.note(260, 0.3, "sine", 620); } } };
  },
  rocks: ({ still, c }) => { still.add(leaf(0.55, c, [0, 0.22, 0], 0.7), leaf(0.36, shade(c, 0.84), [0.55, 0.12, 0.22], 1.7), leaf(0.26, shade(c, 1.12), [-0.5, 0.08, 0.3], 2.4)); },
  fence: ({ still, c }) => { for (let i = 0; i < 5; i++) { const x = (i - 2) * 0.42, y = drop(x); still.add(mesh(box(0.11, 0.95, 0.07), c, [x, y + 0.4, 0]), mesh(cone(0.078, 0.12, 4), c, [x, y + 0.93, 0], [0, Math.PI / 4, 0])); } still.add(mesh(box(1.9, 0.09, 0.04), c, [0, 0.62, -0.04]), mesh(box(1.9, 0.09, 0.04), c, [0, 0.28, -0.04])); },
  pond: ({ still, live }) => {
    // Round, like the planet that it lies on.
    const bowl = (r: number, up: number) => { const g = new THREE.CircleGeometry(r, 26).rotateX(-Math.PI / 2), q = new THREE.RingGeometry(0.01, r, 26, 4).rotateX(-Math.PI / 2), p = q.attributes.position; g.dispose(); for (let i = 0; i < p.count; i++) p.setY(i, drop(Math.hypot(p.getX(i), p.getZ(i))) + up); q.computeVertexNormals(); return q; };
    still.add(mesh(bowl(2.2, 0.09), mat("#d9bd84", { roughness: 1 })), mesh(bowl(1.95, 0.105), "#b98f5e"));
    live.add(water(bowl(1.95, 0.15), 1.95));
    for (let i = 0; i < 11; i++) { const a = i * 0.571 + 0.2; if (i === 2 || i === 3) continue; still.add(leaf(0.2 + (i % 3) * 0.06, i % 2 ? STONE : "#8f97aa", [Math.cos(a) * 2.05, drop(2.05) + 0.12, Math.sin(a) * 2.05], i, 0)); }
    for (const [x, z] of [[-1.1, 0.7], [0.9, -1.1], [-0.6, -1.25]]) still.add(mesh(cyl(0.26, 0.26, 0.02, 9), "#4fbf6a", [x, drop(Math.hypot(x, z)) + 0.17, z]), mesh(cone(0.09, 0.14, 6), "#ff8fb3", [x, drop(Math.hypot(x, z)) + 0.24, z]));
    const y = mat("#ffd23f", { roughness: 0.3 }), duck = fused(mesh(ball(0.2, 10), y, [0, 0.06, 0], [0, 0, 0], [1, 0.75, 1.3]), mesh(ball(0.13, 9), y, [0, 0.27, 0.16]), mesh(cone(0.06, 0.13, 6), "#ff7a1a", [0, 0.26, 0.32], [Math.PI / 2, 0, 0]), mesh(ball(0.025, 5), "#1b1f2e", [0.07, 0.31, 0.26]), mesh(ball(0.025, 5), "#1b1f2e", [-0.07, 0.31, 0.26])), drops = mesh(ring(0.4, 0.03, 20), clear("#ffffff", 0.7), [0, 0.2, 0], [Math.PI / 2, 0, 0]);
    live.add(duck, drops);
    let k = 0;
    return { tick: (dt, a) => {
      k = Math.max(0, k - dt * 0.7);
      const s = a.t * 0.35, x = Math.cos(s) * 0.95, z = Math.sin(s) * 0.95;
      duck.position.set(x, drop(0.95) + 0.16 + Math.sin(a.t * 2.4) * 0.015 + Math.max(0, Math.sin((1 - k) * Math.PI)) * (k > 0 ? 1.5 : 0), z);
      duck.rotation.set(k * 6.28, -s, 0);
      drops.visible = k > 0.3; drops.scale.setScalar(1 + (1 - k) * 5); (drops.material as THREE.MeshBasicMaterial).opacity = k - 0.3;
    }, react: (_n, _v, a) => { k = 1; a.note(500, 0.35, "sine", 90); setTimeout(() => a.note(420, 0.14, "sawtooth", 300), 420); setTimeout(() => a.note(420, 0.14, "sawtooth", 290), 600); for (const c of ["#ffffff", "#9fe0ff"]) a.spray([0, 0.3, 0], 34, c, { speed: 3.4, up: 6, size: 0.13, life: 1, gravity: 9 }); } };
  },
  campfire: ({ still, live }) => {
    for (let i = 0; i < 9; i++) { const a = (i * Math.PI * 2) / 9; still.add(leaf(0.16, i % 2 ? STONE : "#8890a3", [Math.cos(a) * 0.62, 0.05, Math.sin(a) * 0.62], i, 0)); }
    for (let i = 0; i < 5; i++) { const a = (i * Math.PI * 2) / 5; still.add(mesh(cyl(0.06, 0.07, 0.85, 6), i % 2 ? BARK : "#8a5a35", [Math.cos(a) * 0.17, 0.28, Math.sin(a) * 0.17], [Math.sin(a) * -0.75, 0, Math.cos(a) * 0.75])); }
    still.add(mesh(cyl(0.45, 0.5, 0.04, 12), "#4a3b38", [0, 0.03, 0]), mesh(ball(0.2, 7), glow("#ff7a1a", 1.2), [0, 0.1, 0], [0, 0, 0], [1.4, 0.5, 1.4]));
    const fires = [0, 1, 2].map((i) => { const f = flame(), g = group(f); f.rotation.x = Math.PI / 2; f.scale.setScalar(0.8 - i * 0.12); g.position.set(Math.cos(i * 2.1) * 0.12, 0.12, Math.sin(i * 2.1) * 0.12); live.add(g); return g; });
    const glows = software ? null : embers(); if (glows) live.add(glows);
    let up = 0;
    return { tick: (dt, a) => {
      up = Math.max(0, up - dt * 0.35);
      fires.forEach((f, i) => { const k = 0.72 + Math.sin(a.t * (9 + i * 2.3) + i * 2) * 0.13 + Math.sin(a.t * 23 + i) * 0.06 + up * 0.8; f.scale.set(0.95 + up * 0.35, k, 0.95 + up * 0.35); f.rotation.y = a.t * (i - 1); });
      if (glows) (glows.material as THREE.ShaderMaterial).uniforms.t.value = a.t;
    }, react: (n, v, a) => {
      if (n === 0) { a.note(240, 0.18, "triangle", 170); return; }
      // The more people sing, the bigger the fire and the fuller the choir.
      up = Math.min(1, 0.3 + v * 0.25);
      const base = [262, 294, 330, 392, 440][Math.floor(a.t * 1.7) % 5];
      for (let i = 0; i < Math.min(4, v); i++) for (const [k, at] of [[1, 0], [1.25, 260], [1.5, 520], [1.25, 780]]) setTimeout(() => a.note(base * k * [1, 1.26, 1.5, 2][i], 0.42, i % 2 ? "triangle" : "sine", base * k * [1, 1.26, 1.5, 2][i] * 1.02), at);
      a.spray([0, 0.8, 0], 8 + v * 8, "#ffc04f", { fire: true, glow: 1.2, speed: 1.4, up: 3, size: 0.07, life: 1.3, gravity: 0 });
    } };
  },
  gardenbench: ({ still, c }) => { still.add(...[-0.17, 0.02, 0.21].map((z) => mesh(box(1.5, 0.06, 0.16, 0.02), c, [0, 0.45, z])), ...[0.68, 0.88].map((y) => mesh(box(1.5, 0.15, 0.05, 0.02), c, [0, y, -0.28 - (y - 0.68) * 0.25], [-0.2, 0, 0])), ...[-0.62, 0.62].flatMap((x) => [mesh(box(0.07, 0.46, 0.07, 0.01), "#3a4260", [x, 0.2, 0.18]), mesh(box(0.07, 0.95, 0.07, 0.01), "#3a4260", [x, 0.45, -0.24], [-0.1, 0, 0])])); },
  flagpole: ({ still, live, c }) => {
    still.add(mesh(cyl(0.24, 0.32, 0.22, 10), STONE, [0, 0.08, 0]), mesh(cyl(0.045, 0.06, 5.6, 8), "#f4f7ff", [0, 2.8, 0]), mesh(ball(0.12, 10), gold(), [0, 5.66, 0]), mesh(box(0.05, 0.22, 0.12, 0.01), "#3a4260", [0, 1.2, 0.07]));
    const f = cloth(live, 1.9, 1.15, [0.05, 4.9, 0]); f.paint(c, 0);
    let up = 1, now = "";
    return { tick: (dt, a) => {
      const h = a.home, key = h ? `${h.flagBy},${h.flagColor},${h.flagArt},${h.color}` : "";
      if (h && key !== now) { if (now) up = 0; now = key; f.paint(COLORS[(h.flagBy ? h.flagColor : h.color) % COLORS.length], h.flagArt || FLAGS[h.seed % FLAGS.length]); }
      up = Math.min(1, up + dt * 0.45);
      for (const o of live.children) o.position.y = 1.5 + (4.9 - 1.5) * (1 - (1 - up) ** 2);
      f.wave(a.t);
    }, react: (_n, _v, a) => { up = 0; [392, 523, 659, 784].forEach((hz, i) => setTimeout(() => a.note(hz, 0.3, "square"), i * 170)); } };
  },
  mailbox: ({ still, live, c }) => {
    still.add(mesh(box(0.12, 0.95, 0.12, 0.02), WOOD, [0, 0.45, 0]), mesh(box(0.42, 0.26, 0.66, 0.03), c, [0, 1.03, 0]), mesh(cyl(0.21, 0.21, 0.66, 14), c, [0, 1.16, 0], [Math.PI / 2, 0, 0]), mesh(cyl(0.17, 0.17, 0.02, 14), mat(shade(c, 0.6)), [0, 1.14, 0.335], [Math.PI / 2, 0, 0]), mesh(box(0.2, 0.025, 0.02, 0.01), "#1b1f2e", [0, 1.16, 0.35]));
    const flag = fused(mesh(box(0.03, 0.36, 0.05, 0.01), "#e2433f", [0, 0.16, 0]), mesh(box(0.03, 0.13, 0.2, 0.01), "#e2433f", [0, 0.3, 0.09])), mail = fused(mesh(box(0.26, 0.18, 0.02, 0.01), "#fff8ec", [0, 0, 0]), mesh(rock(0.03, 0), "#e2433f", [0, 0, 0.015]));
    flag.position.set(0.235, 1.08, 0.05);
    mail.position.set(0.02, 1.24, 0.4); mail.rotation.set(-0.3, 0, 0.12);
    live.add(flag, mail);
    let k = 0, hop = 0;
    return { tick: (dt, a) => { const on = !!a.home?.unread; k += ((on ? 1 : 0) - k) * Math.min(1, dt * 5); hop = Math.max(0, hop - dt * 2); flag.rotation.x = (1 - k) * 1.5; mail.visible = on || hop > 0; mail.position.y = 1.24 + (on ? Math.abs(Math.sin(a.t * 3)) * 0.05 : 0) + hop * 0.3; }, react: (_n, _v, a) => { a.note(420, 0.08, "square", 300); setTimeout(() => a.note(330, 0.08, "square", 260), 90); } };
  },
  hut: ({ still, live, c }) => {
    const wall = "#fff1d8";
    still.add(mesh(cyl(1.12, 1.2, 1.95, 32), mat(wall, { roughness: 1 }), [0, 0.85, 0]), mesh(cone(1.3, 1.35, 24), mat(shade(c, 0.45)), [0, 2.5, 0]), mesh(cyl(1.2, 1.26, 0.2, 32), STONE, [0, 0.02, 0]), ...[[1.68, 1.15, 1.72], [1.3, 1.05, 2.08], [0.92, 0.95, 2.44], [0.52, 0.8, 2.82]].map(([r, h, y], i) => leaves(skirt(r, h, shade(c, 0.78 + i * 0.09), 44 - i * 8, i + 9), [0, y, 0], i)), mesh(ball(0.1, 12), gold(), [0, 3.32, 0]),
      ...Array.from({ length: 6 }, (_, i) => { const a = i * 1.047 + 0.52; return mesh(cyl(0.05, 0.06, 1.95, 7), BARK, [Math.sin(a) * 1.16, 0.85, Math.cos(a) * 1.16]); }), mesh(ring(1.17, 0.035, 40), BARK, [0, 1.62, 0], [Math.PI / 2, 0, 0]), mesh(box(0.34, 0.8, 0.34, 0.03), "#b5564a", [0.72, 2.75, -0.35]),
      mesh(box(0.68, 1.4, 0.1, 0.03), WOOD, [0, 0.68, 1.14]), mesh(ball(0.05, 7), gold(), [0.22, 0.72, 1.2]), mesh(box(0.84, 0.1, 0.4, 0.03), c, [0, 1.52, 1.24], [0.25, 0, 0]), mesh(box(0.8, 0.09, 0.45, 0.02), STONE, [0, 0.03, 1.35]));
    for (const a of [1.35, -1.35, Math.PI]) { const w = group(mesh(box(0.56, 0.56, 0.08, 0.02), "#ffffff"), mesh(box(0.44, 0.44, 0.1, 0.01), glow("#ffdf8a", 1.15)), mesh(box(0.04, 0.46, 0.12, 0.01), "#ffffff"), mesh(box(0.46, 0.04, 0.12, 0.01), "#ffffff")); w.position.set(Math.sin(a) * 1.13, 1.2, Math.cos(a) * 1.13); w.rotation.y = a; still.add(w); }
    live.add(fumes([0.72, 3.18, -0.35]));
    return { tick: () => {}, react: (_n, _v, a) => { a.note(988, 0.35, "sine"); setTimeout(() => a.note(784, 0.6, "sine"), 260); } };
  },
  lantern: ({ still, live, c }) => {
    const iron = fab("#39415c", "metal", { roughness: 0.55 }), roof = fab(c, "painted"), T = 26;
    still.add(mesh(cyl(0.12, 0.2, 0.16, T), iron, [0, 0.06, 0]), mesh(ring(0.14, 0.03, T), iron, [0, 0.16, 0], [Math.PI / 2, 0, 0]), mesh(cyl(0.036, 0.055, 1.5, 14), iron, [0, 0.85, 0]), mesh(ball(0.075, 14), iron, [0, 1.02, 0]), mesh(cyl(0.15, 0.06, 0.12, T), iron, [0, 1.6, 0]), mesh(ball(0.215, 22), glow("#ffdf9a", 1.35), [0, 1.83, 0]));
    // Four thin bars hold the globe, and a round hat lies on it.
    for (let i = 0; i < 4; i++) { const b = mesh(new THREE.TorusGeometry(0.222, 0.0075, 5, 18, Math.PI), gold(), [0, 1.83, 0], [0, i * 1.571, 0]); b.rotation.order = "YXZ"; b.rotation.z = -Math.PI / 2; still.add(b); }
    still.add(mesh(new THREE.LatheGeometry([[0.0, 0.24], [0.06, 0.2], [0.1, 0.12], [0.24, 0.04], [0.3, 0], [0.29, -0.02], [0, -0.01]].map(([a, b]) => new THREE.Vector2(a, b)), T), roof, [0, 2.0, 0]), mesh(ball(0.045, 12), gold(), [0, 2.27, 0]));
    live.add(halos([{ at: [0, 1.83, 0], size: 1.5, color: "#ffc56e" }], 0.7), pool(1.9, "#ffb64f", 0.13));
  },
  nose: ({ still, live, c }) => {
    const n = fused(mesh(ball(0.62, 26), c, [0, 0.42, 0.12], [0, 0, 0], [1, 0.95, 1.05]), mesh(ball(0.34, 20), mat(shade(c, 0.94)), [0.5, 0.22, 0.1]), mesh(ball(0.34, 20), mat(shade(c, 0.94)), [-0.5, 0.22, 0.1]), mesh(cyl(0.2, 0.34, 0.9, 20), c, [0, 0.95, -0.28], [-0.35, 0, 0]), mesh(ball(0.12, 8), mat(shade(c, 0.45)), [0.34, 0.12, 0.42]), mesh(ball(0.12, 8), mat(shade(c, 0.45)), [-0.34, 0.12, 0.42]));
    live.add(n);
    const eyes = [-1, 1].map((s) => { const p = fused(mesh(ball(0.17, 20), "#10142a", [0, 0, 0.27], [0, 0, 0], [1, 1, 0.6]), mesh(ball(0.045, 6), "#ffffff", [0.05, 0.07, 0.35])); p.position.set(s * 0.44, 1.32, -0.42); still.add(mesh(ball(0.34, 26), mat("#ffffff", { roughness: 0.2 }), [s * 0.44, 1.32, -0.42]), mesh(cyl(0.12, 0.2, 0.9, 16), c, [s * 0.42, 0.7, -0.5])); live.add(p); return p; }), lids = [-1, 1].map((s) => { const b = fused(mesh(new THREE.CapsuleGeometry(0.065, 0.36, 6, 14), fab("#5a3420", "felt"), [0, 0, 0], [0, 0, Math.PI / 2])); b.position.set(s * 0.44, 1.62, -0.24); live.add(b); return b; });
    let k = 0, ah = 0;
    return { tick: (dt, a) => {
      k = Math.max(0, k - dt * 1.3); ah = Math.max(0, ah - dt * 0.12);
      n.scale.set(1 + Math.sin(k * 26) * k * 0.12, 1 - Math.sin(k * 26) * k * 0.1, 1 + ah * 0.12);
      n.rotation.x = -ah * 0.25;
      const me = a.me();
      eyes.forEach((e, i) => { if (me) { const y = Math.atan2(me.x - e.position.x, me.z - e.position.z), x = -Math.atan2(me.y - 1.32, Math.hypot(me.x, me.z)); e.rotation.set(Math.max(-1, Math.min(1, x)), Math.max(-1.3, Math.min(1.3, y)), 0); } lids[i].position.y = 1.62 + ah * 0.1 + Math.sin(k * 26) * k * 0.03; lids[i].position.z = -0.24 - ah * 0.06; lids[i].rotation.z = (i ? 1 : -1) * (0.12 - ah * 0.5); });
    }, react: (_n, v, a) => {
      k = 1;
      if (v < 2) { ah = (v + 1) / 2; a.note(240 + v * 130, 0.55, "triangle", 420 + v * 200); return; }
      ah = 0;
      a.note(900, 0.12, "sawtooth", 1300); setTimeout(() => { a.note(320, 0.7, "sawtooth", 40); a.note(1400, 0.4, "square", 200); }, 110);
      for (const x of [-0.34, 0.34]) for (const c of ["#ffffff", "#c9f27a"]) a.spray([x, 0.2, 0.7], 40, c, { speed: 9, up: 4, size: 0.16, life: 1.1, gravity: 6 });
    } };
  },
  // ---------------------------------------------------------------- what a war leaves
  sign: ({ still, live, c }) => {
    still.add(mesh(box(0.1, 1.5, 0.1, 0.02), c, [0, 0.72, -0.03]), mesh(box(1.34, 0.86, 0.07, 0.03), c, [0, 1.32, 0]));
    return written(live, (title, text) => [board(1.24, 0.18, ["LAW"], [0, 1.65, 0.04], 0, "#fff4d6", "#7a5236"), board(1.24, 0.42, lines(title || "?", 16, 3), [0, 1.36, 0.04]), ...(text ? [board(1.24, 0.16, [text.slice(0, 44)], [0, 1.05, 0.04], 0, "#5a3420", "#f0dcae")] : [])]);
  },
  colony: ({ still, live, c }) => {
    still.add(mesh(cyl(0.3, 0.38, 0.62, 8), mat("#5b6480", { flatShading: true }), [0, 0.28, 0]), mesh(cyl(0.34, 0.3, 0.08, 8), "#cfd6e6", [0, 0.62, 0]));
    const globe = group(), tilt = group(globe), stick = fused(mesh(cyl(0.014, 0.014, 0.62, 5), "#f4f7ff", [0, 0.3, 0]), mesh(new THREE.BoxGeometry(0.34, 0.21, 0.015), c, [0.18, 0.5, 0]));
    tilt.position.y = 1.06; tilt.rotation.z = 0.35; stick.position.y = 1.4;
    live.add(tilt, stick);
    const words = written(live, (title, text, n) => {
      // Every planet has its own look, and always the same one.
      let h = 7;
      for (const q of title) h = (h * 31 + q.charCodeAt(0)) % 9973;
      for (const o of [...globe.children]) free(o);
      const hue = (h % 360) / 360, col = (l: number, d = 0) => new THREE.Color().setHSL((hue + d) % 1, 0.55, l);
      globe.add(mesh(rock(0.36, 2), mat(col(0.6), { flatShading: true })), ...[0, 1, 2, 3].map((i) => mesh(rock(0.13, 1), mat(col(0.45, 0.08), { flatShading: true }), new THREE.Vector3().setFromSphericalCoords(0.29, 0.6 + ((h >> i) % 5) * 0.4, i * 1.6 + h).toArray() as V3)));
      if (h % 3 === 0) globe.add(mesh(ring(0.52, 0.03, 26), mat(col(0.75, 0.5)), [0, 0, 0], [Math.PI / 2, 0, 0]));
      fuse(globe);
      return [board(0.62, 0.2, [Number(n) > 1 ? `${title} x${n}` : title], [0, 0.42, 0.37], -0.12), ...(text ? [board(0.62, 0.13, [text.slice(0, 40)], [0, 0.24, 0.395], -0.12, "#fff4d6", "#3a4260")] : [])];
    });
    return { tick: (dt, a) => { words.tick!(dt, a); globe.rotation.y += dt * 0.5; }, react: (_n, _v, a) => a.note(523, 0.2, "triangle", 660) };
  },
  cup: ({ still, live, c }) => {
    const model = won("cup", still, live, c);
    if (model) return model;
    still.add(mesh(cyl(0.62, 0.74, 0.34, 8), mat("#5b3a8e", { flatShading: true }), [0, 0.12, 0]), mesh(cyl(0.48, 0.56, 0.3, 8), mat("#6f49ab", { flatShading: true }), [0, 0.43, 0]));
    const g = fused(mesh(cyl(0.12, 0.26, 0.5, 12), gold(), [0, 0.8, 0]), mesh(ball(0.13, 9), gold(), [0, 1.08, 0]), mesh(new THREE.LatheGeometry([[0, 0], [0.18, 0.03], [0.42, 0.3], [0.54, 0.75], [0.6, 1.12], [0.54, 1.12], [0.46, 0.72], [0.3, 0.3], [0, 0.18]].map(([x, y]) => new THREE.Vector2(x, y)), 16), gold(), [0, 1.14, 0]), mesh(ring(0.3, 0.05, 16), gold(), [0.62, 1.8, 0], [0, 0, 0], [0.8, 1, 1]), mesh(ring(0.3, 0.05, 16), gold(), [-0.62, 1.8, 0], [0, 0, 0], [0.8, 1, 1]), mesh(rock(0.2, 0), glow("#fff3b0", 1.2), [0, 2.36, 0]));
    live.add(g);
    return party(g, written(live, (title, text) => [board(0.8, 0.24, [title], [0, 0.42, 0.56], -0.12), ...(text ? [board(0.8, 0.22, lines(text, 26, 2), [0, 0.15, 0.71], -0.18, "#fff4d6", "#3a4260")] : [])]));
  },
  rocketcup: ({ still, live, c }) => {
    const model = won("rocketcup", still, live, c);
    if (model) return model;
    still.add(mesh(cyl(0.58, 0.7, 0.34, 8), mat("#2b4a7a", { flatShading: true }), [0, 0.12, 0]), mesh(cyl(0.34, 0.5, 0.34, 8), mat("#3a62a0", { flatShading: true }), [0, 0.44, 0]));
    const g = fused(mesh(new THREE.LatheGeometry([[0, 0], [0.22, 0], [0.34, 0.4], [0.36, 0.85], [0.24, 1.35], [0, 1.75]].map(([x, y]) => new THREE.Vector2(x, y)), 14), gold(), [0, 0.86, 0]), mesh(ring(0.13, 0.035, 14), "#ffffff", [0, 1.75, 0.33]), mesh(ball(0.11, 9), "#4cc9f0", [0, 1.75, 0.31]), ...[0, 1, 2].map((i) => mesh(box(0.06, 0.55, 0.42, 0.02), "#ff5470", [Math.sin(i * 2.09) * 0.42, 0.98, Math.cos(i * 2.09) * 0.42], [0, i * 2.09, 0])), mesh(cone(0.18, 0.5, 9), glow("#ffb347", 1.3), [0, 0.68, 0], [Math.PI, 0, 0]));
    live.add(g);
    return party(g, written(live, (title, text) => [board(0.78, 0.22, [title], [0, 0.44, 0.45], -0.42), ...(text ? [board(0.8, 0.22, lines(text, 26, 2), [0, 0.15, 0.67], -0.18, "#fff4d6", "#3a4260")] : [])]));
  },
  prize: ({ still, live, c }) => {
    const base = prize("base", c);
    if (base) {
      // Every prize has its own statue, that turns to look around and jumps when somebody reads about it.
      const on = group();
      let k = 0;
      still.add(base); live.add(on);
      on.position.y = BASE;
      const words = written(live, (title, text, icon) => { on.clear(); on.add(prize(statueOf(icon), c)!); return [board(0.6, 0.2, lines(title, 15, 2), [0, 0.51, 0.362], -0.064), ...(text ? [board(0.6, 0.24, lines(text, 24, 3), [0, 0.25, 0.379], -0.064, "#fff4d6", "#3a4260")] : [])]; });
      return { tick: (dt, a) => { words.tick!(dt, a); k = Math.max(0, k - dt); on.rotation.y = Math.sin(a.t * 0.8) * 0.4; on.position.y = BASE + Math.abs(Math.sin(k * 9.4)) * k * 0.25; }, react: (_n, _v, a) => { k = 1; a.note(392, 0.16, "triangle"); setTimeout(() => a.note(330, 0.4, "triangle", 300), 170); } };
    }
    still.add(mesh(cyl(0.27, 0.36, 0.72, 6), mat(c, { flatShading: true }), [0, 0.33, 0]), mesh(cyl(0.34, 0.28, 0.07, 6), gold(), [0, 0.72, 0]));
    const top = group();
    top.position.y = 1.12;
    live.add(top);
    const words = written(live, (title, text, icon) => {
      for (const o of [...top.children]) free(o);
      const back = board(0.62, 0.62, [icon || "?"], [0, 0, -0.012]);
      back.rotation.y = Math.PI;
      top.add(board(0.62, 0.62, [icon || "?"], [0, 0, 0.012]), back);
      return [board(0.6, 0.2, lines(title, 15, 2), [0, 0.5, 0.345], -0.13), ...(text ? [board(0.6, 0.22, lines(text, 24, 3), [0, 0.24, 0.375], -0.13, "#fff4d6", "#3a4260")] : [])];
    });
    return { tick: (dt, a) => { words.tick!(dt, a); top.visible = !a.home || near(a, 17); top.position.y = 1.14 + Math.sin(a.t * 1.6) * 0.05; top.rotation.y = Math.sin(a.t * 0.8) * 0.5; }, react: (_n, _v, a) => { a.note(392, 0.16, "triangle"); setTimeout(() => a.note(330, 0.4, "triangle", 300), 170); } };
  },
};
/** A cup as a model, once it is here. */
function won(name: "cup" | "rocketcup", still: THREE.Group, live: THREE.Group, c: string): Live | null {
  const base = prize("cupbase", c), top = prize(name, c);
  if (!base || !top) return null;
  const g = group(top);
  top.position.y = CUPBASE;
  still.add(base); live.add(g);
  return party(g, written(live, (title, text) => [board(0.8, 0.2, [title], [0, 0.435, 0.522], -0.145), ...(text ? [board(0.8, 0.2, lines(text, 26, 2), [0, 0.14, 0.674], -0.12, "#fff4d6", "#3a4260")] : [])]));
}
/** A cup that jumps and throws paper around when somebody shows off with it. */
function party(g: THREE.Group, words: Live): Live {
  let k = 0;
  return { tick: (dt, a) => { words.tick!(dt, a); k = Math.max(0, k - dt * 0.5); g.position.y = Math.abs(Math.sin(k * 12)) * k * 0.4; g.rotation.y = k * k * 12; }, react: (_n, _v, a) => { k = 1; [523, 659, 784, 1047, 784, 1047].forEach((hz, i) => setTimeout(() => a.note(hz, 0.2, "square"), i * 120)); for (const c of ["#ffd166", "#ff5fa2", "#4cc9f0", "#80ed99"]) a.spray([0, 2.4, 0], 18, c, { speed: 3.5, up: 5, size: 0.1, life: 1.6, gravity: 5 }); } };
}

/** The bare ground around the fire, in metres. */
export const BARE = 3.4;
/** The ground of a home, in grass that leans to the colour of its owner. `d` is how round it is. Nothing in it moves. */
export function groundOf(place: PlaceDef, color: string, d: number, rnd: () => number): { ball: THREE.Mesh; more: THREE.Group } {
  const more = group(), look = new THREE.Vector3(place.look[0], place.look[2], place.look[1]), ball = ground(place, d, { top: meadow(color), under: new THREE.Color("#8d6b4a"), bare: BARE, look });
  if (d < 12) return { ball, more };
  // Small stones, mostly around the bare place.
  for (let i = 0; i < 80; i++) {
    const at = i % 3 ? look.clone().addScaledVector(anywhere(rnd), 0.02).applyAxisAngle(anywhere(rnd).cross(look).normalize(), (BARE / place.r) * (0.96 + rnd() * 0.16)) : anywhere(rnd), r = 0.05 + rnd() * rnd() * 0.17;
    const o = mesh(rock(r, 1), mat(i % 4 ? "#aab0bd" : "#8b8f9f", { roughness: 0.85 }), [0, 0, 0], [rnd() * 3, rnd() * 3, 0], [1, 0.7, 1]), w = group(o);
    w.position.copy(at.normalize()).multiplyScalar(heightOf(place, at.x, at.z, at.y) + r * 0.15); w.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), at);
    more.add(w);
  }
  return { ball, more };
}
