import * as THREE from "three";
import { el, setText } from "../../../core/client/dom.ts";
import { colorOf, skinOf } from "../../../core/client/character.ts";
import { hint, hintsNow, padOn } from "../../../core/client/pad.ts";
import { FREE_ART, artName } from "../art.ts";
import { COLS, ROWS, cellOf } from "./art.ts";
import { SIZES, plainPiece, trimOf, weightOf } from "../build.ts";
import { groupOf } from "../crates.ts";
import { GROUND, MOST, homeAt, upright } from "../home.ts";
import { isBridge } from "../bridge.ts";
import { roomAt } from "../deck.ts";
import { C, isPart } from "../parts.ts";
import { PIECES, pieceOf, rotate, turnOf, type Turn, type Vec } from "../pieces.ts";
import { dot, cross, unit } from "../move.ts";
import { about, both, pickUp, poseOf, snapped, towards, undone, type Hand } from "../pose.ts";
import { Piece, type Order, type Placing, type Ship, type ShipState } from "../schema.ts";
import type { Progress } from "../showcase.ts";
import type { Content, Rules } from "../spec.ts";
import { asShip } from "./home.ts";
import type { Hands, Looker } from "./input.ts";
import { yesAndBack } from "./pads.ts";
import { Popit, icon, type Pop } from "./popit.ts";
import { note, tick, unpeel } from "./sounds.ts";
import { partName, type Pictures } from "./pictures.ts";
import { pieceView, pose, type PieceView } from "./pieces.ts";
import type { Hit } from "./ship.ts";
import { axes, cutOut, sheet, stickerInk, stickerMesh } from "./stickers.ts";
import type { ShipView } from "./view.ts";
import { spotOnMe } from "./worn.ts";

/** The cross of a controller. It always turns and stretches, so nobody can give that another button. */
const CROSS = "D-pad";

export type Mode = "" | "pop" | "stick" | "inside" | "outside" | "plan" | "ships" | "mail" | "prizes";
/** How long your next sticker waits after a slap, so that you see the one that lands. */
const REST = 0.62, EYE = new THREE.PerspectiveCamera();
export interface Album { album: number[]; gold: string[]; small: string[]; progress?: Progress }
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
const TILT = new THREE.Quaternion();
const swap = (v: THREE.Vector3): Vec => [v.x, v.z, v.y];
const button = (text: string, onclick: () => void, title = "") => { const b = el("button", { onclick: () => { onclick(); b.blur(); }, tip: title, ariaLabel: title || text }, text); return b; };

/** Everything that you hold in your hand to build: stickers, new pieces and pieces that you change. */
export class Tools implements Hands, Pop {
  mode: Mode = "";
  /** The sticker you hold. */
  art = 0;
  private size = 55;
  private spin = 0;
  private at: { x: number; y: number } | null = null;
  private ghost: THREE.Mesh | null = null;
  private ghostKey = "";
  /** Your sticker on its way: up from the wall until the ship says that it is there. */
  private slap: { t: number; seen: number; n: THREE.Vector3; done: boolean } | null = null;
  /** Until when your sticker shakes its head, in seconds. */
  private nope = 0;
  private fresh: { piece: Piece; hand: Hand; view: PieceView; shown: boolean; turned: boolean } | null = null;
  private chosen: { kind: "room" | "piece"; id: number } | null = null;
  private edit: { id: string; p: Piece; hand: Hand; send: number; sent: number } | null = null;
  private dragging = false;
  /** From your finger to the piece, so that it does not jump and you can see it. */
  private hold0: [number, number] = [0, 0];
  /** What two fingers turned and stretched, until it is enough for a step. */
  private pinch = { turn: 0, size: 0 };
  private snap = true;
  private frame = new THREE.Box3Helper(new THREE.Box3(), new THREE.Color("#ffd166"));
  private tray = document.getElementById("tray")!;
  /** On a phone: whether the tray shows everything, and whether you put a sticker somewhere already. */
  private more = false; private told = false;
  private key = "";
  private stats = el("span", { className: "stats" });
  private view: ShipView;
  private look: Looker;
  private desk: Desk;
  private pics: Pictures;
  /** The next piece that comes from us is the one that we want to change. */
  private waits = false;
  onMode: () => void = () => {};
  /** The round menu. */
  readonly pop: Popit;
  /** The next piece with words on it says this. */
  private text = "HELLO";

