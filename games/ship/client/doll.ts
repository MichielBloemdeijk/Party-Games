import * as THREE from "three";
import { play } from "../../../core/client/audio.ts";
import { GRID, SIDES } from "../deck.ts";
import { C } from "../parts.ts";
import { ROOF } from "../pieces.ts";
import type { Ship } from "../schema.ts";
import { Hand } from "./crane.ts";
import { cyl, fab, free, group, mesh } from "./kit.ts";
import type { NearShip } from "./ship.ts";
import { note } from "./sounds.ts";
import type { Orbit } from "./view.ts";

// The ship as a doll's house: the roof is off, you look in from above, and rooms come down from the sky onto the free squares.

/** Everything above this is cut away. Just over the windows. */
const CUT = 2.13;
/** Seconds that a new room falls, and how high it starts. */
const FALL = 0.62, HIGH = 7;
export interface Cell { x: number; y: number }
/** What a free square says: it is there, it fits, or your finger is on it. */
export type Glow = "idle" | "fits" | "over";
const GLOW: Record<Glow, [string, number]> = { idle: ["#7f9fe8", 0.5], fits: ["#ffc23d", 1.15], over: ["#fff0b8", 1.7] };

let tile: THREE.Texture | null = null;
/** A square with a dashed edge and a plus in it. */
function pad(): THREE.Texture {
  if (tile) return tile;
  const c = document.createElement("canvas"), g = c.getContext("2d")!; c.width = c.height = 256;
  g.fillStyle = "#000"; g.fillRect(0, 0, 256, 256); g.fillStyle = "#3a3a3a"; g.beginPath(); g.roundRect(18, 18, 220, 220, 34); g.fill();
  g.strokeStyle = "#fff"; g.lineWidth = 9; g.lineCap = "round"; g.setLineDash([24, 21]); g.beginPath(); g.roundRect(22, 22, 212, 212, 32); g.stroke();
  g.setLineDash([]); g.lineWidth = 20; g.beginPath(); g.moveTo(128, 92); g.lineTo(128, 164); g.moveTo(92, 128); g.lineTo(164, 128); g.stroke();
  tile = new THREE.CanvasTexture(c); tile.colorSpace = THREE.SRGBColorSpace; tile.anisotropy = 4; return tile;
}

