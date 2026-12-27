import * as THREE from "three";
import { play } from "../../../../core/client/audio.ts";
import { shadowLength, shadowOf } from "../../rules/shade.ts";
import type { Fx, Player, Thing } from "../../schema.ts";
import type { HeroPose } from "../hero.ts";
import { G, mat, paint, put, roundFloor, shade, still } from "../shapes.ts";
import { model } from "../models.ts";
import { sound } from "../sounds.ts";
import { Stage, type Actor } from "../stage.ts";

const CLOTH = ["#e8505b", "#2fa8a0", "#f4a340", "#5b7be0", "#d65fa8", "#64b354"], DARK = "#6d4674";
/** A terrace in the desert, with a sun that goes around it. The long dark shapes on the floor are what counts. */
export class ShadeStage extends Stage {
  private floor!: THREE.Group;
  private wall!: THREE.Group;
  private sun!: THREE.Group;
  private marks = new Map<string, { bar: THREE.Mesh; end: THREE.Mesh; heat: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> }>();
  private count = 0;
  private hiss = 0; private left = 0;
  /** What is left of somebody: two shoes that still smoke. */
  private shoes: { o: THREE.Group; t: number }[] = [];

  build(): void {
    const m = this.k.mode(), root = this.root;
    this.floor = roundFloor(m.floorColor, m.edgeColor, (g, s) => {
      const n = 16, w = s / n;
      for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) { g.fillStyle = shade(m.floorColor, (((x * 7 + y * 13) % 5) - 2) / 130 + ((x + y) % 2 ? 0.02 : -0.02)); g.fillRect(x * w + 2, y * w + 2, w - 4, w - 4); }
      g.strokeStyle = "#d9713f"; g.lineWidth = 26; g.beginPath(); g.arc(s / 2, s / 2, s * 0.455, 0, 7); g.stroke();
      g.strokeStyle = "#fff0cf"; g.lineWidth = 7; g.beginPath(); g.arc(s / 2, s / 2, s * 0.43, 0, 7); g.stroke();
    }, 1.3);
    root.add(this.floor);
    const w = (this.wall = new THREE.Group());
    for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; put(w, G.ball, mat(i % 2 ? "#fff0cf" : "#d9713f"), Math.cos(a) * 1.03, 0.02, Math.sin(a) * 1.03, [0.045, 0.045, 0.045], false); }
    root.add(still(w));
    const sand = new THREE.Group();
    put(sand, G.disc, mat("#e0a558", { rough: 1 }), 0, -1.5, 0, [46, 0.4, 46], false);
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4, d = 13.5 + (i % 5) * 2.6, x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (i % 3) { const dune = put(sand, G.ball, mat(i % 2 ? "#e9b468" : "#d6984c", { rough: 1 }), x, -1.7, z, [3.2, 0.8 + (i % 4) * 0.2, 2]); dune.rotation.y = i; continue; }
      if (model(sand, "cactus", [], x, -1.35, z, 1.15 + (i % 2) * 0.2, i * 0.7)) continue; const green = mat("#4e9a5b"); put(sand, G.tube, green, x, -0.3, z, [0.32, 2.2, 0.32]); put(sand, G.ball, green, x, 0.8, z, 0.32);
      for (const s of [-1, 1]) { const arm = put(sand, G.tube, green, x + s * 0.5, -0.2 + s * 0.2, z, [0.18, 0.7, 0.18]); arm.rotation.z = Math.PI / 2; put(sand, G.tube, green, x + s * 0.8, 0.15 + s * 0.2, z, [0.18, 0.8, 0.18]); put(sand, G.ball, green, x + s * 0.8, 0.55 + s * 0.2, z, 0.18); }
    }
    root.add(still(sand));
    const sun = (this.sun = new THREE.Group());
    put(sun, G.ball, mat("#fff3b0", { glow: 1.2 }), 0, 0, 0, 1.15, false);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, r = put(sun, G.cone, mat("#ffb52e", { glow: 1 }), Math.cos(a) * 1.75, 0, Math.sin(a) * 1.75, [0.24, 0.75, 0.24], false); r.rotation.set(0, -a, -Math.PI / 2, "YXZ"); }
    root.add(sun);
  }

  private dark(): THREE.Mesh { const m = new THREE.Mesh(G.spot, paint(DARK, 1)); m.renderOrder = 1; return m; }
  private cloud(t: Thing): THREE.Object3D {
    const o = new THREE.Group(), spot = this.dark(), white = mat("#ffffff", { rough: 1, clear: 0.85 }), puffs = new THREE.Group();
    for (let i = 0; i < 5; i++) put(puffs, G.low, white, (i - 2) * 0.5, Math.sin(i * 2) * 0.12, Math.cos(i * 3) * 0.2, [0.62, 0.42 + (i % 2) * 0.16, 0.5], false);
    put(puffs, G.ball, mat("#2b2140"), -0.18, 0.02, 0.52, 0.07, false); put(puffs, G.ball, mat("#2b2140"), 0.18, 0.02, 0.52, 0.07, false);
    puffs.position.y = 3; o.add(puffs, spot); spot.position.y = 0.04; spot.scale.set(t.r, 1, t.r); o.userData = { puffs };
    return o;
  }
  override thing(t: Thing): THREE.Object3D {
    if (t.kind === "cloud") return this.cloud(t);
    const g = new THREE.Group(), top = new THREE.Group(), c = CLOTH[this.count++ % CLOTH.length];
    if (model(g, "parasolfoot")) { model(top, "parasol", c)!.traverse((o) => { o.castShadow = o.receiveShadow = false; }); g.traverse((o) => { o.receiveShadow = false; }); }
    else {
      put(g, G.tube, mat("#fff0dc"), 0, 1.3, 0, [0.07, 2.6, 0.07]); put(g, G.disc, mat("#8a6b52"), 0, 0.08, 0, [0.4, 0.16, 0.4]);
      for (let i = 0; i < 8; i++) {
        const slice = new THREE.Mesh(new THREE.ConeGeometry(1.15, 0.55, 5, 1, true, (i / 8) * Math.PI * 2, Math.PI / 4), mat(i % 2 ? "#fff6e6" : c, { side: THREE.DoubleSide }));
        slice.castShadow = false; top.add(slice);
      }
      put(top, G.ball, mat(c), 0, 0.32, 0, 0.1, false);
    }
    top.position.y = 2.45;
    // Its shadow does not hang on the parasol, because the sun moves.
    const spot = this.dark(); this.root.add(spot);
    const o = new THREE.Group(); o.add(g, top); o.userData = { top, spot, free: () => spot.removeFromParent() };
    return o;
  }
  override moveThing(t: Thing, o: THREE.Object3D, dt: number): void {
    if (t.kind === "cloud") { const k = Math.min(1, t.v * 3); o.scale.set(k, 1, k); (o.userData.puffs as THREE.Group).position.y = 3 + Math.sin(this.time * 4) * 0.1; return; }
    const { top, spot } = o.userData as { top: THREE.Group; spot: THREE.Mesh }, s = this.k.state(), at = shadowOf(t, s, this.k.content().shade.main);
    // It shakes before it closes, and so does its shadow.
    const k = t.n ? 0.94 + Math.sin(this.time * 28) * 0.06 : 1;
    top.scale.set(k, t.n ? 1.15 : 1, k); top.rotation.y += dt * (t.n ? 3 : 0.1);
    spot.position.set(at.x, 0.04, at.y); spot.scale.set(t.r * k, 1, t.r * k);
    (spot.material as THREE.MeshBasicMaterial).color.set(t.n && Math.sin(this.time * 14) > 0 ? "#a1433f" : DARK);
  }

  override player(a: Actor, p: Player, pose: HeroPose): void {
    // Hot feet: jumping, with both arms in the air.
    if (p.meter > 0.7 && !p.tag && p.stun <= 0) { pose.arms = "up"; a.hero.obj.position.y = Math.abs(Math.sin(this.time * 11 + a.x)) * 0.32; pose.spin = Math.sin(this.time * 17) * 0.25; }
    if (p.meter > 0.6) { pose.lean = Math.sin(this.time * 9) * 0.12; if (Math.random() < p.meter * 0.12) this.k.fx.burst(a.x, 1.6, a.y, 1, "#ffffff", { speed: 0.6, up: 2.4, size: 0.16, life: 0.6 }); }
  }
  override update(dt: number): void {
    super.update(dt);
    const s = this.k.state(), S = this.k.content().shade.main, len = shadowLength(s, S), c = Math.cos(s.clock), n = Math.sin(s.clock), on = s.phase !== "lobby";
    this.floor.scale.set(s.r, 1, s.r); this.wall.scale.set(s.r, 4, s.r);
    this.sun.position.set(-c * (s.r + 2.9), 0.9, -n * (s.r + 2.9)); this.sun.rotation.y = this.time * 0.3; this.sun.scale.setScalar(1 + Math.sin(this.time * 3) * 0.04);
    const me = s.players.get(this.k.me);
    if (s.phase === "playing" && me?.alive && !me.tag && me.meter > 0.5) { if ((this.hiss -= dt) < 0) { this.hiss = 0.4; sound("sizzle", (me.meter - 0.4) * 1.5, 0.8 + me.meter * 0.5); if (me.meter > 0.8) navigator.vibrate?.(40); } }
    // A parasol ticks before it closes.
    const soon = Math.min(9, ...[...s.things.values()].filter((t) => t.kind === "parasol" && t.n).map((t) => Math.ceil(t.v)));
    if (soon !== this.left) { this.left = soon; if (soon < 4 && s.phase === "playing") sound("tick", 0.6, 1.3 - soon * 0.12); }
    this.shoes = this.shoes.filter((x) => { x.t -= dt; if (x.t > 0 && on) { if (Math.random() < dt * 4) this.k.fx.burst(x.o.position.x, 0.3, x.o.position.z, 1, "#e9e4da", { speed: 0.3, up: 2, size: 0.16, life: 0.7, gravity: -1 }); return true; } x.o.removeFromParent(); return false; });
    for (const [id, m] of this.marks) if (!s.players.has(id)) { for (const o of Object.values(m)) o.removeFromParent(); this.marks.delete(id); }
    for (const [id, p] of s.players) {
      let m = this.marks.get(id);
      if (!m) {
        const bar = new THREE.Mesh(G.plane, paint(DARK, 1)), end = this.dark(), heat = new THREE.Mesh(G.spot, paint("#ff3b1f", 0.8)); bar.renderOrder = 1; heat.renderOrder = 2;
        this.root.add(bar, end, heat); this.marks.set(id, (m = { bar, end, heat }));
      }
      const a = this.k.actor(id), up = !!a && p.alive && on;
      m.bar.visible = m.end.visible = m.heat.visible = up;
      if (!a || !up) continue;
      const body = len - S.wide;
      m.bar.position.set(a.x + (c * body) / 2, 0.035, a.y + (n * body) / 2); m.bar.rotation.y = -s.clock; m.bar.scale.set(body, 1, S.wide * 2);
      m.end.position.set(a.x + c * body, 0.036, a.y + n * body); m.end.scale.set(S.wide, 1, S.wide);
      m.heat.position.set(a.x, 0.05, a.y); m.heat.scale.setScalar(0.25 + p.meter * 0.6); m.heat.material.opacity = p.tag ? 0.35 : p.meter > 0.7 ? 0.65 + Math.sin(this.time * 14) * 0.3 : 0.75;
      m.heat.material.color.set(p.tag ? "#5fb8ff" : "#ff3b1f");
    }
  }
  override event(f: Fx): boolean {
    const F = this.k.fx;
    if (f.k === "out") {
      const g = new THREE.Group(), c = mat(this.k.color(f.id));
      for (const x of [-0.17, 0.17]) { put(g, G.box, c, x, 0.1, 0.05, [0.2, 0.2, 0.4]); put(g, G.box, mat("#2a2e3a"), x, 0.02, 0.05, [0.22, 0.05, 0.44], false); }
      g.position.set(f.x, 0, f.y); g.rotation.y = f.a; this.root.add(g); this.shoes.push({ o: g, t: 7 });
      sound("sizzle", f.id === this.k.me ? 1.2 : 0.7, 0.6);
      F.burst(f.x, 1, f.y, 26, "#ffffff", { speed: 3, up: 5, size: 0.35, life: 0.9 }); return false; }
    if (f.k !== "do") return false;
    const near = f.id === this.k.me ? 1 : this.k.near(f.x, f.y) * 0.5;
    if (f.what === "push" || f.what === "miss") { this.k.actor(f.id)?.hero.act("throw"); play(f.what === "push" ? "hit" : "dash", near); }
    if (f.what === "cloud") play("boo", near * 0.7);
    if (f.what === "close") { play("fall", 0.7, 1.4); F.burst(f.x, 2.2, f.y, 14, "#fff6e6", { speed: 4, up: 3, size: 0.25 }); }
    return true;
  }
  /** How hot somebody is, for everybody to see. */
  override plate(p: Player): string { return `${Math.round(37 + p.meter * 8)}°`; }
  override haunt(): [string, string] { return ["Cloud", "Give somebody shade, or make them fight for it"]; }
  override buttons(): [string, string] { return ["Push", ""]; }
  override how(): [string, string] { return ["Push somebody out of the shade", ""]; }
  override ready(p: Player): number { return 1 - p.dashCd / this.k.content().shade.main.pause; }
  override status(p?: Player): string {
    const s = this.k.state();
    if (!p?.alive || s.phase !== "playing") return "";
    return !p.tag && p.meter > 0.65 ? "You are burning!" : s.timer < 6 ? "Your own shadow doesn't count" : [...s.things.values()].some((t) => t.n) ? "A parasol is closing" : "";
  }
}
