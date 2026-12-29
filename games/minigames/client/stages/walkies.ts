import * as THREE from "three";
import { play } from "../../../../core/client/audio.ts";
import { software, solid } from "../../../../core/client/device.ts";
import { buzz } from "../../../../core/client/feel.ts";
import type { Mood } from "../../../../core/client/film.ts";
import { LOOKS } from "../../../../core/client/light.ts";
import { dice, feet, flowers, grass, land, rocks, scatter, trees, water, type TreeSpot } from "../../../../core/client/nature.ts";
import { cloudShade } from "../../../../core/client/shade.ts";
import { skyline } from "../../../../core/client/sky.ts";
import type { StudioOptions } from "../../../../core/client/studio.ts";
import { bevel, surface } from "../../../../core/client/surface.ts";
import { ALERT, DUG, EAT, GOOD, PULL } from "../../rules/walkies.ts";
import type { Fx, Player, Thing } from "../../schema.ts";
import type { HeroPose } from "../hero.ts";
import { G, paint, sign, sprite } from "../shapes.ts";
import { sound } from "../sounds.ts";
import { Stage, type Actor, type Place, type Shot } from "../stage.ts";
import { Bits, Craft, Crowd, Herd, Litter, Ropes, canCut, cut, holes, noise, rim, shine, strip } from "./craft.ts";
import { Limbs } from "./limbs.ts";
import { Dog, Pack } from "./dogs.ts";

const WHITE = new THREE.Color("#ffffff"), smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const LEVEL = -0.95, LEAVES = ["#e8702a", "#d9442e", "#f4b63c", "#c9552a", "#f0d060", "#a8482c"];
/** `home`: does a mole live here? `who` is which one, and x and z are where in the hole it is. */
interface Shaft { t: Thing; mole: number; up: number; laugh: number; home: boolean; who: number; x: number; z: number; tall: number; got: number }

/** A lawn in the middle of a park pond, late on an afternoon in autumn. Moles are digging it up. */
export class WalkiesStage extends Stage {
  override readonly fixed = true;
  override readonly mood: [Mood, StudioOptions] = ["day", { look: { key: "#ffd49a", power: 4.3, from: [-0.74, 0.62, -0.3], sky: "#c6d2ff", ground: "#a27a4a", fill: 1.05, edge: "#ffd890", edgePower: 1.1, top: "#5f9fd8", mid: "#a9cfe6", horizon: "#ffe7bd", haze: "#f6dcae", hazeFrom: 44, hazeTo: 118 } }];
  private pack = new Pack(); private own!: Pack;
  private dogs = new Map<string, Dog>();
  private strangers: { d: Dog; to: number }[] = [];
  private ropes = new Ropes(16, 18, 0.03); private bits = new Bits(90); private limbs = new Map<string, Limbs>();
  /** What falls apart at the end: the wall, its stones, and how far the ground goes now. */
  private quay!: THREE.Mesh; private stones!: Herd; private now = 0; private crumble = 0; private count = 0;
  /** Around your own dog: the ring that closes until you should dig in. */
  private cue!: { ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; under: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; mark: THREE.Sprite }; private stars = [-9, -9];
  private rope = new Map<string, number>();
  private shafts = new Map<Thing, Shaft>();
  private pit!: Herd; private soil!: Herd; private cone!: Herd; private mole!: Herd[]; private warn!: Herd; private bottom!: Herd;
  private leaf!: Litter;
  private drift!: Herd; private ducks!: Herd; private bird!: Herd; private wing!: Herd;
  private birds: { x: number; z: number; hx: number; hz: number; y: number; a: number; fly: number; k: number }[] = [];
  private crowd!: Crowd; private bulbs!: THREE.Mesh;
  private feast: { ring: THREE.Mesh; mark: THREE.Sprite } | null = null;
  private tone = new THREE.Color();
  private rnd = dice(3);

