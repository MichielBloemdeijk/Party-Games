import * as THREE from "three";
import { play } from "../../../../core/client/audio.ts";
import { solid } from "../../../../core/client/device.ts";
import { along, COUNTER, track, wayOf, wide } from "../../rules/chairs.ts";
import type { Fx, Player, Thing } from "../../schema.ts";
import type { HeroPose } from "../hero.ts";
import { G, drawn, mat, paint, put, shade, still } from "../shapes.ts";
import { model } from "../models.ts";
import { sound } from "../sounds.ts";
import { Stage, type Actor, type Place, type Shot } from "../stage.ts";

const N = 180;
/** An office after closing time. */
export class ChairStage extends Stage {
  override readonly fixed = true;
  private arrow!: THREE.Group;

  /** A band along the track, from `a` to `b` half widths off the middle, and from height `low` to `high`. */
  private band(a: number, b: number, low: number, high: number): THREE.BufferGeometry {
    const r = this.k.state().r, w = wide(r), at: number[] = [], uv: number[] = [], index: number[] = [];
    for (let i = 0; i <= N; i++) {
      const t = (i / N) * Math.PI * 2, way = along(r, t), nx = -Math.sin(way), ny = Math.cos(way), d = track(r, t), s = Math.sign(nx * Math.cos(t) + ny * Math.sin(t)) || 1;
      for (const [off, y] of [[a, low], [b, high]]) { at.push(Math.cos(t) * d + nx * s * off * w, y, Math.sin(t) * d + ny * s * off * w); uv.push(i / N, off === a && y === low ? 0 : 1); }
      if (i < N) { const k = i * 2; index.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals();
    return g;
  }
  private strip(a: number, b: number, low: number, high: number, m: THREE.Material): THREE.Mesh {
    const geo = this.band(a, b, low, high), mesh = new THREE.Mesh(geo, m);
    mesh.receiveShadow = true; mesh.userData.free = () => geo.dispose();
    this.root.add(mesh);
    return mesh;
  }

  build(): void {
    const m = this.k.mode(), root = this.root, r = this.k.state().r;
    // Carpet
    const carpet = drawn(512, (g, s) => { const n = 8, w = s / n; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { g.fillStyle = shade(m.edgeColor, ((x + y) % 2) * 0.035 - 0.02); g.fillRect(x * w, y * w, w, w); } });
    carpet.wrapS = carpet.wrapT = THREE.RepeatWrapping; carpet.repeat.set(9, 9);
    const ground = new THREE.Mesh(G.plane, solid({ map: carpet, roughness: 1 })); ground.scale.set(150, 1, 150); ground.position.y = -0.03; ground.receiveShadow = true;
    ground.userData.free = () => { carpet.dispose(); (ground.material as THREE.Material).dispose(); };
    root.add(ground);
    const two = (c: string) => mat(c, { side: THREE.DoubleSide });
    this.strip(-1, 1, 0, 0, two(m.floorColor));
    this.strip(-0.03, 0.03, 0.012, 0.012, two("#f2c230"));
    for (const s of [-1, 1]) { const o = s * 1.09; this.strip(s, s, 0, 0.62, two("#e9edf4")); this.strip(s, o, 0.62, 0.62, two(s < 0 ? "#e8413c" : "#3f8cff")); this.strip(o, o, -0.03, 0.62, two(shade(m.edgeColor, 0.08))); }
    // The line where everybody starts and finishes
    const t0 = -Math.PI / 2, way = along(r, t0), line = new THREE.Group(), w = wide(r);
    for (let i = 0; i < 12; i++) for (let k = 0; k < 2; k++) put(line, G.box, mat((i + k) % 2 ? "#ffffff" : "#1b1d26"), (k - 0.5) * 0.5, 0.012, ((i + 0.5) / 12 - 0.5) * 2 * w, [0.5, 0.02, w / 6], false);
    line.position.set(Math.cos(t0) * track(r, t0), 0, Math.sin(t0) * track(r, t0)); line.rotation.y = -way;
    root.add(still(line));
    // Desks, plants and a printer that is on fire, of course
    const office = new THREE.Group(), desk = (x: number, z: number, a: number, i: number) => {
      if (model(office, "desk", ["#7fd4ff", "#9dffb0", "#ffb3d1"][i % 3], x, 0, z, 1, a)) return;
      const d = new THREE.Group(); d.position.set(x, 0, z); d.rotation.y = a;
      put(d, G.box, mat("#d9b98a"), 0, 0.95, 0, [2.6, 0.12, 1.3]);
      for (const [lx, lz] of [[-1.2, 0.55], [1.2, 0.55], [-1.2, -0.55], [1.2, -0.55]]) put(d, G.box, mat("#aeb6c4"), lx, 0.45, lz, [0.1, 0.9, 0.1]);
      put(d, G.box, mat("#20242f"), 0, 1.5, -0.25, [1.05, 0.65, 0.08]); put(d, G.box, mat(["#7fd4ff", "#9dffb0", "#ffb3d1"][i % 3], { glow: 0.6 }), 0, 1.5, -0.2, [0.95, 0.55, 0.02], false);
      put(d, G.box, mat("#e9edf4"), 0, 1.03, 0.25, [0.8, 0.05, 0.28], false); put(d, G.tube, mat("#e8413c"), 0.95, 1.12, 0.2, [0.1, 0.22, 0.1]);
      put(d, G.box, mat("#ffffff"), -0.9, 1.05, 0.15, [0.4, 0.08, 0.5], false);
      office.add(d);
    };
    for (let i = 0; i < 9; i++) { const a = i * 2.4, q = Math.sqrt(i / 9) * (track(r, a) - w - 2.6); desk(Math.cos(a) * q, Math.sin(a) * q, (i % 4) * 1.57, i); }
    for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2, q = track(r, a) + w + 2.6 + (i % 3) * 1.6; if (i % 4 === 3) { if (model(office, "cooler", [], Math.cos(a) * q, 0, Math.sin(a) * q, 1.15, i)) continue; put(office, G.tube, mat("#e9edf4"), Math.cos(a) * q, 0.5, Math.sin(a) * q, [0.4, 1, 0.4]); put(office, G.tube, mat("#7fc8ff", { rough: 0.2 }), Math.cos(a) * q, 1.45, Math.sin(a) * q, [0.34, 0.9, 0.34]); } else desk(Math.cos(a) * q, Math.sin(a) * q, (i % 4) * 1.57 + 0.2, i); }
    root.add(still(office));
    // Points out which way you have to go.
    this.arrow = new THREE.Group();
    const tip = put(this.arrow, G.cone, paint("#ffe27a", 0.95), 0.35, 0, 0, [0.42, 0.7, 0.1], false); tip.rotation.z = -Math.PI / 2; tip.rotation.order = "YXZ"; tip.scale.set(0.42, 0.7, 0.42);
    put(this.arrow, G.box, paint("#ffe27a", 0.95), -0.25, 0, 0, [0.6, 0.12, 0.3], false);
    root.add(this.arrow);
  }

  override thing(t: Thing): THREE.Object3D {
    const g = new THREE.Group();
    if (t.kind === "plant") {
      if (model(g, "plant", [], 0, 0, 0, 1, t.x * 5)) return g;
      put(g, G.tube, mat("#c96f4a"), 0, 0.3, 0, [0.42, 0.6, 0.42]);
      for (let i = 0; i < 7; i++) { const a = i * 0.9; const l = put(g, G.low, mat(i % 2 ? "#4f9e55" : "#63b566"), Math.cos(a) * 0.3, 1 + (i % 3) * 0.22, Math.sin(a) * 0.3, [0.2, 0.5, 0.2]); l.rotation.set(Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6); }
      return still(g);
    }
    const tank = extinguisher(); tank.position.y = 0.5; tank.scale.setScalar(1.35);
    const ring = new THREE.Mesh(G.flat, paint("#ff6b5e", 0.8)); ring.position.y = 0.03; ring.scale.setScalar(0.75);
    g.add(tank, ring); g.userData = { tank, ring };
    return g;
  }
  override moveThing(t: Thing, o: THREE.Object3D): void {
    if (t.kind !== "tank") return;
    o.visible = t.n > 0;
    o.userData.tank.rotation.y = this.time * 2.4; o.userData.tank.position.y = 0.55 + Math.sin(this.time * 4 + t.x) * 0.12;
  }

  override player(a: Actor, p: Player, pose: HeroPose, dt: number): void {
    const own = a.own;
    if (!own.chair) {
      const c = (own.chair = new THREE.Group()), dark = mat("#2a2e3a");
      if (!model(c, "chair", this.k.color(a.id))) {
        put(c, G.tube, mat("#8f99ab", { metal: 0.4 }), 0, 0.28, 0, [0.06, 0.4, 0.06]);
        for (let i = 0; i < 5; i++) { const q = (i / 5) * Math.PI * 2, l = put(c, G.box, mat("#8f99ab"), Math.cos(q) * 0.2, 0.1, Math.sin(q) * 0.2, [0.42, 0.05, 0.08]); l.rotation.y = -q; put(c, G.ball, dark, Math.cos(q) * 0.4, 0.06, Math.sin(q) * 0.4, 0.07); }
        put(c, G.box, mat(this.k.color(a.id)), 0, 0.5, 0, [0.72, 0.13, 0.7]); put(c, G.box, mat(this.k.color(a.id)), -0.36, 0.92, 0, [0.1, 0.72, 0.6]);
        still(c);
      }
      a.hero.gear.add(c); own.head = [2.9, 0];
      own.tank = extinguisher(); own.tank.position.set(-0.28, 0.98, 0.42); own.tank.rotation.z = 1.35; a.hero.gear.add(own.tank);
      own.level = 1;
    }
    pose.body = "sit"; pose.speed = 0; pose.lean = 0; pose.arms = "hold";
    if ((own.scared = Math.max(0, (own.scared ?? 0) - dt)) > 0) { pose.arms = "up"; pose.lean = -0.35; }
    a.hero.obj.position.y = 0;
    a.hero.lift(0.42);
    // Is somebody spraying? The tank is only getting emptier then.
    const spraying = p.meter < own.level - 1e-4 && p.meter > 0;
    own.level = p.meter;
    own.foam = Math.max(0, (own.foam ?? 0) - dt); if (spraying) own.foam = 0.12;
    if (own.foam > 0) {
      const bx = a.x - Math.cos(a.aim) * 0.7, by = a.y - Math.sin(a.aim) * 0.7;
      this.k.fx.burst(bx, 0.85, by, 2, "#ffffff", { a: a.aim + Math.PI, cone: 0.5, speed: 8, up: 0.6, size: 0.34, life: 0.45, gravity: 0 });
      this.k.fx.burst(bx, 0.7, by, 1, "#dfe9f5", { a: a.aim + Math.PI, cone: 0.7, speed: 4, up: 1, size: 0.5, life: 0.8, gravity: -0.5 });
      if (!own.hiss || (own.hiss -= dt) < 0) { own.hiss = 0.16; play("throw", (a.id === this.k.me ? 0.45 : this.k.near(a.x, a.y) * 0.18), 0.5); }
    }
  }
  override update(dt: number): void {
    super.update(dt);
    const s = this.k.state(), p = s.players.get(this.k.me), a = this.k.actor(this.k.me);
    this.arrow.visible = !!p?.alive && !p.hold && s.phase !== "lobby" && !!a;
    this.late -= dt;
    if (p?.alive && a) this.meet(p, a, dt);
    if (!this.arrow.visible) return;
    const t = Math.atan2(a!.y, a!.x), way = along(s.r, t) + (wayOf(p!.tag) < 0 ? Math.PI : 0), wrong = Math.cos(way - Math.atan2(p!.vy, p!.vx)) < -0.3 && Math.hypot(p!.vx, p!.vy) > 2.5;
    this.arrow.position.set(a!.x + Math.cos(way) * 2, 0.12, a!.y + Math.sin(way) * 2); this.arrow.rotation.y = -way;
    this.arrow.scale.setScalar(wrong ? 1.7 + Math.sin(this.time * 14) * 0.25 : s.timer < 6 ? 1.35 : 0.9);
  }
  private honk = 0; private late = 0;
  /** Somebody comes right at you: they honk, and you both throw your arms up. */
  private meet(p: Player, a: Actor, dt: number): void {
    this.honk -= dt;
    if (this.honk > 0 || this.k.state().phase !== "playing") return;
    for (const [id, q] of this.k.state().players) {
      const b = this.k.actor(id);
      if (!b || q === p || !q.alive || q.tag === p.tag) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), close = ((p.vx - q.vx) * dx + (p.vy - q.vy) * dy) / (d || 1);
      if (d > 6.5 || close < 5) continue;
      this.honk = 1.4; sound("honk", 0.7, 0.85 + (q.color % 5) * 0.08);
      a.own.scared = b.own.scared = 0.6;
      break;
    }
  }
  override camera(at: Place, self: Player | undefined, overview: boolean): Shot | null {
    if (overview || !self?.inGame) return null;
    const up = innerHeight > innerWidth, v = 0.32;
    return { x: at.x + (self.alive ? self.vx * v : 0), y: at.y + (self.alive ? self.vy * v : 0) + (up ? 0 : 0.6), height: up ? 21 : 16 };
  }
  override event(f: Fx): boolean {
    if (f.k !== "do") return false;
    const F = this.k.fx, mine = f.id === this.k.me, near = mine ? 1 : this.k.near(f.x, f.y) * 0.5;
    if (f.what === "tank") { play("chip", near, 1.5); F.burst(f.x, 0.8, f.y, 10, "#ff6b5e", { speed: 4, up: 5, size: 0.2 }); }
    if (f.what === "lap" && mine && f.n === this.k.state().clock - 1) { this.late = 2.5; sound("ding", 1); }
    if (f.what === "lap" && mine) { play("win", 0.4); F.flash(f.x, f.y, 2, "#ffe27a", 0.3); }
    if (f.what === "finish") { play(mine ? "win" : "ko", mine ? 1 : 0.5); for (const c of ["#ffd23e", "#ff6b6b", "#80ed99", "#5fb8ff"]) F.burst(f.x, 1.2, f.y, 12, c, { speed: 7, up: 8, size: 0.22, life: 1.1 }); }
    return true;
  }
  override buttons(): [string, string] { return ["Spray", ""]; }
  override how(): [string, string] { return ["Spray, and let go to refill", ""]; }
  override ready(p: Player): number { return p.meter; }
  override score(p: Player): string { const l = this.k.state().clock; return p.hold ? "finished" : `${Math.min(l, Math.floor(p.score) + 1)}/${l}`; }
  override status(p?: Player): string {
    const s = this.k.state();
    if (!p) return "";
    if (this.late > 0 && !p.hold) return "Last lap!";
    if (p.hold) return "Finished! Get in the way of the others";
    const all = [...s.players.values()].filter((q) => q.inGame), place = 1 + all.filter((q) => q !== p && (q.hold ? 99 : q.score) > p.score).length;
    return s.timer < 4 ? (p.tag === COUNTER ? "You go this way ↺" : "You go this way ↻") : `Lap ${Math.min(s.clock, Math.floor(p.score) + 1)} of ${s.clock}, place ${place}`;
  }
}
function extinguisher(): THREE.Group {
  const g = new THREE.Group();
  if (model(g, "extinguisher")) return g;
  put(g, G.tube, mat("#e8322c", { rough: 0.3 }), 0, 0, 0, [0.16, 0.55, 0.16]); put(g, G.half, mat("#e8322c", { rough: 0.3 }), 0, 0.27, 0, 0.16);
  put(g, G.tube, mat("#1f222b"), 0, 0.45, 0, [0.06, 0.14, 0.06]); put(g, G.box, mat("#1f222b"), 0.1, 0.52, 0, [0.26, 0.05, 0.07]); put(g, G.tube, mat("#f4f7ff"), 0, 0.02, 0, [0.165, 0.18, 0.165], false);
  return still(g);
}
