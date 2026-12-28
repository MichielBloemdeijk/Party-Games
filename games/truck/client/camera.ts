import * as THREE from "three";
import { boxAt, dockAt, outOf, tame } from "../drive.ts";
import type { Country } from "../country.ts";
import type { Spot } from "./trucks.ts";

const ease = (dt: number, speed: number) => 1 - Math.exp(-dt * speed);
/**
 * Behind the truck while you drive. As soon as you go backwards with a trailer it goes up and looks down on the bay, without turning around:
 * what your left hand does still goes to the left on the screen.
 */
export class ChaseCamera {
  /** 0 behind the truck, 1 above it. */
  above = 0;
  private yaw = 0; private back = 11; private high = 5; private wide = 62;
  private at = new THREE.Vector3(); private to = new THREE.Vector3(); private fresh = true;
  private reverse = 0; private bay = 0; private bayYaw = 0;
  /** Next time it starts right behind the truck. */
  cut(): void { this.fresh = true; }

  update(camera: THREE.PerspectiveCamera, C: Country, s: Spot, o: { tow: boolean; gas: number; stun: boolean; near: number; fov: number; side: number }, dt: number): void {
    const aspect = innerWidth / Math.max(1, innerHeight), tall = Math.max(1, Math.min(1.75, 1.15 / aspect)), going = s.v < -0.35 || (o.gas < 0 && s.v < 0.6);
    // It does not jump up for every small tap on the brake.
    this.reverse = Math.max(0, Math.min(0.5, this.reverse + (o.tow && going ? dt : s.v > 1.2 || !o.tow ? -dt * 1.6 : 0)));
    const on = this.reverse > 0.16 ? 1 : 0, P = o.tow ? dockAt(s, C) : null, bay = on && P && P.deep < 26 && Math.abs(P.turn) < 1.2 ? 1 : 0;
    this.above += (on - this.above) * ease(dt, 3.4); this.bay += (bay - this.bay) * ease(dt, 2.6);
    if (P && bay) this.bayYaw = C.depots[P.depot].docks[P.n].a;
    const turn = o.tow ? s.dir + tame(s.tail - s.dir) * 0.42 : s.dir, want = turn + tame(s.tail - turn) * this.above, aim = want + tame(this.bayYaw - want) * this.bay * 0.85;
    if (this.fresh) { this.yaw = aim; this.above = 0; this.reverse = 0; }
    this.yaw += tame(aim - this.yaw) * ease(dt, 4.2 + this.above * 1.2);
    const fast = Math.max(0, s.v) / 27, far = (o.tow ? 17.5 : 11) * o.near * (1 + (tall - 1) * 0.55) + fast * 2.2, up = (o.tow ? 9.2 : 5.4) * o.near * (1 + (tall - 1) * 0.5);
    this.back += (far - this.back) * ease(dt, 2.5); this.high += (up - this.high) * ease(dt, 2.5);
    const c = Math.cos(this.yaw), z = Math.sin(this.yaw), A = this.above, mid = boxAt(s, -5), dock = P && this.bay > 0.02 ? C.depots[P.depot].docks[P.n] : null, k = dock ? this.bay * 0.3 : 0;
    // From above it is about the trailer and the place where it goes.
    const lx = s.x + c * (6 + fast * 5), ly = s.y + z * (6 + fast * 5), tx = mid.x + ((dock?.x ?? mid.x) + (dock ? Math.cos(dock.a) * 5 : 0) - mid.x) * k, ty = mid.y + ((dock?.y ?? mid.y) + (dock ? Math.sin(dock.a) * 5 : 0) - mid.y) * k;
    const gx = lx + (tx - lx) * A, gy = ly + (ty - ly) * A, gh = C.height(s.x, s.y) + (1.9 + (0.5 - 1.9) * A), down = this.back + (8.5 * tall - this.back) * A, top = this.high + (25 * tall * o.near - this.high) * A;
    const ox = s.x + (tx - s.x) * A, oy = s.y + (ty - s.y) * A;
    let px = ox - c * down, py = oy - z * down;
    // With your back against a building it comes closer, so that no roof gets in between.
    if (A < 0.5) for (let f = 1; f > 0.3 && C.boxesAt(px, py).some((b) => outOf(b, px, py, 1.2)); f -= 0.06) { px = ox - c * down * f; py = oy - z * down * f; }
    let ph = C.height(s.x, s.y) + top;
    // Hills and roofs behind you do not get in between.
    ph = Math.max(ph, C.height(px, py) + 3);
    if (A > 0.5) for (const b of C.boxesAt(px, py)) if (outOf(b, px, py, 2.5)) ph = Math.max(ph, b.h + b.tall + 6);
    // From above, everything close to the lens is cut away: that is the roof of the building where you park.
    const near = 0.5 + 15.5 * this.bay * Math.max(0, A * 2 - 1);
    if (Math.abs(camera.near - near) > 0.01) { camera.near = near; camera.updateProjectionMatrix(); }
    const follow = this.fresh ? 1 : ease(dt, 13);
    this.at.x += (px - this.at.x) * follow; this.at.z += (py - this.at.z) * follow; this.at.y += (ph - this.at.y) * (this.fresh ? 1 : ease(dt, 6));
    this.to.x += (gx - this.to.x) * follow; this.to.z += (gy - this.to.z) * follow; this.to.y += (gh - this.to.y) * (this.fresh ? 1 : ease(dt, 7));
    this.fresh = false;
    camera.position.copy(this.at); camera.up.set(0, 1, 0); camera.lookAt(this.to);
    const base = o.fov * (aspect < 1 ? 1.12 : 1) + (s.burn ? 9 : 0) + fast * 4;
    this.wide += (base - this.wide) * ease(dt, 4);
    if (Math.abs(camera.fov - this.wide) > 0.01) { camera.fov = this.wide; camera.updateProjectionMatrix(); }
  }
  /** Slowly around a place, for the lobby and the end. */
  tour(camera: THREE.PerspectiveCamera, C: Country, x: number, y: number, t: number, r: number, high: number): void {
    const a = t * 0.07, h = C.height(x, y);
    camera.position.set(x + Math.cos(a) * r, h + high, y + Math.sin(a) * r); camera.lookAt(x, h + 3, y);
    if (camera.fov !== 50 || camera.near !== 0.5) { camera.near = 0.5; camera.fov = 50; camera.updateProjectionMatrix(); }
    this.fresh = true;
  }
}
