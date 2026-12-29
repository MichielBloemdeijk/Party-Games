import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { software } from "../../../core/client/device.ts";
import type { RaceState } from "../schema.ts";
import { heightAt, spot, type Track } from "../track.ts";
import { send } from "./cars/spray.ts";
import type { Seen } from "./seen.ts";

// What lies and drives on the road next to the cars: item boxes, cones, Toy Cars and the Safety Car.
// They are toys with light of their own, so that you see at 50 metres per second and at night what it is. One draw call for all of a kind.

const INK = "#1b1330", STAR = 0, WAIT = 1, BLANK = 2, CELLS = 4, MOST = 60, TOYS = 24, LOOSE = 24, DRONES = 12, GOLDS = 24;
let sheet: THREE.CanvasTexture | undefined;
/** Four little pictures in a row: the side of a box, the board of the Safety Car, and white. */
function pictures(): THREE.CanvasTexture {
  if (sheet) return sheet;
  const c = document.createElement("canvas"), g = c.getContext("2d")!, N = 128; c.width = N * CELLS; c.height = N;
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, N);
  g.fillStyle = INK; g.fillRect(0, 0, N, N); g.fillStyle = "#ffd23d"; g.beginPath(); g.roundRect(9, 9, N - 18, N - 18, 20); g.fill(); g.fillStyle = "#ffb01f"; g.beginPath(); g.roundRect(9, N * 0.62, N - 18, N * 0.38 - 9, [0, 0, 20, 20]); g.fill();
  g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 19 : 41; g[i ? "lineTo" : "moveTo"](N / 2 + Math.cos(a) * r, N / 2 + 3 + Math.sin(a) * r); } g.closePath(); g.lineJoin = "round"; g.lineWidth = 15; g.strokeStyle = INK; g.stroke(); g.fillStyle = "#fff"; g.fill();
  g.fillStyle = INK; g.fillRect(N, 0, N, N); g.fillStyle = "#ffc94a"; g.font = "900 74px 'Arial Black', Impact, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.save(); g.translate(N * 1.5, N * 0.54); g.scale(0.46, 1.25); g.fillText("WAIT", 0, 0); g.restore();
  sheet = new THREE.CanvasTexture(c); sheet.colorSpace = THREE.SRGBColorSpace; sheet.anisotropy = 4; return sheet;
}
/** Paints a shape: its colour is brighter on top, and `glow` makes it shine. */
function part(g: THREE.BufferGeometry, color: string, { at = [0, 0, 0], turn = [0, 0, 0], glow = 1, cell = BLANK }: { at?: number[]; turn?: number[]; glow?: number; cell?: number } = {}): THREE.BufferGeometry {
  let o = g.index ? g.toNonIndexed() : g; if (turn[0] || turn[1] || turn[2]) o = o.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(turn[0], turn[1], turn[2]))); o.translate(at[0], at[1], at[2]);
  const c = new THREE.Color(color), n = o.getAttribute("normal"), uv = o.getAttribute("uv"), paint = new Float32Array(n.count * 3), map = new Float32Array(n.count * 2);
  for (let i = 0; i < n.count; i++) {
    const k = (0.74 + 0.3 * n.getY(i) + 0.08 * n.getX(i)) * glow; paint[i * 3] = c.r * k; paint[i * 3 + 1] = c.g * k; paint[i * 3 + 2] = c.b * k;
    map[i * 2] = cell === BLANK ? (BLANK + 0.5) / CELLS : (cell + 0.02 + 0.96 * uv.getX(i)) / CELLS; map[i * 2 + 1] = cell === BLANK ? 0.5 : uv.getY(i);
  }
  const out = new THREE.BufferGeometry(); out.setAttribute("position", o.getAttribute("position")); out.setAttribute("color", new THREE.BufferAttribute(paint, 3)); out.setAttribute("uv", new THREE.BufferAttribute(map, 2)); return out;
}
/** A shape from the side, as thick as `wide`, with soft edges. */
const side = (points: number[][], wide: number, soft: number): THREE.BufferGeometry => { const s = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))), g = new THREE.ExtrudeGeometry(s, { depth: wide - soft * 2, bevelSize: soft, bevelThickness: soft, bevelSegments: 2 }); g.translate(0, 0, -wide / 2 + soft); return g; };
const round = (r: number, wide: number, n = 14) => new THREE.CylinderGeometry(r, r, wide, n), FLAT = [Math.PI / 2, 0, 0];

