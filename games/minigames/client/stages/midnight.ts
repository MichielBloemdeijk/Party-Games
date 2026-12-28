import * as THREE from "three";
import { play } from "../../../../core/client/audio.ts";
import { COUNTING, FLYING, path } from "../../rules/midnight.ts";
import type { Fx, Player, Thing } from "../../schema.ts";
import type { HeroPose } from "../hero.ts";
import { G, mat, paint, put, roundFloor, shade, sign, sprite, still } from "../shapes.ts";
import { Circle, model } from "../models.ts";
import { Stage, type Actor } from "../stage.ts";

const BRIGHT = ["#ffd23e", "#ff6b6b", "#80ed99", "#5fb8ff", "#ff9ff3"];
/** A square in the snow, a minute before the new year. The lines on the ground show where every rocket is going to fly. */
export class MidnightStage extends Stage {
  private floor!: THREE.Group;
  private wall!: THREE.Group;
  private posts = new Circle("snowpost", 36);
  private lines: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  private hand!: THREE.Group;
  private digits!: THREE.Sprite;
  private last = 0;
  private sky = 0;

  build(): void {
    const m = this.k.mode(), root = this.root;
    this.floor = roundFloor(m.floorColor, m.edgeColor, (g, s) => {
      for (let i = 0; i < 260; i++) { g.fillStyle = i % 3 ? shade(m.floorColor, -0.045) : "#ffffff"; g.globalAlpha = 0.55; g.beginPath(); g.ellipse((Math.sin(i * 12.9) * 0.5 + 0.5) * s, (Math.sin(i * 78.2) * 0.5 + 0.5) * s, 24 + (i % 30), 12 + (i % 15), i, 0, 7); g.fill(); }
      g.globalAlpha = 0.35; g.fillStyle = "#9db0cc";
      for (let i = 0; i < 160; i++) { const a = i * 0.21, d = s * (0.1 + (i % 40) * 0.009); g.beginPath(); g.ellipse(s / 2 + Math.cos(a) * d, s / 2 + Math.sin(a) * d, 5, 9, a, 0, 7); g.fill(); }
      g.globalAlpha = 1;
    }, 1.4);
    root.add(this.floor);
    // A fence of rope, off which rockets bounce.
    const w = (this.wall = new THREE.Group());
    if (!this.posts.build(root)) for (let i = 0; i < 36; i++) { const a = (i / 36) * Math.PI * 2, x = Math.cos(a) * 1.05, z = Math.sin(a) * 1.05; put(w, G.tube, mat("#7a4a33"), x, 0.06, z, [0.013, 0.13, 0.013]); put(w, G.ball, mat("#ffffff"), x, 0.13, z, [0.017, 0.014, 0.017], false); }
    for (const y of [0.05, 0.1]) put(w, G.rim, mat("#d9483f"), 0, y, 0, [1.05, 0.25, 1.05], false);
    root.add(still(w));
    // Houses around the square, and a tower with a clock.
    const town = new THREE.Group();
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2, d = 19 + (i % 2) * 2, x = Math.cos(a) * d, z = Math.sin(a) * d, h = z > 6 ? 1 : 2.6 + (i % 4), c = ["#6b4a5c", "#4c5d86", "#7d5a48", "#486a6a"][i % 4], house = new THREE.Group();
      house.position.set(x, z > 6 ? -3 : -1, z); house.rotation.y = -a - Math.PI / 2;
      // Low ones stand deeper in the snow.
      if (model(house, "snowhouse", [c, i % 3 ? "#ffd98a" : "#39405c"], 0, h - 4, 0)) { town.add(house); continue; }
      put(house, G.box, mat(c), 0, h / 2, 0, [3.8, h, 3]); const roof = put(house, G.cone, mat("#e8eef6"), 0, h + 0.9, 0, [3, 1.9, 2.5]); roof.rotation.y = Math.PI / 4;
      for (const wx of [-1, 0, 1]) put(house, G.box, mat((i + wx) % 3 ? "#ffd98a" : "#39405c", { glow: (i + wx) % 3 ? 0.9 : 0 }), wx * 1.1, h * 0.6, 1.52, [0.55, 0.7, 0.05], false);
      town.add(house);
    }
    put(town, G.box, mat("#8d7a6a"), 0, 3, -17, [3.6, 9, 3]); put(town, G.cone, mat("#e8eef6"), 0, 8.7, -17, [2.8, 3, 2.8]); const face = put(town, G.tube, mat("#fff6df", { glow: 0.7 }), 0, 5.4, -15.4, [1.5, 0.15, 1.5], false); face.rotation.x = Math.PI / 2;
    root.add(still(town));
    this.hand = new THREE.Group(); put(this.hand, G.box, mat("#20253f"), 0, 0.55, 0, [0.14, 1.2, 0.08], false); this.hand.position.set(0, 5.4, -15.25); root.add(this.hand);
    this.digits = sprite(3.4); this.digits.position.set(0, 0.1, 0); this.digits.visible = false; root.add(this.digits);
    for (let i = 0; i < 110; i++) { const l = new THREE.Mesh(G.plane, paint("#ffffff", 0.6)); l.visible = false; l.renderOrder = 1; root.add(l); this.lines.push(l); }
  }

  override thing(t: Thing): THREE.Object3D {
    const g = new THREE.Group(), c = t.owner ? this.k.color(t.owner) : "#f4f7ff", body = new THREE.Group(), stand = new THREE.Group();
    if (model(stand, "stand")) {
      model(body, "firework", c); body.scale.setScalar(1.35); body.position.y = 0.93;
      g.add(stand, body); g.userData = { body, stand };
      return g;
    }
    for (const s of [-1, 1]) { const leg = put(stand, G.tube, mat("#6b4a35"), 0, 0.35, s * 0.2, [0.05, 0.8, 0.05]); leg.rotation.x = s * 0.35; }
    put(stand, G.disc, mat("#c9d5e6"), 0, 0.03, 0, [0.5, 0.06, 0.5]);
    // The rocket lies on its stand, with the point in the direction of +x.
    const tube = put(body, G.tube, mat(c), 0, 0, 0, [0.2, 0.85, 0.2]); tube.rotation.z = Math.PI / 2;
    for (const x of [-0.22, 0.18]) { const b = put(body, G.tube, mat("#ffffff"), x, 0, 0, [0.207, 0.12, 0.207]); b.rotation.z = Math.PI / 2; }
    const tip = put(body, G.cone, mat("#e8322c"), 0.65, 0, 0, [0.28, 0.45, 0.28]); tip.rotation.z = -Math.PI / 2;
    for (let i = 0; i < 3; i++) { const f = put(body, G.box, mat("#e8322c"), -0.42, Math.cos(i * 2.09) * 0.22, Math.sin(i * 2.09) * 0.22, [0.3, 0.3, 0.04]); f.rotation.x = i * 2.09; }
    body.scale.setScalar(1.35); body.position.y = 0.8;
    g.add(still(stand), still(body)); g.userData = { body, stand };
    return g;
  }
  override moveThing(t: Thing, o: THREE.Object3D, dt: number): void {
    const { body, stand } = o.userData as { body: THREE.Group; stand: THREE.Group }, s = this.k.state();
    stand.visible = !t.n;
    // The picture runs a little behind, so a flying rocket turns at once.
    body.rotation.set(t.n ? this.time * 12 : 0, -t.a, !t.n && s.beat === COUNTING && s.clock < 1 ? Math.sin(this.time * 60) * 0.06 : 0, "YXZ");
    if (t.n) {
      this.k.fx.burst(o.position.x - Math.cos(t.a) * 0.8, 0.8, o.position.z - Math.sin(t.a) * 0.8, 3, BRIGHT[Math.floor(Math.random() * 5)], { speed: 2, up: 1.5, size: 0.2, life: 0.5 });
    } else if (s.beat === COUNTING && s.clock < 1.4 && Math.random() < dt * 20) this.k.fx.burst(t.x - Math.cos(t.a) * 0.75, 0.8, t.y - Math.sin(t.a) * 0.75, 1, "#ffd23e", { speed: 1.5, up: 1.5, size: 0.12, life: 0.4 });
  }

  override player(_a: Actor, p: Player, pose: HeroPose): void { if (p.hold) pose.arms = "hold"; }
  override update(dt: number): void {
    super.update(dt);
    const s = this.k.state(), on = s.phase === "playing" || s.phase === "countdown", me = s.players.get(this.k.me);
    this.floor.scale.set(s.r * 1.06, 1, s.r * 1.06); this.wall.scale.set(s.r, 8, s.r); this.posts.spread(s.r * 1.05);
    this.hand.rotation.z = s.beat === COUNTING ? s.clock * 0.12 : 0;
    let n = 0;
    if (on && s.beat === COUNTING) for (const t of s.things.values()) {
      if (t.kind !== "rocket") continue;
      const l = path(t, s.r), mine = t.owner === this.k.me && !!me?.alive, c = t.owner ? this.k.color(t.owner) : "#5d6a86", soon = s.clock < 2 ? 0.25 + 0.2 * Math.sin(this.time * 18) : 0;
      for (let i = 0; i + 3 < l.length && n < this.lines.length; i += 2) {
        const m = this.lines[n++], dx = l[i + 2] - l[i], dy = l[i + 3] - l[i + 1], d = Math.hypot(dx, dy);
        m.visible = true; m.position.set((l[i] + l[i + 2]) / 2, 0.03 + n * 0.0004, (l[i + 1] + l[i + 3]) / 2); m.rotation.y = -Math.atan2(dy, dx);
        // Yours does nothing to you, so it is only a thin line.
        m.scale.set(d, 1, mine ? 0.12 : 0.85); m.material.color.set(c); m.material.opacity = mine ? 0.9 : Math.max(0.2, (0.5 - i * 0.045) + soon);
      }
    }
    for (; n < this.lines.length; n++) this.lines[n].visible = false;
    const left = Math.ceil(s.clock), show = on && s.beat === COUNTING && s.phase === "playing" && left <= 5 && left > 0;
    this.digits.visible = show;
    if (show) {
      this.digits.material = sign(String(left), left <= 2 ? "#ff6b5e" : "#ffd25e"); this.digits.scale.setScalar(1.7 + (s.clock % 1) * 1.1);
      if (left !== this.last) play("wall", 0.35 + (5 - left) * 0.1, 0.8);
    }
    this.last = left;
    // Somewhere else, other people are celebrating too.
    if ((this.sky -= dt) < 0) { this.sky = 0.8 + Math.random() * 1.6; const a = Math.PI * (1.15 + Math.random() * 0.7), c = BRIGHT[Math.floor(Math.random() * 5)]; this.k.fx.burst(Math.cos(a) * 17, 7 + Math.random() * 4, Math.sin(a) * 15, 16, c, { speed: 5, up: 3, size: 0.22, life: 1.1, gravity: 3 }); }
  }
  override event(f: Fx): boolean {
    const F = this.k.fx;
    if (f.k === "out") { play("boom", f.id === this.k.me ? 0.9 : 0.5); for (const c of BRIGHT) F.burst(f.x, 1, f.y, 7, c, { speed: 7, up: 9, size: 0.22, life: 1 }); if (f.id === this.k.me) F.shake(0.7); return false; }
    if (f.k !== "do") return false;
    if (f.what === "midnight") { play("throw", 1, 2); play("dash", 0.9, 2); F.shake(0.25); }
    if (f.what === "bounce") { play("wall", 0.4, 0.6); F.burst(f.x, 0.8, f.y, 7, "#ffffff", { speed: 4, up: 3, size: 0.18 }); }
    if (f.what === "bang") { play("boom", 0.35, 1); for (const c of BRIGHT.slice(0, 3)) F.burst(f.x, 1.2, f.y, 9, c, { speed: 6, up: 7, size: 0.22, life: 1 }); }
    if (f.what === "nudge") { play("boo", 0.5, 1.5); F.flash(f.x, f.y, 1.1, "#cfe0ff", 0.3); F.burst(f.x, 1, f.y, 10, "#cfe0ff", { speed: 4, up: 4, size: 0.18 }); }
    if (f.what === "plant") play("chip", 0.5, 0.7);
    return true;
  }
  override haunt(): [string, string] { return ["Nudge", "Turn a rocket at somebody"]; }
  override buttons(): [string, string] { return ["Turn", ""]; }
  override how(): [string, string] { return ["Keep it pressed next to a rocket to turn it away from you", ""]; }
  override ready(p: Player): number { const s = this.k.state(), r = this.k.content().midnight.main.reach; return s.beat === FLYING ? 0.3 : p.hold || [...s.things.values()].some((t) => t.kind === "rocket" && Math.hypot(t.x - p.x, t.y - p.y) < r) ? 1 : 0.35; }
  override status(p?: Player): string {
    const s = this.k.state();
    if (!p?.alive || s.phase !== "playing") return "";
    return s.beat === FLYING ? "Happy new year!" : s.timer < 6 ? "Your own rocket can't hurt you" : `Midnight in ${Math.ceil(s.clock)}`;
  }
}
