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
import type { Seen } from "./seen.ts";

// Everything that flies off a car, and the wind around it. What stays on the car itself, such as lamps, is in cars/index.ts.

/** What is thrown up next to the road. */
const DIRT: Partial<Record<Ground, string>> = { grass: "#8fb26a", sand: "#e8c48a", snow: "#f4f8ff", drop: "#d8c8b0" };
const TIPS = 16;
interface Trail { x: Float32Array; n: number; k: number; kick: string; last: number; carry: number; burn: number; wait: number }
interface Streak { x: number; y: number; z: number; long: number; k: number }

export class Show {
  readonly fx: Effects; private cars: Cars; private marks: Marks; private trails = new Map<string, Trail>(); private wind: Streak[] = []; private t = 0; private p = new THREE.Vector3(); private q = new THREE.Vector3(); private out = { s: 0, lat: 0 }; private blow = 0; private seed = 1;
  constructor(scene: THREE.Scene, cars: Cars) { this.cars = cars; this.marks = new Marks(scene); this.fx = new Effects(scene); }
  /** For another track. It also shows one of everything far below the ground, so that the graphics card has made it all before the race begins. */
  clear(): void {
    this.marks.clear(); this.trails.clear(); this.wind.length = 0; const F = this.fx, y = -900;
    F.burst(0, y, 0, 10, "#ffffff"); F.burst(0, y, 0, 2, "#ffffff", { kind: "stars" }); F.burst(0, y, 0, 2, "#ffffff", { kind: "stones" }); F.confetti(0, y, 0, 2, { life: 0.3 }); F.flash(0, 0, 0.1, "#ffffff", 0.2, y); this.cars.glow.dot(0, y, 0, 0.1, "#ffffff"); this.cars.glow.spot(0, y, 0, this.p.set(0.1, 0, 0), this.q.set(0, 0, 0.1), "#ffffff", 0.01); this.cars.warm = 4;
  }
  private chance(): number { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }

