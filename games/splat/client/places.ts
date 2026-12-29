import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import type { Mood } from "../../../core/client/film.ts";
import { LOOKS, Lamps, type Look } from "../../../core/client/light.ts";
import { flowers, grass, rocks, scatter, trees, water, type TreeColors } from "../../../core/client/nature.ts";
import { skyline } from "../../../core/client/sky.ts";
import type { StudioOptions } from "../../../core/client/studio.ts";
import { Town, Traffic, streets, washing, type Cloth } from "../../../core/client/town.ts";
import { TREE } from "../level.ts";
import type { LevelDef } from "../spec.ts";
import { Bits, NONE, wedge, bevel, puck } from "./bits.ts";
import type { Solid } from "../solids.ts";
import type { Builder, Stuff } from "./builder.ts";
import { HOME, Interiors, type Style } from "./interiors.ts";
import { hedgeShapes, logShape, pines, trunkShape } from "./plants.ts";

/** What moves in the background. */
export interface Alive { update(dt: number, t: number, smoke: (x: number, y: number, z: number, n: number, color: string, size: number) => void): void }
export interface PlaceKind {
  mood: Mood; options: StudioOptions;
  /** Paint from earlier games. */ old: number;
  build(b: Builder, phone: boolean): Alive | void;
}
const HALF = Math.PI / 2;
const look = (mood: Mood, o: Partial<Look>): Look => ({ ...LOOKS[mood], ...o });

/** Birds that circle in the air. One draw call. */
function gulls(root: THREE.Object3D, n: number, x: number, y: number, z: number, r: number, color = "#ffffff"): (t: number) => void {
  if (software) return () => {};
  const g = new THREE.BufferGeometry(), at: number[] = [], w = (s: number) => { at.push(0.22, 0, 0, -0.18, 0, 0, 0, 0.12, s * 0.62, -0.18, 0, 0, -0.2, 0.1, s * 0.66, 0, 0.12, s * 0.62, 0, 0.12, s * 0.62, -0.2, 0.1, s * 0.66, -0.3, -0.02, s * 1.3); };
  w(1); w(-1); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.computeVertexNormals();
  const m = new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide, emissive: color, emissiveIntensity: 0.25 }), o = new THREE.InstancedMesh(g, m, n), d = new THREE.Object3D(); o.frustumCulled = false; root.add(o);
  o.userData.free = () => { g.dispose(); m.dispose(); o.dispose(); };
  return (t) => {
    for (let i = 0; i < n; i++) { const k = i * 1.7, a = t * (0.16 + (i % 3) * 0.05) + k * 2.1, R = r * (0.5 + ((i * 37) % 10) / 14); d.position.set(x + Math.cos(a) * R, y + Math.sin(t * 0.5 + k) * 1.6 + (i % 4) * 1.4, z + Math.sin(a) * R); d.rotation.set(0, -a - HALF, 0); d.scale.set(1.3, 1.3 * Math.sin(t * (3 + (i % 3)) + k) * (0.4 + 0.6 * Math.max(0, Math.sin(t * 0.4 + k * 3))) * 3, 1.3); d.updateMatrix(); o.setMatrixAt(i, d.matrix); }
    o.instanceMatrix.needsUpdate = true;
  };
}
/** A striped observation blimp circles the harbour. One moving mesh, including the cabin and fins. */
function blimp(b: Builder): (t: number) => void {
  if (software) return () => {};
  const skin = new Bits(b.work), red = "#e85e47", pale = "#fff2cc", navy = "#264971";
  let start = 0;
  for (const [end, color] of [[0.21, red], [0.25, pale], [0.29, "#ffc64c"], [0.69, pale], [0.74, navy], [0.8, "#ffc64c"], [1, red]] as const) {
    const strip = new THREE.SphereGeometry(1, 16, Math.max(2, Math.ceil((end - start) * 18)), 0, Math.PI * 2, start * Math.PI, (end - start) * Math.PI);
    skin.add(strip, 0, 0, 0, color, NONE, 0, 0, -HALF, 4.2, 10, 4.2);
    strip.dispose();
    start = end;
  }
  for (const sign of [-1, 1]) {
    skin.add(bevel(3.6, 3.4, 0.35, 0.15), -8.7, sign * 2.45, 0, navy, NONE, 0, 0, -sign * 0.38);
    skin.add(bevel(3.4, 0.35, 3.8, 0.15), -8.7, 0, sign * 2.6, red, NONE, sign * 0.38);
    for (let i = 0; i < 3; i++) skin.add(puck(0.7, 0.55, 0.04, 12), i * 1.65 - 1.2, 0, sign * 3.98, [red, "#ffb628", "#3195ad"][i], NONE, 0, HALF);
  }
  skin.add(bevel(5, 1.6, 2.4, 0.4), 0.8, -4.4, 0, navy);
  skin.add(bevel(4.6, 0.75, 2.6, 0.2), 1.25, -4.3, 0, "#8ad8ec");
  const paint = new THREE.MeshLambertMaterial({ vertexColors: true });
  const craft = skin.mesh(paint, false, false);
  craft.userData.free = () => { craft.geometry.dispose(); paint.dispose(); };
  b.root.add(craft);
  return (t) => {
    const a = t * 0.036 - 0.34;
    craft.position.set(73 * Math.cos(a), 23 + Math.sin(t * 0.45), 73 * Math.sin(a));
    craft.rotation.set(0, -a - HALF, 0.045 * Math.sin(t * 0.45), "YXZ");
    craft.updateMatrix();
  };
}

/** A fair behind the park. The cars hang upright as the wheel turns. */
function ferrisWheel(b: Builder): (t: number) => void {
  if (software) return () => {};
  const x = 7, y = 16, z = b.f.hy + 31, rim = 12, wheel = new Bits(b.work), pale = "#fff1ce", blue = "#487bb5";
  for (const side of [-1, 1]) for (const leg of [-1, 1]) {
    b.of("paint").pole([x + leg * 6, 0, z + side * 4], [x, y, z + side * 2], 0.44, blue);
  }
  const cars = 12, step = Math.PI * 2 / cars;
  for (let i = 0; i < cars; i++) {
    const a = i * step;
    for (const r of [rim, rim - 1.5]) wheel.pole([r * Math.cos(a), r * Math.sin(a), 0], [r * Math.cos(a + step), r * Math.sin(a + step), 0], 0.16, pale);
    wheel.pole([0, 0, 0], [rim * Math.cos(a), rim * Math.sin(a), 0], 0.12, blue);
  }
  wheel.add(puck(2, 4.6, 0.12, 16), 0, 0, 0, "#ef6556", NONE, 0, HALF);
  wheel.add(puck(1.3, 4.8, 0.12, 16), 0, 0, 0, "#ffca4e", NONE, 0, HALF);
  const paint = new THREE.MeshLambertMaterial({ vertexColors: true });
  const frame = wheel.mesh(paint, false, false);
  const car = new Bits(b.work)
    .add(bevel(2.4, 1, 2.3, 0.28), 0, -0.5, 0)
    .add(bevel(2.15, 0.95, 2.1, 0.18), 0, 0.44, 0, "#7293b8")
    .add(bevel(2.45, 0.32, 2.35, 0.15), 0, 1, 0);
  const cabins = new THREE.InstancedMesh(car.mesh(paint).geometry, paint, cars);
  cabins.frustumCulled = false;
  const colors = ["#ee635d", "#ffcb49", "#539fc6", "#76c6ae"];
  for (let i = 0; i < cars; i++) cabins.setColorAt(i, new THREE.Color(colors[i % colors.length]));
  frame.position.set(x, y, z);
  frame.userData.free = () => { frame.geometry.dispose(); paint.dispose(); cabins.geometry.dispose(); cabins.dispose(); };
  b.root.add(frame, cabins);
  const m = new THREE.Matrix4();
  return (t) => {
    frame.rotation.z = t * 0.12;
    frame.updateMatrix();
    for (let i = 0; i < cars; i++) {
      const a = frame.rotation.z + i * step;
      cabins.setMatrixAt(i, m.makeTranslation(x + rim * Math.cos(a), y + rim * Math.sin(a) - 1, z));
    }
    cabins.instanceMatrix.needsUpdate = true;
  };
}

/** A tall lamp with a pool of light below it. */
function lamp(b: Builder, lights: Lamps, x: number, z: number, turn: number, high: number, color: string, pole = "#4a5068", power = 1): void {
  b.of("paint").pole([x, 0, z], [x, high, z], 0.08, pole); b.can("paint", x, 0.2, z, 0.2, 0.4, pole, 12);
  const dx = Math.cos(turn), dz = Math.sin(turn); b.of("paint").pole([x, high - 0.1, z], [x + dx * 1.5, high + 0.25, z + dz * 1.5], 0.05, pole); b.box("paint", x + dx * 1.7, high + 0.24, z + dz * 1.7, 0.75, 0.14, 0.34, pole, -turn);
  b.box("light", x + dx * 1.7, high + 0.15, z + dz * 1.7, 0.6, 0.05, 0.24, color, -turn);
  lights.add({ x: x + dx * 1.7, y: high + 0.1, z: z + dz * 1.7, color, size: 1.7, pool: high * 0.9, power, floor: 0 });
}
const plant = (b: Builder, o: THREE.Object3D) => { o.traverse((m) => { if (m instanceof THREE.Mesh) m.receiveShadow = true; }); b.root.add(o); };
/** Cans that hold paint, tyres, cones and other small things that lie around outside. */
function cones(b: Builder, spots: [number, number][]): void { for (const [x, z] of spots) { b.box("paint", x, 0.03, z, 0.42, 0.06, 0.42, "#2c3048"); b.of("paint").add(puck(0.04, 0.6, 0.01, 12, 0.16), x, 0.36, z, "#ff7a2e").add(puck(0.092, 0.13, 0.004, 12, 0.118), x, 0.38, z, "#fff4e4"); } }

// ---------------------------------------------------------------- a harbour at sunset

