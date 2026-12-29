import * as THREE from "three";
import { play } from "../../../../core/client/audio.ts";
import { buzz } from "../../../../core/client/feel.ts";
import type { Mood } from "../../../../core/client/film.ts";
import { Lamps } from "../../../../core/client/light.ts";
import { dice } from "../../../../core/client/nature.ts";
import type { StudioOptions } from "../../../../core/client/studio.ts";
import { bevel, puck, surface } from "../../../../core/client/surface.ts";
import { solid } from "../../../../core/client/device.ts";
import { sizeOf } from "../../move.ts";
import { grabTarget, BURNT, FLYING, HELD, HOLDING, HOT, LOOSE, READY, REACHING, SPIT, TAKEN, stepOf } from "../../rules/bitterbal.ts";
import type { Fx, Player, Thing } from "../../schema.ts";
import type { HeroPose } from "../hero.ts";
import { G, drawn, mat, paint, put, sign, sprite, still } from "../shapes.ts";
import { sound } from "../sounds.ts";
import { Guest } from "./guest.ts";
import { Dizzy, Drops, Shouts, feel, smallHit } from "./tavern.ts";
import { Stage, type Actor, type Place, type Shot } from "../stage.ts";
import { Closing, brass, crumbs, crust, pint, pubSound, spot, stand, steel, turned } from "./pub.ts";

type Ball = { ball: THREE.Mesh; skin: ReturnType<typeof crust>; n: THREE.Sprite; ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; dark: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; tone: number; steam: number; was: number; jump: number; x: number; y: number; spin: number; glint: number };
const BIG = [0.72, 0.98, 1.3];
const SIZE = 0.66;

/** A tray on the table of a brown pub, for people who are not bigger than a toothpick. The guest at the table is hungry too. */
export class BitterbalStage extends Stage {
  override readonly fixed = true;
  override readonly mood: [Mood, StudioOptions] = ["indoor", { look: { key: "#ffdca6", power: 3.5, from: [-0.62, 0.9, 0.12], sky: "#c9b2b8", ground: "#8a4a2a", fill: 0.95, edge: "#ffc27a", edgePower: 1.2, top: "#1d0f0c", mid: "#2c1510", horizon: "#4a2417", haze: "#3a1c14", hazeFrom: 26, hazeTo: 80 }, grade: { vignette: 0.32, bloom: 0.5, glowFrom: 1.15, saturation: 1.05 } }];
  private lights!: Lamps;
  private fryer = new THREE.Vector3();
  private basket!: THREE.Group;
  private kick = 0;
  private bubble = 0;
  private guest!: Guest;
  private hand?: Thing;
  private under!: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private target!: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private closing!: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private shouts!: Shouts;
  private dizzy = new Dizzy();
  private bits = new Drops();
  private last?: string; private lastOwner = "";
  private peek = 0; private ending = new Closing();
  /** After a few bites you know how it works. */
  private bites = 0;
  private cue = "";
  private own: { dispose(): void }[] = [];

