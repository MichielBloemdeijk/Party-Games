import { colorOf, skinOf } from "../../../core/client/character.ts";
import { el } from "../../../core/client/dom.ts";
import { padOn } from "../../../core/client/pad.ts";
import { face } from "../../../core/client/portraits.ts";
import { ART, COPY, FREE_ART, SETS, artName } from "../art.ts";
import { THEMES } from "../parts.ts";
import { MATERIALS, PAINT, PIECES } from "../pieces.ts";
import { picture } from "./art.ts";
import type { Pictures } from "./pictures.ts";
import { leaf, popDown, popUp, tick } from "./sounds.ts";
import type { Desk } from "./tools.ts";

// The round menu around you: you are in the middle, and everything to stick, build and paint with floats around you.

const LINES: Record<string, string> = {
  left: "M5 4v6h6M5.6 10A7.5 7.5 0 1 1 5 14", right: "M19 4v6h-6M18.4 10A7.5 7.5 0 1 0 19 14", plus: "M12 5v14M5 12h14", minus: "M5 12h14", tilt: "M4 19h16M7 19L13 5l5 2-6 12", roll: "M12 4a8 8 0 1 0 8 8M20 5v7h-7", up: "M12 20V5M6 11l6-6 6 6", down: "M12 4v15M6 13l6 6 6-6", mirror: "M12 3v18M9 7L3 17h6zM15 7l6 10h-6z",
  paint: "M12 3s6.5 7 6.5 11.2A6.5 6.5 0 0 1 5.5 14.2C5.5 10 12 3 12 3z", copy: "M9 9h11v11H9zM5 15H4V4h11v1", trash: "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10.5 11v5M13.5 11v5", undo: "M8 5L3 10l5 5M3 10h11a6 6 0 0 1 0 12h-2", ok: "M4 13l5 5L20 6", snap: "M6 4v8a6 6 0 0 0 12 0V4h-4v8a2 2 0 0 1-4 0V4zM6 8h4M14 8h4", out: "M4 12l8-8 8 8M6 10v10h12V10M10 20v-6h4v6", planet: "M12 6a6 6 0 1 0 .1 0M3 16c5 1 14-4 18-8", me: "M12 4a4 4 0 1 0 .1 0M4.5 21c0-9 15-9 15 0", clean: "M4 20h16M6 16l9-11 4 3-8 9H7z", close: "M6 6l12 12M18 6L6 18", more: "M9 5l7 7-7 7", less: "M15 5l-7 7 7 7", shake: "M3 8c2 3 2 5 0 8M21 8c-2 3-2 5 0 8M7.5 5h9v14h-9z", head: "M12 4a7 7 0 1 0 .1 0M9.5 10v1.5M14.5 10v1.5M9 14.5c2 1.5 4 1.5 6 0",
};
export function icon(name: string): HTMLElement { const s = el("i", { className: "ic" }); s.innerHTML = `<svg viewBox="0 0 24 24"><path d="${LINES[name] ?? LINES.plus}"/></svg>`; return s; }

export type Page = "" | "home" | "stickers" | "things" | "deco" | "paint";
/** Something in the ring. */
interface Item { key: string; name: string; pic: () => Node; act: () => void; on?: boolean; off?: boolean; /** Can be pulled out of the ring, straight to where it goes. */ pulls?: boolean; className?: string }
interface Bead { name: string; pic: () => Node; act: () => void; on?: boolean; ring?: boolean }
/** What the menu needs from the tools. */
export interface Pop {
  readonly own: boolean; readonly planet: boolean; readonly mode: string; readonly art: number;
  paints(): { color: number; look: number; theme: number | null; name: string; part?: string } | null;
  go(mode: "stick" | "inside" | "outside" | "plan" | "ships" | "pop" | ""): void;
  take(what: string): void; stickWith(art: number): void;
  paint(color: number | null, look: number | null): void; dress(theme: number): void; undo(): void;
  hover(x: number, y: number): void; tap(x: number, y: number): void;
}
/** Which picture stands for a set of stickers. */
const SET_ART = [["Space", "Toy rocket"], ["Food", "Doughnut"], ["Animals", "Fox"], ["Faces", "Big smile"], ["Signs", "Danger"], ["Medals", "Gold medal"], ["Craft", "Sewing button"], ["Letters", "Letter A"]];