const BOXES = ["#2f7f86", "#b8503c", "#d9a441", "#35568c", "#8d9aa8", "#7a4a63", "#4f8a62"];
/** Halls where people wait for a ship. */
const HALLS: Style = {
  outside: "paint", inside: "paint", foot: "#8a93a8", top: "steel", ceiling: "#eef0ee", plain: { wall: "#efe9dc", trim: "#c65a3f", roof: "#9aa3b8" }, signs: ["splatline", "arrow", "four", "seven"], art: ["poster", "poster2", "arrow", "sun"],
  houses: [{ wall: "#f1ead9", trim: "#d2553b", roof: "#8fa7b8" }, { wall: "#dfe9ea", trim: "#2f7f9a", roof: "#b9a78c" }, { wall: "#f1e3c0", trim: "#c98a1e", roof: "#8f9aa8" }, { wall: "#e4ead8", trim: "#4f8a5a", roof: "#a89a9a" }],
  rooms: [["#f0ece0", "#d2705a", "#d8d0c4"], ["#e6f0f0", "#3f8fa8", "#c9d3d8"], ["#f4ead0", "#dba23a", "#ddd2ba"], ["#e8f0e0", "#5f9f6a", "#cdd6c6"]].map(([wall, low, floor]) => ({ wall, low, floor, on: "tiles" as const })),
};
const harbour: PlaceKind = {
  mood: "dusk", old: 26,
  options: { look: { key: "#ffbe86", power: 4.4, from: [-0.62, 0.52, -0.46], sky: "#a4b6f6", ground: "#6f6a86", fill: 1.6, haze: "#b79ac4", hazeFrom: 50, hazeTo: 200, top: "#3d4c9c", mid: "#a684bd", horizon: "#f6b99a", clouds: 0.75, stars: 0.1 }, grade: { tilt: 0 } },
  build(b, phone) {
    const { f, l } = b, { hx, hy } = f, lights = new Lamps(24); b.root.add(lights.obj);
    b.floor("tar", -hx, -hy, hx, hy, l.floorColor, -1); b.ring("tar", [9, 7.5, 26, 24], b.tone(l.floorColor, -0.03));
    const homes = new Interiors(b, HALLS); homes.floors(); let n = 2;
    f.solids.forEach((s) => {
      const high = s.z1 - s.z0;
      if (homes.draw(s)) return;
      if (s.look === "crate") return b.crate(s, "#c79a62", "#a4743f");
      if (s.kind === "ramp") { b.slope(s, "steel", "#aab2c6", "paint", "#4d5876", "#f2b632"); return; }
      if (s.look === "trunk") { b.on("steel", s, puck(s.w / 2, TREE + 3, 0.05, 20), 0, (TREE + 3) / 2, 0, "#c8553d"); return; }
      if (s.z0 > 1 && s.z0 < 2.4 && high < 0.4) { b.deck(s, "steel", "#9aa3b8", "#f2b632"); return; }
      if (s.kind === "can") {
        // A big drum with ribs and a lid.
        const c = high > 2 ? "#e8e2d4" : b.pick(["#d97a35", "#3f7fa8", "#d9b03f"]), r = s.w / 2;
        b.on("paint", s, puck(r - 0.03, high - 0.06, 0.03, 30), 0, high / 2, 0, c);
        for (let y = 0.05; y <= high; y += (high - 0.1) / Math.round(high / 0.6)) b.on("paint", s, puck(r, 0.09, 0.03, 30), 0, Math.min(high - 0.045, y), 0, b.tone(c, -0.06));
        if (high > 2) for (let k = 0; k < 4; k++) b.on("paint", s, bevel(0.03, 0.42, 0.55, 0.01), Math.cos(k * HALF) * (r - 0.035), high * 0.55, Math.sin(k * HALF) * (r - 0.035), "#d8432f", -k * HALF);
        return;
      }
      const put = (name: Stuff, g: THREE.BufferGeometry, u: number, y: number, v: number, c: string, turn = 0) => b.on(name, s, g, u, y, v, c, turn), parts = b.cut(s, 6, 2, 2.5);
      parts.forEach((p, k) => {
        const c = b.tone(BOXES[n++ % BOXES.length], (b.rnd() - 0.5) * 0.03), low = p.h < 2, along = p.w >= p.d;
        if (low) {
          // Half as high: an open box with a tarp tied over it.
          b.container(put, p.u, p.v, p.y, p.w, p.h - 0.1, p.d, c);
          put("fabric", bevel(p.w - 0.02, 0.16, p.d - 0.02, 0.07), p.u, p.y + p.h - 0.08, p.v, b.tone("#5e7fa6", (b.rnd() - 0.5) * 0.08));
          for (let i = 0; i < 3; i++) put("fabric", bevel(along ? 0.05 : p.w + 0.01, 0.17, along ? p.d + 0.01 : 0.05, 0.02), p.u + (along ? (i - 1) * p.w * 0.32 : 0), p.y + p.h - 0.082, p.v + (along ? 0 : (i - 1) * p.d * 0.32), "#ece2c8");
        } else {
          b.container(put, p.u, p.v, p.y, p.w, p.h, p.d, c);
          if (k < 2) for (const side of [1, 3]) if (s.w > 1.9 && (side === 1 ? p.v > 0 || p.d >= s.d - 0.1 : p.v <= 0.1)) b.sign(s, side, b.pick(["splatline", "drip", "blot", "drop"] as const), p.u * (side === 1 ? 1 : -1), p.y + p.h * 0.62, 0.62, "#f6f0e4");
        }
      });
      if (b.rnd() < 0.5) b.sign(s, 1, b.pick(["tag2", "face", "star"] as const), (b.rnd() - 0.5) * s.w * 0.4, s.z0 + high * 0.4, Math.min(high * 0.7, 1.5));
      if (s.d >= 1.8 && high >= 2) {
        b.sign(s, 2, n % 2 ? "seven" : "four", 0, s.z0 + high * 0.55, 0.95, "#fff0c8");
        b.sign(s, 2, "stripes", 0, s.z0 + 0.26, 0.2, "#ffc449");
      }
      b.sign(s, 0, "stripes", 0, 0.16, 0.24, "#ffffff"); b.sign(s, 2, "leak", 0, high - 0.5, 0.9, "#6b3a26");
    });
    // On the ground: lanes, numbers, arrows, drains.
    for (const s of [-1, 1]) { b.mark("seven", s * (hx - 5.4), s * 5.2, 2.6, s > 0 ? HALF : -HALF, "#f3d9b0"); b.mark("arrow", s * (hx - 9), s * -3.4, 1.7, s > 0 ? Math.PI : 0, "#f3d9b0"); b.mark("manhole", s * 4.6, s * 2.2, 0.95); b.mark("four", s * 2, s * -(hy - 2.4), 2, 0, "#f3d9b0"); }
    for (const z of [-hy + 0.35, hy - 0.35]) for (let x = -hx + 2.5; x < hx; x += 5) b.mark("stripes", x, z, 0.4, 0);
    for (const z of [-hy / 2, hy / 2]) for (let x = -hx + 1; x < hx - 1; x += 1.6) b.of("paint").quad(new THREE.Vector3(x, 0.004, z + 0.06), new THREE.Vector3(0.9, 0, 0), new THREE.Vector3(0, 0, -0.12), [0, 0, 1, 1], "#e9c48a", -1);
    // Around it: low concrete blocks with a stripe, and a rope between posts on the side of the water.
    b.edge(2.6, (x, z, turn, long, side, i) => {
      const d = side === 1 ? 0 : 0.3, px = x + (side === 0 ? d : side === 2 ? -d : 0), pz = z + (side === 3 ? -d : side === 1 ? 0.3 : 0);
      b.of("concrete").add(bevel(long - 0.05, 0.5, 0.5, 0.05), px, 0.25, pz, "#cfc6c4", -2, turn).add(bevel(long - 0.05, 0.5, 0.26, 0.05), px, 0.72, pz, "#cfc6c4", -2, turn);
      if (i % 2) b.of("paint").add(bevel(long - 0.04, 0.16, 0.275, 0.02), px, 0.78, pz, "#e5533a", -2, turn);
    });
    // The quay, with things to tie ships to.
    const Q = hy + 7.5, E = hx + 9;
    b.box("concrete", (E - hx - 26) / 2, -1.2, Q + 0.25, E + hx + 26, 2.5, 0.5, "#b8a9a8"); b.box("concrete", E + 0.25, -1.2, (Q - hy - 24) / 2, 0.5, 2.5, Q + hy + 24, "#b8a9a8");
    for (let x = -hx - 20; x < E; x += 6.5) { b.can("paint", x, 0.35, Q - 0.6, 0.2, 0.7, "#e2b13a", 14, 0.26); b.can("paint", x, 0.68, Q - 0.6, 0.34, 0.16, "#e2b13a", 14); for (let k = 0; k < 2; k++) b.of("paint").add(new THREE.TorusGeometry(0.42, 0.17, 7, 16), x + 2.4 + k * 1.05, -0.6, Q + 0.62, "#2b2c40"); }
    // Stacks of containers on the land side, and a few on the quay.
    const outer = (x: number, z: number, y: number, turn: number, c: string, sign = true) => {
      const w = 6, h = 2.6, d = 2.4, m = new THREE.Matrix4(), base = new THREE.Matrix4().makeRotationY(turn).setPosition(x, 0, z);
      b.container((name, g, u, k, v, color, t = 0) => { m.makeRotationY(t).setPosition(u, k, v).premultiply(base); b.of(name).put(g, m, color); }, 0, 0, y, w, h, d, c, y > 5);
      if (sign && b.rnd() < 0.55) for (const s of [0, Math.PI]) b.board(b.pick(["splatline", "drip", "blot", "drop"] as const), x + Math.sin(turn + s) * 1.22, y + 1.45, z + Math.cos(turn + s) * 1.22, 0.95, turn + s, "#f6f0e4");
    };
    const stack = (x: number, z: number, turn: number, high: number) => { for (let k = 0; k < high; k++) outer(x + (b.rnd() - 0.5) * 0.12, z + (b.rnd() - 0.5) * 0.12, k * 2.6, turn + (k > 1 && k === high - 1 ? (b.rnd() - 0.5) * 0.2 : 0), b.tone(b.pick(BOXES), (b.rnd() - 0.5) * 0.05)); };
    for (let x = -hx - 4; x < hx + 4; x += 6.7) { stack(x, -hy - 5, 0, 1 + Math.floor(b.rnd() * 3)); stack(x + 1, -hy - 8.6, 0, 2 + Math.floor(b.rnd() * 3)); if (!phone) stack(x + 3, -hy - 14.5, 0, 3 + Math.floor(b.rnd() * 3)); }
    for (let z = -hy + 2; z < hy + 3; z += 6.6) { stack(-hx - 5, z, HALF, 1 + Math.floor(b.rnd() * 2)); stack(-hx - 8.6, z, HALF, 2 + Math.floor(b.rnd() * 3)); }
    stack(hx + 4.4, -hy + 4, HALF, 2); stack(hx + 4.4, hy - 3, HALF, 1);
    // Cranes over the water, and a ship below them.
    const crane = (x: number, c: string, lift: number) => {
      const P = b.of("paint"), z0 = Q - 1.6, z1 = Q - 6.4, H = 17, w = 4.6, white = "#f1e7dc";
      for (const s of [-1, 1]) for (const z of [z0, z1]) { b.box("paint", x + s * w, H / 2, z, 0.7, H, 0.7, c); b.box("paint", x + s * w, 0.4, z, 1.8, 0.8, 0.9, "#3a4058"); b.box("paint", x + s * w, 2.2, z, 0.75, 1.2, 0.75, "#ffc93c"); }
      for (const s of [-1, 1]) { b.box("paint", x + s * w, H, (z0 + z1) / 2, 0.75, 0.9, 6, c); P.pole([x + s * w, 6, z1], [x + s * w, H, z0], 0.16, white); b.box("paint", x + s * 1.4, H + 0.9, Q + 6, 0.55, 0.9, 33, c); for (let z = Q - 9; z < Q + 21; z += 3) P.pole([x + s * 1.4, H + 1.3, z], [x + s * 1.4, H + 2.7, z + 1.5], 0.09, white).pole([x + s * 1.4, H + 2.7, z + 1.5], [x + s * 1.4, H + 1.3, z + 3], 0.09, white); P.pole([x + s * 1.4, H + 2.7, Q - 9], [x + s * 1.4, H + 2.7, Q + 21], 0.1, c); P.pole([x + s * 0.8, H + 8.5, z0], [x + s * 1.4, H + 2.7, Q + 19], 0.07, white).pole([x + s * 0.8, H + 8.5, z0], [x + s * 1.4, H + 2.7, Q - 9], 0.07, white).pole([x + s * w * 0.6, H, z0], [x + s * 0.6, H + 8.7, z0], 0.24, c); }
      for (const z of [z0, z1]) { b.box("paint", x, H, z, w * 2, 0.9, 0.75, c); b.box("paint", x, H * 0.45, z, w * 2, 0.4, 0.4, c); } b.box("paint", x, H + 8.6, z0, 2, 0.5, 0.8, c);
      b.box("paint", x, H - 0.4, Q + 7, 1.8, 1.6, 2, white); b.box("shiny", x, H - 0.5, Q + 5.98, 1.4, 0.8, 0.1, "#2d3d5c"); for (const s of [-1, 1]) for (const k of [-1, 1]) P.pole([x + s * 0.7, H, Q + 9 + k * 0.6], [x + s * 1.8, lift + 2.9, Q + 9 + k * 0.6], 0.03, "#2d3350"); outer(x, Q + 9, lift, 0, "#d9a441");
    };
    crane(-hx * 0.35, "#d8492f", 8.5); crane(hx * 0.62, "#2f74b0", 11.5);
    const sx = -4, sz = Q + 9.6; b.of("paint").put(bevel(60, 5, 9, 0.4), new THREE.Matrix4().makeTranslation(sx, 0, sz), "#33406b").put(bevel(60.2, 0.5, 9.2, 0.1), new THREE.Matrix4().makeTranslation(sx, 2.4, sz), "#f1e7dc").put(bevel(60.1, 1.1, 9.1, 0.1), new THREE.Matrix4().makeTranslation(sx, -1.9, sz), "#b8402f");
    for (let x = -24; x < 16; x += 6.6) for (const z of [-2.6, 0.1, 2.8]) for (let k = 0; k < 1 + Math.floor(b.rnd() * 2.6); k++) outer(sx + x, sz + z, 2.6 + k * 2.6, 0, b.tone(b.pick(BOXES), (b.rnd() - 0.5) * 0.05), false);
    b.box("paint", sx + 23.5, 7, sz, 6, 9, 7.6, "#f1e7dc"); b.box("shiny", sx + 23.4, 10, sz, 6.1, 1.1, 7.7, "#2d3d5c"); b.box("paint", sx + 23.5, 12.8, sz, 2.4, 3, 2.4, "#d8492f");
    for (const [x, z, t] of [[-hx - 1.8, -hy - 1.6, 0.8], [-hx - 1.8, hy + 1.6, -0.8], [hx + 1.8, -hy - 1.6, 2.3], [hx + 1.8, hy + 1.6, -2.3], [0, -hy - 1.8, HALF], [0, hy + 1.8, -HALF]]) lamp(b, lights, x, z, t, 6.6, "#ffcf8f", "#46506e", 0.8);
    cones(b, [[hx + 1.6, 4], [hx + 2.4, 5.1], [hx + 1.5, 6.2], [-hx + 6, hy + 2], [-hx + 7.3, hy + 2.6], [3, hy + 2.4]]);
    for (const [x, z] of [[-hx + 3, hy + 2.4], [-hx + 4.4, hy + 3.2], [7, hy + 2.2], [8.1, hy + 3], [12, hy + 2.5]]) { b.can("paint", x, 0.45, z, 0.32, 0.9, b.pick(["#3f7fa8", "#d97a35", "#5b9a62"]), 16); b.can("paint", x, 0.62, z, 0.335, 0.05, "#dfe0e8", 16); }
    b.root.add(water(-160, -120, 170, 160, -2.3, look("dusk", harbour.options.look!), () => 6, { shallow: "#5f7fa8", deep: "#3b4a82", foam: "#ffd9c2", waves: 0.8, parts: phone || software ? 40 : 80 }));
    b.root.add(skyline("city", look("dusk", harbour.options.look!), { near: 120, far: 185, high: 24, foot: -3, layers: 3, color: "#6b5a92" }));
    const airship = blimp(b), fly = gulls(b.root, 9, 4, 13, hy + 9, 17);
    return { update(_dt, t) { airship(t); fly(t); } };
  },
};

