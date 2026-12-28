import * as THREE from "three";
import type { Effects } from "../../../core/client/effects.ts";
import type { Feel } from "../../../core/client/feel.ts";
import { Lamps } from "../../../core/client/light.ts";
import { TRAILER, type Country } from "../country.ts";
import { boxAt } from "../drive.ts";
import type { Fx, Player, TruckState } from "../schema.ts";
import type { Content } from "../spec.ts";
import type { Spot, Trucks } from "./trucks.ts";

/** Everything around the trucks that is gone in a moment: dust, sparks, water, and the light of the lamps on the road. */
export class Show {
  readonly lamps = new Lamps(40);
  private puff = 0; private first = -1;
  constructor(private scene: THREE.Scene, private camera: THREE.Camera, private fx: Effects, private feel: Feel, readonly trucks: Trucks) { scene.add(this.lamps.obj); void this.scene; }

  update(state: TruckState, content: Content, C: Country, pos: (id: string, p: Player) => Spot, me: string, dt: number): void { void content; void me; this.beam(state, C, pos); this.dust(state, C, pos, dt); }

  /** The light of the headlamps on the road, for everybody. */
  private beam(state: TruckState, C: Country, pos: (id: string, p: Player) => Spot): void {
    const L = this.lamps;
    if (this.first < 0) { this.first = 0; for (let i = 0; i < 24; i++) L.add({ x: 0, y: -90, z: 0, color: "#fff0c8", size: 0 }); }
    const dark = state.weather === "night" ? 1 : state.weather === "storm" ? 0.8 : 0.3;
    let n = 0;
    for (const [id, p] of state.players) {
      if (!p.inGame || n >= 24) continue;
      const s = pos(id, p), c = Math.cos(s.dir), z = Math.sin(s.dir);
      for (const [ahead, pool] of [[11, 8], [21, 13]]) { const x = s.x + c * ahead, y = s.y + z * ahead, h = C.height(x, y); L.set(n++, { x, y: h + 1, z: y, color: "#fff0c8", size: 0, pool, floor: h + 0.2, power: dark * (pool < 10 ? 0.9 : 0.55) }); }
    }
    for (; n < 24; n++) L.set(n, { x: 0, y: -90, z: 0, color: "#000000", size: 0 });
  }
  private dust(state: TruckState, C: Country, pos: (id: string, p: Player) => Spot, dt: number): void {
    this.puff += dt;
    if (this.puff < 0.06) return;
    this.puff = 0;
    for (const [id, p] of state.players) {
      if (!p.inGame) continue;
      const s = pos(id, p);
      if (Math.hypot(s.x - this.camera.position.x, s.y - this.camera.position.z) > 130) continue;
      const g = C.ground(s.x, s.y), h = g.h, fast = Math.abs(s.v), c = Math.cos(s.dir), z = Math.sin(s.dir), wheel = p.tow ? boxAt(s, -TRAILER.axle) : { x: s.x, y: s.y };
      if (g.ford && fast > 3) this.fx.burst(s.x + c * 3, h + 0.4, s.y + z * 3, 5, "#bfe6f2", { speed: 5, up: 4, size: 0.3 });
      else if ((!g.hard || (g.road >= 0 && g.depot < 0 && C.roads[g.road].kind === "dirt")) && fast > 5) this.fx.dust(wheel.x, wheel.y, 1, { color: "#d8b98c", y: h, size: 1.5, alpha: 0.5 });
      else if (Math.abs(p.u) > 1.3 || (p.slip > 0 && fast > 4)) this.fx.dust(s.x, s.y, 1, { color: "#e8e2ea", y: h, size: 1.1, alpha: 0.5 });
      if (s.burn) for (const side of [1, -1]) this.fx.sparks(s.x + c * 1.35 - z * side, h + 3.9, s.y + z * 1.35 + c * side, 2, "#ffb347", { speed: 4, up: 3, size: 0.22 });
    }
    for (const q of state.spills.values()) if (Math.random() < 0.05) this.fx.dust(q.x, q.y, 1, { color: "#f7c08a", y: C.height(q.x, q.y), size: 0.8, alpha: 0.4 });
  }

  event(f: Fx, me: string, C: Country): void {
    const h = C.height(f.x, f.y), mine = f.id === me || ("by" in f && f.by === me), F = this.fx;
    if (f.k === "bump" || f.k === "crash") { F.star(f.x, h + 1.6, f.y, 1 + f.n * 0.14); F.sparks(f.x, h + 1.2, f.y, Math.min(16, 4 + f.n)); if (mine) { F.shake(Math.min(0.55, 0.15 + f.n * 0.03)); if (f.n > 7) this.feel.hit(0.05); } }
    else if (f.k === "boink") { F.star(f.x, h + 1.2, f.y, 2); F.burst(f.x, h + 1.6, f.y, 7, "#b06a3c", { speed: 6, up: 6, size: 0.4 }); if (mine) F.shake(0.2); }
    else if (f.k === "hitch") { F.ring(f.x, f.y, 4, "#ffffff", 0.4, h + 0.2); F.dust(f.x, f.y, 5, { y: h, size: 1.4 }); if (mine) F.shake(0.2); }
    else if (f.k === "drop" || f.k === "unhook") F.dust(f.x, f.y, 5, { y: h, size: 1.5 });
    else if (f.k === "steal") { F.ring(f.x, f.y, 7, "#ff5a4f", 0.5, h + 0.2); F.star(f.x, h + 2.5, f.y, 3); if (mine) { F.shake(0.4); this.feel.hit(0.09); } }
    else if (f.k === "wake") F.burst(f.x, h + 4, f.y, 12, "#ffffff", { speed: 5, up: 5, size: 0.35 });
    else if (f.k === "tumble") F.burst(f.x, h + 3, f.y, 7, "#ff8fb0", { speed: 4, up: 4, size: 0.5 });
    else if (f.k === "bang") { F.boom(f.x, h + 3, f.y, 3.2); F.confetti(f.x, h + 4, f.y, 26); if (mine) F.shake(0.4); }
    else if (f.k === "splash") { F.burst(f.x, 0.4, f.y, 34, "#bfe6f2", { speed: 9, up: 9, size: 0.5 }); F.ring(f.x, f.y, 7, "#ffffff", 0.7, 0.1); }
    else if (f.k === "back") F.ring(f.x, f.y, 5, "#8fe0ff", 0.5, h + 0.3);
    else if (f.k === "paid") { F.ring(f.x, f.y, f.grade >= 90 ? 9 : 5, f.grade >= 90 ? "#ffd34d" : "#7dff8f", 0.6, h + 0.2); F.confetti(f.x, h + 3, f.y, f.grade >= 90 ? 90 : f.grade >= 62 ? 40 : 14); if (mine) { F.shake(0.18); this.feel.punch(0.4); } }
    else if (f.k === "gold") { F.boom(f.x, h + 2, f.y, 3, "#ffd34d"); }
  }
}
