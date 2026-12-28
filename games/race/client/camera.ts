import type * as THREE from "three";
import type { Content } from "../spec.ts";
import { along, heightAt, locate, nearest, spot, turn, type Path, type Track } from "../track.ts";
import type { Seen } from "./seen.ts";

// The camera behind your own car. It follows where the car goes and only partly where its nose points, so a drift shows the side of the car.
//
// Fast, and still calm to look at: the horizon stays nearly level, nothing turns faster than the road does, and it shakes in centimetres.
// What makes it feel fast is at the edges: a wider view, and a road that is close below you.

const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt), clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** Metres between the camera and a wall, and between the camera and the road. */
const WALL = 0.7, ABOVE = 1.35;

export class Chase {
  private yaw = 0; private look = 0; private back = 6; private fov = 66; private high = 0; private started = false; private slow = false; private t = 0;
  private dip = 0; private dipv = 0; private wasUp = 0; private fall = 0; private lastZ = 0; private kick = 0; private orbit = 0; private near = 1;
  private at = { s: 0, lat: 0 };
  /** Put it behind the car at once: after a start, a fall, or for somebody else. With `slow` it comes down from above instead. */
  cut(slow = false): void { this.started = false; this.slow = slow; }

  update(camera: THREE.PerspectiveCamera, o: Seen, content: Content, dt: number, shake: number, track?: Track): void {
    const V = content.view.main, top = content.drive.main.top, p = o.p, v = o.speed, tall = innerWidth < innerHeight, path = track?.paths[p.path];
    const go = v > 5 ? Math.atan2(o.vy, o.vx) : o.aim, slip = v > 5 ? turn(o.aim - go) : 0, fast = clamp((v - 10) / (top - 10), 0, 1.35), push = p.boosting || p.kick > 0 ? 1 : 0;
    if (!this.started) {
      this.started = true; this.yaw = o.aim; this.look = 0; this.high = o.z; this.fov = V.fov; this.dip = this.dipv = this.fall = this.orbit = 0; this.near = this.slow ? 0 : 1; this.back = V.distance; this.slow = false; this.lastZ = o.z;
    }
    this.t += dt; this.near = Math.min(1, this.near + dt / 1.5);

    // Where it wants to be: behind where the car goes. While you spin it waits.
    if (p.spin <= 0 && p.back <= 0) this.yaw += turn(go + slip * V.drift * (p.drift ? 1 : 2) - this.yaw) * damp(p.drift ? 6.5 : 9, dt);
    // Where it looks: into the next corner, before you turn.
    const far = path && p.back <= 0 ? turn(path.a[nearest(path, p.s + 12 + v * 0.55)] - path.a[nearest(path, p.s)]) : 0;
    this.look += (clamp(far * V.corner, -0.2, 0.2) - this.look) * damp(2.6, dt);
    // After the finish it goes around your car, so that you see yourself wave.
    const done = p.time > 0 ? 1 : 0; this.orbit += ((done ? 2.55 : 0) - this.orbit) * damp(done ? 0.75 : 5, dt);

    // Up and down: the road at once, a jump a bit later, and a landing pushes it down.
    const down = dt > 0 ? clamp((o.z - this.lastZ) / dt, -30, 30) : 0; this.lastZ = o.z;
    if (o.up > 0.25) this.fall += (down - this.fall) * damp(20, dt); else if (this.wasUp > 0.25) { this.dipv -= clamp(-this.fall * 0.2, 0, 2.6) * V.shake; this.fall = 0; }
    this.wasUp = o.up; for (let left = dt; left > 1e-5; left -= 1 / 120) { const h = Math.min(left, 1 / 120); this.dipv += (-this.dip * 130 - this.dipv * 13) * h; this.dip += this.dipv * h; }
    this.high += (o.z - this.high) * damp(o.up > 0.2 ? 6 : 16, dt); this.high = clamp(this.high, o.z - 1.2, o.z + 1.6);

    // The car runs away from it for a moment when you boost, and then it is there again.
    this.kick += (push - this.kick) * damp(push ? 7 : 2.4, dt); const pull = push ? this.kick * (1 - this.kick) * 4 : 0;
    const start = 1 - (1 - this.near) ** 3, want = V.distance * (tall ? 1.1 : 1) + fast * 0.35 + this.kick * 0.35 + pull * 0.8 + done * 1.2; this.back += (want - this.back) * damp(4, dt);
    this.fov += (V.fov + V.fovMore * clamp(fast - 0.2, 0, 1) + this.kick * V.fovBoost + (tall ? 8 : 0) - done * 12 - this.fov) * damp(5, dt);

    // Shaking is a few slow waves on top of each other. Fast ones make people sick, and you see them as blur.
    const k = V.shake * (shake ** 2 * 0.22 + this.kick * 0.006 + Math.max(0, fast - 0.85) * 0.006), T = this.t, wx = (Math.sin(T * 41) + Math.sin(T * 27 + 1)) * 0.5 * k, wy = (Math.sin(T * 36 + 2) + Math.sin(T * 23)) * 0.5 * k;
    const yaw = this.yaw + this.orbit, back = this.back + (1 - start) * 7, c = Math.cos(yaw), s = Math.sin(yaw);
    let x = o.x - c * back - s * wx, y = o.y - s * back + c * wx, high = V.height * (tall ? 1.12 : 1) * (1 + done * 0.12) + (1 - start) * 4.5; const base = this.high;
    // Never through a wall, and never through a hill.
    if (path) [x, y, high] = this.inside(path, x, y, p.s - Math.cos(this.orbit) * back, base, high);
    camera.position.set(x, base + high + this.dip + wy, y);
    const view = yaw + this.look * (1 - done), ahead = done ? 0.2 : 7, lx = o.x + Math.cos(view) * ahead, ly = o.y + Math.sin(view) * ahead;
    camera.up.set(0, 1, 0); camera.lookAt(lx - s * wx * 0.6, base + (done ? 0.7 : 0.8) + clamp(o.pitch, -0.25, 0.25) * 5 + this.dip * 0.6 + wy * 0.6, ly + c * wx * 0.6);
    camera.rotateZ(clamp(-p.yaw * 0.012 * Math.min(1, v / 30), -0.024, 0.024) * (1 - done));
    if (Math.abs(camera.fov - this.fov) > 0.02) { camera.fov = this.fov; camera.updateProjectionMatrix(); }
  }