// ---------------------------------------------------------------- a skate park on a clear day

const skatepark: PlaceKind = {
  mood: "day", old: 34,
  options: { look: { key: "#fff0cf", power: 2.75, from: [-0.62, 0.66, -0.42], sky: "#a9ccff", ground: "#b0a49c", fill: 0.85, haze: "#cfe8f4", hazeFrom: 45, hazeTo: 200, clouds: 0.85 }, grade: { tilt: 0 } },
  build(b, phone) {
    const { f, l } = b, { hx, hy } = f, main = l.blockColor, pop = l.accentColor;
    b.floor("concrete", -hx, -hy, hx, hy, l.floorColor, -1); b.ring("concrete", [2.2, 2.2, 2.2, 2.2], b.tone(l.floorColor, -0.05), -0.004);
    // Big painted shapes on the floor.
    const disc = (x: number, z: number, r: number, c: string, i: number, r0 = 0, a = 0, part = Math.PI * 2) => { const g = r0 ? new THREE.RingGeometry(r0, r, 48, 1, a, part) : new THREE.CircleGeometry(r, 48, a, part); b.of("concrete").put(g.rotateX(-HALF), new THREE.Matrix4().makeTranslation(x, 0.002 + i * 0.0035, z), c, -1); g.dispose(); };
    for (const s of [-1, 1]) { disc(s * (hx - 6), s * (hy - 6), 5.6, "#ff9a7a", 1); disc(s * (hx - 6), s * (hy - 6), 3.6, "#ffd27a", 2); disc(s * (hx - 6), -s * (hy - 7), 6.6, "#6fc7c4", 0, 5.2); disc(s * (hx - 6), -s * (hy - 7), 3.4, "#f0a6c8", 2); }
    disc(0, 0, 6.8, "#f3eee6", 1, 5.9); disc(0, 0, 4.4, "#7fa8e8", 2); disc(0, 0, 2.6, "#f3eee6", 3);
    const wild = ["tag1", "tag2", "face", "star", "eyes", "skate"] as const; let k = 0;
    f.solids.forEach((s, i) => {
      const high = s.z1 - s.z0;
      if (s.look === "crate") return b.crate(s, "#dcb27c", "#5a88c8");
      if (s.kind === "ramp") return b.slope(s, "wood", "#e2bd8c", "concrete", "#d9d6d4", "#c5cad6");
      if (s.look === "trunk") { b.on("concrete", s, puck(s.w / 2, TREE + 1, 0.06, 24), 0, (TREE + 1) / 2, 0, pop); return; }
      if (s.z0 > 1 && s.z0 < 2.4 && high < 0.4) return b.deck(s, "wood", "#e2bd8c", "#c5cad6", 0.34);
      if (s.kind === "can") {
        // A piece of concrete pipe with painted bands.
        const r = s.w / 2, c = high > 2 ? "#f0b32e" : "#f2f0ee";
        b.on("concrete", s, puck(r - 0.02, high, 0.05, 32), 0, high / 2, 0, c); for (const [y, h, q] of high > 2 ? [[0.4, 0.5, "#f2f0ee"], [1.3, 0.5, "#f2f0ee"], [2.2, 0.44, "#f2f0ee"]] as const : [[0.72, 0.36, "#f27da5"]] as const) b.on("paint", s, puck(r, h, 0.02, 32), 0, y, 0, q);
        return;
      }
      if (s.w < 0.5 || s.d < 0.5) { b.on("concrete", s, bevel(s.w, high, s.d, 0.03), 0, s.z0 + high / 2, 0, "#dedbd8"); return; }
      // Smooth concrete with a coloured body and a steel lip that everybody grinds on.
      const c = i % 3 === 0 ? main : i % 3 === 1 ? "#f2f0ee" : "#58b8b4", t = 0.13;
      b.on("concrete", s, bevel(s.w - 0.05, high - t, s.d - 0.05, 0.03), 0, s.z0 + (high - t) / 2, 0, c); b.on("concrete", s, bevel(s.w - 0.02, t, s.d - 0.02, 0.02), 0, s.z1 - t / 2, 0, "#e9e5e2");
      for (const a of [-1, 1]) { b.on("steel", s, bevel(s.w, 0.1, 0.1, 0.03), 0, s.z1 - 0.038, a * (s.d / 2 - 0.05), "#d5dae6"); b.on("steel", s, bevel(0.1, 0.1, s.d, 0.03), a * (s.w / 2 - 0.05), s.z1 - 0.038, 0, "#d5dae6"); }
      for (const side of [0, 1, 2, 3]) { const wide = side % 2 ? s.w : s.d; if (b.rnd() < 0.7) { const g = wild[k++ % wild.length]; b.sign(s, side, g, (b.rnd() - 0.5) * wide * 0.2, s.z0 + (high - t) * 0.5, Math.min((high - t) * 0.86, (wide * 0.8) / 1.6)); } b.sign(s, side, "moss", wide * 0.3, 0.3, 0.6, "#7f7a78"); }
    });
    // A low wall to sit on, with holes for the grass.
    b.edge(3.4, (x, z, turn, long, side, i) => { const o = 0.35, px = x + (side === 0 ? o : side === 2 ? -o : 0), pz = z + (side === 1 ? o : side === 3 ? -o : 0); b.of("concrete").add(bevel(long - 0.03, 0.85, 0.6, 0.04), px, 0.42, pz, i % 3 ? "#e6e1dd" : pop, -2, turn); b.of("steel").add(bevel(long - 0.02, 0.09, 0.1, 0.03), px - (side === 0 ? 0.28 : side === 2 ? -0.28 : 0), 0.83, pz - (side === 1 ? 0.28 : side === 3 ? -0.28 : 0), "#d5dae6", -2, turn); }, 0.6);
    // Around it a park, and the town behind the trees.
    const G = 60; b.floor("grass", -hx - G, -hy - G, hx + G, hy + G, "#8fc05a", -2, -0.03);
    for (const [x0, z0, x1, z1] of [[hx + 3.6, -G, hx + 6.8, G], [-G - hx, hy + 9, hx + 3.6, hy + 12]]) b.floor("cobble", x0, z0, x1, z1, "#e3cda6", -2, -0.012);
    const path = (x: number, z: number) => (x > hx + 3 && x < hx + 7.4) || (z > hy + 8.4 && z < hy + 12.6 && x < hx + 7), out = (x: number, z: number, m: number) => Math.abs(x) > hx + m || Math.abs(z) > hy + m;
    if (!software) plant(b, grass(scatter(phone ? 1300 : 4200, -hx - 13, -hy - 13, hx + 13, hy + 13, (x, z, r) => (out(x, z, 1.4) && !path(x, z) ? 0.7 + r() * 0.7 : 0), 5), { color: "#5f9a3c", tip: "#c3e07a", high: 0.36 }));
    if (!software) plant(b, flowers(scatter(phone ? 60 : 200, -hx - 9, -hy - 9, hx + 9, hy + 9, (x, z, r) => (out(x, z, 1.8) && !path(x, z) && r() < 0.6 ? 1 : 0), 8)));
    const tree: TreeColors = { dark: "#3f7a3a", light: "#a8d25e", bark: "#7a5a44" }, spots = scatter(90, -hx - 34, -hy - 30, hx + 34, hy + 30, (x, z, r) => (out(x, z, 5.5) && !path(x, z) && !(x < -hx + 12 && z < -hy) ? 0.85 + r() * 0.6 : 0), 3).filter((s, i, all) => all.findIndex((o) => Math.hypot(o.x - s.x, o.z - s.z) < 5) === i).map((s) => ({ x: s.x, z: s.z, size: (s.s ?? 1) * 1.25, turn: s.x }));
    b.root.add(trees("round", spots.filter((_, i) => i % 3), tree, phone ? 0.5 : 1), trees("tall", spots.filter((_, i) => i % 3 === 0), tree, phone ? 0.5 : 1)); b.root.add(trees("bush", scatter(26, -hx - 6, -hy - 6, hx + 6, hy + 6, (x, z, r) => (out(x, z, 2.6) && !path(x, z) ? 0.8 + r() * 0.5 : 0), 12).map((s) => ({ x: s.x, z: s.z, size: s.s, turn: s.x })), tree, phone ? 0.5 : 1));
    // The wall that everybody paints, benches in steps, a truck with food, tall lights.
    const wz = -hy - 4.4, bx = -hx + 5; b.box("concrete", bx + 6, 1.9, wz, 22, 3.8, 0.5, "#eae4de"); b.box("concrete", bx + 6, 3.86, wz, 22.4, 0.22, 0.8, "#d8d2cc"); b.board("tag1", bx + 2, 1.95, wz + 0.27, 3.2, 0); b.board("skate", bx + 11, 1.9, wz + 0.27, 2.7, 0); b.board("star", bx - 3, 1.8, wz + 0.27, 2.2, 0.0); b.board("leak", bx + 6.4, 3, wz + 0.27, 1.5, 0, "#58b8b4");
    for (let i = 0; i < 4; i++) { b.box("wood", hx - 8, 0.35 + i * 0.55, -hy - 2.6 - i * 0.9, 10, 0.12, 0.8, i % 2 ? "#e2bd8c" : "#d8ad78"); b.box("concrete", hx - 8, 0.15 + i * 0.27, -hy - 2.6 - i * 0.9, 9.6, 0.3 + i * 0.55, 0.6, "#d9d4d0"); }
    const tx = hx + 9, tz = -2; b.box("shiny", tx, 1.55, tz, 2.4, 2.3, 5.2, "#ff8f7a"); b.box("shiny", tx, 1.2, tz + 3.1, 2.3, 1.6, 1.3, "#fff1e0"); b.box("shiny", tx, 1.75, tz + 3.2, 2.1, 0.7, 1.2, "#2f4468"); b.box("paint", tx, 2.75, tz, 2.6, 0.14, 5.4, "#fff1e0"); b.box("shiny", tx - 1.2, 1.75, tz - 0.3, 0.12, 1, 2.8, "#3a3048"); for (let i = 0; i < 6; i++) b.of("fabric").add(bevel(1.1, 0.05, 0.52, 0.01), tx - 1.65, 2.35, tz - 1.6 + i * 0.52, i % 2 ? "#ffffff" : "#ff6f5e", -2, 0, 0, 0.35); for (const z of [-1.7, 2.7]) for (const s of [-1, 1]) b.of("paint").add(puck(0.48, 0.3, 0.05, 18), tx + s * 1.08, 0.45, tz + z, "#2c3048", -2, 0, 0, HALF); b.board("drop", tx - 1.24, 2.1, tz + 1.8, 1, -HALF, "#fff1e0"); b.can("wood", tx - 3.4, 0.75, tz - 1.4, 0.5, 0.08, "#d8ad78"); b.of("paint").pole([tx - 3.4, 0, tz - 1.4], [tx - 3.4, 2.5, tz - 1.4], 0.04, "#e8e4e0").add(new THREE.ConeGeometry(1.35, 0.55, 8), tx - 3.4, 2.6, tz - 1.4, "#ffd35a");
    for (const [x, z] of [[-hx - 1.9, -hy - 1.9], [hx + 1.9, -hy - 1.9], [-hx - 1.9, hy + 1.9], [hx + 1.9, hy + 1.9]]) { b.of("paint").pole([x, 0, z], [x, 9, z], 0.13, "#5a6a88"); const t = Math.atan2(-x, -z); for (let r = 0; r < 2; r++) for (let c = -1; c < 2; c++) b.of("paint").add(bevel(0.62, 0.5, 0.24, 0.06), x + Math.cos(t) * c * 0.7, 9.1 + r * 0.6, z - Math.sin(t) * c * 0.7, "#e8edf4", -2, t); }
    // Flags on a rope across.
    const cloth: Cloth[] = [], fc = ["#ff7a6e", "#ffd35a", "#5fc4bf", "#7fa8f0", "#f29ac0"];
    for (const [x0, z0, x1, z1] of [[-hx - 1.9, -hy - 1.9, hx + 1.9, -hy - 1.9], [-hx - 1.9, hy + 1.9, hx + 1.9, hy + 1.9]]) { b.rope([x0, 7.6, z0], [x1, 7.6, z1], 1.6, 0.02, "#f6f2ea", 14); const n = 26; for (let i = 1; i < n; i++) { const t = i / n; cloth.push({ x: x0 + (x1 - x0) * t, y: 7.6 - 6.4 * t * (1 - t), z: z0, w: 0.62, h: 0.75, color: fc[i % 5], kind: "flag" }); } }
    if (!software) b.root.add(washing(cloth));
    const town = new Town({ street: -1, lit: 0.05, walls: ["#e8c9a4", "#d99a86", "#c8d4d8", "#e8dcc4", "#b8c8b4"], roofs: ["#b8604e", "#8a6a70", "#c47a54"], seed: 5 }); for (let i = 0; i < 34; i++) { const a = (i / 34) * 6.283, r = 62 + b.rnd() * 14; town.house({ x: Math.cos(a) * (r + 8), z: Math.sin(a) * r, w: 7 + b.rnd() * 3, d: 7 + b.rnd() * 3, top: 7 + b.rnd() * 7 }); } b.root.add(town.mesh());
    b.root.add(skyline("hills", look("day", skatepark.options.look!), { near: 105, far: 190, high: 20, foot: -4, layers: 3, color: "#7fb068" }));
    const turn = ferrisWheel(b), fly = gulls(b.root, 6, 0, 17, -8, 22, "#5a6680");
    return { update(_dt, t) { turn(t); fly(t); } };
  },
};

