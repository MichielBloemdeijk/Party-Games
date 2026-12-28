import type * as THREE from "three";
import { colorOf, skinOf } from "../../../core/client/character.ts";
import { face } from "../../../core/client/portraits.ts";
import { el } from "../../../core/client/dom.ts";
import { ART, artName } from "../art.ts";
import { whyNot, whyStay } from "../build.ts";
import { nameOf } from "../crates.ts";
import { GAP, SIDES } from "../deck.ts";
import { NOTE_LENGTH, HOME, homeAt, placeAt, placeOf } from "../home.ts";
import { C, PARTS, PART_IDS, isPart, partOf, type PartId } from "../parts.ts";
import { PLACES } from "../places.ts";
import type { Player, Prize } from "../schema.ts";
import { aboard, finds } from "./finds.ts";
import type { Doll } from "./doll.ts";
import { colorOfHome } from "./home.ts";
import { colorOfRoom } from "./hull.ts";
import { modern } from "./models.ts";
import { keepsakes } from "./postcards.ts";
import { partName, type Pictures } from "./pictures.ts";
import { icon } from "./popit.ts";
import { tune } from "./sounds.ts";
import { type Desk, type Tools } from "./tools.ts";

type Design = { rooms: number; pieces: number; stickers: number; squares: [number, number, string][] } | null;
const big = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const KIND = { seat: "Seat", engine: "Engine", extra: "Room" } as const;

/** The floor plan from above, and the list of ships. */
export class Panels {
  designs: Design[] = [];
  private root = document.getElementById("panel")!;
  private key = "";
  private part: PartId | "" = "";
  private pending: PartId | "" = "";
  private found = -1;
  /** The square where the next part goes, chosen with a plus on a wall. */
  private spot: { x: number; y: number } | null = null;
  private room = "";
  private desk: Desk; private tools: Tools; private pics: Pictures;
  private post = el("button", { id: "postcards", hidden: true, onclick: () => this.openMail() });
  private onPost = "";
  private card = "";
  constructor(desk: Desk, tools: Tools, pics: Pictures) {
    this.desk = desk; this.tools = tools; this.pics = pics;
    this.root.before(this.post);
  }
  /** Opens the plan to fill one square. */
  fill(x: number, y: number): void { this.tools.set("plan"); this.spot = { x, y }; this.part = ""; this.room = ""; }
  leave(): void { this.page = "rooms"; this.letter = { text: "", art: 0 }; this.spot = null; this.part = ""; this.room = ""; this.card = ""; this.key = ""; }

