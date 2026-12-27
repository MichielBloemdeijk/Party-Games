import * as THREE from "three";
import { play } from "../../../../core/client/audio.ts";
import { $, el, setText } from "../../../../core/client/dom.ts";
import { canPose, inFrame, photoCrown, photoPoints } from "../../rules/photo.ts";
import type { Fx, Player, Thing } from "../../schema.ts";
import type { HeroPose } from "../hero.ts";
import { G, mat, paint, put, shade, sign, sprite, still } from "../shapes.ts";
import { sound } from "../sounds.ts";
import { Stage, type Actor, type Place, type Shot } from "../stage.ts";

const HIGH = 6.4, WHITE = "#ffffff";
/** The stage of a school, seen from the side, with a photographer who doesn't wait. */
export class PhotoStage extends Stage {
  override readonly fixed = true;
  private corners = new THREE.Group();
  private camera3 = new THREE.Group();
  private light!: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private marks: THREE.Sprite[] = [];
  private pointer = sprite(0.7);
  private label = el("small");
  private index = el("b");
  private message = el("strong");
  private hint = el("small");
  private timer = el("b");
  private board = el("div", { id: "photo-board", hidden: true },
    el("div", {}, this.label, this.index),
    el("div", {}, this.message, this.hint), this.timer);
  private crown!: THREE.Group;
  private white = document.createElement("div");
  private album = document.createElement("div");
  private photos: HTMLElement[] = [];
  private eye = { x: 0, z: 3.4, d: 15 };
  private blink = 0;

