import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import type { Effects } from "../../../core/client/effects.ts";
import type { Feel } from "../../../core/client/feel.ts";
import { TRAILER, type Country } from "../country.ts";
import type { Fx, TruckState } from "../schema.ts";
import type { Debris } from "./debris.ts";
import { FLOOR, MID, type Mem } from "./loads.ts";
import { Many } from "./shapes.ts";
import type { Trucks } from "./trucks.ts";

/** Seconds from the bump against the dock until the door is down again. */
export const ARRIVE = { open: 0.16, leave: 0.14, gone: 1.02, roll: 1.0, away: 1.5, shut: 1.62, end: 1.95 } as const;
/** Where a trailer was drawn last, so that it can stay for a moment after the game took it away. */
export interface Tow { x: number; y: number; a: number; id: string; kind: string; left: number; seen: number }
interface Arrival { id: string; tow: Tow; mem: Mem; looks: string; color: string; own: string; grade: number; left: number; t: number; wait: number; mine: boolean; /** In front of which door, or null when it was left on the road. */ door: { x: number; y: number; h: number; a: number; n: number } | null; hops: number; said: Set<string> }

const M = new THREE.Matrix4(), T = new THREE.Matrix4(), B = new THREE.Matrix4(), V = new THREE.Vector3();
const clamp = (v: number) => Math.max(0, Math.min(1, v)), smooth = (k: number) => k * k * (3 - 2 * k);
/** Warm at the bottom and dark at the top: a hall with the lights on. */
function doorway(): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(4.6, 1).rotateY(Math.PI / 2).translate(0, 0.5, 0), c = new THREE.Color(), out: number[] = [];
  for (let i = 0; i < g.attributes.position.count; i++) { c.set(g.attributes.position.getY(i) > 0.5 ? "#3a1f1c" : "#ffb45a"); out.push(c.r, c.g, c.b); }
  g.setAttribute("color", new THREE.Float32BufferAttribute(out, 3)); return g;
}
/**
 * What you see after a load is delivered. The game itself is done with it at once, so this is only a picture and nobody has to wait for it:
 * the door goes up, the load leaves in its own way, the trailer rolls in after it and the door comes down.
 */
