import * as THREE from "three";
import { software } from "../../../../core/client/device.ts";
import { dice } from "../../../../core/client/nature.ts";
import { clock } from "../../../../core/client/shade.ts";
import { heightAt, nearest, search, type Path, type Track } from "../../track.ts";
import { PAN } from "../../tracks/soup.ts";
import { Kit, Light, rgb, type Paint, type Steps, type V3 } from "./kit.ts";
import { landOf, lines, sweep } from "./land.ts";
import { fill, paper, plain, poly, signs, words } from "./paper.ts";
import { claimed, feast, flooded, KITCHEN_LAMP, lampGlow, potted, servedRoad } from "./feast.ts";
import { floorOf, verge } from "./green.ts";
import type { Yard } from "./parts.ts";
import { dressHouses, ghostly, HOUSE, pane, SOUP, steam, WINDOWS } from "./peasteam.ts";
import type { Site } from "./place.ts";
import { string, tube } from "./shapes.ts";

// A crooked old town in thick green steam. It comes out of the pan of Granny, who stands behind it with her head in the clouds. You see about a hundred metres,
// so everything that matters has a light of its own: a row of lanterns goes round the outside of every corner, and lights shine through the steam from far away.

const STREET = -0.35, FOG = "#8fb08f", GOLD = "#ffc45a", CREAM = "#f6edd2", TOMATO = "#d8323f", SLATE = "#4b5a63", PEA = "#86b84a", STEEL = "#c3cfd2", WOOD = "#8a5f3c", INK = "#26332f";
/** How far you see: in the town, and over the pan, where the steam tears open. */
const NEAR = 14, FAR = 190, OPEN = { near: 60, far: 480 };
/** Granny, and the end of her spoon. Both are left of the ladle, so that nothing ever moves over the road. */
const GRANNY = { x: -222, z: 384 }, TIP = { x: -60, z: 184 };

const S = signs({
  square: plain("TOWN SQUARE", INK, "#ffe3a0"), again: plain("TOWN SQUARE AGAIN", INK, "#ffe3a0"), still: plain("STILL TOWN SQUARE", INK, "#ffe3a0"),
  here: plain("YOU ARE HERE. PROBABLY.", CREAM, TOMATO, (g) => { g.fillStyle = TOMATO; g.beginPath(); g.arc(46, 52, 26, 0, 7); g.fill(); poly(g, TOMATO, 24, 66, 68, 66, 46, 112); g.fillStyle = CREAM; g.beginPath(); g.arc(46, 52, 10, 0, 7); g.fill(); }, { x: 292, wide: 400 }),
  fog: plain("FOG: MADE TODAY", CREAM, "#2f6b3a", (g) => { for (const y of [8, 112]) { g.fillStyle = PEA; g.fillRect(0, y, 512, 8); } }),
  taste: plain("TASTE TEST", TOMATO, "#fff3c4", (g) => { for (const x of [16, 50, 410, 444]) poly(g, GOLD, x, 22, x + 20, 22, x + 48, 64, x + 20, 106, x, 106, x + 28, 64); }, { wide: 300, size: 84 }),
  spoon: plain("MIND THE SPOON", GOLD, INK, (g) => { for (let i = 0; i < 9; i++) for (const y of [0, 114]) poly(g, INK, i * 64, y, i * 64 + 30, y, i * 64 + 16, y + 14, i * 64 - 14, y + 14); }, { size: 62 }),
  menu: (g) => { fill(g, INK); words(g, "TODAY: PEA SOUP", CREAM, { y: 38, size: 50 }); words(g, "TOMORROW: SEE TODAY", GOLD, { y: 94, size: 50 }); },
  queue: plain("QUEUE STARTS YESTERDAY", CREAM, SLATE, undefined, { size: 58 }),
  lost: plain("LOST? SO ARE WE", SLATE, "#e9ffd0"),
  herbs: plain("PARSLEY, SAGE, ROAD", "#2f6b3a", CREAM, undefined, { size: 62 }),
  swim: plain("NO LIFEGUARD. ONLY PEAS", CREAM, "#2f6b3a", undefined, { size: 58 }),
  inn: plain("THE FOGGY INN", "#5b2f4a", "#ffd9a0"),
  more: plain("SECONDS, ANYONE?", TOMATO, CREAM),
  bread: plain("DUNK HERE", GOLD, "#7a3f1a", (g) => { for (const x of [58, 454]) poly(g, "#7a3f1a", x, 112, x - 40, 60, x - 16, 60, x - 16, 14, x + 16, 14, x + 16, 60, x + 40, 60); }, { wide: 320, size: 78 }),
  roofs: plain("PLEASE USE THE CHIMNEY", SLATE, GOLD, undefined, { size: 58 }),
  windows: WINDOWS,
});

const fromPan = (x: number, z: number) => Math.hypot(x - PAN.x, z - PAN.z);
/** The herb garden: everything around the third leaf. */
const inGarden = (x: number, z: number) => fromPan(x, z) > PAN.r + 11 && ((x < -160 && z > 16) || (x < -60 && z > 215));

/** Flat streets, and in the garden a hill below the road that comes down from the pan. */
function groundOf(t: Track): (x: number, z: number, y?: number) => number {
  const hill: [number, number, number, number][] = []; for (const p of t.paths) for (let i = 0; i < p.n; i += 2) if (inGarden(p.x[i], p.y[i]) && !p.hole[i]) { const wide = p.half[i] + Math.max(p.left[i], p.right[i]), low = p.z[i] - Math.abs(p.tilt[i]) * wide - 0.4; if (low > STREET) hill.push([p.x[i], p.y[i], wide, low]); }
  return (x, z, y) => {
    const far = fromPan(x, z);
    // Nothing of an upper floor may stand on the road below it.
    if (y !== undefined && y > 5) for (const p of t.paths) for (let i = 0; i < p.n; i += 2) if (p.z[i] < y - 4 && Math.hypot(p.x[i] - x, p.y[i] - z) < p.half[i] + Math.max(p.left[i], p.right[i]) + 2) return y - 1.8;
    // The ladle hangs above the soup, so nothing stands in it.
    if (y !== undefined && y > PAN.soup && far < PAN.r + 5) return y - 2.5;
    let up = STREET, most = Infinity; for (const [a, b, wide, h] of hill) { const dx = a - x, dz = b - z; if (dx > 42 || dx < -42 || dz > 42 || dz < -42) continue; const f = Math.sqrt(dx * dx + dz * dz) - wide; up = Math.max(up, h - Math.max(0, f - 2) * 0.5); if (f < 3) most = Math.min(most, h + Math.max(0, f) * 0.5); }
    return Math.max(STREET, Math.min(up, most, STREET + Math.max(0, far - PAN.r - 7) * 1.2));
  };
}

// ---------------------------------------------------------------- far away

/** Blue flowers and bands on the pot and the cups, and the warm light of the lamp on whatever is turned to it. */
const CHINA = `vec3 china(vec3 c) {
  vec2 a = p.xz - vec2(300., 330.), b = p.xz - vec2(400., -40.); bool cup = dot(a, a) < 4500., pot = dot(b, b) < 5600. && p.y < 97.; if (!cup && !pot) return c;
  float turn = atan(cup ? a.y : b.y, cup ? a.x : b.x) * (cup ? 7. : 6.) / 3.14159, high = cup ? fract(p.y / 11.) * 11. : p.y; vec2 q = vec2(fract(turn) - .5, cup ? (high - 5.5) / 9. : (high - 46.) / 34.); float r = length(q), petal = .2 + .12 * abs(cos(atan(q.y, q.x) * 3.)), ink = max(smoothstep(petal + .02, petal - .02, r) * smoothstep(.06, .09, r), cup ? 0. : max(smoothstep(2.4, 1.6, abs(high - 24.)), smoothstep(2.4, 1.6, abs(high - 70.))));
  return mix(dot(c, vec3(.33)) * vec3(1.12, 1.14, 1.05) + (cup ? .0 : .16), vec3(.03, .13, .42), ink * .85); }
vec3 lampOn() { float d = dot(normalize(n), normalize(vec3(${KITCHEN_LAMP.x}., ${KITCHEN_LAMP.y}., ${KITCHEN_LAMP.z}.) - p)); return mix(vec3(.6, .78, .86), vec3(1.42, 1.12, .76), smoothstep(-.5, .9, d)); }
`;
/** What is too far away to see well: only its colour, and how much steam is in front of it. Where the steam tears open it is clearer. */
const veiled = { open: { value: 0 } };
let veil: THREE.ShaderMaterial | undefined;
function pale(k: Kit, thick: (x: number, y: number, z: number) => number): THREE.Mesh {
  const m = k.whole(false), g = m.geometry, at = g.getAttribute("position"), up = g.getAttribute("normal"), col = g.getAttribute("color"), lit = g.getAttribute("lit"), v = new Float32Array(at.count);
  for (let i = 0; i < at.count; i++) { const s = 0.62 + 0.3 * up.getY(i) + 0.16 * Math.abs(up.getX(i)) + (lit ? lit.getX(i) : 0) * 0.5; col.setXYZ(i, col.getX(i) * s, col.getY(i) * s, col.getZ(i) * s); v[i] = thick(at.getX(i), at.getY(i), at.getZ(i)); }
  g.setAttribute("veil", new THREE.BufferAttribute(v, 1));
  const mat = (veil ??= new THREE.ShaderMaterial({ fog: true, vertexColors: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]),
    vertexShader: "attribute float veil; varying vec3 c, n, p; varying float w;\n#include <fog_pars_vertex>\nvoid main() { c = color; w = veil; n = normal; p = position; vec4 mvPosition = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}",
    fragmentShader: `varying vec3 c, n, p; varying float w; uniform float open;\n#include <fog_pars_fragment>\n${CHINA}void main() { gl_FragColor = vec4(china(c) * lampOn(), 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\ngl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, w * (1. - .5 * open)); }` }));
  mat.uniforms.open = veiled.open; m.material = mat; m.frustumCulled = false; m.matrixAutoUpdate = true; return m;
}

