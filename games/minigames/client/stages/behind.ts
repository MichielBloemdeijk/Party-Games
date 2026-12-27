import * as THREE from "three";
import { play } from "../../../../core/client/audio.ts";
import type { Fx, Player, Thing } from "../../schema.ts";
import type { HeroPose } from "../hero.ts";
import { G, mat, paint, put, roundFloor, shade, still } from "../shapes.ts";
import { Stage, type Actor } from "../stage.ts";

/** A graveyard at night. Your own ghost is only drawn when you are out, or when you caught it. */
export class BehindStage extends Stage {
  private floor!: THREE.Group;
  private wall!: THREE.Group;
  private beat = 0;
  private pulse!: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

  build(): void {
    const m = this.k.mode(), root = this.root;
    this.floor = roundFloor(m.floorColor, m.edgeColor, (g, s) => {
      for (let i = 0; i < 900; i++) { g.fillStyle = shade(m.floorColor, ((i * 37) % 11) / 110 - 0.05); g.globalAlpha = 0.6; const x = (Math.sin(i * 12.9) * 0.5 + 0.5) * s, y = (Math.sin(i * 78.2) * 0.5 + 0.5) * s; g.beginPath(); g.ellipse(x, y, 16 + (i % 17), 9 + (i % 9), i, 0, 7); g.fill(); }
      g.globalAlpha = 1; g.strokeStyle = "#a59a86"; g.lineWidth = 62; g.lineCap = "round";
      g.beginPath(); g.moveTo(s * 0.02, s * 0.44); g.bezierCurveTo(s * 0.3, s * 0.62, s * 0.55, s * 0.35, s * 0.98, s * 0.55); g.stroke();
      g.strokeStyle = "#b8ad98"; g.lineWidth = 44; g.stroke();
    }, 1.4);
    root.add(this.floor);
    const w = (this.wall = new THREE.Group());
    for (let i = 0; i < 60; i++) { const a = (i / 60) * Math.PI * 2, b = put(w, G.box, mat("#2b2f3d"), Math.cos(a) * 1.02, 0.06, Math.sin(a) * 1.02, [0.008, 0.13, 0.008], false); b.rotation.y = -a; }
    for (const y of [0.04, 0.1]) put(w, G.rim, mat("#2b2f3d"), 0, y, 0, [1.02, 0.15, 1.02], false);
    root.add(still(w));
    const far = new THREE.Group();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + 0.2, d = 15.5 + (i % 3) * 2, x = Math.cos(a) * d, z = Math.sin(a) * d, t = put(far, G.tube, mat("#3a2f33"), x, 0.6, z, [0.28, 3.6, 0.28]); t.rotation.z = Math.sin(i) * 0.2;
      for (let k = 0; k < 4; k++) { const b = put(far, G.tube, mat("#3a2f33"), x + Math.cos(k * 1.7) * 0.6, 2.2 + k * 0.3, z + Math.sin(k * 1.7) * 0.6, [0.1, 1.7, 0.1]); b.rotation.set(Math.sin(k * 1.7) * 0.9, 0, -Math.cos(k * 1.7) * 0.9); }
    }
    root.add(still(far));
    this.pulse = new THREE.Mesh(G.flat, paint("#ff5a6a", 0)); this.pulse.position.y = 0.06; root.add(this.pulse);
  }

  override thing(t: Thing): THREE.Object3D {
    const g = new THREE.Group();
    if (t.kind === "stone") {
      const gray = mat("#8d93a3", { rough: 0.95 });
      put(g, G.box, gray, 0, 0.5, 0, [0.95, 1, 0.3]); const top = put(g, G.tube, gray, 0, 1, 0, [0.475, 0.3, 0.475]); top.rotation.x = Math.PI / 2;
      put(g, G.box, mat("#6f7484"), 0, 0.85, 0.16, [0.12, 0.5, 0.03], false); put(g, G.box, mat("#6f7484"), 0, 0.95, 0.16, [0.36, 0.1, 0.03], false);
      put(g, G.ball, mat("#4a5a48"), 0, -0.05, 0.55, [0.6, 0.2, 0.75]);
      g.rotation.y = Math.sin(t.a) * 0.35;
      return still(g);
    }
    const c = this.k.color(t.owner), body = new THREE.MeshStandardMaterial({ color: "#f2f6ff", emissive: "#aebfff", emissiveIntensity: 0.55, transparent: true, opacity: 0.86, roughness: 0.7 }), dark = mat("#141826"), band = mat(c, { glow: 0.5 }), inner = new THREE.Group();
    put(inner, G.half, body, 0, 0.95, 0, [0.55, 0.62, 0.55]); put(inner, G.tube, body, 0, 0.62, 0, [0.55, 0.68, 0.55]);
    for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; put(inner, G.ball, body, Math.cos(a) * 0.38, 0.28, Math.sin(a) * 0.38, [0.19, 0.22, 0.19], false); }
    for (const s of [-1, 1]) { put(inner, G.ball, dark, 0.45, 1.05, s * 0.2, [0.12, 0.17, 0.1], false); put(inner, G.ball, body, 0.35, 0.72, s * 0.58, [0.32, 0.13, 0.15]); }
    put(inner, G.ball, dark, 0.52, 0.72, 0, [0.09, 0.15, 0.13], false);
    // The colour of the one it is after
    put(inner, G.tube, band, 0, 1.63, 0, [0.3, 0.07, 0.3], false); put(inner, G.tube, band, 0, 1.76, 0, [0.19, 0.26, 0.19], false);
    g.add(inner); g.userData = { inner, body, free: () => body.dispose() };
    return g;
  }
  override moveThing(t: Thing, o: THREE.Object3D, dt: number): void {
    if (t.kind !== "ghost") return;
    const me = this.k.state().players.get(this.k.me), mine = t.owner === this.k.me && !!me?.alive, owner = this.k.actor(t.owner), d = owner ? Math.hypot(owner.x - t.x, owner.y - t.y) : 9;
    // The whole game: you do not get to see your own.
    o.visible = !mine || t.n === 1;
    const { inner, body } = o.userData as { inner: THREE.Group; body: THREE.MeshStandardMaterial };
    inner.rotation.y = -t.a; inner.position.y = 0.25 + Math.sin(this.time * 3 + t.x) * 0.12; inner.rotation.z = t.n ? 0.3 : -Math.max(0, 1 - d / 5) * 0.35;
    const want = t.n ? 0.4 : d < 5 ? 0.95 : 0.55; body.opacity += (want - body.opacity) * Math.min(1, dt * 6);
    inner.scale.setScalar(t.n ? 0.8 : 1 + Math.max(0, 1 - d / 4) * 0.25);
  }

  override player(a: Actor, p: Player, pose: HeroPose): void {
    if (p.stun > 0.05) { pose.body = "stand"; pose.speed = 0; pose.spin = Math.sin(this.time * 30) * 0.12; }
    else if (p.meter > 0.3) pose.arms = "up";
    if (a.id !== this.k.me) return;
    // Your heart: the only thing that tells you something is close, but not what.
    this.pulse.position.x = a.x; this.pulse.position.z = a.y;
  }
  override update(dt: number): void {
    super.update(dt);
    const s = this.k.state(), p = s.players.get(this.k.me), on = !!p?.alive && s.phase === "playing" ? p.meter : 0;
    this.floor.scale.set(s.r, 1, s.r); this.wall.scale.set(s.r, 8, s.r);
    this.beat += dt * (0.8 + on * 2.6);
    if (this.beat > 1) { this.beat = 0; if (on > 0.02) { play("chip", 0.25 + on * 0.7, 0.35); if (on > 0.55) navigator.vibrate?.(35); } }
    this.pulse.visible = on > 0.02;
    this.pulse.scale.setScalar(0.7 + this.beat * (0.8 + on)); this.pulse.material.opacity = on * (1 - this.beat) * 1.2;
  }
  override event(f: Fx): boolean {
    if (f.k !== "do") return false;
    const F = this.k.fx, mine = f.id === this.k.me, near = mine ? 1 : this.k.near(f.x, f.y) * 0.5;
    if (f.what === "gotcha") { play("boo", near, 1.6); F.flash(f.x, f.y, 1.6, "#cfe0ff", 0.3); F.burst(f.x, 1, f.y, 16, "#e6eeff", { speed: 5, up: 4, size: 0.24, gravity: 2 }); if (mine) F.shake(0.15); }
    if (f.what === "nothing") play("wall", near * 0.6, 0.6);
    if (f.what === "caught") { play("boo", near, 0.7); play("ko", near); F.burst(f.x, 1, f.y, 24, "#dfe8ff", { speed: 5, up: 7, size: 0.28, life: 1 }); if (mine) { F.shake(0.7); navigator.vibrate?.(250); } }
    return true;
  }
  override buttons(): [string, string] { return ["Look back", ""]; }
  override how(): [string, string] { return ["Look back. It has to be close", ""]; }
  override ready(p: Player): number { return 1 - p.dashCd / this.k.content().behind.main.pause; }
  override status(p?: Player): string {
    if (!p?.alive || this.k.state().phase !== "playing") return "";
    return this.k.state().timer < 7 ? "Your heart beats when a ghost is close. No ghost to see? Then it's yours" : p.meter > 0.55 ? "Something is very close" : p.meter > 0.05 ? "You feel something..." : "";
  }
}
