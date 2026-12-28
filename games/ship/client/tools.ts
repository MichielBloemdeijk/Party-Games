import * as THREE from "three";
import { el, setText } from "../../../core/client/dom.ts";
import { artName } from "../art.ts";
import { SIZES, plainPiece, trimOf, weightOf } from "../build.ts";
import { groupOf } from "../crates.ts";
import { GROUND, MOST, homeAt, upright } from "../home.ts";
import { C, isPart } from "../parts.ts";
import { MATERIALS, PAINT, PIECES, pieceOf, rotate, turnOf, type Turn, type Vec } from "../pieces.ts";
import { dot, cross, unit } from "../move.ts";
import { about, both, pickUp, poseOf, snapped, towards, undone, type Hand } from "../pose.ts";
import { Piece, type Order, type Placing, type Ship, type ShipState } from "../schema.ts";
import type { Content, Rules } from "../spec.ts";
import { asShip } from "./home.ts";
import { colorOfRoom } from "./hull.ts";
import type { Hands, Looker } from "./input.ts";
import { free } from "./kit.ts";
import { partName, type Pictures } from "./pictures.ts";
import { pieceView, pose, type PieceView } from "./pieces.ts";
import type { Hit } from "./ship.ts";
import { axes, cutOut, stickerMesh } from "./stickers.ts";
import type { ShipView } from "./view.ts";

export type Mode = "" | "stick" | "inside" | "outside" | "plan" | "ships" | "mail";
export interface Album { album: number[]; gold: string[]; small: string[] }
export interface Desk { state: ShipState; me: string; order(o: Order): void; content(): Content; album(): Album; tell(text: string): void; may(part: string): boolean }

/** Hold a button to go on. */
function steady(b: HTMLButtonElement, does: (again: boolean) => void): HTMLButtonElement {
  let timer = 0;
  const stop = () => { clearInterval(timer); timer = 0; };
  b.addEventListener("pointerdown", (e) => { e.preventDefault(); stop(); does(false); const start = performance.now(); timer = window.setInterval(() => { if (!b.isConnected) stop(); else if (performance.now() - start > 320) does(true); }, 60); });
  for (const t of ["pointerup", "pointerleave", "pointercancel"]) b.addEventListener(t, stop);
  // For keyboards and screen readers.
  b.addEventListener("click", (e) => { if (!e.detail) does(false); });
  return b;
}
const swap = (v: THREE.Vector3): Vec => [v.x, v.z, v.y];
const button = (text: string, onclick: () => void, title = "") => { const b = el("button", { onclick: () => { onclick(); b.blur(); }, title, ariaLabel: title || text }, text); return b; };

/** Everything that you hold in your hand to build: stickers, new pieces and pieces that you change. */
export class Tools implements Hands {
  mode: Mode = "";
  /** The sticker you hold. */
  art = 0;
  private size = 55;
  private spin = 0;
  private at: { x: number; y: number } | null = null;
  private ghost: THREE.Mesh | null = null;
  private fresh: { piece: Piece; hand: Hand; view: PieceView; shown: boolean; turned: boolean } | null = null;
  private chosen: { kind: "room" | "piece"; id: number } | null = null;
  private edit: { id: string; p: Piece; hand: Hand; send: number; sent: number } | null = null;
  private dragging = false;
  /** From your finger to the piece, so that it does not jump and you can see it. */
  private hold0: [number, number] = [0, 0];
  /** The colours take a lot of a small screen, so there they only open when you ask. */
  private colours = false;
  /** What two fingers turned and stretched, until it is enough for a step. */
  private pinch = { turn: 0, size: 0 };
  private snap = true;
  private frame = new THREE.Box3Helper(new THREE.Box3(), new THREE.Color("#ffd166"));
  private tray = document.getElementById("tray")!;
  private key = "";
  private stats = el("span", { className: "stats" });
  private view: ShipView;
  private look: Looker;
  private desk: Desk;
  private pics: Pictures;
  /** The next piece that comes from us is the one that we want to change. */
  private waits = false;
  onMode: () => void = () => {};

