import * as THREE from "three";
import { play } from "../../../../core/client/audio.ts";
import { CLOSED, DEEP, OPEN, WARNING } from "../../rules/airlock.ts";
import type { Fx, Player, Thing } from "../../schema.ts";
import type { HeroPose } from "../hero.ts";
import { G, drawn, mat, paint, put, shade, still } from "../shapes.ts";
import { solid } from "../../../../core/client/device.ts";
import { model } from "../models.ts";
import { Stage, type Actor } from "../stage.ts";

/** The cargo room of a spaceship, with a very big door. */
export class AirlockStage extends Stage {
  override readonly fixed = true;
  private doors: THREE.Group[] = [];
  private lamps: THREE.Mesh[] = [];
  private open = 0;
  private junk: { o: THREE.Object3D; x: number; y: number; z: number; vx: number; vy: number; spin: number }[] = [];
  private blink = false;

  build(): void {
    const m = this.k.mode(), root = this.root, X = this.k.state().r, Y = X * DEEP;
    const map = drawn(1024, (g, s) => {
      g.fillStyle = m.floorColor; g.fillRect(0, 0, s, s);
      const n = 10, w = s / n;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { g.fillStyle = shade(m.floorColor, ((x * 3 + y * 5) % 4) * 0.012 - 0.02); g.fillRect(x * w + 3, y * w + 3, w - 6, w - 6); }
      // Stripes in front of the door, and an arrow the wrong way
      g.save(); g.beginPath(); g.rect(0, 0, s, s * 0.1); g.clip();
      for (let i = -2; i < 24; i++) { g.fillStyle = i % 2 ? "#f2c230" : "#23262f"; g.beginPath(); g.moveTo(i * 50, 0); g.lineTo(i * 50 + 50, 0); g.lineTo(i * 50 + 110, 110); g.lineTo(i * 50 + 60, 110); g.fill(); }
      g.restore();
      g.fillStyle = shade(m.floorColor, 0.1); g.beginPath(); g.moveTo(s * 0.5, s * 0.16); g.lineTo(s * 0.57, s * 0.25); g.lineTo(s * 0.43, s * 0.25); g.fill(); g.fillRect(s * 0.475, s * 0.25, s * 0.05, s * 0.1);
    });
    const floor = new THREE.Mesh(G.plane, solid({ map, roughness: 0.7 })); floor.scale.set(X * 2, 1, Y * 2); floor.receiveShadow = true;
    floor.userData.free = () => { map.dispose(); (floor.material as THREE.Material).dispose(); };
    root.add(floor);
    const hull = new THREE.Group(), wall = mat(m.edgeColor), light = mat(shade(m.edgeColor, 0.12));
    put(hull, G.box, wall, 0, -0.8, 0, [X * 2 + 1.6, 1.5, Y * 2 + 0.2], false);
    put(hull, G.box, light, 0, 0.45, Y + 0.4, [X * 2 + 1.6, 1.1, 0.8]);
    for (const s of [-1, 1]) {
      put(hull, G.box, light, s * (X + 0.4), 0.45, 0, [0.8, 1.1, Y * 2 + 0.2]);
      put(hull, G.box, mat("#e8413c"), s * (X + 0.4), 1.02, 0, [0.3, 0.06, Y * 2], false);
      if (!model(hull, "engine", [], s * (X * 0.7), -0.9, Y + 1.8)) { put(hull, G.tube, wall, s * (X * 0.7), -0.9, Y + 1.8, [1.1, 3, 1.1], false).rotation.x = Math.PI / 2;
      put(hull, G.tube, mat("#7fd4ff", { glow: 1 }), s * (X * 0.7), -0.9, Y + 3.35, [0.85, 0.15, 0.85], false).rotation.x = Math.PI / 2; }
      if (!model(hull, "beacon", [], s * (X + 0.4), 0, -Y)) put(hull, G.box, light, s * (X + 0.4), 1.1, -Y, [1, 2.5, 1]);
    }
    for (let i = 0; i < 5; i++) put(hull, G.box, wall, (i - 2) * X * 0.42, 1.05, Y + 0.4, [0.5, 0.2, 0.9], false);
    root.add(still(hull));
    for (const s of [-1, 1]) {
      const d = new THREE.Group();
      // The left one is the right one, turned around.
      const half = model(d, "airdoor", [], s < 0 ? -X : 0, 0, -Y - 0.15, [X, 1, 1]);
      if (!half) {
        put(d, G.box, mat("#aab4c6"), (s * X) / 2, 0.7, -Y - 0.15, [X, 1.7, 0.35]);
        for (let i = 0; i < 4; i++) put(d, G.box, mat(i % 2 ? "#f2c230" : "#23262f"), s * (X * (i + 0.5)) / 4, 1.5, -Y - 0.15, [X / 4, 0.18, 0.4], false);
        put(d, G.box, mat("#79859b"), (s * X) / 2, 0.7, -Y + 0.05, [X * 0.7, 0.5, 0.1], false);
      }
      this.doors.push(d); root.add(d);
      const lamp = put(root, G.half, new THREE.MeshStandardMaterial({ color: "#ff3b2e", emissive: "#ff3b2e", emissiveIntensity: 0.2 }), s * (X + 0.4), 2.35, -Y, 0.42, false);
      lamp.userData.free = () => (lamp.material as THREE.Material).dispose();
      this.lamps.push(lamp);
    }
    // Space
    const n = this.k.mobile ? 260 : 600, at = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { at[i * 3] = Math.sin(i * 12.9898) * 75; at[i * 3 + 1] = -28 - (i % 9); at[i * 3 + 2] = Math.sin(i * 78.233) * 60; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(at, 3));
    const stars = new THREE.Points(geo, new THREE.PointsMaterial({ color: "#dfe7ff", size: 0.35, sizeAttenuation: true }));
    stars.userData.free = () => { geo.dispose(); stars.material.dispose(); };
    root.add(stars);
    const planet = put(root, G.ball, mat("#4f7fd0", { rough: 1 }), -26, -34, -20, 15, false);
    put(planet, G.low, mat("#6fb56a", { rough: 1 }), 0.35, 0.55, 0.45, 0.5, false); put(planet, G.low, mat("#6fb56a", { rough: 1 }), -0.3, 0.75, -0.1, 0.42, false);
    // Loose things that fly out when it opens
    for (let i = 0; i < 9; i++) {
      const o = new THREE.Group();
      if (model(o, ["parcel", "can", "duck"][i % 3])) { /* done */ } else if (i % 3 === 0) put(o, G.box, mat("#c99b62"), 0, 0, 0, 0.45); else if (i % 3 === 1) { put(o, G.tube, mat("#f4f7ff"), 0, 0, 0, [0.16, 0.35, 0.16]); } else put(o, G.ball, mat("#ff8f6b"), 0, 0, 0, 0.2);
      root.add(o);
      this.junk.push({ o, x: 0, y: 0, z: 0, vx: 0, vy: 0, spin: 0 }); this.lay(this.junk[i], i);
    }
  }
  private lay(j: AirlockStage["junk"][number], i: number): void { const X = this.k.state().r; Object.assign(j, { x: Math.sin(i * 5.3 + this.time) * X * 0.92, y: (0.45 + 0.5 * Math.abs(Math.cos(i * 3.1))) * X * DEEP * (i % 2 ? 1 : 0.6), z: 0.22, vx: 0, vy: 0, spin: 0 }); }

