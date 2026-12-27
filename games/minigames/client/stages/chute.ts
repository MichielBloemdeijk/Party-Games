import * as THREE from "three";
import { play } from "../../../../core/client/audio.ts";
import { CLOUDS, CRASHED, FALLING, FAST, HOLDING, kindOf, LANDED, OPEN, WAITING } from "../../rules/chute.ts";
import type { Fx, Player } from "../../schema.ts";
import type { HeroPose } from "../hero.ts";
import { G, mat, paint, put, shade, sign, sprite, still } from "../shapes.ts";
import { model } from "../models.ts";
import { sound } from "../sounds.ts";
import { Stage, type Actor, type Place, type Shot } from "../stage.ts";

/** Out of a plane, seen from the side. */
export class ChuteStage extends Stage {
  private plane!: THREE.Group;
  private marks: THREE.Sprite[] = [];
  private late!: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private fog!: THREE.Group;
  private wind = 0;
  private eye = { x: 0, z: 0 };
  private beep = 0;
  /** How high everybody opened in this jump, for whoever dared most. */
  private opened = new Map<string, number>();
  private jump = -1;
  private best = "";

  build(): void {
    const m = this.k.mode(), root = this.root, C = this.k.content().chute.main, land = new THREE.Group();
    put(land, G.plane, mat(m.floorColor), 0, 0, -300, [1400, 1, 660], false);
    for (let i = 0; i < 14; i++) put(land, G.plane, mat(shade(m.floorColor, i % 2 ? 0.05 : -0.05)), (i - 7) * 15, 0.01, -45 - (i % 3) * 12, [13, 1, 40], false);
    for (let i = 0; i < 50; i++) { const x = Math.sin(i * 12.98) * 75, z = -7 - (i % 11) * 7; if (model(land, "tree", [], x, 0, z, 1.3 + (i % 4) * 0.12, i)) continue; put(land, G.tube, mat("#7a5638"), x, 0.8, z, [0.25, 1.6, 0.25], false); put(land, G.low, mat(i % 2 ? "#4f9150" : "#5ba355"), x, 2.6, z, [1.5, 1.8, 1.5]); }
    for (let i = 0; i < 9; i++) { const x = (i - 4) * 11 + 4, z = -12 - (i % 3) * 6, c = ["#f4e3c8", "#e8b9a0", "#cfe0ee"][i % 3]; if (model(land, "cottage", c, x, 0, z, 1.1, Math.sin(i * 5) * 0.4)) continue; put(land, G.box, mat(c), x, 1.3, z, [3.4, 2.6, 3]); const roof = put(land, G.cone, mat("#c0503f"), x, 3.4, z, [2.9, 1.7, 2.9]); roof.rotation.y = Math.PI / 4; }
    root.add(still(land));
    // Where you want to land
    for (const [r, c] of [[1, "#ffffff"], [0.78, "#e8413c"], [0.54, "#ffffff"], [0.3, "#e8413c"]] as const) { const o = put(root, G.spot, mat(c), 0, 0.03 + (1 - r) * 0.02, 0, 1, false); o.scale.set(r * (this.k.state().r + 2), 1, r * 4); }
    const sky = new THREE.Group(), white = mat("#ffffff", { rough: 1 });
    for (let i = 0; i < 34; i++) { const x = Math.sin(i * 7.77) * 34, y = 22 + ((i * 37) % 100) * (C.high / 100), z = -14 - (i % 5) * 7; for (let k = 0; k < 4; k++) put(sky, G.low, white, x + (k - 1.5) * 1.9, y + Math.sin(k * 2 + i) * 0.5, z, [1.9, 1.15, 1.4], false); }
    root.add(still(sky));
    // You still see people a little, but not the ground.
    this.fog = new THREE.Group();
    const veil = mat("#ffffff", { rough: 1, clear: 0.92 });
    for (let i = 0; i < 60; i++) put(this.fog, G.ball, veil, ((i % 12) - 5.5) * 3.8, 5 + Math.floor(i / 12) * 6.5 + Math.sin(i * 3) * 1.5, 2.2 + Math.sin(i * 1.7) * 0.6, [3.6, 4.4, 1], false);
    root.add(this.fog);
    const p = (this.plane = new THREE.Group()), body = new THREE.Group(), w = this.k.state().r + 3;
    if (!model(body, "aeroplane", [], 0, 0, 0, [w, 1, 1])) {
      put(body, G.ball, mat("#f4f7ff"), 0, 1.6, -3.6, [w + 2, 1.7, 1.9]); put(body, G.box, mat("#e8413c"), 0, 1.5, -1.75, [w * 1.75, 0.35, 0.1], false);
      for (let i = 0; i < 9; i++) put(body, G.tube, mat("#7fc8ff", { rough: 0.2 }), (i - 4) * w * 0.19, 2.15, -1.95, [0.32, 0.1, 0.32], false).rotation.x = Math.PI / 2;
      put(body, G.box, mat("#aeb9cc"), 0, -0.12, 0, [w * 2, 0.24, 1.8]); put(body, G.box, mat("#f2c230"), 0, 0.01, 0.85, [w * 2, 0.04, 0.12], false);
      put(body, G.box, mat("#e8413c"), -w - 0.6, 3.6, -3.6, [2, 3, 0.25]);
      still(body);
    }
    p.add(body);
    p.userData.prop = put(p, G.box, mat("#2a2e3a"), w + 2.2, 1.6, -3.6, [0.1, 3.6, 0.3], false);
    p.position.y = C.high; root.add(p);
    this.late = new THREE.Mesh(G.box, paint("#ff4b3e", 0.6)); this.late.scale.set(200, 0.12, 0.05); this.late.position.set(0, C.brakeRoom * 0.75, -0.8); root.add(this.late);
    for (let z = 10; z < C.high; z += 10) { const s = sprite(1.9); s.material = sign(String(z), z <= 20 ? "#ffb0a0" : "#ffffff"); s.position.set(0, z, -1); root.add(s); this.marks.push(s); }
  }

