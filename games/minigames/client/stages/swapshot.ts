import * as THREE from "three";
import { play } from "../../../../core/client/audio.ts";
import { solid } from "../../../../core/client/device.ts";
import { TILES } from "../../../../core/shared/hex.ts";
import { CRACKED, FALLING, inFloor, LONGEST, numberOf, targetOf } from "../../rules/swapshot.ts";
import type { Fx, Player, Thing } from "../../schema.ts";
import type { HeroPose } from "../hero.ts";
import { G, mat, paint, put, shade, sign, sprite, still } from "../shapes.ts";
import { sound } from "../sounds.ts";
import { Stage, type Actor } from "../stage.ts";

const WIDE = (2 / Math.sqrt(3)) * 0.965, PINK = "#ff5fc4";
/** Hexagons above the clouds, and toy guns that swap people. */
export class SwapShotStage extends Stage {
  override readonly fixed = true;
  private floor!: THREE.InstancedMesh;
  private at: number[] = [];
  /** How far each tile has fallen, for tiles that are not whole. */
  private down = new Map<number, number>();
  private dots: THREE.Mesh[] = [];
  private mark!: THREE.Mesh;
  private beams: { m: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; t: number }[] = [];
  private help!: THREE.Sprite;
  private beat = 0;

  build(): void {
    const m = this.k.mode(), root = this.root, r = this.k.state().r, o = new THREE.Object3D();
    this.at = TILES.map((_, i) => i).filter((i) => inFloor(i, r));
    const geo = new THREE.CylinderGeometry(WIDE, WIDE * 0.86, 0.7, 6);
    this.floor = new THREE.InstancedMesh(geo, solid({ color: "#ffffff", roughness: 0.55 }), this.at.length);
    this.floor.receiveShadow = true; this.floor.castShadow = true; this.floor.frustumCulled = false;
    this.floor.userData.free = () => { geo.dispose(); (this.floor.material as THREE.Material).dispose(); this.floor.dispose(); };
    this.at.forEach((i, k) => { const t = TILES[i]; o.position.set(t.x, -0.35, t.y); o.updateMatrix(); this.floor.setMatrixAt(k, o.matrix); this.floor.setColorAt(k, new THREE.Color(this.colorOf(i))); });
    root.add(this.floor);
    const sky = new THREE.Group(), cloud = mat(shade(m.skyColor, 0.16), { rough: 1 });
    for (let i = 0; i < 34; i++) { const x = Math.sin(i * 7.77) * 38, z = Math.cos(i * 4.1) * 30 - 6; for (let k = 0; k < 3; k++) put(sky, G.low, cloud, x + (k - 1) * 2.4, -15 - (i % 4) * 2, z + Math.sin(k + i) * 0.8, [2.6, 1.3, 2], false); }
    for (let i = 0; i < 70; i++) put(sky, G.low, mat(["#ffffff", "#ffd1ef", "#bfe4ff"][i % 3], { glow: 0.9 }), Math.sin(i * 12.9) * 40, -10 - (i % 5), Math.cos(i * 7.7) * 34 - 6, 0.06 + (i % 3) * 0.05, false);
    root.add(still(sky));
    for (let i = 0; i < 9; i++) { const d = new THREE.Mesh(G.spot, paint("#ffffff", 0.75)); d.scale.setScalar(0.1); root.add(d); this.dots.push(d); }
    this.mark = new THREE.Mesh(G.flat, paint(PINK, 0.95)); root.add(this.mark);
    this.help = sprite(2.3); this.help.material = sign("SHOOT!", "#ff7a6b"); this.help.visible = false; root.add(this.help);
  }
  private colorOf(i: number): string { const c = this.k.mode().floorColor; return shade(c, [0.02, -0.05, 0.07][(((TILES[i].ring + i) % 3) + 3) % 3]); }