  constructor(view: ShipView, look: Looker, desk: Desk, pics: Pictures) {
    this.view = view; this.look = look; this.desk = desk; this.pics = pics;
    this.frame.visible = false;
    (this.frame.material as THREE.LineBasicMaterial).depthTest = false;
    this.frame.renderOrder = 9;
    view.scene.add(this.frame);
  }
  get free(): boolean { return this.mode !== ""; }
  get round(): boolean { return this.mode === "outside"; }
  get builds(): boolean { return this.mode === "inside" || this.mode === "outside"; }
  private get self() { return this.desk.state.players.get(this.desk.me)!; }
  /** A panel over the whole picture, with nothing to walk on. */
  get paper(): boolean { return this.mode === "plan" || this.mode === "ships" || this.mode === "mail"; }
  /** The planet that you walk on. */
  private get home() { return homeAt(this.desk.state, this.self.on); }
  /** What you build on and stick things to: the ship where you are, or a planet. */
  private get ship(): Ship | undefined { const h = this.home; return h ? asShip(this.desk.state.homes.get(h.id)!) : this.desk.state.ships.get(this.self.ship); }
  private get own(): boolean { return (this.home?.id ?? this.self.ship) === this.desk.me; }
  private place = 0;

  set(mode: Mode): void {
    const p = this.self, home = this.home;
    if (mode && ((p.on && !home) || (p.seat && !(home && mode === "mail"))) && mode !== "plan" && mode !== "ships") { this.desk.tell(p.seat ? "Stand up first." : "Go back to your ship first."); return; }
    if ((mode === "inside" || mode === "outside") && !this.own) { this.desk.tell(`You can only build on your own ${home ? "planet" : "ship"}. Stickers work everywhere.`); return; }
    this.let();
    this.mode = mode;
    this.place = p.on;
    this.view.pluses = mode === "inside" && !home;
    // The ground is where things go, so look at it.
    if (mode === "inside" && home) this.look.pitch = Math.min(this.look.pitch, -0.55);
    this.view.builds = this.builds && !!home;
    // A planet from above, starting where you are.
    if (mode === "outside" && home) this.view.orbit = { yaw: Math.atan2(p.y, p.x), pitch: Math.max(-1.1, Math.min(1.3, Math.asin(p.z / (Math.hypot(p.x, p.y, p.z) || 1)) + 0.2)), far: innerWidth < innerHeight ? 34 : 25, x: 0, y: 0, z: 0 };
    else if (mode === "outside") {
      const list = [...this.ship!.rooms.values()], x = list.reduce((n, r) => n + r.x, 0) / list.length, y = list.reduce((n, r) => n + r.y, 0) / list.length, wide = Math.max(...list.map((r) => Math.hypot(r.x - x, r.y - y))) * C;
      this.view.orbit = { yaw: 1.1, pitch: 0.5, far: 9 + wide * 1.5, x: x * C, y: y * C, z: 1.4 };
    } else this.view.orbit = null;
    this.key = "";
    this.onMode();
  }
  /** Lets go of everything. */
  let(): void {
    this.flush();
    this.fresh?.view.dispose();
    this.fresh = null; this.chosen = null; this.edit = null; this.dragging = false; this.art = 0;
    this.view.near.held = this.view.homes.near.held = null;
    this.hide();
    this.key = "";
  }
  /** One step back: from what you hold, to the tray, to walking. Returns false when there is nothing to leave. */
  back(): boolean {
    if (!this.mode) return false;
    if (this.fresh || this.chosen || this.art) this.let(); else this.set("");
    return true;
  }
  private hide(): void { if (this.ghost) { this.ghost.removeFromParent(); this.ghost.geometry.dispose(); this.ghost = null; } if (this.fresh) { this.fresh.view.obj.visible = false; this.fresh.shown = false; } }

  // ---------------------------------------------------------------- pointing