  override thing(): THREE.Object3D {
    const g = new THREE.Group(), pole = new THREE.Group();
    if (!model(pole, "pole")) { put(pole, G.tube, mat("#495366"), 0, 0.06, 0, [0.42, 0.12, 0.42]);
    for (let i = 0; i < 5; i++) put(pole, G.tube, mat(i % 2 ? "#23262f" : "#f2c230"), 0, 0.27 + i * 0.27, 0, [0.12, 0.27, 0.12]);
    put(pole, G.ball, mat("#f2c230"), 0, 1.5, 0, 0.19); still(pole); }
    const ring = new THREE.Mesh(G.flat, paint("#ffe27a", 0.6)); ring.position.y = 0.05; ring.scale.setScalar(0.85);
    g.add(pole, ring); g.userData.ring = ring;
    return g;
  }
  override moveThing(t: Thing, o: THREE.Object3D): void {
    const ring = o.userData.ring as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>, s = this.k.state();
    ring.visible = !t.owner;
    ring.material.opacity = s.beat === WARNING ? 0.6 + 0.4 * Math.sin(this.time * 14) : 0.4;
  }

  override player(a: Actor, p: Player, pose: HeroPose, dt: number): void {
    const windy = this.k.state().beat === OPEN, own = a.own;
    if (!own.bar) {
      own.bar = new THREE.Group();
      own.back = put(own.bar, G.box, paint("#141824", 0.85), 0, 0, 0, [1, 0.17, 0.04], false);
      own.fill = put(own.bar, G.box, paint("#7dffa0"), 0, 0, 0.03, [1, 0.11, 0.04], false);
      this.root.add(own.bar);
    }
    own.bar.visible = p.meter < 0.985 || !!p.tag;
    own.bar.position.set(a.x, 2.15 * pose.size, a.y); own.bar.rotation.x = -0.55;
    own.fill.scale.x = Math.max(0.01, p.meter); own.fill.position.x = (p.meter - 1) / 2;
    own.fill.material.color.set(p.meter > 0.5 ? "#7dffa0" : p.meter > 0.22 ? "#ffd23e" : "#ff5a4b");
    if (p.tag) {
      pose.arms = "hold";
      if (windy) { pose.body = "fall"; pose.lean = -1.15 + Math.sin(this.time * 22 + a.x) * 0.08; a.hero.obj.position.y = 0.75; pose.arms = undefined; }
    } else if (windy) { pose.lean = Math.sin(a.aim) > 0 ? 0.55 : 0.1; if (Math.random() < dt * 10) this.k.fx.burst(a.x, 0.1, a.y, 1, "#cfd8ea", { a: -Math.PI / 2, cone: 0.4, speed: 7, up: 0.5, size: 0.12, life: 0.3 }); }
    if (own.kick > 0) { own.kick -= dt; pose.lean = -0.6; pose.spin = 0; }
  }
  override away(a: Actor): void { if (a.own.bar) a.own.bar.visible = false; }