  override player(a: Actor, p: Player, pose: HeroPose, dt: number): void {
    const own = a.own;
    if (!own.chute) {
      const c = (own.chute = new THREE.Group()), color = this.k.color(a.id);
      if (model(c, "canopy", color)) { own.pack = model(a.hero.gear, "pack", color, -0.38, 0.95, 0); c.traverse((o) => { o.receiveShadow = false; }); }
      else {
        for (let i = 0; i < 8; i++) { const g = new THREE.Mesh(new THREE.SphereGeometry(1, 4, 8, (i / 8) * Math.PI * 2, Math.PI / 4, 0, Math.PI * 0.42), mat(i % 2 ? "#ffffff" : color, { side: THREE.DoubleSide })); g.scale.set(1.65, 1.2, 1.65); g.position.y = 2.6; g.castShadow = true; g.userData.free = () => g.geometry.dispose(); c.add(g); }
        for (let i = 0; i < 6; i++) { const q = (i / 6) * Math.PI * 2, l = put(c, G.tube, mat("#f4f7ff"), Math.cos(q) * 0.8, 2.05, Math.sin(q) * 0.8, [0.02, 2.2, 0.02], false); l.rotation.set(Math.sin(q) * 0.62, 0, -Math.cos(q) * 0.62); }
        own.pack = put(a.hero.gear, G.box, mat(color), -0.36, 0.95, 0, [0.28, 0.5, 0.42]);
      }
      this.root.add(c); own.grown = 0;
    }
    const open = p.tag === OPEN || (p.tag === LANDED && a.z > 0.5);
    own.grown += ((open ? 1 : 0) - own.grown) * Math.min(1, dt * (open ? 9 : 12));
    own.chute.visible = own.grown > 0.03; own.pack.visible = !open;
    own.chute.position.set(a.x, a.z + 0.4, a.y); own.chute.scale.set(0.3 + own.grown * 0.7, own.grown * (1 + Math.sin(own.grown * 6) * 0.15), 0.3 + own.grown * 0.7); own.chute.rotation.z = -p.mx * 0.05 + Math.sin(this.time * 2 + a.x) * 0.06;
    pose.speed = 0;
    // Everybody looks at the camera a little.
    pose.aim = -Math.PI / 2 + Math.PI + (p.mx > 1 ? -0.7 : p.mx < -1 ? 0.7 : 0);
    if (p.tag === FALLING) { pose.body = "fall"; pose.lean = 0.9; pose.spin = Math.sin(this.time * 5 + a.x * 3) * 0.2; }
    if (p.tag === HOLDING) { pose.arms = "hold"; pose.lean = 0.35; const q = this.k.actor(p.hold); if (q) pose.aim = q.x > a.x ? 0 : Math.PI; if (Math.random() < dt * 10) this.k.fx.burst(a.x, a.z + 1, 0.5, 1, "#ffe27a", { speed: 2, up: 3, size: 0.16 }); }
    if (open) { pose.body = "fall"; pose.lean = 0; pose.arms = undefined; }
    // Head first in the grass, with kicking legs.
    const stuck = p.tag === CRASHED && a.z < 0.1;
    a.hero.obj.rotation.z = stuck ? Math.PI : 0;
    if (stuck) { pose.body = "stand"; pose.speed = Math.sin(this.time * 1.7 + a.x) > 0 ? 7 : 0; pose.lean = 0; pose.arms = "up"; a.hero.obj.position.y = 1.15 * pose.size; }
    if (p.tag === LANDED && a.z < 0.1 && this.k.state().phase === "playing") pose.body = "cheer";
  }
  override away(a: Actor): void { if (a.own.chute) a.own.chute.visible = false; }

