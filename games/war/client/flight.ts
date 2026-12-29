import { hintsNow, padOn } from "../../../core/client/pad.ts";
import { tagged } from "./commands.ts";
import * as THREE from "three";
import { $, el } from "../../../core/client/dom.ts";
import type { RoundFrame } from "../../../core/client/long.ts";
import { save, saved } from "../../../core/client/session.ts";
import { toWar, type WarMap } from "../../../core/shared/bridge.ts";
import type { Profile } from "../../../core/shared/match.ts";
import { SHIP } from "../../../core/shared/ship.ts";
import type { Seen } from "../schema.ts";
import { mayBoard, mayFly, mayStay, startsAboard } from "./boarding.ts";
import { Helm, type Page } from "./helm.ts";
import { Gate, type Way } from "./gate.ts";
import { icon } from "./icons.ts";
import type { WarView } from "./view.ts";

export interface Where { view: WarView; round: RoundFrame; me: string; tint(): number | undefined; seen(): Seen | null; clock(): number; side(): number; chosen(): boolean; /** Something else is in front, like a window that asks you something. */ busy(): boolean; map(): WarMap | null; mirror(profile: Pick<Profile, "name" | "skin" | "color">): void; tone(name: "select" | "reveal"): void }

/** You are in one of three places: on the map, aboard your ship, or at the helm of your small rocket. This brings you from one to the next. */
export class Flight {
  readonly helm: Helm;
  private bar = el("div", { id: "pilot", hidden: true });
  private going = el("p", { className: "going", hidden: true });
  /** Once, after the first choice: the ship is there, but nobody is brought to it. */
  private nudge = el("b", { className: "nudge" }, "Walk around in your ship");
  private nudged = saved("war-nudge"); private until = 0; private quiet = 0;
  private stage = ""; private sent = ""; private barKey = ""; private resume = false; private due = 0; private before = "";
  private pose = { to: new THREE.Vector3(), p: new THREE.Vector3(), q: new THREE.Quaternion(), fov: 46 }; private turn = 0; private dive = -1; private way: Way = "door"; private come: (() => void) | null = null; private leaving = -1; private to = ""; private gate = new Gate(); private m = new THREE.Matrix4(); private a = new THREE.Vector3(); private b = new THREE.Vector3();

