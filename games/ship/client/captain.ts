import { portrait } from "../../../core/client/portraits.ts";
import { colorOf, skinOf } from "../../../core/client/character.ts";
import { chime } from "../../../core/client/chime.ts";
import { $, el } from "../../../core/client/dom.ts";
import type { Profile } from "../../../core/shared/match.ts";
import { Wardrobe } from "../../../core/client/wardrobe.ts";
import { bridgeOf } from "../bridge.ts";
import { C } from "../parts.ts";
import { pieceOf, placed, rotate, turnOf } from "../pieces.ts";
import type { Order, Ship } from "../schema.ts";
import type { Aim } from "./aim.ts";
import type { Looker } from "./input.ts";
import { KEYS } from "./keys.ts";
import { note } from "./sounds.ts";
import type { Desk } from "./tools.ts";
import { onDisplay } from "./postcards.ts";
import { HELM } from "./bridge.ts";
import type { ShipView } from "./view.ts";
import { calls, mirror, tell, war } from "./war.ts";

/** How long it takes to leave through the window, in seconds. */
const LEAVE = 2.6;

/** What you do on the bridge: open the map of the war, take the helm, and change how you look at the mirror. */
const EMPTY = ["An empty place for a big cup. Win a war!", "A rocket on a stand. Win the last battle of a war!", "A small planet. Take one in a war!", "A scroll. Get your law through!", "A medal. Win something in the shop of a war!"];
export class Captain {
  /** Are you at the mirror? */
  open = false;
  private root = el("div", { id: "mirror", hidden: true });
  private preview = el("img", { alt: "Your outfit", hidden: true });
  private outfit = "";
  private turn = el("button", { id: "turn", hidden: true });
  private wardrobe: Wardrobe;
  private glass = "";
  private was = false;
  private bell = 0;
  private won = 0;
  /** Seconds since you pushed the ship off, or -1. */
  private away = -1; private gone = false; private hum = 0;
  private streaks = el("div", { id: "leap", hidden: true });
  private desk: Desk; private view: ShipView; private look: Looker; private say: (text: string) => void; private onOpen: (on: boolean) => void;

