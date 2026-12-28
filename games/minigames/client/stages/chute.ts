import * as THREE from "three";
import { play } from "../../../../core/client/audio.ts";
import { software, solid } from "../../../../core/client/device.ts";
import type { Mood } from "../../../../core/client/film.ts";
import { LOOKS } from "../../../../core/client/light.ts";
import { dice } from "../../../../core/client/nature.ts";
import type { StudioOptions } from "../../../../core/client/studio.ts";
import { CART, CLOUDS, CRASHED, FALLING, FAST, GOLD, HOLDING, kindOf, LANDED, OPEN, WAITING, WIND, windOf } from "../../rules/chute.ts";
import type { Fx, Player, Thing } from "../../schema.ts";
import type { HeroPose } from "../hero.ts";
import { mat, paint, put, G } from "../shapes.ts";
import { model } from "../models.ts";
import { sound } from "../sounds.ts";
import { Stage, type Actor, type Place, type Shot } from "../stage.ts";
import { Country } from "./country.ts";
import { Clouds, Craft, Herd, noise, shine } from "./craft.ts";

const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Out of a plane, through the clouds, and down to a fair in a meadow. */
export class ChuteStage extends Stage {
  override readonly fixed = true;
  override readonly mood: [Mood, StudioOptions] = ["day", { look: { key: "#ffe9bd", power: 3.9, from: [-0.6, 0.8, 0.42], sky: "#a9ccff", ground: "#8a9a62", fill: 1, top: "#2f7fdc", mid: "#6ab6f2", horizon: "#d2e9f2", low: "#bcdcea", haze: "#c3e0ee", hazeFrom: 95, hazeTo: 390, clouds: 0.9 }, grade: { tilt: 0 } }];
  private land!: Country; private plane = new THREE.Group(); private props: THREE.Mesh[] = []; private lamp!: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private deck!: Clouds; private target = new THREE.Group(); private faces: THREE.Mesh[] = []; private wheels!: THREE.Mesh;
  private body!: Herd; private wings!: Herd; private lines!: Herd; private scarf!: Scarves; private holes!: Herd; private pits: { x: number; z: number }[] = [];
  private outer!: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; private inner!: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; private shade!: Herd;
  private eye = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, on: false };
  private beep = 0; private wind = 0; private done = 0; private jump = -1; private best = ""; private wagon: Thing | null = null;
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
    const thin = new THREE.RingGeometry(0.86, 1, 56).rotateX(-Math.PI / 2), wide = new THREE.RingGeometry(0.78, 1, 48).rotateX(-Math.PI / 2); this.outer = new THREE.Mesh(thin, paint("#ffffff", 0.95)); this.inner = new THREE.Mesh(wide, paint("#ffffff", 0.95)); for (const o of [this.outer, this.inner]) { (o.material as THREE.MeshBasicMaterial).fog = false; (o.material as THREE.MeshBasicMaterial).depthTest = false; o.renderOrder = 3; o.userData.free = () => o.geometry.dispose(); root.add(o); }
    this.shade = new Herd(new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2), 32, paint("#16301a", 0.34)); this.shade.mesh.castShadow = false; root.add(this.shade.mesh);
    // Geese
    const g = new Craft().ball("#fbf7ee", 0, 0, 0, [0.62, 0.3, 0.28]).ball("#c9bda8", -0.2, 0.06, 0, [0.5, 0.26, 0.26]).ball("#fbf7ee", -0.62, 0.06, 0, [0.26, 0.09, 0.2]).line("#4a3e3a", [[0.45, 0.06, 0], [0.85, 0.16, 0], [1.2, 0.3, 0]], 0.1).ball("#3a302e", 1.3, 0.36, 0, [0.19, 0.16, 0.15]).ball("#fbf7ee", 1.24, 0.31, 0, [0.12, 0.1, 0.16]).pole("#f0962e", 1.52, 0.32, 0, 0.07, 0.26, 0.02, [0, 0, -Math.PI / 2]).ball("#f0962e", -0.55, -0.16, 0.1, [0.16, 0.04, 0.05]).ball("#f0962e", -0.55, -0.16, -0.1, [0.16, 0.04, 0.05]).done(0.2);
    this.body = new Herd(g, 8); this.wings = new Herd(new Craft().ball("#e2d8c4", 0, 0, 0.55, [0.36, 0.05, 0.6]).ball("#8a7a6c", -0.06, 0, 1.2, [0.27, 0.045, 0.6]).ball("#3f3634", -0.12, 0, 1.6, [0.17, 0.035, 0.36]).done(0.1), 16); root.add(this.body.mesh, this.wings.mesh);
    // Air that rushes past
    this.lines = new Herd(new THREE.BoxGeometry(0.022, 2.4, 0.022), 90, new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.42, depthWrite: false, fog: false })); this.lines.mesh.castShadow = false; root.add(this.lines.mesh);
    this.scarf = new Scarves(32); root.add(this.scarf.mesh);
    const hole = new Craft().ball("#4a3020", 0, 0.03, 0, [0.72, 0.05, 0.72]); for (let i = 0; i < 13; i++) { const a = (i / 13) * 6.283, s = 0.2 + (i % 3) * 0.06; hole.ball(i % 3 ? "#7a5236" : "#5e9a3a", Math.cos(a) * 0.82, 0.05, Math.sin(a) * 0.82, [s * 1.2, s, s * 1.2], [i, 0, 0], true); } this.holes = new Herd(hole.done(0.4), 16); root.add(this.holes.mesh);
  }
  private build_plane(H: number): void {
    const c = new Craft(), R = 3.7, inside = (g: THREE.BufferGeometry) => { const i = g.index!, n = g.getAttribute("normal"); for (let k = 0; k < i.count; k += 3) { const a = i.getX(k + 1); i.setX(k + 1, i.getX(k + 2)); i.setX(k + 2, a); } for (let k = 0; k < n.count; k++) n.setXYZ(k, -n.getX(k), -n.getY(k), -n.getZ(k)); return g; }, tube = (a: number, b: number, l: number) => new THREE.CylinderGeometry(a, b, l, 40, 1, true).rotateX(Math.PI / 2);
    c.add(tube(R, R, 11), "#f6f2e8", 0, 2.1, -4).add(tube(R + 0.02, R + 0.02, 0.7), "#ff6a3c", 0, 2.1, 0.3).add(tube(R + 0.02, R + 0.02, 0.5), "#ffc83c", 0, 2.1, -0.4).add(new THREE.SphereGeometry(R, 36, 20), "#f6f2e8", 0, 2.1, -9.4, [0, 0, 0], 1, 1, 1.4);
    c.add(inside(tube(R - 0.2, R - 0.2, 11)), "#7f94a8", 0, 2.1, -4).add(new THREE.RingGeometry(R - 0.2, R, 40), "#ffffff", 0, 2.1, 1.5).add(new THREE.CircleGeometry(R, 32), "#5a7088", 0, 2.1, -8.8);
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
    this.lamp = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 12), new THREE.MeshBasicMaterial({ color: "#ff3a2a" })); this.lamp.position.set(0, 5.05, 1.35); this.lamp.userData.free = () => { this.lamp.geometry.dispose(); this.lamp.material.dispose(); }; this.plane.add(this.lamp);
  }
  /** Three faces: red and white cloth, the same on a wagon behind a cow, and gold. */
  private build_target(size: number): void {
    const face = (cols: string[], high: number) => { const c = new Craft(), r = [1, 0.79, 0.58, 0.36, 0.14]; r.forEach((q, i) => c.pole(cols[i % cols.length], 0, high + i * 0.012, 0, q * size, 0.09, q * size, undefined, 48)); for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.283; c.ball(i % 2 ? "#ffffff" : cols[1 % cols.length], Math.cos(a) * size, high + 0.05, Math.sin(a) * size, 0.13); } return c; };
    this.faces = [face(["#ffffff", "#ff4a3c", "#ffffff", "#ff4a3c", "#ffd23e"], 0.06).mesh(0), face(["#ffffff", "#3f9bff", "#ffffff", "#3f9bff", "#ffd23e"], 0.06).mesh(0), face(["#ffd23e", "#ff8a1e", "#ffe88a", "#ff8a1e", "#ffffff"], 0.06).mesh(0, shine)];
    const w = new Craft(); w.box("#a8683c", 0, -0.02, 0, size * 1.75, 0.1, size * 1.1).line("#c89058", [[size, 0.2, 0], [size + 0.8, 0.5, 0], [size + 1.4, 0.95, 0]], 0.05); for (const s of [-1, 1]) for (const x of [-1, 1]) w.pole("#c04a38", x * size * 0.66, 0.42, s * size * 0.93, 0.42, 0.14, 0.42, [Math.PI / 2, 0, 0]).pole("#ffd23e", x * size * 0.66, 0.42, s * size * 0.94, 0.15, 0.18, 0.15, [Math.PI / 2, 0, 0]); this.wheels = w.mesh(0.2);
    this.target.add(...this.faces, this.wheels); this.root.add(this.target);
  }

  override thing(t: Thing): THREE.Object3D | null {
    if (t.kind === "ring") { const g = new THREE.Group(), a = new THREE.Mesh(new THREE.TorusGeometry(t.r, 0.17, 12, 56).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffc21e").multiplyScalar(1.25), fog: false })), b = new THREE.Mesh(new THREE.TorusGeometry(t.r + 0.24, 0.05, 8, 48).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#fff3b0", fog: false })), c = new Craft(); for (let i = 0; i < 8; i++) { const q = (i / 8) * 6.283; c.ball("#fff8d0", Math.cos(q) * t.r, 0, Math.sin(q) * t.r, 0.24); } const s = c.mesh(0, shine); g.add(a, b, s); for (const o of [a, b]) o.userData.free = () => { o.geometry.dispose(); o.material.dispose(); }; g.userData.s = 1; return g; }
    if (t.kind !== "balloon") return null;
    const c = new Craft(), cols = [["#ff5a4a", "#ffd23e"], ["#4a9bff", "#ffffff"], ["#ff8fc8", "#fff3d6"], ["#5ac07a", "#ffe27a"]][t.n % 4], N = 14;
    for (let i = 0; i < N; i++) { const q = (i / N) * 6.283, g = new THREE.SphereGeometry(t.r, 4, 16, q, 6.283 / N, 0, 2.55), p = g.getAttribute("position"); for (let k = 0; k < p.count; k++) { const a = Math.atan2(p.getZ(k), p.getX(k)), f = (((a - q) % (6.283 / N)) + 6.283 / N) % (6.283 / N), b = 1 + 0.045 * Math.sin((f / (6.283 / N)) * Math.PI); p.setX(k, p.getX(k) * b); p.setZ(k, p.getZ(k) * b); if (p.getY(k) < 0) p.setY(k, p.getY(k) * 1.22); } g.computeVertexNormals(); c.add(g, cols[i % 2], 0, 0, 0); }
    c.pole("#c89058", 0, -t.r * 1.9, 0, t.r * 0.26, t.r * 0.36, t.r * 0.21, undefined, 14).pole("#8a5a34", 0, -t.r * 1.72, 0, t.r * 0.28, 0.12, t.r * 0.28, undefined, 14); for (let i = 0; i < 6; i++) { const q = (i / 6) * 6.283; c.line("#fff3d6", [[Math.cos(q) * t.r * 0.25, -t.r * 1.72, Math.sin(q) * t.r * 0.25], [Math.cos(q) * t.r * 0.53, -t.r * 1.02, Math.sin(q) * t.r * 0.53]], 0.025); } c.ball("#f6c9a0", 0.2, -t.r * 1.5, 0, 0.24).ball("#3f8fd0", 0.2, -t.r * 1.68, 0, [0.26, 0.3, 0.24]).ball("#5a3a34", 0.2, -t.r * 1.46, -0.04, [0.25, 0.22, 0.24]);
    const g = new THREE.Group(), o = c.mesh(0.15); g.add(o); g.userData.o = o; return g;
  }
  override moveThing(t: Thing, o: THREE.Object3D, dt: number): void {
    if (t.kind === "ring") { const u = o.userData; u.s += ((t.n ? 1 : 0) - u.s) * Math.min(1, dt * (t.n ? 6 : 14)); o.visible = u.s > 0.03; o.scale.setScalar(t.n ? u.s * (1 + 0.05 * Math.sin(this.time * 5 + t.a)) : 1.7 - u.s * 0.7); o.rotation.set(Math.sin(this.time * 1.3 + t.a) * 0.12, this.time * 1.4, Math.cos(this.time * 1.1 + t.a) * 0.12); }
    if (t.kind === "balloon") { const u = o.userData; u.hit = Math.max(0, (u.hit ?? 0) - dt * 1.8); const w = Math.sin(u.hit * 16) * 0.2 * u.hit; u.o.scale.set(1 + w, 1 - w, 1 + w); o.rotation.y = this.time * 0.15; }
  }

  override player(a: Actor, p: Player, pose: HeroPose, dt: number): void {
    const own = a.own, color = this.k.color(a.id), S = this.k.state();
    if (!own.chute) {
      own.chute = canopy(color); own.cloth = own.chute.children[0].material; this.root.add(own.chute); own.grown = 0; own.speed = 0; own.pack = new THREE.Group(); a.hero.gear.add(own.pack);
      if (!model(own.pack, "pack", color, -0.38, 0.95, 0)) put(own.pack, G.box, mat(color), -0.36, 0.95, 0, [0.28, 0.5, 0.42]);
      put(own.pack, G.box, mat("#2a3048"), 0.27, 1.52, 0, [0.1, 0.02, 0.02]).visible = false; own.n = 0; for (const id of S.players.keys()) { if (id === a.id) break; own.n++; }
    }
    const open = p.tag === OPEN || (p.tag === LANDED && a.z > 0.5), calm = p.tag === LANDED || p.tag === CRASHED;
    // It pops open, wider than it should be, and swings back.
    if (dt > 0) { own.speed += ((open ? 1 : 0) - own.grown) * (open ? 210 : 90) * dt; own.speed *= Math.exp(-(open ? 9 : 14) * dt); own.grown = Math.max(0, own.grown + own.speed * dt); }
    const g = own.grown, c = own.chute as THREE.Group; c.visible = g > 0.04 && !(calm && !open && g < 0.1); own.pack.visible = !open;
    if (a.id === this.k.me) { const see = open && a.z > 13; own.cloth.transparent = see || own.cloth.opacity < 0.98; own.cloth.opacity += ((see ? 0.42 : 1) - own.cloth.opacity) * Math.min(1, dt * 5); }
    const heavy = p.tag === OPEN && p.pace > 1 ? 0.78 : 1; own.heavy = (own.heavy ?? 1) + (heavy - (own.heavy ?? 1)) * Math.min(1, dt * 8);
    c.position.set(a.x, a.z + 1.15 * pose.size, a.y); c.scale.set((0.12 + g * 0.88) * own.heavy, 1.25 - g * 0.25, (0.12 + g * 0.88) * own.heavy); own.bank = (own.bank ?? 0) + (p.mx * 0.055 - (own.bank ?? 0)) * Math.min(1, dt * 5); own.dip = (own.dip ?? 0) + (p.my * 0.05 - (own.dip ?? 0)) * Math.min(1, dt * 5); c.rotation.set(-own.dip + Math.sin(this.time * 1.7 + own.n) * 0.05, own.n, -own.bank + Math.sin(this.time * 1.4 + own.n * 2) * 0.06, "ZXY");
    pose.speed = 0; const front = Math.PI / 2 - Math.max(-0.8, Math.min(0.8, p.mx * 0.12));
    if (p.tag === WAITING) { pose.aim = front + Math.sin(this.time * 0.7 + own.n * 3) * 0.2; if (S.phase === "playing") a.hero.obj.position.y += Math.sin(this.time * 9 + own.n) * 0.015; }
    const held = [...S.players.values()].some((q) => q.tag === HOLDING && q.hold === a.id);
    if (p.tag === FALLING) { pose.body = "fall"; pose.aim = front; pose.lean = -0.62 * smooth(4, 20, a.z) - 0.1 + p.my * 0.05 + Math.sin(this.time * 3 + own.n) * 0.08; pose.spin = held ? Math.sin(this.time * 17) * 0.4 : Math.sin(this.time * 5 + own.n * 3) * 0.12; if (p.stun > 0) { own.tumble = (own.tumble ?? 0) + dt * 13; pose.spin = own.tumble; pose.lean = own.tumble * 0.7; } }
    if (p.tag === HOLDING) { pose.arms = "up"; pose.lean = 0.2; pose.body = "fall"; pose.aim = own.n % 2 ? -0.6 : Math.PI + 0.6; pose.spin = Math.sin(this.time * 11 + own.n) * 0.3; if (Math.random() < dt * 9) this.k.fx.burst(a.x, a.z + 1.6, a.y + 0.4, 1, "#ffe27a", { speed: 2.5, up: 3, size: 0.16 }); }
    if (open) { pose.body = "fall"; pose.lean = -0.12 + p.my * 0.02; pose.arms = "up"; pose.aim = front; pose.spin = Math.sin(this.time * 1.6 + own.n) * 0.14; }
    // Head first in the grass, with kicking legs.
    const stuck = p.tag === CRASHED && a.z < 0.1;
    a.hero.obj.rotation.z = stuck ? Math.PI : 0;
    if (stuck) { pose.body = "stand"; pose.speed = Math.sin(this.time * 1.7 + own.n) > -0.4 ? 8 : 0; pose.lean = Math.sin(this.time * 9) * 0.08; pose.arms = "up"; pose.aim = Math.PI / 2; a.hero.obj.position.y = 1.12 * pose.size; }
    if (p.tag === LANDED && a.z < 0.1 && S.phase === "playing") { pose.body = "cheer"; pose.aim = Math.PI / 2; }
    if (calm && !stuck && this.wagon && Math.hypot(a.x - this.wagon.x, a.y - this.wagon.y) < this.wagon.r) a.hero.obj.position.y += 0.8;
    const flying = p.tag === FALLING || p.tag === HOLDING;
    this.scarf.set(own.n % 16, color, a.x, a.z + (flying ? 1.25 : 1.2) * pose.size, a.y - 0.12 - (flying ? 0.6 * smooth(4, 20, a.z) : 0), flying ? 1 : open ? 0.35 : 0, stuck ? 0 : 1);
  }
  override away(a: Actor): void { if (a.own.chute) { a.own.chute.visible = false; this.scarf.set((a.own.n ?? 0) % 16, "#fff", 0, 0, 0, 0, 0); } }

  override update(dt: number): void {
    super.update(dt);
    const s = this.k.state(), C = this.k.content().chute.main, self = s.players.get(this.k.me), a = this.k.actor(this.k.me), playing = s.phase === "playing", gone = playing ? Math.max(0, s.clock - C.wait) : 0, t = this.time, F = this.k.fx, kind = kindOf(s.beat);
    if (s.beat !== this.jump) { this.jump = s.beat; this.opened.clear(); this.best = ""; this.pits = []; }
    this.plane.position.set(Math.sin(t * 0.7) * 0.05, C.high + Math.sin(t * 1.5) * 0.06 + gone * gone * 2, -gone * gone * 9); this.plane.rotation.set(-Math.min(0.2, gone * 0.12), 0, Math.sin(t * 0.9) * 0.012); this.plane.visible = gone < 3.2;
    for (const [i, o] of this.props.entries()) o.children[0].rotation.z = t * 38 + i;
    this.lamp.material.color.set(gone > 0 ? "#5aff8a" : Math.sin(t * 9) > 0 ? "#ff3a2a" : "#a01c14");
    this.deck.mesh.visible = kind === CLOUDS;
    // Things in the air
    let n = 0, w = 0, target: Thing | undefined; for (const o of s.things.values()) { if (o.kind === "target") target = o; if (o.kind !== "goose" || n > 7) continue; const f = Math.sin(t * 9 + n * 1.3) * 0.75, y = o.z - Math.sin(t * 9 + n * 1.3) * 0.12; this.body.set(n, o.x, y, o.y, -o.a, 1.35); for (const side of [0, 1]) this.wings.set(w++, o.x, y + 0.1, o.y, -o.a, 1.35, 1.35, side ? 1.35 : -1.35, side ? -f : f, 0); n++; } this.body.show(n); this.wings.show(w);
    // The target, which looks bigger than it is as long as you are still high.
    this.wagon = target?.n === CART ? target : null; const h = a && self?.alive ? a.z : 0; if (target) {
      const k = 1 + smooth(14, C.high, h) * 1.5; this.target.position.set(target.x, target.n === CART ? 0.62 : 0.02, target.y); this.target.rotation.y = -target.a; this.target.scale.set((k * target.r) / C.target, 1, (k * target.r) / C.target); this.faces.forEach((f, i) => (f.visible = i === (target.n === GOLD ? 2 : target.n === CART ? 1 : 0))); this.wheels.visible = target.n === CART; this.wheels.position.y = target.n === CART ? -0.62 : 0; this.faces[1].position.y = 0.1;
      if (target.n === GOLD && Math.random() < dt * 14) F.sparks(target.x + (Math.random() - 0.5) * 5, 0.3, target.y + (Math.random() - 0.5) * 5, 1, "#ffe88a", { speed: 1, up: 5 });
      this.land.update(t, dt, target.n === CART ? { x: target.x + Math.cos(target.a) * (target.r + 2.1), z: target.y + Math.sin(target.a) * (target.r + 2.1), a: target.a } : null, s.r);
    } else this.land.update(t, dt, null, s.r);
    // Where everybody comes down
    n = 0; for (const [id, p] of s.players) { const b = this.k.actor(id); if (!b || !p.alive || !p.inGame || n > 31 || p.tag === WAITING || b.z < 0.4) continue; const q = 0.55 + b.z * 0.012; this.shade.set(n++, b.x, 0.16, b.y, 0, q); } this.shade.show(n);
    const falling = !!self && !!a && playing && (self.tag === FALLING || self.tag === HOLDING), flying = falling || (!!self && self.tag === OPEN && playing);
    this.outer.visible = falling && kind !== CLOUDS; this.inner.visible = flying && kind !== CLOUDS;
    if (a && flying) {
      const left = Math.max(0, a.z - C.brakeRoom * (kind === FAST ? 1.35 : 1)), base = 0.75 + a.z * 0.014, col = left < 6 ? "#ff4a3a" : left < 20 ? "#ffd23e" : "#ffffff"; this.inner.position.set(a.x, 0.3, a.y); this.inner.scale.setScalar(base * (left < 6 && falling ? 1 + Math.sin(t * 30) * 0.12 : 1)); this.outer.position.set(a.x, 0.3, a.y); this.outer.scale.setScalar(base + left * 0.13); this.outer.material.color.set(col); this.inner.material.color.set(falling ? col : this.k.color(this.k.me));
    }
    this.pits.length > 16 && this.pits.shift(); this.pits.forEach((q, i) => this.holes.set(i, q.x, 0.02, q.z, i, 1.15)); this.holes.show(this.pits.length);
    // Air that rushes past, and blows to the side when there is wind.
    const blow = windOf(s, C.wind), speed = self ? self.vz : 0, count = falling && a ? (this.k.mobile ? 40 : 90) : 0; for (let i = 0; i < count; i++) { const q = (i * 0.618 + t * (0.25 + speed * 0.045)) % 1, x = a!.x + ((i * 7.31) % 26) - 13 + (q - 0.5) * blow * 2.4, z = a!.y + ((i * 4.77) % 18) - 10; this.lines.set(i, x, a!.z - 12 + q * 26, z, 0, 1, (0.4 + speed * 0.05) * Math.sin(q * Math.PI), 1, 0, -blow * 0.07); } this.lines.show(count);
    this.scarf.update(t, blow);
    // The closer the ground, the faster it beeps. In the clouds that is all you have.
    if (falling && a && a.z < C.high * 0.55) { const far = Math.max(0, a.z - C.brakeRoom) / (C.high * 0.55); if ((this.beep -= dt) <= 0) { this.beep = 0.07 + far * 0.8; sound("tick", 0.45 + (1 - far) * 0.5, 0.8 + (1 - far) * 0.7); } } else this.beep = 0;
    if (falling && (this.wind -= dt) < 0) { this.wind = 0.42; noise("wind", 0.28 + 0.3 * (1 - (a?.z ?? 0) / C.high), 0.8 + speed * 0.015); }
    if (falling && a && a.z < 30 && speed > 12) F.shake(dt * 0.9);
  }
  override camera(at: Place, self: Player | undefined, overview: boolean): Shot {
    const s = this.k.state(), C = this.k.content().chute.main, up = innerHeight > innerWidth, wide = up ? 1.38 : 1, E = this.eye, dt = 1 / 60, target = [...s.things.values()].find((t) => t.kind === "target");
    if (overview || !self) { E.on = false; if (s.phase === "results") { const w = [...s.players.values()].find((p) => p.place === 1 && p.alive); if (w) return { from: [w.x + 0.6, w.z + 2.4, w.y + 8.5 * wide], to: [w.x, w.z + 1.5, w.y] }; } const a = this.time * 0.05; return { from: [Math.sin(a) * 6, 24, 46], to: [Math.sin(a) * 6 + (innerWidth > 860 ? 6 : 0), 6, -14] }; }
    let from: [number, number, number], to: [number, number, number]; const on = s.clock - C.wait, z = at.z;
    const calm = self.tag === LANDED || self.tag === CRASHED || !self.alive; this.done = calm ? this.done + dt : 0;
    if (calm && this.done > 1.5) {
      // You are down. Look how the others do.
      const tx = target?.x ?? 0, ty = target?.y ?? 0, x = (at.x + tx) / 2; from = [x * 0.8, 6.4, Math.max(at.y, ty) + 13.5 * wide]; to = [x * 0.8, 5.4, ty - 4];
    } else {
      // The place below you has to be in the picture as long as you fall, and faces and the fair when you land.
      const open = self.tag === OPEN, tip = (0.2 + 0.52 * smooth(1.5, 11, z) + (open ? 0.2 : 0.4) * smooth(9, 34, z)) * (1 - 0.22 * smooth(C.high * 0.85, C.high, z)), out = smooth(-0.1, 1.1, on), k = self.tag === WAITING && on < 0 ? 0 : out, long = (9.8 + (open ? 3 : 0)) * wide, ay = 1.2 + Math.sin(tip) * long, az = Math.cos(tip) * long, look = [1.5 - (up ? 4.4 : 2.2) * smooth(3, 20, z), (up ? 1.4 : 0.3) * smooth(3, 20, z)];
      const px = s.phase === "playing" ? at.x * 0.35 : 0; from = [px + (at.x - px) * k, z + 3 + (ay - 3) * k, 11.2 * wide + (at.y + az - 11.2 * wide) * k]; to = [px + (at.x - px) * k, z + 1.75 + (look[0] - 1.75) * k, -3 + (at.y + look[1] + 3) * k]; from[1] = Math.max(2.6, from[1]);
    }
    // Along with your own fall at once, and everything else smoothly.
    const free = !calm && self.tag !== WAITING, q = E.on && Math.abs(from[1] - E.y) < 45 ? 0.13 : 1, was = E.on ? E.y : from[1]; E.on = true;
    E.x += (from[0] - E.x) * q; E.z += (from[2] - E.z) * q; E.y = free ? from[1] : was + (from[1] - was) * q; E.tx += (to[0] - E.tx) * q; E.tz += (to[2] - E.tz) * q; E.ty = free ? to[1] : E.ty + (to[1] - E.ty) * q;
    return { from: [E.x, E.y, E.z], to: [E.tx, E.ty, E.tz] };
  }
  override textAt(x: number, y: number): [number, number, number] { let z = 0, best = 4; for (const id of this.k.state().players.keys()) { const a = this.k.actor(id); if (!a?.alive) continue; const d = Math.hypot(a.x - x, a.y - y); if (d < best) { best = d; z = a.z; } } return [x, z + 2.2, y]; }
  override event(f: Fx): boolean {
    if (f.k !== "do") return false;
    const F = this.k.fx, mine = f.id === this.k.me, me = this.k.actor(this.k.me), near = mine ? 1 : me ? 0.5 * Math.max(0, 1 - Math.abs((this.k.actor(f.id)?.z ?? 0) - me.z) / 40) + 0.08 : 0.35, col = this.k.color(f.id);
    if (f.what === "jump") { play("throw", 0.8, 2); noise("whoosh", 0.8, 0.7); if (kindOf(this.k.state().beat) === FAST) play("dash", 0.7, 2); }
    if (f.what === "open") { this.opened.set(f.id, f.n); noise("flap", near, 1); play("wall", near * 0.6, 1); F.burst(f.x, f.n + 2.4, f.y, 10, "#ffffff", { speed: 5, up: 3, size: 0.2, life: 0.5 }); if (mine) F.shake(0.4); }
    if (f.what === "grab") { play("chip", near + 0.2, 1.4); noise("boing", near, 1.3); }
    if (f.what === "stuck") { play("boo", near, 1); if (mine) F.shake(0.3); }
    if (f.what === "ring") { noise("coin", near + 0.15); F.burst(f.x, f.n, f.y, 22, "#ffd23e", { speed: 8, up: 4, size: 0.26, life: 0.6 }); F.star(f.x, f.n, f.y, 1.4, "#fff3b0", 0.25); if (mine) F.shake(0.12); }
    if (f.what === "goose") { noise("goose", near + 0.2); F.burst(f.x, f.n + 0.8, f.y, 24, "#ffffff", { speed: 5, up: 4, size: 0.24, life: 1.1, gravity: 3 }); if (mine) { F.shake(0.5); navigator.vibrate?.(80); } }
    if (f.what === "boing") { noise("boing", near + 0.1, 0.7); for (const t of this.k.state().things.values()) if (t.kind === "balloon") F.ring(f.x, f.y, 2.6, "#ffffff", 0.35, f.n); this.root.traverse((o) => { if (o.userData.o && o.userData.hit !== undefined) o.userData.hit = 1; }); if (mine) F.shake(0.35); }
    if (f.what === "land") { noise("thud", near * 0.6, 1.4); F.dust(f.x, f.y, 6, { color: "#cfe0a0", speed: 3 }); }
    if (f.what === "bull" || f.what === "on") { const b = f.what === "bull"; this.land.crowd.joy = b ? 2.4 : 1.2; noise("cheer", b ? 0.7 : 0.4); if (b) { F.confetti(f.x, 1, f.y, 44, { up: 9, speed: 5 }); F.ring(f.x, f.y, 3.4, "#ffd23e", 0.5); if (mine) play("win", 0.7); } }
    if (f.what === "land" || f.what === "crash") {
      if (f.what === "crash") this.opened.delete(f.id);
      const low = [...this.opened].sort((a, b) => a[1] - b[1])[0], who = low && this.k.state().players.get(low[0]);
      this.best = who ? `${low[0] === this.k.me ? "You" : who.name} opened last, at ${Math.round(low[1])} m` : "";
    }
    if (f.what === "crash") {
      this.pits.push({ x: f.x, z: f.y }); this.land.crowd.joy = 0.6; noise("ooh", 0.5); sound("plop", near + 0.3); play("smash", near + 0.2, 2); play("boom", near * 0.7); F.ring(f.x, f.y, 3, "#e8d8a8", 0.4);
      F.burst(f.x, 0.3, f.y, 30, "#7a5236", { speed: 7, up: 10, size: 0.34, life: 1 }); F.burst(f.x, 0.3, f.y, 14, "#6fae3c", { speed: 6, up: 8, size: 0.26, life: 1 }); F.burst(f.x, 0.3, f.y, 10, col, { speed: 5, up: 7, size: 0.2, life: 0.9 }); F.dust(f.x, f.y, 8, { color: "#d8c49a", speed: 5, size: 0.8 }); if (mine) { F.shake(1); navigator.vibrate?.(200); }
    }
    return true;
  }
  override buttons(p: Player): [string, string] { return p.tag >= OPEN ? ["", ""] : [p.tag === HOLDING ? "Let go" : "Open", "Grab"]; }
  override how(): [string, string] { return ["Open your parachute", "Keep it pressed to hold somebody"]; }
  override ready(p: Player, b: 0 | 1): number { return b ? 1 - p.dashCd / Math.max(0.1, this.k.content().chute.main.grabPause) : p.tag === WAITING ? 0.5 : 1; }
  override score(p: Player): string { return String(Math.round(p.score)); }
  override status(p?: Player): string {
    if (!p) return "";
    const s = this.k.state(), kind = kindOf(s.beat), jumps = this.k.content().chute.main.jumps;
    if (p.tag === WAITING) return s.beat === jumps - 1 ? "Last jump! It counts double" : kind === CLOUDS ? "Clouds! Listen for the beeps" : kind === FAST ? "This time you fall faster" : kind === WIND ? "Windy! Steer against it" : `Jump ${s.beat + 1} of ${jumps}`;
    if (p.tag === FALLING || p.tag === HOLDING) { const by = [...s.players.values()].find((q) => q.tag === HOLDING && q.hold === this.k.me); return by ? `${by.name} holds you! Press Open to shake them off` : kind === CLOUDS ? "??? m" : p.z < this.k.content().chute.main.brakeRoom * (kind === FAST ? 1.7 : 1.35) + 1 ? "Open now!" : `${Math.round(p.z)} m`; }
    return p.tag === OPEN ? (p.pace > 1 ? "Somebody hangs on to you: too heavy!" : "Steer to the target") : p.tag === CRASHED ? "Too late!" : this.best;
  }
}

