import * as THREE from "three";
import { mergeVertices, toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { software } from "../../../core/client/device.ts";
import { junkOf } from "../course.ts";
import { C } from "../parts.ts";
import { roomOf } from "../derby.ts";
import type { Ship, ShipState } from "../schema.ts";
import type { World } from "./derby.ts";
import { box, cyl, fab, free, group, mat, melt, mesh, random } from "./kit.ts";
import { many, picture } from "./race.ts";
import { FarShip } from "./ship.ts";
import { Bumper } from "./track.ts";

/** A ship with only some of its rooms, for drawing. */
export function part(s: Ship, keep: (room: string) => boolean): Ship {
  const rooms = new Map([...s.rooms].filter(([k]) => keep(k))), pieces = new Map([...s.pieces].filter(([, p]) => p.out && rooms.has(roomOf(s.rooms, p))));
  return { rooms, pieces, gold: s.gold, hull: [0, 0], burn: false } as unknown as Ship;
}

const ARMS = 12;
/** What is left of a car after the press: a block full of dents and folds. */
function pressed(): THREE.BufferGeometry {
  const g = mergeVertices(new THREE.BoxGeometry(1.25, 1.25, 1.25, 9, 9, 9).deleteAttribute("uv").deleteAttribute("normal"), 1e-4), p = g.attributes.position, v = new THREE.Vector3(), q = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); q.copy(v).normalize().multiplyScalar(0.8); v.lerp(q, 0.16); const f = Math.abs(Math.sin(v.x * 7 + Math.sin(v.y * 5) * 1.6)) * 0.07 + Math.abs(Math.sin(v.y * 9 + v.z * 4)) * 0.06; p.setXYZ(i, v.x * (1 - f), v.y * (1 - f * 0.8), v.z * (1 - f * 1.2)); }
  const out = g.toNonIndexed(); out.computeVertexNormals(); return toCreasedNormals(out, 0.7);
}
/** A round yard between the plates of a press. */
export class ScrapWorld implements World {
  readonly obj = new THREE.Group();
  private floor: THREE.Mesh;
  private bumper: Bumper;
  private cord: THREE.Mesh;
  private arms: THREE.InstancedMesh;
  private was = 0;
  private shake = 0;
  private yard = 0;
  private d = new THREE.Object3D();
  private bits = new Map<string, { far: FarShip; obj: THREE.Group; ship: Ship; spin: number; x: number; y: number }>();
  private color: (id: string) => string;

