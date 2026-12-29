import * as THREE from "three";
import { Clay, ball, hoop, lathe, rod } from "../../../core/client/clay.ts";
import { bevel, puck } from "../../../core/client/surface.ts";
import { BUMPER, FAN, THIN, WIDE, gustAt, windFrom, type Hole } from "../course.ts";
import { BLOCK, MILL, PATCH, SLIDE, WALL, direction, distance, shapeOf, type Thing } from "../things.ts";
import { patchMaterial } from "./ground.ts";
import { Obstacles, type ObstacleList } from "./obstacles.ts";
import type { Place } from "./place.ts";

/** Something on the hole, drawn. `turn` moves it along: the clock of the hole, how much later it is, and how far its wind gets. */
interface Model { obj: THREE.Group; turn?: (t: number, dt: number, long: number) => void }
const patches = new WeakMap<Place, Partial<Record<"sand" | "ice", THREE.Material>>>();
const gusts = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.55, depthWrite: false });

/** Like the course drew it itself: the same windmills, kerbs and sand. Everything has a line around its foot in the colour of whoever put it there, so that you know whom to thank. */
function model(t: Thing, color: string, place: Place): Model {
  const obj = new THREE.Group(), foot = new Clay(), d = direction(t.turn), yaw = -(t.turn * Math.PI) / 4, flat: [number, number, number] = [Math.PI / 2, 0, 0];
  const rim = (r: number, wide = 0.07) => foot.add(hoop(r, wide, Math.PI * 2, 44), color, 0, 0.03, 0, { turn: flat, size: [1, 1, 0.5], glow: 1 });
  const course = (list: ObstacleList): Model => { const o = new Obstacles(list, place); obj.add(foot.bake(), o.obj); o.update(0, 0); return { obj, turn: (time, dt) => o.update(time, dt) }; };
  obj.position.set(t.x, 0, t.y);
  switch (t.kind) {
    case "bumper": rim(BUMPER + 0.1, 0.09); return course({ posts: [{ x: 0, y: 0, r: BUMPER, bouncy: true }] });
    case "mill": rim(0.42, 0.1); return course({ mills: [{ x: 0, y: 0, long: MILL, turn: Math.PI / 2, arms: 4 }] });
    case "boost": rim(1.2); return course({ boosts: [{ x: 0, y: 0, dx: d.x, dy: d.y }] });
    case "wall": {
      foot.add(bevel((WALL + THIN) * 2 + 0.22, 0.05, THIN * 2 + 0.24, 0.02), color, 0, 0.02, 0, { turn: [0, yaw, 0], glow: 0.9 });
      return course({ walls: [{ ax: -d.x * WALL, ay: -d.y * WALL, bx: d.x * WALL, by: d.y * WALL, nx: 0, ny: 0, r: THIN }] });
    }
    case "block": {
      for (const s of [-1, 1]) foot.add(hoop(0.24, 0.07, Math.PI * 2, 24), color, d.x * SLIDE * s, 0.03, d.y * SLIDE * s, { turn: flat, glow: 1 });
      return course({ sliders: [{ ax: -d.x * SLIDE, ay: -d.y * SLIDE, bx: d.x * SLIDE, by: d.y * SLIDE, w: BLOCK, h: BLOCK, time: 3.2 }] });
    }
    case "sand": case "ice": {
      const kept = patches.get(place) ?? {}; patches.set(place, kept);
      const o = new THREE.Mesh(new THREE.CircleGeometry(PATCH, 48).rotateX(-Math.PI / 2), (kept[t.kind] ??= patchMaterial(t.kind, place.ground, PATCH))); o.position.y = 0.012; o.receiveShadow = true;
      rim(PATCH - 0.03, 0.05); obj.add(o, foot.bake()); return { obj };
    }
    case "fan": {
      // Blue blades mean wind on every course. It leans back, so that you see them from above.
      const body = new THREE.Group(), head = new THREE.Group(), stand = new Clay(), cage = new Clay(), wings = new Clay(), side = place.kerb.colors[0], n = 9;
      rim(FAN + 0.06, 0.09); stand.add(lathe([[FAN, 0], [FAN * 0.96, 0.16], [0.3, 0.3], [0.13, 0.42], [0.11, 0.8]], 26), side, 0, 0, 0); stand.add(puck(0.1, 0.06, 0.02, 12), "#ff4f5e", 0.32, 0.27, 0.2);
      for (const x of [-0.13, 0.13]) cage.add(hoop(0.74, 0.055, Math.PI * 2, 30), "#fffaf0", x, 0, 0, { turn: [0, Math.PI / 2, 0] });
      for (let k = 0; k < 8; k++) cage.add(rod(0.022, 1.46, 0.022, 6), "#e4e8f2", -0.14, 0, 0, { turn: [(k * Math.PI) / 8, 0, 0] });
      cage.add(rod(0.2, 0.34, 0.24, 14), side, -0.26, 0, 0, { turn: [0, 0, Math.PI / 2] });
      for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2; wings.add(ball(12), "#22a7ee", 0, Math.cos(a) * 0.36, Math.sin(a) * 0.36, { turn: [a, 0.45, 0], size: [0.05, 0.36, 0.23], top: "#7fd8ff" }); } wings.add(ball(12), "#ffcf3f", 0.06, 0, 0, { size: 0.15 });
      const blades = wings.bake(), wind = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.045, 1, 3, 6).rotateZ(Math.PI / 2), gusts, n), m = new THREE.Matrix4(), size = new THREE.Vector3(), at = new THREE.Vector3(), none = new THREE.Quaternion(); wind.frustumCulled = false; wind.visible = false;
      head.position.set(0.03, 1.02, 0); head.rotation.z = 0.75; head.add(cage.bake(), blades); body.rotation.y = yaw; body.add(stand.bake(), head, wind); obj.add(foot.bake(), body); let angle = 0;
      return { obj, turn: (time, dt, long) => {
        const gust = gustAt(time); angle += dt * (2 + gust * 26); blades.rotation.x = angle; wind.visible = gust > 0; if (!gust) return;
        // Streaks that show how far it blows, thin at both ends.
        for (let k = 0; k < n; k++) { const u = (((time * 1.7 + k * 0.37) % 1) + 1) % 1, s = Math.sin(u * Math.PI) * gust; wind.setMatrixAt(k, m.compose(at.set(FAN + 0.4 + u * Math.max(0, long - FAN - 0.9), 0.28, ((k % 5) / 4 - 0.5) * 2 * (WIDE - 0.15) + Math.sin(u * 7 + k) * 0.06), none, size.set(0.3 + s * 0.8, s, s))); } wind.instanceMatrix.needsUpdate = true;
      } };
    }
  }
}