export class Popit {
  page: Page = "";
  private root = document.getElementById("popit")!;
  private ball = el("div", { className: "ball" });
  private label = el("div", { className: "what" });
  private hub: HTMLElement | null = null;
  private mix = false; private set = 0; private leafAt = 0; private group = 0;
  private key = ""; private size = 0; private hubKey = "";
  private desk: Desk; private t: Pop; private pics: Pictures;
  constructor(desk: Desk, t: Pop, pics: Pictures) {
    this.desk = desk; this.t = t; this.pics = pics;
    this.root.append(el("div", { className: "cord" }, el("i"), el("i"), el("i")), this.ball, this.label);
    this.root.addEventListener("pointerdown", (e) => { e.stopPropagation(); if (e.target === this.root) { e.preventDefault(); this.close(); } });
    this.root.addEventListener("wheel", (e) => { if (e.deltaY) this.turn(e.deltaY > 0 ? 1 : -1); }, { passive: true });
    let from: { x: number; y: number } | null = null;
    this.ball.addEventListener("pointerdown", (e) => { from = { x: e.clientX, y: e.clientY }; });
    this.ball.addEventListener("pointerup", (e) => { if (from && Math.abs(e.clientX - from.x) > 50 && Math.abs(e.clientX - from.x) > Math.abs(e.clientY - from.y)) this.turn(e.clientX < from.x ? 1 : -1); from = null; });
  }
  open(page: Page): void { if (page === this.page) return; const was = this.page; this.page = page; this.leafAt = 0; this.key = ""; this.root.hidden = !page; if (page && !was) popUp(); else if (!page && was) popDown(); else leaf(); this.ball.classList.remove("in"); void this.ball.offsetWidth; this.ball.classList.add("in"); this.update(); }
  /** One step back: to the first page, or away. */
  close(): void { const still = this.page !== "home" && this.t.mode === "pop"; if (still) this.open("home"); else { this.open(""); if (this.t.mode === "pop") this.t.go(""); } }
  back(): boolean { if (!this.page) return false; if (this.page === "home") { this.close(); return true; } this.t.go(""); return true; }
  private pages = 1;
  turn(d: number): void { if (this.pages < 2) return; this.leafAt = (this.leafAt + d + this.pages) % this.pages; this.key = ""; leaf(); this.update(); }

  private art(n: number): HTMLElement { const c = el("canvas", { width: 128, height: 128, className: "pic" }); c.getContext("2d")!.drawImage(picture(n), 0, 0, 128, 128); return c; }
  private named(name: string): HTMLElement { return this.art(ART.indexOf(name)); }
  private has(n: number): boolean { return FREE_ART.includes(n) || this.desk.album().album.includes(n); }

