import { colorOf, skinOf } from "../../../core/client/character.ts";
import { $, el, setText } from "../../../core/client/dom.ts";
import { face } from "../../../core/client/portraits.ts";
import { isBridge } from "../bridge.ts";
import { enginesOf } from "../build.ts";
import { roomAt } from "../deck.ts";
import { nearest } from "../flight.ts";
import { WRIGGLE, type Prey } from "../glove.ts";
import { THINGS, partOf } from "../parts.ts";
import { HOME, homeAt, placeAt, placeOf } from "../home.ts";
import { PLACES } from "../places.ts";
import type { Aim } from "./aim.ts";
import { colorOfHome } from "./home.ts";
import type { Desk, Tools } from "./tools.ts";
import type { ShipView } from "./view.ts";
import { war } from "./war.ts";

const title = (name: string) => name.replace(/^the /, "").replace(/^./, (c) => c.toUpperCase());
/** The way into the round menu: you, in a bubble. */
const LABEL = "Decorate";

/** Keys for what you can do in some places. */
export const KEYS: Record<string, string> = { in: "B", out: "B", stand: "Q", land: "L", home: "O", answer: "P", claim: "K", planet: "N", helm: "H", map: "G" };

/** A name on the screen: its place, its size, and how far it was moved to stay clear of the rest. */
interface Plate { e: HTMLElement; text: string; w: number; h: number; x: number; y: number; far: number; up: number; seen: boolean }
interface Box { l: number; t: number; r: number; b: number }
/** Where a name may go when something is in the way, in pixels upwards. */
const SHIFTS = [0, 14, 28, 42, 56, 70, -16, -32, -48];

/** Everything that is drawn over the picture. */
export class ShipHud {
  private tip = $("tip") as HTMLButtonElement;
  private grab = el("button", { id: "grab" });
  private acts = $("acts");
  private bar = $("bar");
  private you = el("button", { className: "you", ariaLabel: LABEL });
  private looks = "";
  private goes = $("goes");
  private way = el("button", { id: "way", hidden: true }, "Fly to a place");
  private list = false;
  private name = el("b");
  private plates = new Map<string, Plate>();
  private walls: Box[] = [];
  private measured = 0;
  private shape = 0;
  private where = "";
  private said = { text: "", until: 0 };
  private desk: Desk; private view: ShipView; private tools: Tools;

  constructor(desk: Desk, view: ShipView, tools: Tools, menu: () => void, use: () => void, glove: () => void, act: (code: string) => void) {
    this.desk = desk; this.view = view; this.tools = tools;
    $("info").append(el("button", { onclick: menu }, "Menu (Esc)"), el("div", {}, this.name));
    this.tip.after(this.grab);
    this.grab.onclick = () => { glove(); this.grab.blur(); };
    this.tip.onclick = () => { use(); this.tip.blur(); };
    this.you.onclick = () => { act("KeyC"); this.you.blur(); };
    this.bar.append(this.you);
    // A long list, so it only opens when you ask for it.
    this.goes.before(this.way);
    this.way.onclick = () => { this.list = !this.list; this.measured = 0; this.way.blur(); };
    for (const [i, p] of PLACES.entries()) this.goes.append(el("button", { onclick: (e) => { this.list = false; desk.order({ k: "go", to: i + 1 }); (e.currentTarget as HTMLElement).blur(); } }, title(p.name)));
    this.goes.prepend(el("button", { onclick: (e) => { this.list = false; const h = desk.state.homes.get(desk.me); if (h) desk.order({ k: "go", to: HOME + h.slot }); (e.currentTarget as HTMLElement).blur(); } }, "Your planet"));
  }
  /** Shows what somebody or something says, near the middle of the screen. */
  say(text: string): void { this.said = { text, until: performance.now() + Math.max(2600, 1200 + text.length * 60) }; }