  private inside(path: Path, x: number, y: number, guess: number, base: number, high: number): [number, number, number] {
    if (!path.closed && (guess < 0 || guess > path.length)) return [x, y, high];
    const q = this.at; locate(path, x, y, guess, q); const i = nearest(path, q.s), half = along(path, path.half, q.s), side = q.lat < 0 ? path.left[i] : path.right[i], open = q.lat < 0 ? path.leftOpen[i] : path.rightOpen[i], most = half + side - WALL;
    // A little out of the way is a wall. A lot is a place where two roads meet, and there is none.
    const over = Math.abs(q.lat) - most; if (!open && over > 0 && over < 6) { const a = path.a[i], d = over * Math.sign(q.lat); x += Math.sin(a) * d; y -= Math.cos(a) * d; q.lat -= d; }
    if (!path.hole[i]) high = Math.max(high, heightAt(path, q.s, clamp(q.lat, -half, half)) + ABOVE - base > 6 ? high : heightAt(path, q.s, clamp(q.lat, -half, half)) + ABOVE - base);
    return [x, y, high];
  }

  /** A slow flight along the track, for the menu and before a race. */
  tour(camera: THREE.PerspectiveCamera, t: Track, time: number, content: Content): void {
    const p = t.paths[0], s = time * 24, a = spot(p, s), b = spot(p, s + 55), sway = Math.sin(time * 0.21) * 3; let z = 0, z2 = 0;
    // The mean of what comes, so that a jump or a hill does not make it nod.
    for (const d of [-20, -10, 0, 10, 20]) { z += heightAt(p, s + d, 0) / 5; z2 += heightAt(p, s + 55 + d, 0) / 5; }
    camera.up.set(0, 1, 0); camera.position.set(a.x - Math.sin(a.a) * sway, Math.max(z, heightAt(p, s, 0)) + 7.5 + Math.sin(time * 0.17) * 1.5, a.y + Math.cos(a.a) * sway); camera.lookAt(b.x, z2 + 1.5, b.y);
    const fov = content.view.main.fov - 4; if (Math.abs(camera.fov - fov) > 0.02) { camera.fov = fov; camera.updateProjectionMatrix(); }
    this.started = false; this.slow = true;
  }
}
