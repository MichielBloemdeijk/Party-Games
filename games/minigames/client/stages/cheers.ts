import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { play } from "../../../../core/client/audio.ts";
import { software, solid } from "../../../../core/client/device.ts";
import { $, el, setText } from "../../../../core/client/dom.ts";
import { buzz } from "../../../../core/client/feel.ts";
import type { Mood } from "../../../../core/client/film.ts";
import { LOOKS, Lamps, type Lamp } from "../../../../core/client/light.ts";
import { dice, flowers, grass, scatter, trees, type TreeSpot } from "../../../../core/client/nature.ts";
import { clock, patch } from "../../../../core/client/shade.ts";
import { skyline } from "../../../../core/client/sky.ts";
import type { StudioOptions } from "../../../../core/client/studio.ts";
import { bevel, puck, surface } from "../../../../core/client/surface.ts";
import { Town } from "../../../../core/client/town.ts";
import { giant, partner, sharedFill, spout, toastTime, toasting, yard } from "../../rules/cheers.ts";
import type { Fx, Player, Thing } from "../../schema.ts";
import type { HeroPose } from "../hero.ts";
import { G, drawn, dyed, mat, paint, put, still } from "../shapes.ts";
import { sound } from "../sounds.ts";
import { Stage, type Actor, type Place, type Shot } from "../stage.ts";
import { Closing, barrel, beer, brass, foam, froth, glass, pubSound, shape, stand, turned } from "./pub.ts";
import { Dizzy, Drops, Shouts, crowd, feel, smallHit, type Person } from "./tavern.ts";