  private ray(x: number, y: number, skip = 0): Hit | null {
    const out = this.mode === "outside", ship = this.ship!, home = !!this.home;
    return this.view.work.hit(this.view.camera, (x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2, out ? 90 : home ? 14 : 9, (kind, id) => kind === "room" || (id !== skip && (!this.builds || home || ship.pieces.get(String(id))?.out === out)), out && !home);
  }
  private get thumbs(): boolean { return document.body.classList.contains("touch"); }
  /** What a finger points at. It is thick, so a small piece right next to it counts too. */
  private feel(x: number, y: number): Hit | null {
    const h = this.ray(x, y);
    if (!this.thumbs || h?.kind === "piece") return h;
    for (const r of [12, 24]) for (let i = 0; i < 8; i++) { const q = this.ray(x + Math.cos(i * 0.785) * r, y + Math.sin(i * 0.785) * r); if (q?.kind === "piece" && (!h || q.far < h.far + 0.6)) return q; }
    return h;
  }
  grab(x: number, y: number): boolean {
    if (!this.builds || this.fresh || this.chosen?.kind !== "piece") return false;
    const h = this.feel(x, y);
    this.dragging = h?.kind === "piece" && h.id === this.chosen.id;
    if (this.dragging) this.lift(x, y);
    return this.dragging;
  }
  /** Holding a finger on a piece picks it up at once, without tapping it first. */
  pick(x: number, y: number): boolean {
    if (!this.builds || this.fresh || this.dragging) return false;
    const h = this.feel(x, y);
    if (h?.kind !== "piece") return false;
    if (this.chosen?.kind !== "piece" || this.chosen.id !== h.id) { this.flush(); this.edit = null; this.view.work.held = null; this.chosen = { kind: "piece", id: h.id }; }
    this.lift(x, y);
    return (this.dragging = true);
  }
  private lift(x: number, y: number): void {
    const p = this.thumbs ? this.ship?.pieces.get(String(this.chosen!.id)) : undefined, o = this.view.work.obj, at = p && this.view.screen(o.localToWorld(new THREE.Vector3(p.x / 1000, p.z / 1000, p.y / 1000)));
    // Where it stands, but at least a thumb above yours.
    this.hold0 = at ? [Math.max(-90, Math.min(90, at.x - x)), Math.max(-90, Math.min(-34, at.y - y))] : [0, 0];
  }
  /** Two fingers turn and stretch what you hold. Returns false when you hold nothing. */
  squeeze(k: number, turn: number): boolean {
    const stick = this.mode === "stick" && this.art > 0;
    if (!stick && !(this.builds && (this.fresh || this.chosen?.kind === "piece"))) return false;
    const q = this.pinch;
    if (stick) { this.spin += turn; this.size = Math.max(12, Math.min(240, this.size * k)); return true; }
    q.turn += turn; q.size += Math.log(k) * 100;
    const step = this.snap ? Math.PI / 12 : Math.PI / 60, wide = this.snap ? 9 : 3, turns = Math.trunc(q.turn / step), sizes = Math.trunc(q.size / wide);
    if (turns) { q.turn -= turns * step; this.twist(2, turns); }
    if (sizes) { q.size -= sizes * wide; this.scale(sizes); }
    return true;
  }
  drag(x: number, y: number): void {
    x += this.hold0[0]; y += this.hold0[1];
    const e = this.begin(), h = e && this.ray(x, y, Number(e.id));
    if (!e || !h) return;
    this.lay(e.hand, h, e.p.what);
    Object.assign(e.p, poseOf(e.hand));
    e.send = 0;
  }
  drop(): void { this.dragging = false; if (this.edit) this.edit.send = 1; this.flush(); }
  hover(x: number, y: number): void { this.at = { x, y }; }
  tap(x: number, y: number): void {
    if (!this.ship) return;
    this.at = { x, y };
    if (this.mode === "stick") {
      const h = this.art ? this.ray(x, y) : null, s = h && this.sticker(h);
      if (s) this.desk.order({ k: "stick", ...s });
      return;
    }
    if (!this.builds) return;
    if (this.fresh) {
      const h = this.ray(x, y);
      if (!h) return;
      this.lay(this.fresh.hand, h, this.fresh.piece.what);
      this.waits = true;
      this.desk.order({ k: "put", ...plainPiece(Object.assign(this.fresh.piece, poseOf(this.fresh.hand))) });
      return;
    }
    const plus = !this.home && this.view.near.plusAt(this.view.camera, (x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2);
    if (plus) { this.onPlus(plus.x, plus.y); return; }
    const h = this.feel(x, y);
    this.flush();
    this.edit = null; this.view.work.held = null;
    this.chosen = h && (h.kind === "piece" || (this.mode === "inside" && !this.home)) ? { kind: h.kind, id: h.id } : null;
  }
  onPlus: (x: number, y: number) => void = () => {};
  turn(dx: number, dy: number, speed: number): void {
    const o = this.view.orbit;
    if (!o) { this.look.turn(-dx, -dy, speed * 0.8); return; }
    o.yaw += dx * speed; o.pitch = Math.max(-1.2, Math.min(1.5, o.pitch + dy * speed));
  }
  zoom(k: number): void { const o = this.view.orbit; if (o) o.far = Math.max(this.home ? 15 : 4, Math.min(this.home ? 46 : 40, o.far * k)); }
  wheel(d: number, shift: boolean): void {
    if (this.mode === "stick" && this.art) { if (shift) this.grow(-d); else this.spin += d * (Math.PI / 12); }
    else if (this.fresh || this.edit || this.chosen?.kind === "piece") { if (shift) this.scale(-d); else this.twist(2, d); }
    else this.zoom(d > 0 ? 1.1 : 0.9);
  }
  onKey(code: string): boolean {
    const does: Record<string, () => void> = {
      KeyR: () => (this.mode === "stick" ? (this.spin += Math.PI / 12) : this.twist(2, 1)), KeyT: () => this.twist(0, 1), KeyG: () => this.twist(1, 1), KeyM: () => this.change((p) => { p.flip = !p.flip; }),
      KeyC: () => this.copy(), Delete: () => this.remove(), Backspace: () => this.remove(), KeyZ: () => this.desk.order({ k: this.mode === "stick" ? "undo" : "back" }),
      Equal: () => (this.mode === "stick" ? this.grow(1) : this.scale(1)), Minus: () => (this.mode === "stick" ? this.grow(-1) : this.scale(-1)), BracketRight: () => this.raise(1), BracketLeft: () => this.raise(-1),
      KeyX: () => { this.snap = !this.snap; this.key = ""; },
    };
    if (!this.mode || this.paper || !does[code]) return false;
    does[code]();
    return true;
  }

  // ---------------------------------------------------------------- stickers

  private grow(d: number): void { this.size = Math.max(12, Math.min(240, Math.round(this.size * (d > 0 ? 1.12 : 1 / 1.12)))); }
  private sticker(h: Hit) {
    const l = this.view.work.local(h);
    if (!l) return null;
    let turn = this.spin;
    if (h.id === GROUND && this.home) {
      // On the ground of a planet too, wherever you stand on it.
      const [r, u] = axes([l.n.x, l.n.y, l.n.z], 0), f = new THREE.Vector3(0, 0, -1).transformDirection(this.view.camera.matrixWorld);
      turn += Math.atan2(-f.dot(new THREE.Vector3(...r)), f.dot(new THREE.Vector3(...u)));
    } else if (Math.abs(l.n.y) > 0.75) {
      // On a floor or ceiling the top is away from you.
      const o = this.view.work.surface(h)!.to, f = new THREE.Vector3(0, 0, -1).transformDirection(this.view.camera.matrixWorld), d = o.worldToLocal(h.point.clone().add(f)).sub(l.at);
      turn += Math.atan2(d.x, l.n.y > 0 ? d.z : -d.z);
    }
    const at = swap(l.at).map((v) => Math.round(v * 1000)), n = swap(l.n).map((v) => Math.round(v * 127));
    return { to: h.id, art: this.art, x: at[0], y: at[1], z: at[2], nx: n[0], ny: n[1], nz: n[2], turn: ((Math.round((turn / (Math.PI * 2)) * 256) % 256) + 256) % 256, size: Math.max(8, Math.min(600, Math.round(this.size / l.k))) };
  }

  // ---------------------------------------------------------------- pieces

  /** Puts what you hold on a surface. */
  private lay(hand: Hand, h: Hit, what: string): void {
    const o = this.view.work.obj, at = swap(o.worldToLocal(h.point.clone())), n = swap(o.worldToLocal(h.point.clone().add(h.n)).sub(o.worldToLocal(h.point.clone())).normalize());
    if (this.home) { this.stand(hand, at, n); return; }
    // Something that hangs has its own up, so it doesn't turn over on a ceiling.
    const hangs = what === "disco" && n[2] < -0.5;
    hand.n = hangs ? [0, 0, 1] : n;
    hand.at = this.snap ? snapped(at, n) : at;
  }
  /** On a planet: straight up, wherever that is. A new thing looks at you, and one that you drag keeps looking the same way. */
  private stand(hand: Hand, at: Vec, n: Vec): void {
    const up = unit(at), to = dot(n, up) > 0.86 ? up : n, f = this.fresh;
    if (f?.hand === hand && !f.turned) {
      const eye = this.view.camera.position;
      hand.rest = both(undone(towards(to)), upright(to, [eye.x - at[0], eye.z - at[1], eye.y - at[2]]));
    } else {
      const c = cross(hand.n, to), w = 1 + dot(hand.n, to), l = Math.hypot(...c, w);
      if (l > 0.01) hand.rest = both(undone(towards(to)), both([c[0] / l, c[1] / l, c[2] / l, w / l], both(towards(hand.n), hand.rest)));
    }
    hand.n = to; hand.at = at;
  }
  /** Starts changing the piece that is chosen. */
  private begin() {
    if (this.chosen?.kind !== "piece") return null;
    const id = String(this.chosen.id), p = this.ship?.pieces.get(id);
    if (!p) return null;
    if (this.edit?.id !== id) { const c = Object.assign(new Piece(), plainPiece(p), { on: p.on }); this.edit = { id, p: c, hand: this.home ? pickUp(c, this.upOf(c)) : pickUp(c), send: 0, sent: 0 }; }
    this.view.work.held = { id, p: this.edit.p };
    return this.edit;
  }
  /** Away from the ground, unless it hangs on the side of something. */
  private upOf(p: Placing): Vec { const u = unit([p.x, p.y, p.z]), q: Vec = rotate(turnOf(p), [0, 0, 1]); return dot(u, q) > 0.5 ? u : unit(q); }
  /** Changes the piece in your hand, or the one that is chosen. */
  private change(does: (p: Piece, hand: Hand) => void): void {
    const e = this.fresh ?? this.begin();
    if (!e) return;
    const piece = "piece" in e ? e.piece : e.p;
    does(piece, e.hand);
    Object.assign(piece, poseOf(e.hand));
    if (!("piece" in e)) e.send = performance.now() + 260;
  }
  private twist(axis: 0 | 1 | 2, d: number, again = false): void { if (this.fresh) this.fresh.turned = true; const a = (this.snap ? Math.PI / 12 : Math.PI / 60) * d * (again && this.snap ? 0.5 : 1); this.change((_, h) => { h.rest = both(about(axis, a), h.rest); }); }
  private scale(d: number): void { this.change((p) => { p.size = Math.max(SIZES[0], Math.min(SIZES[1], p.size + d * (this.snap ? 10 : 3))); }); }
  private raise(d: number): void { this.change((_, h) => { h.high = Math.max(-2, Math.min(4, h.high + d * (this.snap ? 0.05 : 0.02))); }); }
  private paint(color: number | null, look: number | null): void {
    const c = this.chosen, r = c?.kind === "room" ? this.ship?.rooms.get(String(c.id)) : null;
    if (r) { this.desk.order({ k: "paint", id: c!.id, color: color ?? r.color, look: look ?? r.look }); return; }
    this.change((p) => { if (color !== null) p.color = color; if (look !== null) p.look = look; });
    if (this.fresh) this.remake(); else if (this.edit) { this.edit.send = 1; this.flush(); }
    this.key = "";
  }
  private copy(): void {
    const p = this.edit?.p ?? (this.chosen?.kind === "piece" ? this.ship?.pieces.get(String(this.chosen.id)) : undefined);
    if (p) this.hold({ ...plainPiece(p) });
  }
  private remove(): void {
    const c = this.chosen, r = c?.kind === "room" ? this.ship?.rooms.get(String(c.id)) : null;
    if (this.fresh) { this.let(); return; }
    if (r) this.desk.order({ k: "remove", x: r.x, y: r.y }); else if (c) this.desk.order({ k: "drop", id: c.id });
    this.edit = null; this.view.work.held = null; this.chosen = null;
  }
  /** Drag a new piece out of the tray, straight to where it goes. */
  private pull(b: HTMLButtonElement, what: string): HTMLButtonElement {
    b.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse") return;
      // Next to the picture you pull to the side, above it you pull down.
      const box = this.tray.getBoundingClientRect(), beside = box.left > innerWidth / 3, id = e.pointerId, x = e.clientX, y = e.clientY, gone = new AbortController(), o = { signal: gone.signal };
      let out = false;
      addEventListener("pointermove", (v) => {
        if (v.pointerId !== id) return;
        const down = v.clientY - y, left = x - v.clientX;
        if (!out && (beside ? left > 14 && left > Math.abs(down) : down > 14 && down > Math.abs(left))) { out = true; this.hold({ what }); }
        if (out) this.hover(v.clientX, v.clientY - 54);
      }, o);
      addEventListener("pointerup", (v) => { if (v.pointerId !== id) return; gone.abort(); if (out && (beside ? v.clientX < box.left : v.clientY > this.tray.getBoundingClientRect().bottom)) this.tap(v.clientX, v.clientY - 54); }, o);
      addEventListener("pointercancel", (v) => { if (v.pointerId === id) gone.abort(); }, o);
    });
    return b;
  }
  /** Takes a new piece in your hand. */
  hold(o: Partial<Placing> & { what: string }): void {
    this.let();
    const piece = Object.assign(new Piece(), o, { out: this.mode === "outside" && !this.home }), rest: Turn = o.qw === undefined ? [0, 0, 0, 1] : pickUp(piece).rest;
    this.fresh = { piece, hand: { at: [0, 0, 0], n: [0, 0, 1], high: 0, rest }, view: null as never, shown: false, turned: false };
    this.remake();
  }
  private remake(): void {
    const f = this.fresh!;
    f.view?.dispose();
    f.view = pieceView(f.piece, this.view.colorOfShip(this.desk.state, this.desk.me, this.ship!), [...this.ship!.gold]);
    f.view.obj.visible = f.shown;
    this.view.work.obj.add(f.view.obj);
  }
  /** Sends what you changed, once you are done with it. */
  private flush(): void {
    const e = this.edit;
    if (!e?.send) return;
    e.send = 0; e.sent = performance.now();
    this.desk.order({ k: "set", id: Number(e.id), ...plainPiece(e.p) });
  }
  /** The server put down a piece of ours. */
  placed(id: number): void {
    if (!this.waits || !this.fresh) return;
    this.waits = false;
    this.let();
    this.chosen = { kind: "piece", id };
  }