/** A round parachute with lines, that hangs above its own middle. */
function canopy(color: string): THREE.Group {
  const c = new Craft(), N = 12, at: number[] = [], rgb: number[] = [], index: number[] = [], a = new THREE.Color(color), b = new THREE.Color("#fffaf0"), S = 6, V = 8;
  for (let i = 0; i < N; i++) for (let u = 0; u <= S; u++) for (let v = 0; v <= V; v++) { const f = u / S, q = ((i + f) / N) * 6.283, e = v / V, w = 0.07 + e * 1.5, bulge = 1 + 0.07 * Math.sin(f * Math.PI) * e, r = Math.sin(Math.min(1.75, w)) * 2.15 * bulge, y = 2.35 + Math.cos(w) * 1.55 * bulge + (v === V ? 0.16 * Math.sin(f * Math.PI) : 0); at.push(Math.cos(q) * r, y, Math.sin(q) * r); (i % 2 ? b : a).toArray(rgb, rgb.length); if (u < S && v < V) { const k = at.length / 3 - 1; index.push(k, k + V + 1, k + 1, k + 1, k + V + 1, k + V + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3)); g.setIndex(index); g.computeVertexNormals();
  const m = solid({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.65, emissive: color, emissiveIntensity: 0.12 }), o = new THREE.Mesh(g, m); o.castShadow = true; o.userData.free = () => { g.dispose(); m.dispose(); };
  for (let i = 0; i < N; i++) { const q = (i / N) * 6.283, r = Math.sin(1.57) * 2.15, s = Math.cos(q) > 0 ? 0.24 : -0.24; c.line("#fffaf0", [[s, 0.1, 0], [s + (Math.cos(q) * r - s) * 0.5, 1.2, Math.sin(q) * r * 0.5], [Math.cos(q) * r, 2.37, Math.sin(q) * r]], 0.018); }
  const l = c.mesh(0); l.castShadow = false; const out = new THREE.Group(); out.add(o, l); return out;
}
/** Two loose ends of cloth for everybody, which flap in the air that rushes past. One draw call. */
class Scarves {
  readonly mesh: THREE.Mesh; private at: THREE.BufferAttribute; private rgb: THREE.BufferAttribute; private who: { c: THREE.Color; key: string; x: number; y: number; z: number; up: number; on: number }[];
  private static L = 7;
  constructor(private max: number) {
    const L = Scarves.L, g = new THREE.BufferGeometry(), index: number[] = []; this.who = Array.from({ length: max / 2 }, () => ({ c: new THREE.Color(), key: "", x: 0, y: 0, z: 0, up: 0, on: 0 })); this.at = new THREE.BufferAttribute(new Float32Array(max * L * 2 * 3), 3); this.rgb = new THREE.BufferAttribute(new Float32Array(max * L * 2 * 3), 3);
    for (let s = 0; s < max; s++) for (let i = 0; i + 1 < L; i++) { const k = (s * L + i) * 2; index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    g.setAttribute("position", this.at); g.setAttribute("color", this.rgb); g.setIndex(index); const m = solid({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8, flatShading: true }); this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.userData.free = () => { g.dispose(); m.dispose(); };
  }
  set(i: number, color: string, x: number, y: number, z: number, up: number, on: number): void { const w = this.who[i]; if (!w) return; if (w.key !== color) { w.key = color; w.c.set(color).offsetHSL(0.04, 0.1, 0.12); } w.x = x; w.y = y; w.z = z; w.up += (up - w.up) * 0.2; w.on = on; }
  update(t: number, blow: number): void {
    const L = Scarves.L; for (let s = 0; s < this.max; s++) { const w = this.who[s >> 1], side = s % 2 ? 1 : -1; for (let i = 0; i < L; i++) { const e = i / (L - 1), far = e * (0.75 + 0.35 * (s % 2)) * w.on, k = (s * L + i) * 2, wave = Math.sin(t * (16 + side * 2) - e * 6 + s) * 0.16 * e, x = w.x + side * (0.1 + e * 0.12) + wave + blow * far * 0.05, y = w.y + far * (w.up * 1.9 - (1 - w.up) * 0.75), z = w.z - 0.25 - far * 0.25 + Math.cos(t * 13 - e * 5 + s) * 0.09 * e; const h = 0.085 * w.on; this.at.setXYZ(k, x - h, y, z); this.at.setXYZ(k + 1, x + h, y, z + 0.03); const d = i % 2 ? 1 : 0.8; for (const q of [k, k + 1]) this.rgb.setXYZ(q, w.c.r * d, w.c.g * d, w.c.b * d); } }
    this.at.needsUpdate = this.rgb.needsUpdate = true;
  }
}
