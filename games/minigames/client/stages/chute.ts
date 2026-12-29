import * as THREE from "three";
import { play } from "../../../../core/client/audio.ts";
import { software, solid } from "../../../../core/client/device.ts";
import { buzz } from "../shake.ts";
import type { Mood } from "../../../../core/client/film.ts";
import { LOOKS } from "../../../../core/client/light.ts";
import { dice } from "../../../../core/client/nature.ts";
import type { StudioOptions } from "../../../../core/client/studio.ts";
import { CART, CLOUDS, CRASHED, FALLING, FAST, GOLD, HOLDING, kindOf, HOP, LANDED, OPEN, SMALL, WAITING, WIND, openingHeight, windOf } from "../../rules/chute.ts";
import type { Fx, Player, Thing } from "../../schema.ts";
import { Hero, type HeroPose } from "../hero.ts";
import { mat, paint, put, G } from "../shapes.ts";
import { model } from "../models.ts";
import { sound } from "../sounds.ts";
import { Stage, type Actor, type Place, type Shot } from "../stage.ts";
import { Country } from "./country.ts";
import { Bits, Clouds, Craft, Herd, noise, shine } from "./craft.ts";
import { Limbs } from "./limbs.ts";

const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Seconds after the green light in which the plane still waits, and how many it takes to get from the edge to where you really are. */
const LEAVE = 0.5, DIVE = 0.95, EDGE = 3.72, DEPARTED = 3.6;
/** The floor of the plane, and the ramp behind it. */
const deckAt = (z: number) => (z < 1.3 ? 0 : -0.02 - 0.162 * (z - 1.3));
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), roll = new THREE.Quaternion(), pitch = new THREE.Quaternion(), spot = new THREE.Vector3(), away = new THREE.Vector3(), line = new THREE.Vector3();
/** Out of a plane, through the clouds, and down to a fair in a meadow. */
export class ChuteStage extends Stage {
  override readonly fixed = true;
  override readonly mood: [Mood, StudioOptions] = ["day", { look: { key: "#ffe9bd", power: 3.9, from: [-0.6, 0.8, 0.42], sky: "#a9ccff", ground: "#8a9a62", fill: 1, top: "#2f7fdc", mid: "#6ab6f2", horizon: "#d2e9f2", low: "#bcdcea", haze: "#c3e0ee", hazeFrom: 95, hazeTo: 390, clouds: 0.9 }, grade: { tilt: 0 } }];
  override readonly together = false;
  private land!: Country; private plane = new THREE.Group(); private props: THREE.Mesh[] = []; private lamps: THREE.MeshBasicMaterial[] = []; private master!: Hero; private masterLimbs!: Limbs;
  private deck!: Clouds; private target = new THREE.Group(); private faces: THREE.Mesh[] = []; private wheels!: THREE.Mesh;
  private body!: Herd; private wings!: Herd; private lines!: Herd; private scarf!: Scarves; private holes!: Herd; private tears!: Herd; private tiny = new THREE.Group(); private high = 150; private steered = 0; private photo = 0; private holds: [Actor, Actor][] = [];
  private frame = 1 / 60;
  private view = { tip: 0.4, long: 8, side: 0, look: 0, on: false };
  private outer!: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; private inner!: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; private shade!: Herd;
  private bits = new Bits(80); private elapsed = -9; private limbs = new Map<string, Limbs>(); private seats = new Map<string, { x: number; y: number; wait: number; run: number }>();
  /** Points at the start of this jump, and seconds since somebody came down. */
  private before = new Map<string, number>(); private down = new Map<string, number>();
  private eye = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, on: false };
  private beep = 0; private air = 0; private wind = 0; private done = 0; private jump = -1; private best = ""; private wagon: Thing | null = null;
  /** How high everybody opened in this jump, for whoever dared most. */
  private opened = new Map<string, number>();

  build(): void {
    const root = this.root, r = this.k.state().r, C = this.k.content().chute.main, light = this.k.mobile, look = { ...LOOKS.day, ...this.mood[1].look }, rnd = dice(9), H = C.high;
    this.land = new Country(root, look, r, light);
    this.build_plane(H);
    // Clouds: big ones around you on the way down, and a thick blanket in the third jump.
    const spots: { x: number; y: number; z: number; s: number }[] = [], some = software ? 26 : light ? 50 : 100; for (let i = 0; i < some; i++) { const a = i * 2.399, d = 36 + rnd() * 110, big = 7 + rnd() * 9, y = H * (0.42 + rnd() * 0.5), x = Math.cos(a) * d, z = Math.sin(a) * d - 25; for (let k = 0; k < 3; k++) spots.push({ x: x + (k - 1) * big * 0.9, y: y + (k === 1 ? big * 0.22 : 0), z: z + rnd() * 3, s: big * (k === 1 ? 1 : 0.7) }); }
    for (let i = 0; i < 40; i++) { const a = i * 2.399, d = 60 + rnd() * 190; spots.push({ x: Math.cos(a) * d, y: H * (0.7 + rnd() * 0.12), z: Math.sin(a) * d - 60, s: 16 + rnd() * 16 }); }
    const tone = { light: "#ffffff", dark: "#b8cfe8", haze: look.haze!, far: 330, near: [5, 26] as [number, number] }; root.add(new Clouds(spots, tone).mesh);
    const thick: typeof spots = []; for (let i = 0; i < (light ? 90 : 170); i++) { const a = i * 2.399, d = Math.sqrt(i / 170) * (light ? 60 : 74); thick.push({ x: Math.cos(a) * d, y: 15 + rnd() * 40, z: Math.sin(a) * d - 6, s: 9 + rnd() * 8 }); } this.deck = new Clouds(thick, { ...tone, near: [1.5, 11], power: 0.98 }); root.add(this.deck.mesh);

    this.build_target(C.target);
    // Where you come down, and a ring that closes around it when it is time to open.
    const thin = new THREE.RingGeometry(0.86, 1, 56).rotateX(-Math.PI / 2), wide = new THREE.RingGeometry(0.78, 1, 48).rotateX(-Math.PI / 2); this.outer = new THREE.Mesh(thin, paint("#ffffff", 0.95)); this.inner = new THREE.Mesh(wide, paint("#ffffff", 0.95)); this.outer.renderOrder = this.inner.renderOrder = 3; for (const o of [this.outer, this.inner]) { (o.material as THREE.MeshBasicMaterial).fog = false; (o.material as THREE.MeshBasicMaterial).depthTest = false; o.renderOrder = 3; o.userData.free = () => o.geometry.dispose(); root.add(o); }
    this.shade = new Herd(soft(), 32, new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.MultiplyBlending, premultipliedAlpha: true, transparent: true, depthWrite: false, fog: false, toneMapped: false })); this.shade.mesh.castShadow = false; root.add(this.shade.mesh);
    // Geese
    const g = new Craft().ball("#fbf7ee", 0, 0, 0, [0.62, 0.3, 0.28]).ball("#c9bda8", -0.2, 0.06, 0, [0.5, 0.26, 0.26]).ball("#fbf7ee", -0.62, 0.06, 0, [0.26, 0.09, 0.2]).line("#4a3e3a", [[0.45, 0.06, 0], [0.85, 0.16, 0], [1.2, 0.3, 0]], 0.1).ball("#3a302e", 1.3, 0.36, 0, [0.19, 0.16, 0.15]).ball("#fbf7ee", 1.24, 0.31, 0, [0.12, 0.1, 0.16]).pole("#f0962e", 1.52, 0.32, 0, 0.07, 0.26, 0.02, [0, 0, -Math.PI / 2]).ball("#f0962e", -0.55, -0.16, 0.1, [0.16, 0.04, 0.05]).ball("#f0962e", -0.55, -0.16, -0.1, [0.16, 0.04, 0.05]).done(0.2);
    this.body = new Herd(g, 8); this.wings = new Herd(new Craft().ball("#e2d8c4", 0, 0, 0.55, [0.36, 0.05, 0.6]).ball("#8a7a6c", -0.06, 0, 1.2, [0.27, 0.045, 0.6]).ball("#3f3634", -0.12, 0, 1.6, [0.17, 0.035, 0.36]).done(0.1), 16); root.add(this.body.mesh, this.wings.mesh);
    // Air that rushes past
    this.lines = new Herd(new THREE.BoxGeometry(0.022, 2.4, 0.022), 90, new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.42, depthWrite: false, fog: false })); this.lines.mesh.castShadow = false; root.add(this.lines.mesh);
    this.scarf = new Scarves(32); root.add(this.scarf.mesh);
    const hole = new Craft().ball("#4a3020", 0, 0.03, 0, [0.72, 0.05, 0.72]); for (let i = 0; i < 13; i++) { const a = (i / 13) * 6.283, s = 0.2 + (i % 3) * 0.06; hole.ball(i % 3 ? "#7a5236" : "#5e9a3a", Math.cos(a) * 0.82, 0.05, Math.sin(a) * 0.82, [s * 1.2, s, s * 1.2], [i, 0, 0], true); } this.holes = new Herd(hole.done(0.4), 16);
    // In cloth it is a tear, with the edges bent up.
    const tear = new Craft().ball("#2a2230", 0, 0.012, 0, [0.5, 0.02, 0.5]); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283 + (i % 2) * 0.12, s = 1 + (i % 3) * 0.22; tear.add(new THREE.ConeGeometry(0.2, 0.42 * s, 3, 1).scale(1, 1, 0.16).translate(0, 0.21 * s, 0).rotateX(0.75).rotateY(Math.PI / 2 - a), i % 2 ? "#fff6ea" : "#ffd9a8", Math.cos(a) * 0.46, 0, Math.sin(a) * 0.46); }
    this.tears = new Herd(tear.done(0.3), 16); root.add(this.tears.mesh, this.holes.mesh, this.bits.herd.mesh);
  }
  private build_plane(H: number): void {
    const c = new Craft(), R = 3.7, inside = (g: THREE.BufferGeometry) => { const i = g.index!, n = g.getAttribute("normal"); for (let k = 0; k < i.count; k += 3) { const a = i.getX(k + 1); i.setX(k + 1, i.getX(k + 2)); i.setX(k + 2, a); } for (let k = 0; k < n.count; k++) n.setXYZ(k, -n.getX(k), -n.getY(k), -n.getZ(k)); return g; }, tube = (a: number, b: number, l: number) => new THREE.CylinderGeometry(a, b, l, 40, 1, true).rotateX(Math.PI / 2);
    c.add(tube(R, R, 11), "#f6f2e8", 0, 2.1, -4).add(tube(R + 0.02, R + 0.02, 0.7), "#ff6a3c", 0, 2.1, 0.3).add(tube(R + 0.02, R + 0.02, 0.5), "#ffc83c", 0, 2.1, -0.4).add(new THREE.SphereGeometry(R, 36, 20, Math.PI, Math.PI), "#f6f2e8", 0, 2.1, -9.4, [0, 0, 0], 1, 1, 1.4);
    c.add(inside(tube(R - 0.2, R - 0.2, 11)), "#7f94a8", 0, 2.1, -4).add(new THREE.RingGeometry(R - 0.2, R, 40), "#ffffff", 0, 2.1, 1.5).add(new THREE.CircleGeometry(R, 32), "#6d8399", 0, 2.1, -8.8);
    this.cabin(c);
    for (let i = 0; i < 6; i++) c.add(inside(tube(R - 0.34, R - 0.34, 0.22)), "#b8c8d4", 0, 2.1, 1.1 - i * 1.6).add(new THREE.RingGeometry(R - 0.36, R - 0.2, 36), "#d4e0ea", 0, 2.1, 1.22 - i * 1.6);
    // Floor, ramp, benches, bags on strings
    c.box("#6f7f90", 0, -0.12, -3.6, 6.2, 0.22, 10.6).box("#8696a6", 0, -0.32, 2.6, 5.6, 0.18, 2.6, [0.16, 0, 0]); for (let i = 0; i < 9; i++) c.box(i % 2 ? "#20243a" : "#ffd23e", -2.6 + i * 0.65, 0.01, 1.4, 0.65, 0.03, 0.4, undefined, 0.005); for (let i = 0; i < 5; i++) c.box("#a4b2c0", 0, -0.18 - i * 0.075, 1.75 + i * 0.46, 5.2, 0.05, 0.1, [0.16, 0, 0]);
    for (const s of [-1, 1]) { c.box("#e8503c", s * 2.75, 0.55, -4, 0.7, 0.14, 8.6).box("#e8503c", s * 3.1, 1.15, -4, 0.12, 0.9, 8.6, [0, 0, -s * 0.12]); for (let i = 0; i < 5; i++) c.box("#8a98a8", s * 2.75, 0.25, -7.6 + i * 1.8, 0.5, 0.5, 0.1).ball(["#ffb03c", "#4fae72", "#3f8fd0", "#e88ab0", "#f4efe4"][i], s * 2.75, 0.95, -7.2 + i * 1.7, [0.32, 0.34, 0.4]); c.pole("#ffd23e", s * 1.9, 4.75, -3.6, 0.05, 10.4, 0.05, [Math.PI / 2, 0, 0]); for (let i = 0; i < 6; i++) c.box("#ffe9a0", s * 1.9, 4.45, 0.4 - i * 1.5, 0.05, 0.6, 0.16); }
    // Wings on top, with two engines each, and a tail above the door
    for (const s of [-1, 1]) { c.box("#f6f2e8", s * 10, 5.5, -6, 14.5, 0.42, 3.4, [0, s * 0.05, s * 0.03], 0.18).box("#ff6a3c", s * 16.6, 5.72, -6.3, 1.6, 0.48, 3, [0, s * 0.05, s * 0.03], 0.18).box("#ffc83c", s * 10, 5.5, -4.1, 13, 0.24, 0.6, [-0.2, s * 0.05, s * 0.03], 0.08); for (const x of [6.8, 12]) { c.ball("#ff6a3c", s * x, 5.1, -6.6, [0.85, 0.85, 2.4]).ball("#3a4256", s * x, 5.1, -4.4, [0.4, 0.4, 0.7]).pole("#e8edf4", s * x, 5.1, -8.7, 0.62, 0.5, 0.35, [-Math.PI / 2, 0, 0]); } c.box("#f6f2e8", s * 3, 8.1, -0.9, 5.4, 0.28, 1.9, [0, s * 0.08, s * 0.05], 0.1).box("#ff6a3c", s * 5.6, 9, -0.7, 0.26, 2.6, 1.9, [0.1, 0, 0], 0.1); }
    c.box("#f6f2e8", 0, 6.6, -1.4, 0.6, 2.6, 3, [0.25, 0, 0], 0.2);
    this.plane.add(c.mesh(0.2)); this.plane.position.y = H; this.root.add(this.plane);
    const blade = new THREE.CircleGeometry(1.9, 32), bm = new THREE.MeshBasicMaterial({ color: "#e8f2fa", transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false }); for (const x of [-12, -6.8, 6.8, 12]) { const o = new THREE.Mesh(blade, bm), b = new THREE.Mesh(G.box, mat("#3a4256")); b.scale.set(3.7, 0.22, 0.06); o.add(b); o.position.set(x, 5.1, -9); this.plane.add(o); this.props.push(o); }
    this.plane.userData.free = () => { blade.dispose(); bm.dispose(); };
    for (let i = 0; i < 3; i++) { const m = new THREE.MeshBasicMaterial({ color: "#ff3a2a" }), o = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), m); o.position.set((i - 1) * 0.62, 5.02, 1.42); o.userData.free = () => { o.geometry.dispose(); m.dispose(); }; this.lamps.push(m); this.plane.add(o); }
    // Whoever says when you may go. He stays.
    this.master = new Hero("#ff8a2a", Object.values(this.k.content().skins)[0]); this.master.obj.position.set(-2.78, 0, 1.05); this.plane.add(this.master.obj); this.masterLimbs = new Limbs(this.master);
  }
  /** What stands behind everybody: the door of the pilots, crates in a net, and cloth on the walls. */
  private cabin(c: Craft): void {
    const z = -8.7; c.box("#93a8ba", 0, 1.55, z, 1.9, 3.3, 0.14, undefined, 0.2).box("#e8eef2", 0, 1.5, z + 0.06, 1.5, 2.9, 0.14, undefined, 0.16).pole("#4a5a6c", 0, 2.15, z + 0.12, 0.42, 0.1, 0.42, [Math.PI / 2, 0, 0], 28).pole("#bfe6ff", 0, 2.15, z + 0.16, 0.33, 0.06, 0.33, [Math.PI / 2, 0, 0], 28).ball("#ffd23e", 0.52, 1.35, z + 0.2, 0.09).box("#ff6a3c", 0, 0.3, z + 0.15, 1.3, 0.22, 0.03).box("#20304a", 0, 3.65, z + 0.05, 2.6, 0.5, 0.12, undefined, 0.08); for (let i = 0; i < 5; i++) c.ball(i % 2 ? "#ffd23e" : "#7affa8", -0.9 + i * 0.45, 3.65, z + 0.14, 0.09);
    const crate = (x: number, y: number, q: number, w: number, h: number, col: string) => { c.box(col, x, y + h / 2, q, w, h, w, undefined, 0.07); for (const e of [-1, 1]) c.box("#5a4636", x + e * w * 0.38, y + h / 2, q + w / 2 + 0.01, w * 0.12, h, 0.04).box("#5a4636", x, y + h / 2 + e * h * 0.42, q + w / 2 + 0.02, w, h * 0.12, 0.04); };
    crate(-1.95, 0, -7.9, 1.15, 1.05, "#c89058"); crate(-2.05, 1.05, -7.95, 0.85, 0.8, "#a8b45c"); crate(1.95, 0, -7.9, 1.2, 1.15, "#6fa0b8"); crate(2, 1.15, -7.95, 0.8, 0.7, "#d8a05c");
    for (const e of [-1, 1]) { for (let i = 0; i < 6; i++) c.line("#f4e6c0", [[e * (1.25 + i * 0.27), 0.02, -7.22], [e * (1.25 + i * 0.27), 1.1, -7.2], [e * (1.4 + i * 0.2), 2.1, -7.5]], 0.022, 6, 4); for (let i = 0; i < 5; i++) c.line("#f4e6c0", [[e * 1.25, 0.2 + i * 0.4, -7.19], [e * 1.9, 0.18 + i * 0.4, -7.17], [e * 2.6, 0.2 + i * 0.4, -7.19]], 0.022, 6, 4); }
    // Round windows with daylight in them.
    for (const e of [-1, 1]) for (let i = 0; i < 4; i++) c.pole("#d4e0ea", e * 3.36, 2.6, -0.6 - i * 2, 0.46, 0.12, 0.46, [0, 0, Math.PI / 2 - e * 0.14], 24).pole("#c9ecff", e * 3.3, 2.6, -0.6 - i * 2, 0.35, 0.16, 0.35, [0, 0, Math.PI / 2 - e * 0.14], 24);
  }
  /** Three faces: red and white cloth, the same on a wagon behind a cow, and gold. */
  private build_target(size: number): void {
    const face = (cols: string[], high: number) => { const c = new Craft(), r = [1, 0.79, 0.58, 0.36, 0.14]; r.forEach((q, i) => c.pole(cols[i % cols.length], 0, high + i * 0.012, 0, q * size, 0.09, q * size, undefined, 48)); for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.283; c.ball(i % 2 ? "#ffffff" : cols[1 % cols.length], Math.cos(a) * size, high + 0.05, Math.sin(a) * size, 0.13); } return c; };
    this.faces = [face(["#ffffff", "#ff4a3c", "#ffffff", "#ff4a3c", "#ffd23e"], 0.06).mesh(0), face(["#ffffff", "#3f9bff", "#ffffff", "#3f9bff", "#ffd23e"], 0.06).mesh(0), face(["#ffd23e", "#ff8a1e", "#ffe88a", "#ff8a1e", "#ffffff"], 0.06).mesh(0, shine)];
    // A small one that is hard to hit.
    { const c = new Craft(), q = this.k.content().chute.main.tiny; [["#7a4ae0", 1], ["#ffffff", 0.72], ["#7a4ae0", 0.46], ["#ffd23e", 0.24]].forEach(([col, k], i) => c.pole(col as string, 0, 0.05 + i * 0.012, 0, (k as number) * q, 0.08, (k as number) * q, undefined, 36)); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; c.ball(i % 2 ? "#ffffff" : "#ffd23e", Math.cos(a) * q, 0.1, Math.sin(a) * q, 0.1); } for (const a of [0.8, 2.4, 3.9, 5.5]) c.pole("#fff8ea", Math.cos(a) * (q + 0.35), 0.55, Math.sin(a) * (q + 0.35), 0.03, 1.1).box("#ffd23e", Math.cos(a) * (q + 0.35) + 0.2, 0.95, Math.sin(a) * (q + 0.35), 0.4, 0.26, 0.03); this.tiny.add(c.mesh(0)); this.root.add(this.tiny); }
    // The wagon: a deck at the height of a knee, on two beams and two axles.
    const w = new Craft(); for (let i = 0; i < 9; i++) w.box(i % 2 ? "#a8683c" : "#b97a48", (i - 4) * size * 0.2, 0.5, 0, size * 0.196, 0.12, size * 1.5, undefined, 0.02);
    for (const s of [-1, 1]) w.box("#7a4a2c", 0, 0.38, s * size * 0.42, size * 1.86, 0.16, 0.2).pole("#4a3036", s * size * 0.66, 0.44, 0, 0.07, size * 1.86, 0.07, [Math.PI / 2, 0, 0]); w.add(new THREE.CylinderGeometry(size * 0.985, size * 0.93, 0.16, 48, 1, true), "#fff4e0", 0, 0.62, 0); w.line("#c89058", [[size * 0.9, 0.42, 0], [size + 0.8, 0.5, 0], [size + 1.4, 0.95, 0]], 0.05); for (const s of [-1, 1]) for (const x of [-1, 1]) { const wx = x * size * 0.66, wz = s * size * 0.93; w.add(new THREE.TorusGeometry(0.4, 0.075, 10, 32), "#4a3036", wx, 0.44, wz).add(new THREE.TorusGeometry(0.33, 0.05, 8, 28), "#ff7a4a", wx, 0.44, wz).pole("#ffd23e", wx, 0.44, wz, 0.12, 0.26, 0.12, [Math.PI / 2, 0, 0], 24); for (let i = 0; i < 4; i++) w.box("#ffe0b0", wx, 0.44, wz, 0.66, 0.06, 0.07, [0, 0, (i * Math.PI) / 4], 0.01); } this.wheels = w.mesh(0.2);
    this.target.add(...this.faces, this.wheels); this.root.add(this.target);
  }

  override thing(t: Thing): THREE.Object3D | null {
    if (t.kind === "ring") { const g = new THREE.Group(), a = new THREE.Mesh(new THREE.TorusGeometry(t.r, 0.34, 14, 56).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffc21e").multiplyScalar(1.25), fog: false })), b = new THREE.Mesh(new THREE.TorusGeometry(t.r - 0.1, 0.27, 10, 48).rotateX(Math.PI / 2).translate(0, -0.13, 0), new THREE.MeshBasicMaterial({ color: "#e8860e", fog: false })), c = new Craft(); for (let i = 0; i < 8; i++) { const q = (i / 8) * 6.283; c.ball("#fff8d0", Math.cos(q) * t.r, 0, Math.sin(q) * t.r, [0.16, 0.38, 0.16]); } const s = c.mesh(0, shine); g.add(a, b, s); for (const o of [a, b]) o.userData.free = () => { o.geometry.dispose(); o.material.dispose(); }; g.userData.s = 1; return g; }
    if (t.kind !== "balloon") return null;
    const c = new Craft(), cols = [["#ff5a4a", "#ffd23e"], ["#4a9bff", "#ffffff"], ["#ff8fc8", "#fff3d6"], ["#5ac07a", "#ffe27a"]][t.n % 4], N = 14;
    for (let i = 0; i < N; i++) { const q = (i / N) * 6.283, g = new THREE.SphereGeometry(t.r, 4, 16, q, 6.283 / N, 0, 2.55), p = g.getAttribute("position"); for (let k = 0; k < p.count; k++) { const a = Math.atan2(p.getZ(k), p.getX(k)), f = (((a - q) % (6.283 / N)) + 6.283 / N) % (6.283 / N), b = 1 + 0.045 * Math.sin((f / (6.283 / N)) * Math.PI); p.setX(k, p.getX(k) * b); p.setZ(k, p.getZ(k) * b); if (p.getY(k) < 0) p.setY(k, p.getY(k) * 1.22); } g.computeVertexNormals(); c.add(g, cols[i % 2], 0, 0, 0); }
    c.pole("#c89058", 0, -t.r * 1.9, 0, t.r * 0.26, t.r * 0.36, t.r * 0.21, undefined, 14).pole("#8a5a34", 0, -t.r * 1.72, 0, t.r * 0.28, 0.12, t.r * 0.28, undefined, 14); for (let i = 0; i < 6; i++) { const q = (i / 6) * 6.283; c.line("#fff3d6", [[Math.cos(q) * t.r * 0.25, -t.r * 1.72, Math.sin(q) * t.r * 0.25], [Math.cos(q) * t.r * 0.53, -t.r * 1.02, Math.sin(q) * t.r * 0.53]], 0.025); } c.ball("#f6c9a0", 0.2, -t.r * 1.5, 0, 0.24).ball("#3f8fd0", 0.2, -t.r * 1.68, 0, [0.26, 0.3, 0.24]).ball("#5a3a34", 0.2, -t.r * 1.46, -0.04, [0.25, 0.22, 0.24]);
    const g = new THREE.Group(), o = c.mesh(0.15); g.add(o); g.userData.o = o; return g;
  }
  override moveThing(t: Thing, o: THREE.Object3D, dt: number): void {
    if (t.kind === "ring") { const u = o.userData; u.s += ((t.n ? 1 : 0) - u.s) * Math.min(1, dt * (t.n ? 6 : 14)); o.visible = u.s > 0.03; o.scale.setScalar(t.n ? u.s * (1 + 0.05 * Math.sin(this.time * 5 + t.a)) : u.s); o.rotation.set(Math.sin(this.time * 1.3 + t.a) * 0.22 + 0.2, this.time * 1.4, Math.cos(this.time * 1.1 + t.a) * 0.22); }
    if (t.kind === "balloon") { const u = o.userData; u.hit = Math.max(0, (u.hit ?? 0) - dt * 1.8); const w = Math.sin(u.hit * 16) * 0.2 * u.hit; u.o.scale.set(1 + w, 1 - w, 1 + w); o.rotation.y = this.time * 0.15; }
  }

  /** Practice starts in free fall. Skip the run across the ramp and its camera move together. */
  private get on(): number { return this.k.practice() ? DEPARTED : this.elapsed; }
  /** Where the plane is, `on` seconds after the green light. */
  private fly(on: number, to: THREE.Vector3): THREE.Vector3 { const g = Math.max(0, on - LEAVE); return to.set(0, this.high + g * g * 3, -g * g * 13); }
  /** Who stands where in the plane, and when they start to run. You always stand in front. */
  private seat(a: Actor, p: Player): { x: number; y: number; wait: number; run: number } {
    let s = this.seats.get(a.id); if (!s) this.seats.set(a.id, (s = { x: 0, y: 0, wait: 0, run: 0 }));
    if (p.tag !== WAITING) return s;
    let x = p.x, y = p.y; const all = this.k.state().players, me = all.get(this.k.me);
    // Trade places with whoever stands in the middle of the front row. Only in the picture, the rules don't care.
    if (me?.tag === WAITING && me.y < 0.5) { let who = "", best = 9; for (const [id, q] of all) if (q.inGame && q.tag === WAITING && q.y > 0.5 && Math.abs(q.x) < best) { best = Math.abs(q.x); who = id; } if (a.id === this.k.me) { const q = all.get(who); if (q) { x = q.x; y = q.y; } } else if (a.id === who) { x = me.x; y = me.y; } }
    const row = Math.round((0.6 - y) / 1.35), way = EDGE - y; s.x = x * 0.86; s.y = y; s.wait = 0.02 + row * 0.12 + Math.abs(x) * 0.055 + (x > 0 ? 0.035 : 0); s.run = way < 1.2 ? Math.sqrt(way / 30) : 0.2 + (way - 1.2) / 12;
    return s;
  }
  override player(a: Actor, p: Player, pose: HeroPose, dt: number): void {
    const own = a.own, color = this.k.color(a.id), S = this.k.state(), size = pose.size;
    if (!own.chute) {
      own.chute = canopy(color); own.cloth = own.chute.children[0].material; this.root.add(own.chute); own.grown = 0; own.speed = 0; own.pack = new THREE.Group(); a.hero.gear.add(own.pack);
      if (!model(own.pack, "pack", color, -0.38, 0.95, 0)) put(own.pack, G.box, mat(color), -0.36, 0.95, 0, [0.28, 0.5, 0.42]);
      own.n = 0; for (const id of S.players.keys()) { if (id === a.id) break; own.n++; }
      own.at = new THREE.Vector3(a.x, a.z, a.y); own.mid = new THREE.Vector3(); own.tip = own.dtip = own.yaw = own.roll = own.droll = own.knee = 0; own.see = 1; own.how = ""; this.limbs.set(a.id, new Limbs(a.hero));
    }
    const n = own.n, t = this.time, on = this.on, waiting = p.tag === WAITING, open = p.tag === OPEN || (p.tag === LANDED && a.z > 0.5), calm = p.tag === LANDED || p.tag === CRASHED, stuck = p.tag === CRASHED && a.z < 0.1, front = Math.PI / 2 - Math.max(-0.7, Math.min(0.7, p.mx * 0.1));
    if (this.down.has(a.id)) this.down.set(a.id, this.down.get(a.id)! + dt);
    // It pops open, wider than it should be, and swings back.
    if (dt > 0) { own.speed += ((open ? 1 : 0) - own.grown) * (open ? 210 : 90) * dt; own.speed *= Math.exp(-(open ? 9 : 14) * dt); own.grown = Math.max(0, own.grown + own.speed * dt); }
    const held = (p.tag === FALLING || p.tag === OPEN) && [...S.players.values()].some((q) => q.tag === HOLDING && q.hold === a.id);
    pose.speed = 0; pose.lean = 0; pose.aim = front;
    // How far forward the body tips, and to the side: 0 is upright, 1.5 lies flat on its belly.
    // For the photo everybody is at once where they belong, together with the cut of the camera.
    const posed = S.phase === "results" && p.tag >= LANDED; let tip = 0, side = 0, yaw = 0, how = "", x = posed ? p.x : a.x, y = posed ? 0 : a.z, z = posed ? p.y : a.y;
    const seat = this.seat(a, p), u = on - seat.wait, v = u - seat.run;
    if (S.phase === "playing" && (waiting || (v < DIVE && p.tag !== CRASHED && a.z > 8))) {
      const P = this.fly(on, away);
      if (u < 0) { x = seat.x; z = P.z + seat.y; y = P.y; const low = smooth(-0.4, -0.05, u); own.low = low; how = "ready"; pose.lean = 0.35 * low; pose.aim = front + Math.sin(t * 0.7 + n * 3) * 0.2 * (1 - low); y -= 0.14 * low * size; }
      else if (v < 0) { const s = u < 0.2 ? 30 * u * u : 1.2 + 12 * (u - 0.2); z = seat.y + s; x = seat.x * (1 - 0.12 * (s / (EDGE - seat.y))); y = P.y + deckAt(z); z += P.z; pose.speed = 9; pose.lean = 0.42; pose.aim = Math.PI / 2; how = "run"; }
      else {
        // Off the edge, head first, and then to where the rules say that you are.
        this.fly(seat.wait + seat.run, P); const k = smooth(0.1, 0.8, v), q = smooth(0.2, DIVE, v), ey = P.y + deckAt(EDGE) + 3.2 * v - 9.5 * v * v, ez = P.z + EDGE + 6.5 * v; x = seat.x * 0.88 + (a.x - seat.x * 0.88) * q; z = ez + (a.y - ez) * q; y = ey + (a.z - ey) * k; tip = v < 0.42 ? 2.35 : 1.3; yaw = v < 0.3 ? 0 : Math.PI; pose.body = "fall"; how = v < 0.62 ? "dive" : "sky";
        if (!own.gone) { own.gone = true; own.dtip = 7; this.k.fx.smoke(x, y + 0.2, z + 0.4, 3, "#ffffff", { speed: 3, up: 1, size: 0.7, life: 0.5, alpha: 0.22 }); noise("whoosh", a.id === this.k.me ? 0.7 : 0.18, 1 + n * 0.06); }
      }
    } else if (p.tag === FALLING) {
      pose.body = "fall"; how = held ? "victim" : "sky"; tip = held ? 0.6 : 1.28 - p.my * 0.035 + Math.sin(t * 2.6 + n) * 0.07; yaw = Math.PI; side = -p.mx * (held ? 0.05 : 0.085) + Math.sin(t * 1.9 + n * 2) * 0.07; if (held) side += Math.sin(t * 15) * 0.16;
      if (p.stun > 0) { how = "tuck"; own.tumble = (own.tumble ?? 0) + dt * 12; pose.spin = Math.sin(own.tumble * 0.4) * 0.6; } else own.tumble = 0;
    } else if (p.tag === HOLDING) { how = "hold"; pose.body = "fall"; tip = 0.35 + Math.sin(t * 6 + n) * 0.12; side = Math.sin(t * 4.4 + n) * 0.22; yaw = Math.PI; pose.aim = Math.PI / 2; if (Math.random() < dt * 7) this.bits.throw(a.x, a.z + 1.5, a.y + 0.3, 1, "#ffe27a", { speed: 2.5, up: 3, size: 0.09, life: 0.5 }); }
    else if (open) { how = held ? "victim" : "hang"; pose.body = "fall"; const wide = smooth(0, 3, a.z); tip = (Math.sin(t * 1.7 + n) * 0.06 - p.my * 0.035) * wide; side = (-p.mx * 0.05 + Math.sin(t * 1.4 + n * 2) * 0.08) * wide; pose.spin = Math.sin(t * 1.3 + n) * 0.12; }
    if (waiting) own.gone = false;
    // No ring around somebody who hangs in the air: the one that counts is on the ground.
    if (a.id === this.k.me && !calm && !waiting && S.phase === "playing") { const m = this.k.marks as { ring: unknown }; m.ring = () => { delete (m as { ring?: unknown }).ring; }; }
    const late = this.down.get(a.id) ?? 9; own.arc = Math.max(0, (own.arc ?? 0) - dt / HOP); y += Math.sin(own.arc * Math.PI) * 1.9;
    if (own.how === "sky" && how === "hang") { own.dtip = -9; own.droll = (n % 2 ? 1 : -1) * 3; }
    if (how !== own.how && p.tag === LANDED && a.z <= 0.5 && own.how === "hang") own.knee = 1;
    own.how = how; own.knee = Math.max(0, own.knee - dt * 2.4);
    if (dt > 0) { const h = Math.min(dt, 0.04), k = how === "hang" ? 42 : 120, d = how === "hang" ? 4.2 : 13; own.dtip += ((tip - own.tip) * k - own.dtip * d) * h; own.tip += own.dtip * h; own.yaw += (yaw - own.yaw) * (1 - Math.exp(-h * (how === "hang" ? 3.6 : 9))); own.droll += ((side - own.roll) * k - own.droll * d) * h; own.roll += own.droll * h; if (calm || how === "ready" || how === "run") { own.tip *= 1 - Math.min(1, dt * 16); own.yaw *= 1 - Math.min(1, dt * 16); own.roll *= 1 - Math.min(1, dt * 16); } }
    if (stuck && late < HOP) { pose.body = "fall"; y += Math.sin((late / HOP) * Math.PI) * 1.5; } else if (stuck) { pose.body = "stand"; pose.speed = Math.sin(t * 1.7 + n) > -0.4 ? 8 : 0; pose.lean = Math.sin(t * 9) * 0.08; pose.arms = "up"; pose.aim = Math.PI / 2; }
    if (p.tag === LANDED && a.z < 0.1 && S.phase === "playing") { pose.body = own.knee > 0.45 ? "stand" : "cheer"; pose.aim = Math.PI / 2; y -= smooth(0.2, 1, own.knee) * 0.2 * size; }
    if (calm && this.wagon && Math.hypot(a.x - this.wagon.x, a.y - this.wagon.y) < this.wagon.r) y += 0.82; else if (calm && a.z < 0.1) for (const g of [this.target, this.tiny]) if (g.visible && Math.hypot(a.x - g.position.x, a.y - g.position.z) < (g === this.tiny ? this.k.content().chute.main.tiny : this.k.content().chute.main.target)) y += 0.12;
    // Turn around the middle of the body, not around the feet.
    const o = a.hero.obj, turn = own.tip + (own.tumble ?? 0), mid = 0.82 * size; own.at.set(x, y, z);
    if (stuck) { const k = Math.min(1, late / HOP), e = Math.PI * (3 - 2 * k), up = 0.62 * size; o.rotation.set(0, 0, e); own.at.y = y; o.position.set(x + Math.sin(e) * up, y + (k < 1 ? up : 0.5 * size) - Math.cos(e) * up, z); }
    else { o.quaternion.copy(roll.setFromAxisAngle(Z, own.roll)).multiply(roll.setFromAxisAngle(Y, own.yaw)).multiply(pitch.setFromAxisAngle(X, turn)); o.position.set(0, -mid, 0).applyQuaternion(o.quaternion); o.position.x += x; o.position.y += y + mid; o.position.z += z; }
    // High up there is one shadow, right below, that shows where you come down. The one of the sun would be somewhere else.
    // Somebody with their head in the ground is not somebody behind a wall.
    if (p.tag === CRASHED || S.phase === "results") a.hero.seen(false);
    const lit = a.z < 2.5; if (own.lit !== lit) { own.lit = lit; o.traverse((q) => { if ((q as THREE.Mesh).isMesh) q.castShadow = lit; }); }
    // The parachute hangs on the pack on your back.
    const g = own.grown, c = own.chute as THREE.Group; c.visible = g > 0.04 && !(calm && !open && g < 0.1); own.pack.visible = !open;
    const heavy = p.tag === OPEN && p.pace > 1 ? 0.78 : 1; own.heavy = (own.heavy ?? 1) + (heavy - (own.heavy ?? 1)) * Math.min(1, dt * 8);
    c.position.copy(spot.set(0, 1.02 * size, -0.2 * size).applyQuaternion(o.quaternion)).add(o.position); own.mid.set(-own.roll * 2.2, 3.1, own.tip * 2.2 * Math.cos(own.yaw)).add(c.position);
    c.scale.set((0.12 + g * 0.88) * own.heavy, 1.25 - g * 0.25, (0.12 + g * 0.88) * own.heavy); c.quaternion.copy(roll.setFromAxisAngle(Z, own.roll * 0.8)).multiply(roll.setFromAxisAngle(Y, own.yaw)).multiply(pitch.setFromAxisAngle(X, Math.max(-0.7, Math.min(0.7, own.tip * 0.8))));
    // Names stay off people who are much higher or lower than you, or behind cloth.
    const self = S.players.get(this.k.me), far = a.id !== this.k.me && S.phase === "playing" && !waiting && self && !calm && Math.abs(a.z - (this.k.actor(this.k.me)?.z ?? 0)) > 16;
    if (far || own.hidden) { const e = this.eye, d = Math.hypot(e.y - e.ty, e.z - e.tz) || 1; own.head = [((e.z - e.tz) / d) * 900, (-(e.y - e.ty) / d) * 900]; } else { spot.set(0, 1.85, 0).applyQuaternion(o.quaternion); own.head = tip > 0.5 ? [Math.max(spot.y, 0.6) + 0.5, spot.z] : [1.85, 0]; }
    const flying = p.tag === FALLING || p.tag === HOLDING, neck = spot.set(0, 1.22 * size, -0.12).applyQuaternion(o.quaternion).add(o.position);
    this.scarf.set(n % 16, color, neck.x, neck.y, neck.z, how === "ready" || how === "run" ? 0 : flying ? 1 : open ? 0.35 : 0, stuck || S.phase === "results" ? 0 : 1);
    if (p.tag === HOLDING) { const v = this.k.actor(p.hold); if (v) this.holds.push([a, v]); }
  }
  /** Arms and legs, after the animation. */
  private bodies(t: number, dt: number): void {
    for (const [id, l] of this.limbs) {
      const a = this.k.actor(id); if (!a) { this.limbs.delete(id); continue; }
      l.fresh(); if (!a.hero.obj.visible) continue;
      const own = a.own, n = own.n, how = own.how as string, w = Math.sin(t * 21 + n), v = Math.sin(t * 17 + n * 2);
      if (how === "ready") { const k = own.low ?? 0; if (k > 0.02) for (const s of [1, -1] as const) { l.leg(s, [0.25, -0.75, 0.65], [0.05, -0.8, -0.6], k * 0.8); l.arm(s, [0.5, -0.5, -0.7], [0.3, -0.6, 0.5], k * 0.8); } }
      if (how === "dive") for (const s of [1, -1] as const) { l.arm(s, [0.4, 1, 0.25], [0.12, 1, 0.3]); l.leg(s, [0.14, -1, -0.1], [0.05, -1, -0.25 + w * 0.08]); }
      if (how === "sky") { l.nod("head", -0.4 + v * 0.05); l.nod("chest", -0.12); for (const s of [1, -1] as const) { const e = s > 0 ? w : v; l.arm(s, [1, 0.12 + e * 0.08, -0.25], [0.8, 0.62 + e * 0.12, -0.4 - e * 0.1]); l.leg(s, [0.95, -0.72, 0.05 + e * 0.06], [0.75, -0.55, -0.62 + e * 0.14]); } }
      if (how === "tuck") { l.nod("head", 0.4); for (const s of [1, -1] as const) { l.leg(s, [0.2, -0.1, 1], [0.05, -0.9, -0.35]); l.arm(s, [0.4, -0.55, 0.75], [-0.5, -0.4, 0.6]); } }
      const thigh = a.hero.obj.getObjectByName("upperlegl"); if (thigh) thigh.scale.y = how === "victim" ? 1.45 + Math.sin(t * 11) * 0.12 : 1;
      if (how === "victim") { const e = Math.sin(t * 19), f = Math.cos(t * 19); l.nod("head", 0.55); l.leg(1, [0.12, -1, 0.05], [0.02, -1, 0]); l.leg(-1, [0.5, -0.5, e * 0.9], [0.3, -0.5, f * 0.8 - 0.2]); l.arm(1, [0.9, 0.3 + e * 0.5, 0.3], [0.5, 0.8 + f * 0.4, 0.4]); l.arm(-1, [0.9, 0.3 - e * 0.5, 0.3], [0.5, 0.8 - f * 0.4, 0.4]); }
      if (how === "hold") { l.nod("head", -0.35); const e = Math.sin(t * 8 + n); for (const s of [1, -1] as const) { l.arm(s, [0.16, 1, 0.12], [-0.3, 1, 0.12]); l.leg(s, [0.3, -1, s * e * 0.7 - 0.1], [0.12, -0.8, -0.4 + s * e * 0.5]); } }
      if (how === "hang") { const e = Math.sin(t * 2.2 + n) * 0.12; l.nod("head", 0.12); for (const s of [1, -1] as const) { l.arm(s, [0.62, 0.78, 0.05], [0.12, 1, 0.02]); l.leg(s, [0.16, -1, 0.22 + s * e], [0.04, -1, -0.28 + s * e * 1.6]); } }
      if (own.knee > 0.02) for (const s of [1, -1] as const) { l.leg(s, [0.35, -0.65, 0.8], [0.05, -0.85, -0.6], own.knee); l.arm(s, [0.9, -0.1, 0.4], [0.7, 0.3, 0.4], own.knee); }
    }
  }
  /** Whoever holds on really hangs on that foot, and slips a bit each time it is shaken. */
  private hang(dt: number): void {
    for (const [a, v] of this.holds) {
      const foot = v.hero.obj.getObjectByName("footl"), l = a.hero.obj.getObjectByName("handslotl"), r = a.hero.obj.getObjectByName("handslotr"); if (!foot || !l || !r || v.own.how !== "victim") continue;
      for (const o of [foot, l, r]) o.updateWorldMatrix(true, false); this.a.setFromMatrixPosition(foot.matrixWorld); this.b.setFromMatrixPosition(l.matrixWorld).add(this.c.setFromMatrixPosition(r.matrixWorld)).multiplyScalar(0.5);
      const slip = (v.own.slip = Math.max(0, (v.own.slip ?? 0) - dt * 2.5)), o = a.hero.obj; o.position.add(this.a).sub(this.b); o.position.y -= slip * 0.45; o.position.x += Math.sin(slip * 25) * slip * 0.2;
    }
    this.holds.length = 0;
  }
  private a = new THREE.Vector3(); private b = new THREE.Vector3(); private c = new THREE.Vector3();
  /** Cloth between the camera and you, or between the camera and the target, becomes glass with an edge. */
  private see(dt: number): void {
    const e = this.eye, me = this.k.actor(this.k.watch?.focus ?? this.k.me), T = this.target.position; if (!me?.own.at) return;
    const low = me.z < 45, hides = (m: THREE.Vector3, x: number, y: number, z: number, r: number) => { line.set(x - e.x, y - e.y, z - e.z); const l2 = line.lengthSq(), k = (line.x * (m.x - e.x) + line.y * (m.y - e.y) + line.z * (m.z - e.z)) / l2; if (k < 0.02 || k > 0.97) return false; return Math.hypot(e.x + line.x * k - m.x, e.y + line.y * k - m.y, e.z + line.z * k - m.z) < r; };
    for (const id of this.k.state().players.keys()) {
      const a = this.k.actor(id), c = a?.own.chute as THREE.Group | undefined; if (!a || !c) continue;
      let to = 1; const mine = a === me, at = me.own.at as THREE.Vector3; a.own.hidden = false;
      if (c.visible) {
        if (hides(a.own.mid, at.x, at.y + 1, at.z, mine ? 2.35 : 3.1)) to = mine ? 0.14 : 0.09;
        if (low && hides(a.own.mid, T.x, 0.2, T.z, mine ? 2.6 : 3.4)) to = Math.min(to, mine ? 0.3 : 0.13);
        if (!mine && Math.hypot(a.own.mid.x - e.x, a.own.mid.y - e.y, a.own.mid.z - e.z) < 7) to = 0.13;
      }
      // Somebody whose head is behind the cloth of another needs no name there.
      if (!mine && a.z > 0.5) for (const o of this.k.state().players.keys()) { const b = o === id ? undefined : this.k.actor(o); if (b?.own.chute?.visible && hides(b.own.mid, a.own.at.x, a.own.at.y + 1.6, a.own.at.z, 2.2)) { a.own.hidden = true; break; } }
      const now = (a.own.see += (to - a.own.see) * (1 - Math.exp(-dt * (to < a.own.see ? 26 : 9)))), cloth = a.own.cloth as THREE.Material, glass = now < 0.97; if (cloth.transparent !== glass) { cloth.transparent = glass; cloth.depthWrite = !glass; cloth.needsUpdate = true; } cloth.opacity = glass ? now : 1; c.children[0].castShadow = !glass && a.z < 4; c.children[1].visible = now > 0.6; c.children[2].visible = now < 0.6;
    }
  }
  override away(a: Actor): void { if (a.own.chute) { a.own.chute.visible = false; a.own.head = undefined; this.scarf.set((a.own.n ?? 0) % 16, "#fff", 0, 0, 0, 0, 0); } }
  override dispose(): void { this.master.dispose(); super.dispose(); }

  override update(dt: number): void {
    super.update(dt); this.frame = dt;
    const s = this.k.state(), C = this.k.content().chute.main, id = this.k.watch?.focus ?? this.k.me, self = s.players.get(id), a = this.k.actor(id), playing = s.phase === "playing", raw = playing ? s.clock - C.wait : -1, t = this.time, F = this.k.fx, kind = kindOf(s.beat);
    const held = playing && !!self && !!this.holder(self); if (held && !this.held) buzz(70); this.held = held;
    if (s.beat !== this.jump) { this.jump = s.beat; this.steered = 0; this.opened.clear(); this.best = ""; this.down.clear(); for (const [id, p] of s.players) this.before.set(id, p.score); }
    this.elapsed = Math.abs(this.elapsed - raw) > 0.2 ? raw : this.elapsed + dt + (raw - this.elapsed - dt) * 0.1; const gone = Math.max(0, this.on);
    this.fly(this.on, this.plane.position); this.plane.position.x = Math.sin(t * 0.7) * 0.05; this.plane.position.y += Math.sin(t * 1.5) * 0.06; this.plane.rotation.set(-Math.min(0.2, Math.max(0, gone - LEAVE) * 0.14), 0, Math.sin(t * 0.9) * 0.012); this.plane.visible = gone < DEPARTED;
    if (this.plane.visible) { const wave = gone > 0; this.master.pose({ dt, speed: 0, aim: wave ? 0.9 : 0.15 + Math.sin(t * 0.8) * 0.12, size: 1.06, flash: 0, body: "stand" }); this.masterLimbs.fresh(); if (wave) { const w = Math.sin(t * 15) * 0.3; this.masterLimbs.arm(1, [0.9, 0.5, 0.6], [0.5 + w, 0.9, 0.7]); this.masterLimbs.nod("chest", 0.2); } else { const n = Math.max(0, -this.on), up = n < 0.5 ? 1.5 : 0.4 + 0.5 * Math.max(0, Math.cos(n * 6.283)); this.masterLimbs.arm(-1, [0.5, up, 0.5], [0.15, 1, 0.35]); this.masterLimbs.arm(1, [0.7, -0.8, 0.1], [-0.6, -0.3, 0.5]); } }
    for (const [i, o] of this.props.entries()) o.children[0].rotation.z = t * 38 + i;
    this.lamps.forEach((m, i) => m.color.set(gone > 0 ? "#5aff8a" : -this.on < 1.6 - i * 0.5 ? "#ff4a30" : "#5a2a2c"));
    this.bits.update(dt); this.bodies(t, dt); this.hang(dt); this.see(dt);
    this.deck.mesh.visible = kind === CLOUDS;
    // Things in the air
    let n = 0, w = 0, target: Thing | undefined, tiny: Thing | undefined; for (const o of s.things.values()) { if (o.kind === "target") { if (o.n === SMALL) tiny = o; else target = o; } if (o.kind !== "goose" || n > 7) continue; const f = Math.sin(t * 9 + n * 1.3) * 0.75, y = o.z - Math.sin(t * 9 + n * 1.3) * 0.12; this.body.set(n, o.x, y, o.y, -o.a, 1.35); for (const side of [0, 1]) this.wings.set(w++, o.x, y + 0.1, o.y, -o.a, 1.35, 1.35, side ? 1.35 : -1.35, side ? -f : f, 0); n++; } this.body.show(n); this.wings.show(w);
    // The target, which looks bigger than it is as long as you are still high.
    this.wagon = target?.n === CART ? target : null; if (target && target.z > 0) this.high = target.z; const h = a && self?.alive ? a.z : 0; if (target) {
      const k = 1 + smooth(14, C.high, h) * 1.5; this.tiny.visible = !!tiny; if (tiny) { this.tiny.position.set(tiny.x, 0.02, tiny.y); this.tiny.scale.set(k, 1, k); this.tiny.rotation.y = t * 0.2; } this.target.position.set(target.x, target.n === CART ? 0.62 : 0.02, target.y); this.target.rotation.y = -target.a; this.target.scale.set((k * target.r) / C.target, 1, (k * target.r) / C.target); this.faces.forEach((f, i) => (f.visible = i === (target.n === GOLD ? 2 : target.n === CART ? 1 : 0))); this.wheels.visible = target.n === CART; this.wheels.position.y = target.n === CART ? -0.62 : 0; this.faces[1].position.y = 0.08;
      if (target.n === GOLD && Math.random() < dt * 14) F.sparks(target.x + (Math.random() - 0.5) * 5, 0.3, target.y + (Math.random() - 0.5) * 5, 1, "#ffe88a", { speed: 1, up: 5 });
      this.land.update(t, dt, target.n === CART ? { x: target.x + Math.cos(target.a) * (target.r + 2.1), z: target.y + Math.sin(target.a) * (target.r + 2.1), a: target.a } : null, s.r);
    } else this.land.update(t, dt, null, s.r);
    // Where everybody comes down
    n = 0; for (const [id, p] of s.players) { const b = this.k.actor(id); if (!b || !p.alive || !p.inGame || n > 31 || p.tag === WAITING || b.z < 1.2 || b.own.at.y > this.high - 3) continue; const q = (0.8 + b.z * 0.016) * smooth(1.2, 3, b.z); this.shade.set(n++, b.own.at.x, 0.16, b.own.at.z, 0, q); } this.shade.show(n);
    const falling = !!self && !!a && playing && (self.tag === FALLING || self.tag === HOLDING), flying = falling || (!!self && self.tag === OPEN && playing);
    this.outer.visible = !this.k.watch && falling && kind !== CLOUDS; this.inner.visible = !this.k.watch && flying && kind !== CLOUDS; if (self?.tag === OPEN && Math.hypot(self.mx, self.my) > 1) this.steered += dt;
    if (!this.k.watch && a && self && flying) {
      const room = openingHeight(C, s.beat), left = Math.max(0, a.z - room), base = 0.75 + a.z * 0.014;
      const urgent = left <= self.vz * C.openWarn, col = urgent ? "#ff4435" : left < self.vz * 1.4 ? "#ffd23e" : "#ffffff";
      this.inner.position.set(a.x, 0.3, a.y); this.inner.scale.setScalar(falling ? base * 0.45 : base);
      this.outer.position.copy(this.inner.position); this.outer.scale.setScalar(base + left * 0.085);
      this.outer.material.opacity = urgent ? 0.85 + Math.sin(t * 19) * 0.15 : 0.9 - smooth(30, 95, a.z) * 0.52;
      this.outer.material.color.set(col); this.inner.material.color.set(this.k.color(this.k.me));
      // Guide the last part of the glide, including a target just outside a phone screen.
      const aim = this.closest(a);
      if (aim && self.tag === OPEN && a.z < 45 && kind !== CLOUDS) {
        const d = Math.hypot(aim.x - a.x, aim.y - a.y), height = aim.n === CART ? 0.87 : 0.25;
        if (d > aim.r) this.k.marks.line(a.x, a.y, aim.x, aim.y, aim.n === SMALL ? "#bc8dff" : "#fff8d0", { y: height, width: 0.24 });
        else this.k.marks.ring(aim.x, aim.y, aim.r, "#5bffab", { y: height, width: 0.16 });
      }
    }
    // Whoever is stuck in the ground made a hole, or a tear in the cloth.
    let pits = 0, tears = 0; for (const [id, p] of s.players) { const b = this.k.actor(id), late = this.down.get(id) ?? 9; if (!b || !p.inGame || p.tag !== CRASHED || late < HOP * 0.8 || pits > 15 || tears > 15) continue; const g = 1.05 * smooth(HOP * 0.8, HOP * 1.4, late), cloth = [this.target, this.tiny].find((q) => q.visible && Math.hypot(b.x - q.position.x, b.y - q.position.z) < (q === this.tiny ? C.tiny : target?.r ?? 0)); if (cloth) this.tears.set(tears++, b.x, cloth === this.target && this.wagon ? 0.8 : 0.15, b.y, b.own.n, g); else this.holes.set(pits++, b.x, 0.02, b.y, b.own.n, g); }
    this.holes.show(pits); this.tears.show(tears);
    // Air that rushes past, and blows to the side when there is wind.
    const blow = windOf(s, C.wind), speed = self ? self.vz : 0, count = falling && a ? (this.k.mobile ? 40 : 90) : 0; for (let i = 0; i < count; i++) { const q = (i * 0.618 + t * (0.25 + speed * 0.045)) % 1, x = a!.x + ((i * 7.31) % 26) - 13 + (q - 0.5) * blow * 2.4, z = a!.y + ((i * 4.77) % 18) - 10; this.lines.set(i, x, a!.z - 12 + q * 26, z, 0, 1, (0.4 + speed * 0.05) * Math.sin(q * Math.PI), 1, 0, -blow * 0.07); } this.lines.show(count);
    this.scarf.update(t, blow);
    // The closer the ground, the faster it beeps. In the clouds that is all you have.
    if (falling && a && a.z < this.high * 0.55) { const far = Math.max(0, a.z - openingHeight(C, s.beat)) / (this.high * 0.55); if ((this.beep -= dt) <= 0) { this.beep = 0.07 + far * 0.8; sound("tick", 0.45 + (1 - far) * 0.5, 0.8 + (1 - far) * 0.7); } } else this.beep = 0;
    if (falling && (this.wind -= dt) < 0) { this.wind = 0.42; noise("wind", 0.28 + 0.3 * (1 - (a?.z ?? 0) / this.high), 0.8 + speed * 0.015); }
    if (falling && a && a.z < 30 && speed > 12) F.shake(dt * 0.9);
  }
  /** Once you commit to the small target, keep it in sight instead of turning back to the wagon. */
  private closest(at: Place): Thing | undefined {
    let best: Thing | undefined, far = Infinity;
    for (const t of this.k.state().things.values()) {
      if (t.kind !== "target") continue;
      const d = Math.hypot(t.x - at.x, t.y - at.y) - t.r;
      if (d < far) { best = t; far = d; }
    }
    return best;
  }
  override camera(at: Place, self: Player | undefined, overview: boolean): Shot {
    const s = this.k.state(), up = innerHeight > innerWidth, wide = up ? 1.42 : 1, E = this.eye, dt = this.frame, target = this.closest(at);
    if (overview || !self) {
      E.on = false;
      if (s.phase === "results") {
        // Everybody in a row for the photo, and whoever won in the middle.
        const all = [...s.players.values()].filter((p) => p.inGame), w = all.find((p) => p.place === 1); if (w) { const far = (up ? 9.6 : Math.min(8.4, 5.2 + all.length * 0.4)) * (1 + 0.35 * smooth(1.9, 0.9, (this.photo += dt))); return { from: [w.x + 0.5, 2.5, w.y + far], to: [w.x, up ? 1.7 : 1.35, w.y] }; }
      }
      const a = this.time * 0.05; return { from: [Math.sin(a) * 6, 24, 46], to: [Math.sin(a) * 6 + (innerWidth > 860 ? 6 : 0), 6, -14] };
    }
    const me = this.k.actor(this.k.watch?.focus ?? this.k.me), p = (me?.own.at as THREE.Vector3 | undefined) ?? spot.set(at.x, at.z, at.y), on = this.on, z = p.y, tx = target?.x ?? 0, ty = target?.y ?? 0;
    let from: [number, number, number], to: [number, number, number];
    const calm = self.tag === LANDED || self.tag === CRASHED || !self.alive; this.done = calm ? this.done + dt : 0; this.photo = 0;
    if (calm) {
      // You are down. Close and low, with everybody on the target, and room above for whoever still comes.
      let air = 0; for (const q of s.players.values()) if (q.inGame && (q.tag === OPEN || q.tag === FALLING) && q.z > 1.5) air = 1; this.air += (air - this.air) * (1 - Math.exp(-3 * dt));
      const gap = Math.hypot(p.x - tx, p.z - ty), k = Math.max(0.35, Math.min(0.62, 3 / (gap + 0.1))), x = p.x + (tx - p.x) * k, y = Math.max(p.z, ty + 0.8), far = 6.6 + Math.min(4, Math.abs(p.x - tx) * 0.5) + this.air * 2.6; from = [x + 0.5, 2.5 + this.air * 0.7, y + far * wide]; to = [x, 1.5 + this.air * 1.5, y - 2];
    } else {
      // In the plane you see everybody's face. After that you always hang at the same height in the picture: below the clock and above the buttons.
      const V = this.view, open = self.tag === OPEN, tan = 0.4245, flat = !up && innerHeight < 520, top = up ? 0.36 : flat ? 0.43 : 0.38, over = Math.atan((1 - 2 * top) * tan), below = up ? 0.09 : 0.19;
      const held = self.tag === HOLDING || [...s.players.values()].some((q) => q.tag === HOLDING && q.hold === (this.k.watch?.focus ?? this.k.me)), long = (7.4 + (open ? 3.6 : 0) + (held ? 1.2 : 0)) * wide, need = Math.max(0, ty - p.z + 7) * smooth(34, 12, z), front = Math.max(0, Math.min(12, ty - p.z + 1)) * smooth(34, 12, z); let tip = 0.2 + 0.26 * smooth(1, 12, z) + 0.6 * smooth(8, 60, z);
      // Steep enough to see where you come down as well, and the target when that is on this side of you.
      for (let i = 0; i < 4; i++) { const az = Math.max(Math.cos(tip) * long, need), gap = Math.atan2(z + 0.9 + Math.sin(tip) * long, Math.max(2, az - front)) - below - over - tip; if (gap > 0) tip = Math.min(1.34, tip + gap); }
      // While somebody hangs on a leg you can't open anyway, so then you see who it is.
      if (held) tip += (Math.min(tip, 0.62) - tip) * smooth(16, 26, z);
      const look = Math.max(-1, Math.min(1, (tx - p.x) * 0.12)) * (up ? 0.9 : 2.4) * smooth(40, 14, z), soft = V.on ? 1 - Math.exp(-6 * dt) : 1; V.on = true; V.tip += (tip - V.tip) * soft; V.long += (long - V.long) * soft; V.side += ((held ? 3.4 : 0) - V.side) * soft; V.look += (look - V.look) * soft;
      const az = Math.max(Math.cos(V.tip) * V.long, need), cy = Math.max(2.1, z + 0.9 + Math.sin(V.tip) * V.long), flatFar = Math.hypot(V.side, az), pitch = Math.atan2(cy - z - 0.9, flatFar) + over, x = p.x + V.look, f = 10, sx = V.side / flatFar, sz = az / flatFar;
      const H = this.high, k = self.tag === WAITING && on < 0 ? 0 : smooth(0.35, 1.5, on), near = 9.6 * wide, px = p.x * 0.3, cx = x + V.side, cz = p.z + az; if (self.tag === WAITING) V.on = false;
      from = [px + (cx - px) * k, H + 2.5 + (cy - H - 2.5) * k, near + (cz - near) * k]; const q = [cx - sx * Math.cos(pitch) * f, cy - Math.sin(pitch) * f, cz - sz * Math.cos(pitch) * f], w = [px, H + 1.5, -2]; to = [w[0] + (q[0] - w[0]) * k, w[1] + (q[1] - w[1]) * k, w[2] + (q[2] - w[2]) * k]; from[1] = Math.max(2.1, from[1]);
    }
    // Along with your own fall at once, and everything else smoothly.
    const free = !calm && self.tag !== WAITING && on > 1.5, cut = !E.on || Math.abs(from[1] - E.y) > 45, q = cut || free ? 1 : 1 - Math.exp(-(calm ? 5.6 : 8.4) * dt) * (calm ? 1 : 1 - smooth(0.6, 1.5, on)), was = E.on ? E.y : from[1]; E.on = true;
    E.x += (from[0] - E.x) * q; E.z += (from[2] - E.z) * q; E.y = free ? from[1] : was + (from[1] - was) * q; E.tx += (to[0] - E.tx) * q; E.tz += (to[2] - E.tz) * q; E.ty = free ? to[1] : E.ty + (to[1] - E.ty) * q;
    return { from: [E.x, E.y, E.z], to: [E.tx, E.ty, E.tz] };
  }
  override textAt(x: number, y: number): [number, number, number] { let z = 0, best = 4; for (const id of this.k.state().players.keys()) { const a = this.k.actor(id); if (!a?.alive) continue; const d = Math.hypot(a.x - x, a.y - y); if (d < best) { best = d; z = a.z; } } return [x, z + 2.2, y]; }
  override event(f: Fx): boolean {
    if (f.k !== "do") return false;
    const F = this.k.fx, mine = f.id === this.k.me, me = this.k.actor(this.k.me), near = mine ? 1 : me ? 0.5 * Math.max(0, 1 - Math.abs((this.k.actor(f.id)?.z ?? 0) - me.z) / 40) + 0.08 : 0.35, col = this.k.color(f.id);
    if (f.what === "land") this.down.set(f.id, 0);
    if (f.what === "crash") this.down.set(f.id, 0);
    if (f.what === "jump") { sound("whoom", 0.5); noise("cheer", 0.35, 1.25); play("throw", 0.8, 2); noise("whoosh", 0.8, 0.7); if (kindOf(this.k.state().beat) === FAST) play("dash", 0.7, 2); }
    if (f.what === "open") { this.opened.set(f.id, f.n); noise("flap", near, 1); play("wall", near * 0.6, 1); this.bits.throw(f.x, f.n + 2.4, f.y, 8, "#ffffff", { speed: 5, up: 3, size: 0.1, life: 0.4 }); if (mine) F.shake(0.4); }
    if (f.what === "cut") { this.opened.delete(f.id); play("throw", near, 1.4); noise("whoosh", near * 0.6, 1); this.bits.throw(f.x, f.n + 2.4, f.y, 10, col, { speed: 4, up: 6, size: 0.14, life: 0.7 }); if (mine) F.shake(0.25); }
    if (f.what === "grab") { play("chip", near + 0.2, 1.4); noise("boing", near, 1.3); }
    if (f.what === "stuck") { const v = this.k.actor(f.id); if (v) v.own.slip = 1; play("boo", near, 1); if (mine) F.shake(0.3); }
    if (f.what === "ring") { noise("coin", near + 0.15); this.bits.throw(f.x, f.n, f.y, 14, "#ffd23e", { speed: 7, up: 4, size: 0.12, life: 0.5 }); F.ring(f.x, f.y, 3, "#ffe27a", 0.3, f.n); if (mine) F.shake(0.12); }
    if (f.what === "bowl" || f.what === "aboard") { const v = this.k.actor(f.id); if (v) { v.own.arc = 1; if (f.what === "bowl") v.hero.act("hit"); } noise("boing", near * 0.7, 1.2); if (f.what === "bowl") F.star(f.x, 1, f.y, 0.5); }
    if (f.what === "goose") { noise("goose", near + 0.2); this.bits.throw(f.x, f.n + 0.8, f.y, 22, "#ffffff", { speed: 4, up: 4, size: 0.17, life: 1.2, gravity: 3, flat: 0.25 }); if (mine) { F.shake(0.5); buzz(80); } }
    if (f.what === "boing") { noise("boing", near + 0.1, 0.7); for (const t of this.k.state().things.values()) if (t.kind === "balloon") F.ring(f.x, f.y, 2.6, "#ffffff", 0.35, f.n); this.root.traverse((o) => { if (o.userData.o && o.userData.hit !== undefined) o.userData.hit = 1; }); if (mine) F.shake(0.35); }
    if (f.what === "land") { noise("thud", near * 0.6, 1.4); F.dust(f.x, f.y, 6, { color: "#cfe0a0", speed: 3 }); }
    if (f.what === "bull" || f.what === "on") { const b = f.what === "bull"; this.land.crowd.joy = b ? 2.4 : 1.2; noise("cheer", b ? 0.7 : 0.4); if (b) { F.confetti(f.x, 1, f.y, 44, { up: 9, speed: 5 }); F.ring(f.x, f.y, 3.4, "#ffd23e", 0.5); if (mine) play("win", 0.7); } }
    if (f.what === "land" || f.what === "crash") {
      if (f.what === "crash") this.opened.delete(f.id);
      const low = [...this.opened].sort((a, b) => a[1] - b[1])[0], who = low && this.k.state().players.get(low[0]);
      this.best = who ? `${low[0] === this.k.me ? "You" : who.name} opened last, at ${Math.round(low[1])} m` : "";
    }
    if (f.what === "crash") {
      this.land.crowd.joy = 0.6; noise("ooh", 0.5); sound("plop", near + 0.3); play("smash", near + 0.2, 2); play("boom", near * 0.7); F.ring(f.x, f.y, 3, "#e8d8a8", 0.4);
      this.bits.throw(f.x, 0.3, f.y, 22, "#7a5236", { speed: 6, up: 9, size: 0.16, life: 0.9 }); this.bits.throw(f.x, 0.3, f.y, 10, "#6fae3c", { speed: 5, up: 7, size: 0.13, life: 1 }); this.bits.throw(f.x, 0.3, f.y, 8, col, { speed: 5, up: 7, size: 0.12, life: 0.9 }); F.dust(f.x, f.y, 8, { color: "#d8c49a", speed: 5, size: 0.8 }); if (mine) { F.shake(1); buzz(200); }
    }
    return true;
  }
  override buttons(p: Player): [string, string] {
    if (this.holder(p)) return ["Shake", ""];
    if (p.tag === HOLDING) return ["Open", "Hold"];
    if (p.tag === OPEN) return [p.z > this.spare() ? "Cut loose" : "", ""];
    return p.tag >= OPEN ? ["", ""] : ["Open", "Grab"];
  }
  /** Above this height somebody under a parachute can still fall again. */
  private spare(): number { const C = this.k.content().chute.main; return openingHeight(C, this.k.state().beat) + C.spare; }
  override how(): [string, string] { return ["Open your parachute", "Hold to grab somebody"]; }
  /** Does somebody hang on your leg? */
  private held = false;
  private holder(p: Player): Player | undefined { for (const q of this.k.state().players.values()) if (q.tag === HOLDING && this.k.state().players.get(q.hold) === p) return q; return undefined; }
  /** While somebody holds you, the button fills up until you are free. Every press helps. */
  override ready(p: Player, b: 0 | 1): number { const by = b ? undefined : this.holder(p); if (by) return Math.max(0, Math.min(0.99, 1 - by.meter / this.k.content().chute.main.holdTime)); return b ? 1 - p.dashCd / Math.max(0.1, this.k.content().chute.main.grabPause) : p.tag === WAITING ? 0 : p.tag === OPEN ? Math.max(0, 1 - p.meter / Math.max(0.1, this.k.content().chute.main.loose)) : p.tag === FALLING ? this.clear() : 1; }
  /** How far you are from the plane: 1 is far enough to open. */
  private clear(): number { const C = this.k.content().chute.main; return C.clear ? Math.max(0, Math.min(1, (this.k.state().clock - C.wait) / C.clear)) : 1; }
  /** How much this jump was worth, counting up over your head. */
  override plate(p: Player): string {
    if (p.tag < LANDED) return ""; let id = ""; for (const [k, q] of this.k.state().players) if (q === p) id = k;
    const t = this.down.get(id); if (t === undefined || t < 0.15) return ""; const won = p.score - (this.before.get(id) ?? p.score); return won > 0.5 ? `+${Math.round(won * smooth(0.15, 1, t))}` : "";
  }
  override score(p: Player): string { return String(Math.round(p.score)); }
  override status(p?: Player): string {
    if (!p) return "";
    const s = this.k.state(), kind = kindOf(s.beat), jumps = this.k.content().chute.main.jumps;
    if (p.tag === WAITING) return s.beat === jumps - 1 ? "Last jump! It counts double" : this.high < this.k.content().chute.main.high * 0.75 ? "Low plane! Be quick" : s.beat === 1 ? "Purple is small, and worth more" : kind === CLOUDS ? "Clouds! Listen for the beeps" : kind === FAST ? "This time you fall faster" : kind === WIND ? "Windy! Steer against it" : `Jump ${s.beat + 1} of ${jumps}`;
    if (this.holder(p)) return "Tap Shake to get free!";
    if (p.tag === FALLING || p.tag === HOLDING) {
      if (kind === CLOUDS) return "Listen for the beeps!";
      const C = this.k.content().chute.main, left = p.z - openingHeight(C, s.beat);
      if (left <= p.vz * C.openWarn) return "Open now!";
      if (left <= p.vz * 1.4) return "Get ready to open";
      return `${Math.round(p.z / 10) * 10} m`;
    }
    if (p.tag === OPEN && p.z > this.spare() + 12) return "Too early! Cut loose and fall again";
    if (p.tag === OPEN) return this.steered < 1.2 ? "Steer to the target" : "";
    return p.tag === CRASHED ? "Too late!" : this.best;
  }
}

/** A round parachute. Its middle is between your shoulders: two straps go up past your ears, and from there all lines spread out. */
function canopy(color: string): THREE.Group {
  const c = new Craft(), N = 12, at: number[] = [], rgb: number[] = [], index: number[] = [], a = new THREE.Color(color), b = new THREE.Color("#fffaf0"), S = 6, V = 8, HIGH = 2.55;
  for (let i = 0; i < N; i++) for (let u = 0; u <= S; u++) for (let v = 0; v <= V; v++) { const f = u / S, q = ((i + f) / N) * 6.283, e = v / V, w = 0.07 + e * 1.5, bulge = 1 + 0.07 * Math.sin(f * Math.PI) * e, r = Math.sin(Math.min(1.75, w)) * 2.15 * bulge, y = HIGH + Math.cos(w) * 1.55 * bulge + (v === V ? 0.16 * Math.sin(f * Math.PI) : 0); at.push(Math.cos(q) * r, y, Math.sin(q) * r); (i % 2 ? b : a).toArray(rgb, rgb.length); if (u < S && v < V) { const k = at.length / 3 - 1; index.push(k, k + V + 1, k + 1, k + 1, k + V + 1, k + V + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3)); g.setIndex(index); g.computeVertexNormals();
  const m = solid({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.65, emissive: color, emissiveIntensity: 0.12 }), o = new THREE.Mesh(g, m); o.castShadow = true; o.userData.free = () => { g.dispose(); m.dispose(); };
  const knot = (s: number): [number, number, number] => [s * 0.62, 1.12, 0.05];
  for (const s of [-1, 1]) c.line("#3a4258", [[s * 0.2, -0.08, 0.02], [s * 0.42, 0.42, 0], knot(s)], 0.036, 8, 6).ball("#ffd23e", ...knot(s), 0.075);
  for (let i = 0; i < N; i++) { const q = ((i + 0.5) / N) * 6.283, s = Math.cos(q) > 0 ? 1 : -1; c.line("#fffaf0", [knot(s), [Math.cos(q) * 2.14, HIGH + 0.08, Math.sin(q) * 2.14]], 0.014, 1, 4); }
  const l = c.mesh(0); l.castShadow = false;
  // What is left of it when it would hide something.
  const edge = new THREE.TorusGeometry(2.14, 0.045, 6, 48).rotateX(Math.PI / 2), em = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8 }), rim = new THREE.Mesh(edge, em); rim.position.y = HIGH + 0.1; rim.visible = false; rim.userData.free = () => { edge.dispose(); em.dispose(); };
  const out = new THREE.Group(); out.add(o, l, rim); return out;
}
/** Two loose ends of cloth for everybody, which flap in the air that rushes past. One draw call. */
class Scarves {
  readonly mesh: THREE.Mesh; private at: THREE.BufferAttribute; private rgb: THREE.BufferAttribute; private who: { c: THREE.Color; key: string; x: number; y: number; z: number; up: number; on: number }[];
  private static L = 7; private gone: boolean[] = [];
  constructor(private max: number) {
    const L = Scarves.L, g = new THREE.BufferGeometry(), index: number[] = []; this.who = Array.from({ length: max / 2 }, () => ({ c: new THREE.Color(), key: "", x: 0, y: 0, z: 0, up: 0, on: 0 })); this.at = new THREE.BufferAttribute(new Float32Array(max * L * 2 * 3), 3); this.rgb = new THREE.BufferAttribute(new Float32Array(max * L * 2 * 3), 3);
    for (let s = 0; s < max; s++) for (let i = 0; i + 1 < L; i++) { const k = (s * L + i) * 2; index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    g.setAttribute("position", this.at); g.setAttribute("color", this.rgb); g.setIndex(index); const m = solid({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8, flatShading: true }); this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.userData.free = () => { g.dispose(); m.dispose(); };
  }
  set(i: number, color: string, x: number, y: number, z: number, up: number, on: number): void { const w = this.who[i]; if (!w) return; if (w.key !== color) { w.key = color; w.c.set(color).offsetHSL(0.04, 0.1, 0.12); } w.x = x; w.y = y; w.z = z; w.up += (up - w.up) * 0.2; w.on = on; }
  update(t: number, blow: number): void {
    const L = Scarves.L; for (let s = 0; s < this.max; s++) { const w = this.who[s >> 1]; if (w.on < 0.01) { if (this.gone[s]) continue; this.gone[s] = true; for (let i = 0; i < L * 2; i++) this.at.setXYZ(s * L * 2 + i, 0, -500, 0); continue; } this.gone[s] = false; const side = s % 2 ? 1 : -1; for (let i = 0; i < L; i++) { const e = i / (L - 1), far = e * (0.75 + 0.35 * (s % 2)) * w.on, k = (s * L + i) * 2, wave = Math.sin(t * (16 + side * 2) - e * 6 + s) * 0.16 * e, x = w.x + side * (0.1 + e * 0.12) + wave + blow * far * 0.05, y = w.y + far * (w.up * 1.9 - (1 - w.up) * 0.75), z = w.z - 0.25 - far * 0.25 + Math.cos(t * 13 - e * 5 + s) * 0.09 * e; const h = 0.085 * w.on; this.at.setXYZ(k, x - h, y, z); this.at.setXYZ(k + 1, x + h, y, z + 0.03); const d = i % 2 ? 1 : 0.8; for (const q of [k, k + 1]) this.rgb.setXYZ(q, w.c.r * d, w.c.g * d, w.c.b * d); } }
    this.at.needsUpdate = this.rgb.needsUpdate = true;
  }
}
/** A disc that is dark in the middle and nothing at the edge, to multiply with what is below. */
function soft(): THREE.BufferGeometry {
  const N = 28, R = 6, at: number[] = [], rgb: number[] = [], index: number[] = []; for (let r = 0; r <= R; r++) for (let i = 0; i < N; i++) { const a = (i / N) * 6.283, d = r / R, k = 1 - 0.5 * (1 - d * d) ** 1.5; at.push(Math.cos(a) * d, 0, Math.sin(a) * d); rgb.push(k * 0.98, k, k); if (r < R) { const o = r * N + i, q = r * N + ((i + 1) % N); index.push(o, q, o + N, q, q + N, o + N); } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3)); g.setIndex(index); return g;
}