  update(now: number, aim: Aim | null, prey: Prey | null, sticker: string, visible: boolean, touch: boolean, locked: boolean): void {
    const { state, me } = this.desk, p = state.players.get(me)!, ship = state.ships.get(p.ship), free = this.tools.free, show = visible && !!ship;
    for (const e of [this.bar, $("cross"), this.tip, this.grab, this.acts, this.goes, this.way, $("say")]) e.hidden = !show;
    this.plate(show);
    if (!show || !ship) return;
    const owner = state.players.get(p.ship), sits = !p.on && ship.pieces.get(String(p.seat))?.what === "captain", pilot = !!p.seat && !p.on && !sits, home = homeAt(state, p.on);
    setText(this.name, home ? (home.id === me ? "Your planet" : title(home.name)) : p.on ? `On ${placeAt(state, p.on)?.name ?? "a planet"}` : p.ship === me ? "Your ship" : `The ship of ${owner?.name ?? (this.desk.state.names.get(p.ship) || "somebody")}`);
const color = colorOf(p), looks = `${color}${p.skin}${touch}`;
    if (looks !== this.looks) { this.looks = looks; this.you.style.setProperty("--you", color); this.you.replaceChildren(face(color, skinOf(this.desk.content() as never, p)), el("b", {}, LABEL), ...(touch ? [] : [el("kbd", {}, "C")])); }
    this.bar.hidden = free;
    $("cross").hidden = free;
    this.tip.hidden = free || !aim;
    if (aim) this.tip.replaceChildren(...(touch ? [] : [el("kbd", {}, "E")]), aim.label);
    // What you can also pick up by hand needs no second button. On a phone there is only room for one.
    const got = p.grip ? state.players.get(p.grip)?.name : "", what = prey && !(aim && (touch || aim.order.k === "grab")) ? `Grab ${prey.who ? prey.name : `the ${THINGS[prey.name as keyof typeof THINGS]?.name ?? "thing"}`}` : got ? `Throw ${got}` : "";
    this.grab.hidden = free || !what;
    this.grab.classList.toggle("alone", this.tip.hidden);
    if (what) this.grab.replaceChildren(...(touch ? [] : [el("kbd", {}, "F")]), what);
    if (p.held) this.said = { text: `${state.players.get(p.held)?.name ?? "Somebody"} has you! ${touch ? "Tap Kick" : "Press Space"} ${WRIGGLE} times to get out`, until: now + 100 };
    setText($("say"), now < this.said.until ? this.said.text : !free ? sticker : "");
    $("say").hidden = !$("say").textContent;
    setText($("hint"), touch || locked || free ? "" : "Click to look around");
    this.way.hidden = !pilot || free;
    this.list &&= !this.way.hidden;
    this.goes.hidden = !this.list;
    this.way.classList.toggle("on", this.list);
    const own = HOME + (state.homes.get(me)?.slot ?? 99);
    [...this.goes.children].forEach((b, i) => { const n = i || own; b.classList.toggle("on", ship.goes === n || ship.at === n); });
    const at = !!war.map && !p.on && !pilot && isBridge(roomAt(this.view.near.deck, p.x - this.view.near.deck?.ox, p.y)?.[1]);
    // The table itself already offers the map, and the fewer buttons there are, the more you see of it.
    const table = at && !!aim && ship.pieces.get(String((aim.order as { id?: string }).id))?.what === "holo";
    // What you can always do here, whatever you look at.
    const list: [string, string][] = p.on ? [["in", "Back aboard"], ...(p.seat ? [["stand", "Stand up"] as [string, string]] : []), ...(home?.id !== me ? [["planet", "My planet"] as [string, string]] : [])] : [...(at && !table ? [["map", "Open the star map"] as [string, string]] : []), ...(ship.at ? [["out", `Step out on ${this.placeName(ship.at)}`] as [string, string]] : []), ...(sits ? [["helm", "Take the helm"] as [string, string], ["stand", "Stand up"] as [string, string]] : []), ...(pilot ? [["stand", "Stand up"] as [string, string], ...(!ship.at && nearest(ship, this.desk.content().flight.main.near, this.view.homes.berths(state)) ? [["land", "Land here"] as [string, string]] : [])] : []), ...(p.ship !== me ? [["home", "My ship"] as [string, string]] : []), ...(pilot || sits || (at && aim) ? [] : [["planet", "My planet"] as [string, string]])];
    const d = p.on || p.seat ? null : this.view.near.deck, room = d && this.view.near.owner === p.ship ? roomAt(d, p.x - d.ox, p.y)?.[1] : undefined;
    if (room && ship.rooms.size && [...ship.rooms.values()].some((r) => r.x === room.x && r.y === room.y && r.owner === me)) list.unshift(["claim", "Take your room back"]);
    if (p.call) list.unshift(["answer", `Pick up: ${state.players.get(p.call)?.name ?? "somebody"} calls`]);
    const key = free ? "" : `${list.join()}${touch}`;
    if (key !== this.where) {
      this.where = key;
      this.acts.replaceChildren(...(free ? [] : list.map(([k, text]) => el("button", { onclick: (e) => { this.desk.order((k === "planet" ? { k, id: me } : { k }) as never); (e.currentTarget as HTMLElement).blur(); } }, ...(touch ? [] : [el("kbd", {}, KEYS[k])]), text))));
    }
    const wreck = pilot ? [...state.wrecks.values()][0] : undefined, part = wreck && [...wreck.rooms.values()][0], loot = part && partOf(part.part).name.toLowerCase();
    const loose = !part ? "" : wreck!.hook === p.ship ? `You are pulling the ${loot} in!` : wreck!.hook ? `${this.nameOf(wreck!.hook)} pulls it in. Bump them to snap the rope!` : part.owner === me ? `Fly close to your ${loot} to catch it` : `Fly close to the ${loot} of ${this.nameOf(part.owner)} to hook it`;
    if (pilot) setText($("fly"), !enginesOf(ship).length ? "This ship has no engine on the outside" : ship.at ? `Landed on ${this.placeName(ship.at)}` : loose ? loose : ship.goes ? `Flying to ${this.placeName(ship.goes)}` : touch ? "Push the stick up to fly, to the side to turn" : "W flies, A and D turn. Or pick a place");
    $("fly").hidden = !pilot || free || this.list;
  }
  private placeName(n: number): string { const s = this.desk.state, h = homeAt(s, n); return h?.id === this.desk.me ? "your planet" : placeAt(s, n)?.name ?? "a planet"; }
  private nameOf(id: string): string { const s = this.desk.state; return s.players.get(id)?.name || s.names.get(id) || "somebody"; }
  private plate(show: boolean): void {
    const { state, me } = this.desk, used = new Set<string>(), self = state.players.get(me)!;
    const put = (key: string, at: { x: number; y: number; z: number } | null, text: string, color: string, tap?: () => void) => {
      if (!at) return;
      used.add(key);
      let p = this.plates.get(key);
      if (!p) { const e = el("div", { className: key.startsWith("wreck") ? "plate paper" : "plate" }, el("span")); if (tap) { e.classList.add("tap"); e.addEventListener("pointerdown", (v) => { v.stopPropagation(); tap(); }); } $("plates").append(e); this.plates.set(key, (p = { e, text: "", w: 0, h: 0, x: 0, y: 0, far: 0, up: 0, seen: true })); }
      if (p.text !== text) { p.text = text; setText(p.e.firstElementChild!, text); p.w = p.e.offsetWidth; p.h = p.e.offsetHeight; }
      p.e.style.color = color;
      Object.assign(p, at, { far: at.z });
    };
    if (show) {
      const visit = (id: string) => () => this.desk.order({ k: "visit", id });
      for (const [id, p] of state.players) if (id !== me) put(id, this.view.plate(id), p.name, colorOf(p), p.ship !== id && state.ships.has(id) ? visit(id) : undefined);
      // From the pilot's seat, a planet and outside you also see what is far away.
      if ((self.seat && state.ships.get(self.ship)?.pieces.get(String(self.seat))?.what !== "captain") || self.on || this.view.orbit) {
        for (const [id] of state.ships) if (id !== self.ship) { const p = state.players.get(id); if (p) put(`ship ${id}`, this.view.shipPlate(id), `Ship of ${id === me ? "you" : p.name}`, colorOf(p), visit(id)); }
        for (const [id, w] of state.wrecks) { const r = [...w.rooms.values()][0]; if (r) put(`wreck ${id}`, this.view.wreckPlate(id), r.owner === me ? `Your ${partOf(r.part).name.toLowerCase()}` : `The ${partOf(r.part).name.toLowerCase()} of ${this.nameOf(r.owner)}`, "#ffd166"); }
        // People who are here, and whatever is close.
        for (const [id, h] of state.homes) { const at = this.view.homePlate(id), n = HOME + h.slot; if (at && self.on !== n && !(id === me && self.on) && (at.z < 130 || id === me || state.players.get(id)?.bot === false)) put(`home ${id}`, at, id === me ? "Your planet" : title(placeOf(id, h).name), colorOfHome(h), self.seat && !self.on ? () => this.desk.order({ k: "go", to: n }) : () => this.desk.order({ k: "planet", id })); }
        for (const [i, q] of PLACES.entries()) if (self.on !== i + 1) put(`place ${i}`, this.view.placePlate(i), title(q.name), "#e9eefb", self.seat ? () => this.desk.order({ k: "go", to: i + 1 }) : undefined);
      }
    }
    for (const [k, p] of this.plates) if (!used.has(k)) { p.e.remove(); this.plates.delete(k); }
    this.spread();
  }
  /** Keeps names off each other and off the buttons. The closest one goes first, and what finds no place is left out. */
  private spread(): void {
    if (!this.plates.size) return;
    // By the clock and not by frames, and at once when a phone is turned: a slow phone would keep names on top of the buttons.
    const now = performance.now(), shape = innerWidth * 10_000 + innerHeight;
    if (now > this.measured + 150 || shape !== this.shape) this.measured = now, this.shape = shape, this.walls = [...document.querySelectorAll("#info button, #info b, #postcards, #bar button, #acts button, #goes button, #way, #tip, #grab, #fly, .act, .stick")].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0).map((r) => ({ l: r.left, t: r.top, r: r.right, b: r.bottom }));
    const taken = [...this.walls];
    for (const p of [...this.plates.values()].sort((a, b) => a.far - b.far)) {
      const x = Math.max(p.w / 2 + 4, Math.min(innerWidth - p.w / 2 - 4, p.x)), box = (up: number): Box => ({ l: x - p.w / 2 - 2, r: x + p.w / 2 + 2, t: p.y - up - p.h - 2, b: p.y - up + 2 });
      const free = (up: number) => { const q = box(up); return q.t > 0 && q.b < innerHeight && !taken.some((o) => q.l < o.r && o.l < q.r && q.t < o.b && o.t < q.b); };
      // Where it is now comes first, so names don't jump.
      const up = p.seen && p.up && !free(0) && free(p.up) ? p.up : SHIFTS.find(free);
      p.seen = up !== undefined;
      p.up = up ?? 0;
      p.e.style.visibility = p.seen ? "" : "hidden";
      if (!p.seen) continue;
      taken.push(box(p.up));
      p.e.style.transform = `translate(${x}px, ${p.y - p.up}px) translate(-50%, -100%)`;
      p.e.style.opacity = String(Math.max(0.35, Math.min(1, 1.4 - p.far / 160)));
    }
  }
}