  build(): void {
    const m = this.k.mode(), r = this.k.state().r, root = this.root, things = new THREE.Group(), rnd = dice(7), light = this.k.mobile;
    const add = (geo: THREE.BufferGeometry, mt: THREE.Material, x: number, y: number, z: number, turn = 0, to: THREE.Object3D = things) => { const o = new THREE.Mesh(geo, mt); o.position.set(x, y, z); o.rotation.y = turn; o.castShadow = o.receiveShadow = true; to.add(o); return o; };
    root.userData.free = () => this.own.forEach((o) => o.dispose());
    const oak = surface("wood", { color: "#6e452a", second: "#4d2d1a", size: 3.4, rough: 0.34, wear: 0.9 }), dark = surface("wood", { color: "#4a2516", size: 1.6, rough: 0.5 }), T = -0.42;

    // The table, with the back edge in sight.
    const back = -(r + 6.6), table = add(bevel(70, 1.6, 40, 0.35), oak, 0, T - 0.8, back + 20, 0, root); table.castShadow = false;
    // What many evenings left on it.
    const stain = paint("#2c1008", 0.3), shine = paint("#ffd9a0", 0.06);
    for (const [x, z, s] of [[-r - 3.2, 3, 1.7], [r + 3, -3.4, 1.5], [r + 4.4, 3.6, 1.8], [-r - 2.4, -r * 0.4, 1.3], [r * 0.4, r + 1.9, 1.6]]) { const o = add(new THREE.RingGeometry(s * 0.9, s, 48, 1, rnd() * 6, 4.6 + rnd()).rotateX(-Math.PI / 2), stain, x, T + 0.012, z, 0, root); this.own.push(o.geometry); o.castShadow = false; o.renderOrder = 1; }
    { const o = add(G.spot, shine, -r - 2.6, T + 0.01, 5.6, 0, root); o.scale.set(1.5, 1, 1); o.castShadow = false; }

    // The tray: enamel, printed in the middle, with a rim that keeps you in.
    const map = drawn(light ? 1024 : 2048, (g, s) => {
      const c = s / 2, ink = "#f3ead6", at = (a: number, q: number): [number, number] => [c + Math.cos(a) * c * q, c + Math.sin(a) * c * q];
      const glow = g.createRadialGradient(c, c, 0, c, c, c); glow.addColorStop(0, "#3a72b4"); glow.addColorStop(0.62, "#28589a"); glow.addColorStop(1, "#173a70"); g.fillStyle = glow; g.fillRect(0, 0, s, s);
      // Old Dutch plates: tendrils, tulips and a windmill or four, in white on blue.
      g.strokeStyle = g.fillStyle = ink; g.lineCap = "round"; const ring = (q: number, w: number) => { g.lineWidth = s * w; g.beginPath(); g.arc(c, c, c * q, 0, 7); g.stroke(); };
      g.globalAlpha = 0.9; ring(0.955, 0.011); ring(0.925, 0.0025); ring(0.72, 0.0035); ring(0.7, 0.0015);
      const n = 24; for (let i = 0; i < n * 2; i++) { const a = (i / n / 2) * 6.2832; g.beginPath(); g.arc(...at(a, 0.935), s * 0.0065, 0, 7); g.globalAlpha = 0.8; g.fill(); }
      g.globalAlpha = 0.82; for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.2832, up = i % 2 ? 1 : -1; g.lineWidth = s * 0.0045; g.beginPath(); g.moveTo(...at(a, 0.82 + up * 0.055)); g.quadraticCurveTo(...at(a + 0.13, 0.82 + up * 0.075), ...at(a + 0.1309 * 1, 0.82)); g.quadraticCurveTo(...at(a + 0.15, 0.82 - up * 0.075), ...at(a + 0.2618, 0.82 - up * 0.055)); g.stroke();
        g.save(); g.translate(...at(a + 0.02, 0.825 - up * 0.035)); g.rotate(a + (up > 0 ? -Math.PI / 2 : Math.PI / 2)); const k = s * 0.018; g.beginPath(); g.moveTo(-k, -k * 0.9); g.quadraticCurveTo(-k * 1.1, k, 0, k * 1.1); g.quadraticCurveTo(k * 1.1, k, k, -k * 0.9); g.lineTo(k * 0.45, 0); g.lineTo(0, -k * 1.2); g.lineTo(-k * 0.45, 0); g.fill(); g.restore();
      }
      for (let i = 0; i < 4; i++) { const a = i * 1.5708 + 0.785; g.save(); g.translate(...at(a, 0.4)); g.rotate(a + Math.PI / 2); const k = s * 0.042; g.globalAlpha = 0.34; g.beginPath(); g.moveTo(-k * 0.55, k * 1.5); g.lineTo(-k * 0.34, -k * 0.2); g.arc(0, -k * 0.2, k * 0.34, Math.PI, 0); g.lineTo(k * 0.55, k * 1.5); g.fill(); for (let w = 0; w < 4; w++) { g.save(); g.translate(0, -k * 0.3); g.rotate(w * 1.5708 + 0.5); g.fillRect(-k * 0.05, 0, k * 0.1, k * 1.75); g.fillRect(k * 0.05, k * 0.35, k * 0.34, k * 1.35); g.restore(); } g.restore(); }
      g.globalAlpha = 0.16; for (let i = 0; i < 48; i++) { g.lineWidth = s * 0.002; const a = (i / 48) * 6.2832; g.beginPath(); g.moveTo(...at(a, 0.2)); g.quadraticCurveTo(...at(a + 0.12, 0.26), ...at(a + 0.13, 0.3)); g.stroke(); }
      // Scratches of a thousand glasses, and the rings of the last few.
      g.globalAlpha = 1; for (let i = 0; i < 320; i++) { const [x, y] = at(rnd() * 6.3, Math.sqrt(rnd()) * 0.95), l = s * (0.005 + rnd() * 0.035), t = rnd() * 6.3; g.strokeStyle = rnd() < 0.5 ? "#ffffff20" : "#0a1e4030"; g.lineWidth = s * 0.0009 * (1 + rnd() * 2); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(t) * l, y + Math.sin(t) * l, x + Math.cos(t + 0.5) * l * 2, y + Math.sin(t + 0.5) * l * 2); g.stroke(); }
      for (let i = 0; i < 7; i++) { g.strokeStyle = "#5a3a1c40"; g.lineWidth = s * 0.005; g.beginPath(); g.arc(...at(rnd() * 6.3, 0.25 + rnd() * 0.5), s * 0.05, 0, 4 + rnd() * 2); g.stroke(); }
      // Where the enamel is gone.
      for (let i = 0; i < 16; i++) { const [x, y] = at(rnd() * 6.3, 0.93 + rnd() * 0.06), k = s * (0.003 + rnd() * 0.007); g.fillStyle = "#e8e2d4"; g.beginPath(); g.arc(x, y, k * 1.35, 0, 7); g.fill(); g.fillStyle = "#2a2430"; g.beginPath(); g.arc(x, y, k, 0, 7); g.fill(); }
    });
    const top = new THREE.Mesh(G.spot, solid({ map, roughness: 0.32, metalness: 0.05 })); top.scale.setScalar(r + 0.12); top.receiveShadow = true; top.userData.free = () => { map.dispose(); (top.material as THREE.Material).dispose(); }; root.add(top);
    const rimOf = (line: [number, number][]) => { const g = new THREE.LatheGeometry(line.reverse().map(([a, b]) => new THREE.Vector2(a, b)), 128); this.own.push(g); return g; };
    add(rimOf([[r + 0.02, -0.05], [r + 0.12, 0.08], [r + 0.28, 0.5], [r + 0.36, 0.62], [r + 0.5, 0.66], [r + 0.62, 0.6], [r + 0.64, 0.5], [r + 0.5, 0.3], [r + 0.34, -0.3], [r + 0.3, T]]), mat("#f2c04e", { metal: 0.55, rough: 0.24 }), 0, 0, 0, 0, root);
    add(rimOf([[r + 0.3, T], [r - 0.4, T - 0.02]]), mat("#173a70"), 0, 0, 0, 0, root);

    // The fryer stands behind on the left, and shoots them over.
    const fx = -r * 0.72, fz = -(r * 0.86 + 2.2); this.fryer.set(fx, 4.2, fz);
    const box = new THREE.Group(); box.position.set(fx, T, fz); box.rotation.y = 0.42; root.add(box);
    const F = new THREE.Group(); box.add(F);
    add(bevel(5, 3.4, 3.6, 0.3), steel, 0, 1.9, 0, 0, F); add(bevel(5.3, 0.4, 3.9, 0.12), mat("#3a3f4c", { metal: 0.5, rough: 0.4 }), 0, 0.2, 0, 0, F); add(bevel(5.2, 0.3, 3.8, 0.12), mat("#e2e6ee", { metal: 0.8, rough: 0.25 }), 0, 3.62, 0, 0, F);
    add(bevel(4.2, 0.1, 2.8, 0.04), mat("#8a4a10", { rough: 0.15 }), 0, 3.76, 0, 0, F); add(bevel(4.4, 0.7, 0.16, 0.05), mat("#d23f2e", { rough: 0.4 }), 0, 2.9, 1.8, 0, F);
    for (const [x, c] of [[-1.5, "#ff5a2a"], [-1.05, "#ffc23a"]] as const) add(puck(0.16, 0.14, 0.03, 16), mat(c, { glow: 2.4 }), x, 1.7, 1.86, 0, F).rotation.x = Math.PI / 2;
    add(puck(0.5, 0.3, 0.06, 24), mat("#2a2d38", { rough: 0.5 }), 0.9, 1.5, 1.86, 0, F).rotation.x = Math.PI / 2; add(bevel(0.1, 0.4, 0.1, 0.02), mat("#ffffff"), 0.9, 1.68, 2.03, 0, F);
    still(F); this.own.push({ dispose: () => F.userData.free?.() });
    this.basket = new THREE.Group(); this.basket.position.set(0, 3.9, 0); box.add(this.basket);
    const wire = new THREE.Group(), thin = mat("#e6e9f2", { metal: 0.85, rough: 0.25 }); for (let i = 0; i <= 8; i++) for (const s of [-1, 1]) add(bevel(0.06, 1.1, 0.06, 0.015), thin, -1.8 + i * 0.45, 0, s * 1.15, 0, wire); for (let i = 0; i <= 5; i++) for (const s of [-1, 1]) add(bevel(0.06, 1.1, 0.06, 0.015), thin, s * 1.8, 0, -1.15 + i * 0.46, 0, wire);
    for (const y of [-0.5, 0, 0.55]) { for (const s of [-1, 1]) { add(bevel(3.7, 0.08, 0.08, 0.02), thin, 0, y, s * 1.15, 0, wire); add(bevel(0.08, 0.08, 2.4, 0.02), thin, s * 1.8, y, 0, 0, wire); } }
    add(bevel(3.4, 0.2, 0.34, 0.08), mat("#1c1e26", { rough: 0.6 }), 3.5, 0.6, 0, 0, wire); const spare = crust(); for (let i = 0; i < 9; i++) { const o = add(crumbs(), spare.m, -1.2 + (i % 3) * 1.15 + rnd() * 0.2, 0.1 + (i > 5 ? 0.6 : 0), -0.6 + Math.floor((i % 6) / 3) * 1.15, rnd() * 6, this.basket); o.scale.setScalar(0.56); }
    this.basket.add(still(wire)); this.own.push({ dispose: () => { wire.userData.free?.(); spare.m.dispose(); } });

    // Mustard with a wooden spoon, glasses with light through them, a dish with olives, matches and coins.
    const pot = new THREE.Group(); pot.position.set(r + 3.1, T, -r * 0.55); root.add(pot);
    add(turned("pot", [[0.01, 0], [1.3, 0], [1.42, 0.12], [1.5, 0.8], [1.5, 2.1], [1.4, 2.35], [1.55, 2.5], [1.55, 2.75], [1.4, 2.82], [1.28, 2.7], [1.28, 2.2]], 40), surface("paint", { color: "#e9dcc4", second: "#b9a583", wear: 1, own: true, rough: 0.3 }), 0, 0, 0, 0, pot);
    add(puck(1.52, 0.5, 0.04, 40), mat("#3b5f9a", { rough: 0.3 }), 0, 1.35, 0, 0, pot); { const o = add(turned("mustard", [[0.01, 0.42], [0.35, 0.36], [0.8, 0.12], [1.28, 0.05], [1.3, 0]], 32), surface("paint", { color: "#d9a013", second: "#9a6a08", wear: 1, own: true, rough: 0.35 }), 0, 2.4, 0, 0, pot); o.castShadow = false; }
    { const o = add(puck(0.16, 3.6, 0.06, 12, 0.12), surface("wood", { color: "#c08a52", own: true, size: 0.3 }), 0.6, 3.6, -0.1, 0, pot); o.rotation.z = -0.5; }
    pint(root, -r - 3.6, T, 0.4, 1.75, 6.2, 0.78); pint(root, r + 3.4, T, 3.6, 1.7, 5.4, 0.42, false, "#e8b43a"); pint(root, -r - 6.6, T, -5.4, 1.7, 6.2, 0.6, false, "#c4541a"); pint(root, r + 7.4, T, -4.4, 1.8, 6.4, 0.9);
    const dish = new THREE.Group(); dish.position.set(-r - 3.2, T, 6); things.add(dish); add(turned("dish", [[0.01, 0.1], [1.1, 0.12], [1.7, 0.6], [1.85, 0.62], [1.8, 0.45], [1.2, 0], [0.01, 0]], 36), mat("#c9503c", { rough: 0.3 }), 0, 0, 0, 0, dish);
    for (let i = 0; i < 11; i++) { const a = i * 2.4, q = 0.3 + (i % 3) * 0.35, o = add(G.ball, mat(i % 3 ? "#6f8a2e" : "#3d2a3a", { rough: 0.25 }), Math.cos(a) * q, 0.42 + (i > 7 ? 0.35 : 0), Math.sin(a) * q, a, dish); o.scale.set(0.36, 0.3, 0.3); }
    for (const [x, z, s, c] of [[r + 1.9, 6.1, 0.62, "#d9a23c"], [r + 2.9, 6.7, 0.75, "#c9ced8"], [r + 2.2, 7.1, 0.5, "#b87333"]] as const) add(puck(s, 0.16, 0.04, 32), mat(c, { metal: 0.8, rough: 0.3 }), x, T + 0.08, z);
    { const b = new THREE.Group(); b.position.set(r - 0.4, T, back + 3); b.rotation.y = -0.25; things.add(b); add(bevel(3.2, 0.8, 1.9, 0.06), mat("#c23a2c"), 0, 0.4, 0, 0, b); add(bevel(2.6, 0.02, 1.4, 0.005), mat("#f4e2b8"), 0, 0.81, 0, 0, b); for (let i = 0; i < 4; i++) { add(bevel(2.2, 0.11, 0.11, 0.02), mat("#e8cf9a"), 2.4 + rnd(), 0.06 + (i > 2 ? 0.1 : 0), -0.6 + i * 0.5, rnd() * 0.9 - 0.4, b); } }
    // Crumbs, everywhere outside of the tray and a few on it.
    const bits = new THREE.InstancedMesh(G.low, mat("#c98a3e", { rough: 0.95 }), light ? 60 : 150), o3 = new THREE.Object3D(); for (let i = 0; i < bits.count; i++) { const a = rnd() * 6.3, inside = i % 4 === 0, q = inside ? Math.sqrt(rnd()) * r * 0.95 : r + 0.8 + rnd() * rnd() * 6, s = 0.035 + rnd() * rnd() * (inside ? 0.06 : 0.16); o3.position.set(Math.cos(a) * q, (inside ? 0 : T) + s * 0.5, Math.sin(a) * q); o3.rotation.set(rnd() * 6, rnd() * 6, 0); o3.scale.set(s, s * 0.7, s * 1.3); o3.updateMatrix(); bits.setMatrixAt(i, o3.matrix); } bits.castShadow = bits.receiveShadow = true; bits.userData.free = () => bits.dispose(); root.add(bits);

    this.pub(things, add, dark, back, r);
    root.add(still(things));
    this.guest = new Guest(back); root.add(this.guest.root); this.own.push(this.guest); this.shouts = new Shouts(this.k); root.add(this.dizzy.mesh, this.bits.mesh);

    this.under = spot("#000000", 0); this.target = new THREE.Mesh(G.flat, paint("#ff4b3e", 0)); this.closing = new THREE.Mesh(G.flat, paint("#ff4b3e", 0)); this.target.renderOrder = this.closing.renderOrder = 3; root.add(this.under, this.target, this.closing);
  }

  /** The rest of the pub, far away and out of focus: the bar with its bottles, lamps, and people. */
  private pub(things: THREE.Group, add: (geo: THREE.BufferGeometry, mt: THREE.Material, x: number, y: number, z: number, turn?: number, to?: THREE.Object3D) => THREE.Mesh, dark: THREE.Material, back: number, r: number): void {
    const Z = back - 34, rnd = dice(21), L = (this.lights = new Lamps(64)); this.root.add(L.obj); this.own.push(L);
    add(bevel(160, 1, 70, 0.1), surface("wood", { color: "#3a1c12", size: 4 }), 0, -26, Z + 12);
    add(bevel(130, 60, 2, 0.1), surface("plaster", { color: "#7a4426", second: "#54290f", wear: 1 }), 0, 4, Z - 9);
    for (let i = 0; i < 9; i++) add(bevel(12.4, 22, 1, 0.5), dark, -56 + i * 14, -15, Z - 7.4);
    // Shelves full of bottles in front of a mirror with light.
    const colors = ["#5a8f3a", "#c4541a", "#e8b43a", "#3a6f8a", "#a8322a", "#e9dcc4", "#4a7a5a"];
    add(bevel(62, 24, 0.6, 0.1), mat("#c97a2e", { glow: 0.35 }), 4, 6, Z - 7.6);
    for (const y of [-4.5, 3, 10.5]) { add(bevel(64, 0.8, 5, 0.1), dark, 4, y, Z - 5.4); for (let i = 0; i < 27; i++) { const c = colors[Math.floor(rnd() * 7)], h = 3.4 + rnd() * 2, w = 0.75 + rnd() * 0.35, x = -25 + i * 2.2 + rnd() * 0.5; if (rnd() < 0.12) continue; add(puck(w, h, 0.2, 10), mat(c, { rough: 0.2, glow: 0.25 }), x, y + 0.4 + h / 2, Z - 5 + rnd()); add(puck(w * 0.35, 1.9, 0.1, 8), mat(c, { rough: 0.2, glow: 0.25 }), x, y + 1.2 + h, Z - 5); } }
    add(bevel(74, 13, 6, 0.5), dark, 2, -17, Z + 2); add(bevel(77, 1.4, 8, 0.4), surface("wood", { color: "#9a5a2e", size: 2, rough: 0.3 }), 2, -10, Z + 2);
    for (let i = 0; i < 4; i++) { const x = -20 + i * 5; add(puck(0.6, 5, 0.2, 14), brass, x, -7, Z + 2); add(bevel(0.8, 3, 0.8, 0.3), mat(colors[i * 2], { rough: 0.3 }), x, -3.4, Z + 2.8); }
    // People at the bar: only their shape.
    ["#7a3a2e", "#2e4a5e", "#5e3a5a", "#3a5a3a", "#8a6a2e"].forEach((c, i) => { const x = -30 + i * 15 + rnd() * 4, m = surface("fabric", { color: c, size: 0.5 }); const b = add(G.ball, m, x, -9, Z + 8); b.scale.set(4.4, 7, 3); add(G.ball, mat(i % 2 ? "#5a3420" : "#2a1a16"), x + 0.4, 1, Z + 8).scale.set(2.4, 2.8, 2.5); });
    // Lamps with green shades, low over the tables.
    for (const [x, y, z] of [[-26, 13, Z + 12], [-6, 14.5, Z + 9], [15, 14, Z + 10], [35, 12.5, Z + 13]]) {
      add(turned("shade", [[0.5, 1.7], [1, 1.5], [3.4, -0.5], [3.5, -0.8], [3.2, -0.6], [0.8, 1.3]], 28), mat("#1f6a4a", { rough: 0.25, side: THREE.DoubleSide }), x, y, z); add(G.ball, mat("#ffd890", { glow: 2.6 }), x, y - 0.5, z).scale.setScalar(1.1); add(puck(0.09, 16, 0.02, 6), mat("#2a1a14"), x, y + 9, z);
      L.add({ x, y: y - 1, z, color: "#ffb050", size: 9, pool: 0, power: 0.75 });
    }
    for (let i = 0; i < 16; i++) L.add({ x: -46 + i * 6.2, y: 15.5 + Math.sin(i * 1.7) * 0.9, z: Z - 3, color: ["#ffb347", "#ff7a4a", "#ffd27a"][i % 3], size: 2.6, pool: 0, power: 0.8, flicker: 0.12 });
    // Warm light on the table, and a little candle.
    L.add({ x: 0, y: -99, z: -1, color: "#ffb968", size: 0, pool: r * 1.6, power: 0.09, floor: 0.02 }); L.add({ x: -r - 5, y: -99, z: 4, color: "#ffa850", size: 0, pool: 8, power: 0.3, floor: -0.42 }); L.add({ x: r + 5, y: -99, z: -4, color: "#ffa850", size: 0, pool: 8, power: 0.35, floor: -0.42 });
    const cx = -r * 0.05 - 1.4, cz = back + 2; add(turned("cup", [[0.01, 0], [0.9, 0], [1, 0.2], [1.1, 1.6], [1, 1.6], [0.9, 0.3], [0.01, 0.3]], 28), mat("#b8322a", { clear: 0.65, rough: 0.1 }), cx, -0.42, cz); add(puck(0.75, 0.9, 0.1, 20), mat("#ffe9c0", { glow: 0.8 }), cx, 0.35, cz); L.add({ x: cx, y: 1.7, z: cz, color: "#ffab45", size: 3.4, pool: 5.5, power: 0.9, floor: -0.42, flicker: 0.35 });
  }

  override thing(t: Thing): THREE.Object3D | null {
    if (t.kind === "mat") return this.mat_(t);
    if (t.kind !== "ball") return null;
    const g = new THREE.Group(), skin = crust(), ball = put(g, crumbs(), skin.m, 0, SIZE * 0.92, 0, SIZE), n = sprite(1), ring = new THREE.Mesh(G.flat, paint("#ffd25e", 0)), dark = spot("#000000", 0.3);
    ring.position.y = 0.09; ring.renderOrder = 2; ring.scale.setScalar(1.15); dark.position.y = 0.075; ball.rotation.set(Math.random() * 3, Math.random() * 6, 0); g.add(n, ring, dark);
    g.userData = { ball, skin, n, ring, dark, tone: t.n === LOOSE || (t.n === FLYING && t.a > 0) ? 1 : 0, steam: 0, was: 0, jump: 0, x: t.x, y: t.y, spin: 0, glint: 0 } satisfies Ball; skin.tone.value = 0; const last = !!t.target; if (last) { skin.gold.value = 1; const crown = new THREE.Mesh(turned("crown", [[0.5, 0], [0.52, 0.02], [0.52, 0.18], [0.5, 0.2], [0.46, 0.18]], 24), brass); crown.name = "crown"; g.add(crown); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283, s = put(crown, G.cone, brass, Math.cos(a) * 0.49, 0.32, Math.sin(a) * 0.49, [0.13, 0.32, 0.13]); put(crown, G.ball, mat("#ff4b5e", { glow: 1.2 }), s.position.x, 0.5, s.position.z, 0.055); } }
    g.userData.free = () => { skin.m.dispose(); ring.material.dispose(); dark.material.dispose(); };
    return g;
  }
  /** A beer mat: thick cardboard, printed. */
  private mat_(t: Thing): THREE.Object3D {
    const g = new THREE.Group(), gold = t.a > 0, r = t.r + 0.1, map = drawn(256, (c, s) => {
      const h = s / 2; c.fillStyle = gold ? "#e89b12" : "#efe0c0"; c.fillRect(0, 0, s, s); c.strokeStyle = gold ? "#8a2f1c" : "#b8402c"; c.lineWidth = s * 0.05; c.beginPath(); c.arc(h, h, h * 0.84, 0, 7); c.stroke(); c.lineWidth = s * 0.012; c.beginPath(); c.arc(h, h, h * 0.74, 0, 7); c.stroke();
      c.fillStyle = gold ? "#8a2f1c" : "#b8402c"; c.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.2832 - Math.PI / 2, q = h * (i % 2 ? 0.26 : 0.6); c.lineTo(h + Math.cos(a) * q, h + Math.sin(a) * q); } c.fill();
      c.globalAlpha = 0.12; c.strokeStyle = "#5a2a10"; c.lineWidth = s * 0.03; c.beginPath(); c.arc(h * 1.15, h * 0.9, h * 0.62, 0, 5); c.stroke();
    }), top = solid({ map, roughness: 0.9 });
    put(g, puck(r, 0.14, 0.03, 40), mat(gold ? "#d99a1e" : "#d8c49c", { rough: 0.95 }), 0, 0, 0); const o = put(g, G.spot, top, 0, 0.0715, 0, r * 0.975, false); o.rotation.y = t.x * 3; g.userData.free = () => { map.dispose(); top.dispose(); };
    return g;
  }

  override moveThing(t: Thing, o: THREE.Object3D, dt: number): void {
    if (t.kind !== "ball") return;
    const u = o.userData as unknown as Ball, B = this.k.content().bitterbal.main, s = this.k.state(), last = !!t.target, F = this.k.fx, crown = o.getObjectByName("crown"), hot = t.n === HOT;
    let size = SIZE, y = 0, heat = 0; u.n.visible = false; u.ring.material.opacity = 0; u.jump = Math.max(0, u.jump - dt * 2.6);
    if (u.was !== t.n) { if (u.was === FLYING) u.jump = 1; u.was = t.n; }
    if (t.n === READY && !last) { const step = stepOf(B, t.v); if (step > u.tone) { u.tone = step; u.jump = 1; } }
    if (t.n === FLYING) {
      const k = 1 - Math.max(0, Math.min(1, t.v / B.fly)), f = this.fryer; size *= last ? 1.25 : BIG[u.tone]; o.position.set(f.x + (t.x - f.x) * k, 0, f.z + (t.y - f.z) * k); y = f.y * (1 - k) + size * k + Math.sin(k * Math.PI) * 5.4; heat = 0.8;
      u.dark.position.set(t.x - o.position.x, 0.08, t.y - o.position.z); u.dark.scale.setScalar(1.3 - k * 0.6); u.dark.material.opacity = 0.12 + k * 0.3; u.ball.rotation.x += dt * 9; u.ball.rotation.z += dt * 6;
      if ((u.steam -= dt) < 0) { u.steam = 0.07; F.smoke(o.position.x, y, o.position.z, 1, "#f2dcc0", { speed: 0.3, up: 0.4, size: 0.24, alpha: 0.16 }); }
    } else {
      const ripe = !last && u.tone === 2, most = last ? B.lastWorth : [B.young, B.golden, B.most][u.tone], left = Math.min(1, t.v / most), lies = hot || t.n === READY;
      size *= last ? 1.25 : BIG[u.tone]; if (t.n === HELD) size *= last ? 0.72 : 0.8 - u.tone * 0.06; y = size * 0.92;
      heat = hot ? 0.75 + Math.sin(this.time * 5) * 0.2 : 0; u.dark.position.set(0, 0.075 - o.position.y, 0); u.dark.scale.setScalar(size * 1.1); u.dark.material.opacity = 0.36;
      u.skin.bite.value += ((left < 0.99 ? 1 - left * 0.85 : 0) - u.skin.bite.value) * Math.min(1, dt * 16);
      if ((u.steam -= dt) < 0 && lies && (hot || ripe || last)) { u.steam = hot ? 0.16 : 0.2; F.smoke(o.position.x + (Math.random() - 0.5) * 0.5, size * 1.6, o.position.z, 1, "#fff0dc", { speed: 0.15, up: 1.7, size: 0.34, alpha: 0.17 }); }
      if (t.n === LOOSE) {
        // It rolls as far as it goes, with the hole turning along.
        u.ball.rotation.x += (t.y - u.y) / size; u.ball.rotation.z -= (t.x - u.x) / size;
        u.ring.material.opacity = 0.8; u.ring.material.color.set("#ffffff"); u.ring.scale.setScalar(size * 1.5 * (1 + 0.08 * Math.sin(this.time * 8))); u.ring.position.y = 0.09 - o.position.y;
      } else if (u.skin.bite.value > 0.02 || t.n === HELD) { u.ball.rotation.x *= 1 - Math.min(1, dt * 12); u.ball.rotation.z *= 1 - Math.min(1, dt * 12); }
      if (t.n === HELD) {
        // In both hands, in front of the chest, and bigger than a head.
        const a = this.k.actor(t.owner), p = s.players.get(t.owner); if (a) { o.position.set(a.x + Math.cos(a.aim) * 0.62, a.z, a.y + Math.sin(a.aim) * 0.62); y = 0.9 + Math.sin(Math.min(1, (p?.meter ?? 0) / B.chew) * Math.PI) * 0.14; u.ball.rotation.y = Math.PI / 2 - a.aim + Math.PI; }
        u.dark.material.opacity = 0;
      }
      if (!hot) {
        const v = Math.max(1, Math.round(t.v)), k = last ? 1.5 : [0.85, 1.05, 1.4][u.tone]; u.n.visible = s.phase === "playing" && t.v > 0.4; u.n.material = sign(String(v), last || u.tone === 2 ? "#ffc21e" : u.tone ? "#ffe9a8" : "#ffffff"); u.n.scale.setScalar((t.n === HELD ? Math.min(k, 1.15) : k) * (1 + 0.4 * u.jump));
        // Above the head of whoever has it, and in front of everything else.
        u.n.position.set(0, t.n === HELD ? 2.75 : y + size + (last ? 1.15 : 0.42), t.n === HELD ? 0 : 0.2);
      }
      // A ripe one shines on everything around it.
      if (ripe && t.n === READY) { u.ring.material.opacity = 0.55 + 0.15 * Math.sin(this.time * 4); u.ring.material.color.set("#ffb52e"); u.ring.scale.setScalar(1.5 + 0.06 * Math.sin(this.time * 4)); u.ring.position.y = 0.09; if ((u.glint -= dt) < 0) { u.glint = 0.5; F.glow(o.position.x, size, o.position.z, 2, "#ff9a2a", 0.14, 0.6); } }
      if (hot && s.phase === "playing") {
        const left = Math.max(0, t.a - s.timer);
        u.n.visible = true; u.n.material = sign("HOT", "#ff8062");
        u.n.scale.setScalar(1.48 + 0.1 * Math.sin(this.time * 8));
        u.n.position.set(0, y + size + (last ? 1.2 : 0.55), 0);
        // The red warning closes onto the mat as the crust cools.
        this.k.marks.ring(t.x, t.y, 1 + 0.58 * Math.min(1, left / Math.max(0.1, B.hot)), "#ff5832", { y: 0.08, width: 0.14 });
      }
    }
    u.x = t.x; u.y = t.y;
    const S = u.skin; S.heat.value += (heat - S.heat.value) * Math.min(1, dt * 5); S.gold.value = last ? 1 : 0; S.tone.value += ((last ? 1 : u.tone) - S.tone.value) * Math.min(1, dt * 7);
    u.spin += (size - u.spin) * Math.min(1, dt * 12); const q = u.jump > 0 ? Math.sin(u.jump * Math.PI * 3) * u.jump * 0.3 : 0, w = u.spin; u.ball.scale.set(w * (1 - q), w * (1 + q), w * (1 - q)); u.ball.position.y = y + w * q * 0.8;
    if (crown) { crown.position.set(0, u.ball.position.y + w * 0.82, 0); crown.rotation.y = this.time * 0.9; }
  }

  override player(a: Actor, p: Player, pose: HeroPose, dt: number): void {
    const own = a.own, F = this.k.fx;
    if (p.tag === REACHING) { pose.lean = 0.45; pose.arms = "hold"; pose.spin = 0; }
    if (p.tag === HOLDING) {
      pose.arms = "hold"; const B = this.k.content().bitterbal.main, bite = this.k.state().phase === "playing" ? Math.sin(Math.min(1, p.meter / B.chew) * Math.PI) : 0; pose.lean = -0.06 + bite * 0.22; own.head = [3.3, 0];
      // Blowing on one that is too hot.
      if (p.meter > B.chew && (own.puff = (own.puff ?? 0) - dt) < 0) { own.puff = 0.22; F.smoke(a.x + Math.cos(a.aim) * 0.7, a.z + 1.5, a.y + Math.sin(a.aim) * 0.7, 1, "#ffffff", { speed: 0.3, up: 1.6, size: 0.26, alpha: 0.2 }); }
    } else own.head = undefined;
    if (p.tag === BURNT) { pose.arms = "up"; pose.spin = Math.sin(this.time * 16) * 0.35; pose.speed = Math.max(pose.speed, 5); if ((own.puff = (own.puff ?? 0) - dt) < 0) { own.puff = 0.16; F.smoke(a.x, 2, a.y, 1, "#fff0e0", { speed: 0.4, up: 2.2, size: 0.3, alpha: 0.22 }); } }
    // You see who ate the most.
    const o = a.hero.obj, fat = 1 + 0.32 * (1 - Math.exp(-p.score / 22)); own.fat = (own.fat ?? 1) + (fat - (own.fat ?? 1)) * Math.min(1, dt * 4); o.scale.set(own.fat, 1 + (own.fat - 1) * 0.3, own.fat); own.tip = undefined; if (own.turned) { own.turned = 0; o.rotation.set(0, 0, 0); }
    if (p.tag === TAKEN && this.k.state().phase === "playing") {
      const G = this.guest, B = this.k.content().bitterbal.main, u = Math.min(1, G.since / B.air); pose.body = "fall"; pose.aim = Math.PI / 2; pose.lean = 0; pose.spin = 0; pose.speed = 9; own.turned = 1;
      if (u < 0.36) { const w = Math.sin(this.time * 11) * 0.28, hang = 1.75; o.rotation.z = w; o.position.set(G.pinch.x + Math.sin(w) * hang, G.pinch.y - Math.cos(w) * hang, G.pinch.z + 0.1); }
      else if (u < SPIT) {
        // Head first, and the legs do not like it.
        const k = Math.min(1, (u - 0.36) / 0.06), q = k * k * (3 - 2 * k), w = Math.sin(this.time * 15); o.rotation.set(-1.75 * q, 0, w * 0.2 * q); o.position.set(G.pinch.x, G.pinch.y - 1.75, G.pinch.z).lerp(this.v.set(G.mouth.x - w * 0.2, G.mouth.y + 0.45, G.mouth.z + 1.25), q);
      } else {
        const k = (u - SPIT) / (1 - SPIT), low = Math.min(1, k * 1.04); o.position.copy(G.mouth).lerp(this.v.set(p.x, 0, p.y), low); o.position.y += Math.sin(low * Math.PI) * 2.6; o.rotation.set(-1.75 - k * 4.53, 0, k * 2 * Math.PI * (p.x > G.mouth.x ? -1 : 1)); if (Math.random() < 0.5) this.bits.splash(o.position.x, o.position.y + 0.6, o.position.z, 1, "#dff4ff", { speed: 1, up: 1, size: 0.09 });
      }
      own.tip = (own.tipAt ??= new THREE.Vector3()).set(o.position.x, o.position.y + (u < 0.36 ? 2 : 1), o.position.z);
    } else if (p.stun > 0.12 && !p.tag && this.k.state().phase === "playing") this.dizzy.add(a.x, a.hero.top + 0.25, a.y, this.time);
  }
  private v = new THREE.Vector3();
  override away(a: Actor): void { if (a.own.turned) { a.own.turned = 0; a.hero.obj.rotation.set(0, 0, 0); } a.hero.obj.scale.setScalar(1); a.own.tip = a.own.head = undefined; }

  override update(dt: number): void {
    super.update(dt);
    const s = this.k.state(), B = this.k.content().bitterbal.main, F = this.k.fx;
    const me = s.players.get(this.k.me);
    this.cue = "";
    if (me?.alive && !me.tag && me.stun <= 0 && s.phase === "playing") {
      const id = grabTarget(s, me, sizeOf(this.k.content().world.main), B.reach), snack = s.things.get(id);
      if (snack) {
        const hot = snack.n === HOT, clash = !hot && snack.n !== LOOSE && [...s.players.values()].some((p) => p.tag === REACHING && p.hold === id);
        const color = hot || clash ? "#ff5832" : "#74ffc1";
        this.k.marks.line(me.x, me.y, snack.x, snack.y, color, { y: 0.09 });
        if (!hot) this.k.marks.ring(snack.x, snack.y, 1.1, color, { y: 0.09, width: 0.16, urgent: clash ? 1 : 0 });
        this.cue = hot ? "Too hot!" : clash ? "Two hands burn!" : `Grab for ${Math.round(snack.v)}`;
      }
    }
    // Fat that never stops.
    this.kick = Math.max(0, this.kick - dt * 2.6); if (this.basket) { this.basket.position.y = 3.9 + Math.sin(this.kick * Math.PI) * 1.2 + Math.sin(this.time * 31) * 0.02; this.basket.rotation.z = -Math.sin(this.kick * Math.PI) * 0.35; }
    if ((this.bubble -= dt) < 0) { this.bubble = 0.13; const f = this.fryer, x = f.x + (Math.random() - 0.5) * 3.6, z = f.z + (Math.random() - 0.5) * 2; F.smoke(x, 3.9, z, 1, "#f0dcc4", { speed: 0.4, up: 2.4, size: 0.9, alpha: 0.14 }); if (Math.random() < 0.5) F.burst(x, 3.6, z, 1, "#ffc04a", { speed: 1.4, up: 4, size: 0.12, life: 0.5 }); }
    let h: Thing | undefined, best: { x: number; y: number } | null = null, most = 0, last: string | undefined, owner = "";
    for (const [id, t] of s.things) if (t.kind === "hand") h = t; else if (t.kind === "ball") { if (t.target) { last = id; owner = t.owner; } if (t.n > FLYING) { const v = t.v + (t.target ? 30 : 0) + (t.n === HELD ? 1 : 0); if (v > most) { most = v; best = t; } } }
    // When nothing big lies there, it keeps an eye on whoever leads.
    const first = this.shouts.first; if (first && most < B.most) best = s.players.get(first) ?? best;
    if (this.last && !last && s.phase !== "lobby") this.finish(this.lastOwner); this.last = last; if (owner) this.lastOwner = owner;
    this.bits.update(dt); this.dizzy.flush(); this.shouts.update(dt);
    if (!h) return;
    const was = this.guest.since; this.hand = h; this.guest.update(dt, this.time, h, best, B.warn, B.air);
    // Out it goes, with a plop.
    if (this.guest.caught && this.guest.caught !== "ball" && was < B.air * SPIT && this.guest.since >= B.air * SPIT) { sound("plop", 1, 0.6); const m = this.guest.mouth; this.bits.splash(m.x, m.y, m.z, 14, "#dff4ff", { a: Math.PI / 2, cone: 1.6, speed: 7, up: 4, size: 0.13 }); }
    const taken = s.players.get(this.k.me)?.tag === TAKEN && this.guest.since < B.air * 0.7; this.peek += ((taken ? 1 : 0) - this.peek) * Math.min(1, dt * 5);
    const u = this.under, a = this.target, c = this.closing;
    if (h.n === 1) {
      // A ring that closes until it is there, and a shadow that grows.
      const k = 1 - Math.max(0, h.v) / B.warn, r = B.fingers + 0.35; u.position.set(h.x, 0.1, h.y); u.material.opacity = 0.1 + 0.36 * k; u.scale.setScalar(B.fingers * (2.1 - k * 0.8)); a.position.set(h.x, 0.12, h.y); a.scale.setScalar(r); a.material.opacity = Math.min(1, k * 8) * (0.75 + 0.2 * Math.sin(this.time * 8)); c.position.set(h.x, 0.125, h.y); c.scale.setScalar(r * (1 + 1.5 * (1 - k))); c.material.opacity = Math.min(1, k * 6) * (0.25 + 0.5 * k);
    } else { u.material.opacity = Math.max(0, u.material.opacity - dt * 2.5); a.material.opacity = Math.max(0, a.material.opacity - dt * 6); c.material.opacity = 0; }
  }
  /** Somebody ate the last one, and the whole table saw it. */
  private finish(id: string): void {
    const a = this.k.actor(id), F = this.k.fx; this.guest.mourn(); pubSound("cheer", 1, 1.05); if (!a) return;
    this.shouts.say(id, "The last one!", "gold", 2); F.confetti(a.x, 1.2, a.y, 70, { up: 11, speed: 5, colors: ["#ffd23e", "#fff1c4", "#ff9a3a", this.k.color(id)] }); F.ring(a.x, a.y, 3, "#ffd23e", 0.6); F.glow(a.x, 1.2, a.y, 3, "#ffc24a", 0.4); feel()?.hit(0.12); F.shake(0.3);
  }

  override event(f: Fx): boolean {
    if (f.k === "hit") return smallHit(this.k, f);
    if (f.k !== "do") return false;
    const near = this.k.near(f.x, f.y), mine = f.id === this.k.me, F = this.k.fx, loud = mine ? 1 : near * 0.55, a = f.id ? this.k.actor(f.id) : undefined, low = { speed: 3, size: 0.32, alpha: 0.22, color: "#f0d9b0" }, crumb = (n: number, y = 1, up = 5) => this.bits.splash(f.x, y, f.y, n, "#c9802e", { speed: 4, up, size: 0.11 });
    switch (f.what) {
      case "serve": case "last": case "treat":
        this.kick = 1; pubSound("pop", 0.7, f.what === "last" ? 0.7 : 1); F.sparks(this.fryer.x, 4, this.fryer.z, 8, "#ffb63a", { speed: 3, up: 6 }); F.smoke(this.fryer.x, 4.2, this.fryer.z, 5, "#f4e0c8", { speed: 1.5, up: 3, size: 1, alpha: 0.24 });
        if (f.what === "last") { sound("ding", 1, 0.8); F.shake(0.25); } if (f.what === "treat") { this.shouts.say(f.id, "From the cook!", "good", 1.5); if (mine) sound("ding", 0.8, 1.2); } break;
      case "land": pubSound("thud", near * (f.n ? 1 : 0.4), f.n ? 0.8 : 1.6); F.dust(f.x, f.y, 5, low); crumb(6, 0.4); F.ring(f.x, f.y, f.n ? 2.6 : 1.4, "#ffb060", 0.3); if (f.n) { F.shake(0.4); F.confetti(f.x, 1.4, f.y, 24, { up: 8, speed: 4, colors: ["#ffd23e", "#fff1c4", "#ff9a3a"] }); } break;
      case "cool": sound("ding", near * 0.25, 1.6); break;
      case "ripe": sound("ding", near * (f.n > 1 ? 0.6 : 0.3), f.n > 1 ? 1.35 : 1.1); if (f.n > 1) F.ring(f.x, f.y, 1.9, "#ffc24a", 0.4); break;
      case "reach": case "miss": a?.hero.act("throw"); if (f.what === "miss" && mine) { play("throw", 0.4); this.shouts.say(f.id, "Too far!", "bad", 0.6); } break;
      case "take": sound("plop", loud, 1.25); crumb(5); if (mine) F.star(f.x, 1.2, f.y, 0.7, "#ffe27a", 0.14); break;
      case "bite": { if (mine) this.bites++; pubSound("crunch", loud, 0.9 + Math.random() * 0.25); const x = f.x + Math.cos(a?.aim ?? 0) * 0.7, z = f.y + Math.sin(a?.aim ?? 0) * 0.7; this.bits.splash(x, 1.2, z, 4, "#c9802e", { speed: 2.5, up: 3, size: 0.09 }); this.bits.splash(x, 1.2, z, 2, "#ffe3ad", { speed: 2, up: 2.5, size: 0.1 }); break; }
      case "had": this.shouts.say(f.id, `+${f.n}`, f.n >= this.k.content().bitterbal.main.most ? "gold" : "good", mine ? 1.2 : 0.9, false); break;
      case "ate": sound("haha", loud * 0.6, 1.2); if (mine) F.ring(f.x, f.y, 1.4, this.k.color(f.id), 0.35); break;
      case "burn": this.shouts.say(f.id, "Hot!", "bad", 0.9, false); sound("sizzle", loud, 1.2); F.smoke(f.x, 1, f.y, 5, "#fff0e0", { speed: 1.6, up: 2.5, size: 0.4, alpha: 0.24 }); F.sparks(f.x, 1, f.y, 8, "#ff7a2a", { speed: 5, up: 4 }); a?.hero.act("hit"); if (mine) { F.shake(0.3); buzz(90); } break;
      case "clash": F.star(f.x, 1.2, f.y, 0.9, "#ffb14a", 0.12); F.ring(f.x, f.y, 1.6, "#ff8a3a", 0.3); play("smash", near, 1); feel()?.hit(0.05 * near); break;
      case "knock": play("chip", near, 1); crumb(9, 1.3, 7); feel()?.hit(mine ? 0.1 : 0.05 * near); if (mine) { F.shake(0.3); buzz(60); } break;
      case "crumb": this.shouts.say(f.id, `-${f.n}`, "bad", 0.9, false); sound("plop", loud, 1.5); crumb(8, 1.2, 6); break;
      case "tackle": if (mine) play("ko"); break;
      case "bounce": sound("plop", near * 0.3, 1.8); F.dust(f.x, f.y, 2, low); break;
      case "guest": pubSound("hmm", 0.9, 1); break;
      case "gobble": case "snap": case "snatch":
        pubSound("thud", near, 1); F.shake(0.25 * near + 0.1); F.dust(f.x, f.y, 6, { ...low, speed: 5 }); this.squash(f.x, f.y);
        if (f.what === "gobble") { let size = SIZE, tone = 1; for (const t of this.k.state().things.values()) if (t.kind === "ball" && Math.hypot(t.x - f.x, t.y - f.y) < 2 && t.n < HELD) { tone = t.n === READY || t.n === HOT ? stepOf(this.k.content().bitterbal.main, t.v) : 1; size = SIZE * BIG[tone]; } this.guest.gobble(size, tone); }
        else if (f.what === "snatch") { this.guest.snatch(f.id); this.shouts.say(f.id, "Caught!", "bad", 0.8); sound("whistle", near, 1.5); if (mine) buzz(200); } else this.guest.miss();
        break;
      case "splat": sound("plop", near, 0.8); F.dust(f.x, f.y, 6, { ...low, speed: 4 }); this.bits.splash(f.x, 0.3, f.y, 9, "#dff4ff", { speed: 4, up: 4, size: 0.1 }); a?.hero.act("land"); break;
      default: return false;
    }
    return true;
  }
  /** Everything that lies near jumps when a hand like that hits the table. */
  private squash(x: number, y: number): void { for (const o of this.root.parent?.children ?? []) { const u = o.userData as Partial<Ball>; if (u.skin && u.jump !== undefined && Math.hypot(o.position.x - x, o.position.z - y) < 6) u.jump = Math.max(u.jump, 0.6); } }
  override dispose(): void { this.shouts?.dispose(); super.dispose?.(); }

  buttons(p: Player): [string, string] { return [p.tag === HOLDING ? "Hold: eat" : "Grab", "Dash"]; }
  override how(): [string, string] { return ["Grab a snack. Hold to eat it", "Dash, and knock a snack away"]; }
  override ready(p: Player, b: 0 | 1): number {
    if (p.tag === TAKEN) return 0;
    if (b) return p.tag === REACHING ? 0 : super.ready(p, b);
    const B = this.k.content().bitterbal.main;
    if (p.tag === BURNT) return 1 - p.meter / Math.max(0.01, B.burnTime);
    if (p.tag === REACHING) return 1 - p.meter / Math.max(0.01, p.hold ? B.grab : B.miss);
    return 1;
  }
  override status(p: Player | undefined): string {
    if (this.cue) return this.cue;
    if (this.k.state().beat) return p?.tag === HOLDING ? "Hold to eat!" : `Last one! ${this.k.content().bitterbal.main.lastWorth} points`;
    return p?.tag === HOLDING && this.bites < 6 ? "Hold to eat!" : "";
  }
  override score(p: Player): string { return String(Math.round(p.score)); }
  override textAt(x: number, y: number): [number, number, number] { return [x, 2.5, y]; }
  override camera(at: Place, self: Player | undefined, overview: boolean): Shot | null {
    const r = this.k.state().r;
    return this.ending.shot(this.k.state(), stand(overview || !self ? null : at, { wide: r + 1.6, deep: r + 3.4, pitch: 0.55, z: (innerWidth < innerHeight ? 0.55 : overview ? -1.5 : -1.55) - (innerWidth < innerHeight ? this.peek * 7 : 0), near: 15 }), overview);
  }
}