  private items(): { title: string; items: Item[]; beads: Bead[] } {
    const t = this.t, page = this.page;
    if (page === "home") {
      const go = (mode: Parameters<Pop["go"]>[0], p: Page = "") => () => { t.go(mode); if (p) this.open(p); };
      const list: Item[] = [
        { key: "stickers", name: "Stickers", pic: () => this.named("Doughnut"), act: go("stick", "stickers") },
        ...(t.own ? [
          { key: "deco", name: "Decorate", pic: () => this.pics.piece("teddy"), act: go("inside", "deco") },
          { key: "things", name: "Build", pic: () => this.pics.piece("rocket"), act: go("inside", "things") },
          ...(t.planet ? [] : [{ key: "paint", name: "This room", pic: () => el("div", { className: "blobs" }, el("i"), el("i"), el("i")), act: () => { go("inside", "paint")(); } }]),
          { key: "out", name: t.planet ? "From above" : "Outside", pic: () => t.planet ? this.named("Blue planet") : this.named("Toy rocket"), act: go("outside") },
        ] as Item[] : []),
        { key: "plan", name: "Rooms", pic: () => this.pics.part("shed"), act: go("plan"), className: "rooms" },
        { key: "ships", name: "Visit", pic: () => this.named("Flying saucer"), act: go("ships") },
        { key: "undo", name: "Undo", pic: () => icon("undo"), act: () => t.undo(), className: "tool" },
      ];
      return { title: "", items: list, beads: [] };
    }
    if (page === "stickers") {
      const extra = this.desk.album().album.filter((n) => n >= COPY), sets = [...SETS, ...(extra.length ? [{ name: "Yours", arts: extra }] : [])], now = sets[Math.min(this.set, sets.length - 1)];
      const arts = [...now.arts].sort((a, b) => Number(this.has(b)) - Number(this.has(a)));
      const count = arts.filter((n) => this.has(n)).length;
      return { title: `${now.name} · ${count}/${arts.length}`, beads: sets.map((s, i) => ({ name: s.name, pic: () => s.name === "Yours" ? this.art(extra[0]) : this.named(SET_ART.find((q) => q[0] === s.name)![1]), on: i === this.set, act: () => { this.set = i; this.leafAt = 0; this.key = ""; leaf(); this.update(); } })),
        items: arts.map((n) => ({ key: `s${n}`, name: this.has(n) ? artName(n) : `${artName(n)} · In a bag`, pic: () => this.art(n), off: !this.has(n), on: n === t.art, pulls: true, act: () => { if (!this.has(n)) { this.desk.tell("This one comes out of a sticker bag."); return; } t.stickWith(n); } })) };
    }
    if (page === "things" || page === "deco") {
      const all = Object.entries(PIECES).filter(([, d]) => !d.fixed && !d.war), groups: { name: string; pic: string; ids: string[] }[] = page === "deco"
        ? [{ name: "On the floor", pic: "teddy", ids: all.filter(([, d]) => d.deco && !d.wall).map(([id]) => id) }, { name: "On the wall", pic: "bunting", ids: all.filter(([, d]) => d.wall).map(([id]) => id) }]
        : [{ name: "Shapes", pic: "block", ids: all.filter(([, d]) => d.shape).map(([id]) => id) }, { name: "Machines", pic: "rocket", ids: all.filter(([, d]) => d.part && this.desk.may(d.part)).map(([id]) => id) }];
      if (t.planet) groups.unshift({ name: "Garden", pic: "tree", ids: all.filter(([, d]) => d.home).map(([id]) => id) });
      const now = groups[Math.min(this.group, groups.length - 1)];
      return { title: now.name, beads: groups.map((g, i) => ({ name: g.name, pic: () => this.pics.piece(g.pic), on: g === now, act: () => { this.group = i; this.leafAt = 0; this.key = ""; leaf(); this.update(); } })), items: now.ids.map((id) => ({ key: `p${id}`, name: PIECES[id].name, pic: () => this.pics.piece(id), pulls: true, act: () => t.take(id) })) };
    }
    const p = t.paints(), looks = !!p && p.theme !== null, two: Bead[] = looks ? [{ name: "Looks", pic: () => this.pics.look(p.theme || 1, p.part ?? "shed"), on: !this.mix, act: () => { this.mix = false; this.leafAt = 0; this.key = ""; leaf(); this.update(); } }, { name: "Colours and materials", pic: () => el("div", { className: "blobs" }, el("i"), el("i"), el("i")), on: this.mix, act: () => { this.mix = true; this.key = ""; leaf(); this.update(); } }] : [];
    // First what changes the whole room in one tap: six large pictures. The colours are one step further.
    if (looks && !this.mix) return { title: p.name, beads: two, items: THEMES.map((name, i) => ({ key: `t${i}`, name, className: "look", on: p.theme === i, pic: () => this.pics.look(i, p.part ?? "shed"), act: () => { t.dress(i); [0, 1, 2].forEach((k) => setTimeout(() => tick(420 + i * 60 + k * 160), k * 70)); this.key = ""; } })) };
    return { title: p ? p.name : "Tap something to paint", beads: two, items: [
      ...PAINT.map((c, i) => ({ key: `c${i}`, name: i ? "" : "As it comes", on: p?.color === i, className: "drop", pic: () => { const b = el("i", { className: i ? "" : "none" }); b.style.setProperty("--c", c || "#dfe6f5"); return b; }, act: () => { t.paint(i, null); tick(420 + i * 45); this.key = ""; } })),
      ...MATERIALS.map((name, i) => ({ key: `m${i}`, name, on: p?.look === i, className: "stuff", pic: () => this.pics.stuff(i), act: () => { t.paint(null, i); tick(300 + i * 40); this.key = ""; } })),
    ] };
  }

