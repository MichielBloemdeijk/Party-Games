import * as THREE from "three";
import { COLORS } from "../../../core/client/character.ts";
import type { Country } from "../country.ts";
import { GOOSE, type Player, type TruckState } from "../schema.ts";
import type { Content } from "../spec.ts";
import { BODIES } from "./bodies.ts";
import { board, goose, wing } from "./critters.ts";
import { Person } from "./people.ts";
import { Fleet } from "./shapes.ts";
import type { Driver } from "./trucks.ts";

const M = new THREE.Matrix4(), N = new THREE.Matrix4(), T = new THREE.Matrix4(), ALWAYS = { low: -9, high: -8 };
interface Rider { who: Person; look: number; /** Seconds since they got in. */ t: number; seen: number }
/** Everybody who is not in the plan: geese on the road, a goose on your head, people with a thumb up, and people who hang out of your window. */
export class Company {
  readonly obj = new THREE.Group();
  private geese = new Fleet(goose, 110, { low: 0, high: 0.5 }); private wings = new Fleet(wing, 220, { ...ALWAYS, shadow: false }); private boards = new Fleet(board, 24, { low: 0, high: 0.4 });
  private people = new Map<string, Rider>(); private t = 0;
  constructor() { for (const f of [this.geese, this.wings, this.boards]) this.obj.add(...f.meshes); }

  private goose(at: THREE.Matrix4, flap: number): void { this.geese.put(at); for (const s of [1, -1]) { N.copy(at).multiply(T.makeTranslation(0.05, 0.62, 0.2 * s)); if (s < 0) N.multiply(T.makeScale(1, 1, -1)); this.wings.put(N.multiply(T.makeRotationX(-flap))); } }
  private rider(key: string, look: number, content: Content): Rider {
    let r = this.people.get(key);
    if (r && r.look !== look) { r.who.dispose(); this.people.delete(key); r = undefined; }
    if (!r) { const skins = Object.values(content.skins), color = COLORS[(look * 5 + 2) % COLORS.length]; this.people.set(key, (r = { who: new Person(color, skins[(look * 3 + 1) % skins.length]), look, t: 0, seen: 0 })); this.obj.add(r.who.body.obj); }
    r.seen = this.t; return r;
  }

  update(state: TruckState, content: Content, C: Country, drivers: Map<string, Driver>, dt: number, seen: (x: number, y: number, r: number) => boolean): void {
    this.t += dt;
    for (const [k, g] of state.geese) {
      if (!seen(g.x, g.y, 14)) continue;
      const c = Math.cos(g.dir), s = Math.sin(g.dir), away = g.fly, seed = k.length + k.charCodeAt(k.length - 1);
      for (let i = 0; i < g.n; i++) {
        let x = g.x - c * i * GOOSE, y = g.y - s * i * GOOSE, up = 0, dir = g.dir, flap = -1.05, roll = 0;
        const step = this.t * 9 + i * 1.9;
        if (away > 0) { const a = seed + i * 2.4, k2 = Math.max(0, away - i * 0.06), out = k2 * (4 + (i % 3) * 1.6); x += Math.cos(a) * out; y += Math.sin(a) * out; up = k2 * k2 * 1.7 + k2 * 3.4; dir = a; flap = Math.sin(k2 * 27 + i) * 1.0; roll = Math.sin(k2 * 11) * 0.2; }
        else { roll = Math.sin(step) * 0.17; up = Math.abs(Math.sin(step)) * 0.07; dir += Math.sin(this.t * 1.1 + i) * 0.14; }
        this.goose(M.makeTranslation(x, C.height(x, y) + up, y).multiply(T.makeRotationY(-dir)).multiply(T.makeRotationX(roll)).multiply(T.makeRotationZ(away > 0 ? 0.35 : 0)).multiply(T.makeScale(1.45, 1.45, 1.45)), flap);
      }
    }
    for (const [k, h] of state.hikers) {
      if (!seen(h.x, h.y, 5)) continue;
      const r = this.rider(k, h.look, content), hop = Math.max(0, Math.sin(this.t * 4.2 + h.look)) * 0.22, far = Math.hypot(h.x - Fleet.eye.x, h.y - Fleet.eye.z), body = r.who.body; body.obj.visible = far < 170; if (!body.obj.visible) continue;
      r.who.suit.simple(far > 26); r.who.stand(dt, 0, false, 1.75);
      r.who.arm(-1, [1, 0.25 + Math.sin(this.t * 5) * 0.2, 0.3], [0.8, 0.8, 0.3]); r.who.arm(1, [0.35, -0.6, 0.5], [0.1, -0.1, 0.9]);
      M.makeTranslation(h.x, C.height(h.x, h.y) + hop, h.y).multiply(T.makeRotationY(-h.dir)); r.who.at(M);
      this.boards.put(M.makeTranslation(h.x + Math.sin(h.dir) * 1.15, C.height(h.x, h.y), h.y - Math.cos(h.dir) * 1.15).multiply(T.makeRotationY(-h.dir)).multiply(T.makeRotationX(Math.sin(this.t * 3 + h.look) * 0.07)).multiply(T.makeScale(1.25, 1.25, 1.25)));
    }
    for (const [id, p] of state.players) if (p.inGame && (p.guest || p.goose > 0)) this.aboard(id, p, drivers.get(id), content, dt);
    for (const [k, r] of this.people) if (r.seen < this.t - 0.5) { r.who.dispose(); this.people.delete(k); }
    for (const f of [this.geese, this.wings, this.boards]) f.end();
  }
  private aboard(id: string, p: Player, d: Driver | undefined, content: Content, dt: number): void {
    if (!d?.who.body.obj.visible) return;
    const B = BODIES[d.kind];
    if (p.goose > 0) {
      // On your head, where it can see everything
      const rage = Math.sin(this.t * 17), hop = Math.abs(Math.sin(this.t * 8.5)) * 0.22;
      this.goose(M.copy(d.cab).multiply(T.makeTranslation(B.seat - 0.05, B.roof + 1.18 + hop, 0)).multiply(T.makeRotationY(Math.sin(this.t * 2.1) * 1.5)).multiply(T.makeRotationZ(rage * 0.16 - 0.12)).multiply(T.makeScale(1.5, 1.5, 1.5)), Math.sin(this.t * 24) * 0.9);
    }
    if (p.guest) {
      const r = this.rider(`in ${id}`, p.guest, content), w = Math.sin(this.t * 7), out = Math.min(1, (r.t += dt) * 1.6), wind = Math.min(1, Math.abs(d.seen.v) / 22); r.who.body.obj.visible = true; r.who.suit.simple(d.far > 22); r.who.stand(dt, 0, false, 1.45);
      // Stands on the step of the door, arms in the air, and loves it. From behind you see it next to the biggest load. Not when the truck leans that way.
      r.who.arm(1, [1, 0.35, 0.1 - wind * 0.5], [1, 0.9 + w * 0.6, -wind * 0.4]); r.who.arm(-1, [1, 0.35, 0.1 - wind * 0.5], [1, 0.9 - w * 0.6, -wind * 0.4]);
      r.who.at(M.copy(d.cab).multiply(T.makeTranslation(B.seat + 0.1, B.roof - 1.62 + 0.62 * out, 0.36 + 1.12 * out)).multiply(T.makeRotationX(0.4 * out + d.lean.x * 1.5 + w * 0.05)).multiply(T.makeRotationZ(wind * 0.2)));
    }
  }
}