  constructor(view: ShipView, look: Looker, desk: Desk, pics: Pictures) {
    this.view = view; this.look = look; this.desk = desk; this.pics = pics;
    this.frame.visible = false;
    (this.frame.material as THREE.LineBasicMaterial).depthTest = false;
    this.frame.renderOrder = 9;
    view.scene.add(this.frame);
    this.pop = new Popit(desk, this, pics);
  }
  get free(): boolean { return this.mode !== ""; }
  get round(): boolean { return this.mode === "outside"; }
  get builds(): boolean { return this.mode === "inside" || this.mode === "outside"; }
  private get self() { return this.desk.state.players.get(this.desk.me)!; }
  /** A panel over the whole picture, with nothing to walk on. */
  get paper(): boolean { return this.mode === "plan" || this.mode === "ships" || this.mode === "mail" || this.mode === "prizes"; }
  /** The planet that you walk on. */
  private get home() { return homeAt(this.desk.state, this.self.on); }
  /** What you build on and stick things to: the ship where you are, or a planet. */
  private get ship(): Ship | undefined { const h = this.home; return h ? asShip(this.desk.state.homes.get(h.id)!) : this.desk.state.ships.get(this.self.ship); }
  get own(): boolean { return (this.home?.id ?? this.self.ship) === this.desk.me; }
  get planet(): boolean { return !!this.home; }
  private place = 0;

