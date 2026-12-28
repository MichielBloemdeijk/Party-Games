import * as THREE from "three";
import { play } from "../../../../core/client/audio.ts";
import { CALM, EMPTY, SCARED } from "../../rules/sheep.ts";
import type { Fx, Player, Thing } from "../../schema.ts";
import { G, mat, paint, put, roundFloor, shade, sign, sprite, still } from "../shapes.ts";
import { Circle, MODELS, model } from "../models.ts";
import { Stage } from "../stage.ts";

/** A meadow on a hill, with sheep that somebody gave a shotgun. */
export class SheepStage extends Stage {
  private field!: THREE.Group;
  private shots: { m: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; t: number }[] = [];

  build(): void {
    const m = this.k.mode(), root = this.root;
    this.field = roundFloor(m.floorColor, m.edgeColor, (g, s) => {
      for (let i = 0; i < 9; i++) { g.fillStyle = shade(m.floorColor, i % 2 ? 0.025 : -0.015); g.fillRect((i * s) / 9, 0, s / 9, s); }
      for (let i = 0; i < 500; i++) { const x = (i * 7919) % s, y = (i * 104729) % s; g.strokeStyle = shade(m.floorColor, i % 3 ? -0.07 : 0.07); g.lineWidth = 2.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 4, y - 11); g.moveTo(x + 7, y); g.lineTo(x + 7, y - 9); g.stroke(); }
      for (let i = 0; i < 60; i++) { g.fillStyle = ["#ffffff", "#ffe27a", "#f2a0c0"][i % 3]; g.beginPath(); g.arc((i * 6151) % s, (i * 3571) % s, 5, 0, 7); g.fill(); }
    }, 5);
    put(this.field, G.disc, mat(shade(m.floorColor, -0.1)), 0, -0.3, 0, [1.045, 0.5, 1.045], false);
    root.add(this.field);
    const fence = new THREE.Group();
    // Made for size 1, and moved along with the size of the meadow.
    const n = 30;
    if (this.posts.build(root)) this.rails.build(root);
    else {
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, h = new THREE.Group(); put(h, G.box, mat("#f4eee0"), 0, 0.35, 0, [0.16, 0.95, 0.16]); h.userData.a = a; h.userData.post = true; fence.add(h); }
      for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * Math.PI * 2, h = new THREE.Group(); for (const y of [0.3, 0.6]) put(h, G.box, mat("#e6dfcd"), 0, y, 0, [0.07, 0.12, 1]); h.userData.a = a; fence.add(h); }
    }
    this.fence = fence; root.add(fence);
    const hills = new THREE.Group();
    for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 21 + (i % 7) * 3.5; put(hills, G.half, mat(i % 2 ? "#79b464" : "#6aa65c"), Math.cos(a) * r, -9, Math.sin(a) * r, [5 + (i % 3) * 2, 4 + (i % 4), 5 + (i % 3) * 2], false); }
    for (let i = 0; i < 22; i++) { const a = i * 1.7 + 1, r = 17 + (i % 5) * 4; if (model(hills, "tree", [], Math.cos(a) * r, -5.6, Math.sin(a) * r, 1.75 + (i % 3) * 0.2, i)) continue; put(hills, G.tube, mat("#7a5638"), Math.cos(a) * r, -4.5, Math.sin(a) * r, [0.3, 2, 0.3], false); put(hills, G.low, mat(i % 2 ? "#4f9150" : "#5ba355"), Math.cos(a) * r, -2.9, Math.sin(a) * r, 1.5, false); }
    put(hills, G.plane, mat("#82bd6b"), 0, -9, 0, 160, false);
    root.add(still(hills));
    for (let i = 0; i < 8; i++) { const s = new THREE.Mesh(G.box, paint("#fff3b0", 0, true)); s.visible = false; root.add(s); this.shots.push({ m: s, t: 0 }); }
  }
  private fence!: THREE.Group;
  private posts = new Circle("post", 30);
  private rails = new Circle("rail", 30, 0.5);

  override thing(t: Thing): THREE.Object3D {
    const g = new THREE.Group();
    if (t.kind === "bale") {
      if (model(g, "bale")) return g;
      const roll = new THREE.Group();
      put(roll, G.tube, mat("#e0b955"), 0, 0.72, 0, [0.72, 1.25, 0.72]).rotation.x = Math.PI / 2;
      put(roll, G.tube, mat("#c99b3c"), 0, 0.72, 0, [0.52, 1.28, 0.52]).rotation.x = Math.PI / 2;
      put(roll, G.tube, mat("#e8c76c"), 0, 0.72, 0, [0.3, 1.3, 0.3]).rotation.x = Math.PI / 2;
      return still(roll);
    }
    const head = new THREE.Group(), holder = new THREE.Group();
    head.position.set(0.56, 0.82, 0); holder.position.set(0.05, 1.22, 0);
    if (model(g, "sheep")) { model(head, "sheephead", [], 0, 0, 0, 1.12); model(holder, "shotgun"); }
    else this.simple(g, head, holder);
    const mark = sprite(1); mark.position.y = 2.1;
    const line = new THREE.Mesh(G.plane, paint("#ff4b3e", 0.25)); line.position.y = 0.06;
    g.add(head, holder, mark, line);
    g.userData = { head, holder, mark, line, jump: 0, a: t.a };
    return g;
  }
  /** A sheep without the models. */
  private simple(g: THREE.Group, head: THREE.Group, holder: THREE.Group): void {
    const wool = new THREE.Group(), white = mat("#f7f3ea", { rough: 1 }), dark = mat("#3b3440");
    put(wool, G.low, white, -0.05, 0.62, 0, [0.52, 0.42, 0.42]);
    for (const [x, y, z, s] of [[-0.42, 0.68, 0.12, 0.26], [-0.4, 0.62, -0.18, 0.25], [0.24, 0.74, 0.2, 0.25], [0.24, 0.74, -0.2, 0.25], [-0.08, 0.92, 0.12, 0.27], [-0.12, 0.9, -0.14, 0.26], [0, 0.56, 0.34, 0.24], [0, 0.56, -0.34, 0.24], [-0.6, 0.66, 0, 0.16]]) put(wool, G.low, white, x, y, z, s);
    for (const [x, z] of [[-0.3, 0.2], [-0.3, -0.2], [0.25, 0.2], [0.25, -0.2]]) put(wool, G.tube, dark, x, 0.15, z, [0.07, 0.35, 0.07]);
    g.add(still(wool));
    const face = new THREE.Group();
    put(face, G.ball, dark, 0.1, 0, 0, [0.27, 0.22, 0.2]);
    put(face, G.low, white, -0.02, 0.17, 0, 0.17);
    for (const s of [-1, 1]) { put(face, G.ball, dark, -0.04, 0.03, s * 0.24, [0.07, 0.05, 0.14]); put(face, G.ball, mat("#ffffff", { rough: 0.3 }), 0.27, 0.07, s * 0.1, 0.075, false); put(face, G.ball, mat("#141018"), 0.33, 0.07, s * 0.1, 0.036, false); }
    head.add(still(face));
    // The shotgun lies on its back.
    const gun = new THREE.Group();
    for (const s of [-0.05, 0.05]) put(gun, G.tube, mat("#59606f", { metal: 0.5, rough: 0.35 }), 0.36, 0, s, [0.05, 0.95, 0.05]).rotation.z = Math.PI / 2;
    put(gun, G.box, mat("#8a5530"), -0.32, -0.05, 0, [0.55, 0.16, 0.11]);
    holder.add(still(gun));
  }
  override moveThing(t: Thing, o: THREE.Object3D, dt: number): void {
    if (t.kind !== "sheep") return;
    const u = o.userData, line = u.line as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>, me = t.target === this.k.me;
    u.a += Math.atan2(Math.sin(t.a - u.a), Math.cos(t.a - u.a)) * Math.min(1, dt * 14);
    o.rotation.y = -u.a;
    if (this.hop.delete(t)) u.jump = 1;
    u.jump = Math.max(0, u.jump - dt * 2.4);
    o.position.y = Math.sin(u.jump * Math.PI) * 0.9 + (t.n === CALM ? Math.abs(Math.sin(this.time * 5 + t.x)) * 0.04 : 0);
    o.rotation.z = t.n === SCARED ? Math.sin(this.time * 60) * 0.09 : 0;
    u.head.rotation.z = t.n === EMPTY ? -0.5 : 0;
    u.holder.rotation.z = t.n === EMPTY ? 0.5 : 0;
    u.mark.visible = t.n === SCARED || (t.n === CALM && me);
    if (u.mark.visible) { u.mark.material = t.n === SCARED ? sign("!!", "#ff5a4b") : sign("!", "#ffd23e"); u.mark.scale.setScalar(t.n === SCARED ? 1.5 + Math.sin(this.time * 40) * 0.15 : 0.9); }
    const p = t.target ? this.k.actor(t.target) : undefined, far = p ? Math.max(1, Math.hypot(p.x - t.x, p.y - t.y) - 0.5) : 2.4;
    line.visible = t.n !== EMPTY && !!t.target;
    line.scale.set(far, 1, t.n === SCARED ? 0.22 : 0.09); line.position.x = far / 2; line.position.y = 0.05 - o.position.y;
    line.material.opacity = t.n === SCARED ? 0.85 : me ? 0.6 : 0.22;
    line.material.color.set(t.n === SCARED || me ? "#ff3b2e" : "#5b2a1c");
  }

  override update(dt: number): void {
    super.update(dt);
    const r = this.k.state().r;
    this.field.scale.set(r, 1, r);
    this.posts.spread(r + 0.15); this.rails.spread(r + 0.15, (o) => { o.scale.z = (2 * Math.PI * (r + 0.15)) / 30; });
    if (this.fence.userData.r !== r) {
      this.fence.userData.r = r;
      const long = (2 * Math.PI * (r + 0.15)) / 30;
      for (const h of this.fence.children) { const a = h.userData.a as number; h.position.set(Math.cos(a) * (r + 0.15), 0, Math.sin(a) * (r + 0.15)); h.rotation.y = -a; if (!h.userData.post) h.scale.z = long; }
    }
    for (const s of this.shots) { s.t = Math.max(0, s.t - dt * 5); s.m.visible = s.t > 0; s.m.material.opacity = s.t; }
  }
  override event(f: Fx): boolean {
    if (f.k !== "do") return false;
    const F = this.k.fx, mine = f.id === this.k.me, near = 0.3 + this.k.near(f.x, f.y) * 0.5;
    if (f.what === "shout") { F.flash(f.x, f.y, this.k.content().sheep.main.shout, "#ffffff", 0.3); play("boo", mine ? 0.9 : near * 0.6); this.k.actor(f.id)?.hero.act("throw"); }
    if (f.what === "scared") play("wall", near, 1.6);
    if (f.what === "shot") {
      const s = this.shots.sort((a, b) => a.t - b.t)[0];
      s.t = 1; s.m.position.set(f.x + (Math.cos(f.a) * f.n) / 2, 1, f.y + (Math.sin(f.a) * f.n) / 2); s.m.rotation.y = -f.a; s.m.scale.set(f.n, 0.12, 0.3);
      F.burst(f.x + Math.cos(f.a), 1.1, f.y + Math.sin(f.a), 14, "#ffd08a", { a: f.a, cone: 0.7, speed: 12, up: 2, size: 0.22, life: 0.3 });
      F.burst(f.x, 1, f.y, 8, "#ffffff", { speed: 3, up: 4, size: 0.24, life: 0.8, gravity: 3 });
      F.shake(0.2 * near); play("shot", near + 0.3, 2.2);
      for (const [, o] of [...this.k.state().things].filter(([, t]) => t.kind === "sheep" && Math.hypot(t.x - f.x, t.y - f.y) < 0.8)) this.hop.add(o);
    }
    return true;
  }
  private hop = new Set<Thing>();
  override haunt(): [string, string] { return ["Boo!", "Scare a sheep"]; }
  override buttons(): [string, string] { return ["Boo!", "Dodge"]; }
  override how(): [string, string] { return ["Scare the sheep near you", "Dodge"]; }
  override ready(p: Player, b: 0 | 1): number { return b ? super.ready(p, 0) : 1 - p.meter / this.k.content().sheep.main.shoutPause; }
  override status(p?: Player): string {
    if (!p?.alive) return "";
    const s = this.k.state(), on = [...s.things.values()].filter((t) => t.kind === "sheep" && t.target === this.k.me);
    return on.some((t) => t.n === SCARED) ? "Get out of the way!" : s.timer > this.k.content().sheep.main.panicFrom && s.timer < this.k.content().sheep.main.panicFrom + 4 ? "The sheep are getting nervous…" : "";
  }
}
