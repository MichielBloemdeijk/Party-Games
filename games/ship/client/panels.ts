import { colorOf } from "../../../core/client/character.ts";
import { el } from "../../../core/client/dom.ts";
import { ART, artName } from "../art.ts";
import { whyNot, whyStay } from "../build.ts";
import { nameOf } from "../crates.ts";
import { GAP, GRID } from "../deck.ts";
import { NOTE_LENGTH, HOME, homeAt } from "../home.ts";
import { C, PARTS, PART_IDS, isPart, partOf, type PartId } from "../parts.ts";
import type { Player, Prize } from "../schema.ts";
import { aboard, finds } from "./finds.ts";
import { colorOfHome } from "./home.ts";
import { colorOfRoom } from "./hull.ts";
import { modern } from "./models.ts";
import { keepsakes } from "./postcards.ts";
import { partName, type Pictures } from "./pictures.ts";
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
  private find: PartId | "" = "";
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
  leave(): void { this.find = ""; this.letter = { text: "", art: 0 }; this.spot = null; this.part = ""; this.room = ""; this.card = ""; this.key = ""; }

  update(visible: boolean): void {
    const { state, me } = this.desk, mode = this.tools.mode, open = this.tools.paper, ship = state.ships.get(me);
    // A wall plus always opens the full shelf. A new crate gets the next ordinary visit to Rooms.
    if (ship && !state.show.step && this.found !== state.found.size) {
      this.found = state.found.size;
      this.pending = finds(state, me).find((id) => !state.shared.includes(id) && !aboard(ship, id)) ?? "";
    }
    if (mode === "plan" && this.pending && !this.spot && !this.key) {
      this.find = this.pending;
      this.pending = "";
    }
    this.root.classList.toggle("prize", !!this.pending);
    this.landing(visible && !this.tools.free);
    this.root.hidden = !open;
    if (!open || !ship) { this.key = ""; return; }
    const crowd = [...state.players].map(([id, p]) => `${id}${p.name}${p.ship}${p.on}${p.color}`).join(), key = mode === "ships" ? `ships${crowd}|${[...state.ships.values()].map((s) => `${s.at}${[...s.rooms.values()].map((r) => r.loan)}`).join()}|${[...state.homes].map(([id, h]) => `${id}${h.name}${h.color}${h.unread}${h.rev}`).join()}` : mode === "mail" ? this.mailKey() : ["plan", this.find, this.find && partOf(this.find).kind === "seat" && aboard(ship, this.find), ship.pieces.size, [...ship.rooms.values()].map((r) => this.riders(r.x, r.y).map((p) => p.color).join("")).join(), this.part, this.spot?.x, this.spot?.y, this.room, ...[...ship.rooms].map(([id, r]) => `${id}${r.part}${r.x},${r.y},${r.color},${r.loan}`), state.found.size, state.shared.length, JSON.stringify(this.designs)].join();
    if (key === this.key) return;
    const old = this.key ? this.root.scrollTop : 0, close = el("button", { className: "close", ariaLabel: "Close", onclick: () => this.tools.set("") }, "✕");
    const offset = this.key ? this.root.querySelector(".strip")?.scrollLeft : 0;
    this.key = key;
    this.root.classList.toggle("post", mode === "mail");
    this.root.classList.toggle("finds", !!this.find);
    this.root.replaceChildren(close, ...(mode === "ships" ? this.ships() : mode === "mail" ? this.mail() : this.plan()));
    this.root.scrollTop = old;
    const strip = this.root.querySelector(".strip");
    if (strip && offset) strip.scrollLeft = offset;
  }
  private ships(): Node[] {
    const { state, me } = this.desk, self = state.players.get(me)!;
    const planets = [...state.homes].sort(([a, x], [b, y]) => Number(b === me) - Number(a === me) || Number(state.players.has(b)) - Number(state.players.has(a)) || x.name.localeCompare(y.name)).map(([id, h]) => {
      const there = [...state.players.values()].filter((q) => q.alive && q.on === HOME + h.slot).map((q) => q.name), mail = id === me && h.unread ? "You have mail. " : "";
      const b = el("button", { className: self.on === HOME + h.slot ? "on" : "", onclick: () => { this.desk.order({ k: "planet", id }); this.tools.set(""); } }, el("i", { className: "round" }), el("b", {}, id === me ? "Your own planet" : h.name || "Somebody"), el("small", {}, mail + (there.length ? `There now: ${there.join(", ")}` : state.players.has(id) ? "Nobody is there" : "Not here today, but you can visit")));
      const cards = keepsakes(h);
      if (cards.length) b.append(el("small", { className: "preview" }, cards[0].title + (cards.length > 1 ? ` +${cards.length - 1}` : "")));
      (b.firstElementChild as HTMLElement).style.background = colorOfHome(h);
      return b;
    });
    return [el("h2", {}, "Whose planet?"), el("div", { className: "ships" }, ...planets), el("h2", {}, "Whose ship?"), el("div", { className: "ships" }, ...[...state.ships].filter(([id]) => state.players.has(id)).map(([id, s]) => {
      const p = state.players.get(id)!, there = [...state.players.values()].filter((q) => q.alive && q.ship === id && !q.on).map((q) => q.name), b = el("button", { className: self.ship === id && !self.on ? "on" : "", onclick: () => { this.desk.order({ k: "visit", id }); this.tools.set(""); } }, el("i"), el("b", {}, id === me ? "Your own ship" : p.name), el("small", {}, `${there.length ? `Aboard: ${there.join(", ")}` : "Nobody is aboard"}${[...s.rooms.values()].filter((r) => r.owner).map((r) => `. Has ${r.owner === me ? "your" : "the"} ${partName(r.part).toLowerCase()}${r.owner === me ? "" : ` of ${state.names.get(r.owner) || "somebody"}`}`).join("")}`));
      (b.firstElementChild as HTMLElement).style.background = colorOf(p);
      return b;
    }))];
  }
  /** Who is in this square of your ship? */
  private riders(x: number, y: number): Player[] { const { state, me } = this.desk, slot = state.ships.get(me)!.slot; return [...state.players.values()].filter((p) => p.alive && !p.on && p.ship === me && Math.round((p.x - slot * GAP) / C) === x && Math.round(p.y / C) === y); }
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
  private chooseFind(id: PartId | ""): void {
    this.find = id;
    this.room = this.part = "";
    this.spot = null;
    this.root.scrollTop = 0;
    tune(id ? [523, 784] : [523, 392], 0.06);
  }

  private plan(): Node[] {
    const { state, me } = this.desk, ship = state.ships.get(me)!, R = this.desk.content().world.main, rooms = [...ship.rooms], grid = el("div", { className: "grid" }), chosen = ship.rooms.get(this.room);
    const mine = finds(state, me), prize = this.find, installed = prize && aboard(ship, prize);
    const swap = prize && partOf(prize).kind === "seat", part = prize || this.part;
    let blocked = "There are no free squares. Fold up a room first.";
    for (let y = GRID; y >= -GRID; y--) for (let x = GRID; x >= -GRID; x--) {
      const hit = rooms.find(([, r]) => r.x === x && r.y === y), near = rooms.some(([, r]) => Math.abs(r.x - x) + Math.abs(r.y - y) === 1);
      const why = !hit && near && part && !installed ? whyNot(ship, part, x, y, R) : "";
      if (!hit && near) blocked = why;
      const may = !hit && !installed && !swap && (chosen ? !whyStay(ship, chosen, x, y) : near && !why);
      const here = hit ? (prize ? hit[1].part === prize && !hit[1].owner : hit[0] === this.room) : this.spot?.x === x && this.spot.y === y;
      const b = el("button", { className: `${hit ? "room" : may ? "free" : "none"}${here ? " on" : ""}`, disabled: hit ? !!prize : !may, ariaLabel: hit ? partName(hit[1].part) : chosen ? "Move it here" : "Free place", onclick: () => {
        if (prize) this.desk.order({ k: "add", part: prize, x, y });
        else if (hit) { this.room = this.room === hit[0] ? "" : hit[0]; this.spot = null; }
        else if (chosen) this.move(chosen, x, y);
        else if (this.part) { this.desk.order({ k: "add", part: this.part, x, y }); this.part = ""; } else { this.spot = here ? null : { x, y }; this.room = ""; }
      } }, ...(hit ? [this.pics.part(hit[1].part as PartId, state.found.get(hit[1].part) === me)] : may ? ["+"] : []));
      if (hit) {
        b.style.background = colorOfRoom(hit[1]);
        const who = this.riders(x, y);
        if (who.length) b.append(el("span", { className: "who" }, ...who.slice(0, 6).map((p) => { const i = el("i"); i.style.background = colorOf(p); return i; })));
      }
      grid.append(b);
    }
    const tabs = el("div", { className: "row plan-tabs" },
      el("button", { className: prize ? "on" : "", ariaPressed: String(!!prize), onclick: () => { if (!prize) this.chooseFind(mine[0]); } }, "Your finds"),
      el("button", { className: prize ? "" : "on", ariaPressed: String(!prize), onclick: () => { if (prize) this.chooseFind(""); } }, "All parts"));
    if (prize) {
      const strip = el("div", { className: "strip" }, ...mine.map((id) => el("button", {
        className: id === prize ? "on" : "", ariaPressed: String(id === prize), ariaLabel: partName(id), title: partName(id), onclick: () => this.chooseFind(id),
      }, this.pics.part(id, true), ...(aboard(ship, id) ? [el("span", {}, "✓")] : []))));
      const action = installed ? el("div", { className: "row" }, el("strong", {}, "✓ On your ship"), el("button", { onclick: () => this.tools.set("") }, "Done"))
        : swap ? el("button", { className: "go", onclick: () => this.desk.order({ k: "add", part: prize, x: 0, y: 0 }) }, "Swap your seat")
        : el("strong", {}, blocked ? `${blocked} See All parts.` : "Tap a + to add it to your ship");
      return [tabs, el("div", { className: "fit" }, grid, el("div", { className: "pick-find" },
        el("div", { className: "feature" }, el("div", { className: "shine" }, this.pics.part(prize, true)),
          el("div", {}, el("h2", {}, partName(prize)), el("p", {}, partOf(prize).about))),
        ...(mine.length > 1 ? [strip] : []), action))];
    }
    const shelf = el("div", { className: "shelf" }, ...PART_IDS.map((id) => {
      const may = this.desk.may(id), finder = state.found.get(id), b = el("button", { className: this.part === id ? "on" : "", disabled: !may, title: may ? partOf(id).about : "Comes out of a crate", onclick: () => {
        // A seat takes the place of the one you have, so it needs no square.
        if (partOf(id).kind === "seat") { const s = rooms.find(([, r]) => partOf(r.part).kind === "seat")![1]; this.desk.order({ k: "add", part: id, x: s.x, y: s.y }); return; }
        if (this.spot) { this.desk.order({ k: "add", part: id, ...this.spot }); this.spot = null; } else this.part = this.part === id ? "" : id;
        this.room = "";
      } }, this.pics.part(id, finder === me), el("b", {}, may ? PARTS[id].name : "?"), el("small", {}, may ? KIND[PARTS[id].kind] : finder ? `Found by ${state.names.get(finder) || state.players.get(finder)?.name || "somebody"}` : "In a crate"));
      return b;
    }));
    const line = this.part ? `Now tap a free square for the ${PARTS[this.part].name.toLowerCase()}.` : this.spot ? "Now tap a part." : chosen ? `Tap a free square, and the giant glove puts the ${partName(chosen.part).toLowerCase()} there. With everybody in it.` : "Tap a part, then a free square. That is all.";
    const act = (text: string, onclick: () => void) => el("button", { onclick }, text);
    return [
      mine.length ? tabs : el("h2", {}, "Floor plan"), el("p", {}, line),
      el("div", { className: "two" },
        el("div", {}, grid, el("p", { className: "front" }, "The front is at the top"),
          el("div", { className: "row" }, ...(chosen ? [act(`${chosen.owner ? "Give back" : "Fold up"}: ${partName(chosen.part)}`, () => { this.desk.order({ k: "remove", x: chosen.x, y: chosen.y }); this.room = ""; })] : []), act("Undo", () => this.desk.order({ k: "back" })), act("SHAKE", () => this.desk.order({ k: "shake" }))),
          el("div", { className: "designs" }, ...Array.from({ length: 4 }, (_, n) => { const d = this.designs[n]; return el("div", {}, el("b", {}, `Design ${n + 1}`), el("small", {}, d ? `${d.rooms} rooms, ${d.pieces} pieces` : "Empty"), act("Keep", () => this.desk.order({ k: "keep", n })), ...(d ? [act("Build", () => this.desk.order({ k: "load", n }))] : [])); }))),
        shelf),
    ];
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