  update(visible: boolean): void {
    const { state, me } = this.desk, mode = this.tools.mode, open = this.tools.paper, ship = state.ships.get(me);
    // A wall plus always opens the full shelf. A new crate gets the next ordinary visit to Rooms.
    if (ship && !state.show.step && this.found !== state.found.size) {
      this.found = state.found.size;
      this.pending = finds(state, me).find((id) => !state.shared.includes(id) && !aboard(ship, id)) ?? "";
    }
    if (mode === "plan" && this.pending && !this.spot && !this.key) {
      if (partOf(this.pending).kind !== "seat") this.part = this.pending;
      this.pending = "";
    }
    this.root.classList.toggle("prize", !!this.pending);
    this.landing(visible && !this.tools.free);
    this.root.hidden = !open;
    if (visible && !this.tools.free) this.warm();
    if (!open || !ship) { this.key = ""; return; }
    const crowd = [...state.players].map(([id, p]) => `${id}${p.name}${p.ship}${p.on}${p.color}`).join(), key = mode === "ships" ? `ships${document.body.classList.contains("flies")}${crowd}|${[...state.ships.values()].map((s) => `${s.at}${[...s.rooms.values()].map((r) => r.loan)}`).join()}|${[...state.homes].map(([id, h]) => `${id}${h.name}${h.color}${h.unread}${h.rev}`).join()}` : mode === "mail" ? this.mailKey() : ["plan", this.page, this.part, this.spot?.x, this.spot?.y, this.room, ...[...ship.rooms].map(([id, r]) => `${id}${r.part}${r.x},${r.y},${r.color},${r.loan}`), state.found.size, state.shared.length, JSON.stringify(this.designs)].join();
    if (mode === "plan") this.room3d();
    if (key === this.key || this.drag) return;
    const old = this.key ? this.root.scrollTop : 0, close = el("button", { className: "close", ariaLabel: "Close", onclick: () => this.tools.set("") }, "✕");
    const offset = this.key ? this.root.querySelector(".strip")?.scrollLeft : 0;
    this.key = key;
    this.root.classList.toggle("post", mode === "mail");
    this.root.classList.toggle("doll", mode === "plan"); this.root.classList.toggle("visit", mode === "ships");
    this.root.replaceChildren(close, ...(mode === "ships" ? this.ships() : mode === "mail" ? this.mail() : this.plan()));
    this.root.scrollTop = old;
    const strip = this.root.querySelector(".strip");
    if (strip && offset) strip.scrollLeft = offset;
  }
  /** Your friends, each with their ship and where they are. One tap and you are there. Bots come last, and your own ship is the button at the top. */
  private ships(): Node[] {
    const { state, me } = this.desk, self = state.players.get(me)!, go = (o: { k: "visit" | "planet"; id: string }) => () => { this.desk.order(o); this.tools.set(""); tune([392, 587], 0.07); };
    const name = (text: string) => el("b", { className: "name" }, text), there = (yes: (q: Player) => boolean) => [...state.players.values()].filter((q) => q.alive && yes(q));
    const port = (q: Player) => { const w = el("span", { className: "port", title: q.name }, face(colorOf(q), skinOf(this.desk.content() as never, q))); w.style.setProperty("--c", colorOf(q)); return w; };
    const globe = (id: string, label = "") => {
      const h = state.homes.get(id)!, crowd = there((q) => q.on === HOME + h.slot), mail = id === me && h.unread, b = el("button", { className: `globe${self.on === HOME + h.slot ? " here" : ""}${mail ? " mail" : ""}`, ariaLabel: id === me ? "Your own planet" : `The planet of ${h.name || "somebody"}`, title: "Planet", onclick: go({ k: "planet", id }) }, el("i", {}, this.pics.home(id, h)), ...(label ? [name(label), ...(id !== me && keepsakes(h).length ? [el("small", {}, keepsakes(h)[0].title)] : [])] : []), ...(crowd.length ? [el("span", { className: "crowd" }, ...crowd.slice(0, 3).map(port))] : []));
      b.style.setProperty("--c", colorOfHome(h)); return b;
    };
    if (document.body.classList.contains("flies")) return this.sights();
    const list = [...state.ships].filter(([id]) => id !== me && state.players.has(id)).sort(([a], [b]) => Number(state.players.get(a)!.bot) - Number(state.players.get(b)!.bot)), away = [...state.homes].filter(([id]) => id !== me && !state.players.has(id)).sort(([, a], [, b]) => a.name.localeCompare(b.name)).slice(0, 8);
    // Where the owner is, in the fewest words.
    const where = (p: Player, id: string): string => p.on ? "On a planet" : p.ship === id ? "At home" : p.ship === me ? "On your ship" : `With ${state.players.get(p.ship)?.name ?? "a friend"}`;
    const cards = list.map(([id, s]) => {
      const p = state.players.get(id)!, crowd = there((q) => q.ship === id && !q.on), here = self.ship === id && !self.on, lent = [...s.rooms.values()].find((r) => r.owner), home = p.ship === id && !p.on;
      const b = el("button", { className: `berth${here ? " here" : ""}${home ? " in" : ""}`, ariaLabel: `Go to the ship of ${p.name}`, onclick: go({ k: "visit", id }) }, this.pics.ship(id, s, colorOf(p)), name(p.name), el("small", {}, here ? "You are here" : lent ? `Has ${lent.owner === me ? "your" : "a stolen"} ${partName(lent.part).toLowerCase()}` : p.bot && home ? "Bot, at home" : where(p, id)), el("span", { className: "ports" }, ...crowd.slice(0, 5).map(port)));
      const w = el("div", { className: "dock" }, b); w.style.setProperty("--c", colorOf(p)); if (state.homes.has(id)) w.append(globe(id)); return w;
    });
    const mine = el("div", { className: "mine" }, ...(self.ship !== me || self.on ? [el("button", { className: "candy gold", onclick: go({ k: "visit", id: me }) }, "My ship")] : []), ...(state.homes.has(me) ? [globe(me, "My planet")] : []));
    return [el("header", {}, el("h2", {}, "Visit"), mine), cards.length ? el("div", { className: "docks" }, ...cards) : el("p", { className: "alone" }, "Nobody else is here yet. Friends join at the address in the main menu."), ...(away.length ? [el("h3", {}, "Away, but their planet is open"), el("div", { className: "globes" }, ...away.map(([id]) => globe(id, state.homes.get(id)!.name || "Somebody")))] : [])];
  }
  /** Where the pilot can fly to, never more than eight: your own planet, the planets of who is here, and the places that are closest. */
  private sights(): Node[] {
    const { state, me } = this.desk, self = state.players.get(me)!, s = state.ships.get(self.ship)!, far = (x: number, y: number) => Math.hypot(x - s.x, y - s.y), all: { to: number; name: string; d: number; color: string; pic: () => HTMLCanvasElement }[] = [];
    for (const [id, h] of state.homes) if (id === me || state.players.get(id)?.alive) { const q = placeOf(id, h); all.push({ to: HOME + h.slot, name: id === me ? "Your planet" : h.name || "Somebody", d: id === me ? -1 : far(q.x, q.y) - 60, color: colorOfHome(h), pic: () => this.pics.home(id, h) }); }
    PLACES.forEach((q, i) => all.push({ to: i + 1, name: q.name.replace(/^the /, "").replace(/^./, (c) => c.toUpperCase()), d: far(q.x, q.y), color: q.ground, pic: () => this.pics.place(i) }));
    const list = all.filter((q) => q.to !== s.at).sort((a, b) => a.d - b.d).slice(0, 8);
    return [el("header", {}, el("h2", {}, "Where to?")), el("div", { className: "sights" }, ...list.map((q) => { const b = el("button", { className: `sight${s.goes === q.to ? " here" : ""}`, ariaLabel: `Fly to ${q.name}`, onclick: () => { this.desk.order({ k: "go", to: q.to }); this.tools.set(""); tune([392, 587], 0.07); } }, q.pic(), el("b", { className: "name" }, q.name), el("small", {}, `${Math.max(5, Math.round((far(...(this.spotOf(q.to))) / 5)) * 5)} m`)); b.style.setProperty("--c", q.color); return b; }))];
  }
  private spotOf(n: number): [number, number] { const q = placeAt(this.desk.state, n); return q ? [q.x, q.y] : [0, 0]; }
  private warmed = 0;
  /** Draws the pictures of ships and places before anybody asks for them, so that the page opens complete. */
  private warm(): void {
    const now = performance.now(); if (now < this.warmed) return; this.warmed = now + 2500;
    const { state } = this.desk; for (const [id, s] of state.ships) { const p = state.players.get(id); if (p) this.pics.ship(id, s, colorOf(p)); }
    for (const [id, h] of state.homes) if (state.players.get(id)?.alive) this.pics.home(id, h);
    PLACES.forEach((_, i) => this.pics.place(i));
  }
  /** Called when a room goes, for whoever shows it. */
  onLift: () => void = () => {};
  /** The glove takes a whole room, and the plan steps aside for that. */
  private move(r: { x: number; y: number }, x: number, y: number): void {
    this.desk.order({ k: "move", x: r.x, y: r.y, toX: x, toY: y });
    this.room = "";
    this.onLift();
  }

