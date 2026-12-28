import * as THREE from "three";
import { play } from "../../../../core/client/audio.ts";
import { solid } from "../../../../core/client/device.ts";
import { ACROSS, fakes, middle, safeRow, sizeOf, TILE } from "../../rules/tiles.ts";
import type { Fx, Player } from "../../schema.ts";
import type { HeroPose } from "../hero.ts";
import { G, mat, put, shade, sign, sprite, still } from "../shapes.ts";
import { sound } from "../sounds.ts";
import { Stage, type Actor, type Place, type Shot } from "../stage.ts";

/** A bridge of tiles in the night sky. On every tile you see for whom it is fake, but never that it is fake for you. */
export class TileStage extends Stage {
  private tiles?: THREE.InstancedMesh;
  private dots?: THREE.InstancedMesh;
  private rims?: THREE.InstancedMesh;
  private more = new THREE.Group();
  private made = "";
  private rows = 0;
  private gone = "";
  private stars!: THREE.Group;
  private crosses: THREE.Object3D[] = [];

  build(): void {
    this.root.add(this.more);
    this.stars = new THREE.Group();
    for (let i = 0; i < 90; i++) put(this.stars, G.low, mat("#ffffff", { glow: 0.9 }), Math.sin(i * 12.9) * 46, -9 - (i % 9) * 2, Math.cos(i * 7.7) * 40 - 14, 0.07 + (i % 3) * 0.05, false);
    for (let i = 0; i < 7; i++) put(this.stars, G.ball, mat(["#e9826b", "#7fc4a8", "#c98fe0", "#f0c36a"][i % 4], { rough: 0.9 }), Math.sin(i * 2.4) * 25 + (i % 2 ? 9 : -9), -14 - i, -26 + i * 8, 1.2 + (i % 3) * 0.9, false);
    this.root.add(still(this.stars));
    this.lay();
  }
  /** Lays the tiles of this round. */
  private lay(): void {
    const s = this.k.state(), size = sizeOf(s), key = `${s.beat}:${size?.n}:${size?.a}:${this.k.me}:${[...s.players.values()].map((p) => p.tag + p.name).join()}`;
    if (!size || key === this.made) return;
    this.made = key; this.gone = "";
    this.clear();
    const m = this.k.mode(), rows = (this.rows = size.n), n = rows * ACROSS, o = new THREE.Object3D(), light = new THREE.Color(m.floorColor), dark = new THREE.Color(shade(m.floorColor, -0.05)), calm = new THREE.Color("#a9e6c1");
    this.tiles = new THREE.InstancedMesh(G.box, solid({ color: "#ffffff", roughness: 0.55 }), n);
    this.tiles.receiveShadow = true; this.tiles.frustumCulled = false;
    const own = s.players.get(this.k.me)?.tag ?? 0, colors = new Map([...s.players].map(([id, p]) => [p.tag, this.k.color(id)])), at: { x: number; z: number; c: string }[] = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < ACROSS; c++) {
      const { x, y } = middle(r, c), i = r * ACROSS + c, safe = safeRow(r, rows);
      o.position.set(x, -0.2, y); o.scale.set(TILE * 0.94, 0.4, TILE * 0.94); o.updateMatrix();
      this.tiles.setMatrixAt(i, o.matrix); this.tiles.setColorAt(i, safe ? calm : (r + c) % 2 ? light : dark);
      if (safe) continue;
      const seen = fakes(s.beat, r, c, size.a, size.v).filter((t) => t !== own), per = Math.min(3, Math.ceil(Math.sqrt(size.v)));
      // A hole in the row of dots would give it away, so they always start at the same corner.
      seen.forEach((t, k) => at.push({ x: x + ((k % per) - (per - 1) / 2) * 0.58, z: y + (Math.floor(k / per) - (Math.ceil(size.v / per) - 1) / 2) * 0.58, c: colors.get(t) ?? "#9aa3b8" }));
    }
    this.rims = new THREE.InstancedMesh(G.spot, new THREE.MeshBasicMaterial({ color: "#20253f" }), Math.max(1, at.length)); this.dots = new THREE.InstancedMesh(G.spot, new THREE.MeshBasicMaterial({ color: "#ffffff" }), Math.max(1, at.length));
    this.rims.count = this.dots.count = at.length;
    at.forEach((d, i) => {
      o.scale.setScalar(0.27); o.position.set(d.x, 0.012, d.z); o.updateMatrix(); this.rims!.setMatrixAt(i, o.matrix);
      o.scale.setScalar(0.22); o.position.y = 0.024; o.updateMatrix(); this.dots!.setMatrixAt(i, o.matrix); this.dots!.setColorAt(i, new THREE.Color(d.c));
    });
    this.rims.frustumCulled = this.dots.frustumCulled = false;
    this.root.add(this.tiles, this.rims, this.dots);
    // Where you start and finish
    const w = ACROSS * TILE, end = -rows * TILE, ends = new THREE.Group();
    put(ends, G.box, mat(m.edgeColor), 0, -0.3, 2.3, [w, 0.6, 4.5]); put(ends, G.box, mat("#ffd25e"), 0, -0.3, end - 3.6, [w, 0.6, 7.2]);
    for (let i = 0; i < 10; i++) for (let k = 0; k < 2; k++) put(ends, G.box, mat((i + k) % 2 ? "#ffffff" : "#1b1d26"), (i - 4.5) * (w / 10), 0.01, end - 0.3 - k * 0.55, [w / 10, 0.02, 0.55], false);
    for (const x of [-w / 2, w / 2]) put(ends, G.tube, mat("#f4f7ff"), x, 1.8, end - 0.6, [0.16, 3.6, 0.16]);
    for (let i = 0; i < 9; i++) put(ends, G.box, mat(["#ff6b6b", "#ffd25e", "#5fb8ff"][i % 3]), (i - 4) * (w / 9), 3.5, end - 0.6, [w / 9, 0.75, 0.14]);
    this.more.add(still(ends));
  }
  private clear(): void {
    for (const m of [this.tiles, this.dots, this.rims]) if (m) { m.removeFromParent(); m.dispose(); (m.material as THREE.Material).dispose(); }
    for (const o of [...this.more.children]) { o.userData.free?.(); o.removeFromParent(); }
    this.crosses = [];
  }
  override dispose(): void { this.clear(); }

  override player(a: Actor, p: Player, pose: HeroPose): void {
    if (p.z < 0) {
      // First you run on in the air for a moment. Then you look down.
      const t = (a.own.air = (a.own.air ?? 0) + pose.dt), late = Math.max(0, t - 0.42);
      if (!late) { pose.body = "stand"; pose.speed = 11; pose.arms = "up"; a.hero.obj.position.set(a.x, 0, a.y); }
      else { pose.body = "fall"; pose.spin = this.time * 6; a.hero.obj.position.set(a.x, Math.max(p.z, -15 * late * late - 2 * late), a.y); }
    } else a.own.air = 0;
    if (p.hold) { pose.body = "cheer"; pose.aim = Math.PI / 2; }
  }
  override update(dt: number): void {
    super.update(dt);
    this.lay();
    if (!this.tiles) return;
    const holes = [...this.k.state().things.values()].filter((t) => t.kind === "hole"), key = holes.map((t) => `${t.x},${t.y}`).join(" ");
    if (key !== this.gone) {
      this.gone = key;
      const o = new THREE.Object3D(), open = new Set(holes.map((t) => `${t.x.toFixed(1)},${t.y.toFixed(1)}`));
      for (let r = 0; r < this.rows; r++) for (let c = 0; c < ACROSS; c++) { const { x, y } = middle(r, c); o.position.set(x, open.has(`${x.toFixed(1)},${y.toFixed(1)}`) ? -30 : -0.2, y); o.scale.set(TILE * 0.94, 0.4, TILE * 0.94); o.updateMatrix(); this.tiles.setMatrixAt(r * ACROSS + c, o.matrix); }
      this.tiles.instanceMatrix.needsUpdate = true;
    }
  }
  override camera(at: Place, _self: Player | undefined, overview: boolean): Shot {
    // At the very end everybody looks at the winner.
    if (this.k.state().phase === "results") at = [...this.k.state().players.values()].find((p) => p.place === 1 && p.alive) ?? at;
    const up = innerHeight > innerWidth, y = overview ? 1 : at.y;
    this.stars.position.z = y;
    return { from: [at.x * 0.35, up ? 15 : 11.5, y + (up ? 9 : 7.5)], to: [at.x * 0.35, 0, y - (up ? 3.5 : 3.8)] };
  }
  override event(f: Fx): boolean {
    if (f.k !== "do") return false;
    const F = this.k.fx, mine = f.id === this.k.me, near = mine ? 1 : this.k.near(f.x, f.y) * 0.45;
    if (f.what === "push") play("dash", near, 0.8);
    if (f.what === "fall") {
      play("break", near); sound("whistle", near, 1.1);
      F.burst(f.x, 0, f.y, 14, "#ffffff", { speed: 4, up: 4, size: 0.25 });
      if (mine) {
        // What you found out yourself, you keep seeing.
        F.shake(0.3); navigator.vibrate?.(120);
        const s = sprite(1.3); s.material = sign("✕", "#ff5a5a"); s.position.set(f.x, 0.25, f.y); this.more.add(s); this.crosses.push(s);
      }
    }
    if (f.what === "finish") { play(mine ? "win" : "ko", mine ? 1 : 0.5); for (const c of ["#ffd23e", "#ff6b6b", "#80ed99", "#5fb8ff"]) F.burst(f.x, 1.4, f.y, 10, c, { speed: 6, up: 8, size: 0.22, life: 1.1 }); }
    return true;
  }
  override buttons(p: Player): [string, string] { return [p.hold ? "" : "Push", ""]; }
  override how(): [string, string] { return ["Push somebody onto their fake tile", ""]; }
  override ready(p: Player): number { return 1 - p.dashCd / this.k.content().tiles.main.pushPause; }
  override score(p: Player): string { return p.hold ? "there" : String(Math.round(p.score)); }
  override status(p?: Player): string {
    const s = this.k.state(), v = Math.round(sizeOf(s)?.v ?? 1);
    if (!p || s.phase === "results") return "";
    if (p.hold) return "You are there!";
    if (s.phase !== "playing" || s.timer < 14) return v === 1 ? "A tile without a dot is your trap. The others can't see that" : `${v} dots: safe for you. Only ${v - 1}? That one is your trap!`;
    return `${Math.max(0, this.rows - Math.round(p.meter))} rows to go`;
  }
}
