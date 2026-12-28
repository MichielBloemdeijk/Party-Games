import * as THREE from "three";
import { play } from "../../../../core/client/audio.ts";
import { $, el, setText } from "../../../../core/client/dom.ts";
import { HAND, PULLED } from "../../rules/tooslow.ts";
import type { Fx, Player } from "../../schema.ts";
import type { HeroPose } from "../hero.ts";
import { G, mat, paint, put, roundFloor, shade, still } from "../shapes.ts";
import { sound } from "../sounds.ts";
import { Stage, type Actor } from "../stage.ts";

const signed = (n: number) => n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0";

/** Mirrored gloves. Each cuff takes its player's colour. */
const palms = `<svg viewBox="0 0 100 66" aria-hidden="true" stroke="#29192f" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round">
  <defs><g id="five-glove">
    <path fill="#fffdf3" d="M17 49Q8 43 7 28Q7 22 13 24L12 15Q12 8 19 11L20 7Q23 1 28 7Q35 2 36 11L35 28Q43 18 46 25Q47 27 41 36L31 50Z"/>
    <path fill="none" d="M13 24L14 30M19 11L20 24M28 7L27 23M35 28Q28 29 27 35"/>
    <path fill="currentColor" d="M12 47Q19 43 34 47L33 58Q23 61 12 57Z"/>
    <path stroke="white" d="M17 51H21"/>
  </g></defs>
  <path class="spark" fill="#ffdb52" d="M50 0L56 15L74 5L69 25L91 30L68 38L74 57L55 47L49 65L43 47L24 57L30 38L9 30L31 25L26 5L44 15Z"/>
  <use class="mine" href="#five-glove"/>
  <g transform="translate(100 0) scale(-1 1)"><use class="theirs" href="#five-glove"/></g>
</svg>`;

/** A schoolyard, enormous hands, and noses that tell the truth. */
export class TooSlowStage extends Stage {
  override readonly fixed = true;
  private lights: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  private stars: { o: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; t: number }[] = [];
  private star!: THREE.BufferGeometry;

  private clock = el("b");
  private total = el("b");
  private title = el("strong");
  private detail = el("small");
  private board = el("div", { id: "five-board", hidden: true },
    el("div", {}, this.total, this.clock), el("i", { innerHTML: palms }), this.title, this.detail);
  private result?: { until: number; other: string; title: string; detail: string; style: string };
  private marked?: Player;
  private ring = new THREE.Group();

