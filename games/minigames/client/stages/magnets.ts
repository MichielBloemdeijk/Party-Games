import * as THREE from "three";
import { play } from "../../../../core/client/audio.ts";
import { PLUS } from "../../rules/magnets.ts";
import type { Fx, Player, Thing } from "../../schema.ts";
import type { HeroPose } from "../hero.ts";
import { G, mat, paint, put, roundFloor, shade, sign, sprite, still } from "../shapes.ts";
import { MODELS, model } from "../models.ts";
import { sound } from "../sounds.ts";
import { Stage, type Actor } from "../stage.ts";

const RED = "#ff4b4b", BLUE = "#3f8cff", side = (n: number) => (n === PLUS ? RED : BLUE);

/** A steel plate above a shredder that is always running. */
export class MagnetStage extends Stage {
  private floor!: THREE.Group;
  private rollers: THREE.Group[] = [];
  private lines: THREE.Mesh[] = [];
  private glow = [paint(RED, 0.7), paint(BLUE, 0.7)];

  build(): void {
    const m = this.k.mode(), root = this.root;
    this.floor = roundFloor(m.floorColor, m.edgeColor, (g, s) => {
      const n = 14, w = s / n;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        g.fillStyle = shade(m.floorColor, ((x + y) % 2) * 0.03 - 0.015); g.fillRect(x * w, y * w, w, w);
        g.fillStyle = shade(m.floorColor, -0.12);
        for (const [a, b] of [[0.12, 0.12], [0.88, 0.12], [0.12, 0.88], [0.88, 0.88]]) { g.beginPath(); g.arc((x + a) * w, (y + b) * w, 4, 0, 7); g.fill(); }
      }
      // Warning stripes along the edge
      g.save(); g.beginPath(); g.arc(s / 2, s / 2, s / 2, 0, 7); g.arc(s / 2, s / 2, s * 0.455, 0, 7, true); g.clip();
      for (let i = 0; i < 72; i++) { g.fillStyle = i % 2 ? "#f2c230" : "#2a2d36"; g.beginPath(); g.moveTo(s / 2, s / 2); g.arc(s / 2, s / 2, s * 0.75, (i / 72) * Math.PI * 2, ((i + 1) / 72) * Math.PI * 2); g.fill(); }
      g.restore();
    }, 0.7);
    root.add(this.floor);
    const n = this.k.mobile ? 9 : 13, gap = 4.6;
    for (let i = 0; i < n; i++) {
      const r = new THREE.Group();
      // All rollers are the same shape, so they share it.
      if (MODELS.ready) { for (let k = -4; !this.rollers.length && k < 4; k++) model(r, "roller", [], 0, k * 8 + 4, 0, 1, k); }
      else {
        put(r, G.tube, mat(i % 2 ? "#6b7386" : "#5b6376", { metal: 0.4, rough: 0.45 }), 0, 0, 0, [1.6, 64, 1.6], false);
        for (let k = 0; k < (this.k.mobile ? 60 : 110); k++) {
          const a = k * 2.4, y = -30 + (k * 60) / (this.k.mobile ? 60 : 110), c = put(r, G.cone, mat("#aab2c4", { metal: 0.5, rough: 0.35 }), Math.cos(a) * 1.9, y, Math.sin(a) * 1.9, [0.42, 1.1, 0.42], false);
          c.rotation.set(0, -a, -Math.PI / 2, "YXZ");
        }
      }
      const roller = this.rollers.length && MODELS.ready ? this.rollers[0].clone() : still(r), holder = new THREE.Group();
      holder.rotation.z = Math.PI / 2; holder.position.set(0, -6, (i - (n - 1) / 2) * gap);
      holder.add(roller); root.add(holder);
      this.rollers.push(roller);
    }
    for (let i = 0; i < 24; i++) { const l = new THREE.Mesh(G.box, paint("#ffffff", 0.5, true)); l.visible = false; root.add(l); this.lines.push(l); }
  }

  override thing(t: Thing): THREE.Object3D {
    const g = new THREE.Group(), toy = MODELS.get("coat")?.body, coat = new THREE.MeshStandardMaterial({ color: RED, roughness: 0.35, emissive: RED, emissiveIntensity: 0.25, vertexColors: !!toy });
    if (toy) { model(g, "core", [], 0, 0, 0, [t.r, 1, t.r]); put(g, toy, coat, 0, 0, 0, [t.r, 1, t.r]); }
    else {
      put(g, G.tube, mat("#3a4152"), 0, 0.15, 0, [t.r * 1.08, 0.3, t.r * 1.08]);
      put(g, G.tube, coat, 0, 0.75, 0, [t.r * 0.9, 1, t.r * 0.9]);
      put(g, G.tube, mat("#e6e9f0", { metal: 0.3, rough: 0.3 }), 0, 1.35, 0, [t.r * 0.94, 0.25, t.r * 0.94]);
      for (const y of [0.45, 0.75, 1.05]) put(g, G.ring, mat("#c9793c", { metal: 0.4, rough: 0.4 }), 0, y, 0, [t.r * 0.95, 0.9, t.r * 0.95]);
    }
    const s = sprite(1.8); s.position.y = 2.1;
    const ring = new THREE.Mesh(G.flat, paint("#ffffff", 0.5)); ring.position.y = 0.05;
    g.add(s, ring);
    g.userData = { coat, s, ring, free: () => coat.dispose() };
    return g;
  }
  private ticked = 0;
  override moveThing(t: Thing, o: THREE.Object3D): void {
    const { coat, s, ring } = o.userData as { coat: THREE.MeshStandardMaterial; s: THREE.Sprite; ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> };
    // It blinks before it flips.
    const warn = t.v < 1.3, blink = warn && Math.sin(this.time * 24) > 0, c = side(blink ? 3 - t.n : t.n);
    // Three ticks that go up, so that everybody can flip at the last moment.
    const n = warn && this.k.state().phase === "playing" ? Math.ceil(t.v / 0.43) : 0;
    if (n !== this.ticked) { this.ticked = n; if (n) sound("tick", 0.8, 1.5 - n * 0.2); }
    o.scale.setScalar(warn ? 1 + Math.sin(this.time * 40) * 0.035 : 1);
    coat.color.set(c); coat.emissive.set(c); coat.emissiveIntensity = warn ? 0.7 : 0.3;
    s.material = sign((t.n === PLUS) !== blink ? "+" : "−", c);
    s.scale.setScalar(warn ? 2.3 : 1.7);
    ring.material.color.set(c); ring.material.opacity = warn ? 0.9 : 0.35;
    ring.scale.setScalar(t.r + this.k.content().magnets.main.kickRange);
  }

  override player(a: Actor, p: Player, pose: HeroPose): void {
    const own = a.own;
    if (!own.mark) {
      own.mark = new THREE.Mesh(G.spot, this.glow[0]); this.root.add(own.mark);
      own.sign = sprite(1.15); this.root.add(own.sign);
      // A horseshoe on the head.
      const u = (own.u = new THREE.Group());
      if (MODELS.ready) { own.sides = [RED, BLUE].map((c) => model(u, "horseshoe", c)); u.rotation.y = Math.PI / 2; u.position.y = 1.86; }
      else {
        own.arc = put(u, new THREE.TorusGeometry(0.24, 0.09, 8, 14, Math.PI), mat(RED), 0, 0, 0);
        put(u, G.box, mat("#e6e9f0"), 0.24, -0.09, 0, 0.18); put(u, G.box, mat("#e6e9f0"), -0.24, -0.09, 0, 0.18);
        u.rotation.set(0, Math.PI / 2, Math.PI); u.position.set(0, 1.75, 0);
      }
      a.hero.gear.add(u);
    }
    own.mark.visible = own.sign.visible = true;
    const c = side(p.tag);
    if (own.sides) own.sides.forEach((o: THREE.Object3D, i: number) => { o.visible = (p.tag === PLUS) === !i; }); else own.arc.material = mat(c);
    own.mark.material = this.glow[p.tag === PLUS ? 0 : 1];
    own.mark.position.set(a.x, 0.04, a.y); own.mark.scale.setScalar(0.62 * pose.size);
    own.sign.material = sign(p.tag === PLUS ? "+" : "−", c);
    own.sign.position.set(a.x, 2.75 * pose.size, a.y);
    const push = Math.hypot(p.vx, p.vy);
    // Hair on end next to somebody who pulls.
    if (push > 9) pose.spin = Math.sin(this.time * 34) * 0.35;
    if (push > 5) { pose.lean = 0.4; pose.arms = "up"; }
  }
  override away(a: Actor): void { if (a.own.mark) a.own.mark.visible = a.own.sign.visible = false; }

  override update(dt: number): void {
    super.update(dt);
    const s = this.k.state(), all = [...s.players].filter(([, p]) => p.alive && p.inGame && p.shield <= 0).map(([id, p]) => ({ p, a: this.k.actor(id) })).filter((x) => x.a);
    this.floor.scale.set(s.r, 1, s.r);
    this.rollers.forEach((r, i) => { r.rotation.y += dt * (i % 2 ? 1.6 : -1.6); });
    // Lines between people who pull at each other.
    let n = 0;
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length && n < this.lines.length; j++) {
      const p = all[i].a!, q = all[j].a!, d = Math.hypot(p.x - q.x, p.y - q.y);
      if (all[i].p.tag === all[j].p.tag || d > 4 || d < 0.6 || s.phase !== "playing") continue;
      const l = this.lines[n++] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
      l.visible = true; l.position.set((p.x + q.x) / 2, 0.8, (p.y + q.y) / 2); l.rotation.y = -Math.atan2(q.y - p.y, q.x - p.x);
      const w = 0.05 + 0.12 * (1 - d / 4) * (0.7 + 0.3 * Math.sin(this.time * 40 + i));
      l.scale.set(d, w, w); l.material.color.set("#ffe9a8"); l.material.opacity = 0.85 * (1 - d / 4.4);
    }
    for (; n < this.lines.length; n++) this.lines[n].visible = false;
  }
  override event(f: Fx): boolean {
    const F = this.k.fx;
    if (f.k === "out") {
      const c = this.k.color(f.id), near = f.id === this.k.me ? 1 : 0.6;
      sound("whistle", near * 0.8, 1.6);
      setTimeout(() => { F.burst(f.x + Math.cos(f.a) * 1.6, -2.5, f.y + Math.sin(f.a) * 1.6, 34, c, { speed: 8, up: 13, size: 0.24, life: 1.1 }); play("chip", near, 2); play("break", near); }, 550);
      return false;
    }
    if (f.k !== "do") return false;
    const mine = f.id === this.k.me;
    if (f.what === "flip") { F.flash(f.x, f.y, 0.9, side(f.n), 0.22); play("wall", mine ? 0.8 : this.k.near(f.x, f.y) * 0.25, 1.5); }
    if (f.what === "core") { F.flash(0, 0, 3.4, side(f.n), 0.35); play("dash", 0.8, 2); F.shake(0.12); }
    return true;
  }
  override buttons(p: Player): [string, string] { return [p.tag === PLUS ? "Flip to −" : "Flip to +", ""]; }
  override how(): [string, string] { return ["Flip between + and −", ""]; }
  override ready(p: Player): number { return 1 - p.meter / Math.max(0.05, this.k.content().magnets.main.flipPause); }
  override status(p?: Player): string { return p?.alive && this.k.state().timer < 7 ? "The same pushes, different pulls" : this.ticked ? "The middle flips!" : ""; }
  override dispose(): void { for (const g of this.glow) g.dispose(); }
}