  // ---------------------------------------------------------------- the mailbox

  /** What you write, kept while somebody else posts something. */
  private letter = { text: "", art: 0 };
  private get box() {
    const { state, me } = this.desk, place = homeAt(state, state.players.get(me)!.on);
    return place ? { id: place.id, h: state.homes.get(place.id)!, mailbox: place.can.some((u) => u.does === "mail") } : null;
  }
  private author(id: string): string {
    const { state, me } = this.desk;
    return id === me ? "You" : state.players.get(id)?.name || state.names.get(id) || "Somebody";
  }
  private landing(show: boolean): void {
    const b = show ? this.box : null;
    this.post.hidden = !b || (!b.mailbox && !b.h.words.size && !b.h.notes.length);
    if (!b || this.post.hidden) return;
    const { id, h } = b, mine = id === this.desk.me;
    const last = h.notes[h.notes.length - 1];
    const key = [id, h.rev, h.color, h.unread, h.notes.length, last?.by, last?.art, h.words.size && modern("prize")].join();
    if (key === this.onPost) return;
    this.onPost = key;
    const cards = keepsakes(h), top = cards[0];
    const mail = mine && h.unread ? [...h.notes].reverse().find((n) => n.by !== id) : undefined;
    const art = mail?.art ? this.pics.art(mail.art) : top && !mail ? this.pics.stamp(top, colorOfHome(h)) : this.pics.piece("mailbox");
    const label = mail ? "New mail" : top ? top.label : mine ? "Your mailbox" : "Guest book";
    const title = mail ? `From ${this.author(mail.by)}` : top?.title ?? (!b.mailbox || (mine && h.notes.length) ? "Read notes" : "Leave a note");
    this.post.classList.toggle("unread", !!mail);
    this.post.replaceChildren(art, el("span", {}, el("small", {}, label), el("b", {}, title)),
      el("strong", {}, el("kbd", {}, "M"), mail ? "Read" : cards.length ? "Postcards" : "Open", " ›"));
  }
  openMail(): void {
    const b = this.box;
    if (!b || this.post.hidden) return;
    this.tools.set("mail");
    if (this.tools.mode !== "mail") return;
    if (b.id === this.desk.me && b.h.unread) this.desk.order({ k: "readMail" });
    tune([523, 784], 0.06);
  }
  private mailKey(): string {
    const b = this.box;
    if (!b) { this.tools.set(""); return "none"; }
    return JSON.stringify(["mail", b.id, b.h.rev, b.h.name, b.h.words.size && modern("prize"), this.card, this.letter.art, this.desk.album().album.length, ...[...b.h.notes].map((n) => [n.by, n.text, n.art])]);
  }
  private mail(): Node[] {
    const b = this.box, { state, me } = this.desk;
    if (!b) return [];
    const mine = b.id === me, notes = [...b.h.notes], old = this.root.querySelector("input"), typing = !!old && document.activeElement === old;
    const input = el("input", { type: "text", maxLength: NOTE_LENGTH, value: this.letter.text, placeholder: "A short note", ariaLabel: "A short note", enterKeyHint: "send" });
    const send = () => { this.letter.text = input.value; if (!this.letter.text.trim() && !this.letter.art) { this.desk.tell("Write something, or pick a sticker."); return; } this.desk.order({ k: "note", ...this.letter }); this.letter = { text: "", art: 0 }; this.key = ""; this.tools.set(""); };
    input.oninput = () => { this.letter.text = input.value; };
    input.onkeydown = (e) => { if (e.key === "Enter") send(); else if (e.key === "Escape") this.tools.set(""); };
    if (typing) {
      const { selectionStart, selectionEnd } = old;
      queueMicrotask(() => { input.focus(); input.setSelectionRange(selectionStart, selectionEnd); });
    }
    const list = notes.map((n, i) => el("div", { className: "note" }, ...(n.art ? [this.pics.art(n.art)] : []), el("div", {}, ...(n.text ? [el("p", {}, n.text)] : []), el("small", {}, this.author(n.by))), ...(mine ? [el("button", { ariaLabel: "Throw this note away", onclick: () => this.desk.order({ k: "tear", n: i }) }, "✕")] : []))).reverse();
    const inbox = list.length ? [el("div", { className: "notes" }, ...list)] : [];
    const cards = keepsakes(b.h), at = Math.max(0, cards.findIndex((c) => c.id === this.card)), card = cards[at];
    const heading = el("h2", {}, mine ? "Your postcards" : `Postcards from ${b.h.name || "this planet"}`);
    if (inbox.length) heading.append(el("button", { className: "read-notes", onclick: () => {
      inbox[0].scrollTop = 0;
      inbox[0].scrollIntoView({ block: "nearest" });
    } }, list.length === 1 ? "1 note ↓" : `${list.length} notes ↓`));
    const kids: Node[] = [heading];
    if (card) {
      const arrow = (back: boolean) => el("button", { ariaLabel: back ? "Previous postcard" : "Next postcard", onclick: () => {
        this.card = cards[(at + (back ? -1 : 1) + cards.length) % cards.length].id;
        tune(back ? [587, 440] : [440, 587], 0.045);
      } }, back ? "‹" : "›");
      const quote = el("button", { className: "quote", onclick: () => {
        this.letter.text = input.value = `“${card.title}” `;
        quote.disabled = true;
        input.focus();
      } }, "Quote");
      quote.disabled = !!input.value;
      input.oninput = () => { this.letter.text = input.value; quote.disabled = !!input.value; };
      kids.push(el("div", { className: "souvenir" }, el("div", { className: "stamp" }, this.pics.stamp(card, colorOfHome(b.h))),
        el("div", {}, el("small", {}, card.label), el("strong", {}, card.title), el("p", {}, card.detail)),
        el("div", { className: "turn-page" }, ...(cards.length > 1 ? [arrow(true), el("b", {}, `${at + 1} / ${cards.length}`), arrow(false)] : []), ...(b.mailbox ? [quote] : []))));
    }
    if (mine) kids.push(...inbox);
    if (b.mailbox) {
      const strip = el("div", { className: "strip" }, ...this.desk.album().album.map((n) => el("button", {
        className: n === this.letter.art ? "on" : "", ariaLabel: artName(n), onclick: () => { this.letter.art = this.letter.art === n ? 0 : n; },
      }, this.pics.art(n))));
      kids.push(el("div", { className: "write" }, input, el("button", { className: "go", onclick: send }, "Post it")),
        el("p", {}, state.players.get(b.id)?.bot ? "Bots only keep notes for this visit." : "Leave a note or a sticker for everyone to see."), strip);
    }
    if (!mine) kids.push(...inbox);
    return kids;
  }
  // ---------------------------------------------------------------- the doll's house

