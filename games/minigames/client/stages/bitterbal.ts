import * as THREE from "three";
import { play } from "../../../../core/client/audio.ts";
import type { Mood } from "../../../../core/client/film.ts";
import { Lamps } from "../../../../core/client/light.ts";
import { dice } from "../../../../core/client/nature.ts";
import type { StudioOptions } from "../../../../core/client/studio.ts";
import { bevel, puck, surface } from "../../../../core/client/surface.ts";
import { solid } from "../../../../core/client/device.ts";
import { BALL, BURNT, FLYING, HELD, HOLDING, HOT, LOOSE, REACHING, TAKEN } from "../../rules/bitterbal.ts";
import type { Fx, Player, Thing } from "../../schema.ts";
import type { HeroPose } from "../hero.ts";
import { G, drawn, mat, paint, put, sign, sprite, still } from "../shapes.ts";
import { sound } from "../sounds.ts";
import { Stage, type Actor, type Place, type Shot } from "../stage.ts";
import { brass, crumbs, crust, pint, pubSound, spot, stand, steel, turned } from "./pub.ts";

type Ball = { ball: THREE.Mesh; skin: ReturnType<typeof crust>; n: THREE.Sprite; ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; dark: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; grown: number; steam: number; roll: number; was: number; jump: number };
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
  private hand!: THREE.Group;
  private arm!: THREE.Mesh;
  private grip: THREE.Group[] = [];
  private under!: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private target!: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private at = new THREE.Vector3(0, 9, -20);
  private slam = 0;
  private face?: THREE.Group;
  private eyes: THREE.Group[] = [];
  private brows: THREE.Mesh[] = [];
  private mouth!: THREE.Mesh;
  private tongue!: THREE.Mesh;
  private gaze = new THREE.Vector3();
  private blink = 2;
  private chew = 0;
  private own: { dispose(): void }[] = [];
  private shoulder = new THREE.Vector3();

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
    this.guest(back);

    this.under = spot("#000000", 0); this.target = new THREE.Mesh(G.flat, paint("#ff4b3e", 0)); this.target.renderOrder = 3; root.add(this.under, this.target);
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

  /** The guest: a big jumper behind the table, one arm at rest, and one that comes for the food. */
  private guest(back: number): void {
    const wool = surface("fabric", { color: "#a8372c", second: "#7d2420", size: 0.62, relief: 3, own: true }), skin = surface("paint", { color: "#e8a882", second: "#d98a68", wear: 1, own: true, rough: 0.5 }), root = this.root;
    const body = new THREE.Group(), bit = (geo: THREE.BufferGeometry, mt: THREE.Material, x: number, y: number, z: number, s: [number, number, number], to: THREE.Object3D = body) => { const o = new THREE.Mesh(geo, mt); o.position.set(x, y, z); o.scale.set(...s); o.castShadow = o.receiveShadow = true; to.add(o); return o; };
    // Head and shoulders above the edge of the table, as large as a house.
    const X = 3.1, still_ = new THREE.Group(), hair = surface("fabric", { color: "#c2662a", second: "#8f4418", size: 0.5, relief: 3, own: true }), pink = surface("paint", { color: "#e88a72", second: "#d8705a", wear: 0.6, own: true, rough: 0.45 }); this.shoulder.set(-4.6, 12, back - 5.5);
    bit(G.ball, wool, X, -3.2, back - 6.2, [9, 5.6, 4]);
    const face = (this.face = new THREE.Group()); face.position.set(X, 1, back - 2.4); face.scale.setScalar(0.72); root.add(face); face.add(still_);
    bit(G.ball, skin, 0, 0, 0, [4.5, 5.2, 4.1], still_); for (const s of [-1, 1]) { bit(G.ball, skin, s * 4.5, 0.2, -0.4, [0.8, 1.35, 0.9], still_); bit(G.ball, pink, s * 2.35, -0.75, 2.75, [1.35, 1.15, 0.9], still_); bit(G.ball, hair, s * 4, 1.6, -0.7, [1, 1.7, 1.8], still_); }
    bit(G.ball, pink, 0, -0.45, 4.35, [1.05, 0.95, 1.05], still_); for (const s of [-1, 1]) { const o = bit(new THREE.CapsuleGeometry(0.62, 1.5, 6, 14), hair, s * 1.05, -1.6, 4, [1, 1, 0.8], still_); this.own.push(o.geometry); o.rotation.z = s * 1.18; }
    // A flat cap.
    const tweed = surface("fabric", { color: "#4a5a52", second: "#33403c", size: 0.4, relief: 2, own: true }); bit(G.ball, tweed, 0, 3.75, -0.5, [4.75, 2.2, 4.5], still_); bit(G.ball, tweed, 0, 3.2, 3.2, [3.3, 0.5, 2], still_).rotation.x = 0.3; still(still_); this.own.push({ dispose: () => still_.userData.free?.() });
    this.mouth = bit(G.ball, mat("#4a1016", { rough: 0.4 }), 0, -2.75, 3.15, [1.2, 0.3, 0.9], face); this.tongue = bit(G.ball, mat("#e8707a", { rough: 0.25 }), 0.3, -2.9, 3.55, [0.62, 0.34, 0.7], face);
    for (const s of [-1, 1]) { const e = new THREE.Group(); e.position.set(s * 1.5, 1.15, 3.1); face.add(e); this.eyes.push(e); bit(G.ball, mat("#fffaf0", { rough: 0.15 }), 0, 0, 0, [1.02, 1.12, 0.95], e); const look = new THREE.Group(); e.add(look); bit(G.ball, mat("#3f7ab0", { rough: 0.2 }), 0, 0, 0.7, [0.5, 0.5, 0.3], look); bit(G.ball, mat("#100c14", { rough: 0.1 }), 0, 0, 0.86, [0.29, 0.29, 0.18], look); bit(G.ball, mat("#ffffff", { glow: 1 }), 0.14, 0.17, 1, [0.1, 0.1, 0.06], look); const lid = bit(G.ball, skin, 0, 0, 0, [1.12, 1.22, 1.06], e); lid.name = "lid"; const brow = bit(new THREE.CapsuleGeometry(0.3, 1.15, 6, 12), hair, s * 1.55, 2.75, 3.55, [1, 1, 1], face); this.own.push(brow.geometry); this.brows.push(brow); }
    // Eight fingers on the edge of the table.
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const o = bit(new THREE.CapsuleGeometry(0.4, 1.2, 6, 14), skin, X + s * (4.1 + i * 0.86), 0.15 - (i === 3 ? 0.08 : 0), back + 0.75 - (i === 0 || i === 3 ? 0.25 : 0), [1, 1, 1]); this.own.push(o.geometry); o.rotation.x = Math.PI / 2 + 0.12; bit(G.ball, mat("#ffd9c4", { rough: 0.25 }), o.position.x, 0.34, o.position.z + 0.75, [0.26, 0.12, 0.3]); }
    still(body); this.own.push({ dispose: () => body.userData.free?.() });
    root.add(body);
    const g = (this.hand = new THREE.Group()), cap = (l: number, w: number) => { const o = new THREE.CapsuleGeometry(w, l, 6, 14); this.own.push(o); return o; }; root.add(g);
    // Seen from above: the back of a hand, with fingers that hang down.
    bit(G.ball, skin, 0, 2.7, -0.9, [1.35, 0.95, 1.55], g); for (const [k, w, c] of [[0, 1.5, "#f6ecd8"], [0.62, 1.86, "#8a2820"]] as const) bit(puck(w, 0.8, 0.22, 28), mat(c, { rough: 0.9 }), 0, 3.55 + k * 0.5, -2.35 - k * 0.8, [1, 1, 1], g).rotation.x = -1.0; bit(cap(1.4, 0.95), skin, 0, 3.15, -1.7, [1, 1, 1], g).rotation.x = 1.05;
    const nail = mat("#ffd9c4", { rough: 0.25 });
    [[-0.85, 0.3, 1], [-0.3, 0.55, 1.12], [0.3, 0.52, 1.06], [0.85, 0.25, 0.9]].forEach(([x, z, l], i) => {
      const f = new THREE.Group(); f.position.set(x, 2.75, z - 0.1); g.add(f); this.grip.push(f);
      bit(cap(0.75 * l, 0.36), skin, 0, -0.3, 0.45, [1, 1, 1], f).rotation.x = -0.95; const tip = new THREE.Group(); tip.position.set(0, -0.62, 0.95); f.add(tip); bit(cap(0.8 * l, 0.32), skin, 0, -0.55, 0.05, [1, 1, 1], tip).rotation.x = 0.12; bit(G.ball, nail, 0, -1, 0.3, [0.2, 0.26, 0.09], tip); f.rotation.y = x * 0.18; f.userData.i = i;
    });
    const thumb = new THREE.Group(); thumb.position.set(-0.95, 2.4, -0.7); g.add(thumb); bit(cap(1.1, 0.42), skin, -0.1, -0.7, 0.25, [1, 1, 1], thumb).rotation.set(-0.35, 0, 0.12); bit(cap(0.6, 0.36), skin, 0.05, -1.55, 0.55, [1, 1, 1], thumb).rotation.x = -0.5; this.grip.push(thumb);
    this.arm = bit(shapeArm(), mat("#a8372c", { rough: 0.95 }), 0, 0, 0, [1, 1, 1], root);
    g.visible = this.arm.visible = false;
  }

  override thing(t: Thing): THREE.Object3D | null {
    if (t.kind === "mat") return this.mat_(t);
    if (t.kind !== "ball") return null;
    const g = new THREE.Group(), skin = crust(), ball = put(g, crumbs(), skin.m, 0, SIZE * 0.92, 0, SIZE), n = sprite(1.1), ring = new THREE.Mesh(G.flat, paint("#ffd25e", 0)), dark = spot("#000000", 0.3);
    ring.position.y = 0.09; ring.renderOrder = 2; ring.scale.setScalar(1.15); dark.position.y = 0.075; ball.rotation.set(Math.random() * 3, Math.random() * 6, 0); g.add(n, ring, dark);
    g.userData = { ball, skin, n, ring, dark, grown: 0, steam: 0, roll: 0, was: 0, jump: 0 } satisfies Ball; const last = !!t.target; if (last) { skin.gold.value = 1; const crown = new THREE.Mesh(turned("crown", [[0.5, 0], [0.52, 0.02], [0.52, 0.18], [0.5, 0.2], [0.46, 0.18]], 24), brass); crown.name = "crown"; g.add(crown); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283, s = put(crown, G.cone, brass, Math.cos(a) * 0.49, 0.32, Math.sin(a) * 0.49, [0.13, 0.32, 0.13]); put(crown, G.ball, mat("#ff4b5e", { glow: 1.2 }), s.position.x, 0.5, s.position.z, 0.055); } }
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
    const u = o.userData as unknown as Ball, B = this.k.content().bitterbal.main, me = this.k.state().players.get(this.k.me), last = !!t.target, F = this.k.fx, crown = o.getObjectByName("crown");
    let size = SIZE, y = SIZE * 0.92; u.n.visible = false; u.ring.material.opacity = 0; u.dark.material.opacity = 0.32; u.jump = Math.max(0, u.jump - dt * 3.2);
    if (u.was !== t.n) { if (u.was === FLYING) u.jump = 1; u.was = t.n; }
    if (t.n === FLYING) {
      const k = 1 - Math.max(0, Math.min(1, t.v / B.fly)), f = this.fryer; o.position.set(f.x + (t.x - f.x) * k, 0, f.z + (t.y - f.z) * k); y = f.y * (1 - k) + SIZE * k + Math.sin(k * Math.PI) * 5.4;
      u.dark.position.set(t.x - o.position.x, 0.08, t.y - o.position.z); u.dark.scale.setScalar(1.3 - k * 0.6); u.dark.material.opacity = 0.12 + k * 0.3; u.ball.rotation.x += dt * 9; u.ball.rotation.z += dt * 6; u.skin.heat.value = 1;
      if ((u.steam -= dt) < 0) { u.steam = 0.05; F.sparks(o.position.x, y, o.position.z, 1, "#ffb14a", { speed: 1.5, up: 1 }); F.smoke(o.position.x, y, o.position.z, 1, "#f2dcc0", { speed: 0.4, up: 0.4, size: 0.32, alpha: 0.22 }); }
    } else {
      u.dark.position.set(0, 0.075, 0); u.dark.scale.setScalar(0.72);
      const part = last ? 0.55 : Math.min(1, (t.v - 1) / Math.max(1, B.most - 1)), hot = t.n === HOT;
      if (t.n === HOT || t.n === 3) { u.grown += (part - u.grown) * Math.min(1, dt * 8); size = SIZE * (1 + u.grown * 0.3) * (last ? 1.25 : 1); }
      else size = SIZE * (last ? 0.62 : 0.5) + SIZE * (last ? 0.6 : 0.55) * Math.min(1, t.v / (last ? B.lastWorth : B.most));
      u.skin.heat.value += ((hot ? 0.75 + Math.sin(this.time * 9) * 0.2 : t.n === 3 && part > 0.97 ? 0.2 + 0.15 * Math.sin(this.time * 14) : 0) - u.skin.heat.value) * Math.min(1, dt * 5); u.skin.gold.value += ((last ? 1 : part * part * 0.85) - u.skin.gold.value) * Math.min(1, dt * 6);
      y = size * 0.92;
      if ((u.steam -= dt) < 0 && t.n !== HELD) { u.steam = hot ? 0.12 : 0.34; F.smoke(o.position.x, size * 1.7, o.position.z, 1, hot ? "#ffe2c4" : "#e8dccb", { speed: 0.3, up: 1.5, size: hot ? 0.55 : 0.42, alpha: hot ? 0.26 : 0.15 }); }
      if (t.n === LOOSE) { const v = Math.hypot(t.x - (o.userData.px ?? t.x), t.y - (o.userData.py ?? t.y)); u.ball.rotation.x += v * 1.6; u.ball.rotation.z += v * 0.9; o.userData.px = t.x; o.userData.py = t.y; u.ring.material.opacity = 0.75; u.ring.material.color.set("#ffffff"); u.ring.scale.setScalar(1 + 0.12 * Math.sin(this.time * 12)); u.ring.position.y = 0.09 - o.position.y; u.dark.position.y = 0.075 - o.position.y; }
      if (t.n === HELD) {
        // In both hands, in front of the chest, and bigger than a head.
        const a = this.k.actor(t.owner); if (a) { o.position.set(a.x + Math.cos(a.aim) * 0.62, a.z, a.y + Math.sin(a.aim) * 0.62); y = 0.98 + (this.k.state().players.get(t.owner)?.meter ?? 0) * 0.3; }
        u.dark.material.opacity = 0; u.ball.rotation.y += dt * 0.6;
      }
      if (t.n !== HOT) { const v = Math.max(1, Math.round(t.v)); u.n.visible = this.k.state().phase === "playing"; u.n.material = sign(String(v), last || part > 0.75 ? "#ffd23e" : part > 0.35 ? "#ffe9a8" : "#ffffff"); const s = t.n === HELD ? 0.8 : 0.85 + part * 0.6; u.n.scale.setScalar(s * (1 + 0.25 * u.jump)); u.n.position.set(0, (t.n === HELD ? 2.35 : size * 2.1 + 0.35), 0); }
      if (me && t.n === 3 && me.alive && !me.tag && Math.hypot(me.x - t.x, me.y - t.y) < BALL + 0.45 + B.reach) { u.ring.material.opacity = 0.95; u.ring.material.color.set("#ffe27a"); u.ring.scale.setScalar(1.3 + 0.06 * Math.sin(this.time * 8)); }
      if (hot) { u.ring.material.opacity = 0.5 + 0.3 * Math.sin(this.time * 9); u.ring.material.color.set("#ff5a2a"); u.ring.scale.setScalar(1.15); }
    }
    const q = u.jump > 0 ? Math.sin(u.jump * Math.PI * 3) * u.jump * 0.28 : 0; u.ball.scale.set(size * (1 + q), size * (1 - q), size * (1 + q)); u.ball.position.y = y * (1 - q * 0.6);
    if (crown) { crown.position.set(0, u.ball.position.y + size * 0.82, 0); crown.rotation.y = this.time * 0.9; }
  }

  override player(a: Actor, p: Player, pose: HeroPose, dt: number): void {
    const own = a.own, F = this.k.fx;
    if (p.tag === REACHING) { pose.lean = 0.45; pose.arms = "hold"; pose.spin = 0; }
    if (p.tag === HOLDING) { pose.arms = "hold"; pose.lean = -0.08; if ((own.puff = (own.puff ?? 0) - dt) < 0) { own.puff = 0.35; F.smoke(a.x + Math.cos(a.aim) * 0.6, a.z + 1.6, a.y + Math.sin(a.aim) * 0.6, 1, "#ffe9d0", { speed: 0.3, up: 1.4, size: 0.4, alpha: 0.35 }); } }
    if (p.tag === BURNT) { pose.arms = "up"; pose.spin = Math.sin(this.time * 22) * 0.35; pose.speed = Math.max(pose.speed, 5); if ((own.puff = (own.puff ?? 0) - dt) < 0) { own.puff = 0.1; F.smoke(a.x, 2, a.y, 1, "#ffd0b0", { speed: 0.8, up: 2.2, size: 0.45, alpha: 0.5 }); F.sparks(a.x, 1.7, a.y, 1, "#ff8a3a", { speed: 2, up: 3 }); } }
    if (p.tag === TAKEN) { pose.body = "fall"; pose.spin = Math.sin(this.time * 9) * 0.5; }
  }

  override update(dt: number): void {
    super.update(dt);
    const s = this.k.state(), h = this.guestFace(dt), B = this.k.content().bitterbal.main, F = this.k.fx;
    // Fat that never stops.
    this.kick = Math.max(0, this.kick - dt * 2.6); if (this.basket) { this.basket.position.y = 3.9 + Math.sin(this.kick * Math.PI) * 1.2 + Math.sin(this.time * 31) * 0.02; this.basket.rotation.z = -Math.sin(this.kick * Math.PI) * 0.35; }
    if ((this.bubble -= dt) < 0) { this.bubble = 0.13; const f = this.fryer, x = f.x + (Math.random() - 0.5) * 3.6, z = f.z + (Math.random() - 0.5) * 2; F.smoke(x, 3.9, z, 1, "#f0dcc4", { speed: 0.4, up: 2.4, size: 1.1, alpha: 0.24 }); if (Math.random() < 0.5) F.burst(x, 3.6, z, 1, "#ffc04a", { speed: 1.4, up: 4, size: 0.12, life: 0.5 }); }
    if (!h || !this.hand) return;
    const g = this.hand, on = h.n > 0; this.slam = Math.max(0, this.slam - dt * 3.5);
    let x = this.shoulder.x, y = 7, z = this.shoulder.z + 4.5, close = 0.2;
    if (h.n === 1) { const k = 1 - Math.max(0, h.v) / B.warn, near = Math.min(1, k * 1.9), e = near * near * (3 - 2 * near), down = Math.max(0, (k - 0.84) / 0.16); x += (h.x - x) * e; z += (h.y - z) * e; y = 7 - 3.4 * e + Math.sin(this.time * 5) * 0.14 + (down > 0 ? 0.9 * Math.sin(down * Math.PI * 0.5) - 3.5 * down * down : 0); close = -0.35 * e + down * 0.6; this.under.material.opacity = 0.12 + 0.34 * k; this.under.position.set(h.x, 0.1, h.y); this.under.scale.setScalar(B.fingers * (2 - k * 0.8)); this.target.material.opacity = 0.35 + 0.6 * (Math.sin(this.time * (8 + k * 22)) > 0 ? 1 : 0.2); this.target.position.set(h.x, 0.12, h.y); this.target.scale.setScalar(B.fingers + 0.35); }
    else { this.under.material.opacity = Math.max(0, this.under.material.opacity - dt * 2); this.target.material.opacity = 0; }
    if (h.n === 2) {
      const a = h.target ? this.k.actor(h.target) : undefined, k = 1 - Math.max(0, h.v) / B.air; close = 0.75;
      if (a && a.z > 0.05) { x = a.x; z = a.y; y = a.z + 1.15; } else if (!h.target) { const e = Math.min(1, k * 1.6); x = h.x + (x - h.x) * e; z = h.y + (z - h.y) * e; y = 0.2 + 7 * e; } else { x = this.at.x; z = this.at.z - dt * 9; y = this.at.y + dt * 6; close = -0.3; }
    }
    const f = on ? 1 - Math.exp(-30 * dt) : 1 - Math.exp(-5 * dt); this.at.x += (x - this.at.x) * f; this.at.y += (y - this.at.y) * f; this.at.z += (z - this.at.z) * f;
    g.position.copy(this.at); g.rotation.y = Math.atan2(this.at.x - this.shoulder.x, this.at.z - this.shoulder.z) * 0.8; g.visible = this.arm.visible = on || this.at.distanceTo(new THREE.Vector3(x, y, z)) > 0.5;
    this.grip.forEach((o, i) => { const want = i === 4 ? -close * 0.5 : close * 0.75; o.rotation.x += (want - o.rotation.x) * Math.min(1, dt * 16); });
    // The sleeve, from the wrist to the shoulder.
    const wrist = new THREE.Vector3(0, 3.6, -2.4).applyAxisAngle(new THREE.Vector3(0, 1, 0), g.rotation.y).add(g.position), way = this.shoulder.clone().sub(wrist), long = way.length(); this.arm.position.copy(wrist); this.arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.normalize()); this.arm.scale.set(1, long, 1);
  }

  /** It looks at the best one on the table, and its mouth waters. Gives the hand. */
  private guestFace(dt: number): Thing | undefined {
    let h: Thing | undefined, best: Thing | undefined, most = 0;
    for (const t of this.k.state().things.values()) if (t.kind === "hand") h = t; else if (t.kind === "ball" && t.n > FLYING) { const v = t.v + (t.target ? 30 : 0) + (t.n === HELD ? 1 : 0); if (v > most) { most = v; best = t; } }
    if (!this.face || !h) return h;
    const want = h.n ? h : best, F = this.face, wants = h.n === 1 ? 1 : 0; this.chew = Math.max(0, this.chew - dt); this.blink -= dt; if (this.blink < -0.12) this.blink = 1.5 + Math.random() * 3.5;
    const tx = want ? want.x - F.position.x : 0, ty = want ? want.y - F.position.z : 9, k = Math.min(1, dt * 6), yaw = Math.max(-0.7, Math.min(0.7, Math.atan2(tx, ty))), pitch = 0.42 - Math.min(0.24, ty * 0.012); this.gaze.x += (yaw - this.gaze.x) * k; this.gaze.y += (pitch - this.gaze.y) * k; this.gaze.z += (wants - this.gaze.z) * k;
    F.rotation.set(0.1 + this.gaze.z * 0.1 + (this.chew > 0 ? Math.sin(this.time * 18) * 0.02 : 0), this.gaze.x * 0.45, Math.sin(this.time * 0.8) * 0.03); F.position.y = 0.75 + Math.sin(this.time * 1.3) * 0.1 + this.gaze.z * 1.5 + (this.chew > 0 ? 1.3 * Math.min(1, this.chew * 3) : 0);
    this.eyes.forEach((e, i) => { e.children[1].rotation.set(this.gaze.y, this.gaze.x * 0.75, 0); const lid = e.children[2], shut = this.blink < 0 ? 0 : this.chew > 0 ? 0.55 : 1; lid.rotation.x = -1.15 * shut - this.gaze.z * 0.35; lid.position.z = shut ? -0.42 : 0.05; this.brows[i].rotation.z = (i ? 1 : -1) * (1.42 - this.gaze.z * 0.25); this.brows[i].position.y = 2.7 + this.gaze.z * 0.5; });
    const open = this.chew > 0 ? 0.3 + 0.35 * Math.abs(Math.sin(this.time * 9)) : 0.26 + this.gaze.z * 0.85; this.mouth.scale.y = open; this.mouth.position.y = -2.6 - open * 0.6; this.tongue.position.set(Math.sin(this.time * 2.2) * 0.8 * this.gaze.z, -2.75 - open * 0.75, 3.45); this.tongue.visible = this.gaze.z > 0.3 && this.chew <= 0;
    return h;
  }

  override event(f: Fx): boolean {
    const near = "x" in f ? this.k.near(f.x, f.y) : 0, mine = "id" in f && f.id === this.k.me, F = this.k.fx, feel = (window as any).minigames?.view?.feel;
    if (f.k !== "do") return false;
    const loud = mine ? 1 : near * 0.55, a = f.id ? this.k.actor(f.id) : undefined;
    switch (f.what) {
      case "serve": case "last": this.kick = 1; pubSound("pop", 0.7, f.what === "last" ? 0.7 : 1); F.burst(this.fryer.x, 4, this.fryer.z, 14, "#ffb63a", { speed: 4, up: 7, size: 0.2 }); F.smoke(this.fryer.x, 4.2, this.fryer.z, 8, "#f4e0c8", { speed: 2, up: 3, size: 1.4, alpha: 0.5 }); if (f.what === "last") { sound("ding", 1, 0.8); F.shake(0.25); } break;
      case "land": pubSound("thud", near * (f.n ? 1 : 0.4), f.n ? 0.8 : 1.6); F.smoke(f.x, 0.4, f.y, 7, "#ffe2bf", { speed: 3, up: 0.8, size: 0.8, alpha: 0.5 }); F.burst(f.x, 0.4, f.y, 9, "#d9943a", { speed: 4, up: 4, size: 0.13 }); F.ring(f.x, f.y, f.n ? 3.2 : 1.7, "#ffb060", 0.35); if (f.n) { F.shake(0.4); F.confetti(f.x, 1.4, f.y, 30, { up: 8, speed: 4, colors: ["#ffd23e", "#fff1c4", "#ff9a3a"] }); } break;
      case "cool": sound("ding", near * 0.35, 1.6); F.star(f.x, 1.3, f.y, 1.1, "#fff0b0"); break;
      case "reach": case "miss": a?.hero.act("throw"); if (f.what === "miss" && mine) play("throw", 0.4); break;
      case "take": sound("plop", loud, 1.25); F.star(f.x, 1.2, f.y, 1.3, "#ffe27a"); F.burst(f.x, 1, f.y, 10, "#d9943a", { speed: 4, up: 4, size: 0.14 }); break;
      case "bite": pubSound("crunch", loud, 0.9 + Math.random() * 0.25); { const c = Math.cos(a?.aim ?? 0) * 0.7, z = Math.sin(a?.aim ?? 0) * 0.7; F.burst(f.x + c, 1.25, f.y + z, 7, "#c9802e", { speed: 3, up: 3, size: 0.13 }); F.burst(f.x + c, 1.25, f.y + z, 3, "#ffe3ad", { speed: 2, up: 2, size: 0.15 }); } break;
      case "ate": sound("haha", loud * 0.6, 1.2); F.star(f.x, 1.7, f.y, 1.6, "#ffd23e"); F.ring(f.x, f.y, 1.6, this.k.color(f.id), 0.4); break;
      case "burn": sound("sizzle", loud, 1.2); F.smoke(f.x, 1, f.y, 12, "#ffd9bd", { speed: 2.5, up: 3, size: 0.7, alpha: 0.6 }); F.sparks(f.x, 1, f.y, 14, "#ff7a2a", { speed: 6, up: 5 }); a?.hero.act("hit"); if (mine) { F.shake(0.35); navigator.vibrate?.(90); } break;
      case "clash": F.star(f.x, 1, f.y, 2.2, "#ffb14a"); F.ring(f.x, f.y, 2, "#ff8a3a", 0.35); F.smoke(f.x, 0.9, f.y, 5, "#ffe6cc", { speed: 3, up: 1, size: 0.6, alpha: 0.4 }); play("smash", near, 1); feel?.hit?.(0.06 * near); break;
      case "knock": play("chip", near, 1); F.burst(f.x, 1.1, f.y, 14, "#d9943a", { speed: 6, up: 6, size: 0.17 }); F.star(f.x, 1.3, f.y, 1.7, "#fff0b0"); feel?.hit?.(mine ? 0.09 : 0.05 * near); if (mine) { F.shake(0.35); navigator.vibrate?.(60); } break;
      case "tackle": if (mine) { play("ko"); } break;
      case "bounce": sound("plop", near * 0.3, 1.8); F.dust(f.x, f.y, 2, { color: "#e8c890", size: 0.3 }); break;
      case "guest": pubSound("hmm", 0.9, 1); break;
      case "gobble": case "snap": case "snatch": pubSound("thud", near, 1); F.shake(0.35 * near + 0.1); F.dust(f.x, f.y, 12, { color: "#f0d9b0", speed: 6, size: 0.7 }); F.ring(f.x, f.y, 2.6, "#ffffff", 0.35); if (f.what === "gobble") { this.chew = 2.2; pubSound("crunch", near, 0.55); F.burst(f.x, 0.8, f.y, 16, "#d9943a", { speed: 5, up: 6, size: 0.2 }); } if (f.what === "snatch") { sound("whistle", near, 1.5); if (mine) navigator.vibrate?.(200); } break;
      case "splat": sound("plop", near, 0.8); F.dust(f.x, f.y, 9, { color: "#f0d9b0", speed: 5, size: 0.6 }); F.star(f.x, 0.8, f.y, 1.5); break;
      default: return false;
    }
    return true;
  }

  buttons(p: Player): [string, string] { return [p.tag === HOLDING ? "Hold: eat" : "Grab", "Dash"]; }
  override how(): [string, string] { return ["Grab, then hold to eat", "Dash: knock it away"]; }
  override ready(p: Player, b: 0 | 1): number { return b ? super.ready(p, b) : p.tag === BURNT ? 1 - p.meter / this.k.content().bitterbal.main.burnTime : 1; }
  override status(p: Player | undefined): string {
    if (this.k.state().beat) return "The last one! Worth twenty!";
    return p?.tag === HOLDING ? "Hold to eat!" : "";
  }
  override score(p: Player): string { return String(Math.round(p.score)); }
  override textAt(x: number, y: number): [number, number, number] { return [x, 2.5, y]; }
  override camera(at: Place, self: Player | undefined, overview: boolean): Shot | null {
    const r = this.k.state().r;
    return stand(overview || !self ? null : at, { wide: r + 1.2, deep: r + 2.3, pitch: 0.6, z: overview ? -1.5 : -1.6, near: 15 });
  }
}
let sleeve: THREE.BufferGeometry | undefined;
/** From the wrist (y = 0) to the shoulder (y = 1). */
function shapeArm(): THREE.BufferGeometry { return (sleeve ??= new THREE.CylinderGeometry(2.6, 1.75, 1, 28, 1).translate(0, 0.5, 0)); }