  override update(dt: number): void {
    super.update(dt);
    const s = this.k.state(), X = s.r, Y = X * DEEP, windy = s.beat === OPEN;
    this.open += ((windy ? 1 : 0) - this.open) * Math.min(1, dt * (windy ? 6 : 9));
    this.doors.forEach((d, i) => { d.position.x = (i ? 1 : -1) * this.open * X * 1.02; d.visible = this.open < 0.97; });
    const on = s.beat !== CLOSED && Math.sin(this.time * 13) > 0;
    if (on && !this.blink && s.beat === WARNING) play("wall", 0.6, 1.4);
    this.blink = on;
    for (const l of this.lamps) (l.material as THREE.MeshStandardMaterial).emissiveIntensity = on ? 2.4 : 0.15;
    if (windy) for (let i = 0; i < 2; i++) if (Math.random() < dt * 60) this.k.fx.burst((Math.random() - 0.5) * 2 * X, 0.4 + Math.random() * 1.6, Y * (Math.random() * 1.6 - 0.6), 1, "#ffffff", { a: -Math.PI / 2, cone: 0.05, speed: 20, up: 0, size: 0.1, life: 0.55, gravity: 0 });
    this.junk.forEach((j, i) => {
      if (windy) { j.vy -= dt * (9 + i); j.z += dt * 1.2; j.spin += dt * 7; } else if (s.beat === CLOSED && j.y < -Y - 6) this.lay(j, i);
      j.y += j.vy * dt; if (!windy && j.y > -Y) { j.vy *= Math.exp(-3 * dt); j.z += (0.22 - j.z) * Math.min(1, dt * 6); }
      j.o.position.set(j.x, j.z, j.y); j.o.rotation.set(j.spin, j.spin * 0.7 + i, 0); j.o.visible = j.y > -Y - 18;
    });
  }
  override event(f: Fx): boolean {
    if (f.k !== "do") return false;
    const F = this.k.fx, mine = f.id === this.k.me, near = mine ? 1 : 0.2 + this.k.near(f.x, f.y) * 0.4;
    if (f.what === "open") { play("dash", 1, 2.4); play("fall", 0.6); F.shake(0.5); }
    if (f.what === "close") { play("boom", 0.6, 0.7); F.shake(0.3); }
    if (f.what === "grab") play("chip", near, 1.3);
    if (f.what === "kick") { play(f.n ? "hit" : "throw", near, 1.5); const a = this.k.actor(f.id); if (a) a.own.kick = 0.25; if (f.n) F.burst(f.x + Math.cos(f.a) * 0.8, 0.8, f.y + Math.sin(f.a) * 0.8, 8, "#ffe27a", { a: f.a, cone: 1, speed: 6 }); }
    if (f.what === "snap") { play("break", 0.7); F.burst(f.x, 0.6, f.y, 14, "#f2c230", { speed: 6, up: 5, size: 0.22 }); F.burst(f.x, 0.3, f.y, 8, "#495366", { speed: 4, up: 3, size: 0.24 }); }
    return true;
  }
  override buttons(p: Player): [string, string] { return [p.tag ? "Holding" : "Hold", "Kick"]; }
  override how(): [string, string] { return ["Keep it pressed to hold on", "Kick"]; }
  override ready(p: Player, b: 0 | 1): number { return b ? 1 - p.dashCd / this.k.content().airlock.main.kickPause : 0.02 + p.meter * 0.98; }
  override status(p?: Player): string {
    const s = this.k.state();
    if (!p?.alive) return "";
    return s.beat === WARNING ? `The door opens in ${Math.ceil(s.clock)}. Find something to hold` : s.beat === OPEN ? (p.tag ? "" : "Hold on!") : p.tag ? "Let go to rest your hands" : "";
  }
}
