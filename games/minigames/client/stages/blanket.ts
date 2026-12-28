import * as THREE from "three";
import { play } from "../../../../core/client/audio.ts";
import { solid } from "../../../../core/client/device.ts";
import { CREAK, LEFT, LIGHT, REST, WIDE } from "../../rules/blanket.ts";
import type { Fx, Player } from "../../schema.ts";
import type { HeroPose } from "../hero.ts";
import { G, drawn, mat, paint, planks, put, shade, still } from "../shapes.ts";
import { MODELS, model } from "../models.ts";
import { Stage, type Actor, type Place, type Shot } from "../stage.ts";

const HIGH = 0.75, DOWN = 14;
/** A bedroom at night. */
export class BlanketStage extends Stage {
  override readonly fixed = true;
  private door!: THREE.Group;
  private guest!: THREE.Group;
  private beam!: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private cloth!: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  private wide = 60;
  private open = 0;

  build(): void {
    const m = this.k.mode(), root = this.root, w = this.k.state().r, room = new THREE.Group(), tex = drawn(1024, (g, s) => planks(g, s, m.floorColor, 14));
    const floor = new THREE.Mesh(G.plane, solid({ map: tex, roughness: 0.8 })); floor.scale.set(w * 2 + 22, 1, 20); floor.receiveShadow = true; floor.userData.free = () => { tex.dispose(); (floor.material as THREE.Material).dispose(); };
    root.add(floor);
    // The wall behind, with a window, a painting, and stars on the paper.
    put(room, G.box, mat(m.edgeColor), 0, 3, -4.6, [w * 2 + 22, 6, 0.3], false);
    for (let i = 0; i < 46; i++) put(room, G.ball, mat(shade(m.edgeColor, 0.13)), Math.sin(i * 91.7) * (w + 9), 1.6 + ((i * 37) % 40) / 10, -4.44, [0.09, 0.09, 0.02], false);
    put(room, G.box, mat("#e9e2d0"), 0, 0.25, -4.4, [w * 2 + 22, 0.5, 0.15], false);
    // The bed
    put(room, G.box, mat("#7a4a2e"), 0, 0.3, 0.2, [w * 2 + 0.6, 0.5, 4.6]); put(room, G.box, mat("#f2efe6"), 0, HIGH - 0.2, 0.2, [w * 2 + 0.2, 0.4, 4.3]);
    put(room, G.box, mat("#8a5636"), 0, 1.05, -2.2, [w * 2 + 0.8, 1.9, 0.3]); put(room, G.box, mat("#8a5636"), 0, 0.55, 2.5, [w * 2 + 0.8, 0.9, 0.25]);
    for (const s of [-1, 1]) for (const z of [-2.2, 2.5]) { if (model(room, z < 0 ? "headpost" : "bedpost", [], s * (w + 0.35), 0, z)) continue; put(room, G.tube, mat("#6b4027"), s * (w + 0.35), z < 0 ? 1.1 : 0.6, z, [0.18, z < 0 ? 2.2 : 1.2, 0.18]); put(room, G.ball, mat("#c98f5a"), s * (w + 0.35), z < 0 ? 2.3 : 1.3, z, 0.25); }
    const n = Math.round((w * 2 - 1.6) / WIDE);
    for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * WIDE; (model(room, "pillow", [], x, HIGH + 0.09, -1.42) ?? put(room, G.ball, mat("#ffffff"), x, HIGH + 0.08, -1.42, [0.6, 0.2, 0.42])).rotation.x = 0.15; }
    // Next to it: a lamp that is off, a rug, slippers, and somebody's teddy.
    for (const s of [-1, 1]) { if (model(room, "nightstand", [], s * (w + 1.7), 0, -1.7)) continue; put(room, G.box, mat("#a86f45"), s * (w + 1.7), 0.5, -1.7, [1.3, 1, 1.1]); put(room, G.tube, mat("#d9c08a"), s * (w + 1.7), 1.25, -1.7, [0.08, 0.5, 0.08]); put(room, G.cone, mat("#f0d9a8"), s * (w + 1.7), 1.7, -1.7, [0.5, 0.6, 0.5]); }
    put(room, G.disc, mat("#c2587a"), 0, 0.02, 4.9, [Math.min(w, 5), 0.04, 1.7], false);
    for (let i = 0; i < n; i++) if (!model(room, "slippers", ["#e86a6a", "#6aa8e8", "#7fd08a", "#f0c050"][i % 4], (i - (n - 1) / 2) * WIDE, 0.01, 3.2 + (i % 3) * 0.25, 1.1, (i % 3 - 1) * 0.3)) for (const s of [-0.16, 0.16]) put(room, G.ball, mat(["#e86a6a", "#6aa8e8", "#7fd08a", "#f0c050"][i % 4]), (i - (n - 1) / 2) * WIDE + s, 0.1, 3.2 + (i % 3) * 0.25, [0.13, 0.1, 0.26]);
    root.add(still(room));
    // The door on the right, and who stands behind it.
    const dx = w + 3.2;
    put(root, G.box, mat("#ffd98a", { glow: 0.9 }), dx, 2, -4.42, [2.2, 4, 0.06], false);
    this.guest = new THREE.Group(); this.guest.position.set(dx - 0.1, 0, -4);
    const robe = mat("#b98ad0"), skin = mat("#f3c9a5");
    if (!model(this.guest, "guest", [], 0, 0, 0, 1.12)) {
      put(this.guest, G.cone, robe, 0, 0.9, 0, [0.75, 1.9, 0.6]); put(this.guest, G.ball, skin, 0, 2, 0, 0.42); put(this.guest, G.ball, mat("#dfe3ea"), 0, 2.12, -0.1, [0.47, 0.42, 0.45]); put(this.guest, G.ball, mat("#dfe3ea"), 0, 2.62, -0.1, 0.2);
      for (const s of [-1, 1]) { put(this.guest, G.ring, mat("#2a2e3a"), s * 0.16, 2, 0.4, [0.13, 0.13, 0.13]).rotation.x = Math.PI / 2; put(this.guest, G.ball, robe, s * 0.55, 1.25, 0.15, [0.2, 0.5, 0.2]); }
    }
    root.add(this.guest);
    this.door = new THREE.Group(); this.door.position.set(dx - 1.1, 0, -4.25);
    if (!model(this.door, "door")) { put(this.door, G.box, mat("#d9cdb8"), 1.1, 2, 0, [2.2, 4, 0.14]); put(this.door, G.box, mat("#c5b79e"), 1.1, 2.9, 0.08, [1.5, 1.2, 0.05], false); put(this.door, G.box, mat("#c5b79e"), 1.1, 1.2, 0.08, [1.5, 1.3, 0.05], false); put(this.door, G.ball, mat("#e8c050", { metal: 0.5 }), 2, 1.9, 0.14, 0.11); }
    root.add(this.door);
    // Light that falls over the bed
    const cone = new THREE.BufferGeometry(), l = -w - 0.6;
    cone.setAttribute("position", new THREE.Float32BufferAttribute([dx - 1, 0, 0, dx + 1, 0, 0, l, 0, 3.2 + 4, dx - 1, 0, 0, l, 0, 7.2, l, 0, 1.2], 3));
    this.beam = new THREE.Mesh(cone, paint("#ffe08a", 0.3, true)); this.beam.position.set(0, HIGH + 0.75, -4.2); this.beam.renderOrder = 4; this.beam.userData.free = () => { cone.dispose(); this.beam.material.dispose(); };
    root.add(this.beam);
    // The blanket: a cloth whose upper edge follows how much everybody has.
    this.wide = Math.min(120, Math.round(w * 10));
    const geo = new THREE.PlaneGeometry(1, 1, this.wide, DOWN), pattern = drawn(256, (g, s) => { g.fillStyle = "#e4574f"; g.fillRect(0, 0, s, s); g.fillStyle = "#f7e7c8"; g.fillRect(0, 0, s / 2, s / 2); g.fillRect(s / 2, s / 2, s / 2, s / 2); g.fillStyle = "#3f8f8a"; for (const [x, y] of [[0.25, 0.75], [0.75, 0.25]]) { g.beginPath(); g.arc(x * s, y * s, s * 0.13, 0, 7); g.fill(); } });
    pattern.wrapS = pattern.wrapT = THREE.RepeatWrapping;
    this.cloth = new THREE.Mesh(geo, solid({ map: pattern, roughness: 0.95, side: THREE.DoubleSide })); this.cloth.castShadow = this.cloth.receiveShadow = true; this.cloth.frustumCulled = false;
    this.cloth.userData.free = () => { geo.dispose(); pattern.dispose(); this.cloth.material.dispose(); };
    root.add(this.cloth);
  }

  override player(a: Actor, p: Player, pose: HeroPose, dt: number): void {
    // On your back, with your head on the pillow. Whoever is cold shivers.
    a.own.head = [0.3, -2.15];
    const cold = Math.max(0, 0.5 - p.meter) * 2;
    a.own.roll = (a.own.roll ?? 0) + ((p.tag === REST ? 0 : p.tag === LEFT ? 0.5 : -0.5) - (a.own.roll ?? 0)) * Math.min(1, dt * 12);
    pose.aim = Math.PI / 2; pose.lean = -1.5; pose.speed = 0; pose.spin = 0; pose.body = "stand";
    if (p.tag !== REST) pose.arms = "hold";
    a.hero.obj.position.set(a.x + a.own.roll * 0.25 + Math.sin(this.time * 55 + a.x * 9) * 0.035 * cold * (this.k.state().phase === "playing" ? 1 : 0), HIGH + 0.3, a.y + 0.45);
    a.hero.obj.rotation.set(0, a.own.roll * 0.4, 0);
    if (cold > 0.3 && Math.random() < dt * 2.5 * cold) this.k.fx.burst(a.x, HIGH + 0.9, -1.3, 2, "#cfe8ff", { speed: 0.6, up: 1.2, size: 0.14, life: 0.9, gravity: 0 });
  }
  override away(a: Actor): void { a.hero.obj.rotation.set(0, 0, 0); }

  override update(dt: number): void {
    super.update(dt);
    const s = this.k.state(), light = s.beat === LIGHT, creak = s.beat === CREAK;
    this.open += ((light ? 1 : creak ? 0.12 : 0) - this.open) * Math.min(1, dt * 12);
    this.door.rotation.y = -this.open * 2 + (creak ? Math.sin(this.time * 50) * 0.02 : 0); this.guest.visible = this.open > 0.2;
    this.beam.material.opacity = 0.36 * this.open; this.beam.visible = this.open > 0.03;
    // Where everybody lies, and how far they are covered, from left to right.
    const at: { x: number; v: number }[] = [];
    for (const t of s.things.values()) { const a = t.kind === "cover" ? this.k.actor(t.owner) : undefined; if (a) at.push({ x: a.x, v: t.v }); }
    at.sort((x, y) => x.x - y.x);
    this.cloth.visible = at.length > 0;
    if (!at.length) return;
    const pos = this.cloth.geometry.attributes.position as THREE.BufferAttribute, uv = this.cloth.geometry.attributes.uv as THREE.BufferAttribute, L = at[0].x - WIDE * 0.55, R = at[at.length - 1].x + WIDE * 0.55;
    for (let i = 0; i <= this.wide; i++) {
      const x = L + ((R - L) * i) / this.wide;
      let j = at.findIndex((o) => o.x > x); if (j < 0) j = at.length;
      const p = at[Math.max(0, j - 1)], q = at[Math.min(at.length - 1, j)], f = p === q ? 0 : (x - p.x) / (q.x - p.x), k = f * f * (3 - 2 * f), v = p.v + (q.v - p.v) * k;
      const near = Math.min(Math.abs(x - p.x), Math.abs(x - q.x)), bump = Math.max(0, 1 - (near / 0.62) ** 2), long = 0.25 + v * 2.75;
      for (let d = 0; d <= DOWN; d++) {
        const u = d / DOWN, z = 2.3 - u * long, wave = Math.sin(x * 5 + z * 3 + (v < 0.4 ? this.time * 3 : 0)) * 0.03;
        pos.setXYZ(d * (this.wide + 1) + i, x, HIGH + 0.1 + bump * 0.72 + wave + (d === DOWN ? 0.06 : 0) - (u < 0.08 ? 0.15 : 0), z);
        uv.setXY(d * (this.wide + 1) + i, x / 1.1, z / 1.1);
      }
    }
    pos.needsUpdate = uv.needsUpdate = true;
    this.cloth.geometry.computeVertexNormals();
  }
  override camera(at: Place, self: Player | undefined, overview: boolean): Shot | null {
    // The bed camera only follows sleepers. A ghost can fly around the whole room.
    if (!overview && self?.ghost && this.k.state().phase === "playing") return null;
    const w = this.k.state().r + 1.2, wide = innerWidth / innerHeight, left = [...this.k.state().players.values()].filter((p) => p.alive && p.inGame).length, need = overview ? w : Math.max(3.4, (left * WIDE) / 2 + 1.4);
    // As close as possible with everybody in the picture. On an upright phone only your own part of the bed fits.
    const d = Math.min(wide < 1 ? 15 : 13.5, Math.max(8.2, need / (0.5 * wide))), seen = d * 0.44 * wide, x = self?.alive && seen < need ? Math.max(seen - need, Math.min(need - seen, at.x)) : 0;
    return { from: [x, d * 0.86, d * 0.66], to: [x, 0.6, wide < 1 ? 1.2 : 0.1] };
  }
  override event(f: Fx): boolean {
    if (f.k === "out") {
      const F = this.k.fx, near = f.id === this.k.me ? 1 : 0.6;
      play("smash", near * 0.6, 1); play("ko", near * 0.7);
      F.burst(f.x, 1.4, 0, 26, "#cfe8ff", { speed: 5, up: 6, size: 0.24, life: 1 });
      if (f.id === this.k.me) F.shake(0.4);
      return false;
    }
    if (f.k !== "do") return false;
    if (f.what === "creak" || f.what === "lie") { play("fall", 0.55, 0.4); play("chip", 0.5, 0.5); }
    if (f.what === "light") play("wall", 0.9, 1.4);
    if (f.what === "caught") { play("boo", f.id === this.k.me ? 1 : 0.4, 1); this.k.fx.burst(f.x, 1.6, -1.2, 10, "#ffe08a", { speed: 3, up: 4, size: 0.18 }); if (f.id === this.k.me) { this.k.fx.shake(0.5); navigator.vibrate?.(150); } }
    return true;
  }
  override haunt(): [string, string] { return ["Creak", "Fake a creak at the door"]; }
  override buttons(): [string, string] { return ["Pull", ""]; }
  override how(): [string, string] { return ["Keep it pressed to pull the blanket away from the left or the right", ""]; }
  override ready(p: Player): number { return p.vz; }
  override score(p: Player): string { return p.alive ? `${Math.max(1, Math.round(p.meter * 100))}%` : "out"; }
  override status(p?: Player): string {
    const s = this.k.state();
    if (s.phase !== "playing" || !p?.alive) return "";
    return s.beat === CREAK ? "Creak... lie still!" : s.beat === LIGHT ? "Don't move!" : p.meter < 0.35 ? "You are freezing!" : `${Math.round(p.meter * 100)}% warm`;
  }
}