/** A flat round face that looks along x. */
const disc = (k: Kit, x: number, y: number, z: number, r: number, q: Paint, n = 14, high = 1): void => { for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832; k.tri([x, y, z], [x, y + Math.sin(b) * r * high, z + Math.cos(b) * r], [x, y + Math.sin(a) * r * high, z + Math.cos(a) * r], q); } };

/** A smooth line from the first place to the last one, pulled towards the two between them. */
const bent = (a: V3, b: V3, c: V3, d: V3, n: number): V3[] => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t, f = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t], q = (j: 0 | 1 | 2) => a[j] * f[0] + b[j] * f[1] + c[j] * f[2] + d[j] * f[3]; return [q(0), q(1), q(2)]; });

function granny(y: Yard): void {
  const k = new Kit(new Light(), true), turn = Math.atan2(PAN.z - GRANNY.z, PAN.x - GRANNY.x), skin: Paint = { color: "#f2c49c" }, wool: Paint = { color: "#7d4a8c" }, hair: Paint = { color: "#f4f1ea" }; k.put(GRANNY.x, 0, GRANNY.z, turn);
  // A dress with dots, an apron and a shawl. She looks along x, down into her pan.
  k.round(0, 0, 0, [[50, 0], [48, 18], [38, 42], [30, 60], [17, 74]], 24, { color: TOMATO, foot: 1 }); for (let i = 0; i < 40; i++) { const h = 6 + (i % 5) * 11, r = h < 18 ? 49.5 - h * 0.1 : h < 42 ? 48.6 - (h - 18) * 0.41 : 38.6 - (h - 42) * 0.44, a = 1 + (i / 40) * 4.4 + (i % 2) * 0.05; k.ball(Math.cos(a) * r, h, Math.sin(a) * r, 1.9, { color: CREAM }, 1, 0); }
  k.round(0, 0, 0, [[51.5, 4], [49.5, 18], [39.5, 42], [31.5, 60]], 10, { color: CREAM, foot: 1 }, { from: -0.8, sweep: 1.6 }); k.round(0, 0, 0, [[34, 58], [32, 66], [19, 78], [8, 80]], 20, wool); for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.283; k.ball(Math.cos(a) * 34, 57, Math.sin(a) * 34, 2.4, { color: "#c58ad0" }, 1.6, 0); }
  // Her head, with a bun and two knitting needles in it.
  k.ball(3, 95, 0, 20, skin, 1.02, 2, 0.8); k.ball(-3, 99, 0, 21, hair, 0.98, 2, 0.8); k.ball(-7, 124, 0, 10, hair, 0.9, 2, 0.8); for (const e of [-1, 1]) { k.beam([-7, 115, e * 13], [-7, 134, -e * 16], 1.3, { color: GOLD }); k.ball(-7, 134, -e * 16, 2.2, { color: TOMATO }, 1, 1); k.ball(6, 97, e * 19, 4.5, skin, 1.3, 1); k.ball(6, 90.5, e * 20, 1.7, { color: GOLD, glow: 1 }, 1, 1); }
  for (const e of [-1, 1]) {
    const Z = e * 8.4, ring = Array.from({ length: 15 }, (_, i): V3 => [23.6, 97 + Math.sin((i / 14) * 6.2832) * 6.8, Z + Math.cos((i / 14) * 6.2832) * 6.8]); tube(k, ring, () => 0.9, 5, () => ({ color: "#5a3a2a" })); disc(k, 23.2, 97, Z, 6.6, { color: "#fff9dc", glow: 0.9 }, 18); disc(k, 23.6, 94.6, Z - e * 0.6, 3, { color: INK }, 12); disc(k, 23.8, 95.7, Z - e * 1.6, 0.9, { color: "#ffffff", glow: 1 }, 8);
    k.beam([22, 107 + 0.5, Z - 5], [22, 107.5, Z + 5], 1.7, hair); disc(k, 22.4, 86.5, e * 11, 3.4, { color: "#f0907c" }, 12);
  }
  k.beam([23.6, 98, -2], [23.6, 98, 2], 0.9, { color: "#5a3a2a" }); k.ball(24, 90.5, 0, 4, { color: "#eda886" }, 0.9, 1); tube(k, Array.from({ length: 9 }, (_, i): V3 => { const a = Math.PI * (1.18 + (i / 8) * 0.64); return [22.8, 90 + Math.sin(a) * 8, Math.cos(a) * 9]; }), () => 0.85, 5, () => ({ color: "#a3343c" }));
  // One hand on her hip.
  tube(k, bent([2, 70, -20], [-6, 62, -62], [8, 40, -62], [26, 42, -35], 12), (t) => 9 - t * 3.6, 10, () => wool); k.ball(25, 42, -35, 6, skin, 1, 1);
  const she = pale(k, (_x, h) => Math.min(0.93, 0.66 + Math.max(0, 24 - h) * 0.006 + Math.max(0, h - 104) * 0.007)); y.extra.push(she);

  // The other arm stirs: sleeve and hand, and a wooden spoon that comes out of the steam into the soup.
  const s = new THREE.Group(), c = Math.cos(turn), n = Math.sin(turn), shoulder: V3 = [GRANNY.x + c * 6 - n * 24, 72, GRANNY.z + n * 6 + c * 24], end: V3 = [TIP.x - shoulder[0], PAN.soup - 2.4 - shoulder[1], TIP.z - shoulder[2]], at = (t: number, lift = 0): V3 => [end[0] * t, end[1] * t + lift, end[2] * t];
  const a = new Kit(new Light(), true); a.put(0, 0, 0); tube(a, bent([-6, -2, -10], at(0.08, 14), at(0.2, 14), at(0.3, 3), 12), (t) => 10.5 - t * 4, 10, () => wool); a.ball(...at(0.32, 2.5), 6.6, skin, 1, 1); a.beam(at(0.27, 1), at(0.62), 4.4, { color: "#a8764a" }); s.add(pale(a, (x, _y, z) => 0.7 - Math.min(0.22, Math.hypot(x, z) / 1100)));
  const w = new Kit(y.light, true); w.put(0, 0, 0); w.beam(at(0.6), at(0.96), 4.2, { color: "#b98352" }); const [ex, ey, ez] = at(0.975); w.round(ex, ey - 1, ez, [[0, -1], [5, 0], [7.4, 3.4], [7, 5]], 14, { color: "#c8935f", foot: 0.8 }); w.round(ex, ey - 1, ez, [[6.6, 5], [0, 3.4]], 14, { color: PEA, glow: 0.4 }); s.add(w.whole(false));
  s.position.set(...shoulder); y.extra.push(s); y.moving.push((time) => { s.rotation.y = Math.sin(time * 0.75) * 0.062; s.rotation.z = Math.cos(time * 0.75) * 0.008; });

  // The steam tears open for whoever is over the pan, and closes again behind them.
  she.onBeforeRender = (_r, scene, camera) => {
    const f = scene.fog as THREE.Fog | null; if (!(f instanceof THREE.Fog)) return; const far = HIDDEN.get(y) ?? []; if (f.near > 5000) { for (const q of far) q.m.visible = true; return; } const p = camera.position, d = fromPan(p.x, p.z), near = p.y > PAN.rim ? 1 - Math.max(0, Math.min(1, (d - 74) / 44)) : 0, u = near * near * (3 - 2 * near);
    veiled.open.value = u; f.near = NEAR + (OPEN.near - NEAR) * u; f.far = FAR + (OPEN.far - FAR) * u;
    // The steam counts how far something is in front of you, not how far away: at the sides of a wide picture you see further.
    const e = camera.matrixWorld.elements; for (const q of far) q.m.visible = (p.x - q.x) * e[8] + (p.y - q.y) * e[9] + (p.z - q.z) * e[10] - q.r < f.far + 12;
  };
}

/** What is behind the steam does not have to be drawn. The houses and the herbs are in pieces of their own, and only the near ones are in the picture. */
const HIDDEN = new WeakMap<Yard, { m: THREE.Object3D; x: number; y: number; z: number; r: number }[]>();
function* veilOff(y: Yard, k: Kit): Steps { const list = HIDDEN.get(y) ?? []; HIDDEN.set(y, list); for (const o of yield* k.pieces()) { const m = (o instanceof THREE.LOD ? o.levels[0].object : o) as THREE.Mesh, b = m.geometry.boundingSphere!; list.push({ m: o, x: b.center.x + o.position.x, y: b.center.y + o.position.y, z: b.center.z + o.position.z, r: b.radius }); y.extra.push(o); } }