export class Doll {
  open = false;
  /** Pixels of the screen that something else covers. */
  cover = { left: 0, right: 0, top: 0, bottom: 0 };
  /** The rooms that glow, and what the free squares do. */
  chosen: Cell | null = null;
  over: Cell | null = null;
  fits: (x: number, y: number) => boolean = () => false;
  /** How far the camera goes to the side, to leave place for what covers the picture. */
  readonly aside = { x: 0, y: 0 };
  /** What hangs above the cut, so it is drawn on its own, whole. */
  readonly sky = new THREE.Group();
  private obj = new THREE.Group();
  private pads: THREE.InstancedMesh;
  private ring: THREE.Mesh;
  private edges: THREE.Object3D | null = null;
  private key = "";
  private cells: Cell[] = [];
  private k = 0; private t = 0;
  private known = new Set<string>();
  private fall: { id: string; t: number; hand: Hand; hit: boolean } | null = null;
  private plane = new THREE.Vector4(); private q = new THREE.Vector4();
  private near: NearShip;
  constructor(near: NearShip) {
    this.near = near;
    this.pads = new THREE.InstancedMesh(new THREE.PlaneGeometry(C - 0.3, C - 0.3).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: pad(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), (GRID * 2 + 1) ** 2);
    this.pads.frustumCulled = false; this.pads.count = 0; this.pads.setColorAt(0, new THREE.Color());
    const s = new THREE.Shape(), h = C / 2 + 0.34, r = 0.6, path = (o: THREE.Path, k: number) => { o.moveTo(-k + r, -k); o.lineTo(k - r, -k); o.absarc(k - r, -k + r, r, -Math.PI / 2, 0, false); o.lineTo(k, k - r); o.absarc(k - r, k - r, r, 0, Math.PI / 2, false); o.lineTo(-k + r, k); o.absarc(-k + r, k - r, r, Math.PI / 2, Math.PI, false); o.lineTo(-k, -k + r); o.absarc(-k + r, -k + r, r, Math.PI, Math.PI * 1.5, false); };
    path(s, h); const hole = new THREE.Path(); path(hole, h - 0.14); s.holes.push(hole);
    this.ring = new THREE.Mesh(new THREE.ShapeGeometry(s, 10).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#ffc23d", toneMapped: false, transparent: true, depthTest: false })); this.ring.renderOrder = 6;
    this.obj.add(this.pads, this.ring); this.obj.visible = false; near.obj.add(this.obj);
  }
  /** Rooms that come down only do so when you saw the ship before them. */
  private watch(ship: Ship, color: string, dt: number): void {
    for (const id of ship.rooms.keys()) if (!this.known.has(id)) { if (this.known.size && this.open && !this.fall) { const hand = new Hand(color, 0.95); hand.close(1); this.fall = { id, t: 0, hand, hit: false }; this.sky.add(hand.obj); note(420, 0.5, "triangle", 130); } this.known.add(id); }
    for (const id of this.known) if (!ship.rooms.has(id)) this.known.delete(id);
    const f = this.fall; if (!f) return;
    const r = ship.rooms.get(f.id), box = this.near.boxOf(f.id);
    if (!r || !this.open || f.t > FALL + 0.9) { if (box) { box.position.y = 0; box.traverse((o) => { o.layers.set(0); }); } this.near.hush(null); free(f.hand.obj); this.fall = null; return; }
    if (!box) return;
    f.t += dt; const k = Math.min(1, f.t / FALL), up = f.t < FALL ? HIGH * (1 - k * k) : 0, away = Math.max(0, f.t - FALL);
    box.position.y = up; box.traverse((o) => { o.layers.set(up > 0 ? 1 : 0); });
    // Its furniture is in the box, until the box is open.
    this.near.hush(up > 0 ? r : null);
    f.hand.obj.position.set(r.x * C, ROOF + up + away * away * 26, r.y * C); f.hand.obj.rotation.y = Math.PI; f.hand.close(1 - Math.min(1, away * 6)); f.hand.obj.traverse((o) => { o.layers.set(1); });
    if (k === 1 && !f.hit) { f.hit = true; this.k = 1; play("smash", 0.8); note(70, 0.35, "square", 40); setTimeout(() => { note(523, 0.09); note(784, 0.16); }, 160); this.dust(r.x * C, r.y * C); }
  }
  dust: (x: number, z: number) => void = () => {};
  update(ship: Ship, color: string, dt: number, tall: boolean): Orbit | null {
    this.t += dt; this.watch(ship, color, dt);
    this.obj.visible = this.open;
    if (!this.open) { this.key = ""; return null; }
    const rooms = [...ship.rooms.values()], key = rooms.map((r) => `${r.x},${r.y}`).join(" ");
    if (key !== this.key) { this.key = key; this.build(rooms); }
    // The free squares breathe, and the one under your finger comes up.
    const m = new THREE.Matrix4(), c = new THREE.Color(), v = new THREE.Vector3(), one = new THREE.Vector3(), turn = new THREE.Quaternion();
    this.cells.forEach((q, i) => {
      const on = !!this.over && this.over.x === q.x && this.over.y === q.y, fit = this.fits(q.x, q.y), [col, k] = GLOW[on && fit ? "over" : fit ? "fits" : "idle"], wave = fit ? 0.82 + 0.18 * Math.sin(this.t * 4 - (q.x + q.y) * 0.8) : 0.8;
      this.pads.setMatrixAt(i, m.compose(v.set(q.x * C, on && fit ? 0.12 : 0.02, q.y * C), turn, one.setScalar(on && fit ? 1.05 : 1))); this.pads.setColorAt(i, c.set(col).multiplyScalar(k * wave));
    });
    this.pads.count = this.cells.length; this.pads.instanceMatrix.needsUpdate = true; this.pads.instanceColor!.needsUpdate = true;
    const s = this.chosen; this.ring.visible = !!s; if (s) { this.ring.position.set(s.x * C, CUT - 0.02, s.y * C); this.ring.scale.setScalar(1 + 0.012 * Math.sin(this.t * 6)); }
    // Everything has to fit between what covers the picture.
    let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const q of [...rooms, ...this.cells]) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
    const o = this.cover, W = innerWidth, H = innerHeight, w = Math.max(120, W - o.left - o.right), h = Math.max(120, H - o.top - o.bottom), fov = 32, half = Math.tan((fov * (tall ? 1.25 : 1) * Math.PI) / 360), pitch = 1.16;
    const far = Math.max((((x1 - x0 + 1) * C + 0.4) / 2 / half) * (H / w), ((((y1 - y0 + 1) * C) * Math.sin(pitch) + 1) / 2 / half) * (H / h)) + 1.2;
    const go = 1 - Math.exp(-dt * 7), to = { x: (o.left - o.right) / 2, y: (o.top - o.bottom) / 2 }, mid = { x: ((x0 + x1) / 2) * C, y: ((y0 + y1) / 2) * C, far };
    if (!this.at) { this.at = { ...mid, far: far * 0.55 }; this.aside.x = to.x; this.aside.y = to.y; }
    const a = this.at; a.x += (mid.x - a.x) * go; a.y += (mid.y - a.y) * go; a.far += (mid.far - a.far) * go; this.aside.x += (to.x - this.aside.x) * go; this.aside.y += (to.y - this.aside.y) * go;
    this.k *= Math.exp(-dt * 9); const shake = this.k * 0.09 * Math.sin(this.t * 60);
    return { yaw: -Math.PI / 2, pitch, far: a.far, x: a.x, y: a.y, z: 0.7 + shake, fov };
  }
  private at: { x: number; y: number; far: number } | null = null;
  close(): void { this.open = false; this.at = null; this.chosen = this.over = null; }
  /** The free squares, and an edge of cardboard on all walls that are cut through. */
  private build(rooms: readonly Cell[]): void {
    const has = (x: number, y: number) => rooms.some((r) => r.x === x && r.y === y), g = group(), card = fab("#e9d3a6", "card"), IN = C / 2 - 0.05, OUT = C / 2 + 0.2, B = 0.45;
    this.cells = [];
    for (let y = -GRID; y <= GRID; y++) for (let x = -GRID; x <= GRID; x++) if (!has(x, y) && SIDES.some(([a, b]) => has(x + a, y + b))) this.cells.push({ x, y });
    const lay = (s: THREE.Shape, x: number, z: number, turn = 0) => { const q = mesh(new THREE.ShapeGeometry(s, 8).rotateX(-Math.PI / 2), card, [x, CUT - 0.025, z], [0, turn, 0]); q.castShadow = false; g.add(q); };
    const strip = (a: number, b: number) => { const s = new THREE.Shape(); s.moveTo(a, -OUT); s.lineTo(b, -OUT); s.lineTo(b, -IN); s.lineTo(a, -IN); s.closePath(); return s; };
    const corner = new THREE.Shape(); corner.moveTo(IN, -IN); corner.lineTo(IN, -(C / 2 - B)); corner.lineTo(OUT, -(C / 2 - B)); corner.absarc(C / 2 - B, -(C / 2 - B), B + 0.2, 0, -Math.PI / 2, true); corner.lineTo(C / 2 - B, -IN); corner.closePath();
    for (const r of rooms) SIDES.forEach(([dx, dy]) => {
      if (has(r.x + dx, r.y + dy)) return;
      // The strip is drawn for the wall on the side of +z, and turned.
      const turn = Math.atan2(dx, dy), [sx, sy] = [dy, -dx], left = has(r.x - sx, r.y - sy) || has(r.x - sx + dx, r.y - sy + dy), right = has(r.x + sx, r.y + sy) || has(r.x + sx + dx, r.y + sy + dy);
      lay(strip(left ? -C / 2 : -C / 2 + B, right ? C / 2 : C / 2 - B), r.x * C, r.y * C, turn);
      if (!right) lay(corner, r.x * C, r.y * C, turn);
    });
    for (const [x, z] of this.near.stands) { if (!rooms.some((r) => Math.abs(x - r.x * C) < C / 2 + 0.2 && Math.abs(z - r.y * C) < C / 2 + 0.2)) continue; const q = mesh(cyl(0.17, 0.17, 0.02, 20), fab("#c98f55", "wood"), [x, CUT - 0.022, z]); q.castShadow = false; g.add(q); }
    if (this.edges) free(this.edges); this.edges = g; this.obj.add(g);
  }
  /** Everything that somebody can choose: the rooms, and the free squares around them. */
  get squares(): readonly Cell[] { return this.cells; }
  /** Where a square is on the screen, and how large. */
  place(camera: THREE.PerspectiveCamera, q: Cell): { x: number; y: number; size: number } {
    const at = (d: number) => { const v = new THREE.Vector3((q.x + d) * C, 0.1, q.y * C).project(camera); return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (0.5 - v.y * 0.5) * innerHeight }; }, a = at(-0.5), b = at(0.5);
    return { ...at(0), size: Math.hypot(a.x - b.x, a.y - b.y) };
  }
  /** The square of the grid at a point on the screen. */
  cell(camera: THREE.PerspectiveCamera, x: number, y: number): Cell | null {
    const ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), camera);
    const o = ray.ray.origin, d = ray.ray.direction; if (d.y > -0.05) return null;
    const at = (h: number) => { const k = (h - o.y) / d.y; return { x: Math.round((o.x + d.x * k) / C), y: Math.round((o.z + d.z * k) / C) }; }, floor = at(0.1);
    return Math.abs(floor.x) <= GRID && Math.abs(floor.y) <= GRID ? floor : null;
  }
  /** Lets the picture begin right under the ceiling: the front of what the camera sees becomes the cut. */
  cut(cam: THREE.PerspectiveCamera): void {
    const P = cam.projectionMatrix.elements, inv = cam.matrixWorldInverse.copy(cam.matrixWorld).invert(), n = new THREE.Vector3(0, -1, 0).transformDirection(inv), p = new THREE.Vector3(0, CUT, 0).applyMatrix4(inv), c = this.plane.set(n.x, n.y, n.z, -n.dot(p)), q = this.q;
    q.set((Math.sign(c.x) + P[8]) / P[0], (Math.sign(c.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]); c.multiplyScalar(2 / c.dot(q));
    P[2] = c.x; P[6] = c.y; P[10] = c.z + 1; P[14] = c.w;
  }
}
