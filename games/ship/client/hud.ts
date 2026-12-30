import { colorOf, skinOf } from "../../../core/client/character.ts";
import { $, el, setText } from "../../../core/client/dom.ts";
import { sign } from "../../../core/client/game-signs.ts";
import "../../../core/client/game-hud.css";
import { hint, hintsNow, padOn } from "../../../core/client/pad.ts";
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
import { KEYS } from "./keys.ts";
import type { Desk, Tools } from "./tools.ts";
import type { ShipView } from "./view.ts";
import { MomentSign } from "./moments.ts";
import { war } from "./war.ts";

const title = (name: string) => name.replace(/^the /, "").replace(/^./, (c) => c.toUpperCase());
/** The way into the round menu: you, in a bubble. */
const LABEL = "Decorate";

/** Drawn signs for what you can do in some places. */
const DOOR = '<path fill-rule="evenodd" d="M3 1h13v22H3zM11.500 11.500a1.600 1.600 0 1 0 3.200 0a1.600 1.600 0 1 0-3.200 0z"/>', BALL = '<circle cx="12" cy="12" r="7.500"/><path d="M1.500 17.500C5 21 21 11 22.500 6.500c-3-1-5 .5-6 1l1.500 1.500C14 13 9 15.500 5.500 16l-.5-2c-2 1-3.500 2.500-3.500 3.500z" opacity=".6"/>';
const DRAWN: Record<string, string> = { in: "launch", out: "jump", stand: "jump", land: "flag", home: "launch", answer: '<path d="M5 1l4 1 1.500 5L8 9c1 3 3.500 5.500 6.500 7l2.500-2.500 5 2 1 4c-1 3-3.500 3.500-6 3C9 21 3 14.500 1.500 7 1 4 2.500 1.500 5 1z"/>', claim: "flag", ships: '<circle cx="8.500" cy="7.500" r="4.700"/><path d="M0 22.500c0-13 17-13 17 0z"/><circle cx="17.500" cy="6.500" r="3.700"/><path d="M18.800 22.500H24c0-9-5-11-9.200-10 2.800 2.200 4 5.500 4 10z"/>', planet: BALL, helm: '<path fill-rule="evenodd" d="M10.500 0h3v3.700a8.400 8.400 0 0 1 3.600 1.500l2.700-2.700 2 2-2.700 2.700a8.400 8.400 0 0 1 1.500 3.300H24v3h-3.400a8.400 8.400 0 0 1-1.500 3.600l2.700 2.700-2 2-2.700-2.700a8.400 8.400 0 0 1-3.600 1.500V24h-3v-5.400a8.400 8.400 0 0 1-3.600-1.500l-2.700 2.700-2-2 2.700-2.700a8.400 8.400 0 0 1-1.500-3.600H0v-3h3.400a8.400 8.400 0 0 1 1.500-3.300L2.200 4.500l2-2 2.700 2.700a8.400 8.400 0 0 1 3.600-1.500zM12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10z"/><circle cx="12" cy="12" r="2.500"/>', map: "aim", go: "pull", door: DOOR };
/** What stands in space around you, far away. */
interface Far { key: string; at: { x: number; y: number; z: number }; name: string; color: string; /** A planet that you can fly to. */ to?: number; tap: () => void }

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
  private you = el("button", { className: "you", ariaLabel: LABEL, tip: LABEL });
  private looks = "";
  private way = el("button", { id: "way", hidden: true, tip: { name: "Pick a place to fly to", key: "Tab" } }, sign(BALL), el("span", {}, "Where to?"), el("kbd"));
  private posts = [0, 1].map(() => { const e = el("button", { className: "signpost" }, el("i"), el("b"), el("small")); e.hidden = true; return { e, key: "", tap: () => {} }; });
  /** The planet that you point at while you fly, by its number, or 0. */
  aims = 0;
  private aimed = "";
  private name = el("b");
  private plates = new Map<string, Plate>();
  private walls: Box[] = [];
  private measured = 0;
  private shape = 0;
  private where = "";
  private said = { text: "", until: 0 };
  private taught = 0;
  private moment = new MomentSign($("hud"));
  private desk: Desk; private view: ShipView; private tools: Tools;

  constructor(desk: Desk, view: ShipView, tools: Tools, menu: () => void, use: () => void, glove: () => void, act: (code: string) => void) {
    this.desk = desk; this.view = view; this.tools = tools; view.moments.hear((t) => { if (!document.querySelector("body.first-hint, #turn:not([hidden])")) this.say(t); });
    $("info").append(el("button", { className: "gh-menu", ariaLabel: "Menu", tip: { name: "Menu", key: "Esc" }, onclick: menu }, sign("menu")), el("div", {}, this.name));
    for (const q of this.posts) { $("plates").append(q.e); q.e.addEventListener("pointerdown", (v) => { v.stopPropagation(); q.tap(); }); q.e.addEventListener("click", (v) => { if (!v.detail) q.tap(); }); }
    this.tip.after(this.grab);
    this.grab.onclick = () => { glove(); this.grab.blur(); };
    this.tip.onclick = () => { use(); this.tip.blur(); };
    this.you.onclick = () => { act("KeyC"); this.you.blur(); };
    this.bar.append(this.you);
    // Pictures of everything you can fly to, on a page of its own. It has a key, because the mouse is caught while you fly.
    this.tip.before(this.way);
    this.way.onclick = () => { act("Tab"); this.way.blur(); };
  }
  /** Shows what somebody or something says, near the middle of the screen. */
  say(text: string): void { this.said = { text, until: performance.now() + Math.max(2600, 1200 + text.length * 60) }; }

  update(now: number, aim: Aim | null, prey: Prey | null, sticker: string, visible: boolean, touch: boolean, locked: boolean): void {
    const { state, me } = this.desk, p = state.players.get(me)!, ship = state.ships.get(p.ship), free = this.tools.free, show = visible && !!ship;
    for (const e of [this.bar, $("cross"), this.tip, this.grab, this.acts, this.way, $("say")]) e.hidden = !show;
    this.plate(show);
    if (this.view.moments.what === "photo" && ship?.fun.n && ship.fun.left < 5) this.said.until = 0;
    this.moment.update(this.view.moments, ship?.fun, this.view.camera, (v) => this.view.near.obj.localToWorld(v), show && !p.on && !p.seat && !this.view.orbit && !this.tools.paper && (this.desk.me === p.ship || state.ships.has(p.ship)));
    if (!show || !ship) return;
    const owner = state.players.get(p.ship), sits = !p.on && ship.pieces.get(String(p.seat))?.what === "captain", pilot = !!p.seat && !p.on && !sits, home = homeAt(state, p.on);
    const tour = this.desk.content().modes[state.mode]?.winBy === "kos";
    const progress = state.tourGoal ? `${p.kos} / ${state.tourGoal} ${state.tourGoal === 1 ? "room" : "rooms"}` : "Grand Tour";
    setText(this.name, tour ? progress : home ? (home.id === me ? "Your planet" : title(home.name)) : p.on ? `On ${placeAt(state, p.on)?.name ?? "a planet"}` : p.ship === me ? "Your ship" : `The ship of ${owner?.name ?? (this.desk.state.names.get(p.ship) || "somebody")}`);
const color = colorOf(p), looks = `${color}${p.skin}${touch}${hintsNow()}`;
    if (looks !== this.looks) { this.looks = looks; this.you.style.setProperty("--you", color); this.you.replaceChildren(face(color, skinOf(this.desk.content() as never, p)), el("b", {}, LABEL), ...(touch ? [] : [el("kbd", {}, hint("C"))])); }
    document.body.classList.toggle("flies", this.view.flies);
    this.bar.hidden = free || this.view.flies;
    $("cross").hidden = (free && (!padOn() || this.tools.paper || !!this.tools.pop.page)) || sits || this.view.flies;
    const go = pilot && !aim && this.aims && ship.goes !== this.aims ? `Fly to ${this.placeName(this.aims)}` : "", says = aim?.label ?? go;
    this.tip.hidden = free || !says;
    if (says) this.words(this.tip, touch ? "" : hint("E"), says);
    // What you can also pick up by hand needs no second button. On a phone there is only room for one.
    const got = p.grip ? state.players.get(p.grip)?.name : "", what = prey && !(aim && (touch || aim.order.k === "grab")) ? `Grab ${prey.who ? prey.name : `the ${THINGS[prey.name as keyof typeof THINGS]?.name ?? "thing"}`}` : got ? `Throw ${got}` : "";
    this.grab.hidden = free || !what;
    this.grab.classList.toggle("alone", this.tip.hidden);
    if (what) this.words(this.grab, touch ? "" : hint("F"), what);
    if (p.held) this.said = { text: `${state.players.get(p.held)?.name ?? "Somebody"} has you! ${touch ? "Tap Kick" : `Press ${hint("Space")}`} ${WRIGGLE} times to get out`, until: now + 100 };
    const guide = !tour ? "" : !state.tourGoal ? "Invite a friend or add a bot" : p.on ? "Go back aboard to find rooms" :
      p.seat ? "Stand up to explore" : p.ship === me || !owner?.inGame ? "Choose Visit and pick another ship" : !p.kos ? "Walk through a doorway to score" : "";
    setText($("say"), now < this.said.until ? this.said.text : !free ? guide || sticker : "");
    $("say").hidden = !$("say").textContent;
    setText($("hint"), guide || touch || padOn() || locked || free || p.seat || says ? "" : "Click to look around");
    this.way.hidden = !pilot || free;
    setText(this.way.lastElementChild as HTMLElement, padOn() ? hint("Left click") : "Tab");
    const at = !!war.map && !p.on && !pilot && isBridge(roomAt(this.view.near.deck, p.x - this.view.near.deck?.ox, p.y)?.[1]);
    // The table itself already offers the map, and the fewer buttons there are, the more you see of it.
    const table = at && !!aim && ship.pieces.get(String((aim.order as { id?: string }).id))?.what === "holo";
    // What you can always do here, whatever you look at.
    const list: [string, string][] = p.on ? [["in", "Back aboard"], ...(p.seat ? [["stand", "Stand up"] as [string, string]] : []), ...(home?.id !== me ? [["planet", "My planet"] as [string, string]] : [])] : [...(at && !table ? [["map", "Star map"] as [string, string]] : []), ...(ship.at ? [["out", "Step out"] as [string, string]] : []), ...(sits ? [["helm", "Take the helm"] as [string, string], ["stand", "Stand up"] as [string, string]] : []), ...(pilot ? [["stand", "Stand up"] as [string, string], ...(!ship.at && nearest(ship, this.desk.content().flight.main.near, this.view.homes.berths(state)) ? [["land", "Land here"] as [string, string]] : [])] : []), ...(pilot || sits || (at && aim && !tour) ? [] : [...(p.ship !== me ? [["home", "My ship"] as [string, string]] : aim?.order.k === "planet" && aim.order.id === me ? [] : [["planet", "My planet"] as [string, string]]), ["ships", "Visit"] as [string, string]])];
    const d = p.on || p.seat ? null : this.view.near.deck, room = d && this.view.near.owner === p.ship ? roomAt(d, p.x - d.ox, p.y)?.[1] : undefined;
    if (room && ship.rooms.size && [...ship.rooms.values()].some((r) => r.x === room.x && r.y === room.y && r.owner === me)) list.unshift(["claim", "Take your room back"]);
    if (p.call) list.unshift(["answer", `Pick up: ${state.players.get(p.call)?.name ?? "somebody"} calls`]);
    const key = free ? "" : `${list.join()}${touch}${hintsNow()}`;
    if (key !== this.where) {
      this.where = key;
      // A controller has a button for standing up and for the helm. The others are chosen with the stick.
      const pad = padOn(), mark = (k: string) => k === "stand" ? hint("Q") : pad ? (k === "helm" ? hint("E") : "") : KEYS[k] ?? "4", more = pad && !free && list.some(([k]) => !mark(k));
      this.acts.replaceChildren(...(more && !touch ? [el("kbd", { className: "more" }, hint("Left click"))] : []), ...(free ? [] : list.map(([k, text]) => el("button", { onclick: (e) => { this.desk.order((k === "planet" ? { k, id: me } : { k }) as never); (e.currentTarget as HTMLElement).blur(); } }, sign(DRAWN[k] ?? "star"), el("span", {}, text), ...(touch || !mark(k) ? [] : [el("kbd", {}, mark(k))])))));
    }
    const wreck = pilot ? [...state.wrecks.values()][0] : undefined, part = wreck && [...wreck.rooms.values()][0], loot = part && partOf(part.part).name.toLowerCase();
    const loose = !part ? "" : wreck!.hook === p.ship ? `You are pulling the ${loot} in!` : wreck!.hook ? `${this.nameOf(wreck!.hook)} pulls it in. Bump them to snap the rope!` : part.owner === me ? `Fly close to your ${loot} to catch it` : `Fly close to the ${loot} of ${this.nameOf(part.owner)} to hook it`;
    if (pilot) setText($("fly"), !enginesOf(ship).length ? "This ship has no engine on the outside" : ship.at ? `Landed on ${this.placeName(ship.at)}` : loose ? loose : ship.goes ? `Flying to ${this.placeName(ship.goes)}` : ship.burn || performance.now() > this.taught ? "" : touch || padOn() ? "Stick up: fly. Sideways: turn" : `${hint("W")} flies, ${hint("A")} and ${hint("D")} turn`);
    if (!pilot) this.taught = now + 9000;
    $("fly").hidden = !pilot || free || !$("fly").textContent;
  }
  /** Puts words on a button, and only when they are other words. */
  private words(b: HTMLElement, key: string, text: string): void { const k = `${key}|${text}`; if (b.dataset.k === k) return; b.dataset.k = k; b.replaceChildren(...(key ? [el("kbd", {}, key)] : []), el("span", {}, text)); }
  private placeName(n: number): string { const s = this.desk.state, h = homeAt(s, n); return h?.id === this.desk.me ? "your planet" : placeAt(s, n)?.name ?? "a planet"; }
  private nameOf(id: string): string { const s = this.desk.state; return s.players.get(id)?.name || s.names.get(id) || "somebody"; }
  private plate(show: boolean): void {
    const { state, me } = this.desk, used = new Set<string>(), self = state.players.get(me)!;
    const put = (key: string, at: { x: number; y: number; z: number } | null, text: string, color: string, tap?: () => void) => {
      if (!at) return;
      used.add(key);
      let p = this.plates.get(key);
      if (!p) { const e = el("div", { className: "plate" }, el("span")); if (tap) { e.classList.add("tap"); e.addEventListener("pointerdown", (v) => { v.stopPropagation(); tap(); }); } $("plates").append(e); this.plates.set(key, (p = { e, text: "", w: 0, h: 0, x: 0, y: 0, far: 0, up: 0, seen: true })); }
      if (p.text !== text) { p.text = text; setText(p.e.firstElementChild!, text); p.w = p.e.offsetWidth; p.h = p.e.offsetHeight; }
      p.e.style.color = color;
      Object.assign(p, at, { far: at.z });
    };
    if (show) {
      const visit = (id: string) => () => this.desk.order({ k: "visit", id });
      for (const [id, p] of state.players) if (id !== me) put(id, this.view.plate(id), p.name, colorOf(p), p.ship !== id && state.ships.has(id) ? visit(id) : undefined);
    }
    this.signs(show);
    for (const [k, p] of this.plates) if (!used.has(k)) { p.e.remove(); this.plates.delete(k); }
    this.spread();
  }
  /** Two signposts in space: one for what you point at, and one for the closest planet. Everything else keeps its name to itself. */
  private signs(show: boolean): void {
    const { state, me } = this.desk, self = state.players.get(me)!, list: Far[] = [], flies = this.view.flies, ship = state.ships.get(self.ship);
    if (show && !this.tools.free && (flies || self.on)) {
      const visit = (id: string) => () => this.desk.order({ k: "visit", id }), go = (n: number) => () => this.desk.order({ k: "go", to: n }), add = (key: string, at: { x: number; y: number; z: number } | null, name: string, color: string, tap: () => void, to = 0) => { if (at) list.push({ key, at, name, color, tap, ...(to ? { to } : {}) }); };
      for (const [id] of state.ships) if (id !== self.ship || self.on) { const p = state.players.get(id); if (p) add(`ship ${id}`, this.view.shipPlate(id), id === me ? "Your ship" : p.name, colorOf(p), visit(id)); }
      for (const [id, w] of state.wrecks) { const r = [...w.rooms.values()][0]; if (r) add(`wreck ${id}`, this.view.wreckPlate(id), `${r.owner === me ? "Your" : `${this.nameOf(r.owner)}:`} ${partOf(r.part).name.toLowerCase()}`, "#ffd166", () => {}); }
      for (const [id, h] of state.homes) { const n = HOME + h.slot; if (self.on !== n) add(`home ${id}`, this.view.homePlate(id), id === me ? "Your planet" : title(placeOf(id, h).name), colorOfHome(h), flies ? go(n) : () => this.desk.order({ k: "planet", id }), n); }
      for (const [i, q] of PLACES.entries()) if (self.on !== i + 1) add(`place ${i}`, this.view.placePlate(i), title(q.name), q.ground, flies ? go(i + 1) : () => {}, i + 1);
    }
    // What is loose in space always has its sign: that is what you are after.
    const mid = { x: innerWidth / 2, y: innerHeight * (flies ? 0.36 : 0.5) }, off = (f: Far) => Math.hypot(f.at.x - mid.x, (f.at.y - mid.y) * 0.8) - (f.key === this.aimed ? 30 : 0) - (f.key.startsWith("wreck") ? 400 : 0), wide = Math.min(innerWidth, innerHeight) * 0.24;
    const first = list.filter((f) => off(f) < wide && !(f.to && f.to === ship?.at)).sort((a, b) => off(a) - off(b))[0], near = flies ? list.filter((f) => f !== first && f.to && f.to !== ship?.at && f.at.z < 190).sort((a, b) => a.at.z - b.at.z)[0] : undefined;
    this.aimed = first?.key ?? ""; this.aims = flies ? first?.to ?? 0 : 0;
    // The thumbs have the lower corners of a phone.
    const thumbs = document.body.classList.contains("touch"), top = !thumbs ? 110 : innerHeight > innerWidth ? 214 : 118, low = (x: number) => Math.min(innerHeight * 0.72, thumbs && (x < 260 || x > innerWidth - 260) ? innerHeight - 196 : 1e9);
    const spot = (f: Far) => { const x = Math.max(90, Math.min(innerWidth - 90, f.at.x)); return { x, y: Math.max(top, Math.min(low(x), f.at.y)) }; };
    let next = near; if (first && next) { const a = spot(first), b = spot(next); if (Math.abs(a.x - b.x) < 190 && Math.abs(a.y - b.y) < 46) next = undefined; }
    [first, next].forEach((f, i) => {
      const q = this.posts[i]; q.e.hidden = !f; if (!f) { q.key = ""; return; }
      const key = `${f.key}|${f.name}`; if (key !== q.key) { q.key = key; setText(q.e.children[1] as HTMLElement, f.name); q.e.style.setProperty("--c", f.color); q.e.classList.remove("new"); void q.e.offsetWidth; q.e.classList.add("new"); }
      setText(q.e.children[2] as HTMLElement, `${Math.round(f.at.z / 5) * 5} m`); q.tap = f.tap; q.e.classList.toggle("on", !!f.to && ship?.goes === f.to); q.e.classList.toggle("far", i === 1);
      // Not under the edges and the buttons.
      const { x, y } = spot(f); q.e.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
    });
  }
  /** Keeps names off each other and off the buttons. The closest one goes first, and what finds no place is left out. */
  private spread(): void {
    if (!this.plates.size) return;
    // By the clock and not by frames, and at once when a phone is turned: a slow phone would keep names on top of the buttons.
    const now = performance.now(), shape = innerWidth * 10_000 + innerHeight;
    if (now > this.measured + 150 || shape !== this.shape) this.measured = now, this.shape = shape, this.walls = [...document.querySelectorAll("#info button, #info b, #postcards, #home-prizes, #bar button, #acts button, #goes button, #way, #tip, #grab, #fly, .act, .stick")].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0).map((r) => ({ l: r.left, t: r.top, r: r.right, b: r.bottom }));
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
