import * as THREE from "three";
import { play } from "../../../../core/client/audio.ts";
import { $, el, setText } from "../../../../core/client/dom.ts";
import { lastCall, partner, toastPoints } from "../../rules/cheers.ts";
import type { Fx, Player, Thing } from "../../schema.ts";
import type { HeroPose } from "../hero.ts";
import { G, mat, paint, planks, put, roundFloor, shade, still } from "../shapes.ts";
import { Circle, MODELS, model } from "../models.ts";
import { sound } from "../sounds.ts";
import { Stage, type Actor } from "../stage.ts";

const BEER = "#f3a51f", FOAM = "#fff6df";
/** A pub with a round floor and much too big glasses. */
export class CheersStage extends Stage {
  private floor!: THREE.Group;
  private wall!: THREE.Group;
  private round: Circle[] = [];
  private pour = el("i");
  private count = el("small");
  private clock = el("b");
  private offer = el("strong");
  private hint = el("small");
  private target?: Player;
  private board = el("div", { id: "cheers-board", hidden: true },
    el("div", { className: "glass" }, this.pour),
    el("div", {}, this.offer, this.hint), el("div", {}, this.count, this.clock));
  private glass = new THREE.MeshStandardMaterial({ color: "#ffffff", transparent: true, opacity: 0.16, roughness: 0.1, depthWrite: false });

