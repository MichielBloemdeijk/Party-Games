import * as THREE from "three";
import { play } from "../../../../core/client/audio.ts";
import { HAND, PULLED } from "../../rules/tooslow.ts";
import type { Fx, Player } from "../../schema.ts";
import type { HeroPose } from "../hero.ts";
import { G, mat, paint, put, roundFloor, shade, still } from "../shapes.ts";
import { sound } from "../sounds.ts";
import { Stage, type Actor } from "../stage.ts";

/** A schoolyard, enormous hands, and noses that tell the truth. */
export class TooSlowStage extends Stage {
  override readonly fixed = true;
  private lights: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  private stars: { o: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; t: number }[] = [];
  private star!: THREE.BufferGeometry;

  build(): void {
    const m = this.k.mode(), root = this.root, R = this.k.state().r;
    const floor = roundFloor(m.floorColor, m.edgeColor, (g, s) => {
      g.strokeStyle = shade(m.floorColor, 0.12); g.lineWidth = s * 0.012;
      for (const r of [0.14, 0.3, 0.46]) { g.beginPath(); g.arc(s / 2, s / 2, s * r, 0, 7); g.stroke(); }
      // A hand in the middle
      g.fillStyle = shade(m.floorColor, 0.1); g.save(); g.translate(s / 2, s * 0.53); g.lineCap = "round"; g.strokeStyle = g.fillStyle; g.lineWidth = s * 0.028;
      g.beginPath(); g.ellipse(0, 0, s * 0.052, s * 0.056, 0, 0, 7); g.fill();
      for (const [x, y, l] of [[-0.038, -0.03, 0.075], [-0.013, -0.04, 0.092], [0.013, -0.04, 0.09], [0.038, -0.03, 0.072]]) { g.beginPath(); g.moveTo(x * s, y * s); g.lineTo(x * 1.35 * s, (y - l) * s); g.stroke(); }
      g.beginPath(); g.moveTo(-0.03 * s, 0.015 * s); g.lineTo(-0.095 * s, -0.03 * s); g.stroke(); g.restore();
    });
    floor.scale.set(R, 1, R); root.add(floor);
    const yard = new THREE.Group(), grass = put(yard, G.disc, mat("#8fcf7a"), 0, -1.3, 0, [70, 0.4, 70], false); grass.receiveShadow = true;
    for (let i = 0; i < 30; i++) { const a = (i / 30) * Math.PI * 2; put(yard, G.ball, mat(["#ff6b6b", "#ffd25e", "#5fb8ff", "#80ed99"][i % 4]), Math.cos(a) * (R + 0.45), 0.18, Math.sin(a) * (R + 0.45), 0.42); }
    for (let i = 0; i < 22; i++) { const a = i * 2.4, d = R + 5 + (i % 5) * 3.2, x = Math.cos(a) * d, z = Math.sin(a) * d - 3; if (z > R * 0.8) continue; put(yard, G.tube, mat("#8a5f43"), x, -0.2, z, [0.28, 2, 0.28], false); put(yard, G.low, mat(i % 2 ? "#5cab62" : "#6bbd6e"), x, 1.7, z, 1.6); }
    root.add(still(yard));
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2, l = new THREE.Mesh(G.low, new THREE.MeshBasicMaterial({ color: "#ffffff" })); l.position.set(Math.cos(a) * (R + 0.95), 0.6, Math.sin(a) * (R + 0.95)); l.scale.setScalar(0.2); l.visible = false; root.add(l); this.lights.push(l); }
    const s = new THREE.Shape(); for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, r = i % 2 ? 0.5 : 1; if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(r, 0); } this.star = new THREE.ShapeGeometry(s);
  }

  override player(a: Actor, p: Player, pose: HeroPose, dt: number): void {
    const own = a.own;
    if (!own.hand) {
      // A glove as big as a head, on an arm that you can't miss.
      const h = (own.hand = new THREE.Group()), c = mat(this.k.color(a.id)), w = mat("#ffffff");
      put(h, G.box, w, 0, 0, 0, [0.16, 0.5, 0.5]); for (let i = 0; i < 4; i++) put(h, G.low, w, 0, 0.42 - Math.abs(i - 1.5) * 0.045, (i - 1.5) * 0.14, [0.09, 0.22, 0.075]);
      const thumb = put(h, G.low, w, 0, 0.02, -0.34, [0.09, 0.1, 0.17]); thumb.rotation.x = 0.5; put(h, G.tube, c, 0, -0.32, 0, [0.17, 0.16, 0.2]);
      a.hero.gear.add(h); own.arm = put(a.hero.gear, G.tube, c, 0, 0.9, 0.3, [0.09, 1, 0.09]);
      const n = (own.nose = new THREE.Group()); put(n, G.cone, mat("#ffb08f"), 0.5, 0, 0, [0.12, 1, 0.12]).rotation.z = -Math.PI / 2; put(n, G.ball, mat("#ff6b5a"), 0.97, 0, 0, 0.09); n.position.set(0.32, 1.16, 0); a.hero.gear.add(n); own.out = 0; own.long = 0;
    }
    const out = p.tag === HAND ? 1 : p.tag === PULLED ? -0.55 : 0;
    own.out += (out - own.out) * Math.min(1, dt * 20); own.slap = Math.max(0, (own.slap ?? 0) - dt * 4);
    const o = own.out as number, x = 0.35 + o * 0.75, y = 0.95 + Math.abs(o) * 0.25 + (p.tag === HAND ? Math.sin(this.time * 9 + a.x) * 0.05 : 0);
    own.hand.visible = own.arm.visible = Math.abs(o) > 0.06;
    own.hand.position.set(x, y, 0.3); own.hand.scale.setScalar((0.75 + Math.abs(o) * 0.85) * (1 + own.slap * 0.6)); own.hand.rotation.z = o < 0 ? 1.1 : -0.12;
    own.arm.position.set(x / 2, (0.85 + y) / 2, 0.3); own.arm.rotation.z = -Math.PI / 2 + Math.atan2(y - 0.85, x); own.arm.scale.y = Math.hypot(x, y - 0.85);
    own.long += (p.meter - own.long) * Math.min(1, dt * 6);
    own.nose.visible = own.long > 0.03; own.nose.scale.set(own.long * 2.1, 0.8 + own.long * 0.8, 0.8 + own.long * 0.8);
    if (p.tag === HAND) pose.arms = "hold";
    if (p.tag === PULLED) pose.lean = -0.35;
    if (own.laugh > 0) { own.laugh -= dt; pose.body = "cheer"; }
    // Flat on the face, legs in the air.
    if (p.stun > 0.05) { pose.body = "fall"; pose.lean = 1.45; pose.spin = 0; a.hero.lift(0.25); if (Math.random() < dt * 9) this.k.fx.burst(a.x, 1.1, a.y, 1, "#ffe27a", { speed: 1.5, up: 3, size: 0.17, gravity: 2 }); } else a.hero.lift(0);
  }
  override update(dt: number): void {
    super.update(dt);
    const s = this.k.state(), on = s.beat > 0 && s.phase === "playing";
    this.lights.forEach((l, i) => { l.visible = on; if (on) l.material.color.set((i + Math.floor(this.time * 7)) % 3 ? "#ffd84a" : "#ff5fa8"); });
    this.stars = this.stars.filter((q) => { q.t += dt; const k = q.t / 0.32; q.o.scale.setScalar(0.4 + Math.sqrt(k) * 1.4); q.o.material.opacity = 1 - k; q.o.lookAt(q.o.position.x, 40, q.o.position.z + 24); q.o.rotateZ(q.t * 3); if (k < 1) return true; q.o.removeFromParent(); q.o.material.dispose(); return false; });
  }
  override dispose(): void { this.star?.dispose(); for (const q of this.stars) q.o.material.dispose(); }
  override event(f: Fx): boolean {
    if (f.k !== "do") return false;
    const F = this.k.fx, mine = f.id === this.k.me, near = mine ? 1 : this.k.near(f.x, f.y) * 0.5, a = this.k.actor(f.id);
    if (f.what === "hand") play("chip", near * 0.5);
    if (f.what === "pull") play("throw", near * 0.7);
    if (f.what === "five") {
      sound("slap", Math.max(near, 0.35)); F.burst(f.x, 1.2, f.y, 14, "#ffe27a", { speed: 6, up: 5, size: 0.2 });
      const o = new THREE.Mesh(this.star, paint("#fff6c8", 1)); o.position.set(f.x, 1.5, f.y); this.root.add(o); this.stars.push({ o, t: 0 });
      // The other hand of this one is of whoever stands closest to it.
      for (const id of this.k.state().players.keys()) { const q = this.k.actor(id); if (q && Math.hypot(q.x - f.x, q.y - f.y) < 1.7) { q.own.slap = 1; if (id === this.k.me) { F.shake(0.18); navigator.vibrate?.(35); if (!mine) sound("slap", 0.7); } } }
    }
    if (f.what === "slow") { play("throw", near, 2); setTimeout(() => { play("smash", near * 0.8); F.burst(f.x + Math.cos(f.a) * 0.8, 0.2, f.y + Math.sin(f.a) * 0.8, 10, "#ffffff", { speed: 4, up: 2, size: 0.22 }); }, 180); if (mine) { F.shake(0.4); navigator.vibrate?.(140); } }
    if (f.what === "ha") { if (a) a.own.laugh = 0.8; sound("haha", Math.max(near, 0.3)); }
    if (f.what === "double") { play("win", 0.7); }
    return true;
  }
  override buttons(): [string, string] { return ["Hand", ""]; }
  override how(): [string, string] { return ["Hold: hand out. Let go: too slow!", ""]; }
  override ready(p: Player): number { return p.tag === HAND ? 1 : 1 - p.dashCd / this.k.content().tooslow.main.pause; }
  override score(p: Player): string { return String(Math.round(p.score)); }
  override status(p?: Player): string {
    const s = this.k.state();
    if (!p || s.phase === "results") return "";
    if (s.beat) return "Everything counts double!";
    return s.timer < 7 ? "Run with your hand out for a high five" : s.timer < 13 ? "Let go just before they hit it: too slow!" : p.meter > 0.6 ? "Everybody can see your nose" : "";
  }
}