  constructor(state: ShipState, color: (id: string) => string) {
    this.color = color;
    const rng = random(state.course + 11);
    // Plates of iron with rivets, and paint that is nearly gone.
    this.floor = new THREE.Mesh(new THREE.CircleGeometry(1, 96), new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.35, map: picture(software ? 512 : 2048, software ? 512 : 2048, (g) => {
      const W = g.canvas.width, n = 14, s = W / n, u = W / 2048; g.fillStyle = "#262b42"; g.fillRect(0, 0, W, W);
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const x = i * s, y = j * s, v = 40 + rng() * 14; g.fillStyle = `rgb(${v}, ${v + 6}, ${v + 30})`; g.fillRect(x + 3 * u, y + 3 * u, s - 6 * u, s - 6 * u); g.fillStyle = "#ffffff12"; g.fillRect(x + 3 * u, y + 3 * u, s - 6 * u, 4 * u); g.fillStyle = "#00000030"; g.fillRect(x + 3 * u, y + s - 7 * u, s - 6 * u, 4 * u);
        for (const [a, b] of [[14, 14], [1, 14], [14, 1], [1, 1]]) { const X = x + (a === 1 ? s - 14 * u : a * u), Y = y + (b === 1 ? s - 14 * u : b * u); g.fillStyle = "#12162a"; g.beginPath(); g.arc(X, Y + 1.5 * u, 6 * u, 0, 7); g.fill(); g.fillStyle = "#6a7498"; g.beginPath(); g.arc(X, Y, 4.5 * u, 0, 7); g.fill(); }
        if (rng() < 0.12) { g.fillStyle = "#8a563a40"; g.beginPath(); g.ellipse(x + rng() * s, y + rng() * s, s * (0.2 + rng() * 0.4), s * 0.25, rng() * 3, 0, 7); g.fill(); }
      }
      for (let i = 0; i < 60; i++) { const x = rng() * W, y = rng() * W, a = rng() * 7, l = (30 + rng() * 120) * u; g.strokeStyle = "#a9b4d61c"; g.lineWidth = 2 * u + rng() * 3 * u; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
      // A star in the middle, and a ring where the yard ends.
      g.strokeStyle = "#ffd166a0"; g.lineWidth = 16 * u; g.beginPath(); g.arc(W / 2, W / 2, W * 0.13, 0, 7); g.stroke(); g.fillStyle = "#ffd16690"; g.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 - Math.PI / 2, r = W * (i % 2 ? 0.045 : 0.1); g.lineTo(W / 2 + Math.cos(a) * r, W / 2 + Math.sin(a) * r); } g.fill();
      const q = g.createRadialGradient(W / 2, W / 2, W * 0.3, W / 2, W / 2, W / 2); q.addColorStop(0, "#00000000"); q.addColorStop(0.9, "#05071270"); q.addColorStop(1, "#ffb34d90"); g.fillStyle = q; g.fillRect(0, 0, W, W);
    }) }));
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.position.y = -6;
    this.bumper = new Bumper(picture(256, 256, (g) => { g.fillStyle = "#ffc94d"; g.fillRect(0, 0, 256, 256); g.fillStyle = "#2a2f45"; for (let i = -1; i < 3; i++) { g.beginPath(); g.moveTo(i * 128, 256); g.lineTo(i * 128 + 64, 256); g.lineTo(i * 128 + 192, 0); g.lineTo(i * 128 + 128, 0); g.fill(); } })); this.bumper.obj.position.y = -2.6;
    // A cord of light along it, and the arms of the press behind it.
    this.cord = new THREE.Mesh(new THREE.TorusGeometry(1, 0.008, 6, 128).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#ffb34d" })); this.cord.frustumCulled = false;
    const arm = melt(group(mesh(box(5.4, 3.6, 2, 0.5), fab("#e8574f", "painted"), [0, 0, 2.6]), mesh(cyl(1.15, 1.15, 13, 24), fab("#c3cad8", "metal"), [0, 0, 9], [Math.PI / 2, 0, 0]), mesh(cyl(1.9, 1.9, 9, 24), fab("#3d4566", "painted"), [0, 0, 16], [Math.PI / 2, 0, 0]), mesh(cyl(2.15, 2.15, 0.9, 24), fab("#ffc94d", "painted"), [0, 0, 11.6], [Math.PI / 2, 0, 0])))[0];
    this.arms = new THREE.InstancedMesh(arm.geo, arm.mat, ARMS); this.arms.frustumCulled = false; this.obj.add(this.bumper.obj, this.cord, this.arms);
    // Heaps of pressed cars and fridges, which never move.
    const cubes = junkOf(state.course).flatMap((o) => Array.from({ length: 9 }, (_, i) => { const a = i * 2.4, r = i ? o.r * 0.62 : 0; return { x: o.x + Math.cos(a) * r, y: o.y + Math.sin(a) * r, z: -2 + rng() * 3 + (i ? 0 : 2.4), a: rng() * 3, tilt: rng() * 0.5, size: o.r * (0.52 + rng() * 0.24), color: ["#a65f4a", "#6d7fa3", "#b99a4b", "#7a8b6b", "#8b8f9c"][Math.floor(rng() * 5)] }; }));
    this.obj.add(this.floor, many(pressed(), mat("#ffffff", { roughness: 0.48, metalness: 0.4 }), cubes));
  }

  update(state: ShipState, t: number, dt: number): void {
    this.yard += (state.yard - this.yard) * (this.yard ? Math.min(1, dt * 5) : 1);
    this.floor.scale.setScalar(this.yard);
    // It shakes before it comes closer.
    const d = this.d, busy = state.phase === "playing" && Math.abs(state.yard - this.was) > 0.0005; this.was = state.yard; this.shake += ((busy ? 1 : 0) - this.shake) * Math.min(1, dt * 3);
    this.bumper.size(this.yard); this.cord.scale.set(this.yard - 0.1, this.yard, this.yard - 0.1); this.cord.position.y = -5.4; (this.cord.material as THREE.MeshBasicMaterial).color.setRGB(2.2, 1.1 - this.shake * 0.7, 0.35).multiplyScalar(0.75 + 0.25 * Math.sin(t * (3 + this.shake * 9)));
    for (let i = 0; i < ARMS; i++) { const a = ((i + 0.5) / ARMS) * Math.PI * 2, r = this.yard + 3.4 + Math.sin(t * 38 + i * 2) * 0.1 * this.shake; d.position.set(Math.sin(a) * r, -2.6, Math.cos(a) * r); d.rotation.y = a; d.updateMatrix(); this.arms.setMatrixAt(i, d.matrix); }
    this.arms.instanceMatrix.needsUpdate = true;
    for (const [k, b] of this.bits) if (!state.loose.has(k)) { b.far.dispose(); b.obj.removeFromParent(); this.bits.delete(k); }
    let may = true;
    for (const [k, q] of state.loose) {
      let b = this.bits.get(k);
      if (!b) {
        const whole = state.loaners.get(q.ship) ?? state.ships.get(q.ship), room = whole?.rooms.get(String(q.room));
        if (!whole || !room || !may) continue;
        may = false;
        const far = new FarShip(), obj = new THREE.Group();
        far.check = 0;
        far.obj.position.set(-room.x * C, -1.2, -room.y * C);
        obj.add(far.obj);
        this.bits.set(k, (b = { far, obj, ship: part(whole, (id) => id === String(q.room)), spin: Math.random() * 6, x: q.x, y: q.y }));
        far.update(b.ship, this.color(q.ship), t, dt, true);
        this.obj.add(obj);
      }
      const v = Math.hypot(q.x - b.x, q.y - b.y);
      b.spin += Math.min(0.25, v * 0.35) + dt * 0.2;
      b.x += (q.x - b.x) * Math.min(1, dt * 20); b.y += (q.y - b.y) * Math.min(1, dt * 20);
      b.obj.position.set(b.x, 0, b.y);
      b.obj.rotation.set(Math.sin(b.spin) * 0.6, b.spin, Math.cos(b.spin * 0.7) * 0.6);
      b.obj.scale.setScalar(0.8);
    }
  }
  dispose(): void { for (const b of this.bits.values()) b.far.dispose(); this.bits.clear(); free(this.obj); }
}