  build(): void {
    const m = this.k.mode(), root = this.root, R = this.k.state().r, rnd = dice(11), light = this.k.mobile, part = software ? 0 : light ? 0.3 : 1, look = { ...LOOKS.day, ...this.mood[1].look };
    cloudShade.value = 0.16; this.k.fx.floor = -1.4;
    const tone = (l: number, h = 0, s = 0) => `#${new THREE.Color(m.floorColor).offsetHSL(h, s, l).getHexString()}`, W = 3.1, B = R + W;

    // The lawn, with a path of fine gravel all around that was once very neat.
    const lawn = new THREE.CircleGeometry(R - 0.02, 72).rotateX(-Math.PI / 2), ground = cut(surface("grass", { color: tone(-0.05), second: tone(-0.03, -0.035) }));
    const turf = new THREE.Mesh(lawn, ground); turf.receiveShadow = true; turf.userData.free = () => lawn.dispose(); root.add(turf);
    const onPath = (x: number, z: number) => Math.abs(Math.hypot(x, z) - R * 0.64 - 0.35 * Math.sin(Math.atan2(z, x) * 3)) < 0.62;
    const round = Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * 6.283, d = R * 0.64 + 0.35 * Math.sin(a * 3); return [Math.cos(a) * d, Math.sin(a) * d] as const; });
    root.add(strip(round, 1.15, () => 0, cut(surface("sand", { color: "#e2c48e", second: "#cfa870", size: 0.9 })), { closed: true, parts: 120, lift: 0.012 }));
    const short = grass(scatter(Math.round(6200 * part), -R, -R, R, R, (x, z, k) => (Math.hypot(x, z) < R - 0.35 && !onPath(x, z) ? 0.65 + k() * 0.6 : 0), 3), { color: tone(-0.13, 0.01), tip: tone(0.07, -0.02), high: 0.17, wide: 0.026, blades: 7 }); cut(short.material as THREE.Material, 0.1); root.add(short);
    const edge = grass(Array.from({ length: Math.round(420 * Math.min(1, part * 1.6)) }, (_, i) => { const a = i * 2.399, d = R - 0.42 - rnd() * 0.25; return { x: Math.cos(a) * d, z: Math.sin(a) * d, s: 0.7 + rnd() * 0.7 }; }), { color: tone(-0.17), tip: tone(0.08, -0.03), high: 0.3, seed: 4 }); cut(edge.material as THREE.Material, 0.1); root.add(edge);

    // The quay: big stones around the edge, and bricks down to the water.
    const wall = new THREE.CylinderGeometry(R + 0.04, R + 0.16, 1.7, 96, 1, true), quay = new THREE.Mesh(wall, surface("bricks", { color: "#b8a488", size: 0.42, seam: "#6e6255" })); quay.position.y = -0.87; quay.receiveShadow = true; this.quay = quay; this.now = R; rim.value = 1e3; quay.userData.free = () => wall.dispose(); root.add(quay);
    const n = Math.round(R * 5.2), stones = new Herd(bevel((6.283 * R) / n - 0.05, 0.2, 0.52, 0.05), n, solid({ color: "#ffffff", roughness: 0.8 }), false);
    this.stones = stones; this.count = n; for (let i = 0; i < n; i++) stones.tint(i, new THREE.Color("#d9cbb2").offsetHSL((rnd() - 0.5) * 0.03, 0, (rnd() - 0.5) * 0.09)); this.edge(R);
    stones.show(n); stones.mesh.castShadow = false; root.add(stones.mesh);

    // The pond, and the park around it.
    const high = (x: number, z: number) => { const d = Math.hypot(x, z), out = d - B; if (d < R - 1.2) return -9; return -2.1 + 2.05 * smooth(-1.3, 0.5, out + 0.35 * Math.sin(Math.atan2(z, x) * 7)) + smooth(3, 22, out) * (z < 0 ? 3.2 : 1.2) + Math.sin(x * 0.23) * Math.cos(z * 0.19) * 0.5 * smooth(2, 8, out); };
    const pond = water(-B - 1.5, -B - 1.5, B + 1.5, B + 1.5, LEVEL, look, (x, z) => (Math.hypot(x, z) < R ? 1.4 : LEVEL - high(x, z) - 0.02), { parts: light ? 40 : 64, shallow: "#8fc6b0", deep: "#2f7f8c", waves: 0.6 }), wet = pond.material as THREE.ShaderMaterial;
    // There is water under the island too, but nobody may see that through a hole.
    wet.uniforms.rim = rim; wet.fragmentShader = `uniform float rim;\n${wet.fragmentShader.replace("if (d < 0.) discard;", "if (d < 0. || length(w.xz) < min(rim, " + (R + 0.02).toFixed(2) + ") - .12) discard;")}`; root.add(pond);
    root.add(land(-52, -58, 52, 34, high, surface("grass", { color: tone(-0.06, 0.01, -0.03), second: tone(-0.04, -0.05) }), light ? 80 : 120));
    const walk = Array.from({ length: 30 }, (_, i) => { const a = (i / 30) * 6.283, d = B + 3 + 0.5 * Math.sin(a * 4 + 1); return [Math.cos(a) * d, Math.sin(a) * d] as const; });
    root.add(strip(walk, 1.9, high, surface("sand", { color: "#ddbd86", second: "#c8a068", size: 0.9 }), { closed: true, parts: 140, across: 4, lift: 0.05 }), strip([[-0.6, -B - 3], [-1.5, -B - 8], [-6, -B - 14], [-5, -B - 24], [-12, -B - 40]], 1.9, high, surface("sand", { color: "#ddbd86", second: "#c8a068", size: 0.9 }), { across: 4, parts: 60, lift: 0.05 }));
    const bank = (x: number, z: number) => { const d = Math.hypot(x, z); return d > B + 0.3 && Math.abs(d - B - 3) > 1.2; };
    const wild = scatter(Math.round(9000 * part), -26, -26, 26, 17, (x, z, k) => (bank(x, z) ? 0.6 + k() * 0.7 : 0), 5); for (const p of wild) p.y = high(p.x, p.z); root.add(grass(wild, { color: tone(-0.15), tip: tone(0.05, -0.02), high: 0.3, seed: 2 }));
    const reeds = scatter(Math.round(900 * Math.max(part, 0.2)), -B - 1, -B - 1, B + 1, B + 1, (x, z, k) => { const d = Math.hypot(x, z) - B; return d > -0.75 && d < 0.15 && Math.sin(Math.atan2(z, x) * 5 + 1) > 0.15 ? 0.7 + k() * 0.7 : 0; }, 8); for (const p of reeds) p.y = Math.max(LEVEL - 0.15, high(p.x, p.z)); root.add(grass(reeds, { color: "#7a6a34", tip: "#d8c06a", high: 1.05, wide: 0.05, blades: 5, seed: 6 }));
    const spot = (a: number, d: number, size = 1): TreeSpot => { const x = Math.cos(a) * d, z = Math.sin(a) * d; return { x, z, y: high(x, z) - 0.06, size, turn: rnd() * 7 }; };
    const fine = light ? 0.45 : 0.9, ring = (list: [number, number, number][]) => list.map(([a, d, s]) => spot((a * Math.PI) / 180, B + d, s));
    root.add(trees("round", ring([[-128, 5.6, 1.55], [-62, 6.4, 1.6], [-170, 5.6, 1.3], [-14, 7, 1.45], [-100, 14, 1.8], [-36, 13, 1.7], [-150, 13, 1.8], [160, 8, 1.4], [28, 8, 1.3], [-80, 24, 2], [-118, 26, 2.1]]), { dark: "#b0401c", light: "#ffa336", bark: "#6a4634" }, fine, 1));
    root.add(trees("round", ring([[-108, 6.4, 1.35], [-44, 6, 1.35], [-184, 7.4, 1.5], [-2, 5.4, 1.2], [-72, 15, 1.7], [-132, 19, 2], [-22, 18, 1.9], [-55, 25, 2.1]]), { dark: "#8e2320", light: "#f0603a", bark: "#5c4034" }, fine, 2));
    root.add(trees("round", ring([[-84, 8.6, 1.5], [-30, 5.4, 1.25], [-148, 6.2, 1.35], [-160, 17, 1.8], [-48, 18, 1.8], [-92, 19, 1.9], [12, 10, 1.4]]), { dark: "#b57c16", light: "#ffe066", bark: "#7a5a44" }, fine, 3));
    root.add(trees("pine", ring([[-140, 9.5, 1.5], [-52, 10.5, 1.6], [-116, 11, 1.7], [-6, 12, 1.6], [-174, 12, 1.6], [-68, 20, 2], [-104, 22, 2]]), { dark: "#2c5a45", light: "#7a9e58" }, fine));
    root.add(trees("bush", ring([[-134, 1.1, 0.9], [-55, 1.3, 1], [-172, 1, 1.05], [-8, 1.2, 0.95], [172, 1.2, 0.9], [18, 1.1, 0.9], [-118, 5, 1.2], [-70, 5, 1.2], [-20, 5.2, 1.2], [-160, 4.9, 1.1], [150, 1.4, 1], [35, 1.5, 1]]), { dark: "#7d4a1e", light: "#e0a045", dots: "#e23c2c" }, fine));
    root.add(rocks([...ring([[-146, 0, 0.45], [-142, 0.4, 0.3], [-26, 0, 0.5], [-30, 0.5, 0.3], [180, 0.1, 0.4], [4, 0, 0.42]])], "#a89f98", 3, "#8a9448"));
    const bloom = scatter(Math.round(420 * Math.max(0.2, part)), -20, -20, 20, 15, (x, z, k) => (bank(x, z) && Math.sin(x * 0.8) * Math.cos(z * 0.7) > 0.35 ? 0.8 + k() * 0.5 : 0), 9); bloom.forEach((p, i) => { p.y = high(p.x, p.z); p.color = ["#c77dff", "#ff8ac0", "#ffffff", "#ffb03c"][i % 4]; }); root.add(flowers(bloom, 0.34));
    root.add(skyline("forest", look, { near: 58, far: 120, layers: 4, high: 12, foot: -4, color: "#a8642e" }));

    this.park(B, high);
    // What the moles do.
    const shaft = new THREE.CylinderGeometry(1, 0.86, 1, 28, 6, true).translate(0, -0.5, 0), p = shaft.getAttribute("position"), rgb = new Float32Array(p.count * 3), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) { const k = -p.getY(i), a = Math.atan2(p.getZ(i), p.getX(i)); c.set(k < 0.04 ? "#96683e" : Math.sin(k * 26 + a * 2) > 0.5 ? "#9a6a40" : "#7d5232").multiplyScalar(Math.max(0.05, 1 - k * 1.25)); c.toArray(rgb, i * 3); const w = 1 + 0.05 * Math.sin(a * 5 + k * 9) * Math.min(1, k * 8); p.setX(i, p.getX(i) * w); p.setZ(i, p.getZ(i) * w); }
    shaft.setAttribute("color", new THREE.BufferAttribute(rgb, 3));
    this.pit = new Herd(shaft, 14, solid({ vertexColors: true, side: THREE.BackSide, roughness: 1 })); this.pit.mesh.castShadow = false;
    this.bottom = new Herd(G.spot, 14, new THREE.MeshBasicMaterial({ color: "#150c0a" }), false); this.bottom.mesh.castShadow = false;
    const crumbs = new Craft(); for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.283 + rnd() * 0.2, d = 1.03 + rnd() * 0.16, s = 0.07 + rnd() * 0.1; crumbs.ball(["#8a5c38", "#74492c", "#9c6d44"][i % 3], Math.cos(a) * d, 0.01, Math.sin(a) * d, [s * 1.3, s * 0.9, s], [rnd() * 3, rnd() * 3, 0], true); }
    this.soil = new Herd(crumbs.done(0), 14);
    this.cone = new Herd(new Craft().pole("#ff6a26", 0, 0.29, 0, 0.17, 0.5, 0.045).pole("#fff6ea", 0, 0.33, 0, 0.137, 0.12, 0.105).pole("#fff6ea", 0, 0.47, 0, 0.09, 0.07, 0.075).box("#e2561a", 0, 0.03, 0, 0.44, 0.06, 0.44).done(0.2), 42);
    const digger = () => new Craft().ball("#4a3d48", 0, 0, 0, [0.3, 0.42, 0.28]).ball("#5b4c58", 0, 0.12, 0.08, [0.24, 0.24, 0.22]).ball("#ff8fa0", 0, 0.12, 0.33, 0.075).ball("#141016", -0.09, 0.22, 0.25, 0.034).ball("#141016", 0.09, 0.22, 0.25, 0.034).ball("#ffd0c0", -0.27, 0.0, 0.18, [0.1, 0.05, 0.12]).ball("#ffd0c0", 0.27, 0.0, 0.18, [0.1, 0.05, 0.12]).ball("#fff", 0, 0.0, 0.285, [0.05, 0.05, 0.02])
      .ball("#ffc928", 0, 0.32, 0.02, [0.27, 0.19, 0.27]).pole("#ffc928", 0, 0.29, 0.04, 0.34, 0.035, 0.33).box("#fff1b0", 0, 0.42, 0.21, 0.11, 0.1, 0.09, [-0.5, 0, 0]);
    // One with a shovel, one that has a coffee break, and one that is the boss.
    this.mole = [
      digger().pole("#a8683a", -0.36, 0.22, 0.22, 0.025, 0.85, 0.025, [0.1, 0, 0.15]).ball("#aab4c0", -0.43, 0.7, 0.26, [0.13, 0.18, 0.03], [0.1, 0, 0.15]),
      digger().pole("#ffffff", 0.36, 0.1, 0.3, 0.085, 0.16, 0.075).pole("#6a3c22", 0.36, 0.182, 0.3, 0.07, 0.01).line("#ffffff", [[0.44, 0.14, 0.3], [0.5, 0.1, 0.3], [0.44, 0.05, 0.3]], 0.016),
      digger().ball("#4a3d48", 0, -0.12, 0.04, [0.36, 0.34, 0.32]).pole("#141016", -0.09, 0.225, 0.275, 0.065, 0.03, 0.065, [1.45, 0, 0]).pole("#141016", 0.09, 0.225, 0.275, 0.065, 0.03, 0.065, [1.45, 0, 0]).box("#141016", 0, 0.235, 0.28, 0.1, 0.02, 0.02).ball("#fff6ea", 0, -0.03, 0.31, [0.1, 0.035, 0.03]),
    ].map((c) => new Herd(c.done(0.2), 14));
    this.warn = new Herd(G.flat, 14, paint("#ffffff", 0.95), false); this.warn.mesh.castShadow = false; this.warn.mesh.position.y = 0.05;
    root.add(this.pit.mesh, this.bottom.mesh, this.soil.mesh, this.cone.mesh, ...this.mole.map((m) => m.mesh), this.warn.mesh);

    for (const h of [...this.mole, this.soil, this.warn]) h.mesh.castShadow = false;
    // Leaves: on the ground until somebody runs through them, and in the air.
    const one = new THREE.PlaneGeometry(0.2, 0.15, 2, 2).rotateX(-Math.PI / 2), q = one.getAttribute("position"); for (let i = 0; i < q.count; i++) { const x = q.getX(i); q.setY(i, Math.abs(q.getZ(i)) * 0.5 + x * x * 2.5); if (Math.abs(x) > 0.05) q.setZ(i, q.getZ(i) * 0.35); } one.computeVertexNormals();
    const paper = solid({ color: "#ffffff", side: THREE.DoubleSide, roughness: 0.8 }), many = software ? 60 : light ? 220 : 620;
    const lie = Array.from({ length: many }, (_, i) => { const heap = i % 3 === 0, a = rnd() * 6.283, b = Math.round(a * 1.4) / 1.4 + (rnd() - 0.5) * 0.3, d = heap ? R * 0.86 + (rnd() - 0.5) * 1.3 : R * Math.sqrt(rnd()) * 0.97; return { x: Math.cos(heap ? b : a) * d, z: Math.sin(heap ? b : a) * d, s: 0.8 + rnd() * 0.7, turn: rnd() * 7 }; });
    this.leaf = new Litter(one, paper, lie, (x, z) => { if (x * x + z * z > this.now * this.now) return LEVEL; for (let k = 0; k < holes.n; k++) { const h = holes.value[k]; if ((x - h.x) ** 2 + (z - h.y) ** 2 < h.z * h.z) return -30; } return 0; });
    for (let i = 0; i < many; i++) this.leaf.herd.tint(i, LEAVES[i % 6]);
    this.drift = new Herd(one, 36, paper, false); this.drift.mesh.castShadow = false; for (let i = 0; i < 36; i++) this.drift.tint(i, LEAVES[(i * 5) % 6]);
    root.add(this.leaf.herd.mesh, this.drift.mesh);

    this.ducks = new Herd(new Craft().ball("#8a6a50", 0, 0.08, 0, [0.3, 0.16, 0.19]).ball("#f2ede2", 0.05, 0.03, 0, [0.27, 0.12, 0.17]).ball("#8a6a50", -0.28, 0.17, 0, [0.12, 0.07, 0.08], [0, 0, -0.5]).pole("#1f7a4c", 0.24, 0.24, 0, 0.075, 0.2).ball("#1f7a4c", 0.26, 0.36, 0, [0.12, 0.11, 0.1]).pole("#f4f0e6", 0.24, 0.2, 0, 0.082, 0.035).ball("#f5a52a", 0.4, 0.34, 0, [0.09, 0.03, 0.06]).ball("#141016", 0.32, 0.4, 0.07, 0.02).ball("#141016", 0.32, 0.4, -0.07, 0.02).done(0.1), 7);
    this.bird = new Herd(new Craft().ball("#8d93a8", 0, 0.14, 0, [0.19, 0.12, 0.11], [0, 0, 0.2]).ball("#5e6f8e", 0.15, 0.25, 0, 0.075).ball("#6fa58c", 0.12, 0.2, 0, [0.075, 0.05, 0.075]).pole("#e9a23c", 0.24, 0.24, 0, 0.022, 0.08, 0.004, [0, 0, -1.6]).ball("#6c7288", -0.2, 0.12, 0, [0.11, 0.025, 0.06]).ball("#141016", 0.19, 0.27, 0.055, 0.014).ball("#141016", 0.19, 0.27, -0.055, 0.014).done(0.2), 10);
    this.wing = new Herd(new Craft().ball("#b4bacb", 0, 0, 0.13, [0.1, 0.018, 0.17]).ball("#5e6478", -0.02, 0, 0.27, [0.08, 0.014, 0.07]).done(0), 20);
    for (let i = 0; i < 10; i++) { const g = i < 6 ? 0.9 : 2.6, a = g + (rnd() - 0.5) * 0.35, d = R * 0.78 + (rnd() - 0.5) * 1.1, x = Math.cos(a) * d, z = -Math.abs(Math.sin(a) * d) * (i < 6 ? 1 : -1) * 0.8; this.birds.push({ x, z, hx: x, hz: z, y: 0, a: rnd() * 6, fly: 0, k: rnd() * 6 }); }
    for (const h of [this.ducks, this.bird, this.wing]) h.mesh.castShadow = false;
    root.add(this.ducks.mesh, this.bird.mesh, this.wing.mesh, this.pack.obj, (this.own = new Pack(1, this.k.color(this.k.me))).obj, this.ropes.mesh, this.bits.herd.mesh);
    // Dogs on the bank who would love to join.
    for (const [i, a] of [-2.35, -0.72, -1.78].entries()) { const d = new Dog(i + 1, 1.25, i * 3), s = spot(a, B + 1.05); d.obj.position.set(s.x, s.y! + 0.06, s.z); d.obj.rotation.y = -Math.atan2(-s.z, -s.x); d.color = ["#ff6f91", "#5ad1c8", "#ffd23e"][i]; d.mood = "sit"; root.add(d.obj); this.strangers.push({ d, to: 2 + i * 2.7 }); }
    const ring_ = new THREE.Mesh(G.flat, paint("#ffffff", 0.9)), mark = sprite(0.95); mark.material = sign("+2", "#ff9a2e"); ring_.visible = mark.visible = false; root.add(ring_, mark); this.feast = { ring: ring_, mark };
    const flat = (r: number, col: string) => { const g = new THREE.RingGeometry(r, 1, 40).rotateX(-Math.PI / 2), o = new THREE.Mesh(g, paint(col, 0.95)); o.userData.free = () => g.dispose(); o.visible = false; root.add(o); return o as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; };
    const bang = sprite(1.1); bang.material = sign("!", "#ff4a36"); bang.visible = false; root.add(bang); this.cue = { ring: flat(0.86, "#ffffff"), under: flat(0.8, "#ffffff"), mark: bang };
  }

  /** The stones around the edge, wherever that is right now. */
  private edge(r: number): void { const n = this.count, k = r / this.k.state().r; for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; this.stones.set(i, Math.cos(a) * (r - 0.1), -0.03 + ((i * 7) % 5) * 0.005 - (k < 1 ? Math.max(0, Math.sin(i * 12.9 + this.time * 2.3)) * 0.12 : 0), Math.sin(a) * (r - 0.1), Math.PI / 2 - a + Math.sin(i * 5.1) * 0.02, k, 1, 1); } this.stones.show(n); }
  /** The stall with the sausages, benches, lamps, the dog of bronze, and the people. */
  private park(B: number, high: (x: number, z: number) => number): void {
    const root = this.root, on = (deg: number, d: number) => { const a = (deg * Math.PI) / 180, x = Math.cos(a) * (B + d), z = Math.sin(a) * (B + d); return { x, z, y: high(x, z), turn: Math.atan2(-x, -z) }; };
    const c = new Craft(), glow = new Craft(), wood = "#a8683a", red = "#e2473c", cream = "#fff3dc";
    // The stall
    let p = on(-119, 3.9); c.from(p.x, p.y, p.z, p.turn, 1.15); glow.from(p.x, p.y, p.z, p.turn, 1.15);
    c.box("#c8452f", 0, 0.6, 0, 3.4, 1.2, 1.6).box("#fbe9c8", 0, 1.22, 0.1, 3.7, 0.12, 1.95).box("#7a3426", 0, 0.12, 0, 3.5, 0.24, 1.7).box("#8c5a3a", 0, 1.9, -0.7, 3.3, 1.4, 0.12);
    for (let i = 0; i < 5; i++) c.box(cream, -1.36 + i * 0.68, 0.66, 0.81, 0.46, 0.72, 0.05);
    for (const x of [-1.62, 1.62]) for (const z of [-0.7, 0.8]) c.pole(cream, x, 1.9, z, 0.05, 1.5);
    for (let i = 0; i < 10; i++) { const x = -1.89 + i * 0.42, col = i % 2 ? red : cream; c.box(col, x, 2.75, 0.02, 0.42, 0.07, 1.5, [0.32, 0, 0], 0.01).box(col, x, 2.36, 0.83, 0.42, 0.34, 0.05, [0.1, 0, 0], 0.01).box(col, x, 2.73, -0.85, 0.42, 0.07, 0.6, [-0.6, 0, 0], 0.01); }
    // On the roof: a sausage in a bun, so big that you can see it from the other side of the pond.
    c.ball("#f0b060", 0, 3.35, -0.1, [1.5, 0.34, 0.42]).ball("#d8923e", 0, 3.24, 0.1, [1.55, 0.26, 0.44]).ball("#c2452a", 0, 3.52, 0.12, [1.78, 0.24, 0.26]).line("#ffd23e", Array.from({ length: 12 }, (_, i) => [-1.3 + i * 0.236, 3.72 - Math.abs(i - 5.5) * 0.012, 0.2 + (i % 2 ? 0.1 : -0.1)] as const), 0.05, 60);
    // Somebody has to fry them.
    c.ball("#f4f4f6", 0.5, 1.6, -0.2, [0.32, 0.46, 0.26]).ball("#f6c9a0", 0.5, 2.18, -0.18, 0.24).ball("#141016", 0.42, 2.2, 0.04, 0.03).ball("#141016", 0.58, 2.2, 0.04, 0.03).pole("#ffffff", 0.5, 2.46, -0.2, 0.2, 0.22, 0.24).ball("#ffffff", 0.5, 2.6, -0.2, [0.27, 0.14, 0.27]).ball("#7a4a2a", 0.5, 2.1, 0.05, [0.13, 0.035, 0.04]);
    for (let i = 0; i < 6; i++) c.ball("#c2452a", -1.25 + i * 0.2, 1.34, 0.55, [0.07, 0.07, 0.3]); c.pole("#ffd23e", 1.25, 1.42, 0.7, 0.07, 0.24).pole("#e2322c", 1.45, 1.42, 0.7, 0.07, 0.24);
    for (let i = 0; i < 9; i++) glow.ball("#ffd98a", -1.8 + i * 0.45, 2.16 - Math.sin((i / 8) * Math.PI) * 0.14, 0.95, 0.065);
    this.smoke.set(p.x, p.y + 2.8, p.z);
    // A dog that was once very famous.
    p = on(-90, 5.4); c.from(p.x, p.y, p.z, 0, 1.15); c.box("#c9bca8", 0, 0.18, 0, 2.5, 0.36, 2.5, undefined, 0.08).box("#ddd0ba", 0, 0.9, 0, 1.7, 1.2, 1.7, undefined, 0.08).box("#c9bca8", 0, 1.58, 0, 2, 0.2, 2, undefined, 0.06).box("#b98a3a", 0, 0.95, 0.87, 1, 0.4, 0.05);
    const gold = "#c99a42", dim = "#a87a30"; c.ball(gold, 0, 2.5, -0.12, [0.42, 0.66, 0.42], [0.35, 0, 0]).ball(gold, 0, 2.05, -0.38, [0.5, 0.42, 0.44]).ball(gold, 0, 3.2, 0.2, [0.36, 0.34, 0.36]).ball(gold, 0, 3.1, 0.52, [0.2, 0.17, 0.3]).ball(dim, 0, 3.18, 0.8, 0.08).ball(dim, -0.34, 3.16, 0.1, [0.09, 0.32, 0.17], [0, 0, -0.2]).ball(dim, 0.34, 3.16, 0.1, [0.09, 0.32, 0.17], [0, 0, 0.2]).pole(gold, -0.2, 2.02, 0.32, 0.12, 0.75).pole(gold, 0.2, 2.02, 0.32, 0.12, 0.75).ball(gold, -0.2, 1.74, 0.42, [0.14, 0.09, 0.2]).ball(gold, 0.2, 1.74, 0.42, [0.14, 0.09, 0.2]).line(gold, [[0, 1.85, -0.7], [0.3, 1.8, -0.9], [0.65, 1.95, -0.75]], 0.09).pole("#f6e6c0", 0, 2.98, 0.82, 0.07, 0.62, 0.07, [0, 0, Math.PI / 2]).ball("#f6e6c0", -0.34, 3.02, 0.82, 0.1).ball("#f6e6c0", 0.34, 3.02, 0.82, 0.1);
    // Benches and lamps
    for (const [deg, d] of [[-150, 1.75], [-66, 1.75], [-34, 1.75], [164, 1.75], [14, 1.8]] as const) { p = on(deg, d); c.from(p.x, p.y, p.z, p.turn); for (const z of [-0.18, 0, 0.18]) c.box(wood, 0, 0.5, z, 1.9, 0.07, 0.15); for (const y of [0.78, 0.98]) c.box(wood, 0, y, -0.32, 1.9, 0.15, 0.06, [-0.18, 0, 0]); for (const x of [-0.75, 0.75]) c.box("#3f4a46", x, 0.25, 0, 0.09, 0.5, 0.5).box("#3f4a46", x, 0.75, -0.3, 0.09, 0.6, 0.07, [-0.18, 0, 0]); }
    for (const deg of [-162, -132, -104, -76, -48, -20, 176, 2]) { p = on(deg, 1.3); c.from(p.x, p.y, p.z, 0, 1.1); c.pole("#34423e", 0, 0.15, 0, 0.15, 0.3, 0.1).pole("#34423e", 0, 1.35, 0, 0.055, 2.5).pole("#34423e", 0, 2.6, 0, 0.17, 0.09, 0.12).pole("#34423e", 0, 3.06, 0, 0.24, 0.16, 0.04).ball("#34423e", 0, 3.18, 0, 0.05); glow.from(p.x, p.y, p.z, 0, 1.1).ball("#ffe6ae", 0, 2.82, 0, [0.15, 0.2, 0.15]); }
    // Around the pond: a bin, a red fire plug that every dog knows, and a sign.
    p = on(-140, 1.4); c.from(p.x, p.y, p.z, p.turn).pole("#3f7a58", 0, 0.4, 0, 0.26, 0.75, 0.3).pole("#2f5f44", 0, 0.8, 0, 0.32, 0.08);
    p = on(-57, 1.1); c.from(p.x, p.y, p.z, p.turn, 1.2).pole(red, 0, 0.35, 0, 0.17, 0.7).ball(red, 0, 0.72, 0, [0.19, 0.17, 0.19]).pole("#b8302a", 0, 0.06, 0, 0.25, 0.1).pole("#ffd9a0", 0, 0.9, 0, 0.06, 0.08).pole("#ffd9a0", -0.2, 0.5, 0, 0.08, 0.14, 0.08, [0, 0, 1.57]).pole("#ffd9a0", 0.2, 0.5, 0, 0.08, 0.14, 0.08, [0, 0, 1.57]).pole("#ffd9a0", 0, 0.5, 0.2, 0.09, 0.14, 0.09, [1.57, 0, 0]);
    root.add(c.mesh(0.25)); this.bulbs = glow.mesh(0, shine); this.bulbs.castShadow = false; root.add(this.bulbs);
    const sit = [[-151.5, 1.72], [-148.3, 1.72], [-65, 1.72], [-34.5, 1.72]], people = [...[[-126, 2], [-123.5, 2.4], [-113, 2.1], [-110, 2.6], [-97, 2.4], [-84, 2.2], [-81.5, 2.5], [-74, 2.6], [-43, 2.4], [-40.8, 2.1], [-26, 2.3], [-158, 2.2], [-155, 2.6], [-12, 2.5], [170, 2.3], [8, 2.4]].map(([a, d]) => on(a, d)), ...sit.map(([a, d]) => { const q = on(a, d); return { ...q, y: q.y + 0.24 }; })];
    this.crowd = new Crowd(this.k.mobile ? people.filter((_, i) => i % 2 === 0) : people); root.add(this.crowd.obj);
  }
  private smoke = new THREE.Vector3(); private puff = 0;
  override dispose(): void { cloudShade.value = 0; this.k.fx.floor = -1e3; holes.clear(); rim.value = 1e3; }

  override thing(t: Thing): THREE.Object3D {
    const o = new THREE.Group();
    if (t.kind === "sausage" || t.kind === "feast") {
      const big = t.kind === "feast", s = new Craft(), pts = Array.from({ length: 7 }, (_, i) => { const u = i / 6 - 0.5; return [u * 0.74, -Math.cos(u * 2.4) * 0.16 + 0.1, 0] as const; });
      s.line("#c9472c", pts, 0.135, 30, 12).ball("#c9472c", pts[0][0], pts[0][1], 0, 0.135).ball("#c9472c", pts[6][0], pts[6][1], 0, 0.135).ball("#7a2a1a", pts[0][0] - 0.13, pts[0][1] + 0.05, 0, 0.045).ball("#7a2a1a", pts[6][0] + 0.13, pts[6][1] + 0.05, 0, 0.045);
      for (const i of [1, 2, 3, 4, 5]) s.box("#8f2c1a", pts[i][0], pts[i][1] + 0.1, 0, 0.045, 0.09, 0.2, [0, 0.5, 0], 0.02);
      if (big) s.line("#ffd23e", Array.from({ length: 11 }, (_, i) => { const u = i / 10 - 0.5; return [u * 0.7, -Math.cos(u * 2.4) * 0.16 + 0.24, i % 2 ? 0.06 : -0.06] as const; }), 0.028, 50);
      const mesh = s.mesh(0.15); mesh.scale.setScalar(big ? 2.7 : 1.35); mesh.position.y = big ? 0.45 : 0.2; o.add(mesh);
      if (!big) { const ring = new THREE.Mesh(G.flat, paint(t.owner ? this.k.color(t.owner) : "#ffffff", 0.9)); o.add(ring); o.userData.ring = ring; }
      o.userData.s = mesh; return o;
    }
    if (t.kind === "hole") { const n = this.dug++; this.shafts.set(t, { t, mole: 0, up: 0, laugh: this.rnd() * 5, home: n % 3 === 0, who: n % 3 === 0 ? (n / 3) % 3 : n % 3, x: 0, z: 0, tall: 0.85 + this.rnd() * 0.3, got: 0 }); return o; }
    const d = new Dog(t.v, 1.28, this.rnd() * 9); d.color = this.k.color(t.owner); this.dogs.set(t.owner, d);
    let i = 0; const used = new Set(this.rope.values()); while (used.has(i)) i++; this.rope.set(t.owner, i); this.ropes.color(i, d.color);
    d.obj.userData.free = () => { this.dogs.delete(t.owner); this.ropes.hide(i); this.rope.delete(t.owner); }; d.obj.userData.t = t; d.obj.userData.x = t.x; d.obj.userData.y = t.y;
    return d.obj;
  }
  override moveThing(t: Thing, o: THREE.Object3D, dt: number): void {
    const u = o.userData;
    if (t.kind === "sausage") { const fly = t.z > 0.05, wet = Math.hypot(t.x, t.y) > this.now + 0.05; let hole: Shaft | undefined; if (!wet) for (const h of this.shafts.values()) if (h.t.n && Math.hypot(h.t.x - t.x, h.t.y - t.y) < h.t.r) hole = h;
      if (!fly) {
        // On the water it floats, and in a hole a mole holds it up.
        const lie = wet ? LEVEL + 0.02 + Math.sin(this.time * 3 + t.x) * 0.04 : hole ? -0.25 : 0; if (u.lie === undefined) { u.lie = 0; if (wet) { noise("splash", 0.35, 1.5); this.bits.throw(t.x, LEVEL + 0.1, t.y, 12, "#d8f6ff", { speed: 2.4, up: 4.5, size: 0.1, life: 0.6 }); this.k.fx.ring(t.x, t.y, 1, "#ffffff", 0.5, LEVEL + 0.08); } }
        if (hole) { hole.got = 0.15; const l = Math.hypot(t.x - hole.t.x, t.y - hole.t.y), k = Math.min(1, Math.max(0, hole.t.r - 0.45) / Math.max(l, 0.01)); hole.x = (t.x - hole.t.x) * k; hole.z = (t.y - hole.t.y) * k; o.position.x = hole.t.x + hole.x; o.position.z = hole.t.y + hole.z; u.lie = -0.35 + hole.mole * 0.98 * hole.tall; } else u.lie += (lie - u.lie) * Math.min(1, dt * 12);
        o.position.y = u.lie; u.s.rotation.set(0, hole ? Math.sin(this.time * 9) * 0.35 : t.a + this.time * (wet ? 0.3 : 0), hole ? Math.sin(this.time * 9) * 0.2 : 0); u.s.position.y = 0.2 + (wet || hole ? 0 : Math.abs(Math.sin(this.time * 7)) * 0.05); u.ring.visible = !hole; u.ring.position.y = 0.04; u.ring.scale.setScalar(0.7 + Math.sin(this.time * 9) * 0.05); return;
      }
      u.s.rotation.set(fly ? this.time * 13 : 0, this.time * (fly ? 5 : 0.8), 0); u.s.position.y = 0.2 + (fly ? 0 : Math.abs(Math.sin(this.time * 7)) * 0.08); u.ring.visible = !fly; u.ring.position.y = 0.04; u.ring.scale.setScalar(0.7 + Math.sin(this.time * 9) * 0.1); if (fly && Math.random() < dt * 40) this.k.fx.smoke(o.position.x, o.position.y + 0.2, o.position.z, 1, "#fff4e0", { speed: 0.2, up: 0.4, size: 0.25, life: 0.4, alpha: 0.5 }); return; }
    if (t.kind === "feast") {
      const F = this.feast!, k = t.n ? 1 : Math.min(1, 1.15 - t.z / 16), eaten = [...this.k.state().things.values()].some((d) => d.kind === "dog" && d.n === EAT);
      u.s.rotation.set(t.n ? (eaten ? Math.sin(this.time * 38) * 0.12 : 0) : this.time * 4, t.a + (t.n ? 0 : this.time * 2), 0); u.t = t.n ? (u.t ?? 0) + dt : 0; const sq = t.n ? 1 + Math.exp(-u.t * 5) * Math.cos(u.t * 26) * 0.35 : 1.1; u.s.scale.set(2.7 / Math.sqrt(sq), 2.7 * sq, 2.7 / Math.sqrt(sq)); if (t.n && t.v < 1.5) u.s.visible = Math.sin(this.time * 24) > -0.4;
      F.ring.visible = true; F.ring.position.set(t.x, 0.05, t.y); F.ring.scale.setScalar(t.n ? 1.25 + Math.sin(this.time * 6) * 0.08 : 2.6 - 1.4 * k); F.mark.visible = !!t.n && this.k.state().phase === "playing"; F.mark.position.set(t.x, 2.7 + Math.sin(this.time * 4) * 0.12, t.y);
      this.fed = 0.1; if (t.n && Math.random() < dt * 5) this.k.fx.smoke(t.x + (Math.random() - 0.5) * 1.4, 0.9, t.y, 1, "#fff8ec", { speed: 0.1, up: 1.1, size: 0.4, life: 1.1, alpha: 0.4 });
      return;
    }
    if (t.kind !== "dog") return;
    const d = this.dogs.get(t.owner), a = this.k.actor(t.owner), p = this.k.state().players.get(t.owner); if (!d) return;
    const up = !!p?.alive && !!p.inGame; o.visible = !!p?.inGame;
    // Whoever fell in leaves a dog behind that does not understand it at all.
    if (!up) { this.ropes.hide(this.rope.get(t.owner)!); u.wet = 1.4; d.mood = "sit"; d.speed = 0; const at = u.lost ?? { x: 0, y: 0 }; u.turn = -Math.atan2(at.y - t.y, at.x - t.x); o.rotation.y = u.turn; return; }
    if (p) u.lost = { x: p.x, y: p.y };
    const v = Math.hypot(o.position.x - u.x, o.position.z - u.y) / Math.max(dt, 1e-3); u.x = o.position.x; u.y = o.position.z; d.speed += (Math.min(9, v) - d.speed) * Math.min(1, dt * 12);
    u.turn ??= -t.a; u.turn += Math.atan2(Math.sin(-t.a - u.turn), Math.cos(-t.a - u.turn)) * Math.min(1, dt * 14); o.rotation.y = u.turn;
    u.wet = Math.max(0, (u.wet ?? 0) - dt);
    const lazy = Math.sin(this.time * 0.5 + (t.v + 1) * 2.7 + o.id) ; d.mood = t.z > 0.02 ? "leap" : t.n === EAT ? "eat" : t.n === PULL ? "pull" : t.n === ALERT ? "alert" : t.n === GOOD ? "good" : t.target ? "want" : u.wet > 0 ? "shake" : d.speed > 1.2 ? "calm" : lazy > 0.25 ? "sniff" : lazy < -0.7 ? "sit" : "calm";
    if (d.mood === "shake" && Math.random() < dt * 40) this.bits.throw(o.position.x, 0.7, o.position.z, 1, "#a8e4ff", { speed: 3, up: 3, size: 0.07, life: 0.4 });
    if (d.mood === "pull" && Math.random() < dt * 26) this.bits.throw(o.position.x - Math.cos(t.a) * 0.6, 0.08, o.position.z - Math.sin(t.a) * 0.6, 1, Math.random() < 0.5 ? "#8a5c38" : "#a8b04a", { speed: 4, up: 2.6, size: 0.09, life: 0.45 });
    if (d.mood === "eat" && Math.random() < dt * 16) this.bits.throw(o.position.x + Math.cos(t.a) * 0.7, 0.3, o.position.z + Math.sin(t.a) * 0.7, 1, "#d8543a", { speed: 2, up: 3, size: 0.07, life: 0.4 });
    if (!a) return;
    feet.add(o.position.x, 0, o.position.z, 0.6);
  }
  private fed = 0;

  override player(a: Actor, p: Player, pose: HeroPose, dt: number): void {
    const dog = this.dogs.get(a.id), dug = p.tag === DUG && p.stun <= 0, pull = Math.hypot(p.vx, p.vy), F = this.k.fx;
    pose.arms = undefined; a.own.dug = dug; if (!this.limbs.has(a.id)) this.limbs.set(a.id, new Limbs(a.hero));
    // Names only where they help: not in a crowd, unless it is about you.
    if (a.id !== this.k.me) { let crowd = false; for (const q of this.k.state().players.values()) if (q !== p && q.alive && q.inGame && Math.hypot(q.x - p.x, q.y - p.y) < 1.9) { crowd = true; break; } const lure = dog && this.thrower(dog.obj.userData.t) === this.k.me; a.own.head = crowd && !lure && this.k.state().phase === "playing" ? [900, -800] : undefined; }
    if (dog) {
      const to = Math.atan2(dog.obj.position.z - a.y, dog.obj.position.x - a.x), t = dog.obj.userData.t as Thing | undefined;
      if (dug) { pose.body = "stand"; pose.aim = t?.n ? to : pose.aim; pose.lean = -0.55; pose.speed = 0; if (Math.random() < dt * (t?.n ? 34 : 8)) this.bits.throw(a.x + Math.cos(to) * 0.35, 0.08, a.y + Math.sin(to) * 0.35, 1, Math.random() < 0.6 ? "#8a5c38" : "#b9c456", { speed: 3.4, up: 3, size: 0.09, life: 0.5 }); }
      else { if (pull > 3) { const along = Math.cos(to - a.aim); pose.lean = along * 0.55; if (Math.random() < dt * 24) this.bits.throw(a.x, 0.1, a.y, 1, LEAVES[Math.floor(Math.random() * 6)], { speed: 2.4, up: 3, size: 0.1, life: 0.6 }); } }
      if (p.stun > 0) { pose.lean = 1.35 * Math.min(1, p.stun * 4); pose.arms = undefined; }
      this.leads.push(a.id);
    }
  }
  private leads: string[] = []; private dug = 0; private hand = new THREE.Vector3(); private neck = new THREE.Vector3();
  /** Whose sausage a dog is after. */
  private thrower(t?: Thing): string { return t?.target ? this.k.state().things.get(t.target)?.owner ?? "" : ""; }

  override update(dt: number): void {
    super.update(dt);
    const s = this.k.state(), t = this.time, R = s.r, F = this.k.fx;
    // Dogs, and what they are tied to.
    this.pack.begin(); this.own.begin();
    for (const w of this.strangers) { if ((w.to -= dt) < 0) { w.to = 5 + Math.random() * 7; w.d.woof(); noise("woof", 0.12, 0.8 + w.d.kind * 0.12); } w.d.update(t, dt); this.pack.draw(w.d); }
    for (const [id, d] of this.dogs) if (d.obj.visible && this.k.actor(id)) { d.update(t, dt); (id === this.k.me ? this.own : this.pack).draw(d); }
    this.pack.end(); this.own.end();
    for (const [id, l] of this.limbs) { if (!this.k.actor(id)) { this.limbs.delete(id); continue; } l.fresh(); }
    for (const id of this.leads) {
      const i = this.rope.get(id), d = this.dogs.get(id), a = this.k.actor(id), l = this.limbs.get(id), p = s.players.get(id); if (i === undefined || !d || !a || !l || !p) continue;
      const by = this.thrower(d.obj.userData.t), tight = d.mood === "pull" || d.mood === "leap" || d.mood === "alert", own = a.own;
      // The arm on the side of the dog reaches for it, and both of them when it pulls.
      const dx = d.ring.x - a.x, dz = d.ring.z - a.y, rel = Math.atan2(dz, dx) - (own.face ?? a.aim), side = -Math.sin(rel), front = Math.cos(rel), low = tight || own.dug ? -0.12 : -0.5;
      if (Math.abs(side) > 0.3 || !own.arm) own.arm = side > 0 ? 1 : -1;
      const both = own.dug || (tight && front > 0.5), down = p.stun > 0;
      for (const e of [1, -1] as const) { const k = `arm${e}`, want = down ? 0 : e === own.arm || both ? 1 : 0; own[k] = (own[k] ?? 0) + (want - (own[k] ?? 0)) * Math.min(1, dt * 12); if (own[k] > 0.02) l.arm(e, [e * side - 0.05, low - 0.1, front], [e * side - (both ? 0.35 : 0.05), low + 0.1, front], own[k]); }
      if (own.dug) { const w = Math.sin(t * 24) * 0.05; for (const e of [1, -1] as const) l.leg(e, [0.3, -0.72, 0.75 + w], [0.12, -0.9, 0.35]); l.nod("head", 0.3); }
      // From the glove to the collar, and not further.
      const hand = a.hero.obj.getObjectByName(own.arm > 0 ? "handslotl" : "handslotr") ?? a.hero.obj; hand.updateWorldMatrix(true, false); this.hand.setFromMatrixPosition(hand.matrixWorld);
      const far = Math.hypot(this.hand.x - d.ring.x, this.hand.z - d.ring.z) || 1, k = Math.min(far * 0.4, d.neck) / far; this.neck.set(d.ring.x + (this.hand.x - d.ring.x) * k, d.ring.y + 0.03, d.ring.z + (this.hand.z - d.ring.z) * k);
      // While it pulls, the lead has the colour of whoever threw the sausage.
      const col = tight ? `#${this.tone.set(by ? this.k.color(by) : d.color).lerp(WHITE, 0.25).getHexString()}` : d.color; if (d.obj.userData.lead !== col) { d.obj.userData.lead = col; this.ropes.color(i, col); }
      const l3 = this.hand.distanceTo(this.neck); if (l3 > 6.5) { this.ropes.hide(i); continue; }
      this.ropes.hang(i, this.hand, this.neck, tight ? l3 * 1.004 : Math.max(l3 * 1.02, 2), dt, 0.05, tight ? 0.022 : 0);
    }
    this.leads.length = 0; this.bits.update(dt); this.shore(dt); this.hint();
    // Holes: first a heap that moves, then a hole with a mole in it.
    holes.clear(); let i = 0, cones = 0, w = 0; const moles = this.moles; moles.fill(0);
    for (const [th, h] of this.shafts) {
      if (s.things.size && ![...s.things.values()].includes(th)) { this.shafts.delete(th); continue; }
      if (i >= 14) break;
      const open = !!th.n; h.up = open ? Math.min(1, h.up + dt * 5) : 0;
      const r = open ? th.r * (0.4 + 0.6 * h.up) : 0.001, x = th.x, z = th.y, grow = open ? 1 : Math.max(0.15, 1 - th.v / this.k.content().walkies.main.dig);
      if (open) holes.add(x, z, r);
      this.pit.set(i, x, canCut ? 0.03 : -9, z, th.a, r, 3.2, r); this.bottom.set(i, x, canCut ? -3.1 : 0.04, z, 0, r, 1, r);
      const wob = open ? 1 : grow * 0.55 * (1 + Math.sin(t * 30) * 0.06); this.soil.set(i, x, 0, z, th.a, open ? r : th.r * wob, open ? 1 : 1 + grow, open ? r : th.r * wob);
      if (!open) { this.warn.set(w, x, 0, z, 0, th.r * (1 + Math.sin(t * 12) * 0.03)); this.warn.tint(w++, Math.sin(t * 16) > 0 ? "#ff4a36" : "#ffffff"); if (Math.random() < dt * (10 + grow * 30)) this.bits.throw(x + (Math.random() - 0.5) * th.r * 1.2, 0.1, z + (Math.random() - 0.5) * th.r * 1.2, 1, Math.random() < 0.7 ? "#8a5c38" : "#a8b04a", { speed: 1.6, up: 4.5, size: 0.12, life: 0.6 }); }
      else for (const k of [0, 1, 2]) { const a = th.a + k * 2.1, d = r + 0.3; this.cone.set(cones++, x + Math.cos(a) * d, (1 - h.up) * 2, z + Math.sin(a) * d, a, 0.9, 0.9, 0.9, Math.sin(a * 5) * 0.07, 0); }
      // Only some holes have a mole that lives there. It looks around now and then, and any mole comes for a sausage, or to laugh about who fell in.
      h.laugh -= dt; h.got -= dt; const show = !open ? grow * 0.9 : h.got > 0 ? 1.15 : h.laugh < 0 ? Math.max(0, Math.sin(Math.min(1, -h.laugh / 2.2) * Math.PI)) : 0; if (h.laugh < -2.2) h.laugh = h.home ? 3 + this.rnd() * 7 : 1e9;
      h.mole += (Math.min(1, show * 2.4) - h.mole) * Math.min(1, dt * 12); if (h.got <= 0) { h.x *= Math.max(0, 1 - dt * 3); h.z *= Math.max(0, 1 - dt * 3); }
      const M = this.mole[h.who], m = moles[h.who]++; M.set(m, x + h.x, (open ? -2.7 + h.mole * (1.55 + 0.95 * h.tall) : -0.75 + h.mole * 0.95) + Math.abs(Math.sin(t * (h.got > 0 ? 9 : 13))) * 0.06 * h.mole, z + h.z, Math.sin(t * 2 + th.a) * 0.5, 1.15);
      i++;
    }
    this.pit.show(i); this.bottom.show(i); this.soil.show(i); this.mole.forEach((m, k) => m.show(moles[k])); this.cone.show(cones); this.warn.show(w);
    if (this.feast && (this.fed -= dt) <= 0) this.feast.ring.visible = this.feast.mark.visible = false;
    this.leaves(dt, R); this.animals(dt, R); this.crowd.update(t, dt);
    if ((this.puff -= dt) < 0) { this.puff = 0.35; F.smoke(this.smoke.x + 1, this.smoke.y, this.smoke.z, 1, "#fff6e8", { speed: 0.2, up: 1.1, size: 0.6, life: 2, alpha: 0.4 }); }
  }
  /** At the end the edge comes closer, stone by stone. */
  private shore(dt: number): void {
    const s = this.k.state(), R = s.r, to = s.clock > 0 ? Math.min(R, s.clock) : R; if (Math.abs(to - this.now) > 1.5) this.now = to; this.now += (to - this.now) * Math.min(1, dt * 8);
    const k = this.now / R; rim.value = k > 0.999 ? 1e3 : this.now - 0.02; this.quay.scale.set(k, 1, k); if (k < 0.999 || this.stonesAt !== 1) { this.stonesAt = k < 0.999 ? k : 1; this.edge(this.now); }
    if (s.beat && s.phase === "playing" && (this.crumble -= dt) < 0) { this.crumble = 0.13; const a = Math.random() * 6.283, x = Math.cos(a) * (this.now + 0.1), z = Math.sin(a) * (this.now + 0.1); this.bits.throw(x, 0, z, 3, Math.random() < 0.5 ? "#d9cbb2" : "#8a5c38", { speed: 1.2, up: 2.5, size: 0.2, life: 0.8 }); this.k.fx.dust(x, z, 1, { color: "#d8c49a" }); if (Math.random() < 0.4) { this.k.fx.ring(x, z, 0.9, "#ffffff", 0.5, LEVEL + 0.06); noise("splash", 0.1, 1.5); } }
  }
  private stonesAt = 1; private moles = [0, 0, 0];
  /** Mark the throw before it leaves your hand. Once a dog takes the bait, show the chase. */
  private hint(): void {
    const s = this.k.state(), c = this.cue, d = this.dogs.get(this.k.me), p = s.players.get(this.k.me), a = this.k.actor(this.k.me);
    const t = d?.obj.userData.t as Thing | undefined;
    c.under.visible = c.ring.visible = c.mark.visible = false;
    if (!d || !a || !t || !p?.alive || s.phase !== "playing") return;
    const o = d.obj.position, W = this.k.content().walkies.main, marks = this.k.marks, mine = this.k.color(this.k.me);
    c.under.position.set(o.x, 0.04, o.z); c.under.scale.setScalar(0.72); c.under.material.color.set(mine); c.under.material.opacity = 0.7; c.under.visible = o.y < 0.15;
    if (s.beat) {
      // Draw the part of the crumbling rim that is about to catch up with you.
      const distance = this.now - Math.hypot(a.x, a.y);
      if (distance < 2) {
        const angle = Math.atan2(a.y, a.x), r = Math.max(0.5, this.now - 0.3), danger = smooth(2, 0.4, distance);
        for (let i = -3; i <= 3; i++) {
          const arc = angle + i * 0.7 / r;
          marks.line(Math.cos(arc) * r, Math.sin(arc) * r, Math.cos(arc) * (r - 0.8), Math.sin(arc) * (r - 0.8), "#ff5330", { y: 0.15, width: 0.18, urgent: danger, alpha: danger });
        }
      }
    }
    if (p.stun <= 0 && p.dashCd < 0.4) {
      const dx = Math.cos(a.aim), dz = Math.sin(a.aim), x = a.x + dx * W.far, z = a.y + dz * W.far;
      const alpha = smooth(0.4, 0, p.dashCd);
      marks.line(a.x + dx * 0.75, a.y + dz * 0.75, x, z, "#fff8d0", { width: 0.12, alpha: alpha * 0.72 });
      marks.spot(x, z, 0.5, mine, 0.5, { width: 0.14, alpha });
    }
    for (const [id, dog] of this.dogs) {
      const q = dog.obj.userData.t as Thing, bait = q.target && s.things.get(q.target);
      if (!bait || (id !== this.k.me && bait.owner !== this.k.me)) continue;
      const at = dog.obj.position;
      marks.line(at.x, at.z, bait.x, bait.y, id === this.k.me ? "#ff7039" : mine, { width: 0.17, urgent: q.n === PULL ? 0.65 : 0 });
    }
    // Read the same deadline as the dog. A late bark or a slow frame must not restart the ring.
    const left = t.r - s.timer;
    if (!t.target || (t.n !== ALERT && t.n !== PULL) || left < -W.catch) return;
    const ready = Math.abs(left) < W.catch;
    c.mark.visible = true; c.mark.position.set(o.x, 2.2 + Math.max(0, left - W.warn + 0.15) * 3, o.z);
    c.mark.scale.setScalar(ready ? 1.4 : 1.1);
    c.ring.visible = true; c.ring.position.set(o.x, 0.07, o.z); c.ring.scale.setScalar(0.8 + Math.max(0, left) * 4.2);
    c.ring.material.color.set(ready ? "#7dff8a" : "#ffffff");
  }
  /** Whoever runs through the leaves takes them along. */
  private leaves(dt: number, R: number): void {
    for (const [id, p] of this.k.state().players) { const a = this.k.actor(id); if (a && p.alive && a.speed > 2.5) this.leaf.blow(a.x, a.y, Math.cos(a.aim) * a.speed, Math.sin(a.aim) * a.speed); }
    this.leaf.update(this.time, dt);
    for (let i = 0; i < 36; i++) { const k = i * 1.7, T = (this.time * 0.09 + i * 0.137) % 1, x = ((k * 7.3) % (R * 3.4)) - R * 1.7 + T * 5 + Math.sin(this.time * 1.3 + k) * 0.6, z = ((k * 11.9) % (R * 2.8)) - R * 1.6 + Math.cos(this.time * 0.9 + k) * 0.5; this.drift.set(i, x, 7.5 * (1 - T) - 0.6, z, this.time * 1.5 + k, 1.25, 1.25, 1.25, Math.sin(this.time * 2.1 + k) * 1.1, Math.cos(this.time * 1.7 + k) * 0.8); }
    this.drift.show(36);
  }
  private animals(dt: number, R: number): void {
    const t = this.time, s = this.k.state();
    for (let i = 0; i < 7; i++) { const small = i % 4 !== 0, lead = i - (i % 4), a = t * 0.07 + lead * 1.9 - (i % 4) * 0.075, d = R + 1.6 + Math.sin(t * 0.3 + lead) * 0.45 + (i % 2) * 0.12; this.ducks.set(i, Math.cos(a) * d, LEVEL + 0.03 + Math.sin(t * 2 + i) * 0.025, Math.sin(a) * d, -a - Math.PI / 2 + Math.sin(t + i) * 0.1, small ? 0.75 : 1.25); }
    this.ducks.show(7);
    this.birds.forEach((b, i) => {
      if (b.fly <= 0) {
        // Pecking, until somebody comes, or the ground goes away.
        if (!this.solid(b.x, b.z, 0.4)) { b.fly = 0.001; b.a = Math.atan2(b.z, b.x); }
        for (const p of s.players.values()) if (p.alive && p.inGame && Math.hypot(p.x - b.x, p.y - b.z) < 1.9) { b.fly = 0.001; b.a = Math.atan2(b.z - p.y, b.x - p.x) + (Math.random() - 0.5); if (this.coo < t) { this.coo = t + 0.8; noise("flap", 0.25, 2.2); } }
        const k = Math.sin(t * 0.9 + b.k); if (k > 0.2) { b.x += Math.cos(b.a) * dt * 0.35; b.z += Math.sin(b.a) * dt * 0.35; if (Math.hypot(b.x - b.hx, b.z - b.hz) > 1) b.a = Math.atan2(b.hz - b.z, b.hx - b.x) + 0.4; }
        this.bird.set(i, b.x, Math.max(0, k > 0.2 ? Math.sin(t * 16 + b.k) * 0.03 : 0), b.z, -b.a, 1.25, 1.25, 1.25, 0, k < 0.2 ? -0.5 * Math.max(0, Math.sin(t * 7 + b.k)) : 0);
        for (const w of [0, 1]) this.wing.set(i * 2 + w, b.x, 0.2, b.z, -b.a + (w ? Math.PI : 0), 1.1, 1.1, 0.6, 1.2, 0);
      } else {
        b.fly += dt; const back = b.fly > 9, u = back ? 1 - (b.fly - 9) / 2 : Math.min(1, b.fly / 2.2);
        if (back && b.fly < 9 + dt * 1.5) { let ok = this.solid(b.hx, b.hz, 1); for (let q = 0; q < 6 && !ok; q++) { const a = Math.random() * 6.283, d = this.now * (0.4 + Math.random() * 0.4); b.hx = Math.cos(a) * d; b.hz = Math.sin(a) * d; ok = this.solid(b.hx, b.hz, 1); } if (!ok || s.beat) { b.fly = 3; b.y = 40; this.bird.set(i, 0, -50, 0); for (const w of [0, 1]) this.wing.set(i * 2 + w, 0, -50, 0); return; } b.x = b.hx + 12; b.z = b.hz - 14; b.y = 8; }
        if (back) { b.x += (b.hx - b.x) * Math.min(1, dt * 1.9); b.z += (b.hz - b.z) * Math.min(1, dt * 1.9); b.y += (0 - b.y) * Math.min(1, dt * 1.9); b.a = Math.atan2(b.hz - b.z, b.hx - b.x); if (b.fly > 12) { b.fly = 0; b.y = 0; } } else { b.x += Math.cos(b.a) * dt * 7; b.z += Math.sin(b.a) * dt * 7; b.y = u * 9; }
        const f = Math.sin(t * 34 + b.k) * 0.9 + 0.2; this.bird.set(i, b.x, b.y, b.z, -b.a, 1.25, 1.25, 1.25, 0, 0.25);
        for (const w of [0, 1]) this.wing.set(i * 2 + w, b.x, b.y + 0.24, b.z, -b.a + (w ? Math.PI : 0), 1.25, 1.25, 1.25, -f, 0);
      }
    });
    this.bird.show(this.birds.length); this.wing.show(this.birds.length * 2);
  }
  /** Is there ground here, with this much room around it? */
  private solid(x: number, z: number, room: number): boolean { if (Math.hypot(x, z) > this.now - room) return false; for (const t of this.shafts.keys()) if (Math.hypot(t.x - x, t.y - z) < t.r + room) return false; return true; }
  private coo = 0;

  override event(f: Fx): boolean {
    const F = this.k.fx;
    if (f.k === "hit") {
      // Where they touch, small, and never more than two.
      const a = this.k.actor(f.id); if (a) { a.flash = Math.min(1, f.power * 0.4); if (f.power > 1.4) a.hero.act("hit"); } const i = this.time - this.stars[0] > 0.25 ? 0 : this.time - this.stars[1] > 0.25 ? 1 : -1; if (i >= 0) { this.stars[i] = this.time; F.star(f.x, 0.85, f.y, 0.4, "#fff0b0", 0.2); } play("wall", this.k.near(f.x, f.y) * 0.3, 1.2); return true;
    }
    if (f.k === "out") { this.crowd.joy = 1.4; noise("ooh", 0.35, 1); const c = this.k.color(f.id), own = f.id === this.k.me; this.bits.throw(f.x, 0.7, f.y, 9, c, { speed: 4, up: 5, size: 0.11, life: 0.7 }); F.ring(f.x, f.y, 2, c, 0.4); play("fall", own ? 1 : this.k.near(f.x, f.y) * 0.7); if (f.by === this.k.me) play("ko"); return true; }
    if (f.k === "back") { this.bits.throw(f.x, 0.4, f.y, 8, "#ffffff", { speed: 3, up: 3, size: 0.09, life: 0.5 }); F.ring(f.x, f.y, 1.6, "#ffffff", 0.35); play("wall", f.id === this.k.me ? 1 : this.k.near(f.x, f.y) * 0.4); return true; }
    if (f.k !== "do") return false;
    const mine = f.id === this.k.me, near = mine ? 1 : this.k.near(f.x, f.y) * 0.4;
    if (f.what === "throw") { play("throw", near); this.k.actor(f.id)?.hero.act("throw"); }
    if (f.what === "bark") { const d = this.dogs.get(f.id); d?.woof(); noise("woof", near * 0.9, 1.25 - (d?.kind === 1 ? 0.35 : d?.kind === 0 ? 0 : -0.15)); if (mine) { F.shake(0.12); buzz(30); } }
    if (f.what === "bonk") { noise("boing", near * 0.6 + 0.15, 1.5); if (f.id) { const a = this.k.actor(f.id); a?.hero.act("hit"); F.star(f.x, f.n / 10, f.y, 0.4); } }
    if (f.what === "leap") { noise("whoosh", near * 0.5, 1.3); F.dust(f.x, f.y, 4, { color: "#c8a878" }); }
    if (f.what === "good") { noise("skid", near * 0.8, 1); noise("coin", mine ? 0.8 : 0.15, 1.2); F.ring(f.x, f.y, 1.5, "#7dff8a", 0.35); F.dust(f.x, f.y, 5, { color: "#c8a878" }); if (mine) F.shake(0.15); }
    if (f.what === "final") { noise("bell", 0.8); sound("whoom", 0.7); noise("ooh", 0.5); F.shake(0.8); buzz(120); }
    if (f.what === "dig") { noise("skid", near * 0.7, 0.8); F.dust(f.x, f.y, 3, { color: "#c8a878" }); }
    if (f.what === "hole") { noise("thud", 0.6, 1.3); sound("plop", 0.4, 0.7); this.bits.throw(f.x, 0.2, f.y, 26, "#8a5c38", { speed: 5, up: 8, size: 0.2, life: 0.9 }); this.bits.throw(f.x, 0.2, f.y, 12, "#a8b04a", { speed: 4, up: 7, size: 0.15, life: 0.9 }); F.dust(f.x, f.y, 6, { color: "#d8b88a", size: 0.8 }); F.shake(0.2 * this.k.near(f.x, f.y)); for (const [t, h] of this.shafts) if (Math.hypot(t.x - f.x, t.y - f.y) < 0.2) h.laugh = -0.4; noise("squeak", 0.4); }
    if (f.what === "fell") { for (const [t, h] of this.shafts) if (Math.hypot(t.x - f.x, t.y - f.y) < t.r + 0.4) { h.laugh = -0.05; } setTimeout(() => sound("haha", near * 0.8, 1.5), 350); }
    if (f.what === "splash") { const d = Math.hypot(f.x, f.y) || 1, x = (f.x / d) * (this.now + 1), z = (f.y / d) * (this.now + 1); setTimeout(() => { if (!this.root.parent) return; noise("splash", 0.4 + near * 0.6); this.bits.throw(x, LEVEL + 0.1, z, 34, "#d8f6ff", { speed: 4, up: 9, size: 0.13, life: 0.9 }); this.bits.throw(x, LEVEL + 0.1, z, 16, "#7fd0e0", { speed: 2.4, up: 11, size: 0.17, life: 1 }); F.ring(x, z, 2.2, "#ffffff", 0.7, LEVEL + 0.08); F.ring(x, z, 1.3, "#ffffff", 0.5, LEVEL + 0.08); }, 260); }
    if (f.what === "trip") { this.k.actor(f.id)?.hero.act("hit"); noise("boing", near * 0.8, 1.3); F.star(f.x, 0.6, f.y, 0.5); F.dust(f.x, f.y, 5, { color: "#e6d0a0" }); if (mine) { F.shake(0.3); buzz(60); } }
    if (f.what === "feast") { sound("whistle", 0.5, 1.2); noise("bell", 0.5); }
    if (f.what === "feastland") { noise("thud", 0.8, 0.9); F.dust(f.x, f.y, 10, { color: "#e6d0a0", size: 0.9, speed: 4 }); F.ring(f.x, f.y, 3, "#fff2cc", 0.45); F.shake(0.3); for (const d of this.dogs.values()) d.woof(); noise("woof", 0.6, 1.1); noise("woof", 0.5, 0.8); this.leaf.blow(f.x, f.y, 0, 0, 2.6, 1.6); }
    if (f.what === "feasteaten") { noise("bite", 0.9); noise("cheer", 0.5); noise("coin", mine ? 1 : 0.4); this.crowd.joy = 1.8; F.confetti(f.x, 0.5, f.y, 26, { up: 7, speed: 3, colors: ["#ff5a6e", "#ffd23e", "#ffffff"] }); F.ring(f.x, f.y, 2.2, "#ffd23e", 0.4); }
    return true;
  }
  /** Lower than usual, so that you see the park behind the pond. */
  override camera(at: Place, self: Player | undefined, overview: boolean): Shot | null {
    const wide = innerWidth / innerHeight, s = this.k.state(), W = s.phase === "results" ? [...s.players.values()].find((p) => p.place === 1 && p.alive) : undefined; if (W) { const k = wide < 1 ? 1.9 : 1.35; return { from: [W.x * 0.9 + 0.6, 4 * k, W.y + 6.4 * k], to: [W.x, 0.7, W.y] }; } if (overview) return null; const R = Math.max(3.6, this.now || s.r); if (wide < 1.2) {
      // Keep the dog and the landing spot close enough to read, even with twelve players.
      const height = Math.min(42, Math.max(16, 1.35 * R / Math.max(0.4, wide) + 3));
      const follow = Math.max(0.12, 1 - height * wide * 0.15 / R);
      return { x: at.x * follow, y: at.y * 0.55 + 1, height, tilt: 0.63 };
    }
    const a = Math.atan(1.12), d = Math.max((R * Math.cos(a)) / 0.325 + R * Math.sin(a), (R + 0.9) / (0.364 * Math.min(1.78, wide)) + R * 0.2);
    const by = !self || !self.alive ? 0.12 : s.beat ? 0.3 : 0.54;
    return { x: at.x * by, y: at.y * Math.max(by, at.y > 0 ? 0.7 : 0.46), height: Math.max(12, (d / 1.05) * (self?.alive && !s.beat ? 0.65 : 0.72)), tilt: 1.12 };
  }
  override haunt(): [string, string] { return ["Crumb", "Lure the dogs"]; }
  override buttons(): [string, string] { return ["Sausage", "Hold tight"]; }
  override how(): [string, string] { return ["Throw a sausage. Your own dog ignores it", "Hold to dig in your heels"]; }
  override ready(p: Player, b: 0 | 1): number { return b ? p.meter : 1 - p.dashCd / this.k.content().walkies.main.pause; }
  override score(p: Player): string { return String(Math.round(p.score)); }
  override status(p?: Player): string {
    const s = this.k.state(), W = this.k.content().walkies.main;
    if (s.phase !== "playing") return "";
    let dog = 0, feast = false; for (const t of s.things.values()) { if (t.kind === "dog" && t.owner === this.k.me) dog = t.n; if (t.kind === "feast") feast = true; }
    if (p?.alive && p.tag !== DUG && (dog === ALERT || dog === PULL)) {
      if (this.cue.ring.visible) return "Hold on green!";
      if (dog === PULL) return "Pull back or hold tight!";
    }
    if (s.beat && p?.alive && this.now - Math.hypot(p.x, p.y) < 1.4) return "Move inland!";
    if (s.beat) return s.timer < W.final + 3.5 ? "Nobody comes back now!" : p?.alive ? "Every fall is a point for you" : "";
    return feast ? `The big sausage: ${W.feastWorth} points!` : p?.alive && s.timer < 6 ? "Lure a dog across a hole" : W.final - s.timer < 5 ? "Almost the final!" : "";
  }
}