// ---------------------------------------------------------------- an old paint factory

/** A place to practise: walls of concrete, and every part in its own bright colour. */
const DRILL: Style = {
  outside: "concrete", inside: "paint", foot: "#8f8a88", top: "steel", ceiling: "#e8e4dc", yards: true, bands: ["#2f8f9a", "#e0a02e", "#c8503a"], plain: { wall: "#e6dccb", trim: "#f2b632", roof: "#9aa3b8" }, signs: ["works", "drop", "arrow"], art: ["poster", "poster2", "wet", "star"],
  houses: [{ wall: "#d8cdbd", trim: "#f2b632", roof: "#9aa3b8" }],
  rooms: [["#7fb4d8", "#2f6fa8"], ["#f0c66a", "#c98a1e"], ["#e79a86", "#b8452f"], ["#9fcf9a", "#3f8a52"], ["#c3a8de", "#6f4fa8"], ["#f0a8c4", "#b84a7a"]].map(([wall, low]) => ({ wall, low, floor: wall, on: "concrete" as const })),
};
const VATS = ["#e8433c", "#ffc92e", "#2f9be8", "#48c26a", "#f06ab8", "#8a5cf0"];
const factory: PlaceKind = {
  mood: "day", old: 60,
  options: { look: { key: "#ffd9a0", power: 4.2, from: [-0.7, 0.62, 0.2], sky: "#c2cdf0", ground: "#a5806a", fill: 1.15, haze: "#f2d3b0", hazeFrom: 40, hazeTo: 170, top: "#5a93cf", mid: "#a9c6de", horizon: "#ffe6c0", low: "#e8c8a4", clouds: 0.95 }, grade: { tilt: 0 } },
  build(b, phone) {
    const { f, l } = b, { hx, hy } = f, lights = new Lamps(24); b.root.add(lights.obj);
    b.floor("tiles", -hx, -hy, hx, hy, l.floorColor, -1); b.ring("tiles", [20, 20, 20, 20], b.tone(l.floorColor, -0.04));
    const brick = l.accentColor, pale = l.blockColor, puffs: [number, number, number][] = [], homes = new Interiors(b, DRILL); let k = 0; homes.floors();
    f.solids.forEach((s) => {
      const high = s.z1 - s.z0;
      if (homes.draw(s)) return;
      if (s.look === "crate") return b.crate(s, "#cfa06a", "#a8743e");
      if (s.kind === "ramp") return b.slope(s, "steel", "#b9bfcb", "brick", brick, "#ffc62e");
      if (s.look === "trunk") { b.on("brick", s, puck(s.w / 2, TREE + 6, 0.06, 20), 0, (TREE + 6) / 2, 0, brick); return; }
      if (s.z0 > 1 && s.z0 < 2.4 && high < 0.4) return b.deck(s, "steel", "#aeb5c4", "#ffc62e");
      if (s.kind === "can") {
        // A vat full of paint that ran over the edge.
        const r = s.w / 2, c = VATS[k++ % VATS.length];
        b.on("steel", s, puck(r - 0.02, high - 0.02, 0.05, 32), 0, high / 2 - 0.01, 0, "#d5d9e2"); for (const y of [0.12, high * 0.5, high - 0.2]) b.on("paint", s, puck(r, 0.1, 0.02, 32), 0, y, 0, "#8f97aa");
        b.on("shiny", s, puck(r - 0.12, 0.06, 0.02, 32), 0, high - 0.03, 0, c); for (let i = 0; i < 9; i++) { const a = b.rnd() * 6.283, h = 0.25 + b.rnd() ** 2 * (high - 0.5), w = 0.05 + b.rnd() * 0.07; b.on("shiny", s, bevel(0.05, h, w * 2, 0.02), Math.cos(a) * (r - 0.012), high - h / 2 - 0.02, Math.sin(a) * (r - 0.012), c, -a); b.on("shiny", s, bevel(0.26, 0.05, w * 2, 0.02), Math.cos(a) * (r - 0.1), high - 0.016, Math.sin(a) * (r - 0.1), c, -a); }
        return;
      }
      // Brick with corner stones and a stone top, or a big mixing tank for the high ones.
      const t = 0.16, body = high > 3 ? "steel" : "brick", c = high > 3 ? "#8fb0b8" : b.tone(brick, (b.rnd() - 0.5) * 0.05);
      b.on(body, s, bevel(s.w - 0.1, high - t, s.d - 0.1, 0.03), 0, s.z0 + (high - t) / 2, 0, c); b.on("concrete", s, bevel(s.w, t, s.d, 0.04), 0, s.z1 - t / 2, 0, pale); b.on("concrete", s, bevel(s.w - 0.02, 0.22, s.d - 0.02, 0.04), 0, s.z0 + 0.11, 0, b.tone(pale, -0.08));
      for (const a of [-1, 1]) for (const e of [-1, 1]) if (high < 3) for (let y = 0.22, j = 0; y < high - t - 0.1; y += 0.3, j++) b.on("concrete", s, bevel(j % 2 ? 0.42 : 0.26, 0.28, j % 2 ? 0.26 : 0.42, 0.03), a * (s.w / 2 - (j % 2 ? 0.21 : 0.13) + 0.001), s.z0 + y + 0.15, e * (s.d / 2 - (j % 2 ? 0.13 : 0.21) + 0.001), b.tone(pale, (b.rnd() - 0.5) * 0.05));
      else for (let y = 0.6; y < high; y += 1.2) b.on("paint", s, bevel(0.3, 0.16, 0.3, 0.03), a * (s.w / 2 - 0.15), y, e * (s.d / 2 - 0.15), "#ffc62e");
      for (const side of [0, 1, 2, 3]) {
        const wide = side % 2 ? s.w : s.d, r = b.rnd();
        b.sign(s, side, "leak", (b.rnd() - 0.5) * wide * 0.5, s.z1 - t - 0.6, 1.2, VATS[(k + side) % 6]);
        if (high > 2 && wide > 2.6) b.sign(s, side, r < 0.4 ? "works" : r < 0.6 ? "wet" : r < 0.8 ? "drop" : "poster2", 0, s.z0 + high * 0.55, r < 0.4 ? Math.min(0.8, wide / 5) : 1.2, r < 0.4 || (r > 0.6 && r < 0.8) ? "#fff3dc" : "#ffffff"); else if (r < 0.5) b.sign(s, side, "wet", wide * 0.2, s.z0 + high * 0.48, 0.8);
      }
    });
    for (const s of [-1, 1]) { b.mark("arrow", s * (hx - 8), s * 4, 1.6, s > 0 ? Math.PI : 0, "#ffd23f"); b.mark("manhole", s * 7, s * -6, 1); b.mark("wet", s * -4, s * (hy - 3), 1.5, 0); b.mark("crack", s * 9, s * 7, 2.6, 1, "#6a5648"); b.mark("crack", s * -12, s * 3, 2.2, 0.4, "#6a5648"); }
    // Pipes on a low wall.
    b.edge(3, (x, z, turn, long, side, i) => { const o = 0.32, sx = side === 0 ? 1 : side === 2 ? -1 : 0, sz = side === 1 ? 1 : side === 3 ? -1 : 0, px = x + sx * o, pz = z + sz * o; b.of("brick").add(bevel(long, 0.95, 0.44, 0.03), px, 0.47, pz, b.tone(brick, (i % 2) * 0.02), -2, turn); b.of("concrete").add(bevel(long - 0.02, 0.14, 0.62, 0.04), px, 1.01, pz, pale, -2, turn); if (i % 2) b.of("concrete").add(bevel(0.6, 1.35, 0.66, 0.05), px, 0.67, pz, pale, -2, turn); }, 0.5);
    // Halls with teeth as a roof, chimneys, tanks, pipes over the yard.
    const hall = (x: number, z: number, w: number, d: number, h: number, turn: number, name?: "works") => {
      const at = (st: Stuff, g: THREE.BufferGeometry, u: number, y: number, v: number, c: string, t = 0) => b.of(st).put(g, new THREE.Matrix4().makeRotationY(t).setPosition(u, y, v).premultiply(new THREE.Matrix4().makeRotationY(turn).setPosition(x, 0, z)), c), n = Math.round(w / 5);
      at("brick", bevel(w, h, d, 0.05), 0, h / 2, 0, b.tone(brick, -0.02)); at("concrete", bevel(w + 0.3, 0.35, d + 0.3, 0.06), 0, h, 0, pale); at("concrete", bevel(w + 0.1, 0.5, d + 0.1, 0.06), 0, 0.25, 0, b.tone(pale, -0.1));
      for (let i = 0; i < n; i++) { const u = ((i + 0.5) / n - 0.5) * w; at("paint", wedge(w / n - 0.1, d - 0.3, 0.2, 2.6), u, h + 0.1, 0, "#7d8aa0"); at("shiny", bevel(0.08, 1.9, d - 1, 0.02), u + w / n / 2 - 0.05, h + 1.4, 0, "#bfe3ee");
        for (const s of [1]) { at("concrete", bevel(w / n - 1.5, h * 0.52, 0.2, 0.03), u, h * 0.55, s * (d / 2 + 0.02), pale); at("shiny", bevel(w / n - 1.8, h * 0.46, 0.2, 0.02), u, h * 0.55, s * (d / 2 + 0.05), "#48607c"); for (const q of [-0.25, 0, 0.25]) at("paint", bevel(0.07, h * 0.46, 0.1, 0.01), u + q * (w / n - 1.8), h * 0.55, s * (d / 2 + 0.14), "#e9dcc4"); for (const q of [-0.17, 0, 0.17]) at("paint", bevel(w / n - 1.8, 0.06, 0.1, 0.01), u, h * 0.55 + q * h * 0.7, s * (d / 2 + 0.14), "#e9dcc4"); } }
      if (name) { at("paint", bevel(12.6, 3.1, 0.3, 0.1), 0, h + 2.6, d / 2 + 0.3, "#c5352f"); at("paint", bevel(12.9, 3.4, 0.2, 0.1), 0, h + 2.6, d / 2 + 0.2, "#fff0d4"); b.board("works", x + Math.sin(turn) * (d / 2 + 0.5), h + 2.6, z + Math.cos(turn) * (d / 2 + 0.5), 2.9, turn, "#fff3dc"); }
    };
    hall(0, -hy - 10, hx * 2 + 4, 9, 6, 0, "works"); hall(-hx - 10, 2, hy * 2, 9, 7.5, HALF); hall(6, hy + 13, hx * 1.5, 8, 5, Math.PI);
    const chimney = (x: number, z: number, h: number) => { b.can("brick", x, h / 2, z, 1.1, h, b.tone(brick, 0.03), 22, 1.7); for (const y of [h - 0.3, h - 1.6]) b.can("concrete", x, y, z, 1.3, 0.5, pale, 22); b.can("paint", x, h - 4, z, 1.36, 1.6, "#fff0d4", 22, 1.42); puffs.push([x, h + 0.6, z]); };
    chimney(-hx * 0.5, -hy - 13, 19); chimney(-hx * 0.5 + 6, -hy - 14, 15); chimney(-hx - 13, 14, 17);
    for (let i = 0; i < 5; i++) { const x = hx + 6.5, z = -hy + 3 + i * 6.4, c = VATS[(i + 1) % 6], h = 6 + (i % 2) * 2; b.can("steel", x, h / 2 + 1, z, 2.6, h, "#e8e6e4", 34); for (const y of [1.4, h * 0.55, h + 0.6]) b.can("paint", x, y + 0.2, z, 2.66, 0.3, "#9aa3b6", 34); b.can("shiny", x, h * 0.8 + 0.4, z, 2.64, 1.1, c, 34); b.of("paint").add(new THREE.ConeGeometry(2.7, 1, 34), x, h + 1.5, z, "#9aa3b6"); for (let q = 0; q < 6; q++) { const a = 2.2 + q * 0.38, dl = 0.7 + b.rnd() * 2.4; b.of("shiny").add(bevel(0.06, dl, 0.22, 0.03), x + Math.cos(a) * 2.63, h * 0.8 - 0.1 - dl / 2, z + Math.sin(a) * 2.63, c, -2, -a); } for (const [a, q] of [[-1.6, -1.6], [1.6, 1.6], [-1.6, 1.6], [1.6, -1.6]]) b.box("paint", x + a, 0.6, z + q, 0.4, 1.2, 0.4, "#59647e"); b.board("drop", x - 2.68, h * 0.5 + 0.6, z, 1.6, -HALF, c); }
    [["#e8433c", 5.4], ["#ffc92e", 5.8], ["#2f9be8", 6.2]].forEach(([c, y], i) => { const z = -hy - 3 + i * 0.5; b.of("shiny").pole([-hx - 6, y as number, z], [hx + 6.6, y as number, z], 0.16, c as string, -2, 12); });
    for (let x = -hx; x <= hx + 2; x += 8) { b.of("paint").pole([x, 0, -hy - 2.5], [x, 6.6, -hy - 2.5], 0.12, "#59647e"); b.box("paint", x, 5.1, -hy - 2.5, 0.2, 0.2, 1.7, "#59647e"); }
    for (let i = 0; i < 26; i++) { const side = i % 2 ? 1 : -1, x = (b.rnd() - 0.5) * hx * 1.9, z = side > 0 ? hy + 2 + b.rnd() * 3.5 : -hy - 3.8 - b.rnd() * 1.2, c = VATS[i % 6]; b.can("steel", x, 0.48, z, 0.36, 0.94, "#d5d9e2", 18); b.can("shiny", x, 0.5, z, 0.37, 0.4, c, 18); b.can("shiny", x, 0.955, z, 0.3, 0.03, c, 18); }
    for (const [x, z, t] of [[-hx + 2, -hy - 1.6, HALF], [hx - 2, -hy - 1.6, HALF], [-hx + 2, hy + 1.6, -HALF], [hx - 2, hy + 1.6, -HALF]]) lamp(b, lights, x, z, t, 5.6, "#ffe0a8", "#4d5670", 0.35);
    b.root.add(trees("round", scatter(30, -hx - 40, -hy - 40, hx + 40, hy + 40, (x, z, r) => (Math.abs(x) > hx + 21 || Math.abs(z) > hy + 21 ? 1 + r() * 0.6 : 0), 4).map((s) => ({ x: s.x, z: s.z, size: (s.s ?? 1) * 1.4, turn: s.x })), { dark: "#5b7a3a", light: "#c9c25e" }, phone ? 0.4 : 0.8)); b.floor("grass", -120, -120, 120, 120, "#a5a85e", -2, -0.06);
    b.root.add(skyline("city", look("day", factory.options.look!), { near: 95, far: 170, high: 20, foot: -4, layers: 3, color: "#b98a78" }));
    let wait = 0; return { update: (dt, _t, smoke) => { if ((wait -= dt) > 0) return; wait = 0.28; const [x, y, z] = puffs[Math.floor(Math.random() * puffs.length)]; smoke(x, y, z, 1, "#fff2e2", 1.5); } };
  },
};