/** What people put on the hole, and what you are putting there now. */
export class Things {
  readonly obj = new THREE.Group();
  private list: { t: Thing; m: Model; long: number; age: number; kick: number }[] = [];
  private key = "";

  /** `hole` is the one with these things on it. `fresh` lets them fall down one by one. */
  show(list: readonly Thing[], key: string, hole: Hole, place: Place, color: (id: string) => string, fresh: boolean): void {
    if (key === this.key) return;
    this.wipe(); this.key = key;
    list.forEach((t, i) => { const m = model(t, color(t.by), place); this.obj.add(m.obj); this.list.push({ t, m, long: this.wind(t, hole), age: fresh ? -i * 0.09 : 9, kick: 0 }); });
  }
  private wind(t: Thing, hole: Hole): number { const d = direction(t.turn); return t.kind === "fan" ? windFrom(hole, t.x, t.y, d.x, d.y) : 0; }
  /** One thing that you drag around. It is only made again when it looks different. */
  hold(t: Thing | null, hole: Hole, place: Place, color: (id: string) => string): void {
    if (!t) { if (this.list.length) this.wipe(); return; }
    this.show([t], `${t.kind} ${t.turn} ${hole.cup.x} ${hole.cup.y}`, hole, place, color, false);
    const o = this.list[0]; if (o.t.x !== t.x || o.t.y !== t.y) { o.t = t; o.long = this.wind(t, hole); }
    o.m.obj.position.x = t.x; o.m.obj.position.z = t.y;
  }
  update(t: number, dt: number): void {
    for (const o of this.list) {
      o.age += dt; o.kick = Math.max(0, o.kick - dt * 4); o.m.turn?.(t, dt, o.long);
      const k = Math.min(1, Math.max(0, o.age / 0.35)), s = k * (1 + Math.sin(k * Math.PI) * 0.35) * (1 + o.kick * 0.3);
      o.m.obj.visible = k > 0; o.m.obj.scale.setScalar(Math.max(0.01, s)); o.m.obj.position.y = (1 - k) * 3;
    }
  }
  /** A ball ran into a bumper here. False when it was none of these. */
  kick(x: number, y: number): boolean {
    const o = this.list.find((q) => q.t.kind === "bumper" && distance(x, y, shapeOf(q.t)) < 0.8);
    if (o) o.kick = 1;
    return !!o;
  }
  /** Shapes of a course are shared, but every one of these was made here. */
  wipe(): void {
    for (const { m } of this.list) { m.obj.removeFromParent(); m.obj.traverse((o) => { (o as THREE.Mesh).geometry?.dispose(); if (o instanceof THREE.InstancedMesh) o.dispose(); }); }
    this.list = []; this.key = "";
  }
}
