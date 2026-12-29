import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { play } from "../../../../core/client/audio.ts";
import { software, solid } from "../../../../core/client/device.ts";
import { $, el, setText } from "../../../../core/client/dom.ts";
import { buzz } from "../../../../core/client/feel.ts";
import type { Mood } from "../../../../core/client/film.ts";
import { Lamps } from "../../../../core/client/light.ts";
import { dice } from "../../../../core/client/nature.ts";
import type { StudioOptions } from "../../../../core/client/studio.ts";
import { clock, patch } from "../../../../core/client/shade.ts";
import { bevel, puck, surface } from "../../../../core/client/surface.ts";
import { CALL, DOWN, FIGHT, UP, WAITING, cab, deep, edgeRider, hall, jumpPoints, lastCall, pushTarget } from "../../rules/lift.ts";
import type { Fx, Player, Thing } from "../../schema.ts";
import type { HeroPose } from "../hero.ts";
import { G, drawn, mat, put, still } from "../shapes.ts";
import { sound } from "../sounds.ts";
import { Stage, type Actor, type Place, type Shot } from "../stage.ts";
import { Closing, brass, pubSound, shape, turned } from "./pub.ts";
import { Dizzy, Shouts, crowd, feel, smallHit, type Person } from "./tavern.ts";

/** Height of a floor of the hotel, and how deep the cellar is. */
const HIGH = 5;
type Add = (geo: THREE.BufferGeometry, mt: THREE.Material, x: number, y: number, z: number, turn?: number, to?: THREE.Object3D) => THREE.Mesh;

/** Hotel The Crooked Stairs, cut open like a doll's house. Its lift is old, and it counts very well. */
export class LiftStage extends Stage {
  override readonly fixed = true;
  override readonly mood: [Mood, StudioOptions] = ["indoor", { look: { key: "#ffe2b4", power: 3.1, from: [-0.45, 0.85, 0.75], sky: "#c3b4e6", ground: "#8a4a4a", fill: 1.05, edge: "#ffd09a", edgePower: 1.1, top: "#0d1030", mid: "#1a1a44", horizon: "#3a2a5a", stars: 0.8, haze: "#2a1c3c", hazeFrom: 34, hazeTo: 90 }, grade: { bloom: 0.5, glowFrom: 1.15, vignette: 0.3 } }];
  private own: { dispose(): void }[] = [];
  private lights!: Lamps;
  private car!: THREE.Group;
  private gates: THREE.Group[] = [];
  private needle!: THREE.Group;
  private dial!: { g: CanvasRenderingContext2D; map: THREE.CanvasTexture; key: string };
  private deck!: { g: CanvasRenderingContext2D; map: THREE.CanvasTexture; key: string };
  private cable!: THREE.Mesh;
  private rest!: THREE.Group;
  private wheel!: THREE.Group;
  private tilt = 0; private tiltV = 0; private sag = 0; private point = 0; private pointV = 0;
  private shut = 0;
  private lastTick = 9; private creak = 0; private rode = 0;
  private lamps: number[] = [];
  private bulbs: THREE.Mesh[] = [];
  private finger!: THREE.Group;
  private kick = false;
  private guilty = ""; private blamed = 9;
  private view = { x: 0, y: 0, d: 0 };
  private shouts = new Shouts(this.k);
  private dizzy = new Dizzy();
  private people: Person[] = [];
  private guests: { cheer: { value: number } } | null = null;
  /** The middle of the landing. It is not in the way while the lift falls. */
  private lid = new THREE.Group();
  private coil!: THREE.Mesh; private spring = 0; private springV = 0;
  private near = 0; private landed = true; private doorFell = true; private later: { id: string; n: number }[] = [];
  private clock = el("b");
  private says = el("strong");
  private count = el("b");
  caption = "";
  private board = el("div", { className: "pub-board", hidden: true }, el("div", { className: "time" }, this.clock), el("div", { className: "say" }, this.says), el("div", { className: "load" }, this.count));

  private lift(): Thing | undefined { for (const t of this.k.state().things.values()) if (t.kind === "lift") return t; return undefined; }
  private load(): number { let n = 0; const s = this.k.state(); for (const p of s.players.values()) if (p.alive && p.tag === 1) n++; for (const t of s.things.values()) if (t.kind === "case" && t.n) n++; return n; }

