import * as THREE from "three";
import { software, solid } from "../../../../core/client/device.ts";
import type { Look } from "../../../../core/client/light.ts";
import { dice, grass, scatter, trees, water, type TreeSpot } from "../../../../core/client/nature.ts";
import { clock, noiseUniform, patch, WORLD, WORLD_AT } from "../../../../core/client/shade.ts";
import { skyline } from "../../../../core/client/sky.ts";
import { washing, type Cloth } from "../../../../core/client/town.ts";
import { Craft, Crowd, Herd } from "./craft.ts";

const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Where the river runs. */
const river = (x: number) => -58 + 17 * Math.sin(x * 0.021 + 0.6) + 6 * Math.sin(x * 0.057);
const wet = (x: number, z: number) => smooth(8.5, 5, Math.abs(z - river(x)) / Math.sqrt(1 + (17 * 0.021 * Math.cos(x * 0.021 + 0.6) + 6 * 0.057 * Math.cos(x * 0.057)) ** 2));
export const height = (x: number, z: number) => { const d = Math.hypot(x, z), roll = Math.sin(x * 0.031 + 1) * Math.cos(z * 0.027) + 0.5 * Math.sin(x * 0.07 + z * 0.05); return (roll + 1.5) * 1.9 * smooth(48, 90, d) * (1 - wet(x, z)) + smooth(130, 300, d) * (26 + 16 * Math.sin(x * 0.02 + 2) * Math.cos(z * 0.017)) - wet(x, z) * 1.7; };

