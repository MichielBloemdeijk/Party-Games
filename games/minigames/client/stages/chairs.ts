import * as THREE from "three";
import { play } from "../../../../core/client/audio.ts";
import { software, solid } from "../../../../core/client/device.ts";
import { buzz } from "../../../../core/client/feel.ts";
import type { Mood } from "../../../../core/client/film.ts";
import { LOOKS, Lamps } from "../../../../core/client/light.ts";
import { dice } from "../../../../core/client/nature.ts";
import { skyline } from "../../../../core/client/sky.ts";
import type { StudioOptions } from "../../../../core/client/studio.ts";
import { bevel, surface } from "../../../../core/client/surface.ts";
import { ALARM, cutOpen, JAM, placeOf, wayOf } from "../../rules/chairs.ts";
import { course, cutAt, DOORS, gap, inCut, nearest, POINTS, spotOn, stand } from "../../rules/course.ts";
import type { Fx, Player, Thing } from "../../schema.ts";
import type { HeroPose } from "../hero.ts";
import { G, drawn, mat, paint, put, still } from "../shapes.ts";
import { model } from "../models.ts";
import { sound } from "../sounds.ts";
import { Stage, type Actor, type Place, type Shot } from "../stage.ts";
import { Bits, Craft, Crowd, Herd, Litter, noise, shine } from "./craft.ts";
import { chevron, Flags, foamShape, Gauge, LEFT as TEAL, Passage, Pops, RIGHT as AMBER, SwingDoors, Tracks } from "./race.ts";
import { Office, cooler, copier, plant } from "./office.ts";

const BACK = -17.4, LEFT = -29.5, RIGHT = 27.5, FRONT = 21;
/** The top floor of an office, long after closing time, high above the city. */
export class ChairStage extends Stage {
  override readonly fixed = true;
  override readonly mood: [Mood, StudioOptions] = ["indoor", { look: { key: "#ffe2b8", power: 2.5, from: [-0.42, 1, 0.22], sky: "#93a4ee", ground: "#7a5a66", fill: 1.05, edge: "#9fd0ff", edgePower: 1.2, top: "#0d1440", mid: "#2b3178", horizon: "#8a5fb0", low: "#1a1c44", stars: 0.9, moon: 1 } }];
  override readonly together = false;
  private arrow!: THREE.Group;
  private foam!: Herd; private paper!: Litter; private crowd!: Crowd; private lamps!: Lamps;
  private track: { i: number; x: number; z: number }[] = [];
  private beacons: { i: number; x: number; z: number }[] = []; private red!: Herd; private rain!: Herd;
  private robot = new THREE.Group(); private balloons!: Herd;
  private wet = 0;
  private doors!: SwingDoors; private passage!: Passage; private tracks!: Tracks; private gauge!: Gauge; private pops!: Pops; private flags = new Flags(); private bits = new Bits(80); private ways!: Herd; private coming!: Herd;
  /** Of whoever you look at: the door ahead, when they came in, how long it is empty already, and how often that was explained. */
  private wrong = false; private warn = -1; private inFor = 0; private dry = 0; private told = 0; private zoom = 0; private last = 99;