  // ---------------------------------------------------------------- every frame

  update(now: number): void {
    // From outside the ship stays in the part of the screen that is free.
    this.view.shade = this.round && this.thumbs ? this.tray.getBoundingClientRect().bottom : 0;
    const ship = this.ship;
    this.tray.hidden = !this.mode || this.paper;
    const above = this.mode === "outside" && !!this.home;
    document.body.classList.toggle("above", above);
    if (above) {
      // The planet moves to where the tray leaves room for it.
      const r = this.tray.getBoundingClientRect(), wide = r.width > innerWidth * 0.6, to = wide ? { x: 0, y: r.bottom / 2 } : { x: (r.left - innerWidth) / 2, y: 0 }, s = this.view.aside;
      s.x += (to.x - s.x) * 0.15; s.y += (to.y - s.y) * 0.15;
    }
    if (!ship || !this.mode) { this.frame.visible = false; return; }
    if (this.mode !== "mail" && !this.paper && (this.self.on !== this.place || this.self.seat || (this.self.on && !this.home) || (this.builds && !this.own))) { this.set(""); return; }
    const e = this.edit;
    if (e) {
      if (e.send && now > e.send && !this.dragging) this.flush();
      // Shows our own version until the server has it too, or has refused it.
      const p = ship.pieces.get(e.id);
      if (!p) { this.edit = null; this.view.work.held = null; this.chosen = null; }
      else if (!e.send && !this.dragging && e.sent && (JSON.stringify(plainPiece(p)) === JSON.stringify(plainPiece(e.p)) || now - e.sent > 900)) { this.edit = null; this.view.work.held = null; }
    }
    const c = this.chosen;
    if (c && !(c.kind === "room" ? ship.rooms : ship.pieces).has(String(c.id))) this.chosen = null;
    this.preview();
    this.outline(ship);
    this.build(ship);
    if (this.builds && this.home) setText(this.stats, `${[...ship.pieces.values()].filter((p) => !pieceOf(p.what).war).length}/${MOST} things`);
    else if (this.builds) {
      const t = trimOf(ship, this.desk.content().flight.main), R = this.desk.content().world.main;
      setText(this.stats, `${ship.pieces.size}/${R.pieces} pieces · ${Math.round(weightOf(ship))}/${R.weight} kg · ${t.engines ? `${t.engines}/${R.engines} engines` : "no engine"}${Math.abs(t.lean) > 0.1 ? ` · pulls to the ${t.lean > 0 ? "left" : "right"}` : ""}`);
    }
  }
  private preview(): void {
    const at = this.at;
    if (!at || (this.view.renderer.domElement.matches(":hover") === false && !document.body.classList.contains("touch"))) { this.hide(); return; }
    if (this.fresh) {
      const h = this.ray(at.x, at.y), f = this.fresh;
      f.shown = f.view.obj.visible = !!h;
      if (h) { this.lay(f.hand, h, f.piece.what); Object.assign(f.piece, poseOf(f.hand)); pose(f.view.obj, f.piece); }
      return;
    }
    if (this.mode !== "stick" || !this.art || document.body.classList.contains("touch")) { this.hide(); return; }
    this.hide();
    const h = this.ray(at.x, at.y), s = h && this.sticker(h), on = h && this.view.work.surface(h), g = s && on && cutOut([s], on.on);
    if (g) { this.ghost = stickerMesh(g); this.ghost.renderOrder = 2; on!.to.add(this.ghost); }
  }
  private outline(ship: Ship): void {
    const c = this.chosen, o = this.view.work.obj, b = this.frame.box;
    this.frame.visible = false;
    if (!c) return;
    if (c.kind === "room") { const r = ship.rooms.get(String(c.id)); if (!r) return; b.set(new THREE.Vector3(r.x * C - 1.45, 0.02, r.y * C - 1.45), new THREE.Vector3(r.x * C + 1.45, 2.66, r.y * C + 1.45)); this.frame.visible = true; }
    else this.frame.visible = this.view.work.bounds(String(c.id), b);
    if (c.kind === "room") b.applyMatrix4(o.matrixWorld);
  }