  override update(dt: number): void {
    super.update(dt);
    const s = this.k.state(), C = this.k.content().chute.main, self = s.players.get(this.k.me), a = this.k.actor(this.k.me), away = s.phase === "playing" ? Math.max(0, s.clock - C.wait) : 0;
    this.plane.position.set(away * away * 14, C.high + away * 2 + Math.sin(this.time * 1.5) * (away ? 0.1 : 0), 0); this.plane.visible = away < 3.5;
    this.plane.userData.prop.rotation.x += dt * 30;
    if (s.beat !== this.jump) { this.jump = s.beat; this.opened.clear(); this.best = ""; }
    // The closer the ground, the faster it beeps. In the clouds that is all you have.
    if (self && s.phase === "playing" && (self.tag === FALLING || self.tag === HOLDING) && self.z < C.high * 0.62) {
      const far = Math.max(0, self.z - C.brakeRoom) / (C.high * 0.62);
      if ((this.beep -= dt) <= 0) { this.beep = 0.07 + far * 0.85; sound("tick", 0.45 + (1 - far) * 0.5, 0.8 + (1 - far) * 0.7); }
    } else this.beep = 0;
    const cloudy = kindOf(s.beat) === CLOUDS;
    this.fog.visible = cloudy;
    this.late.visible = !cloudy;
    const x = this.eye.x + (innerWidth > innerHeight ? -7.5 : -4.2);
    for (const m of this.marks) { m.visible = !cloudy; m.position.x = x; }
    if (a && self && (self.tag === FALLING || self.tag === HOLDING)) {
      for (let i = 0; i < 2; i++) if (Math.random() < dt * 50) this.k.fx.burst(a.x + (Math.random() - 0.5) * 16, a.z - 7, -1 + Math.random() * 3, 1, "#ffffff", { speed: 0, up: 9, size: 0.09, life: 0.8, gravity: 0 });
      this.wind -= dt; if (this.wind < 0) { this.wind = 0.5; play("dash", 0.12 + 0.2 * (1 - a.z / C.high), 0.6); }
    }
  }
  private slip = 0;
  /** Whoever opened early gets to watch those who still fall. */
  private lowest(self?: Player): { x: number; z: number } | undefined {
    // At the very end everybody looks at the winner.
    if (this.k.state().phase === "results") return [...this.k.state().players.values()].find((p) => p.place === 1 && p.alive);
    if (self?.alive && (self.tag !== OPEN || self.z < 22)) return undefined;
    return [...this.k.state().players.values()].filter((p) => p.alive && p.inGame && (p.tag === FALLING || p.tag === HOLDING)).sort((a, b) => a.z - b.z)[0];
  }
  override camera(at: Place, self: Player | undefined, overview: boolean): Shot {
    const C = this.k.content().chute.main, up = innerHeight > innerWidth, d = overview ? 24 : up ? 23 : 15.5, down = overview ? undefined : this.lowest(self), x = overview || !self ? 0 : (down ?? at).x, z = overview || !self ? C.high : Math.max(down ? down.z : self.alive ? at.z : 6, up ? 3 : 3.4);
    this.eye.x += (x - this.eye.x) * 0.12;
    // Straight along with your own fall, and smoothly to somebody else.
    const far = z - this.eye.z; this.eye.z = down || Math.abs(this.slip) > 0.5 ? this.eye.z + far * 0.2 : z; this.slip = z - this.eye.z;
    // Look down, because that is where the danger is.
    const low = overview ? 0 : up ? -3 : -1.4;
    return { from: [this.eye.x, this.eye.z + 3.4, d], to: [this.eye.x, Math.max(this.eye.z + low, up ? 2.5 : 1.6), 0] };
  }
  override event(f: Fx): boolean {
    if (f.k !== "do") return false;
    const F = this.k.fx, mine = f.id === this.k.me, near = mine ? 1 : 0.35;
    if (f.what === "jump") { play("throw", 0.8, 2); if (kindOf(this.k.state().beat) === FAST) play("dash", 0.7, 2); }
    if (f.what === "open") {
      this.opened.set(f.id, f.y); play("dash", near, 1.4); play("wall", near * 0.7, 1); if (mine) F.shake(0.35); }
    if (f.what === "grab") play("chip", near + 0.2, 1.4);
    if (f.what === "stuck") { play("boo", near, 1); if (mine) F.shake(0.25); }
    if (f.what === "land") { play("chip", near); F.burst(f.x, 0.2, 0, 8, "#dff5d0", { speed: 3, up: 2, size: 0.2 }); }
    if (f.what === "land" || f.what === "crash") {
      if (f.what === "crash") this.opened.delete(f.id);
      const low = [...this.opened].sort((a, b) => a[1] - b[1])[0], who = low && this.k.state().players.get(low[0]);
      this.best = who ? `${low[0] === this.k.me ? "You" : who.name} opened last, at ${Math.round(low[1])} m` : "";
    }
    if (f.what === "crash") { sound("plop", near + 0.3); play("smash", near + 0.2, 2); play("boom", near * 0.7); F.burst(f.x, 0.3, 0, 26, "#8a5f3c", { speed: 6, up: 8, size: 0.3, life: 0.9 }); F.burst(f.x, 0.3, 0, 12, this.k.color(f.id), { speed: 5, up: 7, size: 0.2, life: 0.9 }); if (mine) { F.shake(0.9); navigator.vibrate?.(200); } }
    return true;
  }
  override buttons(p: Player): [string, string] { return p.tag >= OPEN ? ["", ""] : [p.tag === HOLDING ? "Let go" : "Open", "Grab"]; }
  override how(): [string, string] { return ["Open your parachute", "Keep it pressed to hold somebody"]; }
  override ready(p: Player, b: 0 | 1): number { return b ? 1 - p.dashCd / Math.max(0.1, this.k.content().chute.main.grabPause) : p.tag === WAITING ? 0.5 : 1; }
  override score(p: Player): string { return String(Math.round(p.score)); }
  override status(p?: Player): string {
    if (!p) return "";
    const s = this.k.state();
    if (p.tag === WAITING) return `Jump ${s.beat + 1} of ${this.k.content().chute.main.jumps}. ` + (s.beat === this.k.content().chute.main.jumps - 1 ? "This one counts double! " : "") + (kindOf(s.beat) === CLOUDS ? "Clouds: you can't see the ground" : kindOf(s.beat) === FAST ? "This time you fall faster" : "");
    if (p.tag === FALLING || p.tag === HOLDING) { const by = [...s.players.values()].find((q) => q.tag === HOLDING && q.hold === this.k.me); return by ? `${by.name} is holding you! Press Open to shake them off` : kindOf(s.beat) === CLOUDS ? "??? m" : `${Math.round(p.z)} m`; }
    return p.tag === OPEN && p.pace > 1 ? "Somebody hangs on to you: too heavy!" : (p.tag === CRASHED ? "Too late. No points. " : "") + (p.tag >= OPEN ? this.best : "");
  }
}
