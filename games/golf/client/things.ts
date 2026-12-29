import * as THREE from "three";
import { solid } from "../../../core/client/device.ts";
import { bevel, puck, surface } from "../../../core/client/surface.ts";
import { BUMPER, CELL, FAN, THIN, WIDE, gustAt, sliderAt, windFrom, type Hole } from "../course.ts";
import { BLOCK, MILL, PATCH, SLIDE, WALL, direction, distance, shapeOf, type Thing } from "../things.ts";

/** Something on the hole, drawn. `turn` moves it along: the clock of the hole, and how far its wind gets. */
interface Model { obj: THREE.Group; still?: THREE.Object3D; turn?: (t: number, long: number) => void }
const glow = (color: string, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity === 1 });

/** Everything has a foot in the colour of whoever put it there, so that you know whom to thank. */
function model(t: Thing, color: string): Model {
  const obj = new THREE.Group(), d = direction(t.turn), yaw = -(t.turn * Math.PI) / 4, white = solid({ color: "#fff8ee", roughness: 0.5 }), red = solid({ color: "#ef476f", roughness: 0.5 }), dark = solid({ color: "#262d42", roughness: 0.6 }), own = solid({ color, roughness: 0.45 });
  const put = (into: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; into.add(o); return o; };
  const flat = (r: number, m: THREE.Material, y: number) => { const o = put(obj, new THREE.CircleGeometry(r, 40).rotateX(-Math.PI / 2), m, 0, y, 0); o.castShadow = false; return o; };
  const rim = (r: number, wide = 0.16) => { const o = put(obj, new THREE.RingGeometry(r, r + wide, 44).rotateX(-Math.PI / 2), glow(color), 0, 0.02, 0); o.castShadow = o.receiveShadow = false; };
  obj.position.set(t.x, 0, t.y);
  switch (t.kind) {
    case "bumper": {
      put(obj, puck(BUMPER, 0.7), solid({ color: "#ff4f86", roughness: 0.35 }), 0, 0.35, 0); rim(BUMPER + 0.05);
      const ring = put(obj, new THREE.TorusGeometry(BUMPER * 0.72, 0.09, 8, 28).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color("#fff3b0").multiplyScalar(1.5) }), 0, 0.72, 0); ring.castShadow = false;
      return { obj };
    }
    case "mill": {
      const arms = new THREE.Group(); obj.add(arms); rim(MILL + THIN, 0.09);
      for (let k = 0; k < 4; k++) { const arm = new THREE.Group(); arm.rotation.y = (k * Math.PI) / 2; arms.add(arm); put(arm, bevel(MILL, 0.36, THIN * 2, 0.04), white, MILL / 2, 0.34, 0); put(arm, bevel(MILL * 0.6, 0.1, 0.62, 0.03), red, MILL * 0.66, 0.56, 0.12); }
      put(obj, puck(0.42, 1.1, 0.06, 24, 0.34), white, 0, 0.55, 0); put(obj, new THREE.ConeGeometry(0.56, 0.55, 20), own, 0, 1.36, 0);
      return { obj, turn: (time) => { arms.rotation.y = -(Math.PI / 2) * time; } };
    }
    case "sand": {
      flat(PATCH, surface("sand", { color: "#ecd59a" }), 0.012); rim(PATCH - 0.12, 0.12);
      return { obj };
    }
    case "ice": {
      flat(PATCH, solid({ color: "#bfeeff", roughness: 0.08, metalness: 0.1 }), 0.012); rim(PATCH - 0.12, 0.12);
      for (const [x, z, long] of [[-0.5, -0.3, 0.9], [-0.25, 0.05, 0.5], [0.45, 0.6, 0.7]]) { const s = put(obj, new THREE.PlaneGeometry(long, 0.1).rotateX(-Math.PI / 2), glow("#ffffff", 0.85), x, 0.02, z); s.rotation.y = 0.7; s.castShadow = false; }
      return { obj };
    }
    case "boost": {
      const tile = new THREE.Group(), marks: THREE.Mesh[] = []; tile.rotation.y = yaw; flat(CELL * 0.5, solid({ color: "#3b2f6b" }), 0.012); rim(CELL * 0.5, 0.13); obj.add(tile);
      const s = new THREE.Shape([[-0.2, -0.55], [0.3, 0], [-0.2, 0.55], [-0.52, 0.55], [-0.02, 0], [-0.52, -0.55]].map(([u, v]) => new THREE.Vector2(u, v)));
      for (let k = 0; k < 3; k++) { const m = put(tile, new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#ffe45c", transparent: true }), 0, 0.03, 0); m.castShadow = false; marks.push(m); }
      return { obj, turn: (time) => marks.forEach((m, k) => { const at = (((time * 1.1 + k / 3) % 1) + 1) % 1; m.position.x = at * 1.3 - 0.6; (m.material as THREE.MeshBasicMaterial).opacity = Math.sin(at * Math.PI); }) };
    }
    case "wall": {
      const w = new THREE.Group(); w.rotation.y = yaw; obj.add(w);
      put(w, bevel((WALL + THIN) * 2, 0.6, THIN * 2, 0.04), surface("bricks", { color: "#d9694f", size: 0.4 }), 0, 0.3, 0); put(w, bevel((WALL + THIN) * 2 + 0.06, 0.12, THIN * 2 + 0.12, 0.04), own, 0, 0.64, 0);
      return { obj };
    }
    case "block": {
      const slider = { ax: -d.x * SLIDE, ay: -d.y * SLIDE, bx: d.x * SLIDE, by: d.y * SLIDE, w: BLOCK, h: BLOCK, time: 3.2 }, box = new THREE.Group(), rail = put(obj, bevel(SLIDE * 2, 0.03, 0.2, 0.01), own, 0, 0.015, 0); rail.rotation.y = yaw; rail.castShadow = false; obj.add(box);
      put(box, bevel(BLOCK, 0.85, BLOCK, 0.09), solid({ color: "#ffb703", roughness: 0.5 }), 0, 0.425, 0);
      // It looks where it goes.
      const eyes = [-0.22, 0.22].map((x) => { put(box, new THREE.SphereGeometry(0.19, 14, 10), white, x, 0.86, 0.12); return put(box, new THREE.SphereGeometry(0.1, 10, 8), dark, x, 0.99, 0.18); });
      return { obj, turn: (time) => { const at = sliderAt(slider, time), v = Math.hypot(at.vx, at.vy) || 1; box.position.set(at.x, 0, at.y); eyes.forEach((e, i) => e.position.set((i ? 0.22 : -0.22) + (at.vx / v) * 0.08, 0.98, 0.14 + (at.vy / v) * 0.08)); } };
    }
    case "fan": {
      const body = new THREE.Group(), blades = new THREE.Group(), wind: THREE.Mesh[] = []; body.rotation.y = yaw; obj.add(body); rim(FAN + 0.04);
      put(obj, puck(FAN, 0.22), own, 0, 0.11, 0); put(body, new THREE.CylinderGeometry(0.09, 0.12, 0.6, 10), dark, 0, 0.45, 0);
      // It leans back, so that you see the blades from above.
      const head = new THREE.Group(); head.position.set(0.05, 0.95, 0); head.rotation.z = 0.75; body.add(head); head.add(blades);
      put(head, new THREE.TorusGeometry(0.72, 0.08, 8, 30).rotateY(Math.PI / 2), white, 0, 0, 0); put(head, new THREE.SphereGeometry(0.17, 12, 10), red, 0.06, 0, 0);
      for (let k = 0; k < 3; k++) { const b = put(blades, bevel(0.07, 0.62, 0.34, 0.03), solid({ color: "#39b6e8", roughness: 0.4 }), 0, 0.33, 0), arm = new THREE.Group(); arm.rotation.x = (k * Math.PI * 2) / 3; blades.add(arm); arm.add(b); }
      for (let k = 0; k < 9; k++) { const s = put(body, new THREE.PlaneGeometry(1.1, 0.1).rotateX(-Math.PI / 2), glow("#ffffff", 0.5), 0, 0.25, 0); s.castShadow = s.receiveShadow = false; wind.push(s); }
      let angle = 0, was = 0;
      return { obj, turn: (time, long) => {
        const gust = gustAt(time), dt = Math.min(0.1, Math.max(0, time - was)); was = time; angle += dt * (2 + gust * 26); blades.rotation.x = angle;
        wind.forEach((s, k) => { const at = (((time * 1.7 + k * 0.37) % 1) + 1) % 1; s.position.set(FAN + 0.4 + at * Math.max(0, long - FAN - 0.9), 0.25, ((k % 5) / 4 - 0.5) * 2 * (WIDE - 0.15)); (s.material as THREE.MeshBasicMaterial).opacity = gust * 0.75 * Math.sin(at * Math.PI); s.visible = gust > 0; });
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
  show(list: readonly Thing[], key: string, hole: Hole, color: (id: string) => string, fresh: boolean): void {
    if (key === this.key) return;
    this.wipe(); this.key = key;
    list.forEach((t, i) => { const m = model(t, color(t.by)); this.obj.add(m.obj); this.list.push({ t, m, long: this.wind(t, hole), age: fresh ? -i * 0.09 : 9, kick: 0 }); });
  }
  private wind(t: Thing, hole: Hole): number { const d = direction(t.turn); return t.kind === "fan" ? windFrom(hole, t.x, t.y, d.x, d.y) : 0; }
  /** One thing that you drag around. It is only made again when it looks different. */
  hold(t: Thing | null, hole: Hole, color: (id: string) => string): void {
    if (!t) { if (this.list.length) this.wipe(); return; }
    this.show([t], `${t.kind} ${t.turn}`, hole, color, false);
    const o = this.list[0]; if (o.t.x !== t.x || o.t.y !== t.y) { o.t = t; o.long = this.wind(t, hole); }
    o.m.obj.position.x = t.x; o.m.obj.position.z = t.y;
  }
  update(t: number, dt: number): void {
    for (const o of this.list) {
      o.age += dt; o.kick = Math.max(0, o.kick - dt * 4); o.m.turn?.(t, o.long);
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
  /** Shapes of the kit are shared, so only what was made here goes. */
  wipe(): void {
    for (const { m } of this.list) { m.obj.removeFromParent(); m.obj.traverse((o) => { const g = (o as THREE.Mesh).geometry; if (g && /^(Circle|Ring|Torus|Cone|Plane|Shape|Sphere|Cylinder)Geometry$/.test(g.type)) g.dispose(); }); }
    this.list = []; this.key = "";
  }
}
