import * as THREE from "three";
import type { Effects } from "../../../core/client/effects.ts";
import { plain } from "./bake.ts";
import { ball, bead, can, dome, many, mesh, type Character, type Rig, type Worn } from "./looks/shapes.ts";
import type { LampMap } from "./lamplight.ts";

/** Something that flies through the air, turns, and jumps up from the floor once or twice. */
interface Loose { obj: THREE.Object3D; x: number; y: number; up: number; vx: number; vy: number; vup: number; rest: number; axis: THREE.Vector3; spin: number }
interface Down { body: Character; pivot: THREE.Group; fly: Loose; roll: number; parts: Loose[]; ghost: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | null; age: number; lamp: THREE.Color }
const PULL = 15, MIDDLE = 0.78, SPIRIT = 1.05, GONE = 1.75, END = 3.1, MOST = 7;

/** Whoever is knocked out: they fly off backwards, lose their helmet, tool and bag, land, and a small ghost gets up out of them. */
export class Fallen {
  readonly obj = new THREE.Group();
  /** Can nobody be here, because there is rock? */
  solid: (x: number, y: number) => boolean = () => false;
  landed: (x: number, y: number, hard: boolean) => void = () => {};
  private list: Down[] = []; private pieces = new Map<string, THREE.BufferGeometry[]>();
  private spirit: THREE.BufferGeometry | null = null;
  constructor(private fx: Effects) {}