/** The rest of the kitchen, very large and very far away: a dark shape above the roofs wherever the road points. */
function kitchen(y: Yard): void {
  const k = new Kit(new Light(), true);
  k.put(400, 0, -40); k.round(0, 0, 0, [[58, 0], [70, 26], [62, 66], [36, 92], [20, 96]], 20, { color: "#4a8f9c", foot: 1 }); k.ball(0, 104, 0, 9, { color: TOMATO }, 1, 1); tube(k, [[-60, 40, 0], [-92, 62, 0], [-108, 96, 0]], (t) => 12 - t * 5, 8, () => ({ color: "#4a8f9c" })); tube(k, Array.from({ length: 9 }, (_, i): V3 => { const a = (i / 8) * Math.PI; return [Math.cos(a) * 48, 84 + Math.sin(a) * 52, 0]; }), () => 5, 7, () => ({ color: WOOD }));
  k.put(300, 0, 330); for (let i = 0; i < 6; i++) k.round(0, i * 11, 0, [[30, 0], [62 - (i % 2) * 5, 9], [60 - (i % 2) * 5, 11]], 20, { color: i % 2 ? "#e8eedd" : "#7fa8b8", foot: 1 }); k.round(0, 66, 0, [[20, 0], [32, 30], [30, 32]], 18, { color: TOMATO });
  k.put(-255, 0, -330); k.round(0, 0, 0, [[38, 0], [40, 12], [22, 40], [30, 84], [34, 92], [14, 104]], 18, { color: "#7a4a30", foot: 1 }); k.ball(0, 118, 0, 16, { color: "#7a4a30" }, 1, 2); k.ball(0, 138, 0, 5, { color: STEEL }, 1, 1);
  k.put(-20, 0, -470); k.round(0, 0, 0, [[52, 0], [58, 90], [52, 94]], 20, { color: "#d9d0b0", foot: 1 }); for (const [x, z, h, r] of [[-30, 0, 190, 17], [6, 14, 220, 15], [34, -8, 178, 19]] as const) { k.beam([x * 0.5, 60, z], [x * 1.4, h, z], 8, { color: WOOD }); k.ball(x * 1.45, h + 10, z, r, { color: x > 0 ? STEEL : WOOD }, 1.35, 1); }
  k.put(260, 0, -330); k.round(0, 0, 0, [[34, 0], [28, 84], [30, 86], [30, 104], [18, 116]], 12, { color: "#e9ecdf", foot: 1 }, { smooth: false }); for (let i = 0; i < 5; i++) k.ball(Math.cos(i * 1.26) * 11, 115, Math.sin(i * 1.26) * 11, 2.6, { color: INK }, 1, 0);
  k.put(-560, 0, 150, 0.25); k.box(0, 0, 0, 84, 128, 92, { color: "#f0f2e4", foot: 1 }); k.box(0, 128, 0, 84, 36, 92, { color: "#f0f2e4", foot: 1 }, { tip: 1, tipX: 0.05 }); k.box(0, 164, 0, 7, 10, 92, { color: "#7fa8b8" }); k.box(0.5, 30, 0, 84.4, 24, 92.6, { color: "#5f9ac0", foot: 1 }); for (const [h, z, l] of [[104, -20, 15], [90, 24, 11], [72, -8, 9], [116, 26, 8], [14, 18, 9]] as const) disc(k, 42.8, h, z, l, { color: "#3a4644" }, 14, 0.8);
  k.put(-400, 0, -150); k.round(0, 0, 0, [[40, 0], [58, 18], [62, 36], [46, 62], [16, 78], [10, 108]], 14, { color: "#efe4ea", foot: 1 }, { smooth: false });
  // The lamp above the table: enamel outside, light inside.
  if (!software) { k.put(KITCHEN_LAMP.x, KITCHEN_LAMP.y, KITCHEN_LAMP.z); k.round(0, 0, 0, [[46, 0], [42, 9], [26, 24], [10, 32], [7, 40], [0, 41]], 20, { color: "#2f7f6a", foot: 1 }); k.round(0, 0.5, 0, [[0, 14], [30, 12], [45, 0]], 20, { color: "#ffd98a", glow: 1.4, foot: 1 }); k.ball(0, 4, 0, 11, { color: "#fff2c0", glow: 3 }, 1, 1); k.beam([0, 40, 0], [0, 260, 0], 1.6, { color: INK }); }
  // Whatever stands on the table comes out of the steam: hidden at its foot, clear at its top.
  y.extra.push(pale(k, (x, h, z) => (Math.hypot(x - KITCHEN_LAMP.x, z - KITCHEN_LAMP.z) < 50 && h > 105 ? 0.12 + Math.max(0, h - 150) * 0.008 : 0.4 + 0.5 * Math.max(0, 1 - Math.max(0, h - 8) / 62) ** 1.4 + Math.min(0.16, Math.max(0, h - 120) * 0.0018)))); if (!software) y.extra.push(lampGlow());
}

// ---------------------------------------------------------------- the pan

function pan(y: Yard, t: Track): void {
  const { kit: k } = y, R = PAN.r, iron: Paint = { color: "#a85a34", foot: 0.6 }; k.put(PAN.x, 0, PAN.z);
  k.round(0, 0, 0, [[R - 9, 1.6], [R + 1, 3.6], [R + 2.4, PAN.rim - 2]], 48, iron); k.round(0, 0, 0, [[R + 2.4, PAN.rim - 2], [R + 4.2, PAN.rim - 1.3], [R + 4.2, PAN.rim]], 48, { color: "#e48a4c", glow: 0.25, foot: 1 }); if (!software) k.round(0, 0, 0, [[R + 2.5, PAN.rim - 4.2], [R + 2.9, PAN.rim - 3.6], [R + 2.5, PAN.rim - 3]], 48, { color: "#ffc48a", glow: 0.6, foot: 1 }); k.round(0, 0, 0, [[R + 4.2, PAN.rim], [R, PAN.rim]], 48, { color: "#ffd2a0", glow: 0.5, foot: 1 }); k.round(0, 0, 0, [[R, PAN.rim], [R - 0.6, PAN.soup - 1.5]], 48, { color: "#aeb9ad", glow: 0.15, foot: 1 });
  // A line of light along the rim, so that you see how large it is.
  for (let i = 0; i < 72; i++) { const a = (i / 72) * 6.2832; k.round(Math.cos(a) * (R + 4.5), PAN.rim - 0.8, Math.sin(a) * (R + 4.5), [[0, 0], [0.42, 0.42], [0, 0.84]], 4, { color: GOLD, glow: 3 }); if (i % 6 === 0) y.glows.push({ x: PAN.x + Math.cos(a) * (R + 4.5), y: PAN.rim, z: PAN.z + Math.sin(a) * (R + 4.5), color: GOLD, size: 4.5, power: 0.4, floor: -400 }); }
  // It stands on a fire: feet of stone, and flames between them that light the streets around it.
  for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.2832 + 0.2; k.put(PAN.x + Math.cos(a) * (R - 6), STREET, PAN.z + Math.sin(a) * (R - 6), a); k.box(0, 0, 0, 9, 4.6, 12, { color: "#6d6a62" }, { tip: 0.86 }); }
  for (let i = 0; i < 44; i++) { const a = (i / 44) * 6.2832, r = R - 3 + (i % 3) * 1.6, x = PAN.x + Math.cos(a) * r, z = PAN.z + Math.sin(a) * r, h = 3.2 + (i % 4) * 0.7; k.put(x, STREET, z, a); k.round(0, 0, 0, [[1.4, 0], [1.9, h * 0.3], [0.9, h * 0.7], [0, h]], 5, { color: i % 2 ? "#ff8a2a" : "#ffc43d", glow: 2.6, foot: 1 }); if (i % 4 === 0) y.lamp(x + Math.cos(a) * 3, 2, z + Math.sin(a) * 3, "#ff8a35", { size: 13, power: 2.2, reach: 30, bright: 0.75 }); }
  // Two ears to lift it, and what it says on the side.
  for (const a of [-1.9, 1.24]) { k.put(PAN.x + Math.cos(a) * (R + 3), 9, PAN.z + Math.sin(a) * (R + 3), a); tube(k, [[-2, 0, -13], [7, 0.4, -12], [11, 0.8, -5], [11, 0.8, 5], [7, 0.4, 12], [-2, 0, 13]], () => 1.7, 8, () => ({ color: TOMATO })); }
  for (const a of [-2.35, -1.45, -0.75, 2.9]) { k.put(PAN.x + Math.cos(a) * (R + 2.9), 4.7, PAN.z + Math.sin(a) * (R + 2.9), a - Math.PI / 2); k.box(0, -0.3, -0.5, 21.6, 5.9, 0.6, { color: CREAM, glow: 0.3 }); k.board(0, 0, 0, 21, 5.25, paper().cells.soup, 0.9); }

  // The soup turns slowly, with a line of cream in it.
  const soup = new Kit(y.light, true); soup.grain = SOUP;
  const way = (i: number): number => R * 0.97 * (1 - i / 46); soup.put(0, 0, 0); soup.round(0, 0, 0, [[R - 0.3, 0], [R * 0.8, 0.12], [R * 0.55, 0.05], [R * 0.3, 0.14], [0, 0.1]], 40, (j, i) => ({ color: ["#4f842c", "#5a9030", "#659a36", "#70a43c"][(j + ((i >> 2) % 2)) % 4], glow: 0.08, foot: 1 }));
  if (software) for (let i = 0; i < 42; i++) for (const o of [0, Math.PI]) { const a = i * 0.2 + o, b = a + 0.2, r = way(i), q = way(i + 1), w = 1.1 + Math.sin(i * 0.8) * 0.6, v = 1.1 + Math.sin((i + 1) * 0.8) * 0.6, p = (g: number, l: number): V3 => [Math.cos(g) * l, 0.22, Math.sin(g) * l]; soup.quad(p(b, q - v), p(a, r - w), p(a, r + w), p(b, q + v), { color: "#e8e0b8", glow: 0.12 }); }
  const m = soup.whole(false); potted(m.material as THREE.Material, R); if (!software) m.renderOrder = 1; m.position.set(PAN.x, PAN.soup, PAN.z); y.extra.push(m); y.moving.push((time) => { m.rotation.y = -time * 0.045; });

  // What is in it: peas as large as cars, carrots, one sausage. All of it stays away from the ladle and the crust.
  const open = (x: number, z: number, r: number) => fromPan(x, z) + r < R - 2 && y.free(x, z) > r + 2.5, rnd = y.rnd; let left = 30;
  for (let i = 0; i < 400 && left; i++) { const a = rnd() * 6.283, l = Math.sqrt(rnd()) * R, x = PAN.x + Math.cos(a) * l, z = PAN.z + Math.sin(a) * l, kind = left % 4; if (!open(x, z, 2.6) || Math.hypot(x - TIP.x, z - TIP.z) < 24) continue; left--; k.put(x, PAN.soup, z, a);
    if (kind === 0) { k.round(0, -0.4, 0, [[3, 0], [3.2, 0.6], [3, 1.3], [0, 1.45]], 14, (j) => ({ color: j > 1 ? "#ffa04a" : "#f07f2a", glow: 0.2 })); for (let j = 0; j < 5; j++) { const g = j * 1.257; k.box(Math.cos(g) * 1.6, 1, Math.sin(g) * 1.6, 0.5, 0.16, 0.5, { color: "#ffc27a", glow: 0.3 }); } }
    else if (kind === 3) { const r = 2.2 + rnd() * 0.8; if (software) k.ball(0, 0.4, 0, r, { color: "#f4dfa6", glow: 0.2 }, 0.8, 2); else { k.soft = 0.5; k.box(0, -0.9, 0, r * 1.6, r * 1.15, r * 1.6, { color: "#c98a3e", glow: 0.1 }, { tip: 0.93, top: { color: "#eebf72", glow: 0.12 } }); k.soft = 0; } }
    else k.ball(0, 0.5, 0, 1.8 + rnd() * 0.8, { color: kind === 1 ? "#6cb33c" : "#8ed04f", glow: 0.22 }, 0.94, 2); }
  { const o = { x: PAN.x - 8, z: PAN.z - 46 }; if (software) { k.put(o.x, PAN.soup + 0.6, o.z, 0.2); tube(k, Array.from({ length: 11 }, (_, i): V3 => { const u = i / 10 - 0.5; return [u * 30, Math.cos(u * 3) * 1.4, Math.cos(u * 2.6) * 6 - 4]; }), (u) => 3.1 * Math.min(1, 0.3 + Math.sin(u * Math.PI) * 1.6), 10, (i) => ({ color: i % 3 === 1 ? "#8f3a24" : "#c65a38", glow: 0.12 })); } }

  // Bubbles that grow and are gone.
  const N = software ? 10 : 26, spots: V3[] = []; for (let i = 0; i < 900 && spots.length < N; i++) { const a = rnd() * 6.283, l = Math.sqrt(rnd()) * R, x = PAN.x + Math.cos(a) * l, z = PAN.z + Math.sin(a) * l; if (open(x, z, 1.6)) spots.push([x, PAN.soup, z]); }
  const b = new Kit(y.light, true); b.put(0, 0, 0); b.round(0, 0, 0, [[1, 0], [0.86, 0.5], [0.5, 0.86], [0, 1]], 9, { color: "#b9e07a", glow: 0.5, foot: 1 }); const bm = b.whole(false), all = new THREE.InstancedMesh(bm.geometry, bm.material as THREE.Material, spots.length), o = new THREE.Object3D(); all.frustumCulled = false; y.extra.push(all);
  y.moving.push((time) => { spots.forEach(([x, h, z], i) => { const u = (time * (0.2 + (i % 5) * 0.05) + i * 0.37) % 1, s = u > 0.92 ? 0.001 : u * (1.5 + (i % 3) * 0.7); o.position.set(x, h, z); o.scale.set(s, s * (0.7 + u * 0.4), s); o.updateMatrix(); all.setMatrixAt(i, o.matrix); }); all.instanceMatrix.needsUpdate = true; });

  // Steam that climbs along both sides, and never in front of the road.
  if (!software) {
    const at: number[] = [], who: number[] = []; for (let i = 0; i < 700 && who.length < 44; i++) { const a = rnd() * 6.283, l = R * (0.45 + rnd() * 0.6), x = PAN.x + Math.cos(a) * l, z = PAN.z + Math.sin(a) * l; if (y.free(x, z) > 17) { at.push(x, PAN.soup + 4, z); who.push(rnd()); } }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("who", new THREE.Float32BufferAttribute(who, 1));
    const p = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { time: clock, tint: { value: new THREE.Color("#dcebc4") } }, vertexShader: "attribute float who; uniform float time; varying float a; void main() { float t = fract(time * .07 + who); vec3 p = position + vec3(sin(who * 40. + time * .4) * 3., t * 44., cos(who * 60. + time * .3) * 3.); a = smoothstep(0., .2, t) * smoothstep(1., .45, t) * .2; vec4 v = viewMatrix * vec4(p, 1.); gl_PointSize = clamp(projectionMatrix[1][1] * (7. + t * 12.) * 420. / -v.z, 2., 380.); a *= smoothstep(14., 34., -v.z); gl_Position = projectionMatrix * v; }", fragmentShader: "uniform vec3 tint; varying float a; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(tint, a * pow(max(0., 1. - d), 1.4)); }" })); p.frustumCulled = false; p.renderOrder = 5; y.extra.push(p);
  }
  void t;
}

