import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { play } from "../../../../core/client/audio.ts";
import { solid } from "../../../../core/client/device.ts";
import { $, el, setText } from "../../../../core/client/dom.ts";
import type { Mood } from "../../../../core/client/film.ts";
import { LOOKS, Lamps } from "../../../../core/client/light.ts";
import { dice, flowers, grass, scatter, trees, type TreeSpot } from "../../../../core/client/nature.ts";
import { skyline } from "../../../../core/client/sky.ts";
import type { StudioOptions } from "../../../../core/client/studio.ts";
import { bevel, puck, surface } from "../../../../core/client/surface.ts";
import { Town } from "../../../../core/client/town.ts";
import { partner } from "../../rules/cheers.ts";
import type { Fx, Player, Thing } from "../../schema.ts";
import type { HeroPose } from "../hero.ts";
import { G, drawn, mat, paint, put, still } from "../shapes.ts";
import { sound } from "../sounds.ts";
import { Stage, type Actor, type Place, type Shot } from "../stage.ts";
import { barrel, beer, brass, foam, froth, glass, pubSound, shape, stand, turned } from "./pub.ts";

const BEER = "#f3a51f", FOAM = "#fff6df", MUG = 0.36, TALL = 0.86;
interface Mug { all: THREE.Group; beer: THREE.Mesh; head: THREE.Mesh; lid: THREE.Group; rim: THREE.Mesh; x: number; z: number; vx: number; vz: number; lx: number; lz: number; up: number; last: number; m: THREE.Matrix4 }

/** The garden behind an old brewery, on the last warm evening of the summer. */
export class CheersStage extends Stage {
  override readonly fixed = true;
  override readonly mood: [Mood, StudioOptions] = ["dusk", { look: { key: "#ffc27e", power: 4.1, from: [-0.8, 0.62, 0.25], sky: "#a9a6ee", ground: "#7a5a58", fill: 1.02, edge: "#ffcf98", edgePower: 1.2, top: "#2c3a86", mid: "#8a6aae", horizon: "#ffb27a", haze: "#c98a96", hazeFrom: 30, hazeTo: 110 }, grade: { bloom: 0.55, glowFrom: 1.15, vignette: 0.26 } }];
  private lights!: Lamps;
  private open: number[] = [];
  private own: { dispose(): void }[] = [];
  private target?: Player;
  private clock = el("b");
  private says = el("strong");
  private board = el("div", { className: "pub-board", hidden: true }, el("div", { className: "time" }, this.clock), el("div", { className: "say" }, this.says));
  private lastTick = 9;
  private many = 0;
  private toast = 9;
  private firefly: THREE.Vector3[] = [];