  // ---------------------------------------------------------------- the tray

  private build(ship: Ship): void {
    const own = this.own, home = this.home, c = this.chosen, what = c?.kind === "piece" ? (this.edit?.p ?? ship.pieces.get(String(c.id))) : this.fresh?.piece, room = c?.kind === "room" ? ship.rooms.get(String(c.id)) : undefined;
    const album = this.desk.album(), key = [this.mode, own, home?.id, this.art, c?.kind, c?.id, what?.what, what?.color, what?.look, room?.color, room?.look, this.snap, album.album.length, this.desk.state.shared.length, this.desk.state.found.size, !!this.fresh, ship.hull.join(), this.thumbs, this.colours].join();
    if (key === this.key) return;
    const old = this.tray.querySelector(".strip, .slim")?.scrollLeft ?? 0, same = this.key.split(",")[0] === this.mode;
    this.key = key;
    const close = button("✕", () => this.set(""), "Close"), kids: Node[] = [];
    if (this.mode === "stick") {
      const strip = el("div", { className: "strip" }, ...album.album.map((n) => { const b = el("button", { className: n === this.art ? "on" : "", title: artName(n), ariaLabel: artName(n), onclick: () => { this.art = this.art === n ? 0 : n; this.spin = 0; b.blur(); } }, this.pics.art(n)); return b; }));
      const side = (i: number, name: string) => button(ship.hull[i] && ship.hull[i] === this.art ? `Take off the ${name}` : `Large on the ${name}`, () => this.desk.order({ k: "hull", side: i, art: ship.hull[i] === this.art ? 0 : this.art }), "A large one on the outside of your ship");
      kids.push(el("div", { className: "row" }, el("b", {}, this.art ? `${artName(this.art)}: tap where it goes` : "Pick a sticker"), close),
        el("div", { className: "row" }, ...(this.art ? [steady(el("button", { title: "Turn left", className: "turn" }, "⟲"), () => { this.spin -= Math.PI / 24; }), steady(el("button", { title: "Turn right", className: "turn" }, "⟳"), () => { this.spin += Math.PI / 24; }), steady(el("button", { title: "Smaller", className: "turn" }, "−"), () => this.grow(-1)), steady(el("button", { title: "Larger", className: "turn" }, "+"), () => this.grow(1)), ...(own && !home ? [side(0, "left"), side(1, "right")] : [])] : []),
          button("Undo", () => this.desk.order({ k: "undo" })), ...(own ? [button("Remove stickers from guests", () => this.desk.order({ k: "clean" }))] : [])), strip);
    } else {
      const snap = button(`Snap: ${this.snap ? "on" : "off"}`, () => { this.snap = !this.snap; }, "Straight places and steps of 15 degrees");
      if (what || room) {
        const swatches = el("div", { className: "row paint" }, ...PAINT.map((p, i) => { const b = el("button", { className: `swatch${(what ?? room)!.color === i ? " on" : ""}`, title: i ? p : "As it comes", ariaLabel: `Colour ${i}`, onclick: () => { this.paint(i, null); b.blur(); } }, i ? "" : "×"); b.style.background = p || (room ? colorOfRoom({ part: room.part, color: 0 }) : "#2f3850"); return b; }));
        const looks = el("div", { className: "row" }, ...MATERIALS.map((m, i) => { const b = button(m, () => this.paint(null, i)); b.classList.toggle("on", (what ?? room)!.look === i); return b; }));
        const t = (text: string, title: string, does: (again: boolean) => void) => steady(el("button", { title, ariaLabel: title, className: text.length === 1 ? "turn" : "" }, text), does);
        kids.push(el("div", { className: "row" }, el("b", {}, what ? `${PIECES[what.what].name}: ${this.fresh ? "tap where it goes" : this.thumbs ? "drag it, two fingers turn it" : "drag it"}` : partName(room!.part)), ...(this.thumbs ? [button("Done", () => this.let())] : []), close));
        if (what) kids.push(el("div", { className: "row" }, t("⟲", "Turn left", (a) => this.twist(2, -1, a)), t("⟳", "Turn right", (a) => this.twist(2, 1, a)), t("Tilt", "Tilt", (a) => this.twist(0, 1, a)), t("Roll", "Roll", (a) => this.twist(1, 1, a)), t("−", "Smaller", () => this.scale(-1)), t("+", "Larger", () => this.scale(1)), t("Down", "Lower", () => this.raise(-1)), t("Up", "Higher", () => this.raise(1)), button("Mirror", () => this.change((p) => { p.flip = !p.flip; })), snap));
        const war = !!what && pieceOf(what.what).war, copy = what && !this.fresh && !war ? [button("Copy", () => this.copy())] : [], gone = war ? [] : [button(this.fresh ? "Put it back" : what ? "Remove" : "Fold up this room", () => this.remove())];
        // On a phone everything is in one row that slides, so you keep seeing what you do.
        if (this.thumbs) {
          const row = what ? (kids.pop() as HTMLElement) : el("div", { className: "row" }), shows = this.colours || !what;
          for (const e of [row, swatches, looks]) e.classList.add("slim");
          const more = button("Colour", () => { this.colours = !this.colours; });
          more.classList.toggle("on", this.colours);
          if (what) row.insertBefore(more, row.children[6]);
          row.append(...copy, ...gone, button("Undo", () => this.desk.order({ k: "back" })));
          kids.push(row, ...(shows ? [swatches, looks] : []));
        } else kids.push(swatches, looks, el("div", { className: "row" }, ...copy, ...gone, button("Undo", () => this.desk.order({ k: "back" })), button("Done", () => this.let())));
      } else {
        // First the shapes, then the parts that you have.
        const plants = home ? Object.entries(PIECES).filter(([, d]) => d.home) : [];
        const list = Object.entries(PIECES).filter(([, d]) => d.shape || (d.part && this.desk.may(d.part))).sort((a, b) => Number(!!b[1].shape) - Number(!!a[1].shape));
        list.unshift(...plants);
        kids.push(el("div", { className: "row" }, el("b", {}, "Tap a thing to change it, or take a new one"), close), el("div", { className: "row" }, button(home ? (this.mode === "inside" ? "From above" : "Back to the ground") : this.mode === "inside" ? "Go outside" : "Go inside", () => this.set(this.mode === "inside" ? "outside" : "inside")), snap, button("Undo", () => this.desk.order({ k: "back" })), this.stats),
          el("div", { className: "strip" }, ...list.map(([id, d]) => this.pull(el("button", { title: d.name, onclick: () => this.hold({ what: id }) }, this.pics.piece(id), el("small", {}, d.name)), id))));
      }
    }
    this.tray.replaceChildren(...kids);
    const s = this.tray.querySelector(".strip, .slim");
    if (s && same) s.scrollLeft = old;
  }
}
/** May this person use a part? The server checks it too. */
export const mayUse = (state: ShipState, me: string, part: string, rules: Rules): boolean => isPart(part) && (!groupOf(part, rules) || state.shared.includes(part) || state.found.get(part) === me || (rules.shareNow && state.found.has(part)));