  constructor(private w: Where, page: Omit<Page, "view" | "me" | "seen" | "side" | "visit" | "left" | "canBoard">) {
    this.helm = new Helm({ ...page, view: w.view, me: w.me, seen: w.seen, side: w.side, canBoard: () => { const s = w.seen(); return !!s && mayBoard(s, w.me, w.clock()); }, visit: (at) => this.board(at, true), left: () => { this.barKey = ""; } });
    $("hud").append(this.bar); document.body.append(this.going);
    addEventListener("message", (e) => {
      if (e.origin !== location.origin || !w.round.guest || e.source !== w.round.guest.contentWindow || !toWar(e.data)) return;
      if (e.data.k === "mirror") w.mirror(e.data.profile);
      if (e.data.k === "hello") { this.sent = ""; this.tell(); }
      if (e.data.k === "map") w.round.leave();
      if (e.data.k === "helm") { this.resume = false; this.fromShip = true; w.round.leave(); }
    });
    w.round.keep = true; w.round.tint = () => w.tint();
    w.round.gate = { come: (now, game) => { if (game) this.play(now); else this.come = now; }, go: (now, game) => { if (game) this.over(now); else this.back(now); } };
    for (const id of ["game", "hud"]) $(id).addEventListener("pointerdown", () => { this.due = 0; });
  }
  /** To your ship, to the planet of somebody, or with "ship:" in front of it to the ship of somebody. */
  board(at = "", resume = false): void {
    const s = this.w.seen(); if (!s || !mayBoard(s, this.w.me, this.w.clock())) return;
    this.resume = resume;
    this.w.tone("select"); this.known();
    this.away(true); this.mark = null; this.gate.air = "#7f97c9"; this.leaving = 0.24; this.to = at; this.dive = -1; this.come = null; const ship = at.startsWith("ship:"), who = ship ? at.slice(5) : at; this.way = at && !ship ? "cloud" : "door";
    const k = who && who !== this.w.me ? s.war.sides.findIndex((x) => x.people.includes(who)) : this.w.side();
    // Your rocket flies to the rim and holds on there, until the door is open.
    const from = this.helm.on; if (from) this.helm.stop(this.way === "door");
    if (from && this.way === "door") { this.leaving = 1.05; this.helm.park(k); }
    this.turn = 0; this.look(k, 0); this.w.view.hand(this.pose, 0.95);
  }
  /** Into a game: down through the clouds of the planet that everybody plays for, and there it is. */
  private play(now: () => void): void {
    const host = this.w.seen()?.war.host ?? -1; this.way = "cloud"; this.mark = host;
    this.gate.air = this.w.view.airOf(host); if (host >= 0) this.w.view.plunge(host);
    this.gate.go("cloud", false, now);
  }
  /** And up through the same clouds when it is over. */
  private over(now: () => void): void { this.way = "cloud"; this.mark = this.w.seen()?.war.host ?? -1; this.gate.air = this.w.view.airOf(this.mark); this.away(true); this.gate.go("cloud", true, now, () => this.away(false)); }
  /** The planet that the clouds belong to, or null for a home. */
  private mark: number | null = null;
  /** The menus go before you go, and come back after you do. */
  /** On the way from or to the ship. */
  get moving(): boolean { return this.gate.busy; }
  private away(on: boolean): void { document.body.classList.toggle("away", on); }
  /** The menus of the page on top, which is one of ours. */
  private inside(on: boolean): void { try { const h = this.w.round.guest?.contentDocument?.getElementById("hud"); if (h) { h.style.transition = "opacity .3s"; h.style.opacity = on ? "" : "0"; } } catch { /* not there yet */ } }
  /** Out of the ship: the door closes, and the camera backs away from it. */
  private back(now: () => void): void {
    this.come = null; this.dive = -1; this.leaving = -1; const { view } = this.w, open = !!this.w.round.guest?.classList.contains("in");
    const home = () => {
      const s = this.w.seen(); if (!s) return;
      if (this.helm.on) { /* The ship sent you straight to your rocket. */ }
      else if (this.resume && mayFly(s, this.w.me, this.w.clock(), this.w.chosen())) this.helm.start();
      else view.hand(null, 1.1);
      this.resume = false;
    };
    this.mark = null;
    if (!open) { now(); this.away(false); home(); return; }
    this.inside(false);
    this.gate.go(this.way, true, () => { now(); this.inside(true); this.turn = 0.4; this.look(-1, 0, 0.42); view.jump(this.pose); if (this.fromShip) { this.fromShip = false; this.fly(); } home(); }, () => this.away(false));
  }
  private known(): void { this.until = 0; if (this.nudged !== "seen") save("war-nudge", this.nudged = "seen"); }
  private fromShip = false;
  fly(): void {
    const s = this.w.seen(); if (!s || !mayFly(s, this.w.me, this.w.clock(), this.w.chosen())) return;
    this.helm.start();
  }
  /** The camera goes down to a ship, and slowly around it until the door is open. */
  private seat = 0;
  private look(k: number, dt: number, dive = Math.max(0, this.dive)): void {
    if (k >= 0) this.seat = k;
    this.turn += dt * 0.16; const { view } = this.w, isle = this.way === "cloud" ? view.isleOf(this.seat, this.a) : null, o = isle ?? view.spot(-1 - this.seat, this.a), e = dive * dive, at = (isle ? -1.0 : 0.7) + this.turn;
    // The last bit goes straight in: into the lit hatch below the rim, or down through the clouds.
    const d = isle ? 4.4 + (0.95 - 4.4) * e : 6.2 - Math.min(1.6, this.turn * 7) + (0.9 - 4.8) * e, high = isle ? 1.5 * (1 - e) : (2.3 + d * 0.12) * (1 - e) + 0.1 * e;
    this.b.copy(o); if (!isle) this.b.y += 0.9 - 0.85 * e;
    this.pose.p.set(o.x + Math.sin(at) * d, o.y + high, o.z + Math.cos(at) * d); this.pose.fov = 46 + 18 * e; this.pose.to.copy(this.b);
    this.pose.q.setFromRotationMatrix(this.m.lookAt(this.pose.p, this.b, THREE.Object3D.DEFAULT_UP));
  }
  private tell(): void {
    const f = this.w.round.guest?.contentWindow, map = f && this.w.map(); if (!f || !map) return;
    const text = JSON.stringify(map); if (text === this.sent) return;
    this.sent = text; f.postMessage({ bridge: "war", map }, location.origin);
  }
  /** Before the page decides what is on top. */
  update(dt: number): void {
    const { round, me } = this.w, s = this.w.seen(), clock = this.w.clock(), stage = s?.stage ?? "";
    // The bell can ring during the approach, before a visit exists to call back().
    if (this.leaving >= 0 && (!s || !mayStay(s, me, clock) || this.helm.on)) {
      this.leaving = -1; this.resume = false;
      this.helm.park(-1); this.away(false);
      if (!this.helm.on) this.w.view.hand(null);
    }
    if (!s) { this.stage = "lobby"; round.visiting = ""; this.helm.stop(); this.bar.hidden = this.going.hidden = true; return; }
    const may = mayBoard(s, me, clock);
    if (stage !== this.stage) {
      const before = this.stage; this.stage = stage;
      // First a moment to see the map: what changed, and who took what.
      this.before = before; this.due = this.helm.on ? 0 : performance.now() + (before === "lobby" ? 900 : 1800);
      if (stage === "chapter") this.resume = false;
    }
    // Not while a window asks something, and not when they already do something on the map.
    if (this.due && this.w.busy()) this.due = Math.max(this.due, performance.now() + 500);
    if (this.due && performance.now() > this.due && startsAboard(this.before, s, me, clock, saved("war-start") === "ship")) { this.due = 0; if (!round.visiting && !this.helm.on) this.board(); }
    if (round.visiting && !mayStay(s, me, clock)) round.visiting = "";
    if (this.helm.on && !mayFly(s, me, clock, this.w.chosen())) { this.helm.stop(); this.w.tone("reveal"); }
    if (s.homes && may) round.prepare(SHIP);
    if (this.leaving >= 0 && (this.leaving -= dt) < 0) { round.at = this.to; round.visiting = SHIP; }
    if (this.gate.busy) { const h = this.a; if (this.mark !== null) { if (this.mark >= 0) this.w.view.spot(this.mark, h); else h.set(0, 0, 0); } else if (this.way === "door") { this.w.view.spot(-1 - this.seat, h); h.y += 0.1; } else if (!this.w.view.isleOf(this.seat, h)) this.w.view.spot(-1 - this.seat, h); this.w.view.project(h); if (h.z < 1) { this.gate.x0 = Math.min(1, Math.max(0, h.x / innerWidth)); this.gate.y0 = Math.min(1, Math.max(0, h.y / innerHeight)); } }
    this.gate.update(dt); if (this.helm.parked && this.leaving < 0 && (round.covers || !round.visiting) && !this.gate.busy) this.helm.park(-1);
    if (round.visiting) {
      this.due = 0;
      // The page is ready and the camera is there: in we go.
      if (this.come && this.dive < 0 && this.turn > 0.13) { this.dive = 0; const now = this.come; this.come = null; this.inside(false); this.gate.go(this.way, false, () => { now(); document.body.classList.add("inside"); }, () => this.inside(true)); }
      if (this.dive >= 0) this.dive = Math.min(1, this.dive + dt / 0.5);
      if (!round.covers) this.look(-1, dt);
    } else if (this.leaving >= 0) this.look(-1, dt);
    if (!round.visiting) { document.body.classList.remove("inside"); if (this.leaving < 0 && !this.gate.busy) this.away(false); }
    // The first planet is picked: from the next quiet moment on, the button says once what it is for.
    if (!this.nudged && this.w.chosen()) save("war-nudge", this.nudged = "soon");
    if (this.nudged === "soon" && may && s.stage === "choose" && !round.visiting && !this.helm.on && !this.w.busy() && this.bar.offsetWidth) { if ((this.quiet += dt) > 1.5) { save("war-nudge", this.nudged = "seen"); this.until = performance.now() + 9000; } } else this.quiet = 0;
    const going = (!!round.visiting || this.leaving >= 0) && !round.covers && !round.guest?.classList.contains("in");
    if (this.going.hidden === going) { this.going.hidden = !going; const ship = this.to.startsWith("ship:"), id = ship ? this.to.slice(5) : this.to, name = s.people[id]?.name ?? "a friend"; this.going.textContent = ship ? `To the ship of ${name}` : id && id !== me ? `To the planet of ${name}` : id ? "To your planet" : "Going aboard"; }
    this.tell(); this.buttons(s, may, clock);
  }
  private buttons(s: Seen, may: boolean, clock: number): void {
    const fly = mayFly(s, this.w.me, clock, this.w.chosen()), on = this.helm.on, nudge = may && !on && performance.now() < this.until, key = [fly, may, on, nudge, s.stage === "finale", hintsNow()].join();
    if (key === this.barKey) return; this.barKey = key;
    const b = (name: "helm" | "ship" | "map", text: string, f: () => void) => { const e = el("button", { className: name, tip: name === "helm" ? "Fly over the map" : name === "ship" ? "Walk around your ship" : "Back to the map", onclick: f }, icon(name as never), el("span", {}, text)); if (name === "ship" && nudge) { e.classList.add("calls"); e.append(this.nudge); } return (s.stage === "finale" || padOn()) && name !== "ship" ? tagged(e, "V") : e; };
    this.bar.hidden = !fly && !may;
    this.bar.replaceChildren(...(on ? [b("map", "Map", () => { this.w.tone("select"); this.helm.stop(); })] : fly ? [b("helm", "Fly", () => this.fly())] : []), ...(may ? [b("ship", "Ship", () => this.board())] : []));
  }
}
