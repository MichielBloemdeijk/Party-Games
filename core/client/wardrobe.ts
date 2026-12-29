import { SKIN_FIELDS, type SkinDef } from "../shared/common.ts";
import { NUM_COLORS } from "../shared/config.ts";
import type { Profile } from "../shared/match.ts";
import { mixOf } from "../shared/outfit.ts";
import { COLORS, DYES } from "./character.ts";
import { el } from "./dom.ts";
import type { Coat, Tab, Touched } from "./dressing.ts";
import { menuSounds } from "./menu-sounds.ts";
import { portrait } from "./portraits.ts";
import { explain } from "./tooltip.ts";

export interface Dressed { name: string; color: number; skin: string }
const svg = (d: string) => { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"); s.setAttribute("viewBox", "0 0 24 24"); s.innerHTML = d; return s; };
export const LEFT = '<path d="M16.500 2.500c1.700 0 2.500 1.200 2.500 2.500v14c0 2.200-2.200 3.300-4 2L5 14c-1.700-1.200-1.700-2.800 0-4l10-7c.500-.300 1-.500 1.500-.500z"/>', RIGHT = '<path d="M7.500 2.500C5.800 2.500 5 3.700 5 5v14c0 2.200 2.200 3.300 4 2l10-7c1.700-1.200 1.700-2.800 0-4L9 3c-.500-.300-1-.500-1.500-.500z"/>';
const DICE = '<path fill-rule="evenodd" d="M5 1h14a4 4 0 0 1 4 4v14a4 4 0 0 1-4 4H5a4 4 0 0 1-4-4V5a4 4 0 0 1 4-4zM7 5a2 2 0 1 0 0 4a2 2 0 1 0 0-4zM17 5a2 2 0 1 0 0 4a2 2 0 1 0 0-4zM12 10a2 2 0 1 0 0 4a2 2 0 1 0 0-4zM7 15a2 2 0 1 0 0 4a2 2 0 1 0 0-4zM17 15a2 2 0 1 0 0 4a2 2 0 1 0 0-4z"/>';
export const icon = svg;

type Part = "hat" | "face" | "shape" | "suit";
const BODY_PAINT = ["Sky blue", "Coral", "Gold", "Mint", "Lilac", "Orange", "Pink", "Teal", "Brown", "Blue", "Lime", "Silver"];
const HAT_PAINT = ["White", "Black", "Rose", "Orange", "Yellow", "Mint", "Green", "Sky blue", "Blue", "Purple", "Pink", "Brown"];
const WORDS: Record<string, string> = { none: "Nothing", tophat: "Top hat", party: "Party hat", bear: "Bear hood", bunny: "Bunny hood", helmet: "Helmet", wizard: "Wizard hat", antenna: "Antenna", capsule: "Round", box: "Square", cone: "Pointy", ball: "Big", visor: "Visor", eyes: "Eyes", cyclops: "One eye", angry: "Angry", rogue: "Coat", knight: "Armour", barbarian: "Fur", mage: "Robe" };
const word = (v: string) => WORDS[v] ?? v[0].toUpperCase() + v.slice(1), text = (s: SkinDef) => [s.shape, s.face, s.hat, s.suit, s.cape, s.metal, s.accent.toLowerCase()].join();
/** What you can change, each with its own drawing. */
const TABS: [Tab, string, string][] = [
  ["ready", "Ready made", '<path d="M12 1l3 6.700 7.300.800-5.400 4.900 1.500 7.200L12 17l-6.400 3.600 1.500-7.200L1.700 8.500 9 7.700z"/>'],
  ["hat", "Hat", '<path d="M6 4c0-1.500 12-1.500 12 0v11H6z"/><path d="M1 16.500c0-1.500 2-2 4-1.500 4 1.200 10 1.200 14 0 2-.500 4 0 4 1.500 0 3-5 4.500-11 4.500S1 19.500 1 16.500z"/>'],
  ["shape", "Head", '<path fill-rule="evenodd" d="M12 1.500C6 1.500 2.500 5.800 2.500 11.500S6 22 12 22s9.500-4.800 9.500-10.500S18 1.500 12 1.500zM7.500 8.500h9a3.500 3.500 0 0 1 3 3.500 3.500 3.500 0 0 1-3 3.500h-9a3.500 3.500 0 0 1-3-3.500 3.500 3.500 0 0 1 3-3.500z"/>'],
  ["face", "Face", '<path fill-rule="evenodd" d="M12 1.500a10.500 10.500 0 1 0 0 21 10.500 10.500 0 1 0 0-21zM8 7a1.800 2.400 0 1 1 0 4.800A1.800 2.400 0 1 1 8 7zM16 7a1.800 2.400 0 1 1 0 4.800A1.800 2.400 0 1 1 16 7zM6 14h12c-.500 3.200-2.800 5-6 5s-5.500-1.800-6-5z"/>'],
  ["suit", "Suit", '<path d="M8 2L1.500 5.500 3 12l3-.700V22h12V11.300l3 .700 1.500-6.500L16 2c-1 1.800-2.400 2.500-4 2.500S9 3.800 8 2z"/>'],
  ["paint", "Paint", '<path d="M3 7h14v13c0 1.500-1 2.500-2.500 2.500h-9C4 22.500 3 21.500 3 20z"/><path d="M2 3.500C2 2 6 1.500 10 1.500s8 .500 8 2v3H2z"/><path d="M19 8.500c2 2.500 3 4.300 3 5.700a2.500 2.500 0 0 1-5 0c0-1.400 0-3.200 2-5.700z"/>'],
];
/** Somebody else, and the colour that they have. */
export interface Neighbour { color: number; skin: SkinDef; name: string }
interface Card { id: string; label: string; on: boolean; skin?: SkinDef; whole?: boolean; act(): void; paint?: string; by?: Neighbour; flag?: boolean }

/**
 * The dressing room: one row of tabs, and for the tab that is open one row of large pictures that you swipe through.
 * It lies over a scene where you stand in front of a mirror, dressing.ts. Whoever is in a hurry takes one outfit and is done.
 */
export class Wardrobe {
  readonly root = el("div", { className: "ward" });
  /** The room follows what you are choosing. */
  onTab: (tab: Tab, coat: Coat) => void = () => {};
  private name: HTMLInputElement; private tabs: HTMLButtonElement[]; private strip = el("div", { className: "strip" }); private coats: Record<Coat, HTMLButtonElement>; private brush: HTMLElement;
  private tab: Tab = "ready"; private coat: Coat = "body"; private cards = new Map<string, { b: HTMLButtonElement; img: HTMLImageElement; want: string }>();
  private key = ""; private now: SkinDef | null = null; private me: Dressed = { name: "", color: 0, skin: "" };
  private skins: Record<string, SkinDef> = {}; private taken: Neighbour[] = [];

  constructor(private act: (p: Profile) => void, done: () => void) {
    this.name = el("input", { className: "name", maxLength: 14, placeholder: "Your name", ariaLabel: "Your name", spellcheck: false, autocomplete: "off" });
    // Match the room's name rules without moving the caret while somebody is typing.
    const clean = () => this.name.value.replace(/[^\p{L}\p{N} _.-]/gu, "").trim();
    this.name.oninput = () => { const name = clean(); if (name) act({ name }); };
    this.name.onblur = () => { this.name.value = clean() || this.me.name; };
    this.name.onkeydown = (e) => { e.stopPropagation(); if (e.key === "Enter") this.name.blur(); };
    this.tabs = TABS.map(([id, label, art]) => el("button", { className: "tab", ariaLabel: label, onclick: () => { menuSounds.press(); this.open(id); } }, svg(art), el("b", {}, label)));
    const coat = (id: Coat, label: string) => el("button", { className: "coat", onclick: () => { menuSounds.press(); this.open("paint", id); } }, label);
    this.coats = { body: coat("body", "Body"), hat: coat("hat", "Hat and cape") }; this.brush = el("div", { className: "coats" }, this.coats.body, this.coats.hat);
    this.swipe();
    this.root.append(el("label", { className: "player-name" }, this.name, svg('<path d="M3 16L15 4l5 5L8 21l-6 1zm13-13 2-2q1-1 2 0l3 3q1 1 0 2l-2 2z"/>')),
      el("div", { className: "rack" }, el("nav", { className: "tabs pad-tabs" }, ...this.tabs), this.brush, this.strip),
      el("div", { className: "end" }, el("button", { className: "candy round dice", ariaLabel: "Surprise me", tip: { name: "Surprise me", text: "Try a random outfit and colour." }, onclick: () => this.dice() }, svg(DICE)), el("button", { className: "candy gold done", onclick: done }, "Done")));
  }
  /** A mouse drags the row along as well, and the wheel turns it. */
  private swipe(): void {
    const s = this.strip; let from: { x: number; at: number } | null = null, moved = false;
    s.addEventListener("pointerdown", (e) => { moved = false; if (e.pointerType === "mouse") from = { x: e.clientX, at: s.scrollLeft }; });
    addEventListener("pointermove", (e) => { if (!from) return; const d = e.clientX - from.x; if (Math.abs(d) > 6) { moved = true; s.classList.add("held"); } if (moved) s.scrollLeft = from.at - d; });
    for (const end of ["pointerup", "pointercancel"]) addEventListener(end, () => { from = null; setTimeout(() => s.classList.remove("held")); });
    s.addEventListener("click", (e) => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);
    s.addEventListener("wheel", (e) => { if (!e.deltaX) { s.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
  }
  open(tab: Tab, coat = this.coat): void {
    const other = tab !== this.tab || coat !== this.coat; this.tab = tab; this.coat = coat; this.onTab(tab, coat); if (!other && this.cards.size) return;
    this.root.dataset.tab = tab; this.strip.replaceChildren(); this.cards.clear(); this.strip.scrollLeft = 0; this.fill(true);
  }
  /** Somebody touched the room itself. */
  touched(t: Touched): void {
    if (!t) return; if ("coat" in t) { this.open("paint", t.coat); return; }
    if (this.tab !== "paint") this.open("paint"); this.cards.get(`c${t.pot}`)?.b.click();
  }
  /** Another part. When that makes one of the ready outfits, it is that one. */
  private mix(change: Partial<SkinDef>, note = 2): void {
    const s = { ...this.now!, ...change }, same = Object.entries(this.skins).find(([, o]) => text(o) === text(s));
    menuSounds.wear(note); this.act({ skin: same ? same[0] : mixOf(s) });
  }
  private dice(): void {
    const pick = <T>(all: readonly T[]) => all[Math.floor(Math.random() * all.length)], F = SKIN_FIELDS, free = COLORS.map((_, i) => i).filter((i) => !this.taken.some((t) => t.color === i));
    menuSounds.boing(); this.act({ color: pick(free), skin: mixOf({ name: "", shape: pick(F.shape.options), face: pick(F.face.options), hat: pick(F.hat.options.filter((h) => h !== "none")), suit: pick(F.suit.options), accent: pick(DYES), cape: Math.random() < 0.5, metal: Math.random() < 0.25 } as SkinDef) });
  }
  private list(): Card[] {
    const w = this.now!, me = this.me;
    if (this.tab === "ready") return Object.entries(this.skins).map(([id, s], i) => ({ id, label: s.name, on: id === me.skin, skin: s, act: () => { menuSounds.wear(i); this.act({ skin: id }); } }));
    if (this.tab === "paint") {
      const pots: Card[] = this.coat === "body" ? Array.from({ length: NUM_COLORS }, (_, i) => { const by = this.taken.find((t) => t.color === i); return { id: `c${i}`, label: by ? `${BODY_PAINT[i]}, ${by.name} has it` : BODY_PAINT[i], on: i === me.color, paint: COLORS[i], by, act: () => { menuSounds.paint(); this.act({ color: i }); } }; })
        : DYES.map((c, i) => ({ id: `c${i}`, label: `${HAT_PAINT[i]} hat and cape`, on: c === w.accent.toLowerCase(), paint: c, act: () => { menuSounds.paint(); this.mix({ accent: c }, i); } }));
      return [...pots, { id: "metal", label: "Shiny", on: w.metal, flag: true, skin: { ...w, metal: true }, act: () => this.mix({ metal: !this.now!.metal }) }];
    }
    const part = this.tab as Part, all = (SKIN_FIELDS[part].options as readonly string[]).map((v, i): Card => ({ id: v, label: word(v), on: w[part] === v, skin: { ...w, [part]: v } as SkinDef, whole: part === "suit", act: () => this.mix({ [part]: v }, i) }));
    if (part === "suit") all.push({ id: "cape", label: "Cape", on: w.cape, flag: true, whole: true, skin: { ...w, cape: true }, act: () => this.mix({ cape: !this.now!.cape }) });
    return all;
  }
  /** The cards of this tab. A card stays the same thing, and only gets a new picture when that is there. */
  private fill(fresh = false): void {
    if (!this.now) return; const color = COLORS[this.me.color % COLORS.length];
    const select = (b: HTMLButtonElement, on: boolean) => { b.classList.toggle("on", on); b.ariaPressed = String(on); };
    TABS.forEach(([id], i) => select(this.tabs[i], id === this.tab));
    this.brush.hidden = this.tab !== "paint";
    for (const c of ["body", "hat"] as const) select(this.coats[c], c === this.coat);
    for (const card of this.list()) {
      let c = this.cards.get(card.id);
      if (!c) { const img = el("img", { alt: "", draggable: false }), b = el("button", { className: `look${card.paint ? " pot" : ""}${card.flag ? " flag" : ""}` }, img, ...(card.paint ? [] : [el("span", {}, card.label)])); if (card.paint) b.style.setProperty("--c", card.paint); this.cards.set(card.id, (c = { b, img, want: "" })); this.strip.append(b); }
      const { b, img } = c; b.onclick = card.act; b.ariaLabel = card.label; select(b, card.on); b.disabled = !!card.by; if (card.paint) explain(b, card.label);
      const who = card.by ? { color: COLORS[card.by.color], skin: card.by.skin } : card.skin ? { color, skin: card.skin } : null, want = who ? who.color + text(who.skin) : "";
      if (want !== c.want) { c.want = want; const mine = c; if (!who) img.removeAttribute("src"); else void portrait(who.color, who.skin, card.whole).then((url) => { if (url && mine.want === want) img.src = url; }); }
    }
    if (fresh) requestAnimationFrame(() => this.strip.querySelector(".look.on")?.scrollIntoView({ block: "nearest", inline: "center" }));
  }
  show(me: Dressed, skins: Record<string, SkinDef>, wears: SkinDef, taken: Neighbour[] = []): void {
    if (document.activeElement !== this.name && this.name.value !== me.name) this.name.value = me.name;
    const key = JSON.stringify([me.color, me.skin, wears, taken, skins]); if (key === this.key) return;
    this.key = key; this.now = wears; this.skins = skins; this.me = me; this.taken = taken;
    if (!this.root.dataset.tab) this.root.dataset.tab = this.tab;
    this.fill();
  }
}