  override player(a: Actor, p: Player, pose: HeroPose): void {
    const own = a.own;
    if (!own.gun) {
      const g = (own.gun = new THREE.Group()), c = this.k.color(a.id);
      put(g, G.tube, mat("#f4f7ff"), 0.25, 0, 0, [0.13, 0.62, 0.13]).rotation.z = Math.PI / 2; put(g, G.ball, mat(PINK, { glow: 0.7 }), 0.62, 0, 0, 0.19); put(g, G.tube, mat(c), 0.12, 0, 0, [0.2, 0.18, 0.2]).rotation.z = Math.PI / 2; put(g, G.box, mat("#2b3042"), 0.05, -0.2, 0, [0.12, 0.3, 0.1]);
      g.position.set(0.45, 0.82, 0.16); a.hero.gear.add(g);
    }
    own.kick = Math.max(0, (own.kick ?? 0) - pose.dt * 5);
    own.gun.position.x = 0.45 - own.kick * 0.25; own.gun.scale.setScalar(1 + own.kick * 0.35);
    pose.arms = "hold";
    if (p.tag === FALLING) {
      // First you hang there, running, and only then you really fall.
      const left = p.meter / LONGEST; pose.body = "fall"; pose.speed = 9; pose.spin = Math.sin(this.time * 34) * 0.22; pose.lean = Math.sin(this.time * 21) * 0.25;
      a.hero.obj.position.y = a.z + Math.sin(this.time * 26) * 0.05; if (left < 0.3) a.hero.obj.scale.setScalar(0.75 + left * 0.83); else a.hero.obj.scale.setScalar(1);
      if (Math.random() < pose.dt * 14) this.k.fx.burst(a.x, a.z + 1.4, a.y, 1, "#bfe4ff", { speed: 3, up: 5, size: 0.14 });
    } else a.hero.obj.scale.setScalar(1);
  }