const BEER = "#ffb02a", FOAM = "#fff6df", MUG = 0.41, TALL = 0.95;
/** A foaming mug on a little hanging pub sign. Stays above the queue at an open tap. */
function tapSign(): THREE.SpriteMaterial {
  const map = drawn(128, (g) => {
    g.lineJoin = "round"; g.lineWidth = 7; g.strokeStyle = "#191732"; g.fillStyle = "#ffc33b";
    g.beginPath(); g.moveTo(45, 93); g.lineTo(64, 121); g.lineTo(83, 93);
    g.arc(64, 54, 48, 1.12, 2.02, true); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = "#63351a"; g.beginPath(); g.arc(64, 54, 39, 0, 7); g.fill();
    g.strokeStyle = "#fff4ce"; g.beginPath(); g.roundRect(68, 42, 23, 24, 8); g.stroke();
    g.fillStyle = "#ffab18"; g.beginPath(); g.roundRect(41, 38, 35, 38, 5); g.fill(); g.stroke();
    g.fillStyle = "#fff4ce"; g.fillRect(49, 48, 6, 18);
    for (const [x, y, r] of [[46, 37, 10], [59, 31, 12], [72, 36, 10]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  });
  return new THREE.SpriteMaterial({ map, depthWrite: false, toneMapped: false });
}
interface Mug { all: THREE.Group; beer: THREE.Mesh; head: THREE.Mesh; lid: THREE.Group; rim: THREE.Mesh; x: number; z: number; vx: number; vz: number; lx: number; lz: number; up: number; last: number; side: number; px: number; pz: number; shown: number }

const cream = solid({ color: "#fff6e2", roughness: 0.9, emissive: "#ffe9c4", emissiveIntensity: 0.38 });
/** Only the edges of the glass and one streak of light, so that the beer stays bright. */
const shine = patch(solid({ color: "#ffffff", roughness: 0.1, transparent: true, depthWrite: false }) as THREE.MeshStandardMaterial, { key: "pubshine", head: "varying vec3 vMine;", vertex: "vMine = position;", end: "float ge = pow(1. - abs(dot(normalize(vViewPosition), normal)), 2.5), gs = smoothstep(.035, .0, abs(vMine.x + .17)) * step(0., vMine.z) * smoothstep(.1, .3, vMine.y) * smoothstep(.9, .7, vMine.y); outgoingLight = vec3(.93, .97, 1.); diffuseColor.a = ge * .55 + gs * .6;" });
/** The garden behind an old brewery, on the last warm evening of the summer. */
export class CheersStage extends Stage {
  override readonly fixed = true;
  override readonly mood: [Mood, StudioOptions] = ["dusk", { look: { key: "#ffc27e", power: 4.1, from: [-0.8, 0.62, 0.25], sky: "#a9a6ee", ground: "#7a5a58", fill: 1.02, edge: "#ffcf98", edgePower: 1.2, top: "#2c3a86", mid: "#8a6aae", horizon: "#ffb27a", haze: "#c98a96", hazeFrom: 30, hazeTo: 110 }, grade: { bloom: 0.55, glowFrom: 1.15, vignette: 0.26 } }];
  private lights!: Lamps;
  private sign = tapSign();
  private open: number[] = [];
  private own: { dispose(): void }[] = [];
  private target?: Player;
  private clock = el("b");
  private says = el("strong");
  private board = el("div", { className: "pub-board", hidden: true }, el("div", { className: "time" }, this.clock), el("div", { className: "say" }, this.says));
  private lastTick = 9;
  private many = 0;
  private shouts = new Shouts(this.k);
  private drops = new Drops();
  private dizzy = new Dizzy();
  private guests: { cheer: { value: number } }[] = [];
  private strings: { i: number; lamp: Lamp }[] = [];
  private close = 0;
  /** What happens in a toast: who was counted already, and the order. */
  private count: { id: string; n: number }[] = []; private counted = 0; private clinked = true; private best = ""; private rockets = 0;
  private firefly: THREE.Vector3[] = [];

  build(): void {
    this.own.push(this.sign, this.sign.map!); ($("hud").parentElement ?? document.body).append(this.board);
    const m = this.k.mode(), r = this.k.state().r, root = this.root, things = new THREE.Group(), rnd = dice(9), light = this.k.mobile;
    const add = (geo: THREE.BufferGeometry, mt: THREE.Material, x: number, y: number, z: number, turn = 0, to: THREE.Object3D = things) => { const o = new THREE.Mesh(geo, mt); o.position.set(x, y, z); o.rotation.y = turn; o.castShadow = o.receiveShadow = true; to.add(o); return o; };
    root.userData.free = () => this.own.forEach((o) => o.dispose());
    const cobble = surface("bricks", { color: "#a08c84", second: "#7c6a70", size: 0.7, wear: 0.9, relief: 1.2 }), stone = surface("plaster", { color: "#c9b8a4", second: "#a08c80", wear: 0.8 }), oak = surface("wood", { color: m.floorColor, size: 0.3 }), dark = surface("wood", { color: "#5a3826", size: 0.26 }), iron = mat("#2e3040", { metal: 0.5, rough: 0.5 });
    const { hx, hy } = yard(r), W = hx * 2, H = hy * 2;
    // Bricks in a terrace with a low edge of stone, and grass around it.
    const floor = new THREE.Mesh(bevel(W + 0.3, 0.3, H + 0.3, 0.02), cobble); floor.position.y = -0.15; floor.receiveShadow = true; root.add(floor); this.own.push(floor.geometry);
    for (const e of [-1, 1]) { add(bevel(W + 1.1, 0.5, 0.45, 0.06), stone, 0, -0.07 - (e > 0 ? 0.08 : 0), e * (hy + 0.33)); add(bevel(0.45, 0.5, H + 0.3, 0.06), stone, e * (hx + 0.33), -0.07, 0); }
    // Laid into it: a border, and a sun with a beer in it where everybody meets.
    { const flat = new THREE.Group(), pale = surface("plaster", { color: "#d8c4a6", second: "#b39c86", wear: 0.9 }), warm = surface("bricks", { color: "#b0785a", second: "#8a5648", size: 0.42, wear: 0.8 }), strip = (w: number, d: number, x: number, z: number, mt: THREE.Material, y = 0.006) => { add(bevel(w, 0.02, d, 0.005), mt, x, y, z, 0, flat).castShadow = false; };
      for (const e of [-1, 1]) { strip(W, 0.62, 0, e * (hy - 0.31), warm); strip(W - 1.2, 0.13, 0, e * (hy - 0.68), pale, 0.008); strip(0.62, H - 1.24, e * (hx - 0.31), 0, warm); strip(0.13, H - 1.2, e * (hx - 0.68), 0, pale, 0.008); }
      const ringOf = (a: number, b: number, mt: THREE.Material, y: number) => { const g = new THREE.RingGeometry(a, b, 72).rotateX(-Math.PI / 2), o = add(g, mt, 0, y, 0.3, 0, flat); o.castShadow = false; this.own.push(g); };
      ringOf(0.01, 2.0, warm, 0.012); ringOf(1.9, 2.06, pale, 0.016); ringOf(3.0, 3.12, pale, 0.012); for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.2832, o = add(bevel(0.94, 0.02, 0.12, 0.005), pale, Math.cos(a) * 2.53, 0.007, 0.3 + Math.sin(a) * 2.53, -a, flat); o.castShadow = false; }
      root.add(still(flat));
      const sun = drawn(512, (c, q) => { const h = q / 2; c.clearRect(0, 0, q, q); for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.2832; c.fillStyle = i % 2 ? "#e3b04c" : "#f3e2bf"; c.beginPath(); c.moveTo(h + Math.cos(a) * h * 0.96, h + Math.sin(a) * h * 0.96); c.lineTo(h + Math.cos(a - 0.17) * h * 0.5, h + Math.sin(a - 0.17) * h * 0.5); c.lineTo(h + Math.cos(a + 0.17) * h * 0.5, h + Math.sin(a + 0.17) * h * 0.5); c.fill(); } c.fillStyle = "#f3e2bf"; c.beginPath(); c.arc(h, h, h * 0.5, 0, 7); c.fill(); c.fillStyle = "#8a4a34"; c.beginPath(); c.arc(h, h, h * 0.44, 0, 7); c.fill(); c.fillStyle = "#e3b04c"; c.beginPath(); c.roundRect(h - h * 0.2, h - h * 0.16, h * 0.32, h * 0.42, h * 0.05); c.fill(); c.lineWidth = h * 0.06; c.strokeStyle = "#e3b04c"; c.beginPath(); c.arc(h + h * 0.14, h + h * 0.05, h * 0.12, -1.4, 1.4); c.stroke(); c.fillStyle = "#fff4dc"; for (const [x, y, k] of [[-0.16, -0.17, 0.1], [-0.03, -0.22, 0.12], [0.1, -0.17, 0.1]]) { c.beginPath(); c.arc(h + x * h, h + y * h, k * h, 0, 7); c.fill(); }
        // Worn by all those feet.
        c.globalCompositeOperation = "destination-out"; for (let i = 0; i < 500; i++) { c.globalAlpha = 0.25 + rnd() * 0.4; c.fillRect(rnd() * q, rnd() * q, 1 + rnd() * 5, 1 + rnd() * 5); } c.globalAlpha = 1; c.globalCompositeOperation = "source-over"; }), sm = solid({ map: sun, transparent: true, roughness: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), so = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 3.5).rotateX(-Math.PI / 2), sm); so.position.set(0, 0.024, 0.3); so.receiveShadow = true; so.renderOrder = 1; root.add(so); this.own.push(sun, sm, so.geometry); }
    // Leaves on the bricks.
    const leaf = new THREE.InstancedMesh(new THREE.CircleGeometry(0.13, 5).rotateX(-Math.PI / 2), mat("#d98a35", { rough: 0.9, side: THREE.DoubleSide }), light ? 60 : 170), o3 = new THREE.Object3D(), tint = new THREE.Color(); for (let i = 0; i < leaf.count; i++) { const e = rnd(), x = e < 0.5 ? (rnd() - 0.5) * (W + 6) : (e < 0.75 ? -1 : 1) * (hx - rnd() ** 2 * 2.4), z = e < 0.5 ? (e < 0.25 ? -1 : 1) * (hy - rnd() ** 2 * 1.7) : (rnd() - 0.5) * (H + 3); o3.position.set(x, 0.03, z); o3.rotation.set((rnd() - 0.5) * 0.5, rnd() * 6, (rnd() - 0.5) * 0.5); o3.scale.set(0.6 + rnd() * 0.8, 1, 0.5 + rnd() * 0.5); o3.updateMatrix(); leaf.setMatrixAt(i, o3.matrix); leaf.setColorAt(i, tint.set(["#e8a03c", "#c9612c", "#b98a3a", "#8a9a44"][i % 4])); } leaf.receiveShadow = true; leaf.userData.free = () => { leaf.geometry.dispose(); leaf.dispose(); }; root.add(leaf);

    const out = (x: number, z: number) => Math.max(Math.abs(x) - hx, Math.abs(z) - hy);
    const lawn = new THREE.Mesh(shape("lawn", () => new THREE.PlaneGeometry(110, 90).rotateX(-Math.PI / 2)), surface("grass", { color: "#6f9a4e", second: "#4f7d44" })); lawn.position.set(0, -0.08, -14); lawn.receiveShadow = true; root.add(lawn);
    root.add(grass(scatter(light ? 1300 : 4200, -hx - 9, -hy - 7, hx + 9, hy + 5, (x, z) => out(x, z) > 0.75 ? 1 : 0, 4), { color: "#4f7d44", tip: "#b9cf6a", high: 0.34 }), flowers(scatter(130, -hx - 5, -hy - 3, hx + 5, hy + 4, (x, z) => { const d = out(x, z); return d > 0.85 && d < 2.6 ? 1 : 0; }, 8)));

    // Long tables with benches, left and right, with what people left on them.
    const checks = drawn(256, (c, s) => { c.fillStyle = "#f6ead2"; c.fillRect(0, 0, s, s); const q = s / 8; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { c.fillStyle = i % 2 && j % 2 ? "#c23a2c" : "#e58a74"; if (i % 2 || j % 2) c.fillRect(i * q, j * q, q, q); } }), cloth = solid({ map: checks, roughness: 0.9 }), people: Person[] = [], shirts = ["#d8503e", "#3f8a7a", "#e0a53c", "#5a6fb8", "#b85a8a", "#7a9a4a", "#e8e0d0"]; this.own.push(checks, cloth);
    const long = (x: number, z: number, turn: number) => {
      const t = new THREE.Group(); t.position.set(x, 0, z); t.rotation.y = turn; things.add(t);
      add(bevel(3.6, 0.12, 1.15, 0.03), oak, 0, 0.92, 0, 0, t); add(shape("runner", () => new THREE.PlaneGeometry(1.5, 1.17).rotateX(-Math.PI / 2)), cloth, 0, 0.985, 0, 0, t).castShadow = false; for (const s of [-1, 1]) { add(bevel(0.12, 0.9, 0.95, 0.03), dark, s * 1.4, 0.45, 0, 0, t); add(bevel(3.6, 0.1, 0.42, 0.03), oak, 0, 0.5, s * 1.05, 0, t); for (const q of [-1.3, 1.3]) add(bevel(0.1, 0.48, 0.34, 0.02), dark, q, 0.24, s * 1.05, 0, t); }
      for (let i = 0; i < 3; i++) this.little(t, -1.2 + i * 0.95 + rnd() * 0.3, 0.98, (rnd() - 0.5) * 0.7, 0.3 + rnd() * 0.6);
      add(puck(0.09, 0.22, 0.02, 12), mat("#ffdf9a", { glow: 1.6 }), 0.1, 1.1, 0.1, 0, t);
      // Guests on both benches, turned to the table.
      for (const e of [-1, 1]) for (const q of [-1.05, 0.05, 1.1]) { if (rnd() < 0.18) continue; const c = Math.cos(turn), s = Math.sin(turn), lx = q + rnd() * 0.2, lz = e * 1.08; people.push({ x: x + lx * c + lz * s, y: 0, z: z - lx * s + lz * c, turn: turn + (e > 0 ? Math.PI : 0) + (rnd() - 0.5) * 0.7, shirt: shirts[people.length % 7], pose: "sit", has: "beer", size: 1.08, cut: Math.floor(rnd() * 6) }); }
    };
    long(-hx - 2.9, -hy - 2.3, 0.3); long(hx + 2.9, -hy - 2.4, -0.28); long(-hx - 3.6, hy * 0.62, 1.4); long(hx + 3.7, hy * 0.72, 1.76);
    for (const [x, z, turn, has, pose] of [[-3.3, -hy - 5, 0.3, "beer", "stand"], [3.4, -hy - 4.9, -0.4, "beer", "stand"], [4.6, -hy - 5.4, -0.9, "", "stand"], [-hx - 1.4, -hy * 0.95, 0.9, "beer", "dance"], [hx + 1.5, -hy * 0.9, -0.9, "beer", "dance"]] as [number, number, number, Person["has"], Person["pose"]][]) people.push({ x, y: 0, z, turn, has, pose, shirt: shirts[people.length % 7], size: 1.1 });
    const seen = crowd(people, light); root.add(seen.mesh); this.guests.push(seen); root.add(this.drops.mesh, this.dizzy.mesh);
    // The giant. It waits for the last toast.
    { const t = giant(r), k = t.r / 0.95, b = new THREE.Group(); b.position.set(t.x, 0, t.y); b.rotation.y = -t.a; b.scale.setScalar(k); things.add(b); cask(b, surface("wood", { color: "#b5763f", size: 0.24, own: true }), iron); }

    // The brewery: brick, tall windows with light, copper kettles behind them, and a gate.
    const Z = -hy - 13; add(bevel(34, 12, 4, 0.1), surface("bricks", { color: "#9a5140", second: "#7a3e38", size: 0.6 }), -3, 6, Z); add(bevel(35, 0.6, 4.8, 0.1), stone, -3, 12, Z); add(bevel(35, 0.4, 4.4, 0.1), stone, -3, 0.7, Z);
    const pane = mat("#ffb04a", { glow: 1.1 }); for (let i = 0; i < 6; i++) { const x = -17 + i * 5.6; add(bevel(3, 6.4, 0.3, 0.08), stone, x, 3.7, Z + 2); const arch = add(puck(1.5, 0.3, 0.06, 28), stone, x, 6.9, Z + 2); arch.rotation.x = Math.PI / 2; add(bevel(2.4, 5.8, 0.3, 0.05), pane, x, 3.7, Z + 2.08); const p2 = add(puck(1.2, 0.3, 0.05, 28), pane, x, 6.7, Z + 2.08); p2.rotation.x = Math.PI / 2; for (const q of [-0.6, 0, 0.6]) add(bevel(0.1, 7, 0.1, 0.02), iron, x + q, 4.1, Z + 2.3); for (let q = 0; q < 4; q++) add(bevel(2.4, 0.1, 0.1, 0.02), iron, x, 1.9 + q * 1.5, Z + 2.3); }
    for (const x of [-19.5, 13.8]) { add(bevel(2.2, 17, 2.2, 0.1), surface("bricks", { color: "#8a4638", size: 0.6 }), x, 8.5, Z - 1); add(bevel(2.7, 0.5, 2.7, 0.1), stone, x, 17, Z - 1); }
    { const name = drawn(1024, (g, s) => { g.clearRect(0, 0, s, s); g.fillStyle = "#fff0cf"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `900 ${s * 0.15}px Georgia, serif`; g.fillText("BROUWERIJ", s / 2, s * 0.42); g.font = `900 ${s * 0.1}px Georgia, serif`; g.fillText("DE VOLLE BUIK", s / 2, s * 0.57); }), mt = new THREE.MeshBasicMaterial({ map: name, transparent: true, depthWrite: false, color: "#ffe0a8" }), o = new THREE.Mesh(new THREE.PlaneGeometry(13, 13), mt); o.position.set(-3, 10.7, Z + 2.2); root.add(o); this.own.push(name, mt, o.geometry); }
    const town = new Town({ street: -0.2, lit: 0.5, haze: "#c98a96", seed: 5 }); for (let i = 0; i < 9; i++) { const x = -52 + i * 13 + rnd() * 3; if (Math.abs(x + 3) < 17) continue; town.house({ x, z: Z - 6 - rnd() * 8, w: 9, d: 8, top: 6 + rnd() * 5, roof: "gable" }); } root.add(town.mesh(), skyline("city", { ...LOOKS.dusk, haze: "#c98a96" }, { near: 70, far: 120, layers: 2, high: 7, foot: -2 }));
    // Old trees around it, that hold the lamps.
    const wood: TreeSpot[] = [[-hx - 5.6, -hy - 4.4, 1.5], [hx + 5.8, -hy - 4.8, 1.6], [-hx - 7.6, 1.5, 1.35], [hx + 7.8, 0.6, 1.3], [-hx * 0.62, -hy - 8, 1.1], [hx * 0.66, -hy - 8.4, 1.15], [-hx - 12, -9, 1.6], [hx + 12.5, -10, 1.7]].map(([x, z, size]) => ({ x, z, size })); root.add(trees("round", wood, { dark: "#35603e", light: "#b9b24e", bark: "#5a4038", dots: "#ffcf6a" }, light ? 0.45 : 1, 3));
    root.add(trees("hedge", Array.from({ length: 11 }, (_, i) => { const a = Math.PI * 0.06 + (i / 10) * Math.PI * 0.88; return { x: Math.cos(a) * (hx + 7.6), z: Math.sin(a) * (hy + 5), size: 0.95, turn: -a + Math.PI / 2 }; }).filter((s) => Math.abs(s.x) > hx * 1.05), { dark: "#2f5a3a", light: "#6f9a4a" }, light ? 0.4 : 0.8, 6));

    // Coloured lamps from tree to tree, over the far half.
    const L = (this.lights = new Lamps(64)); root.add(L.obj); this.own.push(L);
    const poles = 6, bulb = shape("gardenbulb", () => new THREE.SphereGeometry(0.13, 10, 8)), cols = ["#ffcf7a", "#ff7f5e", "#8fe08a", "#7fc4ff", "#ffcf7a", "#ff9fd0"]; let prev: THREE.Vector3 | null = null, n = 0;
    for (let i = 0; i < poles; i++) { const p = [[-hx - 1.1, 4.3, hy * 0.62], [-hx - 1.1, 4.6, -hy - 0.9], [-hx * 0.2 - 1.1, 5.3, -hy - 1.6], [hx * 0.2 + 1.1, 5.3, -hy - 1.6], [hx + 1.1, 4.6, -hy - 0.9], [hx + 1.1, 4.3, hy * 0.62]].map(([x, y, z]) => new THREE.Vector3(x, y, z))[i]; add(puck(0.07, p.y, 0.02, 10), dark, p.x, p.y / 2, p.z); add(G.ball, brass, p.x, p.y + 0.05, p.z).scale.setScalar(0.13);
      if (prev) { const pts: THREE.Vector3[] = []; for (let k = 0; k <= 14; k++) { const t = k / 14, q = prev.clone().lerp(p, t); q.y -= Math.sin(t * Math.PI) * 0.95; pts.push(q); if (k % 2) { const c = cols[n++ % 6]; const o = add(bulb, mat(c, { glow: 2.4 }), q.x, q.y - 0.17, q.z); o.castShadow = false; if (k % 4 === 1) { const lamp = { x: q.x * 0.97, y: q.y - 0.17, z: q.z * 0.97, color: c, size: 1.15, pool: 3, power: 0.3, floor: 0 }; this.strings.push({ i: L.add(lamp), lamp }); } } } const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.02, 5); add(g, iron, 0, 0, 0).castShadow = false; this.own.push(g); }
      prev = p; }
    for (const [x, z] of [[-hx - 2.9, -hy - 2.3], [hx + 2.9, -hy - 2.4], [-hx - 3.6, hy * 0.62], [hx + 3.7, hy * 0.72]]) L.add({ x, y: 1.3, z, color: "#ffb45a", size: 1.4, pool: 2.6, power: 0.7, floor: 0, flicker: 0.25 });
    for (let i = 0; i < 6; i++) L.add({ x: -17 + i * 5.6, y: 5.5, z: Z + 3.5, color: "#ffab4e", size: 4.5, pool: 4.5, power: 0.55, floor: 0 });
    for (let i = 0; i < 7; i++) this.open.push(L.add({ x: 0, y: -99, z: 0, color: "#ffc45a", power: 0 }));
    L.add({ x: 0, y: -99, z: 0, color: "#ffbf7a", size: 0, pool: r * 1.2, power: 0.12, floor: 0.02 });
    for (let i = 0; i < 9; i++) this.firefly.push(new THREE.Vector3((rnd() - 0.5) * hx * 3, 1 + rnd() * 2, -hy - 2 - rnd() * 5));

    // Half barrels with flowers around the front, and crates.
    for (let i = 0; i < 9; i++) { if (i === 4) continue; const a = 0, x = (i / 8 - 0.5) * (W + 2.2), z = hy + 1.05 + (i % 2) * 0.12; if (i % 4 === 2) { add(bevel(0.5, 0.12, 0.5, 0.03), iron, x, 0.06, z, a); add(bevel(0.36, 0.55, 0.36, 0.05), mat("#ffb84a", { glow: 1.3 }), x, 0.38, z, a); add(puck(0.36, 0.2, 0.05, 4, 0.12), iron, x, 0.74, z, a + 0.785); add(G.ball, brass, x, 0.9, z).scale.setScalar(0.07); L.add({ x, y: 0.5, z, color: "#ffb45a", size: 1.1, pool: 2.4, power: 0.6, floor: 0, flicker: 0.2 }); continue; } add(turned("halftub", [[0.01, 0], [0.42, 0], [0.55, 0.5], [0.48, 0.5], [0.46, 0.42], [0.01, 0.42]], 20), oak, x, 0, z); add(puck(0.51, 0.07, 0.02, 24), iron, x, 0.3, z); for (let q = 0; q < 11; q++) { const e = q * 2.4, w = 0.11 + (q % 4) * 0.1; add(G.low, mat(["#ff6f7a", "#ffd25e", "#fff1e0", "#c98af0"][(q + i) % 4], { rough: 0.8 }), x + Math.cos(e) * w, 0.62 + rnd() * 0.16, z + Math.sin(e) * w).scale.setScalar(0.11 + rnd() * 0.04); if (q < 7) { const o = add(G.low, mat(q % 2 ? "#4f8a4a" : "#6fa552", { rough: 0.9 }), x + Math.cos(e + 1) * w * 1.2, 0.5, z + Math.sin(e + 1) * w * 1.2); o.scale.set(0.2, 0.13, 0.2); } } }
    // More barrels in a pile, for when these are empty.
    for (const [x, z, y, s, t] of [[-hx * 0.98, -hy - 3.6, 0.8, 0.8, 1.2], [-hx * 0.98 + 1.7, -hy - 3.9, 0.8, 0.8, 1.2], [-hx * 0.98 + 0.85, -hy - 3.75, 2.15, 0.8, 1.2], [hx * 0.98, -hy - 3.9, 0.85, 0.85, 1.9]]) { const b = barrel(things, surface("wood", { color: "#8a5a36", size: 0.24, own: true }), iron); b.position.set(x, y, z); b.rotation.y = t; b.scale.setScalar(s); }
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
      const top = surface("wood", { color: "#c98f56", size: 0.24, own: true }); put(g, puck(t.r, 0.1, 0.03, 40), top, 0, 1.03, 0); put(g, puck(t.r * 0.62, 0.02, 0.005, 32), mat(t.a % 2 ? "#3f7a8a" : "#c8463a", { rough: 0.9 }), 0, 1.09, 0);
      put(g, puck(0.075, 0.24, 0.02, 12), mat("#fff1cf", { glow: 0.5 }), 0.1, 1.2, -0.1); put(g, G.ball, mat("#ffb347", { glow: 3 }), 0.1, 1.37, -0.1, [0.045, 0.09, 0.045], false); this.little(g, -0.32, 1.09, 0.2, 0.25); if (t.a % 2) this.little(g, 0.36, 1.09, 0.3, 0.7);
      return shade(still(g), oak, top);
    }
    if (t.kind === "wet") {
      const m = solid({ color: "#e8a02c", roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.6, depthWrite: false }), rim = paint("#fff3d2", 0.65), k = Math.floor(t.a * 40) % 4;
      const blob = put(g, shape(`puddle${k}`, () => { const s = new THREE.Shape(); for (let i = 0; i <= 40; i++) { const a = (i / 40) * 6.2832, q = 1 + 0.13 * Math.sin(a * 3 + k) + 0.09 * Math.sin(a * 5 + k * 2.3); if (i) s.lineTo(Math.cos(a) * q, Math.sin(a) * q); else s.moveTo(q * Math.cos(a), Math.sin(a) * q); } return new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2); }), m, 0, 0.025, 0, 1, false); blob.renderOrder = 2;
      const f = new THREE.InstancedMesh(shape("bubble", () => new THREE.SphereGeometry(1, 10, 6)), foam, 9), o = new THREE.Object3D(); for (let i = 0; i < 9; i++) { const a = i * 0.62 + k * 1.7, q = 0.74 + (i % 3) * 0.07, z = 0.035 + ((i * 7) % 5) * 0.018; o.position.set(Math.cos(a) * q, 0.03, Math.sin(a) * q); o.scale.set(z, z * 0.6, z); o.updateMatrix(); f.setMatrixAt(i, o.matrix); } f.receiveShadow = true; g.add(f); g.scale.setScalar(0.01); g.userData = { m, free: () => { m.dispose(); rim.dispose(); f.dispose(); } };
      return g;
    }
    if (t.kind !== "tap") return null;
    // A big barrel on a cradle, with its tap towards the yard. The one in front lies low, so that you can look over it, and the giant is there already.
    const k = t.r / 0.95, b = new THREE.Group(), end = { value: new THREE.Vector3(1.5, 0.8, 0) }; g.add(b); b.scale.setScalar(k);
    if (t.target !== "last") { cask(b, oak, iron, t.r < 0.8); shade(still(b), oak); }
    const low = t.r < 0.8, from = new THREE.Vector3(1.3 * k, (low ? 0.95 : 1.24) * k, 0);
    const ring = new THREE.Mesh(G.flat, paint("#ffd25e", 0.9)), spot = new THREE.Mesh(G.spot, paint("#ffbf4a", 0.3)), knob = put(g, G.ball, mat("#ffcf4a", { glow: 1.7 }), from.x - 0.1 * k, from.y + 0.62 * k, 0, 0.13 * k, false);
    // The beer bends from the tap into the glass of whoever stands there.
    const fm = patch(solid({ color: "#ffb52e", roughness: 0.15, emissive: "#c86a08", emissiveIntensity: 0.7 }) as THREE.MeshStandardMaterial, { key: "pubflow", uniforms: { time: clock, start: { value: from }, end }, attributes: "uniform float time; uniform vec3 start, end;", move: "float ft = 1. - position.y; vec3 fp = mix(start, end, ft); fp.y += ft * (1. - ft) * .9; transformed = fp + vec3(position.x, 0., position.z) * (1. + .22 * sin(ft * 16. - time * 26.)) * (1. - ft * .35);" });
    const flow = new THREE.Mesh(shape("flow", () => new THREE.CylinderGeometry(0.085, 0.085, 1, 10, 14, true).translate(0, 0.5, 0)), fm); flow.frustumCulled = false; g.add(flow);
    ring.position.y = 0.05; spot.position.y = 0.04; ring.renderOrder = spot.renderOrder = 2; g.add(ring, spot);
    const sign = new THREE.Sprite(this.sign); g.add(sign);
    g.userData = { ring, spot, flow, knob, end, sign, slot: this.many++ % 7, pop: 0, free: () => { b.userData.free?.(); fm.dispose(); ring.material.dispose(); spot.material.dispose(); } };
    return g;
  }
  override moveThing(t: Thing, o: THREE.Object3D, dt: number): void {
    const u = o.userData;
    if (t.kind === "wet") { const k = Math.min(1, t.v * 0.8); o.scale.setScalar(o.scale.x + (t.r * (0.75 + 0.25 * k) - o.scale.x) * Math.min(1, dt * 7)); u.m.opacity = 0.62 * k; return; }
    if (t.kind !== "tap") return;
    const on = t.n > 0 && !toasting(this.k.state()), at = spout(t), r = at.r * this.k.content().cheers.main.tapRange, i = this.open[u.slot], d = Math.hypot(at.x - t.x, at.y - t.y);
    u.sign.visible = u.ring.visible = u.spot.visible = u.knob.visible = on; u.flow.visible = on && !!t.owner;
    this.lights.set(i, on ? { x: at.x, y: 1.6, z: at.y, color: "#ffc45a", size: 0, pool: 3.2 * at.r, power: 0.75, floor: 0 } : { x: 0, y: -99, z: 0, color: "#000000", power: 0 });
    o.rotation.y = -t.a; u.pop = on ? Math.min(1, u.pop + dt * 3) : 0; if (!on) return;
    const beat = t.owner ? 1 : 1 + Math.sin(this.time * 5) * 0.045, k = (u.pop < 1 ? 1 + Math.sin(u.pop * Math.PI) * 0.35 : 1) * beat;
    const mine = t.owner === this.k.me, big = t.target === "last";
    u.ring.material.color.set(mine ? "#70ffbd" : "#ffd25e");
    u.spot.material.color.set(mine ? "#49edaa" : "#ffbf4a");
    // Mount the final sign on the barrel face, below the countdown.
    u.sign.position.set(big ? d : t.r < 0.8 ? -0.3 : t.r * 0.85, (t.r < 0.8 ? 1.25 : 2.9) + Math.sin(this.time * 4 + u.slot) * 0.08, 0);
    u.sign.scale.setScalar(k * (big ? 1.18 : 1.04));
    u.ring.position.x = u.spot.position.x = d; u.ring.scale.setScalar(r * k); u.spot.scale.setScalar(r * k); u.knob.scale.setScalar(0.13 * (t.r / 0.95) * (1 + Math.sin(this.time * 7) * 0.18));
    const a = t.owner ? this.k.actor(t.owner) : undefined, m = a?.own.mug as Mug | undefined;
    if (!a || !m) return;
    const w = m.all.position, dx = w.x - t.x, dz = w.z - t.y, c = Math.cos(t.a), s = Math.sin(t.a); u.end.value.set(dx * c + dz * s, w.y + TALL * 0.8, -dx * s + dz * c);
    if ((u.next = (u.next ?? 0) - dt) < 0) { u.next = 0.09; this.drops.splash(w.x, w.y + TALL, w.z, 1, FOAM, { speed: 1.2, up: 1.8, size: 0.06 }); }
    if ((u.glug = (u.glug ?? 0) - dt) < 0) { u.glug = 0.32; pubSound("pour", this.k.near(t.x, t.y) * (t.owner === this.k.me ? 0.7 : 0.2), 0.8 + (this.k.state().players.get(t.owner)?.meter ?? 0) * 0.9); }
  }

  private mug(): Mug {
    // The front is open: you look at the pale inside of the back, and at the beer. Glass you cannot see is no use to anybody.
    const all = new THREE.Group(), T = TALL, shell = put(all, shape("mugshell", () => {
      const tint = (g: THREE.BufferGeometry, c: string) => { const f = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(f.attributes)) if (k !== "position" && k !== "normal") f.deleteAttribute(k); return dyed(f, c); }, ring = (r: number, q: number, y: number) => new THREE.TorusGeometry(r, q, 8, 32).rotateX(Math.PI / 2).translate(0, y, 0);
      const back = new THREE.LatheGeometry([[MUG * 1.0, T], [MUG * 0.93, T * 0.5], [MUG * 0.9, 0.05]].map(([x, y]) => new THREE.Vector2(x, y)), 32), list = [tint(back, "#b9cbe0"), tint(ring(MUG, 0.035, T), "#f4fbff"), tint(new THREE.CylinderGeometry(MUG * 0.94, MUG * 0.98, 0.12, 32).translate(0, 0.06, 0), "#8fb2c8"), tint(ring(MUG * 0.93, 0.03, 0.14), "#dff0fa")];
      list.push(tint(new THREE.TorusGeometry(T * 0.27, 0.062, 10, 24, Math.PI).rotateZ(-Math.PI / 2).translate(MUG * 0.92, T * 0.52, 0), "#9cc0d6")); return mergeGeometries(list);
    }), solid({ vertexColors: true, roughness: 0.18, emissive: "#8fb0c4", emissiveIntensity: 0.12 }), 0, 0, 0, 1);
    const front = put(all, shape("mugfront", () => new THREE.CylinderGeometry(MUG * 1.02, MUG * 0.95, T * 0.94, 32, 1, true).translate(0, T * 0.5, 0)), shine, 0, 0, 0, 1, false); front.renderOrder = 4; front.visible = !software;
    const inside = put(all, shape("brew", () => new THREE.CylinderGeometry(0.97, 0.9, 1, 28).translate(0, 0.5, 0)), beer("#ffae22", "#d9700c"), 0, 0, 0, 1), head = put(all, froth(), cream, 0, 0, 0, 1); inside.castShadow = head.castShadow = false; inside.matrixAutoUpdate = head.matrixAutoUpdate = false;
    const lid = new THREE.Group(), gm = mat("#58e0b0", { glow: 0.5 }); put(lid, puck(MUG * 1.18, 0.1, 0.03, 28), mat("#f1e3c6", { rough: 0.9 }), 0, 0, 0); put(lid, puck(MUG * 0.86, 0.05, 0.02, 28), gm, 0, 0.06, 0); put(lid, G.ball, gm, 0, 0.14, 0, 0.09); lid.position.y = TALL + 0.05; all.add(lid);
    const rim = put(all, G.ring, mat("#ffe27a", { glow: 1.6 }), 0, TALL, 0, [MUG * 1.25, 0.5, MUG * 1.25], false);
    this.root.add(all); this.mugs.push(shell);
    return { all, beer: inside, head, lid, rim, x: 0, z: 0, vx: 0, vz: 0, lx: 0, lz: 0, up: 0, last: 0, side: 1, px: 0.9, pz: 0.2, shown: 0 };
  }
  private mugs: THREE.Mesh[] = [];
  /** Seconds since the bell of this toast, or -1. */
  private get into(): number { const s = this.k.state(), C = this.k.content().cheers.main; return s.clock < 0 && s.phase === "playing" ? toastTime(C, s.beat) + s.clock : -1; }
  private get last(): boolean { return this.k.state().beat >= this.k.content().cheers.main.toasts; }
  /** When all the glasses touch. */
  private get clinkAt(): number { return this.last ? 1.25 : 0.92; }
  override player(a: Actor, p: Player, pose: HeroPose, dt: number): void {
    const own = a.own, C = this.k.content().cheers.main, u: Mug = (own.mug ??= this.mug()), mine = a.id === this.k.me, t = this.into, o = a.hero.obj.position;
    u.all.visible = true; u.up = Math.max(0, u.up - dt * 1.5); pose.arms = "hold";
    // What is in it swings on a spring: it stays behind when you start, and runs on when you stop.
    const vx = p.mx + p.vx, vy = p.my + p.vy, ax = Math.max(-60, Math.min(60, (vx - u.lx) / Math.max(dt, 0.004))), ay = Math.max(-60, Math.min(60, (vy - u.lz) / Math.max(dt, 0.004))); u.lx = vx; u.lz = vy;
    if (dt > 1e-4) for (let left = Math.min(dt, 0.05); left > 0; left -= 0.01) { const h = Math.min(left, 0.01); u.vx += (-ax * 0.6 - u.x * 150 - u.vx * 3.6) * h; u.vz += (-ay * 0.6 - u.z * 150 - u.vz * 3.6) * h; u.x += u.vx * h; u.z += u.vz * h; }
    const speed = Math.hypot(vx, vy), rough = p.hold || t >= 0 ? 0 : Math.max(0, speed - C.calm), wob = Math.min(0.3, rough * 0.07), tilt = (v: number) => Math.max(-0.7, Math.min(0.7, v)), kx = tilt(u.x + Math.sin(this.time * 17) * wob), kz = tilt(u.z + Math.cos(this.time * 13) * wob);
    // Beside the body, on the side they walk to, and always a little to the front: you never lose sight of a glass.
    const c = Math.cos(a.aim); if (Math.abs(c) > 0.3) u.side = Math.sign(c); if (t >= 0) u.side = o.x > 0.2 ? -1 : 1;
    const ease = 1 - Math.exp(-dt * 11), tx = u.side * 0.86; u.px += (tx - u.px) * ease; u.pz += (0.18 + 0.5 * (1 - Math.min(1, Math.abs(u.px) / 0.86)) - u.pz) * ease;
    let lift = Math.sin(Math.min(1, u.up) * Math.PI) * 0.8, x = o.x + u.px, z = o.z + u.pz, y = o.y + 0.5 + Math.sin(this.time * Math.min(6, a.speed) * 2.6) * 0.045 * Math.min(1, a.speed), lean = -kx * 0.35, tip = kz * 0.3, shown = p.meter;
    if (t >= 0) {
      const k = this.clinkAt, dip = Math.max(0, 1 - Math.abs(t - (k - 0.32)) / 0.2), up = smooth((t - k + 0.16) / 0.14) * (1 - smooth((t - k - 0.1) / 0.22)), drink = smooth((t - k - 0.35) / 0.2), i = this.count.findIndex((e) => e.id === a.id), told = i >= 0 && i < this.counted, none = !p.tag, best = a.id === this.best;
      if (none && t > 0.4) { pose.arms = "hold"; pose.lean = 0.24; y -= 0.15; }
      else {
        // Everybody leans back, and then all the glasses go to the middle.
        pose.lean = dip * -0.3 + up * 0.32; if (t > k - 0.5) pose.arms = "up"; y += -dip * 0.25 + up * 1.35; x += (0 - x) * up * 0.45; z += (0.7 - z) * up * 0.45;
        if (drink > 0 && !told) { y += 0.5 * drink; x += -u.px * 0.45 * drink; z += 0.25 * drink; lean += u.side * 0.55 * drink; }
        if (told && best && this.counted >= this.count.length) { pose.body = "cheer"; pose.arms = "up"; y += 0.95 + Math.abs(Math.sin(this.time * 9)) * 0.3; a.hero.lift(Math.abs(Math.sin(this.time * 9)) * 0.35); }
        else if (told) y += 0.2;
      }
      u.up = 0;
    }
    if (lift > 0.1) pose.arms = "up"; y += lift;
    if (p.stun > 0.25 && t < 0) { pose.body = "fall"; pose.lean = 1.45; pose.spin = 0; a.hero.lift(0.22); y = o.y + 0.3; lean = -u.side * 1.2; this.dizzy.add(o.x, o.y + 1.15, o.z, this.time); } else if (!(t >= 0 && pose.body === "cheer")) a.hero.lift(0);
    if (p.hold && t < 0) pose.lean = 0.14;
    (own.tip ??= new THREE.Vector3()).set(x, y + TALL + 0.1, z); if (t < 0) own.tip = null;
    u.all.position.set(x, y, z); u.all.rotation.set(tip, 0, lean);
    // A slanted surface is a skewed cylinder.
    u.shown += (shown - u.shown) * Math.min(1, dt * (shown > u.shown ? 9 : 14)); const full = Math.max(0.015, Math.pow(Math.min(1, u.shown), 0.8)), h = full * TALL * 0.8, R = MUG * (0.91 + 0.06 * full), base = 0.1;
    u.beer.visible = u.head.visible = u.shown > 0.02;
    u.beer.matrix.set(R, 0, 0, 0, kx * R * full * 0.9, h, kz * R * full * 0.9, base, 0, 0, R, 0, 0, 0, 0, 1); const e = R * 1.0, foamy = 0.17 + Math.min(0.1, rough * 0.025) + (p.meter > 0.97 ? 0.1 + Math.sin(this.time * 20) * 0.03 : 0);
    u.head.matrix.set(e, 0, 0, 0, kx * e * 0.9, foamy, kz * e * 0.9, base + h - 0.03, 0, 0, e, 0, 0, 0, 0, 1); u.beer.matrixWorldNeedsUpdate = u.head.matrixWorldNeedsUpdate = true;
    u.lid.visible = !!p.hold; u.rim.visible = p === this.target && !p.hold; if (u.rim.visible) u.rim.scale.setScalar(MUG * (1.25 + 0.08 * Math.sin(this.time * 10)));
    // It goes over the edge at the side it swings to, and you see every drop.
    const lost = u.last - p.meter; u.last = p.meter; const d = Math.hypot(kx, kz);
    if (lost > 0 && rough > 0.2 && t < 0 && (own.spill = (own.spill ?? 0) - dt) < 0) { own.spill = 0.07; const g = d > 0.08 ? Math.atan2(kz, kx) : a.aim + Math.PI; this.drops.splash(x + Math.cos(g) * MUG, y + base + h + 0.1, z + Math.sin(g) * MUG, 1 + Math.floor(rough), Math.random() < 0.3 ? FOAM : BEER, { a: g, cone: 1.4, speed: 2.2, up: 2.6, size: 0.1 }); }
    if (mine && p.meter > 0.97 && t < 0 && Math.random() < dt * 14) this.drops.splash(x, y + TALL + 0.1, z, 1, FOAM, { speed: 1.4, up: 2.4, size: 0.09 });
  }
  override away(a: Actor): void { if (a.own.mug) a.own.mug.all.visible = false; }
  /** Only your own number, and that of the leader. */
  override plate(p: Player): string { const s = this.k.state(); return s.phase === "playing" && p.alive && s.clock > 0 && (p === s.players.get(this.k.me) || p === s.players.get(this.shouts.first)) ? `${Math.round(p.meter * 100)}%` : ""; }

  private showBoard(): void {
    const s = this.k.state(), p = s.players.get(this.k.me), C = this.k.content().cheers.main, t = this.into, paid = t >= 0;
    this.board.hidden = s.phase !== "playing" || !p?.inGame;
    this.target = undefined;
    if (this.board.hidden || !p) return;
    const last = s.beat + 1 === C.toasts, left = Math.ceil(s.clock), hot = !paid && s.clock < 4, mine = this.count.findIndex((e) => e.id === this.k.me), told = mine >= 0 && mine < this.counted;
    if (!p.hold && !paid && p.alive && p.dashCd <= 0 && p.meter >= C.least) this.target = partner(s, p, C.reach);
    setText(this.clock, paid ? "★" : String(left)); this.board.classList.toggle("hot", hot);
    let say = last ? "Last toast ×2" : `Toast ${s.beat + 1} of ${C.toasts}`, good = false, bad = false;
    if (paid) {
      say = !told ? (this.last ? "Cheers ×2!" : "Cheers!") : p.tag ? `+${p.tag}` : p.hold ? "Uncover next time!" : "Empty glass!";
      good = told && p.tag > 0; bad = told && !p.tag;
    } else if (p.alive) {
      let pouring = false, near = false, crowded = false, taken = false;
      for (const o of s.things.values()) if (o.kind === "tap" && o.n) {
        const at = spout(o);
        const d = Math.hypot(at.x - p.x, at.y - p.y);
        if (o.owner === this.k.me) { pouring = true; crowded = o.v > 1; }
        else if (o.owner && d < C.reach) taken = true;
        if (d < at.r * C.tapRange) near = true;
      }
      if (hot && p.hold) { say = "Hand off!"; bad = true; }
      else if (pouring && p.meter > 0.94) { say = hot ? "Full! Move!" : "Full! Cover!"; bad = true; }
      else if (pouring && crowded) say = "Crowded! Slow fill";
      else if (pouring) { say = last ? "Filling ×2" : "Filling"; good = true; }
      else if (near && p.hold) say = "Uncover to fill";
      else if (near && p.dashCd > 0) say = "Wait to fill";
      else if (taken && !p.hold && p.stun <= 0 && p.dashCd <= 0) say = "Run into them!";
      else if (!last && p.meter < C.least && !hot) say = near ? "Step closer" : "Find a tap";
      if (this.target) {
        const q = this.target, gain = sharedFill(C, q.meter, p.meter) - p.meter;
        const color = q.hold ? "#ff6552" : gain > 0 ? "#70ffbd" : "#ffbc54";
        this.k.marks.line(p.x, p.y, q.x, q.y, color);
        this.k.marks.ring(q.x, q.y, 0.64, color, { width: 0.12 });
      }
    }
    setText(this.says, say); this.board.classList.toggle("good", good); this.board.classList.toggle("bad", bad);
    if (hot && left !== this.lastTick && left > 0) sound("tick", 0.7, 1 + (4 - left) * 0.12);
    this.lastTick = left;
  }
  /** Bell, slide, raise, one big clink, and then every glass is counted. The fullest comes last. */
  private party(dt: number): void {
    const t = this.into, F = this.k.fx, s = this.k.state(), C = this.k.content().cheers.main, last = this.last, { hy } = yard(s.r);
    this.close += ((t >= 0 && t < toastTime(C, s.beat) - 0.3 ? 1 : 0) - this.close) * (1 - Math.exp(-dt * (t >= 0 ? 5.5 : 4)));
    for (const g of this.guests) g.cheer.value += ((t > this.clinkAt - 0.35 ? 1 : 0) - g.cheer.value) * Math.min(1, dt * 7);
    for (const e of this.strings) if (t >= 0 || s.beat + 1 >= C.toasts) { const on = 0.5 + 0.5 * Math.sin(this.time * (t >= 0 ? 7 : 3) + e.i * 2.1); this.lights.set(e.i, { ...e.lamp, power: 0.25 + on * (last && t >= 0 ? 0.9 : 0.4), size: 1 + on * (last && t >= 0 ? 1.2 : 0.35) }); }
    if (t < 0) return;
    const k = this.clinkAt;
    if (!this.clinked && t >= k) {
      this.clinked = true; this.count = [...s.players].filter(([, p]) => p.alive && p.inGame).map(([id, p]) => ({ id, n: p.tag })).sort((p, q) => p.n - q.n); const top = 2.3, z = 0.5; pubSound("clink", 1, 0.72); pubSound("clink", 0.8, 0.95); pubSound("splash", 0.8, 0.8); pubSound("cheer", 1, last ? 0.9 : 1); feel()?.hit(0.1); feel()?.punch(last ? 0.7 : 0.45); F.shake(last ? 0.55 : 0.35);
      this.drops.splash(0, top, z, last ? 70 : 40, FOAM, { speed: 5.5, up: 5.5, size: 0.13 }); this.drops.splash(0, top, z, last ? 60 : 30, BEER, { speed: 6, up: 6, size: 0.12 }); F.ring(0, z, last ? 6 : 4.2, "#fff6df", 0.5, 1.6); F.star(0, top, z, last ? 1.7 : 1.15, "#fff0b0", 0.12);
      if (last) for (const e of [-1, 1]) F.confetti(e * 5, 4, -1, 50, { up: 7, speed: 4 });
    }
    const from = k + 0.45, whole = toastTime(C, s.beat) * C.pay - from - 0.12, n = this.count.length;
    while (this.counted < n && t >= from + ((this.counted + 1) / n) * whole) {
      const e = this.count[this.counted++], end = e.id === this.best && e.n > 0, left = toastTime(C, s.beat) - t; this.shouts.say(e.id, e.n ? `+${e.n}` : "0", !e.n ? "bad" : end ? "gold" : "good", left - 0.1, end);
      if (e.n) sound("ding", end ? 0.9 : 0.45, 0.7 + (this.counted / n) * 0.75); else sound("honk", 0.3, 0.8);
      const a = this.k.actor(e.id); if (end && a) { const o = a.hero.obj.position; pubSound("cheer", 0.8, 1.15); feel()?.punch(0.25); F.confetti(o.x, 3, o.z, last ? 70 : 34, { up: 6, speed: 3 }); F.ring(o.x, o.z, 1.8, "#ffd25e", 0.5); }
    }
    if (last && t > k && (this.rockets -= dt) < 0) { this.rockets = 0.22; const x = (Math.random() - 0.5) * 17, y = 6 + Math.random() * 3.5, c = ["#ffcf4a", "#ff6f5e", "#8fe08a", "#7fc4ff", "#ff9fd0"][Math.floor(Math.random() * 5)]; F.sparks(x, y, -hy - 7, 26, c, { speed: 8, up: 3, size: 0.24, life: 0.9, glow: 2 } as object); F.glow(x, y, -hy - 7, 4, c, 0.35); play("boom", 0.22, 0.5); }
  }
  override update(dt: number): void {
    super.update(dt); this.party(dt); this.showBoard(); this.drops.update(dt); this.dizzy.flush(); this.shouts.update(dt, this.into >= 0);
    if (this.k.mobile) return;
    for (const f of this.firefly) { f.x += Math.sin(this.time * 0.7 + f.z) * dt * 0.7; f.y += Math.cos(this.time * 1.1 + f.x) * dt * 0.3; if (Math.random() < dt * 2.2) this.k.fx.glow(f.x, f.y, f.z, 0.5, "#e8ff8a", 0.5, 1.4); }
  }
  override event(f: Fx): boolean {
    if (f.k === "hit") return smallHit(this.k, f);
    if (f.k !== "do") return false;
    const F = this.k.fx, D = this.drops, mine = f.id === this.k.me, near = mine ? 1 : this.k.near(f.x, f.y) * 0.6, a = f.id ? this.k.actor(f.id) : undefined, m = a?.own.mug as Mug | undefined, at = m?.all.position ?? { x: f.x, y: 0.5, z: f.y };
    switch (f.what) {
      case "cover": sound("lid", mine ? 0.9 : near * 0.3); break;
      case "bare": break;
      case "raise": a?.hero.act("throw"); if (m) m.up = 0.75; play("throw", near * 0.5); break;
      case "empty": if (mine) sound("honk", 0.35, 1.3); break;
      case "cheers": pubSound("clink", near + 0.15, 0.9 + Math.random() * 0.2); pubSound("splash", near * 0.5); D.splash(f.x, 1.6, f.y, 14, BEER, { speed: 4, up: 4.5, size: 0.11 }); D.splash(f.x, 1.6, f.y, 10, FOAM, { speed: 3.5, up: 4.5, size: 0.11 }); F.star(f.x, 1.6, f.y + 0.3, 0.9, "#fff0b0", 0.12); F.ring(f.x, f.y, 1.7, "#ffe27a", 0.35); feel()?.hit(mine ? 0.09 : 0.04 * near); F.shake(mine ? 0.3 : 0.08 * near);
        if (f.n !== 100) this.shouts.say(f.id, `${f.n > 100 ? "+" : ""}${f.n - 100}%`, f.n > 100 ? "good" : "bad"); break;
      case "shared": if (m) m.up = 0.7; if (f.n !== 100) this.shouts.say(f.id, `${f.n > 100 ? "+" : ""}${f.n - 100}%`, f.n > 100 ? "good" : "bad"); break;
      case "shoulder":
        this.shouts.say(f.id, "Shoved!", "bad", 0.7);
        D.splash(f.x, 1, f.y, 10, FOAM, { a: f.a, cone: 1, speed: 4, up: 3, size: 0.1 });
        pubSound("thud", near, 1.2);
        break;
      case "blocked": sound("lid", near + 0.2, 0.7); play("smash", near * 0.7); pubSound("splash", near); D.splash(f.x, 1.4, f.y, 22, BEER, { a: f.a + Math.PI, cone: 2, speed: 6, up: 4, size: 0.1 }); F.star(at.x, at.y + 1.1, at.z + 0.3, 0.6, "#8affd8", 0.12); this.shouts.say(f.id, "Hand on it!", "good", 0.9); feel()?.hit(0.08 * near); if (mine) F.shake(0.3); break;
      case "miss": pubSound("splash", near * 0.7, 1.2); D.splash(at.x, at.y + 1, at.z, 8, BEER, { speed: 3, up: 3, size: 0.1 }); break;
      case "slip": pubSound("slip", near + 0.1); pubSound("splash", near * 0.7); D.splash(f.x, 0.5, f.y, 12, BEER, { a: f.a, cone: 2.6, speed: 5.5, up: 3.4, size: 0.1 }); D.splash(at.x, 1.2, at.z, 9, FOAM, { speed: 3, up: 5, size: 0.11 }); if (mine) { F.shake(0.35); buzz(70); } break;
      case "foam": pubSound("splash", near, 0.8); sound("plop", near, 0.8); D.splash(at.x, at.y + 1, at.z, 30, FOAM, { speed: 3.2, up: 6.5, size: 0.15 }); this.shouts.say(f.id, "Too full!", "bad"); break;
      case "tap": if (f.n) { pubSound("thud", 1, 0.7); F.shake(0.4); F.confetti(f.x, 4, f.y, 40, { up: 8, speed: 4 }); F.glow(f.x, 2.6, f.y + 1, 6, "#ffd25e", 0.7); } sound("ding", 0.4, f.n ? 0.7 : 1.2); break;
      case "toast": {
        const s = this.k.state(); this.count = []; void s; this.counted = 0; this.clinked = false; this.best = f.id; this.shouts.clear(); this.rockets = 0;
        sound("ding", 0.9, 0.6); sound("ding", 0.6, 0.9); play("throw", 0.7); break;
      }
      case "paid": break;
      case "run": sound("ding", 0.7, 1.4); break;
      default: return false;
    }
    return true;
  }
  /** On a small screen the open barrels can be out of the picture. */
  override threats(): { x: number; y: number; color: string }[] { const s = this.k.state(); return s.clock < 0 ? [] : [...s.things.values()].filter((t) => t.kind === "tap" && t.n).map((t) => ({ ...spout(t), color: "#ffc94d" })); }
  override buttons(p: Player): [string, string] { return this.k.state().clock < 0 ? ["", ""] : [p.hold ? "" : "Cheers", "Hold: cover"]; }
  override how(): [string, string] { return ["Cheers makes both glasses equally full", "Hold to cover your glass. Let go for the toast"]; }
  override haunt(): [string, string, number] { return ["Boo!", "Make them spill", this.k.content().world.main.ghostRange]; }
  override ready(p: Player, b: 0 | 1): number { const C = this.k.content().cheers.main; return b ? 1 : p.meter < C.least ? 0 : 1 - p.dashCd / Math.max(0.01, C.cheersPause); }
  override textAt(x: number, y: number): [number, number, number] { return [x, 2.6, y]; }
  override score(p: Player): string { return String(Math.round(p.score)); }
  private closing = new Closing();
  /** Everybody has a glass in front of them, and their colour would shine through it in spots. */
  override readonly outlines = false;
  override camera(at: Place, self: Player | undefined, overview: boolean): Shot | null {
    const { hx, hy } = yard(this.k.state().r), a = stand(overview || !self ? null : at, { wide: hx + 1.9, deep: hy + 0.6, pitch: 0.6, z: -0.5, near: 7 }) as { from: [number, number, number]; to: [number, number, number] }, k = this.close;
    if (k < 0.004) return this.closing.shot(this.k.state(), a, overview);
    // Into the circle, from low by: every face and every glass. Few people make a small circle, so then it goes closer.
    const wide = Math.min(1.9, Math.max(1, 1.42 / (innerWidth / Math.max(1, innerHeight)))) * (this.k.state().players.size < 5 ? 0.76 : 1), e = k * k * (3 - 2 * k), b = { from: [0, 3.5 * wide, -0.4 + 7.2 * wide], to: [0, 1.5, -0.8] }, mix = (p: number[], q: number[]) => p.map((v, i) => v + (q[i] - v) * e) as [number, number, number];
    return this.closing.shot(this.k.state(), { from: mix(a.from, b.from), to: mix(a.to, b.to) }, overview);
  }
  override dispose(): void { this.board.remove(); this.shouts.dispose(); for (const m of this.mugs) (m.material as THREE.Material).dispose(); }
}
const smooth = (v: number) => { const k = Math.max(0, Math.min(1, v)); return k * k * (3 - 2 * k); };
/** A barrel on its side with a tap at +x, for a radius of 0.95. The low one lies half in the ground. */
function cask(b: THREE.Group, oak: THREE.Material, iron: THREE.Material, low = false): void {
  const Y = low ? 0.12 : 1.32, body = barrel(b, oak, iron); body.position.set(-0.35, Y, 0); body.scale.setScalar(1.02);
  if (!low) for (const x of [-0.95, 0.25]) put(b, bevel(0.24, 0.62, 2, 0.05), surface("wood", { color: "#5a3826", size: 0.24 }), x, 0.31, 0);
  put(b, puck(0.62, 0.05, 0.02, 36), mat("#7a2f22", { rough: 0.6 }), 0.87, Y + 0.1, 0).rotation.z = Math.PI / 2; put(b, puck(0.5, 0.05, 0.02, 36), mat("#f0d9a0", { rough: 0.7 }), 0.89, Y + 0.1, 0).rotation.z = Math.PI / 2;
  // A glass is painted on the front.
  put(b, bevel(0.05, 0.4, 0.3, 0.02), mat("#e08a1e", { rough: 0.5 }), 0.92, Y + 0.02, 0.03); put(b, bevel(0.06, 0.12, 0.36, 0.03), foam, 0.92, Y + 0.26, 0.03);
  const T = low ? 0.95 : 1.24; put(b, puck(0.085, 0.42, 0.02, 12), brass, 1.1, T + 0.02, 0).rotation.z = Math.PI / 2; if (low) put(b, puck(0.085, 0.6, 0.02, 12), brass, 0.95, T - 0.25, 0); put(b, puck(0.075, 0.24, 0.02, 12), brass, 1.3, T - 0.06, 0); put(b, puck(0.12, 0.14, 0.03, 14), brass, 1.2, T + 0.1, 0); put(b, bevel(0.1, 0.4, 0.14, 0.04), mat("#d8402e", { rough: 0.35 }), 1.2, T + 0.34, 0);
}
/** Only the big parts throw a shadow. Nobody sees the shadow of a hoop, and it costs as much as the hoop. */
function shade(g: THREE.Group, ...by: THREE.Material[]): THREE.Group { g.traverse((o) => { if (o instanceof THREE.Mesh) o.castShadow = by.includes(o.material as THREE.Material); }); return g; }
/** Outline of a mug: thick at the bottom. */
const LINE: [number, number][] = [[0.01, 0], [0.88, 0], [0.95, 0.03], [0.93, 0.08], [0.96, 0.5], [1, 0.97], [1.02, 1], [0.95, 1.01], [0.92, 0.95], [0.87, 0.5], [0.84, 0.1], [0.01, 0.08]];
