import * as THREE from "three";
import { play } from "../../../../core/client/audio.ts";
import { solid } from "../../../../core/client/device.ts";
import { DOWN, UP, WAITING } from "../../rules/lift.ts";
import type { Fx, Player, Thing } from "../../schema.ts";
import type { HeroPose } from "../hero.ts";
import { G, drawn, mat, paint, put, shade, sign, sprite, still } from "../shapes.ts";
import { sound } from "../sounds.ts";
import { Stage, type Actor } from "../stage.ts";

const LAMPS = 16, DEEP = 15;
/** The hall of an old hotel, with a lift that is very strict. */
export class LiftStage extends Stage {
  override readonly fixed = true;
  private plate3!: THREE.Group;
  private number!: THREE.Sprite;
  private worth!: THREE.Sprite;
  private lamps: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  private glow!: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private lastTick = 9;
  private creak = 0;

  private lift(): Thing | undefined { return [...this.k.state().things.values()].find((t) => t.kind === "lift"); }
  build(): void {
    const m = this.k.mode(), root = this.root, R = this.k.state().r, r = this.lift()?.r ?? this.k.content().lift.main.size;
    // A floor with a real hole in it
    const map = drawn(1024, (g, s) => {
      const n = 16, w = s / n;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { g.fillStyle = shade(m.floorColor, (x + y) % 2 ? 0.05 : -0.09); g.fillRect(x * w, y * w, w, w); }
      g.strokeStyle = shade(m.edgeColor, 0.05); g.lineWidth = s * 0.03; g.beginPath(); g.arc(s / 2, s / 2, s * 0.47, 0, 7); g.stroke();
    });
    const geo = new THREE.RingGeometry(r + 0.06, R + 0.1, 64, 1).rotateX(-Math.PI / 2), floor = new THREE.Mesh(geo, solid({ map, roughness: 0.45 }));
    floor.receiveShadow = true; floor.userData.free = () => { geo.dispose(); map.dispose(); (floor.material as THREE.Material).dispose(); }; root.add(floor);
    const wall = new THREE.CylinderGeometry(r + 0.06, r + 0.06, DEEP, 40, 1, true), shaft = new THREE.Mesh(wall, mat("#3a2f3f", { side: THREE.BackSide, rough: 1 }));
    shaft.position.y = -DEEP / 2; shaft.userData.free = () => wall.dispose(); root.add(shaft);
    put(root, G.disc, mat("#0c0a14"), 0, -DEEP, 0, [r, 0.1, r], false);
    for (let i = 1; i < 6; i++) put(root, G.rim, mat("#e0b34c", { glow: 0.4 }), 0, -i * 2.4, 0, [r, 1, r], false);
    // The hall around it, with a carpet that has a hole for the shaft
    const rug = drawn(512, (g, s) => { const n = 8, w = s / n; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { g.fillStyle = shade(m.skyColor, (x + y) % 2 ? 0.02 : -0.03); g.fillRect(x * w, y * w, w, w); g.fillStyle = shade(m.skyColor, 0.09); g.beginPath(); g.moveTo((x + 0.5) * w, (y + 0.3) * w); g.lineTo((x + 0.7) * w, (y + 0.5) * w); g.lineTo((x + 0.5) * w, (y + 0.7) * w); g.lineTo((x + 0.3) * w, (y + 0.5) * w); g.fill(); } });
    rug.wrapS = rug.wrapT = THREE.RepeatWrapping; rug.repeat.set(7, 7);
    const wide = new THREE.RingGeometry(R + 0.3, 60, 48, 1).rotateX(-Math.PI / 2), carpet = new THREE.Mesh(wide, solid({ map: rug, roughness: 1 }));
    carpet.position.y = -0.55; carpet.receiveShadow = true; carpet.userData.free = () => { wide.dispose(); rug.dispose(); (carpet.material as THREE.Material).dispose(); }; root.add(carpet);
    const hall = new THREE.Group();
    for (let i = 0; i < 44; i++) { const a = (i / 44) * Math.PI * 2; put(hall, G.box, mat(i % 2 ? "#7b2f3a" : "#8a3743"), Math.cos(a) * (R + 0.5), 0.35, Math.sin(a) * (R + 0.5), [0.5, 0.7, (R + 0.5) * 0.146]).rotation.y = -a; }
    put(hall, G.rim, mat("#e0b34c", { metal: 0.4 }), 0, 0.74, 0, [R + 0.5, 2, R + 0.5], false);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2 + 0.26, x = Math.cos(a) * (R + 2), z = Math.sin(a) * (R + 2); if (z > R * 0.6) continue; put(hall, G.tube, mat("#b86b3a"), x, -0.1, z, [0.55, 0.9, 0.55]); for (let k = 0; k < 5; k++) put(hall, G.low, mat(k % 2 ? "#3f8f5a" : "#56a86c"), x + Math.sin(k * 2.2) * 0.5, 0.9 + (k % 3) * 0.4, z + Math.cos(k * 2.2) * 0.5, 0.55); }
    root.add(still(hall));
    const p = (this.plate3 = new THREE.Group());
    put(p, G.disc, mat("#c9d2e0", { metal: 0.3, rough: 0.35 }), 0, -0.14, 0, [r, 0.28, r]);
    for (let i = 0; i < 5; i++) put(p, G.box, mat("#aab5c8", { metal: 0.3 }), 0, 0.012, (i - 2) * r * 0.36, [Math.sqrt(1 - ((i - 2) * 0.36) ** 2) * 1.86 * r, 0.02, 0.07], false);
    put(p, G.rim, mat("#f2c230"), 0, 0.02, 0, [r * 0.97, 1.6, r * 0.97], false);
    root.add(p);
    this.glow = new THREE.Mesh(G.flat, paint("#7dff9a", 0.9)); this.glow.scale.setScalar(r * 1.12); this.glow.position.y = 0.035; root.add(this.glow);
    for (let i = 0; i < LAMPS; i++) { const a = -Math.PI / 2 + (i / LAMPS) * Math.PI * 2, l = new THREE.Mesh(G.low, new THREE.MeshBasicMaterial({ color: "#fff1a8" })); l.position.set(Math.cos(a) * (r + 0.55), 0.12, Math.sin(a) * (r + 0.55)); l.scale.setScalar(0.17); root.add(l); this.lamps.push(l); }
    this.number = sprite(3); root.add(this.number);
    this.worth = sprite(1.7); root.add(this.worth);
  }

  override update(dt: number): void {
    super.update(dt);
    const s = this.k.state(), t = this.lift();
    if (!t) return;
    const L = this.k.content().lift.main, waiting = s.beat === WAITING, on = [...s.players.values()].filter((p) => p.alive && p.tag === 1).length, full = on > t.n, left = Math.max(0, s.clock);
    // Too many: it shakes, hangs a little lower, and complains.
    const shake = full && waiting ? 0.05 : s.beat === DOWN && t.z > -0.4 ? 0.12 : 0;
    this.plate3.position.set((Math.random() - 0.5) * shake, (waiting ? (full ? -0.06 : 0) : t.z) , (Math.random() - 0.5) * shake);
    this.creak -= dt; if (full && waiting && this.creak < 0 && s.phase === "playing") { this.creak = 0.7; sound("creak", 0.4, 1 + Math.random() * 0.3); }
    const color = !waiting ? (s.beat === UP ? "#7dff9a" : "#ff5a4b") : full ? "#ff5a4b" : on === t.n ? "#ffd84a" : "#7dff9a";
    this.glow.material.color.set(color); this.glow.material.opacity = waiting ? 0.75 + 0.25 * Math.sin(this.time * (full ? 18 : 5)) : 0.4;
    this.number.material = sign(waiting ? `${on}/${t.n}` : s.beat === UP ? "✓" : "✕", color);
    const pop = 1 + Math.max(0, 1 - Math.abs((left % 1) - 0.9) * 8) * (left < 3 && waiting ? 0.3 : 0);
    this.number.scale.setScalar((innerHeight > innerWidth ? 3.4 : 3) * pop); this.number.position.set(0, 3.4, -t.r - 0.6);
    this.worth.material = sign(`+${t.v}`, t.target === "last" ? "#ffd84a" : "#ffffff"); this.worth.visible = waiting; this.worth.position.set(t.r + 1.1, 2.7, -t.r - 0.4);
    this.lamps.forEach((l, i) => l.material.color.set(!waiting ? color : i < Math.ceil((left / (L.wait * 1.15)) * LAMPS) ? (left < 3 ? "#ff8a5a" : "#fff1a8") : "#453a4a"));
    const n = Math.ceil(left);
    if (waiting && s.phase === "playing" && n !== this.lastTick && n > 0 && n <= 3) sound("tick", 0.9, 1 + (3 - n) * 0.12);
    this.lastTick = n;
  }
  override player(a: Actor, p: Player, pose: HeroPose, dt: number): void {
    const s = this.k.state();
    if (!p.tag || s.phase !== "playing") return;
    if (s.beat === UP) { pose.body = "cheer"; pose.aim = Math.PI / 2; }
    if (s.beat === DOWN) {
      const t = this.lift(), k = 1 - s.clock / this.k.content().lift.main.ride;
      // For a moment they hang above it, and look at you.
      if (k < 0.2) { pose.aim = Math.PI / 2; pose.arms = "up"; } else { pose.body = "fall"; pose.spin = Math.sin(this.time * 9 + a.x * 5) * 0.8; a.hero.obj.position.y = (t?.z ?? a.z) + Math.min(1.6, (k - 0.2) * 6); if (Math.random() < dt * 5) this.k.fx.burst(a.x, a.hero.obj.position.y + 1, a.y, 1, "#ffffff", { speed: 2, up: 7, size: 0.15 }); }
    } else if (this.full()) { pose.arms = "up"; pose.spin = Math.sin(this.time * 24 + a.x * 9) * 0.13; }
  }
  private full(): boolean { const t = this.lift(); return !!t && [...this.k.state().players.values()].filter((p) => p.alive && p.tag === 1).length > t.n; }

  override event(f: Fx): boolean {
    if (f.k !== "do") return false;
    const F = this.k.fx, mine = f.id === this.k.me, near = mine ? 1 : this.k.near(f.x, f.y) * 0.45, a = this.k.actor(f.id);
    if (f.what === "ready") sound("ding", 0.6);
    if (f.what === "on") play("chip", near * 0.7, 1);
    if (f.what === "push") { a?.hero.act("throw"); play("dash", near); }
    if (f.what === "miss") { a?.hero.act("throw"); play("throw", near); }
    if (f.what === "up") { sound("ding", 1, 1.2); play("wall", 0.8); if (f.n) for (let i = 0; i < 12; i++) { const q = (i / 12) * 6.283; F.burst(Math.cos(q) * 2.6, 0.2, Math.sin(q) * 2.6, 3, ["#7dff9a", "#ffd84a", "#ffffff"][i % 3], { speed: 3, up: 9, size: 0.2, life: 0.9 }); } }
    if (f.what === "down") { sound("creak", 1, 0.8); play("fall", 1); setTimeout(() => { play("smash", 1, 2); play("boom", 0.7, 2); F.shake(0.7); F.burst(0, -1, 0, 40, "#b9a58a", { speed: 5, up: 14, size: 0.4, life: 1 }); }, 1150); F.shake(0.5); if (this.k.state().players.get(this.k.me)?.tag) navigator.vibrate?.([80, 60, 250]); }
    return true;
  }
  override buttons(): [string, string] { return ["Push", ""]; }
  override how(): [string, string] { return ["Push somebody off the lift, or onto it", ""]; }
  override ready(p: Player): number { return 1 - p.dashCd / this.k.content().lift.main.pause; }
  override score(p: Player): string { return String(Math.round(p.score)); }
  override status(p?: Player): string {
    const s = this.k.state(), t = this.lift();
    if (!p || !t || s.phase === "results") return "";
    if (s.beat === UP) return p.tag ? "Going up!" : "";
    if (s.beat === DOWN) return p.tag ? "One too many!" : "Good that you were not on it";
    if (t.target === "last") return "Last ride: room for only ONE";
    return p.tag && this.full() ? "Too many! Push somebody off, or jump" : `Room for ${t.n}. Not one more`;
  }
}
