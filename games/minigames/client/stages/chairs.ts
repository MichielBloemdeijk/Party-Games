import * as THREE from "three";
import { play } from "../../../../core/client/audio.ts";
import { software, solid } from "../../../../core/client/device.ts";
import type { Mood } from "../../../../core/client/film.ts";
import { LOOKS, Lamps } from "../../../../core/client/light.ts";
import { dice } from "../../../../core/client/nature.ts";
import { skyline } from "../../../../core/client/sky.ts";
import type { StudioOptions } from "../../../../core/client/studio.ts";
import { bevel, surface } from "../../../../core/client/surface.ts";
import { COUNTER, wayOf } from "../../rules/chairs.ts";
import { course, DOORS, nearest, POINTS, spotOn } from "../../rules/course.ts";
import type { Fx, Player, Thing } from "../../schema.ts";
import type { HeroPose } from "../hero.ts";
import { G, drawn, mat, paint, put, still } from "../shapes.ts";
import { model } from "../models.ts";
import { sound } from "../sounds.ts";
import { Stage, type Actor, type Place, type Shot } from "../stage.ts";
import { Craft, Crowd, Herd, Litter, noise, shine } from "./craft.ts";
import { Office, cooler, copier, plant } from "./office.ts";

const BACK = -17.4, LEFT = -29.5, RIGHT = 27.5, FRONT = 21;
/** The top floor of an office, long after closing time, high above the city. */
export class ChairStage extends Stage {
  override readonly fixed = true;
  override readonly mood: [Mood, StudioOptions] = ["indoor", { look: { key: "#ffe2b8", power: 2.5, from: [-0.42, 1, 0.22], sky: "#93a4ee", ground: "#7a5a66", fill: 1.05, edge: "#9fd0ff", edgePower: 1.2, top: "#0d1440", mid: "#2b3178", horizon: "#8a5fb0", low: "#1a1c44", stars: 0.9, moon: 1 } }];
  private arrow!: THREE.Group;
  private foam!: Herd; private paper!: Litter; private crowd!: Crowd; private lamps!: Lamps;
  private track: { i: number; x: number; z: number }[] = [];
  private beacons: { i: number; x: number; z: number }[] = []; private red!: Herd; private rain!: Herd;
  private robot = new THREE.Group(); private balloons!: Herd;
  private wet = 0;