function boxShape(): THREE.BufferGeometry { return part(new RoundedBoxGeometry(1.62, 1.62, 1.62, 2, 0.16), "#ffffff", { cell: STAR, glow: 1.2 }); }
/** A fat little battery that stands up. It shines, so that you see the snake of them from far away. */
function cellShape(): THREE.BufferGeometry {
  return mergeGeometries([part(round(0.42, 0.72, 12), "#28e0a0", { at: [0, 0.5, 0], glow: 1.5 }), part(round(0.44, 0.2, 12), INK, { at: [0, 0.96, 0], glow: 1.4 }), part(round(0.44, 0.12, 12), INK, { at: [0, 0.1, 0], glow: 1.4 }), part(round(0.17, 0.2, 8), "#ffffff", { at: [0, 1.15, 0], glow: 1.3 }),
    ...[0, Math.PI].map((turn) => part(new THREE.ShapeGeometry(new THREE.Shape([[0.06, 0.3], [-0.2, -0.05], [-0.03, -0.05], [-0.08, -0.32], [0.2, 0.06], [0.03, 0.06]].map(([x, y]) => new THREE.Vector2(x, y)))), "#ffffff", { at: [0, 0.5, 0.45], glow: 1.7 }).applyMatrix4(new THREE.Matrix4().makeRotationY(turn + Math.PI / 2)))])!;
}
/** The golden one is for whoever is alone: larger, and it glows. */
function goldShape(): THREE.BufferGeometry { const g = cellShape(), c = g.getAttribute("color") as THREE.BufferAttribute; for (let i = 0; i < c.count; i++) if (c.getY(i) > c.getX(i) * 1.6 && c.getY(i) > c.getZ(i)) c.setXYZ(i, c.getY(i) * 1.25, c.getY(i) * 0.86, c.getX(i) * 0.4); return g; }
function coneShape(): THREE.BufferGeometry {
  const band = (y: number, h: number, color: string) => { const r = (v: number) => 0.62 - v * 0.33; return part(new THREE.CylinderGeometry(r(y + h), r(y), h, 14, 1, true), color, { at: [0, y + 0.14 + h / 2, 0], glow: 1.25 }); };
  return mergeGeometries([part(new RoundedBoxGeometry(1.5, 0.16, 1.5, 1, 0.06), "#ff7a1f", { at: [0, 0.08, 0], glow: 1.1 }), band(0, 0.42, "#ff7a1f"), band(0.42, 0.34, "#ffffff"), band(0.76, 0.3, "#ff7a1f"), band(1.06, 0.26, "#ffffff"), band(1.32, 0.3, "#ff7a1f"), part(new THREE.SphereGeometry(0.115, 10, 6), "#ff7a1f", { at: [0, 1.76, 0] })])!;
}
function toyShape(): THREE.BufferGeometry {
  const red = "#ff3350", wheels = [-0.72, 0.72].flatMap((x) => [-0.62, 0.62].flatMap((z) => [part(round(0.37, 0.3), INK, { at: [x, 0.37, z], turn: FLAT, glow: 1.3 }), part(round(0.2, 0.34), "#ffd23d", { at: [x, 0.37, z], turn: FLAT, glow: 1.2 })]));
  const eyes = [-0.3, 0.3].flatMap((z) => [part(new THREE.SphereGeometry(0.23, 10, 8), "#ffffff", { at: [1.13, 0.74, z], glow: 1.35 }), part(new THREE.SphereGeometry(0.12, 8, 6), INK, { at: [1.29, 0.74, z * 0.86] })]);
  return mergeGeometries([
    part(side([[-1.15, 0.32], [1.1, 0.32], [1.16, 0.7], [0.62, 0.86], [-1.18, 0.86]], 1.2, 0.09), red, { glow: 1.25 }), part(side([[-0.95, 0.86], [0.5, 0.86], [0.16, 1.32], [-0.72, 1.32]], 0.98, 0.07), "#ffffff", { glow: 1.1 }),
    part(side([[-0.8, 0.92], [0.3, 0.92], [0.07, 1.24], [-0.63, 1.24]], 1.04, 0.02), "#2b3a78"), part(new THREE.BoxGeometry(2.34, 0.06, 0.34), "#ffd23d", { at: [-0.02, 0.945, 0] }), part(new THREE.BoxGeometry(0.1, 0.18, 0.9), "#ffd23d", { at: [-1.27, 0.55, 0], glow: 1.3 }), ...wheels, ...eyes])!;
}
/** What you wind it up with. It turns around the z axis of the toy, on its back. */
const keyShape = (): THREE.BufferGeometry => mergeGeometries([part(round(0.07, 0.6, 8), "#ffd23d", { at: [0, 0.3, 0], glow: 1.3 }), ...[-1, 1].map((x) => part(new THREE.TorusGeometry(0.25, 0.085, 6, 14), "#ffd23d", { at: [x * 0.27, 0.8, 0], glow: 1.3 }))])!;
function safetyShape(): THREE.BufferGeometry {
  const wheels = [-1.55, 1.55].flatMap((x) => [-1, 1].flatMap((z) => [part(round(0.45, 0.34, 18), INK, { at: [x, 0.45, z], turn: FLAT, glow: 1.2 }), part(round(0.25, 0.38), "#cfd6ee", { at: [x, 0.45, z], turn: FLAT })]));
  const stripes = [0, 1, 2, 3].flatMap((i) => [-1.17, 1.17].map((z) => part(new THREE.PlaneGeometry(0.34, 0.42).applyMatrix4(new THREE.Matrix4().makeShear(0, 0, 0.6, 0, 0, 0)), i % 2 ? INK : "#ff8a1f", { at: [-1.1 + i * 0.6, 0.8, z], turn: [0, z < 0 ? Math.PI : 0, 0], glow: 1.35 })));
  return mergeGeometries([
    part(side([[-2.45, 0.36], [2.4, 0.36], [2.5, 0.8], [1.25, 1.1], [-2.5, 1.12]], 2.3, 0.1), "#ffffff", { glow: 1.1 }), part(side([[-2.4, 1.1], [1.15, 1.1], [0.4, 1.86], [-2.2, 1.86]], 1.96, 0.1), "#ffffff", { glow: 1.1 }), part(side([[-2.1, 1.2], [0.86, 1.2], [0.32, 1.74], [-1.98, 1.74]], 2.02, 0.02), "#26305e"),
    part(new THREE.BoxGeometry(0.12, 0.2, 2.1), "#ff3350", { at: [-2.58, 0.86, 0], glow: 1.7 }), part(new THREE.BoxGeometry(0.16, 0.24, 2.1), INK, { at: [-1, 2.02, 0] }),
    part(new RoundedBoxGeometry(0.16, 0.98, 2.5, 1, 0.06), INK, { at: [-2.35, 2.38, 0] }), part(new THREE.PlaneGeometry(2.3, 0.86), "#ffffff", { at: [-2.45, 2.38, 0], turn: [0, -Math.PI / 2, 0], cell: WAIT, glow: 1.8 }), ...wheels, ...stripes])!;
}
/** Four rotors that turn on a bar, and a hook below. It hangs above whoever it pulls. */
function droneShape(): THREE.BufferGeometry {
  const arms = [-1, 1].flatMap((x) => [-1, 1].flatMap((z) => [part(new THREE.TorusGeometry(0.56, 0.075, 6, 18), "#ffd23d", { at: [x * 1.05, 0.28, z * 1.05], turn: FLAT, glow: 1.3 }), part(round(0.12, 0.26, 8), INK, { at: [x * 1.05, 0.24, z * 1.05], glow: 1.5 }), part(new THREE.BoxGeometry(1.5, 0.12, 0.16), INK, { at: [x * 0.52, 0.14, z * 0.52], turn: [0, -x * z * Math.PI / 4, 0], glow: 1.4 })]));
  return mergeGeometries([part(new RoundedBoxGeometry(1.5, 0.62, 1.05, 2, 0.2), "#ffd23d", { glow: 1.2 }), part(new RoundedBoxGeometry(0.3, 0.34, 0.86, 1, 0.1), "#26305e", { at: [0.68, 0.02, 0], glow: 1.3 }), part(new THREE.SphereGeometry(0.1, 8, 6), "#8dffd6", { at: [0.86, 0.04, 0.22], glow: 1.6 }), part(new THREE.SphereGeometry(0.1, 8, 6), "#8dffd6", { at: [0.86, 0.04, -0.22], glow: 1.6 }),
    part(new THREE.CylinderGeometry(0.05, 0.05, 1.5, 6), "#ffffff", { at: [0, -0.95, 0] }), part(new THREE.TorusGeometry(0.2, 0.07, 6, 12, 4.4), "#ffffff", { at: [0, -1.8, 0], turn: [0, 0, 2.6], glow: 1.2 }), ...arms])!;
}
const bladeShape = (): THREE.BufferGeometry => mergeGeometries([-1, 1].flatMap((x) => [-1, 1].map((z) => part(new THREE.BoxGeometry(0.98, 0.03, 0.13), "#ffffff", { at: [x * 1.05, 0.37, z * 1.05], turn: [0, x * z, 0] }))))!;
/** A soft round spot: a shadow below things, and light below a box. */
function spotMap(): THREE.CanvasTexture { const c = document.createElement("canvas"), g = c.getContext("2d")!; c.width = c.height = 64; const f = g.createRadialGradient(32, 32, 0, 32, 32, 32); f.addColorStop(0, "#fff"); f.addColorStop(0.45, "rgba(255,255,255,.62)"); f.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = f; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); }

