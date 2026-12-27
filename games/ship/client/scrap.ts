import * as THREE from "three";
import { junkOf } from "../course.ts";
import { C } from "../parts.ts";
import { roomOf } from "../derby.ts";
import type { Ship, ShipState } from "../schema.ts";
import type { World } from "./derby.ts";
import { box, free, mat, random } from "./kit.ts";
import { many, picture } from "./race.ts";
import { FarShip } from "./ship.ts";

/** A ship with only some of its rooms, for drawing. */
export function part(s: Ship, keep: (room: string) => boolean): Ship {
  const rooms = new Map([...s.rooms].filter(([k]) => keep(k))), pieces = new Map([...s.pieces].filter(([, p]) => p.out && rooms.has(roomOf(s.rooms, p))));
  return { rooms, pieces, gold: s.gold, hull: [0, 0], burn: false } as unknown as Ship;
}

const PLATES = 44;
/** A round yard between the plates of a press. */
export class ScrapWorld implements World {
  readonly obj = new THREE.Group();
  private floor: THREE.Mesh;
  private wall: THREE.InstancedMesh;
  private yard = 0;
  private d = new THREE.Object3D();
  private bits = new Map<string, { far: FarShip; obj: THREE.Group; ship: Ship; spin: number; x: number; y: number }>();
  private color: (id: string) => string;

  constructor(state: ShipState, color: (id: string) => string) {
    this.color = color;
    const rng = random(state.course + 11);
    this.floor = new THREE.Mesh(new THREE.CircleGeometry(1, 72), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.62, depthWrite: false, map: picture(1024, 1024, (g) => {
      g.fillStyle = "#2a3048"; g.fillRect(0, 0, 1024, 1024);
      g.strokeStyle = "#4a5478"; g.lineWidth = 4;
      for (let i = 0; i <= 16; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, 1024); g.moveTo(0, i * 64); g.lineTo(1024, i * 64); g.stroke(); }
      for (let i = 0; i < 40; i++) { g.fillStyle = ["#58413a80", "#3b445f", "#6b4f3f70"][i % 3]; const x = rng() * 1024, y = rng() * 1024, r = 12 + rng() * 40; g.beginPath(); g.ellipse(x, y, r, r * 0.6, rng() * 3, 0, 7); g.fill(); }
      g.strokeStyle = "#ffd166"; g.lineWidth = 12; g.setLineDash([46, 30]); g.beginPath(); g.arc(512, 512, 492, 0, 7); g.stroke();
    }) }));
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.position.y = -6;
    const stripes = picture(128, 128, (g) => { g.fillStyle = "#ffd166"; g.fillRect(0, 0, 128, 128); g.fillStyle = "#22283a"; for (let i = -1; i < 3; i++) { g.beginPath(); g.moveTo(i * 64, 128); g.lineTo(i * 64 + 32, 128); g.lineTo(i * 64 + 96, 0); g.lineTo(i * 64 + 64, 0); g.fill(); } });
    this.wall = new THREE.InstancedMesh(box(1, 7, 3, 0.02), new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.6 }), PLATES);
    this.wall.frustumCulled = false;
    // Heaps of pressed cars and fridges, which never move.
    const cubes = junkOf(state.course).flatMap((o) => Array.from({ length: 9 }, (_, i) => { const a = i * 2.4, r = i ? o.r * 0.62 : 0; return { x: o.x + Math.cos(a) * r, y: o.y + Math.sin(a) * r, z: -2 + rng() * 3 + (i ? 0 : 2.4), a: rng() * 3, tilt: rng() * 0.5, size: o.r * (0.52 + rng() * 0.24), color: ["#a65f4a", "#6d7fa3", "#b99a4b", "#7a8b6b", "#8b8f9c"][Math.floor(rng() * 5)] }; }));
    this.obj.add(this.floor, this.wall, many(box(1.2, 1.2, 1.2, 0.12), mat("#ffffff", { roughness: 0.7, metalness: 0.25 }), cubes));
  }

  update(state: ShipState, t: number, dt: number): void {
    this.yard += (state.yard - this.yard) * (this.yard ? Math.min(1, dt * 5) : 1);
    this.floor.scale.setScalar(this.yard);
    const wide = (this.yard * Math.PI * 2) / PLATES, d = this.d, soon = state.phase === "playing" && state.yard < 200 && Math.sin(t * 6) > 0 ? 0.35 : 0;
    for (let i = 0; i < PLATES; i++) {
      const a = (i / PLATES) * Math.PI * 2;
      d.position.set(Math.sin(a) * (this.yard + 1.6), -2.4 + soon * Math.sin(i * 1.7), Math.cos(a) * (this.yard + 1.6));
      d.rotation.y = a; d.scale.set(wide * 0.94, 1, 1); d.updateMatrix();
      this.wall.setMatrixAt(i, d.matrix);
    }
    this.wall.instanceMatrix.needsUpdate = true;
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
