import * as THREE from "three";
import { play } from "../../../../core/client/audio.ts";
import type { Fx, Player, Thing } from "../../schema.ts";
import type { HeroPose } from "../hero.ts";
import { G, mat, paint, put, roundFloor, shade, still } from "../shapes.ts";
import { model } from "../models.ts";
import { Stage, type Actor } from "../stage.ts";

const DOGS = [["pug", 0.42], ["hound", 0.54], ["sausagedog", 0.7]] as const;
const FUR = ["#c98a4b", "#f1e6d2", "#5a4a42", "#d9b070", "#8a8f9c", "#e3a25e"];
/** A park on a hill with very deep holes in it. */
export class WalkiesStage extends Stage {
  private floor!: THREE.Group;
  private wall!: THREE.Group;
  private count = 0;

  build(): void {
    const m = this.k.mode(), root = this.root;
    this.floor = roundFloor(m.floorColor, m.edgeColor, (g, s) => {
      for (let i = 0; i < 700; i++) { g.fillStyle = shade(m.floorColor, ((i * 37) % 11) / 120 - 0.045); g.globalAlpha = 0.7; g.beginPath(); g.ellipse((Math.sin(i * 12.9) * 0.5 + 0.5) * s, (Math.sin(i * 78.2) * 0.5 + 0.5) * s, 16 + (i % 20), 9 + (i % 9), i, 0, 7); g.fill(); }
      g.globalAlpha = 1; g.strokeStyle = "#e6d3a6"; g.lineWidth = 58; g.beginPath(); g.arc(s / 2, s / 2, s * 0.33, 0, 7); g.stroke();
      for (let i = 0; i < 90; i++) { g.fillStyle = ["#ffffff", "#ffd25e", "#ff9fc4"][i % 3]; const x = (Math.sin(i * 45.3) * 0.5 + 0.5) * s, y = (Math.sin(i * 23.7) * 0.5 + 0.5) * s; for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(x + Math.cos(k * 1.257) * 5, y + Math.sin(k * 1.257) * 5, 3.6, 0, 7); g.fill(); } }
      g.strokeStyle = shade(m.floorColor, -0.12); g.lineWidth = 16; g.beginPath(); g.arc(s / 2, s / 2, s * 0.492, 0, 7); g.stroke();
    }, 1.6);
    root.add(this.floor);
    const w = (this.wall = new THREE.Group());
    const under = put(w, G.cone, mat("#6b4a30"), 0, -1.2, 0, [1.0, 1.6, 1.0], false); under.rotation.x = Math.PI;
    root.add(still(w));
    const sky = new THREE.Group();
    for (let i = 0; i < 16; i++) { const a = i * 2.4, d = 17 + (i % 4) * 4; for (let k = 0; k < 4; k++) put(sky, G.low, mat("#ffffff", { rough: 1 }), Math.cos(a) * d + (k - 1.5) * 1.6, -7 - (i % 3) * 2 + Math.sin(k * 2) * 0.4, Math.sin(a) * d, [1.7, 1, 1.3], false); }
    root.add(still(sky));
  }

  override thing(t: Thing): THREE.Object3D {
    if (t.kind === "sausage") {
      const g = new THREE.Group(), s = new THREE.Group();
      if (!model(s, "sausage")) {
        const mid = put(s, G.tube, mat("#c2543c", { rough: 0.35 }), 0, 0, 0, [0.17, 0.6, 0.17]); mid.rotation.z = Math.PI / 2;
        for (const x of [-0.3, 0.3]) put(s, G.ball, mat("#c2543c", { rough: 0.35 }), x, 0, 0, 0.17);
        still(s);
      }
      s.scale.setScalar(1.3); g.add(s);
      const ring = new THREE.Mesh(G.flat, paint("#ffffff", 0.8)); ring.position.y = -0.12; g.add(ring); g.userData = { s, ring };
      return g;
    }
    if (t.kind === "hole") {
      const g = new THREE.Group();
      if (!model(g, "hole")) { put(g, G.disc, mat("#7a5233"), 0, 0.02, 0, [1.12, 0.05, 1.12], false); put(g, G.spot, mat("#1a120e"), 0, 0.055, 0, 1, false); put(g, G.spot, mat("#38261a"), 0, 0.06, 0, [0.97, 1, 0.97], false); put(g, G.spot, mat("#0c0908"), 0, 0.065, 0.1, [0.85, 1, 0.82], false); still(g); }
      const o = new THREE.Group(), warn = new THREE.Mesh(G.flat, paint("#ff5a4e", 0.9)); warn.position.y = 0.07;
      o.add(g, warn); o.userData = { g, warn };
      return o;
    }
    // A dog, looking at +x.
    const nr = this.count++, c = FUR[nr % FUR.length], g = new THREE.Group(), body = new THREE.Group(), fur = mat(c), dark = mat(shade(c, -0.18)), legs: THREE.Object3D[] = [];
    let long = 0.42 + (this.count % 3) * 0.12, tail: THREE.Object3D;
    const [kind, l] = DOGS[(nr + Math.floor(nr / 3)) % 3], dyes = [c, shade(c, -0.18), this.k.color(t.owner)];
    if (model(body, kind, dyes)) {
      long = l;
      const low = kind === "sausagedog", y = low ? 0.26 : 0.32;
      for (const [x, z] of [[long * 0.6, 0.14], [long * 0.6, -0.14], [-long * 0.65, 0.14], [-long * 0.65, -0.14]]) legs.push(model(g, "dogleg", dyes, x, y, z, [1, low ? 0.78 : 0.95, 1])!);
      tail = model(g, kind === "pug" ? "curl" : "dogtail", dyes, -long - (kind === "pug" ? 0.12 : 0.14), low ? 0.48 : 0.56, 0)!;
      g.add(body);
    } else {
      put(body, G.ball, fur, 0, 0.42, 0, [long, 0.25, 0.25]); put(body, G.ball, fur, long * 0.95, 0.68, 0, [0.25, 0.24, 0.23]); put(body, G.ball, dark, long * 0.95 + 0.23, 0.61, 0, [0.16, 0.11, 0.12]); put(body, G.ball, mat("#15151c"), long * 0.95 + 0.37, 0.65, 0, 0.055);
      for (const s of [-1, 1]) { put(body, G.ball, dark, long * 0.85, 0.72, s * 0.23, [0.11, 0.2, 0.06]); put(body, G.ball, mat("#15151c"), long * 0.95 + 0.17, 0.75, s * 0.11, 0.04, false); }
      const collar = put(body, G.ring, mat(this.k.color(t.owner)), long * 0.62, 0.56, 0, [0.22, 0.4, 0.22]); collar.rotation.z = Math.PI / 2 - 0.5;
      for (const [x, z] of [[long * 0.6, 0.14], [long * 0.6, -0.14], [-long * 0.6, 0.14], [-long * 0.6, -0.14]]) legs.push(put(g, G.tube, dark, x, 0.16, z, [0.065, 0.34, 0.065]));
      tail = put(g, G.tube, fur, -long - 0.08, 0.62, 0, [0.05, 0.4, 0.05]); tail.rotation.z = 0.6;
      g.add(still(body));
    }
    g.scale.setScalar(1.25);
    const leash = new THREE.Mesh(G.box, mat(this.k.color(t.owner))), o = new THREE.Group();
    o.add(g); this.root.add(leash); o.userData = { g, legs, tail, leash, x: t.x, y: t.y, free: () => leash.removeFromParent() };
    return o;
  }
  override moveThing(t: Thing, o: THREE.Object3D, dt: number): void {
    if (t.kind === "sausage") { o.position.y = 0.18 + t.z; o.userData.s.rotation.y = this.time * (t.z > 0.05 ? 14 : 0.8); o.userData.ring.visible = t.z < 0.05; o.userData.ring.scale.setScalar(0.65 + Math.sin(this.time * 9) * 0.1); return; }
    if (t.kind === "hole") {
      const { g, warn } = o.userData as { g: THREE.Object3D; warn: THREE.Object3D };
      o.scale.set(t.r, 1, t.r); g.visible = t.n > 0; warn.visible = !t.n; warn.scale.setScalar(1 + Math.sin(this.time * 14) * 0.05);
      if (!t.n && Math.random() < dt * 16) this.k.fx.burst(t.x + (Math.random() - 0.5) * t.r, 0.1, t.y + (Math.random() - 0.5) * t.r, 1, "#7a5233", { speed: 1, up: 3, size: 0.2, life: 0.5 });
      return;
    }
    const { g, legs, tail, leash } = o.userData as { g: THREE.Group; legs: THREE.Object3D[]; tail: THREE.Object3D; leash: THREE.Mesh }, a = this.k.actor(t.owner), p = this.k.state().players.get(t.owner), up = !!p?.alive;
    o.visible = leash.visible = up;
    const fast = Math.hypot(o.position.x - o.userData.x, o.position.z - o.userData.y) / Math.max(dt, 1e-3); o.userData.x = o.position.x; o.userData.y = o.position.z;
    g.rotation.y = -t.a; g.position.y = t.target ? Math.abs(Math.sin(this.time * 16)) * 0.14 : 0;
    const run = t.n ? 9 : Math.min(9, fast); legs.forEach((l, i) => { l.rotation.z = Math.sin(this.time * 26 + (i % 3 ? 0 : Math.PI)) * Math.min(0.8, run * 0.12); });
    tail.rotation.x = Math.sin(this.time * (t.target ? 30 : 10)) * 0.6;
    if (!a || !up) return;
    const dx = o.position.x - a.x, dy = o.position.z - a.y, d = Math.hypot(dx, dy);
    leash.position.set(a.x + dx / 2, 0.8, a.y + dy / 2); leash.rotation.set(0, -Math.atan2(dy, dx), t.n ? -0.12 : -0.22, "YXZ"); leash.scale.set(d, t.n ? 0.07 : 0.045, t.n ? 0.07 : 0.045);
  }

  override player(a: Actor, p: Player, pose: HeroPose): void {
    pose.arms = "hold";
    const pull = Math.hypot(p.vx, p.vy);
    // Leaning back while being dragged along
    if (pull > 3) { const along = (p.vx * Math.cos(a.aim) + p.vy * Math.sin(a.aim)) / pull; pose.lean = along * 0.5; if (Math.random() < 0.3) this.k.fx.burst(a.x, 0.1, a.y, 1, "#b7e39a", { speed: 1.5, up: 2, size: 0.18, life: 0.4 }); }
  }
  override update(dt: number): void { super.update(dt); const r = this.k.state().r; this.floor.scale.set(r, 1, r); this.wall.scale.set(r, 5, r); }
  override event(f: Fx): boolean {
    if (f.k !== "do") return false;
    const F = this.k.fx, mine = f.id === this.k.me, near = mine ? 1 : this.k.near(f.x, f.y) * 0.4;
    if (f.what === "throw") { play("throw", near); this.k.actor(f.id)?.hero.act("throw"); }
    if (f.what === "bark") { play("boo", near * 0.7, 0.4); if (mine) F.shake(0.12); }
    if (f.what === "hole") { play("smash", 0.7, 1.5); F.burst(f.x, 0.2, f.y, 22, "#7a5233", { speed: 5, up: 7, size: 0.3 }); }
    return true;
  }
  override haunt(): [string, string] { return ["Crumb", "Lure the dogs"]; }
  override buttons(): [string, string] { return ["Sausage", ""]; }
  override how(): [string, string] { return ["Throw a sausage. Your own dog ignores it", ""]; }
  override ready(p: Player): number { return 1 - p.dashCd / this.k.content().walkies.main.pause; }
  override status(p?: Player): string {
    const s = this.k.state();
    if (!p?.alive || s.phase !== "playing") return "";
    for (const t of s.things.values()) if (t.kind === "dog" && t.owner === this.k.me && t.target) return "Hold your dog!";
    return s.timer < 6 ? "Throw it so that they have to cross a hole" : "";
  }
}