/** The land as you see it from a plane: fields in every colour, hedges, a river, a village, and a meadow with a target in the middle. */
export class Country {
  readonly crowd: Crowd; private sails = new THREE.Group(); private cows: { x: number; z: number; a: number }[] = []; private herd: Herd; private siren: THREE.Mesh; private balls: Herd;
  constructor(root: THREE.Object3D, look: Look, r: number, light: boolean) {
    const rnd = dice(17), S = 330, parts = software ? 70 : light ? 130 : 230, part = software ? 0 : light ? 0.3 : 1;
    const g = new THREE.PlaneGeometry(S * 2, S * 2, parts, parts).rotateX(-Math.PI / 2), p = g.getAttribute("position") as THREE.BufferAttribute, rgb = new Float32Array(p.count * 3), c = new THREE.Color();
    // Points close to the middle are closer together.
    for (let i = 0; i < p.count; i++) { const f = (v: number) => { const u = v / S; return S * (0.3 * u + 0.7 * u * u * u); }, x = f(p.getX(i)), z = f(p.getZ(i)); p.setXYZ(i, x, height(x, z), z); c.set("#7fb04e").toArray(rgb, i * 3); }
    g.computeVertexNormals(); g.setAttribute("color", new THREE.BufferAttribute(rgb, 3));
    const ground = patch(solid({ color: software ? "#86b04e" : "#ffffff", roughness: 0.95 }), { key: "country", uniforms: { noise: noiseUniform, time: clock, round: { value: r } }, head: `${WORLD} uniform sampler2D noise; uniform float time, round; float rnd2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }`, vertex: WORLD_AT,
      color: `vec2 p = vAt.xz; float d = length(p), w = length(fwidth(p)), n1 = texture2D(noise, p * .0031 + .2).r, n2 = texture2D(noise, p * .045).g, n3 = texture2D(noise, p * .33).r;
        vec2 q = mat2(.94, .34, -.34, .94) * p + (n1 - .5) * 34.; float row = floor(q.y / 25.); q.x += rnd2(vec2(row, 4.)) * 60.; float wide = 28. + 22. * rnd2(vec2(row, 9.)); vec2 id = vec2(floor(q.x / wide), row), f = vec2(fract(q.x / wide) * wide, fract(q.y / 25.) * 25.); float h = rnd2(id + 3.), k = rnd2(id + 11.);
        vec3 c = h < .17 ? vec3(.36, .6, .13) : h < .33 ? vec3(.5, .72, .2) : h < .5 ? vec3(.92, .7, .2) : h < .62 ? vec3(.8, .52, .17) : h < .73 ? vec3(.42, .24, .12) : h < .81 ? vec3(.52, .34, .72) : h < .9 ? vec3(.96, .85, .3) : vec3(.2, .46, .16);
        float s = k > .5 ? q.x : q.y; c *= 1. + (.16 * sin(s * 3.) + .1 * sin(s * .62)) * (1. - smoothstep(.12, .7, w)); c *= .84 + .32 * n2;
        float e = min(min(f.x, wide - f.x), min(f.y, 25. - f.y)) + (n3 - .5) * 1.1, hedge = 1. - smoothstep(.55, 1. + w, e); c = mix(c, vec3(.13, .3, .1) * (.7 + n3 * .8), hedge * .95);
        // The meadow in the middle, mown in rings.
        float m = 1. - smoothstep(-2., 2.5, d - round - 11. - (n1 - .5) * 16.); vec3 lawn = mix(vec3(.42, .57, .24), vec3(.49, .635, .29), smoothstep(-.35, .35, sin(d * 1.256 + (n2 - .5) * .9))) * (.84 + .3 * n2);
        // Clover, and bare ground where most people come down.
        lawn = mix(lawn, vec3(.35, .52, .27), smoothstep(.56, .66, texture2D(noise, p * .09 + .4).r) * .6); lawn = mix(lawn, vec3(.62, .56, .36), smoothstep(.52, .72, texture2D(noise, p * .06 + .7).g + (n3 - .5) * .25) * .5 * smoothstep(round + 2., 3., d)); lawn = mix(lawn, vec3(.53, .63, .29), smoothstep(round + 1., round + 5., d) * (.4 + .5 * n3)); c = mix(c, lawn, m);
        c = mix(vec3(dot(c, vec3(.3, .59, .11))), c, .86);
        float sand = smoothstep(-.25, -.9, vAt.y); c = mix(c, vec3(.82, .7, .45), sand); c = mix(c, vec3(.3, .5, .2), smoothstep(6., 26., vAt.y) * .75);
        float shade = 1. - .3 * smoothstep(.5, .68, texture2D(noise, p * .0042 + time * vec2(.0022, .001)).r); diffuseColor.rgb = c * c * (.72 + .5 * n3) * shade * 1.15;` });
    const land = new THREE.Mesh(g, ground); land.receiveShadow = true; land.userData.free = () => { g.dispose(); ground.dispose(); }; root.add(land);
    root.add(water(-S * 0.72, -112, S * 0.72, -8, -0.75, look, (x, z) => wet(x, z) * 1.5 - 0.62, { parts: light ? 90 : 170, shallow: "#7fd6cf", deep: "#2f8fbe", flow: [0.8, 0], waves: 1.2 }));

    // Trees: real ones close by, simple ones by the hundred far away.
    const free = (x: number, z: number) => wet(x, z) < 0.05 && !(x > 22 && x < 74 && z > -46 && z < -8), near: TreeSpot[] = [];
    for (let i = 0; i < 26; i++) { const a = i * 2.399, d = r + 10 + rnd() * 14, x = Math.cos(a) * d, z = Math.sin(a) * d * 0.9; if (free(x, z) && z < r + 10) near.push({ x, z, y: height(x, z) - 0.05, size: 1.3 + rnd() * 0.7, turn: rnd() * 6 }); }
    root.add(trees("round", near.filter((_, i) => i % 4 !== 3), {}, light ? 0.35 : 0.7), trees("tall", near.filter((_, i) => i % 4 === 3).map((t) => ({ ...t, size: t.size! * 1.2 })), {}, light ? 0.35 : 0.7));
    const leafy = new Craft().ball("#ffffff", 0, 2.6, 0, [1.75, 1.7, 1.75], [0, 0, 0], true).ball("#e8f0dc", 0.8, 3.3, 0.4, [1.1, 1, 1.1], [1, 0, 0], true).pole("#8a6a50", 0, 0.7, 0, 0.25, 1.6, 0.25, undefined, 5).done(0.55), many = software ? 120 : light ? 260 : 760, far = new Herd(leafy, many); let n = 0;
    for (let i = 0; i < many * 4 && n < many; i++) { const a = rnd() * 6.283, d = r + 22 + rnd() ** 0.8 * 230, x = Math.cos(a) * d, z = Math.sin(a) * d - 20, wood = Math.sin(x * 0.045 + 2) * Math.cos(z * 0.052) > 0.42; if (!free(x, z) || (!wood && rnd() < 0.72)) continue; const s = 0.8 + rnd() * 0.9; far.set(n, x, height(x, z) - 0.1, z, rnd() * 6, s, s * (0.85 + rnd() * 0.5), s); far.tint(n++, new THREE.Color("#5f9a3a").offsetHSL((rnd() - 0.5) * 0.09, (rnd() - 0.5) * 0.15, (rnd() - 0.5) * 0.12)); }
    far.show(n); far.mesh.castShadow = false; root.add(far.mesh);
    const long = scatter(Math.round(9000 * part), -r - 16, -r - 16, r + 16, r + 12, (x, z, k) => { const d = Math.hypot(x, z); return d < r + 1.5 || d > r + 15 ? 0 : 0.7 + k() * 0.7; }, 5); for (const q of long) q.y = height(q.x, q.z); root.add(grass(long, { color: "#527c40", tip: "#a6b96c", high: 0.42, seed: 3 }));
    root.add(grass(scatter(Math.round(5200 * part), -r, -r, r, r, (x, z, k) => (Math.hypot(x, z) < r + 1 ? 0.6 + k() * 0.5 : 0), 8), { color: "#5f8a48", tip: "#94b062", high: 0.15, wide: 0.026, blades: 7 }));

    this.village(root, light); this.siren = this.meadow(root, r);
    const cow = new Craft(1).ball("#fffaf2", 0, 1, 0, [0.9, 0.48, 0.46]).ball("#2f2a30", 0.2, 1.25, 0.22, [0.34, 0.26, 0.27]).ball("#2f2a30", -0.5, 1.05, -0.26, [0.28, 0.3, 0.24]).ball("#2f2a30", -0.35, 1.3, 0.12, [0.25, 0.2, 0.22]).ball("#fffaf2", 1.05, 1.35, 0, [0.34, 0.26, 0.24]).ball("#ffb4b0", 1.32, 1.24, 0, [0.16, 0.16, 0.2]).ball("#ffb4b0", -0.35, 0.62, 0, [0.22, 0.14, 0.18]); for (const [x, z] of [[0.55, 0.26], [0.55, -0.26], [-0.6, 0.26], [-0.6, -0.26]]) cow.pole("#fffaf2", x, 0.42, z, 0.1, 0.8, 0.12).pole("#3a3038", x, 0.06, z, 0.11, 0.12); for (const s of [-1, 1]) cow.pole("#e8d8b0", 0.98, 1.68, s * 0.17, 0.045, 0.2, 0.01, [s * 0.4, 0, 0]).ball("#2f2a30", 0.94, 1.45, s * 0.3, [0.07, 0.06, 0.15]).ball("#17131a", 1.2, 1.43, s * 0.18, 0.04); cow.line("#fffaf2", [[-0.88, 1.2, 0], [-1.05, 0.9, 0], [-1, 0.55, 0.05]], 0.03);
    this.herd = new Herd(cow.done(0.3), 11); for (let i = 0; i < 9; i++) { const a = 2.4 + i * 0.36, d = r + 7 + (i % 3) * 3.2; this.cows.push({ x: Math.cos(a) * d, z: Math.sin(a) * d * 0.8 - 4, a: rnd() * 6 }); } root.add(this.herd.mesh);
    this.balls = new Herd(new Craft().ball("#ffffff", 0, 0, 0, [0.32, 0.38, 0.32]).line("#e8ecf4", [[0, -0.36, 0], [0.04, -0.8, 0], [0, -1.4, 0]], 0.014).done(0.2), 16); for (let i = 0; i < 16; i++) this.balls.tint(i, ["#ff5a5a", "#ffd23e", "#4ac0ff", "#ff8fc8"][i % 4]); root.add(this.balls.mesh);
    const people = Array.from({ length: light ? 26 : 64 }, (_, i) => { const a = -2.95 + (i / (light ? 26 : 64)) * 2.75 + (rnd() - 0.5) * 0.04, d = r + 3.4 + (i % 3) * 0.85 + rnd() * 0.3, x = Math.cos(a) * d, z = Math.sin(a) * d; return { x, y: height(x, z), z, turn: Math.atan2(-x, -z), s: 0.95 + rnd() * 0.25 }; });
    this.crowd = new Crowd(people); root.add(this.crowd.obj);
    root.add(skyline("mountains", { ...look, haze: look.haze }, { near: 325, far: 362, layers: 3, high: 74, foot: -10, color: "#6f8fc0" }));
  }
  private village(root: THREE.Object3D, light: boolean): void {
    const c = new Craft(), rnd = dice(23), walls = ["#fbeed8", "#f6d8b8", "#e8eef4", "#f8e6a8", "#f2c8b8"], roofs = ["#d8583c", "#c04a38", "#e07848", "#a8483a"], at = (x: number, z: number, t: number, s = 1) => c.from(x, height(x, z), z, t, s);
    const house = (x: number, z: number, t: number, w: number, d: number, h: number, i: number) => {
      at(x, z, t); const wall = walls[i % 5], roof = roofs[i % 4], up = w * 0.42, l = Math.hypot(w / 2 + 0.35, up), a = Math.atan2(up, w / 2 + 0.35);
      c.box(wall, 0, h / 2, 0, w, h, d); for (let k = 0; k < 5; k++) c.box(wall, 0, h + up * (k + 0.5) / 5, 0, w * (1 - (k + 0.6) / 5), up / 5 + 0.02, d, undefined, 0.01);
      for (const s of [-1, 1]) c.box(roof, s * (w / 4 + 0.16), h + up / 2 + 0.1, 0, l, 0.18, d + 0.7, [0, 0, -s * a]);
      c.box("#8a5a44", w * 0.22, h + up * 0.85, -d * 0.2, 0.55, 1.3, 0.55).box("#4a78a8", 0, 0.75, d / 2 + 0.02, 0.75, 1.5, 0.08); for (const s of [-1, 1]) c.box("#fff", s * w * 0.3, h * 0.58, d / 2 + 0.02, 0.85, 0.9, 0.06).box("#5a7898", s * w * 0.3, h * 0.58, d / 2 + 0.04, 0.65, 0.7, 0.06);
      for (const s of [-1, 1]) for (const z2 of [-0.25, 0.25]) c.box("#5a7898", s * (w / 2 + 0.02), h * 0.58, z2 * d, 0.06, 0.8, 0.7);
    };
    const most = light ? 18 : 30; for (let i = 0; i < most; i++) { const row = i % 3, x = 27 + Math.floor(i / 3) * 4.9 + rnd(), z = -14 - row * 12.5 + (rnd() - 0.5) * 1.5 - (row === 2 ? -1 : 0); if (Math.abs(x - 47) < 5 && row === 1) continue; if (wetAt(x, z)) continue; house(x, z, (row === 1 ? Math.PI : 0) + (rnd() - 0.5) * 0.3, 3.6 + rnd() * 0.8, 4 + rnd() * 1.2, 2.5 + rnd() * 1.4, i * 7 + row); }
    // The church, with a square in front of it.
    at(47, -27, 0.1); c.box("#f4ead8", 0, 3, -2.5, 5.4, 6, 9).box("#6a7890", -1.45, 6.9, -2.5, 4, 0.25, 9.6, [0, 0, 0.75]).box("#6a7890", 1.45, 6.9, -2.5, 4, 0.25, 9.6, [0, 0, -0.75]).box("#f4ead8", 0, 5.6, 3.4, 3, 11.2, 3).box("#e4d4b8", 0, 11.3, 3.4, 3.4, 0.4, 3.4).pole("#5a6a88", 0, 14.6, 3.4, 2.1, 6.4, 0.05, [0, Math.PI / 4, 0], 4).ball("#ffd23e", 0, 18, 3.4, 0.3).box("#6a4636", 0, 1.3, 4.95, 1.3, 2.6, 0.15).pole("#ffffff", 0, 9.4, 4.95, 0.85, 0.12, 0.85, [Math.PI / 2, 0, 0]).box("#20243a", 0, 9.65, 5.03, 0.1, 0.55, 0.05).box("#20243a", 0.2, 9.4, 5.03, 0.45, 0.1, 0.05); for (const s of [-1, 1]) for (const z of [-5, -2.2, 0.4]) c.box("#4a88b8", s * 2.72, 3, z, 0.08, 2.4, 0.9);
    // A windmill on the other side, and a bridge.
    at(-40, -20, 0.5, 1.5); c.pole("#fbf4e4", 0, 3.4, 0, 2.3, 6.8, 1.5, undefined, 12).pole("#c04a38", 0, 7.5, 0, 1.75, 1.6, 0.25, undefined, 12).box("#6a4636", 0, 1.1, 2.15, 1, 2, 0.2).box("#5a7898", 0, 4, 1.8, 0.7, 0.8, 0.15); for (const [x, z] of [[-31, -9], [-35, 2], [-29, -23]]) { at(x, z, x); c.pole("#e8bf5a", 0, 0.8, 0, 0.85, 1.4, 0.85, [Math.PI / 2, 0, 0]).pole("#c99b3c", 0, 0.8, 0, 0.55, 1.44, 0.55, [Math.PI / 2, 0, 0]); }
    const bx = 14, bz = river(14); c.from(bx, 0.2, bz, 0.2); c.box("#c8a888", 0, 0.5, 0, 4, 0.4, 21).box("#e4d0b0", -1.9, 1.05, 0, 0.3, 0.8, 21).box("#e4d0b0", 1.9, 1.05, 0, 0.3, 0.8, 21); for (const z of [-5, 0, 5]) c.box("#a88a6c", 0, -0.8, z, 3.4, 2.4, 1.1);
    root.add(c.mesh(0.25));
    const w = new Craft(); for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2, x = Math.sin(a), y = Math.cos(a); w.box("#7a5238", x * 3.3, y * 3.3, 0, 0.2, 6.6, 0.16, [0, 0, -a]).box("#fff8ea", x * 3.9 + y * 0.62, y * 3.9 - x * 0.62, 0.02, 1.1, 5, 0.05, [0, 0, -a]); } w.pole("#7a5238", 0, 0, 0, 0.4, 0.6, 0.4, [Math.PI / 2, 0, 0]); this.sails.add(w.mesh(0)); this.sails.position.set(-40 + Math.sin(0.5) * 3, height(-40, -20) + 10.8, -20 + Math.cos(0.5) * 3); this.sails.rotation.order = "YXZ"; this.sails.rotation.y = 0.5; root.add(this.sails);
  }
  /** Tents, flags, a wind sock, and an ambulance, because they know what is going to happen. */
  private meadow(root: THREE.Object3D, r: number): THREE.Mesh {
    const c = new Craft(), on = (a: number, d: number, turn?: number, s = 1) => { const x = Math.cos(a) * d, z = Math.sin(a) * d; c.from(x, height(x, z), z, turn ?? Math.atan2(-x, -z), s); return [x, z] as const; };
    for (const [i, a] of [-2.55, -1.95, -1.2, -0.62].entries()) { on(a, r + 8.4, undefined, 1.25); const col = ["#e8503c", "#3f8fd0", "#f0b03c", "#4fae72"][i]; for (let k = 0; k < 12; k++) { const q = (k / 12) * 6.283; c.add(new THREE.ConeGeometry(2.3, 1.5, 3, 1, true, q, 6.283 / 12), k % 2 ? col : "#fff8ea", 0, 3, 0).add(new THREE.CylinderGeometry(2.25, 2.15, 1.7, 3, 1, true, q, 6.283 / 12), k % 2 ? "#fff8ea" : col, 0, 1.45, 0); } c.box("#4a3040", 0, 0.8, 2.12, 1.1, 1.6, 0.1).pole("#fff", 0, 4.1, 0, 0.04, 0.9).box(col, 0.32, 4.4, 0, 0.6, 0.35, 0.03); }
    // The ambulance
    const [x, z] = on(-0.25, r + 5.2, -0.7, 1.15); c.box("#ffffff", 0, 1.35, -0.5, 1.9, 1.9, 3, undefined, 0.12).box("#ffffff", 0, 0.95, 1.5, 1.85, 1.1, 1.3, undefined, 0.12).box("#8fc8e8", 0, 1.75, 1.2, 1.7, 0.75, 0.75, [-0.35, 0, 0], 0.08).box("#ff5a3c", 0, 1.05, -0.5, 1.94, 0.3, 3.02, undefined, 0.01).box("#ff4a3a", 0.97, 1.75, -0.6, 0.04, 0.75, 0.25, undefined, 0.01).box("#ff4a3a", 0.97, 1.75, -0.6, 0.04, 0.25, 0.75, undefined, 0.01).box("#ff4a3a", -0.97, 1.75, -0.6, 0.04, 0.75, 0.25, undefined, 0.01).box("#ff4a3a", -0.97, 1.75, -0.6, 0.04, 0.25, 0.75, undefined, 0.01); for (const s of [-0.9, 0.9]) for (const q of [-1.3, 1.3]) c.pole("#2a2830", s, 0.42, q, 0.42, 0.3, 0.42, [0, 0, Math.PI / 2]).pole("#c8d0dc", s, 0.42, q, 0.2, 0.32, 0.2, [0, 0, Math.PI / 2]);
    const blue = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.22, 0.3), new THREE.MeshBasicMaterial({ color: "#5ab0ff" })); blue.position.set(x, height(x, z) + 2.85, z); blue.rotation.y = -0.7; blue.userData.free = () => { blue.geometry.dispose(); (blue.material as THREE.Material).dispose(); }; root.add(blue);
    // Poles with flags all around, and a wind sock.
    const flags: Cloth[] = []; for (let i = 0; i < 13; i++) { const a = -3 + (i / 12) * 2.86, d = r + 2.4, px = Math.cos(a) * d, pz = Math.sin(a) * d; on(a, d); c.pole("#fff8ea", 0, 1.5, 0, 0.06, 3).ball("#ffd23e", 0, 3.05, 0, 0.12); if (i < 12) { const b = -3 + ((i + 1) / 12) * 2.86, qx = Math.cos(b) * d, qz = Math.sin(b) * d; for (let k = 1; k < 6; k++) { const u = k / 6; flags.push({ x: px + (qx - px) * u, y: 2.95 - Math.sin(u * Math.PI) * 0.55, z: pz + (qz - pz) * u, w: 0.42, h: 0.5, color: ["#ff5a4a", "#ffd23e", "#4ab8f0", "#6ad080", "#ff8fc8"][(i + k) % 5], turn: -Math.atan2(qz - pz, qx - px), kind: "flag" }); } } }
    root.add(washing(flags));
    on(2.9, r + 3, 0, 1.2); c.pole("#fff8ea", 0, 2.4, 0, 0.07, 4.8); for (let i = 0; i < 5; i++) c.pole(i % 2 ? "#ffffff" : "#ff6a2a", 0.35 + i * 0.5, 4.55 - i * 0.07, 0, 0.34 - i * 0.045, 0.5, 0.3 - i * 0.045, [0, 0, -Math.PI / 2 - 0.1]);
    root.add(c.mesh(0.2)); return blue;
  }
  /** `cow` is where one of them pulls the target. */
  update(t: number, dt: number, cow: { x: number; z: number; a: number } | null, r: number): void {
    this.sails.rotation.z = t * 0.6; this.crowd.update(t, dt); (this.siren.material as THREE.MeshBasicMaterial).color.set(Math.sin(t * 11) > 0 ? "#9fd8ff" : "#2050c0");
    let n = 0; for (const [i, c] of this.cows.entries()) this.herd.set(n++, c.x, height(c.x, c.z), c.z, c.a + Math.sin(t * 0.3 + i) * 0.3, 1, 1 + Math.sin(t * 1.6 + i) * 0.012, 1, 0, Math.sin(t * 0.5 + i * 2) > 0.3 ? -0.08 : 0);
    if (cow) this.herd.set(n++, cow.x, Math.abs(Math.sin(t * 6)) * 0.07, cow.z, -cow.a, 1.25, 1.25, 1.25, Math.sin(t * 6) * 0.05, 0);
    this.herd.show(n);
    for (let i = 0; i < 16; i++) { const a = -2.9 + i * 0.175, d = r + 3.1 + (i % 3) * 0.7; this.balls.set(i, Math.cos(a) * d + Math.sin(t + i) * 0.08, 2.9 + (i % 4) * 0.25, Math.sin(a) * d, i, 1, 1, 1, 0, Math.sin(t * 1.3 + i) * 0.12); } this.balls.show(16);
  }
}
const wetAt = (x: number, z: number) => wet(x, z) > 0.02;
