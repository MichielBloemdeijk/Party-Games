import * as THREE from "three";
import { GRID, LID, PIPE, RING, STEP, courseOf, lidOpen, pointAt, type Course } from "../course.ts";
import type { ShipState } from "../schema.ts";
import type { World } from "./derby.ts";
import { software } from "../../../core/client/device.ts";
import { ball, box, clear, cyl, fab, free, fuse, glow, group, mat, melt, mesh, random, ring, sign } from "./kit.ts";
import { part } from "./models.ts";
import { lump, orbs, planetMat, road, type Road } from "./track.ts";

const GROUND = -7, WIDE = 34, GOLD = new THREE.Color();
const PLANETS = ["#e8896b", "#7fb069", "#6fa8dc", "#e8c547", "#c08bd6", "#f2a7bf", "#64c2b0", "#d9a066"];

/** One shape many times, so that a whole course is only a few things to draw. */
export function many(geo: THREE.BufferGeometry, m: THREE.Material, list: { x: number; y: number; z?: number; a?: number; size?: number | [number, number, number]; color?: string; tilt?: number }[]): THREE.InstancedMesh {
  const o = new THREE.InstancedMesh(geo, m, Math.max(1, list.length)), d = new THREE.Object3D(), c = new THREE.Color();
  d.rotation.order = "YXZ";
  list.forEach((p, i) => {
    d.position.set(p.x, p.z ?? 0, p.y);
    d.rotation.set(p.tilt ?? 0, p.a ?? 0, 0);
    if (Array.isArray(p.size)) d.scale.set(...p.size); else d.scale.setScalar(p.size ?? 1);
    d.updateMatrix();
    o.setMatrixAt(i, d.matrix);
    if (p.color) o.setColorAt(i, c.set(p.color));
  });
  o.count = list.length;
  o.frustumCulled = false;
  return o;
}
export function picture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
/** A strip on the ground along points, with a picture that repeats every `each` metres. */
function strip(points: { x: number; y: number; a: number }[], step: number, wide: number, map: THREE.Texture, each: number, opacity: number, z: number, color = "#ffffff"): THREE.Mesh {
  const g = new THREE.BufferGeometry(), at: number[] = [], uv: number[] = [], index: number[] = [];
  points.forEach((p, i) => {
    for (const s of [1, -1]) { at.push(p.x + Math.cos(p.a) * wide * s, z, p.y - Math.sin(p.a) * wide * s); uv.push(s > 0 ? 0 : 1, (i * step) / each); }
    if (i) { const k = i * 2; index.push(k - 2, k, k - 1, k - 1, k, k + 1); }
  });
  g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map, color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }));
  m.frustumCulled = false;
  return m;
}

/** The way to the toilet: a strip of paper through space, with everything that stands along it. */
export class RaceWorld implements World {
  readonly obj = new THREE.Group();
  readonly course: Course;
  private boxes: THREE.InstancedMesh;
  private papers: THREE.InstancedMesh;
  private lids: { obj: THREE.Object3D; lamp: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> }[] = [];
  private water: THREE.Mesh;
  private d = new THREE.Object3D();
  private size = new Map<string, number>();
  private way: Road;
  private rocks: ReturnType<typeof orbs>[];
  private view = new THREE.Frustum();
  private clip = new THREE.Matrix4();
  private bounds = new THREE.Sphere();
  private hoops: { x: number; y: number; z: number; a: number; tilt: number }[] = [];
  private lit: number[] = [];
  private seat: THREE.InstancedMesh;
  private shine: THREE.InstancedMesh;
  private film: THREE.InstancedMesh;