  override update(dt: number): void {
    super.update(dt);
    const s = this.k.state(), o = new THREE.Object3D(), c = new THREE.Color(), broken = new Map<number, Thing>();
    for (const t of s.things.values()) if (t.kind === "tile") broken.set(numberOf(t), t);
    let changed = false;
    this.at.forEach((i, k) => {
      const t = broken.get(i), was = this.down.get(i);
      if (!t) { if (was === undefined) return; this.down.delete(i); o.position.set(TILES[i].x, -0.35, TILES[i].y); o.updateMatrix(); this.floor.setMatrixAt(k, o.matrix); this.floor.setColorAt(k, c.set(this.colorOf(i))); changed = true; return; }
      if (was !== undefined && was > 3) return;
      const d = (was ?? 0) + (t.a === CRACKED ? 0 : dt), hot = 0.5 + 0.5 * Math.sin(this.time * 22 + i); this.down.set(i, d); changed = true;
      const shake = t.a === CRACKED ? 0.07 : 0;
      o.position.set(TILES[i].x + (Math.random() - 0.5) * shake, d > 1.6 ? -60 : -0.35 - (t.a === CRACKED ? 0.06 + hot * 0.05 : 0) - d * d * 16, TILES[i].y + (Math.random() - 0.5) * shake);
      o.rotation.set(d * Math.sin(i) * 1.4, d * 0.6, d * Math.cos(i) * 1.4); o.updateMatrix(); this.floor.setMatrixAt(k, o.matrix); this.floor.setColorAt(k, c.set("#ff6b5a").lerp(new THREE.Color("#ffc06b"), hot));
    });
    if (changed) { this.floor.instanceMatrix.needsUpdate = true; if (this.floor.instanceColor) this.floor.instanceColor.needsUpdate = true; }

    // Where your own shot goes
    const self = s.players.get(this.k.me), a = this.k.actor(this.k.me), live = !!self?.alive && !!a && s.phase !== "lobby" && s.phase !== "results", W = this.k.content().swapshot.main;
    const hit = live ? targetOf(this.k.me, { x: a.x, y: a.y, aim: a.aim }, s.players, W.range, W.help, 0.5 * this.k.content().world.main.size) : undefined, q = hit && this.k.actor(hit[0]), ready = !!self && self.dashCd <= 0.05;
    this.mark.visible = !!q;
    if (q) { this.mark.position.set(q.x, 0.06, q.y); this.mark.scale.setScalar(1 + Math.sin(this.time * 9) * 0.08); (this.mark.material as THREE.MeshBasicMaterial).opacity = ready ? 0.95 : 0.3; }
    const far = q && a ? Math.hypot(q.x - a.x, q.y - a.y) - 0.9 : 4.5, way = q && a ? Math.atan2(q.y - a.y, q.x - a.x) : a?.aim ?? 0;
    this.dots.forEach((d, i) => { const at = 0.9 + i * 0.75 + ((this.time * 1.6) % 0.75); d.visible = live && at < far; if (a) d.position.set(a.x + Math.cos(way) * at, 0.07, a.y + Math.sin(way) * at); (d.material as THREE.MeshBasicMaterial).color.set(q ? PINK : "#ffffff"); (d.material as THREE.MeshBasicMaterial).opacity = ready ? 0.85 : 0.25; });
    const falling = live && self!.tag === FALLING;
    this.help.visible = falling;
    if (falling) { this.help.position.set(a!.x, 3.1, a!.y); this.help.scale.setScalar(2.2 + Math.sin(this.time * 24) * 0.3); this.beat -= dt; if (this.beat <= 0) { this.beat = 0.16; sound("tick", 0.8, 1 + (1 - self!.meter / LONGEST) * 0.8); } }
    this.beams = this.beams.filter((b) => { b.t += dt; b.m.material.opacity = 1 - b.t / 0.28; b.m.scale.x = b.m.scale.z = 0.13 * (1 - b.t / 0.28); if (b.t < 0.28) return true; b.m.removeFromParent(); b.m.material.dispose(); return false; });
  }
  private beam(x: number, y: number, a: number, far: number): void {
    const m = new THREE.Mesh(G.tube, paint(PINK, 1, true)); m.position.set(x + Math.cos(a) * far * 0.5, 0.85, y + Math.sin(a) * far * 0.5); m.rotation.set(0, -a, Math.PI / 2, "YXZ"); m.scale.set(0.13, far, 0.13);
    this.root.add(m); this.beams.push({ m, t: 0 });
  }
  override event(f: Fx): boolean {
    if (f.k !== "do") return false;
    const F = this.k.fx, mine = f.id === this.k.me, near = mine ? 1 : this.k.near(f.x, f.y) * 0.45;
    if (f.what === "shot") { this.beam(f.x, f.y, f.a, f.n); const a = this.k.actor(f.id); if (a) a.own.kick = 1; play("throw", near); sound("zip", near * 0.5, 1.5); }
    if (f.what === "swap") {
      const q = this.k.actor(f.id);
      sound("zip", Math.max(near, 0.5)); for (const [x, y] of [[f.x, f.y], ...(q ? [[q.x, q.y]] : [])]) { F.flash(x, y, 1.7, PINK, 0.3, 0.8); F.burst(x, 0.9, y, 12, "#ffd1ef", { speed: 6, up: 5, size: 0.2 }); }
      if (mine) { F.shake(f.n ? 0.55 : 0.3); navigator.vibrate?.(f.n ? 160 : 60); if (f.n) sound("haha", 0.9); }
    }
    if (f.what === "crack") play("chip", 0.22);
    if (f.what === "drop") { play("break", this.k.near(f.x, f.y) * 0.25); F.burst(f.x, -0.3, f.y, 5, "#ffc06b", { speed: 3, up: 2, size: 0.22 }); }
    if (f.what === "fall") { if (mine) { play("boo", 0.8); F.shake(0.25); navigator.vibrate?.(80); } else play("boo", near * 0.4); }
    return true;
  }
  override dispose(): void { for (const b of this.beams) b.m.material.dispose(); }
  override haunt(): [string, string] { return ["Crack", "Crack the tile below you"]; }
  override buttons(): [string, string] { return ["Swap", ""]; }
  override how(): [string, string] { return ["Swap places with whoever you aim at", ""]; }
  override ready(p: Player): number { const W = this.k.content().swapshot.main; return 1 - p.dashCd / (p.tag === FALLING ? W.pauseAir : W.pause); }
  override plate(p: Player): string { return p.tag === FALLING ? "!!!" : ""; }
  override status(p?: Player): string {
    if (!p?.alive || this.k.state().phase === "results") return "";
    if (p.tag === FALLING) return "You are falling! Shoot somebody, and they fall instead";
    return this.k.state().timer < 9 ? "Red tiles fall. Keep moving" : "";
  }
}