  build(): void {
    $("hud").append(this.board);
    put(this.ring, G.ring, mat("#412039"), 0, 0, 0, [0.96, 0.4, 0.96], false);
    put(this.ring, G.ring, mat("#ffda37", { glow: 0.8 }), 0, 0.04, 0, [0.83, 0.5, 0.83], false);
    this.root.add(this.ring);
    const m = this.k.mode(), root = this.root, R = this.k.state().r;
    const floor = roundFloor(m.floorColor, m.edgeColor, (g, s) => {
      g.strokeStyle = shade(m.floorColor, 0.12); g.lineWidth = s * 0.012;
      for (const r of [0.14, 0.3, 0.46]) { g.beginPath(); g.arc(s / 2, s / 2, s * r, 0, 7); g.stroke(); }
      // A hand in the middle
      g.fillStyle = shade(m.floorColor, 0.1); g.save(); g.translate(s / 2, s * 0.53); g.lineCap = "round"; g.strokeStyle = g.fillStyle; g.lineWidth = s * 0.028;
      g.beginPath(); g.ellipse(0, 0, s * 0.052, s * 0.056, 0, 0, 7); g.fill();
      for (const [x, y, l] of [[-0.038, -0.03, 0.075], [-0.013, -0.04, 0.092], [0.013, -0.04, 0.09], [0.038, -0.03, 0.072]]) { g.beginPath(); g.moveTo(x * s, y * s); g.lineTo(x * 1.35 * s, (y - l) * s); g.stroke(); }
      g.beginPath(); g.moveTo(-0.03 * s, 0.015 * s); g.lineTo(-0.095 * s, -0.03 * s); g.stroke(); g.restore();
    });
    floor.scale.set(R, 1, R); root.add(floor);
    const yard = new THREE.Group(), grass = put(yard, G.disc, mat("#8fcf7a"), 0, -1.3, 0, [70, 0.4, 70], false); grass.receiveShadow = true;
    for (let i = 0; i < 30; i++) { const a = (i / 30) * Math.PI * 2; put(yard, G.ball, mat(["#ff6b6b", "#ffd25e", "#5fb8ff", "#80ed99"][i % 4]), Math.cos(a) * (R + 0.45), 0.18, Math.sin(a) * (R + 0.45), 0.42); }
    for (let i = 0; i < 22; i++) { const a = i * 2.4, d = R + 5 + (i % 5) * 3.2, x = Math.cos(a) * d, z = Math.sin(a) * d - 3; if (z > R * 0.8) continue; put(yard, G.tube, mat("#8a5f43"), x, -0.2, z, [0.28, 2, 0.28], false); put(yard, G.low, mat(i % 2 ? "#5cab62" : "#6bbd6e"), x, 1.7, z, 1.6); }
    root.add(still(yard));
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2, l = new THREE.Mesh(G.low, new THREE.MeshBasicMaterial({ color: "#ffffff" })); l.position.set(Math.cos(a) * (R + 0.95), 0.6, Math.sin(a) * (R + 0.95)); l.scale.setScalar(0.2); l.visible = false; root.add(l); this.lights.push(l); }
    const s = new THREE.Shape(); for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, r = i % 2 ? 0.5 : 1; if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(r, 0); } this.star = new THREE.ShapeGeometry(s);
  }

  override player(a: Actor, p: Player, pose: HeroPose, dt: number): void {
    const own = a.own;
    if (!own.hand) {
      // A glove as big as a head, on an arm that you can't miss.
      const h = (own.hand = new THREE.Group()), c = mat(this.k.color(a.id)), w = mat("#ffffff");
      put(h, G.box, w, 0, 0, 0, [0.16, 0.5, 0.5]); for (let i = 0; i < 4; i++) put(h, G.low, w, 0, 0.42 - Math.abs(i - 1.5) * 0.045, (i - 1.5) * 0.14, [0.09, 0.22, 0.075]);
      const thumb = put(h, G.low, w, 0, 0.02, -0.34, [0.09, 0.1, 0.17]); thumb.rotation.x = 0.5; put(h, G.tube, c, 0, -0.32, 0, [0.17, 0.16, 0.2]);
      a.hero.gear.add(h); own.arm = put(a.hero.gear, G.tube, c, 0, 0.9, 0.3, [0.09, 1, 0.09]);
      const n = (own.nose = new THREE.Group()); put(n, G.cone, mat("#ffb08f"), 0.5, 0, 0, [0.12, 1, 0.12]).rotation.z = -Math.PI / 2; put(n, G.ball, mat("#ff6b5a"), 0.97, 0, 0, 0.09); n.position.set(0.32, 1.16, 0); a.hero.gear.add(n); own.out = 0; own.long = 0;
    }
    const out = p.tag === HAND ? 1 : p.tag === PULLED ? -0.55 : 0;
    own.out += (out - own.out) * Math.min(1, dt * 20); own.slap = Math.max(0, (own.slap ?? 0) - dt * 4);
    const o = own.out as number, x = 0.35 + o * 0.75, y = 0.95 + Math.abs(o) * 0.25 + (p.tag === HAND ? Math.sin(this.time * 9 + a.x) * 0.05 : 0);
    own.hand.visible = own.arm.visible = Math.abs(o) > 0.06;
    own.hand.position.set(x, y, 0.3); own.hand.scale.setScalar((0.75 + Math.abs(o) * 0.85) * (1 + own.slap * 0.6)); own.hand.rotation.z = o < 0 ? 1.1 : -0.12;
    own.arm.position.set(x / 2, (0.85 + y) / 2, 0.3); own.arm.rotation.z = -Math.PI / 2 + Math.atan2(y - 0.85, x); own.arm.scale.y = Math.hypot(x, y - 0.85);
    own.long += (p.meter - own.long) * Math.min(1, dt * 6);
    own.nose.visible = own.long > 0.03; own.nose.scale.set(own.long * 2.1, 0.8 + own.long * 0.8, 0.8 + own.long * 0.8);
    if (p.tag === HAND) pose.arms = "hold";
    if (p.tag === PULLED) pose.lean = -0.35;
    if (own.laugh > 0) { own.laugh -= dt; pose.body = "cheer"; }
    // Flat on the face, legs in the air.
    if (p.stun > 0.05) { pose.body = "fall"; pose.lean = 1.45; pose.spin = 0; a.hero.lift(0.25); if (Math.random() < dt * 9) this.k.fx.burst(a.x, 1.1, a.y, 1, "#ffe27a", { speed: 1.5, up: 3, size: 0.17, gravity: 2 }); } else a.hero.lift(0);
  }
  override update(dt: number): void {
    super.update(dt);
    this.showBoard();
    const s = this.k.state(), on = s.beat > 0 && s.phase === "playing";
    this.lights.forEach((l, i) => { l.visible = on; if (on) l.material.color.set((i + Math.floor(this.time * 7)) % 3 ? "#ffd84a" : "#ff5fa8"); });
    this.stars = this.stars.filter((q) => { q.t += dt; const k = q.t / 0.32; q.o.scale.setScalar(0.4 + Math.sqrt(k) * 1.4); q.o.material.opacity = 1 - k; q.o.lookAt(q.o.position.x, 40, q.o.position.z + 24); q.o.rotateZ(q.t * 3); if (k < 1) return true; q.o.removeFromParent(); q.o.material.dispose(); return false; });
  }
  private showBoard(): void {
    const s = this.k.state(), me = s.players.get(this.k.me), T = this.k.content().tooslow.main;
    this.ring.visible = false;
    this.marked = undefined;
    this.board.hidden = s.phase !== "playing" || !me?.alive || !me.inGame;
    if (this.board.hidden || !me) { this.result = undefined; return; }
    const limit = this.k.mode().timeLimit;
    const left = Math.max(0, Math.ceil((limit > 0 ? Math.min(T.time, limit) : T.time) - s.timer));
    const r = this.result && this.result.until > this.time ? this.result : undefined;
    const target = r ? r.other : me.hold, actor = this.k.actor(target);
    if (actor?.alive) {
      this.marked = s.players.get(target);
      this.ring.visible = true;
      this.ring.position.set(actor.x, 0.095, actor.y);
      this.ring.scale.setScalar(this.k.content().world.main.size * (1 + 0.05 * Math.sin(this.time * 10)));
    }
    const up = me.tag === HAND, wait = me.dashCd > 0 || me.stun > 0;
    const title = wait ? "Get ready" : this.marked ? `${this.marked.name} is ready` : up ? "Hand up!" : "Hold to high five";
    const hint = wait ? `Hand back in ${Math.ceil(Math.max(me.dashCd, me.stun))}s` : !this.marked ? "Run to a raised hand" : up ? "Let go to fake a high five" : "Hold and run to the ring";
    setText(this.total, `You  ${Math.round(me.score)}`);
    setText(this.clock, `${s.beat ? "×2  " : ""}${left}s`);
    setText(this.title, r?.title ?? title);
    setText(this.detail, r?.detail ?? hint);
    const style = r?.style ?? (this.marked ? "offer" : "");
    if (this.board.className !== style) this.board.className = style;
    this.board.style.setProperty("--mine", this.k.color(this.k.me));
    this.board.style.setProperty("--theirs", this.marked ? this.k.color(target) : "#b7adc4");
    this.clock.classList.toggle("last", left <= 5);
  }
  override dispose(): void { this.board.remove(); this.star?.dispose(); for (const q of this.stars) q.o.material.dispose(); }
  override event(f: Fx): boolean {
    if (f.k !== "do" && f.k !== "greet") return false;
    const F = this.k.fx, mine = f.id === this.k.me, near = this.k.near(f.x, f.y);
    if (f.k === "do") {
      if (f.what === "hand") play("chip", mine ? 0.6 : near * 0.12);
      if (f.what === "pull") play("throw", mine ? 0.7 : near * 0.18);
      if (f.what === "miss" && mine) {
        this.result = { until: this.time + 1.4, other: "", style: "miss", title: "Nobody fell for it", detail: f.n ? `You ${signed(-f.n)}` : "No points lost" };
        sound("plop", 0.7);
      }
      if (f.what === "double") play("win", 0.7);
      return true;
    }

    const involved = mine || f.other === this.k.me, volume = involved ? 1 : near * 0.24;
    if (involved) {
      const other = mine ? f.other : f.id, name = this.k.state().players.get(other)?.name ?? "Someone";
      const title = f.kind === "five" ? "High five!" : mine ? `You fooled ${name}` : `${name} fooled you`;
      const detail = `You ${signed(mine ? f.points : f.otherPoints)}  ·  ${name} ${signed(mine ? f.otherPoints : f.points)}`;
      this.result = { until: this.time + 1.4, other, title, detail, style: f.kind === "five" ? "five" : mine ? "trick" : "fall" };
    }
    if (f.kind === "five") {
      sound("slap", volume);
      F.burst(f.x, 1.2, f.y, involved ? 14 : 5, "#ffe27a", { speed: 6, up: 5, size: 0.2 });
      const o = new THREE.Mesh(this.star, paint("#fff6c8", 1)); o.position.set(f.x, 1.5, f.y); this.root.add(o); this.stars.push({ o, t: 0 });
      for (const id of [f.id, f.other]) { const a = this.k.actor(id); if (a) a.own.slap = 1; }
      if (involved) { F.shake(0.18); navigator.vibrate?.(35); }
    } else {
      const liar = this.k.actor(f.id);
      if (liar) liar.own.laugh = 0.8;
      sound("haha", volume);
      play("throw", volume, 2);
      setTimeout(() => {
        play("smash", volume * 0.8);
        F.burst(f.x + Math.cos(f.a) * 0.8, 0.2, f.y + Math.sin(f.a) * 0.8, 10, "#ffffff", { speed: 4, up: 2, size: 0.22 });
      }, 180);
      if (f.other === this.k.me) { F.shake(0.4); navigator.vibrate?.(140); }
    }
    return true;
  }
  override plate(p: Player): string { return p === this.marked ? p.name : ""; }
  override buttons(p: Player): [string, string] { return [p.tag === HAND ? "Hand up" : p.dashCd > 0 || p.stun > 0 ? "Wait" : "Hold", ""]; }
  override how(): [string, string] { return ["Hold to high five. Release to fake.", ""]; }
  override ready(p: Player): number {
    const t = this.k.content().tooslow.main;
    return 1 - Math.max(p.dashCd / t.pause, p.stun / Math.max(t.fall, 0.01));
  }
  override score(p: Player): string { return String(Math.round(p.score)); }
}