  build(): void {
    $("hud").append(this.board);
    const m = this.k.mode(), root = this.root;
    this.floor = roundFloor(m.floorColor, m.edgeColor, (g, s) => {
      planks(g, s, m.floorColor, 16);
      g.strokeStyle = shade(m.floorColor, -0.16); g.lineWidth = 26; g.beginPath(); g.arc(s / 2, s / 2, s * 0.485, 0, 7); g.stroke();
      // Rings that glasses left behind
      g.lineWidth = 5; g.globalAlpha = 0.3;
      for (let i = 0; i < 26; i++) { g.beginPath(); g.arc(s * (0.5 + Math.sin(i * 12.9) * 0.42), s * (0.5 + Math.cos(i * 7.3) * 0.42), 13 + (i % 4) * 3, 0, 5 + (i % 3)); g.stroke(); }
      g.globalAlpha = 1;
    }, 1.4);
    root.add(this.floor);
    // Around it: stools, barrels and strings of lights.
    const w = (this.wall = new THREE.Group());
    root.add(w);
    if (MODELS.ready) {
      const seats = new Circle("stool", 30), kegs = new Circle("barrel", 6), lamps = new Circle("lantern", 44);
      seats.build(root, ["#c9473f", "#3f8f6a", "#d9a13c"]); kegs.build(root); lamps.build(root, ["#ffd25e", "#ff8f5e", "#8fe08a", "#7fc4ff"]);
      this.round = [seats, kegs, lamps];
      return;
    }
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * Math.PI * 2, x = Math.cos(a) * 1.13, z = Math.sin(a) * 1.13;
      if (i % 5 === 0) { const b = put(w, G.tube, mat("#8a5230"), x * 1.03, -0.02, z * 1.03, [0.085, 0.15, 0.085]); b.rotation.y = a; for (const y of [-0.055, 0.02]) put(w, G.tube, mat("#3a3f4d", { metal: 0.4 }), x * 1.03, y, z * 1.03, [0.088, 0.012, 0.088], false); }
      else { put(w, G.tube, mat("#5a3826"), x, -0.05, z, [0.012, 0.1, 0.012]); put(w, G.tube, mat(["#c9473f", "#3f8f6a", "#d9a13c"][i % 3]), x, 0.005, z, [0.045, 0.02, 0.045]); }
    }
    still(w);
    const lamps = new THREE.Group();
    for (let i = 0; i < 44; i++) { const a = (i / 44) * Math.PI * 2; put(lamps, G.ball, mat(["#ffd25e", "#ff8f5e", "#8fe08a", "#7fc4ff"][i % 4], { glow: 0.9 }), Math.cos(a) * 1.045, 0.05 + Math.abs(Math.sin(a * 5.5)) * 0.045, Math.sin(a) * 1.045, 0.014, false); }
    w.add(still(lamps));
  }

  /** A glass of size 1 high, that can be filled. */
  private mug(): THREE.Group {
    const g = new THREE.Group();
    if (model(g, "mug")) {
      const beer = model(g, "beer", [], 0, 0.06)!, foam = model(g, "foam")!, cup = new THREE.Mesh(MODELS.get("glass")!.body!, this.glass);
      cup.renderOrder = 3; g.add(cup); beer.traverse((o) => { o.castShadow = false; }); g.userData = { beer, foam, toy: true };
      return g;
    }
    const beer = put(g, G.tube, mat(BEER, { glow: 0.55, rough: 0.25 }), 0, 0.5, 0, [0.33, 1, 0.33], false), foam = put(g, G.tube, mat(FOAM), 0, 1, 0, [0.29, 0.07, 0.29], false), cup = new THREE.Mesh(G.tube, this.glass);
    cup.scale.set(0.36, 1.1, 0.36); cup.position.y = 0.55; cup.renderOrder = 3; g.add(cup);
    put(g, G.tube, mat("#6b4a35", { rough: 0.2 }), 0, 0.03, 0, [0.37, 0.07, 0.37]);
    const ear = put(g, G.ring, mat("#dfe9f2", { rough: 0.2 }), 0, 0.55, 0.42, [0.2, 0.4, 0.2], false); ear.rotation.z = Math.PI / 2;
    g.userData = { beer, foam };
    return g;
  }
  private fill(g: THREE.Group, v: number, slosh: number): void {
    const { beer, foam, toy } = g.userData as { beer: THREE.Object3D; foam: THREE.Object3D; toy?: boolean };
    beer.visible = foam.visible = v > 0.015;
    beer.scale.y = Math.max(0.01, v); beer.position.y = toy ? 0.06 : 0.06 + v / 2; foam.position.y = 0.08 + v; foam.rotation.x = Math.sin(this.time * 11) * slosh; foam.rotation.z = Math.cos(this.time * 9) * slosh;
  }

  override thing(t: Thing): THREE.Object3D {
    const g = new THREE.Group();
    if (t.kind === "table") {
      if (model(g, "table", [], 0, 0, 0, [t.r / 0.8, 1, t.r / 0.8], t.x * 3)) return g;
      put(g, G.tube, mat("#4a3020"), 0, 0.06, 0, [t.r * 0.6, 0.12, t.r * 0.6]); put(g, G.tube, mat("#5a3b28"), 0, 0.55, 0, [0.12, 1, 0.12]);
      put(g, G.tube, mat("#8f5a35"), 0, 1.1, 0, [t.r * 1.05, 0.12, t.r * 1.05]); put(g, G.tube, mat("#f4f0e4"), 0.2, 1.2, 0.1, [0.2, 0.05, 0.2], false); put(g, G.tube, mat("#d9a13c"), -0.3, 1.27, -0.2, [0.13, 0.22, 0.13]);
      return still(g);
    }
    // A barrel on its side with a tap, and a circle in which you get beer.
    if (!model(g, "barrel")) {
      const b = put(g, G.tube, mat("#9a5f38"), 0, 0.72, 0, [0.62, 1.25, 0.62]); b.rotation.z = Math.PI / 2;
      for (const x of [-0.45, 0, 0.45]) { const h = put(g, G.tube, mat("#3a3f4d", { metal: 0.4 }), x, 0.72, 0, [0.645, 0.09, 0.645]); h.rotation.z = Math.PI / 2; }
      put(g, G.box, mat("#4a3020"), 0, 0.12, 0, [1.1, 0.24, 0.9]); put(g, G.tube, mat("#e8c050", { metal: 0.5, rough: 0.3 }), 0, 0.75, 0.75, [0.07, 0.3, 0.07]); put(g, G.box, mat("#e8c050", { metal: 0.5, rough: 0.3 }), 0, 0.93, 0.7, [0.3, 0.07, 0.07]);
    }
    const o = new THREE.Group(), ring = new THREE.Mesh(G.flat, paint("#ffd25e", 0.9)), spot = new THREE.Mesh(G.spot, paint(BEER, 0.22));
    ring.position.y = 0.04; spot.position.y = 0.03; o.add(still(g), ring, spot); o.userData = { ring, spot };
    return o;
  }
  override moveThing(t: Thing, o: THREE.Object3D, dt: number): void {
    if (t.kind !== "tap") return;
    const r = t.r + this.k.content().cheers.main.tapRange;
    o.userData.ring.scale.setScalar(r * (t.owner ? 1 : 1 + Math.sin(this.time * 4) * 0.03)); o.userData.spot.scale.setScalar(r);
    const a = t.owner ? this.k.actor(t.owner) : undefined;
    if (a && Math.random() < dt * 18) this.k.fx.burst(a.x, 3, a.y, 1, BEER, { speed: 0.6, up: 1, size: 0.15, life: 0.4 });
  }

  override player(a: Actor, p: Player, pose: HeroPose, dt: number): void {
    const own = a.own;
    if (!own.mug) {
      own.mug = this.mug(); own.mug.scale.set(1.05, 1.95, 1.05); own.head = [3.7, 0]; a.hero.gear.add(own.mug); own.last = p.meter; own.up = own.tip = 0;
      own.lid = put(own.mug, G.tube, mat("#62ffcd", { glow: 0.4 }), 0, 1.14, 0, [0.49, 0.12, 0.49]);
      put(own.lid, G.tube, mat("#284143"), 0, 0.8, 0, [0.3, 0.9, 0.3]);
      own.rim = put(own.mug, G.ring, mat("#fff2a1", { glow: 0.9 }), 0, 1.1, 0, [0.52, 0.26, 0.52], false);
    }
    own.lid.visible = !!p.hold;
    own.rim.visible = p === this.target && !p.hold;
    own.up = Math.max(0, own.up - dt * 2.2);
    const lost = own.last - p.meter, fast = p.hold ? 0 : Math.max(0, Math.hypot(p.mx + p.vx, p.my + p.vy) - this.k.content().cheers.main.calm);
    own.last = p.meter;
    this.fill(own.mug, p.meter, Math.min(0.5, fast * 0.09));
    // On your head, where everybody can see how much is left.
    own.mug.position.y = 1.5 + own.up * 0.6; own.mug.rotation.z = Math.sin(this.time * 14) * Math.min(0.2, fast * 0.05) - Math.min(0.5, own.tip * 1.5);
    own.tip = Math.max(0, own.tip - dt);
    if (own.up > 0) pose.arms = "up";
    // Beer flies behind you.
    if (lost > 0 && fast > 0.3 && Math.random() < dt * 22) this.k.fx.burst(a.x, 2.5, a.y, 1 + Math.floor(fast / 3), Math.random() < 0.3 ? FOAM : BEER, { a: a.aim + Math.PI, cone: 1.4, speed: 2.5, up: 3.5, size: 0.17, life: 0.6 });
  }
  private showBoard(): void {
    const s = this.k.state(), p = s.players.get(this.k.me), C = this.k.content().cheers.main;
    this.board.hidden = s.phase !== "playing" || !p?.inGame || !p.alive;
    this.target = undefined;
    if (this.board.hidden || !p) return;
    const done = s.beat === C.toasts, call = lastCall(s, C), last = s.beat + 1 === C.toasts;
    const paid = done || (s.beat > 0 && !call && C.every - s.clock < 1.6);
    const open = toastPoints(p.meter, last), safe = toastPoints(p.meter, last, C.covered);
    if (!p.hold && !done && p.dashCd <= 0) this.target = partner(s, p, C.reach);
    let title: string, detail: string;
    if (paid) {
      title = `Toast ${s.beat}  +${p.tag}`;
      detail = done ? "Last toast counted double" : "Follow the gold rings";
    } else if (p.hold) {
      title = `${safe} ${safe === 1 ? "point" : "points"} safe`;
      detail = "Covered until the toast";
    } else {
      title = call && safe ? `Open ${open}  ·  Cover ${safe}` : `Your glass  ${Math.round(p.meter * 100)}%`;
      const q = this.target;
      if (q) detail = `Cheers → ${toastPoints((p.meter + q.meter) / 2, last)} with ${q.name}`;
      else if ([...s.things.values()].some((t) => t.kind === "tap" && t.owner === this.k.me)) detail = "Filling at the barrel";
      else if (p.dashCd > 0) detail = `Refill or clink in ${Math.ceil(p.dashCd)}s`;
      else detail = "Get closest to a barrel";
    }
    setText(this.offer, title); setText(this.hint, detail);
    setText(this.count, paid ? "Total" : last ? "Last ×2" : `Toast ${s.beat + 1}/${C.toasts}`);
    setText(this.clock, paid ? String(p.score) : `${Math.ceil(s.clock)}s`);
    this.pour.style.height = `${Math.round(p.meter * 100)}%`;
    this.board.classList.toggle("last-call", call);
    this.board.classList.toggle("covered", !!p.hold);
    this.board.classList.toggle("paid", paid);
  }
  override update(dt: number): void {
    super.update(dt);
    this.showBoard();
    const r = this.k.state().r;
    this.floor.scale.set(r, 1, r); this.wall.scale.set(r, 9, r); this.wall.position.y = 0.2;
    // Every fifth place has a barrel instead of a stool.
    const [seats, kegs, lamps] = this.round;
    seats?.spread(r * 1.13, (o, _a, i) => { o.position.y = -0.62; o.scale.setScalar(i % 5 ? 0.5 : 0); });
    kegs?.spread(r * 1.17, (o) => { o.position.y = -0.55; o.rotation.y -= Math.PI / 2; o.scale.setScalar(1.15); });
    lamps?.spread(r * 1.045, (o, a) => { o.position.y = 0.65 + Math.abs(Math.sin(a * 5.5)) * 0.4; });
  }
  override event(f: Fx): boolean {
    if (f.k !== "do") return false;
    const F = this.k.fx, mine = f.id === this.k.me, near = mine ? 1 : this.k.near(f.x, f.y) * 0.6;
    if (f.what === "cover") { sound("lid", mine ? 1 : near * 0.35); F.flash(f.x, f.y, 0.9, "#62ffcd", 0.3); }
    if (f.what === "cheers") { play("chip", near + 0.2, 0.6); play("wall", near, 1); F.burst(f.x, 1.7, f.y, 16, FOAM, { speed: 4, up: 4, size: 0.18 }); F.flash(f.x, f.y, 1.1, "#fff2b0", 0.25); }
    if (f.what === "push") play("dash", near, 0.8);
    if (f.what === "tap") F.flash(f.x, f.y, 2, "#ffd25e", 0.5);
    if (f.what === "toast") {
      play("win", 0.7); play("wall", 0.8, 2); F.shake(0.15);
      for (const [id, p] of this.k.state().players) { const a = this.k.actor(id); if (!a || !p.alive || !p.inGame) continue; a.own.up = 1; a.own.tip = 0.7; F.burst(a.x, 2.3, a.y, 6, FOAM, { speed: 3, up: 4, size: 0.16 }); }
    }
    return true;
  }
  override buttons(p: Player): [string, string] {
    const s = this.k.state(), C = this.k.content().cheers.main;
    if (p.hold || s.beat === C.toasts) return ["", ""];
    return ["Cheers", lastCall(s, C) ? "Cover" : "Push"];
  }
  override how(): [string, string] { return ["Cheers with the nearest open glass", "Push, then Cover"]; }
  override haunt(): [string, string, number] {
    return ["Boo!", "Make open glasses spill", this.k.content().world.main.ghostRange];
  }
  override ready(p: Player, b: 0 | 1): number {
    const s = this.k.state(), C = this.k.content().cheers.main;
    if (b && lastCall(s, C)) return toastPoints(p.meter, false, C.covered) ? 1 : 0;
    if (!b && s.phase === "playing" && !p.dashCd && !this.target) return 0;
    return 1 - (b ? p.barrierCd / Math.max(0.01, C.pushPause) : p.dashCd / Math.max(0.01, C.cheersPause));
  }
  override score(p: Player): string { return String(Math.round(p.score)); }
  override dispose(): void { this.board.remove(); this.glass.dispose(); }
}