// ---------------------------------------------------------------- roofs above a city at night

const STREET = -15;
const roofs: PlaceKind = {
  mood: "night", old: 30,
  options: { look: { key: "#dfe0ff", power: 3.3, from: [-0.5, 0.8, 0.3], sky: "#a6a4e6", ground: "#8a5a72", fill: 1.9, haze: "#5a4a9c", hazeFrom: 40, hazeTo: 160, top: "#1d2260", mid: "#4a3f9a", horizon: "#b56aa8", clouds: 0.4 }, grade: { tilt: 0 } },
  build(b, phone) {
    const { f, l } = b, { hx, hy } = f, lights = new Lamps(60); b.root.add(lights.obj);
    b.floor("tar", -hx, -hy, hx, hy, l.floorColor, -1); b.ring("tar", [1.2, 1.2, 1.2, 1.2], b.tone(l.floorColor, -0.05));
    const neon = ["#ff5fb0", "#4fe0ff", "#ffc64a", "#8f7bff"]; let k = 0;
    f.solids.forEach((s) => {
      const high = s.z1 - s.z0;
      if (s.look === "crate") return b.crate(s, "#c79a6a", "#96683f");
      if (s.kind === "ramp") return b.slope(s, "steel", "#aab0d0", "plaster", "#8f86b8", l.accentColor);
      if (s.look === "trunk") { b.on("steel", s, puck(s.w / 2, TREE, 0.05, 20), 0, TREE / 2, 0, "#8f86b8"); return; }
      if (s.z0 > 1 && s.z0 < 2.4 && high < 0.4) { b.deck(s, "steel", "#9aa2c4", l.accentColor); return; }
      if (s.kind === "can") {
        // A vent, or a small water tank.
        const r = s.w / 2, tank = high > 2, c = tank ? "#b98a5e" : "#c3c8dc"; b.on(tank ? "wood" : "steel", s, puck(r - 0.02, high, 0.05, 28), 0, high / 2, 0, c); for (const y of [0.2, high * 0.5, high - 0.16]) b.on("paint", s, puck(r, 0.1, 0.02, 28), 0, y, 0, tank ? "#5c5a80" : "#8d93b4"); if (!tank) for (let i = 0; i < 16; i++) b.on("paint", s, bevel(0.05, 0.36, 0.12, 0.01), Math.cos(i * 0.3927) * (r - 0.03), high * 0.72, Math.sin(i * 0.3927) * (r - 0.03), "#4c4a72", -i * 0.3927);
        return;
      }
      if (s.w < 0.5 || s.d < 0.5) { b.on("plaster", s, bevel(s.w, high, s.d, 0.03), 0, s.z0 + high / 2, 0, "#c9bde0"); return; }
      const t = 0.16, c = [l.blockColor, "#c8a8c8", "#a9b4dc"][k++ % 3]; b.on(k % 3 ? "plaster" : "brick", s, bevel(s.w - 0.08, high - t, s.d - 0.08, 0.03), 0, s.z0 + (high - t) / 2, 0, c); b.on("concrete", s, bevel(s.w, t, s.d, 0.04), 0, s.z1 - t / 2, 0, "#8f86b8");
      for (const side of [0, 1, 2, 3]) {
        const wide = side % 2 ? s.w : s.d, r = b.rnd(), glow = neon[(k + side) % 4];
        // A strip of light under the edge: you see where the corners are, also in the dark.
        const a = s.a + (side * Math.PI) / 2, far = (side % 2 ? s.d : s.w) / 2 - 0.03; b.of("light").add(bevel(0.03, 0.035, wide - 0.3, 0.01), s.x + Math.cos(a) * far, s.z1 - t - 0.05, s.y + Math.sin(a) * far, glow, -2, -a);
        if (high > 2 && wide > 2.2) { if (r < 0.35) b.sign(s, side, "poster", wide * 0.22, s.z0 + 1.25, 1.5); else if (r < 0.6) b.sign(s, side, b.pick(["tag2", "face", "eyes"] as const), 0, s.z0 + 1.1, 1.4); }
        b.sign(s, side, "leak", -wide * 0.2, s.z1 - t - 0.5, 0.9, "#4c4570");
      }
    });
    for (const s of [-1, 1]) { b.mark("ring", s * (hx - 7), 0, 7, 0, "#d9cff5"); b.mark("four", s * (hx - 7), 0, 3.4, s > 0 ? HALF : -HALF, "#d9cff5"); b.mark("manhole", s * 3, s * -5, 0.9); }
    b.edge(3, (x, z, turn, long, side, i) => { const o = 0.35, sx = side === 0 ? 1 : side === 2 ? -1 : 0, sz = side === 1 ? 1 : side === 3 ? -1 : 0; b.of("brick").add(bevel(long, 1, 0.42, 0.03), x + sx * o, 0.3, z + sz * o, "#a5688a", -2, turn); b.of("concrete").add(bevel(long - 0.02, 0.16, 0.66, 0.04), x + sx * o, 0.86, z + sz * o, "#b9aede", -2, turn); if (i % 3 === 1) { const c = neon[(i + side) % 4]; b.of("light").add(new THREE.SphereGeometry(0.11, 10, 8), x + sx * o, 1.06, z + sz * o, c); lights.add({ x: x + sx * o, y: 1.06, z: z + sz * o, color: c, size: 0.9, pool: 2.6, power: 0.5 }); } }, 0.4);
    // The house below, and around it a whole town with traffic.
    const wide = hx + 1.1, deep = hy + 1.1, gap = 6, step = 24, xs = [-wide - gap / 2 - step, -wide - gap / 2, wide + gap / 2, wide + gap / 2 + step], zs = [-deep - gap / 2 - step, -deep - gap / 2, deep + gap / 2, deep + gap / 2 + step], town = new Town({ street: STREET, lit: 0.5, haze: "#8a4a7a", walls: ["#7a5a8c", "#8a5f78", "#5e6aa0", "#a0787a", "#6a5a9a"], seed: 11 });
    town.walls(0, 0, wide * 2, deep * 2, STREET, -0.1, "#8a5a78");
    const X = [xs[0] - step, ...xs, xs[3] + step], Z = [zs[0] - step, ...zs, zs[3] + step], stops: [number, number, number][] = [];
    for (let i = 0; i + 1 < X.length; i++) for (let j = 0; j + 1 < Z.length; j++) { if (i === 2 && j === 2) continue; const x0 = X[i] + gap / 2 + 0.6, x1 = X[i + 1] - gap / 2 - 0.6, z0 = Z[j] + gap / 2 + 0.6, z1 = Z[j + 1] - gap / 2 - 0.6, nx = Math.max(1, Math.round((x1 - x0) / 9)), nz = Math.max(1, Math.round((z1 - z0) / 9)); for (let p = 0; p < nx; p++) for (let q = 0; q < nz; q++) { const w = (x1 - x0) / nx, d = (z1 - z0) / nz, x = x0 + w * (p + 0.5), z = z0 + d * (q + 0.5), top = -6 + b.rnd() ** 1.4 * 15; town.house({ x, z, w: w - 0.3 - b.rnd(), d: d - 0.3 - b.rnd(), top, roof: top > 3 ? "flat" : undefined }); if (b.rnd() < 0.3) stops.push([x, top + 1, z]); } }
    b.root.add(town.mesh(), streets(STREET, xs, zs, gap, "#4a4478")); const cars = new Traffic(STREET, xs, zs, gap, phone ? 20 : 44, 66); b.root.add(cars.obj);
    // A big sign on legs that lights the whole roof.
    const sign = (x: number, z: number, turn: number, what: "tag1" | "works" | "skate", c: string, w: number, h: number) => { const cx = Math.cos(turn), cz = -Math.sin(turn); for (const s of [-1, 1]) b.of("paint").pole([x + cx * s * w * 0.36, -5, z + cz * s * w * 0.36], [x + cx * s * w * 0.36, 4 + h, z + cz * s * w * 0.36], 0.14, "#3c3a62"); b.box("paint", x, 4 + h / 2, z, w, h, 0.4, "#2a2654", turn, 0.1); b.board(what, x + Math.sin(turn) * 0.24, 4 + h / 2, z + Math.cos(turn) * 0.24, h * 0.86, turn, "#ffffff", true); for (const s of [-1, 1]) b.of("light").add(bevel(w, 0.08, 0.08, 0.02), x + Math.sin(turn) * 0.24, 4 + h / 2 + s * h * 0.5, z + Math.cos(turn) * 0.24, c, -2, turn); lights.add({ x: x + Math.sin(turn) * 1.5, y: 4 + h / 2, z: z + Math.cos(turn) * 1.5, color: c, size: 7, pool: 0, power: 0.35 }); };
    sign(2, -hy - 4.4, 0, "tag1", "#ff5fb0", 11, 5); sign(-hx - 4.4, 5, HALF, "works", "#4fe0ff", 13, 3.4); sign(hx + 4.6, -4, -HALF, "skate", "#ffc64a", 10, 4); sign(-5, hy + 4.6, Math.PI, "works", "#8f7bff", 12, 3.2);
    b.root.add(skyline("city", look("night", roofs.options.look!), { near: 100, far: 160, high: 26, foot: STREET, layers: 3, color: "#3a3478" }));
    let wait = 0; return { update: (dt, _t, smoke) => { cars.update(dt); if ((wait -= dt) > 0 || !stops.length) return; wait = 0.35; const [x, y, z] = stops[Math.floor(Math.random() * stops.length)]; smoke(x, y, z, 1, "#b9a8e0", 1.2); } };
  },
};

