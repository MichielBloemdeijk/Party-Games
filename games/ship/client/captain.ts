import { chime } from "../../../core/client/chime.ts";
import { $, el } from "../../../core/client/dom.ts";
import type { Profile } from "../../../core/shared/match.ts";
import { Wardrobe } from "../../../core/client/wardrobe.ts";
import { bridgeOf } from "../bridge.ts";
import { C } from "../parts.ts";
import { pieceOf, placed } from "../pieces.ts";
import type { Order, Ship } from "../schema.ts";
import type { Aim } from "./aim.ts";
import type { Looker } from "./input.ts";
import { note } from "./sounds.ts";
import type { Desk } from "./tools.ts";
import { calls, tell, war } from "./war.ts";

/** What you do on the bridge: open the map of the war, take the helm, and change how you look at the mirror. */
export class Captain {
  /** Are you at the mirror? */
  open = false;
  private root = el("div", { id: "mirror", hidden: true });
  private turn = el("button", { id: "turn", hidden: true });
  private wardrobe: Wardrobe;
  private glass = "";
  private was = false;
  private bell = 0;
  private won = 0;
  private desk: Desk; private look: Looker; private say: (text: string) => void; private onOpen: (on: boolean) => void;

  constructor(desk: Desk, look: Looker, act: (p: Profile) => void, say: (text: string) => void, onOpen: (on: boolean) => void) {
    this.desk = desk; this.look = look; this.say = say; this.onOpen = onOpen;
    this.wardrobe = new Wardrobe((p) => { act(p); note(p.name === undefined ? 740 : 520, 0.06, "triangle", 990); });
    this.root.append(el("h2", {}, "Who are you today?"), this.wardrobe.root, el("button", { className: "go", onclick: () => this.close() }, "Looking good"));
    this.turn.onclick = () => { this.turn.blur(); desk.order({ k: "bridge" }); this.face("holo"); };
    $("hud").append(this.root, this.turn);
  }
  private get ship(): Ship | undefined { const s = this.desk.state; return s.ships.get(s.players.get(this.desk.me)?.ship ?? ""); }
  /** Do you stand on a bridge? */
  get here(): boolean {
    const p = this.desk.state.players.get(this.desk.me)!, s = this.ship, b = s && bridgeOf(s);
    return !!b && !p.on && Math.round((p.x - s!.slot * 100) / C) === b.x && Math.round(p.y / C) === b.y;
  }
  /** Do you sit in the chair of the captain? */
  get sits(): boolean { const p = this.desk.state.players.get(this.desk.me)!; return !!p.seat && !p.on && this.ship?.pieces.get(String(p.seat))?.what === "captain"; }
  /** Looks at something on the bridge. */
  /** Turns your eyes to a piece of the bridge. */
  face(what: string): void { setTimeout(() => { const s = this.ship, p = this.desk.state.players.get(this.desk.me)!, q = s && [...s.pieces.values()].find((o) => o.what === what); if (!q) return; const x = q.x / 1000 + s!.slot * 100 - p.x, y = q.y / 1000 - p.y; this.look.yaw = Math.atan2(y, x); this.look.pitch = what === "holo" ? -0.02 : -0.05; }, 260); }
  map(): void { note(440, 0.12, "triangle", 880); if (war.map && war.framed) tell("map"); else this.say(war.map ? "The star map opens here during a war." : ["No war today. All quiet out there.", "Not a single fleet. Lovely.", "The galaxy says hello."][this.won++ % 3]); }
  helm(): void { chime(true); if (war.map && war.framed) tell("helm"); else this.desk.order({ k: "pilot" }); }
  /** Something on the bridge was used. */
  use(o: Order): void {
    if (o.k !== "use") return;
    const q = this.ship?.pieces.get(String(o.id)), does = q && pieceOf(q.what).uses?.[o.n]?.does;
    if (does === "map") this.map();
    else if (does === "mirror") { this.glass = String(o.id); this.open = true; this.root.hidden = false; this.onOpen(true); }
    else if (does === "trophies") { const list = war.won, w = list[list.length - 1 - (this.won++ % Math.max(1, list.length))], [a, b] = w?.text.split("\n") ?? []; this.say(w ? `${a || pieceOf(w.what).name}${b ? `. ${b}` : ""}` : "Nothing here yet. Win a war!"); }
  }
  close(): void { if (!this.open) return; this.open = false; this.root.hidden = true; this.onOpen(false); chime(true); }
  /** Another name for what you look at, while the war waits for you. */
  label(aim: Aim | null): Aim | null {
    if (!aim || aim.order.k !== "use" || !calls()) return aim;
    return this.ship?.pieces.get(String(aim.order.id))?.what === "holo" ? { ...aim, label: "Your turn! Open the star map" } : aim;
  }
  /** Call every frame. */
  update(now: number, dt: number, visible: boolean): void {
    const { state, me } = this.desk, self = state.players.get(me)!, call = calls(), content = this.desk.content();
    if (call && !this.was) this.bell = now;
    this.was = call;
    // The bell of the ship: loud at first, and then softly once in a while.
    if (call && this.bell && now >= this.bell) { const first = this.bell > now - 60, k = this.here ? 0.5 : 1; for (const [i, hz] of [659, 523, 784].entries()) setTimeout(() => { note(hz, 0.5 * k, "sine"); note(hz * 2.01, 0.25 * k, "triangle"); }, i * 210); this.bell = now + (first ? 14000 : 30000); }
    this.turn.hidden = !visible || !call || this.here || this.open || !!self.on && !state.ships.has(me);
    if (!this.turn.hidden) { this.turn.style.setProperty("--c", war.map!.sides[war.map!.you]?.color ?? "#ffc94d"); if (!this.turn.firstChild) this.turn.append(el("b", {}, "Your turn"), "To the bridge"); }
    if (!this.open) return;
    const s = this.ship, q = s?.pieces.get(this.glass);
    if (!visible || !q || self.on || !this.here) { this.close(); return; }
    this.wardrobe.show(self, content.skins, [...state.players.values()].filter((p) => p !== self).map((p) => p.color));
    // Turns to the mirror, and keeps it clear of the panel.
    const [mx, my, mz] = placed(q, [0, 0, 0.98]), dx = mx + s!.slot * 100 - self.x, dy = my - self.y, l = Math.hypot(dx, dy) || 1, tall = innerHeight > innerWidth, k = Math.min(1, dt * 5), aside = tall ? 0 : 0.42;
    const yaw = Math.atan2(dy, dx) - aside, pitch = Math.atan2(mz - self.z - 1.42, l) - (tall ? 0.52 : 0);
    this.look.yaw += Math.atan2(Math.sin(yaw - this.look.yaw), Math.cos(yaw - this.look.yaw)) * k; this.look.pitch += (pitch - this.look.pitch) * k;
  }
}
