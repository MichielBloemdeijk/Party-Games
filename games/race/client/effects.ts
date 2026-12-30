import * as THREE from "three";
import { colorOf } from "../../../core/client/character.ts";
import { software } from "../../../core/client/device.ts";
import { Effects } from "../../../core/client/effects.ts";
import type { Fx, RaceState } from "../schema.ts";
import type { Content } from "../spec.ts";
import { stageOf } from "../drive.ts";
import { groundAt, heightAt, locate, type Ground, type Track } from "../track.ts";
import { BONE } from "./cars/build.ts";
import { BOOST, SPARKS, SURGE, type Cars, type Shown } from "./cars/index.ts";
import { Marks } from "./cars/marks.ts";
import { Puffs, Sparks } from "./cars/spray.ts";
import type { Seen } from "./seen.ts";
import type { Place } from "./world/place.ts";

// Everything that flies off a car, and the wind around it. What stays on the car itself, such as lamps, is in cars/index.ts.

/** What is thrown up next to the road. */
const DIRT: Partial<Record<Ground, string>> = { grass: "#8fb26a", sand: "#e8c48a", snow: "#f4f8ff", drop: "#d8c8b0" };
/** The picture stays quiet for whoever asked for that. */
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
interface Trail { k: number; lit: boolean; kick: string; carry: number; burn: number; wait: number; sparks: number; stage: number; pop: number; wet: boolean; since: number; edge: number; push: number; fire: number; ribbon: number[] }
/** A star that stays on a car: where it sits (forward, up, right), and how long. */
interface Stuck { id: string; a: number; b: number; d: number; size: number; t: number; life: number; color: string; turn: number }
/** One of the fireworks of the last lap: where it opens, and how long it has been open. Below zero it still climbs. */
interface Rocket { x: number; y: number; z: number; t: number; color: string; size: number; turn: number }
interface Streak { x: number; y: number; z: number; long: number; k: number }

export class Show {
  readonly fx: Effects; private cars: Cars; private marks: Marks; private sparks = new Sparks(); private puffs: Puffs; private wipe: HTMLElement | null = null; private wiped = 0; private sea: number | null = null; private splash: string | undefined; private over: ((x: number, z: number) => boolean) | undefined; private trails = new Map<string, Trail>(); private wind: Streak[] = []; private stuck: Stuck[] = []; private soot = 0; private rockets: Rocket[] = []; private fuse = 0; private t = 0; private p = new THREE.Vector3(); private q = new THREE.Vector3(); private out = { s: 0, lat: 0 }; private blow = 0; private seed = 1;
  constructor(scene: THREE.Scene, cars: Cars) { this.cars = cars; this.marks = new Marks(scene); this.puffs = new Puffs(scene); this.fx = new Effects(scene); }
  /** For another track. It also shows one of everything far below the ground, so that the graphics card has made it all before the race begins. */
  clear(sea?: Place["sea"]): void {
    this.sea = sea?.high ?? null; this.splash = sea?.splash; this.over = sea?.over; this.cars.sea = this.sea ?? -1e4; this.cars.over = sea?.over; this.sparks.clear(); this.puffs.clear(); this.puffs.add(0, -900, 0, 0.1, 0.1, "#ffffff"); this.cars.glow.spike(0, -900, 0, 0.1, -900, 0, 0.01, "#ffffff");
    this.marks.clear(); this.trails.clear(); this.joy = 0; this.wind.length = this.stuck.length = this.rockets.length = 0; const F = this.fx, y = -900;
    F.burst(0, y, 0, 10, "#ffffff"); F.burst(0, y, 0, 2, "#ffffff", { kind: "stars" }); F.burst(0, y, 0, 2, "#ffffff", { kind: "stones" }); F.confetti(0, y, 0, 2, { life: 0.3 }); F.flash(0, 0, 0.1, "#ffffff", 0.2, y); this.cars.glow.dot(0, y, 0, 0.1, "#ffffff"); this.cars.glow.spot(0, y, 0, this.p.set(0.1, 0, 0), this.q.set(0, 0, 0.1), "#ffffff", 0.01); this.cars.warm = 4;
  }
  private chance(): number { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }

  update(list: readonly Seen[], content: Content, camera: THREE.Camera, dt: number, track: Track): void {
    this.fx.amount = content.view.main.particles; this.t += dt; const G = this.cars.glow, F = this.fx, rules = content.drive.main;
    for (const o of list) {
      const { p } = o, c = this.cars.get(o.id); if (!c) continue; const far = c.far;
      let t = this.trails.get(o.id); if (!t) this.trails.set(o.id, (t = { k: 0, lit: false, kick: "#ffc04d", carry: 0, burn: 0, wait: 0, sparks: 0, stage: 0, pop: 1, wet: false, since: 0, edge: 0, push: 0, fire: 0, ribbon: [] }));
      this.fallen(o, t, track, dt);
      if (far > 110 || p.back > 0) { t.stage = 0; t.k = 0; this.marks.add(`${o.id}0`, 0, 0, 0, 0, 0, 0, 0); this.marks.add(`${o.id}1`, 0, 0, 0, 0, 0, 0, 0); continue; }
      const e = c.root.matrixWorld.elements, fx = e[0], fy = e[1], fz = e[2], sx = e[8], sy = e[9], sz = e[10], ox = e[12], oy = e[13], oz = e[14], ux = e[4], uy = e[5], uz = e[6];
      /** A place on the car, in the world: forward, up, and to the right. */
      const at = (a: number, b: number, d: number) => this.p.set(ox + fx * a + ux * b + sx * d, oy + fy * a + uy * b + sy * d, oz + fz * a + uz * b + sz * d);
      const on = o.up < 0.15 && o.up > -0.6 && (p.air < 0.12 || o.up > 0), v = o.speed, n = p.drift ? stageOf(rules, p.spark) : 0, path = track.paths[p.path] ?? track.paths[0], ground = on ? groundAt(path, p.s, p.lat) : "road", dirt = DIRT[ground], R = c.plan.rear, behind = Math.atan2(-o.vy, -o.vx), near = far < 45, mine = o.mine;
      if (n) t.kick = SPARKS[n];

      // ---- how many puffs and sparks this frame may have, whatever the speed of the screen is
      t.carry += dt * (mine ? 46 : near ? 22 : 8) * content.view.main.particles; let puffs = Math.floor(t.carry); t.carry -= puffs; puffs = Math.min(puffs, 3); const slide = c.slide;
      for (; puffs > 0; puffs--) for (const side of [-1, 1]) {
        if (!on) break; const a = at(R.x - 0.15, 0.1, side * R.z);
        if (dirt && v > 7) this.puffs.add(a.x, a.y + 0.1, a.z, 0.16 + this.chance() * 0.2, 0.42, dirt, { vx: o.vx * 0.5 + (this.chance() - 0.5) * 3, vz: o.vy * 0.5 + (this.chance() - 0.5) * 3, vy: 3.4 + this.chance() * 2, pull: 9 });
        // Smoke hangs behind the car and is pulled along a bit. At 50 metres per second it would be a row of loose balls otherwise.
else if (slide > 0.2 && v > 9) { const w = side * (this.chance() - 0.35) * 0.55, u = this.chance(), big = (0.12 + slide * 0.2) * (0.55 + u * 0.75), keep = 0.66 + this.chance() * 0.22; this.puffs.add(a.x + sx * w, a.y + 0.02 + u * 0.12, a.z + sz * w, big, 0.2 + slide * 0.14 + this.chance() * 0.14, n ? mixed(SPARKS[n]) : "#dfe4f7", { vx: o.vx * keep + sx * side * 1.5, vz: o.vy * keep + sz * side * 1.5, vy: 0.9 + this.chance() * 1.9, drag: 1.2 }); }
      }
      if (n) {
        // Hot sparks: a fan behind each wheel, more and longer with every stage.
        const most = (near ? 1 : 0.4) * content.view.main.particles * (software ? 0.5 : 1); t.sparks += dt * [0, 85, 115, 150][n] * most; let m = Math.min(8, Math.floor(t.sparks)); t.sparks -= Math.floor(t.sparks); const big = [0, 1, 1.45, 2][n];
        for (; m > 0; m--) for (const side of [-1, 1]) {
          const a = at(R.x - 0.28, 0.07, side * (R.z + (this.chance() - 0.5) * R.w * 0.7)), back = 3.5 + this.chance() * 7, wide = side * (0.8 + this.chance() * 4.6) - p.drift * 1.2, up = 1.3 + this.chance() * (2.2 + n * 0.9);
          this.sparks.add(a.x, a.y, a.z, o.vx, o.vy, -fx * back + sx * wide, -fy * back + up, -fz * back + sz * wide, 0.17 + this.chance() * 0.18, (0.4 + this.chance() * 0.3) * (0.7 + big * 0.3), 0.062 + 0.022 * big, SPARKS[n]);
        }
        // Light between the wheel and the road, and one star at every new stage.
        for (const side of [-1, 1]) { const beat = 0.85 + 0.15 * Math.sin(this.t * (11 + n * 2) + side), a = at(R.x - 0.12, 0.08, side * R.z); G.dot(a.x, a.y, a.z, 0.42 + n * 0.16, SPARKS[n], (0.35 + n * 0.12) * beat); }
      }
      if (n > t.stage) t.pop = 0; t.stage = n; if (t.pop < 1) { t.pop += dt / 0.17; const u = Math.min(1, t.pop), z = n || 1; for (const side of [-1, 1]) { const a = at(R.x - 0.1, R.r * 0.9, side * (R.z + R.w * 0.55)); G.pop(a.x, a.y, a.z, (0.55 + z * 0.17) * (0.45 + 0.55 * Math.sqrt(u)), SPARKS[z], 1 - u ** 3, side * 0.4 + u * 0.7); G.dot(a.x, a.y, a.z, 1.1 + z * 0.25, SPARKS[z], (1 - u) * 1.1); } }
      if (c.landed > 2.5 && far < 70) this.lands(o, c.landed);
      // Stars of a knock go along with the car, or they are behind you before you see them.
      for (const q of this.stuck) if (q.id === o.id) { q.t += dt; const u = q.t / q.life; if (u >= 1) continue; const a = at(q.a, q.b, q.d), k = u < 0.25 ? 0.55 + u * 1.8 : 1 - ((u - 0.25) / 0.75) ** 2 * 0.6; G.pop(a.x, a.y, a.z, q.size * k, q.color, 1 - u ** 4, q.turn + u * 0.5); G.dot(a.x, a.y, a.z, q.size * 1.7, q.color, (1 - u) * 0.8); }
      // Something burnt: it smokes until the wind has it.
      if (c.jolt.smoke > 0 && far < 80) { this.soot += dt * 34 * content.view.main.particles * (software ? 0.5 : 1); for (; this.soot > 1; this.soot--) { const a = at(-1.3 + this.chance() * 0.5, 0.85, (this.chance() - 0.5) * 0.5), u = Math.min(1, c.jolt.smoke); this.puffs.add(a.x, a.y, a.z, (0.13 + this.chance() * 0.15) * (0.4 + u * 0.6), 0.45 + this.chance() * 0.3, this.chance() < 0.35 ? "#8b88a6" : "#5f5c7a", { vx: o.vx * 0.62, vz: o.vy * 0.62, vy: 2.6 + this.chance() * 1.4, drag: 1.1 }); } }

      // ---- rubber on the road
      if (far < 70) { const hard = on && !dirt ? Math.max(c.slide > 0.25 ? 0.25 + c.slide * 0.4 : 0, p.spin > 0 ? 0.5 : 0) : 0; for (const side of [-1, 1]) { const w = R.w * 0.42; locate(path, ox + fx * R.x + sx * side * R.z, oz + fz * R.x + sz * side * R.z, p.s, this.out); const a = at(R.x, 0, side * R.z); this.marks.add(`${o.id}${side < 0 ? 0 : 1}`, a.x, hard ? heightAt(path, this.out.s, this.out.lat) + 0.025 : a.y, a.z, sx * w, sy * w, sz * w, hard); } }

      // ---- flames of a boost. The colour says why you are so fast
      const push = p.boosting || p.kick > 0 || p.surge > 0 && v > 20 ? 1 : 0; t.fire = Math.max(0, t.fire - dt * 3.5);
      // A boost begins with a bang and ends with a puff.
      if (p.boosting !== t.lit) { t.lit = p.boosting; if (t.lit) { t.fire = 1.5; t.burn = Math.max(t.burn, 0.75); if (near) F.glow(ox - fx * 2.2, oy + 0.45, oz - fz * 2.2, 1.5, p.surge > 0 ? SURGE : BOOST, 0.14, 1.1); }
        if (near) for (let i = 0; i < (software ? 3 : 7); i++) { const a = at(c.plan.lamp.x - 0.2, 0.42, (this.chance() - 0.5) * 0.6), keep = t.lit ? 0.5 + this.chance() * 0.3 : 0.84 + this.chance() * 0.1; this.puffs.add(a.x, a.y, a.z, 0.2 + this.chance() * 0.16, 0.34 + this.chance() * 0.2, t.lit ? "#eafff5" : "#b9c4e2", { vx: o.vx * keep + (this.chance() - 0.5) * 4, vz: o.vy * keep + (this.chance() - 0.5) * 4, vy: 0.8 + this.chance() * 1.8 }); } } t.burn += (push - t.burn) * (1 - Math.exp(-dt * (push ? 16 : 7)));
      if (t.burn > 0.04) {
        const color = p.surge > 0 ? SURGE : p.kick > 0 && !p.boosting ? t.kick : BOOST, flick = still ? 1 : 1.05 + 0.2 * Math.sin(this.t * 47 + c.plan.lamp.x) + 0.15 * Math.sin(this.t * 83 + o.p.color), L = flick * t.burn * (p.surge > 0 && p.boosting ? 2.8 : p.surge > 0 && !p.boosting ? 1.1 : p.boosting ? 2.5 : [1, 1.1, 1.8, 2.7][t.push]) * (1 + Math.max(0, t.fire) * 0.6);
        for (const side of [-1, 1]) { const a = at(c.plan.lamp.x + 0.15, 0.4, side * 0.3), x = a.x, y = a.y, z = a.z, b = at(c.plan.lamp.x - L, 0.44, side * 0.26); const bx = b.x, by = b.y, bz = b.z, w = (0.27 + t.fire * 0.16) * (0.6 + 0.4 * t.burn) * (0.85 + 0.15 * flick); G.jet(x, y, z, bx, by, bz, w, color, 1.15 * t.burn, side * 0.37 + ox * 0.001); if (p.boosting && near) G.jet(x, y, z, x + (bx - x) * 0.5, y + (by - y) * 0.5, z + (bz - z) * 0.5, w * 0.62, "#ffffff", 0.95 * t.burn, side * 0.61 + ox * 0.001); }
        const a = at(c.plan.lamp.x - 0.2, 0.42, 0); G.dot(a.x, a.y, a.z, 1.5, color, 0.45 * t.burn);
        if (near && this.chance() < dt * 24) { const b = at(c.plan.lamp.x - 0.4, 0.4, 0); F.sparks(b.x, b.y, b.z, 1, color, { a: behind, cone: 0.5, speed: 8, up: 1.4, size: 0.035, life: 0.35 }); }
      }

      // ---- a pink push paints the road for a second, and an orange one half as long
      const R2 = t.ribbon; if (R2.length || (p.kick > 0 && t.push > 1)) {
        if (p.kick > 0 && t.push > 1 && on) R2.push(ox + fx * R.x, o.z - o.up + 0.09, oz + fz * R.x, sx, sz, 0); for (let i = 5; i < R2.length; i += 6) R2[i] += dt / (t.push > 2 ? 1 : 0.55); while (R2.length && R2[5] >= 1) R2.splice(0, 6); if (R2.length > 360) R2.splice(0, 6);
        for (let i = 0; i + 6 < R2.length; i += 6) { const a0 = 1 - R2[i + 5], a1 = 1 - R2[i + 11]; if (Math.hypot(R2[i] - R2[i + 6], R2[i + 2] - R2[i + 8]) < 6) for (const side of [-R.z, R.z]) G.line(R2[i + 6] + R2[i + 9] * side, R2[i + 7], R2[i + 8] + R2[i + 10] * side, R2[i] + R2[i + 3] * side, R2[i + 1], R2[i + 2] + R2[i + 4] * side, 0.17 * a1 + 0.02, t.kick, 0.85 * a1, 0.85 * a0, 1); }
      }

      // ---- short lines from the tips of the wing, only when it is open or in a boost. They end before the camera, or they look like paint on the road
      const line = far < 65 && !software && p.spin <= 0 && !p.trick && on && !p.drift && v > 25 ? Math.max(p.wing ? 0.75 : 0, p.boosting ? 0.9 : 0) : 0; t.k += (line - t.k) * (1 - Math.exp(-dt * (line ? 9 : 16)));
      if (t.k > 0.03) {
        const color = p.boosting ? (p.surge > 0 ? SURGE : BOOST) : "#dfeaff", long = 3.4, bend = p.yaw * 0.055;
        for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
          // They curve the way the car came from.
          const u0 = i / 4, u1 = (i + 1) / 4, q = (u: number) => { const d = u * long; return at(c.plan.tip.x - d, c.plan.tip.y + 0.02 * d, side * c.plan.tip.z - bend * d * d * 0.5); }, a = q(u0), x = a.x, y = a.y, z = a.z, b = q(u1);
          G.line(x, y, z, b.x, b.y, b.z, 0.05 * (1 - u0 * 0.75), color, 0.75 * t.k * (1 - u0) ** 1.4, 0.75 * t.k * (1 - u1) ** 1.4, (1 - u1 * 0.75) / (1 - u0 * 0.75));
        }
      }

      // ---- the plank below the car touches the road, like at a real race
      if (near && on && v > 34) { const low = c.bones[BONE.body].position.y < -0.055, bump = c.rough > 0.35; t.wait -= dt; if ((low || bump && this.chance() < 0.3) && t.wait <= 0) { t.wait = 0.05; const a = at(-1.5, 0.08, (this.chance() - 0.5) * 0.9); F.sparks(a.x, a.y, a.z, low ? 7 : 2, "#ffb45a", { a: behind, cone: 0.45, speed: v * 0.3, up: 2.4, size: 0.035, life: 0.4 }); } }
      if (mine) this.air(o, c, t, camera, dt, rules.top);
    }
    this.sparks.draw(G, dt); this.puffs.draw(dt); G.draw(); this.marks.draw(); this.party(list, dt); this.curtain(dt); this.fx.update(dt); this.sky(camera, dt); this.stuck = this.stuck.filter((q) => q.t < q.life);
  }

  /** Thin lines of wind that you drive through. They hang still in the air, so they tell how fast you are, and only at the edges of what you see. */
  private air(o: Seen, c: Shown, t: Trail, camera: THREE.Camera, dt: number, top: number): void {
    const G = this.cars.glow, { p } = o, fast = Math.max(0, Math.min(1, (o.speed / top - 0.72) / 0.35)), want = p.spin > 0 ? 0 : Math.max(fast * 0.5, t.burn); this.blow += (want - this.blow) * (1 - Math.exp(-dt * 5));
    const v = Math.max(1, o.speed), dx = o.vx / v, dy = o.vy / v, most = software ? 10 : 26, cx = camera.position.x, cz = camera.position.z;
    for (let i = 0; i < most; i++) {
      let w = this.wind[i]; const gone = !w || (w.x - cx) * dx + (w.z - cz) * dy < 1;
      if (gone) { if (this.blow < 0.05) continue; const a = -0.15 + this.chance() * 3.45, r = 3.6 + this.chance() * 4.5, d = 16 + this.chance() * 46, side = Math.cos(a) * r * 1.25; w = this.wind[i] = { x: cx + dx * d - dy * side, y: camera.position.y - 0.7 + Math.sin(a) * r, z: cz + dy * d + dx * side, long: 0, k: 0.35 + this.chance() * 0.65 }; }
      const d = (w.x - cx) * dx + (w.z - cz) * dy, near = Math.min(1, (d - 1) / 6) * Math.min(1, Math.max(0, (62 - d) / 24)), l = 0.8 + o.speed * 0.055 + t.burn * 1.6;
      if (near > 0 && this.blow > 0.02) G.line(w.x - dx * l, w.y, w.z - dy * l, w.x + dx * l, w.y, w.z + dy * l, 0.016, "#eaf4ff", 0.34 * this.blow * near * w.k, 0, 0.3);
    }
    // In a boost lines run in from the edges of the picture. They are in front of the lens, so they are at every place the same.
    const rush = still ? 0 : Math.max(0, t.burn - 0.25) * (p.boosting ? 1 : p.kick > 0 ? 0.6 : 0) / 0.75; if (rush > 0.02) {
      const e = camera.matrixWorld.elements, cam = camera as THREE.PerspectiveCamera, D = 5, hy = Math.tan((cam.fov * Math.PI) / 360) * D, hx = hy * cam.aspect, many = software ? 7 : 15;
      for (let i = 0; i < many; i++) {
        const u = (this.t * (2.1 + (i % 4) * 0.35) + i * 0.618) % 1, a = i * 2.39996 + Math.floor(this.t * (2.1 + (i % 4) * 0.35) + i * 0.618) * 1.3, ca = Math.cos(a), sa = Math.sin(a), edge = 1 / Math.max(Math.abs(ca), Math.abs(sa)), r0 = 0.74 + u * 0.4, r1 = r0 + 0.1 + u * 0.24, spot = (r: number) => { const X = ca * edge * r * hx, Y = sa * edge * r * hy; return [e[12] + e[0] * X + e[4] * Y - e[8] * D, e[13] + e[1] * X + e[5] * Y - e[9] * D, e[14] + e[2] * X + e[6] * Y - e[10] * D] as const; };
        G.line(...spot(r1), ...spot(r0), 0.026 + u * 0.03, "#eafff6", 0.95 * rush * Math.sin(u * Math.PI), 0, 0.15);
      }
    }
    // In the slipstream of somebody the air runs along both sides of your car.
    if (p.draft > 0.05) for (let i = 0; i < 6; i++) {
      const u = (this.t * 1.7 + i * 0.37) % 1, side = i % 2 ? 1 : -1, h = 0.35 + (i % 3) * 0.32, e = c.root.matrixWorld.elements, at = (f: number, r: number) => [e[12] + e[0] * f + e[8] * r, e[13] + e[1] * f + e[9] * r + h, e[14] + e[2] * f + e[10] * r] as const, wide = 1.25 + 0.25 * Math.sin(i * 2.4), a = at(5.2 - u * 8.5, side * wide * (0.75 + 0.25 * u)), b = at(5.2 - u * 8.5 + 1.5, side * wide * (0.72 + 0.25 * u));
      G.line(...a, ...b, 0.022, p.draft > 0.7 ? "#9df3ff" : "#d6e6ff", 0.55 * p.draft * Math.sin(u * Math.PI), 0.05, 0.3);
    }
  }

  /** All four wheels come down at once: clouds to all sides, and a short light below the car. */
  private lands(o: Seen, hard: number): void {
    const k = Math.min(1, hard / 11), n = Math.round((software ? 7 : 18) * (0.5 + k * 0.5)); this.fx.glow(o.x, o.z + 0.1, o.y, 1.6 + k, "#ffd9a0", 0.12, 0.9);
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + this.chance() * 0.3, v = 4 + k * 8 + this.chance() * 2.5, x = Math.cos(a), y = Math.sin(a); this.puffs.add(o.x + x * 1.3, o.z + 0.12, o.y + y * 1.3, 0.16 + k * 0.16 + this.chance() * 0.1, 0.34 + k * 0.16, "#f1e6d6", { vx: o.vx * 0.82 + x * v, vz: o.vy * 0.82 + y * v, vy: 0.7 + this.chance(), drag: 3 }); }
    if (k > 0.3) for (let i = 0; i < 6 + k * 10; i++) { const x = -Math.cos(o.aim) * 1.2, y = -Math.sin(o.aim) * 1.2, w = (this.chance() - 0.5) * 9; this.sparks.add(o.x + x, o.z + 0.1, o.y + y, o.vx, o.vy, x * 8 - y * w, 1 + this.chance() * 3, y * 8 + x * w, 0.22, 0.34, 0.05, "#ffb45a"); }
  }

  /** Whoever fell: a splash in the water, or a cloud where there is none. For your own car a curtain hides the way back. */
  private fallen(o: Seen, t: Trail, track: Track, dt: number): void {
    const path = track.paths[o.p.path] ?? track.paths[0]; if (o.p.back <= 0) { t.wet = false; t.since = 0; t.edge = heightAt(path, o.p.s, 0); return; }
    t.since += dt; const here = this.sea !== null && (this.over?.(o.x, o.y) ?? true), wet = here && t.edge > this.sea!, deep = wet ? this.sea! : t.edge - (here ? 0.4 : 11); if (o.mine && o.p.back < 0.13 && this.wiped <= 0) this.wiped = 1;
    if (t.wet || o.z > deep + 0.4) return; t.wet = true; const P = this.puffs, F = this.fx, color = wet ? this.splash ?? "#eefaff" : "#e9c49a", y = deep + 0.1, k = software ? 0.5 : 1;
    for (let i = 0; i < 44 * k; i++) { const a = this.chance() * 6.283, low = i % 3 === 0, v = low ? 2 + this.chance() * 4 : 1 + this.chance() * 6, up = low ? 5 + this.chance() * 4 : 11 + this.chance() * 11, tint = wet && i % 2 ? this.splash ?? "#a9dcff" : color; P.add(o.x + Math.cos(a) * 0.9, y, o.y + Math.sin(a) * 0.9, low ? 0.9 + this.chance() * 0.7 : 0.22 + this.chance() * 0.5, 0.85 + this.chance() * 0.4, tint, { vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: wet ? up : up * 0.4, pull: wet ? 24 : 4, drag: 0.4, floor: deep - 1, glow: 0.8 }); }
    for (let i = 0; i < 14 * k; i++) { const a = (i / (14 * k)) * 6.283; P.add(o.x + Math.cos(a) * 1.6, y, o.y + Math.sin(a) * 1.6, 0.7 + this.chance() * 0.6, 0.9, color, { vx: Math.cos(a) * 10, vz: Math.sin(a) * 10, vy: 1, drag: 2.2, glow: 0.7 }); }
    if (wet) { F.ring(o.x, o.y, 7, this.splash ?? "#dff4ff", 0.8, y + 0.12, 1); F.ring(o.x, o.y, 4, "#ffffff", 0.5, y + 0.14, 1.2); } if (o.mine) F.shake(0.3); if (wet) this.splashed?.(o);
  }
  /** Somebody fell into the water. */ splashed: ((o: Seen) => void) | null = null;
  /** A band that runs over the picture in a fifth of a second, while your car is put back. */
  private curtain(dt: number): void {
    if (this.wiped <= 0 && !this.wipe) return;
    if (!this.wipe) { const e = (this.wipe = document.createElement("div")); e.style.cssText = "position:fixed;inset:0 -30vw;z-index:4;pointer-events:none;background:linear-gradient(90deg,transparent,#7de8ff 2%,#141a38 5%,#141a38 95%,#7de8ff 98%,transparent)"; document.body.append(e); }
    this.wiped = Math.max(0, this.wiped - dt / 0.34); const u = 1 - this.wiped, x = u < 0.38 ? -100 + (u / 0.38) * 100 : u < 0.55 ? 0 : ((u - 0.55) / 0.45) * 100; this.wipe.style.transform = `skewX(-12deg) translateX(${x.toFixed(1)}%)`; this.wipe.hidden = this.wiped <= 0;
  }

  /** Confetti that you drive through after your own finish: longer when you did better. */
  private joy = 0; private drop = 0;
  private party(list: readonly Seen[], dt: number): void {
    if (this.joy <= 0) return; this.joy -= dt; if ((this.drop -= dt) > 0) return; this.drop = software ? 0.3 : 0.14;
    const o = list.find((x) => x.mine); if (o) { const a = this.chance() * 6.28, r = 1.5 + this.chance() * 3; this.fx.confetti(o.x + o.vx * 0.45 + Math.cos(a) * r, o.z + 2.4 + this.chance() * 1.5, o.y + o.vy * 0.45 + Math.sin(a) * r, 14, { speed: 4 }); }
  }
  /** The last lap is a party: rockets next to the road, and always where you look. */
  finale = false;
  private sky(camera: THREE.Camera, dt: number): void {
    const G = this.cars.glow, e = camera.matrixWorld.elements, few = software ? 9 : 18;
    if (this.finale && (this.fuse -= dt) <= 0 && this.rockets.length < 6) { this.fuse = 0.35 + this.chance() * 0.6; const ahead = 95 + this.chance() * 80, side = (this.chance() < 0.5 ? -1 : 1) * (16 + this.chance() * 46), d = Math.hypot(e[8], e[10]) || 1, fx = -e[8] / d, fz = -e[10] / d; this.rockets.push({ x: e[12] + fx * ahead - fz * side, z: e[14] + fz * ahead + fx * side, y: e[13] + 13 + this.chance() * 17, t: -0.4, color: ["#ffd23d", "#ff5cf0", "#5dffc0", "#6fd0ff", "#ff7a4a"][Math.floor(this.chance() * 5)], size: 15 + this.chance() * 11, turn: this.chance() }); }
    for (const r of this.rockets) {
      r.t += dt; if (r.t < 0) { const y = r.y + r.t * 45; G.line(r.x, y - 5, r.z, r.x, y, r.z, 0.6, "#ffe9a8", 0, 1, 1); continue; }
      const u = r.t / 1.15, R = r.size * (1 - (1 - Math.min(1, u)) ** 3), fall = u * u * 5, light = 1 - u ** 2; if (u >= 1) continue; if (r.t < 0.12) G.dot(r.x, r.y, r.z, r.size * 1.3, r.color, 1 - r.t / 0.12);
      for (let ring = 0; ring < 2; ring++) for (let i = 0; i < few; i++) { const a = (i / few + r.turn + ring * 0.03) * 6.283, k = R * (ring ? 0.55 : 1), c = Math.cos(a), s = Math.sin(a), X = e[0] * c + e[4] * s, Y = e[1] * c + e[5] * s, Z = e[2] * c + e[6] * s; G.line(r.x + X * k * 0.5, r.y + Y * k * 0.5 - fall * 0.6, r.z + Z * k * 0.5, r.x + X * k, r.y + Y * k - fall, r.z + Z * k, 0.4, ring ? "#ffffff" : r.color, 0, light, 1.6); if (!software && !ring) G.dot(r.x + X * k, r.y + Y * k - fall, r.z + Z * k, 1.9 * light, r.color, light); }
    }
    this.rockets = this.rockets.filter((r) => r.t < 1.15);
  }

  event(f: Fx, get: (id: string) => Seen | undefined, state: RaceState, me: string): void {
    if (f.k === "light" || f.k === "go") {
      // Exhaust on every light, and smoke from all wheels when they go out.
      for (const [id, c] of this.cars.all()) { const q = get(id); if (!q || c.far > 45) continue; const cx = Math.cos(q.aim), cy = Math.sin(q.aim), go = f.k === "go"; for (const side of go ? [-0.95, 0.95] : [-0.25, 0.25]) for (let i = 0; i < (go ? 4 : 2); i++) { const v = 1.5 + this.chance() * (go ? 5 : 2.5); this.puffs.add(q.x - cx * (go ? 1.4 : 2.1) - cy * side, q.z + (go ? 0.12 : 0.4), q.y - cy * (go ? 1.4 : 2.1) + cx * side, (go ? 0.3 : 0.15) + this.chance() * 0.14, (go ? 0.6 : 0.4) + this.chance() * 0.2, go ? "#e8ebf8" : "#aab2d4", { vx: -cx * v + (this.chance() - 0.5) * 1.5, vz: -cy * v + (this.chance() - 0.5) * 1.5, vy: 0.8 + this.chance(), drag: 2.4 }); } if (!go && f.n >= 4) this.fx.shake(0.02); }
    }
    if (!("id" in f)) return;
    const o = get(f.id), c = this.cars.get(f.id); if (!o || !c || c.far > 130) return;
    const mine = f.id === me, F = this.fx, z = o.z + 0.6, shake = (k: number) => { if (mine) F.shake(k); }, back = Math.atan2(-o.vy, -o.vx);
    const cx = Math.cos(o.aim), cy = Math.sin(o.aim), low = software ? 0.5 : 1;
    /** Sparks that go with the car. `a` and `d` are where on it, and they fly to the side `out`. */
    const spray = (n: number, a: number, d: number, out: number, wild: number, color: string) => { for (let i = 0; i < n * low; i++) { const back = -2 - this.chance() * 9, w = out * (1 + this.chance() * 5) + (this.chance() - 0.5) * wild; this.sparks.add(o.x + cx * a - cy * d, o.z + 0.35 + this.chance() * 0.3, o.y + cy * a + cx * d, o.vx, o.vy, cx * back - cy * w, 2 + this.chance() * 6, cy * back + cx * w, 0.2 + this.chance() * 0.28, 0.4 + this.chance() * 0.35, 0.07 + this.chance() * 0.05, color); } };
    const star = (id: string, a: number, b: number, d: number, size: number, color: string, life = 0.2) => this.stuck.push({ id, a, b, d, size, t: 0, life, color, turn: this.chance() * 2 });
    if (f.k === "wall") {
      const side = Math.sign(o.p.lat) || 1; spray(8 + f.p * 26, 0.9, side * 0.95, -side * 0.6, 5, "#ffb84d");
      for (let i = 0; i < 2 + f.p * 5; i++) this.puffs.add(o.x + cx * 0.6 - cy * side, z - 0.35, o.y + cy * 0.6 + cx * side, 0.2 + f.p * 0.2 + this.chance() * 0.1, 0.4, "#e4e6f2", { vx: o.vx * 0.8 + cy * side * 3 + (this.chance() - 0.5) * 4, vz: o.vy * 0.8 - cx * side * 3 + (this.chance() - 0.5) * 4, vy: 1 + this.chance() * 2.5 });
      if (f.p > 0.3) star(f.id, 1.15, 0.55, side * 0.85, 0.45 + f.p * 0.75, "#ffd23d"); if (f.p > 0.45) F.burst(o.x + cx - cy * side, z, o.y + cy + cx * side, 5 + f.p * 8, colorOf(state.players.get(f.id)), { a: back, cone: 2, speed: 9, size: 0.24 }); shake(0.18 + f.p * 0.5);
    } else if (f.k === "bump" || f.k === "shove") {
      const p = f.k === "bump" ? f.p : 1;
      const b = get(f.by); if (b) { const rx = b.x - o.x, ry = b.y - o.y, a = (rx * cx + ry * cy) / 2, d = (ry * cx - rx * cy) / 2; spray(8 + p * 16, a, d, 0, 11, "#ffe08a"); star(f.id, a, 0.6, d, 0.4 + p * 0.8, f.k === "shove" ? "#7dffcf" : "#ffe27a", 0.22);
        // What they lose comes to you.
        if (f.k === "shove") for (let i = 0; i < 12; i++) this.sparks.add(o.x + (this.chance() - 0.5), o.z + 0.6 + this.chance() * 0.4, o.y + (this.chance() - 0.5), b.vx, b.vy, rx * 3.4 + (this.chance() - 0.5) * 3, 1.5 + this.chance() * 3, ry * 3.4 + (this.chance() - 0.5) * 3, 0.3 + this.chance() * 0.2, 0.5, 0.11, "#5dffc0"); }
      if (mine || f.by === me) F.shake(0.15 + p * 0.35);
    }
    // Too early: a bang from the exhaust, and a black cloud around whoever did it.
    else if (f.k === "start" && f.t < 0) { star(f.id, -2.1, 0.5, 0, 1.5, "#ff9a2e", 0.22); spray(18, -2, 0, 0, 9, "#ffb84d"); F.flash(o.x - cx * 2, o.y - cy * 2, 1.8, "#ffb04d", 0.14, z); for (let i = 0; i < 22 * low; i++) { const front = i % 3 === 0; this.puffs.add(o.x + cx * (front ? 0.1 : -2) + (this.chance() - 0.5), z + (front ? 0.5 : -0.1), o.y + cy * (front ? 0.1 : -2) + (this.chance() - 0.5), 0.24 + this.chance() * 0.3, 0.7 + this.chance() * 0.6, i % 2 ? "#3a3752" : "#57536f", { vx: (this.chance() - 0.5) * 5 - cx * (front ? 0 : 3), vz: (this.chance() - 0.5) * 5 - cy * (front ? 0 : 3), vy: 1.5 + this.chance() * 2.4 }); } shake(0.35); }
    else if (f.k === "snap") { const a = SPARKS[f.n], T = this.trails.get(f.id); if (T) T.fire = 1.8; F.ring(o.x + o.vx * 0.04, o.y + o.vy * 0.04, 3.4 + f.n * 0.8, a, 0.34, o.z + 0.12, 1.5); star(f.id, -2.1, 0.5, 0, 0.9 + f.n * 0.35, a, 0.24); spray(10 + f.n * 6, -2, 0, 0, 13, a); }
    else if (f.k === "gold") { F.glow(o.x + o.vx * 0.03, z, o.y + o.vy * 0.03, 2.4, "#ffd23d", 0.2, 1.1); star(f.id, 0.7, 0.6, 0, 0.9, "#ffd23d", 0.2); spray(12, 0.6, 0, 0, 10, "#ffe27a"); }
    else if (f.k === "land") { shake(0.12 + f.p * 0.3); }
    else if (f.k === "drift" && f.n) {
      const T = this.trails.get(f.id); if (T) { T.push = f.n; T.fire = 1; } F.ring(o.x + o.vx * 0.05 - cx * 1.5, o.y + o.vy * 0.05 - cy * 1.5, 2 + f.n * 1.1, SPARKS[f.n], 0.32, o.z + 0.1, 1.4); star(f.id, -2.05, 0.5, 0, 0.5 + f.n * 0.35, SPARKS[f.n], 0.2);
      const a = SPARKS[f.n], many = (6 + f.n * 7) * this.fx.amount; F.glow(o.x - cx * 2, o.z + 0.4, o.y - cy * 2, 1.3 + f.n * 0.4, a, 0.2);
      for (let i = 0; i < many; i++) { const d = 7 + this.chance() * 9, w = (this.chance() - 0.5) * 11; this.sparks.add(o.x - cx * 1.9, o.z + 0.3, o.y - cy * 1.9, o.vx, o.vy, -cx * d - cy * w, 1.5 + this.chance() * 5, -cy * d + cx * w, 0.2 + this.chance() * 0.2, 0.5 + f.n * 0.08, 0.075 + f.n * 0.02, a); }
    }
    else if (f.k === "cell") { if (Math.hypot(o.x - (get(me)?.x ?? o.x), o.y - (get(me)?.y ?? o.y)) < 60) { star(f.id, 0.7, 0.5, 0, mine ? 0.6 : 0.4, "#5dffc0", 0.16); for (let i = 0; i < (mine ? 8 : 3) * low; i++) this.sparks.add(o.x + cx, o.z + 0.5, o.y + cy, o.vx, o.vy, (this.chance() - 0.5) * 5 - cx * 3, 3 + this.chance() * 4, (this.chance() - 0.5) * 5 - cy * 3, 0.3, 0.35, 0.08, "#8dffd6"); } }
    else if (f.k === "hit") {
      const own = colorOf(state.players.get(f.id)), toy = f.item === "toy"; star(f.id, 0.6, 0.7, 0, toy ? 2.3 : 1.5, toy ? "#ffb02e" : "#ffd23d", 0.24); spray(toy ? 34 : 16, 0.4, 0, 0, 16, toy ? "#ff9a2e" : "#ffd98a"); F.burst(o.x + o.vx * 0.05, z, o.y + o.vy * 0.05, 12, own, { speed: 10, size: 0.24 });
      // A ball of fire goes along with the car, and what is left of it hangs in the air behind it.
      for (let i = 0; i < (toy ? 22 : 9) * low; i++) { const a = this.chance() * 6.283, r = this.chance(), up = this.chance(), v = 2 + r * 5, keep = 0.8 + this.chance() * 0.22; this.puffs.add(o.x + Math.cos(a) * r * 0.9, z - 0.2 + up * 0.6, o.y + Math.sin(a) * r * 0.9, toy ? 0.36 + this.chance() * 0.42 : 0.24 + this.chance() * 0.2, toy ? 0.26 + this.chance() * 0.26 : 0.4, toy ? ["#fff0a0", "#ffc02e", "#ff8a1f", "#f2542d"][i % 4] : "#ece8f4", { vx: o.vx * keep + Math.cos(a) * v, vz: o.vy * keep + Math.sin(a) * v, vy: 1 + up * 5, drag: 1.5, glow: toy ? 1 : 0 }); }
      if (toy) F.flash(o.x + o.vx * 0.03, o.y + o.vy * 0.03, 2.6, "#ffb04d", 0.16, z); shake(0.6);
    }
    else if (f.k === "saved") { F.ring(o.x, o.y, 3.4, "#bfe9ff", 0.4, o.z + 0.3); F.flash(o.x, o.y, 2.6, "#8fd8ff", 0.35, z); F.burst(o.x, z, o.y, 8, "#bfe9ff", { gravity: 4 }); }
    else if (f.k === "box") F.confetti(o.x, z + 0.6, o.y, 10);
    else if (f.k === "finish") { F.confetti(o.x, z + 2, o.y, 60, { speed: 7 }); if (mine) this.joy = f.n === 1 ? 3.2 : f.n <= 3 ? 1.6 : 0.6; }
    else if (f.k === "trick") { F.ring(o.x, o.y, 2.2, "#ffe27a", 0.4, o.z + 0.4); F.burst(o.x, z, o.y, 8, "#ffe27a", { kind: "stars", speed: 5 }); }
    else if (f.k === "pad" || f.k === "surge") { const a = f.k === "pad" ? "#25e8ff" : SURGE; F.ring(o.x, o.y, 3.2, a, 0.4, o.z + 0.12, 1.5); F.sparks(o.x, o.z + 0.2, o.y, 14, a, { a: back, cone: 1.2, speed: 11, up: 3 }); F.glow(o.x, z, o.y, 2.2, a, 0.22, 1.2); }
    else if (f.k === "back") { F.flash(o.x, o.y, 2.6, "#c9b8ff", 0.45, z); F.ring(o.x, o.y, 2.8, "#c9b8ff", 0.45, o.z + 0.1); }
    else if (f.k === "start" && f.t >= 0 && f.t < 0.45) for (const side of [-0.9, 0.9]) for (let i = 0; i < 8; i++) { const x = o.x - Math.cos(o.aim) * 1.5 - Math.sin(o.aim) * side, y = o.y - Math.sin(o.aim) * 1.5 + Math.cos(o.aim) * side, d = 1 + this.chance() * 5; this.puffs.add(x, o.z + 0.15, y, 0.22 + this.chance() * 0.26, 0.5 + this.chance() * 0.35, "#eef2ff", { vx: -Math.cos(o.aim) * d + (this.chance() - 0.5) * 3, vz: -Math.sin(o.aim) * d + (this.chance() - 0.5) * 3, vy: 0.8 + this.chance() * 1.6 }); }
  }
}
/** Smoke with a little of the colour of the sparks in it. */
const soft = new Map<string, string>(), mixed = (c: string): string => { let s = soft.get(c); if (!s) soft.set(c, (s = `#${new THREE.Color(c).lerp(new THREE.Color("#e6e8f6"), 0.62).getHexString()}`)); return s; };