// ---------------------------------------------------------------- an old village, and a camp in the woods

/** Every hedge on the field: a round body, and leaves all over it that take paint too. */
function hedges(b: Builder, colors: TreeColors, phone: boolean): void {
  const dark = colors.dark ?? "#3f7a3a", light = colors.light ?? "#a3c95c"; let i = 0;
  for (const s of b.f.solids) if (s.look === "hedge") { const [body, leaves] = hedgeShapes(s, ++i, b.tone(dark, -0.02), light, phone ? 0.45 : 1); b.on("grass", s, body, 0, 0, 0, b.tone(dark, -0.05)); body.dispose(); if (leaves) { b.on("leaves", s, leaves, 0, 0, 0, "#ffffff"); leaves.dispose(); } }
}
const treesOn = (b: Builder, kind: "round" | "pine" | "tall", colors: TreeColors, size: number, phone: boolean, lift = 0) => { const at = b.f.solids.filter((s) => s.look === "trunk").map((s, i) => ({ x: s.x, y: lift, z: s.y, size: size * (0.92 + ((i * 7) % 5) * 0.05), turn: i * 1.7 })); if (at.length) b.root.add(trees(kind, at, colors, phone ? 0.5 : 1)); };

/** Old houses in warm colours. */
const VILLAGE: Style = {
  outside: "plaster", inside: "plaster", foot: "#cfc3b2", top: "tiles", ceiling: "#f1e8d6", plain: { wall: "#e9b98e", trim: "#4f7f86", roof: "#c4684c" }, signs: ["bakery", "cafe", "sun", "poster"], art: ["poster", "poster2", "sun", "star"], rooms: HOME,
  houses: [{ wall: "#e9b98e", trim: "#4f7f86", roof: "#d08a68" }, { wall: "#d5806a", trim: "#f3e6cc", roof: "#b58a72" }, { wall: "#e6cf8a", trim: "#4a6796", roof: "#cf9a5e" }, { wall: "#a9c4b4", trim: "#a8503c", roof: "#c79a80" }, { wall: "#9fbccf", trim: "#f6ecd8", roof: "#b9a090" }, { wall: "#ece2d2", trim: "#5f7f4a", roof: "#c98468" }],
};
/** A long block of the length of a bus is a bus: wheels, two rows of windows, and lights. */
function bus(b: Builder, s: Solid, color: string): void {
  const high = s.z1 - s.z0, along = s.w >= s.d, W = along ? s.w : s.d, D = along ? s.d : s.w, turn = along ? 0 : HALF, at = (name: Stuff, w: number, h: number, d: number, p: number, y: number, q: number, c: string, r = 0.02) => b.on(name, s, bevel(w, h, d, r), along ? p : q, y, along ? q : -p, c, turn);
  at("paint", W - 0.08, high - 0.3, D - 0.08, 0, (high - 0.3) / 2 + 0.24, 0, color, 0.12); at("paint", W, 0.24, D, 0, 0.12, 0, "#33384c"); at("paint", W - 0.04, 0.16, D - 0.03, 0, high * 0.53, 0, "#fff0d4"); at("paint", W - 0.3, 0.1, D - 0.3, 0, s.z1 - 0.05, 0, b.tone(color, 0.08));
  const n = Math.round(W / 1.5);
  for (const e of [-1, 1]) {
    for (const [y, h] of [[1.42, 0.8], [high - 0.82, 0.8]]) for (let i = 0; i < n; i++) at("shiny", W / n - 0.22, h, 0.05, ((i + 0.5) / n - 0.5) * (W - 0.4), y, e * (D / 2 - 0.035), "#4a6488");
    for (const p of [-0.32, 0.32]) { const g = puck(0.5, 0.06, 0.02, 22).clone().rotateX(HALF), hub = puck(0.22, 0.07, 0.02, 16).clone().rotateX(HALF); b.on("paint", s, g, along ? p * W : e * (D / 2 - 0.03), 0.52, along ? e * (D / 2 - 0.03) : -p * W, "#23263a", turn); b.on("steel", s, hub, along ? p * W : e * (D / 2 - 0.03), 0.52, along ? e * (D / 2 - 0.03) : -p * W, "#d5d9e2", turn); g.dispose(); hub.dispose(); }
    for (const y of [1.42, high - 0.82]) at("shiny", 0.05, 0.9, D - 0.5, e * (W / 2 - 0.035), y, 0, "#4a6488"); for (const q of [-1, 1]) at("light", 0.05, 0.2, 0.34, e * (W / 2 - 0.02), 0.62, q * (D / 2 - 0.5), e > 0 ? "#fff0b0" : "#e8402f");
  }
}
const village: PlaceKind = {
  mood: "day", old: 24,
  options: { look: { key: "#ffe2ae", power: 4.3, from: [-0.66, 0.66, 0.24], sky: "#b8d0ff", ground: "#a08a6a", fill: 1.1, haze: "#e0e6e4", hazeFrom: 45, hazeTo: 190, clouds: 0.9 }, grade: { tilt: 0 } },
  build(b, phone) {
    const { f, l } = b, { hx, hy } = f, leaf: TreeColors = { dark: "#3f7440", light: "#a3c95c", bark: "#75563f" }, walls = [l.blockColor, "#e9b98e", "#d9d3c0", "#d98f74", "#b9c6b8"], homes = new Interiors(b, VILLAGE); let k = 0;
    b.floor("cobble", -hx, -hy, hx, hy, "#d8c4a2", -1); b.floor("cobble", -hx - 2, -hy - 2, hx + 2, hy + 2, "#cbb692", -2, -0.01);
    homes.floors();
    // Grass where nobody walks: patches around the trees and hedges.
    const soft = (x: number, z: number, r: number, i: number) => { const g = new THREE.CircleGeometry(r, 60), p = g.getAttribute("position"); for (let j = 1; j < p.count; j++) { const a = ((j - 1) / 60) * 6.2832, q = 1 + 0.11 * Math.sin(a * 4 + x) + 0.06 * Math.sin(a * 9 + z) + 0.03 * Math.sin(a * 21 + x); p.setXY(j, THREE.MathUtils.clamp(p.getX(j) * q + x, -hx, hx) - x, THREE.MathUtils.clamp(p.getY(j) * q - z, -hy, hy) + z); } b.of("grass").put(g.rotateX(-HALF), new THREE.Matrix4().makeTranslation(x, 0.004 + i * 0.0011, z), l.floorColor, -1); g.dispose(); };
    const green: [number, number, number][] = []; f.solids.forEach((s) => { if (s.look === "trunk") green.push([s.x, s.y, 3.4]); if (s.look === "hedge") green.push([s.x, s.y, Math.max(s.w, s.d) * 0.5 + 1]); }); green.forEach(([x, z, r], i) => soft(x, z, r, i % 9));
    if (!software) { const blades = scatter(phone ? 500 : 1700, -hx, -hy, hx, hy, (x, z, r) => (green.some(([a, c, q]) => Math.hypot(a - x, c - z) < q * 0.86) && !f.solids.some((s) => Math.abs(s.x - x) < s.w / 2 && Math.abs(s.y - z) < s.d / 2) ? 0.6 + r() * 0.6 : 0), 9); plant(b, grass(blades, { color: "#6a9440", tip: "#cfd97a", high: 0.3 })); plant(b, flowers(blades.filter((_, i) => i % 23 === 0))); }
    f.solids.forEach((s) => {
      const high = s.z1 - s.z0;
      if (homes.draw(s)) return;
      if (s.look === "crate") return b.crate(s, "#d3a56c", "#a4723e");
      if (s.look === "hedge") return;
      if (s.look === "trunk") { b.on("bark", s, trunkShape(s.w / 2 - 0.05, TREE, 1 + (Math.round(s.x + s.y * 3) & 3)), 0, 0, 0, "#9a7a62", s.x); return; }
      if (s.kind === "ramp") return b.slope(s, "wood", "#c99a66", "stone", "#cfc3b2", "#8a5c3a");
      if (s.z0 > 1 && s.z0 < 2.4 && high < 0.4 && s.w > 1) return b.deck(s, "wood", "#c99a66", "#8a5c3a", 0.36);
      if (s.kind === "can") { const r = s.w / 2; b.on("wood", s, puck(r - 0.03, high, 0.05, 26), 0, high / 2, 0, "#b9834f"); for (const y of [0.14, high * 0.33, high * 0.67, high - 0.14]) b.on("steel", s, puck(r, 0.1, 0.02, 26), 0, y, 0, "#5e6478"); return; }
      if (high > 3 && high < 4 && Math.max(s.w, s.d) > 7 && Math.min(s.w, s.d) < 5) return bus(b, s, ["#d8432f", "#2f7fb0"][k++ % 2]);
      const c = walls[k++ % walls.length], low = high < 2; b.on(low ? "stone" : "plaster", s, bevel(s.w - 0.06, high - 0.14, s.d - 0.06, 0.03), 0, (high - 0.14) / 2, 0, low ? "#cfc3b2" : c); b.on("stone", s, bevel(s.w - 0.01, 0.34, s.d - 0.01, 0.04), 0, 0.17, 0, "#b9ac9a"); b.on(low ? "concrete" : "paint", s, bevel(s.w, 0.14, s.d, 0.04), 0, s.z1 - 0.07, 0, low ? "#e2d8c8" : "#c4684c");
      if (!low) for (const side of [0, 1, 2, 3]) { const wide = side % 2 ? s.w : s.d, r = b.rnd(); if (wide > 3.4) b.sign(s, side, r < 0.3 ? "bakery" : r < 0.5 ? "cafe" : r < 0.7 ? "poster" : r < 0.85 ? "poster2" : "sun", 0, 1.55, r < 0.5 ? 0.5 : 1.2, r < 0.5 ? "#7a3f34" : "#ffffff"); b.sign(s, side, "moss", (b.rnd() - 0.5) * wide * 0.6, 0.7, 0.8, "#6b8a4a"); b.sign(s, side, "leak", (b.rnd() - 0.5) * wide * 0.6, s.z1 - 0.65, 1, "#8a6a52"); }
    });
    hedges(b, leaf, phone); treesOn(b, "round", leaf, 1.35, phone, 1.4);
    b.edge(2.6, (x, z, turn, long, side, i) => { const o = 0.3, px = x + (side === 0 ? o : side === 2 ? -o : 0), pz = z + (side === 1 ? o : side === 3 ? -o : 0); b.of("stone").add(bevel(long, 0.9, 0.5, 0.04), px, 0.44, pz, "#cabda9", -2, turn); b.of("concrete").add(bevel(long - 0.03, 0.13, 0.64, 0.04), px, 0.94, pz, "#e2d8c8", -2, turn); if (i % 4 === 2) { b.of("stone").add(bevel(0.62, 1.3, 0.62, 0.05), px, 0.65, pz, "#cabda9", -2, turn).add(new THREE.SphereGeometry(0.24, 14, 10), px, 1.5, pz, "#e2d8c8"); } }, 0.4);
    // Houses around the square, a church, washing between the walls.
    const town = new Town({ street: -0.1, lit: 0.06, walls, roofs: ["#c4684c", "#b85a44", "#d07a54", "#9a5a4c"], haze: "#3a2c1a", seed: 6 }); let i = 0;
    for (const s of [-1, 1]) { for (let x = -hx - 2; x < hx + 6; x += 7.6) { town.house({ x, z: s * (hy + 7.5), w: 6.9, d: 6.4, top: 5 + ((i * 7) % 5) * 0.8, roof: "gable" }); town.house({ x: x + 3, z: s * (hy + 17), w: 7.4, d: 7, top: 6 + ((i++ * 5) % 4), roof: "gable" }); } for (let z = -hy; z < hy + 2; z += 7.4) { town.house({ x: s * (hx + 7.5), z, w: 6.4, d: 6.7, top: 5 + ((i * 3) % 5) * 0.8, roof: "gable" }); town.house({ x: s * (hx + 17), z: z + 3, w: 7, d: 7, top: 6 + ((i++ * 5) % 4), roof: "gable" }); } }
    town.box(-hx * 0.3, 10, -hy - 20, 6, 20, 6, "#e6d6b8"); town.box(-hx * 0.3, 20.2, -hy - 20, 6.8, 0.6, 6.8, "#cdbb9c"); b.root.add(town.mesh(true)); b.of("tiles").add(new THREE.ConeGeometry(4.6, 9, 4, 1).rotateY(Math.PI / 4), -hx * 0.3, 25, -hy - 20, "#5e7a86"); b.of("shiny").pole([-hx * 0.3, 29, -hy - 20], [-hx * 0.3, 31.4, -hy - 20], 0.07, "#ffd35a"); b.can("shiny", -hx * 0.3, 16.4, -hy - 16.97, 1.35, 0.1, "#fff6e2");
    b.of("paint").add(puck(1.5, 0.12, 0.04, 30), -hx * 0.3, 16.4, -hy - 16.98, "#4a4058", -2, 0, HALF).add(puck(1.32, 0.14, 0.03, 30), -hx * 0.3, 16.4, -hy - 16.97, "#fff6e2", -2, 0, HALF).add(bevel(0.12, 1, 0.05, 0.01), -hx * 0.3, 16.8, -hy - 16.87, "#4a4058").add(bevel(0.7, 0.12, 0.05, 0.01), -hx * 0.3 + 0.3, 16.4, -hy - 16.87, "#4a4058");
    const cloth: Cloth[] = [], cc = ["#f6efe2", "#e2705a", "#6fb3c4", "#f2c25a", "#86b87a"]; for (const [x, s] of [[-hx * 0.55, -1], [hx * 0.3, -1], [-hx * 0.1, 1], [hx * 0.62, 1]]) { const z = s * (hy + 2.6); b.rope([x - 4, 4.4, z], [x + 4, 4.4, z], 0.5, 0.018, "#f0e8d8"); for (const e of [-4, 4]) b.of("wood").pole([x + e, 0, z], [x + e, 4.6, z], 0.07, "#8a5c3a"); for (let j = 0; j < 7; j++) cloth.push({ x: x - 3.1 + j * 1.03, y: 4.4 - 2 * ((j + 0.9) / 8) * (1 - (j + 0.9) / 8), z, w: 0.9, h: 1.05, color: cc[(j * 3 + i++) % 5], kind: (["sheet", "shirt", "sheet", "trousers"] as const)[j % 4] }); } if (!software) b.root.add(washing(cloth));
    b.floor("grass", -140, -140, 140, 140, "#9db362", -2, -0.12); b.root.add(skyline("hills", look("day", village.options.look!), { near: 90, far: 190, high: 26, foot: -4, layers: 4, color: "#8aa860" }));
    return { update: ((fly) => (_dt: number, t: number) => fly(t))(gulls(b.root, 8, -hx * 0.3, 22, -hy - 16, 14, "#e8e4ea")) };
  },
};