  doll!: Doll;
  camera!: THREE.PerspectiveCamera;
  /** Which board is on the table: the rooms, or the drawings that you kept. */
  private page: "rooms" | "drawings" = "rooms";
  /** The tile under your finger, on its way to a square. */
  private drag: { id: PartId; pic: HTMLElement; x: number; y: number; on: boolean } | null = null;
  private get ship() { return this.desk.state.ships.get(this.desk.me)!; }
  private rules() { return this.desk.content().world.main; }
  /** Does what is chosen fit on this square? */
  private fits(x: number, y: number): boolean {
    const ship = this.ship, chosen = ship.rooms.get(this.room), id = this.drag?.id ?? this.part;
    return chosen ? !whyStay(ship, chosen, x, y) : id ? partOf(id).kind !== "seat" && !whyNot(ship, id, x, y, this.rules()) : this.spot?.x === x && this.spot.y === y;
  }
  /** A finger on the ship itself. */
  private touch(x: number, y: number): void {
    const q = this.doll.cell(this.camera, x, y), ship = this.ship; if (!q) { this.room = this.part = ""; this.spot = null; return; }
    const hit = [...ship.rooms].find(([, r]) => r.x === q.x && r.y === q.y);
    if (hit) { this.room = this.room === hit[0] ? "" : hit[0]; this.part = ""; this.spot = null; tune(this.room ? [440, 587] : [440, 330], 0.05); return; }
    const chosen = ship.rooms.get(this.room);
    if (chosen) { const why = whyStay(ship, chosen, q.x, q.y); if (why) this.no(why); else this.move(chosen, q.x, q.y); return; }
    if (this.part) { this.add(this.part, q); return; }
    if (SIDES.some(([a, b]) => [...ship.rooms.values()].some((r) => r.x === q.x + a && r.y === q.y + b))) { this.spot = this.spot?.x === q.x && this.spot.y === q.y ? null : q; tune([587, 784], 0.05); }
  }
  private no(why: string): void { this.desk.tell(why); tune([190, 150], 0.09); }
  private add(id: PartId, q: { x: number; y: number }): void {
    const why = whyNot(this.ship, id, q.x, q.y, this.rules()); if (why) { this.no(why); return; }
    this.desk.order({ k: "add", part: id, ...q }); this.part = ""; this.spot = null; this.room = "";
  }
  /** Somebody takes a room off the board. */
  private take(id: PartId): void {
    // A seat takes the place of the one you have, so it needs no square.
    if (partOf(id).kind === "seat") { if (aboard(this.ship, id)) { this.no("That is your seat already."); return; } const s = [...this.ship.rooms.values()].find((r) => partOf(r.part).kind === "seat")!; this.desk.order({ k: "add", part: id, x: s.x, y: s.y }); tune([392, 523, 659], 0.06); return; }
    this.room = "";
    if (this.spot) { this.add(id, this.spot); return; }
    this.part = this.part === id ? "" : id; tune(this.part ? [440, 659] : [440, 330], 0.05);
  }
  private follow(e: PointerEvent, id: PartId, tile: HTMLElement): void {
    if (e.button) return;
    const from = { x: e.clientX, y: e.clientY }, move = (q: PointerEvent) => {
      if (q.pointerId !== e.pointerId) return;
      if (!this.drag) {
        const dx = q.clientX - from.x, dy = q.clientY - from.y;
        const side = innerHeight <= 520 && innerWidth > innerHeight, off = side ? -dx : -dy, along = Math.abs(side ? dy : dx);
        if (q.pointerType === "touch" ? off < 10 || along > off * 1.4 : Math.hypot(dx, dy) < 8) return;
        const pic = el("div", { className: "carried" }, this.pics.part(id, this.desk.state.found.get(id) === this.desk.me)); document.body.append(pic);
        this.drag = { id, pic, x: 0, y: 0, on: false }; this.part = id; this.room = ""; this.spot = null; tile.classList.add("gone"); tune([440, 659], 0.05);
      }
      const d = this.drag; d.x = q.clientX; d.y = q.clientY - (q.pointerType === "touch" ? 56 : 0); d.pic.style.transform = `translate(${d.x}px, ${d.y}px)`;
      const over = this.doll.cell(this.camera, d.x, d.y); if (over?.x !== this.doll.over?.x || over?.y !== this.doll.over?.y) { if (over && this.fits(over.x, over.y)) tune([740], 0.03); this.doll.over = over; }
    }, up = (q: PointerEvent) => {
      if (q.pointerId !== e.pointerId) return;
      removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", up);
      const d = this.drag, over = this.doll.over; this.drag = null; this.doll.over = null; if (!d) return;
      d.pic.remove(); tile.classList.remove("gone"); addEventListener("click", (c) => { c.stopPropagation(); c.preventDefault(); }, { capture: true, once: true }); setTimeout(() => dispatchEvent(new Event("dropped")), 0);
      if (q.type === "pointerup" && over && partOf(id).kind !== "seat") this.add(id, over); else if (q.type === "pointerup" && over) { this.part = ""; this.take(id); } else this.part = "";
    };
    addEventListener("pointermove", move); addEventListener("pointerup", up); addEventListener("pointercancel", up);
  }
  /** Keeps the picture between the sign at the top and the board. */
  private room3d(): void {
    const d = this.doll, board = this.root.querySelector(".board")?.getBoundingClientRect(), top = this.root.querySelector(".head")?.getBoundingClientRect(), wide = innerWidth > innerHeight && innerHeight <= 520;
    d.fits = (x, y) => this.fits(x, y); d.chosen = this.ship.rooms.get(this.room) ?? null;
    if (board) Object.assign(d.cover, wide ? { left: 0, right: innerWidth - board.left, top: 8, bottom: 8 } : { left: 0, right: 0, top: top ? top.bottom : 60, bottom: innerHeight - board.top });
  }
  private plan(): Node[] {
    const { state, me } = this.desk, ship = this.ship, chosen = ship.rooms.get(this.room), mine = finds(state, me), fixed = chosen?.part === "bridge" || (chosen && partOf(chosen.part).kind === "seat");
    const stage = el("div", { className: "stage" });
    stage.onpointerdown = (e) => { const at = { x: e.clientX, y: e.clientY }; stage.onpointerup = (q) => { if (Math.hypot(q.clientX - at.x, q.clientY - at.y) < 14) this.touch(q.clientX, q.clientY); }; };
    stage.onpointermove = (e) => { if (!this.drag && e.pointerType === "mouse") this.doll.over = this.part || this.room ? this.doll.cell(this.camera, e.clientX, e.clientY) : null; };
    const head = this.part ? [`Put the ${PARTS[this.part].name.toLowerCase()} on a square`] : chosen ? [partName(chosen.part), chosen.owner && chosen.owner !== me ? "Borrowed from a friend" : "Tap a square to move it"] : this.spot ? ["Pick a room for this square"] : ["Your ship", "Drag a room onto a square"];
    const but = (cls: string, pic: string, text: string, onclick: () => void) => el("button", { className: cls, ariaLabel: text, onclick }, icon(pic), el("b", {}, text));
    const tools = el("div", { className: "tools" }, ...(chosen && !fixed ? [but("fold", "trash", chosen.owner ? "Give back" : "Fold up", () => { this.desk.order({ k: "remove", x: chosen.x, y: chosen.y }); this.room = ""; tune([523, 392, 262], 0.06); })] : []), but("", "undo", "Undo", () => this.desk.order({ k: "back" })), but("", "shake", "Shake", () => this.desk.order({ k: "shake" })));
    const seen = PART_IDS.filter((id) => this.desk.may(id)), order = [...seen.filter((id) => mine.includes(id) && !aboard(ship, id)), ...seen.filter((id) => !(mine.includes(id) && !aboard(ship, id)))], shut = PART_IDS.length - seen.length;
    const tiles = order.map((id) => {
      const gold = state.found.get(id) === me, b = el("button", { className: `tile${this.part === id ? " on" : ""}${gold ? " gold" : ""}${mine.includes(id) && !aboard(ship, id) ? " new" : ""}`, title: partOf(id).about, ariaLabel: partName(id), onclick: () => this.take(id) }, this.pics.part(id, gold), el("b", {}, PARTS[id].name), el("small", { className: PARTS[id].kind }, KIND[PARTS[id].kind]));
      b.style.setProperty("--c", colorOfRoom({ part: id, color: 0 })); b.addEventListener("pointerdown", (e) => this.follow(e, id, b)); b.ondragstart = () => false; return b;
    });
    if (shut) tiles.push(el("button", { className: "tile shut", disabled: true }, el("i", {}, "?"), el("b", {}, `${shut} more`), el("small", {}, "In crates")));
    const drawings = Array.from({ length: 4 }, (_, n) => {
      const d = this.designs[n], c = el("canvas", { width: 150, height: 110 }), g = c.getContext("2d")!;
      g.strokeStyle = "#ffffff30"; g.lineWidth = 1; for (let i = 0; i < 16; i++) { g.beginPath(); g.moveTo(i * 10, 0); g.lineTo(i * 10, 110); g.moveTo(0, i * 10); g.lineTo(150, i * 10); g.stroke(); }
      for (const [x, y, part] of d?.squares ?? []) { g.fillStyle = colorOfRoom({ part, color: 0 }); g.strokeStyle = "#fff"; g.lineWidth = 2; g.beginPath(); g.roundRect(65 - x * 20, 45 - y * 20, 19, 19, 4); g.fill(); g.stroke(); }
      return el("div", { className: `drawing${d ? "" : " bare"}` }, c, el("small", {}, d ? `${d.rooms} rooms, ${d.pieces} pieces` : "Nothing here yet"), el("div", {}, el("button", { onclick: () => { this.desk.order({ k: "keep", n }); tune([523, 659, 784], 0.06); } }, d ? "Save over" : "Save this ship"), ...(d ? [el("button", { className: "go", onclick: () => this.desk.order({ k: "load", n }) }, "Build")] : [])));
    });
    const tab = (p: "rooms" | "drawings", text: string) => el("button", { className: this.page === p ? "on" : "", ariaPressed: String(this.page === p), onclick: () => { this.page = p; tune([523], 0.04); } }, text);
    const strip = el("div", { className: "strip" }, ...(this.page === "rooms" ? tiles : drawings));
    strip.onwheel = (e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) strip.scrollLeft += e.deltaY; };
    return [stage, el("div", { className: "head" }, el("h2", {}, head[0]), ...(head[1] ? [el("p", {}, head[1])] : [])), tools, el("div", { className: "board" }, el("div", { className: "tabs" }, tab("rooms", "Rooms"), tab("drawings", "Drawings")), strip)];
  }
}

