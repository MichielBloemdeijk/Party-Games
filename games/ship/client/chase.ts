import { C } from "../parts.ts";
import type { Ship } from "../schema.ts";
import type { Orbit } from "./view.ts";

// The camera behind your ship while you fly: you see your own rocket with its fire and stickers, it leans into turns, and it runs away from you a little when it leaves.

const turnTo = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export class Chase {
  /** How far the ship leans over, in radians. The view turns it. */
  lean = 0;
  /** How fast it goes, in metres a second. */
  speed = 0;
  private on = false;
  private round = 0;
  private near = 0;
  private late = 0;
  private a = 0;
  private x = 0; private y = 0;
  private spin = 0;
  private push = 0;
  private idle = 9;
  private last = { yaw: 0, pitch: 0 };
  /** Starts in front of the nose and swings round to the back. For who just went out through the window. */
  swoop(): void { this.round = 1; this.on = false; }
  stop(): void { this.on = false; this.lean *= 0.8; }
  /** Where the camera has to be, seen from the ship. `soft` is where the ship is drawn. */
  update(ship: Ship, soft: { x: number; y: number; a: number }, look: { yaw: number; pitch: number }, dt: number, tall: boolean): Orbit {
    if (!this.on) { this.on = true; this.near = this.round ? 0.55 : 0.35; this.a = soft.a; this.x = soft.x; this.y = soft.y; this.late = this.spin = this.speed = this.push = 0; look.yaw = Math.PI / 2; look.pitch = 0; this.last = { ...look }; }
    const k = (v: number) => 1 - Math.exp(-dt * v), fast = Math.min(60, Math.hypot(soft.x - this.x, soft.y - this.y) / Math.max(dt, 0.001)), w = turnTo(soft.a - this.a) / Math.max(dt, 0.001);
    this.x = soft.x; this.y = soft.y; this.a = soft.a;
    this.speed += (fast - this.speed) * k(4); this.spin += (w - this.spin) * k(5);
    this.late += (this.spin * 0.34 - this.late) * k(3.2); this.lean += (Math.max(-0.4, Math.min(0.4, this.spin * 0.42)) - this.lean) * k(4);
    this.push += ((ship.burn ? 1 : 0) - this.push) * k(1.6); this.near += (1 - this.near) * k(this.round ? 1.6 : 3.2); this.round = Math.max(0, this.round - dt / 2.1);
    // After you looked around it goes back to behind the ship by itself.
    if (Math.abs(look.yaw - this.last.yaw) + Math.abs(look.pitch - this.last.pitch) > 0.002) this.idle = 0; else this.idle += dt;
    if (this.idle > 1.4 && ship.burn) { look.yaw += turnTo(Math.PI / 2 - look.yaw) * k(1.8); look.pitch += (0 - look.pitch) * k(1.8); }
    this.last = { yaw: look.yaw, pitch: look.pitch };
    let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
    for (const r of ship.rooms.values()) { x0 = Math.min(x0, r.x); x1 = Math.max(x1, r.x); y0 = Math.min(y0, r.y); y1 = Math.max(y1, r.y); }
    const size = Math.hypot(x1 - x0 + 1, y1 - y0 + 1) * C * 0.5, half = this.round, ease = half * half * (3 - 2 * half);
    // The ship stays small, low in the picture: you look at where you go. A narrow lens keeps planets round.
    const far = (36 + size * (tall ? 8.5 : 7)) * this.near + this.push * 3 + this.speed * 0.09;
    return { yaw: look.yaw + Math.PI + ease * Math.PI * 0.94 - this.late, pitch: Math.max(-0.9, Math.min(1.35, 0.24 - look.pitch * 0.9 - ease * 0.1)), far, x: ((x0 + x1) / 2) * C, y: ((y0 + y1) / 2) * C + 1.4, z: 1.2 + far * (tall ? 0.1 : 0.125) * (1 - ease), fov: 33 + this.push * 4, roll: this.lean * 0.22 };
  }
}
