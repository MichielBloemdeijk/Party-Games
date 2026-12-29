import * as THREE from "three";
import { boxAt, dockAt, outOf, tame } from "../drive.ts";
import type { Country } from "../country.ts";
import type { Spot } from "./trucks.ts";

const ease = (dt: number, speed: number) => 1 - Math.exp(-dt * speed);
/**
 * Behind the truck while you drive. In the yard of your load, or as soon as you go backwards with a trailer, it goes up and looks down on the bay, without turning around:
 * what your left hand does still goes to the left on the screen.
 */
export class ChaseCamera {
  /** 0 behind the truck, 1 above it. */
  above = 0;
  /** The door that you back up to, and how much of its roof is open, 0 to 1. */ readonly door = { x: 0, y: 0, h: 0, k: 0 };
  /** 1 while it looks at your load going in. */ private show = 0;
  private yaw = 0; private back = 11; private high = 5; private wide = 62; /** 1 when a boost begins, and then less and less. */ private kick = 0; private burnt = false;
  private at = new THREE.Vector3(); private to = new THREE.Vector3(); private fresh = true;
  /** Which side it looks past a tall load, -1 to 1, and which one it wants. */ private past = 0; private pick = -1;
  private reverse = 0; private bay = 0; private bayYaw = 0; private was = 0; private pull = 0; private tilt = 0; private lift = 0; private close = 1; private ahead = 0;
  /** Trailers that stand somewhere, so that you never look out of a load. */
  parked: readonly { x: number; y: number; a: number }[] = [];
  /** Next time it starts right behind the truck. */
  cut(): void { this.fresh = true; }

