import type * as THREE from "three";
import { colorOf } from "../../../core/client/character.ts";
import { Effects } from "../../../core/client/effects.ts";
import type { Fx, RaceState } from "../schema.ts";
import type { Content } from "../spec.ts";
import { stageOf } from "../drive.ts";
import { SPARKS } from "./cars/index.ts";
import type { Seen } from "./seen.ts";

// Sparks, smoke and shaking. Rough: agent B makes this beautiful.

export class Show {
  readonly fx: Effects; private time = 0;
  constructor(scene: THREE.Scene) { this.fx = new Effects(scene); }

  update(list: readonly Seen[], content: Content, camera: THREE.Camera, dt: number): void {
    this.fx.amount = content.view.main.particles; this.time += dt;
    const beat = this.time > 1 / 40; if (beat) this.time = 0;
    if (beat) for (const o of list) {
      const { p } = o, far = Math.hypot(camera.position.x - o.x, camera.position.z - o.y); if (far > 90 || o.up > 0.3 || p.back > 0) continue;
      const c = Math.cos(o.aim), s = Math.sin(o.aim), at = (x: number, z: number) => [o.x + c * x - s * z, o.z + 0.12, o.y + s * x + c * z] as const, n = stageOf(content.drive.main, p.spark), color = SPARKS[n];
      if (p.drift) for (const k of [-0.95, 0.95]) { const [x, y, z] = at(-1.5, k); if (n) this.fx.sparks(x, y, z, o.mine ? 2 : 1, color, { a: Math.atan2(-s, -c), cone: 0.9, speed: 9, up: 2.2, glow: 2 }); this.fx.smoke(x, y, z, 1, "#cfd4ea", { speed: 1, size: 0.7, alpha: 0.28, life: 0.5 }); }
      if (p.boosting || p.kick > 0) { const [x, y, z] = at(-2, 0); this.fx.glow(x, y + 0.35, z, 0.95, p.surge > 0 ? "#ff5cf0" : p.boosting ? "#54e0ff" : "#ffc04d", 0.12, 2); this.fx.sparks(x, y + 0.3, z, 1, p.surge > 0 ? "#ff5cf0" : "#8feaff", { a: Math.atan2(-s, -c), cone: 0.4, speed: 7, up: 0.8 }); }
      if (Math.abs(p.lat) > 7 && p.path === 0 && o.speed > 15 && !p.drift && far < 40) { const [x, y, z] = at(-1.4, 0); void x; void y; void z; }
    }
    this.fx.update(dt);
  }
  event(f: Fx, get: (id: string) => Seen | undefined, state: RaceState, me: string): void {
    if (!("id" in f)) return;
    const o = get(f.id); if (!o) return;
    const mine = f.id === me, F = this.fx, z = o.z + 0.6;
    if (f.k === "wall") { F.sparks(o.x, z, o.y, 6 + f.p * 16, "#ffd08a", { speed: 8 }); if (mine) F.shake(0.15 + f.p * 0.5); }
    else if (f.k === "bump") { const b = get(f.by); if (b) F.sparks((o.x + b.x) / 2, z, (o.y + b.y) / 2, 8, "#fff0b8", { speed: 7 }); if (mine || f.by === me) F.shake(0.12 + f.p * 0.3); }
    else if (f.k === "land") { F.dust(o.x, o.y, 5, { y: o.z, speed: 3 }); if (mine) F.shake(0.1 + f.p * 0.35); }
    else if (f.k === "drift" && f.n) { F.ring(o.x, o.y, 2.6, SPARKS[f.n], 0.3, o.z + 0.1); }
    else if (f.k === "hit") { F.boom(o.x, z, o.y, 2.2); F.burst(o.x, z, o.y, 10, colorOf(state.players.get(f.id))); if (mine) F.shake(0.8); }
    else if (f.k === "saved") F.ring(o.x, o.y, 3.4, "#bfe9ff", 0.4, o.z + 0.3);
    else if (f.k === "box") F.confetti(o.x, z + 0.6, o.y, 8);
    else if (f.k === "finish") F.confetti(o.x, z + 2, o.y, 40);
    else if (f.k === "pad" || f.k === "surge") F.ring(o.x, o.y, 3, f.k === "pad" ? "#25e8ff" : "#ff3df0", 0.35, o.z + 0.1);
  }
}