/** The ladle carries the road over the soup, and a slice of bread stands against the rim. */
function ladle(y: Yard, c: ReturnType<typeof S>): void {
  const { kit: k, main, t } = y, jump = t.jumps.find((j) => !j.path)!, cut = t.paths[1], leap = t.jumps.find((j) => j.path)!, from = jump.s - 176, toast = jump.s - 25, dip = jump.s - 33;
  const under = (half: number, deep: number, soft: number): [number, number][] => [[half - soft * 2, -deep], [half + 0.5, -deep * 0.55], [half + 0.7, -0.12]], both = (l: [number, number][]): [number, number][] => [...l, ...l.map(([a, b]): [number, number] => [-a, b]).reverse()];
  const steel: Paint = { color: STEEL, glow: 0.14 }; for (const side of [1, -1]) sweep(k, main, from, toast, 5, (s) => { const half = y.wall(s, side); return side > 0 ? under(half, 2.2, 1.5) : both(under(half, 2.2, 1.5)).slice(3); }, () => steel, false);
  // Steel on top as well, with a groove along both sides. On Max the road itself is painted.
  if (software) sweep(k, main, from + 2, toast, 4, (s) => { const h = main.half[nearest(main, s)] - 0.75; return [[h, 0.04], [h - 0.3, 0.04], [h - 1.5, 0.04], [h - 1.7, 0.04], [1.7 - h, 0.04], [1.5 - h, 0.04], [0.3 - h, 0.04], [-h, 0.04]]; }, (i, j) => ({ color: j === 0 || j === 6 ? "#eef6f2" : j === 2 || j === 4 ? "#2c3a4c" : i % 6 === 0 && j === 3 ? "#3d4c5e" : "#4c5b6e", foot: 1, glow: j === 0 || j === 6 ? 0.4 : 0 }), false);
  // The hook at the end of its handle. You drive through it.
  { const q = y.at(from, 0), r = 15.5; k.put(q.x, q.y + 4, q.z, q.turn); const ring = (e: number, w: number) => tube(k, Array.from({ length: 29 }, (_, i): V3 => { const a = (i / 28) * 6.2832; return [e, Math.sin(a) * r, Math.cos(a) * r]; }), () => w, 8, () => ({ color: STEEL, glow: 0.3 })); ring(0, 1.35); for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.2832; if (Math.sin(a) < -0.35) continue; k.ball(-1.5, Math.sin(a) * r, Math.cos(a) * r, 0.42, { color: i % 2 ? GOLD : TOMATO, glow: 3.4 }, 1, 0); }
    k.box(-0.4, 7, 0, 0.6, 3.6, 13.4, { color: INK }, { under: true }); k.quad([-0.75, 7.2, -6.5], [-0.75, 7.2, 6.5], [-0.75, 10.4, 6.5], [-0.75, 10.4, -6.5], { color: "#ffffff", cell: c.spoon, glow: 1.1 }); for (const e of [-1, 1]) { const [x, h, z] = k.world(-2, 4, e * 11); y.lamp(x, h, z, GOLD, { size: 3, reach: 24, power: 1.8, bright: 0.5, floor: q.y }); } }
  // The round end lies in the soup, below the bread.
  { const q = y.at(dip, 0); k.put(q.x, q.y - 0.4, q.z, q.turn); k.round(0, 0, 0, [[4, -5.4], [13, -4], [18, -1.6], [19, -0.1]], 26, steel); k.round(0, 0, 0, [[19, -0.1], [18, -0.2], [17, -1.4]], 26, software ? { color: "#e2ebea", glow: 0.35, foot: 1 } : { color: "#93a5a6", foot: 1 });
    if (software) k.round(0, 0, 0, [[17.2, -1.3], [0, -1.2]], 26, { color: PEA, glow: 0.5, foot: 1 }); else { const full = new Kit(y.light, true); full.grain = SOUP; full.put(q.x, q.y - 0.4, q.z); full.round(0, 0, 0, [[17.2, -1.3], [0, -1.2]], 26, { color: PEA, foot: 1 }); const m = full.whole(false); m.frustumCulled = true; y.extra.push(m); } }
  // Bread: brown at the sides, toasted on top. The crust of the shortcut floats.
  const slice = (p: Path, a: number, b: number, half: number, deep: (s: number) => number) => { sweep(k, p, a, b, 4, (s) => both([[half - 1.2, -deep(s)], [half + 1, -deep(s) * 0.6], [half + 0.9, -0.14]]), (_, j) => (j === 2 ? null : { color: "#a8622c", foot: 1 }), false); };
  slice(main, toast, jump.s, y.wall(jump.s - 6, 1), () => 3.6); slice(cut, 48, leap.s, cut.half[0] + cut.right[0], (s) => Math.max(1.6, heightAt(cut, s, 0) - PAN.soup + 0.3));
  const top = (p: Path, a: number, b: number) => sweep(k, p, a, b, 2.5, (s) => { const h = p.half[nearest(p, s)] - 0.05; return [[h, 0.05], [h - 0.7, 0.05], [h - 1.5, 0.05], [1.5 - h, 0.05], [0.7 - h, 0.05], [-h, 0.05]]; }, (i, j) => ({ color: j === 0 || j === 4 ? "#a8622c" : j !== 2 ? "#e0a458" : i % 4 === 1 ? "#dfa561" : "#f0cb8d", foot: 1, glow: 0.05 }), false); if (software) { top(main, toast, jump.s - 0.3); top(cut, 50, leap.s - 0.3); }
  { const q = y.at(jump.s, 0), w = y.wall(jump.s, 1) + 0.6; k.put(q.x, q.y, q.z, q.turn); k.quad([0.35, -4.4, w], [0.35, -4.4, -w], [0.35, -0.36, -w], [0.35, -0.36, w], { color: "#f2cd8c", foot: 0.8 }); }
  y.way(1, c.taste, { color: GOLD, at: 40, high: 5, glow: 1.3 });
  // Bulbs on every open edge.
  for (const p of [main, cut]) for (let s = 0, n = 0; s < p.length; s += 4, n++) for (const side of [-1, 1]) {
    const i = nearest(p, s); if (p.hole[i] || !(side < 0 ? p.leftOpen[i] : p.rightOpen[i])) continue; const q = y.at(s, side * (y.wall(s, side, p) - 0.05), 0, p); if (y.blocks(q.x, q.z, q.y, p, 0.2)) continue;
    k.put(q.x, q.y, q.z); k.pole(0, -0.3, 0, 0.1, 0.95, { color: CREAM }, 5); k.round(0, 0.6, 0, [[0, 0], [0.28, 0.22], [0.28, 0.32], [0, 0.54]], 6, { color: n % 2 ? GOLD : "#ff4a5a", glow: 3.6 }); if (n % 2) { y.light.add(q.x, q.y + 1, q.z, GOLD, 1.1, 8); y.glows.push({ x: q.x, y: q.y + 0.85, z: q.z, color: GOLD, size: 1.4, power: 0.55, floor: -400 }); }
  }
}