  build(): void {
    const m = this.k.mode(), root = this.root, r = this.k.state().r, k = r / 24, c = course(r), rnd = dice(5), light = this.k.mobile, look = { ...LOOKS.indoor, ...this.mood[1].look };
    this.lamps = new Lamps(90); this.k.fx.floor = 0;
    const X0 = LEFT * k - 1, X1 = RIGHT * k + 1, Z0 = BACK * k - 1, Z1 = FRONT * k + 5;
    // Carpet tiles, and a track of polished wood through them.
    const floor = new THREE.Mesh(bevel(X1 - X0, 0.4, Z1 - Z0, 0.05), surface("carpet", { color: m.edgeColor, size: 1.1 })); floor.position.set((X0 + X1) / 2, -0.21, (Z0 + Z1) / 2); floor.receiveShadow = true; root.add(floor);
    this.band((p) => -p.w - 0.05, (p) => p.w + 0.05, 0.024, surface("wood", { color: m.floorColor, size: 0.32, wear: 0.3, rough: 0.42 }));
    this.kerb(-1); this.kerb(1);
    // Marks in the middle, so that you see how fast you go.
    const mark = new Herd(bevel(1, 0.012, 0.13, 0.004), 60, solid({ color: "#fff3d6", roughness: 0.6 }), false), marks = Math.min(60, Math.round(c.long / 2.4)); for (let i = 0; i < marks; i++) { const p = spotOn(c, i / marks); mark.set(i, p.x, 0.028, p.y, -Math.atan2(p.dy, p.dx)); } mark.show(marks); mark.mesh.castShadow = false; root.add(mark.mesh);

    // Low partitions on both sides, in two colours, so that you always know which side you are on.
    const wall = new Craft().box("#ffffff", 0, 0.33, 0, 1, 0.58, 0.09, undefined, 0.02).box("#e9eef8", 0, 0.65, 0, 1.02, 0.07, 0.13, undefined, 0.02).box("#7b849c", 0.5, 0.33, 0, 0.06, 0.66, 0.12, undefined, 0.01).done(0.35), panels = new Herd(wall, POINTS, solid({ vertexColors: true, roughness: 0.7 })); let n = 0;
    for (const s of [-1, 1]) for (let i = 0; i < POINTS; i += 2) { const a = this.edge(i, s, 0.1), b = this.edge(i + 2, s, 0.1), l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.12) continue; panels.set(n, (a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, -Math.atan2(b[1] - a[1], b[0] - a[0]), l + 0.02, 1, 1); panels.tint(n++, s > 0 ? (i % 8 < 4 ? "#ff7a4a" : "#ff8f5e") : i % 8 < 4 ? "#2fa6b8" : "#48b8c6"); }
    panels.show(n); root.add(panels.mesh);

    // Windows on the city, and walls on the sides.
    const o = new Office(c, this.lamps, k), w = o.solid, glass = o.glass, long = X1 - X0; w.from(); glass.from(); o.glow.from();
    w.box("#54639a", (X0 + X1) / 2, 0.45, Z0, long, 0.9, 0.4).box("#e7ecf8", (X0 + X1) / 2, 0.93, Z0 + 0.06, long, 0.08, 0.6).box("#54639a", (X0 + X1) / 2, 5.3, Z0, long, 0.8, 0.4);
    for (let i = 0; i <= 11; i++) w.box("#e7ecf8", X0 + (i / 11) * long, 2.9, Z0, 0.16, 4.2, 0.24); w.box("#e7ecf8", (X0 + X1) / 2, 3.6, Z0, long, 0.08, 0.14);
    for (const [x, turn] of [[X0, 0], [X1, 0]]) { w.box("#4d5b90", x, 1.7, (Z0 + 6) / 2, 0.4, 3.4, 6 - Z0, [0, turn, 0]).box("#e7ecf8", x, 0.12, (Z0 + 6) / 2, 0.46, 0.24, 6 - Z0).box("#4d5b90", x, 0.5, (6 + Z1) / 2, 0.4, 1, Z1 - 6); }
    for (const [x, z, col] of [[X0 + 0.24, -9, "#e8503c"], [X0 + 0.24, -3, "#f4c03c"], [X1 - 0.24, -8, "#3fae8c"], [X1 - 0.24, -2, "#e88ab0"]] as const) { w.box("#f4eee0", x, 2.1, z * k, 0.06, 1.7, 2.5).box(col, x, 2.1, z * k, 0.08, 1.3, 2.1).ball("#fff6e0", x, 2.2, z * k, [0.06, 0.4, 0.4]).box("#fff6e0", x, 1.65, z * k, 0.1, 0.12, 1.4); }

    // Every corner has a floor of its own, so that you know where you are.
    const rug = new Craft(), lay = (x: number, z: number, wide: number, deep: number, t: number, a: string, b: string, kind: "tiles" | "stripes" | "frame") => { rug.from(x * k, 0, z * k, t); if (kind === "frame") rug.box(a, 0, 0.004, 0, wide, 0.012, deep, undefined, 0.004).box(b, 0, 0.008, 0, wide - 0.5, 0.012, deep - 0.5, undefined, 0.004).box(a, 0, 0.011, 0, wide - 0.8, 0.012, deep - 0.8, undefined, 0.004); else if (kind === "stripes") for (let i = 0, n = Math.round(wide / 0.7); i < n; i++) rug.box(i % 2 ? a : b, ((i + 0.5) / n - 0.5) * wide, 0.006, 0, wide / n, 0.012, deep, undefined, 0.002); else for (let i = 0, n = Math.round(wide / 1.1), m2 = Math.round(deep / 1.1); i < n; i++) for (let j = 0; j < m2; j++) rug.box((i + j) % 2 ? a : b, ((i + 0.5) / n - 0.5) * wide, 0.006, ((j + 0.5) / m2 - 0.5) * deep, wide / n, 0.012, deep / m2, undefined, 0.002); };
    lay(20.6, 11.4, 13, 11, -0.35, "#f2e6d2", "#e0785a", "tiles"); lay(-9.4, 14.8, 8.6, 5.6, 0.1, "#e8a23c", "#fff0cc", "frame"); lay(-7.6, 9.2, 6.4, 5, 0.35, "#2f8f6a", "#9fe0b8", "frame"); lay(-18, 2.2, 5.6, 6.6, 0.2, "#d8604a", "#ffd9b8", "stripes"); lay(14, -1.8, 7, 5, -0.4, "#7a5ac0", "#cdb8f4", "frame"); lay(-25.6, -14, 8, 6, 0, "#3a4468", "#46527c", "tiles"); lay(24.6, -10, 5.4, 9, 0, "#e8a23c", "#f6cf86", "stripes"); lay(4, 18.9, 25, 4.6, 0, "#465a9c", "#5268b0", "tiles"); lay(-20, 18.6, 12, 4.4, 0, "#2f8f8a", "#3aa39c", "tiles"); lay(0, -5.4, 32, 5.6, 0, "#46589e", "#5066b2", "tiles");
    const rugs = rug.mesh(0); rugs.castShadow = false; root.add(rugs);

    // Desks in the middle, and everything else that an office has around it.
    for (const [x, z, t] of [[-12.6, -5.6, 0.25], [-6, -5.8, -0.1], [0.6, -5.9, 0.1], [7.2, -5.9, -0.12], [13.4, -5.4, 0.2], [-1.6, -2.5, 0.15]] as const) o.island(x, z, t);
    o.meeting(4.3, 4.4, 6.6, 5.6); o.sofa(14.6, -1.2, -0.5, "#e0664a"); o.table(11.8, -1.6); o.plant(16.2, -5.4, 1.4); o.plant(9.4, -2, 1.2); o.plant(-16, -4, 1.3); o.sofa(-18.2, 1.6, 1.3, "#5a8fd0"); o.table(-16.6, 2.6); o.plant(-16.9, 4.6, 1.1); o.plant(-19, -1.4, 1.3);
    o.pingpong(-7.6, 9.4, 0.35); o.sofa(-11.6, 13.4, 2.8, "#f0a83c"); o.plant(-8, 13.4, 1.4); o.sofa(-7.4, 15.4, 3.3, "#e0664a"); o.table(-9.6, 15.6); o.boxes(-14.2, 14.6);
    o.kitchen(19.2, 10, -0.35); o.table(17.4, 13.2); o.table(20.6, 14); o.plant(15.8, 9, 1.2); o.table(24, 7.6); o.plant(25.4, 11, 1.4); o.cooler(23.4, 4.6, -0.6);
    o.servers(-26.8, -14, 0.7); o.servers(-23.2, -15.9, 0.2); for (const [i, x] of [-18.6, -15, -8.2, -4.8, 6.4, 9.8, 16.6].entries()) if (i % 3 === 1) o.plant(x, BACK + 1.1, 1.3); else o.cabinet(x, BACK + 1.05, 0); o.copier(20.4, BACK + 2.2, -0.5); o.cooler(-12, BACK + 1, 0); o.cooler(12.6, BACK + 1, 0); o.plant(24.6, -14, 1.7); o.boxes(-26.6, 12.6); o.copier(-26, 15.4, 0.6); o.cabinet(-22.4, 16.6, 0.1); o.plant(26, -5, 1.4); o.plant(-28, -6, 1.4); o.boxes(26, -9.6);
    for (const [x, z, t] of [[-3.4, 18.4, 0], [1.2, 18.9, 0.1], [8.4, 18.6, -0.1], [13.4, 17.4, -0.3], [-14.8, 18.4, 0.1], [-19.6, 19, -0.1], [18.8, 17.8, 0]] as const) o.desk(x, z, t);

    // The start, with everybody who works late. The line is under them.
    w.from(); o.glow.from();
    const s0 = spotOn(c, 0), check = new Craft(); for (let i = 0; i < 14; i++) for (let j = 0; j < 4; j++) check.box((i + j) % 2 ? "#ffffff" : "#1f2234", s0.x + (j - 1.5) * 0.48, 0.024, s0.y + ((i + 0.5) / 14 - 0.5) * 2 * s0.w, 0.48, 0.02, (2 * s0.w) / 14, undefined, 0.002); const line = check.mesh(0); line.castShadow = false; root.add(line);
    for (const z of [s0.y - s0.w - 0.35]) for (const x of [-2.2, 2.2]) { w.pole("#e7ecf8", s0.x + x, 1.5, z, 0.07, 3).ball("#ffd23e", s0.x + x, 3.05, z, 0.14); }
    this.banner(s0.x, s0.y - s0.w - 0.35);
    // Doors where everybody has to go through at the same time.
    for (const d of DOORS) { const p = spotOn(c, d.u), t = -Math.atan2(p.dy, p.dx) + Math.PI / 2, q = p.w + 0.22; for (const f of [w, o.glow, glass]) f.from(p.x, 0, p.y, t); for (const s of [-1, 1]) { w.box("#e7ecf8", s * q, 1.45, 0, 0.26, 2.9, 0.34).box("#ffd23e", s * q, 0.45, 0, 0.3, 0.9, 0.38); for (let i = 0; i < 3; i++) w.box("#20243a", s * q, 0.2 + i * 0.3, 0, 0.31, 0.12, 0.39, [0, 0, 0], 0.005); w.box("#54639a", s * (q + 0.95), 1.2, 0, 1.6, 2.4, 0.16); } w.box("#e7ecf8", 0, 2.98, 0, q * 2 + 0.3, 0.22, 0.38).box("#1f6a4a", 0, 3.34, 0, 1.3, 0.44, 0.14); o.glow.box("#5affa0", 0, 3.34, 0, 1.12, 0.3, 0.17); this.lamps.add({ x: p.x, y: 3.3, z: p.y, color: "#4aff9a", size: 1.6, pool: 3, power: 0.55 }); }
    // Lamps over the track, warm, with dark in between.
    for (let i = 0; i < 17; i++) { const p = spotOn(c, (i + 0.5) / 17); this.track.push({ i: this.lamps.add({ x: p.x, y: 4.6, z: p.y, color: "#ffc98a", size: 0.01, pool: 4.8, power: 0.3 }), x: p.x, z: p.y }); }
    // Beacons that start to turn when it is the last lap.
    for (const u of [0.03, 0.16, 0.29, 0.42, 0.55, 0.68, 0.82, 0.95]) { const i = Math.round(u * POINTS), [x, z] = this.edge(i, u < 0.5 ? 1 : -1, 0.28); w.from(x, 0, z).pole("#3a4160", 0, 0.8, 0, 0.06, 1.6).pole("#2a3050", 0, 1.62, 0, 0.17, 0.08); this.beacons.push({ i: this.lamps.add({ x, y: 1.8, z, color: "#ff3a2a", size: 0.01, pool: 0.01, power: 0 }), x, z }); }
    this.red = new Herd(new THREE.SphereGeometry(0.15, 14, 10).scale(1, 1.2, 1), 8, new THREE.MeshBasicMaterial({ color: "#ffffff" })); this.red.mesh.castShadow = false; this.beacons.forEach((b, i) => { this.red.set(i, b.x, 1.78, b.z); this.red.tint(i, "#7a2a2a"); }); this.red.show(8); root.add(this.red.mesh);
    root.add(o.solid.mesh(0.3), this.lamps.obj); const g = o.glow.mesh(0, shine); g.castShadow = false; root.add(g); const pane = o.glass.mesh(0, new THREE.MeshStandardMaterial({ color: "#a8d8ff", transparent: true, opacity: 0.16, roughness: 0.1, depthWrite: false })); pane.castShadow = pane.receiveShadow = false; root.add(pane); this.lamps.obj.userData.free = () => this.lamps.dispose();
    root.add(skyline("city", look, { near: 46, far: 130, layers: 5, high: 15, foot: -34, color: "#2a2c6c" }));
    this.moon(k);

    const people: { x: number; y: number; z: number; turn: number }[] = []; for (let i = 0; i < 26; i++) { const top = i % 2 === 0, x = s0.x + ((i >> 1) - 6) * 1.12 + (rnd() - 0.5) * 0.3, z = top ? s0.y - s0.w - 1 - rnd() * 0.5 : s0.y + s0.w + 0.95 + rnd() * 0.3; if (Math.abs(Math.abs(x - s0.x) - 2.2) > 0.3 && o.free(x, z, 0.15)) people.push({ x, y: 0, z, turn: top ? 0 : Math.PI }); }
    for (const [x, z, t] of [[7.6, 8.6, 2.2], [1.6, 8.4, -2.4], [21.4, 7.4, -1.8], [-11.2, 8, -1.8], [-5.6, 12.8, 1.6], [16.9, 7.6, 2.4]] as const) if (o.free(x * k, z * k, 0.2)) people.push({ x: x * k, y: 0, z: z * k, turn: t });
    this.crowd = new Crowd(light ? people.filter((_, i) => i % 2 === 0) : people); root.add(this.crowd.obj);
    this.balloons = new Herd(new Craft().ball("#ffffff", 0, 0, 0, [0.3, 0.36, 0.3]).pole("#ffffff", 0, -0.38, 0, 0.05, 0.08, 0.01).line("#d8dcea", [[0, -0.4, 0], [0.05, -0.8, 0], [0, -1.3, 0]], 0.012).done(0.2), 12); for (let i = 0; i < 12; i++) this.balloons.tint(i, ["#ff5a5a", "#ffd23e", "#4ac0ff", "#7ae08a"][i % 4]); root.add(this.balloons.mesh);

    // Paper everywhere, and it does not stay where it is.
    const sheet = new THREE.PlaneGeometry(0.34, 0.46, 2, 2).rotateX(-Math.PI / 2), q = sheet.getAttribute("position"); for (let i = 0; i < q.count; i++) q.setY(i, q.getX(i) ** 2 * 0.7 + q.getZ(i) ** 2 * 0.25); sheet.computeVertexNormals();
    const print = drawn(64, (d, s) => { d.fillStyle = "#ffffff"; d.fillRect(0, 0, s, s); d.fillStyle = "#9aa4c4"; for (let y = 10; y < 56; y += 7) d.fillRect(8, y, y === 10 ? 24 : 34 + ((y * 7) % 14), 3); }), pm = solid({ map: print, side: THREE.DoubleSide, roughness: 0.9, emissive: "#ffffff", emissiveIntensity: 0.08 });
    const lie: { x: number; z: number; s: number; turn: number; y?: number }[] = [], many = software ? 60 : light ? 130 : 300; for (let i = 0; i < many; i++) { const u = rnd(), side = rnd() < 0.5 ? -1 : 1, p = spotOn(c, u, side * (rnd() < 0.55 ? spotOn(c, u).w * (0.55 + rnd() * 0.4) : spotOn(c, u).w + 0.5 + rnd() * 1.4)); lie.push({ x: p.x, z: p.y, s: 0.85 + rnd() * 0.3, turn: rnd() * 7, y: 0.04 + rnd() * 0.02 }); }
    this.paper = new Litter(sheet, pm, lie, () => 0); this.paper.herd.mesh.userData.free = () => { sheet.dispose(); print.dispose(); pm.dispose(); this.paper.herd.mesh.dispose(); }; root.add(this.paper.herd.mesh);

    // Foam: a heap of soft bubbles.
    const f = new Craft(1); for (let i = 0; i < 15; i++) { const a = i * 2.4, d = i ? 0.24 + 0.62 * Math.sqrt(i / 15) : 0, s = 0.36 - d * 0.16 + rnd() * 0.08; f.ball(i % 4 ? "#ffffff" : "#e4f1ff", Math.cos(a) * d, 0.02, Math.sin(a) * d, [s, s * (0.75 - d * 0.35), s]); }
    this.foam = new Herd(f.done(0.25), 100, solid({ vertexColors: true, roughness: 0.35, emissive: "#cfe4ff", emissiveIntensity: 0.12 })); this.foam.mesh.castShadow = false; root.add(this.foam.mesh);
    this.rain = new Herd(new THREE.BoxGeometry(0.026, 0.7, 0.026), 320, new THREE.MeshBasicMaterial({ color: "#bfe6ff", transparent: true, opacity: 0.62, depthWrite: false })); this.rain.mesh.castShadow = false; root.add(this.rain.mesh);
    // A robot that cleans, whatever happens.
    put(this.robot, G.tube, mat("#2c3350", { rough: 0.35 }), 0, 0.09, 0, [0.34, 0.13, 0.34]); put(this.robot, G.tube, mat("#e8edf8"), 0, 0.165, 0, [0.26, 0.03, 0.26]); put(this.robot, G.ball, mat("#5affb0", { glow: 1.6 }), 0.18, 0.19, 0, 0.045, false); still(this.robot); root.add(this.robot);

    // Points out which way you have to go.
    this.arrow = new THREE.Group(); const shape = new THREE.Shape(); shape.moveTo(0.75, 0); shape.lineTo(0.05, 0.55); shape.lineTo(0.05, 0.24); shape.lineTo(-0.6, 0.24); shape.lineTo(-0.35, 0); shape.lineTo(-0.6, -0.24); shape.lineTo(0.05, -0.24); shape.lineTo(0.05, -0.55); const flat = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), a = new THREE.Mesh(flat, paint("#ffd23e", 0.95)), b = new THREE.Mesh(flat, paint("#20243a", 0.55)); b.scale.setScalar(1.25); b.position.y = -0.01; a.renderOrder = 3; b.renderOrder = 2; this.arrow.add(b, a); this.arrow.userData.free = () => flat.dispose(); root.add(this.arrow);
  }
  override dispose(): void { this.k.fx.floor = -1e3; }

  /** The edge of the track at point i, on side s, and a bit further. */
  private edge(i: number, s: number, more = 0): [number, number] { const p = course(this.k.state().r).at[((i % POINTS) + POINTS) % POINTS], d = s * (p.w + more); return [p.x - p.dy * d, p.y + p.dx * d]; }
  private band(from: (p: { w: number }) => number, to: (p: { w: number }) => number, y: number, material: THREE.Material): void {
    const c = course(this.k.state().r), at: number[] = [], up: number[] = [], uv: number[] = [], index: number[] = [];
    for (let i = 0; i <= POINTS; i++) { const p = c.at[i % POINTS]; for (let k = 0; k <= 4; k++) { const d = from(p) + (to(p) - from(p)) * (k / 4); at.push(p.x - p.dy * d, y, p.y + p.dx * d); up.push(0, 1, 0); uv.push(i / 4, k / 4); } if (i < POINTS) for (let k = 0; k < 4; k++) { const a = i * 5 + k; index.push(a, a + 5, a + 1, a + 1, a + 5, a + 6); } }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(up, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index);
    const n = g.index!; for (let i = 0; i < n.count; i += 3) { const [a, b, d] = [n.getX(i), n.getX(i + 1), n.getX(i + 2)], cr = (at[b * 3 + 2] - at[a * 3 + 2]) * (at[d * 3] - at[a * 3]) - (at[b * 3] - at[a * 3]) * (at[d * 3 + 2] - at[a * 3 + 2]); if (cr < 0) { n.setX(i + 1, d); n.setX(i + 2, b); } }
    const o = new THREE.Mesh(g, material); o.receiveShadow = true; o.userData.free = () => g.dispose(); this.root.add(o);
  }
  /** Red and white, as on every real race track. */
  private kerb(s: number): void { const c = new Craft(); for (let i = 0; i < POINTS; i += 2) { const [ax, az] = this.edge(i, s, -0.22), [bx, bz] = this.edge(i + 2, s, -0.22), l = Math.hypot(bx - ax, bz - az); if (l < 0.1) continue; c.add(bevel(1, 0.04, 0.34, 0.012), (i / 2) % 2 ? "#ff4f42" : "#fff8ee", (ax + bx) / 2, 0.026, (az + bz) / 2, [0, -Math.atan2(bz - az, bx - ax), 0], l + 0.01, 1, 1); } const m = c.mesh(0); m.castShadow = false; this.root.add(m); }
  /** What hangs over the start, and lights up. */
  private banner(x: number, z: number): void {
    const t = drawn(1024, (g, s) => { g.scale(1, 1); g.fillStyle = "#1c2142"; g.fillRect(0, 0, s, s); const h = s; for (let i = 0; i < 32; i++) for (const y of [0, 1, 14, 15]) { g.fillStyle = (i + y) % 2 ? "#ffffff" : "#1c2142"; g.fillRect((i * s) / 32, (y * h) / 16, s / 32, h / 16); } g.textAlign = "center"; g.textBaseline = "middle"; g.save(); g.translate(s / 2, h / 2 + 20); g.scale(1, 4.4); g.font = "900 118px 'Lilita One', 'Arial Black', sans-serif"; g.lineWidth = 18; g.strokeStyle = "#ff4f42"; g.strokeText("OFFICE GRAND PRIX", 0, 0, 940); g.fillStyle = "#ffe27a"; g.fillText("OFFICE GRAND PRIX", 0, 0, 940); g.restore(); }), geo = new THREE.PlaneGeometry(7.4, 1.5), m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide, color: new THREE.Color().setScalar(1.15) }));
    m.position.set(x, 3.1, z); m.userData.free = () => { geo.dispose(); t.dispose(); (m.material as THREE.Material).dispose(); }; this.root.add(m);
    for (const s of [-1, 1]) this.lamps.add({ x: x + s * 2.4, y: 3.1, z: z + 0.4, color: "#ffcf6a", size: 2.6, pool: 4.4, power: 0.5 });
  }
  private moon(k: number): void { const g = new THREE.CircleGeometry(5, 40), m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color("#fff2cf").multiplyScalar(1.5), fog: false })); m.position.set(26 * k, 20, -120); m.userData.free = () => { g.dispose(); (m.material as THREE.Material).dispose(); }; this.root.add(m); }

  override thing(t: Thing): THREE.Object3D | null {
    const g = new THREE.Group();
    if (t.kind === "foam") return null;
    if (t.kind === "plant") { const c = new Craft(); if (t.n === 1) cooler(c); else if (t.n === 2) copier(c); else plant(c); const o = c.mesh(0.3); if (t.n === 2) o.scale.setScalar(0.82); g.add(o); const ring = new THREE.Mesh(G.spot, paint("#0a0e22", 0.28)); ring.position.y = 0.025; ring.scale.setScalar(0.75); g.add(ring); g.userData.o = o; return g; }
    if (t.kind === "stack") { const c = new Craft(); for (let i = 0; i < 9; i++) c.box(i % 3 ? "#ffffff" : ["#ffe9a8", "#bfe4ff", "#ffc9d6"][(i / 3) % 3], Math.sin(i * 2.1) * 0.035, 0.05 + i * 0.085, Math.cos(i * 1.7) * 0.035, 0.52, 0.08, 0.66, [0, Math.sin(i * 3) * 0.16, 0], 0.012); g.add(c.mesh(0.3)); return g; }
    const tank = extinguisher(); tank.position.y = 0.5; tank.scale.setScalar(1.7);
    const ring = new THREE.Mesh(G.flat, paint("#ffd23e", 0.95)), spot = new THREE.Mesh(G.spot, paint("#ff4a3a", 0.35, true)); ring.position.y = 0.035; ring.scale.setScalar(0.85); spot.position.y = 0.03; spot.scale.setScalar(1.1);
    g.add(tank, ring, spot); g.userData = { tank, ring };
    return g;
  }
  override moveThing(t: Thing, o: THREE.Object3D, dt: number): void {
    if (t.kind === "stack") { o.visible = t.n > 0; return; }
    if (t.kind === "plant") { const u = o.userData; for (const p of this.k.state().players.values()) if (Math.hypot(p.x - t.x, p.y - t.y) < 1.7 && Math.hypot(p.vx, p.vy) > 2) { if (t.n === 2 && !(u.shake > 0)) { this.paper.spill(t.x, 0.9, t.y, 7); noise("paper", this.k.near(t.x, t.y) * 0.5, 1.3); } u.shake = 1; } u.shake = Math.max(0, (u.shake ?? 0) - dt * 1.6); u.o.rotation.z = Math.sin(this.time * 24) * 0.12 * u.shake; return; }
    if (t.kind !== "tank") return;
    o.visible = t.n > 0; const u = o.userData; u.pop = t.n ? Math.min(1, (u.pop ?? 0) + dt * 4) : 0;
    u.tank.rotation.set(0.25, this.time * 2.4, 0); u.tank.position.y = 0.72 + Math.sin(this.time * 4 + t.x) * 0.14; u.tank.scale.setScalar(1.7 * u.pop * (1 + Math.sin(u.pop * Math.PI) * 0.4)); u.ring.scale.setScalar(0.85 + Math.sin(this.time * 5) * 0.07);
  }

  override player(a: Actor, p: Player, pose: HeroPose, dt: number): void {
    const own = a.own, F = this.k.fx, near = a.id === this.k.me ? 1 : this.k.near(a.x, a.y) * 0.5;
    if (!own.chair) {
      const c = (own.chair = new THREE.Group()), dark = mat("#2a2e3a");
      if (!model(c, "chair", this.k.color(a.id))) {
        put(c, G.tube, mat("#8f99ab", { metal: 0.4 }), 0, 0.28, 0, [0.06, 0.4, 0.06]);
        for (let i = 0; i < 5; i++) { const q = (i / 5) * Math.PI * 2, l = put(c, G.box, mat("#8f99ab"), Math.cos(q) * 0.2, 0.1, Math.sin(q) * 0.2, [0.42, 0.05, 0.08]); l.rotation.y = -q; put(c, G.ball, dark, Math.cos(q) * 0.4, 0.06, Math.sin(q) * 0.4, 0.07); }
        put(c, G.box, mat(this.k.color(a.id)), 0, 0.5, 0, [0.72, 0.13, 0.7]); put(c, G.box, mat(this.k.color(a.id)), -0.36, 0.92, 0, [0.1, 0.72, 0.6]);
        still(c);
      }
      a.hero.gear.add(c);
      own.tank = extinguisher(); own.tank.position.set(-0.28, 0.98, 0.42); own.tank.rotation.z = 1.35; own.tank.scale.setScalar(1.25); a.hero.gear.add(own.tank);
      own.level = 1;
    }
    const turbo = p.dashCd > 0, spin = p.stun > 0;
    pose.body = "sit"; pose.speed = 0; pose.lean = turbo ? -0.2 : 0; pose.arms = "hold";
    if ((own.scared = Math.max(0, (own.scared ?? 0) - dt)) > 0 || spin) { pose.arms = "up"; pose.lean = -0.35; }
    if (spin) { own.spin = (own.spin ?? 0) + dt * (6 + p.stun * 16); pose.spin = own.spin; if (Math.random() < dt * 30) F.dust(a.x, a.y, 1, { color: "#fff0d8", speed: 2.5, size: 0.4 }); } else if (own.spin) { own.spin %= 6.283; if (own.spin > 3.1416) own.spin -= 6.283; own.spin *= Math.exp(-9 * dt); pose.spin = Math.abs(own.spin) < 0.02 ? (own.spin = 0) : own.spin; } else pose.spin = 0;
    a.hero.obj.position.y = 0;
    a.hero.lift(0.42);
    if (a.speed > 3) this.paper.blow(a.x, a.y, Math.cos(Math.atan2(p.vy, p.vx)) * a.speed, Math.sin(Math.atan2(p.vy, p.vx)) * a.speed, 0.95, 0.9 + a.speed * 0.05);
    // Is somebody spraying? The tank is only getting emptier then.
    const spraying = (p.meter < own.level - 1e-4 && p.meter > 0) || (turbo && this.k.state().phase === "playing");
    own.level = p.meter;
    own.foam = Math.max(0, (own.foam ?? 0) - dt); if (spraying) own.foam = 0.12;
    if (own.foam > 0 && dt > 0) {
      const bx = a.x - Math.cos(a.aim) * 0.75, by = a.y - Math.sin(a.aim) * 0.75, back = a.aim + Math.PI, big = turbo ? 1.5 : 1;
      F.smoke(bx, 0.8, by, 1, "#ffffff", { a: back, cone: 0.35, speed: 9 * big, up: 0.4, size: 0.4 * big, life: 0.36, alpha: 0.85 });
      F.burst(bx, 0.85, by, 2, "#ffffff", { a: back, cone: 0.45, speed: 9 * big, up: 0.8, size: 0.22 * big, life: 0.4, gravity: 4 });
      if (turbo) { F.sparks(bx, 0.7, by, 1, "#ffb03b", { a: back, cone: 0.5, speed: 12, up: 1.5, life: 0.3 }); if (Math.random() < 0.3) F.glow(bx, 0.8, by, 1.3, "#ff9a3a", 0.15); }
      if (!own.hiss || (own.hiss -= dt) < 0) { own.hiss = 0.2; noise("hiss", near * (turbo ? 0.7 : 0.45), turbo ? 0.7 : 0.9 + (a.aim % 1) * 0.1); }
    }
    // Wheels that slide.
    const side = Math.abs(-p.vx * Math.sin(a.aim) + p.vy * Math.cos(a.aim)); if (side > 4.5 && Math.random() < dt * 26) F.dust(a.x, a.y, 1, { color: "#ffeed0", speed: 1, size: 0.34, alpha: 0.5 });
  }
  override update(dt: number): void {
    super.update(dt);
    const s = this.k.state(), p = s.players.get(this.k.me), a = this.k.actor(this.k.me), t = this.time, r = s.r, k = r / 24, c = course(r);
    // Foam on the floor
    let n = 0; for (const f of s.things.values()) if (f.kind === "foam" && n < 100) { const w = f.r * 1.08; this.foam.set(n++, f.x, 0, f.y, f.a, w, Math.min(1, f.r) * (0.85 + 0.05 * Math.sin(t * 3 + f.a * 5)), w); } this.foam.show(n);
    this.paper.update(t, dt); this.crowd.update(t, dt); if (s.phase === "lobby" || (s.phase === "playing" && s.timer < 2.5)) this.crowd.joy = Math.max(this.crowd.joy, 0.3);
    const s0 = spotOn(c, 0); for (let i = 0; i < 12; i++) { const g = i % 4, x = s0.x + (g < 2 ? -2.2 : 2.2) + ((i % 3) - 1) * 0.34, z = s0.y - s0.w - 0.35 + (i % 2) * 0.2; this.balloons.set(i, x + Math.sin(t * 1.2 + i) * 0.06, 3.7 + (i % 3) * 0.32 + Math.sin(t * 1.5 + i * 2) * 0.05, z, i, 1, 1, 1, 0, Math.sin(t * 1.2 + i) * 0.08); } this.balloons.show(12);
    const ra = t * 0.16, rx = (-3 + Math.cos(ra) * 9) * k, rz = (-7.8 + Math.sin(ra * 3) * 0.3) * k; this.robot.rotation.y = -Math.atan2(rz - this.robot.position.z, rx - this.robot.position.x); this.robot.position.set(rx, 0, rz);
    // The alarm: red light that turns, and water from above.
    this.wet += ((s.beat ? 1 : 0) - this.wet) * Math.min(1, dt * 2); const on = this.wet;
    if (on > 0.01) {
      if (on < 0.99) for (const l of this.track) this.lamps.set(l.i, { x: l.x, y: 4.6, z: l.z, color: "#ffc98a", size: 0.01, pool: 4.8, power: 0.3 * (1 - on * 0.85) });
      this.beacons.forEach((b, i) => { const f = 0.5 + 0.5 * Math.sin(t * 7 + i * 1.3), z = f * f * on; this.lamps.set(b.i, { x: b.x, y: 1.8, z: b.z, color: "#ff3424", size: 0.4 + 2.4 * z, pool: 8, power: 1.5 * z }); this.red.tint(i, z > 0.4 ? "#ff9a80" : "#b02a20"); });
      const fx = a?.x ?? 0, fz = a?.y ?? 0, most = this.k.mobile ? 110 : 320; for (let i = 0; i < most; i++) { const h = (i * 0.618 + t * 2.1) % 1, x = fx + ((i * 7.31) % 26) - 13 + Math.sin(i) * 0.5, z = fz + ((i * 4.77) % 20) - 12; this.rain.set(i, x, 6.5 * (1 - h), z, 0, 1, on, 1, 0.05, 0.05); if (h > 0.97 && i % 5 === 0 && Math.random() < dt * 40) this.k.fx.ring(x, z, 0.35, "#dff4ff", 0.3, 0.05, 0.6); } this.rain.show(most);
    } else this.rain.show(0);
    this.arrow.visible = !!p?.alive && !p.hold && s.phase !== "lobby" && !!a;
    this.late -= dt;
    if (p?.alive && a) this.meet(p, a, dt);
    if (!this.arrow.visible) return;
    const at = nearest(c, a!.x, a!.y), way = Math.atan2(at.dy, at.dx) + (wayOf(p!.tag) < 0 ? Math.PI : 0), wrong = Math.cos(way - Math.atan2(p!.vy, p!.vx)) < -0.3 && Math.hypot(p!.vx, p!.vy) > 2.5;
    this.arrow.position.set(a!.x + Math.cos(way) * 2, 0.09, a!.y + Math.sin(way) * 2); this.arrow.rotation.y = -way;
    this.arrow.scale.setScalar(wrong ? 1.7 + Math.sin(t * 14) * 0.25 : s.timer < 6 ? 1.3 + Math.sin(t * 8) * 0.12 : 0.7);
  }
  private honk = 0; private late = 0;
  /** Somebody comes right at you: they honk, and you both throw your arms up. */
  private meet(p: Player, a: Actor, dt: number): void {
    this.honk -= dt;
    if (this.honk > 0 || this.k.state().phase !== "playing") return;
    for (const [id, q] of this.k.state().players) {
      const b = this.k.actor(id);
      if (!b || q === p || !q.alive || q.tag === p.tag) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), close = ((p.vx - q.vx) * dx + (p.vy - q.vy) * dy) / (d || 1);
      if (d > 6.5 || close < 5) continue;
      this.honk = 1.4; sound("honk", 0.7, 0.85 + (q.color % 5) * 0.08);
      a.own.scared = b.own.scared = 0.6;
      break;
    }
  }
  override camera(at: Place, self: Player | undefined, overview: boolean): Shot | null {
    if (overview || !self?.inGame) return null;
    const up = innerHeight > innerWidth, v = 0.34;
    return { x: at.x + (self.alive ? self.vx * v : 0), y: at.y + (self.alive ? self.vy * v : 0) + (up ? 0 : -0.4), height: up ? 19 : 14.6, tilt: up ? 0.75 : 1 };
  }
  override event(f: Fx): boolean {
    if (f.k === "hit") { noise("thud", this.k.near(f.x, f.y) * 0.4, 1.5); return false; }
    if (f.k !== "do") return false;
    const F = this.k.fx, mine = f.id === this.k.me, near = mine ? 1 : this.k.near(f.x, f.y) * 0.5, a = this.k.actor(f.id);
    if (f.what === "tank") { noise("coin", near); noise("hiss", near, 0.6); F.burst(f.x, 0.8, f.y, 14, "#ff6b5e", { speed: 5, up: 6, size: 0.22 }); F.ring(f.x, f.y, 2, "#ffd23e", 0.35); if (mine) F.shake(0.2); }
    if (f.what === "papers") { noise("paper", near, 0.9); this.paper.spill(f.x, 0.4, f.y, this.k.mobile ? 12 : 26, Math.cos(f.a) * f.n, Math.sin(f.a) * f.n); F.dust(f.x, f.y, 3, { color: "#ffffff" }); }
    if (f.what === "crash") { noise("screech", Math.max(near, this.k.near(f.x, f.y) * 0.6)); noise("thud", Math.max(near, 0.4)); F.star(f.x, 1, f.y, 2, "#fff0a0", 0.26); F.sparks(f.x, 0.8, f.y, 22, "#ffd98a", { speed: 11, up: 5 }); this.paper.spill(f.x, 0.6, f.y, this.k.mobile ? 6 : 14, Math.cos(f.a) * 4, Math.sin(f.a) * 4); F.ring(f.x, f.y, 2.6, "#ffffff", 0.3); if (a) a.hero.act("hit"); if (mine || this.k.near(f.x, f.y) > 0.8) F.shake(mine ? 0.45 : 0.2); if (mine) navigator.vibrate?.(90); this.crowd.joy = 0.8; }
    if (f.what === "close") { noise("whoosh", near); if (mine) { noise("coin", 0.7, 1.15); F.ring(f.x, f.y, 1.8, "#8dffd0", 0.35); F.sparks(f.x, 1, f.y, 10, "#8dffd0", { speed: 6, up: 4 }); } }
    if (f.what === "lap" && mine && f.n === this.k.state().clock - 1) { this.late = 2.5; sound("ding", 1); }
    if (f.what === "lap") { this.crowd.joy = 1.2; if (mine) { play("win", 0.4); noise("cheer", 0.35); F.flash(f.x, f.y, 2, "#ffe27a", 0.3); F.confetti(f.x, 1, f.y, 20, { up: 7, speed: 4 }); } }
    if (f.what === "alarm") { for (const i of [0, 1, 2]) setTimeout(() => { if (this.root.parent) noise("alarm", 0.4); }, i * 950); F.shake(0.15); }
    if (f.what === "finish") { play(mine ? "win" : "ko", mine ? 1 : 0.5); noise("cheer", 0.5); this.crowd.joy = 2.5; F.confetti(f.x, 1.2, f.y, 50, { up: 9, speed: 6 }); }
    return true;
  }
  override buttons(): [string, string] { return ["Spray", ""]; }
  override how(): [string, string] { return ["Spray, and let go to refill", ""]; }
  override ready(p: Player): number { return p.dashCd > 0 ? 1 : p.meter; }
  override score(p: Player): string { const l = this.k.state().clock; return p.hold ? "finished" : `${Math.min(l, Math.floor(p.score) + 1)}/${l}`; }
  override status(p?: Player): string {
    const s = this.k.state();
    if (!p) return "";
    if (this.late > 0 && !p.hold) return "Last lap!";
    if (p.hold) return "Finished! Get in the way of the others";
    const all = [...s.players.values()].filter((q) => q.inGame), place = 1 + all.filter((q) => q !== p && (q.hold ? 99 : q.score) > p.score).length;
    return s.timer < 4 ? (p.tag === COUNTER ? "You go this way ↺" : "You go this way ↻") : `Lap ${Math.min(s.clock, Math.floor(p.score) + 1)} of ${s.clock}, place ${place}`;
  }
}
function extinguisher(): THREE.Group {
  const g = new THREE.Group();
  if (model(g, "extinguisher")) return g;
  put(g, G.tube, mat("#e8322c", { rough: 0.3 }), 0, 0, 0, [0.16, 0.55, 0.16]); put(g, G.half, mat("#e8322c", { rough: 0.3 }), 0, 0.27, 0, 0.16);
  put(g, G.tube, mat("#1f222b"), 0, 0.45, 0, [0.06, 0.14, 0.06]); put(g, G.box, mat("#1f222b"), 0.1, 0.52, 0, [0.26, 0.05, 0.07]); put(g, G.tube, mat("#f4f7ff"), 0, 0.02, 0, [0.165, 0.18, 0.165], false);
  return still(g);
}
