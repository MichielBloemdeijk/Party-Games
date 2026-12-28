import * as THREE from "three";
import { $, el } from "../../../core/client/dom.ts";
import type { RoundFrame } from "../../../core/client/long.ts";
import { save, saved } from "../../../core/client/session.ts";
import { toWar, type WarMap } from "../../../core/shared/bridge.ts";
import { SHIP } from "../../../core/shared/ship.ts";
import type { Seen } from "../schema.ts";
import { mayBoard, mayFly, startsAboard } from "./boarding.ts";
import { Helm, type Page } from "./helm.ts";
import { icon } from "./icons.ts";
import type { WarView } from "./view.ts";

export interface Where { view: WarView; round: RoundFrame; me: string; seen(): Seen | null; clock(): number; side(): number; chosen(): boolean; /** Something else is in front, like a window that asks you something. */ busy(): boolean; map(): WarMap | null; tone(name: "select" | "reveal"): void }

/** You are in one of three places: on the map, aboard your ship, or at the helm of your small rocket. This brings you from one to the next. */
export class Flight {
  readonly helm: Helm;
  private bar = el("div", { id: "pilot", hidden: true });
  private going = el("p", { className: "going", hidden: true });
  private stay = el("button", { className: "stay", hidden: true, onclick: () => { save("war-start", "map"); this.stay.hidden = true; } }, "Always start on the map");
  private stage = ""; private sent = ""; private barKey = ""; private resume = false; private auto = false; private offered = 0; private aboard = false; private due = 0; private before = "";
  private pose = { p: new THREE.Vector3(), q: new THREE.Quaternion(), fov: 46 }; private turn = 0; private m = new THREE.Matrix4(); private a = new THREE.Vector3(); private b = new THREE.Vector3();

  constructor(private w: Where, page: Omit<Page, "view" | "me" | "seen" | "side" | "visit" | "left">) {
    this.helm = new Helm({ ...page, view: w.view, me: w.me, seen: w.seen, side: w.side, visit: (at) => { this.resume = true; this.board(at); }, left: () => { this.barKey = ""; } });
    $("hud").append(this.bar); document.body.append(this.going, this.stay);
    addEventListener("message", (e) => {
      if (e.origin !== location.origin || !w.round.guest || e.source !== w.round.guest.contentWindow || !toWar(e.data)) return;
      if (e.data.k === "hello") { this.sent = ""; this.tell(); }
      if (e.data.k === "map") w.round.leave();
      if (e.data.k === "helm") { w.round.leave(); this.resume = false; this.fly(); }
    });
    w.round.keep = true;
    for (const id of ["game", "hud"]) $(id).addEventListener("pointerdown", () => { this.due = 0; });
  }
  /** To your ship, or to the planet of somebody. */
  board(at = ""): void {
    const s = this.w.seen(); if (!s) return;
    this.w.tone("select"); this.stay.hidden = true; this.auto = false;
    this.w.round.visiting = SHIP; this.w.round.at = at;
    const k = at && at !== this.w.me ? s.war.sides.findIndex((x) => x.people.includes(at)) : this.w.side();
    if (this.helm.on) this.helm.stop();
    this.turn = 0; this.look(k, 0); this.w.view.hand(this.pose, 0.8);
  }
  fly(): void {
    const s = this.w.seen(); if (!s || !mayFly(s, this.w.me, this.w.clock(), this.w.chosen())) return;
    this.stay.hidden = true; this.helm.start();
  }
  /** The camera goes down to a ship, and slowly around it until the door is open. */
  private seat = 0;
  private look(k: number, dt: number): void {
    if (k >= 0) this.seat = k;
    this.turn += dt * 0.16; const o = this.w.view.spot(-1 - this.seat, this.a), d = 6.4 - Math.min(2.4, this.turn * 7), at = 0.7 + this.turn;
    this.b.copy(o).y += 0.9; this.pose.p.set(o.x + Math.sin(at) * d, o.y + 2.3 + d * 0.12, o.z + Math.cos(at) * d);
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
    if (!s) { this.stage = "lobby"; round.visiting = ""; this.helm.stop(); this.bar.hidden = this.going.hidden = this.stay.hidden = true; return; }
    const may = mayBoard(s, me, clock);
    if (stage !== this.stage) {
      const before = this.stage; this.stage = stage; this.stay.hidden = true;
      // First a moment to see the map: what changed, and who took what.
      this.before = before; this.due = this.helm.on ? 0 : performance.now() + (before === "lobby" ? 900 : 1800);
      if (stage === "chapter") this.resume = false;
    }
    // Not while a window asks something, and not when they already do something on the map.
    if (this.due && this.w.busy()) this.due = Math.max(this.due, performance.now() + 500);
    if (this.due && performance.now() > this.due && startsAboard(this.before, s, me, clock, saved("war-start") === "map")) { this.due = 0; if (!round.visiting && !this.helm.on) { this.board(); this.auto = true; } }
    if (round.visiting && !may) round.visiting = "";
    if (this.helm.on && !mayFly(s, me, clock, this.w.chosen())) { this.helm.stop(); this.w.tone("reveal"); }
    if (s.homes && may) round.prepare(SHIP);
    if (this.aboard && !round.visiting) {
      this.aboard = false;
      if (this.helm.on) { /* The ship sent you straight to your rocket. */ }
      else if (this.resume && mayFly(s, me, clock, this.w.chosen())) this.helm.start();
      else { this.w.view.hand(null, 0.9); if (this.auto && may) { this.stay.hidden = false; this.offered = performance.now() + 7000; } }
      this.resume = false;
    }
    if (round.visiting) { this.aboard = true; this.due = 0; if (!round.covers) this.look(-1, dt); }
    if (!this.stay.hidden && performance.now() > this.offered) this.stay.hidden = true;
    const going = !!round.visiting && !round.covers && !round.guest?.classList.contains("in");
    if (this.going.hidden === going) { this.going.hidden = !going; this.going.textContent = round.at && round.at !== me ? `To the ship of ${s.people[round.at]?.name ?? "a friend"}` : round.at ? "Landing on your planet" : "Going aboard"; }
    this.tell(); this.buttons(s, may, clock);
  }
  private buttons(s: Seen, may: boolean, clock: number): void {
    const fly = mayFly(s, this.w.me, clock, this.w.chosen()), on = this.helm.on, key = [fly, may, on].join();
    if (key === this.barKey) return; this.barKey = key;
    const b = (name: "helm" | "ship" | "map", text: string, f: () => void) => { const e = el("button", { className: name, onclick: f }, icon(name as never), el("span", {}, text)); return e; };
    this.bar.hidden = !fly && !may;
    this.bar.replaceChildren(...(on ? [b("map", "Map", () => { this.w.tone("select"); this.helm.stop(); })] : fly ? [b("helm", "Fly", () => this.fly())] : []), ...(may ? [b("ship", "Ship", () => { save("war-start", ""); this.board(); })] : []));
  }
}
