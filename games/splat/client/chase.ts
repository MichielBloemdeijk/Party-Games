import type { PerspectiveCamera } from "three";
import { castRay, type Solid } from "../solids.ts";

const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
interface Subject { x: number; y: number; z: number; aim: number; pitch: number }

/** A camera just off the paint line. The shooter stays in frame even against a wall or under a roof. */
export class Chase {
  yaw = 0;
  pitch = 0;
  private lift = 0;
  private back = 0;
  private who = "";
  private side = 1;
  private time = 0;
  private next = 0;
  private offset = 0;
  private rise = 0;

  move(camera: PerspectiveCamera, field: { hx: number; hy: number }, solids: Solid[], id: string, p: Subject, air: boolean, dt: number, reduced: boolean): number {
    this.time += dt;
    const cut = id !== this.who, narrow = Math.max(0, 1 - camera.aspect);
    if (cut) {
      this.who = id;
      this.side *= -1;
      this.next = this.time;
      this.pitch = p.pitch;
    }
    const reach = (air ? 7 : 4.4) * (1 + narrow * 0.6);
    // How far the camera can pull back at this angle without clipping scenery, cover or a net.
    const room = (yaw: number, lift: number) => {
      const flat = reach * Math.cos(lift), x = -Math.cos(yaw) * flat, y = -Math.sin(yaw) * flat;
      const t = castRay(solids, p.x, p.y, p.z, x, y, reach * Math.sin(lift), 0.16)?.t ?? 1;
      if (air) return t * reach;
      const edge = (at: number, by: number, half: number) => by ? (half - 0.18 - Math.sign(by) * at) / Math.abs(by) : 1;
      return reach * Math.max(0, Math.min(t, edge(p.x, x, field.hx), edge(p.y, y, field.hy)));
    };
    const arc = reduced ? 0 : Math.sin(this.time * 0.65) * 0.09;
    const height = air ? Math.min(1.34, Math.max(0.45, -p.pitch)) : 0.35;
    const shoulder = (side: number) => p.aim + side * (0.36 + arc) * (1 - narrow * 0.6);
    let angle = air ? shoulder(this.side) : p.aim + this.offset, lift = air ? height : this.rise;
    const blend = 1 - Math.exp(-6 * dt);
    // The path between two clear angles can still pass through the corner of a wall.
    const between = () => room(this.yaw + turn(angle - this.yaw) * blend, this.lift + (lift - this.lift) * blend);
    let free = cut ? 0 : between();
    // Prefer a small change of angle to a hard cut. In a doorway switch shoulders only
    // when the new shot gives enough room, so the camera never bounces between the jambs.
    if (!air && (this.next <= this.time || free < 1.65)) {
      this.next = this.time + 0.16;
      let best = -Infinity, space = 0;
      for (const sign of [this.side, -this.side]) {
        for (const [a, up] of [[shoulder(sign), height], [shoulder(sign), 0.08], [p.aim + sign * 1.1, 0.4], [p.aim + sign * 1.55, 0.1], [p.aim + sign * 2.4, 0.24], [p.aim + sign * 0.3, 1.05]]) {
          const available = room(a, up), cost = Math.abs(turn(a - p.aim)) * 0.52 + Math.abs(up - height) * 1.3;
          const score = available - cost - (cut ? 0 : Math.abs(turn(a - this.yaw)) * 0.62);
          if (score > best) { best = score; space = available; angle = a; lift = up; this.side = sign; }
        }
      }
      // A narrow passage may be straight ahead or behind. In a pinch face the runner.
      if (space < 2.2) for (let n = 0; n < 12; n++) {
        const a = n * Math.PI / 6, available = room(a, 0.1);
        if (available > space) { space = available; angle = a; lift = 0.1; }
      }
      if (!cut) free = between();
    }
    this.offset = angle - p.aim; this.rise = lift;
    const jump = cut || free < 1.65 && room(angle, lift) >= 1.65;
    const k = jump ? 1 : blend;
    this.yaw += turn(angle - this.yaw) * k;
    this.lift += (lift - this.lift) * k;
    this.pitch += (p.pitch - this.pitch) * k;
    // Slide in at once, ease back out. Never interpolate through a wall.
    const safe = jump ? room(this.yaw, this.lift) : free;
    this.back = jump ? safe : Math.min(safe, this.back + (reach - this.back) * (1 - Math.exp(-4 * dt)));
    const flat = this.back * Math.cos(this.lift);
    camera.position.set(p.x - Math.cos(this.yaw) * flat, p.z + this.back * Math.sin(this.lift), p.y - Math.sin(this.yaw) * flat);
    const pitch = air ? this.pitch : Math.min(0.4, Math.max(-0.45, this.pitch));
    const fov = Math.min(95, 55 + narrow * 24 + Math.max(0, 3.2 - this.back) * 14);
    // Limit the angle between camera-to-player and camera-to-target. Even on a
    // steep or sideways shot, the player's chest stays in the middle half of the frame.
    const facing = Math.cos(this.yaw - p.aim);
    const dot = facing * Math.cos(this.lift) * Math.cos(pitch) - Math.sin(this.lift) * Math.sin(pitch);
    const limit = 0.48 * Math.tan(fov * Math.PI / 360) * Math.min(1, camera.aspect);
    const maxLead = limit / Math.max(0.001, Math.sqrt(Math.max(0, 1 - dot * dot)) - limit * dot);
    const lead = this.back * Math.min(maxLead, (air ? 0.95 : 0.72) * Math.max(0, facing));
    camera.up.set(0, 1, 0);
    camera.lookAt(p.x + Math.cos(p.aim) * Math.cos(pitch) * lead, p.z + Math.sin(pitch) * lead, p.y + Math.sin(p.aim) * Math.cos(pitch) * lead);
    return fov;
  }
}