  update(camera: THREE.PerspectiveCamera, C: Country, s: Spot, o: { tow: boolean; gas: number; near: number; fov: number; /** How much the load hides the cab, 0 to 1. */ tall?: number; /** You drive around the yard where your load has to go. */ yard?: boolean; /** Seconds since your load came in, or -1. */ came?: number }, dt: number): void {
    const aspect = innerWidth / Math.max(1, innerHeight), tall = Math.max(1, Math.min(1.75, 1.15 / aspect)), going = s.v < -0.35 || (o.gas < 0 && s.v < 0.6);
    // It does not jump up for every small tap on the brake: at once in front of a bay, later in the rest of a yard, and out on the road only when you really go backwards.
    this.reverse = Math.max(0, Math.min(1.2, this.reverse + (o.tow && going ? dt : s.v > 1.2 || !o.tow ? -dt * 4 : 0)));
    // Your load is in: it stays and comes closer, for as long as you do not drive off.
    const came = o.came ?? -1, stay = !o.tow && came >= 0 && came < 1.3 && o.gas <= 0 && Math.abs(s.v) < 3 && this.above > 0.4; this.show += ((stay ? 1 : 0) - this.show) * ease(dt, stay ? 5 : 7);
    const P = o.tow || stay ? dockAt(s, C) : null, fits = !!P && P.deep < 26 && Math.abs(P.turn) < 1.2, back = stay || this.reverse > (this.above > 0.3 || fits ? 0.16 : C.ground(s.x, s.y).depot >= 0 ? 0.6 : 1), bay = back && fits ? 1 : 0, on = back || o.yard ? 1 : 0;
    // Around the yard it is above you too, a bit further ahead: the arrows go around you there, and behind the truck nobody sees them.
    this.ahead += ((o.yard && !back ? 1 : 0) - this.ahead) * ease(dt, 2.6);
    // Who goes ahead wants to see the road, and at once.
    this.above += (on - this.above) * ease(dt, !on && o.gas > 0 ? 7.5 : 3.4); this.bay += (bay - this.bay) * ease(dt, 2.6);
    if (P && bay) { const d = C.depots[P.depot], k = d.docks[P.n]; this.bayYaw = k.a; this.door.x = k.x - Math.cos(k.a) * 3; this.door.y = k.y - Math.sin(k.a) * 3; this.door.h = d.h; }
    this.door.k = Math.max(0, Math.min(1, this.bay * this.above * 1.5 - 0.35));
    const turn = o.tow ? s.dir + tame(s.tail - s.dir) * 0.42 : s.dir, want = turn + tame(s.tail - turn) * this.above, aim = want + tame(this.bayYaw - want) * this.bay * 0.85;
    if (this.fresh) { this.yaw = aim; this.above = 0; this.reverse = 0; }
    this.yaw += tame(aim - this.yaw) * ease(dt, 4.2 + this.above * 1.2);
    // With a trailer right behind you it already stands where it will be after hitching.
    const bx = Math.cos(this.yaw), bz = Math.sin(this.yaw), big = o.tow || stay || this.parked.some((t) => { const q = { x: t.x - Math.cos(t.a) * 5, y: t.y - Math.sin(t.a) * 5 }, dx = q.x - s.x, dy = q.y - s.y, back = -(dx * bx + dy * bz); return back > -2 && back < 17 && Math.abs(dy * bx - dx * bz) < 5; });
    if (this.fresh) { this.was = s.v; this.pull = this.tilt = this.lift = 0; this.close = 1; }
    this.pull += (Math.max(-14, Math.min(14, (s.v - this.was) / Math.max(dt, 0.004))) - this.pull) * ease(dt, 5); this.was = s.v;
    const fast = Math.max(0, s.v) / 27, far = (big ? 17.5 : 11) * o.near * (1 + (tall - 1) * 0.55) + fast * 2.2 + this.pull * 0.13 + (s.burn ? 1.5 : 0), up = (big ? 9.2 : 5.4) * o.near * (1 + (tall - 1) * 0.5);
    if (this.fresh) { this.back = far; this.high = up; }
    if (s.burn && !this.burnt) this.kick = 1; this.burnt = s.burn; this.kick = Math.max(0, this.kick - dt / 0.45);
    this.back += (far - this.back) * ease(dt, s.burn ? 5 : 2.5); this.high += (up - this.high) * ease(dt, 2.5);
    const c = Math.cos(this.yaw), z = Math.sin(this.yaw), A = this.above, mid = boxAt(s, -5), dock = P && this.bay > 0.02 ? C.depots[P.depot].docks[P.n] : null, k = dock ? this.bay * 0.3 : 0;
    // From above it is about the trailer and the place where it goes.
    const lx = s.x + c * (6 + fast * 5), ly = s.y + z * (6 + fast * 5), // Upright, and on a small screen, the plates are above, so everything moves down a bit.
      low = Math.max(0, tall - 1) * 5.5 + (aspect > 1.2 && innerHeight < 520 ? 4 * (1 - this.bay) : 0) - Math.max(-2.5, Math.min(1, ((P?.deep ?? 7) - 7) * 0.25)) * this.bay + 7 * this.ahead, tx = mid.x + c * low + ((dock?.x ?? mid.x) + (dock ? Math.cos(dock.a) * 5 : 0) - mid.x) * k, ty = mid.y + z * low + ((dock?.y ?? mid.y) + (dock ? Math.sin(dock.a) * 5 : 0) - mid.y) * k;
    const gx = lx + (tx - lx) * A, gy = ly + (ty - ly) * A, gh = C.height(s.x, s.y) + (1.9 + (0.5 - 1.9) * A), down = this.back + (8.5 * tall * (1 - 0.45 * this.show) - this.back) * A, top = this.high + ((25 + (tall > 1.2 ? 0 : 3) + 5 * this.ahead + Math.max(0, Math.min(5, (P?.deep ?? 0) - 11)) * this.bay) * tall * o.near * (1 - 0.3 * this.show) - this.high) * A;
    const ox = s.x + (tx - s.x) * A, oy = s.y + (ty - s.y) * A;
    let px = ox - c * down, py = oy - z * down;
    // Past a tall load: from the side where the cab comes out in a bend, and else from the left, where the others come from.
    const bend = tame(s.dir - s.tail); if (Math.abs(bend) > 0.1) this.pick = Math.sign(bend); else if (Math.abs(bend) < 0.03 && s.v > 3) this.pick = -1;
    this.past += (this.pick * (o.tall ?? 0) * (o.tow ? 1 : 0) * (1 - A) - this.past) * (this.fresh ? 1 : ease(dt, 1.5));
    const beside = this.past * 3.3, rise = Math.abs(this.past) * 1.6; px -= z * beside; py += c * beside;
    // Something between you and the lens: look over it, with room for the lens itself, or come closer when it is too high for that.
    let lift = 0, close = 1; const eye = C.height(s.x, s.y) + 2.4;
    if (A < 0.5) for (let k = 2; k <= 10; k++) {
      const f = k / 10, x = ox - c * down * f, y = oy - z * down * f, line = eye + (top - 2.4) * f;
      for (const b of C.boxesAt(x, y)) { if (b.kind === "post" || !outOf(b, x, y, 1.3)) continue; const over = b.h + b.tall + 0.9 + Math.max(0, f - 0.7) * 11 - line; // The hall of a yard fills the screen even from above, and on an upright one every roof does: stay in front of it.
        if ((b.kind === "shed" || (tall > 1.2 && f > 0.45)) && over > (b.kind === "shed" ? -5 : 0)) { close = Math.min(close, Math.max(0.5, f - 0.12)); continue; }
        if (over <= 0) continue; if (over / f < 6.5) lift = Math.max(lift, over / f); else close = Math.min(close, Math.max(0.28, f - 0.16)); }
    }
    this.lift += (lift - this.lift) * ease(dt, lift > this.lift ? 9 : 2.5); this.close = this.fresh ? close : this.close + (close - this.close) * ease(dt, close < this.close ? 14 : 2.5);
    if (this.close < 0.995) { px = ox - c * down * this.close; py = oy - z * down * this.close; }
    let ph = C.height(s.x, s.y) + top + this.lift + rise;
    // Hills and roofs behind you do not get in between.
    ph = Math.max(ph, C.height(px, py) + 3);
    if (A > 0.5) for (const b of C.boxesAt(px, py)) if (outOf(b, px, py, 2.5)) ph = Math.max(ph, b.h + b.tall + 6);
    // From above, everything close to the lens is cut away: that is the roof of the building where you park.
    const near = 0.5 + 15.5 * this.bay * Math.max(0, A * 2 - 1) * (1 - 0.65 * this.show);
    if (Math.abs(camera.near - near) > 0.01) { camera.near = near; camera.updateProjectionMatrix(); }
    const follow = this.fresh ? 1 : ease(dt, 13);
    this.at.x += (px - this.at.x) * follow; this.at.z += (py - this.at.z) * follow; this.at.y += (ph - this.at.y) * (this.fresh ? 1 : ease(dt, 6));
    this.to.x += (gx - this.to.x) * follow; this.to.z += (gy - this.to.z) * follow; this.to.y += (gh - this.to.y) * (this.fresh ? 1 : ease(dt, 7));
    this.fresh = false;
    camera.position.copy(this.at);
    // It leans into a bend, a little.
    this.tilt += (Math.max(-0.045, Math.min(0.045, tame(aim - this.yaw) * 0.12)) * (1 - A) - this.tilt) * ease(dt, 4);
    camera.up.set(-Math.sin(this.yaw) * this.tilt, 1, Math.cos(this.yaw) * this.tilt); camera.lookAt(this.to);
    const base = o.fov * (aspect < 1 ? 1.12 : 1) + (s.burn ? 9 + 5 * this.kick : 0) + fast * 4;
    this.wide += (base - this.wide) * ease(dt, s.burn ? 13 : 2.6);
    if (Math.abs(camera.fov - this.wide) > 0.01) { camera.fov = this.wide; camera.updateProjectionMatrix(); }
  }
  /** The break: your truck from the front, in the part of the picture that the list and the shop leave free. */
  shop(camera: THREE.PerspectiveCamera, C: Country, s: Spot, t: number): void {
    const a = s.dir + 0.75 + Math.sin(t * 0.35) * 0.22, r = 13, x = s.x + Math.cos(a) * r, y = s.y + Math.sin(a) * r, h = C.height(s.x, s.y), W = innerWidth, H = innerHeight;
    camera.up.set(0, 1, 0); camera.position.set(x, Math.max(h + 3.6, C.height(x, y) + 1.4), y); camera.lookAt(s.x + Math.cos(s.dir), h + 2.1, s.y + Math.sin(s.dir));
    camera.near = 0.5; camera.fov = 44; camera.setViewOffset(W, H, W > H && H >= 520 ? -0.2 * W : 0, W > H && H >= 520 ? 0.2 * H : 0, W, H); this.off = this.fresh = true;
  }
  /** The picture is moved aside. */ private off = false;
  /** The middle is the middle again. */ level(camera: THREE.PerspectiveCamera): void { if (this.off) { this.off = false; camera.clearViewOffset(); } }
  /** The end belongs to whoever won: low along the truck, from the tail to the nose, and `t` is how long already. */
  hail(camera: THREE.PerspectiveCamera, C: Country, s: Spot, tow: boolean, t: number): void {
    const k = 1 - Math.pow(1 - Math.min(1, t / 2.6), 2.2), tall = innerWidth < innerHeight ? 1.45 : 1, a = s.dir + 2.5 - 2.05 * k - t * 0.03, r = (tow ? 13.5 - 3 * k : 10.5 - 1.5 * k) * tall, x = s.x + Math.cos(a) * r, y = s.y + Math.sin(a) * r, h = C.height(s.x, s.y), back = tow ? 2.4 * (1 - k) : 0;
    camera.up.set(0, 1, 0); camera.position.set(x, Math.max(h + 2.2 + 1.4 * (1 - k), C.height(x, y) + 1.2), y); camera.lookAt(s.x - Math.cos(s.tail) * back, h + 2.7, s.y - Math.sin(s.tail) * back);
    if (camera.fov !== 46 || camera.near !== 0.5) { camera.near = 0.5; camera.fov = 46; camera.updateProjectionMatrix(); } this.fresh = true;
  }
  /** Slowly around a place, for the lobby and the end. */
  tour(camera: THREE.PerspectiveCamera, C: Country, x: number, y: number, t: number, r: number, high: number): void {
    const a = t * 0.07, h = C.height(x, y);
    camera.up.set(0, 1, 0); camera.position.set(x + Math.cos(a) * r, h + high, y + Math.sin(a) * r); camera.lookAt(x, h + 3, y);
    if (camera.fov !== 50 || camera.near !== 0.5) { camera.near = 0.5; camera.fov = 50; camera.updateProjectionMatrix(); }
    this.fresh = true;
  }
}