export class Arrivals {
  readonly obj = new THREE.Group();
  /** Something you should hear: what, where, and whether it is yours. */ onSound: (what: string, x: number, y: number, mine: boolean) => void = () => {};
  private all: Arrival[] = [];
  private door = new Many(doorway(), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), 14, false);
  constructor(private trucks: Trucks) { this.obj.add(this.door.mesh); }
  /** Seconds since your own load came in, or -1. */
  get mine(): number { for (const a of this.all) if (a.mine && a.wait <= 0) return a.t; return -1; }
  clear(): void { this.all.length = 0; }

  start(f: Extract<Fx, { k: "paid" }>, me: string, C: Country): void {
    const K = this.trucks, tow = K.tows.get(f.id); if (!tow || K.time - tow.seen > 0.6) return;
    const d = C.depots[f.depot], k = f.grade > 0 ? d?.docks.reduce((a, b) => (Math.hypot(b.x - f.x, b.y - f.y) < Math.hypot(a.x - f.x, a.y - f.y) ? b : a)) : undefined;
    this.all.push({ id: f.id, tow: { ...tow }, mem: K.mem(tow.id), looks: K.loads.looks(f.load), color: K.loads.tint(f.load), own: K.drivers.get(f.id)?.key.slice(0, 7) ?? "#9aa0b2", grade: f.grade, left: f.left, t: 0, wait: 0.5, mine: f.id === me, door: k && d ? { x: k.x, y: k.y, h: d.h, a: k.a, n: k.n } : null, hops: 0, said: new Set() });
  }

  update(state: TruckState, C: Country, F: Effects, D: Debris, feel: Feel, dt: number, seen: (x: number, y: number, r: number) => boolean): void {
    for (let i = this.all.length - 1; i >= 0; i--) {
      const a = this.all[i], p = state.players.get(a.id);
      if (a.wait > 0) {
        // The truck still draws it. At the last whistle everybody keeps their trailer, so then there is nothing to show.
        if (p?.trailer === a.tow.id || (p?.tow && !p.trailer)) { a.wait -= dt; if (a.wait <= 0) this.all.splice(i, 1); continue; }
        a.wait = 0; this.bump(a, C, F, feel);
      }
      a.t += dt; if (a.t > ARRIVE.end) { this.all.splice(i, 1); continue; }
      if (seen(a.tow.x, a.tow.y, 16)) this.draw(a, C, F, D, dt); else this.trucks.mem(a.tow.id).seen = this.trucks.time;
    }
    this.door.end();
  }
  /** Against the rubber of the dock. */
  private bump(a: Arrival, C: Country, F: Effects, feel: Feel): void {
    const c = Math.cos(a.tow.a), s = Math.sin(a.tow.a), x = a.tow.x - c * TRAILER.back, y = a.tow.y - s * TRAILER.back, h = C.height(x, y);
    this.trucks.knock(a.id, a.door ? 9 : 5); if (!a.door) return;
    for (const side of [1, -1]) F.dust(x - s * side * 1.4, y + c * side * 1.4, software ? 2 : 4, { y: h + 0.4, size: 1.2, a: a.tow.a + side * 1.3, cone: 0.8, speed: 5 });
    F.star(x, h + 1.2, y, 2.2); this.onSound("dock", x, y, a.mine); a.mem.bounce.v += 2.4; a.mem.a.v += 2;
    if (a.mine) { feel.hit(0.06); F.shake(0.16); }
  }
  private once(a: Arrival, what: string, at: number): boolean { if (a.t < at || a.said.has(what)) return false; a.said.add(what); return true; }

  private draw(a: Arrival, C: Country, F: Effects, D: Debris, dt: number): void {
    const K = this.trucks, t = a.t, q = a.tow, door = a.door, L = ARRIVE, c = Math.cos(q.a), s = Math.sin(q.a);
    if (!door) { this.pop(a, C, F, dt); return; }
    // The door goes up fast, and falls down with a small jump.
    const up = t < L.shut ? 1 - Math.pow(1 - clamp(t / L.open), 2) : Math.abs(1 - Math.pow(clamp((t - L.shut) / 0.2), 2)) + (t > L.shut + 0.2 ? Math.max(0, Math.sin((t - L.shut - 0.2) * 24)) * 0.05 : 0), dc = Math.cos(door.a), ds = Math.sin(door.a);
    if (up > 0.01) this.door.put(M.makeRotationY(-door.a).setPosition(door.x - dc * 0.16, door.h + 0.72, door.y - ds * 0.16).multiply(T.makeScale(1, 4.6 * up, 1)));
    if (this.once(a, "shut", L.shut + 0.18)) { this.onSound("door", door.x, door.y, a.mine); for (const k of [1.8, -1.8]) F.dust(door.x - ds * k, door.y + dc * k, 3, { y: door.h + 0.9, size: 0.9, a: door.a, cone: 0.9, speed: 3 }); }
    // The trailer gives a little when it hits the dock. When it is empty, somebody inside pulls it in.
    const inn = clamp((t - L.roll) / (L.away - L.roll)), back = inn * inn * 13.5 + Math.sin(Math.min(1, t / 0.3) * Math.PI * 2) * -0.16 * Math.exp(-t * 7);
    if (this.once(a, "roll", L.roll)) this.onSound("roll", q.x, q.y, a.mine);
    const x = q.x - c * back, y = q.y - s * back;
    if (inn < 1) K.loose(C, x, y, q.a, q.id, a.own, -back, dt, a.looks === "giraffe" ? q.kind : ""); 
    this.leave(a, C, F, D, dt);
  }

  /** Every load has its own way to go. */
  private leave(a: Arrival, C: Country, F: Effects, D: Debris, dt: number): void {
    const t = (a.t - ARRIVE.leave) / (ARRIVE.gone - ARRIVE.leave); if (t >= 1) return;
    const K = this.trucks, q = a.tow, m = a.mem, k = clamp(t), looks = a.looks, far = 9.6, base = K.stand(B, C, q.x, q.y, q.a, 0, TRAILER.axle, 0, 0), pose = { at: M, sway: 0, left: a.left, mood: 0, awake: 0, t: K.time, dt, held: true, mem: m, far: K.farOf(q.x, q.y) };
    const jump = looks === "jelly" || looks === "giraffe" || looks === "gold" || looks === "crate", n = looks === "giraffe" ? 4 : 3;
    m.lean.to(0, dt); m.bounce.to(0, dt); m.v = 0; m.pull = 0;
    let x = 0, y = 0, squash = 1, turn = 0, roll = 0;
    if (jump) {
      // Down first, then up, and flat again where it lands
      const step = k * n, i = Math.min(n - 1, Math.floor(step)), f = clamp((step - i - 0.22) / 0.78);
      x = -far * ((i + smooth(f)) / n); y = Math.sin(f * Math.PI) * (looks === "giraffe" ? 0.95 : 1.5); squash = step - i < 0.22 ? 1 - 0.3 * Math.sin((step - i) / 0.22 * Math.PI) : 1 + 0.16 * Math.sin(f * Math.PI);
      if (i > a.hops) { a.hops = i; V.set(MID + x, FLOOR, 0).applyMatrix4(base); this.onSound(looks === "jelly" ? "boing" : "hop", V.x, V.z, a.mine); F.ring(V.x, V.z, 2.2, looks === "jelly" ? a.color : "#ffffff", 0.25, V.y); }
    } else if (looks === "piano") { x = -far * k * k * k; turn = Math.sin(k * 5) * 0.16 * k; m.v = 26 * k; if (this.once(a, "crash", ARRIVE.gone - 0.06)) { V.set(-9.4, 2.6, 0).applyMatrix4(base); this.onSound("piano", V.x, V.z, a.mine); for (let i = 0; i < (software ? 5 : 11); i++) D.add(i % 3 ? "key" : "black", V.x, V.y, V.z, { vx: Math.cos(q.a) * 7, vz: Math.sin(q.a) * 7, up: 8, wild: 5, life: 2.4 }); F.star(V.x, V.y, V.z, 3.4); if (a.mine) F.shake(0.14); } }
    else if (looks === "wheel") { x = -far * (0.25 * k + 0.75 * k * k); m.spin -= dt * 9 * k; roll = Math.sin(k * 7) * 0.09; y = Math.abs(Math.sin(k * 9)) * 0.22 * (1 - k); }
    else if (looks === "soup") { x = -far * smooth(k); turn = -k * 7; roll = Math.sin(k * 9) * 0.07; pose.left = m.left = a.left * (1 - k * 0.85); if (a.t % 0.09 < dt) { V.set(MID + x, 3.6, 0).applyMatrix4(base); F.burst(V.x, V.y, V.z, 3, a.color, { speed: 4, up: 4, size: 0.3 }); } }
    else if (looks === "rockets") {
      // One after the other they go off, because somebody could not wait.
      const shot = Math.floor(k * 6); pose.left = m.left = Math.max(0.2, a.left * (1 - shot / 6)); x = -far * clamp((k - 0.45) / 0.55) ** 2;
      if (shot > a.hops) { a.hops = shot; V.set(MID + x, 3.6, 0).applyMatrix4(base); D.add("rocket", V.x, V.y, V.z, { up: 17, wild: 3, life: 0.75, color: ["#ff5a4f", "#ffd34d", "#4ea3ff", "#7bd957"][shot % 4] }); this.onSound("rocket", V.x, V.z, a.mine); }
    }
    M.copy(base).multiply(T.makeTranslation(MID + x, FLOOR + y, 0)); if (turn) M.multiply(T.makeRotationY(turn)); if (roll) M.multiply(T.makeRotationX(roll));
    if (squash !== 1) M.multiply(T.makeScale(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash)));
    M.multiply(T.makeTranslation(-MID, -FLOOR, 0));
    // It slept the whole way. Now it is there, so it gets up and walks in itself, and it has to mind its head.
    if (looks === "giraffe") K.loads.walk(pose, clamp(a.t / 0.2), clamp((k - 0.35) / 0.3)); else K.loads.put(a.tow.kind, pose);
  }
  /** Left somewhere for half the money: no door, no show. */
  private pop(a: Arrival, C: Country, F: Effects, dt: number): void {
    const K = this.trucks, q = a.tow, k = clamp(a.t / 0.42); if (k >= 1) { a.t = 99; return; }
    const g = k < 0.35 ? 1 + 0.12 * Math.sin((k / 0.35) * Math.PI) : Math.max(0.01, 1 - ((k - 0.35) / 0.65) ** 2);
    if (this.once(a, "puff", 0.24)) { const x = q.x + Math.cos(q.a) * MID, y = q.y + Math.sin(q.a) * MID, h = C.height(x, y); for (let i = -1; i <= 1; i++) F.smoke(x + Math.cos(q.a) * i * 2.6, h + 1.4, y + Math.sin(q.a) * i * 2.6, software ? 2 : 4, "#fff4e6", { speed: 4, up: 3, size: software ? 0.7 : 1.3, alpha: 0.7, life: 0.6 }); this.onSound("puff", x, y, a.mine); }
    K.loose(C, q.x, q.y, q.a, q.id, a.own, 0, dt, q.kind, g, a.left);
  }
}