  build(): void {
    if (!this.k.watch) ($("hud").parentElement ?? document.body).append(this.board);
    const r = this.k.state().r, t = this.lift()!, { hx, hy } = hall(r), box = cab(t), root = this.root, things = new THREE.Group(), rnd = dice(12), W = 17.5, L = (this.lights = new Lamps(64));
    root.add(L.obj); this.own.push(L); root.userData.free = () => this.own.forEach((o) => o.dispose());
    const add: Add = (geo, mt, x, y, z, turn = 0, to = things) => { const o = new THREE.Mesh(geo, mt); o.position.set(x, y, z); o.rotation.y = turn; o.castShadow = o.receiveShadow = true; to.add(o); return o; };
    const oak = surface("wood", { color: "#7a4a2e", size: 0.34, rough: 0.42 }), dark = surface("wood", { color: "#4a2a22", size: 0.3, rough: 0.45 }), brick = surface("bricks", { color: "#7d4a48", second: "#5a3640" }), red = surface("carpet", { color: "#7a2038", second: "#a8553f", size: 1.1 }), plank = surface("wood", { color: "#9a6238", size: 0.38, rough: 0.4 });

    // The landing: a floor of planks with a big carpet, cut off in front, with a hole where the lift is.
    const X0 = box.hx + 0.12, front = hy + 0.5, holeY = t.y + box.hy + 0.12;
    for (const s of [-1, 1]) add(bevel(W - X0, 0.5, front + hy, 0.06), plank, s * (X0 + (W - X0) / 2), -0.25, (front - hy) / 2, 0, root);
    root.add(this.lid); add(bevel(X0 * 2, 0.5, front - holeY, 0.06), plank, 0, -0.25, (front + holeY) / 2, 0, this.lid);
    for (const s of [-1, 1]) { const o = add(bevel(hx - X0 - 0.35, 0.05, hy * 2 - 0.5, 0.02), red, s * (X0 + 0.2 + (hx - X0 - 0.35) / 2), -0.016, 0, 0, root); o.castShadow = false; }
    { const o = add(bevel(X0 * 2 + 0.44, 0.05, hy - holeY - 0.35, 0.02), red, 0, -0.016, (hy + holeY + 0.1) / 2, 0, this.lid); o.castShadow = false; }
    // A woven border along the carpet, and a crest in front of the lift.
    { const gold = surface("carpet", { color: "#c9923e", second: "#8a4a2a", size: 0.5 }), ink = surface("carpet", { color: "#24304a", second: "#3a4a6a", size: 0.5 }), strip = (w: number, d: number, x: number, z: number, m: THREE.Material, y: number) => { const o = add(bevel(w, 0.02, d, 0.008), m, x, y, z); o.castShadow = false; };
      for (const [m, off, w, y] of [[ink, 0.42, 0.5, 0.005], [gold, 0.72, 0.12, 0.008], [gold, 0.12, 0.12, 0.008]] as const) { const ex = hx - 0.2 - off, ez = hy - 0.3 - off; strip(ex * 2 + w, w, 0, ez, m, y); for (const s of [-1, 1]) { strip(w, ez * 2, s * ex, 0, m, y - 0.0015); } }
      const crest = drawn(512, (c, q) => { const h = q / 2; c.clearRect(0, 0, q, q); c.fillStyle = "#24304a"; c.beginPath(); c.ellipse(h, h, h * 0.98, h * 0.98, 0, 0, 7); c.fill(); c.strokeStyle = "#e0ac52"; c.lineWidth = q * 0.02; for (const k of [0.92, 0.8]) { c.beginPath(); c.arc(h, h, h * k, 0, 7); c.stroke(); } c.fillStyle = "#e0ac52"; c.textAlign = "center"; c.textBaseline = "middle"; const T = "GRAND HOTEL  ★  THE LEANING TOWER  ★  "; c.font = `900 ${q * 0.05}px Georgia, serif`; for (let i = 0; i < T.length; i++) { c.save(); c.translate(h, h); c.rotate((i / T.length) * 6.2832); c.fillText(T[i], 0, -h * 0.86); c.restore(); } c.save(); c.translate(h, h); c.rotate(0.09); for (let y = 0; y < 5; y++) for (let x = 0; x < 3; x++) c.fillRect((x - 1) * q * 0.1 - q * 0.035, (y - 2.2) * q * 0.115, q * 0.07, q * 0.075); c.lineWidth = q * 0.02; c.strokeRect(-q * 0.17, -q * 0.29, q * 0.34, q * 0.6); c.beginPath(); c.moveTo(-q * 0.21, -q * 0.29); c.lineTo(0, -q * 0.37); c.lineTo(q * 0.21, -q * 0.29); c.fill(); c.restore(); }), cm = solid({ map: crest, transparent: true, roughness: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), D = Math.min(3.4, hy - holeY - 1), o = new THREE.Mesh(new THREE.PlaneGeometry(D, D).rotateX(-Math.PI / 2), cm); o.position.set(0, 0.016, (hy - 0.9 + holeY) / 2 + 0.1); o.receiveShadow = true; o.renderOrder = 1; this.lid.add(o); this.own.push(crest, cm, o.geometry); }
    for (const s of [-1, 1]) add(bevel(0.16, 0.09, box.hy * 2 + 0.2, 0.03), brass, s * X0, 0.02, t.y, 0, root); add(bevel(X0 * 2 + 0.16, 0.09, 0.16, 0.03), brass, 0, 0.02, holeY, 0, this.lid);
    for (const s of [-1, 1]) add(bevel(W - X0 - 1, 1.5, 0.5, 0.08), brick, s * (X0 + 1 + (W - X0 - 1) / 2), -1.25, front - 0.25); add(bevel(X0 * 2 + 2, 1.5, 0.5, 0.08), brick, 0, -1.25, front - 0.25, 0, this.lid); for (let i = 0; i < 18; i++) { const x = -W + 1 + i * 2; add(bevel(0.3, 0.5, 0.7, 0.05), oak, x, -0.75, front + 0.1, 0, Math.abs(x) < X0 + 1 ? this.lid : things); }

    // The back wall, with a shaft in the middle.
    const wallpaper = ["#3f7a72", "#b5533f", "#5a4a8a", "#c98a3a", "#7a3a5a", "#3a5f8a", "#8a9a4a", "#b8687a"], Z = -hy - 0.2, back = Z - 4.6;
    const paper = (c: string) => surface("carpet", { color: c, second: `#${new THREE.Color(c).offsetHSL(0.02, 0, 0.09).getHexString()}`, size: 0.9, rough: 0.8, relief: 0.2 });
    for (const s of [-1, 1]) {
      const w = W - X0 - 0.2, x = s * (X0 + 0.2 + w / 2);
      add(bevel(w, HIGH - 0.3, 0.5, 0.05), paper("#2f6a68"), x, HIGH / 2, Z - 0.25); add(bevel(w, 1.5, 0.62, 0.05), dark, x, 0.75, Z - 0.22); add(bevel(w, 0.14, 0.76, 0.04), oak, x, 1.52, Z - 0.2); for (let i = 0; i < 7; i++) add(bevel(1.5, 0.95, 0.1, 0.05), oak, s * (X0 + 1.2 + i * 2), 0.72, Z + 0.11);
      // The door to the stairs, where everybody comes back.
      const dx = s * (hx - 1.1); add(bevel(2.1, 3.5, 0.3, 0.08), oak, dx, 1.75, Z + 0.1); add(bevel(1.6, 3.1, 0.34, 0.04), mat("#1c1420"), dx, 1.6, Z + 0.12); for (let i = 0; i < 4; i++) add(bevel(1.5, 0.22, 0.3, 0.03), red, dx, 0.14 + i * 0.34, Z + 0.18 - i * 0.01); L.add({ x: dx, y: 2.9, z: Z + 0.7, color: "#ffb45a", size: 1.3, pool: 2.4, power: 0.55, floor: 0 });
      add(bevel(1.2, 0.34, 0.12, 0.04), mat("#ffe2a0", { glow: 1.3 }), dx, 3.75, Z + 0.22);
      // Lamps, and pictures that hang crooked.
      for (const q of [X0 + 0.9, hx + 1.2]) { add(puck(0.1, 0.3, 0.03, 12), brass, s * q, 3.1, Z + 0.2).rotation.x = 0.8; add(turned("cap", [[0.12, 0.42], [0.34, 0], [0.36, 0], [0.14, 0.44]], 20), mat("#ffcf86", { glow: 1.5, side: THREE.DoubleSide }), s * q, 3.15, Z + 0.45); L.add({ x: s * q, y: 3.3, z: Z + 0.7, color: "#ffb45a", size: 1.5, pool: 2.6, power: 0.55, floor: 0 }); }
      const px = s * (hx - 3.1); if (hx - 3.1 > X0 + 2.6) { const f = new THREE.Group(); f.position.set(px, 2.75, Z + 0.1); f.rotation.z = s * 0.09; things.add(f); add(bevel(1.25, 1.55, 0.12, 0.05), brass, 0, 0, 0, 0, f); add(bevel(1, 1.3, 0.14, 0.02), mat(s > 0 ? "#6a8aa8" : "#a86a5a"), 0, 0, 0.01, 0, f); add(G.ball, mat("#f0c8a0"), 0, 0.1, 0.06, 0, f).scale.set(0.24, 0.3, 0.05); add(G.ball, mat("#2a2030"), 0, -0.48, 0.05, 0, f).scale.set(0.42, 0.34, 0.05); }
      // Outside of where you walk: plants, a sofa, a desk with a bell and keys.
      for (const [x2, z2, k] of [[hx + 0.9, hy * 0.75, 1.1], [hx + 1.2, -hy * 0.62, 1.2]]) { add(puck(0.5 * k, 0.75 * k, 0.05, 20, 0.36 * k), brass, s * x2, 0.37 * k, z2); for (let i = 0; i < 9; i++) { const a = i * 2.4, o = add(shape("palmleaf", () => { const g = new THREE.SphereGeometry(1, 8, 8); g.scale(0.16, 0.04, 1); g.translate(0, 0, 0.9); return g; }), mat(i % 2 ? "#3f8a52" : "#2f6e48", { rough: 0.6 }), s * x2, 0.85 * k, z2, a); o.scale.setScalar(0.62 * k); o.rotation.set(-0.95 + (i % 3) * 0.3, a, 0, "YXZ"); } }
    }
    { const g = new THREE.Group(); g.position.set(-hx - 3.2, 0, 0.5); g.rotation.y = 0.35; things.add(g); add(bevel(3.6, 1.35, 1.1, 0.08), dark, 0, 0.68, 0, 0, g); add(bevel(3.9, 0.14, 1.4, 0.04), plank, 0, 1.42, 0, 0, g); for (let i = 0; i < 3; i++) add(bevel(1, 0.9, 0.08, 0.04), oak, -1.15 + i * 1.15, 0.7, 0.56, 0, g); add(G.half, brass, 1, 1.49, 0.2, 0, g).scale.setScalar(0.17); add(bevel(0.9, 0.08, 0.6, 0.02), mat("#f4e8d0"), -0.5, 1.52, 0.15, 0.2, g); this.guest(g, 0, 0, -0.9, "#2f3f6a", 0, "stand", "", 5); }
    { const g = new THREE.Group(); g.position.set(hx + 3.3, 0, 0.4); g.rotation.y = -0.4; things.add(g); const v = surface("fabric", { color: "#3f7a6a" }); add(bevel(3.4, 0.55, 1.3, 0.15), v, 0, 0.45, 0, 0, g); add(bevel(3.4, 1.2, 0.4, 0.15), v, 0, 0.95, -0.55, 0, g); for (const s of [-1, 1]) add(bevel(0.4, 0.85, 1.35, 0.14), v, s * 1.65, 0.6, 0, 0, g); this.guest(g, -0.7, 0.2, 0.05, "#b8533f", 0.1, "sit", "book", 1); this.guest(g, 0.75, 0.2, 0.05, "#c9a03a", -0.25, "sit", "", 4); }

    // The shaft: brick, rails and a hole above and below.
    add(bevel(X0 * 2 + 0.6, 44, 0.4, 0.05), brick, 0, 5, Z - 0.5); for (const s of [-1, 1]) { add(bevel(0.26, 40, 0.26, 0.04), mat("#5a6078", { metal: 0.6, rough: 0.4 }), s * (box.hx - 0.25), 7, Z - 0.05); add(bevel(0.34, 44, 0.9, 0.06), oak, s * (X0 + 0.16), 5, Z - 0.1); }
    for (let i = -2; i < 5; i++) add(bevel(box.hx * 2 - 0.4, 0.18, 0.18, 0.03), mat("#5a6078", { metal: 0.6, rough: 0.4 }), 0, i * HIGH + 2.2, Z - 0.15);

    // Four floors of rooms on both sides, each with somebody who has their own evening.
    const kinds = ["bed", "disco", "bath", "kitchen", "books", "jungle", "band", "pool"] as const; let k = 0;
    for (let f = 1; f <= 4; f++) for (const s of [-1, 1]) for (let q = 0; q < 2; q++) {
      const w = (W - X0 - 0.4) / 2, g = new THREE.Group(), kind = f === 3 && !q ? (s < 0 ? "disco" : "pool") : kinds[(k * 3 + f) % kinds.length], c = wallpaper[(k * 5 + f) % 8]; k++;
      g.position.set(s * (X0 + 0.35 + w * (q + 0.5)), f * HIGH + 0.15, Z); g.rotation.z = (rnd() - 0.5) * 0.055; things.add(g);
      add(bevel(w + 0.1, 0.42, 4.9, 0.06), oak, 0, -0.2, -2.3, 0, g); add(bevel(w, HIGH - 0.3, 0.2, 0.04), paper(c), 0, HIGH / 2 - 0.1, -4.6, 0, g); for (const e of [-1, 1]) add(bevel(0.18, HIGH - 0.3, 4.7, 0.04), paper(c), e * (w / 2 - 0.05), HIGH / 2 - 0.1, -2.3, 0, g); add(bevel(w - 0.2, 0.3, 0.14, 0.03), dark, 0, 0.16, -4.45, 0, g);
      this.room(kind, g, w, add, rnd, s * (X0 + 0.35 + w * (q + 0.5)), f * HIGH, Z);
    }
    for (const s of [-1, 1]) for (let f = 0; f <= 5; f++) add(bevel(W - X0, 0.5, 0.5, 0.06), dark, s * (X0 + (W - X0) / 2), f * HIGH + HIGH - 0.05, Z + 0.1);
    // The roof, with the motor and the name.
    add(bevel(W * 2 + 1, 0.8, 6, 0.1), dark, 0, 5 * HIGH + 0.6, Z - 2.2);
    this.wheel = new THREE.Group(); this.wheel.position.set(0, 5 * HIGH - 1.1, t.y); root.add(this.wheel); put(this.wheel, G.ring, mat("#3a3f55", { metal: 0.6, rough: 0.4 }), 0, 0, 0, [0.8, 1.6, 0.8]).rotation.x = Math.PI / 2; for (let i = 0; i < 3; i++) put(this.wheel, bevel(1.5, 0.12, 0.12, 0.03), mat("#d9604a"), 0, 0, 0).rotation.z = (i * Math.PI) / 3; add(bevel(4, 0.4, 0.5, 0.06), mat("#3a3f55", { metal: 0.5 }), 0, 5 * HIGH - 0.1, t.y);

    // The cellar, with a boiler, wine and a pile of mattresses for when it goes wrong.
    const D = -this.k.content().lift.main.drop - 0.35; add(bevel(W * 2, -D - 0.4, 0.4, 0.05), brick, 0, D / 2 - 0.2, back + 1.4); add(bevel(W * 2, 0.5, 16, 0.05), surface("tiles", { color: "#5a5468", second: "#463f56", size: 1.4, wear: 1 }), 0, D - 0.55, Z + 5);
    for (let i = 0; i < 6; i++) { const x = -15 + i * 6; if (Math.abs(x) < X0 + 0.4) continue; add(bevel(1.1, -D - 0.8, 1.1, 0.08), brick, x, D / 2 - 0.3, back + 2.2); add(bevel(1.5, 0.5, 1.5, 0.06), oak, x, -1.1, back + 2.2); }
    for (const [y, c] of [[-3, "#b8653a"], [-3.6, "#8a92a8"], [-8.4, "#b8653a"]] as const) { const o = add(puck(0.17, W * 2, 0.02, 12), mat(c, { metal: 0.6, rough: 0.35 }), 0, y, back + 1.9); o.rotation.z = Math.PI / 2; }
    { const g = new THREE.Group(); g.position.set(-X0 - 4.2, D - 0.3, Z + 0.4); things.add(g); const iron = mat("#4a5068", { metal: 0.6, rough: 0.4 }); add(puck(1.7, 4.6, 0.3, 28), iron, 0, 2.6, 0, 0, g); for (const y of [0.9, 2.4, 3.9]) add(puck(1.78, 0.22, 0.04, 28), brass, 0, y, 0, 0, g); add(bevel(1.6, 1.1, 0.3, 0.12), mat("#ff7a2a", { glow: 2.2 }), 0, 1.6, 1.65, 0, g); for (let i = 0; i < 4; i++) add(bevel(0.12, 1.2, 0.2, 0.03), iron, -0.6 + i * 0.4, 1.6, 1.78, 0, g); add(puck(0.4, 7, 0.05, 16), iron, 0.4, 8, -0.2, 0, g); L.add({ x: -X0 - 4.2, y: D + 1.4, z: Z + 2.6, color: "#ff7a2a", size: 3.4, pool: 6, power: 1.1, floor: D - 0.3, flicker: 0.35 }); }
    for (let i = 0; i < 5; i++) { const o = add(puck(0.95, 1.9, 0.12, 24), oak, X0 + 2.4 + (i % 3) * 2 + (i > 2 ? 1 : 0), D + 0.65 + (i > 2 ? 1.65 : 0), Z + 0.2); o.rotation.x = Math.PI / 2; } L.add({ x: X0 + 3.6, y: D + 5, z: Z + 1.4, color: "#ffb45a", size: 2, pool: 5, power: 0.9, floor: D - 0.3 }); L.add({ x: 0, y: D + 4, z: Z + 2.6, color: "#8fa8ff", size: 0, pool: 6, power: 0.5, floor: D - 0.2 });
    for (let i = 0; i < 3; i++) add(bevel(box.hx * 2 + 0.6 - i * 0.3, 0.42, box.hy * 2 + 0.3, 0.16), surface("fabric", { color: ["#e8dcc8", "#7fa0c8", "#d98a8a"][i], size: 0.3 }), (i - 1) * 0.2, D - 0.7 + i * 0.3 - 0.2, t.y, (i - 1) * 0.06);
    root.add(still(things));
    this.guests = crowd(this.people, this.k.mobile); root.add((this.guests as unknown as { mesh: THREE.Mesh }).mesh, this.dizzy.mesh);

    this.makeCar(t, box);
    this.finger = new THREE.Group(); const am = mat("#ff2a18", { glow: 0.35 }); put(this.finger, G.cone, am, 0, 0, 0, [0.42, 0.62, 0.42], false).rotation.x = Math.PI; put(this.finger, puck(0.17, 0.55, 0.04, 16), am, 0, 0.55, 0, 1, false); this.finger.visible = false; root.add(this.finger);
    // Bulbs along the shaft that run up, or turn red.
    for (let i = 0; i < 12; i++) { const s = i % 2 ? 1 : -1, y = 0.7 + (i >> 1) * 0.75, o = put(root, shape("liftbulb", () => new THREE.SphereGeometry(0.11, 12, 8)), mat("#ffdf9a", { glow: 1.6 }), s * (X0 + 0.16), y, Z + 0.4, 1, false); this.bulbs.push(o); }
    for (const s of [-1, 1]) this.lamps.push(L.add({ x: s * X0, y: 2.6, z: Z + 1, color: "#ffdf9a", size: 2.2, pool: 3.4, power: 0.5, floor: 0 }));
    L.add({ x: 0, y: -99, z: hy * 0.4, color: "#ffcf90", size: 0, pool: r * 1.1, power: 0.07, floor: 0.02 });
  }

  /** Somebody in a room. They are all drawn at once, so this only remembers who. */
  private guest(to: THREE.Object3D, x: number, y: number, z: number, shirt: string, turn: number, pose: Person["pose"] = "stand", has: Person["has"] = "", cut?: number): void {
    const p = new THREE.Vector3(x, y, z).applyEuler(to.rotation).add(to.position); this.people.push({ x: p.x, y: p.y, z: p.z, turn: turn + to.rotation.y, shirt, pose, has, cut, size: 1.06 });
  }
  private room(kind: string, g: THREE.Group, w: number, add: Add, rnd: () => number, X: number, Y: number, Z: number): void {
    const oak = surface("wood", { color: "#8a5432", size: 0.24 }), L = this.lights, lamp = (color: string, x = 0, y = 3.4, z = -2, power = 0.8, flicker = 0) => { L.add({ x: X + x, y: Y + y, z: Z + z, color, size: 2.2, pool: 3.6, power, floor: Y + 0.18, flicker }); add(G.ball, mat(color, { glow: 2.2 }), x, y, z, 0, g).scale.setScalar(0.17); add(puck(0.02, HIGH - y - 0.3, 0.005, 6), mat("#2a2030"), x, y + (HIGH - y) / 2 - 0.1, z, 0, g); };
    const skin = "#f0c39a";
    if (kind === "bed") {
      add(bevel(3.4, 0.6, 2, 0.12), oak, 0, 0.35, -3, 0, g); add(bevel(3.2, 0.4, 1.9, 0.14), mat("#f4ead8", { rough: 0.9 }), 0, 0.8, -3, 0, g); add(bevel(2.2, 0.5, 1.95, 0.2), surface("fabric", { color: "#5a7ac8", second: "#e8dcc8", size: 0.3 }), 0.45, 0.95, -3, 0, g); add(bevel(0.2, 1.8, 2.1, 0.08), oak, -1.75, 0.9, -3, 0, g); add(bevel(0.7, 0.3, 1.3, 0.12), mat("#ffffff", { rough: 0.9 }), -1.2, 1.1, -3, 0, g); add(G.ball, mat(skin), -1.1, 1.38, -2.9, 0, g).scale.setScalar(0.36); add(G.cone, mat("#d8503e"), -1.45, 1.6, -2.9, 0, g).scale.set(0.34, 0.8, 0.34); lamp("#8f9aff", 1.6, 2.6, -3.6, 0.5);
    } else if (kind === "bath") {
      add(turned("tub2", [[0.01, 0.1], [0.8, 0.1], [1, 0.5], [1.04, 1], [1.12, 1.04], [1.12, 0.98], [1.05, 0.5], [0.85, 0], [0.01, 0]], 30), mat("#f6f2ea", { rough: 0.2, side: THREE.DoubleSide }), 0, 0.1, -2.8, 0, g).scale.set(1.5, 1.05, 0.95); for (let i = 0; i < 14; i++) add(G.ball, mat("#eaf6ff", { rough: 0.3 }), (rnd() - 0.5) * 2.4, 1.1 + rnd() * 0.25, -2.8 + (rnd() - 0.5) * 1.2, 0, g).scale.setScalar(0.18 + rnd() * 0.2); this.guest(g, -0.7, 0.5, -2.8, "#f0c39a", 0.4, "float", "", 1); add(G.ball, mat("#ffd23e", { rough: 0.4 }), 0.7, 1.45, -2.5, 0, g).scale.set(0.2, 0.17, 0.15); lamp("#9fe0ff", 0.6, 3.5, -2.4);
    } else if (kind === "disco") {
      this.guest(g, -1.5, 0.05, -2.2, "#e85a8a", 0.4, "dance", "", 2); this.guest(g, 0.05, 0.05, -2.7, "#5ac8e8", -0.2, "dance", "", 3); this.guest(g, 1.55, 0.05, -2, "#ffd23e", -0.5, "dance", "", 1); { const b = new THREE.Mesh(shape("mirror", () => new THREE.SphereGeometry(0.62, 32, 20)), mirror()); b.position.set(0, 3.3, -2).applyEuler(g.rotation).add(g.position); this.root.add(b); }
      { const o = new THREE.Mesh(shape("discospots", () => { const parts = [new THREE.PlaneGeometry(5.6, 4).translate(0, 2.1, -4.47), new THREE.PlaneGeometry(5.6, 4).rotateX(-Math.PI / 2).translate(0, 0.05, -2.4)]; return mergeGeometries(parts); }), spotsOf()); o.position.copy(g.position); o.rotation.copy(g.rotation); o.renderOrder = 2; this.root.add(o); } add(puck(0.03, 0.9, 0.01, 6), mat("#2a2030"), 0, 4.2, -2, 0, g);
      ["#ff4b9e", "#5a7aff", "#5affb0", "#ffb03b"].forEach((c, i) => { L.add({ x: X - 2 + i * 1.3, y: Y + 3.9, z: Z - 1.6, color: c, size: 1.8, pool: 2, power: 1, floor: Y + 0.18, flicker: 0.8 }); add(puck(0.2, 0.3, 0.05, 12), mat(c, { glow: 2 }), -2 + i * 1.3, 4.1, -1.6, 0, g); });
    } else if (kind === "kitchen") {
      add(bevel(w - 0.8, 1.1, 1, 0.06), mat("#e8e2d4", { rough: 0.4 }), 0, 0.6, -3.8, 0, g); add(bevel(w - 0.7, 0.1, 1.1, 0.03), mat("#5a6078", { metal: 0.6, rough: 0.3 }), 0, 1.2, -3.8, 0, g); for (let i = 0; i < 3; i++) add(puck(0.34, 0.45, 0.05, 18), mat(["#d9793a", "#c9ced8", "#b8322a"][i], { metal: 0.6, rough: 0.3 }), -1.4 + i * 1.2, 1.5, -3.8, 0, g); for (let i = 0; i < 5; i++) add(puck(0.24, 0.06, 0.02, 16), mat("#c9ced8", { metal: 0.7, rough: 0.3 }), -1.6 + i * 0.75, 2.9, -4.3, 0, g).rotation.x = Math.PI / 2; this.guest(g, 0.4, 0.05, -2.3, "#f6f2ea", 0.2, "stand", "pan", 4); add(puck(0.34, 0.55, 0.14, 20, 0.29), mat("#ffffff"), 0.4, 2.2, -2.32, 0, g); lamp("#ffd9a0", -0.4, 3.6, -2.2);
    } else if (kind === "books") {
      for (let y = 0; y < 3; y++) { add(bevel(w - 0.9, 0.12, 0.8, 0.03), oak, 0, 0.9 + y * 1.15, -4.1, 0, g); for (let i = 0; i < 15; i++) if (rnd() > 0.15) { const h = 0.55 + rnd() * 0.35; add(bevel(0.2, h, 0.5, 0.03), mat(["#b8402c", "#3f6a8a", "#d9a23c", "#4a7a5a", "#7a4a7a"][i % 5], { rough: 0.8 }), -w / 2 + 0.9 + i * 0.29, 0.98 + y * 1.15 + h / 2, -4.05, 0, g); } } add(bevel(1.2, 0.5, 1.1, 0.12), mat("#6a3a2a"), 0.7, 0.45, -2.2, -0.4, g); add(bevel(1.2, 1.3, 0.3, 0.12), mat("#6a3a2a"), 0.9, 1, -2.7, -0.4, g); this.guest(g, 0.72, 0.2, -2.1, "#6a7a4a", -0.4, "sit", "book", 1); lamp("#ffb45a", -1, 3, -2.2);
    } else if (kind === "jungle") {
      for (let i = 0; i < 16; i++) { const o = add(shape("palmleaf", () => new THREE.SphereGeometry(1, 8, 8)), mat(i % 3 ? "#3f9a52" : "#8ac04a", { rough: 0.6 }), (rnd() - 0.5) * (w - 1.4), 0.4 + rnd() * 1.8, -3.9 + rnd() * 1.6, 0, g); o.scale.setScalar(0.7 + rnd() * 0.4); o.rotation.set(-0.5 - rnd() * 0.7, rnd() * 6.3, 0, "YXZ"); } const fur = mat("#f09a3a", { rough: 0.9 }); add(G.ball, fur, 0.2, 0.95, -2.2, 0, g).scale.set(0.85, 0.5, 0.48); add(G.ball, fur, -0.65, 1.35, -1.9, 0, g).scale.setScalar(0.45); for (const s of [-1, 1]) { add(G.ball, fur, -0.65 + s * 0.28, 1.72, -1.95, 0, g).scale.setScalar(0.14); add(G.ball, mat("#201a28"), -0.65 + s * 0.15, 1.4, -1.48, 0, g).scale.setScalar(0.055); } for (let i = 0; i < 4; i++) add(bevel(0.1, 0.9, 0.9, 0.04), mat("#2a2028"), -0.15 + i * 0.3, 1.06, -2.2, 0, g).scale.set(1, 1, 1.02); lamp("#b0ff9a", 1.2, 3.6, -2.2);
    } else if (kind === "band") {
      this.guest(g, -1.2, 0.05, -2.5, "#3a3f6a", 0.3, "dance", "", 5); this.guest(g, 1.2, 0.05, -2.9, "#7a2f3a", -0.2, "dance", "", 3); const t = add(turned("horn", [[0.05, 0], [0.07, 0.9], [0.3, 1.25], [0.33, 1.25]], 20), brass, -1.1, 1.35, -1.7, 0, g); t.rotation.x = 1.3; add(puck(0.7, 0.8, 0.05, 26), mat("#d8402e", { rough: 0.35 }), 1.1, 0.75, -1.8, 0, g).rotation.x = Math.PI / 2; add(puck(0.62, 0.84, 0.02, 26), mat("#fff1d8"), 1.1, 0.75, -1.8, 0, g).rotation.x = Math.PI / 2; add(puck(0.6, 0.04, 0.01, 24), brass, 2, 1.7, -2.4, 0, g).rotation.x = 0.3; lamp("#ff9f6a", 0, 3.5, -2);
    } else {
      add(bevel(w - 0.5, 1.4, 3.6, 0.1), ripples(), 0, 0.72, -2.5, 0, g); add(bevel(w - 0.3, 0.25, 0.3, 0.06), mat("#f6f2ea"), 0, 1.4, -0.7, 0, g); this.guest(g, -0.9, 0.72, -2.4, "#ff5a6a", 0.3, "float", "", 5); const ring = add(G.ring, mat("#ff5a6a", { rough: 0.35 }), -0.9, 1.45, -2.4, 0, g); ring.scale.set(0.62, 1.5, 0.62); add(puck(0.05, 1.8, 0.01, 8), mat("#f4e8d0"), 1.5, 2.2, -3.2, 0, g).rotation.z = 0.15; add(G.cone, mat("#ffb03b", { side: THREE.DoubleSide }), 1.38, 3.2, -3.2, 0, g).scale.set(1.3, 0.6, 1.3); lamp("#9ff0ff", 0, 3.8, -2);
    }
  }

  private makeCar(t: Thing, box: { hx: number; hy: number }): void {
    const car = (this.car = new THREE.Group()), body = new THREE.Group(), gold = mat("#f0c050", { metal: 0.6, rough: 0.28 }), wood = surface("wood", { color: "#8a4a2e", size: 0.26, own: true, rough: 0.35 }); car.position.set(t.x, 0, t.y); this.root.add(car);
    const A = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, to: THREE.Object3D = body) => put(to, geo, m, x, y, z);
    A(bevel(box.hx * 2, 0.3, box.hy * 2, 0.06), gold, 0, -0.14, 0); A(bevel(box.hx * 2 - 0.5, 0.5, box.hy * 2 - 0.5, 0.06), mat("#3a3f55", { metal: 0.5 }), 0, -0.45, 0);
    const picture = (w: number, h: number) => { const c = document.createElement("canvas"); c.width = w; c.height = h; const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; this.own.push(map); return { g: c.getContext("2d")!, map, key: "" }; };
    this.deck = picture(768, 512); const dm = solid({ map: this.deck.map, roughness: 0.4 }), deck = new THREE.Mesh(new THREE.PlaneGeometry(box.hx * 2 - 0.3, box.hy * 2 - 0.3).rotateX(-Math.PI / 2), dm); deck.position.y = 0.02; deck.receiveShadow = true; car.add(deck); this.own.push(dm, deck.geometry);
    // Posts, a frame above, and a back of wood with a mirror.
    for (const s of [-1, 1]) { A(puck(0.1, 4.3, 0.02, 14), gold, s * (box.hx - 0.14), 2.15, -box.hy + 0.16); A(puck(0.075, 4.3, 0.02, 14), gold, s * (box.hx - 0.14), 2.15, box.hy - 0.14); for (const z of [-box.hy + 0.16, box.hy - 0.14]) A(G.ball, gold, s * (box.hx - 0.14), 4.42, z).scale.setScalar(0.17); A(bevel(0.12, 0.16, box.hy * 2, 0.03), gold, s * (box.hx - 0.14), 4.2, 0); }
    A(bevel(box.hx * 2, 0.16, 0.12, 0.03), gold, 0, 4.2, box.hy - 0.14); A(bevel(box.hx * 2 - 0.4, 1.35, 0.16, 0.04), wood, 0, 0.7, -box.hy + 0.12); A(bevel(box.hx * 2 - 0.4, 2.5, 0.08, 0.03), mat("#8fa8c8", { metal: 0.85, rough: 0.12 }), 0, 2.65, -box.hy + 0.1); for (const x of [-1, 0, 1]) A(bevel(0.12, 2.7, 0.14, 0.03), gold, x * box.hx * 0.62, 2.7, -box.hy + 0.14); A(bevel(box.hx * 2 - 0.2, 0.14, 0.24, 0.03), gold, 0, 1.42, -box.hy + 0.16);
    // The arch with the scales.
    A(bevel(3.6, 0.7, 0.4, 0.1), wood, 0, 3.4, -box.hy + 0.2); car.add(still(body)); this.own.push({ dispose: () => body.userData.free?.() });
    const face = new THREE.Group(); face.position.set(0, 3.75, -box.hy + 0.5); face.rotation.x = -0.3; car.add(face); put(face, shape("halfring", () => { const s = new THREE.Shape(); s.absarc(0, 0, 1.62, 0, Math.PI, false); s.lineTo(-1.62, -0.22); s.lineTo(1.62, -0.22); return new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelSize: 0.06, bevelThickness: 0.05, bevelSegments: 2, curveSegments: 32 }); }), gold, 0, 0, -0.24);
    this.dial = picture(512, 280); const fm = new THREE.MeshBasicMaterial({ map: this.dial.map, color: "#ffffff" }), plate = new THREE.Mesh(shape("halfface", () => { const s = new THREE.Shape(); s.absarc(0, 0, 1.5, 0, Math.PI, false); s.lineTo(-1.5, -0.14); s.lineTo(1.5, -0.14); const g = new THREE.ShapeGeometry(s, 32), p = g.getAttribute("position"), u = g.getAttribute("uv"); for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / 3 + 0.5, (p.getY(i) + 0.14) / 1.64); return g; }), fm); plate.position.z = 0.03; face.add(plate); this.own.push(fm);
    this.needle = new THREE.Group(); this.needle.position.z = 0.09; put(this.needle, bevel(0.1, 1.25, 0.05, 0.02), mat("#1a1420"), 0, 0.56, 0); put(this.needle, puck(0.16, 0.1, 0.03, 18), mat("#d8402e"), 0, 0, 0).rotation.x = Math.PI / 2; face.add(this.needle);
    // Gates that fold open.
    for (const [x, z, w, turn] of [[0, box.hy - 0.05, box.hx * 2 - 0.2, 0], [-box.hx + 0.06, 0, box.hy * 2 - 0.3, Math.PI / 2], [box.hx - 0.06, 0, box.hy * 2 - 0.3, Math.PI / 2]]) { const g = new THREE.Group(), n = Math.round(w / 0.42), m = mat("#d9a23c", { metal: 0.6, rough: 0.3 }); for (let i = 0; i <= n; i++) { const q = -w / 2 + (i / n) * w; put(g, bevel(0.05, 1.05, 0.05, 0.012), m, q, 0.52, 0); if (i < n) for (const e of [-1, 1]) { const b = put(g, bevel(0.035, Math.hypot(0.9, w / n), 0.03, 0.008), m, q + w / n / 2, 0.52, 0); b.rotation.z = e * Math.atan2(w / n, 0.9); } } put(g, bevel(w, 0.07, 0.07, 0.02), m, 0, 1.06, 0); const o = new THREE.Group(); o.add(still(g)); o.position.set(x, 0, z); o.rotation.y = turn; car.add(o); this.gates.push(o); this.own.push({ dispose: () => g.userData.free?.() }); }
    // Cables, and what is left of them when they snap.
    this.coil = put(this.root, shape("coil", () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 60 }, (_, i) => new THREE.Vector3(Math.cos(i * 0.72) * 0.34, i * 0.028, Math.sin(i * 0.72) * 0.34))), 150, 0.045, 6)), mat("#d5dbea", { metal: 0.7, rough: 0.3 }), t.x + box.hx + 0.35, -this.k.content().lift.main.drop - 0.1, t.y + 1.1, 1, false); this.coil.visible = false;
    const wire = mat("#aab2c8", { metal: 0.7, rough: 0.35 }); this.cable = put(this.root, shape("cables", () => { const g = [-1.95, 1.95].map((x) => new THREE.CylinderGeometry(0.07, 0.07, 1, 10).translate(x, 0.5, 0)); return mergeGeometries(g); }), wire, 0, 0, t.y); this.rest = new THREE.Group(); this.rest.position.set(0, 5 * HIGH - 1.9, t.y); for (const e of [-1.95, 1.95]) for (let i = 0; i < 6; i++) put(this.rest, puck(0.07 - i * 0.006, 1.2, 0.01, 8), wire, e + Math.sin(i) * 0.12, -0.6 - i * 1.1, 0).rotation.z = Math.cos(i * 1.7) * 0.2; this.rest.visible = false; this.root.add(this.rest);
    for (const x of [-1.95, 1.95]) { A(bevel(0.5, 0.3, 0.5, 0.06), mat("#3a3f55", { metal: 0.5 }), x, 4.42, 0, car); A(bevel(0.14, 0.14, box.hy * 2, 0.03), gold, x, 4.24, 0, car); }
  }
  /** The floor of the lift says for how many it is, and which places are gone. */
  private drawDeck(n: number, on: number): void {
    const key = `${n}/${on}`; if (this.deck.key === key) return; this.deck.key = key; const { g, map } = this.deck, W = 768, H = 512, over = on > n;
    for (let y = 0; y < 8; y++) for (let x = 0; x < 12; x++) { g.fillStyle = over ? ((x + y) % 2 ? "#8a2430" : "#b8323a") : (x + y) % 2 ? "#26324a" : "#efe2c8"; g.fillRect(x * 64, y * 64, 64, 64); }
    g.strokeStyle = "#e8b84a"; g.lineWidth = 14; g.strokeRect(12, 12, W - 24, H - 24);
    const cols = n <= 4 ? n : Math.ceil(n / 2), rows = Math.ceil(n / cols), s = Math.min(150, (W - 80) / cols, (H - 90) / rows);
    for (let i = 0; i < n; i++) { const row = Math.floor(i / cols), inRow = row === rows - 1 ? n - row * cols : cols, x = W / 2 + ((i % cols) - (inRow - 1) / 2) * s * 1.08, y = H / 2 + (row - (rows - 1) / 2) * s * 1.1, full = i < on; g.fillStyle = full ? "#48c878" : "#fff6e2"; g.strokeStyle = "#1a1c30"; g.lineWidth = 9; g.beginPath(); g.arc(x, y, s * 0.42, 0, 7); g.fill(); g.stroke(); g.fillStyle = full ? "#0f5a34" : "#c0a890"; g.beginPath(); g.arc(x, y - s * 0.13, s * 0.12, 0, 7); g.fill(); g.beginPath(); g.arc(x, y + s * 0.24, s * 0.21, Math.PI, 0); g.fill(); }
    if (over) { g.fillStyle = "#fff"; g.font = "900 250px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.strokeStyle = "#3a0a14"; g.lineWidth = 34; g.lineJoin = "round"; g.strokeText(`+${on - n}`, W / 2, H / 2 + 12); g.fillText(`+${on - n}`, W / 2, H / 2 + 12); }
    map.needsUpdate = true;
  }
  private drawDial(n: number): void {
    const key = String(n); if (this.dial.key === key) return; this.dial.key = key; const { g, map } = this.dial, cx = 256, cy = 256, most = n * 2, ang = (v: number) => Math.PI + (v / most) * Math.PI;
    g.fillStyle = "#fff4dc"; g.fillRect(0, 0, 512, 280); const arc = (a: number, b: number, c: string) => { g.fillStyle = c; g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, 240, ang(a), ang(b)); g.fill(); }; arc(0, n, "#58c878"); arc(n, n + 0.5, "#ffc23a"); arc(n + 0.5, most, "#e8413c"); g.fillStyle = "#fff4dc"; g.beginPath(); g.arc(cx, cy, 158, Math.PI, 0); g.fill(); g.fillStyle = "#1a1420"; g.textAlign = "center"; g.textBaseline = "middle"; const step = most > 10 ? 2 : 1; for (let i = 0; i <= most; i += step) { const a = ang(i); g.save(); g.translate(cx + Math.cos(a) * 199, cy + Math.sin(a) * 199); g.rotate(a + Math.PI / 2); g.font = `900 ${i === n ? 74 : 44}px system-ui, sans-serif`; if (i && i < most) g.fillText(String(i), 0, 0); g.restore(); }
    map.needsUpdate = true;
  }

  override thing(t: Thing): THREE.Object3D | null {
    if (t.kind !== "case") return null;
    const g = new THREE.Group(), b = new THREE.Group(), c = Math.abs(Math.round(t.a * 7)) % 3, hide = surface("paint", { color: ["#a8603a", "#3f7a8a", "#8a3f5a"][c], own: true, wear: 1, rough: 0.5 }), trim = mat("#c08a34", { metal: 0.35, rough: 0.5 }), strap = mat("#4a2a20", { rough: 0.7 }); g.add(b);
    put(b, bevel(1.15, 0.86, 0.62, 0.1), hide, 0, 0.45, 0); for (const x of [-0.32, 0.32]) put(b, bevel(0.12, 0.9, 0.66, 0.03), strap, x, 0.45, 0); for (const x of [-0.32, 0.32]) put(b, bevel(0.16, 0.12, 0.05, 0.015), trim, x, 0.62, 0.34); for (const x of [-1, 1]) for (const y of [0.08, 0.82]) put(b, bevel(0.16, 0.16, 0.66, 0.04), trim, x * 0.51, y, 0); const h = put(b, shape("ear", () => new THREE.TorusGeometry(1, 0.17, 12, 28, Math.PI)), strap, 0, 0.88, 0, 0.17); h.scale.set(0.2, 0.15, 0.24); put(b, puck(0.15, 0.02, 0.004, 20), mat("#ffd23e"), 0.03, 0.5, 0.315).rotation.x = Math.PI / 2; still(b); g.userData.free = () => b.userData.free?.();
    return g;
  }
  override moveThing(t: Thing, o: THREE.Object3D, dt: number): void { if (t.kind !== "case") return; const d = Math.atan2(Math.sin(-t.a - o.rotation.y), Math.cos(-t.a - o.rotation.y)); o.rotation.y += d * Math.min(1, dt * 14); if (!t.n) return; const l = this.lift()!, b = cab(l), L = this.k.content().lift.main, now = this.since; o.position.y = t.z - this.sag; o.rotation.z = o.rotation.x = 0;
    if (this.k.state().beat !== WAITING) { o.position.x = Math.max(l.x - b.hx + 0.7, Math.min(l.x + b.hx - 0.7, o.position.x)); o.position.z = Math.max(l.y - b.hy + 0.5, Math.min(l.y + b.hy - 0.6, o.position.z)); }
    if (now > L.snap) { const fall = now < L.snap + L.plunge; o.position.y += fall ? 0.7 : 0.1; o.rotation.z = fall ? Math.sin(this.time * 6) * 0.5 : 0.35; } }

  /** Seconds since the cable broke, or -1. */
  private get since(): number { const s = this.k.state(); return s.beat === DOWN && s.phase === "playing" ? this.k.content().lift.main.fall - s.clock : -1; }
  override player(a: Actor, p: Player, pose: HeroPose, dt: number): void {
    const s = this.k.state(), up = p.tag === 1, t = this.lift(), L = this.k.content().lift.main, o = a.hero.obj, own = a.own, now = this.since, end = L.snap + L.plunge; if (!t) return;
    own.lie = Math.max(0, (own.lie ?? 0) - dt * 3); o.visible = true;
    if (up) {
      a.hero.lift(-this.sag - Math.sin(this.tilt) * (a.x - t.x));
      // Nobody sticks out through the bars.
      if (s.beat !== WAITING && s.beat !== FIGHT) { const b = cab(t); o.position.x += (Math.max(t.x - b.hx + 0.62, Math.min(t.x + b.hx - 0.62, o.position.x)) - o.position.x); o.position.z = Math.max(t.y - b.hy + 0.6, Math.min(t.y + b.hy - 0.62, o.position.z)); }
    } else a.hero.lift(0);
    // Whoever looks on from the edge would hang in front of the camera.
    if (now > 0.12 && !up && p.y > t.y && Math.abs(p.x - t.x) < cab(t).hx + 1.6) o.visible = false;
    if (p.meter > 0) { pose.body = "fall"; pose.spin = 0; pose.lean = 0.5; }
    else if (up && now >= 0) {
      const g = this.k.actor(this.guilty), i = (own.pile ??= this.pile++ % 6);
      if (now < L.snap) {
        // Up at the cable first, and then at whoever did it.
        const turn = now > 0.38 && g; if (turn && a.id !== this.guilty) { pose.aim = Math.atan2(g.y - a.y, g.x - a.x); pose.lean = 0.12; } else { pose.aim = Math.PI / 2; pose.lean = turn ? 0 : -0.3; }
        if (a.id === this.guilty) { pose.arms = "up"; pose.spin = Math.sin(this.time * 30) * 0.15; } pose.speed = 0;
      } else if (now < end) { pose.body = "fall"; pose.arms = "up"; pose.aim = Math.PI / 2; pose.lean = -0.15 + Math.sin(i * 2) * 0.2; pose.spin = Math.sin(this.time * 14 + i * 2) * 0.35; a.hero.lift(0.35 + Math.min(1, (now - L.snap) * 4) * (0.35 + (i % 3) * 0.18)); }
      else {
        // One heap, with legs in every direction.
        const k = Math.min(1, (now - end) / 0.28), hop = Math.sin(k * Math.PI) * 0.9 * (1 - i * 0.08), c = this.heap(i), late = Math.max(0, now - end - 1.6);
        pose.body = "fall"; pose.speed = 0; pose.aim = c.aim; pose.lean = c.lean + (late ? Math.sin(late * 9 + i) * 0.12 : 0); pose.spin = 0;
        o.position.x += (t.x + c.x - o.position.x) * k; o.position.z += (t.y + c.z - o.position.z) * k; a.hero.lift(c.y + hop); this.dizzy.add(o.position.x, t.z + c.y + (Math.abs(c.lean) > 2 ? 0.6 : 1.1), o.position.z + 0.3, this.time + i, 1.1); own.lie = 1;
      }
    }
    else if (up && s.beat === UP) { pose.body = "cheer"; own.pile = undefined; }
    else if (up && (s.beat === CALL || s.beat === FIGHT) && this.load() > t.n) pose.spin = Math.sin(this.time * 34 + a.x * 3) * 0.16;
    else own.pile = undefined;
    if (p.stun > 0.5 && !up && p.meter <= 0) { pose.body = "fall"; pose.lean = 1.4; pose.spin = 0; a.hero.lift(0.2); this.dizzy.add(o.position.x, 1.1, o.position.z, this.time); }
    if (this.blamed < 2.9 && a.id === this.guilty) { this.finger.visible = true; this.finger.position.set(o.position.x, o.position.y + (now > end ? 2.6 : 2.75) + Math.sin(this.time * 9) * 0.2, o.position.z); this.finger.rotation.y = this.time * 3; }
  }
  private pile = 0;
  /** How the n-th of a heap lies: over each other, and half of them upside down. */
  private heap(i: number): { x: number; y: number; z: number; aim: number; lean: number } { return [{ x: -0.7, y: 1.7, z: 0.35, aim: -1.75, lean: 3.05 }, { x: 0.75, y: 0.3, z: 0.75, aim: 2.8, lean: -1.4 }, { x: 0.75, y: 2.15, z: 0.1, aim: -1.3, lean: 2.8 }, { x: -0.5, y: 0.35, z: 0.95, aim: 0.35, lean: -1.4 }, { x: 0.05, y: 1.05, z: 0.2, aim: 3.3, lean: -1.25 }, { x: 0.1, y: 2.75, z: -0.1, aim: -1.6, lean: 3.35 }][i]; }

  private showBoard(on: number, t: Thing): void {
    const s = this.k.state(), p = s.players.get(this.k.me), L = this.k.content().lift.main; this.board.hidden = s.phase !== "playing";
    if (this.board.hidden) return;
    const left = Math.max(0, s.clock - (s.beat === WAITING && !t.target ? lastCall(L) : 0)), extra = on - t.n, me = p?.tag === 1, name = s.players.get(this.guilty)?.name ?? "Somebody", ride = s.beat === UP || s.beat === DOWN, fight = s.beat === FIGHT;
    const endangered = fight ? edgeRider(s, t)?.[1] : undefined;
    if (endangered) this.k.marks.spot(endangered.x, endangered.y, 0.89, "#ff4527", 1 - s.clock / L.buck, { width: 0.19 });
    let say: string;
    if (s.beat === UP) say = me ? `+${t.v}!` : "There they go!";
    else if (s.beat === DOWN) say = this.guilty === this.k.me ? "It was you!" : this.guilty ? `Thanks, ${name}!` : "One too many!";
    else if (s.beat === CALL) say = extra > 0 ? (me ? `Jump! ${extra} too many` : `${extra} too many!`) : extra === 0 ? "Just right" : "Going up";
    else if (fight) say = me && endangered === p ? "Move in!" : "Edge goes out!";
    else if (t.target) say = `Last seat · +${t.v}`;
    else if (extra > 0) say = `${extra} too many!`;
    else if (extra === 0) say = `Full · +${t.v}`;
    else say = `${-extra} ${extra === -1 ? "place" : "places"} · +${t.v}`;
    // Keep the car's timer and weight together below the TV title, clear of the leaders.
    if (this.k.watch) {
      this.caption = `${on}/${t.n} · ${say}${ride ? "" : ` · ${Math.ceil(left)}s`}`;
      return;
    }
    setText(this.clock, ride ? (s.beat === UP ? "↑" : "↓") : String(Math.ceil(left)));
    setText(this.count, `${on}/${t.n}`);
    setText(this.says, say);
    const b = this.board.classList;
    b.toggle("hot", fight || s.beat === CALL || (!ride && left < 2.5));
    b.toggle("bad", fight ? endangered === p : extra > 0 || s.beat === DOWN);
    b.toggle("good", s.beat === UP || (!ride && extra === 0));
    this.kick = false;
    if (p?.alive && !ride && p.stun <= 0 && p.dashCd <= 0 && (s.beat === WAITING || fight || !p.tag)) {
      const hit = pushTarget(s, p, L.reach);
      if (hit) {
        this.kick = hit.bag;
        const color = hit.bag ? "#ffcd48" : "#7afff4";
        this.k.marks.ring(hit.q.x, hit.q.y, hit.bag ? 0.76 : 0.6, color, { width: 0.14 });
        this.k.marks.line(p.x, p.y, hit.q.x, hit.q.y, color);
      }
    }
    if (!ride && left < 3.2) { const n = Math.ceil(left * (s.beat === CALL ? 2 : 1)); if (n !== this.lastTick) sound("tick", 0.6, s.beat === CALL ? 1.5 : 1.1); this.lastTick = n; }
  }
  override update(dt: number): void {
    super.update(dt); this.blamed += dt; if (this.blamed > 2.9) this.finger.visible = false;
    const now = this.since, LL = this.k.content().lift.main, end = LL.snap + LL.plunge; this.outlines = now < 0 && this.k.state().beat !== UP; this.shouts.update(dt, now > 0.12 && now < LL.fall, now > 0 || this.k.state().beat === UP); this.dizzy.flush(); this.fall(now, end, dt);
    const s = this.k.state(), t = this.lift(); if (!t || !this.car) return;
    const on = this.load(), extra = on - t.n, F = this.k.fx, ride = s.beat === UP || s.beat === DOWN; this.showBoard(on, t); this.drawDeck(t.n, on); this.drawDial(t.n);
    // It leans to the side where they stand, and hangs lower the more there are.
    let lean = 0; for (const p of s.players.values()) if (p.alive && p.tag === 1) lean += p.x - t.x; for (const o of s.things.values()) if (o.kind === "case" && o.n) lean += o.x - t.x;
    const nervous = extra > 0 && !ride ? 0.014 * Math.min(3, extra) : 0, want = Math.max(-0.05, Math.min(0.05, -lean * 0.0055)) + Math.sin(this.time * 27) * nervous * 0.6 + (s.beat === UP ? Math.sin(this.time * 7) * 0.012 : 0) + (s.beat === DOWN ? (now < LL.snap ? 0.07 : now < end ? Math.sin(this.time * 15) * 0.06 : -0.045) : 0);
    for (let q = Math.min(dt, 0.05); q > 0; q -= 0.01) { const h = Math.min(q, 0.01); this.tiltV += ((want - this.tilt) * 130 - this.tiltV * 7) * h; this.tilt += this.tiltV * h; const to = Math.min(2.1, on / Math.max(1, t.n)) * (Math.PI / 2), w = to + (extra > 0 ? Math.sin(this.time * 31) * 0.05 : 0); this.pointV += ((w - this.point) * 90 - this.pointV * 7) * h; this.point += this.pointV * h; }
    this.sag += ((ride ? (now >= 0 && now < LL.snap ? 0.5 + Math.sin(this.time * 40) * 0.03 : 0) : Math.min(0.24, on * 0.02 + Math.max(0, extra) * 0.05)) - this.sag) * Math.min(1, dt * 9);
    this.needle.rotation.z = Math.PI / 2 - Math.min(Math.PI + 0.06, this.point); this.car.position.y = t.z - this.sag; this.car.rotation.z = this.tilt; this.wheel.rotation.z -= dt * (s.beat === UP ? 9 : 0);
    this.shut += ((s.beat === WAITING ? 0 : s.beat === FIGHT ? 0.35 : 1) - this.shut) * Math.min(1, dt * 11); for (const g of this.gates) { g.visible = this.shut > 0.03; g.scale.y = Math.max(0.03, this.shut); } { const g = this.gates[0], k = now > end + 0.75 ? Math.min(1, (now - end - 0.75) / 0.42) : 0; g.rotation.x = k * k * 1.5; }
    // Cables tremble when it is too much.
    const top = 5 * HIGH - 1.9, low = this.car.position.y + 4.5; this.lid.visible = now < LL.snap; if (this.guests) this.guests.cheer.value += ((s.beat === UP ? 1 : 0) - this.guests.cheer.value) * Math.min(1, dt * 5); this.cable.visible = s.beat !== DOWN; this.rest.visible = s.beat === DOWN; this.cable.position.set(Math.sin(this.time * 50) * nervous * 1.6, low, t.y); this.cable.scale.set(1, Math.max(0.1, top - low), 1); this.rest.rotation.z = Math.sin(this.time * 8) * 0.5;
    const hot = extra > 0 && !ride, c = s.beat === DOWN || hot ? (Math.sin(this.time * 16) > 0 ? "#ff3a2a" : "#7a1a1a") : extra === 0 ? "#6aff9a" : "#ffcf7a", { hx } = cab(t); this.lamps.forEach((i, q) => this.lights.set(i, { x: (q ? 1 : -1) * (hx + 0.12), y: 2.6 + (s.beat === UP ? t.z : 0), z: t.y - 1, color: c, size: 2.4, pool: 3.8, power: hot ? 1 : 0.55, floor: s.beat === UP ? t.z : 0 }));
    const m = mat(hot || s.beat === DOWN ? "#ff4a3a" : extra === 0 ? "#6aff9a" : "#ffdf9a", { glow: 2.2 }), off = mat("#5a4a3a", { glow: 0.2 }); this.bulbs.forEach((b, i) => { const y = i >> 1; b.material = s.beat === UP ? ((y + Math.floor(this.time * 14)) % 3 ? off : m) : hot ? (Math.sin(this.time * 16) > 0 ? m : off) : y < Math.ceil((6 * s.clock) / Math.max(1, this.k.content().lift.main.wait)) ? m : off; });
    if (hot && (this.creak -= dt) < 0) { this.creak = 0.62; sound("creak", 0.6, 1 + Math.random() * 0.3); F.dust(t.x + (Math.random() - 0.5) * 4, t.y, 2, { y: 4.4, color: "#c9b8a8" }); if (Math.random() < 0.6) F.sparks(t.x, 4.8, t.y, 5, "#ffd07a", { speed: 3, up: 2 }); }
    if (now > LL.snap && now < end) { this.rode += dt; if (this.rode > 0.03) { this.rode = 0; for (const q of [-1, 1]) F.sparks(t.x + q * hx, this.car.position.y + 2.5, t.y - 1.4, 2, "#ffb04a", { speed: 2, up: 9 }); } }
  }

  private whistled = true;
  /** The snap is an event. What comes after it goes by the clock, so that it always fits. */
  private fall(now: number, end: number, dt: number): void {
    const F = this.k.fx, L = this.k.content().lift.main, t = this.lift(), D = -L.drop;
    for (let q = Math.min(dt, 0.05); q > 0; q -= 0.01) { const h = Math.min(q, 0.01); this.springV += ((now > end + 0.25 ? 1 : 0) - this.spring) * 260 * h - this.springV * 5 * h; this.spring += this.springV * h; }
    this.coil.visible = now > end; this.coil.scale.y = Math.max(0.05, this.spring); this.coil.rotation.z = -0.4 + Math.sin(this.time * 9) * 0.12 * Math.max(0, 1.4 - Math.abs(this.springV) * 0.02);
    if (now < 0 || !t) { this.later.length = 0; return; }
    if (!this.whistled && now > L.snap) { this.whistled = true; sound("whistle", 0.9, 1.6); feel()?.punch(0.4); }
    if (!this.landed && now >= end) {
      this.landed = true; pubSound("crash", 1); F.shake(0.9); feel()?.hit(0.1); feel()?.punch(0.6); const { hx } = cab(t);
      for (const q of [-1, 1]) F.smoke(t.x + q * hx, D + 0.1, t.y + 1.6, 4, "#cfc4cc", { a: q < 0 ? Math.PI : 0, cone: 0.8, speed: 5, up: 0.4, size: 1, alpha: 0.22 });
      F.burst(t.x, D + 0.6, t.y + 1.6, 12, "#c98a4a", { speed: 7, up: 7, size: 0.2 }); F.confetti(t.x, D + 1, t.y, 34, { up: 10, speed: 5, colors: ["#ffffff", "#f4ead8", "#ffffff"] });
      for (const e of this.later) this.shouts.say(e.id, String(e.n), "bad", 1.9, false); this.later.length = 0;
    }
    if (!this.doorFell && now >= end + 1.15) { this.doorFell = true; sound("lid", 1, 0.6); play("smash", 0.6); F.shake(0.3); F.dust(t.x, t.y + cab(t).hy + 0.8, 5, { y: D + 0.1, color: "#cfc4cc", alpha: 0.25 }); }
  }

  override event(f: Fx): boolean {
    const F = this.k.fx, t = this.lift();
    if (f.k === "hit") return smallHit(this.k, f);
    if (f.k === "back") { F.dust(f.x, f.y, 4, { color: "#e8dcc8" }); sound("plop", this.k.near(f.x, f.y) * 0.4, 1.2); return true; }
    if (f.k !== "do" || !t) return false;
    const mine = f.id === this.k.me, near = mine ? 1 : this.k.near(f.x, f.y) * 0.6, a = f.id ? this.k.actor(f.id) : undefined;
    switch (f.what) {
      case "ready": this.guilty = ""; this.blamed = 9; if (this.k.state().phase === "playing") { sound("ding", 0.6, t.target ? 0.75 : 1); if (t.target) { sound("ding", 0.8, 1.5); feel()?.punch(0.3); } } break;
      case "on": case "off": { const extra = f.n - t.n; if (f.what === "on") { pubSound("thud", near * 0.35, 1.7); this.tiltV += (f.x - t.x) * -0.12; if (extra === 0) sound("ding", 0.6, 1.5); if (extra === 1) { sound("honk", 0.7); F.shake(0.15); } } else sound("plop", near * 0.3, 1.5); break; }
      case "push": a?.hero.act("throw"); play("dash", near, 0.7); break;
      case "miss": a?.hero.act("throw"); play("throw", near * 0.6); break;
      case "kick": pubSound("kick", near + 0.1); F.star(f.x, 0.6, f.y, 0.7, "#fff0b0", 0.12); F.dust(f.x, f.y, 4, { a: f.a + Math.PI, cone: 1.2 }); break;
      case "call": sound("doors", 1); F.shake(0.15); break;
      case "jump": sound("leap", near + 0.1); a?.hero.act("dash"); F.dust(f.x, f.y, 5, { color: "#e8dcc8" }); if (f.n === t.n) { sound("ding", 0.8, 1.5); F.ring(f.x, f.y, 2.2, "#7dffaa", 0.5); } break;
      case "up": pubSound("motor", 0.9); sound("ding", 0.8, 1.2); F.confetti(t.x, 2, t.y, t.target ? 90 : 26, { up: 9, speed: 3.5 }); if (t.target) { pubSound("cheer", 1); feel()?.punch(0.5); } break;
      case "down": pubSound("snap", 1); F.sparks(t.x, 5, t.y, 34, "#ffd07a", { speed: 9, up: 6 }); feel()?.hit(0.12); F.shake(0.45); buzz(120); this.landed = this.doorFell = false; this.whistled = false; this.pile = 0; break;
      case "pay": { const s = this.k.state(), n = f.n - 100, down = s.beat === DOWN, who = s.players.get(f.id); if (down && who?.tag === 1) { this.later.push({ id: f.id, n }); break; } this.shouts.say(f.id, `${n > 0 ? "+" : ""}${n}`, n >= 9 ? "gold" : n > 0 ? "good" : "bad", 1.6, n >= 3); if (f.id === this.k.me) sound("ding", 0.7, n > 0 ? 1.4 : 0.7); break; }
      case "fight": sound("doors", 1, 1.3); sound("honk", 0.8, 0.8); F.shake(0.3); feel()?.punch(0.3); break;
      case "buck": pubSound("kick", 1, 0.7); sound("creak", 1, 1.4); sound("whistle", 0.35, 1.7); this.tiltV += Math.cos(f.a) * -2.4; this.sag = 0.5; F.shake(0.35); F.ring(f.x, f.y, 1.6, "#ffcf7a", 0.35); feel()?.hit(0.07); this.shouts.say(f.id, "Out!", "bad", 0.8); break;
      case "blame": this.guilty = f.id; this.blamed = 0; sound("haha", 0.8, 0.9); break;
      default: return false;
    }
    return true;
  }
  override plate(p: Player): string {
    const s = this.k.state();
    return s.phase === "playing" && s.beat === WAITING && p.tag === 1 && p === s.players.get(this.k.me) ? "IN" : "";
  }
  override buttons(p: Player): [string, string] {
    const s = this.k.state(), t = this.lift(), L = this.k.content().lift.main;
    if (s.beat === CALL && p.tag === 1 && t) return ["", `Jump +${jumpPoints(L, this.load() - t.n)}`];
    return s.beat === UP || s.beat === DOWN || p.tag === 2 ? ["", ""] : [this.kick ? "Kick" : "Push", ""];
  }
  override how(): [string, string] { return ["Push people, or a suitcase", "Jump off when the bell rings"]; }
  override ready(p: Player, b: 0 | 1): number { return b ? 1 : 1 - p.dashCd / this.k.content().lift.main.pause; }
  override score(p: Player): string { return String(Math.round(p.score)); }
  override textAt(x: number, y: number): [number, number, number] { const t = this.lift(), s = this.k.state(); return [x, 2.3 + (t && (s.beat === UP || s.beat === DOWN) && Math.abs(x - t.x) < cab(t).hx && y - t.y < cab(t).hy ? t.z : 0), y]; }
  private closing = new Closing();
  /** Off during a ride: then the bars are in front of everybody, all the time. */
  override outlines: boolean = true;
  override camera(at: Place, self: Player | undefined, overview: boolean): Shot | null {
    const s = this.k.state(), t = this.lift(), r = s.r, { hx, hy } = hall(r), aspect = innerWidth / Math.max(1, innerHeight), half = Math.tan((23 * Math.PI) / 180), tall = aspect < 1;
    const need = Math.max((hx + 0.9) / (half * aspect) - hy * 0.35, 14), least = Math.min(need, tall ? 24 : 99), room = Math.max(0, (hx + 0.4 - least * half * aspect) * 0.92), seen = least * half * aspect * 0.78, x = overview || !self ? 0 : room ? Math.max(-room, Math.min(room, Math.max(at.x - seen, Math.min(at.x + seen, at.x * 0.5)))) : at.x * 0.05;
    // The front of the hall ends to the left of your button, or somebody would stand below it.
    const u = Math.max(0.8, Math.min(2, Math.min(innerWidth, innerHeight) / 720)), right = tall || overview ? 0.97 : 1 - (2 * (this.k.mobile ? 134 : 146 * u)) / innerWidth, front = (2 * (hx + 0.35)) / ((right + 0.97) * half * aspect), side = tall || overview ? 0 : ((0.97 - right) / 2) * half * aspect * front, d = tall || overview ? least : Math.max(least, (front - 0.78 + 0.82 * hy) / 1.05);
    const now = this.since, L = this.k.content().lift.main, dt = Math.min(0.05, (performance.now() - this.lastLook) / 1000); this.lastLook = performance.now();
    const ride = t && s.beat === UP ? t.z : 0, y = ride * (self?.tag === 1 || overview ? 1 : 0.55), k = Math.min(1, Math.abs(ride) / 6), v = this.view; v.x += ((x + side) * (ride ? 1 - k : 1) - v.x) * (1 - Math.exp(-dt * 10)); v.y += (y - v.y) * (1 - Math.exp(-dt * 30));
    // On the last ride everything happens in the lift.
    const last = t?.target && s.beat !== UP && !overview; v.d += ((last ? (s.beat === FIGHT ? 0.32 : 0.12) : 0) - v.d) * (1 - Math.exp(-dt * 3)); this.near = now >= 0 ? this.near + (1 - this.near) * (1 - Math.exp(-dt * 9)) : 0;
    const up = tall ? 1.5 * (1 - k) : 0, q = d * (1 - v.d), from = [v.x * (1 - v.d), v.y + up + (tall ? 0.66 : 0.6) * q * (1 - k * 0.45) + 0.8, 0.4 + q * 0.86 - k * q * 0.12 - v.d * hy], to = [v.x * (1 - v.d), v.y + up + 1.1 + k * 1.1, -hy * 0.24 - k * hy * 0.4 - v.d * hy * 0.5];
    if (now < 0 || !t) return this.closing.shot(s, { from, to } as Shot, overview);
    // Down with them, right in front of the bars. In the cellar it looks over the edge into the heap.
    const b = cab(t), far = Math.max(7, (b.hx + (tall ? 0.5 : 1.6)) / (half * aspect)) + b.hy * 0.6, z = deep(L, now), e = this.near, pit = smooth((now - L.snap - L.plunge) / 0.5), c = [t.x, z + 2.3 + pit * 1.3 + (tall ? far * 0.12 : 0), t.y + far], w = [t.x, z + 1.75 - pit * 0.35 + (tall ? 0.4 : 0), t.y];
    return { from: from.map((o, i) => o + (c[i] - o) * e), to: to.map((o, i) => o + (w[i] - o) * e) } as Shot;
  }
  private lastLook = 0;
  override dispose(): void { this.board.remove(); this.shouts.dispose(); }
}
const smooth = (v: number) => { const k = Math.max(0, Math.min(1, v)); return k * k * (3 - 2 * k); };
let ball: THREE.Material | undefined, beams: THREE.Material | undefined, water: THREE.Material | undefined;
/** Little mirrors that flash one after the other while the ball turns. */
const mirror = () => (ball ??= patch(solid({ color: "#aebcd8", metalness: 0.7, roughness: 0.2 }) as THREE.MeshStandardMaterial, { key: "discoball", uniforms: { time: clock }, head: "uniform float time; varying vec2 vTile; float ht(vec2 p) { return fract(sin(dot(p, vec2(41.7, 289.3))) * 43758.5); }", vertex: "vTile = vec2(atan(position.z, position.x) / 6.2832 + .5, acos(clamp(position.y / .62, -1., 1.)) / 3.1416);",
  end: "vec2 tl = vec2(vTile.x + time * .045, vTile.y) * vec2(22., 11.), ti = floor(vec2(mod(tl.x, 22.), tl.y)), tf = abs(fract(tl) - .5); float gap = step(.44, max(tf.x, tf.y)), on = ht(ti); vec3 hue = .5 + .5 * cos(6.2832 * (on + vec3(0., .33, .67))); float glint = pow(.5 + .5 * sin(time * 2.2 + on * 40.), 8.); outgoingLight = mix(outgoingLight * (.45 + on * .8) + hue * .16 + vec3(1.3) * glint, vec3(.03, .03, .07), gap);" }));