/** Metres from where you see the small batteries. */
const FAR = software ? 110 : 200;
interface Loose { kind: string; x: number; y: number; z: number; a: number; t: number; vx: number; vy: number }
export class Things {
  readonly obj = new THREE.Group();
  private boxes: THREE.InstancedMesh; private cells: THREE.InstancedMesh; private full: number[]; private golds: THREE.InstancedMesh; private cones: THREE.InstancedMesh; private toys: THREE.InstancedMesh; private keys: THREE.InstancedMesh; private spots: THREE.InstancedMesh; private drones: THREE.InstancedMesh; private blades: THREE.InstancedMesh; private pulls = new Map<string, number>(); private safety = new THREE.Group(); private lamps: THREE.MeshBasicMaterial[];
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private p = new THREE.Vector3(); private s = new THREE.Vector3(); private e = new THREE.Euler(); private size: number[]; private pop: number[]; private t = 0; private smooth = new Map<string, { kind: string; x: number; y: number; z: number; a: number; t: number }>(); private loose: Loose[] = []; private at = -1; private came = 0;
  private track: Track;
  constructor(scene: THREE.Scene, track: Track) {
    this.track = track; this.size = track.boxes.map(() => 1); this.pop = track.boxes.map(() => 0); this.full = track.cells.map(() => 1);
    const paint = new THREE.MeshBasicMaterial({ map: pictures(), vertexColors: true }), many = (g: THREE.BufferGeometry, n: number, m: THREE.Material = paint) => { const x = new THREE.InstancedMesh(g, m, Math.max(1, n)); x.frustumCulled = false; x.count = 0; this.obj.add(x); return x; };
    this.boxes = many(boxShape(), track.boxes.length); this.cells = many(cellShape(), track.cells.length); this.golds = many(goldShape(), GOLDS); this.cones = many(coneShape(), MOST + LOOSE); this.toys = many(toyShape(), TOYS + LOOSE); this.keys = many(keyShape(), TOYS + LOOSE);
    this.drones = many(droneShape(), DRONES); this.blades = many(bladeShape(), DRONES);
    const flat = new THREE.PlaneGeometry(1, 1); flat.rotateX(-Math.PI / 2); this.spots = many(flat, track.boxes.length + track.cells.length + MOST + TOYS + GOLDS, new THREE.MeshBasicMaterial({ map: spotMap(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 })); this.spots.renderOrder = 2;
    this.lamps = [0, 1].map(() => new THREE.MeshBasicMaterial({ color: "#ffb020" }));
    this.safety.add(new THREE.Mesh(safetyShape(), paint), ...this.lamps.map((m, i) => { const b = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.34, 0.72, 1, 0.1), m); b.position.set(-1, 2.2, i ? 0.62 : -0.62); return b; })); this.safety.visible = false;
    this.obj.add(this.safety); scene.add(this.obj);
  }
  private put(mesh: THREE.InstancedMesh, x: number, y: number, z: number, a: number, size = 1, lean = 0, tip = 0): void {
    if (mesh.count < mesh.instanceMatrix.count) mesh.setMatrixAt(mesh.count++, this.m.compose(this.p.set(x, z, y), this.q.setFromEuler(this.e.set(tip, -a, lean, "YXZ")), this.s.setScalar(Math.max(0.001, size))));
  }
  private below(x: number, y: number, z: number, size: number, color: string): void { const n = this.spots.count; this.put(this.spots, x, y, z + 0.06, 0, size); if (this.spots.count > n) this.spots.setColorAt(n, tone.set(color)); }

  /** Everybody on the track, for the Tow Drones. */
  cars: readonly Seen[] = [];
  update(state: RaceState, dt: number, eye?: THREE.Vector3): void {
    // Nothing may fill your whole screen, so what comes too close to the camera gets smaller.
    const room = (x: number, y: number, h: number, from = 6.2) => (eye ? Math.min(1, Math.max(0, (Math.hypot(x - eye.x, y - eye.z, h - eye.y) - 2.2) / (from - 2.2))) : 1);
    this.t += dt; for (const x of [this.boxes, this.cells, this.golds, this.cones, this.toys, this.keys, this.spots]) x.count = 0;
    this.track.boxes.forEach((b, i) => {
      const gone = state.taken[i] === "1"; if (gone && this.size[i] > 0.5) this.pop[i] = 0.001;
      this.size[i] = gone ? 0 : this.size[i] + (1 - this.size[i]) * Math.min(1, dt * 7);
      // A box that somebody takes jumps up and is gone. It never grows, because then it is all that you see.
      let size = this.size[i], up = 0; if (this.pop[i]) { this.pop[i] += dt; const k = this.pop[i] / 0.12; if (k > 1) this.pop[i] = 0; else { size = 0.85 * (1 - k); up = k * 2.2; } }
      size *= room(b.x, b.y, b.z + 1.4 + up, 9);
      if (size < 0.02) return;
      this.put(this.boxes, b.x, b.y, b.z + up + 1.4 + Math.sin(this.t * 3 + i) * 0.14, this.t * 1.5 + i * 0.7, size, 0.12 * Math.sin(this.t * 2 + i), 0.12 * Math.cos(this.t * 1.7 + i)); this.below(b.x, b.y, b.z, 4.2 * size, "#ffc83d");
    });
    // Small batteries hop one after the other, so the row shows which way it goes.
    this.track.cells.forEach((c, i) => {
      const k = (this.full[i] = state.cells[i] === "1" || state.stage === "lights" || state.stage === "table" || state.phase === "results" ? Math.max(0, this.full[i] - dt * 12) : Math.min(1, this.full[i] + dt * 5)), size = k * (1.6 - 0.6 * k) * room(c.x, c.y, c.z + 0.6, 7); if (size < 0.02) return; if (eye && Math.hypot(c.x - eye.x, c.y - eye.z) > FAR) return;
      this.put(this.cells, c.x, c.y, c.z + 0.3 + Math.max(0, Math.sin(this.t * 5 - i * 0.9)) * 0.45, this.t * 2.4 + i, size); this.below(c.x, c.y, c.z, 2.6 * size, "#2fffb0");
    });
    for (const [id, o] of this.smooth) if (!state.things.has(id)) { this.smooth.delete(id); if (o.kind !== "gold" && this.loose.length < LOOSE) this.loose.push({ kind: o.kind, x: o.x, y: o.y, z: o.z, a: o.a, t: 0, vx: Math.cos(o.a) * (o.kind === "toy" ? 26 : 14), vy: Math.sin(o.a) * (o.kind === "toy" ? 26 : 14) }); }
    const k = 1 - Math.exp(-dt * 22);
    for (const [id, o] of state.things) {
      let at = this.smooth.get(id); if (!at) this.smooth.set(id, (at = { kind: o.kind, x: o.x, y: o.y, z: o.z, a: o.a, t: 0 })); at.t += dt;
      const born = Math.min(1, at.t / 0.22), size = (born < 1 ? born * (1.7 - 0.7 * born) : 1) * (o.kind === "toy" ? room(at.x, at.y, at.z) : 1);
      if (o.kind === "cone") { this.put(this.cones, o.x, o.y, o.z, o.a, size); this.below(o.x, o.y, o.z, 2.6, "#140c24"); continue; }
      // They fall out of the sky one after the other, and bounce once.
      if (o.kind === "gold") { const u = Math.max(0, at.t - (+id.slice(1) % 3) * 0.09), fall = Math.max(0, 9 - u * u * 60), hop = u > 0.387 ? Math.max(0, Math.sin((u - 0.387) * 9)) * Math.exp(-(u - 0.387) * 3.5) * 1.1 : 0; this.put(this.golds, o.x, o.y, o.z + 0.35 + fall + hop + (u > 1.2 ? Math.max(0, Math.sin(this.t * 6)) * 0.4 : 0), this.t * 3, 1.5 * room(o.x, o.y, o.z + 0.6, 7)); this.below(o.x, o.y, o.z, 4.6, "#ffcf3d"); continue; }
      at.x += (o.x + Math.cos(o.a) * 3 - at.x) * k; at.y += (o.y + Math.sin(o.a) * 3 - at.y) * k; at.z += (o.z - at.z) * k; at.a = o.a;
      const hop = Math.abs(Math.sin(at.t * 17)) * 0.09, lean = Math.sin(at.t * 23) * 0.05;
      this.put(this.toys, at.x, at.y, at.z + hop, o.a, size * 1.12, lean); this.put(this.keys, at.x - Math.cos(o.a) * 0.45, at.y - Math.sin(o.a) * 0.45, at.z + hop + 1.4, o.a + at.t * 9, size * 1.1); this.below(at.x, at.y, at.z, 3.4, "#140c24");
    }
    // A Tow Drone drops onto the car, and flies off when it lets go.
    this.drones.count = this.blades.count = 0;
    for (const o of this.cars) {
      const was = this.pulls.get(o.id) ?? 0, k_ = o.p.tow > 0 ? Math.min(1, was + dt * 5) : was - dt * 2.2; if (k_ <= 0) { this.pulls.delete(o.id); continue; } this.pulls.set(o.id, k_);
      const h = o.z + o.up + 2.95 + (1 - k_) ** 2 * 9, x = o.x + Math.cos(o.aim) * (0.5 + (1 - k_) * 6), y = o.y + Math.sin(o.aim) * (0.5 + (1 - k_) * 6), size = 0.86 * (0.4 + 0.6 * k_) * room(x, y, h);
      this.put(this.drones, x, y, h, o.aim, size, -0.16 + Math.sin(this.t * 9) * 0.04, Math.sin(this.t * 7) * 0.05); this.put(this.blades, x, y, h, o.aim + (Math.floor(this.t * 40) % 2) * 0.8, size, -0.16);
    }
    send(this.drones); send(this.blades);
    // Something that was hit flies away.
    for (const o of this.loose) { o.t += dt; const h = o.z + 0.3 + 13 * o.t - 16 * o.t * o.t; o.x += o.vx * dt; o.y += o.vy * dt; if (h < o.z - 0.5) o.t = 9; else this.put(o.kind === "toy" ? this.toys : this.cones, o.x, o.y, h, o.a + o.t * 5, (1 - o.t * 0.4) * room(o.x, o.y, h), o.t * 13, o.t * 8); }
    this.loose = this.loose.filter((o) => o.t < 1);
    for (const x of [this.boxes, this.cells, this.golds, this.cones, this.toys, this.keys, this.spots]) send(x);
    this.came = Math.max(0, Math.min(1, this.came + (state.safety > 0.25 ? dt * 3 : -dt * 3.5))); this.safety.visible = this.came > 0 && this.at !== -2;
    if (this.safety.visible) {
      if (this.at < 0 || (state.safety > 0 && Math.abs(this.at - state.safetyS) > 60)) this.at = state.safetyS; this.at += state.safety > 0 ? (state.safetyS - this.at) * (1 - Math.exp(-dt * 14)) : 60 * dt;
      // It drops out of the sky in front of the leader, and jumps back up.
      const w = spot(this.track.paths[0], this.at), up = (1 - this.came) ** 2 * 16, on = Math.sin(this.t * 20) > 0; this.safety.position.set(w.x, heightAt(this.track.paths[0], this.at, 0) + up + (this.came === 1 ? Math.abs(Math.sin(this.t * 9)) * 0.05 : 0), w.y); this.safety.rotation.y = -w.a; this.safety.rotation.z = up * 0.03;
      this.lamps.forEach((m, i) => m.color.set("#ffa51f").multiplyScalar(on === !i ? 3 : 0.35));
    } else this.at = -1;
  }
  dispose(): void { this.obj.removeFromParent(); this.obj.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); }); for (const m of new Set(this.obj.children.flatMap((o) => ((o as THREE.Mesh).material ? [(o as THREE.Mesh).material as THREE.Material] : [])))) m.dispose(); for (const m of this.lamps) m.dispose(); }
}
const tone = new THREE.Color();