  set(mode: Mode): void {
    const p = this.self, home = this.home;
    if (mode && ((p.on && !home) || (p.seat && !(home && mode === "mail"))) && mode !== "plan" && mode !== "ships" && mode !== "pop" && mode !== "prizes") { this.desk.tell(p.seat ? "Stand up first." : "Go back to your ship first."); return; }
    if ((mode === "inside" || mode === "outside") && !this.own) { this.desk.tell(`You can only build on your own ${home ? "planet" : "ship"}. Stickers work everywhere.`); return; }
    // The doll's house is always your own ship.
    if (mode === "plan" && (p.on || p.ship !== this.desk.me)) this.desk.order({ k: "home" });
    this.let();
    this.mode = mode;
    this.place = p.on;
    this.view.pluses = mode === "inside" && !home;
    // The ground is where things go, so look at it.
    if (mode === "inside" && home) this.look.pitch = Math.min(this.look.pitch, -0.55);
    this.view.builds = this.builds && !!home;
    // A planet from above, starting where you are.
    if (mode === "outside" && home) this.view.orbit = { yaw: Math.atan2(p.y, p.x), pitch: Math.max(-1.1, Math.min(1.3, Math.asin(p.z / (Math.hypot(p.x, p.y, p.z) || 1)) + 0.2)), far: innerWidth < innerHeight ? 40 : 33, x: 0, y: 0, z: 0 };
    else if (mode === "outside") {
      const list = [...this.ship!.rooms.values()], x = list.reduce((n, r) => n + r.x, 0) / list.length, y = list.reduce((n, r) => n + r.y, 0) / list.length, wide = Math.max(...list.map((r) => Math.hypot(r.x - x, r.y - y))) * C;
      this.view.orbit = { yaw: 1.1, pitch: 0.5, far: 11.5 + wide * 1.5, x: x * C, y: y * C, z: 0.2 };
    } else this.view.orbit = null;
    this.key = "";
    // The menu stays open while it brings you somewhere, and its first page belongs to a mode of its own.
    if (mode === "pop") this.pop.open("home"); else if (mode !== "stick" && mode !== "inside") this.pop.open(""); else if (this.pop.page === "home") this.pop.open("");
    this.onMode();
  }
  go(mode: Mode): void { this.set(mode); }
  /** Opens a page of the round menu, wherever you are. */
  openPage(mode: "stick" | "inside", page: "stickers" | "deco" | "things" | "paint"): void { if (this.mode !== mode) this.set(mode); if (this.mode === mode) this.pop.open(page); }
  take(what: string): void { this.pop.open(""); this.hold({ what }); }
  stickWith(art: number): void { this.art = art; this.spin = 0; this.pop.open(""); }
  undo(): void { this.desk.order({ k: this.mode === "stick" ? "undo" : "back" }); }
  /** What gets the paint: what you hold or tapped, and else the room where you are. */
  paints(): { color: number; look: number; theme: number | null; name: string; part?: string } | null {
    const ship = this.ship, c = this.chosen, p = this.fresh?.piece ?? (c?.kind === "piece" ? this.edit?.p ?? ship?.pieces.get(String(c.id)) : undefined);
    if (p) return { color: p.color, look: p.look, theme: null, name: PIECES[p.what].name };
    const r = ship?.rooms.get(String(c?.kind === "room" ? c.id : this.here()));
    return r && !this.home ? { color: r.color, look: r.look, theme: r.theme, part: r.part, name: isBridge(r) ? "The bridge" : partName(r.part) } : null;
  }
  /** The number of the room where you stand. */
  private here(): string { const d = this.view.near.deck, r = d && roomAt(d, this.self.x - d.ox, this.self.y)?.[1], ship = this.ship; return (r && ship && [...ship.rooms].find(([, q]) => q.x === r.x && q.y === r.y)?.[0]) || ""; }
  dress(theme: number): void { const c = this.chosen, id = c?.kind === "room" ? String(c.id) : this.here(), r = this.ship?.rooms.get(id); if (r) { this.desk.order({ k: "paint", id: Number(id), color: r.color, look: r.look, theme }); this.view.flashRoom(r.x, r.y); } }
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
    if (this.pop.page) { if (this.mode === "pop") this.set(""); else if (this.fresh || this.chosen || this.art) this.pop.open(""); else this.set("pop"); return true; }
    if (this.fresh || this.chosen || this.art) this.let(); else this.set("");
    return true;
  }
  private hide(): void { if (this.ghost) { this.ghost.removeFromParent(); this.ghost.geometry.dispose(); this.ghost = null; this.ghostKey = ""; } if (this.fresh) { this.fresh.view.obj.visible = false; this.fresh.shown = false; } }

  // ---------------------------------------------------------------- pointing

  private ray(x: number, y: number, skip = 0): Hit | null {
    const out = this.mode === "outside", ship = this.ship!, home = !!this.home;
    return this.view.work.hit(this.view.camera, (x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2, out ? 90 : home ? 14 : 9, (kind, id) => kind === "room" || (id !== skip && (!this.builds || home || ship.pieces.get(String(id))?.out === out)), out && !home, this.mode === "stick" && this.art > 0);
  }
  /** Where something goes when you point there. With neat places on, a poster finds the wall, a lantern the ceiling and a plant the floor. */
  private spot(x: number, y: number, what: string, skip = 0): Hit | null {
    const h = this.ray(x, y, skip), def = pieceOf(what);
    if (!h || !def.deco || !this.snap || this.home || this.mode !== "inside") return h;
    const up = h.n.y, only = (kind: string, id: number) => kind === "room" || id !== skip, from = h.point.clone().addScaledVector(h.n, 0.12);
    if (def.wall) {
      // Under the beam along the ceiling, and above the floor.
      const base = this.view.work.obj.position.y, top = def.text || what === "fairy" || what === "bunting" ? 2.26 : 2.05;
      if (Math.abs(up) < 0.6) {
        const y = Math.min(top, Math.max(0.35, h.point.y - base)) + base;
        if (Math.abs(y - h.point.y) < 0.01) return h;
        const w = this.view.work.along(h.point.clone().setY(y).addScaledVector(h.n.clone().setY(0).normalize(), 0.5), h.n.clone().setY(0).normalize().negate(), 3, only);
        return w && Math.abs(w.n.y) < 0.6 ? w : h;
      }
      const to = this.view.camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize();
      from.y = Math.min(top, Math.max(0.7, from.y - base)) + base;
      const w = this.view.work.along(from, to, 6, only);
      return w && Math.abs(w.n.y) < 0.6 ? w : h;
    }
    const way = def.hangs ? 1 : -1;
    if (up * way < -0.6) return h;
    from.addScaledVector(h.n, 0.25);
    const w = this.view.work.along(from, new THREE.Vector3(0, way, 0), 4, only);
    return w && w.n.y * way < -0.6 ? w : h;
  }
  private get thumbs(): boolean { return document.body.classList.contains("touch"); }
  /** What a finger points at. It is thick, so a small piece right next to it counts too. */
  private feel(x: number, y: number): Hit | null {
    const h = this.ray(x, y);
    if ((!this.thumbs && !padOn()) || h?.kind === "piece") return h;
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
    const e = this.begin(), h = e && this.spot(x, y, e.p.what, Number(e.id));
    if (!e || !h) return;
    this.lay(e.hand, h, e.p.what);
    Object.assign(e.p, poseOf(e.hand));
    e.send = 0;
  }
  /** Do you hold something that can turn? */
  get holds(): boolean { return this.mode === "stick" ? this.art > 0 : this.builds && (!!this.fresh || this.chosen?.kind === "piece"); }
  /** Do you carry a piece that was there already? */
  get carries(): boolean { return this.dragging; }
  /** The trigger of a controller. It picks up what you chose, wherever you look, and the next time it puts that down. Another piece at the dot is chosen first. */
  pull(x: number, y: number): void {
    if (this.dragging) { this.drop(); return; }
    const c = this.chosen, h = this.builds && !this.fresh && c?.kind === "piece" ? this.feel(x, y) : null;
    if (c?.kind !== "piece" || !this.builds || this.fresh || (h?.kind === "piece" && h.id !== c.id)) { this.tap(x, y); return; }
    this.hold0 = [0, 0]; this.dragging = true;
  }
  /** One step to the side or in size, with the cross of a controller. */
  nudge(side: number, up: number, again: boolean): void {
    if (this.mode === "stick") { this.spin -= side * (Math.PI / 24); if (up) this.grow(up); return; }
    if (side) this.twist(2, -side, again); if (up) this.scale(up);
  }
  drop(): void { this.dragging = false; if (this.edit) this.edit.send = 1; this.flush(); }
  hover(x: number, y: number): void { this.at = { x, y }; }
  tap(x: number, y: number): void {
    if (!this.ship) return;
    this.at = { x, y };
    if (this.mode === "stick") {
      const h = this.ray(x, y);
      if (!this.art) { this.lift2(x, y, h); return; }
      // Somebody who stands in front of it gets the sticker.
      const who = this.view.person(x, y, h?.far ?? 5);
      if (who) { const { id, far, ...at } = who; void far; this.desk.order({ k: "wear", id, art: this.art, ...at, turn: this.turned, size: Math.max(8, Math.min(60, Math.round(this.size * 0.45))) }); return; }
      const now = performance.now() / 1000;
      if (!h || h.loose) { this.nope = now + 0.45; note(190, 0.09, "square", 150); setTimeout(() => note(150, 0.14, "square", 110), 110); this.desk.tell(h ? "That moves. It will not stick there." : "Too far away."); this.show(h, x, y); return; }
      this.clear(h);
      const s = this.sticker(h);
      if (s && (!this.slap || this.slap.done)) { this.show(h, x, y); const l = this.view.work.local(h)!; this.slap = { t: now, seen: this.last(), n: l.n, done: false }; this.told = true; this.view.swat(colorOf(this.self), h.point, h.n, this.size / 200); this.desk.order({ k: "stick", ...s }); }
      return;
    }
    if (!this.builds) return;
    if (this.fresh) {
      const h = this.spot(x, y, this.fresh.piece.what);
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
  /** Moves a hit away from what would cover the sticker there, like the wooden corner under a beam. */
  private clear(h: Hit): void {
    if (this.home || h.kind !== "room") return;
    const half = this.size / 200, away = 0.4, [r, u] = axes([h.n.x, h.n.y, h.n.z], 0), R = new THREE.Vector3(...r), U = new THREE.Vector3(...u), c = EYE; c.fov = 90; c.aspect = 1; c.near = 0.01; c.far = 1; c.updateProjectionMatrix();
    for (let step = 0; step < 4; step++) {
      c.position.copy(h.point).addScaledVector(h.n, away); c.up.copy(U); c.lookAt(h.point); c.updateMatrixWorld();
      let over = 0, x = 0, y = 0; for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283, px = Math.cos(a) * 0.75, py = Math.sin(a) * 0.75, q = this.view.work.hit(c, (px * half) / away, (py * half) / away, 1); if (q && q.point.clone().sub(h.point).dot(h.n) > 0.07) { over++; x -= px; y -= py; } }
      const l = Math.hypot(x, y); if (over < 2 || l < 0.1) return;
      const side = new THREE.Vector3().setFromMatrixColumn(c.matrixWorld, 0); h.point.addScaledVector(side, (x / l) * half * 0.35).addScaledVector(U, (y / l) * half * 0.35);
    }
  }
  onPlus: (x: number, y: number) => void = () => {};
  private get turned(): number { return ((Math.round((this.spin / (Math.PI * 2)) * 256) % 256) + 256) % 256; }
  /** Takes a sticker off the wall, and gives it to you to stick somewhere else. */
  private lift2(x: number, y: number, h: Hit | null): void {
    const l = h && this.view.work.local(h), ship = this.ship!;
    if (!h || !l) return;
    let got = "", size = 0;
    for (const [id, s] of ship.stickers) {
      if (s.to !== h.id || (s.nx * l.n.x + s.ny * l.n.z + s.nz * l.n.y) / 127 < 0.6 || Math.hypot(s.x / 1000 - l.at.x, s.y / 1000 - l.at.z, s.z / 1000 - l.at.y) > s.size / 210) continue;
      got = id; size = s.size * l.k;
    }
    const s = ship.stickers.get(got);
    if (!s) return;
    if (!this.own && this.desk.state.ships.get(this.self.ship) && ship.authors[s.by] !== this.desk.me) { this.desk.tell("Somebody else stuck that one here."); return; }
    this.desk.order({ k: "peel", id: got }); unpeel(9);
    if (this.desk.album().album.includes(s.art) || FREE_ART.includes(s.art)) { this.art = s.art; this.size = Math.max(12, Math.min(240, size)); this.spin = 0; }
  }
  /** A sticker on yourself. */
  private onMe(head: boolean): void { const p = this.self, s = spotOnMe(colorOf(p), skinOf(this.desk.content() as never, p), head); if (!s || !this.art) return; const { far, ...at } = s; void far; this.desk.order({ k: "wear", id: this.desk.me, art: this.art, ...at, turn: this.turned, size: head ? 24 : 20 }); }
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
    // A new thing on a wall hangs with its top up, and one on the floor looks at you.
    const f = this.fresh;
    if (f?.hand !== hand || f.turned) return;
    if (Math.abs(n[2]) < 0.6) { if (pieceOf(what).wall) hand.rest = both(undone(towards(n)), upright(n, [0, 0, 1])); }
    else if (!hangs) {
      const eye = o.worldToLocal(this.view.camera.position.clone()), a = Math.atan2(eye.z - at[1], eye.x - at[0]), k = this.snap ? (Math.round(a / (Math.PI / 4)) * Math.PI) / 4 : a;
      hand.rest = both(undone(towards(hand.n)), upright(hand.n, [Math.cos(k), Math.sin(k), 0]));
    }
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
  paint(color: number | null, look: number | null): void {
    const c = this.chosen, id = c?.kind === "room" ? c.id : !c && !this.fresh && !this.home ? Number(this.here()) : 0, r = id ? this.ship?.rooms.get(String(id)) : null;
    if (r) { this.desk.order({ k: "paint", id, color: color ?? r.color, look: look ?? r.look }); return; }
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
    this.dragging = false;
    if (this.fresh) { this.let(); return; }
    if (r) this.desk.order({ k: "remove", x: r.x, y: r.y }); else if (c) this.desk.order({ k: "drop", id: c.id });
    this.edit = null; this.view.work.held = null; this.chosen = null;
  }
  /** Takes a new piece in your hand. */
  hold(o: Partial<Placing> & { what: string }): void {
    this.let();
    if (pieceOf(o.what).text) o = { text: this.text, ...o };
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
    this.view.makes = !this.home && !this.self.seat && (this.mode === "stick" || this.mode === "inside");
    this.view.shade = this.round && this.thumbs ? this.tray.getBoundingClientRect().bottom : 0;
    const ship = this.ship;
    this.tray.hidden = !this.mode || this.paper || this.mode === "pop";
    this.pop.update();
    const above = this.mode === "outside" && !!this.home;
    document.body.classList.toggle("above", above);
    if (above) {
      // The planet moves to where the tray leaves room for it.
      const r = this.tray.getBoundingClientRect(), y = this.thumbs ? r.bottom / 2 : (r.top - innerHeight) / 2;
      this.view.planetOffset += (y - this.view.planetOffset) * 0.15;
    }
    if (!ship || !this.mode) { this.frame.visible = false; return; }
    if (this.mode !== "mail" && this.mode !== "pop" && !this.paper && (this.self.on !== this.place || this.self.seat || (this.self.on && !this.home) || (this.builds && !this.own))) { this.set(""); return; }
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
    if (this.builds && this.home) { const n = [...ship.pieces.values()].filter((p) => !pieceOf(p.what).war).length; setText(this.stats, n > MOST * 0.8 ? `Room for ${MOST - n} more` : ""); }
    else if (this.builds) {
      const t = trimOf(ship, this.desk.content().flight.main), R = this.desk.content().world.main;
      // Only when it matters: a scale that tips, or the room that is left.
      const w = weightOf(ship) / R.weight, left = R.pieces - ship.pieces.size, tips = Math.abs(t.lean) > 0.1;
      setText(this.stats, !t.engines ? "No engine yet" : w > 0.85 ? (w >= 1 ? "Too heavy" : "Almost too heavy") : left <= R.pieces * 0.15 ? `Room for ${left} more` : tips ? `Pulls to the ${t.lean > 0 ? "left" : "right"}` : "");
      this.stats.classList.toggle("scale", w > 0.85 || tips); this.stats.style.setProperty("--tip", `${Math.max(-14, Math.min(14, tips ? -t.lean * 40 : w >= 1 ? 14 : 8))}deg`);
    }
  }
  /** The number of the newest sticker here. */
  private last(): number { let n = 0; for (const k of this.ship!.stickers.keys()) n = Math.max(n, Number(k)); return n; }
  /** Shows your sticker on what you point at, or in the air in front of it when it can't stick there. */
  private show(h: Hit | null, x: number, y: number): void {
    const free = !h || h.loose, s = !free && this.sticker(h), key = free ? `air${this.art},${Math.round(this.size)}` : JSON.stringify(s);
    if (key !== this.ghostKey || !this.ghost) {
      this.hide(); this.ghostKey = key;
      const on = s ? this.view.work.surface(h!) : null, g = free ? sheet(this.art, this.size / 200, 6) : s && on && cutOut([s], on.on);
      if (!g) return;
      this.ghost = stickerMesh(g); this.ghost.renderOrder = 2; (free ? this.view.scene : on!.to).add(this.ghost);
    }
    if (free) {
      // You hold it, and it hangs a little loose.
      const c = this.view.camera, d = new THREE.Vector3((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2, 0.5).unproject(c).sub(c.position).normalize(), t = performance.now() / 1000, shake = this.nope > t ? Math.sin(t * 60) * 0.35 * ((this.nope - t) / 0.45) : 0;
      this.ghost.position.copy(c.position).addScaledVector(d, Math.min(0.95, Math.max(0.5, (h?.far ?? 2.4) - 0.25))); this.ghost.scale.setScalar(Math.min(1, 22 / this.size));
      this.ghost.quaternion.copy(c.quaternion).multiply(TILT.setFromEuler(new THREE.Euler(-0.25, 0.2 + Math.sin(t * 2) * 0.08, this.spin + Math.sin(t * 2.7) * 0.05 + shake)));
    }
  }
  private preview(): void {
    const w = this.slap, t = performance.now() / 1000;
    if (w && this.mode === "stick") {
      if (!w.done && this.last() > w.seen) { w.done = true; w.t = t; this.hide(); }
      if (w.done ? t - w.t > REST : t - w.t > 0.9) this.slap = null;
      // It comes loose from the wall, ready to hit it.
      else { if (!w.done && this.ghost) this.ghost.position.copy(w.n).multiplyScalar(0.14 * Math.sin(Math.min(1, (t - w.t) / 0.09) * 1.571)); return; }
    } else this.slap = null;
    const at = this.at;
    if (!at || (this.view.renderer.domElement.matches(":hover") === false && !padOn() && !document.body.classList.contains("touch"))) { this.hide(); return; }
    if (this.fresh) {
      const f = this.fresh, h = this.spot(at.x, at.y, f.piece.what);
      f.shown = f.view.obj.visible = !!h;
      if (h) { this.lay(f.hand, h, f.piece.what); Object.assign(f.piece, poseOf(f.hand)); pose(f.view.obj, f.piece); }
      return;
    }
    if (this.mode !== "stick" || !this.art || (document.body.classList.contains("touch") && this.nope < t)) { this.hide(); return; }
    this.show(this.ray(at.x, at.y), at.x, at.y);
  }
  private outline(ship: Ship): void {
    const c = this.chosen, o = this.view.work.obj, b = this.frame.box;
    this.frame.visible = false;
    if (!c) return;
    if (c.kind === "room") { const r = ship.rooms.get(String(c.id)); if (!r) return; b.set(new THREE.Vector3(r.x * C - 1.45, 0.02, r.y * C - 1.45), new THREE.Vector3(r.x * C + 1.45, 2.66, r.y * C + 1.45)); this.frame.visible = true; }
    else this.frame.visible = this.view.work.bounds(String(c.id), b);
    if (c.kind === "room") b.applyMatrix4(o.matrixWorld);
  }

  // ---------------------------------------------------------------- what you do with it

  /** What the buttons of a controller do now. */
  private buttons(name: string, there: boolean): HTMLElement {
    const does: [string, string][] = this.mode === "stick" ? (this.art ? [["F", "Stick it on"], ["Z", "Undo"]] : [["F", "Peel one off"], ["Z", "Undo"]])
      : this.holds ? [["F", there ? (this.dragging ? "Let go" : "Pick it up") : "Put it down"], ["Delete", there ? "Take away" : "Put it back"], ["Z", "Undo"]] : [["F", "Choose"], ["Z", "Undo"]];
    return el("p", { className: "pads" }, ...(name ? [name] : []), ...does.map(([key, text]) => el("span", {}, el("kbd", {}, hint(key)), text)), ...(this.holds ? [el("span", {}, el("kbd", {}, CROSS), "Turn, size")] : this.round ? [el("span", {}, el("kbd", {}, CROSS), "Closer")] : []), el("span", {}, el("kbd", {}, hint("Left click")), "More"), el("span", {}, el("kbd", {}, hint(yesAndBack()[1])), "Back"));
  }

  /** The round buttons under your hand. */
  private build(ship: Ship): void {
    const own = this.own, home = this.home, c = this.chosen, what = c?.kind === "piece" ? (this.edit?.p ?? ship.pieces.get(String(c.id))) : this.fresh?.piece, room = c?.kind === "room" ? ship.rooms.get(String(c.id)) : undefined, page = this.pop.page;
    const key = [this.mode, own, home?.id, this.art, c?.kind, c?.id, what?.what, what?.text, room?.part, this.snap, this.more, this.told, !!this.fresh, ship.hull.join(), this.thumbs, page, padOn(), hintsNow(), this.dragging, this.self.worn.length > 0].join();
    if (key === this.key) return;
    const fresh = this.key.split(",")[0] !== this.mode || !this.tray.children.length;
    this.key = key;
    this.tray.classList.toggle("covered", !!page);
    const b = (name: string, title: string, does: () => void, on = false) => { const q = el("button", { tip: title, ariaLabel: title, className: `r${on ? " on" : ""}`, onclick: () => { tick(700); does(); q.blur(); } }, icon(name)); return q; };
    const t = (name: string, title: string, does: (again: boolean) => void) => steady(el("button", { tip: { name: title, repeat: true }, ariaLabel: title, className: "r" }, icon(name)), does);
    const word = (label: string, does: () => void, on = false) => { const q = button(label, () => { tick(700); does(); }); q.classList.toggle("on", on); return q; };
    const pic = (node: Node, title: string, does: () => void) => { const q = el("button", { className: "r pick", tip: title, ariaLabel: title, onclick: () => { does(); q.blur(); } }, node); return q; };
    const undo = b("undo", "Undo", () => this.undo()), done = (does: () => void) => { const q = b("ok", "Done", does); q.classList.add("go"); return q; }, say = (text: string) => padOn() ? this.buttons(what ? PIECES[what.what].name : room ? (isBridge(room) ? "The bridge" : partName(room.part)) : "", !!what && !this.fresh) : el("p", {}, text), row = (...k: Node[]) => el("div", { className: "row" }, ...k);
    // On a phone: what you need all the time, with a word below it. The rest waits behind a button.
    const w = (word: string, q: HTMLElement) => el("label", { className: "w" }, q, el("small", {}, word)), more = () => w(this.more ? "Less" : "More", b(this.more ? "up" : "down", this.more ? "Less" : "More", () => { this.more = !this.more; this.key = `${this.mode},`; }, this.more)), rest = (...k: Node[]) => (this.more && k.length ? [row(...k)] : []);
    if (!what && !this.art && !room) this.more = false;
    const kids: Node[] = [];
    if (this.thumbs && (this.mode === "stick" ? this.art : what && !pieceOf(what.what).text)) {
      if (this.mode === "stick") {
        if (!this.told) kids.push(say("Tap where it goes"));
        kids.push(row(w("Stickers", pic(this.pics.art(this.art), "Open the sticker book", () => this.pop.open("stickers"))), w("Turn", t("right", "Turn", () => { this.spin -= Math.PI / 24; })), w("Size", t("plus", "Size", () => { this.size = this.size >= 236 ? 24 : Math.min(240, Math.round(this.size * 1.15)); })), w("Undo", undo), w("Done", done(() => { this.art = 0; this.hide(); this.pop.open("stickers"); })), more()),
          ...rest(w("Smaller", t("minus", "Smaller", () => this.grow(-1))), w("Turn", t("left", "Turn left", () => { this.spin += Math.PI / 24; })), w("My head", b("head", "On my head", () => this.onMe(true))), w("My chest", b("me", "On my chest", () => this.onMe(false)))));
      } else {
        const war = pieceOf(what!.what).war; if (this.fresh) kids.push(say("Tap where it goes"));
        kids.push(row(w("Turn", t("right", "Turn", (a) => this.twist(2, -1, a))), w("Size", t("plus", "Size", () => (what!.size >= SIZES[1] ? this.change((p) => { p.size = SIZES[0]; }) : this.scale(1)))), w("Undo", undo), ...(war ? [] : [w("Away", b("trash", this.fresh ? "Put it back" : "Take it away", () => this.remove()))]), w("Done", done(() => this.let())), more()),
          ...rest(w("Colour", b("paint", "Colour and material", () => this.pop.open("paint"))), ...(this.fresh || war ? [] : [w("One more", b("copy", "One more", () => this.copy()))]), w("Mirror", b("mirror", "Mirror it", () => this.change((p) => { p.flip = !p.flip; }))), w("Neat", b("snap", "Neat places and steps", () => { this.snap = !this.snap; }, this.snap)), w("Smaller", t("minus", "Smaller", () => this.scale(-1)))),
          ...rest(w("Tilt", t("tilt", "Tilt", (a) => this.twist(0, 1, a))), w("Roll", t("roll", "Roll", (a) => this.twist(1, 1, a))), w("Lower", t("down", "Lower", () => this.raise(-1))), w("Higher", t("up", "Higher", () => this.raise(1)))));
      }
    } else if (this.mode === "stick") {
      const book = pic(this.pics.art(this.art || FREE_ART[0]), "Open the sticker book", () => this.pop.open("stickers"));
      if (this.art) {
        const side = (i: number, name: string) => word(ship.hull[i] && ship.hull[i] === this.art ? `Off the ${name} side` : `Big, ${name} side`, () => this.desk.order({ k: "hull", side: i, art: ship.hull[i] === this.art ? 0 : this.art }), ship.hull[i] === this.art);
        kids.push(say(this.thumbs ? "Tap where it goes. Two fingers turn and stretch." : "Click where it goes. The wheel turns it."), row(book, t("left", "Turn left", () => { this.spin += Math.PI / 24; }), t("right", "Turn right", () => { this.spin -= Math.PI / 24; }), t("minus", "Smaller", () => this.grow(-1)), t("plus", "Larger", () => this.grow(1)), b("head", "On my head", () => this.onMe(true)), b("me", "On my chest", () => this.onMe(false)), undo, done(() => { this.art = 0; this.hide(); this.pop.open("stickers"); })), ...(own && !home && !this.thumbs ? [row(side(0, "left"), side(1, "right"))] : []));
      } else kids.push(say("Tap a sticker to peel it off."), row(book, undo, ...(this.self.worn.length ? [b("me", "Take everything off me", () => this.desk.order({ k: "wipe" }))] : []), ...(own ? [b("clean", "Take off what guests stuck", () => this.desk.order({ k: "clean" }))] : []), done(() => this.set(""))));
    } else if (what) {
      const war = pieceOf(what.what).war;
      kids.push(say(`${PIECES[what.what].name}. ${this.fresh ? (this.thumbs ? "Tap where it goes." : "Click where it goes.") : "Drag it anywhere."}`));
      if (pieceOf(what.what).text) {
        const i = el("input", { value: what.text, maxLength: 14, className: "words", ariaLabel: "What it says", placeholder: "Your words" });
        i.onkeydown = (e) => { e.stopPropagation(); if (e.key === "Enter") i.blur(); };
        i.onchange = () => { this.text = i.value.trim() || "HELLO"; this.change((p) => { p.text = this.text; }); if (this.fresh) this.remake(); else if (this.edit) { this.edit.send = 1; this.flush(); } };
        kids.push(row(i));
      }
      kids.push(row(t("left", "Turn left", (a) => this.twist(2, 1, a)), t("right", "Turn right", (a) => this.twist(2, -1, a)), t("minus", "Smaller", () => this.scale(-1)), t("plus", "Larger", () => this.scale(1)), t("tilt", "Tilt", (a) => this.twist(0, 1, a)), t("roll", "Roll", (a) => this.twist(1, 1, a)), t("down", "Lower", () => this.raise(-1)), t("up", "Higher", () => this.raise(1))),
        row(b("paint", "Colour and material", () => this.pop.open("paint")), b("mirror", "Mirror it", () => this.change((p) => { p.flip = !p.flip; })), b("snap", "Neat places and steps", () => { this.snap = !this.snap; }, this.snap), ...(this.fresh || war ? [] : [b("copy", "One more", () => this.copy())]), ...(war ? [] : [b("trash", this.fresh ? "Put it back" : "Take it away", () => this.remove())]), undo, done(() => this.let())));
    } else if (room) {
      kids.push(say(isBridge(room) ? "The bridge" : partName(room.part)), row(b("paint", "Colour, material and theme", () => this.pop.open("paint")), ...(isBridge(room) ? [] : [b("trash", "Fold up this room", () => this.remove())]), undo, done(() => this.let())));
    } else if (this.thumbs) kids.push(say("Tap a thing to change it"), row(w("Decorate", pic(this.pics.piece("teddy"), "Decorate", () => { if (this.mode === "outside" && !home) this.set("inside"); this.pop.open("deco"); })), w("Build", pic(this.pics.piece(home ? "tree" : "rocket"), "Build", () => this.pop.open("things"))), w(home ? (this.mode === "inside" ? "Above" : "Ground") : this.mode === "inside" ? "Outside" : "Inside", b(this.mode === "inside" ? (home ? "planet" : "out") : "me", this.mode === "inside" ? "Look from outside" : "Go inside", () => this.set(this.mode === "inside" ? "outside" : "inside"))), w("Undo", undo), w("Done", done(() => this.set("")))), this.stats);
    else kids.push(say("Tap a thing to change it."), row(pic(this.pics.piece("teddy"), "Decorate", () => { if (this.mode === "outside" && !home) this.set("inside"); this.pop.open("deco"); }), pic(this.pics.piece(home ? "tree" : "rocket"), "Build", () => this.pop.open("things")), b(this.mode === "inside" ? (home ? "planet" : "out") : "me", home ? (this.mode === "inside" ? "From above" : "Back to the ground") : this.mode === "inside" ? "Go outside" : "Go inside", () => this.set(this.mode === "inside" ? "outside" : "inside")), b("snap", "Neat places and steps", () => { this.snap = !this.snap; }, this.snap), undo, done(() => this.set(""))), this.stats);
    this.tray.replaceChildren(...kids);
    if (fresh) { this.tray.classList.remove("in"); void this.tray.offsetWidth; this.tray.classList.add("in"); }
  }
}
/** May this person use a part? The server checks it too. */
export const mayUse = (state: ShipState, me: string, part: string, rules: Rules): boolean => isPart(part) && (!groupOf(part, rules) || state.shared.includes(part) || state.found.get(part) === me || !!state.ships.get(me)?.gold.includes(part) || (rules.shareNow && state.found.has(part)));