  build(): void {
    const m = this.k.mode(), root = this.root, r = this.k.state().r, k = r / 24, c = course(r), rnd = dice(5), light = this.k.mobile, look = { ...LOOKS.indoor, ...this.mood[1].look };
    this.lamps = new Lamps(96); this.k.fx.floor = 0;
    const X0 = LEFT * k - 1, X1 = RIGHT * k + 1, Z0 = BACK * k - 1, Z1 = FRONT * k + 5;
    // Carpet tiles, and a track of polished wood through them.
    const floor = new THREE.Mesh(bevel(X1 - X0, 0.4, Z1 - Z0, 0.05), surface("carpet", { color: m.edgeColor, size: 1.1 })); floor.position.set((X0 + X1) / 2, -0.21, (Z0 + Z1) / 2); floor.receiveShadow = true; root.add(floor);
    this.band((p) => -p.w - 0.05, (p) => p.w + 0.05, 0.024, surface("wood", { color: m.floorColor, size: 0.32, wear: 0.3, rough: 0.42 }));
    this.kerb(-1); this.kerb(1);
    this.passage = new Passage(c, this.lamps, surface("wood", { color: "#c9a0e8", size: 0.32, wear: 0.2, rough: 0.42 })); root.add(this.passage.obj);
    // Marks in the middle, so that you see how fast you go.
    const mark = new Herd(bevel(1, 0.012, 0.13, 0.004), 60, solid({ color: "#fff3d6", roughness: 0.6 }), false), marks = Math.min(60, Math.round(c.long / 2.4)); for (let i = 0; i < marks; i++) { const p = spotOn(c, i / marks); mark.set(i, p.x, 0.028, p.y, -Math.atan2(p.dy, p.dx)); } mark.show(marks); mark.mesh.castShadow = false; root.add(mark.mesh);

    // Low partitions on both sides, in two colours, so that you always know which side you are on.
    const wall = new Craft().box("#ffffff", 0, 0.33, 0, 1, 0.58, 0.09, undefined, 0.02).box("#e9eef8", 0, 0.65, 0, 1.02, 0.07, 0.13, undefined, 0.02).box("#7b849c", 0.5, 0.33, 0, 0.06, 0.66, 0.12, undefined, 0.01).done(0.35), panels = new Herd(wall, POINTS, solid({ vertexColors: true, roughness: 0.7 })); let n = 0;
    for (const s of [-1, 1]) for (let i = 0; i < POINTS; i += 2) { const a = this.edge(i, s, 0.1), b = this.edge(i + 2, s, 0.1), l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.12 || this.mouth((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) continue; panels.set(n, (a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, -Math.atan2(b[1] - a[1], b[0] - a[0]), l + 0.02, 1, 1); panels.tint(n++, s > 0 ? (i % 8 < 4 ? "#ff7a4a" : "#ff8f5e") : i % 8 < 4 ? "#2fa6b8" : "#48b8c6"); }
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
    for (const [x, z, t] of [[-13.4, -5.6, 0.25], [-8.2, -5, -0.1], [8.4, -5.2, -0.12], [13.9, -5.2, 0.2], [-10.8, -1.7, 0.1]] as const) o.island(x, z, t);
    o.meeting(4.4, 1.75, 6.4, 4.6); o.sofa(14.6, -1.2, -0.5, "#e0664a"); o.table(11.8, -1.6); o.plant(16.2, -5.4, 1.4); o.plant(9.4, -2, 1.2); o.plant(-16, -4, 1.3); o.sofa(-18.2, 1.6, 1.3, "#5a8fd0"); o.table(-16.6, 2.6); o.plant(-16.9, 4.6, 1.1); o.plant(-19, -1.4, 1.3);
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
    for (const d of DOORS) { const p = spotOn(c, d.u), t = -Math.atan2(p.dy, p.dx) + Math.PI / 2, q = p.w + 0.22; for (const f of [w, o.glow, glass]) f.from(p.x, 0, p.y, t); for (const s of [-1, 1]) { w.box("#e7ecf8", s * q, 1.45, 0, 0.26, 2.9, 0.34).box("#ffd23e", s * q, 0.45, 0, 0.3, 0.9, 0.38); for (let i = 0; i < 3; i++) w.box("#20243a", s * q, 0.2 + i * 0.3, 0, 0.31, 0.12, 0.39, [0, 0, 0], 0.005); w.box("#5a6cae", s * (q + 0.95), 0.5, 0, 1.6, 1, 0.16).box("#e7ecf8", s * (q + 0.95), 1.03, 0, 1.64, 0.08, 0.2).box("#e7ecf8", s * (q + 0.95), 2.4, 0, 1.64, 0.1, 0.18).box("#e7ecf8", s * (q + 1.72), 1.7, 0, 0.09, 1.4, 0.16); glass.box("#bfe4ff", s * (q + 0.95), 1.7, 0, 1.5, 1.3, 0.03, undefined, 0.005); } w.box("#e7ecf8", 0, 2.98, 0, q * 2 + 0.3, 0.22, 0.38).box("#20243a", 0, 3.38, 0, 1.62, 0.7, 0.14); this.lamps.add({ x: p.x, y: 3.3, z: p.y, color: "#4aff9a", size: 1.9, pool: 3, power: 0.35 }); }
    this.doors = new SwingDoors(c, this.lamps); root.add(this.doors.obj);
    // Where everybody parks after the finish: a red carpet, with a golden spot for the winner.
    const mat_ = new Craft(); for (let i = 0; i < 12; i++) { const a = stand(c, i % 2 ? i + 1 : i + 1), p = nearest(c, a.x, a.y), t = -Math.atan2(p.dy, p.dx); mat_.from(a.x, 0, a.y, t).box("#ffd23e", 0, 0.012, 0, 1.36, 0.03, 1.5, undefined, 0.005).box("#d8384e", 0, 0.02, 0, 1.36, 0.03, 1.3, undefined, 0.005); if (i < 3) mat_.pole(["#ffd23e", "#dfe6f2", "#e09a5a"][i], 0, 0.03, 0, 0.6, 0.04).pole("#fff6dc", 0, 0.035, 0, 0.48, 0.04); } const carpet = mat_.mesh(0); carpet.castShadow = false; root.add(carpet);
    // Lamps over the track, warm, with dark in between.
    for (let i = 0; i < 17; i++) { const p = spotOn(c, (i + 0.5) / 17); this.track.push({ i: this.lamps.add({ x: p.x, y: 4.6, z: p.y, color: "#ffc98a", size: 0.01, pool: 4.8, power: 0.3 }), x: p.x, z: p.y }); }
    // Beacons that start to turn when it is the last lap.
    for (const u of [0.03, 0.16, 0.29, 0.42, 0.55, 0.68, 0.82, 0.95]) { const i = Math.round(u * POINTS), [x, z] = this.edge(i, u < 0.5 ? 1 : -1, 0.28); w.from(x, 0, z).pole("#3a4160", 0, 0.8, 0, 0.06, 1.6).pole("#2a3050", 0, 1.62, 0, 0.17, 0.08); this.beacons.push({ i: this.lamps.add({ x, y: 1.8, z, color: "#ff3a2a", size: 0.01, pool: 0.01, power: 0 }), x, z }); }
    this.red = new Herd(new THREE.SphereGeometry(0.15, 14, 10).scale(1, 1.2, 1), 8, new THREE.MeshBasicMaterial({ color: "#ffffff" })); this.red.mesh.castShadow = false; this.beacons.forEach((b, i) => { this.red.set(i, b.x, 1.78, b.z); this.red.tint(i, "#7a2a2a"); }); this.red.show(8); root.add(this.red.mesh);
    root.add(o.solid.mesh(0.3), this.lamps.obj); const g = o.glow.mesh(0, shine); g.castShadow = false; root.add(g); const pane = o.glass.mesh(0, new THREE.MeshStandardMaterial({ color: "#a8d8ff", transparent: true, opacity: 0.16, roughness: 0.1, depthWrite: false })); pane.castShadow = pane.receiveShadow = false; root.add(pane); this.lamps.obj.userData.free = () => this.lamps.dispose();
    root.add(skyline("city", look, { near: 46, far: 130, layers: 5, high: 15, foot: -34, color: "#2a2c6c" }));
    this.moon(k);

    const people: { x: number; y: number; z: number; turn: number }[] = []; for (let i = 0; i < 26; i++) { const top = true, x = s0.x + ((i >> 1) - 6) * 1.12 + (rnd() - 0.5) * 0.3, z = s0.y - s0.w - 1 - (i % 2) * 0.75 - rnd() * 0.3; if (Math.abs(Math.abs(x - s0.x) - 2.2) > 0.3 && o.free(x, z, 0.15)) people.push({ x, y: 0, z, turn: top ? 0 : Math.PI }); }
    for (const [x, z, t] of [[7.6, 8.6, 2.2], [1.6, 8.4, -2.4], [21.4, 7.4, -1.8], [-11.2, 8, -1.8], [-5.6, 12.8, 1.6], [16.9, 7.6, 2.4]] as const) if (o.free(x * k, z * k, 0.2)) people.push({ x: x * k, y: 0, z: z * k, turn: t });
    this.crowd = new Crowd(light ? people.filter((_, i) => i % 2 === 0) : people); root.add(this.crowd.obj);
    this.balloons = new Herd(new Craft().ball("#ffffff", 0, 0, 0, [0.3, 0.36, 0.3]).pole("#ffffff", 0, -0.38, 0, 0.05, 0.08, 0.01).line("#d8dcea", [[0, -0.4, 0], [0.05, -0.8, 0], [0, -1.3, 0]], 0.012).done(0.2), 12); for (let i = 0; i < 12; i++) this.balloons.tint(i, ["#ff5a5a", "#ffd23e", "#4ac0ff", "#7ae08a"][i % 4]); root.add(this.balloons.mesh);

    // Paper everywhere, and it does not stay where it is.
    const sheet = new THREE.PlaneGeometry(0.34, 0.46, 2, 2).rotateX(-Math.PI / 2), q = sheet.getAttribute("position"); for (let i = 0; i < q.count; i++) q.setY(i, q.getX(i) ** 2 * 0.7 + q.getZ(i) ** 2 * 0.25); sheet.computeVertexNormals();
    const print = drawn(64, (d, s) => { d.fillStyle = "#ffffff"; d.fillRect(0, 0, s, s); d.fillStyle = "#9aa4c4"; for (let y = 10; y < 56; y += 7) d.fillRect(8, y, y === 10 ? 24 : 34 + ((y * 7) % 14), 3); }), pm = solid({ map: print, side: THREE.DoubleSide, roughness: 0.9, emissive: "#ffffff", emissiveIntensity: 0.08 });
    const lie: { x: number; z: number; s: number; turn: number; y?: number }[] = [], many = software ? 60 : light ? 130 : 300; for (let i = 0; i < many; i++) { const u = rnd(), side = rnd() < 0.5 ? -1 : 1, p = spotOn(c, u, side * (rnd() < 0.55 ? spotOn(c, u).w * (0.55 + rnd() * 0.4) : spotOn(c, u).w + 0.5 + rnd() * 1.4)); lie.push({ x: p.x, z: p.y, s: 0.85 + rnd() * 0.3, turn: rnd() * 7, y: 0.04 + rnd() * 0.02 }); }
    this.paper = new Litter(sheet, pm, lie, () => 0); this.paper.herd.mesh.userData.free = () => { sheet.dispose(); print.dispose(); pm.dispose(); this.paper.herd.mesh.dispose(); }; root.add(this.paper.herd.mesh);

    // Foam: a flat blanket that grows together.
    this.foam = new Herd(foamShape(rnd), 100, solid({ vertexColors: true, roughness: 0.5, emissive: "#cfe0ff", emissiveIntensity: 0.16 })); this.foam.mesh.castShadow = false; root.add(this.foam.mesh);
    root.add(this.flags.herd.mesh); this.tracks = new Tracks(); this.gauge = new Gauge(); this.pops = new Pops(); root.add(this.tracks.herd.mesh, this.gauge.obj, this.pops.obj, this.bits.herd.mesh);
    // Two directions, two colours. These run away from the line at the start.
    this.ways = new Herd(chevron(), 16, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95, depthWrite: false })); this.ways.mesh.castShadow = this.ways.mesh.receiveShadow = false; this.ways.mesh.renderOrder = 2; root.add(this.ways.mesh);
    this.coming = new Herd(chevron(), 6, new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false })); this.coming.mesh.castShadow = this.coming.mesh.receiveShadow = false; this.coming.mesh.renderOrder = 7; root.add(this.coming.mesh);
    this.rain = new Herd(new THREE.BoxGeometry(0.026, 0.7, 0.026), 320, new THREE.MeshBasicMaterial({ color: "#bfe6ff", transparent: true, opacity: 0.62, depthWrite: false })); this.rain.mesh.castShadow = false; root.add(this.rain.mesh);
    // A robot that cleans, whatever happens.
    put(this.robot, G.tube, mat("#2c3350", { rough: 0.35 }), 0, 0.09, 0, [0.34, 0.13, 0.34]); put(this.robot, G.tube, mat("#e8edf8"), 0, 0.165, 0, [0.26, 0.03, 0.26]); put(this.robot, G.ball, mat("#5affb0", { glow: 1.6 }), 0.18, 0.19, 0, 0.045, false); still(this.robot); root.add(this.robot);

    // Points out which way you have to go.
    this.arrow = new THREE.Group(); const shape = new THREE.Shape(); shape.moveTo(0.75, 0); shape.lineTo(0.05, 0.55); shape.lineTo(0.05, 0.24); shape.lineTo(-0.6, 0.24); shape.lineTo(-0.35, 0); shape.lineTo(-0.6, -0.24); shape.lineTo(0.05, -0.24); shape.lineTo(0.05, -0.55); const flat = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), a = new THREE.Mesh(flat, paint("#ffd23e", 0.95)), b = new THREE.Mesh(flat, paint("#20243a", 0.55)); b.scale.setScalar(1.25); b.position.y = -0.01; a.renderOrder = 5; b.renderOrder = 4; this.arrow.add(b, a); this.arrow.userData.free = () => flat.dispose(); root.add(this.arrow);
  }
  override dispose(): void { this.k.fx.floor = -1e3; }

  /** The edge of the track at point i, on side s, and a bit further. */
  private edge(i: number, s: number, more = 0): [number, number] { const p = course(this.k.state().r).at[((i % POINTS) + POINTS) % POINTS], d = s * (p.w + more); return [p.x - p.dy * d, p.y + p.dx * d]; }
  /** Is this where the short cut leaves the track? There is no wall there. */
  private mouth(x: number, z: number): boolean { const c = course(this.k.state().r), q = inCut(c, x, z); return !!q && q.m > 0.2 && q.m < c.cut.long - 0.2 && Math.abs(q.off) < c.cut.w + 0.12; }
  private band(from: (p: { w: number }) => number, to: (p: { w: number }) => number, y: number, material: THREE.Material): void {
    const c = course(this.k.state().r), at: number[] = [], up: number[] = [], uv: number[] = [], index: number[] = [];
    for (let i = 0; i <= POINTS; i++) { const p = c.at[i % POINTS]; for (let k = 0; k <= 4; k++) { const d = from(p) + (to(p) - from(p)) * (k / 4); at.push(p.x - p.dy * d, y, p.y + p.dx * d); up.push(0, 1, 0); uv.push(i / 4, k / 4); } if (i < POINTS) for (let k = 0; k < 4; k++) { const a = i * 5 + k; index.push(a, a + 5, a + 1, a + 1, a + 5, a + 6); } }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(up, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index);
    const n = g.index!; for (let i = 0; i < n.count; i += 3) { const [a, b, d] = [n.getX(i), n.getX(i + 1), n.getX(i + 2)], cr = (at[b * 3 + 2] - at[a * 3 + 2]) * (at[d * 3] - at[a * 3]) - (at[b * 3] - at[a * 3]) * (at[d * 3 + 2] - at[a * 3 + 2]); if (cr < 0) { n.setX(i + 1, d); n.setX(i + 2, b); } }
    const o = new THREE.Mesh(g, material); o.receiveShadow = true; o.userData.free = () => g.dispose(); this.root.add(o);
  }
  /** Red and white, as on every real race track. */
  private kerb(s: number): void { const c = new Craft(); for (let i = 0; i < POINTS; i += 2) { const [ax, az] = this.edge(i, s, -0.22), [bx, bz] = this.edge(i + 2, s, -0.22), l = Math.hypot(bx - ax, bz - az); if (l < 0.1 || this.mouth((ax + bx) / 2, (az + bz) / 2)) continue; c.add(bevel(1, 0.04, 0.34, 0.012), (i / 2) % 2 ? "#ff4f42" : "#fff8ee", (ax + bx) / 2, 0.026, (az + bz) / 2, [0, -Math.atan2(bz - az, bx - ax), 0], l + 0.01, 1, 1); } const m = c.mesh(0); m.castShadow = false; this.root.add(m); }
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
    if (t.kind !== "tank") return null;
    const tank = extinguisher(); tank.position.y = 0.5; tank.scale.setScalar(1.7);
    const ring = new THREE.Mesh(G.flat, paint("#ffd23e", 0.95)), spot = new THREE.Mesh(G.spot, paint("#ff4a3a", 0.35, true)); ring.position.y = 0.035; ring.scale.setScalar(0.85); spot.position.y = 0.03; spot.scale.setScalar(1.1);
    g.add(tank, ring, spot); g.userData = { tank, ring };
    return g;
  }
  override moveThing(t: Thing, o: THREE.Object3D, dt: number): void {
    if (t.kind === "stack") { const u = o.userData; u.pop = t.n ? Math.min(1, (u.pop ?? 0) + dt * 2.6) : 0; o.visible = u.pop > 0.35; const k = Math.max(0, (u.pop - 0.35) / 0.65); o.scale.set(1 + 0.25 * Math.sin(k * Math.PI), k * (1 + 0.4 * Math.sin(k * Math.PI)), 1 + 0.25 * Math.sin(k * Math.PI)); return; }
    if (t.kind === "plant") { const u = o.userData; for (const p of this.k.state().players.values()) if (Math.hypot(p.x - t.x, p.y - t.y) < 1.7 && Math.hypot(p.vx, p.vy) > 2) { if (t.n === 2 && !(u.shake > 0)) { this.paper.spill(t.x, 0.9, t.y, 7); noise("paper", this.k.near(t.x, t.y) * 0.5, 1.3); } u.shake = 1; } if (t.n === 2 && this.k.state().beat === JAM) u.shake = Math.max(u.shake ?? 0, 0.55 + 0.45 * Math.sin(this.time * 5 + t.x)); u.shake = Math.max(0, (u.shake ?? 0) - dt * 1.6); u.o.rotation.z = Math.sin(this.time * 24) * 0.12 * u.shake; return; }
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
      a.hero.gear.add(c); own.head = [2.9, 0];
      own.tank = extinguisher(); own.tank.position.set(-0.28, 0.98, 0.42); own.tank.rotation.z = 1.35; own.tank.scale.setScalar(1.25); a.hero.gear.add(own.tank);
      own.level = 1;
    }
    const turbo = p.dashCd > 0, spin = p.stun > 0, done = placeOf(p.tag), far = done ? Math.hypot(a.x - stand(course(this.k.state().r), done).x, a.y - stand(course(this.k.state().r), done).y) : 0;
    if (!!own.done !== !!done) { own.done = !!done; own.tank.position.set(...(done ? [0.55, 0.95, 0.05] as const : [-0.28, 0.98, 0.42] as const)); own.tank.rotation.z = done ? -1.35 : 1.35; }
    pose.body = "sit"; pose.speed = 0; pose.lean = turbo ? -0.2 : 0; pose.arms = "hold";
    if ((own.scared = Math.max(0, (own.scared ?? 0) - dt)) > 0 || spin) { pose.arms = "up"; pose.lean = -0.35; }
    own.face = this.k.state().phase === "results" ? Math.min(1, (own.face ?? 0) + dt * 2.2) : 0;
    if (done && this.k.state().phase === "results") { pose.arms = done < 4 ? "up" : "hold"; a.hero.obj.position.y = done < 4 ? Math.abs(Math.sin(this.time * 6 + done)) * 0.16 : 0; }
    if (spin) { own.spin = (own.spin ?? 0) + dt * (6 + p.stun * 16); pose.spin = own.spin; if (Math.random() < dt * 30) F.dust(a.x, a.y, 1, { color: "#fff0d8", speed: 2.5, size: 0.4 }); } else if (own.spin) { own.spin %= 6.283; if (own.spin > 3.1416) own.spin -= 6.283; own.spin *= Math.exp(-9 * dt); pose.spin = Math.abs(own.spin) < 0.02 ? (own.spin = 0) : own.spin; } else pose.spin = 0;
    // They turn around to the camera for the picture.
    if (done && own.face > 0) { const e = own.face * own.face * (3 - 2 * own.face), to = Math.atan2(Math.sin(Math.PI / 2 - a.aim), Math.cos(Math.PI / 2 - a.aim)); pose.spin = -to * e; }
    if (!(done && this.k.state().phase === "results")) a.hero.obj.position.y = done ? Math.sin(Math.min(1, far / 4) * Math.PI) * 1.5 : 0;
    a.hero.lift(0.42);
    this.flags.fly(a.x, a.hero.obj.position.y, a.y, -a.aim + (pose.spin ?? 0), wayOf(p.tag) < 0 ? TEAL : AMBER, Math.sin(this.time * 7 + a.x) * 0.05 + Math.min(0.3, a.speed * 0.015));
    if (a.speed > 3) this.paper.blow(a.x, a.y, Math.cos(Math.atan2(p.vy, p.vx)) * a.speed, Math.sin(Math.atan2(p.vy, p.vx)) * a.speed, 0.95, 0.9 + a.speed * 0.05);
    // Is somebody spraying? The tank is only getting emptier then.
    const spraying = (p.meter < own.level - 1e-4 && p.meter > 0) || (turbo && this.k.state().phase === "playing");
    own.level = p.meter;
    own.foam = Math.max(0, (own.foam ?? 0) - dt); if (spraying && this.k.state().phase === "playing") own.foam = 0.12;
    if (own.foam > 0 && dt > 0) {
      const way = done ? 0 : Math.PI, back = a.aim + way, bx = a.x + Math.cos(back) * (done ? 1.1 : 0.75), by = a.y + Math.sin(back) * (done ? 1.1 : 0.75), big = turbo ? 1.5 : done ? 1.35 : 1;
      F.smoke(bx, 0.85, by, 1, "#ffffff", { a: back, cone: done ? 0.22 : 0.35, speed: (done ? 13 : 9) * big, up: done ? 1.6 : 0.4, size: 0.32 * big, life: 0.29, alpha: near === 1 ? 0.72 : 0.44 });
      if (Math.random() < dt * 40) this.bits.throw(bx + Math.cos(back) * 0.6, 0.7, by + Math.sin(back) * 0.6, 1, "#ffffff", { speed: 2.6, up: 1.6, size: 0.09, life: 0.45, gravity: 5 });
      if (turbo) { F.sparks(bx, 0.7, by, 1, "#ffb03b", { a: back, cone: 0.5, speed: 12, up: 1.5, life: 0.3 }); if (Math.random() < 0.3) F.glow(bx, 0.8, by, 1.3, "#ff9a3a", 0.15); }
      if (!own.hiss || (own.hiss -= dt) < 0) { own.hiss = 0.2; noise("hiss", near * (turbo ? 0.7 : 0.45), turbo ? 0.7 : 0.9 + (a.aim % 1) * 0.1); }
    }
    // Two lines through the foam.
    if (dt > 0 && !done) { let in_ = false; for (const f of this.k.state().things.values()) if (f.kind === "foam" && (f.x - a.x) ** 2 + (f.y - a.y) ** 2 < f.r * f.r) { in_ = true; break; } own.white = in_ ? 0.45 : Math.max(0, (own.white ?? 0) - dt); if (own.white > 0) { const l = Math.hypot(a.x - (own.tx ?? a.x), a.y - (own.ty ?? a.y)); if (own.tx === undefined || l > 0.45) { if (own.tx !== undefined) this.tracks.draw(own.tx, own.ty, a.x, a.y); own.tx = a.x; own.ty = a.y; } } else own.tx = undefined; }
    // Right behind somebody, or far behind everybody: the air pulls you along.
    if (!done && p.vz > 0.16 && a.speed > 7 && near > 0.3 && Math.random() < dt * 24) { const q = Math.atan2(p.vy, p.vx), o = Math.random() < 0.5 ? 0.6 : -0.6; F.sparks(a.x - Math.sin(q) * o, 0.5 + Math.random(), a.y + Math.cos(q) * o, 1, "#d8f0ff", { a: q + Math.PI, cone: 0.05, speed: 7, up: 0, life: 0.25 }); }
    // Wheels that slide.
    const side = Math.abs(-p.vx * Math.sin(a.aim) + p.vy * Math.cos(a.aim)); if (side > 4.5 && Math.random() < dt * 26) F.dust(a.x, a.y, 1, { color: "#ffeed0", speed: 1, size: 0.34, alpha: 0.5 });
  }
  override update(dt: number): void {
    super.update(dt);
    const s = this.k.state(), id = this.k.watch?.focus ?? this.k.me, p = s.players.get(id), a = this.k.actor(id), t = this.time, r = s.r, k = r / 24, c = course(r);
    // Foam on the floor
    let n = 0; for (const f of s.things.values()) if (f.kind === "foam" && n < 100) { const w = f.r, h = 0.24 + 0.52 * Math.min(1, f.r / 0.95); this.foam.set(n, f.x, 0.012 + (n % 7) * 0.002, f.y, f.a, w, h, w); n++; } this.foam.show(n);
    this.paper.update(t, dt); this.crowd.update(t, dt); if (s.phase === "lobby" || (s.phase === "playing" && s.timer < 2.5)) this.crowd.joy = Math.max(this.crowd.joy, 0.3);
    const s0 = spotOn(c, 0); for (let i = 0; i < 12; i++) { const g = i % 4, x = s0.x + (g < 2 ? -2.2 : 2.2) + ((i % 3) - 1) * 0.34, z = s0.y - s0.w - 0.35 + (i % 2) * 0.2; this.balloons.set(i, x + Math.sin(t * 1.2 + i) * 0.06, 3.7 + (i % 3) * 0.32 + Math.sin(t * 1.5 + i * 2) * 0.05, z, i, 1, 1, 1, 0, Math.sin(t * 1.2 + i) * 0.08); } this.balloons.show(12);
    const ra = t * 0.16, rx = (-3 + Math.cos(ra) * 9) * k, rz = (-7.8 + Math.sin(ra * 3) * 0.3) * k; this.robot.rotation.y = -Math.atan2(rz - this.robot.position.z, rx - this.robot.position.x); this.robot.position.set(rx, 0, rz);
    // The alarm: red light that turns, and water from above.
    this.wet += ((s.beat >= ALARM ? 1 : 0) - this.wet) * Math.min(1, dt * 2); const on = this.wet;
    if (on > 0.01) {
      if (on < 0.99) for (const l of this.track) this.lamps.set(l.i, { x: l.x, y: 4.6, z: l.z, color: "#ffc98a", size: 0.01, pool: 4.8, power: 0.3 * (1 - on * 0.85) });
      this.beacons.forEach((b, i) => { const f = 0.5 + 0.5 * Math.sin(t * 7 + i * 1.3), z = f * f * on; this.lamps.set(b.i, { x: b.x, y: 1.8, z: b.z, color: "#ff3424", size: 0.4 + 2.4 * z, pool: 8, power: 1.5 * z }); this.red.tint(i, z > 0.4 ? "#ff9a80" : "#b02a20"); });
      const fx = a?.x ?? 0, fz = a?.y ?? 0, most = this.k.mobile ? 110 : 320; for (let i = 0; i < most; i++) { const h = (i * 0.618 + t * 2.1) % 1, x = fx + ((i * 7.31) % 26) - 13 + Math.sin(i) * 0.5, z = fz + ((i * 4.77) % 20) - 12; this.rain.set(i, x, 6.5 * (1 - h), z, 0, 1, on, 1, 0.05, 0.05); if (h > 0.97 && i % 5 === 0 && Math.random() < dt * 40) this.k.fx.ring(x, z, 0.35, "#dff4ff", 0.3, 0.05, 0.6); } this.rain.show(most);
    } else this.rain.show(0);
    if (a && p) { const e = this.ahead(a.x, a.y, wayOf(p.tag), innerWidth < innerHeight ? 9 : 7), k = 1 - Math.exp(-5 * dt); this.lead.x += (e.x - a.x - this.lead.x) * k; this.lead.z += (e.y - a.y - this.lead.z) * k; }
    const C = this.k.content().chairs.main, open = cutOpen(s.timer, s.beat, C.cutOpen, C.cutEvery), soon = cutOpen(s.timer + 1.2, s.beat, C.cutOpen, C.cutEvery) !== open ? 1 : 0, mid = cutAt(c, c.cut.long / 2);
    this.passage.update(dt, t, open && s.phase !== "lobby", soon, this.k.near(mid.x, mid.y) * 0.6, this.inDoor);
    this.flags.show();
    if (this.k.watch) { this.race(undefined, undefined, dt); this.arrow.visible = false; return; }
    this.race(p, a, dt);
    this.arrow.visible = !!p?.alive && !p.hold && s.phase !== "lobby" && !!a;
    this.late -= dt; this.newsFor -= dt;
    if (p?.alive && a) this.meet(p, a, dt);
    this.wrong = false;
    if (!a || !p?.alive) return;
    if (p.hold && s.phase === "playing" && this.inFor > 0.9 && C.side > 0) {
      // The spray points forward now. Show its reach and light up a chair in the stream.
      const dx = Math.cos(a.aim), dz = Math.sin(a.aim), col = p.meter > 0 ? "#93efff" : "#ff7355";
      this.k.marks.line(a.x, a.y, a.x + dx * C.side, a.y + dz * C.side, col, { width: 0.22 });
      for (const q of s.players.values()) {
        if (!q.alive || q.hold) continue;
        const x = q.x - a.x, z = q.y - a.y, d = Math.hypot(x, z);
        if (d < C.side && x * dx + z * dz > 0.86 * d) this.k.marks.ring(q.x, q.y, 0.9, col, { urgent: 1 });
      }
    }
    if (!this.arrow.visible) return;
    const dir = wayOf(p.tag), on1 = this.ahead(a.x, a.y, dir, 0.6), v = Math.hypot(p.vx, p.vy);
    this.wrong = (on1.dx * p.vx + on1.dy * p.vy) * dir < -0.3 * v && v > 2.5;
    // Point into the next bend, with room to correct a skid against a wall.
    const to = this.ahead(a.x, a.y, dir, 3.8 + Math.min(v, 14) * 0.2);
    const way = Math.atan2(to.y - a.y, to.x - a.x), distance = 2.1 + Math.sin(t * 5) * 0.12;
    this.arrow.position.set(a.x + Math.cos(way) * distance, 0.62, a.y + Math.sin(way) * distance);
    (this.arrow.children[1] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).material.color.set(this.wrong ? "#ff5a4a" : dir < 0 ? TEAL : AMBER);
    this.arrow.rotation.y = -way;
    this.arrow.scale.setScalar(this.wrong ? 1.45 + Math.sin(t * 14) * 0.2 : s.timer < 6 ? 1.12 + Math.sin(t * 8) * 0.1 : 0.84);
  }
  private lead = { x: 0, z: 0 };
  private readonly inDoor = (x: number, z: number) => { for (const q of this.k.state().players.values()) if (q.alive && (q.x - x) ** 2 + (q.y - z) ** 2 < 2 && !!inCut(course(this.k.state().r), q.x, q.y)) { const c = course(this.k.state().r), i = inCut(c, q.x, q.y)!; if (i.m > c.cut.a - 0.5 && i.m < c.cut.b + 0.5) return true; } return false; };
  /** The way from here, `far` metres further on: along the track, or through the short cut for whoever is in it. */
  private ahead(x: number, z: number, way: number, far: number): { x: number; y: number; dx: number; dy: number } {
    const c = course(this.k.state().r), n = nearest(c, x, z), q = Math.abs(n.off) > n.w - 0.3 ? inCut(c, x, z) : null;
    if (q && Math.abs(q.off) < c.cut.w + 0.2) { const m = q.m + way * far, over = m < 0 ? m : m > c.cut.long ? m - c.cut.long : 0; return over ? spotOn(c, (way > 0 ? c.cut.to : c.cut.from) + over / c.long) : cutAt(c, m); }
    return spotOn(c, n.u + (way * far) / c.long);
  }
  /** What only a race has: doors, the way at the start, who comes at you, your foam, and the last seconds. */
  private race(p: Player | undefined, a: Actor | undefined, dt: number): void {
    const s = this.k.state(), t = this.time, c = course(s.r), s0 = spotOn(c, 0), racing = !!p?.alive && !!a && !placeOf(p.tag) && s.phase === "playing";
    this.zoom = Math.max(0, this.zoom - dt * 2.2); this.inFor = p && placeOf(p.tag) ? this.inFor + dt : 0; this.bits.update(dt); this.tracks.update(dt); this.pops.update(dt);
    // Arrows that run away from the line, both ways.
    const start = s.phase === "countdown" || (s.phase === "playing" && s.timer < 3), fade = s.phase === "playing" ? Math.max(0, 1 - Math.max(0, s.timer - 1.8) / 1.2) : 1;
    if (start) { for (let i = 0; i < 12; i++) { const way = i % 2 ? -1 : 1, k = i >> 1, q = spotOn(c, (way * (4.6 + k * 1.5)) / c.long), z = (1.1 + 0.75 * Math.max(0, Math.sin(t * 7 - k * 0.9))) * fade; this.ways.set(i, q.x, 0.07, q.y, -Math.atan2(q.dy * way, q.dx * way), z, 1, z * 1.5); this.ways.tint(i, way > 0 ? AMBER : TEAL); } this.ways.show(12); } else this.ways.show(0);
    // Who comes at you?
    this.warn = -1; let n = 0;
    if (racing) {
      const me = nearest(c, a.x, a.y), u = me.u, way = wayOf(p.tag), cam = this.view, w = cam.wide * 0.9;
      for (const [id, q] of s.players) {
        if (!q.alive || !q.inGame || q.tag % 4 === p.tag % 4 || placeOf(q.tag)) continue;
        const b = this.k.actor(id); if (!b) continue; const v = nearest(c, b.x, b.y).u, far = gap(u, v) * way * c.long; if (far < 0 || far > 34) continue;
        for (const [i, d] of DOORS.entries()) { const mine = gap(u, d.u) * way * c.long, theirs = gap(d.u, v) * way * c.long; if (mine > -0.5 && mine < 15 && theirs > -0.5 && theirs < 17) this.warn = i; }
        const out = (x: number, z: number) => { const dx = x - cam.x, dz = z - cam.z; return Math.max(Math.abs(dx) / w, dz < 0 ? -dz / cam.up : dz / cam.low); }; if (out(b.x, b.y) < 1.06 || n >= 6) continue;
        // In the lane where they drive, as far along the track as you can still see, and pointing at you.
        const lane = nearest(c, b.x, b.y).off; let on: { x: number; y: number; dx: number; dy: number } | null = null; for (let m = 3; m < far; m += 0.8) { const q2 = spotOn(c, u + (way * m) / c.long, Math.max(-1.6, Math.min(1.6, lane))); if (out(q2.x, q2.y) > 0.86) break; on = q2; } if (!on) continue;
        const z = (1.2 + 0.8 * Math.max(0, 1 - far / 34)) * (1 + Math.sin(t * 12) * 0.12); this.coming.set(n, on.x, 0.3, on.y, -Math.atan2(-on.dy * way, -on.dx * way), z, 1, z); this.coming.tint(n++, this.k.color(id));
      }
    }
    this.coming.show(n); this.doors.update(dt, t, s.players.values(), this.warn);
    // Foam.
    this.gauge.obj.visible = racing; if (racing) { this.gauge.obj.position.set(a.x, 0, a.y); this.gauge.set(p.meter, p.dashCd > 0, t, dt); }
    if (racing && p.meter <= 0 && p.dashCd <= 0) { if (this.dry === 0) { this.told++; noise("hiss", 0.35, 2.2); } this.dry += dt; } else if (!racing || p.meter > 0.12) this.dry = 0;
    // How long the others still have.
    let end = 0; for (const f of s.things.values()) if (f.kind === "flag") end = f.v; const left = Math.ceil(end - s.timer);
    if (end && s.phase === "playing" && left !== this.last && left > 0 && left <= 15) { const hot = left <= 5; if (racing) { if (hot || left % 5 === 0) this.count = this.pops.show(String(left), hot ? "#ff5a4a" : "#ffe27a", a.x, 3.1, a.y, hot ? 2.6 : 2, 0.95); } else if (hot || left % 5 === 0) { this.count = null; this.pops.show(String(left), hot ? "#ff5a4a" : "#ffe27a", s0.x, 4.3, s0.y - 2, hot ? 3 : 2.4, 0.95); } if (hot) sound("tick", 0.9, 1.2); }
    this.last = left; if (this.count?.visible && a) { this.count.position.x = a.x; this.count.position.z = a.y; }
  }
  private count: THREE.Sprite | null = null;
  /** What you see of the floor: the middle, half as wide, and how far up and down. */
  private view = { x: 0, z: 0, wide: 10, up: 8, low: 6 };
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
    const s = this.k.state(), wide = innerWidth / innerHeight, up = wide < 1, c = course(s.r), s0 = spotOn(c, 0), V = this.view;
    // From between the desks: everybody on the red carpet, and behind them the line, the crowd and the sign.
    if (s.phase === "results") {
      // The finale moves the camera up to 30% closer. Keep both you and the winner in that shot.
      const row = s0.y + s0.w + 1.2;
      let left = s0.x, right = s0.x, front = row;
      for (const p of s.players.values()) {
        const seat = placeOf(p.tag);
        if (!seat || (wide < 1.4 && p !== self && seat !== 1)) continue;
        const q = stand(c, seat);
        left = Math.min(left, q.x); right = Math.max(right, q.x); front = Math.max(front, q.y);
      }
      const x = (left + right) / 2, half = (right - left) / 2 + 1;
      const far = Math.max(up ? 13.5 : 9.4, half / (0.7 * Math.tan(23 * Math.PI / 180) * wide) + 1);
      return { from: [x + 0.4, up ? 5.2 : 3.3, front + far], to: [x, 1.45, row] };
    }
    if (overview || !self?.inGame) return null;
    // Before the start you see both ways.
    if (s.phase === "countdown") return { x: s0.x, y: s0.y + (up ? 2 : 0.6), height: up ? 26 : 17.5, tilt: up ? 0.7 : 0.95 };
    // Once you are in, you watch the line from behind your own back.
    if (placeOf(self.tag) && this.inFor > 0.9) { const k = Math.min(1, (this.inFor - 0.9) / 0.7), e = 1 - (1 - k) ** 3, x = s0.x + (at.x - s0.x) * (up ? 0.85 : 0.5); return { from: [x + (1 - e) * 2, (up ? 8.2 : 6) + (1 - e) * 5, at.y + (up ? 11.5 : 7.6) + (1 - e) * 2], to: [x, up ? 1.2 : 1.75, at.y - (up ? 2.6 : 3.2)] }; }
    // On an upright phone you look from higher up, and further to where you go, or a corner comes as a surprise.
    const v = Math.min(18, Math.hypot(self.vx, self.vy)), look = placeOf(self.tag) ? 0 : up ? 0.42 : 0.35 + 0.3 * Math.min(1, v / 9), h = (up ? 25.5 : 13.6) + v * (up ? 0.12 : 0.24) - this.zoom * 2.4;
    // Keep your own chair away from the scoreboard and thumbs, even when a turbo kicks in.
    const half = 0.364 * h, room = half * wide, reach = this.wrong ? look * 0.32 : look;
    const x = at.x + Math.max(-room * 0.31, Math.min(room * 0.44, this.lead.x * reach + self.vx * 0.06));
    const y = at.y + Math.max(-half * 0.42, Math.min(half * 0.45, this.lead.z * reach + self.vy * 0.06 + (up ? 1.6 : -0.3)));
    Object.assign(V, { x, z: y, wide: half * wide, up: half * (up ? 1.4 : 1.7), low: half * (up ? 0.6 : 1.05) });
    return { x, y, height: h, tilt: up ? 0.66 : 1 };
  }
  override event(f: Fx): boolean {
    if (f.k === "hit") { noise("thud", this.k.near(f.x, f.y) * 0.4, 1.5); return false; }
    if (f.k !== "do") return false;
    const F = this.k.fx, mine = f.id === this.k.me, near = mine ? 1 : this.k.near(f.x, f.y) * 0.5, a = this.k.actor(f.id);
    if (f.what === "tank") { noise("coin", near); noise("hiss", near, 0.6); this.bits.throw(f.x, 0.8, f.y, 10, "#ff6b5e", { speed: 5, up: 6, size: 0.12 }); F.ring(f.x, f.y, 2, "#ffd23e", 0.35); if (mine) F.shake(0.2); }
    if (f.what === "papers") { noise("paper", near, 0.9); this.paper.spill(f.x, 0.4, f.y, this.k.mobile ? 12 : 26, Math.cos(f.a) * f.n, Math.sin(f.a) * f.n); F.dust(f.x, f.y, 3, { color: "#ffffff" }); }
    if (f.what === "jams") { this.tell("Paper jam!", 2.4); noise("alarm", 0.22, 1.5); }
    // A copier throws a pile of paper on the track.
    if (f.what === "jam") { const v = f.n / 10; noise("paper", this.k.near(f.x, f.y) * 0.8, 0.8); noise("thud", this.k.near(f.x, f.y) * 0.25, 1.8); this.paper.spill(f.x, 1.2, f.y, this.k.mobile ? 6 : 13, Math.cos(f.a) * v * 1.6, Math.sin(f.a) * v * 1.6); this.bits.throw(f.x, 1.2, f.y, 5, "#ffffff", { speed: 3, up: 5, size: 0.1 }); return true; }
    if (f.what === "in" && mine) { noise("whoosh", 0.7, 1.2); this.tell("Short cut!", 1.2); F.ring(f.x, f.y, 2, "#cdb0ff", 0.35); }
    if (f.what === "outof" && mine) { noise("coin", 0.5, 1.2); this.zoom = 0.7; }
    if (f.what === "crash") { noise("screech", Math.max(near, this.k.near(f.x, f.y) * 0.6)); noise("thud", Math.max(near, 0.4)); F.star(f.x, 1, f.y, 1.1, "#fff0a0", 0.2); F.sparks(f.x, 0.8, f.y, 22, "#ffd98a", { speed: 11, up: 5 }); this.paper.spill(f.x, 0.6, f.y, this.k.mobile ? 6 : 14, Math.cos(f.a) * 4, Math.sin(f.a) * 4); F.ring(f.x, f.y, 2.6, "#ffffff", 0.3); if (a) a.hero.act("hit"); if (mine || this.k.near(f.x, f.y) > 0.8) F.shake(mine ? 0.45 : 0.2); if (mine) buzz(90); this.crowd.joy = 0.8; }
    if (f.what === "close") { noise("whoosh", near); if (mine) { noise("coin", 0.7, 1.15); F.ring(f.x, f.y, 1.8, "#8dffd0", 0.35); F.sparks(f.x, 1, f.y, 10, "#8dffd0", { speed: 6, up: 4 }); this.zoom = f.n ? 1 : 0.4; if (f.n) { noise("cheer", 0.4, 1.2); F.flash(f.x, f.y, 2.4, "#8dffd0", 0.3); F.shake(0.25); this.bits.throw(f.x, 0.8, f.y, 14, "#ffffff", { speed: 5, up: 5, size: 0.11 }); buzz(40); } } }
    if (f.what === "lap" && mine && f.n === this.k.state().clock - 1) { this.late = 2.5; sound("ding", 1); }
    if (f.what === "lap") { this.crowd.joy = 1.2; if (mine) { play("win", 0.4); noise("cheer", 0.35); F.flash(f.x, f.y, 2, "#ffe27a", 0.3); F.confetti(f.x, 1, f.y, 20, { up: 7, speed: 4 }); } }
    if (f.what === "alarm") { for (const i of [0, 1, 2]) setTimeout(() => { if (this.root.parent) noise("alarm", 0.4); }, i * 950); F.shake(0.15); }
    if (f.what === "finish") {
      const c = course(this.k.state().r), s0 = spotOn(c, 0), col = f.n === 1 ? "#ffd23e" : f.n === 2 ? "#e6eefc" : f.n === 3 ? "#ffb070" : "#ffffff"; this.crowd.joy = 2.5; this.came.set(f.id, this.time); this.pops.show(nth(f.n), col, f.x, 2.9, f.y, mine ? 3.6 : f.n < 4 ? 2 : 1.4, mine ? 1.5 : 0.9);
      const best = f.n < 4, side = this.k.mobile ? 4 : 8; for (const q of [-1, 1]) F.confetti(s0.x + q * 2.2, 2.6, s0.y - s0.w, best ? 34 : 14, { up: 8, speed: 5 }); F.sparks(f.x, 1, f.y, best ? 26 : 12, col, { speed: 10, up: 7, life: 0.5 }); this.bits.throw(f.x, 0.8, f.y, best ? 26 : 12, "#ffffff", { speed: 7, up: 7, size: 0.13 }); this.paper.spill(f.x, 0.6, f.y, this.k.mobile ? 8 : 20, Math.cos(f.a) * 5, 0); F.dust(f.x, f.y, best ? 9 : 5, { color: "#ffffff", speed: 6, size: 0.7 }); for (const q of [-1, 1]) F.smoke(s0.x + q * 0.4, 0.4, s0.y + q * (s0.w - 0.2), 6, "#ffffff", { a: -q * Math.PI / 2, cone: 0.5, speed: 8, up: 3, size: 0.5, life: 0.6, alpha: 0.9 });
      // Everybody takes a picture.
      for (let i = 0; i < side; i++) setTimeout(() => { if (this.root.parent) F.glow(s0.x + (Math.random() - 0.5) * 11, 1.3 + Math.random() * 0.5, s0.y - s0.w - 0.9 - Math.random(), 1.1, "#ffffff", 0.09); }, i * 90 + Math.random() * 60); play(mine ? "win" : "ko", mine ? 1 : 0.45); noise("cheer", mine || f.n === 1 ? 0.8 : 0.4); if (mine || f.n === 1) { noise("bell", 0.6); F.shake(mine ? 0.5 : 0.2); } if (mine) buzz(150);
    }
    return true;
  }
  override buttons(): [string, string] { return ["Hold: spray", ""]; }
  override how(): [string, string] { return ["Hold to spray: that drives you. Let go to refill and turn tighter", ""]; }
  override ready(p: Player): number { return p.dashCd > 0 ? 1 : p.meter > 0 ? p.meter : 0.05 + 0.05 * Math.sin(this.time * 45); }
  override plate(p: Player): string { return this.dry > 0.25 && this.dry < 1.6 && this.told <= 3 && p === this.k.state().players.get(this.k.me) ? "Let go!" : placeOf(p.tag) && this.time - (this.came.get(this.idOf(p)) ?? -9) > 1.6 && this.k.state().phase !== "results" ? nth(placeOf(p.tag)) : ""; }
  /** When somebody came in. Until the big number is gone, the small one waits. */
  private came = new Map<string, number>();
  private idOf(p: Player): string { for (const [id, q] of this.k.state().players) if (q === p) return id; return ""; }
  private news = ""; private newsFor = 0;
  private tell(text: string, long: number): void { this.news = text; this.newsFor = long; }
  /** The time of the winner, and how much later the others were. Before that: how many metres still to go. */
  override score(p: Player): string {
    const s = this.k.state(), small = Math.min(innerWidth, innerHeight) < 500;
    // On a phone there is only room for a few letters. Which place somebody has is next to it already, so this is their lap.
    if (small) { const n = placeOf(p.tag); if (!n) return `L${Math.min(s.clock, Math.floor(p.score) + 1)}`; let first = p.vz; for (const q of s.players.values()) if (placeOf(q.tag)) first = Math.min(first, q.vz); return n > 1 ? p.vz - first < 1 ? "+<1" : `+${Math.round(p.vz - first)}` : "In!"; }
    if (!placeOf(p.tag)) return `${Math.max(1, Math.round((s.clock - p.score) * course(s.r).long))} m`;
    let first = p.vz; for (const q of s.players.values()) if (placeOf(q.tag)) first = Math.min(first, q.vz); const gap = p.vz - first;
    return gap > 0 ? gap < 0.01 ? "+<0.01" : `+${gap.toFixed(gap < 1 ? 2 : 1)}` : `${Math.floor(first / 60)}:${(first % 60).toFixed(1).padStart(4, "0")}`;
  }
  override status(p?: Player): string {
    const s = this.k.state(); if (!p) return ""; let end = 0; for (const f of s.things.values()) if (f.kind === "flag") end = f.v; const left = Math.max(0, Math.ceil(end - s.timer));
    if (placeOf(p.tag)) return this.inFor < 2.5 ? `You are ${nth(placeOf(p.tag)).toLowerCase()}!` : "Spray at the others!";
    if (this.wrong) return "Turn around!";
    if (end) return `${left} seconds to get in!`;
    if (this.late > 0) return "Last lap!"; if (this.newsFor > 0) return this.news;
    const all = [...s.players.values()].filter((q) => q.inGame), place = 1 + all.filter((q) => q !== p && q.score > p.score).length;
    return s.timer < 4 ? (wayOf(p.tag) < 0 ? "Go left!" : "Go right!") : `Lap ${Math.min(s.clock, Math.floor(p.score) + 1)} of ${s.clock}, ${nth(place).toLowerCase()}`;
  }
}
const nth = (n: number) => `${n}${["TH", "ST", "ND", "RD"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? "TH"}`;
function extinguisher(): THREE.Group {
  const g = new THREE.Group();
  if (model(g, "extinguisher")) return g;
  put(g, G.tube, mat("#e8322c", { rough: 0.3 }), 0, 0, 0, [0.16, 0.55, 0.16]); put(g, G.half, mat("#e8322c", { rough: 0.3 }), 0, 0.27, 0, 0.16);
  put(g, G.tube, mat("#1f222b"), 0, 0.45, 0, [0.06, 0.14, 0.06]); put(g, G.box, mat("#1f222b"), 0.1, 0.52, 0, [0.26, 0.05, 0.07]); put(g, G.tube, mat("#f4f7ff"), 0, 0.02, 0, [0.165, 0.18, 0.165], false);
  return still(g);
}
