import * as THREE from "three";
import { play } from "../../../../core/client/audio.ts";
import { BURNT, CHEWING, EMPTY, HOT, REACHING } from "../../rules/bitterbal.ts";
import type { Fx, Player, Thing } from "../../schema.ts";
import type { HeroPose } from "../hero.ts";
import { toyMat } from "../../../../core/client/toys.ts";
import { G, mat, paint, planks, put, roundFloor, shade, sign, sprite, still } from "../shapes.ts";
import { MODELS, model } from "../models.ts";
import { Stage, type Actor } from "../stage.ts";

const CRUST = "#a8622a";

/** A table in a bar, with everybody on top of it. */
export class BitterbalStage extends Stage {
  private table!: THREE.Group;

  build(): void {
    const m = this.k.mode(), root = this.root;
    this.table = roundFloor(m.floorColor, m.edgeColor, (g, s) => planks(g, s, m.floorColor, 11), 1);
    put(this.table, G.rim, mat(shade(m.edgeColor, 0.08)), 0, 0.02, 0, [1.01, 4, 1.01]);
    root.add(this.table);
    // A carpet far below, and what else stands in a bar.
    const bar = new THREE.Group();
    put(bar, G.plane, mat("#5c2830"), 0, -9, 0, 140, false);
    for (let i = 0; i < 12; i++) for (let k = 0; k < 10; k++) if ((i + k) % 2) put(bar, G.plane, mat("#6d323a"), (i - 6) * 6 + 3, -8.98, (k - 5) * 6, [4.2, 1, 4.2], false).rotation.y = Math.PI / 4;
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9 + 0.3, r = 17 + (i % 3) * 3, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (model(bar, "stool", "#a83a3a", x, -6.9, z, 2.3, i)) { if (i % 3 === 1) model(bar, "fryer", [], x, -4.62, z, 1.05, i * 2); continue; }
      put(bar, G.tube, mat("#8a5530"), x, -5.4, z, [2.3, 0.6, 2.3], false);
      put(bar, G.tube, mat("#a83a3a"), x, -5, z, [2.1, 0.4, 2.1], false);
      for (let l = 0; l < 4; l++) put(bar, G.tube, mat("#5f3a22"), x + Math.cos(l * 1.57 + 0.8) * 1.5, -7.2, z + Math.sin(l * 1.57 + 0.8) * 1.5, [0.2, 3.4, 0.2], false);
    }
    root.add(still(bar));
  }

  override thing(t: Thing): THREE.Object3D {
    const g = new THREE.Group(), last = t.a > 0, r = t.r;
    const toy = MODELS.get("bitterbal", CRUST)?.body, ball = new THREE.Group(), core = new THREE.MeshStandardMaterial({ color: toy ? "#ffffff" : CRUST, vertexColors: !!toy, roughness: 0.95, emissive: "#ff5a1f", emissiveIntensity: 0 });
    if (toy) {
      model(g, "plate", last ? ["#ffdf80", "#c98a1c"] : ["#fbf8f1", "#4f78c4"], 0, 0, 0, [r, 1, r]);
      put(ball, toy, core, 0, 0.94, 0, 1); model(ball, "pick", [], 0, 0.86, 0);
    } else {
      put(g, G.tube, mat(last ? "#e8c14f" : "#f3efe6", { rough: 0.3 }), 0, 0.12, 0, [r, 0.24, r]);
      put(g, G.tube, mat(last ? "#fff3cf" : "#ffffff", { rough: 0.3 }), 0, 0.25, 0, [r * 0.78, 0.04, r * 0.78]);
      // A dot of mustard
      put(g, G.half, mat("#e0b12e"), r * 0.5, 0.26, r * 0.3, [0.16, 0.1, 0.16]);
      put(ball, G.low, core, 0, 1, 0, 1).geometry = crumbs;
      put(ball, G.tube, mat("#e9d9b8"), 0, 2.4, 0, [0.04, 1.4, 0.04]);
      put(ball, G.box, mat("#e8413c"), 0.35, 2.85, 0, [0.66, 0.4, 0.04]);
      put(ball, G.box, mat("#ffffff"), 0.35, 2.72, 0, [0.67, 0.14, 0.05]);
    }
    const n = sprite(1.3); n.position.y = 2;
    const ring = new THREE.Mesh(G.flat, paint("#ffffff", 0.5));
    ring.position.y = 0.04;
    g.add(ball, n, ring);
    g.userData = { ball, core, n, ring, size: 0, free: () => core.dispose() };
    return g;
  }
  override moveThing(t: Thing, o: THREE.Object3D, dt: number): void {
    const { ball, core, n, ring } = o.userData as { ball: THREE.Group; core: THREE.MeshStandardMaterial; n: THREE.Sprite; ring: THREE.Mesh }, most = this.k.content().bitterbal.main.most;
    const want = t.n === EMPTY ? 0 : 0.3 + (t.v / most) * 0.42;
    o.userData.size += (want - o.userData.size) * Math.min(1, dt * 9);
    ball.visible = o.userData.size > 0.02;
    ball.position.y = MODELS.ready ? 0.19 : 0.26;
    const jump = 1 + Math.max(0, Math.sin(this.time * (3 + t.v))) * 0.05 * (t.v / most);
    ball.scale.set(o.userData.size / jump, o.userData.size * jump, o.userData.size / jump);
    core.emissiveIntensity = t.n === HOT ? 0.55 + Math.sin(this.time * 9) * 0.2 : Math.max(0, core.emissiveIntensity - dt * 1.5);
    if (t.a) core.color.set(core.vertexColors ? "#ffd27a" : "#d99a2b");
    n.visible = ball.visible;
    if (n.visible) {
      n.material = t.n === HOT ? sign("hot", "#ff8d6b") : sign(String(Math.round(t.v)), t.v > most * 0.65 ? "#ffd23e" : "#ffffff");
      n.scale.setScalar((t.n === HOT ? 1.1 : 1 + (t.v / most) * 0.5)); n.position.y = 1.4 + o.userData.size * 2;
    }
    const reach = t.r + this.k.content().bitterbal.main.reach + 0.45;
    ring.visible = t.n > 0; ring.scale.setScalar(reach);
    if (t.n === HOT && Math.random() < dt * 14) this.k.fx.burst(t.x, 1.1, t.y, 1, "#ffffff", { speed: 0.6, up: 2, size: 0.24, life: 0.8, gravity: -2 });
  }

  override player(a: Actor, p: Player, pose: HeroPose, dt: number): void {
    const own = a.own, F = this.k.fx;
    if (p.tag === REACHING) { pose.arms = "hold"; pose.lean = 0.45; }
    if (p.tag === CHEWING) {
      pose.size *= 1 + Math.sin(this.time * 20) * 0.035;
      if (!own.bite) { const toy = MODELS.get("bitterbal", CRUST)?.body; own.bite = put(a.hero.gear, toy ?? G.low, toy ? toyMat : mat(CRUST, { rough: 0.95 }), 0.42, 0.95, 0, 0.2); }
      if (Math.random() < dt * 5) F.burst(a.x + Math.cos(a.aim) * 0.4, 1, a.y + Math.sin(a.aim) * 0.4, 1, "#c9853f", { speed: 1.5, up: 1, size: 0.1, life: 0.4 });
      pose.arms = "hold";
    }
    if (own.bite) { own.bite.visible = p.tag === CHEWING; own.bite.scale.setScalar(0.1 + Math.min(1, p.meter / 3) * 0.14); }
    if (p.tag === BURNT) { pose.arms = "up"; pose.spin = Math.sin(this.time * 34) * 0.35; if (Math.random() < dt * 24) F.burst(a.x, 1.6, a.y, 1, Math.random() < 0.5 ? "#ffffff" : "#ff8d6b", { speed: 1, up: 3, size: 0.24, life: 0.6, gravity: -3 }); }
  }
  override update(dt: number): void { super.update(dt); const r = this.k.state().r; this.table.scale.set(r, 1, r); }

  override event(f: Fx): boolean {
    if (f.k !== "do") return false;
    const F = this.k.fx, near = f.id === this.k.me ? 1 : 0.25 + this.k.near(f.x, f.y) * 0.4;
    if (f.what === "serve" || f.what === "last") { play("chip", 0.5, f.what === "last" ? 2 : 1); F.burst(f.x, 0.5, f.y, 6, "#ffffff", { speed: 2, up: 3, size: 0.2, life: 0.5, gravity: -1 }); }
    if (f.what === "last") { play("win", 0.35); F.flash(f.x, f.y, 3, "#ffd23e", 0.6); }
    if (f.what === "reach") play("throw", near * 0.6);
    if (f.what === "eat") { play("break", near); F.burst(f.x, 0.8, f.y, 8 + f.n, "#c9853f", { speed: 5, up: 5, size: 0.2, life: 0.6 }); }
    if (f.what === "clash") { F.flash(f.x, f.y, 1.8, "#ff6b3e", 0.35); F.shake(0.25 * near); play("boom", near * 0.8, 0.6); }
    if (f.what === "burn") { play("smash", near); F.burst(f.x, 1, f.y, 12, "#ff8d3e", { speed: 5, up: 6, size: 0.24, life: 0.6 }); if (f.id === this.k.me) { F.shake(0.35); navigator.vibrate?.(90); } }
    return true;
  }
  override buttons(p: Player): [string, string] { return [p.tag === CHEWING ? "Chewing" : "Grab", "Shove"]; }
  override how(): [string, string] { return ["Grab it", "Shove others away"]; }
  override ready(p: Player, b: 0 | 1): number { return b ? super.ready(p, 0) : p.tag ? Math.max(0, 1 - p.meter / 3) * 0.99 : 1; }
  override score(p: Player): string { return String(Math.round(p.score)); }
  override status(p?: Player): string {
    if (!p) return "";
    const last = [...this.k.state().things.values()].some((t) => t.a > 0 && t.n);
    return p.tag === CHEWING ? "Chewing. The hotter it was, the longer it takes" : p.tag === BURNT ? "Ow, ow, ow!" : last ? "The last bitterbal, worth twice as much!" : "";
  }
}
/** A ball with a rough crust. */
const crumbs = (() => {
  const g = new THREE.IcosahedronGeometry(1, 3), p = g.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 1 + 0.07 * Math.sin(v.x * 17 + v.y * 5) * Math.cos(v.z * 19 - v.y * 13); p.setXYZ(i, v.x * k, v.y * k, v.z * k); }
  g.computeVertexNormals();
  return g;
})();