  private frame(): Thing | undefined { return [...this.k.state().things.values()].find((t) => t.kind === "frame"); }
  build(): void {
    const m = this.k.mode(), root = this.root, R = this.k.state().r, g = new THREE.Group();
    for (let i = 0; i < 26; i++) put(g, G.box, mat(shade(m.floorColor, ((i * 37) % 7) / 100 - 0.03)), (i - 12.5) * ((R * 2 + 3) / 26), -0.25, 0, [(R * 2 + 3) / 26 - 0.03, 0.5, 5.4], false);
    put(g, G.box, mat(m.edgeColor), 0, -1.6, 2.72, [R * 2 + 3, 2.3, 0.1], false);
    put(g, G.box, mat(m.edgeColor), 0, -0.35, 0, [R * 2 + 3, 0.5, 5.3], false);
    for (let i = 0; i < 9; i++) put(g, G.ball, mat("#ffe9a8", { glow: 1 }), (i - 4) * ((R * 2 + 2) / 9), -0.75, 2.8, 0.16, false);
    // Curtains
    for (let i = 0; i < 40; i++) { const x = (i - 19.5) * 0.95; put(g, G.tube, mat(i % 2 ? shade(m.skyColor, -0.02) : shade(m.skyColor, 0.05)), x, 6.5, -2.9, [0.56, 14, 0.4], false); }
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) put(g, G.tube, mat(i % 2 ? "#b8344a" : "#cc4058"), s * (R + 0.9 + i * 0.75), 6, 0.6, [0.52, 14, 0.5], false);
    for (let i = 0; i < 26; i++) { const x = (i - 12.5) * 0.85, f = put(g, G.cone, mat(["#ff6b6b", "#ffd25e", "#5fb8ff", "#80ed99"][i % 4]), x, 8.4 - Math.sin((((i % 13) + 0.5) / 13) * Math.PI) * 1.3, -2.2, [0.3, 0.62, 0.06], false); f.rotation.z = Math.PI; }
    root.add(still(g));
    // What is in the picture
    for (const x of [-1, 1]) for (const y of [0, 1]) { const c = new THREE.Group(); c.userData = { x, y }; put(c, G.box, mat(WHITE, { glow: 0.8 }), -x * 0.45, 0, 0, [1, 0.12, 0.05], false); put(c, G.box, mat(WHITE, { glow: 0.8 }), 0, (y ? -1 : 1) * 0.45, 0, [0.12, 1, 0.05], false); this.corners.add(c); }
    this.light = new THREE.Mesh(G.box, paint("#fff3b8", 0.1)); root.add(this.light, this.corners);
    const c = this.camera3, wood = mat("#7a5638");
    put(c, G.box, mat("#23283a"), 0, 0, 0, [1.1, 0.8, 0.7]); put(c, G.tube, mat("#3a4360"), 0, 0, -0.45, [0.3, 0.4, 0.3]).rotation.x = Math.PI / 2; c.userData.bulb = put(c, G.ball, mat("#dff3ff", { glow: 0.3 }), 0.5, 0.6, 0, [0.25, 0.25, 0.25]); put(c, G.box, mat("#e0b34c"), 0.5, 0.42, 0, [0.12, 0.2, 0.12]);
    for (const [x, z] of [[-0.6, 0.3], [0.6, 0.3], [0, -0.6]]) { const l = put(c, G.tube, wood, x * 0.6, -1.2, z * 0.6, [0.06, 2, 0.06]); l.rotation.set(-z * 0.4, 0, x * 0.4); }
    c.position.set(0, -1.15, 5.2); root.add(c);
    this.pointer.material = sign("▲"); root.add(this.pointer);
    $("hud").append(this.board);
    const k = (this.crown = new THREE.Group()); put(k, G.tube, mat("#ffd23e", { metal: 0.3, glow: 0.25 }), 0, 0, 0, [0.34, 0.2, 0.34]); for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283; put(k, G.cone, mat("#ffd23e", { metal: 0.3, glow: 0.25 }), Math.cos(a) * 0.27, 0.22, Math.sin(a) * 0.27, [0.11, 0.26, 0.11]); } root.add(k);
    this.white.style.cssText = "position:fixed;inset:0;background:#fff;opacity:0;pointer-events:none;z-index:3";
    this.album.style.cssText = "position:fixed;pointer-events:none;z-index:4;display:flex;gap:8px;justify-content:center;flex-wrap:wrap;left:8px;bottom:8px;align-items:flex-end;transition:all .4s";
    document.body.append(this.white, this.album);
  }
  override dispose(): void { this.white.remove(); this.album.remove(); this.board.remove(); }

  override thing(t: Thing): THREE.Object3D | null {
    if (t.kind !== "box") return null;
    // The box is a step. Keep the people standing in front of it visible.
    const g = new THREE.Group(); put(g, G.box, mat("#e0a95c"), 0, -t.z / 2, -1.05, [t.r * 2, t.z, 1.3]); for (const y of [0.09, t.z - 0.09]) put(g, G.box, mat("#b67c3c"), 0, -y, -1.05, [t.r * 2 + 0.06, 0.16, 1.36], false);
    return g;
  }
  private showBoard(f: Thing, top: string): void {
    const s = this.k.state(), p = s.players.get(this.k.me), P = this.k.content().photo.main;
    this.board.hidden = s.phase !== "playing" || !p?.inGame;
    if (this.board.hidden || !p) return;
    const print = s.clock < 0, posing = !print && s.clock <= P.poseTime, mine = top === this.k.me;
    const points = photoPoints(p, f, P, this.k.content().world.main.size, mine);
    const bonus = f.n ? 2 : 1, locked = !p.pace;
    let title: string, detail: string;
    if (p.ghost) {
      title = "Behind the camera";
      detail = "Posing players are safe";
    } else if (!inFrame(p, f)) {
      title = print ? "Out of frame" : p.x < f.x ? "Get in frame  ▶" : "◀  Get in frame";
      detail = print ? "No points" : "Stand between the white lines";
    } else if (!p.hold) {
      title = print ? "Blurry!" : "Land before the flash";
      detail = print ? "No points" : "Aim for a head or the box";
    } else if (locked) {
      title = `Your pose  +${points}`;
      detail = print ? "In the album" : "Friends can climb on you";
    } else if (print) {
      title = `${mine ? "Highest head!" : "In the picture"}  +${points}`;
      detail = mine ? "Includes the crown bonus" : top ? `${s.players.get(top)?.name} took the crown` : "No crown this time";
    } else if (p.hold !== "floor") {
      title = `${mine ? "Highest head" : p.hold === "box" ? "On the box" : "On a head"}  +${points}`;
      detail = mine ? "Stay up for the crown" : `Go higher for the +${P.top * bonus} crown`;
    } else if (posing) {
      title = `Pose +${P.pose * bonus} or climb`;
      detail = `Floor +${points}  ·  On a head +${(P.low + P.head) * bonus}`;
    } else {
      title = f.n ? "Last photo counts double!" : "Climb on a friend";
      detail = P.poseTime ? `At ${P.poseTime}s, pose for +${P.pose * bonus} on the floor` : "The highest head gets a bonus";
    }
    setText(this.label, f.n ? "Double" : "Photo");
    setText(this.index, `${s.beat + (print ? 0 : 1)}/${P.photos}`);
    const clock = s.clock <= 3 ? (Math.ceil(s.clock * 10) / 10).toFixed(1) : Math.ceil(s.clock);
    setText(this.timer, print ? (p.ghost ? "" : points ? "✓" : "×") : `${clock}s`);
    setText(this.message, title);
    setText(this.hint, detail);
    this.board.classList.toggle("pose", posing);
    this.board.classList.toggle("printing", print);
    this.board.classList.toggle("locked", locked || (print && points > 0));
    this.board.classList.toggle("miss", print && !points && !p.ghost);
  }
  override player(a: Actor, p: Player, pose: HeroPose): void {
    const s = this.k.state(), f = this.frame(), look = s.clock < 0 && s.phase === "playing", soon = s.clock < 1.1 && s.phase === "playing";
    const down = Math.PI / 2;
    // Put the name on the shirt when someone else is standing on their head.
    a.own.head = look || p.meter ? [0.18, 0] : undefined;
    // Everybody smiles at the camera, and turns a little when walking.
    pose.aim = Math.abs(p.mx) > 0.8 && !look ? (p.mx > 0 ? 0.35 : Math.PI - 0.35) : down;
    if (!p.hold && p.stun <= 0) pose.body = "fall"; else if ((look || soon) && f && Math.abs(p.x - f.x) < f.r) { if (p.meter) pose.arms = "up"; else pose.body = "cheer"; }
    if (!p.pace) { pose.body = "cheer"; pose.arms = "up"; pose.flash = 0; return; }
    if (p.stun > 0) { pose.lean = 0.7; pose.body = "fall"; }
    // Whoever carries others has a hard time.
    if (p.meter && !look) pose.spin = Math.sin(this.time * 17 + a.x) * 0.06 * Math.min(4, p.meter);
    pose.flash = Math.max(pose.flash, Math.min(0.7, p.meter * 0.22));
  }

  override update(dt: number): void {
    super.update(dt);
    const s = this.k.state(), f = this.frame();
    if (!f) return;
    const live = s.phase === "playing", left = s.clock, look = left < 0, near = live && left < 3 && !look;
    for (const c of this.corners.children) { const { x, y } = c.userData; c.position.x += (f.x + x * f.r - c.position.x) * Math.min(1, dt * 7); c.position.y = y ? HIGH : 0.1; c.position.z = 0; c.scale.setScalar(near ? 1 + Math.max(0, (left % 1) - 0.7) : 1); }
    this.light.position.set(this.corners.children[0].position.x + f.r, HIGH / 2, -0.75); this.light.scale.set(f.r * 2, HIGH, 0.05); this.light.material.opacity = near ? 0.16 : 0.08; this.light.material.color.set(f.n === 1 ? "#ffd84a" : "#fff3b8");
    this.camera3.position.x += (f.x - this.camera3.position.x) * Math.min(1, dt * 4);
    this.blink = Math.max(0, this.blink - dt * 4); this.camera3.userData.bulb.scale.setScalar(0.25 + this.blink * 0.5 + (near ? 0.07 * Math.sin(this.time * 25) : 0));
    const id = look ? f.owner : photoCrown(s.players, f), a = this.k.actor(id);
    if (a && live && !look) a.own.head = [2.4, 0];
    this.showBoard(f, id);
    const me = this.k.actor(this.k.me);
    this.pointer.visible = live && !look && !!me?.alive && me.z < 0.3;
    if (me) this.pointer.position.set(me.x, me.z - 0.42, 0);
    let used = 0;
    if (live) for (const p of s.players.values()) if (p.alive && p.inGame && !p.pace) {
      if (used === this.marks.length) {
        const mark = sprite(0.82); mark.material = sign("✓", "#69ffc4");
        this.root.add(mark); this.marks.push(mark);
      }
      this.marks[used++].position.set(p.x, 0.15, 0.55);
    }
    this.marks.forEach((m, i) => { m.visible = i < used; });
    this.crown.visible = live && !!a; if (a) { this.crown.position.set(a.x, a.z + 1.95 * this.k.content().world.main.size + Math.sin(this.time * 4) * 0.05, a.y); this.crown.rotation.y = this.time * 1.5; }
    // At the end you get all the photos.
    const end = s.phase === "results", up = innerHeight > innerWidth;
    Object.assign(this.album.style, end ? { left: "8px", right: "8px", bottom: up ? "24px" : "10px" } : { left: up ? "10px" : "14px", right: "auto", bottom: "auto", top: up ? "165px" : "34%" }); if (end) this.album.style.top = "auto";
    this.photos.forEach((p, i) => { const last = i === this.photos.length - 1, w = end ? Math.min(150, (innerWidth - 40) / (up ? 4 : 7) - 8) : up ? 92 : Math.min(150, innerHeight * 0.24); p.style.display = end || (last && look) ? "" : "none"; p.style.width = `${w}px`; });
    if (s.phase === "lobby" || s.phase === "countdown") { for (const p of this.photos) p.remove(); this.photos = []; }
  }
  /** A real photo: the part of the screen inside the frame, right after it was drawn. */
  private snap(n: number): void {
    const game = document.getElementById("game") as HTMLCanvasElement | null, f = this.frame();
    if (!game || !f) return;
    const shot = this.last, x = f.x, r = f.r + 0.4;
    const p = this.k.state().players.get(this.k.me), content = this.k.content();
    const points = p?.alive ? photoPoints(p, f, content.photo.main, content.world.main.size, this.k.me === f.owner) : null;
    queueMicrotask(() => {
      const half = Math.tan((23 * Math.PI) / 180) * shot.d, wide = (half * innerWidth) / innerHeight, sx = game.width / innerWidth, px = (v: number) => (0.5 + (v - shot.x) / wide / 2) * innerWidth, py = (v: number) => (0.5 - (v - shot.z) / half / 2) * innerHeight;
      const l = Math.max(0, px(x - r)), t = Math.max(0, py(HIGH + 0.2)), w = Math.min(innerWidth, px(x + r)) - l, h = Math.min(innerHeight, py(-0.7)) - t;
      if (w < 20 || h < 20) return;
      const c = document.createElement("canvas"); c.width = 300; c.height = Math.round((300 * h) / w); c.getContext("2d")!.drawImage(game, l * sx, t * sx, w * sx, h * sx, 0, 0, c.width, c.height);
      c.style.cssText = "display:block;width:100%;border-radius:2px";
      const card = document.createElement("div"); card.style.cssText = `background:#fffdf6;padding:5px 5px 3px;text-align:center;color:#362547;font-size:13px;font-weight:850;border-radius:4px;box-shadow:0 6px 18px #0008;rotate:${((n * 37) % 9) - 4}deg;box-sizing:border-box`; card.append(c, points === null ? `#${n}` : `#${n}  +${points}`);
      this.album.append(card); this.photos.push(card);
    });
  }
  private last = { x: 0, z: 3, d: 15 };
  private pending = 0;

  override camera(at: Place, self: Player | undefined, overview: boolean): Shot {
    const s = this.k.state(), f = this.frame(), up = innerHeight > innerWidth, R = s.r, half = Math.tan((23 * Math.PI) / 180), aspect = innerWidth / innerHeight, fx = f?.x ?? 0, tall = HIGH + 2.6;
    // Fit the stage on a wide screen, the picture and yourself on a narrow one.
    const all = Math.max(tall / 2 / half, (R + 1.2) / half / aspect), most = up ? 23 : all, d = overview ? Math.max(all, 17) : Math.min(all, most), see = half * aspect * d;
    let x = 0;
    // Keep the frame between the thumb controls. Follow a player who still has to get there.
    if (!overview) {
      const room = Math.max(0, see * (up ? 1 : 0.5) - (f?.r ?? 0) - 0.45);
      x = fx - Math.max(-room, Math.min(room, fx));
      if (s.clock > 1.3 && self?.inGame) {
        const reach = see * (up ? 0.77 : 0.57);
        x = Math.max(at.x - reach, Math.min(at.x + reach, x));
      }
    }
    const z = up ? 4.4 : tall / 2 - 1;
    const e = this.eye; e.x += (x - e.x) * 0.1; e.d += (d - e.d) * 0.2; e.z = z;
    this.last = { x: e.x, z: e.z, d: e.d };
    if (this.pending && s.clock < 0 && this.pending === s.beat) { const n = this.pending; this.pending = 0; this.snap(n); }
    return { from: [e.x, e.z, e.d], to: [e.x, e.z, 0] };
  }
  override event(f: Fx): boolean {
    const F = this.k.fx, mine = "id" in f && f.id === this.k.me, near = mine ? 1 : 0.4, a = "id" in f ? this.k.actor(f.id) : undefined;
    if (f.k === "hit") { if (a) { a.flash = 0.6; a.hero.act("hit"); } F.burst(f.x, f.y + 0.8, 0.5, 6, WHITE, { speed: 4 }); play("hit", near, 1); if (mine) F.shake(0.2); return true; }
    if (f.k !== "do") return false;
    if (f.what === "push" || f.what === "miss") { a?.hero.act("throw"); play(f.what === "push" ? "dash" : "throw", near); }
    if (f.what === "pose") {
      if (mine) { sound("focus"); navigator.vibrate?.(25); }
      F.burst(f.x, f.y + 0.4, 0.35, 7, "#69ffc4", { speed: 2.4, up: 2.5, size: 0.12, life: 0.4 });
    }
    if (f.what === "step") { play("chip", near * 0.5); F.burst(f.x, f.y, 0.4, 4, "#ffe27a", { speed: 2, up: 2, size: 0.12 }); }
    if (f.what === "tick") sound("tick", 1, f.n === 1 ? 1.4 : 1);
    if (f.what === "aim" && this.k.state().phase === "playing") play("wall", 0.35);
    if (f.what === "flash") {
      sound("shutter", 1); this.blink = 1; this.pending = f.n;
      // First the picture, then the light.
      requestAnimationFrame(() => requestAnimationFrame(() => { this.white.style.transition = "none"; this.white.style.opacity = "0.9"; requestAnimationFrame(() => { this.white.style.transition = "opacity .55s"; this.white.style.opacity = "0"; }); }));
      navigator.vibrate?.(40);
    }
    if (f.what === "top") { play(mine ? "ko" : "wall", mine ? 1 : 0.5); for (const c of ["#ffd23e", WHITE, "#ff6b6b"]) F.burst(f.x, f.y + 1.6, 0.5, 9, c, { speed: 5, up: 7, size: 0.2, life: 0.9 }); }
    return true;
  }
  override buttons(p: Player): [string, string] {
    const s = this.k.state(), P = this.k.content().photo.main, f = this.frame();
    if (s.clock < 0 || !p.pace) return ["", ""];
    if (!f || s.clock > P.poseTime) return ["Jump", "Push"];
    return ["Jump", canPose(p, f) ? `Pose +${P.pose * (f.n ? 2 : 1)}` : ""];
  }
  override how(): [string, string] {
    const P = this.k.content().photo.main;
    return ["Jump", P.poseTime ? `Push, then Pose at ${P.poseTime}s` : "Push"];
  }
  override ready(p: Player, b: 0 | 1): number {
    const P = this.k.content().photo.main;
    return b && this.k.state().clock > P.poseTime ? 1 - p.dashCd / P.pause : 1;
  }
  override score(p: Player): string { return String(Math.round(p.score)); }
  override plate(p: Player): string {
    const s = this.k.state();
    if (s.clock >= 0) return "";
    const f = this.frame(), c = this.k.content();
    if (!f || !inFrame(p, f)) return "";
    const points = photoPoints(p, f, c.photo.main, c.world.main.size, s.players.get(f.owner) === p);
    return points ? `+${points}` : "×";
  }
}