/** A house of logs, painted inside. */
const LODGE: Style = {
  outside: "wood", inside: "plaster", foot: "#a9a498", top: "tiles", ceiling: "#ecdcb8", plain: { wall: "#b98652", trim: "#7d5534", roof: "#a0705a" }, signs: ["camp"], art: ["poster", "poster2", "sun", "star"], rooms: HOME,
  houses: [{ wall: "#b98652", trim: "#f0e2c4", roof: "#a86f58" }, { wall: "#a8644a", trim: "#f0e2c4", roof: "#7f8f78" }],
};
const forest: PlaceKind = {
  mood: "day", old: 16,
  options: { look: { key: "#fff0b8", power: 4.4, from: [-0.5, 0.72, -0.48], sky: "#b4e0e8", ground: "#6f7a4a", fill: 1.05, haze: "#c4e4cf", hazeFrom: 26, hazeTo: 120, top: "#4a9ad8", mid: "#90cde8", horizon: "#eaf6d8", low: "#c4e0c0", clouds: 0.6 }, grade: { tilt: 0 } },
  build(b, phone) {
    const { f } = b, { hx, hy } = f, logs = ["#b98652", "#a8764a", "#c4925c"], pine: TreeColors = { dark: "#24594a", light: "#7fb45e", bark: "#7d5a44" }, green = b.l.floorColor, homes = new Interiors(b, LODGE);
    homes.floors(); b.floor("grass", -hx, -hy, hx, hy, green, -1); b.floor("grass", -120, -120, 120, 120, b.tone(green, -0.02), -2, -0.02);
    // A path of trampled earth through the middle, in soft pieces.
    for (let i = 0; i < 13; i++) { const x = (i / 12 - 0.5) * hx * 1.86, z = Math.sin(i * 0.9) * hy * 0.3, g = new THREE.CircleGeometry(2.1 + ((i * 7) % 4) * 0.25, 60), p = g.getAttribute("position"); for (let j = 1; j < p.count; j++) { const a = ((j - 1) / 60) * 6.2832, q = 1 + 0.1 * Math.sin(a * 5 + i) + 0.05 * Math.sin(a * 11 + i * 2) + 0.03 * Math.sin(a * 23); p.setXY(j, p.getX(j) * q * 1.25, p.getY(j) * q); } b.of("dirt").put(g.rotateX(-HALF), new THREE.Matrix4().makeTranslation(x, 0.003 + i * 0.0008, z), "#c49a6a", -1); g.dispose(); }
    const path = (x: number, z: number) => Math.abs(z - Math.sin(((x / (hx * 1.86) + 0.5) * 12) * 0.9) * hy * 0.3) < 2, free = (x: number, z: number) => !homes.under(x, z) && !f.solids.some((s) => Math.hypot(s.x - x, s.y - z) < Math.hypot(s.w, s.d) / 2 + 0.1 && Math.abs((x - s.x) * Math.cos(s.a) + (z - s.y) * Math.sin(s.a)) < s.w / 2 + 0.1 && Math.abs(-(x - s.x) * Math.sin(s.a) + (z - s.y) * Math.cos(s.a)) < s.d / 2 + 0.1);
    if (!software) { const spots = scatter(phone ? 1500 : 5200, -hx - 8, -hy - 8, hx + 8, hy + 8, (x, z, r) => (!path(x, z) && free(x, z) ? 0.55 + r() * 0.75 : 0), 5); plant(b, grass(spots, { color: "#4f8a3c", tip: "#c0dc74", high: 0.36 })); plant(b, flowers(spots.filter((_, i) => i % 29 === 0))); }
    f.solids.forEach((s) => {
      const high = s.z1 - s.z0;
      if (homes.draw(s)) return;
      if (s.look === "crate") return b.crate(s, "#c99a62", "#8f5f36");
      if (s.look === "hedge") return;
      if (s.look === "trunk") { b.on("bark", s, trunkShape(s.w / 2 - 0.06, 6, 1 + (Math.round(s.x + s.y * 3) & 3)), 0, 0, 0, "#8f705c", s.x); return; }
      if (s.kind === "ramp") return b.slope(s, "wood", "#d0a06a", "wood", "#9a6d44", "#7d5534");
      if (s.z0 > 1 && s.z0 < 2.4 && high < 0.4 && s.w > 1) return b.deck(s, "wood", "#d0a06a", "#7d5534", 0.36);
      if (s.kind === "can") { const r = s.w / 2; b.on("log", s, logShape(r - 0.02, high, 22), 0, 0, 0, "#9a7050"); b.on("wood", s, puck(r - 0.12, 0.02, 0.005, 22), 0, high - 0.004, 0, "#e2bd88"); for (const y of [0.3, high - 0.3]) b.on("fabric", s, puck(r, 0.1, 0.03, 22), 0, y, 0, "#e8d6ac"); return; }
      // A fort of round poles that stand next to each other, with a floor of planks and ropes around it.
      const r = 0.2, body = 0.1; b.on("wood", s, bevel(s.w - r * 2, high - 0.04, s.d - r * 2, 0.03), 0, high / 2 - 0.02, 0, "#7d5534");
      const post = (u: number, v: number, i: number) => b.on("log", s, logShape(r - 0.004, high - 0.12, 10), u, 0, v, b.tone(logs[i % 3], ((i * 7) % 5) * 0.012));
      for (const e of [-1, 1]) { const n = Math.round(s.w / 0.4), m = Math.round(s.d / 0.4); for (let i = 0; i < n; i++) post(((i + 0.5) / n - 0.5) * s.w, e * (s.d / 2 - r), i + (e > 0 ? 3 : 0)); for (let i = 1; i + 1 < m; i++) post(e * (s.w / 2 - r), ((i + 0.5) / m - 0.5) * s.d, i + 1); for (const y of high > 2 ? [0.55, high - 0.6] : [0.7]) { b.on("fabric", s, bevel(s.w + 0.0, 0.1, 0.05, 0.02), 0, y, e * (s.d / 2 - 0.025), "#ecdcb4"); b.on("fabric", s, bevel(0.05, 0.1, s.d, 0.02), e * (s.w / 2 - 0.025), y, 0, "#ecdcb4"); } }
      const along = s.w >= s.d, W = along ? s.w : s.d, D = along ? s.d : s.w, n = Math.round(W / 0.4); for (let i = 0; i < n; i++) b.on("wood", s, bevel(W / n - 0.02, body + 0.02, D, 0.02), along ? ((i + 0.5) / n - 0.5) * W : 0, high - (body + 0.02) / 2, along ? 0 : ((i + 0.5) / n - 0.5) * W, b.tone("#d0a06a", ((i * 13) % 7) * 0.012 - 0.03), along ? 0 : HALF);
      if (high > 2 && b.rnd() < 0.7) b.sign(s, Math.floor(b.rnd() * 4), b.pick(["camp", "poster2", "face"] as const), 0, high * 0.55, 0.8);
    });
    hedges(b, { dark: "#3a6a3a", light: "#94bd58", bark: "#75563f" }, phone); { const at = f.solids.filter((s) => s.look === "trunk").map((s, i) => ({ x: s.x, z: s.y, size: 1.12 + ((i * 7) % 5) * 0.05, turn: i * 1.7, y: 2.35 })); b.root.add(pines(at, "#1f5545", "#86b862", phone ? 0.5 : 0.85)); }
    // A fence of poles, and the forest close behind it.
    b.edge(2.4, (x, z, turn, long, side) => { const o = 0.25, px = x + (side === 0 ? o : side === 2 ? -o : 0), pz = z + (side === 1 ? o : side === 3 ? -o : 0), c = Math.cos(turn), s = Math.sin(turn); b.of("wood").pole([px - (c * long) / 2, 0, pz - (s * long) / 2], [px - (c * long) / 2, 1.25, pz - (s * long) / 2], 0.11, "#8f6640"); for (const [y, q] of [[0.45, 0.04], [0.95, -0.05]]) b.of("wood").pole([px - c * long * 0.54, y + q, pz - s * long * 0.54], [px + c * long * 0.54, y - q, pz + s * long * 0.54], 0.075, "#b98652"); });
    const lake = (x: number, z: number) => Math.hypot((x - hx * 0.2) / 22, (z - hy - 20) / 12), out = (x: number, z: number, m: number) => Math.abs(x) > hx + m || Math.abs(z) > hy + m, spots = scatter(software ? 90 : phone ? 170 : 330, -hx - 36, -hy - 36, hx + 36, hy + 36, (x, z, r) => (out(x, z, 3) && lake(x, z) > 1.12 && !(Math.abs(x + 9) < 8 && z < -hy && z > -hy - 11) ? 1 + r() * 0.8 : 0), 7).filter((s, i, all) => all.findIndex((o) => Math.hypot(o.x - s.x, o.z - s.z) < 3.2) === i);
    // Close to the fence you see every branch. What is behind that is simpler, and its shadow falls where nobody comes.
    for (const near of software ? [true] : [true, false]) {
      const mine = spots.filter((s) => out(s.x, s.z, 11) !== near), fine = phone ? 0.3 : near ? 0.6 : 0.22, put = (s: { x: number; z: number; s?: number }, k: number) => ({ x: s.x, z: s.z, size: (s.s ?? 1) * k, turn: s.x * 2 });
      const firs = mine.filter((_, i) => i % 5).map((s) => put(s, 1.05)); if (near && !software) for (const q of firs) b.of("bark").add(trunkShape(0.24, 3, 1), q.x, 0, q.z, "#8f705c", -2, q.turn, 0, 0, q.size, q.size, q.size);
      const wood = [near && !software ? pines(firs.map((q) => ({ ...q, y: 0.7 })), "#1f5545", "#7fb05e", phone ? 0.3 : 0.6, !phone) : trees("pine", firs.map((q) => ({ ...q, size: q.size * 1.28 })), pine, fine), trees("round", mine.filter((_, i) => i % 5 === 0).map((s) => put(s, 1.1)), { dark: "#4a7f3c", light: "#c4cf5a" }, fine)];
      if (!near) for (const w of wood) w.traverse((x) => { x.castShadow = false; });
      b.root.add(...wood);
    }
    b.root.add(trees("bush", scatter(40, -hx - 5, -hy - 5, hx + 5, hy + 5, (x, z, r) => (out(x, z, 1.4) ? 0.7 + r() * 0.6 : 0), 12).map((s) => ({ x: s.x, z: s.z, size: s.s, turn: s.x })), { dark: "#3a6a3a", light: "#94bd58" }, phone ? 0.4 : 0.8), rocks(scatter(24, -hx - 9, -hy - 9, hx + 9, hy + 9, (x, z, r) => (out(x, z, 1.6) ? 0.4 + r() * 0.8 : 0), 14).map((s) => ({ x: s.x, z: s.z, size: s.s, turn: s.z })), "#a8a8a4", 2, "#6f9a4a"));
    b.root.add(water(hx * 0.2 - 23, hy + 7.6, hx * 0.2 + 23, hy + 32, 0.01, look("day", forest.options.look!), (x, z) => (1 - lake(x, z)) * 4, { shallow: "#7fd0c0", deep: "#2f7f96", foam: "#ffffff", waves: 0.4, parts: phone || software ? 30 : 50 }));
    // Tents around a fire, outside the fence.
    const tent = (x: number, z: number, t: number, c: string) => { const m = new THREE.Matrix4().makeRotationY(t).setPosition(x, 0, z), put = (st: Stuff, g: THREE.BufferGeometry, u: number, y: number, v: number, col: string, tx = 0, tz = 0) => b.of(st).put(g, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(tx, 0, tz)).setPosition(u, y, v).premultiply(m), col); for (const s of [-1, 1]) { put("fabric", bevel(2.8, 0.05, 3.4, 0.01), s * 0.86, 1.05, 0, c, 0, -s * 0.9); put("fabric", bevel(0.36, 0.06, 3.42, 0.01), s * 1.5, 0.24, 0, "#fff0d4", 0, -s * 0.9); } put("wood", puck(0.05, 2.3, 0.01, 6), 0, 1.15, 1.6, "#8f6640"); put("paint", wedge(1.5, 3.1, 0, 1.9), -0.75, 0.02, 0, "#5a4a44"); put("paint", new THREE.BoxGeometry(0.01, 0.01, 0.01), 0, 0, 0, c); };
    tent(-13, -hy - 5.6, 0.5, "#e8743c"); tent(-6, -hy - 6.4, -0.4, "#3f9aa8"); const lights = new Lamps(4); b.root.add(lights.obj); const fx = -9.4, fz = -hy - 3.4; for (let i = 0; i < 6; i++) { const a = i * 1.047; b.of("wood").pole([fx + Math.cos(a) * 0.5, 0.05, fz + Math.sin(a) * 0.5], [fx, 0.6, fz], 0.07, "#6a4630"); b.of("concrete").add(new THREE.IcosahedronGeometry(0.17), fx + Math.cos(a + 0.5) * 0.75, 0.08, fz + Math.sin(a + 0.5) * 0.75, "#a8a4a0"); } lights.add({ x: fx, y: 0.5, z: fz, color: "#ff9a3c", size: 1.6, pool: 3.4, power: 1, flicker: 0.4 });
    b.of("wood").pole([-hx * 0.5 - 2.4, 0, -hy - 1.2], [-hx * 0.5 - 2.4, 4.6, -hy - 1.2], 0.14, "#8f6640").pole([-hx * 0.5 + 5, 0, -hy - 1.2], [-hx * 0.5 + 5, 4.6, -hy - 1.2], 0.14, "#8f6640"); b.box("wood", -hx * 0.5 + 1.3, 3.9, -hy - 1.2, 8, 1.3, 0.16, "#b98652"); b.board("camp", -hx * 0.5 + 1.3, 3.92, -hy - 1.1, 1.15, 0);
    b.root.add(skyline("mountains", look("day", forest.options.look!), { near: 120, far: 190, high: 44, foot: -6, layers: 3 }), skyline("forest", look("day", forest.options.look!), { near: 62, far: 105, high: 15, foot: -2, layers: 3, color: "#3f7a58" }));
    let wait = 0; const fly = gulls(b.root, 7, 0, 20, 6, 24, "#4a5a5a"); return { update: (dt, t, smoke) => { fly(t); if ((wait -= dt) > 0) return; wait = 0.2; smoke(fx, 0.9, fz, 1, "#e8e4d8", 0.5); } };
  },
};

const PLACES = { harbour, skatepark, factory, roofs, village, forest };
export const placeOf = (l: LevelDef): PlaceKind => PLACES[l.place] ?? skatepark;