// ---------------------------------------------------------------- the town

const WALLS = ["#f0e2bd", "#d9a58c", "#a9bfae", "#e6c987", "#9fb3b8", "#cf9a78"], ROOFS = [TOMATO, "#4f5f7a", "#7d4a5e", "#5f7a56", "#b5562f"];
/** A house that leans, without windows at the back when nobody comes there: a floor of stone, a wider one of beams and plaster above it, and a roof with its ridge askew. It stands where `k.put` was called last. */
function house(k: Kit, rnd: () => number, w: number, d: number, h: number, lit = 0.6, back = true): void {
  const windows = S().windows;
  const lx = (rnd() - 0.5) * h * 0.24, lz = (rnd() - 0.5) * h * 0.2, wall = WALLS[Math.floor(rnd() * WALLS.length)], roof = ROOFS[Math.floor(rnd() * ROOFS.length)], beam: Paint = { color: "#5a3f30" }, floors = Math.max(2, Math.round(h / 4.2)), each = h / floors, low = floors > 2 ? 1 : 0.9;
  const P = (a: number, b: number, y: number, out = 1): V3 => { const t = y / h; return [a * w * 0.5 * out + lx * t * t, y, b * d * 0.5 * out + lz * t * t]; }, F = [(u: number, o: number): [number, number] => [u, o], (u: number, o: number): [number, number] => [o, -u], (u: number, o: number): [number, number] => [-u, -o], (u: number, o: number): [number, number] => [-o, u]];
  for (let f = 0; f < floors; f++) {
    const y0 = f * each, y1 = y0 + each, g = f < low ? 1 : 1 + 0.07 * Math.min(2, f - low + 1), stone = f < low;
    for (let i = 0; i < 4; i++) {
      const at = (u: number, y: number, off = 0): V3 => { const [a, b] = F[i](u, 1 + off), v = P(a, b, y, g); return v; }; k.quad(at(-1, y0), at(1, y0), at(1, y1), at(-1, y1), { color: stone ? "#8a8b7c" : wall, foot: f ? 0.86 : 0.6 });
      if (!stone) { k.quad(at(-1, y0, 0.012), at(1, y0, 0.012), at(1, y0 + 0.45, 0.012), at(-1, y0 + 0.45, 0.012), beam); if (f === floors - 1) k.quad(at(-1, y1 - 0.4, 0.012), at(1, y1 - 0.4, 0.012), at(1, y1, 0.012), at(-1, y1, 0.012), beam); }
      if (i === 2 && !back) continue; const n = (i % 2 ? d : w) > 8 ? 3 : 2; for (let j = 0; j < n; j++) { if (rnd() > (stone ? 0.55 : 0.85)) continue; const u = ((j + 0.5) / n) * 2 - 1, on = rnd() < lit, s = 0.62 / n, a = y0 + each * 0.32, b = y0 + each * 0.8; k.quad(at(u - s - 0.05, a - 0.18, 0.016), at(u + s + 0.05, a - 0.18, 0.016), at(u + s + 0.05, b + 0.18, 0.016), at(u - s - 0.05, b + 0.18, 0.016), beam); k.quad(at(u - s, a, 0.03), at(u + s, a, 0.03), at(u + s, b, 0.03), at(u - s, b, 0.03), on ? { color: rnd() < 0.8 ? "#ffffff" : "#ffd0b0", glow: 1.7, foot: 1, cell: pane(windows, (f * 3 + i + j * 2 + Math.floor(Math.abs(lx) * 9)) % 4) } : { color: "#24424e", foot: 1 }); }
    }
  }
  const g = 1.14 + 0.07 * Math.min(2, floors - low), H = h + Math.min(w, d) * (0.62 + rnd() * 0.4), sk = (rnd() - 0.5) * w * 0.3, e = (a: number, b: number): V3 => { const v = P(a, b, h, g); return [v[0], h - 0.4, v[2]]; }, r = (a: number): V3 => [lx + sk + a * w * 0.44, H + a * (rnd() - 0.5) * 1.2, lz], A = r(-1), B = r(1), q: Paint = { color: roof, foot: 0.8 };
  k.quad(e(-1, 1), e(1, 1), B, A, q); k.quad(e(1, -1), e(-1, -1), A, B, q); k.tri(e(1, 1), e(1, -1), B, { color: wall }); k.tri(e(-1, -1), e(-1, 1), A, { color: wall });
  { const x = lx + sk + w * 0.24, t = H + 1.6; k.box(x, h, lz + d * 0.16, 1.3, t - h, 1.3, { color: "#7a5a50" }); k.box(x, t, lz + d * 0.16, 1.7, 0.4, 1.7, { color: "#5f4640" }, { top: { color: "#ff9a4a", glow: 1.6 } }); }
}

/** Where the large peas lie: beside the road, wherever no house stands. */
let peas: [number, number, number][] = [];
function* town(y: Yard, c: ReturnType<typeof S>): Steps {
  dressHouses(y.light);
  const { main, rnd } = y, streets = new Kit(y.light), scrap = new Kit(new Light()), busy = software ? [] : claimed(y); streets.grain = HOUSE;
  // A house where something larger stands is built and thrown away, so that all others stay where they were.
  const on = (x: number, z: number, r: number) => (busy.some(([a, b, q]) => Math.hypot(a - x, b - z) < q + r) ? scrap : streets);
  const hue = dice(17), tinted = () => (hue() < 0.5 ? "#3fe0d0" : "#ff6fa0");
  const put: [number, number, number][] = [], cells = [c.inn, c.menu, paper().cells.soup, c.lost, paper().cells.noodles, c.more]; let n = 0;
  const fits = (x: number, z: number, r: number, square = 34) => !inGarden(x, z) && !inGarden(x - r, z + r) && !(x > -186 && x < -20 && z > -12 && z < 90) && fromPan(x, z) > PAN.r + 12 + r && Math.hypot(x, z) > square && y.free(x, z) > r + 0.6 && !y.taken.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + r + 1) && !put.some(([a, b, q]) => Math.hypot(a - x, b - z) < q + r);
  // Along the road first, with their fronts to it. Next to a road on legs they are so high that you drive between the roofs.
  for (const off of [0, 1]) for (let s = 0; s < main.length; s += 6) { yield; for (const side of [-1, 1]) {
    const w = 8 + rnd() * 4, d = 7.5 + rnd() * 3, r = Math.max(w, d) * 0.62, q = y.at(s, side * (y.wall(s, side) + r + 1 + rnd() * 1.4 + off * 13)); if (!fits(q.x, q.z, r)) continue;
    const road = heightAt(main, s, 0), h = road > 5 ? road + (off ? 2 : -3.4) + rnd() * 4 : 8 + rnd() * 5 + off * 5, k = on(q.x, q.z, r); k.put(q.x, STREET, q.z, q.turn + (side > 0 ? Math.PI : 0) + (rnd() - 0.5) * 0.24); house(k, rnd, w, d, Math.max(8, h), 0.6, false); put.push([q.x, q.z, r]);
    // Here and there somebody has a lamp in another colour beside the door.
    if (!off && road < 5 && hue() < 0.22) { const [a, b, e] = k.world((hue() - 0.5) * w, 3, d * 0.5 + 1.6); y.light.add(a, b, e, tinted(), 2.2, 11); }
    if (!off && road < 2 && rnd() < 0.4) { const cell = cells[n++ % cells.length]; k.box(0, 3.4, d * 0.5 + 0.5, 6.4, 1.8, 0.3, { color: INK }); k.board(0, 3.5, d * 0.5 + 0.7, 6.2, 1.55, cell, 1.2); const [a, b, e] = k.world(0, 4, d * 0.5 + 2.4); y.light.add(a, b, e, GOLD, 1.5, 12); }
    if (!off && road > 5 && rnd() < 0.5) { const [a, b, e] = k.world(0, h - 1, d * 0.5 + 1); y.light.add(a, b, e, GOLD, 1.3, 13); }
  } }
  // And the streets behind them, less and less of it, because the steam hides them.
  for (let i = 0; i < 520 && put.length < 190; i++) { if (!(i & 7)) yield; const x = -330 + rnd() * 650, z = -345 + rnd() * 580, w = 9 + rnd() * 4, d = 9 + rnd() * 4, r = 8; const free = y.free(x, z); if (free > 62 || !fits(x, z, r)) continue; const k = on(x, z, r); k.put(x, STREET, z, rnd() * 6.3); house(k, rnd, w, d, 9 + rnd() * 13, 0.7); put.push([x, z, r]); }
  // Peas in the soup between them.
  peas = []; if (!software) { const own = dice(23), roomy = (x: number, z: number, r: number) => !inGarden(x, z) && fromPan(x, z) > PAN.r + 10 + r && Math.hypot(x, z) > 12 && y.free(x, z) > r + 1.1 && ![...put, ...busy, ...peas].some(([a, b, q]) => Math.hypot(a - x, b - z) < q * 0.86 + r) && !y.taken.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + r); for (let s = 0; s < main.length; s += 3) { if (heightAt(main, s, 0) > 12) continue; yield; for (const side of [-1, 1]) { const r = 1.5 + own() * 1.1, q = y.at(s, side * (y.wall(s, side) + r + 1.6 + own() * 5)); if (peas.length < 46 && roomy(q.x, q.z, r)) peas.push([q.x, q.z, r]); } } }
  yield* veilOff(y, streets);
}

