import type * as THREE from "three";
import type { Fx } from "../schema.ts";
import type { Content } from "../spec.ts";
import { along, heightAt, locate, nearest, spot, turn, type Path, type Track } from "../track.ts";
import { Spring } from "./cars/jolt.ts";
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
  private dip = 0; private dipv = 0; private wasUp = 0; private fall = 0; private lastZ = 0; private kick = 0; private orbit = 0; private apart = 0;
  /** There is a table on the screen: on a wide one your car goes to the right of it, and on a tall one below it. */
  beside = false;
  /** On the grid, with the red lights: it starts in front of your driver, and is behind your car well before they go out. */
  grid = false;
  /** The first red light is on. Before that the start card may cover everything, so it waits. */
  lit = false; private since = 0;
  private first = false; private lag = 0; private bang = 0; private creep = 0; private lamps = 0; private near = 1; private rise = 0; private side = 0; private bend = 0; private down = false; private hold = { x: 0, y: 0, z: 0, vx: 0, vy: 0, high: 0 }; private was = { x: 0, y: 0 }; private eye = { x: 0, y: 0 };
  private at = { s: 0, lat: 0 }; private push = new Spring(190, 14); private lift = new Spring(210, 15); private punch = 0; private punched = 0; private boosted = false;
  /** Put it behind the car at once: after a start, a fall, or for somebody else. With `slow` it comes down from above instead. */
  cut(slow = false): void { this.started = false; this.since = 0; this.slow = slow; }

  /** A knock against your own car pushes the camera the same way, once. That says from where it came, and a shaking picture does not. */
  event(f: Fx, get: (id: string) => Seen | undefined, me: string): void {
    if (f.k === "light") { this.punched = Math.max(this.punched, -2.5) - 1.2; this.lamps = f.n; } else if (f.k === "go") { this.punched = 7; this.lamps = 0; }
    if (!("id" in f)) return; const o = get(me); if (!o) return;
    if (f.k === "finish" && f.id === me) this.punched = -15;
    if (f.k === "wall" && f.id === me) { this.push.v -= (Math.sign(o.p.lat) || 1) * 7 * f.p; this.lift.v -= 3 * f.p; }
    else if ((f.k === "bump" || f.k === "shove") && (f.id === me || f.by === me)) { const q = get(f.id === me ? f.by : f.id); if (q) this.push.v -= Math.sign((q.y - o.y) * Math.cos(o.aim) - (q.x - o.x) * Math.sin(o.aim)) * (2 + 5 * (f.k === "bump" ? f.p : f.id === me ? 1.3 : 0.5)); }
    else if (f.k === "drift" && f.id === me && f.n) this.punched = [0, 6, 9, 13][f.n];
    else if (f.k === "hit" && f.id === me) { this.lift.v += 6; this.push.v += 3; }
  }

  update(camera: THREE.PerspectiveCamera, o: Seen, content: Content, dt: number, shake: number, track?: Track): void {
    const V = content.view.main, top = content.drive.main.top, p = o.p, v = o.speed, tall = innerWidth < innerHeight, path = track?.paths[p.path];
    if (this.falls(camera, o, path, dt)) return;
    const go = v > 5 ? Math.atan2(o.vy, o.vx) : o.aim, slip = v > 5 ? turn(o.aim - go) : 0, fast = clamp((v - 10) / (top - 10), 0, 1.35), push = p.boosting || p.kick > 0 ? 1 : 0;
    if (!this.started) {
      this.started = true; this.yaw = o.aim; this.look = 0; this.high = o.z; this.fov = V.fov; this.dip = this.dipv = this.fall = this.orbit = this.rise = this.side = this.bend = 0; this.near = this.slow ? 0 : 1; this.back = V.distance; this.slow = false; this.lastZ = o.z;
    }
    this.t += dt; this.near = Math.min(1, this.near + dt / 1.5);

    // Where it wants to be: behind where the car goes. While you spin it waits.
    if (p.spin <= 0 && p.back <= 0) this.yaw += turn(go + slip * V.drift * (p.drift ? 1 : 2) - this.yaw) * damp(p.drift ? 6.5 : 9, dt);
    // Where it looks: into the next corner, before you turn.
    const far = path && p.back <= 0 ? turn(path.a[nearest(path, p.s + 12 + v * 0.55)] - path.a[nearest(path, p.s)]) : 0;
    this.look += (clamp(far * V.corner, -0.2, 0.2) - this.look) * damp(2.6, dt);
    // Right behind somebody it goes up and a little to the side, so that you see who it is. Before a tight corner it goes up, so that you see where it ends.
    this.rise += (p.draft - this.rise) * damp(1.6, dt); this.bend += (clamp((Math.abs(far) - 0.35) / 0.6, 0, 1) - this.bend) * damp(2, dt);
    this.side += ((p.draft > 0.15 ? (this.look < -0.03 ? -1 : 1) * p.draft : 0) - this.side) * damp(1.3, dt);
    // After the finish it goes around your car, so that you see yourself wave.
    const done = p.time > 0 ? 1 : 0; if (!done) this.first = false; else if (p.place === 1) this.first = true; this.orbit += ((done ? 2.55 : 0) - this.orbit) * damp(done ? (this.first ? 2.6 : 1.5) : 5, dt);
    this.since = !this.grid ? 9 : this.lit ? this.since + dt : 0; if (this.grid) { const u = clamp((this.since - 0.25) / 1.75, 0, 1); this.orbit = 2.55 * (1 - u * u * (3 - 2 * u)); } const front = done ? 0 : clamp(this.orbit / 2.55, 0, 1);

    // Up and down: the road at once, a jump a bit later, and a landing pushes it down.
    const down = dt > 0 ? clamp((o.z - this.lastZ) / dt, -30, 30) : 0; this.lastZ = o.z;
    if (o.up > 0.25) this.fall += (down - this.fall) * damp(20, dt); else if (this.wasUp > 0.25) { this.dipv -= clamp(-this.fall * 0.42, 0, 5.4) * V.shake; this.fall = 0; }
    this.wasUp = o.up; for (let left = dt; left > 1e-5; left -= 1 / 120) { const h = Math.min(left, 1 / 120); this.dipv += (-this.dip * 130 - this.dipv * 13) * h; this.dip += this.dipv * h; }
    this.high += (o.z - this.high) * damp(o.up > 0.2 ? 6 : 16, dt); this.high = clamp(this.high, o.z - 1.2, o.z + 1.6);

    // The car runs away from it for a moment when you boost, and then it is there again.
    this.kick += (push - this.kick) * damp(push ? 7 : 2.4, dt); const pull = push ? this.kick * (1 - this.kick) * 4 : 0;
    // A good push opens the view in a few pictures, and it closes slowly.
    if (p.boosting && !this.boosted) { this.punched = Math.max(this.punched, 7); this.bang = 0.16; } this.boosted = p.boosting; this.punched = p.spin > 0 ? 0 : this.punched * Math.exp(-dt * 3.4); this.punch += (this.punched - this.punch) * damp(Math.abs(this.punched) > Math.abs(this.punch) ? 34 : 12, dt);
    const start = 1 - (1 - this.near) ** 3, want = V.distance * (tall ? V.tallBack : 1) + fast * 0.35 + this.kick * 0.35 + pull * 0.8 + done * (this.first ? 0.1 : 0.5) - front * 0.9; this.back += (want - this.back) * damp(4, dt);
    // The first moment of a boost the car runs away from it, and then it comes closer than it was.
    this.bang = Math.max(0, this.bang - dt); this.lag += ((this.bang > 0 ? 0.85 : p.boosting ? -0.25 : 0) - this.lag) * damp(this.bang > 0 ? 13 : 1.9, dt);
    // With every red light it comes a bit closer and lower, and at green it is back at once.
    this.creep += ((this.grid && this.lit ? this.lamps / 5 : 0) - this.creep) * damp(this.lamps ? 1.6 : 11, dt);
    this.fov += (V.fov + V.fovMore * clamp(fast - 0.2, 0, 1) + this.kick * V.fovBoost + (tall ? V.tallFov : 0) - done * 12 - this.fov) * damp(5, dt);

    // Shaking is a few slow waves on top of each other. Fast ones make people sick, and you see them as blur.
    const k = V.shake * (shake ** 2 * 0.22 + this.kick * 0.006 + Math.max(0, fast - 0.85) * 0.006 + clamp((v - 58) / 12, 0, 1) * 0.009), T = this.t, wx = (Math.sin(T * 41) + Math.sin(T * 27 + 1)) * 0.5 * k, wy = (Math.sin(T * 36 + 2) + Math.sin(T * 23)) * 0.5 * k;
    const yaw = this.yaw + this.orbit, back = this.back + this.lag * (1 - done) - this.creep * 1.2 * (1 - front) + (1 - start) * 7, c = Math.cos(yaw), s = Math.sin(yaw);
    this.push.step(0, dt); this.lift.step(0, dt); const aside = this.side * V.chaseSide * (1 - done) + wx + this.push.x * V.shake;
    let x = o.x - c * back - s * aside, y = o.y - s * back + c * aside, high = V.height * (tall ? V.tallUp : 1) * (1 - done * (this.first ? 0.52 : 0.22) - front * 0.42 - this.creep * 0.16 * (1 - front)) + (this.rise * V.chaseUp + this.bend * V.bendUp) * (1 - done) + (1 - start) * 4.5; const base = this.high;
    // Never through a wall, and never through a hill.
    if (path) [x, y, high] = this.inside(path, x, y, p.s - Math.cos(this.orbit) * back, base, high);
    camera.position.set(x, base + high + this.dip + wy + this.lift.x * V.shake, y);
    const view = yaw + this.look * (1 - done), ahead = done ? 0.2 : 7 - front * 6.8, lx = o.x + Math.cos(view) * ahead, ly = o.y + Math.sin(view) * ahead;
    camera.up.set(0, 1, 0); camera.lookAt(lx - s * (wx * 0.6 + aside * 0.5), base + (done ? 0.7 : 0.55 + front * 0.2) + clamp(o.pitch, -0.25, 0.25) * 5 + this.dip * 0.6 + wy * 0.6, ly + c * (wx * 0.6 + aside * 0.5));
    camera.rotateZ(clamp(-p.yaw * 0.012 * Math.min(1, v / 30), -0.024, 0.024) * (1 - done));
    this.apart += ((this.beside ? 1 : 0) - this.apart) * damp(3.2, dt); if (this.apart > 0.001) { if (tall) camera.rotateX(this.apart * 0.31); else camera.rotateY(this.apart * Math.min(0.33, 0.18 * camera.aspect)); }
    const wide = this.fov + this.punch * (0.4 + 0.6 * Math.min(1, V.shake)); if (Math.abs(camera.fov - wide) > 0.02) { camera.fov = wide; camera.updateProjectionMatrix(); }
  }

  /** Over the edge: the camera stays up on the road and looks after your car, until you are back. */
  private falls(camera: THREE.PerspectiveCamera, o: Seen, path: Path | undefined, dt: number): boolean {
    const H = this.hold, far = Math.hypot(o.x - this.was.x, o.y - this.was.y), flies = o.p.air > 0.12 || o.p.back > 0, under = path && o.p.time <= 0 && flies ? heightAt(path, o.p.s, o.p.lat) - o.z : 0; this.was.x = o.x; this.was.y = o.y;
    if (this.down && (far > 5 || !flies || under < -0.5)) { this.down = false; this.cut(); return false; }
    if (!this.down) {
      const gone = this.started && far < 5 && under > 0.7 && o.up <= 0; if (!gone) { H.vx = (camera.position.x - this.eye.x) / Math.max(dt, 1e-3); H.vy = (camera.position.z - this.eye.y) / Math.max(dt, 1e-3); this.eye.x = camera.position.x; this.eye.y = camera.position.z; return false; }
      this.down = true; const e = camera.matrixWorld.elements, d = Math.hypot(o.x - camera.position.x, o.y - camera.position.z, 2); H.x = camera.position.x - e[8] * d; H.y = camera.position.y - e[9] * d; H.z = camera.position.z - e[10] * d; H.high = Math.max(camera.position.y, o.z + under + 2.6); const v = Math.hypot(H.vx, H.vy), k = v > 60 ? 60 / v : 1; H.vx *= k; H.vy *= k;
    }
    // It brakes at the edge, rises a little, and only turns.
    const slow = Math.exp(-dt * 5.5); H.vx *= slow; H.vy *= slow; camera.position.x += H.vx * dt; camera.position.z += H.vy * dt; camera.position.y += (H.high + 1 - camera.position.y) * damp(5, dt);
    // It looks closer the further away you get, so that the splash is worth it.
    const narrow = camera.fov + (Math.min(camera.fov, 30) - camera.fov) * damp(3.4, dt); if (Math.abs(narrow - camera.fov) > 0.02) { camera.fov = narrow; camera.updateProjectionMatrix(); }
    const k = damp(11, dt); H.x += (o.x - H.x) * k; H.z += (o.y - H.z) * k; H.y += (o.z - H.y) * k; camera.up.set(0, 1, 0); camera.lookAt(H.x, Math.max(H.y, camera.position.y - 22), H.z); return true;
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