  constructor(state: ShipState) {
    const c = (this.course = courseOf(state.course)), rng = random(state.course + 3), start = c.line[0];
    const grid = Array.from({ length: GRID / STEP }, (_, n) => pointAt(c, n * STEP - GRID));
    this.way = road([...grid, ...c.line], STEP, WIDE, GROUND); this.obj.add(this.way.obj);

    // Planets lie half under the course, so nothing hides behind them.
    const planets = c.rocks.slice(0, c.planets), belts: Parameters<typeof many>[2] = [], skin = planetMat();
    planets.forEach((p) => { if (rng() < 0.4) belts.push({ x: p.x, y: p.y, z: -p.r * 0.57 - 2, tilt: Math.PI / 2 + 0.16, size: p.r * 1.5, color: PLANETS[Math.floor(rng() * PLANETS.length)] }); });
    this.rocks = [
      orbs(ball(1, software ? 32 : 60), skin, planets.map((p, i) => ({ x: p.x, y: p.y, z: -p.r * 0.57, size: p.r * 1.155, color: PLANETS[(i * 3 + state.course) % PLANETS.length], make: i * 4 + ((i + state.course) % 3), a: rng() * 6, tilt: rng() * 2 - 1 }))),
      orbs(lump(state.course), skin, c.rocks.slice(c.planets).map((p, i) => ({ x: p.x, y: p.y, z: -0.5, a: rng() * 6, tilt: rng() * 6, size: p.r * 1.02, color: ["#a598b4", "#b8a294", "#8f97bd"][Math.floor(rng() * 3)], make: i * 4 }))),
    ];
    this.obj.add(...this.rocks.map((q) => q.mesh), many(new THREE.TorusGeometry(1, 0.07, 10, 72).scale(1, 1, 0.3), fab("#ffffff", "felt"), belts));
    // Rings to fly through: the seats of very large toilets.
    // They lean towards the camera, or some of them would only be a line.
    const rings = c.rings.map((r) => { const n = new THREE.Vector3(Math.sin(r.a) * 0.75, 0.857, Math.cos(r.a) * 0.75 - 0.515).normalize(); return { x: r.x, y: r.y, z: 1, a: Math.atan2(n.x, n.z), tilt: -Math.asin(n.y) }; });
    // One that somebody flies through lights up, and jumps.
    this.hoops = rings; this.lit = rings.map(() => 0);
    this.seat = many(new THREE.TorusGeometry(RING + 1, 1.25, 14, 48), fab("#ffffff", "china"), rings); this.shine = many(new THREE.TorusGeometry(RING - 0.5, 0.34, 8, 48), new THREE.MeshBasicMaterial(), rings.map((r) => ({ ...r, color: "#ffffff" })));
    this.film = many(new THREE.CircleGeometry(RING - 0.5, 40), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, map: picture(128, 128, (g) => { const q = g.createRadialGradient(64, 64, 8, 64, 64, 64); q.addColorStop(0, "#000000"); q.addColorStop(0.6, "#1a1408"); q.addColorStop(1, "#8a6a38"); g.fillStyle = q; g.fillRect(0, 0, 128, 128); }) }), rings.map((r) => ({ ...r, color: "#ffffff" })));
    this.obj.add(this.seat, this.shine, this.film);

    this.boxes = new THREE.InstancedMesh(box(3.4, 3.4, 3.4, 0.5), new THREE.MeshStandardMaterial({ roughness: 0.35, map: picture(128, 128, (g) => {
      g.fillStyle = "#ffd166"; g.fillRect(0, 0, 128, 128); g.strokeStyle = "#ff8fb3"; g.lineWidth = 14; g.strokeRect(5, 5, 118, 118);
      Object.assign(g, { fillStyle: "#161b29", font: "900 92px system-ui, sans-serif", textAlign: "center", textBaseline: "middle" }); g.fillText("?", 64, 70);
    }) }), 80);
    const roll = melt(group(mesh(cyl(1.9, 1.9, 3, 24), mat("#ffffff", { roughness: 0.9 })), mesh(cyl(0.75, 0.75, 3.06, 16), mat("#a5744a", { roughness: 0.9 })), mesh(cyl(0.55, 0.55, 3.1, 16), mat("#3a2b22", { roughness: 0.9 })), mesh(box(0.1, 3, 5.2, 0.01), mat("#ffffff", { roughness: 0.9 }), [1.86, 0, 2.6], [0, 0.12, 0])))[0];
    this.papers = new THREE.InstancedMesh(roll.geo, roll.mat, 60);
    this.boxes.frustumCulled = this.papers.frustumCulled = false;
    this.obj.add(this.boxes, this.papers);

    // Shortcuts.
    const arrow = picture(128, 128, (g) => { g.lineWidth = 22; g.lineJoin = g.lineCap = "round"; g.strokeStyle = "#ffffff"; g.beginPath(); g.moveTo(30, 88); g.lineTo(64, 48); g.lineTo(98, 88); g.stroke(); });
    for (const q of c.cuts) {
      const s = Math.sin(q.a), k = Math.cos(q.a), pipe = q.kind === "pipe", from = pipe ? -26 : -14, to = pipe ? 4 : q.long, n = Math.max(2, Math.round((to - from) / 6)), pts = Array.from({ length: n + 1 }, (_, i) => { const l = from + ((to - from) * i) / n; return { x: q.x + s * l, y: q.y + k * l, a: q.a }; });
      this.obj.add(strip(pts, (to - from) / n, pipe ? 4 : 5, arrow, 10, 0.75, GROUND + 1, pipe ? "#7dffa8" : "#ff9f6b"));
      const note = sign(pipe ? 15 : 17, 4.4, [pipe ? "SEWER" : "SMALL SHIPS"], "#161b29", pipe ? "#7dffa8" : "#ff9f6b");
      note.position.set(q.x - s * 4 - k * (pipe ? 13 : 19), 6, q.y - k * 4 + s * (pipe ? 13 : 19));
      note.rotation.set(-1, Math.PI, 0, "YXZ");
      this.obj.add(note);
      if (!pipe) continue;
      const tube = mesh(new THREE.CylinderGeometry(PIPE + 1.2, PIPE + 1.2, q.long, 26, 1, true), clear("#58d68d", 0.3, { side: THREE.DoubleSide }), [q.x + (s * q.long) / 2, 0, q.y + (k * q.long) / 2]);
      tube.rotation.set(Math.PI / 2, 0, -q.a, "YXZ");
      tube.rotation.set(Math.PI / 2, q.a, 0, "YXZ");
      const hoops = Array.from({ length: Math.floor(q.long / 24) + 1 }, (_, i) => ({ x: q.x + s * i * 24, y: q.y + k * i * 24, a: q.a }));
      this.obj.add(tube, many(new THREE.TorusGeometry(PIPE + 1.5, 0.8, 8, 30), mat("#2f9e63", { roughness: 0.4 }), [...hoops, { x: q.x + s * q.long, y: q.y + k * q.long, a: q.a }]));
      const lid = group(mesh(cyl(PIPE + 1, PIPE + 1, 0.9, 28), mat("#c94f4f", { roughness: 0.4 }), [0, PIPE, 0], [Math.PI / 2, 0, 0]), mesh(box(9, 1.6, 1.6, 0.3), mat("#ffd166"), [0, PIPE, -0.9])), lamp = new THREE.Mesh(ball(1.5, 14), new THREE.MeshBasicMaterial({ color: "#ff4d4d" }));
      const hinge = group(lid);
      hinge.position.set(q.x, -PIPE, q.y); hinge.rotation.y = q.a;
      lamp.position.set(q.x, PIPE + 3.4, q.y);
      this.obj.add(hinge, lamp);
      this.lids.push({ obj: lid, lamp });
    }

    // The start, and what everybody wants.
    const flags = picture(256, 64, (g) => { for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? "#ffffff" : "#161b29"; g.fillRect(i * 16, j * 16, 16, 16); } });
    const line = new THREE.Mesh(new THREE.PlaneGeometry(WIDE * 2, 9), new THREE.MeshBasicMaterial({ map: flags, transparent: true, opacity: 0.8, depthWrite: false }));
    line.position.set(start.x, GROUND + 0.6, start.y); line.rotation.set(-Math.PI / 2, 0, start.a);
    const T = c.toilet, end = c.line.at(-1)!, big = part("toilet", "#ff8fb3"), S = 34;
    fuse(big);
    big.scale.setScalar(S);
    big.position.set(T.x - Math.sin(end.a + Math.PI) * 0.08 * S, -0.62 * S, T.y - Math.cos(end.a + Math.PI) * 0.08 * S);
    big.rotation.y = end.a + Math.PI;
    this.water = mesh(new THREE.CircleGeometry(8.6, 40), new THREE.MeshBasicMaterial({ transparent: true, map: picture(256, 256, (g) => {
      g.fillStyle = "#54c6ff"; g.fillRect(0, 0, 256, 256);
      g.strokeStyle = "#e8faff"; g.lineWidth = 9; g.lineCap = "round";
      for (let k = 0; k < 3; k++) { g.beginPath(); for (let i = 0; i < 70; i++) { const a = i * 0.11 + k * 2.09, r = 12 + i * 1.75; g.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); } g.stroke(); }
    }) }), [T.x, -0.095 * S, T.y], [-Math.PI / 2, 0, 0]);
    this.obj.add(line, big, this.water, mesh(ring(T.r + 9, 0.5, 60), glow("#ffd166", 1.3), [T.x, GROUND + 1.5, T.y], [Math.PI / 2, 0, 0]));
  }

  cull(camera: THREE.Camera): void {
    this.view.setFromProjectionMatrix(this.clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const q of this.rocks) q.show(this.view);
    this.show(this.seat); this.show(this.shine); this.show(this.film);
    this.show(this.boxes); this.show(this.papers);
  }

  // update rewrites these instances in course order. Pack only the visible ones
  // at the front for drawing, keeping the whole batch's centre for sorting.
  private show(batch: THREE.InstancedMesh): void {
    if (!batch.boundingSphere) batch.computeBoundingSphere();
    const matrix = this.d.matrix, sphere = batch.geometry.boundingSphere!;
    let n = 0;
    for (let i = 0; i < batch.count; i++) {
      batch.getMatrixAt(i, matrix);
      if (!this.view.intersectsSphere(this.bounds.copy(sphere).applyMatrix4(matrix))) continue;
      if (n !== i) {
        batch.setMatrixAt(n, matrix);
        if (batch.instanceColor) { batch.getColorAt(i, GOLD); batch.setColorAt(n, GOLD); }
      }
      n++;
    }
    batch.count = n;
    batch.visible = n > 0;
    if (batch.visible) {
      batch.instanceMatrix.needsUpdate = true;
      if (batch.instanceColor) batch.instanceColor.needsUpdate = true;
    }
  }

  /** Somebody flew through the ring that is closest to here. */
  through(x: number, y: number): void { let best = -1, d = 30; this.hoops.forEach((r, i) => { const l = Math.hypot(r.x - x, r.y - y); if (l < d) { d = l; best = i; } }); if (best >= 0) this.lit[best] = 1; }
  update(state: ShipState, t: number, dt: number): void {
    this.way.time.value = t; this.way.go.value += ((state.phase === "playing" ? 1 : 0.45) - this.way.go.value) * Math.min(1, dt * 3);
    this.hoops.forEach((r, i) => {
      const l = (this.lit[i] = Math.max(0, this.lit[i] - dt * 1.4)), d = this.d, k = 1 + Math.sin(l * 9) * l * 0.16; d.rotation.order = "YXZ"; d.position.set(r.x, r.z, r.y); d.rotation.set(r.tilt, r.a, 0); d.scale.setScalar(k); d.updateMatrix();
      this.seat.setMatrixAt(i, d.matrix); this.shine.setMatrixAt(i, d.matrix); this.film.setMatrixAt(i, d.matrix);
      const beat = 0.75 + 0.25 * Math.sin(t * 4 + i); this.shine.setColorAt(i, GOLD.setRGB(1.6 * beat + l * 2, 1.05 * beat + l * 2.4, 0.4 * beat + l * 2)); this.film.setColorAt(i, GOLD.setRGB(0.7 * beat + l * 3, 0.7 * beat + l * 3, 0.7 * beat + l * 3));
    });
    this.d.rotation.order = "XYZ";
    this.seat.count = this.shine.count = this.film.count = this.hoops.length;
    const time = state.phase === "playing" ? state.timer : t, open = lidOpen(time), soon = !open && time % LID.every > LID.every - 0.8;
    for (const l of this.lids) {
      const to = open || soon ? -1.9 : 0;
      l.obj.rotation.x += (to - l.obj.rotation.x) * Math.min(1, dt * 9);
      l.lamp.material.color.set(open ? "#5dff8f" : "#ff4d4d");
    }
    this.water.rotation.z = -t * 2.6;
    let n = 0, m = 0;
    const d = this.d;
    for (const [k, b] of state.loose) {
      const was = this.size.get(k) ?? 0, size = Math.max(0, Math.min(1, was + (b.off ? -9 : 4) * dt));
      this.size.set(k, size);
      d.position.set(b.x, b.kind === "box" ? 0.6 + Math.sin(t * 2.2 + b.x) * 0.5 : 0, b.y);
      if (b.kind === "box" && n < 80) { d.rotation.set(0.3, t * 1.3 + b.x, 0); d.scale.setScalar(Math.max(0.001, size)); d.updateMatrix(); this.boxes.setMatrixAt(n++, d.matrix); }
      else if (b.kind === "paper" && m < 60) { d.rotation.set(-0.35, t * 2 + b.y, 0.5); d.scale.setScalar(Math.max(0.001, size)); d.updateMatrix(); this.papers.setMatrixAt(m++, d.matrix); }
    }
    if (this.size.size > state.loose.size + 30) for (const k of this.size.keys()) if (!state.loose.has(k)) this.size.delete(k);
    this.boxes.count = n; this.papers.count = m;
  }
  dispose(): void { free(this.obj); }
}