/** The light it throws on the wall and the floor. */
const spotsOf = () => (beams ??= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time: clock }, vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
  fragmentShader: "varying vec2 vUv; uniform float time; void main() { vec2 p = vUv * vec2(6., 4.5) + vec2(time * .5, sin(vUv.x * 3.) * .3), i = floor(p); p.x += mod(i.y, 2.) * .5; i = floor(p); vec2 f = fract(p) - .5; float r = fract(sin(dot(i, vec2(41.7, 289.3))) * 43758.5); float s = smoothstep(.2, .1, length(f * vec2(1., 1.2)) + r * .06); vec2 e = smoothstep(vec2(0.), vec2(.08), vUv) * smoothstep(vec2(0.), vec2(.08), 1. - vUv); vec3 c = .55 + .45 * cos(6.2832 * (r + vec3(0., .33, .67))); gl_FragColor = vec4(c * s * e.x * e.y * .75, 1.); }" }));
/** A pool with light on its waves. */
const ripples = () => (water ??= patch(solid({ color: "#4cc4e4", roughness: 0.08, emissive: "#2aa0c8", emissiveIntensity: 0.35 }) as THREE.MeshStandardMaterial, { key: "hotelpool", uniforms: { time: clock }, head: "uniform float time; varying vec3 vPool;", vertex: "vPool = position;",
  end: "vec2 w = vPool.xz * 2.6; float a = sin(w.x + sin(w.y * 1.3 + time * 1.4) * 1.2 + time) , b = sin(w.y * 1.2 + sin(w.x * 1.1 - time * 1.1) * 1.3 - time * .8), net = pow(1. - abs(a * .5 + b * .5), 7.); outgoingLight += vec3(.55, .9, 1.) * net * .5;" }));