  /** What comes off somebody, as shapes of their own. `make` builds them as they look, with their hat. */
  private loose(look: string, worn: Worn, make: () => Rig): THREE.BufferGeometry[] {
    const key = `${look} ${worn.pick}${worn.armour}`, old = this.pieces.get(key); if (old) return old;
    if (this.pieces.size > 40) this.clear();
    const all = ["cap", "pick", "bag"].flatMap((name) => { const rig = make(), o = rig[name as "cap" | "pick" | "bag"]; if (!o) return []; rig.wear(worn); o.visible = true; o.position.set(0, name === "cap" ? -0.2 : name === "pick" ? -0.25 : 0, 0); o.rotation.set(0, 0, 0); return [many((g) => { g.add(o); })]; });
    this.pieces.set(key, all); return all;
  }
  /** Takes over the body of somebody who was hit from (-dx, -dy). */
  add(body: Character, look: string, worn: Worn, make: () => Rig, dx: number, dy: number, lamp: THREE.Color): void {
    if (this.list.length >= MOST) this.drop(this.list.shift()!);
    const l = Math.hypot(dx, dy), a = l > 0.01 ? Math.atan2(dy, dx) : Math.random() * 7, c = Math.cos(a), s = Math.sin(a), pivot = new THREE.Group();
    body.limp(); pivot.add(body.obj); body.obj.position.set(0, -MIDDLE, 0); this.obj.add(pivot);
    const { x, y } = body, axis = new THREE.Vector3(s, 0, -c);
    const parts = this.loose(look, worn, make).map((g, n): Loose => {
      const obj = new THREE.Mesh(g, plain()), b = a + [0.5, -0.7, 0.15][n] + (Math.random() - 0.5) * 0.4, v = [2.6, 3.7, 1.7][n]; obj.castShadow = true; obj.scale.setScalar(1.5); this.obj.add(obj);
      return { obj, x, y, up: [1.75, 1, 0.8][n], vx: Math.cos(b) * v, vy: Math.sin(b) * v, vup: [7.4, 6, 5][n], rest: [0.12, 0.1, 0.24][n], axis: new THREE.Vector3(Math.random() - 0.5, n === 1 ? 2 : 0.4, Math.random() - 0.5).normalize(), spin: [9, 15, 6][n] };
    });
    this.list.push({ body, pivot, fly: { obj: pivot, x, y, up: MIDDLE, vx: c * 5, vy: s * 5, vup: 5.6, rest: 0.42, axis, spin: 0 }, roll: 0, parts, ghost: null, age: 0, lamp });
  }
  private move(p: Loose, dt: number): boolean {
    let hit = false; p.vup -= PULL * dt; p.up += p.vup * dt;
    if (this.solid(p.x + p.vx * dt * 2, p.y)) p.vx *= -0.35; else p.x += p.vx * dt; if (this.solid(p.x, p.y + p.vy * dt * 2)) p.vy *= -0.35; else p.y += p.vy * dt;
    if (p.up < p.rest) { p.up = p.rest; hit = p.vup < -2; p.vup = hit ? -p.vup * 0.34 : 0; p.vx *= hit ? 0.5 : Math.exp(-dt * 9); p.vy *= hit ? 0.5 : Math.exp(-dt * 9); p.spin *= hit ? 0.4 : Math.exp(-dt * 9); }
    p.obj.position.set(p.x, p.up, p.y); return hit;
  }
  update(dt: number, lamps: LampMap): void {
    for (let n = this.list.length - 1; n >= 0; n--) {
      const d = this.list[n]; d.age += dt; const t = d.age;
      if (this.move(d.fly, dt)) this.landed(d.fly.x, d.fly.y, t < 1);
      // Once around in the air, and then flat on the back.
      const k = Math.min(1, t / 0.74); d.roll = (1 - (1 - k) ** 1.6) * Math.PI * 2.5; d.pivot.quaternion.setFromAxisAngle(d.fly.axis, d.roll); d.body.flail(t);
      const left = t < GONE ? 1 : Math.max(0, 1 - (t - GONE) / 0.3); d.pivot.scale.setScalar(Math.max(0.001, left)); if (left < 1) d.pivot.position.y *= left;
      for (const p of d.parts) { if (this.move(p, dt)) this.landed(p.x, p.y, false); this.q.setFromAxisAngle(p.axis, p.spin * dt); p.obj.quaternion.premultiply(this.q); p.obj.scale.setScalar(1.5 * Math.max(0.001, t < END - 0.5 ? 1 : (END - t) / 0.5)); }
      lamps.add(d.fly.x, d.fly.y, 4.2, d.lamp, 1.5 * Math.min(1, Math.max(0, END - t)));
      if (t > SPIRIT) {
        if (!d.ghost) { d.ghost = new THREE.Mesh(this.spirit ??= ghost(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false })); d.ghost.renderOrder = 6; this.obj.add(d.ghost); this.fx.smoke(d.fly.x, 0.5, d.fly.y, 5, "#cfe6ff", { speed: 1.1, up: 1.4, size: 0.4, life: 0.7, alpha: 0.4 }); }
        const g = (t - SPIRIT) / (END - SPIRIT), pop = Math.min(1, g * 6); d.ghost.position.set(d.fly.x + Math.sin(t * 5) * 0.14, 0.7 + g * 2.6, d.fly.y); d.ghost.rotation.set(-0.5, Math.sin(t * 3.3) * 0.35, Math.sin(t * 5) * 0.16); d.ghost.scale.setScalar(0.95 * pop * (1 + 0.5 * Math.max(0, 1 - g * 6))); d.ghost.material.opacity = Math.min(0.92, (1 - g) * 2.2);
        lamps.add(d.fly.x, d.fly.y, 2.6, PALE, 0.7 * (1 - g));
      }
      if (t >= END) { this.drop(d); this.list.splice(n, 1); }
    }
  }
  private q = new THREE.Quaternion();
  private drop(d: Down): void { d.body.dispose(); d.pivot.removeFromParent(); for (const p of d.parts) p.obj.removeFromParent(); d.ghost?.removeFromParent(); d.ghost?.material.dispose(); }
  clear(): void { for (const d of this.list) this.drop(d); this.list = []; for (const all of this.pieces.values()) for (const g of all) g.dispose(); this.pieces.clear(); }
}
const PALE = new THREE.Color("#a8d4ff");
/** A small round ghost with a surprised face, that looks at the camera. */
const ghost = (): THREE.BufferGeometry => many((g) => {
  const pale = "#dff1ff"; mesh(g, dome, pale, [0, 0.3, 0], [0.3, 0.32, 0.26]); mesh(g, can, pale, [0, 0.14, 0], [0.3, 0.34, 0.26]); for (let n = -1; n <= 1; n++) mesh(g, ball, pale, [n * 0.19, -0.04, 0], [0.11, 0.12, 0.2]);
  for (const s of [-1, 1]) { mesh(g, bead, "#2a2350", [s * 0.1, 0.33, 0.25], [0.045, 0.07, 0.03]); mesh(g, ball, pale, [s * 0.33, 0.18, 0.05], [0.12, 0.07, 0.07], {}, [0, 0, s * 0.6]); mesh(g, bead, "#ff9db8", [s * 0.17, 0.21, 0.24], [0.045, 0.03, 0.02]); }
  mesh(g, bead, "#2a2350", [0, 0.2, 0.26], [0.045, 0.055, 0.03]);
});
