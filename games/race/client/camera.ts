import type * as THREE from "three";
import type { Content } from "../spec.ts";
import { heightAt, spot, turn, type Track } from "../track.ts";
import type { Seen } from "./seen.ts";

// The camera behind your own car. It follows where the car goes and only half where its nose points, so a drift shows the side of the car.

const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

export class Chase {
  private yaw = 0; private back = 6; private fov = 66; private high = 0; private side = 0; private started = false; private t = 0;
  /** Put it behind the car at once: after a start, a fall, or for somebody else. */
  cut(): void { this.started = false; }

  update(camera: THREE.PerspectiveCamera, o: Seen, content: Content, dt: number, shake: number): void {
    const V = content.view.main, R = content.drive.main, p = o.p, v = o.speed, tall = innerWidth < innerHeight;
    const go = v > 5 ? Math.atan2(o.vy, o.vx) : o.aim, slip = v > 5 ? turn(o.aim - go) : 0, want = go + slip * (p.drift ? 0.25 : 0.5), fast = Math.max(0, Math.min(1.35, (v - 12) / (R.top - 12))), push = p.boosting || p.kick > 0 ? 1 : 0;
    if (!this.started) { this.started = true; this.yaw = o.aim; this.back = V.distance; this.high = o.z; this.fov = V.fov; this.side = 0; }
    this.t += dt;
    if (p.spin <= 0) this.yaw += turn(want - this.yaw) * damp(p.drift ? 6 : 8.5, dt);
    this.high += (o.z - this.high) * damp(o.up > 0.2 ? 5 : 14, dt);
    this.back += (V.distance * (tall ? 1.12 : 1) + fast * 0.5 + push * 0.9 - this.back) * damp(3.2, dt);
    this.side += (-p.yaw * 0.32 - this.side) * damp(3, dt);
    this.fov += (V.fov + V.fovMore * Math.max(0, fast - 0.25) + push * 6 + (tall ? 8 : 0) - this.fov) * damp(4, dt);
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), k = shake ** 2 * 0.5 * V.shake + (push ? 0.012 : 0) * V.shake, sx = Math.sin(this.t * 71) * k, sy = Math.sin(this.t * 57 + 2) * k;
    camera.position.set(o.x - c * this.back - s * (this.side * 0.6 + sx), this.high + V.height + sy, o.y - s * this.back + c * (this.side * 0.6 + sx));
    camera.up.set(0, 1, 0);
    camera.lookAt(o.x + c * 7 - s * sx, this.high + 0.75 + o.pitch * 5 + sy, o.y + s * 7 + c * sx);
    camera.rotateZ(-p.yaw * 0.018 * Math.min(1, v / 30));
    if (Math.abs(camera.fov - this.fov) > 0.02) { camera.fov = this.fov; camera.updateProjectionMatrix(); }
  }
  /** A slow flight along the track, for the menu and before a race. */
  tour(camera: THREE.PerspectiveCamera, t: Track, time: number, content: Content): void {
    const p = t.paths[0], s = time * 26, a = spot(p, s), b = spot(p, s + 60), z = heightAt(p, s, 0), z2 = heightAt(p, s + 60, 0);
    camera.up.set(0, 1, 0); camera.position.set(a.x - Math.sin(a.a) * 5, z + 11, a.y + Math.cos(a.a) * 5); camera.lookAt(b.x, z2 + 1, b.y);
    if (camera.fov !== content.view.main.fov) { camera.fov = content.view.main.fov; camera.updateProjectionMatrix(); }
    this.started = false;
  }
}