/** The clock tower between the three floors. Its faces shine through the steam, and none of them agrees with another. */
function clockTower(y: Yard): void {
  const { kit: k } = y, H = 33, stone: Paint = { color: "#c9bf9f", foot: 0.7 }, trim: Paint = { color: "#7d4a5e" }; k.put(0, STREET, 0, 0.35);
  k.box(0, 0, 0, 10.5, 1.4, 10.5, { color: "#8a8b7c" }); k.box(0, 1.4, 0, 8.6, H - 6, 8.6, stone, { tip: 0.9 }); for (const h of [8, 16.6, 25]) k.box(0, h, 0, 9 - h * 0.03, 0.6, 9 - h * 0.03, trim, { under: true }); k.box(0, H - 5, 0, 10.4, 9.6, 10.4, stone, { under: true }); k.box(0, H + 4.6, 0, 12, 0.9, 12, trim, { under: true }); k.box(0.5, H + 5.5, 0, 11, 12, 11, { color: TOMATO, foot: 0.85 }, { tip: 0 });
  k.pole(0.2, H + 17, 0, 0.16, 4, { color: GOLD }, 5); k.ball(0.2, H + 21, 0, 0.8, { color: GOLD, glow: 3.6 }, 1, 1); { const [a, b, e] = k.world(0.2, H + 21, 0); y.glows.push({ x: a, y: b, z: e, color: GOLD, size: 8, power: 0.7, floor: -400 }); }
  for (let i = 0; i < 4; i++) {
    k.put(0, STREET, 0, 0.35 + i * Math.PI * 0.5); const X = 5.25, h = H - 0.2; disc(k, X, h, 0, 4.5, trim, 20); disc(k, X + 0.06, h, 0, 4, { color: "#fff0bd", glow: 1.7 }, 20); for (let j = 0; j < 12; j++) { const a = (j / 12) * 6.283; k.box(X + 0.1, h + Math.cos(a) * 3.3 - 0.2, Math.sin(a) * 3.3, 0.08, 0.4, 0.4, { color: INK, foot: 1 }); }
    const hand = (a: number, l: number, w: number) => k.beam([X + 0.16, h, 0], [X + 0.16, h + Math.cos(a) * l, Math.sin(a) * l], w, { color: INK }, w); hand(i * 1.9 + 0.6, 2.2, 0.5); hand(i * 2.7 + 2, 3.1, 0.34); const [a, b, e] = k.world(X + 2, h, 0); y.lamp(a, b, e, "#ffe3a0", { size: 7.5, power: 2, reach: 30, bright: 0.5, floor: -400 });
    for (const [l, t] of [[4.5, 2.8], [12.4, 2.4], [20.4, 2.2]]) { const off = 4.36 - l * 0.014; k.quad([off, l, 0.8], [off, l, -0.8], [off, l + t, -0.8], [off, l + t, 0.8], { color: "#ffcf6a", glow: 2, foot: 1 }); }
  }
}

/** Lights around every corner. A row of lanterns on the outside wall begins well before it, all as high above the road, so that you read the corner in the steam before you see it. */
function* lamps(y: Yard): Steps {
  const { kit: k, main } = y, roof = (x: number, z: number, h: number) => { for (let i = 0; i < main.n; i += 2) if (main.z[i] > h + 3 && Math.hypot(main.x[i] - x, main.y[i] - z) < 15) return true; return false; };
  const jump = y.t.jumps.find((j) => !j.path)!, pan0 = jump.s - 190, pan1 = jump.s + 30, bend = (s: number) => { let b = 0; for (let d = -14; d <= 56; d += 4) { const v = main.bend[nearest(main, s + d)]; if (Math.abs(v) > Math.abs(b)) b = v; } return b; };
  let last = -99, n = 0; for (let s = 6; s < main.length; s += 7) {
    yield; const i = nearest(main, s), b = bend(s); if (main.hole[i] || main.leftOpen[i] || main.rightOpen[i]) continue;
    if (Math.abs(b) > 0.012) { const side = b > 0 ? -1 : 1, q = y.at(s, side * (y.wall(s, side) + 0.2)); if (y.blocks(q.x, q.z, q.y, main, 0.1)) continue; k.put(q.x, q.y, q.z, q.turn); k.box(0, 0.9, 0, 0.16, 1, 0.16, { color: INK }); k.round(0, 1.85, 0, [[0.2, 0], [0.42, 0.18], [0.36, 0.86], [0.12, 1.02]], 6, { color: "#ffd27a", glow: 3.4, foot: 1 }); k.round(0, 2.8, 0, [[0.52, 0], [0, 0.42]], 6, { color: INK }); y.lamp(q.x, q.y + 2.3, q.z, GOLD, { size: 2.5, power: 1.5, reach: 15, bright: 0.72, floor: q.y }); }
    else if (s - last > 27 && !(s > pan0 && s < pan1)) { const q = y.at(s, 0); if (roof(q.x, q.z, q.y)) continue; y.post(s, n++ % 2 ? 1 : -1, "#ffdf9a", { pole: "#3a4a48", power: 2, reach: 20 }); last = s; }
  }
}