  update(list: readonly Seen[], content: Content, camera: THREE.Camera, dt: number, track: Track): void {
    this.fx.amount = content.view.main.particles; this.t += dt; const G = this.cars.glow, F = this.fx, rules = content.drive.main;
    for (const o of list) {
      const { p } = o, c = this.cars.get(o.id); if (!c) continue; const far = c.far;
      let t = this.trails.get(o.id); if (!t) this.trails.set(o.id, (t = { x: new Float32Array(TIPS * 6), n: 0, k: 0, kick: "#ffc04d", last: 0, carry: 0, burn: 0, wait: 0 }));
      if (far > 110 || p.back > 0) { t.n = 0; t.k = 0; this.marks.add(`${o.id}0`, 0, 0, 0, 0, 0, 0, 0); this.marks.add(`${o.id}1`, 0, 0, 0, 0, 0, 0, 0); continue; }
      const e = c.root.matrixWorld.elements, fx = e[0], fy = e[1], fz = e[2], sx = e[8], sy = e[9], sz = e[10], ox = e[12], oy = e[13], oz = e[14], ux = e[4], uy = e[5], uz = e[6];
      /** A place on the car, in the world: forward, up, and to the right. */
      const at = (a: number, b: number, d: number) => this.p.set(ox + fx * a + ux * b + sx * d, oy + fy * a + uy * b + sy * d, oz + fz * a + uz * b + sz * d);
      const on = o.up < 0.15, v = o.speed, n = p.drift ? stageOf(rules, p.spark) : 0, path = track.paths[p.path] ?? track.paths[0], ground = on ? groundAt(path, p.s, p.lat) : "road", dirt = DIRT[ground], R = c.plan.rear, behind = Math.atan2(-o.vy, -o.vx), near = far < 45, mine = o.mine;
      if (n) t.kick = SPARKS[n];

      // ---- how many puffs and sparks this frame may have, whatever the speed of the screen is
      t.carry += dt * (mine ? 34 : near ? 20 : 9); let puffs = Math.floor(t.carry); t.carry -= puffs; puffs = Math.min(puffs, 3);
      for (; puffs > 0; puffs--) for (const side of [-1, 1]) {
        if (!on) break; const a = at(R.x - 0.1, 0.1, side * R.z), slide = c.slide;
        if (dirt && v > 7) { if (this.chance() < 0.75) F.smoke(a.x, a.y + 0.1, a.z, 1, dirt, { a: behind, cone: 1, speed: v * 0.14, up: 2.6, size: 0.55, life: 0.45, alpha: 0.7, gravity: 3 }); }
        // Smoke hangs behind the car and is pulled along a bit. At 50 metres per second it would be a row of loose balls otherwise.
        else if (slide > 0.22 && v > 9) for (let j = 0; j < (mine && !software ? 2 : 1); j++) { const d = this.chance() * v * 0.03, w = (this.chance() - 0.5) * 0.5; F.smoke(a.x - (o.vx / v) * d + sx * w, a.y + 0.05 + this.chance() * 0.2, a.z - (o.vy / v) * d + sz * w, 1, n > 1 ? mixed(SPARKS[n]) : "#dfe7ff", { a: behind + Math.PI, cone: 0.5, speed: v * 0.42, up: 0.7, size: 0.3 + slide * 0.34 + this.chance() * 0.2, life: 0.5 + slide * 0.25, alpha: (0.1 + slide * 0.17) * (software ? 0.6 : 1) }); }
        if (n && this.chance() < 0.4 + n * 0.2) F.sparks(a.x, a.y, a.z, 1, SPARKS[n], { a: behind + side * 0.35, cone: 0.7, speed: 6 + n * 2.5, up: 2 + n * 0.8, size: 0.032 + n * 0.007, life: 0.28 + n * 0.05, glow: 2 + n * 0.4 });
      }
      if (n) for (const side of [-1, 1]) {
        // Light between the wheel and the road, and from the second stage on a tongue of it behind the wheel.
        const beat = 0.85 + 0.15 * Math.sin(this.t * (11 + n * 2) + side), a = at(R.x - 0.12, 0.08, side * R.z); G.dot(a.x, a.y, a.z, 0.45 + n * 0.2, SPARKS[n], (0.7 + n * 0.25) * beat);
        if (n > 1) { const x = a.x, y = a.y, z = a.z, b = at(R.x - 0.7 - n * 0.42 * beat, 0.32, side * (R.z + 0.1)); G.jet(x, y, z, b.x, b.y, b.z, 0.13 + n * 0.035, SPARKS[n], 0.8, side * 0.3); }
      }

      // ---- rubber on the road
      if (far < 70) { const hard = on && !dirt ? Math.max(c.slide > 0.25 ? 0.25 + c.slide * 0.4 : 0, p.spin > 0 ? 0.5 : 0) : 0; for (const side of [-1, 1]) { const w = R.w * 0.42; locate(path, ox + fx * R.x + sx * side * R.z, oz + fz * R.x + sz * side * R.z, p.s, this.out); const a = at(R.x, 0, side * R.z); this.marks.add(`${o.id}${side < 0 ? 0 : 1}`, a.x, hard ? heightAt(path, this.out.s, this.out.lat) + 0.025 : a.y, a.z, sx * w, sy * w, sz * w, hard); } }

      // ---- flames of a boost. The colour says why you are so fast
      const push = p.boosting || p.kick > 0 || p.surge > 0 && v > 20 ? 1 : 0; t.burn += (push - t.burn) * (1 - Math.exp(-dt * (push ? 16 : 7)));
      if (t.burn > 0.04) {
        const color = p.surge > 0 ? SURGE : p.kick > 0 && !p.boosting ? t.kick : BOOST, L = (1 + 0.12 * Math.sin(this.t * 17 + ox)) * t.burn * (p.surge > 0 && p.boosting ? 2.6 : p.surge > 0 && !p.boosting ? 1.1 : 1.9);
        for (const side of [-1, 1]) { const a = at(c.plan.lamp.x + 0.15, 0.4, side * 0.3), x = a.x, y = a.y, z = a.z, b = at(c.plan.lamp.x - L, 0.44, side * 0.26); G.jet(x, y, z, b.x, b.y, b.z, 0.27 * (0.6 + 0.4 * t.burn), color, 1.15 * t.burn, side * 0.37 + ox * 0.001); }
        const a = at(c.plan.lamp.x - 0.2, 0.42, 0); G.dot(a.x, a.y, a.z, 1.5, color, 0.45 * t.burn);
        if (near && this.chance() < dt * 24) { const b = at(c.plan.lamp.x - 0.4, 0.4, 0); F.sparks(b.x, b.y, b.z, 1, color, { a: behind, cone: 0.5, speed: 8, up: 1.4, size: 0.035, life: 0.35 }); }
      }

      // ---- lines from the tips of the wing, when it is open or very fast
      const line = far < 65 && !software ? Math.max(p.wing ? 0.7 : 0, t.burn * 0.9, v > rules.top * 1.02 && on ? 0.3 : 0) : 0; t.k += (line - t.k) * (1 - Math.exp(-dt * 6));
      if (t.k > 0.03) {
        t.last += dt; if (t.last > 0.022 || !t.n) { t.last = 0; t.x.copyWithin(6, 0, TIPS * 6 - 6); t.n = Math.min(TIPS, t.n + 1); }
        const y = c.plan.flap.y + 0.32; let a = at(c.plan.flap.x - 0.36, y, -c.plan.flap.wide); t.x[0] = a.x; t.x[1] = a.y; t.x[2] = a.z; a = at(c.plan.flap.x - 0.36, y, c.plan.flap.wide); t.x[3] = a.x; t.x[4] = a.y; t.x[5] = a.z;
        const color = p.surge > 0 ? SURGE : p.boosting ? BOOST : p.kick > 0 ? t.kick : "#dfeaff";
        for (let i = 1; i < t.n; i++) for (const d of [0, 3]) { const j = i * 6 + d, k = j - 6, u = 1 - (i - 1) / (TIPS - 1), w = 1 - i / (TIPS - 1); G.line(t.x[k], t.x[k + 1], t.x[k + 2], t.x[j], t.x[j + 1], t.x[j + 2], 0.045 * (0.4 + 0.6 * u), color, 0.6 * t.k * u * u, 0.6 * t.k * w * w, (0.4 + 0.6 * w) / (0.4 + 0.6 * u)); }
      } else t.n = 0;

      // ---- the plank below the car touches the road, like at a real race
      if (near && on && v > 34) { const low = c.bones[BONE.body].position.y < -0.055, bump = c.rough > 0.35; t.wait -= dt; if ((low || bump && this.chance() < 0.3) && t.wait <= 0) { t.wait = 0.05; const a = at(-1.5, 0.08, (this.chance() - 0.5) * 0.9); F.sparks(a.x, a.y, a.z, low ? 7 : 2, "#ffb45a", { a: behind, cone: 0.45, speed: v * 0.3, up: 2.4, size: 0.035, life: 0.4 }); } }
      if (mine) this.air(o, c, t, camera, dt, rules.top);
    }
    G.draw(); this.marks.draw(); this.fx.update(dt);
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
    // In the slipstream of somebody the air runs along both sides of your car.
    if (p.draft > 0.05) for (let i = 0; i < 6; i++) {
      const u = (this.t * 1.7 + i * 0.37) % 1, side = i % 2 ? 1 : -1, h = 0.35 + (i % 3) * 0.32, e = c.root.matrixWorld.elements, at = (f: number, r: number) => [e[12] + e[0] * f + e[8] * r, e[13] + e[1] * f + e[9] * r + h, e[14] + e[2] * f + e[10] * r] as const, wide = 1.25 + 0.25 * Math.sin(i * 2.4), a = at(5.2 - u * 8.5, side * wide * (0.75 + 0.25 * u)), b = at(5.2 - u * 8.5 + 1.5, side * wide * (0.72 + 0.25 * u));
      G.line(...a, ...b, 0.022, p.draft > 0.7 ? "#9df3ff" : "#d6e6ff", 0.55 * p.draft * Math.sin(u * Math.PI), 0.05, 0.3);
    }
  }