  constructor(desk: Desk, view: ShipView, look: Looker, act: (p: Profile) => void, say: (text: string) => void, onOpen: (on: boolean) => void) {
    this.desk = desk; this.view = view; this.look = look; this.say = say; this.onOpen = onOpen;
    this.wardrobe = new Wardrobe((p) => { act(p); mirror(p); note(p.name === undefined ? 740 : 520, 0.06, "triangle", 990); }, () => this.close());
    this.root.append(this.preview, this.wardrobe.root);
    this.turn.onclick = () => { this.turn.blur(); desk.order({ k: "bridge" }); this.face("holo"); };
    $("hud").append(this.turn); document.body.append(this.streaks, this.root);
  }
  private get ship(): Ship | undefined { const s = this.desk.state; return s.ships.get(s.players.get(this.desk.me)?.ship ?? ""); }
  /** Do you stand on a bridge? */
  get here(): boolean {
    const p = this.desk.state.players.get(this.desk.me)!, s = this.ship, b = s && bridgeOf(s);
    return !!b && !p.on && Math.round((p.x - s!.slot * 100) / C) === b.x && Math.round(p.y / C) === b.y;
  }
  /** Do you sit in the chair of the captain? */
  get sits(): boolean { const p = this.desk.state.players.get(this.desk.me)!; return !!p.seat && !p.on && this.ship?.pieces.get(String(p.seat))?.what === "captain"; }
  /** Give the walk to the bridge time to arrive before turning towards a piece. */
  face(what: string): void {
    setTimeout(() => {
      const s = this.ship, p = this.desk.state.players.get(this.desk.me), q = s && [...s.pieces.values()].find((o) => o.what === what);
      if (!p?.alive || p.on || !s || !q) return;
      this.look.yaw = Math.atan2(q.y / 1000 - p.y, q.x / 1000 + s.slot * 100 - p.x);
      this.look.pitch = what === "captain" ? -0.11 : what === "mirror" ? 0.23 : 0.11;
      HELM.review = what === "captain" ? 6 : 0;
    }, 260);
  }
  /** The key for the big yellow button, because the mouse is caught while you walk or fly. Returns true when it was there. */
  answer(): boolean { if (this.turn.hidden) return false; this.turn.click(); return true; }
  map(): void { note(440, 0.12, "triangle", 880); if (war.map && war.framed) tell("map"); else this.say(war.map ? "The star map opens here during a war." : ["No war today. All quiet out there.", "Not a single fleet. Lovely.", "The galaxy says hello."][this.won++ % 3]); }
  /** Pushes the ship off: hands on the wheel, lamps down, engines up, and out through the glass. Only then the war takes over, or your own seat. */
  helm(): void {
    if (this.away >= 0) return;
    if (!this.sits) { this.off(); return; }
    this.away = 0; this.gone = false; this.hum = 0;
    chime(true); note(70, LEAVE, "sawtooth", 190); note(110, LEAVE, "triangle", 520);
  }
  /** Are you on your way out? */
  get leaves(): boolean { return this.away >= 0; }
  private off(): void { if (war.map && war.framed) tell("helm"); else { this.desk.order({ k: "pilot" }); this.view.chase.swoop(); } }
  /** A hidden frame stops ticking until you return to the bridge. */
  sleep(): void { this.away = -1; this.view.leap = HELM.go = 0; this.streaks.hidden = true; }
  private leave(dt: number, visible: boolean): void {
    HELM.sits = this.sits;
    if (this.away >= 0) {
      this.away += dt; const k = Math.min(1, this.away / LEAVE);
      if (!visible || (!this.gone && !this.sits)) this.away = -1;
      else {
        // Looks straight ahead first.
        const s = this.ship, q = s && [...s.pieces.values()].find((o) => o.what === "captain"), [fx, fy] = q ? rotate(turnOf(q), [0, 1, 0]) : [0, 1], yaw = Math.atan2(fy, fx), t = Math.min(1, dt * 7);
        this.look.yaw += Math.atan2(Math.sin(yaw - this.look.yaw), Math.cos(yaw - this.look.yaw)) * t; this.look.pitch += (0.02 - this.look.pitch) * t;
        // A knock in the floor, faster and faster.
        if ((this.hum -= dt * (3 + k * 14)) <= 0 && k < 0.95) { this.hum = 1; note(46 + k * 30, 0.14, "square", 40); }
        if (k >= 1 && !this.gone) { this.gone = true; this.off(); }
        if (this.away > LEAVE + (war.map && war.framed ? 1.4 : 0.15)) this.away = -1;
      }
    }
    const k = this.away < 0 ? 0 : Math.min(1, this.away / LEAVE); HELM.go = k; this.view.leap = k;
    this.streaks.hidden = k < 0.45; if (k >= 0.45) this.streaks.style.setProperty("--k", ((k - 0.45) / 0.55).toFixed(3));
  }
  /** Something on the bridge was used. */
  use(o: Order): void {
    if (o.k !== "use" || this.desk.state.players.get(this.desk.me)?.on) return;
    const q = this.ship?.pieces.get(String(o.id)), does = q && pieceOf(q.what).uses?.[o.n]?.does;
    if (does === "map") this.map();
    else if (does === "mirror") { this.glass = String(o.id); this.open = true; this.root.hidden = false; this.onOpen(true); }
    else if (does === "trophies") {
      const shown = war.home ? onDisplay(war.home).map((c) => c.title + ". " + c.detail) : [];
      for (const w of [...war.won].reverse()) {
        const [title, detail] = w.text.split("\n");
        shown.push((title || pieceOf(w.what).name) + (detail ? ". " + detail : ""));
      }
      const list = shown.length ? shown : EMPTY;
      this.say(list[this.won++ % list.length]);
    }
  }
  close(): void { if (!this.open) return; this.open = false; this.root.hidden = true; this.onOpen(false); chime(true); }
  /** The table opens a map during the war and takes you to the owner’s planet between wars. */
  label(aim: Aim | null): Aim | null {
    const self = this.desk.state.players.get(this.desk.me)!;
    // The big screen says who is here tonight, and brings you to them.
    if (!war.map && this.here && this.look.pitch > 0.24) { const s = this.ship!, q = [...s.pieces.values()].find((o) => o.what === "captain"), [fx, fy] = q ? rotate(turnOf(q), [0, 1, 0]) : [0, 1]; if (Math.cos(this.look.yaw - Math.atan2(fy, fx)) > 0.8) return { label: "Visit somebody", order: { k: "ships" } as unknown as Order }; }
    if (self.on || !aim || aim.order.k !== "use" || this.ship?.pieces.get(String(aim.order.id))?.what !== "holo") return aim;
    if (HELM.review > 0) return null;
    if (war.map) return calls() ? { ...aim, label: "Your turn! Open the star map" } : aim;
    const id = self.ship, home = this.desk.state.homes.get(id);
    if (!home) return null;
    const label = id === this.desk.me ? "Visit your planet" : home.name ? `Visit ${home.name}'s planet` : "Visit this planet";
    return { label, order: { k: "planet", id } };
  }
  /** Call every frame. */
  update(now: number, dt: number, visible: boolean): void {
    const { state, me } = this.desk, self = state.players.get(me)!, call = calls(), content = this.desk.content();
    if (HELM.review && (!this.here || self.seat || Math.hypot(self.vx, self.vy) > 0.1)) HELM.review = 0;
    this.leave(dt, visible);
    if (call && !this.was) this.bell = now;
    this.was = call;
    // The bell of the ship: loud at first, and then softly once in a while.
    if (call && this.bell && now >= this.bell) { const first = this.bell > now - 60, k = this.here ? 0.5 : 1; for (const [i, hz] of [659, 523, 784].entries()) setTimeout(() => { note(hz, 0.5 * k, "sine"); note(hz * 2.01, 0.25 * k, "triangle"); }, i * 210); this.bell = now + (first ? 14000 : 30000); }
    this.turn.hidden = !visible || !call || this.here || this.open || !!self.on && !state.ships.has(me);
    if (!this.turn.hidden) { this.turn.style.setProperty("--c", war.map!.sides[war.map!.you]?.color ?? "#ffc94d"); if (!this.turn.firstChild) this.turn.append(el("b", {}, "Your turn"), "To the bridge", el("kbd", {}, KEYS.map)); }
    if (!this.open) return;
    const s = this.ship, q = s?.pieces.get(this.glass);
    if (!visible || !q || self.on || Math.hypot(q.x / 1000 + s!.slot * 100 - self.x, q.y / 1000 - self.y) > 3.4) { this.close(); return; }
    const skin = skinOf(content, self), color = colorOf(self), outfit = color + JSON.stringify(skin);
    if (outfit !== this.outfit) {
      this.outfit = outfit;
      void portrait(color, skin, true).then((src) => {
        if (this.outfit !== outfit || !src) return;
        this.preview.src = src; this.preview.hidden = false;
      });
    }
    this.wardrobe.show(self, content.skins, skin, [...state.players.values()].filter((p) => p !== self).map((p) => ({ color: p.color, skin: skinOf(content, p), name: p.name })));
    // Turns to the mirror, and keeps it clear of the panel.
    const [mx, my, mz] = placed(q, [0, 0, 0.98]), dx = mx + s!.slot * 100 - self.x, dy = my - self.y, l = Math.hypot(dx, dy) || 1, tall = innerHeight > innerWidth, k = Math.min(1, dt * 5);
    const yaw = Math.atan2(dy, dx), pitch = Math.atan2(mz - self.z - 1.42, l) - (tall ? 0.52 : 0);
    this.look.yaw += Math.atan2(Math.sin(yaw - this.look.yaw), Math.cos(yaw - this.look.yaw)) * k; this.look.pitch += (pitch - this.look.pitch) * k;
  }
}