/** Whoever lives here. */
function people(y: Yard): void {
  const { kit: k, main, rnd } = y;
  // Ghosts in a queue along the start, each with its bowl.
  const g = new Kit(y.light, true); g.put(0, 0, 0); g.round(0, 0.35, 0, [[0.95, 0], [0.8, 0.5], [0.72, 1.4], [0.46, 2], [0, 2.25]], 10, { color: "#f3fbf2", glow: 0.75, foot: 0.8 }); for (let i = 0; i < 5; i++) { const a = i * 1.2566; g.round(Math.cos(a) * 0.62, 0, Math.sin(a) * 0.62, [[0, 0], [0.34, 0.45]], 5, { color: "#e2f2e2", glow: 0.6, foot: 1 }); }
  for (const e of [-1, 1]) { g.ball(0.62, 1.75, e * 0.24, 0.15, { color: "#1d2b2c" }, 1.4, 1, 1); g.beam([0.4, 1.1, e * 0.6], [1.02, 1.12, e * 0.36], 0.24, { color: "#f3fbf2", glow: 0.7 }); } g.ball(0.7, 1.36, 0, 0.13, { color: "#1d2b2c" }, 1.2, 0, 1); g.round(1.12, 0.98, 0, [[0.2, 0], [0.5, 0.36]], 9, { color: TOMATO, glow: 0.2 }); g.round(1.12, 1.32, 0, [[0.48, 0], [0, 0.02]], 9, { color: INK });
  const m = g.whole(false), spots: { x: number; y: number; z: number; turn: number }[] = []; for (let s = -176; s < 34; s += 5.2) { const q = y.at(s, y.wall(s, 1) + 2.6 + Math.sin(s * 0.09) * 0.6); if (y.blocks(q.x, q.z, 0, y.t.paths[1], 1)) continue; spots.push({ ...q, y: STREET, turn: q.turn + Math.PI }); }
  // And a few that drift beside the corners further on.
  if (!software) for (const [s, side, up] of [[300, 1, 2.5], [316, 1, 4], [610, -1, 3], [905, 1, 3.5], [1000, -1, 2], [1240, 1, 3], [1415, -1, 2], [1700, 1, 1.5], [1935, -1, 2.5], [2090, 1, 2]] as const) { const q = y.at(s, side * (y.wall(s, side) + 3.2), up); spots.push({ ...q, turn: q.turn + Math.PI }); }
  const all = new THREE.InstancedMesh(m.geometry, software ? (m.material as THREE.Material) : ghostly(), spots.length), o = new THREE.Object3D(); all.frustumCulled = false; y.extra.push(all); for (const q of spots) y.light.add(q.x, 2, q.z, "#e6ffe0", 0.7, 7);
  y.moving.push((time) => { spots.forEach((q, i) => { o.position.set(q.x, q.y + 0.25 + Math.sin(time * 2 + i * 0.8) * 0.2, q.z); o.rotation.set(0, -q.turn + Math.sin(time * 0.7 + i * 1.7) * 0.5, Math.sin(time * 1.6 + i) * 0.06); o.scale.setScalar(1.15 + (i % 3) * 0.14); o.updateMatrix(); all.setMatrixAt(i, o.matrix); }); all.instanceMatrix.needsUpdate = true; });
  // Bats around the clock, with a napkin on.
  const b = new Kit(y.light, true); b.put(0, 0, 0); b.ball(0, 0, 0, 0.55, { color: "#4a3a56" }, 1.1, 1); for (const e of [-1, 1]) { b.tri([-0.1, 0.4, e * 0.2], [0.1, 0.4, e * 0.5], [0, 1, e * 0.35], { color: "#4a3a56" }); b.tri([0.1, 0.4, e * 0.5], [-0.1, 0.4, e * 0.2], [0, 1, e * 0.35], { color: "#4a3a56" }); b.ball(0.45, 0.15, e * 0.2, 0.13, { color: "#ffe14a", glow: 2.4 }, 1, 0); for (const [p, q, r] of [[[0.4, 0.1, e * 0.4], [0.3, 0.9, e * 1.7], [-0.6, 0, e * 0.5]], [[0.3, 0.9, e * 1.7], [-0.2, 0.7, e * 3], [-0.6, 0.2, e * 1.6]]] as [V3, V3, V3][]) { b.tri(p, q, r, { color: "#6a5278" }); b.tri(q, p, r, { color: "#6a5278" }); } } b.tri([0.56, 0, -0.34], [0.56, 0, 0.34], [0.5, -0.8, 0], { color: "#ffffff", glow: 0.4 }); b.tri([0.56, 0, 0.34], [0.56, 0, -0.34], [0.5, -0.8, 0], { color: TOMATO, glow: 0.4 });
  const bm = b.whole(false), bats = new THREE.InstancedMesh(bm.geometry, bm.material as THREE.Material, 9); bats.frustumCulled = false; y.extra.push(bats); y.moving.push((time) => { for (let i = 0; i < 9; i++) { const a = time * (0.5 + (i % 3) * 0.09) + i * 0.7, r = 11 + (i % 4) * 3; o.position.set(Math.cos(a) * r, 40 + (i % 5) * 2 + Math.sin(time * 1.3 + i * 2) * 1.6, Math.sin(a) * r); o.rotation.set(0, -a - Math.PI / 2, 0); o.scale.set(1.3, 1.3 * (0.25 + Math.sin(time * 11 + i) * 1), 1.3); o.updateMatrix(); bats.setMatrixAt(i, o.matrix); } bats.instanceMatrix.needsUpdate = true; });
  // Eyes on the roofs, that blink. Nobody has ever seen the cat.
  const eye = new Kit(new Light(), true); eye.put(0, 0, 0); for (const e of [-1, 1]) { eye.ball(0, 0, e * 0.9, 0.5, { color: "#d8ff6a", glow: 3 }, 0.9, 1, 1); eye.box(0.42, -0.4, e * 0.9, 0.16, 0.8, 0.16, { color: INK }); } const em = eye.whole(false), watch = [[854, -1, 6], [946, 1, 6], [1010, -1, 7], [1110, -1, 7], [330, -1, 11], [500, -1, 12], [660, 1, 9]] as const, eyes = new THREE.InstancedMesh(em.geometry, em.material as THREE.Material, watch.length); eyes.frustumCulled = false; y.extra.push(eyes);
  const seen = watch.map(([s, side, up]) => y.at(s, side * (y.wall(s, side) + 7), up)); y.moving.push((time) => { seen.forEach((q, i) => { const shut = (time * 0.31 + i * 0.37) % 1 > 0.95 ? 0.08 : 1; o.position.set(q.x, q.y, q.z); o.rotation.set(0, -q.turn + Math.PI - watch[i][1] * -0.5, 0); o.scale.set(1.5, 1.5 * shut, 1.5); o.updateMatrix(); eyes.setMatrixAt(i, o.matrix); }); eyes.instanceMatrix.needsUpdate = true; });
  // The man who lights the lamps, with a ladder and a map. He was here an hour ago too.
  for (const [s, side] of [[452, -1], [1940, 1]] as const) { const q = y.at(s, side * (y.wall(s, side) + 2.4)); k.put(q.x, y.ground(q.x, q.z), q.z, q.turn + Math.PI + side * 0.6, 1.7); for (const e of [-0.2, 0.2]) k.beam([0, 0, e], [0, 0.8, e * 0.7], 0.2, { color: INK }); k.round(0, 0.7, 0, [[0.42, 0], [0.34, 0.5], [0.2, 0.95]], 8, { color: "#3f5f73" }); k.ball(0, 1.95, 0, 0.34, { color: "#e8b48a" }, 1, 1); k.round(0, 2.16, 0, [[0.52, 0], [0.5, 0.06], [0.3, 0.07], [0.33, 0.7], [0, 0.72]], 10, { color: INK }); k.box(0.3, 1.78, 0, 0.1, 0.1, 0.42, { color: "#c9c2ae" }); k.beam([0, 1.45, 0.3], [0.7, 1.6, 0.6], 0.16, { color: "#3f5f73" }); k.beam([0.7, 0.1, 0.62], [0.7, 3.4, 0.62], 0.08, { color: WOOD }); k.ball(0.7, 3.5, 0.62, 0.24, { color: GOLD, glow: 4 }, 1.2, 1); k.quad([0.62, 1.1, -0.6], [0.62, 1.1, 0.1], [0.5, 1.7, 0.1], [0.5, 1.7, -0.6], { color: CREAM, glow: 0.3 }); k.quad([0.61, 1.1, 0.1], [0.61, 1.1, -0.6], [0.49, 1.7, -0.6], [0.49, 1.7, 0.1], { color: CREAM, glow: 0.3 }); const [a, b2, e] = k.world(0.7, 3.5, 0.62); y.lamp(a, b2, e, GOLD, { size: 4, power: 2, reach: 14, bright: 0.6 }); }
  for (let i = 0; i < 260; i++) { const s = rnd() * 700 - 200, side = rnd() < 0.5 ? -1 : 1, q = y.at(s, side * (y.wall(s, side) + 1.6 + rnd() * 1.6)); if (heightAt(main, s, 0) > 1 || (side > 0 && s < 40) || y.free(q.x, q.z) < 0.9 || y.taken.some((a) => Math.hypot(a.x - q.x, a.z - q.z) < a.r + 1)) continue; y.people.add(q.x, STREET, q.z, 0.95 + rnd() * 0.2); }
}

// ---------------------------------------------------------------- the herbs

/** Parsley as high as a palm: three stems, and curly green on each. */
function parsley(k: Kit, rnd: () => number, high: number): void { const g = ["#3f9a3c", "#57b348", "#2f8440"]; for (let i = 0; i < 3; i++) { const a = i * 2.1 + rnd(), r = high * 0.24, h = high * (0.76 + rnd() * 0.3), X = Math.cos(a) * r, Z = Math.sin(a) * r; k.beam([0, -0.5, 0], [X * 0.35, h * 0.55, Z * 0.35], high * 0.05, { color: "#8fcf62" }); k.beam([X * 0.35, h * 0.55, Z * 0.35], [X, h, Z], high * 0.04, { color: "#8fcf62" }); k.ball(X, h, Z, high * 0.19, { color: g[i] }, 0.72, 1); for (let j = 0; j < 2; j++) { const b = j * 2.6 + a; k.ball(X + Math.cos(b) * high * 0.16, h - high * 0.05, Z + Math.sin(b) * high * 0.16, high * 0.12, { color: g[(i + j) % 3] }, 0.8, 0); } } }
function chives(k: Kit, rnd: () => number, high: number): void { for (let i = 0; i < 7; i++) { const a = i * 0.9, l = high * (0.7 + rnd() * 0.4), x = Math.cos(a) * 0.7, z = Math.sin(a) * 0.7; k.beam([x, -0.4, z], [x * 2.4, l, z * 2.4], 0.34, { color: i % 2 ? "#4fa046" : "#6fbf55" }); if (i % 2 === 0) k.ball(x * 2.5, l + 0.6, z * 2.5, 0.95, { color: "#b878ea", glow: 0.45 }, 1, high > 6 ? 0 : 1); } }
function basil(k: Kit, rnd: () => number, size: number): void { k.beam([0, -0.4, 0], [0, size, 0], size * 0.08, { color: "#8fcf62" }); for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) { const a = i * 1.571 + j * 0.8 + rnd() * 0.3, c = Math.cos(a), s = Math.sin(a), h = size * (0.35 + j * 0.3), l = size * (0.62 - j * 0.14), w = l * 0.34, q: Paint = { color: (i + j) % 2 ? "#3c9447" : "#59b352", foot: 0.85 }, m: V3 = [c * l * 0.55, h + l * 0.3, s * l * 0.55], tip: V3 = [c * l, h + l * 0.08, s * l], root: V3 = [0, h, 0], L: V3 = [c * l * 0.5 - s * w, h + l * 0.12, s * l * 0.5 + c * w], R: V3 = [c * l * 0.5 + s * w, h + l * 0.12, s * l * 0.5 - c * w]; for (const [p, b, d] of [[root, L, m], [L, tip, m], [root, m, R], [m, tip, R]]) { k.tri(p, b, d, q); k.tri(b, p, d, q); } } }
function mushroom(k: Kit, y: Yard, x: number, h: number, z: number, size: number): void { k.put(x, h, z, y.rnd() * 6.3); k.round(0, -0.4, 0, [[size * 0.24, 0], [size * 0.18, size * 0.6], [size * 0.24, size]], 8, { color: CREAM, glow: 0.25 }); k.round(0, size * 0.86, 0, [[size * 0.2, 0], [size * 0.72, 0.06], [size * 0.68, size * 0.24], [size * 0.38, size * 0.5], [0, size * 0.6]], 12, (j) => (j ? { color: "#ff6a4a", glow: 0.7, foot: 1 } : { color: "#ffe6a8", glow: 2, foot: 1 })); for (let i = 0; i < 5; i++) { const a = i * 1.257; k.ball(Math.cos(a) * size * 0.5, size * 1.24, Math.sin(a) * size * 0.5, size * 0.09, { color: "#fff6dc", glow: 1.6 }, 0.7, 0); } y.lamp(x, h + size * 0.8, z, "#ffb070", { size: size * 0.9, power: 1.6, reach: 15, bright: 0.4, floor: h }); }