  event(f: Fx, get: (id: string) => Seen | undefined, state: RaceState, me: string): void {
    if (!("id" in f)) return;
    const o = get(f.id), c = this.cars.get(f.id); if (!o || !c || c.far > 130) return;
    const mine = f.id === me, F = this.fx, z = o.z + 0.6, shake = (k: number) => { if (mine) F.shake(k); }, back = Math.atan2(-o.vy, -o.vx);
    if (f.k === "wall") {
      const side = Math.sign(o.p.lat) || 1, x = o.x - Math.sin(o.aim) * side, y = o.y + Math.cos(o.aim) * side; F.sparks(x, z - 0.2, y, 8 + f.p * 22, "#ffcf7a", { a: back, cone: 1.5, speed: 6 + o.speed * 0.2, up: 4 }); F.smoke(x, z, y, 2 + Math.round(f.p * 4), "#d9dbe8", { size: 0.7, speed: 2, alpha: 0.4 });
      if (f.p > 0.45) { F.star(x + Math.cos(o.aim), z + 0.2, y + Math.sin(o.aim), 0.45 + f.p * 0.4); F.burst(x, z, y, 4 + f.p * 6, colorOf(state.players.get(f.id)), { a: back, cone: 2, speed: 8, size: 0.2 }); } shake(0.18 + f.p * 0.5);
    } else if (f.k === "bump") { const b = get(f.by); if (b) { const x = (o.x + b.x) / 2, y = (o.y + b.y) / 2; F.sparks(x, z, y, 8 + f.p * 12, "#fff0b8", { speed: 7 }); if (f.p > 0.3) F.star(x, z + 0.3, y, 0.5 + f.p * 0.6); } if (mine || f.by === me) F.shake(0.15 + f.p * 0.35); }
    else if (f.k === "land") { F.dust(o.x, o.y, 8, { y: o.z, speed: 4, size: 0.5, life: 0.5 }); if (f.p > 0.3) F.sparks(o.x, o.z + 0.1, o.y, 10 + f.p * 14, "#ffb45a", { a: back, cone: 0.9, speed: 4 + o.speed * 0.25, up: 3 }); shake(0.12 + f.p * 0.3); }
    else if (f.k === "drift" && f.n) { const a = SPARKS[f.n]; F.ring(o.x, o.y, 1.8 + f.n * 0.7, a, 0.35, o.z + 0.12, 1.6); F.sparks(o.x - Math.cos(o.aim) * 1.8, o.z + 0.3, o.y - Math.sin(o.aim) * 1.8, 8 + f.n * 7, a, { a: back, cone: 1, speed: 9 + f.n * 2, up: 3 }); F.glow(o.x - Math.cos(o.aim) * 2, o.z + 0.4, o.y - Math.sin(o.aim) * 2, 1.4 + f.n * 0.5, a, 0.25); }
    else if (f.k === "hit") { F.boom(o.x + o.vx * 0.07, z, o.y + o.vy * 0.07, 1.9); F.burst(o.x, z, o.y, 12, colorOf(state.players.get(f.id))); shake(0.55); }
    else if (f.k === "saved") { F.ring(o.x, o.y, 3.4, "#bfe9ff", 0.4, o.z + 0.3); F.flash(o.x, o.y, 2.6, "#8fd8ff", 0.35, z); F.burst(o.x, z, o.y, 8, "#bfe9ff", { gravity: 4 }); }
    else if (f.k === "box") F.confetti(o.x, z + 0.6, o.y, 10);
    else if (f.k === "finish") { F.confetti(o.x, z + 2, o.y, 60, { speed: 7 }); }
    else if (f.k === "trick") { F.ring(o.x, o.y, 2.2, "#ffe27a", 0.4, o.z + 0.4); F.burst(o.x, z, o.y, 8, "#ffe27a", { kind: "stars", speed: 5 }); }
    else if (f.k === "pad" || f.k === "surge") { const a = f.k === "pad" ? "#25e8ff" : SURGE; F.ring(o.x, o.y, 3.2, a, 0.4, o.z + 0.12, 1.5); F.sparks(o.x, o.z + 0.2, o.y, 14, a, { a: back, cone: 1.2, speed: 11, up: 3 }); F.glow(o.x, z, o.y, 2.2, a, 0.22, 1.2); }
    else if (f.k === "fall") F.smoke(o.x, z, o.y, 6, "#e6e8f6", { size: 1, speed: 3, alpha: 0.6 });
    else if (f.k === "back") { F.flash(o.x, o.y, 2.6, "#c9b8ff", 0.45, z); F.ring(o.x, o.y, 2.8, "#c9b8ff", 0.45, o.z + 0.1); }
    else if (f.k === "start" && f.t >= 0 && f.t < 0.45) for (const side of [-0.9, 0.9]) { const x = o.x - Math.cos(o.aim) * 1.4 - Math.sin(o.aim) * side, y = o.y - Math.sin(o.aim) * 1.4 + Math.cos(o.aim) * side; F.smoke(x, o.z + 0.2, y, 6, "#e6e8f6", { a: o.aim + Math.PI, cone: 1, speed: 4, up: 1, size: 0.9, life: 0.8, alpha: 0.5 }); }
  }
}
/** Smoke with a little of the colour of the sparks in it. */
const soft = new Map<string, string>(), mixed = (c: string): string => { let s = soft.get(c); if (!s) soft.set(c, (s = `#${new THREE.Color(c).lerp(new THREE.Color("#e6e8f6"), 0.62).getHexString()}`)); return s; };