  build(): void {
    document.body.append(this.board); ($("hud").parentElement ?? document.body).append(this.board);
    const m = this.k.mode(), r = this.k.state().r, root = this.root, things = new THREE.Group(), rnd = dice(9), light = this.k.mobile;
    const add = (geo: THREE.BufferGeometry, mt: THREE.Material, x: number, y: number, z: number, turn = 0, to: THREE.Object3D = things) => { const o = new THREE.Mesh(geo, mt); o.position.set(x, y, z); o.rotation.y = turn; o.castShadow = o.receiveShadow = true; to.add(o); return o; };
    root.userData.free = () => this.own.forEach((o) => o.dispose());
    const cobble = surface("bricks", { color: "#a08c84", second: "#7c6a70", size: 0.7, wear: 0.9, relief: 1.2 }), stone = surface("plaster", { color: "#c9b8a4", second: "#a08c80", wear: 0.8 }), oak = surface("wood", { color: m.floorColor, size: 0.3 }), dark = surface("wood", { color: "#5a3826", size: 0.26 }), iron = mat("#2e3040", { metal: 0.5, rough: 0.5 });
    // Bricks in a round terrace, with a band of stone, and grass around it.
    const floor = new THREE.Mesh(puck(r + 0.2, 0.3, 0.03, 80), cobble); floor.position.y = -0.15; floor.receiveShadow = true; root.add(floor);
    const lip = (a: number, b: number, h: number) => { const g = new THREE.LatheGeometry([[b, -0.3], [b, h - 0.05], [b - 0.05, h], [a + 0.05, h], [a, h - 0.05], [a, -0.3]].map(([x, y]) => new THREE.Vector2(x, y)), 96); g.setAttribute("edge", new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute("position").count), 1)); this.own.push(g); return g; };
    add(lip(r + 0.08, r + 0.55, 0.22), stone, 0, 0, 0, 0, root);
    // Laid into it: rings and spokes of pale stone around a sun of brown and gold.
    { const flat = new THREE.Group(), pale = surface("plaster", { color: "#d8c4a6", second: "#b39c86", wear: 0.9 }), warm = surface("bricks", { color: "#b0785a", second: "#8a5648", size: 0.42, wear: 0.8 }); const ringOf = (a: number, b: number, mt: THREE.Material, y: number) => { const g = new THREE.RingGeometry(a, b, 72).rotateX(-Math.PI / 2), o = add(g, mt, 0, y, 0, 0, flat); o.castShadow = false; this.own.push(g); };
      ringOf(r * 0.71, r * 0.745, pale, 0.012); ringOf(r * 0.9, r + 0.1, warm, 0.01); ringOf(r * 0.88, r * 0.9, pale, 0.012); ringOf(0.01, r * 0.245, warm, 0.01); ringOf(r * 0.225, r * 0.26, pale, 0.014); for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.2832, o = add(bevel(r * 0.45, 0.02, 0.16, 0.005), pale, Math.cos(a) * r * 0.485, 0.004, Math.sin(a) * r * 0.485, -a, flat); o.castShadow = false; }
      root.add(still(flat));
      const sun = drawn(512, (c, q) => { const h = q / 2; c.clearRect(0, 0, q, q); for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.2832; c.fillStyle = i % 2 ? "#e3b04c" : "#f3e2bf"; c.beginPath(); c.moveTo(h + Math.cos(a) * h * 0.96, h + Math.sin(a) * h * 0.96); c.lineTo(h + Math.cos(a - 0.17) * h * 0.5, h + Math.sin(a - 0.17) * h * 0.5); c.lineTo(h + Math.cos(a + 0.17) * h * 0.5, h + Math.sin(a + 0.17) * h * 0.5); c.fill(); } c.fillStyle = "#f3e2bf"; c.beginPath(); c.arc(h, h, h * 0.5, 0, 7); c.fill(); c.fillStyle = "#8a4a34"; c.beginPath(); c.arc(h, h, h * 0.44, 0, 7); c.fill(); c.fillStyle = "#e3b04c"; c.beginPath(); c.roundRect(h - h * 0.2, h - h * 0.16, h * 0.32, h * 0.42, h * 0.05); c.fill(); c.lineWidth = h * 0.06; c.strokeStyle = "#e3b04c"; c.beginPath(); c.arc(h + h * 0.14, h + h * 0.05, h * 0.12, -1.4, 1.4); c.stroke(); c.fillStyle = "#fff4dc"; for (const [x, y, k] of [[-0.16, -0.17, 0.1], [-0.03, -0.22, 0.12], [0.1, -0.17, 0.1]]) { c.beginPath(); c.arc(h + x * h, h + y * h, k * h, 0, 7); c.fill(); }
        // Worn by all those feet.
        c.globalCompositeOperation = "destination-out"; for (let i = 0; i < 500; i++) { c.globalAlpha = 0.25 + rnd() * 0.4; c.fillRect(rnd() * q, rnd() * q, 1 + rnd() * 5, 1 + rnd() * 5); } c.globalAlpha = 1; c.globalCompositeOperation = "source-over"; }), sm = solid({ map: sun, transparent: true, roughness: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), so = new THREE.Mesh(new THREE.PlaneGeometry(r * 0.44, r * 0.44).rotateX(-Math.PI / 2), sm); so.position.y = 0.022; so.receiveShadow = true; so.renderOrder = 1; root.add(so); this.own.push(sun, sm, so.geometry); }
    // Leaves on the bricks.
    const leaf = new THREE.InstancedMesh(new THREE.CircleGeometry(0.13, 5).rotateX(-Math.PI / 2), mat("#d98a35", { rough: 0.9, side: THREE.DoubleSide }), light ? 60 : 170), o3 = new THREE.Object3D(), tint = new THREE.Color(); for (let i = 0; i < leaf.count; i++) { const a = rnd() * 6.3, q = Math.pow(rnd(), 0.32) * (r + 2.4); o3.position.set(Math.cos(a) * q, q > r ? 0.05 : 0.02, Math.sin(a) * q); o3.rotation.set((rnd() - 0.5) * 0.5, rnd() * 6, (rnd() - 0.5) * 0.5); o3.scale.set(0.6 + rnd() * 0.8, 1, 0.5 + rnd() * 0.5); o3.updateMatrix(); leaf.setMatrixAt(i, o3.matrix); leaf.setColorAt(i, tint.set(["#e8a03c", "#c9612c", "#b98a3a", "#8a9a44"][i % 4])); } leaf.receiveShadow = true; leaf.userData.free = () => { leaf.geometry.dispose(); leaf.dispose(); }; root.add(leaf);

    const lawn = new THREE.Mesh(shape("lawn", () => new THREE.PlaneGeometry(110, 90).rotateX(-Math.PI / 2)), surface("grass", { color: "#6f9a4e", second: "#4f7d44" })); lawn.position.set(0, -0.08, -14); lawn.receiveShadow = true; root.add(lawn);
    root.add(grass(scatter(light ? 1400 : 4600, -r - 9, -r - 5, r + 9, r + 5, (x, z) => Math.hypot(x, z) > r + 0.75 ? 1 : 0, 4), { color: "#4f7d44", tip: "#b9cf6a", high: 0.34 }), flowers(scatter(130, -r - 6, -r - 2, r + 6, r + 4, (x, z) => { const d = Math.hypot(x, z); return d > r + 0.8 && d < r + 2.6 ? 1 : 0; }, 8)));

    // Long tables with benches, left and right, with what people left on them.
    const cloth = surface("fabric", { color: "#d8503e", second: "#f3e6cc", size: 0.5 });
    const long = (x: number, z: number, turn: number) => {
      const t = new THREE.Group(); t.position.set(x, 0, z); t.rotation.y = turn; things.add(t);
      add(bevel(3.6, 0.12, 1.15, 0.03), oak, 0, 0.92, 0, 0, t); add(bevel(1.3, 0.02, 1.18, 0.005), cloth, 0, 0.99, 0, 0, t); for (const s of [-1, 1]) { add(bevel(0.12, 0.9, 0.95, 0.03), dark, s * 1.4, 0.45, 0, 0, t); add(bevel(3.6, 0.1, 0.42, 0.03), oak, 0, 0.5, s * 1.05, 0, t); for (const q of [-1.3, 1.3]) add(bevel(0.1, 0.48, 0.34, 0.02), dark, q, 0.24, s * 1.05, 0, t); }
      for (let i = 0; i < 3; i++) this.little(t, -1.2 + i * 0.95 + rnd() * 0.3, 0.98, (rnd() - 0.5) * 0.7, 0.3 + rnd() * 0.6);
      add(puck(0.09, 0.22, 0.02, 12), mat("#ffdf9a", { glow: 1.6 }), 0.1, 1.1, 0.1, 0, t);
    };
    long(-r - 3.1, -1.5, 1.45); long(-r - 2.7, 3.8, 1.9); long(r + 3.1, -0.9, 1.65); long(r + 2.8, 4.2, 1.25); long(-r * 0.62, -r - 4.2, 0.35); long(r * 0.72, -r - 4.4, -0.3);

    // The brewery: brick, tall windows with light, copper kettles behind them, and a gate.
    const Z = -r - 11; add(bevel(34, 12, 4, 0.1), surface("bricks", { color: "#9a5140", second: "#7a3e38", size: 0.6 }), -3, 6, Z); add(bevel(35, 0.6, 4.8, 0.1), stone, -3, 12, Z); add(bevel(35, 0.4, 4.4, 0.1), stone, -3, 0.7, Z);
    const pane = mat("#ffb04a", { glow: 1.1 }); for (let i = 0; i < 6; i++) { const x = -17 + i * 5.6; add(bevel(3, 6.4, 0.3, 0.08), stone, x, 3.7, Z + 2); const arch = add(puck(1.5, 0.3, 0.06, 28), stone, x, 6.9, Z + 2); arch.rotation.x = Math.PI / 2; add(bevel(2.4, 5.8, 0.3, 0.05), pane, x, 3.7, Z + 2.08); const p2 = add(puck(1.2, 0.3, 0.05, 28), pane, x, 6.7, Z + 2.08); p2.rotation.x = Math.PI / 2; for (const q of [-0.6, 0, 0.6]) add(bevel(0.1, 7, 0.1, 0.02), iron, x + q, 4.1, Z + 2.3); for (let q = 0; q < 4; q++) add(bevel(2.4, 0.1, 0.1, 0.02), iron, x, 1.9 + q * 1.5, Z + 2.3); const k = add(G.ball, mat("#d9793a", { metal: 0.6, rough: 0.3 }), x, 1.6, Z + 2.2); k.scale.set(1.05, 1.2, 0.2); }
    for (const x of [-19.5, 13.8]) { add(bevel(2.2, 17, 2.2, 0.1), surface("bricks", { color: "#8a4638", size: 0.6 }), x, 8.5, Z - 1); add(bevel(2.7, 0.5, 2.7, 0.1), stone, x, 17, Z - 1); }
    { const name = drawn(1024, (g, s) => { g.clearRect(0, 0, s, s); g.fillStyle = "#fff0cf"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `900 ${s * 0.15}px Georgia, serif`; g.fillText("BROUWERIJ", s / 2, s * 0.42); g.font = `900 ${s * 0.1}px Georgia, serif`; g.fillText("DE VOLLE BUIK", s / 2, s * 0.57); }), mt = new THREE.MeshBasicMaterial({ map: name, transparent: true, depthWrite: false, color: "#ffe0a8" }), o = new THREE.Mesh(new THREE.PlaneGeometry(13, 13), mt); o.position.set(-3, 10.7, Z + 2.2); root.add(o); this.own.push(name, mt, o.geometry); }
    const town = new Town({ street: -0.2, lit: 0.5, haze: "#c98a96", seed: 5 }); for (let i = 0; i < 9; i++) { const x = -52 + i * 13 + rnd() * 3; if (Math.abs(x + 3) < 17) continue; town.house({ x, z: Z - 6 - rnd() * 8, w: 9, d: 8, top: 6 + rnd() * 5, roof: "gable" }); } root.add(town.mesh(), skyline("city", { ...LOOKS.dusk, haze: "#c98a96" }, { near: 70, far: 120, layers: 2, high: 7, foot: -2 }));
    // Old trees around it, that hold the lamps.
    const wood: TreeSpot[] = [[-r - 5.4, -r - 1.6, 1.5], [r + 5.6, -r - 2.2, 1.6], [-r - 8, 3, 1.35], [r + 8.2, 2.4, 1.3], [r * 0.15, -r - 7.6, 1.15], [-r - 12, -7, 1.6], [r + 12.5, -8, 1.7]].map(([x, z, size]) => ({ x, z, size })); root.add(trees("round", wood, { dark: "#35603e", light: "#b9b24e", bark: "#5a4038", dots: "#ffcf6a" }, light ? 0.45 : 1, 3));
    root.add(trees("hedge", Array.from({ length: 11 }, (_, i) => { const a = Math.PI * 0.06 + (i / 10) * Math.PI * 0.88; return { x: Math.cos(a) * (r + 7.4), z: Math.sin(a) * (r + 4.2), size: 0.95, turn: -a + Math.PI / 2 }; }).filter((s) => Math.abs(s.x) > r * 0.8), { dark: "#2f5a3a", light: "#6f9a4a" }, light ? 0.4 : 0.8, 6));

    // Coloured lamps from tree to tree, over the far half.
    const L = (this.lights = new Lamps(64)); root.add(L.obj); this.own.push(L);
    const poles = 6, R = r + 1.15, bulb = shape("gardenbulb", () => new THREE.SphereGeometry(0.13, 10, 8)), cols = ["#ffcf7a", "#ff7f5e", "#8fe08a", "#7fc4ff", "#ffcf7a", "#ff9fd0"]; let prev: THREE.Vector3 | null = null, n = 0;
    for (let i = 0; i < poles; i++) { const a = Math.PI + 0.02 + (i / (poles - 1)) * (Math.PI - 0.04), p = new THREE.Vector3(Math.cos(a) * R, 4.5, Math.sin(a) * R); add(puck(0.07, 4.5, 0.02, 10), dark, p.x, 2.25, p.z); add(G.ball, brass, p.x, 4.55, p.z).scale.setScalar(0.13);
      if (prev) { const pts: THREE.Vector3[] = []; for (let k = 0; k <= 14; k++) { const t = k / 14, q = prev.clone().lerp(p, t); q.y -= Math.sin(t * Math.PI) * 0.95; pts.push(q); if (k % 2) { const c = cols[n++ % 6]; const o = add(bulb, mat(c, { glow: 2.4 }), q.x, q.y - 0.17, q.z); o.castShadow = false; if (k % 4 === 1) L.add({ x: q.x * 0.97, y: q.y - 0.17, z: q.z * 0.97, color: c, size: 1.15, pool: 3, power: 0.3, floor: 0 }); } } const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.02, 5); add(g, iron, 0, 0, 0).castShadow = false; this.own.push(g); }
      prev = p; }
    for (const [x, z] of [[-r - 3, -1.5], [r + 3, -0.9], [-r * 0.62, -r - 4.2], [r * 0.72, -r - 4.4]]) L.add({ x, y: 1.3, z, color: "#ffb45a", size: 1.4, pool: 2.6, power: 0.7, floor: 0, flicker: 0.25 });
    for (let i = 0; i < 6; i++) L.add({ x: -17 + i * 5.6, y: 5.5, z: Z + 3.5, color: "#ffab4e", size: 4.5, pool: 4.5, power: 0.55, floor: 0 });
    for (let i = 0; i < 5; i++) this.open.push(L.add({ x: 0, y: -99, z: 0, color: "#ffc45a", power: 0 }));
    L.add({ x: 0, y: -99, z: 0, color: "#ffbf7a", size: 0, pool: r * 1.1, power: 0.12, floor: 0.02 });
    for (let i = 0; i < 9; i++) this.firefly.push(new THREE.Vector3((rnd() - 0.5) * r * 3, 1 + rnd() * 2, -r - rnd() * 6));

    // Half barrels with flowers around the front, and crates.
    for (let i = 0; i < 9; i++) { const a = 0.24 + (i / 8) * (Math.PI - 0.48), x = Math.cos(a) * (r + 1.35), z = Math.sin(a) * (r + 1.35); if (i % 4 === 2) { add(bevel(0.5, 0.12, 0.5, 0.03), iron, x, 0.06, z, a); add(bevel(0.36, 0.55, 0.36, 0.05), mat("#ffb84a", { glow: 1.3 }), x, 0.38, z, a); add(puck(0.36, 0.2, 0.05, 4, 0.12), iron, x, 0.74, z, a + 0.785); add(G.ball, brass, x, 0.9, z).scale.setScalar(0.07); L.add({ x, y: 0.5, z, color: "#ffb45a", size: 1.1, pool: 2.4, power: 0.6, floor: 0, flicker: 0.2 }); continue; } add(turned("halftub", [[0.01, 0], [0.42, 0], [0.55, 0.5], [0.48, 0.5], [0.46, 0.42], [0.01, 0.42]], 20), oak, x, 0, z); add(puck(0.51, 0.07, 0.02, 24), iron, x, 0.3, z); for (let q = 0; q < 11; q++) { const e = q * 2.4, w = 0.11 + (q % 4) * 0.1; add(G.low, mat(["#ff6f7a", "#ffd25e", "#fff1e0", "#c98af0"][(q + i) % 4], { rough: 0.8 }), x + Math.cos(e) * w, 0.62 + rnd() * 0.16, z + Math.sin(e) * w).scale.setScalar(0.11 + rnd() * 0.04); if (q < 7) { const o = add(G.low, mat(q % 2 ? "#4f8a4a" : "#6fa552", { rough: 0.9 }), x + Math.cos(e + 1) * w * 1.2, 0.5, z + Math.sin(e + 1) * w * 1.2); o.scale.set(0.2, 0.13, 0.2); } } }
    // More barrels in a pile behind the taps, a cart, and guests who look on.
    for (const [x, z, y, s, t] of [[-r - 1.9, -r * 0.62, 0.8, 0.8, 0.5], [-r - 3.6, -r * 0.62, 0.8, 0.8, 0.5], [-r - 2.75, -r * 0.62, 2.15, 0.8, 0.5], [r + 2.2, -r * 0.7, 0.85, 0.85, -0.6], [r + 3.9, -r * 0.55, 0.85, 0.85, -0.6]]) { const b = barrel(things, surface("wood", { color: "#8a5a36", size: 0.24, own: true }), iron); b.position.set(x, y, z); b.rotation.y = t + Math.PI / 2; b.scale.setScalar(s); }
    root.add(still(things));
  }
  /** A glass that somebody left behind. */
  private little(to: THREE.Object3D, x: number, y: number, z: number, full: number): void {
    const g = new THREE.Group(); g.position.set(x, y, z); to.add(g);
    put(g, turned("mugglass", LINE, 20), glass, 0, 0, 0, [0.16, 0.38, 0.16], false); put(g, G.tube, beer(), 0, 0.03 + full * 0.14, 0, [0.13, full * 0.28, 0.13]); put(g, froth(), foam, 0, 0.03 + full * 0.28, 0, [0.14, 0.05, 0.14]);
  }

  override thing(t: Thing): THREE.Object3D | null {
    const oak = surface("wood", { color: "#a8703f", size: 0.22, own: true }), iron = mat("#2e3040", { metal: 0.5, rough: 0.5 }), g = new THREE.Group();
    if (t.kind === "table") {
      // A barrel on its end, with a round top, a cloth and a candle.
      put(g, turned("tub", [[0.01, 0], [0.55, 0], [0.7, 0.45], [0.6, 0.98], [0.01, 0.98]], 28), oak); for (const [y, s] of [[0.16, 0.615], [0.8, 0.655]]) put(g, puck(s + 0.02, 0.09, 0.02, 28), iron, 0, y, 0);
      const top = surface("wood", { color: "#c98f56", size: 0.24, own: true }); put(g, puck(t.r, 0.1, 0.03, 40), top, 0, 1.03, 0); put(g, puck(t.r * 0.62, 0.02, 0.005, 32), surface("fabric", { color: t.a % 2 ? "#3f7a8a" : "#d8503e", second: "#f3e6cc", size: 0.42 }), 0, 1.09, 0);
      put(g, puck(0.075, 0.24, 0.02, 12), mat("#fff1cf", { glow: 0.5 }), 0.1, 1.2, -0.1); put(g, G.ball, mat("#ffb347", { glow: 3 }), 0.1, 1.37, -0.1, [0.045, 0.09, 0.045], false); this.little(g, -0.32, 1.09, 0.2, 0.25); if (t.a % 2) this.little(g, 0.36, 1.09, 0.3, 0.7);
      return shade(still(g), oak, top);
    }
    if (t.kind === "wet") {
      const m = solid({ color: "#e8a02c", roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.6, depthWrite: false }), rim = paint("#fff3d2", 0.65), k = Math.floor(t.a * 40) % 4;
      const blob = put(g, shape(`puddle${k}`, () => { const s = new THREE.Shape(); for (let i = 0; i <= 40; i++) { const a = (i / 40) * 6.2832, q = 1 + 0.13 * Math.sin(a * 3 + k) + 0.09 * Math.sin(a * 5 + k * 2.3); if (i) s.lineTo(Math.cos(a) * q, Math.sin(a) * q); else s.moveTo(q * Math.cos(a), Math.sin(a) * q); } return new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2); }), m, 0, 0.025, 0, 1, false); blob.renderOrder = 2;
      const f = new THREE.InstancedMesh(G.low, foam, 12), o = new THREE.Object3D(); for (let i = 0; i < 12; i++) { const a = i * 2.4 + k, q = 0.35 + (i % 4) * 0.2; o.position.set(Math.cos(a) * q, 0.03, Math.sin(a) * q); o.scale.set(0.09 + (i % 3) * 0.05, 0.03, 0.09 + (i % 3) * 0.05); o.updateMatrix(); f.setMatrixAt(i, o.matrix); } f.receiveShadow = true; g.add(f); g.scale.setScalar(0.01); g.userData = { m, free: () => { m.dispose(); rim.dispose(); f.dispose(); } };
      return g;
    }
    if (t.kind !== "tap") return null;
    // A big barrel on a cradle, with its tap towards the middle.
    const b = new THREE.Group(); g.add(b); const body = barrel(b, oak, iron); body.position.set(-0.35, 1.32, 0); body.scale.setScalar(1.02);
    for (const x of [-0.95, 0.25]) { put(b, bevel(0.24, 0.62, 2, 0.05), surface("wood", { color: "#5a3826", size: 0.24 }), x, 0.31, 0); }
    const face = drawn(256, (c, s) => { const h = s / 2; c.fillStyle = "#7a2f22"; c.beginPath(); c.arc(h, h, h * 0.98, 0, 7); c.fill(); c.strokeStyle = c.fillStyle = "#ffdf9a"; c.lineWidth = s * 0.025; c.beginPath(); c.arc(h, h, h * 0.86, 0, 7); c.stroke(); c.textAlign = "center"; c.textBaseline = "middle"; c.font = `900 ${s * 0.2}px Georgia, serif`; c.fillText("BIER", h, h * 0.78); c.font = `900 ${s * 0.13}px Georgia, serif`; c.fillText("★ ★ ★", h, h * 1.25); }), fm = solid({ map: face, roughness: 0.6 }), disc = put(b, shape("face", () => new THREE.CircleGeometry(0.62, 40).rotateY(Math.PI / 2)), fm, 0.88, 1.42, 0);
    put(b, puck(0.09, 0.5, 0.02, 12), brass, 1.08, 0.82, 0).rotation.z = Math.PI / 2; put(b, puck(0.07, 0.26, 0.02, 12), brass, 1.28, 0.72, 0); put(b, bevel(0.09, 0.34, 0.26, 0.03), mat("#d8402e", { rough: 0.35 }), 1.2, 1.05, 0); shade(still(b), oak); disc.castShadow = false;
    const ring = new THREE.Mesh(G.flat, paint("#ffd25e", 0.9)), spot = new THREE.Mesh(G.spot, paint("#ffbf4a", 0.16)), flow = put(g, G.tube, mat("#ffb52e", { glow: 0.7 }), 1.3, 0.5, 0, [0.045, 0.7, 0.045], false), arrow = new THREE.Group(); ring.position.y = 0.05; spot.position.y = 0.04; ring.renderOrder = spot.renderOrder = 2;
    const am = mat("#ff9a00", { glow: 0.3 }); put(arrow, G.cone, am, 0, 0, 0, [0.5, 0.72, 0.5]).rotation.x = Math.PI; put(arrow, puck(0.2, 0.55, 0.04, 16), am, 0, 0.58, 0); shade(arrow); arrow.position.set(0.2, 3.3, 0); g.add(ring, spot, arrow);
    g.userData = { ring, spot, flow, arrow, slot: this.many++ % 5, free: () => { b.userData.free?.(); face.dispose(); fm.dispose(); ring.material.dispose(); spot.material.dispose(); } };
    return g;
  }
  override moveThing(t: Thing, o: THREE.Object3D, dt: number): void {
    const u = o.userData;
    if (t.kind === "wet") { const k = Math.min(1, t.v * 0.8); o.scale.setScalar(o.scale.x + (t.r * (0.75 + 0.25 * k) - o.scale.x) * Math.min(1, dt * 7)); u.m.opacity = 0.62 * k; return; }
    if (t.kind !== "tap") return;
    const on = t.n > 0, r = t.r + this.k.content().cheers.main.tapRange, i = this.open[u.slot];
    u.ring.visible = u.spot.visible = u.arrow.visible = on; u.flow.visible = on && !!t.owner;
    this.lights.set(i, on ? { x: t.x * 0.9, y: 2.2, z: t.y * 0.9, color: "#ffc45a", size: 0, pool: 3.4, power: 0.5, floor: 0 } : { x: 0, y: -99, z: 0, color: "#000000", power: 0 });
    o.rotation.y = -t.a; if (!on) return;
    u.ring.scale.setScalar(r * (t.owner ? 1 : 1 + Math.sin(this.time * 4) * 0.03)); u.spot.scale.setScalar(r); u.arrow.position.y = 3.35 + Math.sin(this.time * 4.5) * 0.22; u.arrow.rotation.y = this.time * 2;
    const a = t.owner ? this.k.actor(t.owner) : undefined;
    if (!a) return;
    // From the tap over to the glass.
    const tx = t.x + Math.cos(t.a) * 1.3, ty = t.y + Math.sin(t.a) * 1.3, gx = a.x + Math.cos(a.aim) * 0.5, gy = a.y + Math.sin(a.aim) * 0.5; if ((u.next = (u.next ?? 0) - dt) < 0) { u.next = 0.04; const k = Math.random(); this.k.fx.burst(tx + (gx - tx) * k, 0.95 + Math.sin(k * Math.PI) * 0.8 + k * 0.7, ty + (gy - ty) * k, 1, k > 0.8 ? FOAM : BEER, { speed: 0.4, up: 0.4, size: 0.17, life: 0.3 }); }
    if ((u.glug = (u.glug ?? 0) - dt) < 0) { u.glug = 0.32; pubSound("pour", this.k.near(t.x, t.y) * (t.owner === this.k.me ? 0.7 : 0.2), 0.8 + (this.k.state().players.get(t.owner)?.meter ?? 0) * 0.9); }
  }

  private mug(a: Actor): Mug {
    const all = new THREE.Group(), line = turned("mugglass", LINE, 28);
    const outside = put(all, shape("mugwhole", () => { const ear = new THREE.TorusGeometry(TALL * 0.27, TALL * 0.046, 10, 24, Math.PI).rotateZ(-Math.PI / 2).rotateY(Math.PI / 2).translate(0, TALL * 0.52, -MUG * 0.86), body = line.clone().scale(MUG, TALL, MUG); for (const g of [ear, body]) for (const k of Object.keys(g.attributes)) if (k !== "position" && k !== "normal") g.deleteAttribute(k); return mergeGeometries([body, ear]); }), glass, 0, 0, 0, 1, false); outside.renderOrder = 4;
    const inside = put(all, shape("brew", () => new THREE.CylinderGeometry(0.94, 0.8, 1, 24).translate(0, 0.5, 0)), beer(), 0, 0, 0, 1), head = put(all, froth(), foam, 0, 0, 0, 1); inside.castShadow = head.castShadow = false; inside.matrixAutoUpdate = head.matrixAutoUpdate = false;
    const lid = new THREE.Group(), gm = mat("#58e0b0", { glow: 0.5 }); put(lid, puck(MUG * 1.25, 0.09, 0.02, 28), mat("#f1e3c6", { rough: 0.9 }), 0, 0, 0); put(lid, puck(MUG * 0.9, 0.03, 0.01, 28), gm, 0, 0.06, 0); lid.position.y = TALL + 0.06; all.add(lid);
    const rim = put(all, G.ring, mat("#ffe27a", { glow: 1.6 }), 0, TALL, 0, [MUG * 1.25, 0.5, MUG * 1.25], false);
    all.position.set(0.52, 0.72, 0.06); a.hero.gear.add(all);
    return { all, beer: inside, head, lid, rim, x: 0, z: 0, vx: 0, vz: 0, lx: 0, lz: 0, up: 0, last: 0, m: new THREE.Matrix4() };
  }
  override player(a: Actor, p: Player, pose: HeroPose, dt: number): void {
    const own = a.own, F = this.k.fx, C = this.k.content().cheers.main, u: Mug = (own.mug ??= this.mug(a));
    u.up = Math.max(0, u.up - dt * 1.5); pose.arms = "hold";
    // What is in it swings on a spring: it stays behind when you start, and runs on when you stop.
    const vx = p.mx + p.vx, vy = p.my + p.vy, c = Math.cos(a.aim), s = Math.sin(a.aim), ax = Math.max(-60, Math.min(60, (vx - u.lx) / Math.max(dt, 0.004))), ay = Math.max(-60, Math.min(60, (vy - u.lz) / Math.max(dt, 0.004))); u.lx = vx; u.lz = vy;
    if (dt > 1e-4) for (let left = Math.min(dt, 0.05); left > 0; left -= 0.01) { const h = Math.min(left, 0.01), fx = ax * c + ay * s, fz = -ax * s + ay * c; u.vx += (-fx * 0.55 - u.x * 170 - u.vx * 4.2) * h; u.vz += (-fz * 0.55 - u.z * 170 - u.vz * 4.2) * h; u.x += u.vx * h; u.z += u.vz * h; }
    const speed = Math.hypot(vx, vy), rough = p.hold ? 0 : Math.max(0, speed - C.calm), wob = Math.min(0.24, rough * 0.05), tilt = (v: number) => Math.max(-0.75, Math.min(0.75, v)), kx = tilt(u.x + Math.sin(this.time * 17) * wob), kz = tilt(u.z + Math.cos(this.time * 13) * wob);
    const full = Math.max(0.015, p.meter), h = full * TALL * 0.84, R = MUG * (0.84 + 0.12 * full), base = TALL * 0.09;
    // A slanted surface is a skewed cylinder.
    u.beer.visible = p.meter > 0.02; u.head.visible = u.beer.visible;
    u.beer.matrix.set(R, 0, 0, 0, kx * R * full, h, kz * R * full, base, 0, 0, R, 0, 0, 0, 0, 1); const e = R * 0.96, foamy = 0.1 + Math.min(0.09, rough * 0.02) + (p.meter > 0.97 ? 0.07 + Math.sin(this.time * 20) * 0.02 : 0);
    u.head.matrix.set(e, 0, 0, 0, kx * e, foamy, kz * e, base + h - 0.015, 0, 0, e, 0, 0, 0, 0, 1); u.beer.matrixWorldNeedsUpdate = u.head.matrixWorldNeedsUpdate = true;
    u.lid.visible = !!p.hold; u.rim.visible = p === this.target && !p.hold; if (u.rim.visible) u.rim.scale.setScalar(MUG * (1.25 + 0.08 * Math.sin(this.time * 10)));
    const lift = Math.sin(Math.min(1, u.up) * Math.PI) * 0.95; u.all.position.y = 0.72 + lift + Math.sin(this.time * a.speed * 2.4) * 0.03; u.all.rotation.z = -Math.min(0.5, lift * 0.45); if (lift > 0.1) pose.arms = "up";
    if (p.stun > 0.25) { pose.body = "fall"; pose.lean = 1.45; pose.spin = 0; a.hero.lift(0.22); u.all.rotation.z = -1.1; } else a.hero.lift(0);
    if (p.hold) pose.lean = 0.14;
    // Beer flies over the edge behind you.
    const lost = u.last - p.meter; u.last = p.meter;
    if (lost > 0 && rough > 0.3 && Math.random() < dt * 30) F.burst(a.x + c * 0.4, 1.55, a.y + s * 0.4, 1 + Math.floor(rough / 2), Math.random() < 0.35 ? FOAM : BEER, { a: a.aim + Math.PI, cone: 1.6, speed: 3, up: 4, size: 0.17, life: 0.6 });
    if (p === this.k.state().players.get(this.k.me) && p.meter > 0.97 && Math.random() < dt * 14) F.burst(a.x + c * 0.4, 1.7, a.y + s * 0.4, 1, FOAM, { speed: 1.5, up: 2.5, size: 0.2, life: 0.5 });
  }
  override plate(p: Player): string { return this.k.state().phase === "playing" && p.alive ? `${Math.round(p.meter * 100)}` : ""; }

  private showBoard(): void {
    const s = this.k.state(), p = s.players.get(this.k.me), C = this.k.content().cheers.main;
    this.board.hidden = s.phase !== "playing" || !p?.inGame;
    this.target = undefined;
    if (this.board.hidden || !p) return;
    const done = s.beat === C.toasts, last = s.beat + 1 === C.toasts, left = Math.ceil(s.clock), paid = this.toast < 1.7, hot = !paid && s.clock < 4;
    if (!p.hold && !done && p.alive && p.dashCd <= 0 && p.meter >= C.least) this.target = partner(s, p, C.reach);
    setText(this.clock, done ? "★" : String(left)); this.board.classList.toggle("hot", hot && !done);
    const say = paid ? (p.tag ? `Proost! +${p.tag}` : "Hand off next time!") : hot && p.hold ? "Hand off!" : !p.alive ? "" : last ? "Last toast: double!" : p.meter > 0.97 && [...s.things.values()].some((t) => t.owner === this.k.me && t.kind === "tap") ? "Full! Get away!" : `Toast ${Math.min(C.toasts, s.beat + 1)} of ${C.toasts}`;
    setText(this.says, say); this.board.classList.toggle("good", paid && p.tag > 0); this.board.classList.toggle("bad", (paid && !p.tag) || (hot && !!p.hold) || say.startsWith("Full"));
    if (hot && left !== this.lastTick && left > 0) sound("tick", 0.7, 1 + (4 - left) * 0.12);
    this.lastTick = left;
  }
  override update(dt: number): void {
    super.update(dt); this.toast += dt; this.showBoard();
    if (this.k.mobile) return;
    for (const f of this.firefly) { f.x += Math.sin(this.time * 0.7 + f.z) * dt * 0.7; f.y += Math.cos(this.time * 1.1 + f.x) * dt * 0.3; if (Math.random() < dt * 2.2) this.k.fx.glow(f.x, f.y, f.z, 0.5, "#e8ff8a", 0.5, 1.4); }
  }
  override event(f: Fx): boolean {
    if (f.k !== "do") return false;
    const F = this.k.fx, mine = f.id === this.k.me, near = mine ? 1 : this.k.near(f.x, f.y) * 0.6, a = f.id ? this.k.actor(f.id) : undefined, feel = (window as any).minigames?.view?.feel;
    switch (f.what) {
      case "cover": sound("lid", mine ? 0.9 : near * 0.3); break;
      case "bare": break;
      case "raise": a?.hero.act("throw"); if (a?.own.mug) a.own.mug.up = 0.75; play("throw", near * 0.5); break;
      case "empty": if (mine) sound("honk", 0.35, 1.3); break;
      case "cheers": pubSound("clink", near + 0.15, 0.9 + Math.random() * 0.2); pubSound("splash", near * 0.5); F.burst(f.x, 1.7, f.y, 18, BEER, { speed: 5, up: 5, size: 0.2 }); F.burst(f.x, 1.7, f.y, 12, FOAM, { speed: 4, up: 5, size: 0.22 }); F.star(f.x, 1.7, f.y, 2.1, "#fff0b0"); F.ring(f.x, f.y, 1.9, "#ffe27a", 0.35); feel?.hit?.(mine ? 0.09 : 0.04 * near); F.shake(mine ? 0.3 : 0.08 * near); break;
      case "blocked": sound("lid", near + 0.2, 0.7); play("smash", near * 0.7); pubSound("splash", near); F.burst(f.x, 1.5, f.y, 22, BEER, { a: f.a + Math.PI, cone: 1.6, speed: 6, up: 5, size: 0.22 }); F.star(f.x, 1.5, f.y, 1.9, "#8affd8"); feel?.hit?.(0.08 * near); if (mine) F.shake(0.3); break;
      case "miss": pubSound("splash", near * 0.7, 1.2); F.burst(f.x, 1.3, f.y, 9, BEER, { speed: 4, up: 4, size: 0.18 }); break;
      case "slip": pubSound("slip", near + 0.1); pubSound("splash", near * 0.7); F.burst(f.x, 0.5, f.y, 18, BEER, { a: f.a, cone: 2, speed: 5, up: 5, size: 0.2 }); F.burst(f.x, 1.2, f.y, 8, FOAM, { speed: 3, up: 6, size: 0.2 }); if (mine) { F.shake(0.35); navigator.vibrate?.(70); } break;
      case "foam": pubSound("splash", near, 0.8); sound("plop", near, 0.8); F.burst(f.x, 1.6, f.y, 34, FOAM, { speed: 4, up: 8, size: 0.3 }); F.smoke(f.x, 1.5, f.y, 6, "#fff6df", { speed: 2, up: 2, size: 0.7, alpha: 0.7 }); break;
      case "tap": if (f.n) { pubSound("thud", 1, 0.7); F.shake(0.4); F.smoke(f.x, 0.6, f.y, 16, "#f0dcc0", { speed: 6, up: 1.5, size: 1.1, alpha: 0.5 }); F.confetti(f.x, 2, f.y, 30, { up: 8, speed: 4 }); } F.ring(f.x, f.y, 3, "#ffd25e", 0.6); F.glow(f.x, 2, f.y, 3, "#ffd25e", 0.5); sound("ding", 0.4, f.n ? 0.7 : 1.2); break;
      case "toast": {
        this.toast = 0; pubSound("cheer", 1, f.n === this.k.content().cheers.main.toasts ? 0.9 : 1); pubSound("clink", 0.9, 0.8); F.shake(0.3); feel?.punch?.(0.35); const r = this.k.state().r;
        for (const [id, p] of this.k.state().players) { const o = this.k.actor(id); if (!o || !p.alive || !p.inGame) continue; if (o.own.mug) o.own.mug.up = 1.35; if (p.hold) continue; F.burst(o.x, 2.4, o.y, 8, FOAM, { speed: 3, up: 5, size: 0.2 }); F.burst(o.x, 2.4, o.y, 6, BEER, { speed: 3, up: 5, size: 0.17 }); }
        for (let i = 0; i < 6; i++) { const q = (i / 6) * 6.283; F.confetti(Math.cos(q) * r, 3, Math.sin(q) * r, f.n === this.k.content().cheers.main.toasts ? 26 : 9, { up: 6, speed: 3 }); }
        break;
      }
      default: return false;
    }
    return true;
  }
  override buttons(p: Player): [string, string] { return this.k.state().beat === this.k.content().cheers.main.toasts ? ["", ""] : [p.hold ? "" : "Cheers", "Cover"]; }
  override how(): [string, string] { return ["Cheers: share beer with the nearest glass", "Hold: hand on your glass"]; }
  override haunt(): [string, string, number] { return ["Boo!", "Make them spill", this.k.content().world.main.ghostRange]; }
  override ready(p: Player, b: 0 | 1): number { const C = this.k.content().cheers.main; return b ? 1 : p.meter < C.least ? 0 : 1 - p.dashCd / Math.max(0.01, C.cheersPause); }
  override textAt(x: number, y: number): [number, number, number] { return [x, 2.6, y]; }
  override score(p: Player): string { return String(Math.round(p.score)); }
  override camera(at: Place, self: Player | undefined, overview: boolean): Shot | null { const r = this.k.state().r; return stand(overview || !self ? null : at, { wide: r + 0.9, deep: r + 0.5, pitch: 0.57, z: -0.2, near: 14 }); }
  override dispose(): void { this.board.remove(); }
}
/** Only the big parts throw a shadow. Nobody sees the shadow of a hoop, and it costs as much as the hoop. */
function shade(g: THREE.Group, ...by: THREE.Material[]): THREE.Group { g.traverse((o) => { if (o instanceof THREE.Mesh) o.castShadow = by.includes(o.material as THREE.Material); }); return g; }
/** Outline of a mug: thick at the bottom. */
const LINE: [number, number][] = [[0.01, 0], [0.88, 0], [0.95, 0.03], [0.93, 0.08], [0.96, 0.5], [1, 0.97], [1.02, 1], [0.95, 1.01], [0.92, 0.95], [0.87, 0.5], [0.84, 0.1], [0.01, 0.08]];