function* garden(y: Yard, high: (x: number, z: number) => number, c: ReturnType<typeof S>): Steps {
  const { rnd, main } = y, k = new Kit(y.light), used: [number, number, number][] = software ? [] : claimed(y), ok = (x: number, z: number, r: number) => inGarden(x, z) && y.free(x, z) > r + 0.8 && Math.hypot(x - GRANNY.x, z - GRANNY.z) > 58 && used.every(([a, b, q]) => Math.hypot(a - x, b - z) > q + r); let n = 0;
  const from = search(y.t, -190, 243).s, to = search(y.t, -322, 20).s;
  for (let s = from - 20; s < to; s += 5.5) for (const side of [-1, 1]) { yield; for (const [off, spread] of [[2.6, 1.4], [9, 5], [19, 9]] as const) {
    if (off > 15 && rnd() < 0.5) continue; const q = y.at(s + rnd() * 3, side * (y.wall(s, side) + off + rnd() * spread)), kind = n % 7, r = off < 5 ? 1.6 : 2.6; if (!ok(q.x, q.z, r)) continue; n++; used.push([q.x, q.z, r]); const h = high(q.x, q.z); k.put(q.x, h, q.z, rnd() * 6.3);
    if (off < 5) { if (kind === 0 || kind === 4) mushroom(k, y, q.x, h, q.z, 2 + rnd()); else if (kind === 2) chives(k, rnd, 3.4 + rnd()); else basil(k, rnd, 2.6 + rnd() * 1.2); }
    else if (kind === 1) chives(k, rnd, 7 + rnd() * 3); else if (kind === 3 || kind === 6) basil(k, rnd, 6 + rnd() * 3); else if (kind === 5) { k.round(0, -1, 0, [[1.6, 0], [2.7, 1.9], [2.2, 2.7], [0, 3]], 11, { color: "#f58a35" }); for (let i = 0; i < 6; i++) k.beam([0, 1.8, 0], [Math.cos(i * 1.05) * 2, 5.4 + (i % 2), Math.sin(i * 1.05) * 2], 0.3, { color: "#4fa046" }); } else parsley(k, rnd, 9 + rnd() * 5);
  } }
  // Cutlery that somebody stuck in the ground for a fence, and garlic between it.
  yield; for (const [s, side, fork] of [[1690, -1, 1], [1712, -1, 0], [1734, -1, 1], [1800, -1, 0], [1824, -1, 1], [1848, -1, 0], [1990, -1, 1], [2012, -1, 0], [2034, -1, 1]] as const) { const q = y.at(s, side * (y.wall(s, side) + 6.5)), h = high(q.x, q.z); k.put(q.x, h, q.z, q.turn); k.beam([0, -1, 0], [0, 11, 0], 0.8, { color: STEEL, glow: 0.2 }); if (fork) { k.box(0, 11, 0, 0.8, 1.2, 3.6, { color: STEEL, glow: 0.2 }); for (let i = 0; i < 4; i++) k.box(0, 12, -1.5 + i, 0.6, 4.4, 0.5, { color: STEEL, glow: 0.2 }, { tip: 0.7 }); } else k.ball(0, 13.4, 0, 1.9, { color: STEEL, glow: 0.2 }, 1.5, 1); y.light.add(q.x, h + 8, q.z, "#ffe0a0", 1, 14); }
  yield; for (const [s, side, cell] of [[1700, 1, c.herbs], [1850, 1, c.more], [1960, -1, paper().cells.soup]] as const) y.sign(s, side, cell, { w: 7.6, up: 1.8, off: 1.6, glow: 0.8, pole: WOOD });
  yield* veilOff(y, k);
}

function* build(y: Yard, high: (x: number, z: number) => number): Steps {
  const { kit: k, main, t } = y, c = S(), all = paper().cells, L = main.length, where = (x: number, z: number) => search(t, x, z).s;
  yield; granny(y); yield; kitchen(y); yield; pan(y, t); yield; ladle(y, c); yield; clockTower(y); 
  const before = y.glows.length; yield* lamps(y);
  const lit = y.glows.slice(before), posts = lit.filter((g) => g.y - g.floor > 4), lanterns = lit.filter((g) => g.y - g.floor <= 4);
  yield; y.stand(-50, -1, 60, { rows: 7, roof: TOMATO, board: all.start, color: "#4a5a58", seats: [TOMATO, CREAM, PEA] }); yield; y.stand(205, -1, 36, { rows: 6, roof: GOLD, color: "#4a5a58", seats: [PEA, TOMATO, CREAM] }); yield; y.stand(L - 170, -1, 24, { rows: 5, off: 3, roof: "#5f7a56", color: "#4a5a58", seats: [GOLD, CREAM, TOMATO] });
  // The square, three times.
  yield; for (const [x, z, cell] of [[0, -22, c.square], [-19, 11, c.again], [19, 11, c.still]] as const) y.arch(where(x, z), cell, { high: 6.1, tall: 2.1, color: "#4a3a34", glow: 1.2 });
  yield; for (const [a, h] of [[0.5, 27], [2.6, 25], [4.7, 27]] as const) string(k, [Math.cos(a) * 5, 30, Math.sin(a) * 5], [Math.cos(a) * 60, h, Math.sin(a) * 60], 1.6, [GOLD, TOMATO, "#d8ff8a"], 1.8, 0.24);
  yield; y.arch(300, c.fog, { high: 7.2, color: "#4a3a34", glow: 1.1 }); y.arch(1105, c.roofs, { high: 7, color: "#4a3a34", glow: 1.1 }); y.arch(2130, all.juice, { high: 7.4, color: "#4a3a34", glow: 1.1 });
  yield; for (const [s, side, cell, glow] of [[182, 1, c.here, 0.9], [262, 1, c.menu, 0.9], [470, 1, c.lost, 0.9], [640, 1, c.here, 0.9], [820, 1, c.inn, 0.9], [940, 1, c.here, 0.9], [1225, -1, c.lost, 0.9], [L - 112, 1, c.queue, 0.9], [1470, -1, c.swim, 0.9], [t.jumps[0].s - 34, -1, c.bread, 1.1]] as const) y.sign(s, side, cell, { w: 6.8, up: 1.6, off: 1.4, glow, pole: WOOD });
  yield; for (const [s, side] of [[566, -1], [866, -1], [1030, -1], [1800, -1], [2040, -1]] as const) y.brake(s, side);
  yield; people(y); yield* town(y, c); yield* garden(y, high, c);
  yield; steam(y, posts, lanterns, (x, z) => fromPan(x, z) > PAN.r + 8, PAN);

  if (!software) {
    const jump = t.jumps.find((j) => !j.path)!, leap = t.jumps.find((j) => j.path)!; y.extra.push(servedRoad(y, { tiles: 428, china: 862, wood: 1206, steel: jump.s - 175, bread: jump.s - 25, leap: jump.s + 8, biscuit: jump.s + 8, cobbles: 2084, cut: [49, leap.s + 4], length: L }));
    const list = HIDDEN.get(y)!; for (const m of feast(y, peas, STREET, [PAN.x - 8, PAN.soup + 0.6, PAN.z - 46])) { const b = m.geometry.boundingSphere!; list.push({ m, x: b.center.x, y: b.center.y, z: b.center.z, r: b.radius }); y.extra.push(m); }
  }
  // Soup in the streets of the town, slabs on Low, and earth in the garden.
  const xs = lines(-440, 420, 13, 260), zs = lines(-420, 460, 13, 260), slab = rgb("#5f6c78"), old = rgb("#6c6470"), soot = rgb("#46414a"), green = rgb("#336b52"), earth = rgb("#66484c");
  yield; y.extra.push(...flooded(yield* landOf({ xs, zs, high, hole: inGarden, color: (x, _y, z) => (fromPan(x, z) < PAN.r + 9 ? soot : Math.sin(x * 0.07) * Math.cos(z * 0.06) > 0 ? slab : old), style: 0, light: y.light })));
  yield; y.extra.push(...yield* landOf({ xs, zs, high, hole: (x, z) => !inGarden(x, z), color: (x, _y, z, steep) => (steep > 0.08 || Math.sin(x * 0.11 + z * 0.05) > 0.5 ? earth : green), style: 1, light: y.light }));
  // Young herbs and small flowers in the garden.
  const floor = floorOf(xs, zs, high), bare = y.taken.slice();
  yield* verge(y, { floor, ok: (x, h, z) => inGarden(x, z) && h > STREET + 0.1 && bare.every((o) => (o.x - x) ** 2 + (o.z - z) ** 2 > o.r * o.r), grass: 11, flowers: 1.6, size: 4, wide: 13, look: { color: "#2c6e4c", tip: "#9cd05a" }, colors: ["#f6edd2", "#ff9ab8", "#c890f0", "#ffd060"] });
}

const LOOK = { power: 2.1, fill: 1.25, from: [-0.45, 0.9, 0.3] as [number, number, number], key: "#ffe2a8", sky: "#a9d0e0", ground: "#735a70", edge: "#ffd79a", edgePower: 1, top: "#4c7c7c", mid: "#729f88", horizon: FOG, low: "#7fa285", clouds: 0, stars: 0, haze: FOG, hazeFrom: NEAR, hazeTo: FAR };

export const soup: Site = {
  look: () => ({ mood: "dusk", light: { below: "none", look: LOOK }, air: 0.62, wet: 0.8, sea: { high: PAN.soup, splash: "#d8f29a", over: (x, z) => fromPan(x, z) < PAN.r }, gate: { glow: 0.9, color: "#4a3a34", lamp: "#fff0c0" }, fence: SLATE, tyres: [CREAM, TOMATO],
    road: { style: 0, road: "#4a5366", kerb: [TOMATO, "#fff6dc"], line: "#fffbe6", ground: { tarmac: "#6d7a74", grass: "#3d7c4c", sand: "#b98f58", snow: "#f4f0e6" }, wall: { tall: 1, color: "#e4dcc0", cap: CREAM, strip: "#ffc45a", back: "#6a6f62", boards: 0.4 }, deck: { color: "#6a5548", leg: "#7d6250", every: 24 }, sign: paper().cells.turnneon } }),
  plan: (t) => { const high = groundOf(t); return { ground: high, build: (y) => build(y, high) }; },
};