  update(): void {
    if (!this.page) return;
    const { state, me } = this.desk, p = state.players.get(me), D = Math.min(640, innerWidth - 10, innerHeight - 10), pt = this.t.paints();
    const key = [this.page, this.set, this.group, this.leafAt, this.desk.album().album.length, this.t.own, this.t.planet, this.t.art, pt?.color, pt?.look, this.mix, pt?.theme, pt?.name, D, state.found.size].join();
    if (key === this.key || !p) return;
    this.key = key; this.size = D;
    const { title, items, beads } = this.items(), home = this.page === "home", looks = items[0]?.className === "look", big = D > 480, paint = this.page === "paint" && !looks;
    // Two rings around you. What does not fit goes on the next page.
    const s = looks ? D * 0.235 : home ? (big ? 104 : 74) : D * (big ? 0.113 : 0.122), hub = D * (home ? 0.27 : 0.2), r1 = looks ? D * 0.31 : home ? D * 0.315 : D * 0.205, r2 = D * 0.335, n1 = home || looks ? items.length : paint ? 0 : Math.floor((Math.PI * 2 * r1) / (s * 1.07)), n2 = home || looks ? 0 : Math.floor((Math.PI * 2 * r2) / (s * 1.05)), each = home || paint || looks ? items.length : n1 + n2;
    this.pages = Math.max(1, Math.ceil(items.length / each)); this.leafAt = Math.min(this.leafAt, this.pages - 1);
    const show = items.slice(this.leafAt * each, (this.leafAt + 1) * each), kids: Node[] = [], shape = `${this.page}${this.set}${this.group}${this.leafAt}`, same = this.shape === shape; this.shape = shape;
    // A few things get one wide ring and are large, more things get two.
    const one = !home && !paint && !looks && show.length <= n1 + 4, ni = home || one || looks ? show.length : paint ? PAINT.length : Math.round((show.length * n1) / each), grow = one ? Math.min(1.75, (Math.PI * 2 * D * 0.285) / Math.max(1, show.length) / (s * 1.12)) : Math.min(1.12, Math.sqrt(each / show.length));
    show.forEach((q, i) => {
      const inner = i < ni, n = inner ? ni : show.length - ni, k = inner ? i : i - ni, r = one ? D * 0.285 : inner ? r1 : r2, size = home || looks ? s : paint && inner ? s * 0.74 : paint ? s : s * grow;
      const a = (k / n) * Math.PI * 2 - Math.PI / 2 + (inner || paint ? 0 : Math.PI / n), b = el("button", { className: `it ${q.className ?? ""}${q.on ? " on" : ""}${q.off ? " off" : ""}`, ariaLabel: q.name || "Colour" }, q.pic(), ...(home || looks ? [el("b", {}, q.name)] : []));
      Object.assign(b.style, { left: `${D / 2 + Math.cos(a) * r}px`, top: `${D / 2 + Math.sin(a) * r}px`, width: `${size}px`, height: `${size}px`, animationDelay: same ? "" : `${(inner ? 40 : 90) + k * 11}ms`, animationName: same ? "none" : "" });
      this.wire(b, q, i); kids.push(b);
    });
    const rb = D * 0.452, bs = D * (big ? 0.082 : 0.098), arc = Math.min(Math.PI * 1.25, beads.length * 0.44);
    beads.forEach((q, i) => { const a = Math.PI * -0.5 + (beads.length > 1 ? (i / (beads.length - 1) - 0.5) * arc : 0), b = el("button", { className: `bead${q.on ? " on" : ""}`, ariaLabel: q.name }, q.pic()); Object.assign(b.style, { left: `${D / 2 + Math.cos(a) * rb}px`, top: `${D / 2 + Math.sin(a) * rb}px`, width: `${bs}px`, height: `${bs}px`, animationName: same ? "none" : "", animationDelay: `${150 + i * 22}ms` }); b.onpointerenter = () => this.tell(q.name); b.onpointerleave = () => this.tell(title); b.onfocus = () => { if (padOn()) this.tell(q.name); }; b.onclick = () => { q.act(); }; kids.push(b); });
    if (this.pages > 1) for (const d of [-1, 1]) { const b = el("button", { className: "bead flip", ariaLabel: d > 0 ? "More" : "Back" }, icon(d > 0 ? "more" : "less")); Object.assign(b.style, { left: `${D / 2 + d * D * 0.105}px`, top: `${D / 2 + D * 0.44}px`, width: `${bs}px`, height: `${bs}px` }); b.onclick = () => this.turn(d); kids.push(b); }
    if (this.pages > 1) { const dots = el("div", { className: "dots" }, ...Array.from({ length: this.pages }, (_, i) => el("i", { className: i === this.leafAt ? "on" : "" }))); Object.assign(dots.style, { left: `${D / 2}px`, top: `${D / 2 + D * 0.44}px` }); kids.push(dots); }
    // You, in the middle. A tap brings you back to the first page.
    const color = colorOf(p), skin = skinOf(this.desk.content() as never, p), hk = `${color}${p.skin}`;
    if (!this.hub || hk !== this.hubKey) { this.hubKey = hk; this.hub = el("button", { className: "hub", ariaLabel: "Back" }, face(color, skin)); this.hub.style.setProperty("--you", color); this.hub.onclick = () => { tick(660); if (this.page === "home") this.close(); else { this.t.go("pop"); this.open("home"); } }; }
    Object.assign(this.hub.style, { width: `${hub}px`, height: `${hub}px` });
    this.ball.style.width = this.ball.style.height = `${D}px`;
    this.ball.classList.toggle("first", home);
    this.ball.replaceChildren(el("div", { className: "skin" }), ...kids, this.hub);
    this.title = home ? "" : title; this.tell(this.title);
  }
  private title = "";
  private shape = "";
  private tell(text: string): void { this.label.textContent = text; this.label.hidden = !text; }
  private wire(b: HTMLButtonElement, q: Item, i: number): void {
    b.onpointerleave = () => this.tell(this.title);
    b.onfocus = () => { if (padOn()) this.tell(this.page === "home" || q.className === "look" ? this.title : q.name || "Colour"); };
    b.onpointerenter = (e) => { if (e.pointerType === "mouse") { tick(560 + (i % 12) * 34); if (q.name && this.page !== "home" && q.className !== "look") this.tell(q.name); } };
    b.onclick = () => { b.blur(); tick(780); q.act(); this.update(); };
    if (!q.pulls || q.off) return;
    b.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse") return;
      const id = e.pointerId, gone = new AbortController(), o = { signal: gone.signal }, mid = this.ball.getBoundingClientRect(), far = this.size / 2;
      let out = false;
      addEventListener("pointermove", (v) => { if (v.pointerId !== id) return; if (!out && Math.hypot(v.clientX - mid.left - far, v.clientY - mid.top - far) > far * 0.99) { out = true; q.act(); } if (out) this.t.hover(v.clientX, v.clientY - 54); }, o);
      addEventListener("pointerup", (v) => { if (v.pointerId !== id) return; gone.abort(); if (out) this.t.tap(v.clientX, v.clientY - 54); }, o);
      addEventListener("pointercancel", (v) => { if (v.pointerId === id) gone.abort(); }, o);
    });
  }
}