/** Bags and crates open on every screen at the same time. */
export class ShowView {
  private root = document.getElementById("show")!;
  private key = "";
  private mine: { list: Prize[]; until: number } | null = null;
  private desk: Desk; private pics: Pictures;
  constructor(desk: Desk, pics: Pictures) { this.desk = desk; this.pics = pics; }
  /** Only for you: a box on a planet, or bags that you missed. */
  own(list: Prize[]): void { this.mine = { list, until: performance.now() + 6500 }; }
  private card(p: Pick<Prize, "kind" | "what" | "gold">, i: number, small = false): HTMLElement {
    const pics = p.kind === "stickers" ? p.what.split(",").map((n) => this.pics.art(Number(n))) : p.kind === "thing" ? [this.pics.thing(p.what)] : p.kind === "none" ? [] : [this.pics.part(p.what as PartId, true)];
    const c = el("div", { className: `card ${p.kind}${small ? " small" : ""}` }, el("div", { className: "in" }, ...pics), el("b", {}, p.kind === "stickers" ? "Stickers" : p.kind === "gold" ? `Gold paint: ${nameOf(p)}` : p.kind === "none" ? "Empty. You have everything" : big(nameOf(p))), el("small", {}, p.kind === "part" ? "New part" : p.kind === "stickers" ? p.what.split(",").map((n) => ART[Number(n)]).join(", ") : p.kind === "thing" ? "For your ship" : ""));
    c.style.animationDelay = `${0.5 + i * 0.35}s`;
    return c;
  }
  get visible(): boolean { return !this.root.hidden; }
  /** Is it your turn to pick? */
  get picks(): boolean { const s = this.desk.state.show; return s.step === "crate" && s.who === this.desk.me && !s.prizes.length && s.options.length > 1; }
  update(now: number): void {
    const { state, me } = this.desk, s = state.show, name = (id: string) => (id === me ? "You" : state.players.get(id)?.name ?? "Somebody");
    if (this.mine && now > this.mine.until) this.mine = null;
    const key = s.step ? `${s.step}${s.n}${s.who}${s.prizes.length}${s.options.join()}` : this.mine ? `mine${this.mine.until}` : "";
    const bar = this.root.querySelector<HTMLElement>(".left i");
    if (bar) bar.style.width = `${Math.min(100, s.left * 10)}%`;
    if (key === this.key) return;
    const fresh = !this.key;
    this.key = key;
    this.root.hidden = !key;
    if (!key) return;
    const kids: Node[] = [], prizes = [...s.prizes], left = el("div", { className: "left" }, el("i"));
    if (!s.step) kids.push(el("h2", {}, "For you"), el("div", { className: "cards" }, ...this.mine!.list.map((p, i) => this.card(p, i))));
    else if (s.step === "bags") {
      const others = [...new Set(prizes.map((p) => p.id))].filter((id) => id !== me);
      kids.push(...this.pics.loot("lootbag", "#ff8a5b", "#4cc9f0"), el("h2", {}, "Everybody opens two bags"), el("div", { className: "cards" }, ...prizes.filter((p) => p.id === me).map((p, i) => this.card(p, i))),
        el("div", { className: "others" }, ...others.map((id) => el("p", {}, el("b", {}, name(id)), " got ", prizes.filter((p) => p.id === id).map((p) => (p.kind === "stickers" ? `${p.what.split(",").length} stickers` : p.kind === "gold" ? `gold for the ${nameOf(p).toLowerCase()}` : nameOf(p) || "nothing new")).join(" and "), "."))));
    } else if (s.step === "crate") {
      const mine = s.who === me, open = prizes.length > 0;
      const prize = prizes[0];
      if (prize?.kind === "part") {
        const part = prize.what as PartId, shared = this.desk.content().world.main.shareNow;
        const hint = mine ? (shared ? "Open Rooms after the crates. Only yours is gold." : "Open Rooms after the crates. Friends can build it next session.")
          : shared ? "You can build one too. Only the finder gets gold." : "You can build one next session. Only the finder gets gold.";
        kids.push(el("div", { className: "reveal" },
          el("div", { className: "shine" }, this.pics.part(part, true)),
          el("div", {}, el("strong", {}, mine ? "Yours in gold" : `${name(s.who)} found it in gold`),
            el("h2", {}, partName(part)), el("p", {}, partOf(part).about),
            el("small", {}, hint))));
        // The reveal gives us time to draw the plan, still only one picture per frame.
        const ship = state.ships.get(me);
        if (mine && ship) for (const room of ship.rooms.values()) {
          if (isPart(room.part)) this.pics.preparePart(room.part, state.found.get(room.part) === me);
        }
      } else kids.push(...(open ? [] : this.pics.loot("lootbox", "#ff8a5b")), el("h2", {}, open ? `A crate for ${mine ? "you" : name(s.who)}` : s.n ? `Crate ${s.n} is for ${mine ? "you" : name(s.who)}` : `This crate waited for ${mine ? "you" : name(s.who)}`), el("p", {}, open ? "All the rare parts have been found." : mine ? "Pick one of these three." : `${name(s.who)} picks one of three.`),
        el("div", { className: "cards" }, ...(open ? prizes.map((p) => this.card(p, 0)) : [...s.options].map((id, n) => { const b = el("button", { className: "card pick", disabled: !mine, onclick: () => this.desk.order({ k: "pick", n }) }, el("div", { className: "in" }, this.pics.part(id as PartId, true)), el("b", {}, partName(id)), el("small", {}, partOf(id).about)); b.style.animationDelay = `${n * 0.2}s`; return b; }))));
      if (open) tune([392, 523, 659, 784]);
    } else kids.push(...this.pics.loot("lootbox", "#ff8a5b"), el("h2", {}, "A crate for everybody who had none"), el("div", { className: "cards" }, ...prizes.map((p, i) => { const c = this.card(p, i * 0.5, prizes.length > 4); c.prepend(el("em", {}, name(p.id))); return c; })));
    if (s.step) kids.push(left);
    this.root.replaceChildren(...kids);
    if (fresh || s.step === "crate") tune([262, 330, 392], 0.07);
  }
}
